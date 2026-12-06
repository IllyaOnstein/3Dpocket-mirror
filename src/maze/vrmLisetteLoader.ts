/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * VRM 1.0 Avatar Loader & Biomechanical Gait Retargeting Engine (`vrmLisetteLoader.ts`).
 *
 * Supports both Speculum Noctis VRM 1.0 avatars:
 * - Goldia (Protagonist): `/assets/aistudio/goldia.vrm` (1.6489m VRoid VRM scaled to 1.84m)
 * - Lisette (Mirror Chaser): `/assets/aistudio/lisette.vrm` (1.6588m VRoid VRM scaled to 1.84m)
 *
 * Uses `GLTFLoader` + `@pixiv/three-vrm` (`VRMLoaderPlugin`), caches raw ArrayBuffers in memory
 * so multiple clones parse with zero network re-fetches, and retargets the 25-bone procedural
 * gait poses (`walk`, `run`, `idle`, `curtsy`, `pose`) onto VRM 1.0 normalized humanoid bones
 * + VRMC_springBone secondary hair/skirt physics and periodic anime eye blink expressions.
 */

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { VRMLoaderPlugin, VRM, VRMHumanBoneName } from "@pixiv/three-vrm";
import {
  BuiltCharacterWhitebox,
  CharacterAnimationMode,
  CharacterModelId,
  CharacterSkeletalPose,
  ClayFinishMode,
  evaluateCharacterGaitPose,
} from "./characterWhitebox";
import {
  attachGoldiaTwinPinkBowsToHead,
  BowPlacementConfig,
  BuiltTwinHairBows,
  DEFAULT_GOLDIA_BOW_PLACEMENT,
  fetchGoldiaBowBuffer,
  GOLDIA_BOW_FBX_URL,
} from "./goldiaBowAccessory";
import { resolveRuntimeAssetUrl } from "../utils/assetUrl";

export const GOLDIA_VRM_ASSET_URL = "/assets/aistudio/goldia.vrm";
export const LISETTE_VRM_ASSET_URL = "/assets/aistudio/lisette.vrm";

/** Scale factor converting the 1.6489m Goldia VRoid model to the 1.84m Speculum Noctis stature */
export const GOLDIA_VRM_SCALE = 1.84 / 1.6489;

/** Scale factor converting the 1.6588m Lisette VRoid model to the 1.84m Speculum Noctis stature */
export const LISETTE_VRM_SCALE = 1.84 / 1.6588;

export const VRM_CHARACTER_CONFIGS: Record<
  CharacterModelId,
  {
    url: string;
    scale: number;
    sceneName: string;
    defaultHipsY: number;
  }
> = {
  goldia: {
    url: GOLDIA_VRM_ASSET_URL,
    scale: GOLDIA_VRM_SCALE,
    sceneName: "GoldiaVRMScene",
    defaultHipsY: 0.9251,
  },
  lisette: {
    url: LISETTE_VRM_ASSET_URL,
    scale: LISETTE_VRM_SCALE,
    sceneName: "LisetteVRMScene",
    defaultHipsY: 0.9392,
  },
};

/** Cached raw ArrayBuffers keyed by URL so switching or spawning clones parses in memory with zero network re-fetches */
const cachedVrmArrayBufferPromises = new Map<string, Promise<ArrayBuffer>>();

/**
 * Shared GPU Texture Cache keyed by VRM URL -> deterministic slot key (`mesh#mat#prop#texName`).
 * Prevents spawning 3x Lisette Horror clones or switching Goldia/Lisette from uploading
 * duplicate 2K PNG textures (90+ textures) and exhausting WebGL/SwiftShader memory.
 */
const sharedVrmTextureCache = new Map<string, Map<string, THREE.Texture>>();

/** Serializes `GLTFLoader.parse` per URL so the first clone populates `sharedVrmTextureCache` before subsequent clones reuse it */
const perUrlParseQueue = new Map<string, Promise<unknown>>();

export const VRM_TEXTURE_KEYS = [
  "map",
  "shadeMultiplyTexture",
  "emissiveMap",
  "normalMap",
  "matcapTexture",
  "rimMultiplyTexture",
] as const;

export function getSharedVrmTextureCount(url: string): number {
  return sharedVrmTextureCache.get(url)?.size ?? 0;
}

function enqueueVrmParse<T>(url: string, task: () => Promise<T>): Promise<T> {
  const prev = perUrlParseQueue.get(url) ?? Promise.resolve();
  const next = prev.catch(() => {}).then(task);
  perUrlParseQueue.set(url, next);
  return next;
}

export function deduplicateVrmTextures(
  url: string,
  vrmRoot: THREE.Group,
): void {
  let urlTexMap = sharedVrmTextureCache.get(url);
  if (!urlTexMap) {
    urlTexMap = new Map<string, THREE.Texture>();
    sharedVrmTextureCache.set(url, urlTexMap);
  }

  let meshIdx = 0;
  vrmRoot.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    meshIdx++;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((m, matSlot) => {
      if (!m) return;
      const anyMat = m as unknown as Record<string, unknown>;
      const uniforms = (
        m as unknown as {
          uniforms?: Record<string, { value?: unknown }>;
        }
      ).uniforms;

      for (const key of VRM_TEXTURE_KEYS) {
        const propTex = anyMat[key] as THREE.Texture | undefined;
        const uniformTex = uniforms?.[key]?.value as THREE.Texture | undefined;
        const tex =
          (propTex && propTex.isTexture ? propTex : undefined) ??
          (uniformTex && uniformTex.isTexture ? uniformTex : undefined);
        if (!tex) continue;

        const cacheKey = `${mesh.name || meshIdx}#${matSlot}#${m.name || "mat"}#${key}#${tex.name || ""}`;
        const cached = urlTexMap!.get(cacheKey);
        if (cached) {
          if (cached !== tex) {
            if (propTex === tex) {
              try {
                anyMat[key] = cached;
              } catch {
                // Ignore read-only material getter
              }
            }
            if (uniforms?.[key] && uniforms[key].value === tex) {
              uniforms[key].value = cached;
            }
            if (!tex.userData?.__isSharedVrmTexture) {
              tex.dispose();
            }
          }
          cached.anisotropy = 8;
        } else {
          tex.anisotropy = 8;
          tex.userData = { ...(tex.userData ?? {}), __isSharedVrmTexture: true };
          urlTexMap!.set(cacheKey, tex);
        }
      }
    });
  });
}

export function fetchVrmBuffer(url: string): Promise<ArrayBuffer> {
  let existing = cachedVrmArrayBufferPromises.get(url);
  if (!existing) {
    const resolvedUrl = resolveRuntimeAssetUrl(url);
    existing = fetch(resolvedUrl)
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Failed to fetch VRM (${res.status}): ${resolvedUrl}`);
        }
        return res.arrayBuffer();
      })
      .catch((err) => {
        cachedVrmArrayBufferPromises.delete(url);
        throw err;
      });
    cachedVrmArrayBufferPromises.set(url, existing);
  }
  return existing;
}

// Pre-warm both Goldia and Lisette VRM buffers + Goldia's bow FBX in browser environments
if (typeof window !== "undefined" && typeof fetch !== "undefined") {
  void fetchVrmBuffer(GOLDIA_VRM_ASSET_URL).catch(() => {});
  void fetchVrmBuffer(LISETTE_VRM_ASSET_URL).catch(() => {});
  void fetchGoldiaBowBuffer(GOLDIA_BOW_FBX_URL).catch(() => {});
}

export interface VrmNormalizedBonePose {
  hipsOffset: { x: number; y: number; z: number };
  hipsRot: { x: number; y: number; z: number };
  spineRot: { x: number; y: number; z: number };
  chestRot: { x: number; y: number; z: number };
  neckRot: { x: number; y: number; z: number };
  headRot: { x: number; y: number; z: number };
  leftShoulderRot: { x: number; y: number; z: number };
  leftUpperArmRot: { x: number; y: number; z: number };
  leftLowerArmRot: { x: number; y: number; z: number };
  leftHandRot: { x: number; y: number; z: number };
  rightShoulderRot: { x: number; y: number; z: number };
  rightUpperArmRot: { x: number; y: number; z: number };
  rightLowerArmRot: { x: number; y: number; z: number };
  rightHandRot: { x: number; y: number; z: number };
  leftUpperLegRot: { x: number; y: number; z: number };
  leftLowerLegRot: { x: number; y: number; z: number };
  leftFootRot: { x: number; y: number; z: number };
  rightUpperLegRot: { x: number; y: number; z: number };
  rightLowerLegRot: { x: number; y: number; z: number };
  rightFootRot: { x: number; y: number; z: number };
}

/**
 * Euler order for VRM UpperArm bones:
 * In Three.js, `"XYZ"` constructs `M = R_x(x) * R_y(y) * R_z(z)`, which applies:
 * 1. `R_z(z)` FIRST to the horizontal T-pose arm `(±1, 0, 0)`, adducting it down to hang vertically along `-Y`.
 * 2. `R_y(y)` SECOND around the vertical `Y` axis, gently angling the bent forearm slightly inward toward the body centerline.
 * 3. `R_x(x)` LAST around the lateral `X` axis, swinging the lowered arm cleanly forward (`+Z`) and backward (`-Z`) in the sagittal plane without sideways flapping.
 */
export const UPPER_ARM_EULER_ORDER: THREE.EulerOrder = "XYZ";
export const LOWER_ARM_EULER_ORDER: THREE.EulerOrder = "YZX";

/**
 * Pure retargeting function that converts a Speculum Noctis `CharacterSkeletalPose`
 * (where arms hang vertically at rest) into VRM 1.0 normalized humanoid bone rotations
 * (where arms extend horizontally along ±X in T-pose).
 */
export function retargetGaitToVrmPose(
  pose: CharacterSkeletalPose,
): VrmNormalizedBonePose {
  const isRun = pose.mode === "run";
  const isWalk = pose.mode === "walk";
  const isCurtsy = pose.mode === "curtsy";
  const isIdle = pose.mode === "idle";

  // Natural A-pose downward arm adduction from horizontal T-pose calibrated to clear
  // the wide Gothic Lolita bell skirt (~0.24-0.28m radius at hip/wrist height) without T-posing.
  const baseArmDownZ = isRun
    ? 1.04
    : isCurtsy
      ? 1.06
      : isWalk
        ? 1.05
        : isIdle
          ? 1.03
          : 1.02;

  // Forward/backward arm swing around X axis (in `pose`, shoulderRot.x < 0 swings forward)
  const swingScale = isRun ? 1.08 : isWalk ? 1.08 : 0.92;
  const leftSwingX = pose.leftShoulderRot.x * swingScale;
  const rightSwingX = pose.rightShoulderRot.x * swingScale;

  // Natural elbow flexion keeps hands gracefully poised beside/above the widest skirt flare
  const leftElbowFlex = isRun
    ? Math.max(1.12, -pose.leftElbowRot.x + 0.18)
    : isWalk
      ? Math.max(0.56, -pose.leftElbowRot.x + 0.34)
      : isIdle
        ? Math.max(0.24, -pose.leftElbowRot.x + 0.16)
        : Math.max(0, -pose.leftElbowRot.x);
  const rightElbowFlex = isRun
    ? Math.max(1.12, -pose.rightElbowRot.x + 0.18)
    : isWalk
      ? Math.max(0.56, -pose.rightElbowRot.x + 0.34)
      : isIdle
        ? Math.max(0.24, -pose.rightElbowRot.x + 0.16)
        : Math.max(0, -pose.rightElbowRot.x);

  // Keep forearms aligned outside the skirt contour rather than tucking inward into the skirt
  const leftInwardYaw = isRun ? 0.0 : isWalk ? -0.02 : 0.0;
  const rightInwardYaw = leftInwardYaw;

  // Subtle outward clearance lift on backswing so fingertips glide cleanly past the rear skirt hem
  const leftBackSwingOutZ =
    isRun || isWalk ? Math.max(0, leftSwingX) * 0.16 : 0;
  const rightBackSwingOutZ =
    isRun || isWalk ? Math.max(0, rightSwingX) * 0.16 : 0;
  const lowerOutwardZ = isRun ? 0.095 : 0.045;
  // Pronation twist around forearm X axis keeps palms facing naturally inward toward the dress
  // instead of twisting forward toward the camera
  const forearmPronationX = isRun || isWalk ? 0.3 : 0.22;

  return {
    hipsOffset: {
      x: pose.pelvisOffset.x,
      y: pose.pelvisOffset.y,
      z: pose.pelvisOffset.z,
    },
    hipsRot: { ...pose.pelvisRot },
    spineRot: { ...pose.spineRot },
    chestRot: { ...pose.chestRot },
    neckRot: { ...pose.neckRot },
    headRot: { ...pose.headRot },

    leftShoulderRot: {
      x: 0,
      y: 0,
      z: isCurtsy ? -0.07 + pose.leftShoulderRot.z * 0.25 : -0.09,
    },
    leftUpperArmRot: {
      x: leftSwingX,
      y: -leftInwardYaw,
      z:
        -baseArmDownZ +
        leftBackSwingOutZ +
        (isCurtsy
          ? pose.leftShoulderRot.z * 0.45
          : pose.leftShoulderRot.z * 0.15),
    },
    leftLowerArmRot: {
      x: -forearmPronationX,
      y: -leftElbowFlex * 0.94 - 0.04,
      z: lowerOutwardZ,
    },
    leftHandRot: {
      x: pose.leftWristRot.x * 0.45,
      y: 0,
      z: -0.02,
    },

    rightShoulderRot: {
      x: 0,
      y: 0,
      z: isCurtsy ? 0.07 + pose.rightShoulderRot.z * 0.25 : 0.09,
    },
    rightUpperArmRot: {
      x: rightSwingX,
      y: rightInwardYaw,
      z:
        baseArmDownZ -
        rightBackSwingOutZ +
        (isCurtsy
          ? pose.rightShoulderRot.z * 0.45
          : pose.rightShoulderRot.z * 0.15),
    },
    rightLowerArmRot: {
      x: forearmPronationX,
      y: rightElbowFlex * 0.94 + 0.04,
      z: -lowerOutwardZ,
    },
    rightHandRot: {
      x: pose.rightWristRot.x * 0.45,
      y: 0,
      z: 0.02,
    },

    leftUpperLegRot: { ...pose.leftHipRot },
    leftLowerLegRot: { ...pose.leftKneeRot },
    leftFootRot: { ...pose.leftAnkleRot },

    rightUpperLegRot: { ...pose.rightHipRot },
    rightLowerLegRot: { ...pose.rightKneeRot },
    rightFootRot: { ...pose.rightAnkleRot },
  };
}

export interface VrmHairSpringTuningSummary {
  hairJointsCount: number;
  skirtJointsCount: number;
  accessoryJointsCount: number;
}

/**
 * Tunes VRM 1.0 SpringBone physics parameters (hair, skirt, ribbons)
 * to give natural mass, downward gravity, and air damping:
 * - Fixes default VRoid zero-gravity (`gravityPower = 0`) where hair is completely weightless
 *   and flies up horizontally when moving or running ("头发太轻了，一跑就飘起来").
 * - Binds `joint.center = vrmRoot` so whole-avatar world translations through the labyrinth
 *   do not impart false gale-force inertial velocity onto hair verlet particles.
 * - Retains responsive secondary bounce and harmonic sway ("不要让头发完全不飘") with calibrated
 *   stiffness and drag.
 */
export function tuneVrmSpringBonePhysics(
  vrm: VRM,
  vrmRoot: THREE.Group,
): VrmHairSpringTuningSummary {
  let hairJointsCount = 0;
  let skirtJointsCount = 0;
  let accessoryJointsCount = 0;

  if (!vrm.springBoneManager) {
    return { hairJointsCount, skirtJointsCount, accessoryJointsCount };
  }

  for (const joint of vrm.springBoneManager.joints) {
    const boneName = joint.bone?.name ?? "";
    const isHair = boneName.includes("Hair");
    const isSkirt = boneName.includes("Skirt");

    // Local model space integration prevents world-space movement from tossing hair into the sky
    joint.center = vrmRoot;

    if (isHair) {
      hairJointsCount++;
      const isFrontBangs =
        boneName.startsWith("J_Sec_Hair1_") &&
        (joint.bone.position.z > 0.01 || joint.bone.position.y > 0.1);

      if (isFrontBangs) {
        // Front bangs: firmer structure so bangs stay neat and don't whip into eyes
        joint.settings.stiffness = 2.8;
        joint.settings.dragForce = 0.78;
        joint.settings.gravityPower = 2.0;
        joint.settings.gravityDir.set(0, -1, 0);
      } else {
        // Back & side wavy hair: natural weight, downward gravity, and silky damping
        joint.settings.stiffness = 2.2;
        joint.settings.dragForce = 0.72;
        joint.settings.gravityPower = 2.4;
        joint.settings.gravityDir.set(0, -1, 0);
      }
    } else if (isSkirt) {
      skirtJointsCount++;
      // Pleated bell skirt: elegant drape with gravity
      joint.settings.stiffness = 1.9;
      joint.settings.dragForce = 0.68;
      joint.settings.gravityPower = 2.2;
      joint.settings.gravityDir.set(0, -1, 0);
    } else {
      accessoryJointsCount++;
      joint.settings.stiffness = 2.4;
      joint.settings.dragForce = 0.75;
      joint.settings.gravityPower = 1.8;
      joint.settings.gravityDir.set(0, -1, 0);
    }
  }

  return { hairJointsCount, skirtJointsCount, accessoryJointsCount };
}

/**
 * Updates dynamic hair physics based on the active locomotion gait mode (run, walk, idle):
 * - In "run": Adds a gentle backward airstream tilt (~20°) while maintaining strong downward
 *   gravity (2.6 m/s²) and damping (0.74), so hair sways naturally behind the character
 *   without floating or flying over the head.
 * - In "walk": Subtle trailing tilt (~11°) with natural cadence.
 * - In "idle" / "curtsy" / "pose": Pure vertical downward gravity with soft breathing response.
 */
const lastVrmHairGaitMode = new WeakMap<VRM, CharacterAnimationMode>();

export function updateHairPhysicsForGait(
  vrm: VRM,
  mode: CharacterAnimationMode,
): void {
  if (!vrm.springBoneManager) return;
  if (lastVrmHairGaitMode.get(vrm) === mode) return;
  lastVrmHairGaitMode.set(vrm, mode);

  const isRun = mode === "run";
  const isWalk = mode === "walk";

  let gravX = 0;
  let gravY = -1;
  let gravZ = 0;
  let hairGravPower = 2.2;
  let hairDrag = 0.72;

  if (isRun) {
    // Elegant running airstream: mostly downward (-0.92) with subtle backward trail (-0.38)
    gravX = 0;
    gravY = -0.92;
    gravZ = -0.38;
    hairGravPower = 2.6; // Strong downward gravity ensures hair stays weighted down
    hairDrag = 0.74; // High damping prevents rapid fluttering
  } else if (isWalk) {
    gravX = 0;
    gravY = -0.97;
    gravZ = -0.22;
    hairGravPower = 2.3;
    hairDrag = 0.71;
  } else {
    // Idle / Curtsy / Pose: vertical downward gravity
    gravX = 0;
    gravY = -1.0;
    gravZ = 0;
    hairGravPower = 2.0;
    hairDrag = 0.72;
  }

  const len = Math.hypot(gravX, gravY, gravZ) || 1.0;
  const nx = gravX / len;
  const ny = gravY / len;
  const nz = gravZ / len;

  for (const joint of vrm.springBoneManager.joints) {
    const boneName = joint.bone?.name ?? "";
    if (boneName.includes("Hair")) {
      const isFrontBangs =
        boneName.startsWith("J_Sec_Hair1_") &&
        (joint.bone.position.z > 0.01 || joint.bone.position.y > 0.1);

      if (isFrontBangs) {
        joint.settings.gravityDir.set(0, -1, 0);
        joint.settings.gravityPower = isRun ? 2.4 : 2.0;
      } else {
        joint.settings.gravityDir.set(nx, ny, nz);
        joint.settings.gravityPower = hairGravPower;
        joint.settings.dragForce = hairDrag;
      }
    }
  }
}

export interface LoadedVrmAttachment {
  vrm: VRM;
  vrmRoot: THREE.Group;
  applyFinishMode: (mode: ClayFinishMode) => void;
  setWireframeOverlay: (enabled: boolean) => void;
  setBangsVisible: (visible: boolean) => void;
  applyGaitPose: (pose: CharacterSkeletalPose) => void;
  updateVrmPhysics: (dt: number, elapsedSec: number) => void;
  dispose: () => void;
}

/**
 * Parses a fresh `VRM` instance from the cached ArrayBuffer and attaches it onto
 * a `BuiltCharacterWhitebox` rig for either Goldia (`"goldia"`) or Lisette (`"lisette"`),
 * driving the VRM 1.0 humanoid skeleton, SpringBone secondary physics, finish switcher
 * (`painted`, `clay`, `silhouette`, `wireframe`), and front bangs toggle.
 */
export async function attachCharacterVrmToRig(
  rig: BuiltCharacterWhitebox,
  characterId: CharacterModelId = rig.metadata.characterId,
  customUrl?: string,
  bowPlacement?: BowPlacementConfig,
): Promise<LoadedVrmAttachment | null> {
  if (typeof window === "undefined" || typeof fetch === "undefined") {
    return null;
  }

  const cfg = VRM_CHARACTER_CONFIGS[characterId] ?? VRM_CHARACTER_CONFIGS.goldia;
  const url = customUrl ?? cfg.url;

  try {
    const buffer = await fetchVrmBuffer(url);
    const gltf = await enqueueVrmParse(url, () => {
      const loader = new GLTFLoader();
      loader.register((parser) => new VRMLoaderPlugin(parser));
      return new Promise<{ userData: { vrm?: VRM }; scene: THREE.Group }>(
        (resolve, reject) => {
          loader.parse(
            buffer.slice(0),
            resolveRuntimeAssetUrl("/assets/aistudio/"),
            (parsed) =>
              resolve(
                parsed as unknown as {
                  userData: { vrm?: VRM };
                  scene: THREE.Group;
                },
              ),
            (err) => reject(err),
          );
        },
      );
    });

    const vrm = gltf.userData.vrm;
    if (!vrm) {
      throw new Error("VRMLoaderPlugin did not produce userData.vrm");
    }

    const vrmRoot = vrm.scene;
    vrmRoot.name = cfg.sceneName;
    vrmRoot.scale.setScalar(cfg.scale);

    // Deduplicate decoded GPU textures across VRM instances (e.g. 3 Lisette horror clones)
    deduplicateVrmTextures(url, vrmRoot);

    // Tune SpringBone secondary physics: downward gravity, viscous air damping, and local center
    // so running doesn't blow hair up into the sky ("头发太轻了，一跑就飘起来，修复一下，但不要让头发完全不飘")
    tuneVrmSpringBonePhysics(vrm, vrmRoot);

    // Collect all VRM meshes, disable frustum culling on SkinnedMeshes so emerging/chasing
    // clones never pop out, and store original MToon/Unlit materials for finish mode switching.
    const meshMaterials: Array<{
      mesh: THREE.Mesh;
      originalMat: THREE.Material | THREE.Material[];
    }> = [];
    const frontHairBangsBones: THREE.Object3D[] = [];

    const headRawNode =
      vrm.humanoid?.getRawBoneNode(VRMHumanBoneName.Head) ??
      vrmRoot.getObjectByName("J_Bip_C_Head");
    if (headRawNode) {
      for (const child of headRawNode.children) {
        if (child.name.startsWith("J_Sec_Hair1_") && child.position.z > 0.01) {
          frontHairBangsBones.push(child);
        }
      }
    }

    // Attach Goldia's twin pink FBX hair bows onto both sides of her hair/head
    // before collecting `meshMaterials` so they participate in clay/wireframe studio modes
    // and automatic first-person head culling / mirror reflections.
    let twinPinkBows: BuiltTwinHairBows | null = null;
    if (characterId === "goldia" && headRawNode) {
      twinPinkBows = await attachGoldiaTwinPinkBowsToHead(
        headRawNode,
        GOLDIA_BOW_FBX_URL,
        bowPlacement ?? DEFAULT_GOLDIA_BOW_PLACEMENT,
      );
    }

    const headAndHairNodes: THREE.Object3D[] = [];
    for (const child of vrmRoot.children) {
      if (child.name === "Face" || child.name === "Hair") {
        headAndHairNodes.push(child);
      }
    }
    if (twinPinkBows) {
      headAndHairNodes.push(twinPinkBows.containerGroup);
    }

    vrmRoot.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.frustumCulled = false;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        meshMaterials.push({
          mesh,
          originalMat: mesh.material,
        });
      }
    });

    // Shared sculptural clay / silhouette / wireframe materials for studio inspection modes
    const clayMat = new THREE.MeshStandardMaterial({
      color: 0xc2bbb0,
      roughness: 0.62,
      metalness: 0.05,
      envMapIntensity: 0.45,
      side: THREE.DoubleSide,
    });
    const silhouetteMat = new THREE.MeshStandardMaterial({
      color: 0xb4aea4,
      roughness: 0.72,
      metalness: 0.04,
      envMapIntensity: 0.4,
      side: THREE.DoubleSide,
    });
    const pureWireframeMat = new THREE.MeshBasicMaterial({
      color: 0xe6dfd3,
      wireframe: true,
    });
    const wireframeOverlayMat = new THREE.MeshBasicMaterial({
      color: 0x221d26,
      wireframe: true,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    });

    const wireframeClones: THREE.Mesh[] = [];
    let wireframeInitialized = false;

    const applyFinishMode = (mode: ClayFinishMode) => {
      for (const item of meshMaterials) {
        if (mode === "painted") {
          item.mesh.material = item.originalMat;
        } else if (mode === "clay") {
          item.mesh.material = clayMat;
        } else if (mode === "silhouette") {
          item.mesh.material = silhouetteMat;
        } else if (mode === "wireframe") {
          item.mesh.material = pureWireframeMat;
        }
      }
    };

    const setWireframeOverlay = (enabled: boolean) => {
      if (enabled && !wireframeInitialized) {
        wireframeInitialized = true;
        for (const item of meshMaterials) {
          const wf = new THREE.Mesh(item.mesh.geometry, wireframeOverlayMat);
          wf.frustumCulled = false;
          item.mesh.add(wf);
          wireframeClones.push(wf);
        }
        return;
      }
      for (const wf of wireframeClones) {
        wf.visible = enabled;
      }
    };

    const setBangsVisible = (visible: boolean) => {
      const s = visible ? 1.0 : 0.0001;
      for (const bNode of frontHairBangsBones) {
        bNode.scale.setScalar(s);
        bNode.updateMatrixWorld(true);
      }
    };

    let isFirstPersonHeadHidden = false;
    const setFirstPersonHeadHidden = (hidden: boolean) => {
      if (isFirstPersonHeadHidden === hidden) return;
      isFirstPersonHeadHidden = hidden;
      for (const node of headAndHairNodes) {
        node.visible = !hidden;
      }
      if (headRawNode) {
        headRawNode.scale.setScalar(hidden ? 0.0001 : 1.0);
        headRawNode.updateMatrixWorld(true);
      }
      rig.rootGroup.updateMatrixWorld(true);
    };

    // Remove any previous VRM scene if re-attaching and hide temporary loading silhouette
    const prevVrm = rig.characterGroup.children.filter((c) =>
      c.name.endsWith("VRMScene"),
    );
    for (const old of prevVrm) {
      rig.characterGroup.remove(old);
    }

    rig.characterGroup.add(vrmRoot);
    rig.setPlaceholderVisible?.(false);

    const humanoid = vrm.humanoid;
    const rawHipsNode = humanoid?.getRawBoneNode(VRMHumanBoneName.Hips);
    const baseHipsY = rawHipsNode ? rawHipsNode.position.y : cfg.defaultHipsY;
    const baseHipsZ = rawHipsNode ? rawHipsNode.position.z : 0.0036;

    const setNormEuler = (
      boneName: VRMHumanBoneName,
      rot: { x: number; y: number; z: number },
      order: THREE.EulerOrder = "XYZ",
    ) => {
      const node = humanoid?.getNormalizedBoneNode(boneName);
      if (node) {
        node.rotation.order = order;
        node.rotation.set(rot.x, rot.y, rot.z);
      }
    };

    let fpPitchOffset = 0;
    let fpYawOffset = 0;

    const applyGaitPose = (pose: CharacterSkeletalPose) => {
      const vrmPose = retargetGaitToVrmPose(pose);

      if (rawHipsNode) {
        rawHipsNode.position.set(
          vrmPose.hipsOffset.x,
          baseHipsY + vrmPose.hipsOffset.y,
          baseHipsZ + vrmPose.hipsOffset.z,
        );
      }

      setNormEuler(VRMHumanBoneName.Hips, vrmPose.hipsRot);
      setNormEuler(VRMHumanBoneName.Spine, vrmPose.spineRot);
      setNormEuler(VRMHumanBoneName.Chest, vrmPose.chestRot);
      setNormEuler(VRMHumanBoneName.Neck, {
        x: vrmPose.neckRot.x + fpPitchOffset * 0.35,
        y: vrmPose.neckRot.y + fpYawOffset * 0.35,
        z: vrmPose.neckRot.z,
      });
      setNormEuler(VRMHumanBoneName.Head, {
        x: vrmPose.headRot.x + fpPitchOffset * 0.65,
        y: vrmPose.headRot.y + fpYawOffset * 0.65,
        z: vrmPose.headRot.z,
      });

      // Use XYZ order (`M = R_x * R_y * R_z`) on UpperArm so `R_z` adducts the T-pose arm down first,
      // `R_y` gently angles the forearm inward second, and `R_x` swings the lowered arm forward/backward in the sagittal plane last.
      setNormEuler(VRMHumanBoneName.LeftShoulder, vrmPose.leftShoulderRot, "XYZ");
      setNormEuler(VRMHumanBoneName.LeftUpperArm, vrmPose.leftUpperArmRot, UPPER_ARM_EULER_ORDER);
      setNormEuler(VRMHumanBoneName.LeftLowerArm, vrmPose.leftLowerArmRot, LOWER_ARM_EULER_ORDER);
      setNormEuler(VRMHumanBoneName.LeftHand, vrmPose.leftHandRot, "XYZ");

      setNormEuler(VRMHumanBoneName.RightShoulder, vrmPose.rightShoulderRot, "XYZ");
      setNormEuler(VRMHumanBoneName.RightUpperArm, vrmPose.rightUpperArmRot, UPPER_ARM_EULER_ORDER);
      setNormEuler(VRMHumanBoneName.RightLowerArm, vrmPose.rightLowerArmRot, LOWER_ARM_EULER_ORDER);
      setNormEuler(VRMHumanBoneName.RightHand, vrmPose.rightHandRot, "XYZ");

      setNormEuler(VRMHumanBoneName.LeftUpperLeg, vrmPose.leftUpperLegRot, "XYZ");
      setNormEuler(VRMHumanBoneName.LeftLowerLeg, vrmPose.leftLowerLegRot, "XYZ");
      setNormEuler(VRMHumanBoneName.LeftFoot, vrmPose.leftFootRot, "XYZ");

      setNormEuler(VRMHumanBoneName.RightUpperLeg, vrmPose.rightUpperLegRot, "XYZ");
      setNormEuler(VRMHumanBoneName.RightLowerLeg, vrmPose.rightLowerLegRot, "XYZ");
      setNormEuler(VRMHumanBoneName.RightFoot, vrmPose.rightFootRot, "XYZ");

      // Gentle finger relaxation (soft natural curl in walk/idle/curtsy, lightly closed in run)
      const isRunMode = pose.mode === "run";
      const proxCurl = isRunMode ? 0.46 : 0.24;
      const midCurl = isRunMode ? 0.58 : 0.30;
      const distCurl = isRunMode ? 0.38 : 0.18;
      for (const [prox, mid, dist] of [
        [VRMHumanBoneName.LeftIndexProximal, VRMHumanBoneName.LeftIndexIntermediate, VRMHumanBoneName.LeftIndexDistal],
        [VRMHumanBoneName.LeftMiddleProximal, VRMHumanBoneName.LeftMiddleIntermediate, VRMHumanBoneName.LeftMiddleDistal],
        [VRMHumanBoneName.LeftRingProximal, VRMHumanBoneName.LeftRingIntermediate, VRMHumanBoneName.LeftRingDistal],
        [VRMHumanBoneName.LeftLittleProximal, VRMHumanBoneName.LeftLittleIntermediate, VRMHumanBoneName.LeftLittleDistal],
      ] as const) {
        setNormEuler(prox, { x: 0, y: 0, z: -proxCurl }, "XYZ");
        setNormEuler(mid, { x: 0, y: 0, z: -midCurl }, "XYZ");
        setNormEuler(dist, { x: 0, y: 0, z: -distCurl }, "XYZ");
      }
      for (const [prox, mid, dist] of [
        [VRMHumanBoneName.RightIndexProximal, VRMHumanBoneName.RightIndexIntermediate, VRMHumanBoneName.RightIndexDistal],
        [VRMHumanBoneName.RightMiddleProximal, VRMHumanBoneName.RightMiddleIntermediate, VRMHumanBoneName.RightMiddleDistal],
        [VRMHumanBoneName.RightRingProximal, VRMHumanBoneName.RightRingIntermediate, VRMHumanBoneName.RightRingDistal],
        [VRMHumanBoneName.RightLittleProximal, VRMHumanBoneName.RightLittleIntermediate, VRMHumanBoneName.RightLittleDistal],
      ] as const) {
        setNormEuler(prox, { x: 0, y: 0, z: proxCurl }, "XYZ");
        setNormEuler(mid, { x: 0, y: 0, z: midCurl }, "XYZ");
        setNormEuler(dist, { x: 0, y: 0, z: distCurl }, "XYZ");
      }
      setNormEuler(VRMHumanBoneName.LeftThumbMetacarpal, { x: 0, y: 0.12, z: -0.14 }, "XYZ");
      setNormEuler(VRMHumanBoneName.LeftThumbProximal, { x: 0, y: 0.22, z: 0 }, "XYZ");
      setNormEuler(VRMHumanBoneName.LeftThumbDistal, { x: 0, y: 0.16, z: 0 }, "XYZ");
      setNormEuler(VRMHumanBoneName.RightThumbMetacarpal, { x: 0, y: -0.12, z: 0.14 }, "XYZ");
      setNormEuler(VRMHumanBoneName.RightThumbProximal, { x: 0, y: -0.22, z: 0 }, "XYZ");
      setNormEuler(VRMHumanBoneName.RightThumbDistal, { x: 0, y: -0.16, z: 0 }, "XYZ");

      // Synchronize normalized bone transforms to raw VRM humanoid bones
      humanoid?.update();
      if (headRawNode) {
        headRawNode.scale.setScalar(isFirstPersonHeadHidden ? 0.0001 : 1.0);
      }
      vrmRoot.updateMatrixWorld(true);
    };

    let lastElapsedSec = 0;
    let lastRootX = 1e9;
    let lastRootY = 1e9;
    let lastRootZ = 1e9;

    const updateVrmPhysics = (dt: number, elapsedSec: number) => {
      if (vrm.expressionManager) {
        const blinkCycle = elapsedSec % 4.2;
        let blinkWeight = 0;
        if (blinkCycle > 4.02) {
          const t = (blinkCycle - 4.02) / 0.18;
          blinkWeight = Math.sin(t * Math.PI);
        }
        vrm.expressionManager.setValue("blink", blinkWeight);
        const isRunning = rig.getAnimationMode() === "run";
        vrm.expressionManager.setValue("relaxed", isRunning ? 0.0 : 0.15);
      }

      // Always simulate VRM SpringBone hair & ribbon physics with full 1.0 head scale
      if (headRawNode && isFirstPersonHeadHidden) {
        headRawNode.scale.setScalar(1.0);
      }
      rig.rootGroup.updateMatrixWorld(true);

      const rx = rig.rootGroup.position.x;
      const ry = rig.rootGroup.position.y;
      const rz = rig.rootGroup.position.z;
      const jumpDistSq =
        (rx - lastRootX) * (rx - lastRootX) +
        (ry - lastRootY) * (ry - lastRootY) +
        (rz - lastRootZ) * (rz - lastRootZ);
      lastRootX = rx;
      lastRootY = ry;
      lastRootZ = rz;
      if (jumpDistSq > 0.64) {
        vrm.springBoneManager?.reset();
      }

      // Synchronize hair airstream & downward gravity with current gait mode (run, walk, idle)
      updateHairPhysicsForGait(vrm, rig.getAnimationMode());

      const clampedDt = Math.max(0.001, Math.min(0.05, dt));
      vrm.update(clampedDt);
      if (headRawNode && isFirstPersonHeadHidden) {
        headRawNode.scale.setScalar(0.0001);
        headRawNode.updateMatrixWorld(true);
      }
    };

    let currentFinishMode: ClayFinishMode = "painted";
    let currentWireframe = false;
    let currentBangsVisible = true;
    let currentAnimSpeed = 1.0;

    // Hook into the rig's imperative methods so all existing callers (`MirrorLabyrinthCanvas`, `LisetteHorrorChaseDirector`)
    // automatically drive the VRM model without needing to know internal VRM details
    const origSetFinishMode = rig.setFinishMode;
    rig.setFinishMode = (mode: ClayFinishMode) => {
      if (currentFinishMode === mode) return;
      currentFinishMode = mode;
      origSetFinishMode(mode);
      applyFinishMode(mode);
    };

    const origSetWireframeOverlay = rig.setWireframeOverlay;
    rig.setWireframeOverlay = (enabled: boolean) => {
      if (currentWireframe === enabled) return;
      currentWireframe = enabled;
      origSetWireframeOverlay(enabled);
      setWireframeOverlay(enabled);
    };

    const origSetBangsVisible = rig.setBangsVisible;
    rig.setBangsVisible = (visible: boolean) => {
      if (currentBangsVisible === visible) return;
      currentBangsVisible = visible;
      origSetBangsVisible(visible);
      setBangsVisible(visible);
    };

    rig.setGoldiaBowPlacement = (nextPlacement: BowPlacementConfig) => {
      if (!twinPinkBows) return;
      twinPinkBows.updatePlacement(nextPlacement);
      rig.rootGroup.updateMatrixWorld(true);
    };

    const origSetFirstPersonHeadHidden = rig.setFirstPersonHeadHidden;
    rig.setFirstPersonHeadHidden = (hidden: boolean) => {
      origSetFirstPersonHeadHidden(hidden);
      setFirstPersonHeadHidden(hidden);
    };

    const origSetFirstPersonHeadLook = rig.setFirstPersonHeadLook;
    rig.setFirstPersonHeadLook = (pitchRad: number, yawOffsetRad = 0) => {
      origSetFirstPersonHeadLook(pitchRad, yawOffsetRad);
      // In VRM normalized Head/Neck coordinates, negative X tilts chin down, positive X tilts chin up
      fpPitchOffset = THREE.MathUtils.clamp(pitchRad * 0.55, -0.45, 0.45);
      fpYawOffset = THREE.MathUtils.clamp(yawOffsetRad, -0.55, 0.55);
    };

    const origSetAnimationSpeed = rig.setAnimationSpeed;
    rig.setAnimationSpeed = (speed: number) => {
      currentAnimSpeed = Math.max(0, Math.min(2.5, speed));
      origSetAnimationSpeed(speed);
    };

    const origApplyPoseAtPhase = rig.applyPoseAtPhase;
    rig.applyPoseAtPhase = (mode: CharacterAnimationMode, phaseRad: number) => {
      origApplyPoseAtPhase(mode, phaseRad);
      const pose = evaluateCharacterGaitPose(mode, phaseRad, 1.0);
      applyGaitPose(pose);
      updateVrmPhysics(1 / 60, phaseRad * 0.15);
    };

    const origUpdateAnimation = rig.updateAnimation;
    rig.updateAnimation = (elapsedSec: number, autoRotate: boolean) => {
      const dt =
        lastElapsedSec > 0
          ? Math.max(0.001, Math.min(0.05, elapsedSec - lastElapsedSec))
          : 1 / 60;
      lastElapsedSec = elapsedSec;
      origUpdateAnimation(elapsedSec, autoRotate);
      const mode = rig.getAnimationMode();
      const defaultHz =
        mode === "run"
          ? 1.75
          : mode === "idle"
            ? 0.45
            : mode === "curtsy"
              ? 0.38
              : mode === "pose"
                ? 0.0
                : 1.05;
      const phaseRad = elapsedSec * defaultHz * Math.PI * 2 * currentAnimSpeed;
      const pose = evaluateCharacterGaitPose(mode, phaseRad, 1.0);
      applyGaitPose(pose);
      updateVrmPhysics(dt, elapsedSec);
    };

    const origDispose = rig.dispose;
    rig.dispose = () => {
      origDispose();
      twinPinkBows?.dispose();
      clayMat.dispose();
      silhouetteMat.dispose();
      pureWireframeMat.dispose();
      wireframeOverlayMat.dispose();
    };

    const resetSpringBones = () => {
      rig.rootGroup.updateMatrixWorld(true);
      vrm.springBoneManager?.reset();
    };
    (rig as unknown as { resetSpringBones?: () => void }).resetSpringBones =
      resetSpringBones;

    // Apply current finish, wireframe, bangs, and pose immediately so the first rendered frame is in a natural stance (never T-pose)
    applyFinishMode(currentFinishMode);
    setWireframeOverlay(currentWireframe);
    setBangsVisible(currentBangsVisible);
    const initialPose = evaluateCharacterGaitPose(rig.getAnimationMode(), 0, 1.0);
    applyGaitPose(initialPose);
    rig.rootGroup.updateMatrixWorld(true);
    vrm.springBoneManager?.reset();
    vrm.update(1 / 60);
    if (headRawNode) {
      headRawNode.scale.setScalar(isFirstPersonHeadHidden ? 0.0001 : 1.0);
    }
    rig.rootGroup.updateMatrixWorld(true);

    return {
      vrm,
      vrmRoot,
      applyFinishMode,
      setWireframeOverlay,
      setBangsVisible,
      applyGaitPose,
      updateVrmPhysics,
      dispose: rig.dispose,
    };
  } catch (err) {
    console.warn(`VRM load error for ${characterId}:`, err);
    return null;
  }
}

export function attachGoldiaVrmToRig(
  rig: BuiltCharacterWhitebox,
  url = GOLDIA_VRM_ASSET_URL,
): Promise<LoadedVrmAttachment | null> {
  return attachCharacterVrmToRig(rig, "goldia", url);
}

export function attachLisetteVrmToRig(
  rig: BuiltCharacterWhitebox,
  url = LISETTE_VRM_ASSET_URL,
): Promise<LoadedVrmAttachment | null> {
  return attachCharacterVrmToRig(rig, "lisette", url);
}
