/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Interactive 3D Dream Mirror Labyrinth WebGL Viewport (`MirrorLabyrinthCanvas.tsx`).
 * Implements:
 * - Software WebGL Guard (`isSoftwareGl`) & Radeon 780M iGPU performance optimizations
 * - Studio `RoomEnvironment` + `PMREMGenerator` metallic/glass reflections
 * - Smooth exponential camera damping (`1 - Math.exp(-k * dt)`) across all camera presets
 * - Full First-Person Labyrinth Walking Mode (`activePresetId === "firstperson"`):
 *   - Eye-level camera with 360° mouse drag look, optional Pointer Lock, and Q/E / Arrow turning
 *   - WASD / Arrow Keys & On-Screen Pad walking with wall-sliding collision against corridor mirrors
 *   - Smooth bilinear elevation tracking across terraced stairs + subtle walking head-bob
 *   - Warm handheld lantern light illuminating nearby golden mirror frames and roses
 * - Progressive Offline High-Res Super-Sampled Render & PNG Export
 */

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import {
  createLabyrinthMaterials,
  disposeMap224FloorTextures,
  loadMap224FloorTextures,
} from "../maze/materials";
import {
  buildLabyrinthScene,
  disposeCathedralWindowGlbGeometries,
  disposeEnvPropsGlbGeometries,
  disposeFloorKitGlbGeometries,
  disposeOrnateMirrorGlbGeometries,
  loadCathedralWindowGlbGeometries,
  loadEnvPropsGlbGeometries,
  loadFloorKitGlbGeometries,
  loadHarpaeWindowGlbGeometries,
  loadHeroMirrorGlbGeometries,
  loadOrnateMirrorGlbGeometries,
} from "../maze/geometryBuilders";
import {
  AtmospherePresetId,
  createLabyrinthLighting,
} from "../maze/lightingRig";
import {
  getNebulaAtmosphereTintRgb,
  shouldForcePlanarReflectionRefresh,
} from "../maze/nebulaAtmosphere";
import { CAMERA_PRESETS } from "../maze/labyrinthData";
import {
  FP_CHARACTER_SCALE,
  FP_DEFAULT_FOV,
  PLAYER_COLLISION_RADIUS,
  PLAYER_WALK_SPEED,
  PLAYER_SPRINT_MULTIPLIER,
  PLAYER_TURN_SPEED,
  FIRST_PERSON_SPAWNS,
  MirrorReflectionTuningParams,
  DEFAULT_MIRROR_REFLECTION_TUNING,
  sanitizeMirrorReflectionTuning,
  computeNextFirstPersonFov,
  resolveFirstPersonStep,
  getSmoothFloorElevation,
  getCharacterGroundHeight,
  computeGoldiaFirstPersonState,
  computeMirrorReflectedGoldiaTransform,
  worldToTileClamped,
  findNearestWalkableWorldPos,
} from "../maze/firstPersonController";
import {
  HorrorProximityState,
  HorrorSoundEngine,
  LisetteCloneHudInfo,
  computeHorrorProximity,
} from "../maze/horrorAudioEngine";
import {
  BuiltCharacterWhitebox,
  CharacterAnimationMode,
  CharacterModelId,
  ClayFinishMode,
  TurnaroundViewId,
  TURNAROUND_CAMERA_VIEWS,
  buildCharacterWhitebox,
} from "../maze/characterWhitebox";
import { attachCharacterVrmToRig } from "../maze/vrmLisetteLoader";
import {
  BowPlacementConfig,
  DEFAULT_GOLDIA_BOW_PLACEMENT,
  sanitizeGoldiaBowPlacement,
} from "../maze/goldiaBowAccessory";
import { LisetteHorrorChaseDirector } from "../maze/lisetteHorrorChase";
import { bgmManager, resolveBgmTrackForState } from "../maze/bgmManager";
import {
  DEFAULT_UI_LANGUAGE,
  UiLanguage,
  UI_TEXT,
  t,
} from "../i18n/translations";

export type VirtualMoveCommand =
  | "forward"
  | "backward"
  | "strafeLeft"
  | "strafeRight"
  | "turnLeft"
  | "turnRight"
  | null;

export interface FirstPersonTeleportTarget {
  worldX: number;
  worldZ: number;
  yaw?: number;
  pitch?: number;
  seq: number;
}

export interface ExplorerPose {
  tile: [number, number];
  worldX: number;
  worldZ: number;
  yaw: number;
  activeClones?: readonly LisetteCloneHudInfo[];
}

interface MirrorLabyrinthCanvasProps {
  activePresetId: string;
  atmosphere: AtmospherePresetId;
  isHorrorMode: boolean;
  isHorrorMuted: boolean;
  qualityTier: "780m" | "high" | "offline";
  showForegroundFrame: boolean;
  offlineRenderTrigger: number;
  onOfflineRenderComplete: (dataUrl: string) => void;
  onExplorerTileChange: (tile: [number, number]) => void;
  onExplorerPoseChange?: (pose: ExplorerPose) => void;
  onHorrorProximityChange?: (prox: HorrorProximityState) => void;
  onLisetteContactHit?: (hits: number) => void;
  isHorrorGameOver?: boolean;
  virtualMoveCommand?: VirtualMoveCommand;
  teleportTarget?: FirstPersonTeleportTarget | null;
  summonWaveTrigger?: number;
  brightness?: number;
  whiteboxView?: TurnaroundViewId;
  clayFinish?: ClayFinishMode;
  showWireframeOverlay?: boolean;
  showFrontBangs?: boolean;
  turntableAngleDeg?: number;
  autoRotateTurntable?: boolean;
  characterAnimMode?: CharacterAnimationMode;
  characterAnimSpeed?: number;
  showSkeletonOverlay?: boolean;
  characterModelId?: CharacterModelId;
  mirrorTuning?: MirrorReflectionTuningParams;
  bowPlacement?: BowPlacementConfig;
  onCharacterVrmStatusChange?: (status: {
    loading: boolean;
    characterId: CharacterModelId;
  }) => void;
  uiLang?: UiLanguage;
  isGuiVisible?: boolean;
}

// Pre-allocated module-scope math helpers (Zero GC in render loop)
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDelta = new THREE.Vector3();

export const MirrorLabyrinthCanvas: React.FC<MirrorLabyrinthCanvasProps> = ({
  activePresetId,
  atmosphere,
  isHorrorMode,
  isHorrorMuted,
  qualityTier,
  showForegroundFrame,
  offlineRenderTrigger,
  onOfflineRenderComplete,
  onExplorerTileChange,
  onExplorerPoseChange,
  onHorrorProximityChange,
  onLisetteContactHit,
  isHorrorGameOver = false,
  virtualMoveCommand = null,
  teleportTarget = null,
  summonWaveTrigger = 0,
  brightness = 1.0,
  whiteboxView = "perspective",
  clayFinish = "clay",
  showWireframeOverlay = false,
  showFrontBangs = true,
  turntableAngleDeg = 0,
  autoRotateTurntable = false,
  characterAnimMode = "walk",
  characterAnimSpeed = 1.0,
  showSkeletonOverlay = false,
  characterModelId = "goldia",
  mirrorTuning = DEFAULT_MIRROR_REFLECTION_TUNING,
  bowPlacement = DEFAULT_GOLDIA_BOW_PLACEMENT,
  onCharacterVrmStatusChange,
  uiLang = DEFAULT_UI_LANGUAGE,
  isGuiVisible = false,
}) => {
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const contactFlashOverlayRef = useRef<HTMLDivElement>(null);
  const [isPointerLocked, setIsPointerLocked] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [initError, setInitError] = useState<string | null>(null);
  const [initKey, setInitKey] = useState<number>(0);

  // Store mutable refs so React UI updates never tear down the WebGL context
  const stateRef = useRef({
    activePresetId,
    atmosphere,
    isHorrorMode,
    isHorrorMuted,
    isHorrorGameOver,
    qualityTier,
    showForegroundFrame,
    virtualMoveCommand,
    brightness,
    whiteboxView,
    clayFinish,
    showWireframeOverlay,
    showFrontBangs,
    turntableAngleDeg,
    autoRotateTurntable,
    characterAnimMode,
    characterAnimSpeed,
    showSkeletonOverlay,
    characterModelId,
    mirrorTuning: sanitizeMirrorReflectionTuning(mirrorTuning),
    bowPlacement: sanitizeGoldiaBowPlacement(bowPlacement),
    isTransitioning: false,
    desiredPos: new THREE.Vector3(-2.0, -4.82, 3.35),
    desiredLook: new THREE.Vector3(-2.0, -5.26, -0.5),
    desiredFov: FP_DEFAULT_FOV,
    fpZoomFov: FP_DEFAULT_FOV,
    explorerTile: [37, 43] as [number, number],
    // First-person walker state
    fpX: FIRST_PERSON_SPAWNS[0].worldX,
    fpZ: FIRST_PERSON_SPAWNS[0].worldZ,
    fpFloorY: getSmoothFloorElevation(
      FIRST_PERSON_SPAWNS[0].worldX,
      FIRST_PERSON_SPAWNS[0].worldZ,
    ),
    fpYaw: FIRST_PERSON_SPAWNS[0].yaw,
    fpPitch: FIRST_PERSON_SPAWNS[0].pitch,
    fpWalkPhase: 0,
    fpBobWeight: 0,
    fpMousePaused: false,
    hasLastMousePos: false,
    forceFirstPersonCull: true,
    forceReflectionRefresh: true,
    vrmAttachSeq: 0,
    pendingVrmReadyClear: null as {
      characterId: CharacterModelId;
      seq: number;
    } | null,
    horrorVrmLoading: false,
    pendingHorrorVrmClear: false,
    lastPoseX: -9999,
    lastPoseZ: -9999,
    lastPoseYaw: -9999,
    terrorLevel: 0.35,
    lastTriggeredAnomalyName: "",
    contactShockIntensity: 0,
    hasFirstLisetteAppearedInHorror: false,
  });

  stateRef.current.virtualMoveCommand = virtualMoveCommand;
  stateRef.current.isHorrorGameOver = isHorrorGameOver;

  const callbacksRef = useRef({
    onOfflineRenderComplete,
    onExplorerTileChange,
    onExplorerPoseChange,
    onHorrorProximityChange,
    onLisetteContactHit,
    onCharacterVrmStatusChange,
  });
  callbacksRef.current = {
    onOfflineRenderComplete,
    onExplorerTileChange,
    onExplorerPoseChange,
    onHorrorProximityChange,
    onLisetteContactHit,
    onCharacterVrmStatusChange,
  };

  // Scene object references for imperative updates
  const sceneHandlesRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    foregroundGroup: THREE.Group;
    cathedralGroup: THREE.Group;
    godRaysGroup: THREE.Group;
    rotundaCardinalMirrorsGroup: THREE.Group;
    skyCanopyMirrorsGroup: THREE.Group;
    fpLanternLight: THREE.PointLight;
    applyAtmospherePreset: (
      p: AtmospherePresetId,
      s: THREE.Scene,
      r: THREE.WebGLRenderer,
      isFirstPerson?: boolean,
      brightnessMultiplier?: number,
    ) => void;
    setHorrorMaterials: (enabled: boolean, terrorLevel?: number) => void;
    setAtmosphereVisuals: (
      tintRgb: readonly [number, number, number],
      brightnessMultiplier: number,
    ) => void;
    setRotundaHorrorState: (horrorAmount: number, elapsedTime: number) => void;
    restoreFullSceneVisibility: () => void;
    updateRotundaReflections: (
      renderer: THREE.WebGLRenderer,
      scene: THREE.Scene,
      mainCamera: THREE.PerspectiveCamera,
      enableReflections?: boolean,
      onBeforeReflectionRender?: () => void,
      onAfterReflectionRender?: () => void,
      forceRefresh?: boolean,
      onBeforeMirrorPass?: (
        mirrorPlanePoint: THREE.Vector3,
        mirrorNormal: THREE.Vector3,
        isCharacterOnlyMirror: boolean,
      ) => void,
    ) => void;
    invalidateReflections: () => void;
    soundEngine: HorrorSoundEngine;
    characterWhitebox: BuiltCharacterWhitebox;
    lisetteChaseDirector: LisetteHorrorChaseDirector;
    studioClayLightsGroup: THREE.Group;
    stepSimulation: () => boolean;
    requestRender: () => void;
    requestCanvasPointerLock: () => void;
    isSoftwareGl: boolean;
  } | null>(null);

  // Initialize Three.js WebGLRenderer and Scene once (deferred by 1 frame so loading UI paints immediately)
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    let cancelled = false;
    let cleanupScene: (() => void) | null = null;

    const initTimer = window.setTimeout(async () => {
      if (cancelled) return;

      const [
        ornateMirrorAssets,
        heroMirrorAssets,
        cathedralWindowAssets,
        harpaeWindowAssets,
        floorKitAssets,
        envPropsAssets,
        map224FloorTextures,
      ] = await Promise.all([
        loadOrnateMirrorGlbGeometries(),
        loadHeroMirrorGlbGeometries(),
        loadCathedralWindowGlbGeometries(),
        loadHarpaeWindowGlbGeometries(),
        loadFloorKitGlbGeometries(),
        loadEnvPropsGlbGeometries(),
        loadMap224FloorTextures(),
      ]);
      if (cancelled) {
        disposeOrnateMirrorGlbGeometries(ornateMirrorAssets, true);
        disposeOrnateMirrorGlbGeometries(heroMirrorAssets, true);
        disposeCathedralWindowGlbGeometries(cathedralWindowAssets, true);
        disposeCathedralWindowGlbGeometries(harpaeWindowAssets, true);
        disposeFloorKitGlbGeometries(floorKitAssets);
        disposeEnvPropsGlbGeometries(envPropsAssets, true);
        disposeMap224FloorTextures(map224FloorTextures);
        return;
      }

      // 1. Software WebGL Guard (detect SwiftShader / llvmpipe / software rasterizer)
      const isSoftwareGl = (() => {
        try {
          const probeCanvas = document.createElement("canvas");
          const gl =
            probeCanvas.getContext("webgl2") || probeCanvas.getContext("webgl");
          if (!gl) return true;
          const ext = gl.getExtension("WEBGL_debug_renderer_info");
          const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
          const gpu = String(gl.getParameter(param));
          gl.getExtension("WEBGL_lose_context")?.loseContext();
          return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
        } catch {
          return true;
        }
      })();

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: !isSoftwareGl,
          stencil: false,
          preserveDrawingBuffer: true,
          powerPreference: "high-performance",
        });
      } catch {
        try {
          renderer = new THREE.WebGLRenderer({
            antialias: false,
            stencil: false,
            preserveDrawingBuffer: true,
            powerPreference: "default",
          });
        } catch {
          setInitError(
            "未能初始化 WebGL 3D 渲染器，请检查浏览器是否已启用硬件加速。",
          );
          setIsLoading(false);
          return;
        }
      }
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.setPixelRatio(1);
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      // Static Shadow Map Caching: All labyrinth geometry & the directional keyLight are 100% static.
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = true;
      renderer.domElement.setAttribute("data-testid", "labyrinth-canvas");

      container.innerHTML = "";
      container.appendChild(renderer.domElement);

      // 2. Scene & Studio RoomEnvironment Reflections
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x0d0e1c);
      scene.fog = new THREE.FogExp2(0x0d0e1c, 0.0075);

      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envRoomScene = new RoomEnvironment();
      const envRenderTarget = pmremGenerator.fromScene(envRoomScene, 0.04);
      const envTexture = envRenderTarget.texture;
      scene.environment = envTexture;
      envRoomScene.dispose();
      pmremGenerator.dispose();

      // 3. Camera & OrbitControls
      const initialPreset =
        CAMERA_PRESETS.find((p) => p.id === stateRef.current.activePresetId) ??
        CAMERA_PRESETS[0];
      const camera = new THREE.PerspectiveCamera(
        initialPreset.fov,
        window.innerWidth / window.innerHeight,
        0.15,
        240,
      );
      camera.position.set(...initialPreset.position);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(...initialPreset.target);
      if (stateRef.current.activePresetId === "whitebox") {
        const viewCfg =
          TURNAROUND_CAMERA_VIEWS[stateRef.current.whiteboxView] ??
          TURNAROUND_CAMERA_VIEWS.perspective;
        camera.position.set(
          -2.0 + viewCfg.offset[0],
          -5.76 + viewCfg.offset[1],
          -0.5 + viewCfg.offset[2],
        );
        controls.target.set(
          -2.0 + viewCfg.targetOffset[0],
          -5.76 + viewCfg.targetOffset[1],
          -0.5 + viewCfg.targetOffset[2],
        );
        camera.fov = viewCfg.fov;
        camera.updateProjectionMatrix();
        stateRef.current.desiredPos.copy(camera.position);
        stateRef.current.desiredLook.copy(controls.target);
        stateRef.current.desiredFov = viewCfg.fov;
        stateRef.current.isTransitioning = false;
      }
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.06;
      controls.maxDistance = 135;
      controls.minDistance = 0.25;
      controls.maxPolarAngle = Math.PI * 0.495;
      controls.update();

      // 4. Build Procedural PBR Materials, 79x80 Labyrinth Geometry & Studio Lighting
      const materials = createLabyrinthMaterials(renderer, map224FloorTextures);
      const built = buildLabyrinthScene(
        materials,
        isSoftwareGl,
        ornateMirrorAssets,
        cathedralWindowAssets,
        floorKitAssets,
        envPropsAssets,
        heroMirrorAssets,
        harpaeWindowAssets,
      );
      disposeOrnateMirrorGlbGeometries(ornateMirrorAssets);
      disposeOrnateMirrorGlbGeometries(heroMirrorAssets);
      disposeCathedralWindowGlbGeometries(cathedralWindowAssets);
      disposeCathedralWindowGlbGeometries(harpaeWindowAssets);
      disposeFloorKitGlbGeometries(floorKitAssets);
      disposeEnvPropsGlbGeometries(envPropsAssets);
      scene.add(built.rootGroup);
      scene.add(built.foregroundGroup);
      scene.add(built.godRaysGroup);

      const lighting = createLabyrinthLighting(scene, isSoftwareGl);
      const initIsFp = stateRef.current.activePresetId === "firstperson";
      const initHorror = stateRef.current.isHorrorMode;
      lighting.applyAtmospherePreset(
        initHorror ? "horror" : stateRef.current.atmosphere,
        scene,
        renderer,
        initIsFp,
        stateRef.current.brightness,
      );
      materials.setHorrorMode(initHorror, stateRef.current.terrorLevel);
      materials.setAtmosphereVisuals(
        getNebulaAtmosphereTintRgb(
          initHorror ? "horror" : stateRef.current.atmosphere,
        ),
        stateRef.current.brightness,
      );
      built.setRotundaHorrorState(initHorror ? 0.75 : 0.0, 0);
      if (stateRef.current.activePresetId === "whitebox" && !initHorror) {
        lighting.rotundaLight.intensity = 2.4 * stateRef.current.brightness;
      }

      // Warm handheld lantern PointLight active in First-Person mode to illuminate nearby gold mirrors & roses
      // Keep visible = true permanently and toggle intensity (0 vs 3.8) so Three.js never recompiles PBR shaders!
      const fpLanternLight = new THREE.PointLight(
        0xffdfa0,
        initIsFp ? (initHorror ? 3.9 : 0.95) * stateRef.current.brightness : 0.0,
        16.0,
        1.25,
      );
      fpLanternLight.castShadow = false;
      fpLanternLight.visible = true;
      scene.add(fpLanternLight);

      // 4b. Sculpted 3D Character Model (Goldia VRM Protagonist)
      const characterWhitebox = buildCharacterWhitebox(
        stateRef.current.characterModelId,
      );
      characterWhitebox.rootGroup.position.set(-2.0, -5.76, -0.5);
      characterWhitebox.setFinishMode(
        initIsFp ? "painted" : stateRef.current.clayFinish,
      );
      characterWhitebox.setWireframeOverlay(
        initIsFp ? false : stateRef.current.showWireframeOverlay,
      );
      characterWhitebox.setBangsVisible(stateRef.current.showFrontBangs);
      characterWhitebox.setTurntableAngle(
        THREE.MathUtils.degToRad(stateRef.current.turntableAngleDeg),
      );
      characterWhitebox.setAnimationMode(
        initIsFp ? "idle" : stateRef.current.characterAnimMode,
      );
      characterWhitebox.setAnimationSpeed(stateRef.current.characterAnimSpeed);
      characterWhitebox.setSkeletonVisible(
        initIsFp ? false : stateRef.current.showSkeletonOverlay,
      );
      characterWhitebox.setFirstPersonHeadHidden(initIsFp);
      const initCharId = stateRef.current.characterModelId;
      const initAttachSeq = ++stateRef.current.vrmAttachSeq;
      callbacksRef.current.onCharacterVrmStatusChange?.({
        loading: true,
        characterId: initCharId,
      });
      void attachCharacterVrmToRig(
        characterWhitebox,
        initCharId,
        undefined,
        stateRef.current.bowPlacement,
      )
        .then(() => {
          if (
            cancelled ||
            stateRef.current.characterModelId !== initCharId ||
            stateRef.current.vrmAttachSeq !== initAttachSeq
          ) {
            return;
          }
          const curIsFp = stateRef.current.activePresetId === "firstperson";
          characterWhitebox.setFinishMode(
            curIsFp ? "painted" : stateRef.current.clayFinish,
          );
          characterWhitebox.setWireframeOverlay(
            curIsFp ? false : stateRef.current.showWireframeOverlay,
          );
          characterWhitebox.setBangsVisible(stateRef.current.showFrontBangs);
          characterWhitebox.setGoldiaBowPlacement?.(
            stateRef.current.bowPlacement,
          );
          characterWhitebox.setAnimationMode(
            curIsFp ? "idle" : stateRef.current.characterAnimMode,
          );
          characterWhitebox.setAnimationSpeed(
            stateRef.current.characterAnimSpeed,
          );
          characterWhitebox.setFirstPersonHeadHidden(curIsFp);
          if (!curIsFp && !stateRef.current.autoRotateTurntable) {
            characterWhitebox.setTurntableAngle(
              THREE.MathUtils.degToRad(stateRef.current.turntableAngleDeg),
            );
          }
          characterWhitebox.rootGroup.updateMatrixWorld(true);
          stateRef.current.forceReflectionRefresh = true;
          built.invalidateReflections();
          stateRef.current.pendingVrmReadyClear = {
            characterId: initCharId,
            seq: initAttachSeq,
          };
          sceneHandlesRef.current?.requestRender();
        })
        .catch(() => {
          if (
            !cancelled &&
            stateRef.current.vrmAttachSeq === initAttachSeq
          ) {
            stateRef.current.pendingVrmReadyClear = null;
            if (!stateRef.current.horrorVrmLoading) {
              callbacksRef.current.onCharacterVrmStatusChange?.({
                loading: false,
                characterId: initCharId,
              });
            }
          }
        });
      (window as unknown as Record<string, unknown>).__CHARACTER_RIG__ =
        characterWhitebox;
      scene.add(characterWhitebox.rootGroup);

      // 4c. Lisette Horror Mirror Emergence & Unidirectional Chase Director (3-Clone Pool)
      const lisetteChaseDirector = new LisetteHorrorChaseDirector();
      lisetteChaseDirector.setOnVrmReadyCallback(() => {
        if (cancelled) return;
        stateRef.current.forceReflectionRefresh = true;
        built.invalidateReflections();
        if (lisetteChaseDirector.isPrimaryVrmReady()) {
          stateRef.current.horrorVrmLoading = false;
          stateRef.current.pendingHorrorVrmClear = true;
        }
        sceneHandlesRef.current?.requestRender();
      });
      lisetteChaseDirector.setEnabled(stateRef.current.isHorrorMode);
      bgmManager.setTrack(
        resolveBgmTrackForState(stateRef.current.isHorrorMode, false),
      );
      if (
        stateRef.current.isHorrorMode &&
        !lisetteChaseDirector.isPrimaryVrmReady()
      ) {
        stateRef.current.horrorVrmLoading = true;
        callbacksRef.current.onCharacterVrmStatusChange?.({
          loading: true,
          characterId: "lisette",
        });
      }
      (window as unknown as Record<string, unknown>).__LISETTE_CHASE__ =
        lisetteChaseDirector;
      scene.add(lisetteChaseDirector.rootGroup);

      // Dedicated 3-Point Character Key/Fill/Rim Lighting Rig defined in Goldia-local coordinates
      // so it follows Goldia in First-Person & Orbit modes and illuminates her face & dress in every mirror reflection!
      const studioClayLightsGroup = new THREE.Group();
      studioClayLightsGroup.position.set(-2.0, -5.76, -0.5);
      const keyClayLight = new THREE.PointLight(0xfff2de, 0.52, 8.0, 1.4);
      keyClayLight.position.set(0.85, 1.85, 1.55);
      const fillClayLight = new THREE.PointLight(0xbfd4ff, 0.28, 8.0, 1.4);
      fillClayLight.position.set(-0.95, 1.35, 1.45);
      const rimClayLight = new THREE.PointLight(0xffdfba, 0.38, 8.0, 1.4);
      rimClayLight.position.set(0.0, 2.05, -1.45);
      studioClayLightsGroup.add(keyClayLight, fillClayLight, rimClayLight);
      scene.add(studioClayLightsGroup);

      // In initial "whitebox" mode, hide the 4 cardinal bridge mirrors so FRONT/SIDE/BACK turnaround views are 100% unobstructed
      built.rotundaCardinalMirrorsGroup.visible =
        stateRef.current.activePresetId !== "whitebox";
      built.foregroundGroup.visible =
        !initHorror &&
        stateRef.current.showForegroundFrame &&
        stateRef.current.activePresetId === "panoramic";
      built.skyCanopyMirrorsGroup.visible =
        !initHorror &&
        stateRef.current.activePresetId !== "panoramic" &&
        stateRef.current.activePresetId !== "orthographic";
      built.cathedralGroup.visible =
        !initHorror && stateRef.current.activePresetId !== "orthographic";
      built.godRaysGroup.visible =
        !initHorror && stateRef.current.activePresetId !== "orthographic";
      controls.enabled = !initIsFp;

      if (stateRef.current.activePresetId === "whitebox") {
        built.updateFirstPersonCulling(-2.0, -4.5, 1.5, 0, 0, -1, true);
      } else if (initIsFp) {
        const initFp = computeGoldiaFirstPersonState({
          fpX: stateRef.current.fpX,
          fpZ: stateRef.current.fpZ,
          fpFloorY: stateRef.current.fpFloorY,
          fpYaw: stateRef.current.fpYaw,
          fpPitch: stateRef.current.fpPitch,
          fpWalkPhase: 0,
          fpBobWeight: 0,
          isMoving: false,
          isSprinting: false,
        });
        camera.position.set(initFp.eyeX, initFp.eyeY, initFp.eyeZ);
        controls.target.set(
          initFp.eyeX + initFp.lookDirX * 2.0,
          initFp.eyeY + initFp.lookDirY * 2.0,
          initFp.eyeZ + initFp.lookDirZ * 2.0,
        );
        camera.lookAt(controls.target);
        characterWhitebox.pedestalGroup.visible = false;
        characterWhitebox.rootGroup.position.set(
          stateRef.current.fpX,
          initFp.groundY,
          stateRef.current.fpZ,
        );
        characterWhitebox.characterGroup.scale.setScalar(FP_CHARACTER_SCALE);
        characterWhitebox.characterGroup.rotation.set(0, initFp.bodyYaw, 0);
        studioClayLightsGroup.position.set(
          stateRef.current.fpX,
          initFp.groundY,
          stateRef.current.fpZ,
        );
        studioClayLightsGroup.rotation.set(0, initFp.bodyYaw, 0);
        built.updateFirstPersonCulling(
          initFp.eyeX,
          initFp.eyeY,
          initFp.eyeZ,
          initFp.lookDirX,
          initFp.lookDirY,
          initFp.lookDirZ,
          true,
        );
      }

      // Pre-compute static scene-wide world matrices once and disable per-frame scene graph traversal
      scene.updateMatrixWorld(true);
      scene.matrixWorldAutoUpdate = false;

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setInitError("WebGL 显卡上下文丢失（页面可能在后台休眠或显卡重置）。请点击下方按钮重新恢复 3D 迷宫。");
    };
    const onContextRestored = () => {
      setInitError(null);
      renderer.shadowMap.needsUpdate = true;
      requestRender();
    };
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);
    renderer.domElement.addEventListener(
      "webglcontextrestored",
      onContextRestored,
    );

    // 5. Robust Keyboard & Mouse State for First-Person Walking & Orbit Pan
    //    Supports physical scancodes (e.code), character keys (e.key including full-width),
    //    and virtual keyCodes (e.keyCode) so Chinese IME, CapsLock, and non-QWERTY layouts
    //    never break WASD movement, and missed keyup events never freeze opposing axes.
    interface KeyPressEntry {
      order: number;
      lastEventAt: number;
      isIme: boolean;
      consumed: boolean;
    }
    const pressedKeys = new Map<string, KeyPressEntry>();
    let keyPressSeq = 0;

    const OPPOSING_KEYS: Record<string, readonly string[]> = {
      KeyW: ["KeyS", "ArrowDown"],
      ArrowUp: ["KeyS", "ArrowDown"],
      KeyS: ["KeyW", "ArrowUp"],
      ArrowDown: ["KeyW", "ArrowUp"],
      KeyA: ["KeyD", "ArrowRight"],
      ArrowLeft: ["KeyD", "ArrowRight", "KeyE"],
      KeyD: ["KeyA", "ArrowLeft"],
      ArrowRight: ["KeyA", "ArrowLeft", "KeyQ"],
      KeyQ: ["KeyE", "ArrowRight"],
      KeyE: ["KeyQ", "ArrowLeft"],
    };

    const _canonicalKeyBuf: string[] = [];
    const addUniqueKey = (k: string) => {
      if (!_canonicalKeyBuf.includes(k)) _canonicalKeyBuf.push(k);
    };

    const resolveCanonicalKeys = (e: KeyboardEvent): readonly string[] => {
      _canonicalKeyBuf.length = 0;
      switch (e.code) {
        case "KeyW":
        case "KeyA":
        case "KeyS":
        case "KeyD":
        case "KeyQ":
        case "KeyE":
        case "ArrowUp":
        case "ArrowDown":
        case "ArrowLeft":
        case "ArrowRight":
        case "ShiftLeft":
        case "ShiftRight":
          addUniqueKey(e.code);
          break;
      }

      const rawKey = (e.key || "").toLowerCase();
      switch (rawKey) {
        case "w":
        case "ｗ":
          addUniqueKey("KeyW");
          break;
        case "a":
        case "ａ":
          addUniqueKey("KeyA");
          break;
        case "s":
        case "ｓ":
          addUniqueKey("KeyS");
          break;
        case "d":
        case "ｄ":
          addUniqueKey("KeyD");
          break;
        case "q":
        case "ｑ":
          addUniqueKey("KeyQ");
          break;
        case "e":
        case "ｅ":
          addUniqueKey("KeyE");
          break;
        case "arrowup":
        case "up":
          addUniqueKey("ArrowUp");
          break;
        case "arrowdown":
        case "down":
          addUniqueKey("ArrowDown");
          break;
        case "arrowleft":
        case "left":
          addUniqueKey("ArrowLeft");
          break;
        case "arrowright":
        case "right":
          addUniqueKey("ArrowRight");
          break;
        case "shift":
          addUniqueKey("ShiftLeft");
          break;
      }

      const kc = e.keyCode || e.which;
      switch (kc) {
        case 87:
          addUniqueKey("KeyW");
          break;
        case 65:
          addUniqueKey("KeyA");
          break;
        case 83:
          addUniqueKey("KeyS");
          break;
        case 68:
          addUniqueKey("KeyD");
          break;
        case 81:
          addUniqueKey("KeyQ");
          break;
        case 69:
          addUniqueKey("KeyE");
          break;
        case 38:
          addUniqueKey("ArrowUp");
          break;
        case 40:
          addUniqueKey("ArrowDown");
          break;
        case 37:
          addUniqueKey("ArrowLeft");
          break;
        case 39:
          addUniqueKey("ArrowRight");
          break;
        case 16:
          addUniqueKey("ShiftLeft");
          break;
      }

      return _canonicalKeyBuf;
    };

    const clearAllPressedKeys = () => {
      if (pressedKeys.size > 0) {
        pressedKeys.clear();
      }
    };

    const isEditableElement = (el: Element | null): boolean => {
      if (!el) return false;
      const tag = el.tagName;
      return (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        (el as HTMLElement).isContentEditable === true
      );
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableElement(document.activeElement)) return;

      // If Ctrl/Meta/Alt is held (e.g. Ctrl+W, Alt+Tab), release movement keys so none stick
      if (e.ctrlKey || e.metaKey || e.altKey) {
        clearAllPressedKeys();
        return;
      }

      const matched = resolveCanonicalKeys(e);
      if (matched.length === 0) return;

      // Prevent arrow scrolling, space/enter button activation, or browser find-as-you-type
      e.preventDefault();

      // If a HUD button was focused, blur it so keyboard focus remains cleanly on the 3D viewport
      if (
        document.activeElement &&
        document.activeElement !== document.body &&
        document.activeElement !== container
      ) {
        (document.activeElement as HTMLElement).blur?.();
      }

      const now = performance.now();
      const isIme =
        e.isComposing === true || e.key === "Process" || e.keyCode === 229;

      for (const code of matched) {
        const existing = pressedKeys.get(code);
        const order = existing && e.repeat ? existing.order : ++keyPressSeq;
        pressedKeys.set(code, {
          order,
          lastEventAt: now,
          isIme,
          consumed: existing ? existing.consumed : false,
        });

        // On fresh press (!e.repeat), purge any stale opposing key that missed its keyup
        if (!e.repeat) {
          const opposites = OPPOSING_KEYS[code];
          if (opposites) {
            for (const opp of opposites) {
              const oppEntry = pressedKeys.get(opp);
              if (
                oppEntry &&
                (oppEntry.isIme || now - oppEntry.lastEventAt > 500)
              ) {
                pressedKeys.delete(opp);
              }
            }
          }
        }
      }

      stateRef.current.isTransitioning = false;
      requestRender();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const matched = resolveCanonicalKeys(e);
      for (const code of matched) {
        pressedKeys.delete(code);
        if (code === "ShiftLeft" || code === "ShiftRight") {
          pressedKeys.delete("ShiftLeft");
          pressedKeys.delete("ShiftRight");
        }
      }
      if (!e.shiftKey) {
        pressedKeys.delete("ShiftLeft");
        pressedKeys.delete("ShiftRight");
      }
      // If IME candidate window was dismissed via Space/Enter/Escape/Shift, clear IME-flagged keys
      if (
        e.keyCode === 229 ||
        e.key === "Process" ||
        e.code === "Escape" ||
        e.code === "Enter" ||
        e.code === "Space"
      ) {
        for (const [k, v] of pressedKeys.entries()) {
          if (v.isIme) pressedKeys.delete(k);
        }
      }
    };

    const onCompositionEnd = () => {
      for (const [k, v] of pressedKeys.entries()) {
        if (v.isIme) pressedKeys.delete(k);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) clearAllPressedKeys();
    };

    window.addEventListener("keydown", onKeyDown, {
      capture: true,
      passive: false,
    });
    window.addEventListener("keyup", onKeyUp, { capture: true });
    window.addEventListener("blur", clearAllPressedKeys);
    window.addEventListener("contextmenu", clearAllPressedKeys);
    window.addEventListener("compositionend", onCompositionEnd);
    document.addEventListener("visibilitychange", onVisibilityChange);

    /**
     * Evaluates an axis from positive & negative key sets using latest-key-wins priority
     * so simultaneous or stale opposing keys never cancel out to zero.
     */
    const resolveKeyAxis = (
      posCodes: readonly string[],
      negCodes: readonly string[],
    ): number => {
      let maxPosOrder = -1;
      let maxNegOrder = -1;
      for (const c of posCodes) {
        const entry = pressedKeys.get(c);
        if (entry && entry.order > maxPosOrder) maxPosOrder = entry.order;
      }
      for (const c of negCodes) {
        const entry = pressedKeys.get(c);
        if (entry && entry.order > maxNegOrder) maxNegOrder = entry.order;
      }
      if (maxPosOrder < 0 && maxNegOrder < 0) return 0;
      return maxPosOrder > maxNegOrder ? 1 : -1;
    };

    // 3D Game Mouse Look (Pointer Lock + Direct Free-Hover Mouse Move in First-Person Mode)
    let isDraggingFpLook = false;
    let lastMouseX = 0;
    let lastMouseY = 0;
    const domElem = renderer.domElement;

    const ensureViewportFocus = () => {
      try {
        window.focus();
      } catch {
        // Ignore cross-origin frame focus restrictions if any
      }
      container.focus?.({ preventScroll: true });
    };

    const requestCanvasPointerLock = () => {
      try {
        const req = domElem.requestPointerLock?.() as unknown as
          | Promise<void>
          | undefined;
        if (req && typeof req.catch === "function") {
          req.catch(() => {});
        }
      } catch {
        // Ignore if blocked by iframe sandbox or gesture timing
      }
    };

    const onPointerLockChange = () => {
      const locked = document.pointerLockElement === domElem;
      setIsPointerLocked(locked);
      stateRef.current.hasLastMousePos = false;
      if (!locked && stateRef.current.activePresetId === "firstperson") {
        // User pressed ESC to release pointer lock -> pause free-hover rotation so cursor can click HUD cleanly
        stateRef.current.fpMousePaused = true;
      } else if (locked) {
        stateRef.current.fpMousePaused = false;
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (stateRef.current.isHorrorGameOver) return;
      ensureViewportFocus();
      if (stateRef.current.activePresetId !== "firstperson") return;

      // Right-click releases pointer lock / pauses mouse look so user can use cursor on HUD
      if (e.button === 2) {
        if (document.pointerLockElement === domElem) {
          document.exitPointerLock?.();
        }
        stateRef.current.fpMousePaused = true;
        stateRef.current.hasLastMousePos = false;
        isDraggingFpLook = false;
        return;
      }

      if (e.button !== 0) return;
      stateRef.current.fpMousePaused = false;
      isDraggingFpLook = true;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      stateRef.current.hasLastMousePos = true;
      stateRef.current.isTransitioning = false;

      if (document.pointerLockElement !== domElem) {
        requestCanvasPointerLock();
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (
        stateRef.current.activePresetId !== "firstperson" ||
        stateRef.current.isHorrorGameOver
      ) {
        return;
      }
      const locked = document.pointerLockElement === domElem;
      const isHoverFreeLook =
        !locked && !stateRef.current.fpMousePaused && e.target === domElem;

      if (!locked && !isDraggingFpLook && !isHoverFreeLook) {
        stateRef.current.hasLastMousePos = false;
        return;
      }

      let dx = 0;
      let dy = 0;

      if (locked) {
        dx = e.movementX || 0;
        dy = e.movementY || 0;
      } else {
        if (!stateRef.current.hasLastMousePos) {
          lastMouseX = e.clientX;
          lastMouseY = e.clientY;
          stateRef.current.hasLastMousePos = true;
          return;
        }
        dx = e.clientX - lastMouseX;
        dy = e.clientY - lastMouseY;
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
      }

      // Guard against OS cursor-wrap spikes
      dx = Math.max(-180, Math.min(180, dx));
      dy = Math.max(-180, Math.min(180, dy));
      if (dx === 0 && dy === 0) return;

      const sensitivity = 0.0026;
      stateRef.current.fpYaw -= dx * sensitivity;
      stateRef.current.fpPitch = Math.max(
        -Math.PI * 0.44,
        Math.min(Math.PI * 0.46, stateRef.current.fpPitch - dy * sensitivity),
      );
      stateRef.current.isTransitioning = false;
      requestRender();
    };

    const onPointerUp = () => {
      isDraggingFpLook = false;
    };

    const onWheel = (e: WheelEvent) => {
      if (stateRef.current.activePresetId !== "firstperson") return;
      if (e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      const nextFov = computeNextFirstPersonFov(
        stateRef.current.fpZoomFov,
        e.deltaY,
        e.deltaMode,
      );
      if (Math.abs(nextFov - stateRef.current.fpZoomFov) > 1e-3) {
        const widened = nextFov > stateRef.current.fpZoomFov;
        stateRef.current.fpZoomFov = nextFov;
        stateRef.current.desiredFov = nextFov;
        if (!isSoftwareGl && widened) {
          stateRef.current.forceReflectionRefresh = true;
        }
        requestRender();
      }
    };

    domElem.addEventListener("pointerdown", onPointerDown);
    domElem.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    document.addEventListener("pointerlockchange", onPointerLockChange);

    // Cancel scripted camera transition if user manually grabs OrbitControls
    const onControlStart = () => {
      if (stateRef.current.activePresetId !== "firstperson") {
        stateRef.current.isTransitioning = false;
      }
    };
    const onControlChange = () => {
      if (stateRef.current.activePresetId !== "firstperson") {
        requestRender();
      }
    };
    controls.addEventListener("start", onControlStart);
    controls.addEventListener("change", onControlChange);

    // 6. Software-WebGL Paced & On-Demand Render Loop
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastFrameTimeMs = performance.now();
    let elapsedTimeSec = 0;
    let lastHudUpdate = 0;
    let renderSeq = 0;
    const perfStats = {
      calls: 0,
      triangles: 0,
      points: 0,
      geometries: 0,
      textures: 0,
    };
    (window as unknown as Record<string, unknown>).__THREE_PERF__ = perfStats;

    const nebulaStateDiag = {
      elapsed: 0,
      skyFlowActive: false,
      godRayOpacityScale: 1.0,
      keyIntensity: 1.85,
      lanternIntensity: 1.18,
      hemiHex: "#6b8cff",
    };
    (window as unknown as Record<string, unknown>).__NEBULA_STATE__ =
      nebulaStateDiag;

    function afterDraw(cb: () => void, delayMs = 70) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync
        ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
        : null;
      gl.flush();
      let polls = 0;
      const poll = () => {
        if (!sync) {
          frameId = window.setTimeout(cb, delayMs);
          return;
        }
        polls++;
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED && polls < 240) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, delayMs);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function applyFirstPersonCameraTransform(
      isMovingNow = false,
      isSprintingNow = false,
    ) {
      const st = stateRef.current;
      const fpState = computeGoldiaFirstPersonState({
        fpX: st.fpX,
        fpZ: st.fpZ,
        fpFloorY: st.fpFloorY,
        fpYaw: st.fpYaw,
        fpPitch: st.fpPitch,
        fpWalkPhase: st.fpWalkPhase,
        fpBobWeight: st.fpBobWeight,
        isMoving: isMovingNow,
        isSprinting: isSprintingNow,
        shockIntensity: st.contactShockIntensity,
        elapsedSec: elapsedTimeSec,
        eyeHeight: st.mirrorTuning.eyeHeight,
      });

      const {
        groundY,
        bodyYaw,
        headPitch,
        gaitMode,
        eyeX,
        eyeY,
        eyeZ,
        lookDirX,
        lookDirY,
        lookDirZ,
      } = fpState;

      camera.position.set(eyeX, eyeY, eyeZ);

      controls.target.set(
        eyeX + lookDirX * 2.0,
        eyeY + lookDirY * 2.0,
        eyeZ + lookDirZ * 2.0,
      );
      camera.lookAt(controls.target);

      // Sync Goldia 3D VRM protagonist avatar with the player's first-person body & gaze
      const activeCharRig =
        sceneHandlesRef.current?.characterWhitebox ?? characterWhitebox;
      activeCharRig.rootGroup.visible = true;
      activeCharRig.pedestalGroup.visible = false;
      activeCharRig.rootGroup.position.set(st.fpX, groundY, st.fpZ);
      activeCharRig.rootGroup.rotation.set(0, 0, 0);
      activeCharRig.characterGroup.scale.setScalar(
        st.mirrorTuning.characterScale,
      );
      activeCharRig.characterGroup.rotation.set(0, bodyYaw, 0);
      activeCharRig.setFinishMode("painted");
      activeCharRig.setWireframeOverlay(false);
      activeCharRig.setSkeletonVisible(false);
      activeCharRig.setFirstPersonHeadLook(headPitch, 0);

      if (isMovingNow) {
        activeCharRig.setAnimationMode(gaitMode);
        activeCharRig.applyPoseAtPhase(gaitMode, st.fpWalkPhase);
      } else {
        activeCharRig.setAnimationMode("idle");
        activeCharRig.applyPoseAtPhase("idle", elapsedTimeSec * 2.4);
      }
      // Hide Goldia's head/hair for the main first-person eye camera (revealed during mirror reflection passes!)
      activeCharRig.setFirstPersonHeadHidden(true);
      activeCharRig.rootGroup.updateMatrixWorld(true);

      // Keep Goldia's 3-point character lighting rig attached to her position & orientation
      studioClayLightsGroup.position.set(st.fpX, groundY, st.fpZ);
      studioClayLightsGroup.rotation.set(0, bodyYaw, 0);
      studioClayLightsGroup.updateMatrixWorld(true);

      // Update warm handheld lantern position held at chest level and slightly forward/right
      // so it clearly illuminates Goldia's face in mirrors as well as surrounding corridor mirrors
      const rX = Math.cos(st.fpYaw);
      const rZ = -Math.sin(st.fpYaw);
      fpLanternLight.position.set(
        eyeX + lookDirX * 0.72 + rX * 0.22,
        eyeY - 0.15,
        eyeZ + lookDirZ * 0.72 + rZ * 0.22,
      );
      fpLanternLight.updateMatrixWorld();

      // Dynamically cull distant unseen labyrinth mirrors outside local neighborhood & wall-occlusion horizon
      const forceCull = st.forceFirstPersonCull;
      st.forceFirstPersonCull = false;
      built.updateFirstPersonCulling(
        eyeX,
        eyeY,
        eyeZ,
        lookDirX,
        lookDirY,
        lookDirZ,
        forceCull,
      );
    }

    function stepSimulation() {
      const st = stateRef.current;
      if (st.isHorrorGameOver) {
        return false;
      }
      const nowMs = performance.now();
      const rawDt = (nowMs - lastFrameTimeMs) * 0.001;
      lastFrameTimeMs = nowMs;
      const dt = rawDt > 0 ? Math.min(rawDt, 0.05) : 1 / 60;
      const moveDt =
        rawDt > 0
          ? Math.min(rawDt, isSoftwareGl ? 0.25 : 0.08)
          : 1 / 60;
      elapsedTimeSec += rawDt > 0 ? Math.min(rawDt, isSoftwareGl ? 0.25 : 0.05) : 1 / 60;
      const elapsed = elapsedTimeSec;
      let keepAnimating = false;
      let hasSceneMotion = false;
      const activeCharRig =
        sceneHandlesRef.current?.characterWhitebox ?? characterWhitebox;

      // Auto-release any orphaned IME-intercepted key whose keyup was swallowed,
      // ONLY after at least one simulation tick has processed it
      if (pressedKeys.size > 0) {
        const now = performance.now();
        for (const [k, entry] of pressedKeys.entries()) {
          if (entry.isIme && entry.consumed && now - entry.lastEventAt > 1200) {
            pressedKeys.delete(k);
          } else {
            entry.consumed = true;
          }
        }
      }

      materials.updateUniforms(elapsed);
      const lightMod = lighting.updateLights(
        elapsed,
        st.isHorrorMode,
        st.terrorLevel,
      );
      materials.setDynamicLightEffects(
        lightMod.godRayOpacityScale,
        lightMod.candleHaloOpacity,
      );
      if (st.activePresetId === "whitebox" && !st.isHorrorMode) {
        lighting.rotundaLight.intensity = 2.4 * st.brightness;
      }

      // In Whitebox Studio or Orbit modes, manage character visibility, pedestal, and turntable animation
      if (st.activePresetId !== "firstperson") {
        activeCharRig.characterGroup.scale.setScalar(1.0);
        activeCharRig.setFirstPersonHeadHidden(false);
        activeCharRig.setFirstPersonHeadLook(0, 0);

        if (st.activePresetId === "whitebox") {
          activeCharRig.rootGroup.visible = true;
          activeCharRig.pedestalGroup.visible = true;
          activeCharRig.rootGroup.position.set(-2.0, -5.76, -0.5);
          studioClayLightsGroup.position.set(-2.0, -5.76, -0.5);
          studioClayLightsGroup.rotation.set(0, 0, 0);
          studioClayLightsGroup.updateMatrixWorld(true);

          if (!st.autoRotateTurntable) {
            activeCharRig.setTurntableAngle(
              THREE.MathUtils.degToRad(st.turntableAngleDeg),
            );
          }
          if (st.autoRotateTurntable || st.characterAnimMode !== "pose") {
            keepAnimating = true;
            hasSceneMotion = true;
            activeCharRig.updateAnimation(elapsed, st.autoRotateTurntable);
          } else {
            activeCharRig.rootGroup.updateMatrixWorld(true);
          }
        } else {
          // In third-person overview vistas, show Goldia at the player's current labyrinth position
          activeCharRig.rootGroup.visible =
            st.activePresetId !== "orthographic";
          activeCharRig.pedestalGroup.visible = false;
          const groundY = getCharacterGroundHeight(
            st.fpX,
            st.fpZ,
            st.fpFloorY,
          );
          activeCharRig.rootGroup.position.set(st.fpX, groundY, st.fpZ);
          activeCharRig.characterGroup.rotation.set(
            0,
            st.fpYaw + Math.PI,
            0,
          );
          activeCharRig.setAnimationMode("idle");
          activeCharRig.applyPoseAtPhase("idle", elapsed * 1.2);
          activeCharRig.rootGroup.updateMatrixWorld(true);
          studioClayLightsGroup.position.set(st.fpX, groundY, st.fpZ);
          studioClayLightsGroup.rotation.set(0, st.fpYaw + Math.PI, 0);
          studioClayLightsGroup.updateMatrixWorld(true);
        }
      }

      let latestActiveClones: readonly LisetteCloneHudInfo[] | undefined =
        undefined;

      if (st.isHorrorMode) {
        keepAnimating = true;
        hasSceneMotion = true;
        const isFp = st.activePresetId === "firstperson";
        const probeX = isFp ? st.fpX : controls.target.x;
        const probeZ = isFp ? st.fpZ : controls.target.z;
        const lookDirX = isFp
          ? -Math.sin(st.fpYaw)
          : controls.target.x - camera.position.x;
        const lookDirZ = isFp
          ? -Math.cos(st.fpYaw)
          : controls.target.z - camera.position.z;

        const bgmState = bgmManager.getState();
        const introBgmReady =
          !st.hasFirstLisetteAppearedInHorror &&
          bgmState.trackId === "old_eveningstroll" &&
          bgmState.isPlaying
            ? bgmManager.hasCompletedHorrorIntro(2)
            : undefined;

        const chaseRes = lisetteChaseDirector.update(
          dt,
          probeX,
          probeZ,
          lookDirX,
          lookDirZ,
          soundEngine,
          { introBgmReady },
        );
        latestActiveClones = chaseRes.activeClones;
        if (
          chaseRes.activeCloneCount > 0 &&
          !st.hasFirstLisetteAppearedInHorror
        ) {
          st.hasFirstLisetteAppearedInHorror = true;
          bgmManager.setTrack(resolveBgmTrackForState(true, true));
        }
        if (chaseRes.contactHitCount > 0) {
          callbacksRef.current.onLisetteContactHit?.(chaseRes.contactHitCount);
        }
        st.contactShockIntensity = chaseRes.contactShockIntensity;
        if (contactFlashOverlayRef.current) {
          contactFlashOverlayRef.current.style.opacity =
            chaseRes.contactShockIntensity > 0.01
              ? (chaseRes.contactShockIntensity * 0.88).toFixed(3)
              : "0";
        }

        const prox = computeHorrorProximity(probeX, probeZ);
        // Amplify psychological terror & heartbeat BPM when Lisette clones are emerging/chasing nearby
        if (chaseRes.activeCloneCount > 0 && chaseRes.nearestCloneDist < 12.0) {
          const chaseFalloff = Math.max(
            0,
            1.0 - chaseRes.nearestCloneDist / 12.0,
          );
          const chaseTerror = Math.min(
            1.0,
            0.42 + chaseFalloff * 0.58,
          );
          if (chaseTerror > prox.terrorLevel) {
            prox.terrorLevel = chaseTerror;
            prox.heartbeatBpm = Math.round(58 + chaseTerror * 78);
          }
          if (chaseRes.nearestCloneDist < prox.nearestAnomalyDist) {
            prox.nearestAnomalyDist = chaseRes.nearestCloneDist;
          }
          prox.nearestAnomalyName = `${chaseRes.waveDirectionLabel ?? "前方镜廊"} · ${chaseRes.activeCloneCount}体追逐 (${chaseRes.nearestCloneDist.toFixed(1)}m)`;
        }

        prox.activeCloneCount = chaseRes.activeCloneCount;
        prox.nearestCloneDist = chaseRes.nearestCloneDist;
        prox.waveDirectionLabel = chaseRes.waveDirectionLabel;
        prox.cooldownRemainingSec = chaseRes.cooldownRemainingSec;
        prox.activeClones = chaseRes.activeClones;

        st.terrorLevel = prox.terrorLevel;
        materials.setHorrorMode(true, prox.terrorLevel);
        built.setRotundaHorrorState(
          Math.min(1.0, 0.58 + prox.terrorLevel * 0.42),
          elapsed,
        );
        soundEngine.update(elapsed, prox.terrorLevel);

        if (
          prox.nearestAnomalyDist < 2.25 &&
          prox.nearestAnomalyName &&
          prox.nearestAnomalyName !== st.lastTriggeredAnomalyName
        ) {
          st.lastTriggeredAnomalyName = prox.nearestAnomalyName;
        } else if (prox.nearestAnomalyDist > 3.6) {
          st.lastTriggeredAnomalyName = "";
        }

        if (elapsed - lastHudUpdate > 0.08 || chaseRes.triggeredContactShock) {
          callbacksRef.current.onHorrorProximityChange?.({
            ...prox,
            activeClones: [...chaseRes.activeClones],
          });
        }
      } else {
        st.contactShockIntensity = 0;
        if (contactFlashOverlayRef.current) {
          contactFlashOverlayRef.current.style.opacity = "0";
        }
        built.setRotundaHorrorState(0.0, elapsed);
      }

      if (st.activePresetId === "firstperson") {
        // ---------------------------------------------------------------------
        // FIRST-PERSON LABYRINTH WALKING MODE
        // ---------------------------------------------------------------------
        // Keep the overhead sky nebula, volumetric god-rays, twinkling stars & living lights flowing smoothly
        keepAnimating = true;

        // Update warm handheld lantern light with realistic living flame breathing & color temperature
        if (st.isHorrorMode) {
          fpLanternLight.color.setRGB(
            lightMod.fpLanternRgb[0],
            lightMod.fpLanternRgb[1],
            lightMod.fpLanternRgb[2],
            THREE.SRGBColorSpace,
          );
          fpLanternLight.distance = 16.0;
          fpLanternLight.decay = 1.25;
          fpLanternLight.intensity = lightMod.fpLanternIntensity;
        } else {
          fpLanternLight.color.setRGB(
            lightMod.fpLanternRgb[0],
            lightMod.fpLanternRgb[1],
            lightMod.fpLanternRgb[2],
            THREE.SRGBColorSpace,
          );
          fpLanternLight.distance = 13.5;
          fpLanternLight.decay = 1.45;
          fpLanternLight.intensity = lightMod.fpLanternIntensity;
        }

        const vCmd = st.virtualMoveCommand;

        // 1. Smoothly transition FOV (supports mouse-wheel zoom in First-Person)
        if (Math.abs(camera.fov - st.desiredFov) > 0.05) {
          camera.fov = THREE.MathUtils.lerp(
            camera.fov,
            st.desiredFov,
            isSoftwareGl ? 1.0 : 1 - Math.exp(-12 * dt),
          );
          camera.updateProjectionMatrix();
          keepAnimating = true;
          hasSceneMotion = true;
        } else if (camera.fov !== st.desiredFov) {
          camera.fov = st.desiredFov;
          camera.updateProjectionMatrix();
        }

        // 2. Yaw turning via Q/E, Left/Right Arrow keys, or virtual buttons
        let turnDir = st.isHorrorGameOver
          ? 0
          : resolveKeyAxis(["KeyQ", "ArrowLeft"], ["KeyE", "ArrowRight"]);
        if (!st.isHorrorGameOver) {
          if (vCmd === "turnLeft") turnDir = 1;
          else if (vCmd === "turnRight") turnDir = -1;
        }

        if (turnDir !== 0) {
          st.fpYaw += turnDir * PLAYER_TURN_SPEED * moveDt;
          keepAnimating = true;
          hasSceneMotion = true;
        }

        // 3. Forward / Backward & Strafe movement along the mirror corridors
        let forwardInput = st.isHorrorGameOver
          ? 0
          : resolveKeyAxis(["KeyW", "ArrowUp"], ["KeyS", "ArrowDown"]);
        let strafeInput = st.isHorrorGameOver
          ? 0
          : resolveKeyAxis(["KeyD"], ["KeyA"]);

        if (!st.isHorrorGameOver) {
          if (vCmd === "forward") forwardInput = 1;
          else if (vCmd === "backward") forwardInput = -1;
          if (vCmd === "strafeRight") strafeInput = 1;
          else if (vCmd === "strafeLeft") strafeInput = -1;
        }

        const isMoving = forwardInput !== 0 || strafeInput !== 0;
        const isSprinting =
          pressedKeys.has("ShiftLeft") || pressedKeys.has("ShiftRight");
        let activelyStepping = false;
        if (isMoving) {
          keepAnimating = true;
          hasSceneMotion = true;
          const speed =
            PLAYER_WALK_SPEED * (isSprinting ? PLAYER_SPRINT_MULTIPLIER : 1.0);

          const len = Math.hypot(forwardInput, strafeInput);
          const normF = forwardInput / len;
          const normS = strafeInput / len;

          // Heading forward is (-sin(yaw), -cos(yaw)), right is (cos(yaw), -sin(yaw))
          const fwdX = -Math.sin(st.fpYaw);
          const fwdZ = -Math.cos(st.fpYaw);
          const rightX = Math.cos(st.fpYaw);
          const rightZ = -Math.sin(st.fpYaw);

          const moveDx = (fwdX * normF + rightX * normS) * speed * moveDt;
          const moveDz = (fwdZ * normF + rightZ * normS) * speed * moveDt;

          const resolved = resolveFirstPersonStep(
            st.fpX,
            st.fpZ,
            moveDx,
            moveDz,
            PLAYER_COLLISION_RADIUS,
          );
          const actualMoved = Math.hypot(
            resolved.worldX - st.fpX,
            resolved.worldZ - st.fpZ,
          );
          st.fpX = resolved.worldX;
          st.fpZ = resolved.worldZ;

          if (actualMoved > 1e-4) {
            activelyStepping = true;
            const prevStepCycle = Math.floor(st.fpWalkPhase / Math.PI);
            st.fpWalkPhase += actualMoved * 2.8;
            const newStepCycle = Math.floor(st.fpWalkPhase / Math.PI);
            if (st.isHorrorMode && newStepCycle !== prevStepCycle) {
              soundEngine.triggerFootstep(isSprinting);
            }
            st.fpBobWeight = Math.min(1.0, st.fpBobWeight + dt * 6.0);
          } else {
            st.fpBobWeight = Math.max(0.0, st.fpBobWeight - dt * 6.0);
          }
        } else if (st.fpBobWeight > 0.001) {
          st.fpBobWeight = Math.max(0.0, st.fpBobWeight - dt * 6.0);
          keepAnimating = true;
          hasSceneMotion = true;
        }

        // 4. Smoothly track terraced floor elevation
        const targetFloorY = getSmoothFloorElevation(st.fpX, st.fpZ);
        if (Math.abs(st.fpFloorY - targetFloorY) > 0.002) {
          st.fpFloorY = THREE.MathUtils.lerp(
            st.fpFloorY,
            targetFloorY,
            isSoftwareGl ? 1.0 : 1 - Math.exp(-14 * dt),
          );
          keepAnimating = true;
          hasSceneMotion = true;
        } else {
          st.fpFloorY = targetFloorY;
        }

        applyFirstPersonCameraTransform(activelyStepping, isSprinting);

        // 5. Update HUD tile (only when integer tile changes) & mini-map pose (only when moved/turned or horror chase active)
        if (elapsed - lastHudUpdate > 0.06) {
          lastHudUpdate = elapsed;
          const [tx, ty] = worldToTileClamped(st.fpX, st.fpZ);
          if (tx !== st.explorerTile[0] || ty !== st.explorerTile[1]) {
            st.explorerTile = [tx, ty];
            callbacksRef.current.onExplorerTileChange([tx, ty]);
          }
          if (
            st.isHorrorMode ||
            Math.abs(st.fpX - st.lastPoseX) > 0.02 ||
            Math.abs(st.fpZ - st.lastPoseZ) > 0.02 ||
            Math.abs(st.fpYaw - st.lastPoseYaw) > 0.015
          ) {
            st.lastPoseX = st.fpX;
            st.lastPoseZ = st.fpZ;
            st.lastPoseYaw = st.fpYaw;
            callbacksRef.current.onExplorerPoseChange?.({
              tile: [tx, ty],
              worldX: st.fpX,
              worldZ: st.fpZ,
              yaw: st.fpYaw,
              activeClones: latestActiveClones,
            });
          }
        }
      } else {
        // ---------------------------------------------------------------------
        // ORBIT / ARCHITECTURAL CAMERA PRESET MODES
        // ---------------------------------------------------------------------
        const orbitForwardInput = resolveKeyAxis(
          ["KeyW", "ArrowUp"],
          ["KeyS", "ArrowDown"],
        );
        const orbitStrafeInput = resolveKeyAxis(
          ["KeyD", "ArrowRight"],
          ["KeyA", "ArrowLeft"],
        );
        const orbitTurnInput = resolveKeyAxis(["KeyQ"], ["KeyE"]);

        if (
          orbitForwardInput !== 0 ||
          orbitStrafeInput !== 0 ||
          orbitTurnInput !== 0
        ) {
          st.isTransitioning = false;
        }

        if (st.isTransitioning) {
          const alpha = isSoftwareGl ? 1.0 : 1 - Math.exp(-6.5 * dt);
          camera.position.lerp(st.desiredPos, alpha);
          controls.target.lerp(st.desiredLook, alpha);
          camera.fov = THREE.MathUtils.lerp(camera.fov, st.desiredFov, alpha);
          camera.updateProjectionMatrix();

          if (
            camera.position.distanceToSquared(st.desiredPos) < 0.01 &&
            controls.target.distanceToSquared(st.desiredLook) < 0.01
          ) {
            camera.position.copy(st.desiredPos);
            controls.target.copy(st.desiredLook);
            camera.fov = st.desiredFov;
            camera.updateProjectionMatrix();
            st.isTransitioning = false;
          } else {
            keepAnimating = true;
            hasSceneMotion = true;
          }
        }

        // Free pan & yaw orbit in Orbit views with WASD / Arrow / Q&E Keys
        if (
          orbitForwardInput !== 0 ||
          orbitStrafeInput !== 0 ||
          orbitTurnInput !== 0
        ) {
          keepAnimating = true;
          hasSceneMotion = true;
          const isSprinting =
            pressedKeys.has("ShiftLeft") || pressedKeys.has("ShiftRight");
          const moveSpeed = 16.0 * (isSprinting ? 1.75 : 1.0) * dt;

          if (orbitTurnInput !== 0) {
            const offset = _moveDelta
              .copy(camera.position)
              .sub(controls.target);
            offset.applyAxisAngle(camera.up, orbitTurnInput * 1.4 * dt);
            camera.position.copy(controls.target).add(offset);
          }

          camera.getWorldDirection(_forward);
          _forward.y = 0;
          if (_forward.lengthSq() < 0.001) _forward.set(0, 0, -1);
          _forward.normalize();
          _right.crossVectors(_forward, camera.up).normalize();

          _moveDelta.set(0, 0, 0);
          if (orbitForwardInput !== 0) {
            _moveDelta.addScaledVector(_forward, orbitForwardInput * moveSpeed);
          }
          if (orbitStrafeInput !== 0) {
            _moveDelta.addScaledVector(_right, orbitStrafeInput * moveSpeed);
          }

          camera.position.add(_moveDelta);
          controls.target.add(_moveDelta);

          if (elapsed - lastHudUpdate > 0.12) {
            lastHudUpdate = elapsed;
            const [tx, ty] = worldToTileClamped(
              controls.target.x,
              controls.target.z,
            );
            if (tx !== st.explorerTile[0] || ty !== st.explorerTile[1]) {
              st.explorerTile = [tx, ty];
              callbacksRef.current.onExplorerTileChange([tx, ty]);
            }
          }
        }

        controls.update();
      }

      camera.updateMatrixWorld();
      const isFpMode = st.activePresetId === "firstperson";
      const fpGroundY = isFpMode
        ? getCharacterGroundHeight(st.fpX, st.fpZ, st.fpFloorY)
        : -5.82;
      const forceRefl = st.forceReflectionRefresh;
      st.forceReflectionRefresh = false;
      built.updateRotundaReflections(
        renderer,
        scene,
        camera,
        st.activePresetId !== "orthographic",
        () => {
          // Reveal Goldia's full head, face, hair, and ribbon bow inside mirror reflections!
          activeCharRig.setFirstPersonHeadHidden(false);
          activeCharRig.rootGroup.updateMatrixWorld(true);
        },
        () => {
          // Restore Goldia's true floor position & re-hide her head/hair for the main first-person camera pass
          if (isFpMode) {
            activeCharRig.rootGroup.position.set(st.fpX, fpGroundY, st.fpZ);
            studioClayLightsGroup.position.set(st.fpX, fpGroundY, st.fpZ);
            studioClayLightsGroup.updateMatrixWorld(true);
            activeCharRig.setFirstPersonHeadHidden(true);
            activeCharRig.rootGroup.updateMatrixWorld(true);
          }
        },
        shouldForcePlanarReflectionRefresh({
          isSoftwareGl,
          isFirstPerson: isFpMode,
          isWhitebox: st.activePresetId === "whitebox",
          isHorrorMode: st.isHorrorMode,
          hasSceneMotion,
          forceRefresh: forceRefl,
          renderSeq,
        }),
        (mirrorPlanePoint, mirrorNormal, isCharacterOnlyMirror) => {
          if (!isFpMode) return;
          const refl = computeMirrorReflectedGoldiaTransform({
            fpX: st.fpX,
            fpZ: st.fpZ,
            groundY: fpGroundY,
            mirrorPlaneX: mirrorPlanePoint.x,
            mirrorPlaneZ: mirrorPlanePoint.z,
            mirrorNormalX: mirrorNormal.x,
            mirrorNormalZ: mirrorNormal.z,
            isCharacterOnlyMirror,
            tuning: st.mirrorTuning,
          });
          activeCharRig.characterGroup.scale.setScalar(refl.characterScale);
          activeCharRig.rootGroup.position.set(
            refl.reflX,
            refl.reflY,
            refl.reflZ,
          );
          activeCharRig.rootGroup.updateMatrixWorld(true);
          studioClayLightsGroup.position.set(
            refl.reflX,
            refl.reflY,
            refl.reflZ,
          );
          studioClayLightsGroup.updateMatrixWorld(true);
        },
      );
      renderer.render(scene, camera);
      renderSeq++;
      (window as unknown as Record<string, unknown>).__RENDER_SEQ__ = renderSeq;
      (window as unknown as Record<string, unknown>).__CAMERA_FOV__ = camera.fov;
      if (
        st.pendingVrmReadyClear &&
        st.pendingVrmReadyClear.seq === st.vrmAttachSeq
      ) {
        const cleared = st.pendingVrmReadyClear;
        st.pendingVrmReadyClear = null;
        if (!st.horrorVrmLoading) {
          callbacksRef.current.onCharacterVrmStatusChange?.({
            loading: false,
            characterId: cleared.characterId,
          });
        }
      }
      if (st.pendingHorrorVrmClear) {
        st.pendingHorrorVrmClear = false;
        if (!st.pendingVrmReadyClear) {
          callbacksRef.current.onCharacterVrmStatusChange?.({
            loading: false,
            characterId: st.characterModelId,
          });
        }
      }
      perfStats.calls = renderer.info.render.calls;
      perfStats.triangles = renderer.info.render.triangles;
      perfStats.points = renderer.info.render.points;
      perfStats.geometries = renderer.info.memory.geometries;
      perfStats.textures = renderer.info.memory.textures;
      nebulaStateDiag.elapsed = elapsed;
      nebulaStateDiag.skyFlowActive = isFpMode && !st.isHorrorMode;
      nebulaStateDiag.godRayOpacityScale = lightMod.godRayOpacityScale;
      nebulaStateDiag.keyIntensity = lighting.keyLight.intensity;
      nebulaStateDiag.lanternIntensity = fpLanternLight.intensity;
      nebulaStateDiag.hemiHex = `#${lighting.hemiLight.color.getHexString()}`;
      return keepAnimating;
    }

    function requestRender() {
      if (stateRef.current.isHorrorGameOver) {
        renderBusy = false;
        renderDirty = false;
        return;
      }
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        let needsMoreFrames = false;
        let stepOk = false;
        try {
          needsMoreFrames = stepSimulation();
          stepOk = true;
        } finally {
          const done = () => {
            renderBusy = false;
            if ((renderDirty || needsMoreFrames) && !stateRef.current.isHorrorGameOver) {
              requestRender();
            }
          };
          if (stepOk && isSoftwareGl && !stateRef.current.isHorrorGameOver) {
            const idleSkyOnly =
              stateRef.current.activePresetId === "firstperson" &&
              !stateRef.current.isHorrorMode &&
              !renderDirty;
            afterDraw(done, idleSkyOnly ? 180 : !renderDirty ? 165 : 75);
          } else {
            done();
          }
        }
      });
    }
    (window as unknown as Record<string, unknown>).__REQUEST_RENDER__ =
      requestRender;

    const onResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
      if (!isSoftwareGl) {
        const targetDpr =
          stateRef.current.qualityTier === "780m"
            ? 1.0
            : Math.min(window.devicePixelRatio, 1.65);
        renderer.setPixelRatio(targetDpr);
      }
      requestRender();
    };
    window.addEventListener("resize", onResize);

    const soundEngine = new HorrorSoundEngine();

    sceneHandlesRef.current = {
      renderer,
      scene,
      camera,
      controls,
      foregroundGroup: built.foregroundGroup,
      cathedralGroup: built.cathedralGroup,
      godRaysGroup: built.godRaysGroup,
      rotundaCardinalMirrorsGroup: built.rotundaCardinalMirrorsGroup,
      skyCanopyMirrorsGroup: built.skyCanopyMirrorsGroup,
      fpLanternLight,
      applyAtmospherePreset: lighting.applyAtmospherePreset,
      setHorrorMaterials: materials.setHorrorMode,
      setAtmosphereVisuals: materials.setAtmosphereVisuals,
      setRotundaHorrorState: built.setRotundaHorrorState,
      restoreFullSceneVisibility: built.restoreFullSceneVisibility,
      updateRotundaReflections: built.updateRotundaReflections,
      invalidateReflections: built.invalidateReflections,
      soundEngine,
      characterWhitebox,
      lisetteChaseDirector,
      studioClayLightsGroup,
      stepSimulation,
      requestRender,
      requestCanvasPointerLock,
      isSoftwareGl,
    };

      // Draw initial frame, focus viewport container, and mark loaded
      requestRender();
      setIsLoading(false);
      setInitError(null);
      container.focus?.({ preventScroll: true });

      cleanupScene = () => {
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        window.removeEventListener("resize", onResize);
        window.removeEventListener("keydown", onKeyDown, { capture: true });
        window.removeEventListener("keyup", onKeyUp, { capture: true });
        window.removeEventListener("blur", clearAllPressedKeys);
        window.removeEventListener("contextmenu", clearAllPressedKeys);
        window.removeEventListener("compositionend", onCompositionEnd);
        document.removeEventListener("visibilitychange", onVisibilityChange);
        domElem.removeEventListener("pointerdown", onPointerDown);
        domElem.removeEventListener("wheel", onWheel);
        domElem.removeEventListener("webglcontextlost", onContextLost);
        domElem.removeEventListener("webglcontextrestored", onContextRestored);
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
        document.removeEventListener("pointerlockchange", onPointerLockChange);
        soundEngine.dispose();
        lisetteChaseDirector.dispose();
        characterWhitebox.dispose();
        controls.dispose();
        built.dispose();
        materials.dispose();
        disposeMap224FloorTextures(map224FloorTextures);
        envRenderTarget.dispose();
        renderer.dispose();
      };
    }, 16);

    return () => {
      cancelled = true;
      window.clearTimeout(initTimer);
      cleanupScene?.();
    };
  }, [initKey]);

  // Trigger render loop when virtualMoveCommand changes
  useEffect(() => {
    stateRef.current.virtualMoveCommand = virtualMoveCommand;
    sceneHandlesRef.current?.requestRender();
  }, [virtualMoveCommand]);

  // Handle First-Person Teleport / Spawn Selection
  useEffect(() => {
    if (!teleportTarget) return;
    const st = stateRef.current;
    const valid = findNearestWalkableWorldPos(
      teleportTarget.worldX,
      teleportTarget.worldZ,
    );
    st.fpX = valid.worldX;
    st.fpZ = valid.worldZ;
    st.fpFloorY = getSmoothFloorElevation(valid.worldX, valid.worldZ);
    if (typeof teleportTarget.yaw === "number") {
      st.fpYaw = teleportTarget.yaw;
    }
    if (typeof teleportTarget.pitch === "number") {
      st.fpPitch = teleportTarget.pitch;
    }
    st.fpBobWeight = 0;
    st.fpMousePaused = false;
    st.hasLastMousePos = false;
    st.forceFirstPersonCull = true;
    st.lastPoseX = st.fpX;
    st.lastPoseZ = st.fpZ;
    st.lastPoseYaw = st.fpYaw;

    callbacksRef.current.onExplorerTileChange([valid.gridX, valid.gridY]);
    callbacksRef.current.onExplorerPoseChange?.({
      tile: [valid.gridX, valid.gridY],
      worldX: st.fpX,
      worldZ: st.fpZ,
      yaw: st.fpYaw,
    });

    stateRef.current.forceReflectionRefresh = true;
    sceneHandlesRef.current?.invalidateReflections();
    sceneHandlesRef.current?.requestRender();
    canvasMountRef.current?.focus({ preventScroll: true });
  }, [teleportTarget]);

  // Handle Camera Preset Changes
  useEffect(() => {
    stateRef.current.activePresetId = activePresetId;
    const handles = sceneHandlesRef.current;
    if (!handles) return;

    const isFirstPerson = activePresetId === "firstperson";
    handles.controls.enabled = !isFirstPerson;
    const b = stateRef.current.brightness;
    handles.fpLanternLight.intensity = (isFirstPerson
      ? (stateRef.current.isHorrorMode ? 3.9 : 2.4)
      : 0.0) * b;
    handles.applyAtmospherePreset(
      stateRef.current.isHorrorMode ? "horror" : stateRef.current.atmosphere,
      handles.scene,
      handles.renderer,
      isFirstPerson,
      b,
    );

    if (
      !isFirstPerson &&
      document.pointerLockElement === handles.renderer.domElement
    ) {
      document.exitPointerLock?.();
      setIsPointerLocked(false);
    }

    const preset =
      CAMERA_PRESETS.find((p) => p.id === activePresetId) ?? CAMERA_PRESETS[0];

    if (isFirstPerson) {
      const st = stateRef.current;
      st.desiredFov = st.fpZoomFov ?? preset.fov;
      st.isTransitioning = false;
      st.fpMousePaused = false;
      st.hasLastMousePos = false;
      st.forceFirstPersonCull = true;
      st.fpFloorY = getSmoothFloorElevation(st.fpX, st.fpZ);
      const [tx, ty] = worldToTileClamped(st.fpX, st.fpZ);
      st.lastPoseX = st.fpX;
      st.lastPoseZ = st.fpZ;
      st.lastPoseYaw = st.fpYaw;
      callbacksRef.current.onExplorerTileChange([tx, ty]);
      callbacksRef.current.onExplorerPoseChange?.({
        tile: [tx, ty],
        worldX: st.fpX,
        worldZ: st.fpZ,
        yaw: st.fpYaw,
      });
    } else if (activePresetId === "whitebox") {
      handles.restoreFullSceneVisibility();
      const viewCfg =
        TURNAROUND_CAMERA_VIEWS[stateRef.current.whiteboxView] ??
        TURNAROUND_CAMERA_VIEWS.perspective;
      _targetPos.set(
        -2.0 + viewCfg.offset[0],
        -5.76 + viewCfg.offset[1],
        -0.5 + viewCfg.offset[2],
      );
      _targetLook.set(
        -2.0 + viewCfg.targetOffset[0],
        -5.76 + viewCfg.targetOffset[1],
        -0.5 + viewCfg.targetOffset[2],
      );
      stateRef.current.desiredPos.copy(_targetPos);
      stateRef.current.desiredLook.copy(_targetLook);
      stateRef.current.desiredFov = viewCfg.fov;
      handles.camera.position.copy(_targetPos);
      handles.controls.target.copy(_targetLook);
      handles.camera.fov = viewCfg.fov;
      handles.camera.updateProjectionMatrix();
      handles.controls.update();
      stateRef.current.isTransitioning = false;
      callbacksRef.current.onExplorerTileChange([37, 39]);
    } else {
      handles.restoreFullSceneVisibility();
      _targetPos.set(...preset.position);
      _targetLook.set(...preset.target);

      stateRef.current.desiredPos.copy(_targetPos);
      stateRef.current.desiredLook.copy(_targetLook);
      stateRef.current.desiredFov = preset.fov;
      stateRef.current.isTransitioning = true;

      const [tx, ty] = worldToTileClamped(preset.target[0], preset.target[2]);
      callbacksRef.current.onExplorerTileChange([tx, ty]);
    }

    const inHorror = stateRef.current.isHorrorMode;
    // Automatically hide foreground framing giant mirrors in Top-Down Orthographic, First-Person, Whitebox, or Map224 Abyssal Horror views
    handles.foregroundGroup.visible =
      !inHorror &&
      stateRef.current.showForegroundFrame &&
      activePresetId === "panoramic";
    // In Character Whitebox turnaround mode, hide the 4 cardinal mirrors so FRONT/SIDE/BACK cameras are unobstructed while keeping the 4 diagonal mirrors framing the backdrop
    handles.rotundaCardinalMirrorsGroup.visible =
      activePresetId !== "whitebox";
    // Show the overhead inner starry canopy floating mirrors in First-Person & close-up vistas (hidden in Map224 pitch-black abyss horror)
    handles.skyCanopyMirrorsGroup.visible =
      !inHorror &&
      activePresetId !== "panoramic" &&
      activePresetId !== "orthographic";
    // Hide outer cathedral walls & god-rays in Top-Down Cartographer Blueprint view or Map224 pitch-black abyss Horror Mode
    handles.cathedralGroup.visible =
      !inHorror && activePresetId !== "orthographic";
    handles.godRaysGroup.visible =
      !inHorror && activePresetId !== "orthographic";

    stateRef.current.forceReflectionRefresh = true;
    handles.invalidateReflections();
    handles.requestRender();
    canvasMountRef.current?.focus({ preventScroll: true });
  }, [activePresetId]);

  // Handle Atmosphere Palette & Horror Mode Changes
  useEffect(() => {
    stateRef.current.atmosphere = atmosphere;
    stateRef.current.isHorrorMode = isHorrorMode;
    stateRef.current.isHorrorMuted = isHorrorMuted;
    const handles = sceneHandlesRef.current;
    if (!handles) return;

    const presetId = stateRef.current.activePresetId;
    const isFirstPerson = presetId === "firstperson";
    const b = stateRef.current.brightness;
    handles.applyAtmospherePreset(
      isHorrorMode ? "horror" : atmosphere,
      handles.scene,
      handles.renderer,
      isFirstPerson,
      b,
    );
    handles.setHorrorMaterials(isHorrorMode, stateRef.current.terrorLevel);
    handles.setAtmosphereVisuals(
      getNebulaAtmosphereTintRgb(isHorrorMode ? "horror" : atmosphere),
      b,
    );
    handles.setRotundaHorrorState(isHorrorMode ? 0.75 : 0.0, 0);

    // In Map224 Horror Mode, hide outer cathedral dome & god-rays so the labyrinth floats in a pure pitch-black void
    handles.foregroundGroup.visible =
      !isHorrorMode &&
      stateRef.current.showForegroundFrame &&
      presetId === "panoramic";
    handles.skyCanopyMirrorsGroup.visible =
      !isHorrorMode &&
      presetId !== "panoramic" &&
      presetId !== "orthographic";
    handles.cathedralGroup.visible =
      !isHorrorMode && presetId !== "orthographic";
    handles.godRaysGroup.visible =
      !isHorrorMode && presetId !== "orthographic";

    handles.lisetteChaseDirector.setEnabled(isHorrorMode);
    if (isHorrorMode && !handles.lisetteChaseDirector.isPrimaryVrmReady()) {
      stateRef.current.horrorVrmLoading = true;
      stateRef.current.pendingHorrorVrmClear = false;
      callbacksRef.current.onCharacterVrmStatusChange?.({
        loading: true,
        characterId: "lisette",
      });
    } else if (!isHorrorMode) {
      stateRef.current.horrorVrmLoading = false;
      stateRef.current.pendingHorrorVrmClear = false;
      if (!stateRef.current.pendingVrmReadyClear) {
        callbacksRef.current.onCharacterVrmStatusChange?.({
          loading: false,
          characterId: stateRef.current.characterModelId,
        });
      }
    }
    if (!isHorrorMode) {
      stateRef.current.hasFirstLisetteAppearedInHorror = false;
    }
    bgmManager.setTrack(
      resolveBgmTrackForState(
        isHorrorMode,
        stateRef.current.hasFirstLisetteAppearedInHorror,
      ),
    );
    handles.soundEngine.setEnabled(isHorrorMode);
    handles.soundEngine.setMuted(isHorrorMuted);
    if (isHorrorMode && !isHorrorMuted && !stateRef.current.isHorrorGameOver) {
      bgmManager.unlockIfEnabled();
    }
    handles.requestRender();
  }, [atmosphere, isHorrorMode, isHorrorMuted]);

  // Release pointer lock, silence horror SFX immediately, and pause 3D rendering while Game Over video plays
  useEffect(() => {
    stateRef.current.isHorrorGameOver = isHorrorGameOver;
    const handles = sceneHandlesRef.current;
    if (isHorrorGameOver) {
      handles?.soundEngine.setEnabled(false);
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } else {
      handles?.requestRender();
    }
  }, [isHorrorGameOver]);

  // Handle Manual Summon of a Unidirectional Lisette Mirror Emergence Wave
  useEffect(() => {
    if (summonWaveTrigger === 0) return;
    const handles = sceneHandlesRef.current;
    if (!handles) return;
    const st = stateRef.current;
    st.isHorrorMode = true;
    handles.lisetteChaseDirector.setEnabled(true);
    if (!handles.lisetteChaseDirector.isPrimaryVrmReady()) {
      st.horrorVrmLoading = true;
      st.pendingHorrorVrmClear = false;
      callbacksRef.current.onCharacterVrmStatusChange?.({
        loading: true,
        characterId: "lisette",
      });
    }
    const isFp = st.activePresetId === "firstperson";
    const probeX = isFp ? st.fpX : handles.controls.target.x;
    const probeZ = isFp ? st.fpZ : handles.controls.target.z;
    const lookDirX = isFp
      ? -Math.sin(st.fpYaw)
      : handles.controls.target.x - handles.camera.position.x;
    const lookDirZ = isFp
      ? -Math.cos(st.fpYaw)
      : handles.controls.target.z - handles.camera.position.z;
    handles.lisetteChaseDirector.triggerWaveNow(
      probeX,
      probeZ,
      lookDirX,
      lookDirZ,
    );
    const chaseRes = handles.lisetteChaseDirector.update(
      0.05,
      probeX,
      probeZ,
      lookDirX,
      lookDirZ,
      handles.soundEngine,
    );
    if (
      chaseRes.activeCloneCount > 0 &&
      !st.hasFirstLisetteAppearedInHorror
    ) {
      st.hasFirstLisetteAppearedInHorror = true;
      bgmManager.setTrack(resolveBgmTrackForState(true, true));
    }
    const prox = computeHorrorProximity(probeX, probeZ);
    prox.activeCloneCount = chaseRes.activeCloneCount;
    prox.nearestCloneDist = chaseRes.nearestCloneDist;
    prox.waveDirectionLabel = chaseRes.waveDirectionLabel;
    prox.cooldownRemainingSec = chaseRes.cooldownRemainingSec;
    prox.activeClones = [...chaseRes.activeClones];
    callbacksRef.current.onHorrorProximityChange?.(prox);
    st.forceReflectionRefresh = true;
    handles.requestRender();
  }, [summonWaveTrigger]);

  // Handle Real-Time Brightness Regulator Changes
  useEffect(() => {
    const b = Math.max(0.2, Math.min(2.5, brightness));
    stateRef.current.brightness = b;
    const handles = sceneHandlesRef.current;
    if (!handles) return;

    const presetId = stateRef.current.activePresetId;
    const isFirstPerson = presetId === "firstperson";
    handles.applyAtmospherePreset(
      stateRef.current.isHorrorMode ? "horror" : stateRef.current.atmosphere,
      handles.scene,
      handles.renderer,
      isFirstPerson,
      b,
    );
    handles.setAtmosphereVisuals(
      getNebulaAtmosphereTintRgb(
        stateRef.current.isHorrorMode ? "horror" : stateRef.current.atmosphere,
      ),
      b,
    );
    if (handles.fpLanternLight) {
      handles.fpLanternLight.intensity =
        (isFirstPerson ? (stateRef.current.isHorrorMode ? 3.9 : 1.18) : 0.0) * b;
    }
    handles.requestRender();
  }, [brightness]);

  // Handle Quality Tier Changes (Radeon 780M iGPU vs Studio High)
  useEffect(() => {
    stateRef.current.qualityTier = qualityTier;
    const handles = sceneHandlesRef.current;
    if (!handles) return;
    if (!handles.isSoftwareGl) {
      const targetDpr =
        qualityTier === "780m"
          ? 1.0
          : Math.min(window.devicePixelRatio, 1.65);
      handles.renderer.setPixelRatio(targetDpr);
    }
    handles.requestRender();
  }, [qualityTier]);

  // Handle Foreground Mirrors Visibility Toggle
  useEffect(() => {
    stateRef.current.showForegroundFrame = showForegroundFrame;
    const handles = sceneHandlesRef.current;
    if (!handles) return;
    handles.foregroundGroup.visible =
      !stateRef.current.isHorrorMode &&
      showForegroundFrame &&
      stateRef.current.activePresetId === "panoramic";
    handles.requestRender();
  }, [showForegroundFrame]);

  // Handle Character Whitebox Turnaround Camera View, Clay Finish, Wireframe, Bangs, Turntable & Skeletal Gait Updates
  useEffect(() => {
    const st = stateRef.current;
    const prevView = st.whiteboxView;
    st.whiteboxView = whiteboxView;
    st.clayFinish = clayFinish;
    st.showWireframeOverlay = showWireframeOverlay;
    st.showFrontBangs = showFrontBangs;
    st.turntableAngleDeg = turntableAngleDeg;
    st.autoRotateTurntable = autoRotateTurntable;
    st.characterAnimMode = characterAnimMode;
    st.characterAnimSpeed = characterAnimSpeed;
    st.showSkeletonOverlay = showSkeletonOverlay;

    const handles = sceneHandlesRef.current;
    if (!handles) return;

    if (st.characterModelId !== characterModelId) {
      st.characterModelId = characterModelId;
      const curIsFpNow = st.activePresetId === "firstperson";
      const newRig = buildCharacterWhitebox(characterModelId);
      newRig.rootGroup.position.set(-2.0, -5.76, -0.5);
      newRig.setFinishMode(curIsFpNow ? "painted" : clayFinish);
      newRig.setWireframeOverlay(curIsFpNow ? false : showWireframeOverlay);
      newRig.setBangsVisible(showFrontBangs);
      newRig.setAnimationMode(curIsFpNow ? "idle" : characterAnimMode);
      newRig.setAnimationSpeed(characterAnimSpeed);
      newRig.setSkeletonVisible(curIsFpNow ? false : showSkeletonOverlay);
      newRig.setFirstPersonHeadHidden(curIsFpNow);
      if (!curIsFpNow && !autoRotateTurntable) {
        newRig.setTurntableAngle(THREE.MathUtils.degToRad(turntableAngleDeg));
        newRig.rootGroup.updateMatrixWorld(true);
      }
      handles.scene.remove(handles.characterWhitebox.rootGroup);
      handles.characterWhitebox.dispose();
      handles.characterWhitebox = newRig;
      handles.scene.add(newRig.rootGroup);
      (window as unknown as Record<string, unknown>).__CHARACTER_RIG__ = newRig;
      const attachSeq = ++st.vrmAttachSeq;
      callbacksRef.current.onCharacterVrmStatusChange?.({
        loading: true,
        characterId: characterModelId,
      });
      void attachCharacterVrmToRig(
        newRig,
        characterModelId,
        undefined,
        stateRef.current.bowPlacement,
      )
        .then(() => {
          if (
            stateRef.current.characterModelId !== characterModelId ||
            stateRef.current.vrmAttachSeq !== attachSeq
          ) {
            return;
          }
          const curIsFp = stateRef.current.activePresetId === "firstperson";
          newRig.setFinishMode(curIsFp ? "painted" : stateRef.current.clayFinish);
          newRig.setWireframeOverlay(
            curIsFp ? false : stateRef.current.showWireframeOverlay,
          );
          newRig.setBangsVisible(stateRef.current.showFrontBangs);
          newRig.setGoldiaBowPlacement?.(stateRef.current.bowPlacement);
          newRig.setAnimationMode(
            curIsFp ? "idle" : stateRef.current.characterAnimMode,
          );
          newRig.setAnimationSpeed(stateRef.current.characterAnimSpeed);
          newRig.setSkeletonVisible(
            curIsFp ? false : stateRef.current.showSkeletonOverlay,
          );
          newRig.setFirstPersonHeadHidden(curIsFp);
          if (!curIsFp && !stateRef.current.autoRotateTurntable) {
            newRig.setTurntableAngle(
              THREE.MathUtils.degToRad(stateRef.current.turntableAngleDeg),
            );
          }
          newRig.rootGroup.updateMatrixWorld(true);
          stateRef.current.forceReflectionRefresh = true;
          handles.invalidateReflections();
          stateRef.current.pendingVrmReadyClear = {
            characterId: characterModelId,
            seq: attachSeq,
          };
          handles.requestRender();
        })
        .catch(() => {
          if (stateRef.current.vrmAttachSeq === attachSeq) {
            stateRef.current.pendingVrmReadyClear = null;
            if (!stateRef.current.horrorVrmLoading) {
              callbacksRef.current.onCharacterVrmStatusChange?.({
                loading: false,
                characterId: characterModelId,
              });
            }
          }
        });
    } else {
      const curIsFp = st.activePresetId === "firstperson";
      handles.characterWhitebox.setFinishMode(
        curIsFp ? "painted" : clayFinish,
      );
      handles.characterWhitebox.setWireframeOverlay(
        curIsFp ? false : showWireframeOverlay,
      );
      handles.characterWhitebox.setBangsVisible(showFrontBangs);
      handles.characterWhitebox.setAnimationMode(
        curIsFp ? "idle" : characterAnimMode,
      );
      handles.characterWhitebox.setAnimationSpeed(characterAnimSpeed);
      handles.characterWhitebox.setSkeletonVisible(
        curIsFp ? false : showSkeletonOverlay,
      );
      if (!curIsFp && !autoRotateTurntable) {
        handles.characterWhitebox.setTurntableAngle(
          THREE.MathUtils.degToRad(turntableAngleDeg),
        );
        handles.characterWhitebox.rootGroup.updateMatrixWorld(true);
      }
      handles.invalidateReflections();
    }

    if (st.activePresetId === "whitebox" && prevView !== whiteboxView) {
      const viewCfg =
        TURNAROUND_CAMERA_VIEWS[whiteboxView] ??
        TURNAROUND_CAMERA_VIEWS.perspective;
      st.desiredPos.set(
        -2.0 + viewCfg.offset[0],
        -5.76 + viewCfg.offset[1],
        -0.5 + viewCfg.offset[2],
      );
      st.desiredLook.set(
        -2.0 + viewCfg.targetOffset[0],
        -5.76 + viewCfg.targetOffset[1],
        -0.5 + viewCfg.targetOffset[2],
      );
      st.desiredFov = viewCfg.fov;
      handles.camera.position.copy(st.desiredPos);
      handles.controls.target.copy(st.desiredLook);
      handles.camera.fov = st.desiredFov;
      handles.camera.updateProjectionMatrix();
      handles.controls.update();
      st.isTransitioning = false;
    }

    handles.requestRender();
  }, [
    characterModelId,
    whiteboxView,
    clayFinish,
    showWireframeOverlay,
    showFrontBangs,
    turntableAngleDeg,
    autoRotateTurntable,
    characterAnimMode,
    characterAnimSpeed,
    showSkeletonOverlay,
  ]);

    // Handle Real-Time Mirror Reflection Tuning Changes
  useEffect(() => {
    stateRef.current.mirrorTuning =
      sanitizeMirrorReflectionTuning(mirrorTuning);
    const handles = sceneHandlesRef.current;
    if (!handles) return;
    stateRef.current.forceReflectionRefresh = true;
    handles.invalidateReflections();
    handles.requestRender();
  }, [mirrorTuning]);

  // Handle Real-Time Goldia Hair Bow Scale & Placement Changes
  useEffect(() => {
    const sanitized = sanitizeGoldiaBowPlacement(bowPlacement);
    stateRef.current.bowPlacement = sanitized;
    const handles = sceneHandlesRef.current;
    if (!handles) return;
    handles.characterWhitebox.setGoldiaBowPlacement?.(sanitized);
    stateRef.current.forceReflectionRefresh = true;
    handles.invalidateReflections();
    handles.requestRender();
  }, [bowPlacement]);

  // Handle Offline High-Res Super-Sampled Render Request
  useEffect(() => {
    if (offlineRenderTrigger === 0) return;
    const handles = sceneHandlesRef.current;
    if (!handles) return;

    const { renderer, scene, camera } = handles;
    const prevPixelRatio = renderer.getPixelRatio();

    const offlineDpr = handles.isSoftwareGl ? 1.5 : 2.5;
    renderer.setPixelRatio(offlineDpr);
    const st = stateRef.current;
    const isFpOffline = st.activePresetId === "firstperson";
    const fpGroundY = isFpOffline
      ? getCharacterGroundHeight(st.fpX, st.fpZ, st.fpFloorY)
      : -5.82;
    const applyOfflineMirrorGoldia = (
      mirrorPlanePoint: THREE.Vector3,
      mirrorNormal: THREE.Vector3,
      isCharacterOnlyMirror: boolean,
    ) => {
      if (!isFpOffline) return;
      const refl = computeMirrorReflectedGoldiaTransform({
        fpX: st.fpX,
        fpZ: st.fpZ,
        groundY: fpGroundY,
        mirrorPlaneX: mirrorPlanePoint.x,
        mirrorPlaneZ: mirrorPlanePoint.z,
        mirrorNormalX: mirrorNormal.x,
        mirrorNormalZ: mirrorNormal.z,
        isCharacterOnlyMirror,
        tuning: st.mirrorTuning,
      });
      handles.characterWhitebox.characterGroup.scale.setScalar(
        refl.characterScale,
      );
      handles.characterWhitebox.rootGroup.position.set(
        refl.reflX,
        refl.reflY,
        refl.reflZ,
      );
      handles.characterWhitebox.rootGroup.updateMatrixWorld(true);
      handles.studioClayLightsGroup.position.set(
        refl.reflX,
        refl.reflY,
        refl.reflZ,
      );
      handles.studioClayLightsGroup.updateMatrixWorld(true);
    };
    const restoreOfflineMirrorGoldia = () => {
      if (isFpOffline) {
        handles.characterWhitebox.rootGroup.position.set(
          st.fpX,
          fpGroundY,
          st.fpZ,
        );
        handles.studioClayLightsGroup.position.set(st.fpX, fpGroundY, st.fpZ);
        handles.studioClayLightsGroup.updateMatrixWorld(true);
        handles.characterWhitebox.setFirstPersonHeadHidden(true);
      }
    };
    handles.updateRotundaReflections(
      renderer,
      scene,
      camera,
      st.activePresetId !== "orthographic",
      () => handles.characterWhitebox.setFirstPersonHeadHidden(false),
      restoreOfflineMirrorGoldia,
      true,
      applyOfflineMirrorGoldia,
    );
    renderer.render(scene, camera);

    const dataUrl = renderer.domElement.toDataURL("image/png");

    renderer.setPixelRatio(prevPixelRatio);
    handles.updateRotundaReflections(
      renderer,
      scene,
      camera,
      st.activePresetId !== "orthographic",
      () => handles.characterWhitebox.setFirstPersonHeadHidden(false),
      restoreOfflineMirrorGoldia,
      true,
      applyOfflineMirrorGoldia,
    );
    renderer.render(scene, camera);

    callbacksRef.current.onOfflineRenderComplete(dataUrl);
  }, [offlineRenderTrigger]);

  return (
    <>
      <div
        ref={canvasMountRef}
        tabIndex={-1}
        onContextMenu={(e) => {
          if (activePresetId === "firstperson") {
            e.preventDefault();
          }
        }}
        className={`fixed inset-0 w-screen h-screen overflow-hidden bg-[#0d0e1c] outline-none ${
          activePresetId === "firstperson" ? "cursor-crosshair" : ""
        }`}
        aria-label="3D Dream Mirror Labyrinth Interactive Viewport"
      />

      {/* Map224 Abyssal Mint-Teal Psychological Horror Edge Vignette Overlay */}
      {isHorrorMode && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none z-10 transition-opacity duration-500"
          style={{
            background:
              activePresetId === "firstperson"
                ? "radial-gradient(circle at 50% 50%, rgba(0,0,0,0.0) 14%, rgba(1,5,5,0.45) 45%, rgba(0,2,2,0.92) 74%, #000202 100%)"
                : "radial-gradient(circle at 50% 50%, rgba(0,2,2,0.0) 38%, rgba(2,10,9,0.38) 72%, rgba(0,2,2,0.90) 100%)",
          }}
        />
      )}

      {/* Crimson Mirror-Shatter Screen Flash Overlay when Lisette Contacts Player & Vanishes */}
      <div
        ref={contactFlashOverlayRef}
        data-testid="horror-contact-flash"
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none z-10"
        style={{
          opacity: 0,
          background:
            "radial-gradient(circle at 50% 50%, rgba(255,42,102,0.22) 0%, rgba(190,18,60,0.62) 56%, rgba(88,5,28,0.92) 100%)",
        }}
      />

      {/* 3D First-Person Game Center Crosshair & Mouse Look Status Hint */}
      {activePresetId === "firstperson" && (
        <div className="fixed inset-0 pointer-events-none z-10 flex flex-col items-center justify-center">
          {/* Subtle Golden or Spectral Mint-Emerald 3D FPS Center Reticle */}
          <div className="relative flex items-center justify-center w-5 h-5">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isHorrorMode
                  ? "bg-emerald-300/90 shadow-[0_0_10px_rgba(110,231,183,0.95)]"
                  : "bg-amber-300/90 shadow-[0_0_8px_rgba(252,211,77,0.85)]"
              }`}
            />
            <span
              className={`absolute w-4 h-[1px] ${
                isHorrorMode ? "bg-emerald-300/50" : "bg-amber-200/45"
              }`}
            />
            <span
              className={`absolute h-4 w-[1px] ${
                isHorrorMode ? "bg-emerald-300/50" : "bg-amber-200/45"
              }`}
            />
          </div>

          {/* Top-Center 3D Mouse Look Status Banner (only shown when GUI is visible) */}
          {isGuiVisible && (
            <div
              data-testid="fp-mouselook-banner"
              className="fixed top-14 left-1/2 -translate-x-1/2 px-3 py-1 rounded-md bg-[#090a16]/90 border border-white/15 text-[11px] text-slate-200 shadow-lg whitespace-nowrap"
            >
              {isPointerLocked ? (
                <span
                  className={isHorrorMode ? "text-emerald-200" : "text-amber-200"}
                >
                  {t(UI_TEXT.mouseLookLockedPrefix, uiLang)}{" "}
                  <kbd className="px-1 py-0.5 rounded bg-white/10 text-amber-300 font-mono text-[10px]">
                    ESC
                  </kbd>{" "}
                  {t(UI_TEXT.mouseLookLockedSuffix, uiLang)}
                </span>
              ) : (
                <span>
                  {t(UI_TEXT.mouseLookUnlockedPrefix, uiLang)}{" "}
                  <span
                    className={
                      isHorrorMode
                        ? "text-emerald-300 font-medium"
                        : "text-amber-300 font-medium"
                    }
                  >
                    {t(UI_TEXT.mouseLookUnlockedAction, uiLang)}
                  </span>{" "}
                  {t(UI_TEXT.mouseLookUnlockedSuffix, uiLang)}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Gothic Loading Overlay */}
      {isLoading && !initError && (
        <div
          data-testid="labyrinth-loading-overlay"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#090a18] transition-opacity duration-300 pointer-events-none select-none"
        >
          <div className="relative flex flex-col items-center max-w-sm px-6 py-8 rounded-xl border border-amber-400/30 bg-[#121429]/95 shadow-[0_0_50px_rgba(0,0,0,0.8)] text-center">
            {/* Spinning Golden Compass Ring */}
            <div className="w-10 h-10 mb-4 rounded-full border-2 border-amber-400/20 border-t-amber-400 animate-spin" />
            <h2 className="text-sm font-serif tracking-[0.2em] uppercase text-amber-200 mb-1">
              SPECULUM NOCTIS
            </h2>
            <p className="text-xs text-amber-100/70 mb-3 font-serif">
              {t(UI_TEXT.loadingTitleSub, uiLang)}
            </p>
            <p className="text-[11px] text-slate-400 tracking-tight">
              {t(UI_TEXT.loadingDesc, uiLang)}
            </p>
          </div>
        </div>
      )}

      {/* WebGL Error & Recovery Screen */}
      {initError && (
        <div
          data-testid="labyrinth-error-overlay"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#090a18]/95 p-4 select-none"
        >
          <div className="max-w-md w-full p-6 rounded-xl border border-red-500/30 bg-[#161224]/95 shadow-2xl text-center">
            <div className="w-10 h-10 mx-auto mb-3 rounded-full bg-red-500/10 border border-red-500/30 flex items-center justify-center text-red-300 text-lg">
              !
            </div>
            <h2 className="text-base font-serif text-amber-100 mb-2 tracking-wide">
              {t(UI_TEXT.errorOverlayTitle, uiLang)}
            </h2>
            <p className="text-xs text-slate-300 mb-5 leading-relaxed">
              {initError}
            </p>
            <button
              type="button"
              onClick={() => {
                setInitError(null);
                setIsLoading(true);
                setInitKey((k) => k + 1);
              }}
              className="px-5 py-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-medium tracking-wide transition-colors cursor-pointer"
            >
              {t(UI_TEXT.errorOverlayReload, uiLang)}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
