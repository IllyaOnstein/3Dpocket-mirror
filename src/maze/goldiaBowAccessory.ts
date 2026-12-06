/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Goldia Twin Pink Hair Bow Accessory Loader & Placement (`goldiaBowAccessory.ts`).
 *
 * Loads `/assets/aistudio/goldia_bow.fbx` (extracted from `gift-bow_0be6016a.zip`),
 * filters out the bundled `Text` label mesh, normalizes the `Bow` mesh around its
 * knot back-center pivot, applies a vibrant sakura/rose-pink satin PBR material
 * matching Goldia's reference portrait, and attaches symmetric twin bows to both
 * sides of Goldia's VRM head/hair (`J_Bip_C_Head`).
 */

import * as THREE from "three";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { resolveRuntimeAssetUrl } from "../utils/assetUrl";

export const GOLDIA_BOW_FBX_URL = "/assets/aistudio/goldia_bow.fbx";

/**
 * Sakura/rose-pink satin ribbon color calibrated to match Goldia's reference
 * portrait (`image_006d03ff.png`), with subtle warm sheen and double-sided
 * ribbon tail rendering.
 */
export const GOLDIA_BOW_PINK_HEX = 0xe84682;
export const GOLDIA_BOW_SHEEN_HEX = 0xff94bc;
export const GOLDIA_BOW_EMISSIVE_HEX = 0x2c0716;

export interface BowPlacementConfig {
  /** Bow width scale in unscaled VRM model meters */
  scaleX: number;
  /** Bow height scale in unscaled VRM model meters */
  scaleY: number;
  /** Bow depth/thickness scale in unscaled VRM model meters */
  scaleZ: number;
  /** Local attachment position relative to `J_Bip_C_Head` raw bone (+X = Goldia's left, -X = Goldia's right) */
  positionX: number;
  positionY: number;
  positionZ: number;
  /** Pitch around X (rad) so bows hang cleanly alongside the cheeks */
  rotationX: number;
  /** Outward yaw around Y (rad) so bows face mostly forward-outward like the reference portrait */
  rotationY: number;
  /** Gentle outward roll around Z (rad) following the side hair contour */
  rotationZ: number;
}

/**
 * Calibrated against `goldia.vrm` (`J_Bip_C_Head` at [0, 1.4089, -0.0277],
 * `leftEye` at y_head=+0.066, side-hair outer contour at x ≈ ±0.112..0.118)
 * and Goldia's reference portrait (`image_006d03ff.png`) where the bow knots sit
 * beside the lower-outer eye / upper cheek, hugging the side hair with tails
 * draping down beside the jawline.
 */
export const DEFAULT_GOLDIA_BOW_PLACEMENT: BowPlacementConfig = {
  scaleX: 0.112,
  scaleY: 0.134,
  scaleZ: 0.138,
  positionX: 0.116,
  positionY: 0.058,
  positionZ: 0.036,
  rotationX: 0.08,
  rotationY: 0.54,
  rotationZ: -0.16,
};

export const GOLDIA_BOW_STORAGE_KEY = "speculum_goldia_bow_placement_v1";

export const GOLDIA_BOW_PLACEMENT_LIMITS = {
  scaleX: { min: 0.04, max: 0.24 },
  scaleY: { min: 0.04, max: 0.28 },
  scaleZ: { min: 0.04, max: 0.28 },
  positionX: { min: 0.06, max: 0.17 },
  positionY: { min: -0.02, max: 0.15 },
  positionZ: { min: -0.03, max: 0.1 },
  rotationX: { min: -0.45, max: 0.65 },
  rotationY: { min: -0.26, max: 1.32 },
  rotationZ: { min: -0.7, max: 0.45 },
} as const;

function clampBowValue(
  value: unknown,
  fallback: number,
  bounds: { min: number; max: number },
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(bounds.min, Math.min(bounds.max, value));
}

export function sanitizeGoldiaBowPlacement(
  partial?: Partial<BowPlacementConfig> | null,
): BowPlacementConfig {
  const src = partial ?? {};
  return {
    scaleX: clampBowValue(
      src.scaleX,
      DEFAULT_GOLDIA_BOW_PLACEMENT.scaleX,
      GOLDIA_BOW_PLACEMENT_LIMITS.scaleX,
    ),
    scaleY: clampBowValue(
      src.scaleY,
      DEFAULT_GOLDIA_BOW_PLACEMENT.scaleY,
      GOLDIA_BOW_PLACEMENT_LIMITS.scaleY,
    ),
    scaleZ: clampBowValue(
      src.scaleZ,
      DEFAULT_GOLDIA_BOW_PLACEMENT.scaleZ,
      GOLDIA_BOW_PLACEMENT_LIMITS.scaleZ,
    ),
    positionX: clampBowValue(
      src.positionX,
      DEFAULT_GOLDIA_BOW_PLACEMENT.positionX,
      GOLDIA_BOW_PLACEMENT_LIMITS.positionX,
    ),
    positionY: clampBowValue(
      src.positionY,
      DEFAULT_GOLDIA_BOW_PLACEMENT.positionY,
      GOLDIA_BOW_PLACEMENT_LIMITS.positionY,
    ),
    positionZ: clampBowValue(
      src.positionZ,
      DEFAULT_GOLDIA_BOW_PLACEMENT.positionZ,
      GOLDIA_BOW_PLACEMENT_LIMITS.positionZ,
    ),
    rotationX: clampBowValue(
      src.rotationX,
      DEFAULT_GOLDIA_BOW_PLACEMENT.rotationX,
      GOLDIA_BOW_PLACEMENT_LIMITS.rotationX,
    ),
    rotationY: clampBowValue(
      src.rotationY,
      DEFAULT_GOLDIA_BOW_PLACEMENT.rotationY,
      GOLDIA_BOW_PLACEMENT_LIMITS.rotationY,
    ),
    rotationZ: clampBowValue(
      src.rotationZ,
      DEFAULT_GOLDIA_BOW_PLACEMENT.rotationZ,
      GOLDIA_BOW_PLACEMENT_LIMITS.rotationZ,
    ),
  };
}

/**
 * Uniformly scales X/Y/Z bow dimensions relative to `DEFAULT_GOLDIA_BOW_PLACEMENT`
 * (or scales the current aspect ratios if already customized) while clamping to limits.
 */
export function scaleBowPlacementProportionally(
  current: BowPlacementConfig,
  targetUniformFactor: number,
): BowPlacementConfig {
  const safeFactor = Math.max(
    0.45,
    Math.min(2.0, Number.isFinite(targetUniformFactor) ? targetUniformFactor : 1),
  );
  const currentFactor =
    (current.scaleX / DEFAULT_GOLDIA_BOW_PLACEMENT.scaleX +
      current.scaleY / DEFAULT_GOLDIA_BOW_PLACEMENT.scaleY +
      current.scaleZ / DEFAULT_GOLDIA_BOW_PLACEMENT.scaleZ) /
    3;
  const ratio = currentFactor > 1e-4 ? safeFactor / currentFactor : safeFactor;
  return sanitizeGoldiaBowPlacement({
    ...current,
    scaleX: current.scaleX * ratio,
    scaleY: current.scaleY * ratio,
    scaleZ: current.scaleZ * ratio,
  });
}

export function getBowUniformScaleFactor(placement: BowPlacementConfig): number {
  return (
    (placement.scaleX / DEFAULT_GOLDIA_BOW_PLACEMENT.scaleX +
      placement.scaleY / DEFAULT_GOLDIA_BOW_PLACEMENT.scaleY +
      placement.scaleZ / DEFAULT_GOLDIA_BOW_PLACEMENT.scaleZ) /
    3
  );
}

export function loadSavedGoldiaBowPlacement(): BowPlacementConfig {
  if (typeof window === "undefined" || !window.localStorage) {
    return { ...DEFAULT_GOLDIA_BOW_PLACEMENT };
  }
  try {
    const raw = window.localStorage.getItem(GOLDIA_BOW_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_GOLDIA_BOW_PLACEMENT };
    const parsed = JSON.parse(raw) as Partial<BowPlacementConfig>;
    return sanitizeGoldiaBowPlacement(parsed);
  } catch {
    return { ...DEFAULT_GOLDIA_BOW_PLACEMENT };
  }
}

export function saveGoldiaBowPlacement(placement: BowPlacementConfig): void {
  if (typeof window === "undefined" || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(
      GOLDIA_BOW_STORAGE_KEY,
      JSON.stringify(sanitizeGoldiaBowPlacement(placement)),
    );
  } catch {
    // Ignore storage quota errors
  }
}

/** Cached raw ArrayBuffer so cloning Goldia rigs parses in memory with zero network re-fetches */
let cachedBowArrayBufferPromise: Promise<ArrayBuffer> | null = null;

export function fetchGoldiaBowBuffer(
  url = GOLDIA_BOW_FBX_URL,
): Promise<ArrayBuffer> {
  if (!cachedBowArrayBufferPromise || url !== GOLDIA_BOW_FBX_URL) {
    const resolvedUrl = resolveRuntimeAssetUrl(url);
    const p = fetch(resolvedUrl)
      .then((res) => {
        if (!res.ok) {
          throw new Error(
            `Failed to fetch Goldia bow FBX (${res.status}): ${resolvedUrl}`,
          );
        }
        return res.arrayBuffer();
      })
      .catch((err) => {
        if (url === GOLDIA_BOW_FBX_URL) {
          cachedBowArrayBufferPromise = null;
        }
        throw err;
      });
    if (url === GOLDIA_BOW_FBX_URL) {
      cachedBowArrayBufferPromise = p;
    }
    return p;
  }
  return cachedBowArrayBufferPromise;
}

// Pre-warm Goldia's bow FBX buffer in browser environments
if (typeof window !== "undefined" && typeof fetch !== "undefined") {
  void fetchGoldiaBowBuffer(GOLDIA_BOW_FBX_URL).catch(() => {});
}

export function createGoldiaPinkBowMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    name: "GoldiaPinkRibbonMat",
    color: GOLDIA_BOW_PINK_HEX,
    emissive: GOLDIA_BOW_EMISSIVE_HEX,
    emissiveIntensity: 0.08,
    roughness: 0.5,
    metalness: 0.02,
    sheen: 0.45,
    sheenRoughness: 0.48,
    sheenColor: new THREE.Color(GOLDIA_BOW_SHEEN_HEX),
    envMapIntensity: 0.38,
    side: THREE.DoubleSide,
  });
}

/**
 * Mirrors a BufferGeometry cleanly across the X axis (`x -> -x`) while reversing
 * triangle winding order so surface normals remain outward-facing.
 */
export function createMirroredXGeometry(
  sourceGeo: THREE.BufferGeometry,
): THREE.BufferGeometry {
  const geo = sourceGeo.clone();
  const pos = geo.getAttribute("position");
  if (pos) {
    for (let i = 0; i < pos.count; i++) {
      pos.setX(i, -pos.getX(i));
    }
    pos.needsUpdate = true;
  }

  const norm = geo.getAttribute("normal");
  if (norm) {
    for (let i = 0; i < norm.count; i++) {
      norm.setX(i, -norm.getX(i));
    }
    norm.needsUpdate = true;
  }

  const index = geo.getIndex();
  if (index) {
    const arr = index.array;
    for (let i = 0; i + 2 < arr.length; i += 3) {
      const tmp = arr[i + 1];
      arr[i + 1] = arr[i + 2];
      arr[i + 2] = tmp;
    }
    index.needsUpdate = true;
  } else if (pos) {
    // Non-indexed geometry: swap vertices (i+1, i+2) for every triangle across all attributes
    const attrNames = Object.keys(geo.attributes);
    for (const name of attrNames) {
      const attr = geo.getAttribute(name);
      if (!attr) continue;
      const itemSize = attr.itemSize;
      for (let i = 0; i + 2 < attr.count; i += 3) {
        for (let k = 0; k < itemSize; k++) {
          const idx1 = (i + 1) * itemSize + k;
          const idx2 = (i + 2) * itemSize + k;
          const tmp = attr.array[idx1];
          (attr.array as Float32Array)[idx1] = attr.array[idx2];
          (attr.array as Float32Array)[idx2] = tmp;
        }
      }
      attr.needsUpdate = true;
    }
  }

  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

export interface NormalizedBowMeshResult {
  /** Normalized `Bow` geometry baked in meter-scale centered on the knot back-center */
  normalizedGeometry: THREE.BufferGeometry;
  /** Original FBX max span before normalization */
  rawSpan: number;
}

/**
 * Extracts ONLY the `"Bow"` mesh from the parsed FBX group (excluding `"Text"`),
 * bakes its FBX node transform (`rot = [-π/2, 0, 0], scale = 100`) into a clean
 * unit-span geometry centered at the back of the ribbon knot `(0, 0, 0)`.
 */
export function extractNormalizedBowGeometry(
  fbxGroup: THREE.Group,
): NormalizedBowMeshResult {
  fbxGroup.updateMatrixWorld(true);

  let bowMesh: THREE.Mesh | null = null;
  fbxGroup.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      if (mesh.name === "Bow") {
        bowMesh = mesh;
      } else if (!bowMesh && mesh.name !== "Text") {
        bowMesh = mesh;
      }
    }
  });

  if (!bowMesh) {
    throw new Error("Could not find 'Bow' mesh inside FBX model");
  }

  const foundMesh: THREE.Mesh = bowMesh;
  let bakedGeo = foundMesh.geometry.clone();
  bakedGeo.applyMatrix4(foundMesh.matrixWorld);
  // Strip flat split normals before merging coincident vertices so ribbon folds shade smoothly
  bakedGeo.deleteAttribute("normal");
  bakedGeo = mergeVertices(bakedGeo, 1e-4);
  bakedGeo.computeBoundingBox();

  const box = bakedGeo.boundingBox;
  if (!box) {
    throw new Error("Failed to compute bounding box for Bow geometry");
  }

  const size = new THREE.Vector3();
  box.getSize(size);
  const rawSpan = Math.max(size.x, size.y, size.z, 1e-4);

  // Align the back-center of the bow knot to (0, 0, 0):
  // In baked FBX coords: x center ≈ 0, knot y ≈ +6.5, flat back z ≈ -5.2
  const centerX = (box.min.x + box.max.x) * 0.5;
  const knotY = box.min.y + size.y * 0.695;
  const backZ = box.min.z + size.z * 0.04;

  bakedGeo.translate(-centerX, -knotY, -backZ);
  const invSpan = 1 / rawSpan;
  bakedGeo.scale(invSpan, invSpan, invSpan);
  bakedGeo.computeVertexNormals();
  bakedGeo.computeBoundingBox();
  bakedGeo.computeBoundingSphere();

  return {
    normalizedGeometry: bakedGeo,
    rawSpan,
  };
}

export interface BuiltTwinHairBows {
  containerGroup: THREE.Group;
  leftBowMesh: THREE.Mesh;
  rightBowMesh: THREE.Mesh;
  pinkMaterial: THREE.MeshPhysicalMaterial;
  updatePlacement: (placement: BowPlacementConfig) => void;
  dispose: () => void;
}

export function applyTwinBowPlacement(
  containerGroup: THREE.Group,
  leftBowMesh: THREE.Mesh,
  rightBowMesh: THREE.Mesh,
  placement: BowPlacementConfig,
): void {
  const safe = sanitizeGoldiaBowPlacement(placement);

  leftBowMesh.scale.set(safe.scaleX, safe.scaleY, safe.scaleZ);
  leftBowMesh.position.set(safe.positionX, safe.positionY, safe.positionZ);
  leftBowMesh.rotation.order = "YXZ";
  leftBowMesh.rotation.set(safe.rotationX, safe.rotationY, safe.rotationZ);

  rightBowMesh.scale.set(safe.scaleX, safe.scaleY, safe.scaleZ);
  rightBowMesh.position.set(-safe.positionX, safe.positionY, safe.positionZ);
  rightBowMesh.rotation.order = "YXZ";
  rightBowMesh.rotation.set(safe.rotationX, -safe.rotationY, -safe.rotationZ);

  containerGroup.updateMatrixWorld(true);
}

/**
 * Builds symmetric left/right pink bow meshes from a parsed FBX group using
 * `DEFAULT_GOLDIA_BOW_PLACEMENT`.
 */
export function buildTwinPinkBowsFromFbxGroup(
  fbxGroup: THREE.Group,
  placement: BowPlacementConfig = DEFAULT_GOLDIA_BOW_PLACEMENT,
): BuiltTwinHairBows {
  const { normalizedGeometry } = extractNormalizedBowGeometry(fbxGroup);
  const mirroredGeometry = createMirroredXGeometry(normalizedGeometry);
  const pinkMaterial = createGoldiaPinkBowMaterial();

  const containerGroup = new THREE.Group();
  containerGroup.name = "GoldiaTwinPinkHairBows";

  const leftBowMesh = new THREE.Mesh(normalizedGeometry, pinkMaterial);
  leftBowMesh.name = "GoldiaLeftHairBow";
  leftBowMesh.frustumCulled = false;
  leftBowMesh.castShadow = false;
  leftBowMesh.receiveShadow = false;

  const rightBowMesh = new THREE.Mesh(mirroredGeometry, pinkMaterial);
  rightBowMesh.name = "GoldiaRightHairBow";
  rightBowMesh.frustumCulled = false;
  rightBowMesh.castShadow = false;
  rightBowMesh.receiveShadow = false;

  containerGroup.add(leftBowMesh, rightBowMesh);

  const updatePlacement = (nextPlacement: BowPlacementConfig) => {
    applyTwinBowPlacement(
      containerGroup,
      leftBowMesh,
      rightBowMesh,
      nextPlacement,
    );
  };
  updatePlacement(placement);

  return {
    containerGroup,
    leftBowMesh,
    rightBowMesh,
    pinkMaterial,
    updatePlacement,
    dispose: () => {
      normalizedGeometry.dispose();
      mirroredGeometry.dispose();
      pinkMaterial.dispose();
    },
  };
}

/**
 * Fetches & parses `/assets/aistudio/goldia_bow.fbx`, builds the twin pink hair bows,
 * and attaches them directly onto Goldia's `headRawNode` (`J_Bip_C_Head`) so they
 * follow her head gait, mirror reflections, and first-person head culling cleanly.
 */
export async function attachGoldiaTwinPinkBowsToHead(
  headRawNode: THREE.Object3D,
  url = GOLDIA_BOW_FBX_URL,
  placement: BowPlacementConfig = DEFAULT_GOLDIA_BOW_PLACEMENT,
): Promise<BuiltTwinHairBows | null> {
  if (typeof window === "undefined" || typeof fetch === "undefined") {
    return null;
  }

  try {
    const buffer = await fetchGoldiaBowBuffer(url);
    const loader = new FBXLoader();
    const fbxGroup = loader.parse(buffer.slice(0), "");
    const built = buildTwinPinkBowsFromFbxGroup(fbxGroup, placement);

    // Remove any existing twin bow group if re-attaching
    const prev = headRawNode.children.filter(
      (c) => c.name === "GoldiaTwinPinkHairBows",
    );
    for (const old of prev) {
      headRawNode.remove(old);
    }

    headRawNode.add(built.containerGroup);
    headRawNode.updateMatrixWorld(true);
    return built;
  } catch (err) {
    console.warn("Failed to attach Goldia twin pink hair bows:", err);
    return null;
  }
}
