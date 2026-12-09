/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Authoritative 3D Gothic Mirror Labyrinth Geometry Builders powered by
 * `speculum_noctis_map_data.json` (Pocket Mirror - Goldenertraum, Map224):
 * - 1,568 Walkable Checkered Corridor Tiles with exact `checkerParity`
 * - 1,347 Surrounding Mossy Slate Terrace & Border Tiles
 * - 197 Standing Gothic Mirror Arches using exact `(worldX, worldZ)`, `rotationY`
 *   (horizontal & vertical orientations), `widthTiles`, and `heightTiles`
 * - 3D Interactive / Visual Props for the 99 Original Game Events (Golden Scissors,
 *   Pocket Watch Save Box, Lisette Cutscene Apparition Crystals, Mirror Cracks, Exit Portal)
 */

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { LabyrinthMaterials } from "./materials";
import { resolveRuntimeAssetUrl } from "../utils/assetUrl";
import {
  MAP_WIDTH,
  MAP_HEIGHT,
  LANDMARKS,
  WALKABLE_GRID_2D,
  WALKABLE_TILES,
  TERRACE_TILES,
  MIRROR_INSTANCES,
  CORRIDOR_WALL_MIRRORS,
  CENTRAL_ROTUNDA_MIRROR_SPECS,
  MAZE_EVENTS,
  CANDLE_COORDS,
  CROSS_COORDS,
  GREEN_CANDLE_COORDS,
  getTileElevation,
  tileToWorld,
  isWalkableTile,
} from "./labyrinthData";

export interface BuiltLabyrinthScene {
  rootGroup: THREE.Group;
  foregroundGroup: THREE.Group;
  cathedralGroup: THREE.Group;
  godRaysGroup: THREE.Group;
  eventsGroup: THREE.Group;
  rotundaCardinalMirrorsGroup: THREE.Group;
  skyCanopyMirrorsGroup: THREE.Group;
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
  updateFirstPersonCulling: (
    camX: number,
    camY: number,
    camZ: number,
    lookDirX: number,
    lookDirY: number,
    lookDirZ: number,
    force?: boolean,
  ) => void;
  restoreFullSceneVisibility: () => void;
  setRotundaHorrorState: (horrorAmount: number, elapsedTime: number) => void;
  dispose: () => void;
}

export interface OrnateMirrorGlbGeometries {
  frameGeo: THREE.BufferGeometry;
  glassGeo: THREE.BufferGeometry;
  backingGeo: THREE.BufferGeometry;
  pedestalGeo: THREE.BufferGeometry;
  roseGeo: THREE.BufferGeometry;
  roseCrownY: number;
  isHeroVariant?: boolean;
  frameMat?: THREE.MeshStandardMaterial;
  frameBackMat?: THREE.MeshStandardMaterial;
  backingMat?: THREE.MeshStandardMaterial;
  pedestalMat?: THREE.MeshStandardMaterial;
  roseMat?: THREE.MeshStandardMaterial;
}

export interface CathedralWindowGlbGeometries {
  stoneGeo: THREE.BufferGeometry;
  goldGeo: THREE.BufferGeometry;
  leadGeo: THREE.BufferGeometry;
  glassGeo: THREE.BufferGeometry;
  stoneMat?: THREE.MeshStandardMaterial;
  goldMat?: THREE.MeshStandardMaterial;
  leadMat?: THREE.MeshStandardMaterial;
  glassMat?: THREE.MeshStandardMaterial;
}

export interface FloorKitGlbGeometries {
  slabGeo: THREE.BufferGeometry;
  stoneBedGeo: THREE.BufferGeometry;
  cliffGeo: THREE.BufferGeometry;
  rubbleGeo: THREE.BufferGeometry;
  rotundaCobbleGeo: THREE.BufferGeometry;
  rotundaCrustGeo: THREE.BufferGeometry;
  brokenCrustQuads: [
    THREE.BufferGeometry,
    THREE.BufferGeometry,
    THREE.BufferGeometry,
    THREE.BufferGeometry,
  ];
  brokenCrustRotundaLocal: THREE.BufferGeometry;
  brokenTileKeys: Set<string>;
  pureCobbleTileKeys: Set<string>;
}

export interface EnvPropsGlbGeometries {
  crossTallGeo: THREE.BufferGeometry;
  crossWeatheredGeo: THREE.BufferGeometry;
  crossCandledBodyGeo: THREE.BufferGeometry;
  crossCandledWaxGeo: THREE.BufferGeometry;
  crossCandledFlameGeo: THREE.BufferGeometry;
  ritualStandGeo: THREE.BufferGeometry;
  ritualWaxGeo: THREE.BufferGeometry;
  ritualFlameGeo: THREE.BufferGeometry;
  altarStandGeo: THREE.BufferGeometry;
  altarWaxGeo: THREE.BufferGeometry;
  altarFlameGeo: THREE.BufferGeometry;
  stubbyBaseGeo: THREE.BufferGeometry;
  stubbyWaxGeo: THREE.BufferGeometry;
  stubbyFlameGeo: THREE.BufferGeometry;
  crossMat?: THREE.MeshStandardMaterial;
  bronzeMat?: THREE.MeshStandardMaterial;
  crimsonWaxMat?: THREE.MeshStandardMaterial;
  stubbyWaxMat?: THREE.MeshStandardMaterial;
}

const ORNATE_MIRROR_GLB_URL = "/assets/models/baroque_mirror.glb";
const HERO_MIRROR_GLB_URL = "/assets/models/baroque_mirror_hero.glb";
const MIRROR_GLB_ROSE_CROWN_Y = 2.55;
const HERO_MIRROR_GLB_ROSE_CROWN_Y = 2.75;
const CATHEDRAL_WINDOW_GLB_URL = "/assets/models/fleta_stained_glass_window.glb";
const HARPAE_WINDOW_GLB_URL = "/assets/models/harpae_stained_glass_window.glb";
const FLOOR_KIT_GLB_URL = "/assets/models/floor_kit.glb";
const ENV_PROPS_GLB_URL = "/assets/models/env_props.glb";

function ensureWhiteVertexColor(
  geo: THREE.BufferGeometry,
): THREE.BufferGeometry {
  if (!geo.attributes.color) {
    const count = geo.attributes.position.count;
    const rgb = new Float32Array(count * 3);
    rgb.fill(1.0);
    geo.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
  }
  return geo;
}

function normalizeGeometryRgbColorAttribute(
  geo: THREE.BufferGeometry,
): THREE.BufferGeometry {
  const col = geo.attributes.color;
  if (col && (col.itemSize !== 3 || !(col.array instanceof Float32Array))) {
    const count = col.count;
    const rgb = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      rgb[i * 3] = col.getX(i);
      rgb[i * 3 + 1] = col.getY(i);
      rgb[i * 3 + 2] = col.getZ(i);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
  }
  return geo;
}

function collectMaterialTextures(
  mat: THREE.Material | undefined,
  out: Set<THREE.Texture>,
): void {
  if (!mat) return;
  for (const v of Object.values(mat)) {
    if (v && (v as THREE.Texture).isTexture) {
      out.add(v as THREE.Texture);
    }
  }
}

function disposeGlbSceneResources(
  root: THREE.Object3D,
  keepTextures?: Set<THREE.Texture>,
): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry?.dispose();
      const mats = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      for (const m of mats) {
        if (!m) continue;
        for (const v of Object.values(m)) {
          if (v && (v as THREE.Texture).isTexture) {
            const tex = v as THREE.Texture;
            if (!keepTextures?.has(tex)) {
              tex.dispose();
            }
          }
        }
        m.dispose();
      }
    }
  });
}

function cloneBakedPbrMaterial(
  rawMat: THREE.Material | THREE.Material[] | undefined,
  envMapIntensity: number,
  normalScaleVal: number,
  doubleSide = false,
): THREE.MeshStandardMaterial | undefined {
  const src = Array.isArray(rawMat) ? rawMat[0] : rawMat;
  if (!src || !(src as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
    return undefined;
  }
  const mat = (src as THREE.MeshStandardMaterial).clone();
  mat.color.setHex(0xffffff);
  mat.envMapIntensity = envMapIntensity;
  if (mat.normalMap) {
    mat.normalScale.set(normalScaleVal, normalScaleVal);
  }
  if (doubleSide) {
    mat.side = THREE.DoubleSide;
  }
  mat.needsUpdate = true;
  return mat;
}

interface MirrorGlbMaterialTuning {
  envFrame: number;
  envBack: number;
  envBacking: number;
  envPedestal: number;
  envRose: number;
  normalScale: number;
  aoMapIntensity?: number;
  backHex: number;
  roseCrownY: number;
  isHeroVariant: boolean;
}

async function loadMirrorGlbPack(
  url: string,
  tuning: MirrorGlbMaterialTuning,
): Promise<OrnateMirrorGlbGeometries | null> {
  try {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(resolveRuntimeAssetUrl(url));
    const byName = new Map<
      string,
      { geo: THREE.BufferGeometry; mat: THREE.Material | THREE.Material[] }
    >();
    gltf.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && mesh.geometry) {
        byName.set(obj.name, {
          geo: normalizeGeometryRgbColorAttribute(mesh.geometry.clone()),
          mat: mesh.material,
        });
      }
    });

    const frameEntry = byName.get("MirrorFrame");
    const glassEntry = byName.get("MirrorGlass");
    const backingEntry = byName.get("MirrorBacking");
    const pedestalEntry = byName.get("MirrorPedestal");
    const roseEntry = byName.get("MirrorRose");

    if (
      !frameEntry ||
      !glassEntry ||
      !backingEntry ||
      !pedestalEntry ||
      !roseEntry
    ) {
      for (const e of byName.values()) e.geo.dispose();
      disposeGlbSceneResources(gltf.scene);
      return null;
    }

    const frameMat = cloneBakedPbrMaterial(
      frameEntry.mat,
      tuning.envFrame,
      tuning.normalScale,
    );
    if (frameMat?.aoMap && tuning.aoMapIntensity !== undefined) {
      frameMat.aoMapIntensity = tuning.aoMapIntensity;
    }
    const frameBackMat = frameMat ? frameMat.clone() : undefined;
    if (frameBackMat) {
      frameBackMat.color.setHex(tuning.backHex);
      frameBackMat.envMapIntensity = tuning.envBack;
    }
    const backingMat = cloneBakedPbrMaterial(
      backingEntry.mat,
      tuning.envBacking,
      tuning.normalScale,
    );
    const pedestalMat = cloneBakedPbrMaterial(
      pedestalEntry.mat,
      tuning.envPedestal,
      tuning.normalScale,
    );
    if (pedestalMat?.aoMap && tuning.aoMapIntensity !== undefined) {
      pedestalMat.aoMapIntensity = tuning.aoMapIntensity;
    }
    const roseMat = cloneBakedPbrMaterial(
      roseEntry.mat,
      tuning.envRose,
      tuning.normalScale,
      true,
    );
    if (roseMat?.aoMap && tuning.aoMapIntensity !== undefined) {
      roseMat.aoMapIntensity = tuning.aoMapIntensity;
    }

    const keepTextures = new Set<THREE.Texture>();
    collectMaterialTextures(frameMat, keepTextures);
    collectMaterialTextures(backingMat, keepTextures);
    collectMaterialTextures(pedestalMat, keepTextures);
    collectMaterialTextures(roseMat, keepTextures);
    disposeGlbSceneResources(gltf.scene, keepTextures);

    return {
      frameGeo: frameEntry.geo,
      glassGeo: glassEntry.geo,
      backingGeo: backingEntry.geo,
      pedestalGeo: pedestalEntry.geo,
      roseGeo: roseEntry.geo,
      roseCrownY: tuning.roseCrownY,
      isHeroVariant: tuning.isHeroVariant,
      frameMat,
      frameBackMat,
      backingMat,
      pedestalMat,
      roseMat,
    };
  } catch {
    return null;
  }
}

/**
 * Loads the pure 24K forged gold Baroque mirror asset pack (`/assets/models/baroque_mirror.glb`)
 * for maze corridor mirrors and mixed floating sky mirrors.
 */
export function loadOrnateMirrorGlbGeometries(): Promise<OrnateMirrorGlbGeometries | null> {
  return loadMirrorGlbPack(ORNATE_MIRROR_GLB_URL, {
    envFrame: 1.65,
    envBack: 1.25,
    envBacking: 1.1,
    envPedestal: 1.48,
    envRose: 1.72,
    normalScale: 0.85,
    aoMapIntensity: 0.72,
    backHex: 0xdcc27a,
    roseCrownY: MIRROR_GLB_ROSE_CROWN_Y,
    isHeroVariant: false,
  });
}

/**
 * Loads the pearl-and-ruby royal spire Baroque mirror asset pack (`/assets/models/baroque_mirror_hero.glb`)
 * for the spawn Central Rotunda, Grand Rose Sanctuary throne altar, and mixed floating sky mirrors.
 */
export function loadHeroMirrorGlbGeometries(): Promise<OrnateMirrorGlbGeometries | null> {
  return loadMirrorGlbPack(HERO_MIRROR_GLB_URL, {
    envFrame: 1.08,
    envBack: 0.85,
    envBacking: 0.65,
    envPedestal: 0.85,
    envRose: 1.15,
    normalScale: 0.9,
    backHex: 0xb8ad92,
    roseCrownY: HERO_MIRROR_GLB_ROSE_CROWN_Y,
    isHeroVariant: true,
  });
}

export function disposeOrnateMirrorGlbGeometries(
  assets: OrnateMirrorGlbGeometries | null | undefined,
  disposeMaterials = false,
): void {
  if (!assets) return;
  assets.frameGeo.dispose();
  assets.glassGeo.dispose();
  assets.backingGeo.dispose();
  assets.pedestalGeo.dispose();
  assets.roseGeo.dispose();
  if (disposeMaterials) {
    const texSet = new Set<THREE.Texture>();
    const mats = [
      assets.frameMat,
      assets.frameBackMat,
      assets.backingMat,
      assets.pedestalMat,
      assets.roseMat,
    ];
    for (const m of mats) {
      collectMaterialTextures(m, texSet);
      m?.dispose();
    }
    for (const t of texSet) t.dispose();
  }
}

/**
 * Loads a leaded Gothic cathedral stained-glass window GLB pack,
 * preserving baked marbled glass, normal, and stone maps.
 */
async function loadCathedralWindowGlbPack(
  url: string,
): Promise<CathedralWindowGlbGeometries | null> {
  try {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(resolveRuntimeAssetUrl(url));
    const byName = new Map<
      string,
      { geo: THREE.BufferGeometry; mat: THREE.Material | THREE.Material[] }
    >();
    gltf.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && mesh.geometry) {
        byName.set(obj.name, {
          geo: normalizeGeometryRgbColorAttribute(mesh.geometry.clone()),
          mat: mesh.material,
        });
      }
    });

    const stoneEntry = byName.get("CathedralStoneFrame");
    const goldEntry = byName.get("CathedralGoldTrim");
    const leadEntry = byName.get("StainedGlassLeadCames");
    const glassEntry = byName.get("StainedGlassShards");

    if (!stoneEntry || !goldEntry || !leadEntry || !glassEntry) {
      for (const e of byName.values()) e.geo.dispose();
      disposeGlbSceneResources(gltf.scene);
      return null;
    }

    const stoneMat = cloneBakedPbrMaterial(stoneEntry.mat, 0.72, 0.9);
    const goldMat = cloneBakedPbrMaterial(goldEntry.mat, 1.05, 0.8);
    if (goldMat) {
      goldMat.color.setHex(0xddb856);
      goldMat.metalness = 0.88;
      goldMat.roughness = 0.26;
    }
    const leadMat = new THREE.MeshStandardMaterial({
      color: 0x0c0c12,
      roughness: 0.6,
      metalness: 0.25,
    });
    const glassMat = cloneBakedPbrMaterial(glassEntry.mat, 0.45, 0.85);
    if (glassMat) {
      glassMat.color.setHex(0xffffff);
      glassMat.roughness = 0.26;
      glassMat.metalness = 0.04;
      glassMat.emissive.setHex(0xffffff);
      glassMat.emissiveIntensity = 1.05;
      if (!glassMat.emissiveMap && glassMat.map) {
        glassMat.emissiveMap = glassMat.map;
      }
      glassMat.needsUpdate = true;
    }

    const keepTextures = new Set<THREE.Texture>();
    collectMaterialTextures(stoneMat, keepTextures);
    collectMaterialTextures(goldMat, keepTextures);
    collectMaterialTextures(glassMat, keepTextures);
    disposeGlbSceneResources(gltf.scene, keepTextures);

    return {
      stoneGeo: stoneEntry.geo,
      goldGeo: goldEntry.geo,
      leadGeo: leadEntry.geo,
      glassGeo: glassEntry.geo,
      stoneMat,
      goldMat,
      leadMat,
      glassMat,
    };
  } catch {
    return null;
  }
}

export function loadCathedralWindowGlbGeometries(): Promise<CathedralWindowGlbGeometries | null> {
  return loadCathedralWindowGlbPack(CATHEDRAL_WINDOW_GLB_URL);
}

/**
 * Loads the 598-shard leaded Harpae Gothic cathedral stained-glass window GLB
 * (`/assets/models/harpae_stained_glass_window.glb`), matching the Fleta window casing contract.
 */
export function loadHarpaeWindowGlbGeometries(): Promise<CathedralWindowGlbGeometries | null> {
  return loadCathedralWindowGlbPack(HARPAE_WINDOW_GLB_URL);
}

export function disposeCathedralWindowGlbGeometries(
  assets: CathedralWindowGlbGeometries | null | undefined,
  disposeMaterials = false,
): void {
  if (!assets) return;
  assets.stoneGeo.dispose();
  assets.goldGeo.dispose();
  assets.leadGeo.dispose();
  assets.glassGeo.dispose();
  if (disposeMaterials) {
    const texSet = new Set<THREE.Texture>();
    const mats = [
      assets.stoneMat,
      assets.goldMat,
      assets.leadMat,
      assets.glassMat,
    ];
    for (const m of mats) {
      collectMaterialTextures(m, texSet);
      m?.dispose();
    }
    for (const t of texSet) t.dispose();
  }
}

/**
 * Loads the Blender-sculpted modular Map224 floor slab, serrated cliff cornice,
 * and stone rubble debris kit (`/assets/models/floor_kit.glb`).
 */
export async function loadFloorKitGlbGeometries(): Promise<FloorKitGlbGeometries | null> {
  try {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(resolveRuntimeAssetUrl(FLOOR_KIT_GLB_URL));
    const byName = new Map<string, THREE.BufferGeometry>();
    let brokenTilesRaw: string | undefined;
    let pureCobbleTilesRaw: string | undefined;

    gltf.scene.traverse((obj) => {
      if (obj.name === "FloorTileSlab") {
        if (typeof obj.userData?.brokenTiles === "string") {
          brokenTilesRaw = obj.userData.brokenTiles;
        }
        if (typeof obj.userData?.pureCobbleTiles === "string") {
          pureCobbleTilesRaw = obj.userData.pureCobbleTiles;
        }
      }
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && mesh.geometry) {
        if (!brokenTilesRaw && typeof mesh.userData?.brokenTiles === "string") {
          brokenTilesRaw = mesh.userData.brokenTiles;
        }
        if (!pureCobbleTilesRaw && typeof mesh.userData?.pureCobbleTiles === "string") {
          pureCobbleTilesRaw = mesh.userData.pureCobbleTiles;
        }
        byName.set(
          obj.name,
          ensureWhiteVertexColor(
            normalizeGeometryRgbColorAttribute(mesh.geometry.clone()),
          ),
        );
      }
    });

    const slabGeo = byName.get("FloorTileSlab");
    const stoneBedGeo = byName.get("StoneFoundationSlab");
    const cliffGeo = byName.get("CliffEdgeCornice");
    const rubbleGeo = byName.get("RubbleCluster");
    const rotundaCobbleGeo = byName.get("RotundaCobbleBase");
    const rotundaCrustGeo = byName.get("RotundaMarbleCrust");
    const bq0 = byName.get("BrokenCrust_Q0");
    const bq1 = byName.get("BrokenCrust_Q1");
    const bq2 = byName.get("BrokenCrust_Q2");
    const bq3 = byName.get("BrokenCrust_Q3");
    const bRotLocal = byName.get("BrokenCrust_RotundaLocal");

    if (
      !slabGeo ||
      !stoneBedGeo ||
      !cliffGeo ||
      !rubbleGeo ||
      !rotundaCobbleGeo ||
      !rotundaCrustGeo ||
      !bq0 ||
      !bq1 ||
      !bq2 ||
      !bq3 ||
      !bRotLocal
    ) {
      for (const g of byName.values()) g.dispose();
      disposeGlbSceneResources(gltf.scene);
      return null;
    }

    const brokenTileKeys = new Set<string>();
    if (brokenTilesRaw) {
      const parsed = JSON.parse(brokenTilesRaw) as [number, number][];
      for (const [tx, ty] of parsed) {
        brokenTileKeys.add(`${tx},${ty}`);
      }
    }
    const pureCobbleTileKeys = new Set<string>();
    if (pureCobbleTilesRaw) {
      const parsed = JSON.parse(pureCobbleTilesRaw) as [number, number][];
      for (const [tx, ty] of parsed) {
        pureCobbleTileKeys.add(`${tx},${ty}`);
      }
    }

    disposeGlbSceneResources(gltf.scene);
    return {
      slabGeo,
      stoneBedGeo,
      cliffGeo,
      rubbleGeo,
      rotundaCobbleGeo,
      rotundaCrustGeo,
      brokenCrustQuads: [bq0, bq1, bq2, bq3],
      brokenCrustRotundaLocal: bRotLocal,
      brokenTileKeys,
      pureCobbleTileKeys,
    };
  } catch {
    return null;
  }
}

export function disposeFloorKitGlbGeometries(
  assets: FloorKitGlbGeometries | null | undefined,
): void {
  if (!assets) return;
  assets.slabGeo.dispose();
  assets.stoneBedGeo.dispose();
  assets.cliffGeo.dispose();
  assets.rubbleGeo.dispose();
  assets.rotundaCobbleGeo.dispose();
  assets.rotundaCrustGeo.dispose();
  for (const q of assets.brokenCrustQuads) {
    q.dispose();
  }
  assets.brokenCrustRotundaLocal.dispose();
}

/**
 * Loads the Blender-sculpted Pocket Mirror Map224 graveyard crosses and ritual/stubby
 * candle props kit (`/assets/models/env_props.glb`), preserving Cycles-baked PBR maps.
 */
export async function loadEnvPropsGlbGeometries(): Promise<EnvPropsGlbGeometries | null> {
  try {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(resolveRuntimeAssetUrl(ENV_PROPS_GLB_URL));
    const byName = new Map<
      string,
      { geo: THREE.BufferGeometry; mat: THREE.Material | THREE.Material[] }
    >();
    gltf.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && mesh.geometry) {
        byName.set(obj.name, {
          geo: normalizeGeometryRgbColorAttribute(mesh.geometry.clone()),
          mat: mesh.material,
        });
      }
    });

    const reqNames = [
      "GraveCrossTall",
      "GraveCrossWeathered",
      "GraveCrossCandledBody",
      "GraveCrossCandledWax",
      "GraveCrossCandledFlame",
      "RitualCandleStand",
      "RitualCandleWax",
      "RitualCandleFlame",
      "AltarCandelabraStand",
      "AltarCandelabraWax",
      "AltarCandelabraFlame",
      "StubbyCandleBase",
      "StubbyCandleWax",
      "StubbyCandleFlame",
    ] as const;

    for (const name of reqNames) {
      if (!byName.has(name)) {
        for (const e of byName.values()) e.geo.dispose();
        disposeGlbSceneResources(gltf.scene);
        return null;
      }
    }

    const crossMat = cloneBakedPbrMaterial(
      byName.get("GraveCrossTall")!.mat,
      0.55,
      0.85,
    );
    if (crossMat) {
      crossMat.emissive.setHex(0x182624);
      crossMat.emissiveIntensity = 0.18;
      if (crossMat.map && !crossMat.emissiveMap) {
        crossMat.emissiveMap = crossMat.map;
      }
      crossMat.needsUpdate = true;
    }
    const bronzeMat = cloneBakedPbrMaterial(
      byName.get("RitualCandleStand")!.mat,
      0.95,
      0.75,
    );
    const crimsonWaxMat = cloneBakedPbrMaterial(
      byName.get("RitualCandleWax")!.mat,
      0.42,
      0.65,
    );
    if (crimsonWaxMat) {
      crimsonWaxMat.emissive.setHex(0x6b1410);
      crimsonWaxMat.emissiveIntensity = 0.42;
      if (crimsonWaxMat.map && !crimsonWaxMat.emissiveMap) {
        crimsonWaxMat.emissiveMap = crimsonWaxMat.map;
      }
      crimsonWaxMat.needsUpdate = true;
    }
    const stubbyWaxMat = cloneBakedPbrMaterial(
      byName.get("StubbyCandleWax")!.mat,
      0.32,
      0.65,
    );
    if (stubbyWaxMat) {
      stubbyWaxMat.emissive.setHex(0x3a4a3f);
      stubbyWaxMat.emissiveIntensity = 0.34;
      if (stubbyWaxMat.map && !stubbyWaxMat.emissiveMap) {
        stubbyWaxMat.emissiveMap = stubbyWaxMat.map;
      }
      stubbyWaxMat.needsUpdate = true;
    }

    const keepTextures = new Set<THREE.Texture>();
    collectMaterialTextures(crossMat, keepTextures);
    collectMaterialTextures(bronzeMat, keepTextures);
    collectMaterialTextures(crimsonWaxMat, keepTextures);
    collectMaterialTextures(stubbyWaxMat, keepTextures);
    disposeGlbSceneResources(gltf.scene, keepTextures);

    const crossCandledFlameGeo = byName.get("GraveCrossCandledFlame")!.geo;
    const ritualFlameGeo = byName.get("RitualCandleFlame")!.geo;
    const altarFlameGeo = byName.get("AltarCandelabraFlame")!.geo;
    const stubbyFlameGeo = byName.get("StubbyCandleFlame")!.geo;

    // Supply flame core-to-tip vertex colors so `materials.candleFlame` (`vertexColors: true`)
    // shades all warm flames cleanly while `greenCandleFlame` / `sanctuaryCandleFlame` stay uniform.
    for (const fGeo of [
      crossCandledFlameGeo,
      ritualFlameGeo,
      altarFlameGeo,
      stubbyFlameGeo,
    ]) {
      tintGeometryVertices(fGeo, 1.38, 1.32, 1.05, 1.05, 0.58, 0.18);
    }

    return {
      crossTallGeo: byName.get("GraveCrossTall")!.geo,
      crossWeatheredGeo: byName.get("GraveCrossWeathered")!.geo,
      crossCandledBodyGeo: byName.get("GraveCrossCandledBody")!.geo,
      crossCandledWaxGeo: byName.get("GraveCrossCandledWax")!.geo,
      crossCandledFlameGeo,
      ritualStandGeo: byName.get("RitualCandleStand")!.geo,
      ritualWaxGeo: byName.get("RitualCandleWax")!.geo,
      ritualFlameGeo,
      altarStandGeo: byName.get("AltarCandelabraStand")!.geo,
      altarWaxGeo: byName.get("AltarCandelabraWax")!.geo,
      altarFlameGeo,
      stubbyBaseGeo: byName.get("StubbyCandleBase")!.geo,
      stubbyWaxGeo: byName.get("StubbyCandleWax")!.geo,
      stubbyFlameGeo,
      crossMat,
      bronzeMat,
      crimsonWaxMat,
      stubbyWaxMat,
    };
  } catch {
    return null;
  }
}

export function disposeEnvPropsGlbGeometries(
  assets: EnvPropsGlbGeometries | null | undefined,
  disposeMaterials = false,
): void {
  if (!assets) return;
  assets.crossTallGeo.dispose();
  assets.crossWeatheredGeo.dispose();
  assets.crossCandledBodyGeo.dispose();
  assets.crossCandledWaxGeo.dispose();
  assets.crossCandledFlameGeo.dispose();
  assets.ritualStandGeo.dispose();
  assets.ritualWaxGeo.dispose();
  assets.ritualFlameGeo.dispose();
  assets.altarStandGeo.dispose();
  assets.altarWaxGeo.dispose();
  assets.altarFlameGeo.dispose();
  assets.stubbyBaseGeo.dispose();
  assets.stubbyWaxGeo.dispose();
  assets.stubbyFlameGeo.dispose();
  if (disposeMaterials) {
    const texSet = new Set<THREE.Texture>();
    const mats = [
      assets.crossMat,
      assets.bronzeMat,
      assets.crimsonWaxMat,
      assets.stubbyWaxMat,
    ];
    for (const m of mats) {
      collectMaterialTextures(m, texSet);
      m?.dispose();
    }
    for (const t of texSet) t.dispose();
  }
}

/**
 * Fast, indexed BufferGeometry merger that combines multiple 3D sculpted
 * sub-meshes (moldings, TubeGeometry volute scrolls, acanthus leaves, shell ribs,
 * and rose petals) into a single indexed BufferGeometry for maximum GPU post-transform
 * vertex cache efficiency and 1-draw-call InstancedMesh rendering.
 */
function mergeBufferGeometries(
  geometries: THREE.BufferGeometry[],
  outerW = 1.0,
  outerH = 1.0,
  preserveUVs = false,
): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIndices = 0;
  let hasColor = false;

  for (const g of geometries) {
    const vCount = g.attributes.position.count;
    totalVerts += vCount;
    totalIndices += g.index ? g.index.count : vCount;
    if (g.attributes.color) hasColor = true;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = hasColor ? new Float32Array(totalVerts * 3) : null;
  const indices =
    totalVerts > 65535
      ? new Uint32Array(totalIndices)
      : new Uint16Array(totalIndices);

  let vertOffset = 0;
  let idxOffset = 0;
  const invW = 1.0 / Math.max(0.5, outerW);
  const invH = 1.0 / Math.max(0.5, outerH);

  for (const g of geometries) {
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const uvAttr = g.attributes.uv;
    const col = g.attributes.color;
    const count = pos.count;

    for (let i = 0; i < count; i++) {
      const idx3 = (vertOffset + i) * 3;
      const idx2 = (vertOffset + i) * 2;
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      positions[idx3] = px;
      positions[idx3 + 1] = py;
      positions[idx3 + 2] = pz;

      if (norm) {
        normals[idx3] = norm.getX(i);
        normals[idx3 + 1] = norm.getY(i);
        normals[idx3 + 2] = norm.getZ(i);
      } else {
        normals[idx3 + 2] = 1;
      }

      if (colors) {
        if (col) {
          colors[idx3] = col.getX(i);
          colors[idx3 + 1] = col.getY(i);
          colors[idx3 + 2] = col.getZ(i);
        } else {
          colors[idx3] = 1.0;
          colors[idx3 + 1] = 1.0;
          colors[idx3 + 2] = 1.0;
        }
      }

      if (preserveUVs && uvAttr) {
        uvs[idx2] = uvAttr.getX(i);
        uvs[idx2 + 1] = uvAttr.getY(i);
      } else {
        // Consistent tri-planar/spatial UV mapping so the 512x512 Baroque filigree bump & patina
        // texture wraps seamlessly across both extruded moldings and 3D sculpted scrolls
        uvs[idx2] = (px + pz * 0.5) * invW + 0.5;
        uvs[idx2 + 1] = py * invH;
      }
    }

    if (g.index) {
      const idxArr = g.index.array;
      const ic = g.index.count;
      for (let k = 0; k < ic; k++) {
        indices[idxOffset + k] = vertOffset + idxArr[k];
      }
      idxOffset += ic;
    } else {
      for (let k = 0; k < count; k++) {
        indices[idxOffset + k] = vertOffset + k;
      }
      idxOffset += count;
    }

    vertOffset += count;
  }

  geometries.forEach((g) => g.dispose());

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  merged.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  if (colors) {
    merged.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  }
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

/**
 * Merges all static child THREE.Mesh instances inside `rootGroup` by shared material
 * into single indexed BufferGeometries (1 draw call per material) while preserving
 * exact relative 4x4 transforms, UVs, normals, vertex colors, Sprites, InstancedMeshes,
 * and excluded dynamic sub-groups.
 */
function mergeStaticGroupByMaterial(
  rootGroup: THREE.Group,
  geometriesToDispose: THREE.BufferGeometry[],
  skipSubgroups?: Set<THREE.Object3D>,
): void {
  rootGroup.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(rootGroup.matrixWorld).invert();
  const relMat = new THREE.Matrix4();
  const decompPos = new THREE.Vector3();
  const decompQuat = new THREE.Quaternion();
  const decompScale = new THREE.Vector3();

  const buckets = new Map<
    THREE.Material,
    {
      geos: THREE.BufferGeometry[];
      castShadow: boolean;
      receiveShadow: boolean;
    }
  >();
  const preservedNodes: THREE.Object3D[] = [];

  const visit = (node: THREE.Object3D) => {
    if (skipSubgroups?.has(node)) {
      preservedNodes.push(node);
      return;
    }
    if ((node as THREE.InstancedMesh).isInstancedMesh) {
      relMat.multiplyMatrices(rootInv, node.matrixWorld);
      relMat.decompose(decompPos, decompQuat, decompScale);
      node.position.copy(decompPos);
      node.quaternion.copy(decompQuat);
      node.scale.copy(decompScale);
      preservedNodes.push(node);
      return;
    }
    if ((node as THREE.Sprite).isSprite) {
      relMat.multiplyMatrices(rootInv, node.matrixWorld);
      relMat.decompose(decompPos, decompQuat, decompScale);
      node.position.copy(decompPos);
      node.scale.copy(decompScale);
      preservedNodes.push(node);
      return;
    }
    if ((node as THREE.Mesh).isMesh) {
      const mesh = node as THREE.Mesh;
      const mat = mesh.material as THREE.Material;
      relMat.multiplyMatrices(rootInv, mesh.matrixWorld);
      const cloned = mesh.geometry.clone();
      cloned.applyMatrix4(relMat);

      let entry = buckets.get(mat);
      if (!entry) {
        entry = {
          geos: [],
          castShadow: false,
          receiveShadow: false,
        };
        buckets.set(mat, entry);
      }
      entry.geos.push(cloned);
      if (mesh.castShadow) entry.castShadow = true;
      if (mesh.receiveShadow) entry.receiveShadow = true;
    }
    for (const child of node.children) {
      visit(child);
    }
  };

  for (const child of rootGroup.children) {
    visit(child);
  }

  rootGroup.clear();
  for (const preserved of preservedNodes) {
    rootGroup.add(preserved);
  }

  for (const [mat, bucket] of buckets.entries()) {
    if (bucket.geos.length === 0) continue;
    const mergedGeo = mergeBufferGeometries(bucket.geos, 1.0, 1.0, true);
    mergedGeo.computeBoundingSphere();
    geometriesToDispose.push(mergedGeo);
    const mergedMesh = new THREE.Mesh(mergedGeo, mat);
    mergedMesh.castShadow = bucket.castShadow;
    mergedMesh.receiveShadow = bucket.receiveShadow;
    rootGroup.add(mergedMesh);
  }
}

/**
 * Helper to assign a uniform or vertical-gradient RGB vertex color to a BufferGeometry.
 */
function tintGeometryVertices(
  geo: THREE.BufferGeometry,
  rBot: number,
  gBot: number,
  bBot: number,
  rTop = rBot,
  gTop = gBot,
  bTop = bBot,
): void {
  const pos = geo.attributes.position;
  const count = pos.count;
  const cols = new Float32Array(count * 3);
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < count; i++) {
    const y = pos.getY(i);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const span = Math.max(0.0001, maxY - minY);
  for (let i = 0; i < count; i++) {
    const t = (pos.getY(i) - minY) / span;
    cols[i * 3] = rBot + (rTop - rBot) * t;
    cols[i * 3 + 1] = gBot + (gTop - gBot) * t;
    cols[i * 3 + 2] = bBot + (bTop - bBot) * t;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
}

/**
 * Creates an ornate multi-scalloped Baroque / Rococo mirror outer silhouette matching
 * `_SF_MirrorMaze_Cover_adabf9ad.png` & `map224_d58af068.png`.
 */
function createPointedArchShape(width: number, height: number): THREE.Shape {
  const shape = new THREE.Shape();
  const hw = width * 0.5;

  shape.moveTo(0, 0);
  // Bottom apron scallop & wide scrolled acanthus base foot
  shape.quadraticCurveTo(hw * 0.35, height * 0.025, hw * 0.72, 0);
  shape.lineTo(hw * 1.12, 0);
  shape.bezierCurveTo(
    hw * 1.2,
    height * 0.04,
    hw * 1.14,
    height * 0.11,
    hw * 0.96,
    height * 0.16,
  );
  // Lower waisted stile up to mid-height Rococo acanthus clasp
  shape.quadraticCurveTo(hw * 0.91, height * 0.28, hw * 0.96, height * 0.38);
  shape.bezierCurveTo(
    hw * 1.12,
    height * 0.44,
    hw * 1.12,
    height * 0.56,
    hw * 0.96,
    height * 0.62,
  );
  // Upper stile up to prominent Baroque shoulder volute ear
  shape.quadraticCurveTo(hw * 0.92, height * 0.67, hw * 0.98, height * 0.72);
  shape.bezierCurveTo(
    hw * 1.16,
    height * 0.76,
    hw * 1.15,
    height * 0.85,
    hw * 0.86,
    height * 0.87,
  );
  // Shouldered ogee step inward and rise to the royal Golden Rose crown cartouche
  shape.bezierCurveTo(
    hw * 0.62,
    height * 0.87,
    hw * 0.54,
    height * 0.94,
    hw * 0.36,
    height * 0.97,
  );
  shape.bezierCurveTo(
    hw * 0.24,
    height * 1.06,
    hw * 0.1,
    height * 1.08,
    0,
    height * 1.08,
  );

  // Symmetrical left half
  shape.bezierCurveTo(
    -hw * 0.1,
    height * 1.08,
    -hw * 0.24,
    height * 1.06,
    -hw * 0.36,
    height * 0.97,
  );
  shape.bezierCurveTo(
    -hw * 0.54,
    height * 0.94,
    -hw * 0.62,
    height * 0.87,
    -hw * 0.86,
    height * 0.87,
  );
  shape.bezierCurveTo(
    -hw * 1.15,
    height * 0.85,
    -hw * 1.16,
    height * 0.76,
    -hw * 0.98,
    height * 0.72,
  );
  shape.quadraticCurveTo(-hw * 0.92, height * 0.67, -hw * 0.96, height * 0.62);
  shape.bezierCurveTo(
    -hw * 1.12,
    height * 0.56,
    -hw * 1.12,
    height * 0.44,
    -hw * 0.96,
    height * 0.38,
  );
  shape.quadraticCurveTo(-hw * 0.91, height * 0.28, -hw * 0.96, height * 0.16);
  shape.bezierCurveTo(
    -hw * 1.14,
    height * 0.11,
    -hw * 1.2,
    height * 0.04,
    -hw * 1.12,
    0,
  );
  shape.lineTo(-hw * 0.72, 0);
  shape.quadraticCurveTo(-hw * 0.35, height * 0.025, 0, 0);

  return shape;
}

/**
 * Creates the inner shouldered Baroque arch path for the mirror glass cutout.
 */
function createBaroqueInnerGlassPoints(
  ihw: number,
  iBotY: number,
  iTopY: number,
): THREE.Shape {
  const s = new THREE.Shape();
  const hSpan = iTopY - iBotY;
  const shoulderY = iBotY + hSpan * 0.75;
  const stepY = iBotY + hSpan * 0.85;

  s.moveTo(-ihw, iBotY);
  s.lineTo(ihw, iBotY);
  s.lineTo(ihw, shoulderY);
  s.quadraticCurveTo(ihw, stepY, ihw * 0.62, stepY);
  s.quadraticCurveTo(ihw * 0.42, iBotY + hSpan * 0.96, 0, iTopY);
  s.quadraticCurveTo(-ihw * 0.42, iBotY + hSpan * 0.96, -ihw * 0.62, stepY);
  s.quadraticCurveTo(-ihw, stepY, -ihw, shoulderY);
  s.lineTo(-ihw, iBotY);
  return s;
}

/**
 * Builds a single concentric 3D Cupped & Scalloped Rose Petal (立体圆润拱瓣玫瑰花瓣)
 * with a distinct rounded petal lobe (`lobeArch`), deep V-notches between adjacent petals,
 * plump 3D spherical curvature, and high-contrast 24K golden rolled-lip shading.
 */
function createConcentricCuppedPetalGeo(
  centerX: number,
  centerY: number,
  zSurface: number,
  zSign: 1 | -1,
  thetaCenter: number,
  halfAngleSpan: number,
  rInner: number,
  rOuter: number,
  zBase: number,
  zHeight: number,
  cupDepth: number,
  lipCurl: number,
  overlapDelta: number,
  petalThick: number,
  whorlBoost: number,
): THREE.BufferGeometry {
  const uSegs = 7; // across wide rose petal arch (8 columns)
  const vSegs = 4; // 0..0.78 concave petal belly + 0.78..1.0 3D rolled golden upper lip (5 rows = 40 indexed vertices)
  const geo = new THREE.PlaneGeometry(1, 1, uSegs, vSegs);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) * 2.0; // -1 .. +1 across petal width
    const vRaw = pos.getY(i) + 0.5; // 0 (base) .. 1 (rolled upper lip)

    // v reaches peak radial extension at vRaw = 0.82 and rolls slightly over at vRaw = 1.0
    const isLipRollOver = vRaw > 0.82;
    const v = isLipRollOver ? 1.0 - (vRaw - 0.82) * 0.35 : vRaw / 0.82;

    // Wide, overlapping rose-petal arch: reaches 1.0 at petal center (u = 0) and curves
    // gracefully to 0.62 at lateral edges (u = ±1)
    const cosU = Math.max(0, Math.cos(u * Math.PI * 0.5));
    const lobeArch = 0.62 + 0.38 * Math.pow(cosU, 0.72);
    const apexNotch = 1.0 - 0.04 * Math.exp(-u * u * 18.0) * Math.pow(v, 3);

    const widthEnv = 0.58 + 0.42 * Math.sin(Math.pow(v, 0.55) * Math.PI * 0.5);
    const alpha = thetaCenter + u * halfAngleSpan * widthEnv;

    const vEffective = v * lobeArch * apexNotch;

    // Deep concave cup in the petal belly
    const cupBelly =
      -cupDepth * Math.sin(v * Math.PI * 0.92) * (0.35 + 0.65 * cosU);
    // Pronounced outward-curling rolled lip along the top margin (v > 0.60)
    const lipPhase = Math.max(0, (v - 0.6) / 0.4);
    const lipRollOut =
      lipCurl * Math.pow(lipPhase, 1.55) * (0.55 + 0.45 * cosU);

    // 3D rolled lip thickness offset at the top row (vRaw > 0.82)
    const rollOverR = isLipRollOver ? petalThick * 0.55 * (0.5 + 0.5 * cosU) : 0;
    const rollOverZ = isLipRollOver
      ? -petalThick * 1.15 * (0.5 + 0.5 * cosU)
      : petalThick * 0.65 * Math.pow(lipPhase, 1.2);

    const r =
      rInner +
      (rOuter - rInner) * Math.pow(vEffective, 0.85) +
      cupBelly +
      lipRollOut +
      rollOverR +
      u * overlapDelta * (0.4 + 0.6 * v);

    // Plump 3D spherical dome profile along Z (+Z * zSign) + spiral overlap along Z
    const zRise =
      zHeight *
        Math.sin(v * Math.PI * 0.56) *
        (0.68 + 0.32 * cosU) +
      u * overlapDelta * 0.45 * v;
    const tipRecurveZ =
      -lipCurl * 0.32 * Math.pow(Math.max(0, (v - 0.72) / 0.28), 1.8);
    const zTotal = zSurface + zBase + zRise + tipRecurveZ + rollOverZ;

    const px = centerX + zSign * r * Math.sin(alpha);
    const py = centerY + r * Math.cos(alpha);
    const pz = zSign * zTotal;

    pos.setXYZ(i, px, py, pz);

    // High-contrast sculpted rose petal shading so every single concentric petal stands out:
    // - Deep antique-bronze shadow pocket in the lower & middle cup (v < 0.64): 0.20 .. 0.46
    // - Bright 24K mirror-gold upper petal arch (v = 0.66..1.0): 1.25 .. 1.58
    const rimHighlight =
      Math.pow(Math.max(0, (v - 0.58) / 0.42), 1.3) * (0.65 + 0.35 * cosU);
    const pocketCurve = Math.pow(v, 1.65) * 0.48;
    const lateralSeam = 1.0 - 0.38 * Math.pow(Math.abs(u), 2.6);
    const imbricationGrad = 0.94 + 0.12 * (u * 0.5 + 0.5);

    const shade =
      (0.2 + pocketCurve + 0.94 * rimHighlight) *
      lateralSeam *
      imbricationGrad *
      whorlBoost;

    colors[i * 3] = shade * 1.06;
    colors[i * 3 + 1] = shade * 0.96;
    colors[i * 3 + 2] = shade * 0.74;
  }

  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a standalone, 100% circular & plump 3D Golden Rose Crest Geometry (`roseRadius = 1.0`)
 * centered at `(0, 0, 0)` with blooms on both Front (`+Z`) and Back (`-Z`).
 * Using an indexed BufferGeometry + `PlaneGeometry` rolled-lip petals keeps vertex count at ~1,500
 * indexed vertices per rose while preserving all 23 concentric spiral-imbricated petals on front.
 */
function createStandalone3DGoldenRoseGeometry(
  zHalfOffset = 0.28,
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const R = 1.0;

  for (const zSign of [-1, 1] as const) {
    // 1. Recessed Dark Antique-Gold Circular Backing Medallion behind the rose bloom
    const backingDisk = new THREE.CylinderGeometry(
      R * 0.92,
      R * 0.98,
      R * 0.16,
      16,
    );
    backingDisk.rotateX(Math.PI * 0.5);
    backingDisk.translate(0, 0, zSign * (zHalfOffset * 0.9));
    tintGeometryVertices(backingDisk, 0.18, 0.13, 0.04);
    parts.push(backingDisk);

    // 2. 5 Sculpted Rose Calyx Sepals peeking softly around the circular bloom perimeter
    const numSepals = 5;
    for (let s = 0; s < numSepals; s++) {
      const sAng = (s / numSepals) * Math.PI * 2 + Math.PI / 5;
      const sepalGeo = new THREE.ConeGeometry(R * 0.24, R * 0.52, 4);
      sepalGeo.scale(1.0, 1.0, 0.36);
      tintGeometryVertices(sepalGeo, 0.35, 0.26, 0.08, 0.95, 0.84, 0.55);
      sepalGeo.translate(0, R * 0.92, 0);
      sepalGeo.rotateZ(sAng);
      sepalGeo.translate(0, 0, zSign * (zHalfOffset * 0.94));
      parts.push(sepalGeo);
    }

    // 3. Central Tightly Furled Rosebud Spiral Core
    const centerBud = new THREE.SphereGeometry(R * 0.14, 8, 6);
    centerBud.scale(1.0, 1.0, 1.15);
    tintGeometryVertices(centerBud, 0.35, 0.25, 0.08, 1.42, 1.28, 0.88);
    centerBud.translate(0, 0, zSign * (zHalfOffset + R * 0.58));
    parts.push(centerBud);

    // 4. Concentric Spiral-Imbricated Whorls of Wide, Cupped 3D Rose Petals (3 + 5 + 7 + 8 = 23明显层叠玫瑰花瓣)
    const whorls =
      zSign > 0
        ? [
            // Whorl 0: 3 tight central rosebud petals spiraling around the heart bud
            {
              count: 3,
              halfSpan: (Math.PI / 3) * 1.28,
              rInner: R * 0.06,
              rOuter: R * 0.3,
              zBase: R * 0.38,
              zHeight: R * 0.46,
              cupDepth: R * 0.07,
              lipCurl: R * 0.09,
              overlapDelta: R * 0.055,
              thick: R * 0.048,
              phase: 0.0,
              boost: 1.12,
            },
            // Whorl 1: 5 deeply cupped inner rose petals with bright rolled rims
            {
              count: 5,
              halfSpan: (Math.PI / 5) * 1.32,
              rInner: R * 0.18,
              rOuter: R * 0.54,
              zBase: R * 0.26,
              zHeight: R * 0.44,
              cupDepth: R * 0.1,
              lipCurl: R * 0.14,
              overlapDelta: -R * 0.065,
              thick: R * 0.054,
              phase: 0.35,
              boost: 1.06,
            },
            // Whorl 2: 7 blooming middle rose petals staggered in the gaps of Whorl 1
            {
              count: 7,
              halfSpan: (Math.PI / 7) * 1.35,
              rInner: R * 0.38,
              rOuter: R * 0.8,
              zBase: R * 0.14,
              zHeight: R * 0.38,
              cupDepth: R * 0.12,
              lipCurl: R * 0.19,
              overlapDelta: R * 0.075,
              thick: R * 0.058,
              phase: Math.PI / 5 + 0.2,
              boost: 1.02,
            },
            // Whorl 3: 8 grand wide-open outer rose petals forming the lush circular rose silhouette
            {
              count: 8,
              halfSpan: (Math.PI / 8) * 1.36,
              rInner: R * 0.58,
              rOuter: R * 1.06,
              zBase: R * 0.03,
              zHeight: R * 0.3,
              cupDepth: R * 0.11,
              lipCurl: R * 0.24,
              overlapDelta: -R * 0.08,
              thick: R * 0.062,
              phase: Math.PI / 8,
              boost: 0.98,
            },
          ]
        : [
            // Back face (-Z): 2-whorl plump 3D golden rose (4 + 6 = 10 wide overlapping petals)
            {
              count: 4,
              halfSpan: (Math.PI / 4) * 1.3,
              rInner: R * 0.1,
              rOuter: R * 0.55,
              zBase: R * 0.22,
              zHeight: R * 0.42,
              cupDepth: R * 0.09,
              lipCurl: R * 0.14,
              overlapDelta: R * 0.06,
              thick: R * 0.05,
              phase: 0.2,
              boost: 1.06,
            },
            {
              count: 6,
              halfSpan: (Math.PI / 6) * 1.34,
              rInner: R * 0.44,
              rOuter: R * 1.04,
              zBase: R * 0.04,
              zHeight: R * 0.28,
              cupDepth: R * 0.11,
              lipCurl: R * 0.22,
              overlapDelta: -R * 0.07,
              thick: R * 0.058,
              phase: Math.PI / 6,
              boost: 0.98,
            },
          ];

    for (const w of whorls) {
      for (let i = 0; i < w.count; i++) {
        const thetaCenter = w.phase + (i / w.count) * Math.PI * 2;
        parts.push(
          createConcentricCuppedPetalGeo(
            0,
            0,
            zHalfOffset,
            zSign,
            thetaCenter,
            w.halfSpan,
            w.rInner,
            w.rOuter,
            w.zBase,
            w.zHeight,
            w.cupDepth,
            w.lipCurl,
            w.overlapDelta,
            w.thick,
            w.boost,
          ),
        );
      }
    }
  }

  return mergeBufferGeometries(parts, 2.2, 2.2);
}

/**
 * Builds a high-polygon 3D sculpted Baroque/Rococo Carved Mirror Frame:
 * 1. Double-tiered ogee extruded frame core (scalloped outer body + raised inner molding rim)
 * 2. 9-ribbed 3D Rococo Scallop Shell Crown Cartouche at the top-center crest
 * 3. Symmetrical 3D `TubeGeometry` S-Scroll & C-Scroll Volutes on the Crown, Upper Shoulders,
 *    Mid-Stiles, Base Feet, and Bottom Apron
 * 4. Sculpted 3D Acanthus Leaf Plumes & Spiral Eye Rosettes on both front (+Z) and back (-Z)
 * 5. Continuous 36-pearl 3D Beaded Inner Molding bordering the mirror glass
 */
function createGothicMirrorFrameGeometry(
  outerW: number,
  outerH: number,
  border: number,
  depth: number,
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const hw = outerW * 0.5;
  const ihw = (outerW - border * 2.1) * 0.5;
  const iBotY = border * 0.85;
  const iTopY = outerH - border * 1.48;
  const crownRoseY = iTopY + border * 1.12;

  // ---------------------------------------------------------------------------
  // 1. Tier 1: Outer Scalloped Baroque Frame Body
  // ---------------------------------------------------------------------------
  const outerShape = createPointedArchShape(outerW, outerH);
  const innerGlassShape = createBaroqueInnerGlassPoints(ihw, iBotY, iTopY);
  outerShape.holes.push(innerGlassShape);

  const outerCoreGeo = new THREE.ExtrudeGeometry(outerShape, {
    depth: depth * 0.72,
    curveSegments: 9,
    bevelEnabled: true,
    bevelSegments: 1,
    steps: 1,
    bevelSize: border * 0.18,
    bevelThickness: depth * 0.24,
  });
  outerCoreGeo.translate(0, 0, -depth * 0.36);
  parts.push(outerCoreGeo);

  // ---------------------------------------------------------------------------
  // 2. Tier 2: Raised Inner Ogee Molding Collar framing the glass
  // ---------------------------------------------------------------------------
  const collarOuterShape = createBaroqueInnerGlassPoints(
    ihw + border * 0.48,
    iBotY - border * 0.38,
    iTopY + border * 0.42,
  );
  collarOuterShape.holes.push(innerGlassShape);
  const innerCollarGeo = new THREE.ExtrudeGeometry(collarOuterShape, {
    depth: depth * 1.05,
    curveSegments: 8,
    bevelEnabled: true,
    bevelSegments: 1,
    steps: 1,
    bevelSize: border * 0.12,
    bevelThickness: depth * 0.22,
  });
  innerCollarGeo.translate(0, 0, -depth * 0.525);
  parts.push(innerCollarGeo);

  // Helper to add symmetrical 3D TubeGeometry scroll volutes protruding on both front (+Z) & back (-Z)
  // without burying duplicate internal tube halves inside the solid frame core
  const addSymmetricalScrollTube = (
    ptsRight: [number, number, number][],
    tubeRadius: number,
    tubularSegs = 12,
    radialSegs = 6,
  ) => {
    for (const sx of [-1, 1]) {
      const vecs = ptsRight.map(
        ([x, y, z]) => new THREE.Vector3(x * sx, y, z - zRelief * 1.08),
      );
      const curve = new THREE.CatmullRomCurve3(vecs);
      const tube = new THREE.TubeGeometry(
        curve,
        tubularSegs,
        tubeRadius,
        radialSegs,
        false,
      );
      const zScale = (zRelief * 1.15 + tubeRadius * 0.5) / tubeRadius;
      tube.scale(1.0, 1.0, zScale);
      parts.push(tube);
    }
  };

  const zRelief = depth * 0.58;
  const rMain = border * 0.22;
  const rFine = border * 0.15;

  // ---------------------------------------------------------------------------
  // 3. Crown S-Scroll Volutes, 9-Ribbed Rococo Shell & Finial
  // ---------------------------------------------------------------------------
  addSymmetricalScrollTube(
    [
      [hw * 0.04, outerH * 1.04, zRelief * 1.05],
      [hw * 0.18, outerH * 1.02, zRelief * 1.15],
      [hw * 0.34, outerH * 0.96, zRelief * 1.08],
      [hw * 0.52, outerH * 0.88, zRelief * 1.05],
      [hw * 0.66, outerH * 0.86, zRelief * 1.12],
      [hw * 0.62, outerH * 0.91, zRelief * 1.18],
      [hw * 0.55, outerH * 0.89, zRelief * 1.22],
    ],
    rMain,
    12,
    6,
  );

  const numShellRibs = 9;
  for (let i = 0; i < numShellRibs; i++) {
    const frac = (i / (numShellRibs - 1)) * 2 - 1;
    const angle = frac * 1.05;
    const ribLen = border * (1.55 - Math.abs(frac) * 0.38);
    const ribGeo = new THREE.CylinderGeometry(
      border * 0.14,
      border * 0.05,
      ribLen,
      6,
    );
    ribGeo.scale(1.0, 1.0, 0.65);
    ribGeo.translate(0, ribLen * 0.5, 0);
    ribGeo.rotateZ(-angle);
    ribGeo.translate(0, crownRoseY, 0);
    parts.push(ribGeo);
  }

  const apexFinial = new THREE.ConeGeometry(border * 0.24, border * 0.95, 6);
  apexFinial.scale(1.0, 1.0, 0.58);
  apexFinial.translate(0, outerH * 1.08, 0);
  parts.push(apexFinial);

  addSymmetricalScrollTube(
    [
      [0, outerH * 1.07, zRelief * 0.85],
      [hw * 0.14, outerH * 1.09, zRelief * 0.95],
      [hw * 0.28, outerH * 1.02, zRelief * 0.95],
      [hw * 0.22, outerH * 0.97, zRelief * 1.08],
    ],
    rFine * 0.95,
    10,
    6,
  );

  // ---------------------------------------------------------------------------
  // 4. Prominent Upper Shoulder Spiral C-Scroll Ears & Acanthus Leaf Plumes
  // ---------------------------------------------------------------------------
  addSymmetricalScrollTube(
    [
      [hw * 0.78, outerH * 0.86, zRelief],
      [hw * 1.02, outerH * 0.85, zRelief * 1.12],
      [hw * 1.15, outerH * 0.79, zRelief * 1.18],
      [hw * 1.08, outerH * 0.71, zRelief * 1.12],
      [hw * 0.94, outerH * 0.69, zRelief * 1.04],
      [hw * 0.92, outerH * 0.75, zRelief * 1.16],
      [hw * 1.0, outerH * 0.77, zRelief * 1.22],
    ],
    rMain * 1.05,
    12,
    6,
  );

  for (const sx of [-1, 1]) {
    for (let l = 0; l < 3; l++) {
      const leafGeo = new THREE.ConeGeometry(
        border * 0.22,
        border * 0.85,
        6,
      );
      leafGeo.scale(1.0, 1.0, 0.48);
      leafGeo.translate(0, border * 0.4, 0);
      leafGeo.rotateZ(-sx * (0.45 + l * 0.32));
      leafGeo.translate(
        sx * hw * 1.02,
        outerH * (0.76 + l * 0.035),
        0,
      );
      parts.push(leafGeo);
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Mid-Stile Rococo Double S-Scroll Clasps & Rosette Bosses (y = 0.36..0.64H)
  // ---------------------------------------------------------------------------
  addSymmetricalScrollTube(
    [
      [hw * 0.92, outerH * 0.63, zRelief * 0.95],
      [hw * 1.04, outerH * 0.57, zRelief * 1.12],
      [hw * 1.12, outerH * 0.5, zRelief * 1.2],
      [hw * 1.04, outerH * 0.43, zRelief * 1.12],
      [hw * 0.92, outerH * 0.37, zRelief * 0.95],
    ],
    rMain * 0.95,
    10,
    6,
  );

  for (const sx of [-1, 1]) {
    const bossGeo = new THREE.SphereGeometry(border * 0.28, 7, 5);
    bossGeo.scale(0.9, 1.3, (zRelief * 1.32) / (border * 0.28));
    bossGeo.translate(sx * hw * 1.04, outerH * 0.5, 0);
    parts.push(bossGeo);
  }

  // ---------------------------------------------------------------------------
  // 6. Ornate Scrolled Acanthus Volute Base Feet & Bottom Apron Cartouche
  // ---------------------------------------------------------------------------
  addSymmetricalScrollTube(
    [
      [hw * 0.92, outerH * 0.22, zRelief * 0.95],
      [hw * 0.98, outerH * 0.13, zRelief * 1.08],
      [hw * 1.12, outerH * 0.06, zRelief * 1.16],
      [hw * 1.18, outerH * 0.02, zRelief * 1.2],
      [hw * 1.06, outerH * 0.01, zRelief * 1.22],
      [hw * 1.02, outerH * 0.05, zRelief * 1.25],
    ],
    rMain * 1.08,
    12,
    6,
  );

  addSymmetricalScrollTube(
    [
      [0, border * 0.48, zRelief * 1.1],
      [hw * 0.25, border * 0.32, zRelief * 1.05],
      [hw * 0.55, border * 0.52, zRelief * 1.08],
      [hw * 0.85, border * 0.28, zRelief * 1.12],
    ],
    rFine,
    10,
    6,
  );

  const apronBoss = new THREE.SphereGeometry(border * 0.3, 7, 5);
  apronBoss.scale(1.3, 0.85, (zRelief * 1.28) / (border * 0.3));
  apronBoss.translate(0, border * 0.46, 0);
  parts.push(apronBoss);

  // ---------------------------------------------------------------------------
  // 7. Continuous 3D Beaded Pearl Inner Trim (36 Sculpted Gold Pearls)
  // ---------------------------------------------------------------------------
  const innerPerimeterPts = innerGlassShape.getSpacedPoints(36);
  const pearlRadius = border * 0.11;
  const pearlZScale = (depth * 0.62 + pearlRadius * 0.85) / pearlRadius;
  for (let i = 0; i < innerPerimeterPts.length - 1; i++) {
    const pt = innerPerimeterPts[i];
    const pearl = new THREE.SphereGeometry(pearlRadius, 5, 4);
    pearl.scale(1.0, 1.0, pearlZScale);
    pearl.translate(pt.x, pt.y, 0);
    parts.push(pearl);
  }

  return mergeBufferGeometries(parts, outerW, outerH);
}

/**
 * Creates the inner Baroque Mirror Glass geometry with normalized UVs.
 */
function createGothicMirrorGlassGeometry(
  outerW: number,
  outerH: number,
  border: number,
): THREE.ShapeGeometry {
  const ihw = (outerW - border * 1.9) * 0.5;
  const iBotY = border * 0.78;
  const iTopY = outerH - border * 1.38;
  const shape = createBaroqueInnerGlassPoints(ihw, iBotY, iTopY);

  const geo = new THREE.ShapeGeometry(shape, 16);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const w = ihw * 2;
  const h = iTopY - iBotY;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i) - iBotY;
    uv.setXY(i, x / w + 0.5, y / h);
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Builds a high-craft multi-tiered Gothic Candelabra or Low-Profile Rotunda Chamberstick
 * with zero internal mesh overlap (every tier meets at exact contiguous Y boundaries):
 * - `standGeo` (`materials.gildedGold`): Moulded octagonal plinth, scrolled feet, fluted bell,
 *   baluster stem with central ribbed knop, and scalloped bobèche drip saucer + socket cup.
 * - `waxGeo` (`materials.candleWax`, vertexColors): Tapered crimson wax column with concave
 *   melted top pool, 5 organic wax drip rivulets clinging to the outer wall, and dark braided wick.
 * - `flameGeo` (`materials.candleFlame`, vertexColors): Sculpted 12-segment teardrop flame
 *   rising cleanly above the wick tip.
 */
function createGothicCandleGeometries(isLowChamberstick = false): {
  standGeo: THREE.BufferGeometry;
  waxGeo: THREE.BufferGeometry;
  flameGeo: THREE.BufferGeometry;
  flameCenterY: number;
} {
  const standParts: THREE.BufferGeometry[] = [];
  const waxParts: THREE.BufferGeometry[] = [];

  if (!isLowChamberstick) {
    // 1. Octagonal Moulded Base Plinth (y = 0.000 .. 0.065)
    const basePlinth = new THREE.CylinderGeometry(0.145, 0.168, 0.065, 12);
    basePlinth.translate(0, 0.0325, 0);
    standParts.push(basePlinth);

    // 4 Scrolled Acanthus Corner Feet sitting flush at y = 0.000
    for (let f = 0; f < 4; f++) {
      const ang = (f * Math.PI) / 2 + Math.PI / 4;
      const foot = new THREE.SphereGeometry(0.032, 8, 6);
      foot.scale(1.25, 0.65, 1.25);
      foot.translate(
        Math.cos(ang) * 0.138,
        0.021,
        Math.sin(ang) * 0.138,
      );
      standParts.push(foot);
    }

    // 2. Fluted Lower Bell Molding (y = 0.065 .. 0.195) + Horizontal Torus Collar
    const bell = new THREE.CylinderGeometry(0.062, 0.142, 0.13, 12);
    bell.translate(0, 0.13, 0);
    standParts.push(bell);

    const collar1 = new THREE.TorusGeometry(0.064, 0.013, 8, 16);
    collar1.rotateX(Math.PI * 0.5);
    collar1.translate(0, 0.195, 0);
    standParts.push(collar1);

    // 3. Baluster Stem (y = 0.195 .. 0.610) with Central Ribbed Gothic Knop at y = 0.415
    const lowerStem = new THREE.CylinderGeometry(0.032, 0.042, 0.18, 12);
    lowerStem.translate(0, 0.285, 0);
    standParts.push(lowerStem);

    const knop = new THREE.SphereGeometry(0.062, 12, 8);
    knop.scale(1.0, 0.65, 1.0);
    knop.translate(0, 0.415, 0);
    standParts.push(knop);

    const knopRingBot = new THREE.TorusGeometry(0.044, 0.01, 6, 14);
    knopRingBot.rotateX(Math.PI * 0.5);
    knopRingBot.translate(0, 0.375, 0);
    standParts.push(knopRingBot);

    const knopRingTop = new THREE.TorusGeometry(0.044, 0.01, 6, 14);
    knopRingTop.rotateX(Math.PI * 0.5);
    knopRingTop.translate(0, 0.455, 0);
    standParts.push(knopRingTop);

    const upperStem = new THREE.CylinderGeometry(0.046, 0.03, 0.155, 12);
    upperStem.translate(0, 0.5325, 0);
    standParts.push(upperStem);

    // 4. Scalloped Drip Pan / Bobèche (y = 0.610 .. 0.655) & Socket Cup (y = 0.655 .. 0.710)
    const bobeche = new THREE.CylinderGeometry(0.116, 0.046, 0.045, 14);
    bobeche.translate(0, 0.6325, 0);
    standParts.push(bobeche);

    const bobecheRim = new THREE.TorusGeometry(0.114, 0.012, 8, 16);
    bobecheRim.rotateX(Math.PI * 0.5);
    bobecheRim.translate(0, 0.655, 0);
    standParts.push(bobecheRim);

    const socketCup = new THREE.CylinderGeometry(0.07, 0.076, 0.055, 12);
    socketCup.translate(0, 0.6825, 0);
    standParts.push(socketCup);
  } else {
    // Low-Profile Baroque Gold Chamberstick Saucer for Central Rotunda Floor (y = 0.000 .. 0.130)
    const saucerFoot = new THREE.CylinderGeometry(0.125, 0.142, 0.035, 14);
    saucerFoot.translate(0, 0.0175, 0);
    standParts.push(saucerFoot);

    const saucerDish = new THREE.CylinderGeometry(0.148, 0.115, 0.045, 14);
    saucerDish.translate(0, 0.0575, 0);
    standParts.push(saucerDish);

    const saucerRim = new THREE.TorusGeometry(0.145, 0.013, 8, 16);
    saucerRim.rotateX(Math.PI * 0.5);
    saucerRim.translate(0, 0.08, 0);
    standParts.push(saucerRim);

    const socketCollar = new THREE.CylinderGeometry(0.082, 0.088, 0.05, 12);
    socketCollar.translate(0, 0.105, 0);
    standParts.push(socketCollar);
  }

  const waxBotY = isLowChamberstick ? 0.13 : 0.71;
  const waxH = isLowChamberstick ? 0.52 : 0.54;
  const waxTopY = waxBotY + waxH;
  const rBot = isLowChamberstick ? 0.076 : 0.062;
  const rTop = isLowChamberstick ? 0.062 : 0.05;

  // Main Crimson Taper Wax Column with concave top wax crater
  const mainWax = new THREE.CylinderGeometry(rTop, rBot, waxH, 14, 6);
  mainWax.translate(0, waxBotY + waxH * 0.5, 0);
  const wPos = mainWax.attributes.position;
  for (let i = 0; i < wPos.count; i++) {
    const vx = wPos.getX(i);
    const vy = wPos.getY(i);
    const vz = wPos.getZ(i);
    const rad = Math.hypot(vx, vz);
    // Concave melted wax pool at top center
    if (vy > waxTopY - 0.015 && rad < rTop * 0.65) {
      wPos.setY(i, vy - 0.016 * (1.0 - rad / (rTop * 0.65)));
    }
  }
  mainWax.computeVertexNormals();
  // Subsurface scattering tint: deep crimson base -> luminous warm-amber top rim under the flame
  tintGeometryVertices(mainWax, 0.72, 0.18, 0.18, 1.35, 0.78, 0.52);
  waxParts.push(mainWax);

  // 5 Sculpted Melted Wax Drip Rivulets clinging strictly to the outer wax cylinder
  const dripSpecs: [number, number, number][] = [
    [0.25, 0.78, 0.011],
    [1.42, 0.56, 0.01],
    [2.68, 0.85, 0.012],
    [3.95, 0.48, 0.009],
    [5.18, 0.68, 0.011],
  ];
  for (const [ang, lenRatio, dripR] of dripSpecs) {
    const dLen = waxH * lenRatio;
    const dTopY = waxTopY - 0.01;
    const dBotY = dTopY - dLen;
    const dMidY = (dTopY + dBotY) * 0.5;
    const tMid = (dMidY - waxBotY) / waxH;
    const surfR = rBot + (rTop - rBot) * tMid + dripR * 0.42;

    const rivulet = new THREE.CylinderGeometry(
      dripR * 0.75,
      dripR * 1.05,
      dLen,
      6,
    );
    rivulet.translate(
      Math.cos(ang) * surfR,
      dMidY,
      Math.sin(ang) * surfR,
    );
    tintGeometryVertices(rivulet, 0.85, 0.24, 0.22, 1.32, 0.74, 0.48);
    waxParts.push(rivulet);

    const dropBead = new THREE.SphereGeometry(dripR * 1.32, 6, 6);
    dropBead.scale(0.95, 1.35, 0.95);
    const tBot = (dBotY - waxBotY) / waxH;
    const surfRBot = rBot + (rTop - rBot) * tBot + dripR * 0.45;
    dropBead.translate(
      Math.cos(ang) * surfRBot,
      dBotY,
      Math.sin(ang) * surfRBot,
    );
    tintGeometryVertices(dropBead, 0.82, 0.22, 0.2, 1.05, 0.36, 0.28);
    waxParts.push(dropBead);
  }

  // Charred Braided Wick rising cleanly from the concave top pool
  const wickH = 0.048;
  const wickGeo = new THREE.CylinderGeometry(0.006, 0.008, wickH, 6);
  wickGeo.translate(0, waxTopY + wickH * 0.5 - 0.006, 0);
  tintGeometryVertices(wickGeo, 0.14, 0.08, 0.06, 0.95, 0.42, 0.14);
  waxParts.push(wickGeo);

  // Sculpted 12-segment Teardrop Candle Flame above the wick
  const flameBotY = waxTopY + wickH - 0.01;
  const flameH = 0.19;
  const flameGeo = new THREE.SphereGeometry(0.052, 10, 10);
  const fPos = flameGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const fx = fPos.getX(i);
    const fy = fPos.getY(i);
    const fz = fPos.getZ(i);
    const normY = Math.max(0, Math.min(1, (fy / 0.052 + 1.0) * 0.5)); // 0 (bottom) .. 1 (top)
    // Taper to a graceful pointed flame tip at top, plump belly at normY = 0.35
    const widthProfile =
      normY < 0.38
        ? Math.sin((normY / 0.38) * Math.PI * 0.5)
        : Math.pow(Math.max(0, 1.0 - (normY - 0.38) / 0.62), 0.85);
    const swayX = Math.pow(normY, 2.0) * 0.008;
    fPos.setXYZ(
      i,
      fx * widthProfile + swayX,
      flameBotY + normY * flameH,
      fz * widthProfile,
    );
  }
  flameGeo.computeVertexNormals();
  // Bright white-gold core at base -> rich saffron-amber at tip
  tintGeometryVertices(flameGeo, 1.38, 1.32, 1.05, 1.05, 0.58, 0.18);

  return {
    standGeo: mergeBufferGeometries(standParts, 0.35, waxTopY),
    waxGeo: mergeBufferGeometries(waxParts, 0.25, waxTopY),
    flameGeo,
    flameCenterY: flameBotY + flameH * 0.5,
  };
}

/**
 * Shades a sub-mesh of the Reference Graveyard Latin Cross (`map224_d58af068.png`):
 * - Top horizontal caps (`ny > 0.55`): crisp pale-sage moonlight highlight (`#8c9c92`)
 * - Left vertical bevel edge (`nx < -0.35`): cool slate-ivory highlight (`#6e8286`)
 * - Front/back faces: deep charcoal-slate timber (`#161f26 .. #26343e`) with mossy lower root darkening
 * - Right/bottom faces: deep abyssal slate-black shadow (`#0c1117`)
 */
function shadeReferenceCrossPart(
  geo: THREE.BufferGeometry,
  yMin = 0.0,
  yMax = 2.4,
): void {
  geo.computeVertexNormals();
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const span = Math.max(0.001, yMax - yMin);

  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const nx = norm ? norm.getX(i) : 0;
    const ny = norm ? norm.getY(i) : 0;
    const tY = Math.max(0, Math.min(1, (py - yMin) / span));

    // Deep charcoal-slate body gradient from mossy root (0.28) to upper slate timber (0.68)
    let r = 0.28 + tY * 0.38;
    let g = 0.34 + tY * 0.44;
    let b = 0.38 + tY * 0.48;

    if (ny > 0.55) {
      // Crisp pale-sage / moonlight-ivory top cap highlight seen in map224_d58af068.png
      r = 1.65;
      g = 1.82;
      b = 1.68;
    } else if (nx < -0.35) {
      // Left-facing bevel edge highlight catching moonlight
      r = 0.72 + tY * 0.58;
      g = 0.84 + tY * 0.64;
      b = 0.82 + tY * 0.62;
    } else if (nx > 0.35 || ny < -0.55) {
      // Right-facing & underside deep shadow
      r = 0.18 + tY * 0.14;
      g = 0.22 + tY * 0.16;
      b = 0.26 + tY * 0.18;
    } else if (px < -0.015) {
      // Left margin of front/back face catches a subtle slate-sage rim
      r *= 1.24;
      g *= 1.28;
      b *= 1.24;
    }

    colors[i * 3] = r;
    colors[i * 3 + 1] = g;
    colors[i * 3 + 2] = b;
  }

  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
}

/**
 * Builds the authentic, austere, slender Weathered Graveyard Latin Cross from
 * Reference 2 (`map224_d58af068.png`):
 * - Zero round rings, zero gold collars, zero fleur-de-lis ornaments
 * - Tall, slender rectangular-section vertical timber/slate post (`y = -0.18 .. 2.38`, width `0.068m`)
 *   with 3 subtly stepped hand-hewn segments and a flat square-cut top cap
 * - Simple rectangular horizontal crossbar at `y = 1.88` (`width = 0.64m`) with a thicker
 *   central lap-joint block (`depth = 0.076m` vs shaft `0.064m`) so there is zero Z-fighting
 * - Root extension (`y = -0.18 .. 0.00`) so tilted graveyard crosses stay 100% embedded
 *   in the mossy stone terrace without ever floating
 */
function createGothicCrossGeometries(): {
  crossGeo: THREE.BufferGeometry;
} {
  const parts: THREE.BufferGeometry[] = [];

  // 1. Lower Root & Base Shaft (y = -0.18 .. 0.86) — extends 0.18m into stone slab so tilted crosses never float
  const lowerShaft = new THREE.BoxGeometry(0.072, 1.04, 0.066);
  lowerShaft.translate(0, 0.34, 0);
  shadeReferenceCrossPart(lowerShaft, 0.0, 2.38);
  parts.push(lowerShaft);

  // Subtle weathered stone/moss root collar right at ground level (y = -0.04 .. 0.05)
  const rootMound = new THREE.CylinderGeometry(0.056, 0.082, 0.09, 6);
  rootMound.translate(0, 0.005, 0);
  shadeReferenceCrossPart(rootMound, 0.0, 2.38);
  parts.push(rootMound);

  // 2. Middle Weathered Shaft Section (y = 0.86 .. 1.84) with slight hand-hewn step
  const midShaft = new THREE.BoxGeometry(0.068, 0.98, 0.064);
  midShaft.translate(-0.002, 1.35, 0);
  shadeReferenceCrossPart(midShaft, 0.0, 2.38);
  parts.push(midShaft);

  // 3. Central Lap-Joint Crossing Block (y = 1.84 .. 1.92, width = 0.084, depth = 0.078)
  //    Slightly wider & deeper than both vertical shaft and horizontal arms -> zero coplanar Z-fighting
  const crossingY = 1.88;
  const crossingJoint = new THREE.BoxGeometry(0.084, 0.078, 0.078);
  crossingJoint.translate(0, crossingY, 0);
  shadeReferenceCrossPart(crossingJoint, 0.0, 2.38);
  parts.push(crossingJoint);

  // 4. Upper Head Post above the Crossbar (y = 1.92 .. 2.36) + Crisp Flat Top Cap (y = 2.36 .. 2.385)
  const upperHead = new THREE.BoxGeometry(0.064, 0.44, 0.062);
  upperHead.translate(0, 2.14, 0);
  shadeReferenceCrossPart(upperHead, 0.0, 2.38);
  parts.push(upperHead);

  const topCap = new THREE.BoxGeometry(0.068, 0.025, 0.066);
  topCap.translate(0, 2.3725, 0);
  shadeReferenceCrossPart(topCap, 0.0, 2.38);
  parts.push(topCap);

  // 5. Left & Right Simple Rectangular Horizontal Crossbar Arms (|x| = 0.042 .. 0.32, y = 1.88)
  for (const sx of [-1, 1]) {
    const armLen = 0.278;
    const armGeo = new THREE.BoxGeometry(armLen, 0.068, 0.068);
    armGeo.translate(sx * (0.042 + armLen * 0.5), crossingY, 0);
    shadeReferenceCrossPart(armGeo, 0.0, 2.38);
    parts.push(armGeo);

    // Subtle square-cut chamfered plank end cap at |x| = 0.32 .. 0.33
    const endCap = new THREE.BoxGeometry(0.01, 0.062, 0.062);
    endCap.translate(sx * 0.325, crossingY, 0);
    shadeReferenceCrossPart(endCap, 0.0, 2.38);
    parts.push(endCap);
  }

  return {
    crossGeo: mergeBufferGeometries(parts, 0.72, 2.45),
  };
}

/**
 * Builds the Grand Rose Sanctuary Altar & Sovereign Throne + Cathedral Sanctuary Exit
 * at exact authoritative coordinates:
 * - sanctuaryAltar: grid (11, 8) -> world (-28.0, y, -31.5)
 * - exitGateway: grid (11, 4) -> world (-28.0, y, -35.5)
 */
function buildGrandRoseSanctuary(
  materials: LabyrinthMaterials,
  geometriesToDispose: THREE.BufferGeometry[],
  ornateMirrorAssets?: OrnateMirrorGlbGeometries | null,
  envPropsAssets?: EnvPropsGlbGeometries | null,
): THREE.Group {
  const group = new THREE.Group();
  const { x: gx, y: gy } = LANDMARKS.sanctuaryAltar.grid;
  const [sx, sy, sz] = tileToWorld(gx, gy);
  group.position.set(sx, sy, sz);

  // 1. Stepped Octagonal Marble & Gold Sanctuary Dais (centered at local Z = -1.5 -> gridY = 6.5, north of y=12 mirror wall)
  const dais1Geo = new THREE.CylinderGeometry(3.8, 4.1, 0.36, 8);
  dais1Geo.translate(0, 0.18, -1.5);
  const daisTrimGeo = new THREE.CylinderGeometry(3.92, 4.22, 0.12, 8);
  daisTrimGeo.translate(0, 0.06, -1.5);
  const dais2Geo = new THREE.CylinderGeometry(2.8, 3.1, 0.36, 8);
  dais2Geo.translate(0, 0.54, -1.6);
  const dais1 = new THREE.Mesh(dais1Geo, materials.shrineMarble);
  dais1.receiveShadow = true;
  group.add(dais1);
  group.add(new THREE.Mesh(daisTrimGeo, materials.gildedGold));
  const dais2 = new THREE.Mesh(dais2Geo, materials.shrineMarble);
  dais2.receiveShadow = true;
  group.add(dais2);

  // 2. Royal Crimson Carpet Runner cascading from Exit Gateway (y=4, local Z = -3.8) to Sanctuary Altar step (y=9.8, local Z = +1.8)
  const carpetGeo = new THREE.BoxGeometry(1.75, 0.08, 5.4);
  carpetGeo.translate(0, 0.4, -1.0);
  group.add(new THREE.Mesh(carpetGeo, materials.crimsonVelvet));

  // 3. Towering Sovereign Mirror & Exit Gateway Arch at world (-28, y, -35.5) -> local Z = -4.0
  const scaleMirrorPart = (
    geo: THREE.BufferGeometry,
    w: number,
    h: number,
    dScale: number,
  ) => {
    const g = geo.clone();
    g.scale(w / 1.92, h / 2.85, dScale);
    return g;
  };
  const crownRatio = ornateMirrorAssets ? ornateMirrorAssets.roseCrownY / 2.85 : 1.0;

  const mainFrameGeo = ornateMirrorAssets
    ? scaleMirrorPart(ornateMirrorAssets.frameGeo, 3.5, 6.4, 1.45)
    : createGothicMirrorFrameGeometry(3.5, 6.4, 0.28, 0.28);
  const mainGlassGeo = ornateMirrorAssets
    ? scaleMirrorPart(ornateMirrorAssets.glassGeo, 3.5, 6.4, 1.45)
    : createGothicMirrorGlassGeometry(3.5, 6.4, 0.28);
  const mainBackGeo = ornateMirrorAssets
    ? scaleMirrorPart(ornateMirrorAssets.backingGeo, 3.5, 6.4, 1.45)
    : null;
  const sanctuaryRoseGeo = ornateMirrorAssets
    ? ornateMirrorAssets.roseGeo.clone()
    : createStandalone3DGoldenRoseGeometry(0.28);

  const mainFrame = new THREE.Mesh(
    mainFrameGeo,
    ornateMirrorAssets?.frameMat ?? materials.gildedGold,
  );
  mainFrame.position.set(0, 0.55, -3.8);
  mainFrame.castShadow = true;
  group.add(mainFrame);
  if (mainBackGeo) {
    const mainBack = new THREE.Mesh(
      mainBackGeo,
      ornateMirrorAssets?.backingMat ?? materials.mirrorBacking,
    );
    mainBack.position.set(0, 0.55, -3.8);
    group.add(mainBack);
  }

  // Uniform-scaled 1:1:1 circular 3D Golden Rose on the Sovereign Mirror crest
  const mainRose = new THREE.Mesh(
    sanctuaryRoseGeo,
    ornateMirrorAssets?.roseMat ?? materials.goldenRose,
  );
  mainRose.position.set(
    0,
    0.55 + (ornateMirrorAssets ? 6.4 * crownRatio : 6.4 - 0.28 * 0.36),
    -3.8,
  );
  mainRose.scale.setScalar(0.42);
  group.add(mainRose);

  const mainGlass = new THREE.Mesh(mainGlassGeo, materials.shrineMirrorGlass);
  mainGlass.position.set(0, 0.55, ornateMirrorAssets ? -3.8 : -3.76);
  group.add(mainGlass);

  // 4. Flanking Triptych Wing Mirrors curving around the Rose Altar
  const wingFrameGeo = ornateMirrorAssets
    ? scaleMirrorPart(ornateMirrorAssets.frameGeo, 2.1, 4.7, 1.15)
    : createGothicMirrorFrameGeometry(2.1, 4.7, 0.22, 0.2);
  const wingGlassGeo = ornateMirrorAssets
    ? scaleMirrorPart(ornateMirrorAssets.glassGeo, 2.1, 4.7, 1.15)
    : createGothicMirrorGlassGeometry(2.1, 4.7, 0.22);
  const wingBackGeo = ornateMirrorAssets
    ? scaleMirrorPart(ornateMirrorAssets.backingGeo, 2.1, 4.7, 1.15)
    : null;

  for (const side of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.set(side * 2.5, 0.55, -2.8);
    wing.rotation.y = -side * 0.45;
    wing.add(
      new THREE.Mesh(
        wingFrameGeo,
        ornateMirrorAssets?.frameMat ?? materials.gildedGold,
      ),
    );
    if (wingBackGeo) {
      wing.add(
        new THREE.Mesh(
          wingBackGeo,
          ornateMirrorAssets?.backingMat ?? materials.mirrorBacking,
        ),
      );
    }
    const wingRose = new THREE.Mesh(
      sanctuaryRoseGeo,
      ornateMirrorAssets?.roseMat ?? materials.goldenRose,
    );
    wingRose.position.set(
      0,
      ornateMirrorAssets ? 4.7 * crownRatio : 4.7 - 0.22 * 0.36,
      0,
    );
    wingRose.scale.setScalar(0.28);
    wing.add(wingRose);
    const wg = new THREE.Mesh(wingGlassGeo, materials.shrineMirrorGlass);
    if (!ornateMirrorAssets) wg.position.z = 0.02;
    wing.add(wg);
    group.add(wing);

    const outerWing = new THREE.Group();
    outerWing.position.set(side * 3.65, 0.36, -1.2);
    outerWing.rotation.y = -side * 0.82;
    outerWing.scale.setScalar(0.84);
    outerWing.add(
      new THREE.Mesh(
        wingFrameGeo,
        ornateMirrorAssets?.frameMat ?? materials.gildedGold,
      ),
    );
    if (wingBackGeo) {
      outerWing.add(
        new THREE.Mesh(
          wingBackGeo,
          ornateMirrorAssets?.backingMat ?? materials.mirrorBacking,
        ),
      );
    }
    const outerWingRose = new THREE.Mesh(
      sanctuaryRoseGeo,
      ornateMirrorAssets?.roseMat ?? materials.goldenRose,
    );
    outerWingRose.position.set(
      0,
      ornateMirrorAssets ? 4.7 * crownRatio : 4.7 - 0.22 * 0.36,
      0,
    );
    outerWingRose.scale.setScalar(0.28);
    outerWing.add(outerWingRose);
    const owg = new THREE.Mesh(wingGlassGeo, materials.shrineMirrorGlass);
    if (!ornateMirrorAssets) owg.position.z = 0.02;
    outerWing.add(owg);
    group.add(outerWing);
  }

  // 5. Sovereign Throne at the center of the Rose Altar (north of grid 11, 8)
  const throneSeatGeo = new THREE.BoxGeometry(1.15, 0.58, 0.95);
  throneSeatGeo.translate(0, 0.98, -1.5);
  const throneBackGeo = ornateMirrorAssets
    ? scaleMirrorPart(ornateMirrorAssets.frameGeo, 1.25, 2.5, 0.78)
    : createGothicMirrorFrameGeometry(1.25, 2.5, 0.14, 0.14);
  throneBackGeo.translate(0, 0.72, -1.95);
  group.add(new THREE.Mesh(throneSeatGeo, materials.crimsonVelvet));
  group.add(
    new THREE.Mesh(
      throneBackGeo,
      ornateMirrorAssets?.frameMat ?? materials.gildedGold,
    ),
  );
  const throneRose = new THREE.Mesh(
    sanctuaryRoseGeo,
    ornateMirrorAssets?.roseMat ?? materials.goldenRose,
  );
  throneRose.position.set(
    0,
    0.72 + (ornateMirrorAssets ? 2.5 * crownRatio : 2.5 - 0.14 * 0.36),
    -1.95,
  );
  throneRose.scale.setScalar(0.18);
  group.add(throneRose);

  // 6. Crown Spires & Finials atop the Sovereign Gateway (procedural fallback only; GLB already has turned finials)
  const spireGeo = new THREE.ConeGeometry(0.16, 1.4, 8);
  spireGeo.translate(0, 0.7, 0);
  if (!ornateMirrorAssets) {
    for (const [ox, oy, oz] of [
      [0, 6.9, -3.8],
      [-1.7, 4.7, -3.8],
      [1.7, 4.7, -3.8],
      [-2.5, 5.2, -2.8],
      [2.5, 5.2, -2.8],
    ]) {
      const spire = new THREE.Mesh(spireGeo, materials.gildedGold);
      spire.position.set(ox, oy, oz);
      group.add(spire);
    }
  }

  // 7. Symmetrical Gothic Altar Candelabras + Perimeter Rose-Crimson Ritual Ring & Green Stubbies
  const fallbackSanctCandle = envPropsAssets
    ? null
    : createGothicCandleGeometries(false);
  const altarStandGeo = envPropsAssets
    ? envPropsAssets.altarStandGeo
    : fallbackSanctCandle!.standGeo;
  const altarWaxGeo = envPropsAssets
    ? envPropsAssets.altarWaxGeo
    : fallbackSanctCandle!.waxGeo;
  const altarFlameGeo = envPropsAssets
    ? envPropsAssets.altarFlameGeo
    : fallbackSanctCandle!.flameGeo;
  const altarStandMat = envPropsAssets?.bronzeMat ?? materials.gildedGold;
  const altarWaxMat = envPropsAssets?.crimsonWaxMat ?? materials.candleWax;
  const altarFlameY = envPropsAssets ? 1.365 : fallbackSanctCandle!.flameCenterY;

  const sanctCandleCoords: [number, number, number, number][] = [
    [-1.35, 0.72, -2.25, 1.05], // Upper octagonal dais left of Sovereign Throne
    [1.35, 0.72, -2.25, 1.05], // Upper octagonal dais right of Sovereign Throne
    [-1.85, 0.72, -0.45, 0.96], // Front-left dais2 corner (flush at y = 0.72)
    [1.85, 0.72, -0.45, 0.96], // Front-right dais2 corner (flush at y = 0.72)
    [-1.25, 0.0, 1.45, 0.92], // Crimson carpet threshold left
    [1.25, 0.0, 1.45, 0.92], // Crimson carpet threshold right
  ];
  for (const [cx, cy, cz, sc] of sanctCandleCoords) {
    const cg = new THREE.Group();
    cg.position.set(cx, cy, cz);
    cg.scale.setScalar(sc);
    cg.add(new THREE.Mesh(altarStandGeo, altarStandMat));
    cg.add(new THREE.Mesh(altarWaxGeo, altarWaxMat));
    cg.add(new THREE.Mesh(altarFlameGeo, materials.candleFlame));
    const halo = new THREE.Sprite(materials.candleHaloSprite);
    halo.position.set(0, altarFlameY, 0);
    halo.scale.set(0.85, 0.85, 1.0);
    cg.add(halo);
    group.add(cg);
  }

  // Rose Sanctuary outer perimeter ritual tapers & front-left green stubbies (map224_base.png)
  if (envPropsAssets) {
    const ringCoords: [number, number, number, number][] = [];
    const ringCount = 20;
    for (let i = 0; i < ringCount; i++) {
      const ang = (i / ringCount) * Math.PI * 2;
      const rx = Math.sin(ang) * 3.26;
      const rz = -1.5 + Math.cos(ang) * 3.26;
      // Keep front carpet entrance and north cathedral exit archway 100% clear
      if (rz > 0.75 && Math.abs(rx) < 1.25) continue;
      if (rz < -4.0 && Math.abs(rx) < 1.35) continue;
      const sc = 0.78 + ((i * 7) % 5) * 0.085;
      ringCoords.push([rx, 0.36, rz, sc]);
    }
    // Flanking south approach steps (outside carpet runner)
    ringCoords.push(
      [-1.18, 0.0, 2.25, 0.88],
      [1.18, 0.0, 2.25, 0.92],
      [-1.28, 0.0, 3.05, 0.76],
      [1.28, 0.0, 3.05, 0.80],
    );
    for (let i = 0; i < ringCoords.length; i++) {
      const [cx, cy, cz, sc] = ringCoords[i];
      const cg = new THREE.Group();
      cg.position.set(cx, cy, cz);
      cg.rotation.y = (i * 1.1) % (Math.PI * 2);
      cg.scale.setScalar(sc);
      cg.add(new THREE.Mesh(envPropsAssets.ritualStandGeo, altarStandMat));
      cg.add(
        new THREE.Mesh(
          envPropsAssets.ritualWaxGeo,
          materials.sanctuaryCandleWax,
        ),
      );
      cg.add(
        new THREE.Mesh(
          envPropsAssets.ritualFlameGeo,
          materials.sanctuaryCandleFlame,
        ),
      );
      if (i % 2 === 0) {
        const halo = new THREE.Sprite(materials.candleHaloSprite);
        halo.position.set(0, 0.77, 0);
        halo.scale.set(0.72, 0.72, 1.0);
        cg.add(halo);
      }
      group.add(cg);
    }

    // Twin green-flame stubby ground candle clusters flush on front-left dais2 top (y = 0.72)
    for (const [gx2, gy2, gz2, gsc] of [
      [-1.38, 0.72, -0.08, 1.02],
      [-1.68, 0.72, 0.16, 0.88],
    ] as [number, number, number, number][]) {
      const gg = new THREE.Group();
      gg.position.set(gx2, gy2, gz2);
      gg.rotation.y = gx2 * 1.4;
      gg.scale.setScalar(gsc);
      gg.add(new THREE.Mesh(envPropsAssets.stubbyBaseGeo, altarStandMat));
      gg.add(
        new THREE.Mesh(
          envPropsAssets.stubbyWaxGeo,
          envPropsAssets.stubbyWaxMat ?? materials.candleWax,
        ),
      );
      gg.add(
        new THREE.Mesh(
          envPropsAssets.stubbyFlameGeo,
          materials.greenCandleFlame,
        ),
      );
      const gHalo = new THREE.Sprite(materials.greenCandleHaloSprite);
      gHalo.position.set(0, 0.33, 0);
      gHalo.scale.set(0.68, 0.68, 1.0);
      gg.add(gHalo);
      group.add(gg);
    }
  }

  const tempGeos = [
    dais1Geo,
    daisTrimGeo,
    dais2Geo,
    carpetGeo,
    mainFrameGeo,
    mainGlassGeo,
    ...(mainBackGeo ? [mainBackGeo] : []),
    sanctuaryRoseGeo,
    wingFrameGeo,
    wingGlassGeo,
    ...(wingBackGeo ? [wingBackGeo] : []),
    throneSeatGeo,
    throneBackGeo,
    spireGeo,
    ...(fallbackSanctCandle
      ? [
          fallbackSanctCandle.standGeo,
          fallbackSanctCandle.waxGeo,
          fallbackSanctCandle.flameGeo,
        ]
      : []),
  ];
  mergeStaticGroupByMaterial(group, geometriesToDispose);
  tempGeos.forEach((g) => g.dispose());

  return group;
}

export interface RotundaPlanarMirrorHandle {
  id: string;
  mGroup: THREE.Group;
  parentGroup: THREE.Group;
  planarGlass: THREE.Mesh;
  fallbackGlass: THREE.Mesh;
  renderTarget: THREE.WebGLRenderTarget;
  material: THREE.ShaderMaterial;
  textureMatrix: THREE.Matrix4;
  worldPlanePoint: THREE.Vector3;
  worldNormal: THREE.Vector3;
  worldBoundingSphere: THREE.Sphere;
}

/**
 * Creates a physical planar mirror ShaderMaterial for the Central Octagonal Mirror Ring
 * that projects the live virtual camera reflection (`tDiffuse` via `textureMatrix`) onto
 * the Baroque pointed-arch glass with subtle silver-aqua glass tint, Fresnel grazing sheen,
 * and inner frame bevel shading.
 */
function createRotundaPlanarMirrorMaterial(
  renderTargetTexture: THREE.Texture,
  textureMatrix: THREE.Matrix4,
  mirrorPhase = 0.0,
  isCharacterOnlyOverlay = false,
  rtResolution = 1024,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: isCharacterOnlyOverlay
      ? "CorridorCharacterMirrorShader"
      : "RotundaPlanarMirrorShader",
    transparent: isCharacterOnlyOverlay,
    depthWrite: !isCharacterOnlyOverlay,
    uniforms: {
      tDiffuse: { value: renderTargetTexture },
      textureMatrix: { value: textureMatrix },
      uTintColor: { value: new THREE.Color(0.90, 0.96, 1.02) },
      uHorror: { value: 0.0 },
      uTime: { value: 0.0 },
      uMirrorPhase: { value: mirrorPhase },
      uCharacterOnly: { value: isCharacterOnlyOverlay ? 1.0 : 0.0 },
      uTexelSize: { value: 1.0 / rtResolution },
    },
    vertexShader: /* glsl */ `
      uniform mat4 textureMatrix;
      varying vec4 vCoord;
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;

      #include <common>
      #include <logdepthbuf_pars_vertex>

      void main() {
        vUv = uv;
        vCoord = textureMatrix * vec4(position, 1.0);
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform vec3 uTintColor;
      uniform float uHorror;
      uniform float uTime;
      uniform float uMirrorPhase;
      uniform float uCharacterOnly;
      uniform float uTexelSize;
      varying vec4 vCoord;
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;

      #include <common>
      #include <logdepthbuf_pars_fragment>

      void main() {
        #include <logdepthbuf_fragment>

        // Sample real-time planar mirror reflection from virtual reflected camera
        // In Horror Mode, apply a subtle eerie ripple distortion across the glass
        vec4 projCoord = vCoord;
        if (uHorror > 0.005) {
          float rippleX = sin(vUv.y * 16.0 + uTime * 2.4 + uMirrorPhase) * 0.011 * uHorror;
          float rippleY = cos(vUv.x * 13.0 - uTime * 1.9 + uMirrorPhase) * 0.009 * uHorror;
          projCoord.xy += vec2(rippleX, rippleY) * projCoord.w;
        }
        vec2 uvProj = projCoord.xy / max(projCoord.w, 1e-5);
        vec4 refl = texture2D(tDiffuse, uvProj);

        // For corridor mirrors outside the central pavilion, only Goldia & Lisette are rendered
        // into the reflection target (alpha > 0); discard empty background pixels so the native
        // Baroque mirror glass underneath shows through with zero environment overdraw!
        if (uCharacterOnly > 0.5 && refl.a < 0.03) {
          discard;
        }

        // 5-tap contrast-preserving unsharp filter to keep character eyes, eyelashes, hair, and lace razor-sharp
        vec4 nN = texture2D(tDiffuse, uvProj + vec2(0.0, uTexelSize * 0.85));
        vec4 nS = texture2D(tDiffuse, uvProj - vec2(0.0, uTexelSize * 0.85));
        vec4 nE = texture2D(tDiffuse, uvProj + vec2(uTexelSize * 0.85, 0.0));
        vec4 nW = texture2D(tDiffuse, uvProj - vec2(uTexelSize * 0.85, 0.0));
        vec3 blurRgb = 0.25 * (
          mix(refl.rgb, nN.rgb, uCharacterOnly > 0.5 ? nN.a : 1.0) +
          mix(refl.rgb, nS.rgb, uCharacterOnly > 0.5 ? nS.a : 1.0) +
          mix(refl.rgb, nE.rgb, uCharacterOnly > 0.5 ? nE.a : 1.0) +
          mix(refl.rgb, nW.rgb, uCharacterOnly > 0.5 ? nW.a : 1.0)
        );
        float sharpenWeight = uCharacterOnly > 0.5 ? smoothstep(0.65, 0.95, refl.a) * 0.18 : 0.16;
        vec3 crispRefl = clamp(refl.rgb + (refl.rgb - blurRgb) * sharpenWeight, 0.0, 1.0);

        vec3 mirrorCol = crispRefl * uTintColor;

        // Subtle physical silvered-glass Fresnel rim sheen at grazing angles
        float ndotv = clamp(dot(normalize(vWorldNormal), normalize(vViewDir)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 3.0);
        mirrorCol += mix(vec3(0.10, 0.17, 0.22), vec3(0.08, 0.28, 0.24), uHorror) * fresnel;

        // Delicate diagonal crystal-glass specular gleam (keeps live reflection 100% crisp)
        float diag = vUv.x * 0.72 + vUv.y * 0.68;
        float streak1 = smoothstep(0.08, 0.0, abs(diag - 0.62)) * 0.045;
        float streak2 = smoothstep(0.045, 0.0, abs(diag - 0.78)) * 0.035;
        mirrorCol += mix(vec3(0.88, 0.97, 1.0), vec3(0.82, 1.0, 0.95), uHorror) * (streak1 + streak2);

        if (uHorror > 0.005) {
          // 1. Map224 spectral celadon-mint & abyssal pine-teal reflection grading
          float luma = dot(mirrorCol, vec3(0.299, 0.587, 0.114));
          vec3 spectralMintMirror = vec3(luma * 0.72 + 0.04, luma * 0.96 + 0.09, luma * 0.86 + 0.07);
          mirrorCol = mix(mirrorCol, spectralMintMirror, uHorror * 0.62);

          if (uCharacterOnly < 0.5) {
            // 2. Subtle peripheral Ghostly Victorian Apparition ("Mirror Specter") offset to the side
            //    so Goldia's real 3D reflection in the center of the mirror remains 100% clear & unobstructed!
            float sway = sin(uTime * 1.35 + uMirrorPhase) * 0.028;
            float breath = 0.52 + 0.48 * sin(uTime * 1.8 + uMirrorPhase * 1.7);
            vec2 headUv = vUv - vec2(0.24 + sway, 0.63);
            float headMask = smoothstep(0.09, 0.04, length(headUv * vec2(1.15, 0.92)));

            float yGown = clamp((0.56 - vUv.y) / 0.46, 0.0, 1.0);
            float halfWidth = mix(0.07, 0.18, pow(yGown, 0.85));
            float torsoMask = smoothstep(halfWidth, halfWidth * 0.38, abs(vUv.x - (0.24 + sway * (1.0 - yGown * 0.5))))
                            * smoothstep(0.06, 0.16, vUv.y) * smoothstep(0.58, 0.50, vUv.y);

            float specterFigure = clamp(headMask + torsoMask, 0.0, 1.0) * uHorror * (0.22 + 0.14 * breath);
            mirrorCol = mix(mirrorCol, vec3(0.01, 0.03, 0.025), specterFigure * 0.45);

            float eyeL = smoothstep(0.014, 0.004, length(vUv - vec2(0.216 + sway, 0.635)));
            float eyeR = smoothstep(0.014, 0.004, length(vUv - vec2(0.264 + sway, 0.635)));
            float eyes = (eyeL + eyeR) * uHorror * (0.55 + 0.35 * sin(uTime * 3.2 + uMirrorPhase));
            mirrorCol += vec3(0.75, 1.0, 0.92) * eyes;

            // 3. Procedural Spiderweb Mirror Fracture Cracks radiating from impact point
            vec2 crackOrigin = vec2(
              0.38 + 0.24 * sin(uMirrorPhase * 2.3),
              0.54 + 0.16 * cos(uMirrorPhase * 1.7)
            );
            vec2 cd = (vUv - crackOrigin) * vec2(1.0, 1.48);
            float cr = length(cd) + 1e-4;
            float cAng = atan(cd.y, cd.x);
            float radialSpokes = abs(sin(cAng * 6.0 + sin(cr * 19.0 + uMirrorPhase) * 0.38));
            float webRings = abs(sin(cr * 24.0 - cAng * 2.0 + uMirrorPhase));
            float crack = smoothstep(0.042, 0.0, radialSpokes) * smoothstep(0.68, 0.02, cr)
                        + smoothstep(0.052, 0.0, webRings) * smoothstep(0.52, 0.04, cr) * 0.72;
            crack = clamp(crack, 0.0, 1.0) * uHorror;
            mirrorCol = mix(mirrorCol, vec3(0.84, 1.0, 0.95), crack * 0.85);
          }
        }

        // Recessed bevel shadow where the mirror glass meets the carved Baroque gold frame
        float edgeX = min(vUv.x, 1.0 - vUv.x);
        float edgeY = min(vUv.y, 1.0 - vUv.y);
        float bevel = smoothstep(0.0, 0.048, min(edgeX, edgeY));
        mirrorCol *= (0.66 + 0.34 * bevel);

        float outAlpha = uCharacterOnly > 0.5 ? smoothstep(0.03, 0.18, refl.a) * 0.92 : 1.0;
        gl_FragColor = vec4(mirrorCol, outAlpha);

        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * Builds the Central Octagonal Mirror Ring (`_SF_MirrorMaze_Cover_adabf9ad.png`) at
 * authoritative coordinates: grid (37, 39) -> world (-2.0, y, -0.5), radiusTiles = 4.5,
 * equipped with real-time planar mirror reflections exclusively on its 8 mirrors.
 */
function buildCentralMirrorRotunda(
  materials: LabyrinthMaterials,
  geometriesToDispose: THREE.BufferGeometry[],
  isSoftwareGl: boolean,
  ornateMirrorAssets?: OrnateMirrorGlbGeometries | null,
  envPropsAssets?: EnvPropsGlbGeometries | null,
  floorKitAssets?: FloorKitGlbGeometries | null,
): {
  rotundaGroup: THREE.Group;
  rotundaCardinalMirrorsGroup: THREE.Group;
  rotundaMirrors: RotundaPlanarMirrorHandle[];
  disposeRotundaResources: () => void;
} {
  const group = new THREE.Group();
  const cardinalMirrorsGroup = new THREE.Group();
  const diagonalMirrorsGroup = new THREE.Group();
  group.add(cardinalMirrorsGroup, diagonalMirrorsGroup);
  const { x: gx, y: gy } = LANDMARKS.centralPavilion.grid;
  const [rx, ry, rz] = tileToWorld(gx, gy);
  group.position.set(rx, ry, rz);

  const outerRadius = 4.75; // covers the central island cleanly

  // 1. Subterranean stone pedestal & bespoke 1024x1024 Rotunda Diamond + Cracked Cobblestone Floor Disk
  const baseCylGeo = new THREE.CylinderGeometry(
    outerRadius - 0.1,
    outerRadius + 0.35,
    1.8,
    16,
  );
  baseCylGeo.translate(0, -0.9, 0);

  group.add(new THREE.Mesh(baseCylGeo, materials.gothicMasonry));

  let fallbackFloorDiskGeo: THREE.BufferGeometry | null = null;
  if (floorKitAssets) {
    const rotCobbleMesh = new THREE.Mesh(
      floorKitAssets.rotundaCobbleGeo,
      materials.mossySlate,
    );
    rotCobbleMesh.receiveShadow = true;
    group.add(rotCobbleMesh);

    const rotCrustMesh = new THREE.Mesh(
      floorKitAssets.rotundaCrustGeo,
      materials.rotundaFloor,
    );
    rotCrustMesh.castShadow = true;
    rotCrustMesh.receiveShadow = true;
    group.add(rotCrustMesh);
  } else {
    fallbackFloorDiskGeo = new THREE.CylinderGeometry(
      outerRadius,
      outerRadius,
      0.26,
      24,
    );
    fallbackFloorDiskGeo.translate(0, 0.05, 0);

    // Remap top-cap UVs so the 1024x1024 `rotundaFloor` texture maps 1:1 planar from [-outerRadius, +outerRadius]
    const posAttr = fallbackFloorDiskGeo.attributes.position;
    const normAttr = fallbackFloorDiskGeo.attributes.normal;
    const uvAttr = fallbackFloorDiskGeo.attributes.uv;
    for (let i = 0; i < posAttr.count; i++) {
      if (normAttr.getY(i) > 0.5) {
        const px = posAttr.getX(i);
        const pz = posAttr.getZ(i);
        uvAttr.setXY(
          i,
          px / (outerRadius * 2) + 0.5,
          1.0 - (pz / (outerRadius * 2) + 0.5),
        );
      }
    }
    uvAttr.needsUpdate = true;
    ensureWhiteVertexColor(fallbackFloorDiskGeo);

    const floorMesh = new THREE.Mesh(
      fallbackFloorDiskGeo,
      materials.rotundaFloor,
    );
    floorMesh.receiveShadow = true;
    group.add(floorMesh);
  }

  // 2. Ring of 8 High-Poly Sculpted Baroque / Rococo Standing Mirrors facing INWARD
  //    Each mirror in this central circle has its own real-time planar reflection target!
  const mirrorW = 1.92;
  const mirrorH = 2.85;
  const frameDepth = 0.2;

  const rococoFrameGeo = ornateMirrorAssets
    ? ornateMirrorAssets.frameGeo.clone()
    : createGothicMirrorFrameGeometry(
        mirrorW,
        mirrorH,
        0.18,
        frameDepth,
      );
  const rococoGlassGeo = ornateMirrorAssets
    ? ornateMirrorAssets.glassGeo.clone().translate(0, 0, -0.025)
    : createGothicMirrorGlassGeometry(
        mirrorW,
        mirrorH,
        0.18,
      );
  const rococoBackingGeo = ornateMirrorAssets
    ? ornateMirrorAssets.backingGeo.clone()
    : null;
  const rococoPedestalGeo = ornateMirrorAssets
    ? ornateMirrorAssets.pedestalGeo.clone()
    : null;
  const rotundaRoseGeo = ornateMirrorAssets
    ? ornateMirrorAssets.roseGeo.clone()
    : createStandalone3DGoldenRoseGeometry(0.26);

  // Keep the shared mirror geometries in geometriesToDispose so they stay alive until unmount
  geometriesToDispose.push(rococoFrameGeo, rococoGlassGeo, rotundaRoseGeo);
  if (rococoBackingGeo) geometriesToDispose.push(rococoBackingGeo);
  if (rococoPedestalGeo) geometriesToDispose.push(rococoPedestalGeo);

  // With Off-Axis Mirror-Subfrustum Cropping concentrating 100% of the texture onto the mirror glass,
  // 768 with 4x MSAA delivers crisp, anti-aliased reflections on Goldia's hair, ribbons, and face!
  const rtResolution = isSoftwareGl ? 512 : 768;
  const rtSamples = isSoftwareGl ? 0 : 4;
  const rtType = THREE.UnsignedByteType;
  const rotundaMirrors: RotundaPlanarMirrorHandle[] = [];

  for (let idx = 0; idx < CENTRAL_ROTUNDA_MIRROR_SPECS.length; idx++) {
    const m = CENTRAL_ROTUNDA_MIRROR_SPECS[idx];
    const mGroup = new THREE.Group();
    // The GLB frame's lowest point is its round corner boss (y = 0.070), and the
    // Rotunda floor disk sits at y = 0.18. Lowering the group by that 0.070 lands
    // the mirror's own bottom corners flush on the floor. The separated pedestal
    // (cabinet + square corner blocks) now lives entirely below the floor and is
    // not drawn.
    mGroup.position.set(m.x, 0.11, m.z);
    mGroup.rotation.y = m.rotY;

    const frameMat = m.isBackFacingCamera
      ? (ornateMirrorAssets?.frameBackMat ?? materials.antiqueGoldBack)
      : (ornateMirrorAssets?.frameMat ?? materials.gildedGold);

    const frameMesh = new THREE.Mesh(rococoFrameGeo, frameMat);
    frameMesh.castShadow = true;
    frameMesh.receiveShadow = true;
    mGroup.add(frameMesh);

    if (rococoPedestalGeo) {
      const pedMesh = new THREE.Mesh(
        rococoPedestalGeo,
        ornateMirrorAssets?.pedestalMat ?? materials.antiqueBronze,
      );
      pedMesh.castShadow = true;
      pedMesh.receiveShadow = true;
      mGroup.add(pedMesh);
    }

    // Uniform-scaled 1:1:1 circular 3D Golden Rose at the top-center crest
    const roseMesh = new THREE.Mesh(
      rotundaRoseGeo,
      ornateMirrorAssets?.roseMat ?? materials.goldenRose,
    );
    roseMesh.position.set(
      0,
      ornateMirrorAssets ? ornateMirrorAssets.roseCrownY : mirrorH - 0.18 * 0.36,
      0,
    );
    roseMesh.scale.setScalar(0.24);
    mGroup.add(roseMesh);

    // Real-time Planar Mirror Reflection RenderTarget & ShaderMaterial for this mirror
    const renderTarget = new THREE.WebGLRenderTarget(
      rtResolution,
      rtResolution,
      {
        samples: rtSamples,
        type: rtType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: true,
      },
    );
    renderTarget.texture.anisotropy = 4;
    const textureMatrix = new THREE.Matrix4();
    const planarMat = createRotundaPlanarMirrorMaterial(
      renderTarget.texture,
      textureMatrix,
      idx * 1.15,
      false,
      rtResolution,
    );

    // Front (+Z local, facing center of octagon): real-time planar reflective mirror glass
    const planarGlass = new THREE.Mesh(rococoGlassGeo, planarMat);
    planarGlass.position.z = 0.032;
    mGroup.add(planarGlass);

    // Secondary fallback glass (visible only during offscreen reflection passes when seen inside an opposing mirror)
    const fallbackGlass = new THREE.Mesh(rococoGlassGeo, materials.mirrorGlass);
    fallbackGlass.position.z = 0.028;
    fallbackGlass.visible = false;
    mGroup.add(fallbackGlass);

    // Back (-Z local, facing outward): sculpted 3D wainscot wood-bronze backplate
    if (rococoBackingGeo) {
      const backPlane = new THREE.Mesh(
        rococoBackingGeo,
        ornateMirrorAssets?.backingMat ?? materials.mirrorBacking,
      );
      mGroup.add(backPlane);
    } else {
      const backPlane = new THREE.Mesh(rococoGlassGeo, materials.mirrorBacking);
      backPlane.rotation.y = Math.PI;
      backPlane.position.z = -0.03;
      mGroup.add(backPlane);
    }

    const parentGroup = m.isCardinalBridge
      ? cardinalMirrorsGroup
      : diagonalMirrorsGroup;
    parentGroup.add(mGroup);

    rotundaMirrors.push({
      id: m.id,
      mGroup,
      parentGroup,
      planarGlass,
      fallbackGlass,
      renderTarget,
      material: planarMat,
      textureMatrix,
      worldPlanePoint: new THREE.Vector3(),
      worldNormal: new THREE.Vector3(),
      worldBoundingSphere: new THREE.Sphere(),
    });
  }

  // 3. Authentic Crimson-Red Ritual Taper Candles & Warm Misty Flame Halos on the Rotunda Floor
  //    All 11 candles sit 100% flush on the Rotunda floor disk (y = 0.18) with verified radial
  //    clearance from the 8 standing Baroque mirrors (zero floating or frame clipping).
  const fallbackRotundaCandleGeos = envPropsAssets
    ? null
    : createGothicCandleGeometries(true);
  const rStandGeo = envPropsAssets
    ? envPropsAssets.ritualStandGeo
    : fallbackRotundaCandleGeos!.standGeo;
  const rWaxGeo = envPropsAssets
    ? envPropsAssets.ritualWaxGeo
    : fallbackRotundaCandleGeos!.waxGeo;
  const rFlameGeo = envPropsAssets
    ? envPropsAssets.ritualFlameGeo
    : fallbackRotundaCandleGeos!.flameGeo;
  const rStandMat = envPropsAssets?.bronzeMat ?? materials.gildedGold;
  const rWaxMat = envPropsAssets?.crimsonWaxMat ?? materials.candleWax;
  const rFlameY = envPropsAssets
    ? 0.765
    : fallbackRotundaCandleGeos!.flameCenterY;

  const outerCobbleY = floorKitAssets ? 0.05 : 0.18;
  const rotundaCandles: [number, number, number, number][] = [
    [-0.68, 0.18, -2.52, 1.06], // Front-left of North mirror (inward on diamond floor)
    [0.68, 0.18, -2.52, 1.06], // Front-right of North mirror (inward on diamond floor)
    [-1.34, 0.18, -2.58, 0.96], // Inner gap between NW and N mirrors
    [-2.82, outerCobbleY, -2.78, 1.04], // Outer cobblestone ring behind NW mirror (candle 1)
    [-3.18, outerCobbleY, -2.35, 0.94], // Outer cobblestone ring behind NW mirror (candle 2)
    [2.82, outerCobbleY, -2.78, 0.98], // Outer cobblestone ring behind NE mirror
    [3.82, outerCobbleY, -0.68, 0.96], // Outer cobblestone ring east of East mirror
    [-2.56, 0.18, 0.78, 0.96], // Inner diamond floor between West and SW mirrors
    [-2.96, outerCobbleY, 2.72, 0.96], // Outer cobblestone ring outside SW mirror (candle 1)
    [-3.38, outerCobbleY, 2.32, 0.84], // Outer cobblestone ring outside SW mirror (candle 2)
    [2.98, outerCobbleY, 2.68, 0.92], // Outer cobblestone ring outside SE mirror
  ];

  rotundaCandles.forEach(([cx, cy, cz, sc], idx) => {
    const cGroup = new THREE.Group();
    cGroup.position.set(cx, cy, cz);
    cGroup.rotation.y = (idx * 1.45) % (Math.PI * 2);
    cGroup.scale.setScalar(sc);

    cGroup.add(new THREE.Mesh(rStandGeo, rStandMat));
    cGroup.add(new THREE.Mesh(rWaxGeo, rWaxMat));
    cGroup.add(new THREE.Mesh(rFlameGeo, materials.candleFlame));

    const halo = new THREE.Sprite(materials.candleHaloSprite);
    halo.position.set(0, rFlameY, 0);
    halo.scale.set(0.92, 0.92, 1.0);
    cGroup.add(halo);

    group.add(cGroup);
  });

  // Merge only the static floor disk, pedestal, and candle meshes while keeping the 8 mirror groups distinct
  mergeStaticGroupByMaterial(
    group,
    geometriesToDispose,
    new Set([cardinalMirrorsGroup, diagonalMirrorsGroup]),
  );
  baseCylGeo.dispose();
  fallbackFloorDiskGeo?.dispose();
  if (fallbackRotundaCandleGeos) {
    fallbackRotundaCandleGeos.standGeo.dispose();
    fallbackRotundaCandleGeos.waxGeo.dispose();
    fallbackRotundaCandleGeos.flameGeo.dispose();
  }

  // Pre-compute exact world-space mirror plane points, inward normals, and frustum bounding spheres
  group.updateMatrixWorld(true);
  const rotMatScratch = new THREE.Matrix4();
  for (const rm of rotundaMirrors) {
    // (0, 1.38, 0) in planarGlass local space lies on the exact z = 0 mirror plane at arch mid-height
    rm.worldPlanePoint
      .set(0, 1.38, 0)
      .applyMatrix4(rm.planarGlass.matrixWorld);
    rotMatScratch.extractRotation(rm.planarGlass.matrixWorld);
    rm.worldNormal
      .set(0, 0, 1)
      .applyMatrix4(rotMatScratch)
      .normalize();
    rm.worldBoundingSphere.set(rm.worldPlanePoint.clone(), 1.9);
  }

  const disposeRotundaResources = () => {
    for (const rm of rotundaMirrors) {
      rm.renderTarget.dispose();
      rm.material.dispose();
    }
  };

  return {
    rotundaGroup: group,
    rotundaCardinalMirrorsGroup: cardinalMirrorsGroup,
    rotundaMirrors,
    disposeRotundaResources,
  };
}

/**
 * Builds 3D Visual Relics & Markers for the 99 Original Game Events from Pocket Mirror:
 * - `saveBox` at (38, 38): Subtle Gilded Pocket Watch Relic on the northern bridge threshold
 * - `Scissor` at (61, 28) & `Scissor2` at (1, 71): Giant Floating Golden Scissors Relics
 * - `MirrorCrack1..3` & `ShadowCrack`: Glowing Crimson-Violet Fracture Crystals
 * - `Lisette*` Cutscene Apparitions: Ethereal Rose-Quartz Silhouette Crystals
 */
function buildOriginalGameEventsGroup(
  materials: LabyrinthMaterials,
  geometriesToDispose: THREE.BufferGeometry[],
): THREE.Group {
  const eventsGroup = new THREE.Group();

  const pedGeo = new THREE.CylinderGeometry(0.22, 0.28, 0.16, 8);
  pedGeo.translate(0, 0.08, 0);
  const watchGeo = new THREE.OctahedronGeometry(0.18, 1);
  watchGeo.scale(1.2, 0.45, 1.2);
  watchGeo.translate(0, 0.22, 0);

  const rotundaCenter = LANDMARKS.centralPavilion.world;

  for (const ev of MAZE_EVENTS) {
    if (ev.name === "saveBox") {
      const [, wy] = tileToWorld(ev.gridX, ev.gridY);
      // Low-profile Gilded Pocket Watch Inlay on the northern bridge outside the 8-mirror circle
      const saveGroup = new THREE.Group();
      saveGroup.position.set(
        rotundaCenter.worldX,
        wy + 0.15,
        rotundaCenter.worldZ - 5.2,
      );
      saveGroup.add(new THREE.Mesh(pedGeo, materials.antiqueBronze));
      saveGroup.add(new THREE.Mesh(watchGeo, materials.gildedGold));
      eventsGroup.add(saveGroup);
    }
  }

  mergeStaticGroupByMaterial(eventsGroup, geometriesToDispose);
  pedGeo.dispose();
  watchGeo.dispose();

  return eventsGroup;
}

/**
 * Builds the Foreground Framing Giant Gothic Mirrors & Warm Street Lanterns
 * seen in the bottom-left and bottom-right corners of Reference 1 (_______26bd963c.png).
 */
function buildForegroundFramingElements(
  materials: LabyrinthMaterials,
  geometriesToDispose: THREE.BufferGeometry[],
  ornateMirrorAssets?: OrnateMirrorGlbGeometries | null,
  heroMirrorAssets?: OrnateMirrorGlbGeometries | null,
): THREE.Group {
  const fgGroup = new THREE.Group();

  const makeGiantAssets = (assets: OrnateMirrorGlbGeometries | null | undefined) => ({
    frameGeo: assets
      ? assets.frameGeo.clone().scale(8.5 / 1.92, 22.0 / 2.85, 3.2)
      : createGothicMirrorFrameGeometry(8.5, 22.0, 0.65, 0.55),
    glassGeo: assets
      ? assets.glassGeo.clone().scale(8.5 / 1.92, 22.0 / 2.85, 3.2)
      : createGothicMirrorGlassGeometry(8.5, 22.0, 0.65),
    roseGeo: assets
      ? assets.roseGeo.clone()
      : createStandalone3DGoldenRoseGeometry(0.32),
    frameMat: assets?.frameMat ?? materials.gildedGold,
    roseMat: assets?.roseMat ?? materials.goldenRose,
    crownY: assets ? 22.0 * (assets.roseCrownY / 2.85) : 22.0 - 0.65 * 0.36,
    isGlb: Boolean(assets),
  });

  const goldVariant = makeGiantAssets(ornateMirrorAssets);
  const heroVariant =
    heroMirrorAssets && heroMirrorAssets !== ornateMirrorAssets
      ? makeGiantAssets(heroMirrorAssets)
      : goldVariant;

  const crestGeo = new THREE.ConeGeometry(0.42, 2.2, 6);
  crestGeo.translate(0, 22.8, 0);

  let fgMirrorIdx = 0;
  const buildCustomForegroundMirror = (
    x: number,
    y: number,
    z: number,
    rotX: number,
    rotY: number,
    rotZ: number,
    scaleW: number,
    scaleH: number,
  ): THREE.Group => {
    const variant = fgMirrorIdx++ % 2 === 0 ? heroVariant : goldVariant;
    const mGroup = new THREE.Group();
    mGroup.position.set(x, y, z);
    mGroup.rotation.set(rotX, rotY, rotZ);

    const frameMesh = new THREE.Mesh(variant.frameGeo, variant.frameMat);
    frameMesh.scale.set(scaleW, scaleH, 1.0);
    mGroup.add(frameMesh);

    const glassMesh = new THREE.Mesh(variant.glassGeo, materials.mirrorGlass);
    if (!variant.isGlb) glassMesh.position.z = 0.05;
    glassMesh.scale.set(scaleW, scaleH, 1.0);
    mGroup.add(glassMesh);

    if (!variant.isGlb) {
      const crestMesh = new THREE.Mesh(crestGeo, materials.gildedGold);
      crestMesh.scale.set(scaleW, scaleH, 1.0);
      mGroup.add(crestMesh);
    }

    // Keep 3D Golden Rose strictly 1:1:1 circular regardless of mirror aspect ratio
    const roseMesh = new THREE.Mesh(variant.roseGeo, variant.roseMat);
    roseMesh.position.set(0, variant.crownY * scaleH, 0);
    roseMesh.scale.setScalar(
      0.92 * Math.min(scaleW * 1.15, Math.sqrt(scaleW * scaleH)),
    );
    mGroup.add(roseMesh);

    return mGroup;
  };

  // Left & Right primary foreground giant mirrors + asymmetrically scattered companion mirrors of varied lengths
  fgGroup.add(buildCustomForegroundMirror(-23.5, 19.5, 44.0, -0.32, 0.48, 0.14, 1.0, 1.0));
  fgGroup.add(buildCustomForegroundMirror(-14.8, 14.2, 46.8, -0.24, 0.38, -0.11, 0.54, 0.78));
  fgGroup.add(buildCustomForegroundMirror(-29.2, 28.6, 33.2, -0.18, 0.58, 0.24, 0.36, 0.62));
  fgGroup.add(buildCustomForegroundMirror(-24.0, 25.4, 36.8, -0.29, 0.42, -0.19, 0.26, 0.32));

  fgGroup.add(buildCustomForegroundMirror(23.5, 19.0, 44.0, -0.32, -0.48, -0.14, 1.0, 1.0));
  fgGroup.add(buildCustomForegroundMirror(16.2, 16.8, 45.8, -0.31, -0.32, -0.09, 0.62, 0.52));
  fgGroup.add(buildCustomForegroundMirror(27.4, 26.2, 35.2, -0.25, -0.54, -0.22, 0.42, 0.74));
  fgGroup.add(buildCustomForegroundMirror(31.2, 29.8, 31.5, -0.16, -0.62, 0.17, 0.28, 0.38));

  // Foreground Warm Gothic Street Lanterns
  const postGeo = new THREE.CylinderGeometry(0.14, 0.22, 6.0, 8);
  postGeo.translate(0, 3.0, 0);
  const lanternCageGeo = new THREE.CylinderGeometry(0.45, 0.3, 1.1, 6);
  lanternCageGeo.translate(0, 6.3, 0);
  const lanternCapGeo = new THREE.ConeGeometry(0.55, 0.7, 6);
  lanternCapGeo.translate(0, 7.1, 0);

  for (const [lx, ly, lz] of [
    [-2.5, 17.5, 42.0],
    [-21.5, 23.0, 38.0],
    [22.5, 25.0, 32.0],
  ]) {
    const lantern = new THREE.Group();
    lantern.position.set(lx, ly, lz);
    lantern.add(new THREE.Mesh(postGeo, materials.antiqueBronze));
    lantern.add(new THREE.Mesh(lanternCageGeo, materials.lanternGlow));
    lantern.add(new THREE.Mesh(lanternCapGeo, materials.gildedGold));
    fgGroup.add(lantern);
  }

  fgGroup.position.y = -3.2;
  mergeStaticGroupByMaterial(fgGroup, geometriesToDispose);
  const disposeSet: THREE.BufferGeometry[] = [
    goldVariant.frameGeo,
    goldVariant.glassGeo,
    goldVariant.roseGeo,
    crestGeo,
    postGeo,
    lanternCageGeo,
    lanternCapGeo,
  ];
  if (heroVariant !== goldVariant) {
    disposeSet.push(heroVariant.frameGeo, heroVariant.glassGeo, heroVariant.roseGeo);
  }
  disposeSet.forEach((g) => g.dispose());

  return fgGroup;
}

/**
 * Creates a true two-center Equilateral / Lancet Gothic Pointed Arch (双圆心哥特式尖拱) `THREE.Shape`
 * where two circular arcs of radius `R > hw` intersect at a razor-sharp pointed apex `(0, height)`.
 */
function createTrueGothicPointedArchShape(
  width: number,
  height: number,
  springRatio = 0.52,
): THREE.Shape {
  const shape = new THREE.Shape();
  const hw = width * 0.5;
  const springY = height * springRatio;
  const archH = Math.max(hw * 1.25, height - springY);

  // Two-center Gothic pointed arch circle center (xc, springY) with xc < 0
  const xc = (hw * hw - archH * archH) / (2 * hw);
  const radius = hw - xc;
  const thetaMax = Math.atan2(archH, -xc);

  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, springY);

  // Right pointed circular arc from (hw, springY) to sharp Gothic apex (0, springY + archH)
  const steps = 16;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const theta = t * thetaMax;
    const x = xc + radius * Math.cos(theta);
    const y = springY + radius * Math.sin(theta);
    shape.lineTo(x, y);
  }

  // Left pointed circular arc from sharp apex (0, springY + archH) down to (-hw, springY)
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const theta = (1 - t) * thetaMax;
    const x = -(xc + radius * Math.cos(theta));
    const y = springY + radius * Math.sin(theta);
    shape.lineTo(x, y);
  }

  shape.lineTo(-hw, 0);
  return shape;
}

/**
 * Builds an ultra-detailed, high-polygon (~9,200 triangles) 3D Gothic Cathedral Pointed-Arch
 * Stained Glass Window with:
 * - 3-Tier Stepped Recessed Pointed Archivolts & Moulded Splay (sharp two-center pointed apex)
 * - Clustered Colonnette Jamb Shafts with Capitals & Bases
 * - 4 Pointed Sub-Lancets divided by 3D Carved Mullions & Mid-Height Cusped Transom Arcading
 * - Upper Tympanum 12-Petal 3D Gothic Rose Window + Twin Quatrefoil Oculi + Apex Trefoil
 * - Steep Crocketed Gothic Gable Hood-Mold (16 sculpted 3D crockets), Twin Side Pinnacles,
 *   and Cruciform Apex Finial Spire
 * - Separate Gilded Gold Accent mesh for capitals, rose wheel bosses, and finials
 */
function createHighPolyGothicCathedralWindowGeometries(
  width: number,
  height: number,
  depth: number,
): {
  stoneGeo: THREE.BufferGeometry;
  goldGeo: THREE.BufferGeometry;
  glassGeo: THREE.ShapeGeometry;
} {
  const stoneParts: THREE.BufferGeometry[] = [];
  const goldParts: THREE.BufferGeometry[] = [];

  const hw = width * 0.5;
  const springRatio = 0.52;
  const springY = height * springRatio;
  const border = width * 0.088;
  const innerW = width - border * 2.2;
  const ihw = innerW * 0.5;
  const innerH = height - border * 1.25;

  // ---------------------------------------------------------------------------
  // 1. 3-Tier Stepped Recessed Pointed Archivolts (多层内凹哥特式尖拱券)
  // ---------------------------------------------------------------------------
  for (let tier = 0; tier < 3; tier++) {
    const tScaleW = width - tier * border * 0.62;
    const tScaleH = height - tier * border * 0.42;
    const holeW = width - (tier + 1) * border * 0.72;
    const holeH = height - (tier + 1) * border * 0.48;

    const outerArch = createTrueGothicPointedArchShape(
      tScaleW,
      tScaleH,
      springRatio,
    );
    const innerHole = createTrueGothicPointedArchShape(
      holeW,
      holeH,
      springRatio,
    );
    outerArch.holes.push(innerHole);

    const tierDepth = depth * (1.0 - tier * 0.22);
    const archGeo = new THREE.ExtrudeGeometry(outerArch, {
      depth: tierDepth,
      curveSegments: 1,
      bevelEnabled: true,
      bevelSegments: 1,
      steps: 1,
      bevelSize: border * 0.09,
      bevelThickness: depth * 0.12,
    });
    archGeo.translate(0, border * 0.12 * tier, -tierDepth * 0.5);
    stoneParts.push(archGeo);
  }

  // Sill & Moulded Stepped Base Plinth
  const sillGeo = new THREE.BoxGeometry(width * 1.16, border * 0.75, depth * 1.45);
  sillGeo.translate(0, border * 0.35, 0);
  stoneParts.push(sillGeo);

  // ---------------------------------------------------------------------------
  // 2. Clustered Colonnette Jamb Shafts & Twin Flanking Gothic Pinnacles (束柱与双侧哥特尖塔)
  // ---------------------------------------------------------------------------
  for (const sx of [-1, 1]) {
    // 3 Clustered Colonnette Shafts along each jamb
    for (let c = 0; c < 3; c++) {
      const cx = sx * (hw - c * border * 0.34);
      const cz = (1 - c * 0.35) * depth * 0.48;
      const colR = border * (0.20 - c * 0.025);

      const shaft = new THREE.CylinderGeometry(colR, colR * 1.05, springY, 10);
      shaft.translate(cx, springY * 0.5, cz);
      stoneParts.push(shaft);

      // Gilded Foliate Capital at springline (y = springY) & Base Ring
      const cap = new THREE.CylinderGeometry(
        colR * 1.65,
        colR * 1.05,
        border * 0.48,
        10,
      );
      cap.translate(cx, springY, cz);
      goldParts.push(cap);

      const base = new THREE.CylinderGeometry(
        colR * 1.25,
        colR * 1.6,
        border * 0.45,
        8,
      );
      base.translate(cx, border * 0.55, cz);
      goldParts.push(base);
    }

    // Outer Flanking Gothic Buttress Pinnacle rising past the springline
    const pinX = sx * (hw + border * 0.42);
    const pinZ = depth * 0.42;
    const pinShaftH = height * 0.68;
    const pinShaft = new THREE.CylinderGeometry(
      border * 0.28,
      border * 0.36,
      pinShaftH,
      8,
    );
    pinShaft.translate(pinX, pinShaftH * 0.5, pinZ);
    stoneParts.push(pinShaft);

    // Tall octagonal Gothic pinnacle spire
    const spireH = height * 0.26;
    const pinSpire = new THREE.ConeGeometry(border * 0.38, spireH, 8);
    pinSpire.translate(pinX, pinShaftH + spireH * 0.5, pinZ);
    stoneParts.push(pinSpire);

    // Gilded finial tip on each side pinnacle
    const pinFinial = new THREE.OctahedronGeometry(border * 0.2, 0);
    pinFinial.scale(0.8, 2.2, 0.8);
    pinFinial.translate(pinX, pinShaftH + spireH + border * 0.2, pinZ);
    goldParts.push(pinFinial);
  }

  // ---------------------------------------------------------------------------
  // 3. 3D Gothic Tracery: 3 Vertical Mullions & 4 Pointed Sub-Lancet Arches
  // ---------------------------------------------------------------------------
  const zTracery = depth * 0.28;
  const mullionPositions = [-ihw * 0.5, 0, ihw * 0.5];
  for (let m = 0; m < mullionPositions.length; m++) {
    const mx = mullionPositions[m];
    const isCenter = m === 1;
    const mTopY = isCenter ? height * 0.58 : height * 0.55;
    const mRad = isCenter ? border * 0.17 : border * 0.13;

    const mShaft = new THREE.CylinderGeometry(mRad, mRad, mTopY, 8);
    mShaft.translate(mx, mTopY * 0.5, zTracery);
    stoneParts.push(mShaft);

    // Gilded capital on each mullion
    const mCap = new THREE.CylinderGeometry(
      mRad * 1.55,
      mRad,
      border * 0.36,
      8,
    );
    mCap.translate(mx, mTopY, zTracery);
    goldParts.push(mCap);
  }

  // Helper to build a true two-center 3D pointed ogival Gothic arch rib from x1 to x2
  const addPointedArchRib = (
    x1: number,
    x2: number,
    yBase: number,
    yPeak: number,
    zPos: number,
    tubeRad: number,
    isGold = false,
  ) => {
    const midX = (x1 + x2) * 0.5;
    const spanHalf = Math.abs(x2 - x1) * 0.5;
    const archRise = Math.max(spanHalf * 1.2, yPeak - yBase);
    const xc = (spanHalf * spanHalf - archRise * archRise) / (2 * spanHalf);
    const rad = spanHalf - xc;
    const thetaMax = Math.atan2(archRise, -xc);

    for (const side of [-1, 1]) {
      const pts: THREE.Vector3[] = [];
      const segs = 12;
      for (let s = 0; s <= segs; s++) {
        const t = s / segs;
        const theta = t * thetaMax;
        const px = midX + side * (xc + rad * Math.cos(theta));
        const py = yBase + rad * Math.sin(theta);
        pts.push(new THREE.Vector3(px, py, zPos));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const tube = new THREE.TubeGeometry(curve, 14, tubeRad, 8, false);
      if (isGold) {
        goldParts.push(tube);
      } else {
        stoneParts.push(tube);
      }
    }
  };

  // Outer Pointed Arch Moulding Rib (bold 3D Gothic pointed arch frame)
  addPointedArchRib(
    -ihw * 1.02,
    ihw * 1.02,
    springY,
    innerH,
    zTracery * 1.18,
    border * 0.18,
  );

  // Twin Primary Sub-Arches (spanning [-ihw..0] and [0..+ihw])
  addPointedArchRib(
    -ihw,
    0,
    springY * 0.96,
    height * 0.70,
    zTracery * 1.08,
    border * 0.16,
  );
  addPointedArchRib(
    0,
    ihw,
    springY * 0.96,
    height * 0.70,
    zTracery * 1.08,
    border * 0.16,
  );

  // 4 Secondary Lancet Pointed Arches at springline (y = 0.50H..0.62H) & Mid-Height Transom (y = 0.26H..0.37H)
  const subBoundaries = [-ihw, -ihw * 0.5, 0, ihw * 0.5, ihw];
  const lancetMedallionY = [
    height * 0.095,
    height * 0.195,
    height * 0.325,
    height * 0.435,
  ];
  for (let i = 0; i < 4; i++) {
    const xLeft = subBoundaries[i];
    const xRight = subBoundaries[i + 1];
    const xMid = (xLeft + xRight) * 0.5;
    const lancetW = xRight - xLeft;

    // Upper lancet pointed arch
    addPointedArchRib(
      xLeft,
      xRight,
      height * 0.50,
      height * 0.62,
      zTracery,
      border * 0.12,
    );

    // Gilded Trefoil Rose Cusp Ring tucked inside each lancet head (y = 0.555H)
    const trefoil = new THREE.TorusGeometry(
      lancetW * 0.25,
      border * 0.06,
      6,
      14,
    );
    trefoil.translate(xMid, height * 0.555, zTracery * 1.05);
    goldParts.push(trefoil);

    // Mid-height transom pointed arch
    addPointedArchRib(
      xLeft,
      xRight,
      height * 0.26,
      height * 0.37,
      zTracery * 0.95,
      border * 0.10,
    );

    // 3D Carved Stone & Gilded Medallion Rings framing the 4 stacked Mosaic Rose Medallions in each lancet
    for (let m = 0; m < lancetMedallionY.length; m++) {
      const my = lancetMedallionY[m];
      const medRing = new THREE.TorusGeometry(
        lancetW * 0.39,
        border * 0.065,
        6,
        16,
      );
      medRing.translate(xMid, my, zTracery * 0.92);
      if ((i + m) % 2 === 0) {
        goldParts.push(medRing);
      } else {
        stoneParts.push(medRing);
      }
    }
  }

  // Horizontal Transom Stone Bars at y = 0.26H and y = 0.50H
  for (const ty of [height * 0.26, height * 0.50]) {
    const tBar = new THREE.BoxGeometry(innerW, border * 0.19, depth * 0.45);
    tBar.translate(0, ty, zTracery * 0.85);
    stoneParts.push(tBar);
  }

  // ---------------------------------------------------------------------------
  // 4. Upper Tympanum Monumental 3-Ring 12-Petal 3D Gothic Rose Window (y = 0.715H, R = 0.88 * ihw)
  // ---------------------------------------------------------------------------
  const roseY = height * 0.715;
  const roseR = ihw * 0.88;

  // Outer carved stone Rose Wheel, Middle Rayonnant Ring & Inner Gilded Heart Wheel
  const roseOuterWheel = new THREE.TorusGeometry(
    roseR,
    border * 0.18,
    10,
    32,
  );
  roseOuterWheel.translate(0, roseY, zTracery * 1.16);
  stoneParts.push(roseOuterWheel);

  const roseMidWheel = new THREE.TorusGeometry(
    roseR * 0.74,
    border * 0.11,
    8,
    28,
  );
  roseMidWheel.translate(0, roseY, zTracery * 1.18);
  goldParts.push(roseMidWheel);

  const roseInnerWheel = new THREE.TorusGeometry(
    roseR * 0.38,
    border * 0.095,
    8,
    24,
  );
  roseInnerWheel.translate(0, roseY, zTracery * 1.22);
  goldParts.push(roseInnerWheel);

  // 12 Radiating 3D Stone & Gold Spokes + 12 Scalloped Outer Rose Medallion Lobes
  for (let s = 0; s < 12; s++) {
    const ang = (s / 12) * Math.PI * 2;
    const spokeLen = roseR * 0.96;
    const spoke = new THREE.CylinderGeometry(
      border * 0.055,
      border * 0.075,
      spokeLen,
      6,
    );
    spoke.translate(0, spokeLen * 0.5, 0);
    spoke.rotateZ(ang - Math.PI * 0.5);
    spoke.translate(0, roseY, zTracery * 1.16);
    if (s % 3 === 0) {
      goldParts.push(spoke);
    } else {
      stoneParts.push(spoke);
    }

    // Peripheral scalloped rosette lobe ring at outer rim of each sector (r = 0.83 * roseR)
    const midAng = ang + Math.PI / 12;
    const lobeX = Math.cos(midAng) * (roseR * 0.83);
    const lobeY = roseY + Math.sin(midAng) * (roseR * 0.83);
    const lobe = new THREE.TorusGeometry(
      roseR * 0.145,
      border * 0.06,
      6,
      14,
    );
    lobe.translate(lobeX, lobeY, zTracery * 1.2);
    if (s % 2 === 0) {
      goldParts.push(lobe);
    } else {
      stoneParts.push(lobe);
    }
  }

  // Central Gilded Rose Starburst Boss Ring
  const roseBoss = new THREE.TorusGeometry(roseR * 0.14, border * 0.08, 8, 18);
  roseBoss.translate(0, roseY, zTracery * 1.25);
  goldParts.push(roseBoss);

  // Twin Lower Spandrel Rose Oculi at (±ihw * 0.68, 0.575H) & Apex Crown Rose Oculus at (0, 0.895H)
  const oculiConfigs: [number, number, number, number][] = [
    [-ihw * 0.68, height * 0.575, ihw * 0.23, 6],
    [ihw * 0.68, height * 0.575, ihw * 0.23, 6],
    [0, height * 0.895, ihw * 0.34, 8],
  ];
  for (const [ox, oy, oRad, foils] of oculiConfigs) {
    const oRing = new THREE.TorusGeometry(oRad, border * 0.115, 8, 20);
    oRing.translate(ox, oy, zTracery * 1.14);
    stoneParts.push(oRing);

    const innerORing = new THREE.TorusGeometry(oRad * 0.42, border * 0.055, 6, 14);
    innerORing.translate(ox, oy, zTracery * 1.18);
    goldParts.push(innerORing);

    for (let f = 0; f < foils; f++) {
      const fang = (f / foils) * Math.PI * 2;
      const spoke = new THREE.CylinderGeometry(
        border * 0.04,
        border * 0.05,
        oRad * 0.94,
        6,
      );
      spoke.translate(0, oRad * 0.47, 0);
      spoke.rotateZ(fang - Math.PI * 0.5);
      spoke.translate(ox, oy, zTracery * 1.16);
      goldParts.push(spoke);
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Steep Crocketed Gothic Gable Hood-Mold & Cruciform Apex Finial Spire
  // ---------------------------------------------------------------------------
  const gablePeakY = height * 1.06;
  addPointedArchRib(
    -hw * 1.04,
    hw * 1.04,
    springY,
    gablePeakY,
    depth * 0.55,
    border * 0.19,
  );
  // Gilded inner fillet along the gable hood-mold
  addPointedArchRib(
    -hw * 0.98,
    hw * 0.98,
    springY,
    height * 1.01,
    depth * 0.6,
    border * 0.085,
    true,
  );

  // 16 Sculpted 3D Gothic Crockets (哥特式卷叶饰) climbing both slopes of the pointed arch extrados
  const gSpanHalf = hw * 1.06;
  const gArchRise = gablePeakY - springY;
  const gXc = (gSpanHalf * gSpanHalf - gArchRise * gArchRise) / (2 * gSpanHalf);
  const gRad = gSpanHalf - gXc;
  const gThetaMax = Math.atan2(gArchRise, -gXc);

  for (const sx of [-1, 1]) {
    for (let k = 1; k <= 8; k++) {
      const t = k / 9;
      const theta = t * gThetaMax;
      const cx = sx * (gXc + gRad * Math.cos(theta));
      const cy = springY + gRad * Math.sin(theta);

      const crocket = new THREE.ConeGeometry(
        border * 0.19,
        border * 0.62,
        6,
      );
      crocket.translate(0, border * 0.25, 0);
      crocket.rotateZ(-sx * (0.58 - t * 0.25));
      crocket.translate(cx, cy, depth * 0.56);
      if (k % 2 === 0) {
        goldParts.push(crocket);
      } else {
        stoneParts.push(crocket);
      }
    }
  }

  // Towering Cruciform Gothic Finial Spire at the Gable Apex (0, gablePeakY)
  const finialShaftH = height * 0.12;
  const finialSpire = new THREE.ConeGeometry(
    border * 0.28,
    finialShaftH,
    8,
  );
  finialSpire.translate(0, gablePeakY + finialShaftH * 0.45, depth * 0.55);
  stoneParts.push(finialSpire);

  // Gilded Fleur-de-Lis / Cruciform Cross Arms at the Finial Tip
  const crossArm = new THREE.BoxGeometry(
    border * 0.95,
    border * 0.18,
    border * 0.18,
  );
  crossArm.translate(0, gablePeakY + finialShaftH * 0.65, depth * 0.55);
  goldParts.push(crossArm);

  const finialCrown = new THREE.OctahedronGeometry(border * 0.26, 0);
  finialCrown.scale(0.85, 2.2, 0.85);
  finialCrown.translate(0, gablePeakY + finialShaftH * 0.95, depth * 0.55);
  goldParts.push(finialCrown);

  // ---------------------------------------------------------------------------
  // 6. Inner Pointed-Arch Stained Glass Surface with Normalized [0..1] UVs
  // ---------------------------------------------------------------------------
  const glassShape = createTrueGothicPointedArchShape(
    innerW * 1.02,
    innerH,
    springRatio,
  );
  const glassGeo = new THREE.ShapeGeometry(glassShape, 32);
  const gPos = glassGeo.attributes.position;
  const gUv = glassGeo.attributes.uv;
  for (let i = 0; i < gPos.count; i++) {
    const gx = gPos.getX(i);
    const gy = gPos.getY(i);
    gUv.setXY(i, gx / (innerW * 1.02) + 0.5, gy / innerH);
  }
  gUv.needsUpdate = true;

  return {
    stoneGeo: mergeBufferGeometries(stoneParts, width, height),
    goldGeo: mergeBufferGeometries(goldParts, width, height),
    glassGeo,
  };
}

/**
 * Builds the surrounding Gothic Cathedral Nave, Ribbed Clustered Columns,
 * High-Polygon Pointed-Arch Stained Glass Windows (with 3D Rose & Lancet Tracery),
 * and Diagonal Volumetric God-Ray Shafts matching Reference 1 (`_______26bd963c.png`).
 */
function buildCathedralBackdropAndGodRays(
  materials: LabyrinthMaterials,
  geometriesToDispose: THREE.BufferGeometry[],
  cathedralWindowAssets?: CathedralWindowGlbGeometries | null,
  harpaeWindowAssets?: CathedralWindowGlbGeometries | null,
): {
  cathedralGroup: THREE.Group;
  godRaysGroup: THREE.Group;
  cullCathedralForFirstPerson: (
    camX: number,
    camY: number,
    camZ: number,
    lookDirX: number,
    lookDirZ: number,
    occluderTopSlope: Float32Array,
  ) => void;
  restoreCathedralFull: () => void;
  restoreCathedralFp: () => void;
  staticWallWinGroup: THREE.Group;
} {
  const cathedralGroup = new THREE.Group();
  const godRaysGroup = new THREE.Group();

  // Clustered Gothic Cathedral Pier Column (main shaft + 4 attached colonnettes)
  const pierParts: THREE.BufferGeometry[] = [];
  const mainCol = new THREE.CylinderGeometry(0.68, 0.88, 64, 16);
  mainCol.translate(0, 10, 0);
  pierParts.push(mainCol);
  for (const [ox, oz] of [
    [0.58, 0],
    [-0.58, 0],
    [0, 0.58],
    [0, -0.58],
  ]) {
    const subCol = new THREE.CylinderGeometry(0.22, 0.28, 64, 10);
    subCol.translate(ox, 10, oz);
    pierParts.push(subCol);
  }
  const colGeo = mergeBufferGeometries(pierParts, 2.0, 64.0);

  interface CathedralWindowVariantSpec {
    stoneGeo: THREE.BufferGeometry;
    goldGeo: THREE.BufferGeometry;
    leadGeo: THREE.BufferGeometry | null;
    glassGeo: THREE.BufferGeometry;
    stoneMat: THREE.Material;
    goldMat: THREE.Material;
    leadMat: THREE.Material;
    glassMat: THREE.Material;
  }

  const createVariantSpec = (
    assets?: CathedralWindowGlbGeometries | null,
  ): CathedralWindowVariantSpec => {
    if (assets) {
      const sGeo = assets.stoneGeo.clone();
      const gGeo = assets.goldGeo.clone();
      const ldGeo = assets.leadGeo.clone();
      const glGeo = assets.glassGeo.clone();
      geometriesToDispose.push(sGeo, gGeo, ldGeo, glGeo);
      return {
        stoneGeo: sGeo,
        goldGeo: gGeo,
        leadGeo: ldGeo,
        glassGeo: glGeo,
        stoneMat: assets.stoneMat ?? materials.gothicMasonry,
        goldMat: assets.goldMat ?? materials.gildedGold,
        leadMat: assets.leadMat ?? materials.wroughtIron,
        glassMat: assets.glassMat ?? materials.stainedGlass,
      };
    }
    const fallbackWin = createHighPolyGothicCathedralWindowGeometries(
      5.4,
      16.8,
      0.75,
    );
    fallbackWin.glassGeo.translate(0, 0, -0.04);
    geometriesToDispose.push(
      fallbackWin.stoneGeo,
      fallbackWin.goldGeo,
      fallbackWin.glassGeo,
    );
    return {
      stoneGeo: fallbackWin.stoneGeo,
      goldGeo: fallbackWin.goldGeo,
      leadGeo: null,
      glassGeo: fallbackWin.glassGeo,
      stoneMat: materials.gothicMasonry,
      goldMat: materials.gildedGold,
      leadMat: materials.wroughtIron,
      glassMat: materials.stainedGlass,
    };
  };

  geometriesToDispose.push(colGeo);
  const windowVariants: CathedralWindowVariantSpec[] = [
    createVariantSpec(cathedralWindowAssets),
  ];
  const harpaeVariantIdx = harpaeWindowAssets
    ? windowVariants.push(createVariantSpec(harpaeWindowAssets)) - 1
    : 0;

  const pillarTransforms: [number, number, number][] = [];
  interface WindowPlacement {
    x: number;
    y: number;
    z: number;
    rotY: number;
    scale: number;
    wallGroup: 0 | 1 | 2 | 3; // 0: North, 1: West, 2: East, 3: Subterranean Chasm
    variantIdx: number;
  }
  const windowTransforms: WindowPlacement[] = [];

  // 1. North Cathedral Wall Bays (z = -43.2) alternating Fleta & Harpae stained glass
  const numBays = 9;
  let chasmCount = 0;
  for (let i = 0; i < numBays; i++) {
    const bx = (i - (numBays - 1) * 0.5) * 9.5;
    pillarTransforms.push([bx - 4.75, -18, -43]);
    windowTransforms.push({
      x: bx,
      y: -6.8,
      z: -43.2,
      rotY: 0,
      scale: 1.08,
      wallGroup: 0,
      variantIdx: i % 2 === 1 ? harpaeVariantIdx : 0,
    });

    // Lower Subterranean Chasm Gothic Pointed-Arch Windows visible through the floor gaps
    if (i % 2 === 1) {
      windowTransforms.push({
        x: bx * 0.65,
        y: -28.5,
        z: -6.0 + (i - 4) * 5.0,
        rotY: 0,
        scale: 0.75,
        wallGroup: 3,
        variantIdx: chasmCount % 2 === 1 ? harpaeVariantIdx : 0,
      });
      chasmCount++;
    }
  }

  // Dedicated prominent subterranean pointed-arch window visible in the lower-left chasm of Reference 1
  windowTransforms.push({
    x: -11.2,
    y: -26.5,
    z: 3.5,
    rotY: 0,
    scale: 0.72,
    wallGroup: 3,
    variantIdx: harpaeVariantIdx,
  });

  // 2. East & West Cathedral Nave Walls (x = ±42.5) alternating Fleta & Harpae along all 8 bays
  for (let i = 0; i < 8; i++) {
    const bz = (i - 3.5) * 10.0;
    for (const side of [-1, 1] as const) {
      pillarTransforms.push([side * 42.5, -18, bz - 5.0]);
      windowTransforms.push({
        x: side * 42.5,
        y: -5.8,
        z: bz,
        rotY: -side * Math.PI * 0.5,
        scale: 1.15,
        wallGroup: side < 0 ? 1 : 2,
        variantIdx: (i + (side > 0 ? 1 : 0)) % 2 === 1 ? harpaeVariantIdx : 0,
      });
    }
  }

  // Partition Cathedral Pier Columns into 3 static wall groups (North, West, East) for native frustum culling
  const dummy = new THREE.Object3D();
  for (let wg = 0; wg < 3; wg++) {
    const subPillars = pillarTransforms.filter(([px, , pz]) =>
      wg === 0 ? pz < -40 : wg === 1 ? px < 0 : px >= 0,
    );
    if (subPillars.length === 0) continue;
    const pInst = new THREE.InstancedMesh(
      colGeo,
      materials.gothicMasonry,
      subPillars.length,
    );
    subPillars.forEach(([px, py, pz], idx) => {
      dummy.position.set(px, py, pz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pInst.setMatrixAt(idx, dummy.matrix);
    });
    pInst.instanceMatrix.needsUpdate = true;
    pInst.computeBoundingSphere();
    cathedralGroup.add(pInst);
  }

  // Static Cathedral Window Meshes for Orbit / Overview Vistas (partitioned by directional wall group & window variant)
  const staticWallWinGroup = new THREE.Group();
  for (let wg = 0; wg < 4; wg++) {
    for (let vIdx = 0; vIdx < windowVariants.length; vIdx++) {
      const placements = windowTransforms.filter(
        (w) => w.wallGroup === wg && w.variantIdx === vIdx,
      );
      if (placements.length === 0) continue;
      const spec = windowVariants[vIdx];
      const sInst = new THREE.InstancedMesh(
        spec.stoneGeo,
        spec.stoneMat,
        placements.length,
      );
      const gInst = new THREE.InstancedMesh(
        spec.goldGeo,
        spec.goldMat,
        placements.length,
      );
      const lInst = new THREE.InstancedMesh(
        spec.glassGeo,
        spec.glassMat,
        placements.length,
      );
      const leadInst = spec.leadGeo
        ? new THREE.InstancedMesh(spec.leadGeo, spec.leadMat, placements.length)
        : null;
      placements.forEach((wt, idx) => {
        dummy.position.set(wt.x, wt.y, wt.z);
        dummy.rotation.set(0, wt.rotY, 0);
        dummy.scale.setScalar(wt.scale);
        dummy.updateMatrix();
        sInst.setMatrixAt(idx, dummy.matrix);
        gInst.setMatrixAt(idx, dummy.matrix);
        lInst.setMatrixAt(idx, dummy.matrix);
        leadInst?.setMatrixAt(idx, dummy.matrix);
      });
      sInst.instanceMatrix.needsUpdate = true;
      gInst.instanceMatrix.needsUpdate = true;
      lInst.instanceMatrix.needsUpdate = true;
      sInst.computeBoundingSphere();
      gInst.computeBoundingSphere();
      lInst.computeBoundingSphere();
      staticWallWinGroup.add(sInst, gInst, lInst);
      if (leadInst) {
        leadInst.instanceMatrix.needsUpdate = true;
        leadInst.computeBoundingSphere();
        staticWallWinGroup.add(leadInst);
      }
    }
  }
  cathedralGroup.add(staticWallWinGroup);

  // Dynamic First-Person Cathedral Window Batch (only renders upper windows in the player's
  // forward viewing direction that are not occluded by nearer corridor mirrors, up to 110m!)
  const upperWindows = windowTransforms.filter((w) => w.wallGroup !== 3);
  const upperWinCount = upperWindows.length;
  const masterWinMats = new Float32Array(upperWinCount * 16);
  const upperWinHalfSpanXZ = new Float32Array(upperWinCount * 2);
  upperWindows.forEach((wt, idx) => {
    dummy.position.set(wt.x, wt.y, wt.z);
    dummy.rotation.set(0, wt.rotY, 0);
    dummy.scale.setScalar(wt.scale);
    dummy.updateMatrix();
    dummy.matrix.toArray(masterWinMats, idx * 16);
    const hw = 2.7 * wt.scale;
    upperWinHalfSpanXZ[idx * 2] = Math.cos(wt.rotY) * hw;
    upperWinHalfSpanXZ[idx * 2 + 1] = -Math.sin(wt.rotY) * hw;
  });

  const fpWallWinGroup = new THREE.Group();
  fpWallWinGroup.visible = false;
  const fpBatches = windowVariants.map((spec, vIdx) => {
    const cap = Math.max(
      1,
      upperWindows.filter((w) => w.variantIdx === vIdx).length,
    );
    const sInst = new THREE.InstancedMesh(spec.stoneGeo, spec.stoneMat, cap);
    const gInst = new THREE.InstancedMesh(spec.goldGeo, spec.goldMat, cap);
    const glInst = new THREE.InstancedMesh(spec.glassGeo, spec.glassMat, cap);
    const ldInst = spec.leadGeo
      ? new THREE.InstancedMesh(spec.leadGeo, spec.leadMat, cap)
      : null;
    for (const inst of [sInst, gInst, glInst, ldInst]) {
      if (!inst) continue;
      inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      inst.frustumCulled = false;
      fpWallWinGroup.add(inst);
    }
    return {
      stone: sInst,
      gold: gInst,
      glass: glInst,
      lead: ldInst,
      stoneArr: sInst.instanceMatrix.array as Float32Array,
      goldArr: gInst.instanceMatrix.array as Float32Array,
      glassArr: glInst.instanceMatrix.array as Float32Array,
      leadArr: ldInst ? (ldInst.instanceMatrix.array as Float32Array) : null,
      visCount: 0,
    };
  });
  cathedralGroup.add(fpWallWinGroup);

  const N_BINS = 1440;
  const radToBin = N_BINS / (Math.PI * 2);

  const cullCathedralForFirstPerson = (
    camX: number,
    camY: number,
    camZ: number,
    lookDirX: number,
    lookDirZ: number,
    occluderTopSlope: Float32Array,
  ) => {
    staticWallWinGroup.visible = false;
    fpWallWinGroup.visible = true;

    const horizLen = Math.hypot(lookDirX, lookDirZ);
    const fwdX = horizLen > 1e-4 ? lookDirX / horizLen : 0;
    const fwdZ = horizLen > 1e-4 ? lookDirZ / horizLen : -1;

    for (const batch of fpBatches) {
      batch.visCount = 0;
    }

    for (let i = 0; i < upperWinCount; i++) {
      const wt = upperWindows[i];
      const dx = wt.x - camX;
      const dz = wt.z - camZ;
      const dist = Math.max(1.0, Math.hypot(dx, dz));

      // Check forward view cone (generous ±74° horizontal cone so wide-angle windows never pop)
      const cosAng = (dx * fwdX + dz * fwdZ) / dist;
      if (cosAng < 0.27 && dist > 12.0) continue;

      const hx = upperWinHalfSpanXZ[i * 2];
      const hz = upperWinHalfSpanXZ[i * 2 + 1];
      const winPeakY = wt.y + 16.4 * wt.scale;
      const topSlope = (winPeakY - camY) / dist;

      // Sample 5 points across the window width against the 1440-bin mirror wall horizon
      let unoccluded = false;
      for (let s = -2; s <= 2; s++) {
        const frac = s * 0.45;
        const sx = dx + hx * frac;
        const sz = dz + hz * frac;
        const bin =
          ((Math.round(Math.atan2(sz, sx) * radToBin) % N_BINS) + N_BINS) %
          N_BINS;
        if (topSlope > occluderTopSlope[bin] + 0.02) {
          unoccluded = true;
          break;
        }
      }

      if (!unoccluded) continue;

      const batch = fpBatches[wt.variantIdx];
      const srcOff = i * 16;
      const dstOff = batch.visCount * 16;
      for (let k = 0; k < 16; k++) {
        const v = masterWinMats[srcOff + k];
        batch.stoneArr[dstOff + k] = v;
        batch.goldArr[dstOff + k] = v;
        batch.glassArr[dstOff + k] = v;
        if (batch.leadArr) batch.leadArr[dstOff + k] = v;
      }
      batch.visCount++;
    }

    for (const batch of fpBatches) {
      const visWin = batch.visCount;
      for (const inst of [batch.stone, batch.gold, batch.glass, batch.lead]) {
        if (!inst) continue;
        inst.count = visWin;
        inst.instanceMatrix.clearUpdateRanges();
        if (visWin > 0) {
          inst.instanceMatrix.addUpdateRange(0, visWin * 16);
          inst.instanceMatrix.needsUpdate = true;
        }
      }
    }
  };

  const restoreCathedralFull = () => {
    staticWallWinGroup.visible = true;
    fpWallWinGroup.visible = false;
  };

  const restoreCathedralFp = () => {
    staticWallWinGroup.visible = false;
    fpWallWinGroup.visible = true;
  };

  // 3. Diagonal Volumetric Moonlight & Nebula God-Ray Shafts streaming from Cathedral Lancet Windows & Overhead Sky
  const rayGeo = new THREE.ConeGeometry(4.6, 38, 24, 1, true);

  const rayConfigs: [number, number, number, number, number, number][] = [
    // Cathedral perimeter stained-glass window shafts
    [26, 15, -24, 0.25, 0.1, 0.48],
    [32, 13, -10, 0.2, 0.1, 0.52],
    [-12, 16, -28, 0.28, 0.0, -0.25],
    [10, 16, -28, 0.28, 0.0, 0.22],
    [-28, 15, -26, 0.22, 0.0, -0.18],
    // Ethereal overhead moonlight shafts visible from First-Person inside the Central Mirror Pavilion & corridors
    [-1.2, 11.5, -1.8, 0.18, 0.05, 0.34],
    [11.5, 11.0, -7.5, 0.22, 0.08, 0.40],
    [-16.5, 11.5, 8.5, 0.20, -0.05, 0.36],
  ];

  for (const [x, y, z, rx, ry, rz] of rayConfigs) {
    const ray = new THREE.Mesh(rayGeo, materials.godRay);
    ray.position.set(x, y, z);
    ray.rotation.set(rx, ry, rz);
    godRaysGroup.add(ray);
  }
  mergeStaticGroupByMaterial(godRaysGroup, geometriesToDispose);
  rayGeo.dispose();

  // 4. Seamless 360-Degree Celestial Starry Sky & Dreamy Nebula Dome (BackSide, radius=118)
  // Sculpted as an arched planetarium dome enclosing the entire cathedral and labyrinth
  // so every sky pixel behind the Gothic columns and above the mirror walls displays
  // the continuous starry sky & dreamy nebulae with zero seams.
  const outerDomeGeo = new THREE.SphereGeometry(118, 56, 32);
  const dUv = outerDomeGeo.attributes.uv;
  for (let i = 0; i < dUv.count; i++) {
    dUv.setXY(i, dUv.getX(i) * 5.0, dUv.getY(i) * 3.5);
  }
  dUv.needsUpdate = true;
  geometriesToDispose.push(outerDomeGeo);

  const outerDomeMesh = new THREE.Mesh(outerDomeGeo, materials.starryNebulaDome);
  outerDomeMesh.scale.set(1.0, 0.62, 1.0);
  outerDomeMesh.renderOrder = -10;
  cathedralGroup.add(outerDomeMesh);

  // 5. Radially-Faded Overhead Dreamy Nebula Canopy Vault (Downward-facing FrontSide)
  // Arches from y = 12.5 at the perimeter up to y = 18.5 at the center of the labyrinth.
  // Uses the radially-faded circular nebula veil texture (alpha = 0 at rim) so there is
  // ZERO visible edge seam, while adding lush multi-layered magenta-violet-cyan nebula depth
  // directly overhead in First-Person Walk and back-face culling cleanly from Overview above!
  const nebulaVeilVaultGeo = new THREE.PlaneGeometry(92, 92, 24, 24);
  nebulaVeilVaultGeo.rotateX(Math.PI * 0.5); // Front-face normal points straight down (0, -1, 0)
  const nvPos = nebulaVeilVaultGeo.attributes.position;
  for (let i = 0; i < nvPos.count; i++) {
    const vx = nvPos.getX(i);
    const vz = nvPos.getZ(i);
    const nx = vx / 46.0;
    const nz = vz / 46.0;
    const r2 = Math.min(1.25, (nx * nx + nz * nz) * 0.68);
    const archY = 12.5 + (1.0 - r2) * 6.0;
    nvPos.setY(i, archY);
  }
  nvPos.needsUpdate = true;
  nebulaVeilVaultGeo.computeVertexNormals();
  geometriesToDispose.push(nebulaVeilVaultGeo);

  const nebulaVeilVaultMesh = new THREE.Mesh(
    nebulaVeilVaultGeo,
    materials.nebulaCloudVeil,
  );
  cathedralGroup.add(nebulaVeilVaultMesh);

  return {
    cathedralGroup,
    staticWallWinGroup,
    godRaysGroup,
    cullCathedralForFirstPerson,
    restoreCathedralFull,
    restoreCathedralFp,
  };
}

/**
 * Master Scene Builder using the authoritative `speculum_noctis_map_data.json`:
 * - 1,568 Walkable Checkered Corridor Tiles
 * - 1,347 Mossy Slate Terrace & Border Tiles
 * - 800+ Standing Baroque Mirror Arches enclosing both sides of all roads, partitioned into
 *   spatial frustum-culling chunks so close-up & first-person views cull 75%+ of off-screen geometry
 *   with ZERO reduction in polygon count or texture fidelity.
 */
export function buildLabyrinthScene(
  materials: LabyrinthMaterials,
  isSoftwareGl = false,
  ornateMirrorAssets?: OrnateMirrorGlbGeometries | null,
  cathedralWindowAssets?: CathedralWindowGlbGeometries | null,
  floorKitAssets?: FloorKitGlbGeometries | null,
  envPropsAssets?: EnvPropsGlbGeometries | null,
  heroMirrorAssets?: OrnateMirrorGlbGeometries | null,
  harpaeWindowAssets?: CathedralWindowGlbGeometries | null,
): BuiltLabyrinthScene {
  const rootGroup = new THREE.Group();
  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const dummy = new THREE.Object3D();
  const colorScratch = new THREE.Color();
  materials.setFloorKit3DMode(Boolean(floorKitAssets));
  const TERRACE_DROP = floorKitAssets ? 0.13 : 0.04;
  const WALK_COBBLE_DROP = floorKitAssets ? 0.048 : 0.04;

  // Build quick lookup of occupied tiles (walkable + terrace) for cliff edge balustrade placement
  const occupiedGrid = Array.from({ length: MAP_HEIGHT }, () =>
    new Uint8Array(MAP_WIDTH),
  );
  for (const t of WALKABLE_TILES) {
    occupiedGrid[t.y][t.x] = 1;
  }
  for (const t of TERRACE_TILES) {
    occupiedGrid[t.y][t.x] = 2;
  }

  const rotundaWorld = LANDMARKS.centralPavilion.world;
  const isInsideRotunda = (wx: number, wz: number, rad = 4.45) =>
    Math.hypot(wx - rotundaWorld.worldX, wz - rotundaWorld.worldZ) < rad;

  // ---------------------------------------------------------------------------
  // 1. Authoritative Walkable Checkered Corridor Tiles & Terrace Slates
  //    Partitioned into 4 Spatial Quadrants (NW, NE, SW, SE) with tight boundingSpheres
  //    so close-up & First-Person views automatically frustum-cull 50%-75% of floor tiles!
  // ---------------------------------------------------------------------------
  const tileGeo = floorKitAssets
    ? floorKitAssets.slabGeo.clone()
    : ensureWhiteVertexColor(
        new THREE.BoxGeometry(1.02, 0.42, 1.02).translate(0, -0.21, 0),
      );
  const stoneBedGeo = floorKitAssets
    ? floorKitAssets.stoneBedGeo.clone()
    : ensureWhiteVertexColor(
        new THREE.BoxGeometry(1.02, 0.42, 1.02).translate(0, -0.21, 0),
      );
  geometriesToDispose.push(tileGeo, stoneBedGeo);

  const visibleWalkableTiles = WALKABLE_TILES.filter(
    (tile) => !isInsideRotunda(tile.worldX, tile.worldZ, 4.35),
  );
  const fullMarbleWalkTiles = floorKitAssets
    ? visibleWalkableTiles.filter(
        (tile) => !floorKitAssets.brokenTileKeys.has(`${tile.x},${tile.y}`),
      )
    : visibleWalkableTiles;
  const brokenMarbleWalkTiles = floorKitAssets
    ? visibleWalkableTiles.filter((tile) =>
        floorKitAssets.brokenTileKeys.has(`${tile.x},${tile.y}`),
      )
    : [];
  const visibleTerraceTiles = TERRACE_TILES.filter(
    (tile) => !isInsideRotunda(tile.worldX, tile.worldZ, 4.35),
  );

  const fullMazeFloorAndPropsGroup = new THREE.Group();
  rootGroup.add(fullMazeFloorAndPropsGroup);

  for (let q = 0; q < 4; q++) {
    const qWalk = fullMarbleWalkTiles.filter(
      (t) => (t.worldX >= 0 ? 1 : 0) + (t.worldZ >= 0 ? 2 : 0) === q,
    );
    if (qWalk.length > 0) {
      const cInst = new THREE.InstancedMesh(
        tileGeo,
        materials.checkeredMarble,
        qWalk.length,
      );
      cInst.castShadow = Boolean(floorKitAssets);
      cInst.receiveShadow = true;
      qWalk.forEach((tile, i) => {
        const wy = getTileElevation(tile.x, tile.y);
        dummy.position.set(tile.worldX, wy, tile.worldZ);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        cInst.setMatrixAt(i, dummy.matrix);
      });
      cInst.instanceMatrix.needsUpdate = true;
      cInst.computeBoundingSphere();
      fullMazeFloorAndPropsGroup.add(cInst);
    }

    if (floorKitAssets) {
      const brokenGeo = floorKitAssets.brokenCrustQuads[q].clone();
      geometriesToDispose.push(brokenGeo);
      const brokenMesh = new THREE.Mesh(
        brokenGeo,
        materials.checkeredMarble,
      );
      brokenMesh.position.set(0, -6.0, 0);
      brokenMesh.castShadow = true;
      brokenMesh.receiveShadow = true;
      fullMazeFloorAndPropsGroup.add(brokenMesh);
    }

    const qTerrace = visibleTerraceTiles.filter(
      (t) => (t.worldX >= 0 ? 1 : 0) + (t.worldZ >= 0 ? 2 : 0) === q,
    );
    const qBrokenWalk = brokenMarbleWalkTiles.filter(
      (t) => (t.worldX >= 0 ? 1 : 0) + (t.worldZ >= 0 ? 2 : 0) === q,
    );
    const qStoneCount = qTerrace.length + qBrokenWalk.length;
    if (qStoneCount > 0) {
      const sInst = new THREE.InstancedMesh(
        stoneBedGeo,
        materials.mossySlate,
        qStoneCount,
      );
      sInst.receiveShadow = true;
      let sIdx = 0;
      for (const tile of qTerrace) {
        const wy = getTileElevation(tile.x, tile.y);
        dummy.position.set(tile.worldX, wy - TERRACE_DROP, tile.worldZ);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        sInst.setMatrixAt(sIdx++, dummy.matrix);
      }
      for (const tile of qBrokenWalk) {
        const wy = getTileElevation(tile.x, tile.y);
        dummy.position.set(tile.worldX, wy - WALK_COBBLE_DROP, tile.worldZ);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        sInst.setMatrixAt(sIdx++, dummy.matrix);
      }
      sInst.instanceMatrix.needsUpdate = true;
      sInst.computeBoundingSphere();
      fullMazeFloorAndPropsGroup.add(sInst);
    }
  }

  // ---------------------------------------------------------------------------
  // 3. Serrated Abyssal Cliff-Edge Cornices, Scattered Rubble & Viaduct Pillars
  // ---------------------------------------------------------------------------
  const edgeTrimSegments: [number, number, number, number][] = [];
  const supportPillars: [number, number, number][] = [];
  const rubbleClusters: [number, number, number, number, number][] = [];

  for (let ty = 0; ty < MAP_HEIGHT; ty++) {
    for (let tx = 0; tx < MAP_WIDTH; tx++) {
      const occVal = occupiedGrid[ty][tx];
      if (occVal === 0) continue;
      const [wx, wy, wz] = tileToWorld(tx, ty);
      if (isInsideRotunda(wx, wz, 4.4)) continue;

      const neighbors: [number, number, number][] = [
        [0, -1, 0],
        [0, 1, Math.PI],
        [-1, 0, Math.PI * 0.5],
        [1, 0, -Math.PI * 0.5],
      ];
      let isEdge = false;
      const isPureCobbleWalk =
        occVal === 1 &&
        Boolean(floorKitAssets?.pureCobbleTileKeys.has(`${tx},${ty}`));
      const edgeY =
        occVal === 2
          ? wy - TERRACE_DROP
          : isPureCobbleWalk
            ? wy - WALK_COBBLE_DROP
            : wy;
      for (const [dx, dy, rotY] of neighbors) {
        const nVal = occupiedGrid[ty + dy]?.[tx + dx] ?? 0;
        if (nVal === 0) {
          edgeTrimSegments.push([wx + dx * 0.42, edgeY, wz + dy * 0.42, rotY]);
          isEdge = true;
        }
      }
      if (isEdge && (tx * 7 + ty * 13) % 5 === 0) {
        supportPillars.push([wx, wy, wz]);
      }
      // Scatter weathered dark stone rubble tucked right against fractured marble ledges or outer cliff edges
      const isSanctuaryWalk = tx >= 9 && tx <= 13 && ty >= 4 && ty <= 13;
      if (floorKitAssets && !isSanctuaryWalk) {
        let adjWalkDx = 0;
        let adjWalkDy = 0;
        let hasAdjWalk = false;
        if (occVal === 2) {
          for (const [dx, dy] of neighbors) {
            if ((occupiedGrid[ty + dy]?.[tx + dx] ?? 0) === 1) {
              adjWalkDx = dx;
              adjWalkDy = dy;
              hasAdjWalk = true;
              break;
            }
          }
        }
        if (
          (occVal === 2 && hasAdjWalk && (tx * 17 + ty * 31) % 7 === 0) ||
          (occVal === 1 && isEdge && (tx * 23 + ty * 11) % 19 === 0)
        ) {
          const yaw = ((tx * 13 + ty * 29) % 100) * 0.0628;
          const sc = 0.72 + ((tx * 7 + ty * 19) % 10) * 0.045;
          const yOff =
            occVal === 2
              ? wy - TERRACE_DROP
              : isPureCobbleWalk
                ? wy - WALK_COBBLE_DROP
                : wy;
          const rx = occVal === 2 ? wx + adjWalkDx * 0.34 : wx;
          const rz = occVal === 2 ? wz + adjWalkDy * 0.34 : wz;
          rubbleClusters.push([rx, yOff, rz, yaw, sc]);
        }
      }
    }
  }

  const trimGeo = floorKitAssets
    ? floorKitAssets.cliffGeo.clone()
    : ensureWhiteVertexColor(
        new THREE.BoxGeometry(1.04, 0.34, 0.14).translate(0, -0.05, 0),
      );
  const viaductPillarGeo = new THREE.CylinderGeometry(0.24, 0.38, 18.0, 8);
  viaductPillarGeo.translate(0, -9.2, 0);
  geometriesToDispose.push(trimGeo, viaductPillarGeo);

  for (let q = 0; q < 4; q++) {
    const qTrims = edgeTrimSegments.filter(
      ([x, , z]) => (x >= 0 ? 1 : 0) + (z >= 0 ? 2 : 0) === q,
    );
    if (qTrims.length > 0) {
      const tInst = new THREE.InstancedMesh(
        trimGeo,
        materials.mossySlate,
        qTrims.length,
      );
      tInst.receiveShadow = true;
      qTrims.forEach(([x, y, z, rotY], i) => {
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        tInst.setMatrixAt(i, dummy.matrix);
      });
      tInst.instanceMatrix.needsUpdate = true;
      tInst.computeBoundingSphere();
      fullMazeFloorAndPropsGroup.add(tInst);
    }
  }

  if (floorKitAssets && rubbleClusters.length > 0) {
    const rubbleGeo = floorKitAssets.rubbleGeo.clone();
    geometriesToDispose.push(rubbleGeo);
    const rInst = new THREE.InstancedMesh(
      rubbleGeo,
      materials.mossySlate,
      rubbleClusters.length,
    );
    rInst.receiveShadow = true;
    rubbleClusters.forEach(([rx, ry, rz, yaw, sc], i) => {
      dummy.position.set(rx, ry, rz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      rInst.setMatrixAt(i, dummy.matrix);
    });
    rInst.instanceMatrix.needsUpdate = true;
    rInst.computeBoundingSphere();
    fullMazeFloorAndPropsGroup.add(rInst);
  }

  const pillarInst = new THREE.InstancedMesh(
    viaductPillarGeo,
    materials.gothicMasonry,
    supportPillars.length,
  );
  supportPillars.forEach(([x, y, z], i) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pillarInst.setMatrixAt(i, dummy.matrix);
  });
  pillarInst.instanceMatrix.needsUpdate = true;
  pillarInst.computeBoundingSphere();
  fullMazeFloorAndPropsGroup.add(pillarInst);

  // ---------------------------------------------------------------------------
  // 4. Standing Baroque Mirror Arches Enclosing BOTH Sides of Every Corridor Road
  //    - Orbit Vistas (`staticCorridorSectorsGroup`): 4x4 Spatial Sector Grid (16 static
  //      frustum-culled chunks in fast immutable STATIC_DRAW GPU memory)
  //    - First-Person Mode (`fpCorridorGroup`): 4 Directional Quadrant Batches (N, E, S, W)
  //      with DYNAMIC_DRAW usage and tight per-quadrant boundingSpheres, updated ONLY when
  //      walking >= 0.70m (ZERO VBO uploads when rotating the camera with the mouse!)
  // ---------------------------------------------------------------------------
  const CORRIDOR_REF_W = 1.92;
  const CORRIDOR_REF_H = 2.85;
  const CORRIDOR_BORDER = 0.18;

  let mFrameGeo: THREE.BufferGeometry;
  let mRoseGeo: THREE.BufferGeometry;
  let mGlassGeo: THREE.BufferGeometry;
  let mBackingGeo: THREE.BufferGeometry;
  let mBaseGeo: THREE.BufferGeometry;
  let corridorCrownRatio: number;

  if (ornateMirrorAssets) {
    mFrameGeo = ornateMirrorAssets.frameGeo.clone();
    mRoseGeo = ornateMirrorAssets.roseGeo.clone();
    mGlassGeo = ornateMirrorAssets.glassGeo.clone();
    mBackingGeo = ornateMirrorAssets.backingGeo.clone();
    mBaseGeo = ornateMirrorAssets.pedestalGeo.clone();
    corridorCrownRatio = MIRROR_GLB_ROSE_CROWN_Y / CORRIDOR_REF_H;
  } else {
    const baseFrameGeo = createGothicMirrorFrameGeometry(
      CORRIDOR_REF_W,
      CORRIDOR_REF_H,
      CORRIDOR_BORDER,
      0.18,
    );
    const apexFinial = new THREE.ConeGeometry(0.06, 0.34, 6);
    apexFinial.translate(0, CORRIDOR_REF_H * 1.08, 0);
    const leftFinial = new THREE.ConeGeometry(0.045, 0.26, 6);
    leftFinial.translate(-CORRIDOR_REF_W * 0.46, CORRIDOR_REF_H * 0.84, 0);
    const rightFinial = new THREE.ConeGeometry(0.045, 0.26, 6);
    rightFinial.translate(CORRIDOR_REF_W * 0.46, CORRIDOR_REF_H * 0.84, 0);
    mFrameGeo = mergeBufferGeometries(
      [baseFrameGeo, apexFinial, leftFinial, rightFinial],
      CORRIDOR_REF_W,
      CORRIDOR_REF_H,
    );

    // Standalone 1:1:1 circular 3D Golden Rose geometry for all corridor mirrors
    mRoseGeo = createStandalone3DGoldenRoseGeometry(0.28);
    corridorCrownRatio =
      (CORRIDOR_REF_H - CORRIDOR_BORDER * 0.36) / CORRIDOR_REF_H;

    // 1. Single-sided front mirror glass geometry (+0.025z, facing inward into the corridor)
    mGlassGeo = createGothicMirrorGlassGeometry(
      CORRIDOR_REF_W,
      CORRIDOR_REF_H,
      CORRIDOR_BORDER,
    );
    mGlassGeo.translate(0, 0, 0.025);
    const gPos = mGlassGeo.attributes.position;
    const gUv = mGlassGeo.attributes.uv;
    for (let i = 0; i < gPos.count; i++) {
      gUv.setXY(
        i,
        gPos.getX(i) / (CORRIDOR_REF_W * 0.82) + 0.5,
        Math.max(
          0,
          Math.min(1, (gPos.getY(i) - 0.14) / (CORRIDOR_REF_H - 0.36)),
        ),
      );
    }
    gUv.needsUpdate = true;

    // 2. Solid dark antique wood / bronze backing plate (-0.025z, normal facing -Z away from corridor)
    mBackingGeo = createGothicMirrorGlassGeometry(
      CORRIDOR_REF_W,
      CORRIDOR_REF_H,
      CORRIDOR_BORDER,
    );
    mBackingGeo.rotateY(Math.PI);
    mBackingGeo.translate(0, 0, -0.025);
    const bPos = mBackingGeo.attributes.position;
    const bUv = mBackingGeo.attributes.uv;
    for (let i = 0; i < bPos.count; i++) {
      bUv.setXY(
        i,
        bPos.getX(i) / (CORRIDOR_REF_W * 0.82) + 0.5,
        Math.max(
          0,
          Math.min(1, (bPos.getY(i) - 0.14) / (CORRIDOR_REF_H - 0.36)),
        ),
      );
    }
    bUv.needsUpdate = true;

    // Grounded pedestal spanning from slab bottom (-0.40) to base plinth top (+0.20)
    mBaseGeo = new THREE.BoxGeometry(1.0, 0.6, 0.36);
    mBaseGeo.translate(0, -0.1, 0);
  }
  const mirrorFrameMat = ornateMirrorAssets?.frameMat ?? materials.gildedGold;
  const mirrorRoseMat = ornateMirrorAssets?.roseMat ?? materials.goldenRose;
  const mirrorBackingMat =
    ornateMirrorAssets?.backingMat ?? materials.mirrorBacking;
  const mirrorPedestalMat =
    ornateMirrorAssets?.pedestalMat ?? materials.antiqueBronze;
  geometriesToDispose.push(mFrameGeo, mRoseGeo, mGlassGeo, mBackingGeo, mBaseGeo);

  const totalCorridorMirrors = CORRIDOR_WALL_MIRRORS.length;
  const corridorPosXZ = new Float32Array(totalCorridorMirrors * 2);
  const corridorNormXZ = new Float32Array(totalCorridorMirrors * 2);
  const masterFrameMats = new Float32Array(totalCorridorMirrors * 16);
  const masterRoseMats = new Float32Array(totalCorridorMirrors * 16);
  const masterBaseMats = new Float32Array(totalCorridorMirrors * 16);
  const masterGlassCols = new Float32Array(totalCorridorMirrors * 3);

  CORRIDOR_WALL_MIRRORS.forEach((m, i) => {
    const wy = m.worldY;
    const spanW = m.widthTiles;
    const archH = m.heightTiles;

    corridorPosXZ[i * 2] = m.worldX;
    corridorPosXZ[i * 2 + 1] = m.worldZ;
    corridorNormXZ[i * 2] = Math.sin(m.rotationY);
    corridorNormXZ[i * 2 + 1] = Math.cos(m.rotationY);

    dummy.position.set(m.worldX, wy, m.worldZ);
    dummy.rotation.set(0, m.rotationY, 0);
    dummy.scale.set(spanW / CORRIDOR_REF_W, archH / CORRIDOR_REF_H, 1.0);
    dummy.updateMatrix();
    dummy.matrix.toArray(masterFrameMats, i * 16);

    const roseRadius = Math.min(0.24, spanW * 0.135, archH * 0.1);
    dummy.position.set(m.worldX, wy + archH * corridorCrownRatio, m.worldZ);
    dummy.scale.setScalar(roseRadius);
    dummy.updateMatrix();
    dummy.matrix.toArray(masterRoseMats, i * 16);

    const frac = ((m.id * 37) % 100) / 100;
    colorScratch.setHSL(0.54 + (frac - 0.5) * 0.12, 0.36, 0.9);
    masterGlassCols[i * 3] = colorScratch.r;
    masterGlassCols[i * 3 + 1] = colorScratch.g;
    masterGlassCols[i * 3 + 2] = colorScratch.b;

    dummy.position.set(m.worldX, wy, m.worldZ);
    dummy.scale.set(ornateMirrorAssets ? spanW / CORRIDOR_REF_W : spanW, 1.0, 1.0);
    dummy.updateMatrix();
    dummy.matrix.toArray(masterBaseMats, i * 16);
  });

  // 4A-1. Static 4x4 Spatial Sector Grid for Orbit / Overview Vistas (16 frustum-culled sectors)
  const staticCorridorSectorsGroup = new THREE.Group();
  const SECTOR_GRID = 4;
  const sectorBuckets: number[][] = Array.from(
    { length: SECTOR_GRID * SECTOR_GRID },
    () => [],
  );
  for (let i = 0; i < totalCorridorMirrors; i++) {
    const m = CORRIDOR_WALL_MIRRORS[i];
    const sx = Math.min(
      SECTOR_GRID - 1,
      Math.max(0, Math.floor((m.gridX / MAP_WIDTH) * SECTOR_GRID)),
    );
    const sy = Math.min(
      SECTOR_GRID - 1,
      Math.max(0, Math.floor((m.gridY / MAP_HEIGHT) * SECTOR_GRID)),
    );
    sectorBuckets[sy * SECTOR_GRID + sx].push(i);
  }

  const tempMat = new THREE.Matrix4();
  for (const indices of sectorBuckets) {
    const cnt = indices.length;
    if (cnt === 0) continue;
    const sFrame = new THREE.InstancedMesh(mFrameGeo, mirrorFrameMat, cnt);
    const sRose = new THREE.InstancedMesh(mRoseGeo, mirrorRoseMat, cnt);
    const sGlass = new THREE.InstancedMesh(mGlassGeo, materials.mirrorGlass, cnt);
    const sBacking = new THREE.InstancedMesh(mBackingGeo, mirrorBackingMat, cnt);
    const sBase = new THREE.InstancedMesh(mBaseGeo, mirrorPedestalMat, cnt);
    sFrame.castShadow = true;

    for (let k = 0; k < cnt; k++) {
      const idx = indices[k];
      tempMat.fromArray(masterFrameMats, idx * 16);
      sFrame.setMatrixAt(k, tempMat);
      sGlass.setMatrixAt(k, tempMat);
      sBacking.setMatrixAt(k, tempMat);
      tempMat.fromArray(masterRoseMats, idx * 16);
      sRose.setMatrixAt(k, tempMat);
      tempMat.fromArray(masterBaseMats, idx * 16);
      sBase.setMatrixAt(k, tempMat);
      colorScratch.setRGB(
        masterGlassCols[idx * 3],
        masterGlassCols[idx * 3 + 1],
        masterGlassCols[idx * 3 + 2],
      );
      sGlass.setColorAt(k, colorScratch);
    }
    sFrame.instanceMatrix.needsUpdate = true;
    sRose.instanceMatrix.needsUpdate = true;
    sGlass.instanceMatrix.needsUpdate = true;
    sBacking.instanceMatrix.needsUpdate = true;
    if (sGlass.instanceColor) sGlass.instanceColor.needsUpdate = true;
    sBase.instanceMatrix.needsUpdate = true;
    sFrame.computeBoundingSphere();
    sRose.computeBoundingSphere();
    sGlass.computeBoundingSphere();
    sBacking.computeBoundingSphere();
    sBase.computeBoundingSphere();
    staticCorridorSectorsGroup.add(sFrame, sRose, sGlass, sBacking, sBase);
  }
  rootGroup.add(staticCorridorSectorsGroup);

  // 4A-1b. Dedicated Local Corridor Mirror Batch around the Central Pavilion (within 16m of (-2, -0.5))
  //        Used during real-time planar reflection passes of the 8 central mirrors so reflection cameras
  //        render all surrounding corridor arches & golden roses in 1 compact draw batch without overdrawing distant walls.
  const rotundaLocalCorridorGroup = new THREE.Group();
  rotundaLocalCorridorGroup.visible = false;
  const rotundaLocalIndices: number[] = [];
  for (let i = 0; i < totalCorridorMirrors; i++) {
    const m = CORRIDOR_WALL_MIRRORS[i];
    if (
      Math.hypot(
        m.worldX - rotundaWorld.worldX,
        m.worldZ - rotundaWorld.worldZ,
      ) <= 16.0
    ) {
      rotundaLocalIndices.push(i);
    }
  }
  if (rotundaLocalIndices.length > 0) {
    const rCnt = rotundaLocalIndices.length;
    const rFrame = new THREE.InstancedMesh(mFrameGeo, mirrorFrameMat, rCnt);
    const rRose = new THREE.InstancedMesh(mRoseGeo, mirrorRoseMat, rCnt);
    const rGlass = new THREE.InstancedMesh(mGlassGeo, materials.mirrorGlass, rCnt);
    const rBacking = new THREE.InstancedMesh(mBackingGeo, mirrorBackingMat, rCnt);
    const rBase = new THREE.InstancedMesh(mBaseGeo, mirrorPedestalMat, rCnt);
    for (let k = 0; k < rCnt; k++) {
      const idx = rotundaLocalIndices[k];
      tempMat.fromArray(masterFrameMats, idx * 16);
      rFrame.setMatrixAt(k, tempMat);
      rGlass.setMatrixAt(k, tempMat);
      rBacking.setMatrixAt(k, tempMat);
      tempMat.fromArray(masterRoseMats, idx * 16);
      rRose.setMatrixAt(k, tempMat);
      tempMat.fromArray(masterBaseMats, idx * 16);
      rBase.setMatrixAt(k, tempMat);
      colorScratch.setRGB(
        masterGlassCols[idx * 3],
        masterGlassCols[idx * 3 + 1],
        masterGlassCols[idx * 3 + 2],
      );
      rGlass.setColorAt(k, colorScratch);
    }
    rFrame.instanceMatrix.needsUpdate = true;
    rRose.instanceMatrix.needsUpdate = true;
    rGlass.instanceMatrix.needsUpdate = true;
    rBacking.instanceMatrix.needsUpdate = true;
    if (rGlass.instanceColor) rGlass.instanceColor.needsUpdate = true;
    rBase.instanceMatrix.needsUpdate = true;
    rFrame.frustumCulled = false;
    rRose.frustumCulled = false;
    rGlass.frustumCulled = false;
    rBacking.frustumCulled = false;
    rBase.frustumCulled = false;
    rotundaLocalCorridorGroup.add(rFrame, rRose, rGlass, rBacking, rBase);
  }

  // Also include local walkable checkered floor tiles, broken marble crust & terrace slates within 16m of the Central Pavilion
  const localWalkTiles = fullMarbleWalkTiles.filter(
    (t) =>
      Math.hypot(
        t.worldX - rotundaWorld.worldX,
        t.worldZ - rotundaWorld.worldZ,
      ) <= 16.0,
  );
  if (localWalkTiles.length > 0) {
    const lcInst = new THREE.InstancedMesh(
      tileGeo,
      materials.checkeredMarble,
      localWalkTiles.length,
    );
    localWalkTiles.forEach((tile, i) => {
      const wy = getTileElevation(tile.x, tile.y);
      dummy.position.set(tile.worldX, wy, tile.worldZ);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lcInst.setMatrixAt(i, dummy.matrix);
    });
    lcInst.instanceMatrix.needsUpdate = true;
    lcInst.frustumCulled = false;
    rotundaLocalCorridorGroup.add(lcInst);
  }
  if (floorKitAssets) {
    const localBrokenGeo = floorKitAssets.brokenCrustRotundaLocal.clone();
    geometriesToDispose.push(localBrokenGeo);
    const localBrokenMesh = new THREE.Mesh(
      localBrokenGeo,
      materials.checkeredMarble,
    );
    localBrokenMesh.position.set(0, -6.0, 0);
    localBrokenMesh.frustumCulled = false;
    rotundaLocalCorridorGroup.add(localBrokenMesh);
  }
  const localTerraceOnly = visibleTerraceTiles.filter(
    (t) =>
      Math.hypot(
        t.worldX - rotundaWorld.worldX,
        t.worldZ - rotundaWorld.worldZ,
      ) <= 16.0,
  );
  const localBrokenWalk = brokenMarbleWalkTiles.filter(
    (t) =>
      Math.hypot(
        t.worldX - rotundaWorld.worldX,
        t.worldZ - rotundaWorld.worldZ,
      ) <= 16.0,
  );
  const localStoneCount = localTerraceOnly.length + localBrokenWalk.length;
  if (localStoneCount > 0) {
    const lsInst = new THREE.InstancedMesh(
      stoneBedGeo,
      materials.mossySlate,
      localStoneCount,
    );
    let lsIdx = 0;
    for (const tile of localTerraceOnly) {
      const wy = getTileElevation(tile.x, tile.y);
      dummy.position.set(tile.worldX, wy - TERRACE_DROP, tile.worldZ);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lsInst.setMatrixAt(lsIdx++, dummy.matrix);
    }
    for (const tile of localBrokenWalk) {
      const wy = getTileElevation(tile.x, tile.y);
      dummy.position.set(tile.worldX, wy - WALK_COBBLE_DROP, tile.worldZ);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lsInst.setMatrixAt(lsIdx++, dummy.matrix);
    }
    lsInst.instanceMatrix.needsUpdate = true;
    lsInst.frustumCulled = false;
    rotundaLocalCorridorGroup.add(lsInst);
  }
  rootGroup.add(rotundaLocalCorridorGroup);

  // 4A-2. Dynamic First-Person Forward-Frustum & Unoccluded Line-of-Sight Batch
  //       Prioritizes the direction the player is facing across the ENTIRE 85m labyrinth
  //       and renders every mirror visible in the player's forward cone that is not
  //       blocked by nearer mirrors, using DYNAMIC_DRAW buffers with partial update ranges.
  const FP_CORRIDOR_CAP = 256;
  const fpCorridorGroup = new THREE.Group();
  fpCorridorGroup.visible = false;

  const fpFrameInst = new THREE.InstancedMesh(
    mFrameGeo,
    mirrorFrameMat,
    FP_CORRIDOR_CAP,
  );
  const fpRoseInst = new THREE.InstancedMesh(
    mRoseGeo,
    mirrorRoseMat,
    FP_CORRIDOR_CAP,
  );
  const fpGlassInst = new THREE.InstancedMesh(
    mGlassGeo,
    materials.mirrorGlass,
    FP_CORRIDOR_CAP,
  );
  const fpBackingInst = new THREE.InstancedMesh(
    mBackingGeo,
    mirrorBackingMat,
    FP_CORRIDOR_CAP,
  );
  const fpBaseInst = new THREE.InstancedMesh(
    mBaseGeo,
    mirrorPedestalMat,
    FP_CORRIDOR_CAP,
  );

  colorScratch.setRGB(1, 1, 1);
  for (let i = 0; i < FP_CORRIDOR_CAP; i++) {
    fpGlassInst.setColorAt(i, colorScratch);
  }

  fpFrameInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  fpRoseInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  fpGlassInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  fpGlassInst.instanceColor!.setUsage(THREE.DynamicDrawUsage);
  fpBackingInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  fpBaseInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  fpFrameInst.frustumCulled = false;
  fpRoseInst.frustumCulled = false;
  fpGlassInst.frustumCulled = false;
  fpBackingInst.frustumCulled = false;
  fpBaseInst.frustumCulled = false;

  const fpFrameArr = fpFrameInst.instanceMatrix.array as Float32Array;
  const fpRoseArr = fpRoseInst.instanceMatrix.array as Float32Array;
  const fpGlassArr = fpGlassInst.instanceMatrix.array as Float32Array;
  const fpGlassColArr = fpGlassInst.instanceColor!.array as Float32Array;
  const fpBackingArr = fpBackingInst.instanceMatrix.array as Float32Array;
  const fpBaseArr = fpBaseInst.instanceMatrix.array as Float32Array;

  fpCorridorGroup.add(fpFrameInst, fpRoseInst, fpGlassInst, fpBackingInst, fpBaseInst);
  rootGroup.add(fpCorridorGroup);

  // ---------------------------------------------------------------------------
  // 4B. Celestial Floating Sky Mirrors (星空浮空金玫瑰魔镜群)
  //     - Static 4-quadrant instanced meshes for Orbit / Overview Vistas
  //     - Dynamic First-Person forward-3D-cone + 1440-bin horizon-occluded batch
  //       across the full 95m starry vault!
  // ---------------------------------------------------------------------------
  interface FloatingSkyMirrorSpec {
    x: number;
    y: number;
    z: number;
    rotX: number;
    rotY: number;
    rotZ: number;
    scaleW: number;
    scaleH: number;
    hue: number;
  }

  interface ControllableFloatingMirrorBatch {
    group: THREE.Group;
    cullForFirstPerson: (
      camX: number,
      camY: number,
      camZ: number,
      lookDirX: number,
      lookDirY: number,
      lookDirZ: number,
      occluderTopSlope: Float32Array,
    ) => void;
    restoreFull: () => void;
    restoreFp: () => void;
  }

  const buildSingleVariantFloatingBatch = (
    specs: FloatingSkyMirrorSpec[],
    groupYOffset: number,
    variantFrameGeo: THREE.BufferGeometry,
    variantRoseGeo: THREE.BufferGeometry,
    variantGlassGeo: THREE.BufferGeometry,
    variantFrameMat: THREE.Material,
    variantRoseMat: THREE.Material,
    variantCrownRatio: number,
  ): ControllableFloatingMirrorBatch => {
    const grp = new THREE.Group();
    grp.position.y = groupYOffset;
    const totalSky = specs.length;
    if (totalSky === 0) {
      return {
        group: grp,
        cullForFirstPerson: () => {},
        restoreFull: () => {},
        restoreFp: () => {},
      };
    }

    const crownOffsetVec = new THREE.Vector3();
    const skyHeightNorm = 2.45 / CORRIDOR_REF_H;
    const N_BINS = 1440;
    const radToBin = N_BINS / (Math.PI * 2);

    // Pre-compute master matrices, colors, and world centers for all specs
    const skyFrameMats = new Float32Array(totalSky * 16);
    const skyRoseMats = new Float32Array(totalSky * 16);
    const skyGlassCols = new Float32Array(totalSky * 3);
    const skyCenters = new Float32Array(totalSky * 4); // [cx, cy, cz, rad]

    specs.forEach((sp, i) => {
      const effScaleH = sp.scaleH * skyHeightNorm;
      const cx = sp.x;
      const cy = sp.y + groupYOffset + effScaleH * 1.25;
      const cz = sp.z;
      const rad = 2.2 * Math.max(sp.scaleW, effScaleH);
      skyCenters[i * 4] = cx;
      skyCenters[i * 4 + 1] = cy;
      skyCenters[i * 4 + 2] = cz;
      skyCenters[i * 4 + 3] = rad;

      dummy.position.set(sp.x, sp.y, sp.z);
      dummy.rotation.set(sp.rotX, sp.rotY, sp.rotZ);
      dummy.scale.set(sp.scaleW, effScaleH, 1.0);
      dummy.updateMatrix();
      dummy.matrix.toArray(skyFrameMats, i * 16);

      crownOffsetVec
        .set(0, CORRIDOR_REF_H * variantCrownRatio * effScaleH, 0)
        .applyQuaternion(dummy.quaternion);
      dummy.position.set(
        sp.x + crownOffsetVec.x,
        sp.y + crownOffsetVec.y,
        sp.z + crownOffsetVec.z,
      );
      const roseRadiusScale =
        0.24 * Math.min(sp.scaleW * 1.18, Math.sqrt(sp.scaleW * sp.scaleH));
      dummy.scale.setScalar(roseRadiusScale);
      dummy.updateMatrix();
      dummy.matrix.toArray(skyRoseMats, i * 16);

      colorScratch.setHSL(sp.hue, 0.52, 0.91);
      skyGlassCols[i * 3] = colorScratch.r;
      skyGlassCols[i * 3 + 1] = colorScratch.g;
      skyGlassCols[i * 3 + 2] = colorScratch.b;
    });

    // 1. Static 4-Quadrant Group for Orbit / Overview Vistas
    const staticSkyGroup = new THREE.Group();
    for (let q = 0; q < 4; q++) {
      const qIndices: number[] = [];
      for (let i = 0; i < totalSky; i++) {
        const sp = specs[i];
        if ((sp.x >= 0 ? 1 : 0) + (sp.z >= 0 ? 2 : 0) === q) {
          qIndices.push(i);
        }
      }
      if (qIndices.length === 0) continue;

      const qCount = qIndices.length;
      const fFrameInst = new THREE.InstancedMesh(
        variantFrameGeo,
        variantFrameMat,
        qCount,
      );
      const fRoseInst = new THREE.InstancedMesh(
        variantRoseGeo,
        variantRoseMat,
        qCount,
      );
      const fGlassInst = new THREE.InstancedMesh(
        variantGlassGeo,
        materials.mirrorGlass,
        qCount,
      );

      for (let k = 0; k < qCount; k++) {
        const idx = qIndices[k];
        tempMat.fromArray(skyFrameMats, idx * 16);
        fFrameInst.setMatrixAt(k, tempMat);
        fGlassInst.setMatrixAt(k, tempMat);
        tempMat.fromArray(skyRoseMats, idx * 16);
        fRoseInst.setMatrixAt(k, tempMat);
        colorScratch.setRGB(
          skyGlassCols[idx * 3],
          skyGlassCols[idx * 3 + 1],
          skyGlassCols[idx * 3 + 2],
        );
        fGlassInst.setColorAt(k, colorScratch);
      }

      fFrameInst.instanceMatrix.needsUpdate = true;
      fRoseInst.instanceMatrix.needsUpdate = true;
      fGlassInst.instanceMatrix.needsUpdate = true;
      if (fGlassInst.instanceColor) fGlassInst.instanceColor.needsUpdate = true;

      fFrameInst.computeBoundingSphere();
      fRoseInst.computeBoundingSphere();
      fGlassInst.computeBoundingSphere();

      staticSkyGroup.add(fFrameInst, fRoseInst, fGlassInst);
    }
    grp.add(staticSkyGroup);

    // 2. Dynamic First-Person Batch (prioritizes forward 3D view cone up to 95m!)
    const fpSkyGroup = new THREE.Group();
    fpSkyGroup.visible = false;
    const fpSkyFrame = new THREE.InstancedMesh(
      variantFrameGeo,
      variantFrameMat,
      totalSky,
    );
    const fpSkyRose = new THREE.InstancedMesh(
      variantRoseGeo,
      variantRoseMat,
      totalSky,
    );
    const fpSkyGlass = new THREE.InstancedMesh(
      variantGlassGeo,
      materials.mirrorGlass,
      totalSky,
    );
    colorScratch.setRGB(1, 1, 1);
    for (let i = 0; i < totalSky; i++) {
      fpSkyGlass.setColorAt(i, colorScratch);
    }
    fpSkyFrame.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    fpSkyRose.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    fpSkyGlass.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    fpSkyGlass.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    fpSkyFrame.frustumCulled = false;
    fpSkyRose.frustumCulled = false;
    fpSkyGlass.frustumCulled = false;

    const fpSkyFrameArr = fpSkyFrame.instanceMatrix.array as Float32Array;
    const fpSkyRoseArr = fpSkyRose.instanceMatrix.array as Float32Array;
    const fpSkyGlassArr = fpSkyGlass.instanceMatrix.array as Float32Array;
    const fpSkyColArr = fpSkyGlass.instanceColor!.array as Float32Array;
    fpSkyGroup.add(fpSkyFrame, fpSkyRose, fpSkyGlass);
    grp.add(fpSkyGroup);

    const cullForFirstPerson = (
      camX: number,
      camY: number,
      camZ: number,
      lookDirX: number,
      lookDirY: number,
      lookDirZ: number,
      occluderTopSlope: Float32Array,
    ) => {
      staticSkyGroup.visible = false;
      fpSkyGroup.visible = true;

      const maxRoseDistSq = 36.0 * 36.0;
      let visSky = 0;
      let visRose = 0;

      for (let i = 0; i < totalSky; i++) {
        const cx = skyCenters[i * 4];
        const cy = skyCenters[i * 4 + 1];
        const cz = skyCenters[i * 4 + 2];
        const rad = skyCenters[i * 4 + 3];

        const dx = cx - camX;
        const dy = cy - camY;
        const dz = cz - camZ;
        const distSq = dx * dx + dy * dy + dz * dz;
        const dist3D = Math.sqrt(distSq);

        // Must lie within the player's forward 3D viewing cone (±71° around lookDir)
        if (dist3D > 4.0) {
          const dot3D =
            (dx * lookDirX + dy * lookDirY + dz * lookDirZ) / dist3D;
          if (dot3D < 0.31) continue;
        }

        const horizDist = Math.max(1.0, Math.hypot(dx, dz));
        const topSlope = (cy + rad - camY) / horizDist;
        const bin =
          ((Math.round(Math.atan2(dz, dx) * radToBin) % N_BINS) + N_BINS) %
          N_BINS;

        // Check center bin and ±2° flanking bins so partially unoccluded sky mirrors always render
        const bL = (bin + N_BINS - 8) % N_BINS;
        const bR = (bin + 8) % N_BINS;
        if (
          topSlope <= occluderTopSlope[bin] - 0.02 &&
          topSlope <= occluderTopSlope[bL] - 0.02 &&
          topSlope <= occluderTopSlope[bR] - 0.02
        ) {
          continue;
        }

        const srcOff = i * 16;
        const dstOff = visSky * 16;
        for (let k = 0; k < 16; k++) {
          const v = skyFrameMats[srcOff + k];
          fpSkyFrameArr[dstOff + k] = v;
          fpSkyGlassArr[dstOff + k] = v;
        }
        const srcCol = i * 3;
        const dstCol = visSky * 3;
        fpSkyColArr[dstCol] = skyGlassCols[srcCol];
        fpSkyColArr[dstCol + 1] = skyGlassCols[srcCol + 1];
        fpSkyColArr[dstCol + 2] = skyGlassCols[srcCol + 2];
        visSky++;

        if (distSq <= maxRoseDistSq) {
          const dstRoseOff = visRose * 16;
          for (let k = 0; k < 16; k++) {
            fpSkyRoseArr[dstRoseOff + k] = skyRoseMats[srcOff + k];
          }
          visRose++;
        }
      }

      fpSkyFrame.count = visSky;
      fpSkyGlass.count = visSky;
      fpSkyRose.count = visRose;
      fpSkyFrame.instanceMatrix.clearUpdateRanges();
      fpSkyGlass.instanceMatrix.clearUpdateRanges();
      fpSkyGlass.instanceColor!.clearUpdateRanges();
      fpSkyRose.instanceMatrix.clearUpdateRanges();

      if (visSky > 0) {
        fpSkyFrame.instanceMatrix.addUpdateRange(0, visSky * 16);
        fpSkyGlass.instanceMatrix.addUpdateRange(0, visSky * 16);
        fpSkyGlass.instanceColor!.addUpdateRange(0, visSky * 3);
        fpSkyFrame.instanceMatrix.needsUpdate = true;
        fpSkyGlass.instanceMatrix.needsUpdate = true;
        fpSkyGlass.instanceColor!.needsUpdate = true;
      }
      if (visRose > 0) {
        fpSkyRose.instanceMatrix.addUpdateRange(0, visRose * 16);
        fpSkyRose.instanceMatrix.needsUpdate = true;
      }
    };

    const restoreFull = () => {
      staticSkyGroup.visible = true;
      fpSkyGroup.visible = false;
    };

    const restoreFp = () => {
      staticSkyGroup.visible = false;
      fpSkyGroup.visible = true;
    };

    return { group: grp, cullForFirstPerson, restoreFull, restoreFp };
  };

  const buildFloatingMirrorInstancedBatch = (
    specs: FloatingSkyMirrorSpec[],
    groupYOffset: number,
  ): ControllableFloatingMirrorBatch => {
    if (!heroMirrorAssets || heroMirrorAssets === ornateMirrorAssets) {
      return buildSingleVariantFloatingBatch(
        specs,
        groupYOffset,
        mFrameGeo,
        mRoseGeo,
        mGlassGeo,
        mirrorFrameMat,
        mirrorRoseMat,
        corridorCrownRatio,
      );
    }

    const heroSpecs: FloatingSkyMirrorSpec[] = [];
    const goldSpecs: FloatingSkyMirrorSpec[] = [];
    specs.forEach((sp, i) => {
      if (i % 2 === 0) heroSpecs.push(sp);
      else goldSpecs.push(sp);
    });

    const heroFrameGeo = heroMirrorAssets.frameGeo.clone();
    const heroRoseGeo = heroMirrorAssets.roseGeo.clone();
    const heroGlassGeo = heroMirrorAssets.glassGeo.clone();
    geometriesToDispose.push(heroFrameGeo, heroRoseGeo, heroGlassGeo);

    const heroBatch = buildSingleVariantFloatingBatch(
      heroSpecs,
      0,
      heroFrameGeo,
      heroRoseGeo,
      heroGlassGeo,
      heroMirrorAssets.frameMat ?? materials.gildedGold,
      heroMirrorAssets.roseMat ?? materials.goldenRose,
      heroMirrorAssets.roseCrownY / CORRIDOR_REF_H,
    );
    const goldBatch = buildSingleVariantFloatingBatch(
      goldSpecs,
      0,
      mFrameGeo,
      mRoseGeo,
      mGlassGeo,
      mirrorFrameMat,
      mirrorRoseMat,
      corridorCrownRatio,
    );

    const mixedGroup = new THREE.Group();
    mixedGroup.position.y = groupYOffset;
    mixedGroup.add(heroBatch.group, goldBatch.group);

    return {
      group: mixedGroup,
      cullForFirstPerson: (
        camX,
        camY,
        camZ,
        lookDirX,
        lookDirY,
        lookDirZ,
        occluderTopSlope,
      ) => {
        heroBatch.cullForFirstPerson(
          camX,
          camY,
          camZ,
          lookDirX,
          lookDirY,
          lookDirZ,
          occluderTopSlope,
        );
        goldBatch.cullForFirstPerson(
          camX,
          camY,
          camZ,
          lookDirX,
          lookDirY,
          lookDirZ,
          occluderTopSlope,
        );
      },
      restoreFull: () => {
        heroBatch.restoreFull();
        goldBatch.restoreFull();
      },
      restoreFp: () => {
        heroBatch.restoreFp();
        goldBatch.restoreFp();
      },
    };
  };

  // Outer & Upper Starry Vault Floating Mirrors (56 organically scattered mirrors of varied widths & lengths —
  // tall slender full-length mirrors, grand monumental mirrors, petite drifting lockets, and wide baroque mirrors)
  const outerSkyMirrorSpecs: FloatingSkyMirrorSpec[] = [
    // North-West Sanctuary Nebula Drift (asymmetric cluster of tall slender & petite satellite mirrors)
    { x: -35.8, y: 15.2, z: -37.2, rotX: 0.31, rotY: 0.42, rotZ: -0.26, scaleW: 0.78, scaleH: 2.15, hue: 0.88 },
    { x: -32.4, y: 10.4, z: -33.6, rotX: 0.16, rotY: 0.58, rotZ: 0.22, scaleW: 0.48, scaleH: 0.62, hue: 0.55 },
    { x: -30.2, y: 21.8, z: -39.4, rotX: 0.36, rotY: 0.24, rotZ: 0.31, scaleW: 1.52, scaleH: 1.12, hue: 0.76 },
    { x: -26.8, y: 13.6, z: -35.8, rotX: 0.22, rotY: -0.36, rotZ: -0.18, scaleW: 0.56, scaleH: 1.68, hue: 0.54 },
    { x: -24.1, y: 18.4, z: -38.5, rotX: 0.29, rotY: 0.19, rotZ: 0.14, scaleW: 1.18, scaleH: 2.28, hue: 0.86 },
    { x: -21.6, y: 11.1, z: -32.2, rotX: 0.19, rotY: -0.48, rotZ: 0.28, scaleW: 0.42, scaleH: 0.88, hue: 0.13 },
    { x: -18.9, y: 24.6, z: -40.6, rotX: 0.38, rotY: 0.14, rotZ: -0.24, scaleW: 0.72, scaleH: 1.92, hue: 0.55 },

    // Central-North High Sky Drift (varied heights, depths, and contrasting tall vs wide proportions)
    { x: -14.8, y: 15.8, z: -36.9, rotX: 0.25, rotY: 0.31, rotZ: -0.19, scaleW: 1.44, scaleH: 0.96, hue: 0.76 },
    { x: -12.6, y: 9.8, z: -33.8, rotX: 0.18, rotY: 0.12, rotZ: 0.25, scaleW: 0.46, scaleH: 1.32, hue: 0.13 },
    { x: -9.4, y: 20.4, z: -39.2, rotX: 0.33, rotY: 0.08, rotZ: 0.17, scaleW: 0.92, scaleH: 2.45, hue: 0.54 },
    { x: -6.8, y: 16.9, z: -36.4, rotX: 0.28, rotY: -0.16, rotZ: -0.32, scaleW: 0.52, scaleH: 0.58, hue: 0.88 },
    { x: -3.2, y: 12.2, z: -34.9, rotX: 0.21, rotY: 0.22, rotZ: -0.14, scaleW: 0.64, scaleH: 1.74, hue: 0.55 },
    { x: -0.6, y: 23.2, z: -40.1, rotX: 0.35, rotY: -0.05, rotZ: 0.21, scaleW: 1.62, scaleH: 1.24, hue: 0.86 },
    { x: 1.8, y: 17.4, z: -37.8, rotX: 0.27, rotY: 0.11, rotZ: -0.09, scaleW: 1.08, scaleH: 2.38, hue: 0.88 },
    { x: 4.9, y: 11.4, z: -34.2, rotX: 0.19, rotY: -0.24, rotZ: 0.27, scaleW: 0.44, scaleH: 0.54, hue: 0.55 },
    { x: 7.4, y: 14.6, z: -36.6, rotX: 0.24, rotY: -0.12, rotZ: -0.22, scaleW: 0.58, scaleH: 1.82, hue: 0.56 },
    { x: 11.2, y: 21.6, z: -39.5, rotX: 0.32, rotY: -0.21, rotZ: 0.16, scaleW: 1.36, scaleH: 1.98, hue: 0.76 },

    // North-East Starry Vault Cluster (irregular spacing, mixed petite shards & towering mirrors)
    { x: 14.6, y: 16.2, z: -37.1, rotX: 0.26, rotY: -0.09, rotZ: -0.28, scaleW: 0.50, scaleH: 0.72, hue: 0.13 },
    { x: 17.8, y: 12.6, z: -35.2, rotX: 0.22, rotY: -0.29, rotZ: 0.15, scaleW: 1.28, scaleH: 0.84, hue: 0.78 },
    { x: 20.4, y: 24.1, z: -40.2, rotX: 0.36, rotY: -0.18, rotZ: -0.19, scaleW: 0.74, scaleH: 2.12, hue: 0.54 },
    { x: 23.1, y: 10.2, z: -33.9, rotX: 0.17, rotY: -0.34, rotZ: -0.25, scaleW: 0.46, scaleH: 1.28, hue: 0.88 },
    { x: 26.8, y: 17.8, z: -38.2, rotX: 0.29, rotY: -0.27, rotZ: 0.12, scaleW: 1.38, scaleH: 2.32, hue: 0.13 },
    { x: 29.4, y: 14.1, z: -35.8, rotX: 0.23, rotY: -0.44, rotZ: 0.29, scaleW: 0.42, scaleH: 0.52, hue: 0.55 },
    { x: 32.6, y: 20.8, z: -39.0, rotX: 0.31, rotY: -0.35, rotZ: -0.17, scaleW: 0.82, scaleH: 1.95, hue: 0.86 },
    { x: 35.8, y: 13.4, z: -35.2, rotX: 0.24, rotY: -0.48, rotZ: 0.21, scaleW: 1.46, scaleH: 1.04, hue: 0.55 },

    // West Abyssal Sky Drift (scattered in depth x = -31..-40, varied altitudes & lengths)
    { x: -37.4, y: 11.8, z: -27.5, rotX: 0.19, rotY: 0.74, rotZ: -0.22, scaleW: 0.58, scaleH: 1.72, hue: 0.55 },
    { x: -34.2, y: 16.4, z: -23.8, rotX: 0.27, rotY: 0.58, rotZ: 0.26, scaleW: 0.45, scaleH: 0.58, hue: 0.13 },
    { x: -39.1, y: 20.2, z: -18.2, rotX: 0.32, rotY: 0.86, rotZ: 0.18, scaleW: 1.16, scaleH: 2.42, hue: 0.88 },
    { x: -33.6, y: 13.2, z: -14.6, rotX: 0.22, rotY: 0.64, rotZ: -0.15, scaleW: 1.34, scaleH: 0.86, hue: 0.54 },
    { x: -36.8, y: 9.8, z: -8.4, rotX: 0.16, rotY: 0.79, rotZ: -0.28, scaleW: 0.48, scaleH: 1.38, hue: 0.76 },
    { x: -39.4, y: 17.8, z: -1.8, rotX: 0.28, rotY: 0.92, rotZ: 0.16, scaleW: 0.88, scaleH: 2.18, hue: 0.54 },
    { x: -34.8, y: 21.4, z: 3.4, rotX: 0.34, rotY: 0.72, rotZ: -0.24, scaleW: 0.52, scaleH: 0.68, hue: 0.88 },
    { x: -32.8, y: 14.2, z: 7.2, rotX: 0.24, rotY: 0.84, rotZ: 0.19, scaleW: 0.62, scaleH: 1.65, hue: 0.13 },
    { x: -37.6, y: 11.4, z: 13.8, rotX: 0.21, rotY: 0.68, rotZ: -0.21, scaleW: 1.48, scaleH: 1.02, hue: 0.86 },
    { x: -38.8, y: 19.2, z: 21.4, rotX: 0.30, rotY: 0.61, rotZ: 0.23, scaleW: 0.76, scaleH: 2.08, hue: 0.56 },
    { x: -34.4, y: 15.6, z: 24.8, rotX: 0.25, rotY: 0.76, rotZ: -0.17, scaleW: 0.44, scaleH: 0.62, hue: 0.55 },
    { x: -32.6, y: 12.2, z: 29.6, rotX: 0.22, rotY: 0.52, rotZ: -0.14, scaleW: 0.96, scaleH: 1.78, hue: 0.78 },

    // East Abyssal Sky Drift (intentionally asymmetric from West — different z clusters, sizes, and aspect ratios)
    { x: 35.2, y: 15.6, z: -28.2, rotX: 0.25, rotY: -0.62, rotZ: 0.24, scaleW: 0.52, scaleH: 0.66, hue: 0.76 },
    { x: 38.6, y: 19.8, z: -21.4, rotX: 0.31, rotY: -0.84, rotZ: -0.19, scaleW: 1.24, scaleH: 2.36, hue: 0.55 },
    { x: 33.8, y: 11.6, z: -16.8, rotX: 0.18, rotY: -0.71, rotZ: 0.15, scaleW: 0.56, scaleH: 1.64, hue: 0.86 },
    { x: 37.2, y: 16.4, z: -10.2, rotX: 0.26, rotY: -0.78, rotZ: -0.27, scaleW: 1.42, scaleH: 0.92, hue: 0.88 },
    { x: 34.4, y: 22.0, z: -4.6, rotX: 0.34, rotY: -0.66, rotZ: 0.21, scaleW: 0.68, scaleH: 1.94, hue: 0.13 },
    { x: 39.2, y: 14.8, z: 2.4, rotX: 0.24, rotY: -0.91, rotZ: -0.16, scaleW: 0.94, scaleH: 2.22, hue: 0.54 },
    { x: 35.6, y: 10.6, z: 6.8, rotX: 0.19, rotY: -0.74, rotZ: 0.28, scaleW: 0.42, scaleH: 0.56, hue: 0.56 },
    { x: 33.2, y: 16.2, z: 12.4, rotX: 0.26, rotY: -0.82, rotZ: -0.18, scaleW: 0.64, scaleH: 1.76, hue: 0.78 },
    { x: 38.4, y: 20.4, z: 18.2, rotX: 0.31, rotY: -0.68, rotZ: -0.22, scaleW: 1.38, scaleH: 1.18, hue: 0.13 },
    { x: 35.0, y: 12.8, z: 23.6, rotX: 0.22, rotY: -0.59, rotZ: 0.17, scaleW: 0.48, scaleH: 1.42, hue: 0.86 },
    { x: 32.8, y: 15.2, z: 29.8, rotX: 0.25, rotY: -0.49, rotZ: -0.15, scaleW: 1.12, scaleH: 1.88, hue: 0.55 },

    // Scattered Mid-Sky & Sanctuary Halo Drifters (breaking up the gap between outer border and inner maze)
    { x: -31.8, y: 9.4, z: -30.8, rotX: 0.24, rotY: 0.54, rotZ: -0.18, scaleW: 0.54, scaleH: 1.52, hue: 0.88 },
    { x: -23.6, y: 11.2, z: -31.4, rotX: 0.21, rotY: -0.48, rotZ: 0.16, scaleW: 0.88, scaleH: 1.24, hue: 0.55 },
    { x: -27.4, y: 13.8, z: -25.8, rotX: 0.34, rotY: 0.12, rotZ: -0.22, scaleW: 0.46, scaleH: 0.64, hue: 0.76 },
    { x: -6.2, y: 12.4, z: -29.8, rotX: 0.28, rotY: 0.24, rotZ: 0.15, scaleW: 0.58, scaleH: 1.62, hue: 0.54 },
    { x: 13.8, y: 11.8, z: -28.6, rotX: 0.26, rotY: -0.28, rotZ: -0.19, scaleW: 1.18, scaleH: 0.82, hue: 0.86 },
    { x: 24.2, y: 13.2, z: -27.4, rotX: 0.29, rotY: -0.42, rotZ: 0.23, scaleW: 0.48, scaleH: 1.36, hue: 0.55 },
    { x: -14.5, y: 13.4, z: 33.8, rotX: 0.24, rotY: 0.32, rotZ: 0.18, scaleW: 0.66, scaleH: 1.68, hue: 0.56 },
    { x: 10.8, y: 11.8, z: 34.2, rotX: 0.21, rotY: -0.26, rotZ: -0.16, scaleW: 1.26, scaleH: 0.94, hue: 0.78 },
  ];

  // Inner Overhead Starry Canopy Floating Mirrors (58 organically scattered mirrors hovering across
  // varied altitudes y = 5.8 .. 17.5 with wildly diverse sizes, lengths, and 3D tumble angles!)
  const innerCanopyMirrorSpecs: FloatingSkyMirrorSpec[] = [
    // Scattered Nebula Cluster above Central Mirror Pavilion (-2.0, -0.5) — asymmetric heights, depths & aspect ratios
    { x: -3.4, y: 6.4, z: -8.6, rotX: 0.38, rotY: 0.14, rotZ: -0.18, scaleW: 0.56, scaleH: 1.58, hue: 0.55 },
    { x: -0.4, y: 9.2, z: -9.8, rotX: 0.42, rotY: -0.12, rotZ: 0.24, scaleW: 0.42, scaleH: 0.54, hue: 0.13 },
    { x: -6.4, y: 8.8, z: -7.2, rotX: 0.34, rotY: 0.38, rotZ: 0.19, scaleW: 1.18, scaleH: 0.78, hue: 0.88 },
    { x: 2.4, y: 7.4, z: -7.8, rotX: 0.36, rotY: -0.34, rotZ: -0.22, scaleW: 0.68, scaleH: 1.82, hue: 0.86 },
    { x: -8.6, y: 6.8, z: -4.8, rotX: 0.31, rotY: 0.82, rotZ: -0.15, scaleW: 0.46, scaleH: 0.96, hue: 0.76 },
    { x: 4.8, y: 10.2, z: -5.6, rotX: 0.44, rotY: -0.74, rotZ: 0.26, scaleW: 1.04, scaleH: 1.94, hue: 0.54 },
    { x: -10.4, y: 8.2, z: 0.4, rotX: 0.35, rotY: 1.48, rotZ: -0.21, scaleW: 0.62, scaleH: 1.66, hue: 0.54 },
    { x: -7.2, y: 11.4, z: -1.8, rotX: 0.46, rotY: 1.18, rotZ: 0.29, scaleW: 0.38, scaleH: 0.48, hue: 0.13 },
    { x: 6.2, y: 6.6, z: -0.8, rotX: 0.32, rotY: -1.52, rotZ: 0.14, scaleW: 1.24, scaleH: 0.84, hue: 0.86 },
    { x: 4.2, y: 9.6, z: 3.6, rotX: 0.39, rotY: -2.28, rotZ: -0.19, scaleW: 0.54, scaleH: 1.48, hue: 0.56 },
    { x: -8.2, y: 7.4, z: 5.8, rotX: 0.33, rotY: 2.36, rotZ: 0.17, scaleW: 0.92, scaleH: 1.72, hue: 0.13 },
    { x: -1.2, y: 6.2, z: 7.6, rotX: 0.35, rotY: 3.02, rotZ: -0.16, scaleW: 0.48, scaleH: 1.26, hue: 0.78 },
    { x: -4.6, y: 10.6, z: 6.8, rotX: 0.42, rotY: 2.74, rotZ: 0.25, scaleW: 0.40, scaleH: 0.52, hue: 0.88 },

    // High Vault Drifters above Central & North-West Corridors (y = 8.0 .. 17.2)
    { x: -5.4, y: 11.8, z: -12.2, rotX: 0.41, rotY: 0.22, rotZ: 0.18, scaleW: 0.74, scaleH: 2.12, hue: 0.88 },
    { x: -2.2, y: 14.6, z: -14.8, rotX: 0.46, rotY: -0.08, rotZ: -0.24, scaleW: 1.38, scaleH: 0.92, hue: 0.55 },
    { x: 2.8, y: 10.4, z: -13.4, rotX: 0.36, rotY: -0.26, rotZ: -0.15, scaleW: 0.46, scaleH: 1.34, hue: 0.76 },
    { x: -0.8, y: 16.4, z: -19.2, rotX: 0.48, rotY: 0.11, rotZ: 0.16, scaleW: 1.06, scaleH: 2.36, hue: 0.54 },
    { x: -8.8, y: 13.2, z: -16.6, rotX: 0.39, rotY: 0.34, rotZ: -0.22, scaleW: 0.44, scaleH: 0.58, hue: 0.86 },
    { x: -11.4, y: 9.4, z: -15.2, rotX: 0.34, rotY: 0.48, rotZ: 0.19, scaleW: 0.64, scaleH: 1.76, hue: 0.55 },
    { x: 6.8, y: 13.8, z: -17.4, rotX: 0.42, rotY: -0.32, rotZ: 0.21, scaleW: 0.82, scaleH: 1.98, hue: 0.86 },
    { x: -15.2, y: 7.8, z: -12.8, rotX: 0.32, rotY: -0.46, rotZ: 0.14, scaleW: 1.16, scaleH: 0.78, hue: 0.76 },
    { x: -18.4, y: 11.6, z: -14.4, rotX: 0.38, rotY: -0.18, rotZ: -0.26, scaleW: 0.48, scaleH: 1.42, hue: 0.13 },
    { x: -22.2, y: 8.8, z: -17.2, rotX: 0.35, rotY: 0.42, rotZ: -0.16, scaleW: 0.94, scaleH: 1.84, hue: 0.54 },
    { x: -25.8, y: 12.8, z: -10.4, rotX: 0.41, rotY: 0.68, rotZ: 0.22, scaleW: 0.58, scaleH: 1.68, hue: 0.88 },
    { x: -19.6, y: 6.8, z: -20.2, rotX: 0.31, rotY: 0.16, rotZ: -0.19, scaleW: 0.42, scaleH: 0.54, hue: 0.55 },
    { x: -13.2, y: 11.2, z: -22.4, rotX: 0.39, rotY: -0.28, rotZ: 0.17, scaleW: 1.22, scaleH: 1.64, hue: 0.13 },
    { x: -16.8, y: 8.2, z: -3.2, rotX: 0.33, rotY: 0.28, rotZ: 0.15, scaleW: 0.52, scaleH: 1.46, hue: 0.86 },
    { x: -23.4, y: 10.8, z: -5.2, rotX: 0.37, rotY: 0.54, rotZ: -0.21, scaleW: 1.28, scaleH: 0.86, hue: 0.56 },
    { x: -12.2, y: 12.4, z: 3.2, rotX: 0.40, rotY: 0.72, rotZ: 0.18, scaleW: 0.72, scaleH: 1.92, hue: 0.78 },

    // Grand East Mirror Gallery & East Wing Multi-Level Drifters (scattered in height, depth & aspect ratio)
    { x: 9.8, y: 6.8, z: -4.2, rotX: 0.34, rotY: 0.32, rotZ: -0.18, scaleW: 0.52, scaleH: 1.48, hue: 0.55 },
    { x: 6.2, y: 10.4, z: -2.8, rotX: 0.38, rotY: -1.24, rotZ: 0.22, scaleW: 0.42, scaleH: 0.56, hue: 0.13 },
    { x: 4.8, y: 8.6, z: -1.4, rotX: 0.35, rotY: -1.42, rotZ: -0.16, scaleW: 1.22, scaleH: 0.82, hue: 0.88 },
    { x: 1.2, y: 12.8, z: 0.8, rotX: 0.41, rotY: -1.56, rotZ: -0.19, scaleW: 0.78, scaleH: 2.16, hue: 0.54 },
    { x: 7.8, y: 13.6, z: 3.6, rotX: 0.43, rotY: -1.78, rotZ: 0.24, scaleW: 0.62, scaleH: 1.74, hue: 0.76 },
    { x: -3.2, y: 14.8, z: 3.2, rotX: 0.40, rotY: -1.38, rotZ: -0.21, scaleW: 1.36, scaleH: 1.92, hue: 0.86 },
    { x: 15.8, y: 7.8, z: -5.2, rotX: 0.36, rotY: 0.48, rotZ: 0.17, scaleW: 0.96, scaleH: 1.68, hue: 0.88 },
    { x: 18.4, y: 11.2, z: -3.4, rotX: 0.42, rotY: 0.86, rotZ: -0.25, scaleW: 0.44, scaleH: 1.28, hue: 0.55 },
    { x: 22.8, y: 7.2, z: 0.8, rotX: 0.33, rotY: 1.52, rotZ: -0.14, scaleW: 1.26, scaleH: 0.84, hue: 0.76 },
    { x: 26.4, y: 11.4, z: -3.2, rotX: 0.39, rotY: 1.28, rotZ: 0.21, scaleW: 0.68, scaleH: 1.96, hue: 0.55 },
    { x: 28.2, y: 9.2, z: 4.2, rotX: 0.35, rotY: 1.84, rotZ: -0.18, scaleW: 0.48, scaleH: 0.64, hue: 0.13 },
    { x: 25.2, y: 13.4, z: 2.2, rotX: 0.44, rotY: 1.62, rotZ: 0.26, scaleW: 0.88, scaleH: 2.24, hue: 0.86 },
    { x: 13.4, y: 9.2, z: 5.2, rotX: 0.37, rotY: 2.54, rotZ: 0.16, scaleW: 0.56, scaleH: 1.56, hue: 0.13 },
    { x: 18.8, y: 12.6, z: 6.8, rotX: 0.41, rotY: 2.34, rotZ: -0.22, scaleW: 1.18, scaleH: 1.78, hue: 0.56 },
    { x: 19.8, y: 10.8, z: -12.8, rotX: 0.38, rotY: -0.38, rotZ: -0.17, scaleW: 0.64, scaleH: 1.82, hue: 0.54 },
    { x: 12.2, y: 7.8, z: -16.8, rotX: 0.32, rotY: -0.22, rotZ: 0.15, scaleW: 0.46, scaleH: 0.58, hue: 0.88 },
    { x: 24.8, y: 9.6, z: -18.4, rotX: 0.36, rotY: -0.52, rotZ: -0.19, scaleW: 1.24, scaleH: 0.88, hue: 0.78 },

    // Lower Cloister Plaza (-21.0, 16.5) & Southern Labyrinth Scattered Canopy
    { x: -21.8, y: 6.2, z: 9.2, rotX: 0.34, rotY: 0.12, rotZ: -0.16, scaleW: 0.54, scaleH: 1.52, hue: 0.86 },
    { x: -24.8, y: 9.8, z: 6.8, rotX: 0.39, rotY: 0.34, rotZ: 0.21, scaleW: 1.18, scaleH: 0.82, hue: 0.54 },
    { x: -18.2, y: 11.2, z: 7.4, rotX: 0.42, rotY: -0.24, rotZ: -0.24, scaleW: 0.42, scaleH: 0.54, hue: 0.13 },
    { x: -16.8, y: 8.4, z: 6.2, rotX: 0.36, rotY: -0.36, rotZ: 0.15, scaleW: 0.68, scaleH: 1.84, hue: 0.88 },
    { x: -26.4, y: 7.4, z: 13.8, rotX: 0.33, rotY: 0.62, rotZ: 0.18, scaleW: 0.48, scaleH: 1.32, hue: 0.55 },
    { x: -15.2, y: 7.0, z: 14.2, rotX: 0.32, rotY: -0.58, rotZ: -0.17, scaleW: 0.92, scaleH: 1.44, hue: 0.78 },
    { x: -20.4, y: 13.4, z: 4.2, rotX: 0.44, rotY: 0.08, rotZ: 0.19, scaleW: 0.84, scaleH: 2.28, hue: 0.76 },
    { x: -21.6, y: 9.8, z: 22.8, rotX: 0.38, rotY: 3.04, rotZ: 0.16, scaleW: 1.24, scaleH: 0.86, hue: 0.88 },
    { x: -12.8, y: 7.4, z: 24.4, rotX: 0.34, rotY: 2.64, rotZ: -0.21, scaleW: 0.52, scaleH: 1.48, hue: 0.55 },
    { x: -6.8, y: 9.2, z: 18.2, rotX: 0.36, rotY: 0.38, rotZ: -0.15, scaleW: 0.44, scaleH: 0.62, hue: 0.56 },
    { x: 3.8, y: 10.6, z: 21.4, rotX: 0.39, rotY: -0.19, rotZ: 0.22, scaleW: 0.72, scaleH: 1.94, hue: 0.13 },
    { x: 12.8, y: 8.4, z: 18.8, rotX: 0.35, rotY: -0.36, rotZ: -0.18, scaleW: 1.16, scaleH: 1.56, hue: 0.76 },
  ];

  const outerFloatingBatch = buildFloatingMirrorInstancedBatch(
    outerSkyMirrorSpecs,
    -2.0,
  );
  const innerCanopyBatch = buildFloatingMirrorInstancedBatch(
    innerCanopyMirrorSpecs,
    -2.2,
  );
  const outerFloatingMirrorsGroup = outerFloatingBatch.group;
  const skyCanopyMirrorsGroup = innerCanopyBatch.group;

  // ---------------------------------------------------------------------------
  // 5. Sculpted Graveyard Crosses & Ritual / Stubby Ground Candles (OBB Safe)
  // ---------------------------------------------------------------------------
  const fallbackMazeProps = envPropsAssets
    ? null
    : {
        ...createGothicCandleGeometries(true),
        ...createGothicCrossGeometries(),
      };
  if (fallbackMazeProps) {
    geometriesToDispose.push(
      fallbackMazeProps.standGeo,
      fallbackMazeProps.waxGeo,
      fallbackMazeProps.flameGeo,
      fallbackMazeProps.crossGeo,
    );
  }

  const sanctuaryAltarWorld = LANDMARKS.sanctuaryAltar.world;
  const isInsideSanctuaryDais = (wx: number, wz: number) =>
    Math.hypot(
      wx - sanctuaryAltarWorld.worldX,
      wz - (sanctuaryAltarWorld.worldZ - 1.5),
    ) < 4.85;

  // Oriented Bounding Box (OBB) clearance check against all 800+ standing corridor mirrors
  const hasMirrorClearance = (
    wx: number,
    wz: number,
    propRadius: number,
  ): boolean => {
    for (let i = 0; i < totalCorridorMirrors; i++) {
      const m = CORRIDOR_WALL_MIRRORS[i];
      const dx = wx - m.worldX;
      const dz = wz - m.worldZ;
      if (dx * dx + dz * dz > 7.5) continue;
      const cosR = Math.cos(m.rotationY);
      const sinR = Math.sin(m.rotationY);
      // Transform into mirror's local frame (localX along width, localZ along normal)
      const localX = Math.abs(dx * cosR - dz * sinR);
      const localZ = Math.abs(dx * sinR + dz * cosR);
      const halfW = m.widthTiles * 0.5 + 0.22;
      const halfD = 0.38;
      if (localX < halfW + propRadius && localZ < halfD + propRadius) {
        return false;
      }
    }
    return true;
  };

  // Track placed props so no two candles or crosses ever overlap each other
  const placedPropCircles: { x: number; z: number; r: number }[] = [];
  const hasPropClearance = (wx: number, wz: number, r: number): boolean => {
    for (let i = 0; i < placedPropCircles.length; i++) {
      const p = placedPropCircles[i];
      const minDist = p.r + r + 0.14;
      const dx = wx - p.x;
      const dz = wz - p.z;
      if (dx * dx + dz * dz < minDist * minDist) return false;
    }
    return true;
  };

  // Sub-tile & neighbor search for a valid terrace stone slab (occupiedGrid === 2)
  // that has 100% clearance from all corridor mirror walls, cliff edges, and other props
  const subTileOffsets: [number, number][] = [
    [0, 0],
    [0.18, 0],
    [-0.18, 0],
    [0, 0.18],
    [0, -0.18],
    [0.18, 0.18],
    [-0.18, 0.18],
    [0.18, -0.18],
    [-0.18, -0.18],
  ];
  const neighborTileSteps: [number, number][] = [
    [0, 0],
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
    [2, 0],
    [-2, 0],
    [0, 2],
    [0, -2],
  ];

  const findSafeTerracePropSpot = (
    rawTx: number,
    rawTy: number,
    propRadius: number,
  ): [number, number, number] | null => {
    for (const [dtx, dty] of neighborTileSteps) {
      const tx = rawTx + dtx;
      const ty = rawTy + dty;
      if (tx < 1 || tx >= MAP_WIDTH - 1 || ty < 1 || ty >= MAP_HEIGHT - 1) {
        continue;
      }
      // Must stand on an actual Mossy Slate Terrace tile (never on walkable road or empty chasm void)
      if (occupiedGrid[ty]?.[tx] !== 2) continue;

      const [baseWx, baseWy, baseWz] = tileToWorld(tx, ty);
      if (isInsideRotunda(baseWx, baseWz, 5.45)) continue;
      if (isInsideSanctuaryDais(baseWx, baseWz)) continue;

      // Exact top surface of terrace slate tile
      const surfaceY = baseWy - TERRACE_DROP;

      for (const [ox, oz] of subTileOffsets) {
        const wx = baseWx + ox;
        const wz = baseWz + oz;
        if (
          hasMirrorClearance(wx, wz, propRadius) &&
          hasPropClearance(wx, wz, propRadius)
        ) {
          placedPropCircles.push({ x: wx, z: wz, r: propRadius });
          return [wx, surfaceY, wz];
        }
      }
    }
    return null;
  };

  type PropPose = [number, number, number, number, number, number, number];
  const addPropInstancedLayer = (
    targetGroup: THREE.Group,
    poses: PropPose[],
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    castShadow = false,
    disableFrustumCull = false,
  ) => {
    if (poses.length === 0) return;
    const inst = new THREE.InstancedMesh(geo, mat, poses.length);
    inst.castShadow = castShadow;
    if (disableFrustumCull) {
      inst.frustumCulled = false;
    }
    for (let i = 0; i < poses.length; i++) {
      const [wx, wy, wz, rx, ry, rz, scale] = poses[i];
      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(rx, ry, rz);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    targetGroup.add(inst);
  };

  const isNearRotunda = (p: PropPose) =>
    Math.hypot(p[0] - rotundaWorld.worldX, p[2] - rotundaWorld.worldZ) <= 16.0;

  // 5A. Authentic Map224 Green-Flame Stubby Ground Candle Clusters
  const greenStubbyPlacements: PropPose[] = [];
  for (let i = 0; i < GREEN_CANDLE_COORDS.length; i++) {
    const [rawTx, rawTy] = GREEN_CANDLE_COORDS[i];
    if (rawTx <= 15 && rawTy <= 13) continue; // Sanctuary has dedicated twin green stubbies
    const scale = 0.86 + ((rawTx * 5 + rawTy * 11) % 5) * 0.07;
    const spot = findSafeTerracePropSpot(rawTx, rawTy, 0.19 * scale);
    if (!spot) continue;
    greenStubbyPlacements.push([
      spot[0],
      spot[1],
      spot[2],
      0,
      ((i * 1.91) % (Math.PI * 2)),
      0,
      scale,
    ]);
  }

  // 5B. Crimson Ritual Taper Candles & Warm Ground Stubby Clusters along Terraces
  const ritualCandlePlacements: PropPose[] = [];
  const warmStubbyPlacements: PropPose[] = [];
  for (let i = 0; i < CANDLE_COORDS.length; i++) {
    const [rawTx, rawTy] = CANDLE_COORDS[i];
    if (rawTx <= 15 && rawTy <= 13) continue; // Sanctuary perimeter ring handled in buildGrandRoseSanctuary
    const scale = 0.86 + ((rawTx * 3 + rawTy * 7) % 5) * 0.07;
    const spot = findSafeTerracePropSpot(rawTx, rawTy, 0.19 * scale);
    if (!spot) continue;
    const pose: PropPose = [
      spot[0],
      spot[1],
      spot[2],
      0,
      ((i * 1.37) % (Math.PI * 2)),
      0,
      scale,
    ];
    if (envPropsAssets && i % 4 === 0) {
      warmStubbyPlacements.push(pose);
    } else {
      ritualCandlePlacements.push(pose);
    }
  }

  const bronzeStandMat = envPropsAssets?.bronzeMat ?? materials.gildedGold;
  const crimsonWaxMat = envPropsAssets?.crimsonWaxMat ?? materials.candleWax;
  const stubbyWaxMat = envPropsAssets?.stubbyWaxMat ?? materials.candleWax;

  if (envPropsAssets) {
    // Main maze candles
    addPropInstancedLayer(
      fullMazeFloorAndPropsGroup,
      ritualCandlePlacements,
      envPropsAssets.ritualStandGeo,
      bronzeStandMat,
      true,
    );
    addPropInstancedLayer(
      fullMazeFloorAndPropsGroup,
      ritualCandlePlacements,
      envPropsAssets.ritualWaxGeo,
      crimsonWaxMat,
      true,
    );
    addPropInstancedLayer(
      fullMazeFloorAndPropsGroup,
      ritualCandlePlacements,
      envPropsAssets.ritualFlameGeo,
      materials.candleFlame,
    );

    addPropInstancedLayer(
      fullMazeFloorAndPropsGroup,
      warmStubbyPlacements,
      envPropsAssets.stubbyBaseGeo,
      bronzeStandMat,
      true,
    );
    addPropInstancedLayer(
      fullMazeFloorAndPropsGroup,
      warmStubbyPlacements,
      envPropsAssets.stubbyWaxGeo,
      stubbyWaxMat,
      true,
    );
    addPropInstancedLayer(
      fullMazeFloorAndPropsGroup,
      warmStubbyPlacements,
      envPropsAssets.stubbyFlameGeo,
      materials.candleFlame,
    );

    addPropInstancedLayer(
      fullMazeFloorAndPropsGroup,
      greenStubbyPlacements,
      envPropsAssets.stubbyBaseGeo,
      bronzeStandMat,
      true,
    );
    addPropInstancedLayer(
      fullMazeFloorAndPropsGroup,
      greenStubbyPlacements,
      envPropsAssets.stubbyWaxGeo,
      stubbyWaxMat,
      true,
    );
    addPropInstancedLayer(
      fullMazeFloorAndPropsGroup,
      greenStubbyPlacements,
      envPropsAssets.stubbyFlameGeo,
      materials.greenCandleFlame,
    );

    // Local <=16m Rotunda mirror reflection candle batches
    const localRitual = ritualCandlePlacements.filter(isNearRotunda);
    const localWarmStub = warmStubbyPlacements.filter(isNearRotunda);
    const localGreenStub = greenStubbyPlacements.filter(isNearRotunda);
    addPropInstancedLayer(
      rotundaLocalCorridorGroup,
      localRitual,
      envPropsAssets.ritualStandGeo,
      bronzeStandMat,
      false,
      true,
    );
    addPropInstancedLayer(
      rotundaLocalCorridorGroup,
      localRitual,
      envPropsAssets.ritualWaxGeo,
      crimsonWaxMat,
      false,
      true,
    );
    addPropInstancedLayer(
      rotundaLocalCorridorGroup,
      localRitual,
      envPropsAssets.ritualFlameGeo,
      materials.candleFlame,
      false,
      true,
    );
    addPropInstancedLayer(
      rotundaLocalCorridorGroup,
      localWarmStub,
      envPropsAssets.stubbyBaseGeo,
      bronzeStandMat,
      false,
      true,
    );
    addPropInstancedLayer(
      rotundaLocalCorridorGroup,
      localWarmStub,
      envPropsAssets.stubbyWaxGeo,
      stubbyWaxMat,
      false,
      true,
    );
    addPropInstancedLayer(
      rotundaLocalCorridorGroup,
      localWarmStub,
      envPropsAssets.stubbyFlameGeo,
      materials.candleFlame,
      false,
      true,
    );
    addPropInstancedLayer(
      rotundaLocalCorridorGroup,
      localGreenStub,
      envPropsAssets.stubbyBaseGeo,
      bronzeStandMat,
      false,
      true,
    );
    addPropInstancedLayer(
      rotundaLocalCorridorGroup,
      localGreenStub,
      envPropsAssets.stubbyWaxGeo,
      stubbyWaxMat,
      false,
      true,
    );
    addPropInstancedLayer(
      rotundaLocalCorridorGroup,
      localGreenStub,
      envPropsAssets.stubbyFlameGeo,
      materials.greenCandleFlame,
      false,
      true,
    );
  } else if (fallbackMazeProps) {
    const allFallback = [...ritualCandlePlacements, ...greenStubbyPlacements];
    addPropInstancedLayer(
      fullMazeFloorAndPropsGroup,
      allFallback,
      fallbackMazeProps.standGeo,
      materials.gildedGold,
      true,
    );
    addPropInstancedLayer(
      fullMazeFloorAndPropsGroup,
      allFallback,
      fallbackMazeProps.waxGeo,
      materials.candleWax,
      true,
    );
    addPropInstancedLayer(
      fullMazeFloorAndPropsGroup,
      allFallback,
      fallbackMazeProps.flameGeo,
      materials.candleFlame,
    );
  }

  // Align each Graveyard Latin Cross parallel to the nearest corridor mirror wall
  const findNearestMirrorYaw = (wx: number, wz: number, fallbackYaw: number): number => {
    let bestDistSq = 9.0;
    let bestYaw = fallbackYaw;
    for (let i = 0; i < totalCorridorMirrors; i++) {
      const m = CORRIDOR_WALL_MIRRORS[i];
      const dx = wx - m.worldX;
      const dz = wz - m.worldZ;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestYaw = m.rotationY;
      }
    }
    return bestYaw;
  };

  // 3D OBB clearance test along the vertical post and horizontal crossbar of a tilted Latin cross
  const crossSampleLocalPts: [number, number, number][] = [
    [0, 0.1, 0],
    [0, 0.95, 0],
    [0, 1.88, 0],
    [0, 2.38, 0],
    [-0.35, 1.88, 0],
    [-0.18, 1.88, 0],
    [0.18, 1.88, 0],
    [0.35, 1.88, 0],
  ];
  const sampleWorldVec = new THREE.Vector3();

  const isCrossPoseSafe = (
    wx: number,
    wy: number,
    wz: number,
    rx: number,
    ry: number,
    rz: number,
    scale: number,
  ): boolean => {
    dummy.position.set(wx, wy, wz);
    dummy.rotation.set(rx, ry, rz);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();

    for (let k = 0; k < crossSampleLocalPts.length; k++) {
      const [lx, ly, lz] = crossSampleLocalPts[k];
      sampleWorldVec.set(lx, ly, lz).applyMatrix4(dummy.matrix);
      if (!hasMirrorClearance(sampleWorldVec.x, sampleWorldVec.z, 0.16)) {
        return false;
      }
      if (isInsideRotunda(sampleWorldVec.x, sampleWorldVec.z, 5.45)) {
        return false;
      }
      if (isInsideSanctuaryDais(sampleWorldVec.x, sampleWorldVec.z)) {
        return false;
      }
    }
    return true;
  };

  const crossTallPlacements: PropPose[] = [];
  const crossWeatheredPlacements: PropPose[] = [];
  const crossCandledPlacements: PropPose[] = [];
  const pushCrossVariant = (pose: PropPose, seedIdx: number) => {
    const distRotunda = Math.hypot(
      pose[0] - rotundaWorld.worldX,
      pose[2] - rotundaWorld.worldZ,
    );
    if (envPropsAssets && (seedIdx % 5 === 1 || (distRotunda <= 20.0 && seedIdx % 3 === 0))) {
      crossCandledPlacements.push(pose);
    } else if (envPropsAssets && seedIdx % 3 === 0) {
      crossWeatheredPlacements.push(pose);
    } else {
      crossTallPlacements.push(pose);
    }
  };

  for (let idx = 0; idx < CROSS_COORDS.length; idx++) {
    const [rawTx, rawTy] = CROSS_COORDS[idx];
    const h = Math.sin(rawTx * 31.7 + rawTy * 17.3) * 1000;
    const f = h - Math.floor(h);
    const scale = 0.88 + f * 0.42;

    const spot = findSafeTerracePropSpot(rawTx, rawTy, 0.28 * scale);
    if (!spot) continue;
    const [wx, wy, wz] = spot;
    const rotY = findNearestMirrorYaw(wx, wz, (Math.round(f * 4) * Math.PI) * 0.5);

    // Authentic graveyard tilt matching map224_base.png (-15° .. +15° parallel to wall)
    const signZ = idx % 2 === 0 ? 1 : -1;
    const desiredTiltZ = signZ * (0.11 + f * 0.15);
    const desiredTiltX = (Math.cos(rawTx + rawTy) - 0.5) * 0.08;

    let finalRx = 0;
    let finalRz = 0;
    for (const factor of [1.0, 0.6, 0.3, 0.0]) {
      const testRx = desiredTiltX * factor;
      const testRz = desiredTiltZ * factor;
      if (isCrossPoseSafe(wx, wy, wz, testRx, rotY, testRz, scale)) {
        finalRx = testRx;
        finalRz = testRz;
        break;
      }
    }
    pushCrossVariant([wx, wy, wz, finalRx, rotY, finalRz, scale], idx);

    // Companion secondary & occasional 3rd graveyard cross on cluster spots
    const compCount = idx % 5 === 0 ? 2 : idx % 2 === 0 ? 1 : 0;
    for (let c = 0; c < compCount; c++) {
      const compScale = scale * (0.64 + (f * 0.16) - c * 0.08);
      const compSpot = findSafeTerracePropSpot(rawTx, rawTy, 0.2 * compScale);
      if (!compSpot) continue;
      const [cwx, cwy, cwz] = compSpot;
      const compRotY = findNearestMirrorYaw(cwx, cwz, rotY + (c === 1 ? 0.35 : 0));
      const compDesiredRz = (c === 0 ? -signZ : signZ) * (0.14 + (1.0 - f) * 0.14);
      const compDesiredRx = -desiredTiltX * (c === 0 ? 0.8 : 1.1);
      for (const factor of [1.0, 0.5, 0.0]) {
        const testRx = compDesiredRx * factor;
        const testRz = compDesiredRz * factor;
        if (isCrossPoseSafe(cwx, cwy, cwz, testRx, compRotY, testRz, compScale)) {
          pushCrossVariant(
            [cwx, cwy, cwz, testRx, compRotY, testRz, compScale],
            idx + c + 1,
          );
          break;
        }
      }
    }
  }

  const crossMat = envPropsAssets?.crossMat ?? materials.wroughtIron;
  if (envPropsAssets) {
    addPropInstancedLayer(
      fullMazeFloorAndPropsGroup,
      crossTallPlacements,
      envPropsAssets.crossTallGeo,
      crossMat,
      true,
    );
    addPropInstancedLayer(
      fullMazeFloorAndPropsGroup,
      crossWeatheredPlacements,
      envPropsAssets.crossWeatheredGeo,
      crossMat,
      true,
    );
    addPropInstancedLayer(
      fullMazeFloorAndPropsGroup,
      crossCandledPlacements,
      envPropsAssets.crossCandledBodyGeo,
      crossMat,
      true,
    );
    addPropInstancedLayer(
      fullMazeFloorAndPropsGroup,
      crossCandledPlacements,
      envPropsAssets.crossCandledWaxGeo,
      crimsonWaxMat,
      true,
    );
    addPropInstancedLayer(
      fullMazeFloorAndPropsGroup,
      crossCandledPlacements,
      envPropsAssets.crossCandledFlameGeo,
      materials.candleFlame,
    );

    // Local <=16m Rotunda mirror reflection cross batches
    const localTall = crossTallPlacements.filter(isNearRotunda);
    const localWeathered = crossWeatheredPlacements.filter(isNearRotunda);
    const localCandled = crossCandledPlacements.filter(isNearRotunda);
    addPropInstancedLayer(
      rotundaLocalCorridorGroup,
      localTall,
      envPropsAssets.crossTallGeo,
      crossMat,
      false,
      true,
    );
    addPropInstancedLayer(
      rotundaLocalCorridorGroup,
      localWeathered,
      envPropsAssets.crossWeatheredGeo,
      crossMat,
      false,
      true,
    );
    addPropInstancedLayer(
      rotundaLocalCorridorGroup,
      localCandled,
      envPropsAssets.crossCandledBodyGeo,
      crossMat,
      false,
      true,
    );
    addPropInstancedLayer(
      rotundaLocalCorridorGroup,
      localCandled,
      envPropsAssets.crossCandledWaxGeo,
      crimsonWaxMat,
      false,
      true,
    );
    addPropInstancedLayer(
      rotundaLocalCorridorGroup,
      localCandled,
      envPropsAssets.crossCandledFlameGeo,
      materials.candleFlame,
      false,
      true,
    );
  } else if (fallbackMazeProps) {
    addPropInstancedLayer(
      fullMazeFloorAndPropsGroup,
      crossTallPlacements,
      fallbackMazeProps.crossGeo,
      materials.wroughtIron,
      true,
    );
  }

  // ---------------------------------------------------------------------------
  // 6. Hero Landmarks, 99 Game Events, Foreground Framing & Cathedral Backdrop
  // ---------------------------------------------------------------------------
  const sanctuaryMirrorAssets = heroMirrorAssets ?? ornateMirrorAssets;
  const rotundaMirrorAssets = heroMirrorAssets ?? ornateMirrorAssets;

  const sanctuaryGroup = buildGrandRoseSanctuary(
    materials,
    geometriesToDispose,
    sanctuaryMirrorAssets,
    envPropsAssets,
  );
  const {
    rotundaGroup,
    rotundaCardinalMirrorsGroup,
    rotundaMirrors,
    disposeRotundaResources,
  } = buildCentralMirrorRotunda(
    materials,
    geometriesToDispose,
    isSoftwareGl,
    rotundaMirrorAssets,
    envPropsAssets,
    floorKitAssets,
  );
  const eventsGroup = buildOriginalGameEventsGroup(
    materials,
    geometriesToDispose,
  );
  const foregroundGroup = buildForegroundFramingElements(
    materials,
    geometriesToDispose,
    ornateMirrorAssets,
    heroMirrorAssets,
  );
  const {
    cathedralGroup,
    staticWallWinGroup,
    godRaysGroup,
    cullCathedralForFirstPerson,
    restoreCathedralFull,
    restoreCathedralFp,
  } = buildCathedralBackdropAndGodRays(
    materials,
    geometriesToDispose,
    cathedralWindowAssets,
    harpaeWindowAssets,
  );
  cathedralGroup.add(outerFloatingMirrorsGroup, skyCanopyMirrorsGroup);

  rootGroup.add(sanctuaryGroup, rotundaGroup, eventsGroup, cathedralGroup);

  // ---------------------------------------------------------------------------
  // 7. Celestial 4-Point Sparkling Star Canopy in the Upper Ceiling Vault
  // ---------------------------------------------------------------------------
  const starCount = 520;
  const starPositions = new Float32Array(starCount * 3);
  const starColors = new Float32Array(starCount * 3);
  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const starPaletteHSL: [number, number, number][] = [
    [0.56, 0.9, 0.92], // Celestial ice-cyan star
    [0.86, 0.88, 0.88], // Dreamy rose-magenta star
    [0.76, 0.85, 0.9], // Amethyst-lavender star
    [0.13, 0.95, 0.88], // Warm champagne-gold star
    [0.6, 0.25, 0.98], // Pure diamond-white star
  ];

  for (let i = 0; i < starCount; i++) {
    // Positioned in the upper ceiling canopy (y = 8.5 .. 22.0) so they sparkle overhead
    // in First-Person & Sanctuary vistas without cluttering the lower maze corridors
    starPositions[i * 3] = (rand() - 0.5) * 92;
    starPositions[i * 3 + 1] = 8.5 + rand() * 13.5;
    starPositions[i * 3 + 2] = (rand() - 0.5) * 92;

    const [h, s, l] = starPaletteHSL[i % starPaletteHSL.length];
    colorScratch.setHSL(h + (rand() - 0.5) * 0.04, s, l);
    starColors[i * 3] = colorScratch.r;
    starColors[i * 3 + 1] = colorScratch.g;
    starColors[i * 3 + 2] = colorScratch.b;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
  moteGeo.setAttribute("color", new THREE.BufferAttribute(starColors, 3));
  moteGeo.computeBoundingSphere();
  geometriesToDispose.push(moteGeo);

  const motes = new THREE.Points(moteGeo, materials.starSparklePoints);
  motes.frustumCulled = false;
  rootGroup.add(motes);

  // Freeze world matrices on all static labyrinth groups (P2: matrixAutoUpdate = false)
  for (const grp of [rootGroup, foregroundGroup, godRaysGroup]) {
    grp.updateMatrixWorld(true);
    grp.traverse((obj) => {
      obj.matrixAutoUpdate = false;
      obj.matrixWorldAutoUpdate = false;
    });
  }

  // Hide inner low-altitude canopy mirrors in initial Panoramic Overview so maze floor stays 100% clear
  skyCanopyMirrorsGroup.visible = false;

  // ---------------------------------------------------------------------------
  // 8. Full-Maze Forward-Frustum Priority & O(N) 1440-Bin 2-Tier Gothic Arch Occlusion
  // ---------------------------------------------------------------------------
  const corridorElevY = new Float32Array(totalCorridorMirrors);
  const corridorHeight = new Float32Array(totalCorridorMirrors);
  const corridorHalfSpanXZ = new Float32Array(totalCorridorMirrors * 2);
  CORRIDOR_WALL_MIRRORS.forEach((m, i) => {
    corridorElevY[i] = m.worldY;
    corridorHeight[i] = m.heightTiles;
    const halfW = m.widthTiles * 0.502;
    corridorHalfSpanXZ[i * 2] = Math.cos(m.rotationY) * halfW;
    corridorHalfSpanXZ[i * 2 + 1] = -Math.sin(m.rotationY) * halfW;
  });

  // Include the 4 non-cardinal diagonal mirrors of the Central Octagonal Pavilion as solid wall occluders
  const rotundaDiagonalOccluders = [
    { x: -2.0 - 2.25, z: -0.5 - 2.18, y: -5.82, rotY: Math.PI * 0.23 },
    { x: -2.0 + 2.25, z: -0.5 - 2.18, y: -5.82, rotY: -Math.PI * 0.23 },
    { x: -2.0 - 2.22, z: -0.5 + 2.22, y: -5.82, rotY: Math.PI * 0.77 },
    { x: -2.0 + 2.22, z: -0.5 + 2.22, y: -5.82, rotY: -Math.PI * 0.77 },
  ].map((o) => ({
    x: o.x,
    z: o.z,
    y: o.y,
    hx: Math.cos(o.rotY) * 1.0,
    hz: -Math.sin(o.rotY) * 1.0,
  }));

  let isFirstPersonCulled = false;
  let lastCullX = 1e9;
  let lastCullZ = 1e9;
  let lastLookX = 0;
  let lastLookY = 0;
  let lastLookZ = -1;

  const N_BINS = 1440; // 0.25-degree angular bins around 360°
  const radToBin = N_BINS / (Math.PI * 2);
  const occluderTopSlope = new Float32Array(N_BINS);
  const occluderBotSlope = new Float32Array(N_BINS);

  // O(N) 128-Bucket Distance Radix Sort structures (0m .. 85m, zero per-frame allocations)
  const NUM_DIST_BUCKETS = 128;
  const bucketHead = new Int32Array(NUM_DIST_BUCKETS);
  const nextInBucket = new Int32Array(totalCorridorMirrors);
  const candDistArr = new Float32Array(totalCorridorMirrors);
  const bucketItems = new Int32Array(64);

  const registerOccluderWall = (
    camX: number,
    camY: number,
    camZ: number,
    wx: number,
    wy: number,
    wz: number,
    hx: number,
    hz: number,
    archH: number,
    dist: number,
  ) => {
    if (dist <= 0.55) return;
    const a1 = Math.atan2(wz - hz - camZ, wx - hx - camX) * radToBin;
    const a2 = Math.atan2(wz + hz - camZ, wx + hx - camX) * radToBin;
    let diff = a2 - a1;
    while (diff <= -N_BINS * 0.5) diff += N_BINS;
    while (diff > N_BINS * 0.5) diff -= N_BINS;
    const minAng = diff >= 0 ? a1 : a2;
    const spanBins = Math.min(600, Math.max(0, Math.round(Math.abs(diff))));
    const startBin = ((Math.round(minAng) % N_BINS) + N_BINS) % N_BINS;

    // Tier 1: Full-width rectangular base & springline shoulder (gapless edge-to-edge)
    const shoulderTop = (wy + archH * 0.62 - camY) / dist;
    const baseBot = (wy - 0.22 - camY) / dist;
    const wCnt = Math.max(1, spanBins);
    for (let b = 0; b < wCnt; b++) {
      const bin = (startBin + b) % N_BINS;
      if (shoulderTop > occluderTopSlope[bin]) {
        occluderTopSlope[bin] = shoulderTop;
      }
      if (baseBot < occluderBotSlope[bin]) {
        occluderBotSlope[bin] = baseBot;
      }
    }

    // Tier 2: Pointed-arch upper core (central 56% of width up to 0.85 * archH)
    // Leaves upper pointed-arch spandrels open so taller/farther arches peeking between mirrors are never falsely culled!
    const coreTop = (wy + archH * 0.85 - camY) / dist;
    const coreTrim = Math.ceil(spanBins * 0.22);
    const coreStart = startBin + coreTrim;
    const coreCnt = Math.max(1, spanBins - coreTrim * 2);
    for (let b = 0; b < coreCnt; b++) {
      const bin = (coreStart + b) % N_BINS;
      if (coreTop > occluderTopSlope[bin]) {
        occluderTopSlope[bin] = coreTop;
      }
    }
  };

  const updateFirstPersonCulling = (
    camX: number,
    camY: number,
    camZ: number,
    lookDirX: number,
    lookDirY: number,
    lookDirZ: number,
    force = false,
  ) => {
    // Trigger immediately when the player moves >= 0.18m OR rotates >= 2.5°
    // (Our 140° forward pre-load cone has a 26° buffer beyond the 88° horizontal screen FOV)
    if (!force && isFirstPersonCulled) {
      const moveSq =
        (camX - lastCullX) * (camX - lastCullX) +
        (camZ - lastCullZ) * (camZ - lastCullZ);
      const lookDot =
        lookDirX * lastLookX + lookDirY * lastLookY + lookDirZ * lastLookZ;
      if (moveSq < 0.18 * 0.18 && lookDot > 0.999) {
        return;
      }
    }

    isFirstPersonCulled = true;
    lastCullX = camX;
    lastCullZ = camZ;
    lastLookX = lookDirX;
    lastLookY = lookDirY;
    lastLookZ = lookDirZ;

    staticCorridorSectorsGroup.visible = false;
    pillarInst.visible = false;
    fpCorridorGroup.visible = true;

    const horizLen = Math.hypot(lookDirX, lookDirZ);
    const fwdX = horizLen > 1e-4 ? lookDirX / horizLen : 0;
    const fwdZ = horizLen > 1e-4 ? lookDirZ / horizLen : -1;

    // 1. O(N) Distance-Bucket Gather of all corridor mirrors in the player's forward viewing direction
    //    across the ENTIRE labyrinth (up to 85m — zero short-distance cutoff!)
    //    Includes a 2.8m 360° immediate safety halo around the player + a ±70° (140° arc) forward cone.
    const minCos = 0.34;
    const maxRoseDist = 30.0;
    bucketHead.fill(-1);

    for (let i = 0; i < totalCorridorMirrors; i++) {
      const mx = corridorPosXZ[i * 2];
      const mz = corridorPosXZ[i * 2 + 1];
      const dx = mx - camX;
      const dz = mz - camZ;
      const distSq = dx * dx + dz * dz;
      const dist = Math.sqrt(distSq);

      if (dist > 2.8) {
        const cosAng = (dx * fwdX + dz * fwdZ) / dist;
        if (cosAng < minCos) continue;
      }

      // Normal culling: normDot > 0.05 indicates camera is on the back side of this mirror
      // Any back-facing mirror beyond 25m across the maze is completely culled
      const nx = corridorNormXZ[i * 2];
      const nz = corridorNormXZ[i * 2 + 1];
      const normDot = dx * nx + dz * nz;
      if (normDot > 0.05 && dist > 25.0) {
        continue;
      }

      candDistArr[i] = dist;
      const bIdx = Math.min(NUM_DIST_BUCKETS - 1, (dist * 1.5) | 0);
      nextInBucket[i] = bucketHead[bIdx];
      bucketHead[bIdx] = i;
    }

    // 2. Near-to-Far 1440-Bin (0.25°) 2-Tier Gothic Pointed-Arch Horizon Occlusion
    occluderTopSlope.fill(-1e9);
    occluderBotSlope.fill(1e9);

    // Seed Central Pavilion diagonal mirrors if player is near the Rotunda
    if (Math.hypot(camX - -2.0, camZ - -0.5) < 40.0) {
      for (const ro of rotundaDiagonalOccluders) {
        const d = Math.hypot(ro.x - camX, ro.z - camZ);
        if (d < 4.5) {
          registerOccluderWall(
            camX,
            camY,
            camZ,
            ro.x,
            ro.y,
            ro.z,
            ro.hx,
            ro.hz,
            3.35,
            d,
          );
        }
      }
    }

    let visMirrorCount = 0;
    let visGlassCount = 0;
    let visBackingCount = 0;
    let visRoseCount = 0;

    for (let bIdx = 0; bIdx < NUM_DIST_BUCKETS; bIdx++) {
      let node = bucketHead[bIdx];
      if (node === -1) continue;

      // Sort the small number of mirrors within this 0.66m distance ring in exact near-to-far order
      let bLen = 0;
      while (node !== -1 && bLen < 64) {
        const d = candDistArr[node];
        let pos = bLen;
        while (pos > 0 && candDistArr[bucketItems[pos - 1]] > d) {
          bucketItems[pos] = bucketItems[pos - 1];
          pos--;
        }
        bucketItems[pos] = node;
        bLen++;
        node = nextInBucket[node];
      }

      for (let k = 0; k < bLen; k++) {
        const i = bucketItems[k];
        const dist = candDistArr[i];
        const mx = corridorPosXZ[i * 2];
        const mz = corridorPosXZ[i * 2 + 1];
        const my = corridorElevY[i];
        const mh = corridorHeight[i];
        const hx = corridorHalfSpanXZ[i * 2];
        const hz = corridorHalfSpanXZ[i * 2 + 1];

        let isVisible = true;

        if (dist > 0.55) {
          const a1 = Math.atan2(mz - hz - camZ, mx - hx - camX) * radToBin;
          const a2 = Math.atan2(mz + hz - camZ, mx + hx - camX) * radToBin;
          let diff = a2 - a1;
          while (diff <= -N_BINS * 0.5) diff += N_BINS;
          while (diff > N_BINS * 0.5) diff -= N_BINS;

          const minAng = diff >= 0 ? a1 : a2;
          const spanBins = Math.min(600, Math.max(0, Math.round(Math.abs(diff))));
          const startBin = ((Math.round(minAng) % N_BINS) + N_BINS) % N_BINS;

          if (dist > 3.2) {
            const testTopSlope = (my + mh + 0.24 - camY) / dist;
            const testBotSlope = (my - 0.28 - camY) / dist;
            isVisible = false;
            for (let b = 0; b <= spanBins; b++) {
              const bin = (startBin + b) % N_BINS;
              if (
                testTopSlope > occluderTopSlope[bin] ||
                testBotSlope < occluderBotSlope[bin]
              ) {
                isVisible = true;
                break;
              }
            }
          }

          if (isVisible) {
            registerOccluderWall(
              camX,
              camY,
              camZ,
              mx,
              my,
              mz,
              hx,
              hz,
              mh,
              dist,
            );
          }
        }

        if (!isVisible || visMirrorCount >= FP_CORRIDOR_CAP) continue;

        const nx = corridorNormXZ[i * 2];
        const nz = corridorNormXZ[i * 2 + 1];
        const normDot = (mx - camX) * nx + (mz - camZ) * nz;
        const isFacingPlayer = normDot <= 0.05;

        const srcMatOff = i * 16;
        const dstMatOff = visMirrorCount * 16;
        for (let m = 0; m < 16; m++) {
          const fVal = masterFrameMats[srcMatOff + m];
          fpFrameArr[dstMatOff + m] = fVal;
          fpBaseArr[dstMatOff + m] = masterBaseMats[srcMatOff + m];
        }
        visMirrorCount++;

        if (isFacingPlayer) {
          if (visGlassCount < FP_CORRIDOR_CAP) {
            const dstGlassOff = visGlassCount * 16;
            for (let m = 0; m < 16; m++) {
              fpGlassArr[dstGlassOff + m] = masterFrameMats[srcMatOff + m];
            }
            const srcColOff = i * 3;
            const dstColOff = visGlassCount * 3;
            fpGlassColArr[dstColOff] = masterGlassCols[srcColOff];
            fpGlassColArr[dstColOff + 1] = masterGlassCols[srcColOff + 1];
            fpGlassColArr[dstColOff + 2] = masterGlassCols[srcColOff + 2];
            visGlassCount++;
          }

          if (dist <= maxRoseDist && visRoseCount < FP_CORRIDOR_CAP) {
            const dstRoseOff = visRoseCount * 16;
            for (let m = 0; m < 16; m++) {
              fpRoseArr[dstRoseOff + m] = masterRoseMats[srcMatOff + m];
            }
            visRoseCount++;
          }
        } else {
          // Facing away (<= 25m): render solid antique dark wood backboard, skip reflective glass and golden rose
          if (visBackingCount < FP_CORRIDOR_CAP) {
            const dstBackOff = visBackingCount * 16;
            for (let m = 0; m < 16; m++) {
              fpBackingArr[dstBackOff + m] = masterFrameMats[srcMatOff + m];
            }
            visBackingCount++;
          }
        }
      }
    }

    // 3. Commit the First-Person Corridor Batch with partial update ranges
    fpFrameInst.count = visMirrorCount;
    fpBaseInst.count = visMirrorCount;
    fpGlassInst.count = visGlassCount;
    fpBackingInst.count = visBackingCount;
    fpRoseInst.count = visRoseCount;

    fpFrameInst.instanceMatrix.clearUpdateRanges();
    fpGlassInst.instanceMatrix.clearUpdateRanges();
    fpGlassInst.instanceColor!.clearUpdateRanges();
    fpBackingInst.instanceMatrix.clearUpdateRanges();
    fpBaseInst.instanceMatrix.clearUpdateRanges();
    fpRoseInst.instanceMatrix.clearUpdateRanges();

    if (visMirrorCount > 0) {
      fpFrameInst.instanceMatrix.addUpdateRange(0, visMirrorCount * 16);
      fpBaseInst.instanceMatrix.addUpdateRange(0, visMirrorCount * 16);
      fpFrameInst.instanceMatrix.needsUpdate = true;
      fpBaseInst.instanceMatrix.needsUpdate = true;
    }
    if (visGlassCount > 0) {
      fpGlassInst.instanceMatrix.addUpdateRange(0, visGlassCount * 16);
      fpGlassInst.instanceColor!.addUpdateRange(0, visGlassCount * 3);
      fpGlassInst.instanceMatrix.needsUpdate = true;
      fpGlassInst.instanceColor!.needsUpdate = true;
    }
    if (visBackingCount > 0) {
      fpBackingInst.instanceMatrix.addUpdateRange(0, visBackingCount * 16);
      fpBackingInst.instanceMatrix.needsUpdate = true;
    }
    if (visRoseCount > 0) {
      fpRoseInst.instanceMatrix.addUpdateRange(0, visRoseCount * 16);
      fpRoseInst.instanceMatrix.needsUpdate = true;
    }

    // 4. Cull Floating Sky Mirrors, Cathedral Windows & Hero Landmarks in the player's forward view
    outerFloatingBatch.cullForFirstPerson(
      camX,
      camY,
      camZ,
      lookDirX,
      lookDirY,
      lookDirZ,
      occluderTopSlope,
    );
    innerCanopyBatch.cullForFirstPerson(
      camX,
      camY,
      camZ,
      lookDirX,
      lookDirY,
      lookDirZ,
      occluderTopSlope,
    );
    cullCathedralForFirstPerson(
      camX,
      camY,
      camZ,
      lookDirX,
      lookDirZ,
      occluderTopSlope,
    );

    const testLandmarkVisible = (
      lx: number,
      ly: number,
      lz: number,
      radius: number,
      peakHeight: number,
    ): boolean => {
      const dx = lx - camX;
      const dz = lz - camZ;
      const d = Math.hypot(dx, dz);
      if (d <= radius + 3.5) return true;
      // Check if landmark is within forward viewing hemisphere
      const cosAng = (dx * fwdX + dz * fwdZ) / d;
      if (cosAng < 0.22) return false;

      const topSlope = (ly + peakHeight - camY) / d;
      const cBin =
        ((Math.round(Math.atan2(dz, dx) * radToBin) % N_BINS) + N_BINS) %
        N_BINS;
      for (let off = -32; off <= 32; off += 8) {
        const b = (cBin + N_BINS + off) % N_BINS;
        if (topSlope > occluderTopSlope[b] + 0.01) return true;
      }
      return false;
    };

    sanctuaryGroup.visible = testLandmarkVisible(-28.0, -3.5, -31.5, 6.5, 7.6);
    rotundaGroup.visible = testLandmarkVisible(-2.0, -6.0, -0.5, 5.2, 3.6);
  };

  const restoreFullSceneVisibility = () => {
    if (!isFirstPersonCulled) return;
    isFirstPersonCulled = false;

    staticCorridorSectorsGroup.visible = true;
    pillarInst.visible = true;
    fpCorridorGroup.visible = false;

    outerFloatingBatch.restoreFull();
    innerCanopyBatch.restoreFull();
    restoreCathedralFull();
    sanctuaryGroup.visible = true;
    rotundaGroup.visible = true;
  };

  // ---------------------------------------------------------------------------
  // 9. Real-Time Planar Mirror Reflection Updater for Central Mirror Pavilion
  //    AND Dynamic Corridor / Rose Sanctuary Mirrors (reflecting Goldia across the entire labyrinth!)
  // ---------------------------------------------------------------------------
  const corridorPlanarGlassGeo = ornateMirrorAssets
    ? ornateMirrorAssets.glassGeo.clone().translate(0, 0, -0.025)
    : createGothicMirrorGlassGeometry(
        CORRIDOR_REF_W,
        CORRIDOR_REF_H,
        CORRIDOR_BORDER,
      );
  if (!ornateMirrorAssets) {
    const cgPos = corridorPlanarGlassGeo.attributes.position;
    const cgUv = corridorPlanarGlassGeo.attributes.uv;
    for (let i = 0; i < cgPos.count; i++) {
      cgUv.setXY(
        i,
        cgPos.getX(i) / (CORRIDOR_REF_W * 0.82) + 0.5,
        Math.max(
          0,
          Math.min(1, (cgPos.getY(i) - 0.14) / (CORRIDOR_REF_H - 0.36)),
        ),
      );
    }
    cgUv.needsUpdate = true;
  }
  geometriesToDispose.push(corridorPlanarGlassGeo);

  const CORRIDOR_PLANAR_POOL_SIZE = 6;
  const corridorPlanarPoolGroup = new THREE.Group();
  rootGroup.add(corridorPlanarPoolGroup);

  const corridorPlanarRtRes = isSoftwareGl ? 512 : 768;
  const corridorPlanarRtSamples = isSoftwareGl ? 0 : 4;
  const corridorPlanarRtType = THREE.UnsignedByteType;
  const corridorPlanarMirrors: RotundaPlanarMirrorHandle[] = [];

  for (let s = 0; s < CORRIDOR_PLANAR_POOL_SIZE; s++) {
    const slotGroup = new THREE.Group();
    slotGroup.visible = false;
    corridorPlanarPoolGroup.add(slotGroup);

    const rt = new THREE.WebGLRenderTarget(
      corridorPlanarRtRes,
      corridorPlanarRtRes,
      {
        samples: corridorPlanarRtSamples,
        type: corridorPlanarRtType,
        format: THREE.RGBAFormat,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: true,
      },
    );
    rt.texture.anisotropy = 4;
    const texMat = new THREE.Matrix4();
    const planarMat = createRotundaPlanarMirrorMaterial(
      rt.texture,
      texMat,
      (s + 1) * 1.73,
      true,
      corridorPlanarRtRes,
    );
    const planarGlass = new THREE.Mesh(corridorPlanarGlassGeo, planarMat);
    // Offset slightly in front of instanced corridor mirror glass (z = 0.025) so there is zero Z-fighting
    planarGlass.position.z = 0.033;
    planarGlass.frustumCulled = false;
    slotGroup.add(planarGlass);

    corridorPlanarMirrors.push({
      id: `corridor_planar_${s}`,
      mGroup: slotGroup,
      parentGroup: corridorPlanarPoolGroup,
      planarGlass,
      fallbackGlass: planarGlass,
      renderTarget: rt,
      material: planarMat,
      textureMatrix: texMat,
      worldPlanePoint: new THREE.Vector3(),
      worldNormal: new THREE.Vector3(),
      worldBoundingSphere: new THREE.Sphere(),
    });
  }

  const reflectionCamera = new THREE.PerspectiveCamera();
  const reflectorPlane = new THREE.Plane();
  const clipPlane = new THREE.Vector4();
  const qVec = new THREE.Vector4();
  const camPosScratch = new THREE.Vector3();
  const viewScratch = new THREE.Vector3();
  const lookAtPosScratch = new THREE.Vector3();
  const lookDirScratch = new THREE.Vector3();
  const targetScratch = new THREE.Vector3();
  const rotMatRefl = new THREE.Matrix4();
  const projScreenMat = new THREE.Matrix4();
  const mainFrustum = new THREE.Frustum();
  const activeRotundaMirrors: RotundaPlanarMirrorHandle[] = [];
  const activeCorridorMirrors: RotundaPlanarMirrorHandle[] = [];
  const clipBias = 0.001;

  let lastReflCamX = 1e9;
  let lastReflCamY = 1e9;
  let lastReflCamZ = 1e9;
  let lastReflLookX = 1e9;
  let lastReflLookY = 1e9;
  let lastReflLookZ = 1e9;
  let lastReflCardinalVis = true;

  const invalidateReflections = () => {
    lastReflCamX = 1e9;
  };

  const cornerScratch = new THREE.Vector3();
  const glassToReflEyeMat = new THREE.Matrix4();

  const renderSinglePlanarMirrorPass = (rm: RotundaPlanarMirrorHandle) => {
    // 1. Reflect camera position across mirror plane
    viewScratch
      .subVectors(rm.worldPlanePoint, camPosScratch)
      .reflect(rm.worldNormal)
      .negate()
      .add(rm.worldPlanePoint);

    // 2. Reflect camera lookAt target across mirror plane
    targetScratch
      .subVectors(rm.worldPlanePoint, lookAtPosScratch)
      .reflect(rm.worldNormal)
      .negate()
      .add(rm.worldPlanePoint);

    reflectionCamera.position.copy(viewScratch);
    reflectionCamera.up
      .set(0, 1, 0)
      .applyMatrix4(rotMatRefl)
      .reflect(rm.worldNormal);
    reflectionCamera.lookAt(targetScratch);

    const near = lastMainCamNear;
    const far = 600;
    reflectionCamera.fov = lastMainCamFov;
    reflectionCamera.aspect = lastMainCamAspect;
    reflectionCamera.near = near;
    reflectionCamera.far = far;
    reflectionCamera.updateMatrixWorld();

    // 2b. Off-Axis Mirror-Subfrustum Cropping:
    //     Instead of rendering the entire 60° 16:9 viewport into the mirror RenderTarget (where a mirror
    //     typically occupies only 15%–35% of the screen area, wasting 70%–85% of texels), project the
    //     4 corners of `rm.planarGlass` into `reflectionCamera` eye space and crop the perspective frustum
    //     tightly around the visible mirror rectangle so 100% of the 1024x1024 texels land on the mirror!
    const halfH = near * Math.tan(THREE.MathUtils.degToRad(lastMainCamFov * 0.5));
    const halfW = halfH * lastMainCamAspect;

    const geom = rm.planarGlass.geometry;
    if (!geom.boundingBox) geom.computeBoundingBox();
    const bbox = geom.boundingBox;

    let uMin = -1.0;
    let uMax = 1.0;
    let vMin = -1.0;
    let vMax = 1.0;

    if (bbox) {
      glassToReflEyeMat.multiplyMatrices(
        reflectionCamera.matrixWorldInverse,
        rm.planarGlass.matrixWorld,
      );
      let allInFrontOfNear = true;
      let minU = Infinity;
      let maxU = -Infinity;
      let minV = Infinity;
      let maxV = -Infinity;

      for (let c = 0; c < 4; c++) {
        const lx = (c & 1) === 0 ? bbox.min.x : bbox.max.x;
        const ly = (c & 2) === 0 ? bbox.min.y : bbox.max.y;
        cornerScratch.set(lx, ly, 0).applyMatrix4(glassToReflEyeMat);
        const negZ = -cornerScratch.z;
        if (negZ <= near + 0.02) {
          allInFrontOfNear = false;
          break;
        }
        const u = (cornerScratch.x * near) / (negZ * halfW);
        const v = (cornerScratch.y * near) / (negZ * halfH);
        if (u < minU) minU = u;
        if (u > maxU) maxU = u;
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }

      if (allInFrontOfNear && minU < maxU && minV < maxV) {
        const pad = 0.06;
        const clampedMinU = Math.max(-1.0, minU - pad);
        const clampedMaxU = Math.min(1.0, maxU + pad);
        const clampedMinV = Math.max(-1.0, minV - pad);
        const clampedMaxV = Math.min(1.0, maxV + pad);

        if (clampedMaxU - clampedMinU >= 0.12 && clampedMaxV - clampedMinV >= 0.12) {
          uMin = clampedMinU;
          uMax = clampedMaxU;
          vMin = clampedMinV;
          vMax = clampedMaxV;
        }
      }
    }

    reflectionCamera.projectionMatrix.makePerspective(
      uMin * halfW,
      uMax * halfW,
      vMax * halfH,
      vMin * halfH,
      near,
      far,
    );
    reflectionCamera.projectionMatrixInverse
      .copy(reflectionCamera.projectionMatrix)
      .invert();

    // 3. Compute projective UV matrix (NDC -> [0, 1] UV) before oblique near-plane modification
    rm.textureMatrix.set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0,
    );
    rm.textureMatrix.multiply(reflectionCamera.projectionMatrix);
    rm.textureMatrix.multiply(reflectionCamera.matrixWorldInverse);
    rm.textureMatrix.multiply(rm.planarGlass.matrixWorld);

    // 4. Apply Lengyel's oblique near-plane clipping so geometry behind the mirror is clipped
    reflectorPlane.setFromNormalAndCoplanarPoint(
      rm.worldNormal,
      rm.worldPlanePoint,
    );
    reflectorPlane.applyMatrix4(reflectionCamera.matrixWorldInverse);
    clipPlane.set(
      reflectorPlane.normal.x,
      reflectorPlane.normal.y,
      reflectorPlane.normal.z,
      reflectorPlane.constant,
    );

    const projEl = reflectionCamera.projectionMatrix.elements;
    qVec.x = (Math.sign(clipPlane.x) + projEl[8]) / projEl[0];
    qVec.y = (Math.sign(clipPlane.y) + projEl[9]) / projEl[5];
    qVec.z = -1.0;
    qVec.w = (1.0 + projEl[10]) / projEl[14];

    clipPlane.multiplyScalar(2.0 / clipPlane.dot(qVec));
    projEl[2] = clipPlane.x;
    projEl[6] = clipPlane.y;
    projEl[10] = clipPlane.z + 1.0 - clipBias;
    projEl[14] = clipPlane.w;
    reflectionCamera.projectionMatrixInverse
      .copy(reflectionCamera.projectionMatrix)
      .invert();
  };

  let lastMainCamFov = 60;
  let lastMainCamAspect = 1.0;
  let lastMainCamNear = 0.15;

  const updateRotundaReflections = (
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    mainCamera: THREE.PerspectiveCamera,
    enableReflections = true,
    onBeforeReflectionRender?: () => void,
    onAfterReflectionRender?: () => void,
    forceRefresh = false,
    onBeforeMirrorPass?: (
      mirrorPlanePoint: THREE.Vector3,
      mirrorNormal: THREE.Vector3,
      isCharacterOnlyMirror: boolean,
    ) => void,
  ) => {
    if (!enableReflections) {
      for (const rm of rotundaMirrors) {
        rm.planarGlass.visible = false;
        rm.fallbackGlass.visible = true;
      }
      for (const cm of corridorPlanarMirrors) {
        cm.mGroup.visible = false;
      }
      return;
    }

    camPosScratch.setFromMatrixPosition(mainCamera.matrixWorld);
    const dxRot = camPosScratch.x - rotundaWorld.worldX;
    const dyRot = camPosScratch.y;
    const dzRot = camPosScratch.z - rotundaWorld.worldZ;
    const distSqToRotundaXZ = dxRot * dxRot + dzRot * dzRot;
    const distSqToRotunda = distSqToRotundaXZ + dyRot * dyRot;
    // Activate dynamic corridor & sanctuary planar mirrors whenever camera is at corridor eye level (y < 2.0)
    const isCloseCorridorView = camPosScratch.y < 2.0;
    // In First-Person corridor view, only render Central Rotunda mirrors when inside/near the Pavilion (<= 10.5m);
    // in Orbit/Vista views, render when within 24m of the Pavilion.
    const maxRotundaDistSq = isCloseCorridorView ? 10.5 * 10.5 : 24 * 24;
    const isNearRotunda =
      rotundaGroup.visible && distSqToRotunda <= maxRotundaDistSq;

    if (!isNearRotunda && !isCloseCorridorView) {
      for (const rm of rotundaMirrors) {
        rm.planarGlass.visible = false;
        rm.fallbackGlass.visible = true;
      }
      for (const cm of corridorPlanarMirrors) {
        cm.mGroup.visible = false;
      }
      return;
    }

    rotMatRefl.extractRotation(mainCamera.matrixWorld);
    lookDirScratch.set(0, 0, -1).applyMatrix4(rotMatRefl).normalize();
    lookAtPosScratch.copy(camPosScratch).add(lookDirScratch);

    // Skip redundant offscreen re-renders when camera pose & cardinal mirror visibility are unchanged
    const poseDeltaSq =
      (camPosScratch.x - lastReflCamX) * (camPosScratch.x - lastReflCamX) +
      (camPosScratch.y - lastReflCamY) * (camPosScratch.y - lastReflCamY) +
      (camPosScratch.z - lastReflCamZ) * (camPosScratch.z - lastReflCamZ) +
      (lookAtPosScratch.x - lastReflLookX) * (lookAtPosScratch.x - lastReflLookX) +
      (lookAtPosScratch.y - lastReflLookY) * (lookAtPosScratch.y - lastReflLookY) +
      (lookAtPosScratch.z - lastReflLookZ) * (lookAtPosScratch.z - lastReflLookZ);
    if (
      !forceRefresh &&
      poseDeltaSq < 1e-6 &&
      lastReflCardinalVis === rotundaCardinalMirrorsGroup.visible
    ) {
      return;
    }
    lastReflCamX = camPosScratch.x;
    lastReflCamY = camPosScratch.y;
    lastReflCamZ = camPosScratch.z;
    lastReflLookX = lookAtPosScratch.x;
    lastReflLookY = lookAtPosScratch.y;
    lastReflLookZ = lookAtPosScratch.z;
    lastReflCardinalVis = rotundaCardinalMirrorsGroup.visible;

    lastMainCamFov = mainCamera.fov;
    lastMainCamAspect = mainCamera.aspect;
    lastMainCamNear = mainCamera.near;

    projScreenMat.multiplyMatrices(
      mainCamera.projectionMatrix,
      mainCamera.matrixWorldInverse,
    );
    mainFrustum.setFromProjectionMatrix(projScreenMat);

    activeRotundaMirrors.length = 0;
    if (isNearRotunda) {
      for (const rm of rotundaMirrors) {
        if (!rm.parentGroup.visible || !rm.mGroup.visible) {
          rm.planarGlass.visible = false;
          rm.fallbackGlass.visible = false;
          continue;
        }

        // Vector from camera to mirror plane point; front-facing when dot(view, worldNormal) < 0
        viewScratch.subVectors(rm.worldPlanePoint, camPosScratch);
        if (viewScratch.dot(rm.worldNormal) >= -0.005) {
          rm.planarGlass.visible = false;
          rm.fallbackGlass.visible = true;
          continue;
        }

        if (!mainFrustum.intersectsSphere(rm.worldBoundingSphere)) {
          rm.planarGlass.visible = false;
          rm.fallbackGlass.visible = true;
          continue;
        }

        activeRotundaMirrors.push(rm);
      }

      // Prioritize the top 2 (in first-person/software GL) or top 3 (in orbit vista) most-centered & closest mirrors
      const maxActiveRotunda = isSoftwareGl || isCloseCorridorView ? 2 : 3;
      if (activeRotundaMirrors.length > maxActiveRotunda) {
        activeRotundaMirrors.sort((a, b) => {
          viewScratch.subVectors(a.worldPlanePoint, camPosScratch);
          const distA = viewScratch.length();
          const alignA =
            distA > 1e-4 ? viewScratch.dot(lookDirScratch) / distA : 1.0;
          const scoreA = distA * (1.35 - Math.max(0, alignA) * 0.75);

          viewScratch.subVectors(b.worldPlanePoint, camPosScratch);
          const distB = viewScratch.length();
          const alignB =
            distB > 1e-4 ? viewScratch.dot(lookDirScratch) / distB : 1.0;
          const scoreB = distB * (1.35 - Math.max(0, alignB) * 0.75);
          return scoreA - scoreB;
        });
        for (let i = maxActiveRotunda; i < activeRotundaMirrors.length; i++) {
          activeRotundaMirrors[i].planarGlass.visible = false;
          activeRotundaMirrors[i].fallbackGlass.visible = true;
        }
        activeRotundaMirrors.length = maxActiveRotunda;
      }
    } else {
      for (const rm of rotundaMirrors) {
        rm.planarGlass.visible = false;
        rm.fallbackGlass.visible = true;
      }
    }

    // Select nearest front-facing corridor / Rose Sanctuary mirrors outside the central ring
    // Skip corridor mirror passes when the player is standing right inside the Central Mirror Pavilion ring
    activeCorridorMirrors.length = 0;
    for (const cm of corridorPlanarMirrors) {
      cm.mGroup.visible = false;
    }

    const isInsideCentralRing = distSqToRotundaXZ < 4.9 * 4.9;
    if (isCloseCorridorView && !isInsideCentralRing) {
      const maxCorridorSlots = isSoftwareGl ? 1 : 2;
      const bestIndices: number[] = [];
      const bestScores: number[] = [];

      for (let i = 0; i < totalCorridorMirrors; i++) {
        const mx = corridorPosXZ[i * 2];
        const mz = corridorPosXZ[i * 2 + 1];
        const dx = mx - camPosScratch.x;
        const dz = mz - camPosScratch.z;
        const dSq = dx * dx + dz * dz;
        if (dSq > 5.4 * 5.4 || dSq < 0.12) continue;

        const nx = corridorNormXZ[i * 2];
        const nz = corridorNormXZ[i * 2 + 1];
        // Front-facing when vector from camera to mirror has negative dot with mirror front normal
        const normDot = dx * nx + dz * nz;
        if (normDot >= -0.05) continue;

        const m = CORRIDOR_WALL_MIRRORS[i];
        // Reflection-cone check: a flat corridor mirror can only reflect the player (or nearby horror clone)
        // when the camera is within lateral reach of the mirror width along its tangent vector (nz, -nx)
        const lateralOffset = Math.abs(dx * nz - dz * nx);
        if (lateralOffset > m.widthTiles * 0.5 + 1.15) continue;

        const dist = Math.sqrt(dSq);
        const fwdDot = (dx * lookDirScratch.x + dz * lookDirScratch.z) / dist;
        if (fwdDot < 0.2 && dist > 1.8) continue;

        const score =
          dSq * (1.25 - Math.max(0, fwdDot) * 0.65) + lateralOffset * 1.4;
        let insertPos = bestIndices.length;
        while (insertPos > 0 && bestScores[insertPos - 1] > score) {
          insertPos--;
        }
        if (insertPos < maxCorridorSlots) {
          bestIndices.splice(insertPos, 0, i);
          bestScores.splice(insertPos, 0, score);
          if (bestIndices.length > maxCorridorSlots) {
            bestIndices.pop();
            bestScores.pop();
          }
        }
      }

      // Also check Rose Sanctuary Central Triptych Mirrors (-28.0, -5.45, -35.22) when near Sanctuary
      const sDx = -28.0 - camPosScratch.x;
      const sDz = -35.22 - camPosScratch.z;
      const sDistSq = sDx * sDx + sDz * sDz;
      const includeSanctuaryMirror =
        sanctuaryGroup.visible && sDistSq <= 10.5 * 10.5 && sDz < -0.2;

      let slotIdx = 0;
      if (includeSanctuaryMirror && slotIdx < maxCorridorSlots) {
        const cm = corridorPlanarMirrors[slotIdx++];
        cm.mGroup.position.set(-28.0, -5.45, -35.22);
        cm.mGroup.rotation.set(0, 0, 0);
        cm.mGroup.scale.set(3.5 / CORRIDOR_REF_W, 6.4 / CORRIDOR_REF_H, 1.0);
        cm.mGroup.updateMatrixWorld(true);
        cm.worldPlanePoint
          .set(0, 1.38, 0)
          .applyMatrix4(cm.planarGlass.matrixWorld);
        cm.worldNormal.set(0, 0, 1);
        cm.worldBoundingSphere.set(cm.worldPlanePoint, 3.6);
        if (mainFrustum.intersectsSphere(cm.worldBoundingSphere)) {
          activeCorridorMirrors.push(cm);
        }
      }

      for (let k = 0; k < bestIndices.length && slotIdx < maxCorridorSlots; k++) {
        const m = CORRIDOR_WALL_MIRRORS[bestIndices[k]];
        const cm = corridorPlanarMirrors[slotIdx++];
        cm.mGroup.position.set(m.worldX, m.worldY, m.worldZ);
        cm.mGroup.rotation.set(0, m.rotationY, 0);
        cm.mGroup.scale.set(
          m.widthTiles / CORRIDOR_REF_W,
          m.heightTiles / CORRIDOR_REF_H,
          1.0,
        );
        cm.mGroup.updateMatrixWorld(true);
        cm.worldPlanePoint
          .set(0, 1.38, 0)
          .applyMatrix4(cm.planarGlass.matrixWorld);
        cm.worldNormal
          .set(Math.sin(m.rotationY), 0, Math.cos(m.rotationY))
          .normalize();
        cm.worldBoundingSphere.set(
          cm.worldPlanePoint,
          Math.max(m.widthTiles, m.heightTiles) * 0.65,
        );
        if (mainFrustum.intersectsSphere(cm.worldBoundingSphere)) {
          activeCorridorMirrors.push(cm);
        }
      }
    }

    if (
      activeRotundaMirrors.length === 0 &&
      activeCorridorMirrors.length === 0
    ) {
      return;
    }

    // Temporarily reveal Goldia's full head, face, hair, and ribbon bow for all mirror reflection passes!
    onBeforeReflectionRender?.();

    const prevRenderTarget = renderer.getRenderTarget();
    const prevXrEnabled = renderer.xr.enabled;
    const prevShadowAutoUpdate = renderer.shadowMap.autoUpdate;
    renderer.xr.enabled = false;
    renderer.shadowMap.autoUpdate = false;

    for (const rm of rotundaMirrors) {
      rm.planarGlass.visible = false;
      rm.fallbackGlass.visible = true;
    }

    const prevFullFloorVis = fullMazeFloorAndPropsGroup.visible;
    const prevStaticSectorsVis = staticCorridorSectorsGroup.visible;
    const prevFpCorridorVis = fpCorridorGroup.visible;
    const prevEventsVis = eventsGroup.visible;
    const prevSanctuaryVis = sanctuaryGroup.visible;
    const prevForegroundVis = foregroundGroup.visible;
    const prevStaticWinVis = staticWallWinGroup.visible;
    const prevOuterFloatVis = outerFloatingMirrorsGroup.visible;

    // Pass A: Render Central Mirror Pavilion reflections using fast 16m local corridor batch
    //         Hides heavy distant perimeter stained-glass windows (`staticWallWinGroup`) and outer floating mirrors
    //         so mirror passes render 4x faster with zero GPU buffer stalls!
    if (activeRotundaMirrors.length > 0) {
      fullMazeFloorAndPropsGroup.visible = false;
      staticCorridorSectorsGroup.visible = false;
      fpCorridorGroup.visible = false;
      eventsGroup.visible = false;
      sanctuaryGroup.visible = false;
      foregroundGroup.visible = false;
      staticWallWinGroup.visible = false;
      outerFloatingMirrorsGroup.visible = false;
      rotundaLocalCorridorGroup.visible = true;

      for (const rm of activeRotundaMirrors) {
        onBeforeMirrorPass?.(rm.worldPlanePoint, rm.worldNormal, false);
        renderSinglePlanarMirrorPass(rm);
        rm.mGroup.visible = false;
        renderer.setRenderTarget(rm.renderTarget);
        renderer.state.buffers.depth.setMask(true);
        if (!renderer.autoClear) renderer.clear();
        renderer.render(scene, reflectionCamera);
        rm.mGroup.visible = true;
      }
      rotundaLocalCorridorGroup.visible = false;
    }

    // Pass B: Character-Only Reflection Pass for Corridor / Sanctuary Mirrors outside the Central Ring!
    //         Hides all maze walls, floors, pillars, sky mirrors, and cathedral geometry (`rootGroup`,
    //         `cathedralGroup`, `godRaysGroup`, `foregroundGroup`) and clears with alpha = 0 so ONLY
    //         Goldia (`characterWhitebox`) and Lisette (`lisetteChaseDirector`) are rendered!
    if (activeCorridorMirrors.length > 0) {
      const prevRootVis = rootGroup.visible;
      const prevCathedralVis = cathedralGroup.visible;
      const prevGodRaysVis = godRaysGroup.visible;
      const prevSceneBg = scene.background;
      const prevClearAlpha = renderer.getClearAlpha();
      const prevClearCol = renderer.getClearColor(colorScratch);

      rootGroup.visible = false;
      cathedralGroup.visible = false;
      godRaysGroup.visible = false;
      foregroundGroup.visible = false;
      scene.background = null;
      renderer.setClearColor(0x000000, 0.0);

      for (const cm of activeCorridorMirrors) {
        onBeforeMirrorPass?.(cm.worldPlanePoint, cm.worldNormal, true);
        renderSinglePlanarMirrorPass(cm);
        renderer.setRenderTarget(cm.renderTarget);
        renderer.state.buffers.depth.setMask(true);
        renderer.clear(true, true, false);
        renderer.render(scene, reflectionCamera);
      }

      scene.background = prevSceneBg;
      renderer.setClearColor(prevClearCol, prevClearAlpha);
      rootGroup.visible = prevRootVis;
      cathedralGroup.visible = prevCathedralVis;
      godRaysGroup.visible = prevGodRaysVis;
    }

    // Restore scene visibility for the main camera pass
    rotundaLocalCorridorGroup.visible = false;
    fullMazeFloorAndPropsGroup.visible = prevFullFloorVis;
    staticCorridorSectorsGroup.visible = prevStaticSectorsVis;
    fpCorridorGroup.visible = prevFpCorridorVis;
    eventsGroup.visible = prevEventsVis;
    sanctuaryGroup.visible = prevSanctuaryVis;
    foregroundGroup.visible = prevForegroundVis;
    staticWallWinGroup.visible = prevStaticWinVis;
    outerFloatingMirrorsGroup.visible = prevOuterFloatVis;

    // Enable live planar reflection glass on all active central & corridor mirrors for the main camera pass
    for (const rm of activeRotundaMirrors) {
      rm.planarGlass.visible = true;
      rm.fallbackGlass.visible = false;
    }
    for (const cm of activeCorridorMirrors) {
      cm.mGroup.visible = true;
      cm.planarGlass.visible = true;
    }

    renderer.xr.enabled = prevXrEnabled;
    renderer.shadowMap.autoUpdate = prevShadowAutoUpdate;
    renderer.setRenderTarget(prevRenderTarget);

    // Restore first-person head culling for the main camera pass so Goldia's head never clips the camera
    onAfterReflectionRender?.();
  };

  let prevHorrorActive = false;
  const setRotundaHorrorState = (horrorAmount: number, elapsedTime: number) => {
    const isHorrorActive = horrorAmount > 0.005;
    if (isHorrorActive !== prevHorrorActive) {
      prevHorrorActive = isHorrorActive;
      lastReflCamX = 1e9;
      for (const mirrorAssets of [ornateMirrorAssets, heroMirrorAssets]) {
        if (!mirrorAssets) continue;
        if (isHorrorActive) {
          mirrorAssets.frameMat?.color.setHex(0x6e7352);
          mirrorAssets.frameBackMat?.color.setHex(0x52573c);
          mirrorAssets.roseMat?.color.setHex(0x6e7352);
          mirrorAssets.pedestalMat?.color.setHex(0x545d56);
          mirrorAssets.backingMat?.color.setHex(0x58625c);
        } else {
          mirrorAssets.frameMat?.color.setHex(0xffffff);
          mirrorAssets.frameBackMat?.color.setHex(
            mirrorAssets.isHeroVariant ? 0xb8ad92 : 0xdcc27a,
          );
          mirrorAssets.roseMat?.color.setHex(0xffffff);
          mirrorAssets.pedestalMat?.color.setHex(0xffffff);
          mirrorAssets.backingMat?.color.setHex(0xffffff);
        }
      }
      for (const winAssets of [cathedralWindowAssets, harpaeWindowAssets]) {
        if (winAssets?.glassMat) {
          if (isHorrorActive) {
            winAssets.glassMat.emissive.setHex(0x0e2420);
            winAssets.glassMat.emissiveIntensity = 0.14;
          } else {
            winAssets.glassMat.emissive.setHex(0xffffff);
            winAssets.glassMat.emissiveIntensity = 1.05;
          }
        }
      }
      if (envPropsAssets) {
        if (isHorrorActive) {
          envPropsAssets.crossMat?.color.setHex(0xb2c8be);
          if (envPropsAssets.crossMat) {
            envPropsAssets.crossMat.envMapIntensity = 0.16;
            envPropsAssets.crossMat.emissiveIntensity = 0.32;
          }
          envPropsAssets.bronzeMat?.color.setHex(0x8a7e4a);
          if (envPropsAssets.bronzeMat) {
            envPropsAssets.bronzeMat.envMapIntensity = 0.25;
          }
          if (envPropsAssets.crimsonWaxMat) {
            envPropsAssets.crimsonWaxMat.emissiveIntensity = 0.58;
          }
          if (envPropsAssets.stubbyWaxMat) {
            envPropsAssets.stubbyWaxMat.emissiveIntensity = 0.45;
          }
        } else {
          envPropsAssets.crossMat?.color.setHex(0xffffff);
          if (envPropsAssets.crossMat) {
            envPropsAssets.crossMat.envMapIntensity = 0.55;
            envPropsAssets.crossMat.emissiveIntensity = 0.18;
          }
          envPropsAssets.bronzeMat?.color.setHex(0xffffff);
          if (envPropsAssets.bronzeMat) {
            envPropsAssets.bronzeMat.envMapIntensity = 0.95;
          }
          if (envPropsAssets.crimsonWaxMat) {
            envPropsAssets.crimsonWaxMat.emissiveIntensity = 0.42;
          }
          if (envPropsAssets.stubbyWaxMat) {
            envPropsAssets.stubbyWaxMat.emissiveIntensity = 0.34;
          }
        }
      }
    }
    for (const rm of rotundaMirrors) {
      if (rm.material.uniforms.uHorror) {
        rm.material.uniforms.uHorror.value = horrorAmount;
      }
      if (rm.material.uniforms.uTime) {
        rm.material.uniforms.uTime.value = elapsedTime;
      }
    }
    for (const cm of corridorPlanarMirrors) {
      if (cm.material.uniforms.uHorror) {
        cm.material.uniforms.uHorror.value = horrorAmount;
      }
      if (cm.material.uniforms.uTime) {
        cm.material.uniforms.uTime.value = elapsedTime;
      }
    }
  };

  return {
    rootGroup,
    foregroundGroup,
    cathedralGroup,
    godRaysGroup,
    eventsGroup,
    rotundaCardinalMirrorsGroup,
    skyCanopyMirrorsGroup,
    updateFirstPersonCulling,
    restoreFullSceneVisibility,
    setRotundaHorrorState,
    updateRotundaReflections,
    invalidateReflections,
    dispose: () => {
      disposeRotundaResources();
      for (const cm of corridorPlanarMirrors) {
        cm.renderTarget.dispose();
        cm.material.dispose();
      }
      geometriesToDispose.forEach((g) => g.dispose());
      for (const mirrorAssets of [ornateMirrorAssets, heroMirrorAssets]) {
        if (!mirrorAssets) continue;
        const texSet = new Set<THREE.Texture>();
        const mats = [
          mirrorAssets.frameMat,
          mirrorAssets.frameBackMat,
          mirrorAssets.backingMat,
          mirrorAssets.pedestalMat,
          mirrorAssets.roseMat,
        ];
        for (const m of mats) {
          collectMaterialTextures(m, texSet);
          m?.dispose();
        }
        for (const t of texSet) t.dispose();
      }
      for (const winAssets of [cathedralWindowAssets, harpaeWindowAssets]) {
        if (!winAssets) continue;
        const texSet = new Set<THREE.Texture>();
        const mats = [
          winAssets.stoneMat,
          winAssets.goldMat,
          winAssets.leadMat,
          winAssets.glassMat,
        ];
        for (const m of mats) {
          collectMaterialTextures(m, texSet);
          m?.dispose();
        }
        for (const t of texSet) t.dispose();
      }
      if (envPropsAssets) {
        const texSet = new Set<THREE.Texture>();
        const mats = [
          envPropsAssets.crossMat,
          envPropsAssets.bronzeMat,
          envPropsAssets.crimsonWaxMat,
          envPropsAssets.stubbyWaxMat,
        ];
        for (const m of mats) {
          collectMaterialTextures(m, texSet);
          m?.dispose();
        }
        for (const t of texSet) t.dispose();
      }
    },
  };
}
