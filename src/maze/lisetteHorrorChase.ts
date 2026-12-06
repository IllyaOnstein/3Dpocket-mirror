/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Lisette Horror Mirror Emergence & Unidirectional Chase Director (`lisetteHorrorChase.ts`).
 *
 * Implements the horror chase gameplay mechanics for Speculum Noctis:
 * 1. Multiple Lisette apparitions (2 to 3 clones per wave) emerge staggered (~1.0s apart)
 *    from nearby corridor mirrors strictly in ONE direction (preferring the player's forward view
 *    so the player sees them climbing out of the mirror, and never surrounding/pincering the player).
 * 2. Mirror Emergence Choreography (`0.90s`):
 *    - Target mirror bursts with a crimson-amethyst fracture portal ripple and glass crack SFX.
 *    - Lisette leans out from inside the mirror glass (`-0.18m` behind mirror surface) onto the
 *      walkable corridor floor (`+0.54m` in front of mirror), scaling smoothly to 1.0.
 * 3. Unidirectional Pursuit (`chasing`):
 *    - Runs toward the player at `LISETTE_CHASE_SPEED = 4.62 m/s` (slightly slower than
 *      `PLAYER_WALK_SPEED = 5.4 m/s`, giving intense pressure while remaining escapable).
 *    - Uses `resolveFirstPersonStep` corridor wall sliding + lateral boid separation (`0.68m`)
 *      so multiple chasing Lisettes remain visually distinct side-by-side or staggered.
 *    - Drives the 25-bone `run` gait animation with spatialized Mary-Jane heel footsteps.
 * 4. Instant Contact Vanish & Repeat Cooldown (`5.0s .. 8.0s`):
 *    - On touching the player (`distance <= 0.78m`), Lisette immediately vanishes in a burst
 *      of crimson mirror shards, triggering a mirror-shatter audio shock, dark-crimson screen
 *      flash, and camera shake impulse.
 *    - After the wave concludes, waits `5.0s .. 8.0s` before emerging from mirrors again.
 */

import * as THREE from "three";
import {
  CORRIDOR_WALL_MIRRORS,
  CENTRAL_ROTUNDA_MIRROR_SPECS,
  LANDMARKS,
} from "./labyrinthData";
import {
  PLAYER_WALK_SPEED,
  resolveFirstPersonStep,
  getCharacterGroundHeight,
  findNearestWalkableWorldPos,
} from "./firstPersonController";
import {
  buildCharacterWhitebox,
  BuiltCharacterWhitebox,
  evaluateCharacterGaitPose,
  CharacterSkeletalPose,
  EulerTriplet,
} from "./characterWhitebox";
import { attachLisetteVrmToRig } from "./vrmLisetteLoader";
import { HorrorSoundEngine, LisetteCloneHudInfo } from "./horrorAudioEngine";

/** Maximum simultaneous Lisette apparitions in the object pool */
export const MAX_LISETTE_CLONES = 3;

/**
 * Lisette's pursuit running speed in meters/second.
 * Calibrated slightly slower (~14.5% slower) than `PLAYER_WALK_SPEED` (5.4 m/s).
 */
export const LISETTE_CHASE_SPEED = 4.62;

/** Individual clone speed multipliers so 2-3 clones form a natural staggered pack, all < PLAYER_WALK_SPEED */
const CLONE_SPEED_FACTORS: readonly number[] = [1.02, 0.98, 0.94];

/** Contact radius (meters) at which Lisette immediately shatters and vanishes upon touching the player */
export const LISETTE_CONTACT_RADIUS = 0.78;

/** Collision footprint radius (meters) for corridor wall sliding */
export const LISETTE_COLLISION_RADIUS = 0.2;

/** Duration (seconds) of the mirror emergence animation */
export const LISETTE_EMERGE_DURATION = 0.9;

/** Stagger delay (seconds) between successive Lisettes emerging in the same wave */
export const LISETTE_STAGGER_DELAY = 0.95;

/** Maximum chase duration (seconds) before a clone dissolves if the player escapes far away */
export const LISETTE_MAX_CHASE_DURATION = 14.5;

/** Maximum distance (meters) before an outrun clone dissolves back into the mirrors */
export const LISETTE_MAX_CHASE_DISTANCE = 18.5;

/** Cooldown window (seconds) between scare waves */
export const LISETTE_COOLDOWN_MIN_SEC = 5.0;
export const LISETTE_COOLDOWN_MAX_SEC = 8.0;

/**
 * Duration of OLD_eveningstroll-intro_bba2bd54.mp3 (~6.71s) played twice before
 * Lisette's first mirror emergence wave begins (~13.43s).
 */
export const LISETTE_INITIAL_EMERGE_DELAY_SEC = 6.713469 * 2;

export interface CandidateSpawnMirror {
  id: string;
  worldX: number;
  worldY: number;
  worldZ: number;
  rotationY: number;
  normalX: number;
  normalZ: number;
  emergeFloorX: number;
  emergeFloorZ: number;
}

/**
 * Precomputed list of all candidate labyrinth mirrors (815 corridor mirrors + 8 central rotunda mirrors)
 * with their inward corridor normal `(normalX, normalZ)` and walkable floor landing coordinates.
 */
export const ALL_CANDIDATE_SPAWN_MIRRORS: readonly CandidateSpawnMirror[] =
  (() => {
    const list: CandidateSpawnMirror[] = [];

    for (let i = 0; i < CORRIDOR_WALL_MIRRORS.length; i++) {
      const m = CORRIDOR_WALL_MIRRORS[i];
      const nx = Math.sin(m.rotationY);
      const nz = Math.cos(m.rotationY);
      const floorPos = findNearestWalkableWorldPos(
        m.worldX + nx * 0.54,
        m.worldZ + nz * 0.54,
      );
      list.push({
        id: `corridor_${m.id}`,
        worldX: m.worldX,
        worldY: m.worldY,
        worldZ: m.worldZ,
        rotationY: m.rotationY,
        normalX: nx,
        normalZ: nz,
        emergeFloorX: floorPos.worldX,
        emergeFloorZ: floorPos.worldZ,
      });
    }

    const rot = LANDMARKS.centralPavilion.world;
    for (let i = 0; i < CENTRAL_ROTUNDA_MIRROR_SPECS.length; i++) {
      const rm = CENTRAL_ROTUNDA_MIRROR_SPECS[i];
      const wx = rot.worldX + rm.x;
      const wz = rot.worldZ + rm.z;
      const nx = Math.sin(rm.rotY);
      const nz = Math.cos(rm.rotY);
      const wy = getCharacterGroundHeight(wx, wz);
      list.push({
        id: `rotunda_${rm.id}`,
        worldX: wx,
        worldY: wy,
        worldZ: wz,
        rotationY: rm.rotY,
        normalX: nx,
        normalZ: nz,
        emergeFloorX: wx + nx * 0.65,
        emergeFloorZ: wz + nz * 0.65,
      });
    }

    return list;
  })();

export interface UnidirectionalMirrorWave {
  /** Unit direction vector `(dirX, dirZ)` from player toward the chosen mirror cluster */
  waveDirX: number;
  waveDirZ: number;
  /** Human-readable direction label for HUD */
  directionLabel: string;
  /** 2 to 3 mirrors strictly within the same directional cone from the player */
  mirrors: CandidateSpawnMirror[];
}

function describeWaveDirection(
  dirX: number,
  dirZ: number,
  fwdX: number,
  fwdZ: number,
): string {
  const dotFwd = dirX * fwdX + dirZ * fwdZ;
  const compass =
    Math.abs(dirZ) >= Math.abs(dirX)
      ? dirZ < 0
        ? "北侧"
        : "南侧"
      : dirX > 0
        ? "东侧"
        : "西侧";
  if (dotFwd >= 0.45) {
    return `视野前方 · ${compass}镜廊`;
  }
  return `同向${compass}镜廊`;
}

/**
 * Selects 2 to 3 nearby mirrors (`3.2m .. 12.5m` from player) that lie strictly in ONE
 * directional cone from `(playerX, playerZ)` so Lisette clones never surround the player.
 * Prioritizes mirrors in the player's forward field of view `(lookDirX, lookDirZ)` so
 * the player witnesses Lisette climbing out of the mirror glass ahead.
 */
export function selectUnidirectionalWaveMirrors(
  playerX: number,
  playerZ: number,
  lookDirX: number,
  lookDirZ: number,
  desiredCount = 3,
): UnidirectionalMirrorWave {
  const count = Math.max(2, Math.min(MAX_LISETTE_CLONES, desiredCount));
  const normLookLen = Math.hypot(lookDirX, lookDirZ);
  const fwdX = normLookLen > 1e-4 ? lookDirX / normLookLen : 0;
  const fwdZ = normLookLen > 1e-4 ? lookDirZ / normLookLen : -1;

  // Detect if player is inside the Central Mirror Pavilion ring (~4.55m radius);
  // the 8 rotunda mirrors around the perimeter are opaque from inside to the outer corridors,
  // so waves inside the pavilion must emerge from the visible inner rotunda mirrors (`dist >= 1.65m`).
  const rotCenter = LANDMARKS.centralPavilion.world;
  const distToRotundaCenter = Math.hypot(
    playerX - rotCenter.worldX,
    playerZ - rotCenter.worldZ,
  );
  const isInCentralPavilion = distToRotundaCenter < 4.55;

  // Gather mirrors within [minDist, 13.5m] of the player
  const nearby: {
    mirror: CandidateSpawnMirror;
    dist: number;
    ux: number;
    uz: number;
    forwardDot: number;
    score: number;
  }[] = [];

  for (let i = 0; i < ALL_CANDIDATE_SPAWN_MIRRORS.length; i++) {
    const m = ALL_CANDIDATE_SPAWN_MIRRORS[i];
    const isRotundaMirror = m.id.startsWith("rotunda_");
    if (isInCentralPavilion && !isRotundaMirror) continue;
    const dx = m.worldX - playerX;
    const dz = m.worldZ - playerZ;
    const dist = Math.hypot(dx, dz);
    const minDist = isInCentralPavilion && isRotundaMirror ? 1.65 : 2.8;
    if (dist < minDist || dist > 13.5) continue;

    const ux = dx / dist;
    const uz = dz / dist;
    const forwardDot = ux * fwdX + uz * fwdZ;

    // Prefer mirrors between 4.5m and 9.5m right in front of the player's gaze
    // (or visible 2.2m-3.5m inner rotunda mirrors when inside the Central Pavilion)
    const targetDist = isInCentralPavilion && isRotundaMirror ? 2.6 : 6.8;
    const idealDistScore =
      1.0 - Math.min(1.0, Math.abs(dist - targetDist) / 6.8);
    // Also prefer mirrors whose reflective face points roughly toward the player or corridor
    const facingDot = -(ux * m.normalX + uz * m.normalZ);
    const facingBonus = facingDot > -0.25 ? 0.35 : 0.0;
    const rotundaPriorityBonus =
      isInCentralPavilion && isRotundaMirror ? 2.6 : 0.0;

    const score =
      forwardDot * 2.2 +
      idealDistScore * 0.9 +
      facingBonus +
      rotundaPriorityBonus;
    nearby.push({ mirror: m, dist, ux, uz, forwardDot, score });
  }

  // Fallback if player is in an unusual spot with few mirrors in [2.8, 13.5]
  if (nearby.length === 0) {
    let closest = ALL_CANDIDATE_SPAWN_MIRRORS[0];
    let bestD = Infinity;
    for (let i = 0; i < ALL_CANDIDATE_SPAWN_MIRRORS.length; i++) {
      const m = ALL_CANDIDATE_SPAWN_MIRRORS[i];
      const d = Math.hypot(m.worldX - playerX, m.worldZ - playerZ);
      if (d > 1.5 && d < bestD) {
        bestD = d;
        closest = m;
      }
    }
    const dx = closest.worldX - playerX;
    const dz = closest.worldZ - playerZ;
    const len = Math.max(1e-4, Math.hypot(dx, dz));
    const ux = dx / len;
    const uz = dz / len;
    return {
      waveDirX: ux,
      waveDirZ: uz,
      directionLabel: describeWaveDirection(ux, uz, fwdX, fwdZ),
      mirrors: [closest, closest],
    };
  }

  // Sort candidates by forward-view & ideal-distance score
  nearby.sort((a, b) => b.score - a.score);

  // Pick the best anchor mirror that also has at least 1 neighbor within a tight unidirectional cone (dot >= 0.68, ~47 deg).
  // Inside the compact Central Mirror Pavilion, keep the directly forward mirror (`rotunda_north`) when aimed at it.
  let anchor = nearby[0];
  if (!(isInCentralPavilion && anchor.forwardDot >= 0.75)) {
    for (let i = 0; i < Math.min(nearby.length, 16); i++) {
      const cand = nearby[i];
      let sameSideCount = 0;
      for (let j = 0; j < nearby.length; j++) {
        if (i === j) continue;
        const other = nearby[j];
        const coneDot = cand.ux * other.ux + cand.uz * other.uz;
        if (coneDot >= 0.68) {
          sameSideCount++;
        }
      }
      if (sameSideCount >= 1) {
        anchor = cand;
        break;
      }
    }
  }

  const waveDirX = anchor.ux;
  const waveDirZ = anchor.uz;

  // Filter strictly to mirrors in the SAME directional cone (dot >= 0.62, max ~51° half-angle, never behind or opposite!)
  const coneMembers = nearby
    .filter((item) => item.ux * waveDirX + item.uz * waveDirZ >= 0.62)
    .sort((a, b) => b.score - a.score);

  const selected: CandidateSpawnMirror[] = [anchor.mirror];

  // Pick remaining mirrors in the same direction, preferring distinct mirror panels >= 1.1m apart
  for (let i = 0; i < coneMembers.length && selected.length < count; i++) {
    const cand = coneMembers[i].mirror;
    if (selected.some((s) => s.id === cand.id)) continue;
    const tooClose = selected.some(
      (s) => Math.hypot(s.worldX - cand.worldX, s.worldZ - cand.worldZ) < 1.1,
    );
    if (!tooClose) {
      selected.push(cand);
    }
  }

  // If the corridor only had 1 distinct mirror segment in that cone, allow any distinct mirror in the cone or reuse anchor
  for (let i = 0; i < coneMembers.length && selected.length < count; i++) {
    const cand = coneMembers[i].mirror;
    if (!selected.some((s) => s.id === cand.id)) {
      selected.push(cand);
    }
  }
  while (selected.length < 2) {
    selected.push(anchor.mirror);
  }

  return {
    waveDirX,
    waveDirZ,
    directionLabel: describeWaveDirection(waveDirX, waveDirZ, fwdX, fwdZ),
    mirrors: selected,
  };
}

/** Preset 2D polygons for generating sharp angular 3D crystal glass shards */
const SHARD_PRESET_POLYGONS: readonly (readonly [number, number][])[] = [
  // 0: Large dagger crystal shard
  [
    [0, -0.16],
    [0.08, 0.26],
    [-0.06, 0.14],
  ],
  // 1: Jagged quadrilateral mirror plate
  [
    [-0.12, -0.11],
    [0.15, -0.04],
    [0.08, 0.22],
    [-0.11, 0.09],
  ],
  // 2: Broad triangular glass slab
  [
    [-0.18, -0.08],
    [0.16, -0.05],
    [0.02, 0.28],
  ],
  // 3: Fine needle crystal splinter
  [
    [-0.028, -0.22],
    [0.028, 0.24],
    [-0.015, 0.04],
  ],
  // 4: Angular trapezoid crystal
  [
    [-0.09, -0.15],
    [0.12, -0.12],
    [0.06, 0.18],
    [-0.07, 0.12],
  ],
  // 5: Curved wedge crescent facet
  [
    [0, -0.18],
    [0.14, 0.02],
    [0.05, 0.22],
    [-0.08, 0.08],
  ],
];

/**
 * Procedurally generates an intricate spiderweb glass fracture line network.
 * Produces jagged radial fissure lines and organic concentric cross-arcs.
 */
function createSpiderwebCrackGeometry(seed = 0): THREE.BufferGeometry {
  const positions: number[] = [];
  const centerY = 1.15;
  const centerZ = 0.043;
  const rayCount = 16;
  const ringCount = 6;
  const rayNodes: { x: number; y: number; z: number }[][] = [];

  for (let r = 0; r < rayCount; r++) {
    const baseAngle = (r / rayCount) * Math.PI * 2 + seed * 0.35;
    const nodes: { x: number; y: number; z: number }[] = [];
    nodes.push({ x: 0, y: centerY, z: centerZ });

    for (let ring = 1; ring <= ringCount; ring++) {
      const radiusBase = (ring / ringCount) * 0.68;
      const rJitter = Math.sin(r * 3.7 + ring * 2.1 + seed) * 0.04;
      const rad = radiusBase + rJitter;
      const angleJitter = baseAngle + Math.sin(r * 4.3 + ring * 1.7 + seed) * 0.14;
      const nx = Math.cos(angleJitter) * rad;
      const ny = centerY + Math.sin(angleJitter) * (rad * 1.14);
      const nz = centerZ + Math.sin(r * 5.1 + ring) * 0.003;
      nodes.push({ x: nx, y: ny, z: nz });
    }
    rayNodes.push(nodes);

    // Primary radial fracture segments
    for (let k = 0; k < nodes.length - 1; k++) {
      positions.push(nodes[k].x, nodes[k].y, nodes[k].z);
      positions.push(nodes[k + 1].x, nodes[k + 1].y, nodes[k + 1].z);
    }
  }

  // Concentric spiderweb arcs between adjacent rays with organic jagged midpoints
  for (let ring = 1; ring <= ringCount; ring++) {
    for (let r = 0; r < rayCount; r++) {
      const nextR = (r + 1) % rayCount;
      const p1 = rayNodes[r][ring];
      const p2 = rayNodes[nextR][ring];
      const midX = (p1.x + p2.x) * 0.5 + Math.sin(r * 4.7 + ring * 3.1 + seed) * 0.024;
      const midY = (p1.y + p2.y) * 0.5 + Math.cos(r * 3.9 + ring * 2.7 + seed) * 0.024;
      const midZ = (p1.z + p2.z) * 0.5;

      positions.push(p1.x, p1.y, p1.z);
      positions.push(midX, midY, midZ);
      positions.push(midX, midY, midZ);
      positions.push(p2.x, p2.y, p2.z);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return geo;
}

/**
 * Procedurally generates a sharp 3D crystal glass shard with faceted bevels.
 */
function createPrismShardGeometry(
  pts: readonly [number, number][],
  thickness = 0.012,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const halfT = thickness * 0.5;
  const n = pts.length;

  // Front face (triangulation fan)
  for (let i = 1; i < n - 1; i++) {
    positions.push(pts[0][0], pts[0][1], halfT);
    positions.push(pts[i][0], pts[i][1], halfT);
    positions.push(pts[i + 1][0], pts[i + 1][1], halfT);
  }

  // Back face
  for (let i = 1; i < n - 1; i++) {
    positions.push(pts[0][0], pts[0][1], -halfT);
    positions.push(pts[i + 1][0], pts[i + 1][1], -halfT);
    positions.push(pts[i][0], pts[i][1], -halfT);
  }

  // Side bevel perimeter walls
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const x1 = pts[i][0];
    const y1 = pts[i][1];
    const x2 = pts[j][0];
    const y2 = pts[j][1];
    positions.push(x1, y1, halfT, x2, y2, halfT, x2, y2, -halfT);
    positions.push(x1, y1, halfT, x2, y2, -halfT, x1, y1, -halfT);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

interface ShardPhysicalData {
  mesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  vx: number;
  vy: number;
  vz: number;
  rotVx: number;
  rotVy: number;
  rotVz: number;
  baseScale: number;
  baseRotX: number;
  baseRotY: number;
  baseRotZ: number;
}

interface CloneSlot {
  id: number;
  rig: BuiltCharacterWhitebox;

  // Mirror emergence group & VFX
  portalGroup: THREE.Group;
  portalRingMat: THREE.Material; // backward compatible alias to portalGlowMat
  portalCrackMat: THREE.Material; // backward compatible alias to spiderwebCrackMat
  portalGlowMesh: THREE.Mesh;
  portalGlowMat: THREE.MeshBasicMaterial;
  portalApertureMesh: THREE.Mesh;
  portalApertureMat: THREE.MeshBasicMaterial;
  portalFlashMesh: THREE.Mesh;
  portalFlashMat: THREE.MeshBasicMaterial;
  spiderwebCrackMesh: THREE.LineSegments;
  spiderwebCrackMat: THREE.LineBasicMaterial;
  emergenceShardsGroup: THREE.Group;
  emergenceShardMat: THREE.MeshStandardMaterial;
  emergenceShards: ShardPhysicalData[];

  // Vanish group & VFX
  shatterGroup: THREE.Group;
  shatterMat: THREE.MeshStandardMaterial;
  shatterShardMeshes: THREE.Mesh[];
  shatterShardDirs: THREE.Vector3[];

  phase: "dormant" | "waiting" | "emerging" | "chasing" | "vanishing";
  isVrmReady: boolean;
  staggerTimer: number;
  phaseTimer: number;
  speedMultiplier: number;
  gaitPhaseRad: number;

  mirror: CandidateSpawnMirror | null;
  worldX: number;
  worldY: number;
  worldZ: number;
  yaw: number;
  vanishOriginX: number;
  vanishOriginY: number;
  vanishOriginZ: number;
}

export interface ChaseStepResult {
  /** Number of clones currently emerging or chasing */
  activeCloneCount: number;
  /** Distance (meters) to the closest active clone, or Infinity if none */
  nearestCloneDist: number;
  /** Direction label of current unidirectional wave */
  waveDirectionLabel: string | null;
  /** Seconds remaining in cooldown before next wave */
  cooldownRemainingSec: number;
  /** True on the exact frame a clone touches the player and vanishes */
  triggeredContactShock: boolean;
  /** Number of Lisette contact collisions registered on this frame */
  contactHitCount: number;
  /** Normalized screen-space crimson flash & shake intensity [0.0 .. 1.0] */
  contactShockIntensity: number;
  /** Snapshot of active clones for HUD & Mini-Map rendering */
  activeClones: readonly LisetteCloneHudInfo[];
}

/**
 * Manages the 3-slot Lisette Apparition Pool, Mirror Portal Fracture VFX,
 * Unidirectional Wave Spawning, Corridor Chase Steering, and Contact Vanish Shocks.
 */
export class LisetteHorrorChaseDirector {
  public readonly rootGroup = new THREE.Group();
  private readonly slots: CloneSlot[] = [];
  private readonly sharedGeometries: THREE.BufferGeometry[] = [];
  private readonly sharedMaterials: THREE.Material[] = [];
  private readonly hudCloneSnapshots: LisetteCloneHudInfo[] = [];

  private isEnabled = false;
  private slotsInitialized = false;
  private cooldownTimer = 0.85;
  private currentWaveDirX = 0;
  private currentWaveDirZ = -1;
  private currentWaveLabel: string | null = null;
  private contactShockIntensity = 0;
  private waveCounter = 0;
  private waitingForInitialIntro = false;
  private pendingWaveVoiceInterrupt = false;
  private onVrmReadyCallback: (() => void) | null = null;
  private disposed = false;

  constructor() {
    this.rootGroup.name = "LisetteHorrorChaseGroup";
  }

  public setOnVrmReadyCallback(cb: (() => void) | null): void {
    this.onVrmReadyCallback = cb;
  }

  public isPrimaryVrmReady(): boolean {
    return this.slots.length > 0 && this.slots[0].isVrmReady;
  }

  private ensureSlotsInitialized(): void {
    if (this.slotsInitialized) return;
    this.slotsInitialized = true;

    // Shared geometries for realistic spiderweb glass cracks, dark aperture, breach flash, and 3D prism shards
    const spiderwebCrackGeo = createSpiderwebCrackGeometry(0);
    const portalGlowGeo = new THREE.CircleGeometry(0.58, 28);
    const portalApertureGeo = new THREE.CircleGeometry(0.38, 20);
    const portalFlashGeo = new THREE.CircleGeometry(0.72, 32);

    const shardPrismGeos: THREE.BufferGeometry[] = SHARD_PRESET_POLYGONS.map(
      (poly, idx) => createPrismShardGeometry(poly, 0.01 + idx * 0.0018),
    );
    const contactShardGeo = createPrismShardGeometry(SHARD_PRESET_POLYGONS[1], 0.012);

    this.sharedGeometries.push(
      spiderwebCrackGeo,
      portalGlowGeo,
      portalApertureGeo,
      portalFlashGeo,
      ...shardPrismGeos,
      contactShardGeo,
    );

    let vrmAttachChain = Promise.resolve();
    const isBrowserEnv = typeof window !== "undefined";

    for (let i = 0; i < MAX_LISETTE_CLONES; i++) {
      const rig = buildCharacterWhitebox("lisette");
      rig.setFinishMode("painted");
      rig.pedestalGroup.visible = false;
      rig.setWireframeOverlay(false);
      rig.setSkeletonVisible(false);
      rig.setBangsVisible(true);
      rig.setAnimationMode("run");
      rig.rootGroup.visible = false;

      // 1. Realistic Fractured Mirror Portal Group (attached to mirror surface during emergence)
      const portalGroup = new THREE.Group();
      portalGroup.visible = false;

      // Deep dark void aperture where the mirror glass physically breaks open
      const portalApertureMat = new THREE.MeshBasicMaterial({
        color: 0x05040a,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const portalApertureMesh = new THREE.Mesh(portalApertureGeo, portalApertureMat);
      portalApertureMesh.position.set(0, 1.15, 0.036);
      portalGroup.add(portalApertureMesh);

      // Silver-violet & rose luminescence surge behind cracked glass
      const portalGlowMat = new THREE.MeshBasicMaterial({
        color: 0x9be0ff,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const portalGlowMesh = new THREE.Mesh(portalGlowGeo, portalGlowMat);
      portalGlowMesh.position.set(0, 1.15, 0.039);
      portalGroup.add(portalGlowMesh);

      // Explosive breach specular flash plane
      const portalFlashMat = new THREE.MeshBasicMaterial({
        color: 0xdef6ff,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const portalFlashMesh = new THREE.Mesh(portalFlashGeo, portalFlashMat);
      portalFlashMesh.position.set(0, 1.15, 0.052);
      portalGroup.add(portalFlashMesh);

      // Fine crystalline spiderweb fracture line network
      const spiderwebCrackMat = new THREE.LineBasicMaterial({
        color: 0xd6f4ff,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const spiderwebCrackMesh = new THREE.LineSegments(
        spiderwebCrackGeo,
        spiderwebCrackMat,
      );
      portalGroup.add(spiderwebCrackMesh);

      // 2. 3D Flying Sharp Glass Shard Physics Group (44 faceted shards with lantern-reactive reflections)
      const emergenceShardsGroup = new THREE.Group();
      emergenceShardsGroup.visible = false;
      portalGroup.add(emergenceShardsGroup);

      const emergenceShardMat = new THREE.MeshStandardMaterial({
        color: 0xf0faff,
        emissive: 0x386888,
        emissiveIntensity: 0.75,
        roughness: 0.02, // Ultra glossy specular reflections
        metalness: 0.35,
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
        depthWrite: false,
      });

      const emergenceShards: ShardPhysicalData[] = [];
      const SHARD_COUNT = 44;
      for (let s = 0; s < SHARD_COUNT; s++) {
        const polyIdx = s % shardPrismGeos.length;
        const mesh = new THREE.Mesh(shardPrismGeos[polyIdx], emergenceShardMat);

        const angle = (s / SHARD_COUNT) * Math.PI * 2 + (Math.sin(s * 3.7) * 0.25);
        const rad = 0.04 + (s % 6) * 0.065 + Math.random() * 0.04;
        const baseX = Math.cos(angle) * rad;
        const baseY = 1.15 + Math.sin(angle) * (rad * 1.15);
        const baseZ = 0.046 + Math.random() * 0.005;

        // Ballistic velocities along mirror coordinates (+Z = outward from mirror normal into corridor)
        const outwardVel = 1.8 + Math.random() * 1.9;
        const lateralVel = Math.cos(angle) * (1.4 + Math.random() * 2.4);
        const upwardVel = 0.4 + Math.sin(angle) * (0.9 + Math.random() * 1.2) + Math.random() * 0.6;

        const baseRotX = Math.random() * Math.PI * 2;
        const baseRotY = Math.random() * Math.PI * 2;
        const baseRotZ = Math.random() * Math.PI * 2;
        const baseScale = 0.34 + (s % 5) * 0.08 + Math.random() * 0.08;

        mesh.position.set(baseX, baseY, baseZ);
        mesh.rotation.set(baseRotX, baseRotY, baseRotZ);
        mesh.scale.setScalar(baseScale);
        emergenceShardsGroup.add(mesh);

        emergenceShards.push({
          mesh,
          baseX,
          baseY,
          baseZ,
          vx: lateralVel,
          vy: upwardVel,
          vz: outwardVel,
          rotVx: (Math.random() - 0.5) * 28.0,
          rotVy: (Math.random() - 0.5) * 26.0,
          rotVz: (Math.random() - 0.5) * 28.0,
          baseScale,
          baseRotX,
          baseRotY,
          baseRotZ,
        });
      }

      // 3. Contact Vanish Shatter Shard Burst Group (Faceted Prism Shards)
      const shatterGroup = new THREE.Group();
      shatterGroup.visible = false;
      const shatterMat = new THREE.MeshStandardMaterial({
        color: 0xff3b78,
        emissive: 0x330012,
        roughness: 0.08,
        metalness: 0.25,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const shatterShardMeshes: THREE.Mesh[] = [];
      const shatterShardDirs: THREE.Vector3[] = [];
      for (let s = 0; s < 18; s++) {
        const shard = new THREE.Mesh(contactShardGeo, shatterMat);
        const theta = (s / 18) * Math.PI * 2;
        const elev = ((s % 5) - 2) * 0.32;
        shard.rotation.set(s * 0.7, theta, s * 1.1);
        shatterGroup.add(shard);
        shatterShardMeshes.push(shard);
        shatterShardDirs.push(
          new THREE.Vector3(
            Math.cos(theta) * 0.88,
            0.35 + elev,
            Math.sin(theta) * 0.88,
          ).normalize(),
        );
      }

      this.rootGroup.add(rig.rootGroup);
      this.rootGroup.add(portalGroup);
      this.rootGroup.add(shatterGroup);

      const slot: CloneSlot = {
        id: i,
        rig,
        portalGroup,
        portalRingMat: portalGlowMat,
        portalCrackMat: spiderwebCrackMat,
        portalGlowMesh,
        portalGlowMat,
        portalApertureMesh,
        portalApertureMat,
        portalFlashMesh,
        portalFlashMat,
        spiderwebCrackMesh,
        spiderwebCrackMat,
        emergenceShardsGroup,
        emergenceShardMat,
        emergenceShards,
        shatterGroup,
        shatterMat,
        shatterShardMeshes,
        shatterShardDirs,
        phase: "dormant",
        isVrmReady: !isBrowserEnv,
        staggerTimer: 0,
        phaseTimer: 0,
        speedMultiplier: CLONE_SPEED_FACTORS[i] ?? 1.0,
        gaitPhaseRad: i * 1.1,
        mirror: null,
        worldX: 0,
        worldY: -100,
        worldZ: 0,
        yaw: 0,
        vanishOriginX: 0,
        vanishOriginY: 0,
        vanishOriginZ: 0,
      };
      this.slots.push(slot);

      if (isBrowserEnv) {
        const slotIndex = i;
        vrmAttachChain = vrmAttachChain
          .then(() => attachLisetteVrmToRig(rig))
          .then(async (attached) => {
            if (this.disposed) return;
            slot.isVrmReady = Boolean(attached);
            rig.setFinishMode("painted");
            rig.setWireframeOverlay(false);
            rig.setSkeletonVisible(false);
            rig.setBangsVisible(true);
            rig.setAnimationMode("run");
            rig.applyPoseAtPhase("run", slot.gaitPhaseRad);
            rig.rootGroup.updateMatrixWorld(true);
            this.onVrmReadyCallback?.();
            if (slotIndex === 0) {
              // Yield one paint turn after Slot 0 finishes so the main thread renders the lead clone immediately
              await new Promise<void>((resolve) => setTimeout(resolve, 80));
            }
          })
          .catch(() => {});
      }
    }
    this.rootGroup.updateMatrixWorld(true);
  }

  public setEnabled(enabled: boolean): void {
    if (this.isEnabled === enabled) return;
    this.isEnabled = enabled;
    if (!enabled) {
      this.resetAllSlots();
      this.contactShockIntensity = 0;
      this.currentWaveLabel = null;
      this.waitingForInitialIntro = false;
      this.pendingWaveVoiceInterrupt = false;
    } else {
      this.ensureSlotsInitialized();
      // Wait for OLD_eveningstroll-intro (~6.71s) to play twice before the first mirror emergence wave
      this.resetAllSlots();
      this.waitingForInitialIntro = true;
      this.cooldownTimer = LISETTE_INITIAL_EMERGE_DELAY_SEC;
    }
  }

  private resetAllSlots(): void {
    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i];
      slot.phase = "dormant";
      slot.rig.rootGroup.visible = false;
      slot.portalGroup.visible = false;
      slot.shatterGroup.visible = false;
      slot.emergenceShardsGroup.visible = false;
    }
  }

  /**
   * Immediately spawns a new unidirectional wave of 2 to 3 Lisette clones from
   * mirrors in front of `(playerX, playerZ)` along `(lookDirX, lookDirZ)`.
   */
  public triggerWaveNow(
    playerX: number,
    playerZ: number,
    lookDirX: number,
    lookDirZ: number,
  ): void {
    if (!this.isEnabled) return;
    this.ensureSlotsInitialized();
    this.pendingWaveVoiceInterrupt = true;
    this.spawnUnidirectionalWave(playerX, playerZ, lookDirX, lookDirZ);
  }

  private spawnUnidirectionalWave(
    playerX: number,
    playerZ: number,
    lookDirX: number,
    lookDirZ: number,
  ): void {
    this.ensureSlotsInitialized();
    this.waitingForInitialIntro = false;
    this.waveCounter++;
    // Alternate between 2 and 3 clones per wave (always >= 2 so multiple Lisettes chase)
    const desiredClones = this.waveCounter % 2 === 1 ? 3 : 2;
    const wave = selectUnidirectionalWaveMirrors(
      playerX,
      playerZ,
      lookDirX,
      lookDirZ,
      desiredClones,
    );

    this.currentWaveDirX = wave.waveDirX;
    this.currentWaveDirZ = wave.waveDirZ;
    this.currentWaveLabel = wave.directionLabel;

    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i];
      if (i < wave.mirrors.length) {
        const m = wave.mirrors[i];
        slot.mirror = m;
        slot.phase = "waiting";
        slot.staggerTimer = i * LISETTE_STAGGER_DELAY;
        slot.phaseTimer = 0;
        slot.worldX = m.worldX;
        slot.worldY = m.worldY;
        slot.worldZ = m.worldZ;
        slot.yaw = m.rotationY;
        slot.rig.rootGroup.visible = false;
        slot.portalGroup.visible = false;
        slot.shatterGroup.visible = false;
      } else {
        slot.phase = "dormant";
        slot.rig.rootGroup.visible = false;
        slot.portalGroup.visible = false;
        slot.shatterGroup.visible = false;
      }
    }
  }

  /**
   * Advances all active Lisette apparitions, mirror emergence animations,
   * unidirectional pursuit steering, and contact vanish shocks.
   */
  public update(
    dt: number,
    playerX: number,
    playerZ: number,
    lookDirX: number,
    lookDirZ: number,
    soundEngine?: HorrorSoundEngine,
    options?: { introBgmReady?: boolean },
  ): ChaseStepResult {
    this.hudCloneSnapshots.length = 0;
    let triggeredContactShock = false;
    let contactHitCount = 0;

    if (this.contactShockIntensity > 0) {
      this.contactShockIntensity = Math.max(
        0,
        this.contactShockIntensity * Math.exp(-5.2 * dt) - dt * 0.15,
      );
    }

    if (!this.isEnabled) {
      return {
        activeCloneCount: 0,
        nearestCloneDist: Infinity,
        waveDirectionLabel: null,
        cooldownRemainingSec: 0,
        triggeredContactShock: false,
        contactHitCount: 0,
        contactShockIntensity: 0,
        activeClones: this.hudCloneSnapshots,
      };
    }

    this.ensureSlotsInitialized();

    // Check if any slot is currently active (waiting, emerging, chasing, or vanishing)
    let anySlotActive = false;
    for (let i = 0; i < this.slots.length; i++) {
      if (this.slots[i].phase !== "dormant") {
        anySlotActive = true;
        break;
      }
    }

    if (!anySlotActive) {
      this.cooldownTimer -= dt;
      if (this.waitingForInitialIntro) {
        if (options?.introBgmReady === true) {
          this.waitingForInitialIntro = false;
          this.cooldownTimer = 0;
          this.spawnUnidirectionalWave(playerX, playerZ, lookDirX, lookDirZ);
        } else if (options?.introBgmReady === false) {
          // Hold initial wave until OLD_eveningstroll-intro completes 2 loops
          this.cooldownTimer = Math.max(0.05, this.cooldownTimer);
        } else if (this.cooldownTimer <= 0) {
          this.waitingForInitialIntro = false;
          this.spawnUnidirectionalWave(playerX, playerZ, lookDirX, lookDirZ);
        }
      } else if (this.cooldownTimer <= 0) {
        this.spawnUnidirectionalWave(playerX, playerZ, lookDirX, lookDirZ);
      }
    }

    let activeCloneCount = 0;
    let nearestCloneDist = Infinity;

    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i];
      if (slot.phase === "dormant") continue;

      // 1. WAITING FOR STAGGERED EMERGENCE (0s, ~0.95s, ~1.90s)
      if (slot.phase === "waiting") {
        slot.staggerTimer -= dt;
        if (slot.staggerTimer <= 0 && slot.mirror) {
          // Verify that the player hasn't moved past this mirror such that it's now on the opposite side;
          // if so, re-pick a mirror strictly on the current wave's unidirectional side!
          const dxM = slot.mirror.worldX - playerX;
          const dzM = slot.mirror.worldZ - playerZ;
          const distM = Math.hypot(dxM, dzM);
          const minRuntimeDist = slot.mirror.id.startsWith("rotunda_")
            ? 1.55
            : 1.8;
          if (
            distM < minRuntimeDist ||
            distM > 15.0 ||
            (dxM * this.currentWaveDirX + dzM * this.currentWaveDirZ) /
              Math.max(1e-4, distM) <
              0.25
          ) {
            const refreshed = selectUnidirectionalWaveMirrors(
              playerX,
              playerZ,
              this.currentWaveDirX,
              this.currentWaveDirZ,
              3,
            );
            slot.mirror = refreshed.mirrors[i % refreshed.mirrors.length];
          }

          const m = slot.mirror;
          slot.phase = "emerging";
          slot.phaseTimer = 0;
          slot.worldX = m.worldX + m.normalX * 0.1;
          slot.worldZ = m.worldZ + m.normalZ * 0.1;
          slot.worldY = getCharacterGroundHeight(slot.worldX, slot.worldZ);
          slot.rig.rootGroup.visible = true;
          slot.rig.rootGroup.position.set(slot.worldX, slot.worldY, slot.worldZ);
          slot.rig.setTurntableAngle(m.rotationY);
          (
            slot.rig as unknown as { resetSpringBones?: () => void }
          ).resetSpringBones?.();
          slot.portalGroup.visible = true;
          slot.portalGroup.position.set(m.worldX, m.worldY, m.worldZ);
          slot.portalGroup.rotation.y = m.rotationY;
          slot.portalGroup.updateMatrixWorld(true);
          slot.emergenceShardsGroup.visible = false;

          // Reset all 32 emergence shard meshes to origin poses
          for (let s = 0; s < slot.emergenceShards.length; s++) {
            const sh = slot.emergenceShards[s];
            sh.mesh.position.set(sh.baseX, sh.baseY, sh.baseZ);
            sh.mesh.rotation.set(sh.baseRotX, sh.baseRotY, sh.baseRotZ);
            sh.mesh.scale.setScalar(sh.baseScale);
          }

          const emergeDist = Math.hypot(m.worldX - playerX, m.worldZ - playerZ);
          soundEngine?.triggerMirrorEmergeSfx(emergeDist);
          const shouldInterruptVoice = this.pendingWaveVoiceInterrupt;
          this.pendingWaveVoiceInterrupt = false;
          soundEngine?.triggerLisetteVoiceSfx(emergeDist, shouldInterruptVoice);
        } else {
          continue;
        }
      }

      // 2. EMERGING FROM FRACTURED MIRROR (0.0s .. 0.90s)
      if (slot.phase === "emerging" && slot.mirror) {
        slot.phaseTimer += dt;
        const m = slot.mirror;
        const u = Math.min(1.0, slot.phaseTimer / LISETTE_EMERGE_DURATION);

        // Pre-shatter jitter & crack flare vs Explosive 3D glass shard breakthrough
        const SHATTER_BREAK_U = 0.03;

        if (u < SHATTER_BREAK_U) {
          // 1. Violent High-Frequency Mirror Shivering / Jittering & Luminescence Pulse
          const jitterProg = u / SHATTER_BREAK_U;
          const jitterFreq = 95.0;
          const jitterAmp = 0.022 * jitterProg;
          const jX = Math.sin(slot.phaseTimer * jitterFreq) * jitterAmp;
          const jY = Math.cos(slot.phaseTimer * (jitterFreq * 1.15)) * (jitterAmp * 0.85);

          const tangentX = -m.normalZ;
          const tangentZ = m.normalX;

          slot.portalGroup.position.set(
            m.worldX + tangentX * jX,
            m.worldY + jY,
            m.worldZ + tangentZ * jX,
          );

          // Pulse spiderweb cracks & silver-violet luminescence surge
          const crackAlpha =
            Math.min(1.0, u * 5.2) * (0.8 + 0.2 * Math.sin(slot.phaseTimer * 45.0));
          slot.spiderwebCrackMat.opacity = crackAlpha;
          slot.portalGlowMat.opacity = Math.min(0.88, u * 4.6);
          slot.portalApertureMat.opacity = 0.0;
          slot.portalFlashMat.opacity = 0.0;
          slot.emergenceShardsGroup.visible = false;
        } else {
          // 2. Physical Breakthrough: 3D Flying Shards & Broken Mirror Aperture
          slot.portalGroup.position.set(m.worldX, m.worldY, m.worldZ);
          slot.emergenceShardsGroup.visible = true;

          const shatterU = (u - SHATTER_BREAK_U) / (1.0 - SHATTER_BREAK_U);
          const tFlight =
            shatterU * (LISETTE_EMERGE_DURATION * (1.0 - SHATTER_BREAK_U) + 0.35);

          // Intense specular flash at the moment of glass explosion
          if (shatterU < 0.26) {
            slot.portalFlashMat.opacity =
              Math.sin((shatterU / 0.26) * Math.PI) * 0.95;
          } else {
            slot.portalFlashMat.opacity = 0.0;
          }

          // Spiderweb crack fades gradually around jagged perimeter
          slot.spiderwebCrackMat.opacity = Math.max(0.0, (1.0 - shatterU * 0.72) * 0.95);
          // Dark broken aperture void in center where glass physically ruptured
          slot.portalApertureMat.opacity = Math.min(0.92, shatterU * 2.4);
          slot.portalGlowMat.opacity = Math.max(0.0, (1.0 - shatterU) * 0.75);

          // Ballistic simulation of flying sharp crystal shards (catching lantern light)
          const shardAlpha = Math.max(0.0, 1.0 - shatterU);
          slot.emergenceShardMat.opacity = shardAlpha * 0.94;

          const gravityAcc = 4.8;
          for (let s = 0; s < slot.emergenceShards.length; s++) {
            const sh = slot.emergenceShards[s];
            const drag = 1.0 / (1.0 + tFlight * 0.42);
            const x = sh.baseX + sh.vx * tFlight * drag;
            const y = sh.baseY + sh.vy * tFlight - 0.5 * gravityAcc * tFlight * tFlight;
            const z = sh.baseZ + sh.vz * tFlight * drag;

            sh.mesh.position.set(x, y, z);
            sh.mesh.rotation.x = sh.baseRotX + sh.rotVx * tFlight;
            sh.mesh.rotation.y = sh.baseRotY + sh.rotVy * tFlight;
            sh.mesh.rotation.z = sh.baseRotZ + sh.rotVz * tFlight;
            sh.mesh.scale.setScalar(sh.baseScale * Math.max(0.25, 1.0 - shatterU * 0.32));
          }
        }

        // Smooth cubic ease-out for climbing out of the mirror plane
        const ease = 1.0 - Math.pow(1.0 - u, 3);

        // Start slightly in front of the mirror glass plane (+0.10m along inward normal)
        // so opaque mirror glass never occludes Lisette as she steps out onto emergeFloorX/Z
        const startX = m.worldX + m.normalX * 0.1;
        const startZ = m.worldZ + m.normalZ * 0.1;
        slot.worldX = THREE.MathUtils.lerp(startX, m.emergeFloorX, ease);
        slot.worldZ = THREE.MathUtils.lerp(startZ, m.emergeFloorZ, ease);
        slot.worldY = getCharacterGroundHeight(slot.worldX, slot.worldZ);

        // Rotate smoothly from mirror normal toward the player
        const toPlayerYaw = Math.atan2(
          playerX - slot.worldX,
          playerZ - slot.worldZ,
        );
        slot.yaw = toPlayerYaw;

        // Scale from 0.82 stepping out of the shattered portal to 1.0 full stature, with a forward-leaning emergence pitch
        const scale = THREE.MathUtils.lerp(0.82, 1.0, ease);
        const leanForwardPitch = Math.sin((1.0 - u) * Math.PI * 0.5) * 0.34;

        slot.rig.rootGroup.position.set(slot.worldX, slot.worldY, slot.worldZ);
        slot.rig.rootGroup.scale.setScalar(scale);
        slot.rig.characterGroup.rotation.set(leanForwardPitch, 0, 0);
        slot.rig.setTurntableAngle(slot.yaw);

        slot.gaitPhaseRad += dt * 9.5;
        slot.rig.applyPoseAtPhase("run", slot.gaitPhaseRad);
        // Slightly raise arms forward while stepping through the broken mirror glass
        slot.rig.bones.leftShoulder.rotation.x -= (1.0 - u) * 0.55;
        slot.rig.bones.rightShoulder.rotation.x -= (1.0 - u) * 0.55;
        slot.rig.rootGroup.updateMatrixWorld(true);
        slot.portalGroup.updateMatrixWorld(true);

        const distToPlayer = Math.hypot(
          slot.worldX - playerX,
          slot.worldZ - playerZ,
        );
        activeCloneCount++;
        if (distToPlayer < nearestCloneDist) {
          nearestCloneDist = distToPlayer;
        }

        // Check if player walked right into her while she was emerging
        if (distToPlayer <= LISETTE_CONTACT_RADIUS) {
          this.triggerSlotContactVanish(slot, soundEngine);
          triggeredContactShock = true;
          contactHitCount++;
          continue;
        }

        this.hudCloneSnapshots.push({
          id: slot.id,
          phase: "emerging",
          worldX: slot.worldX,
          worldZ: slot.worldZ,
          mirrorWorldX: m.worldX,
          mirrorWorldZ: m.worldZ,
          yaw: slot.yaw,
          distanceToPlayer: distToPlayer,
        });

        if (u >= 1.0) {
          slot.phase = "chasing";
          slot.phaseTimer = 0;
          slot.rig.rootGroup.scale.setScalar(1.0);
          slot.rig.characterGroup.rotation.x = 0;
          slot.portalGroup.visible = false;
          slot.emergenceShardsGroup.visible = false;
        }
        continue;
      }

      // 3. UNIDIRECTIONAL PURSUIT CHASING PHASE
      if (slot.phase === "chasing") {
        slot.phaseTimer += dt;

        const toPlayerX = playerX - slot.worldX;
        const toPlayerZ = playerZ - slot.worldZ;
        const distToPlayer = Math.hypot(toPlayerX, toPlayerZ);

        // Instant Contact Vanish when touching the player!
        if (distToPlayer <= LISETTE_CONTACT_RADIUS) {
          this.triggerSlotContactVanish(slot, soundEngine);
          triggeredContactShock = true;
          contactHitCount++;
          continue;
        }

        // Dissolve if chase duration exceeded or player escaped far ahead
        if (
          slot.phaseTimer >= LISETTE_MAX_CHASE_DURATION ||
          distToPlayer >= LISETTE_MAX_CHASE_DISTANCE
        ) {
          this.triggerSlotSilentVanish(slot);
          continue;
        }

        // Compute desired pursuit direction toward player + lateral separation from other chasing clones
        let dirX = toPlayerX / Math.max(1e-4, distToPlayer);
        let dirZ = toPlayerZ / Math.max(1e-4, distToPlayer);

        for (let j = 0; j < this.slots.length; j++) {
          if (i === j) continue;
          const other = this.slots[j];
          if (other.phase !== "chasing" && other.phase !== "emerging") continue;
          const sepX = slot.worldX - other.worldX;
          const sepZ = slot.worldZ - other.worldZ;
          const sepDist = Math.hypot(sepX, sepZ);
          if (sepDist > 1e-4 && sepDist < 0.72) {
            const push = ((0.72 - sepDist) / 0.72) * 0.55;
            dirX += (sepX / sepDist) * push;
            dirZ += (sepZ / sepDist) * push;
          }
        }

        const dirLen = Math.hypot(dirX, dirZ);
        if (dirLen > 1e-4) {
          dirX /= dirLen;
          dirZ /= dirLen;
        }

        // Strictly cap pursuit speed below PLAYER_WALK_SPEED (5.4 m/s)
        const chaseSpeed = Math.min(
          PLAYER_WALK_SPEED * 0.9,
          LISETTE_CHASE_SPEED * slot.speedMultiplier,
        );
        const stepDx = dirX * chaseSpeed * dt;
        const stepDz = dirZ * chaseSpeed * dt;

        const resolved = resolveFirstPersonStep(
          slot.worldX,
          slot.worldZ,
          stepDx,
          stepDz,
          LISETTE_COLLISION_RADIUS,
        );
        slot.worldX = resolved.worldX;
        slot.worldZ = resolved.worldZ;
        slot.worldY = getCharacterGroundHeight(slot.worldX, slot.worldZ);

        // Smoothly orient character Group toward player (+Z is character forward)
        const targetYaw = Math.atan2(
          playerX - slot.worldX,
          playerZ - slot.worldZ,
        );
        const yawDiff = Math.atan2(
          Math.sin(targetYaw - slot.yaw),
          Math.cos(targetYaw - slot.yaw),
        );
        slot.yaw += yawDiff * Math.min(1.0, dt * 10.0);

        slot.rig.rootGroup.position.set(slot.worldX, slot.worldY, slot.worldZ);
        slot.rig.characterGroup.rotation.set(0.05, 0, 0);
        slot.rig.setTurntableAngle(slot.yaw);

        // Advance 25-bone running gait & trigger spatialized Mary-Jane heel footsteps
        const prevStepCycle = Math.floor(slot.gaitPhaseRad / Math.PI);
        slot.gaitPhaseRad += dt * 11.4 * slot.speedMultiplier;
        const newStepCycle = Math.floor(slot.gaitPhaseRad / Math.PI);
        if (newStepCycle !== prevStepCycle) {
          soundEngine?.triggerApparitionFootstep(distToPlayer);
        }

        slot.rig.applyPoseAtPhase("run", slot.gaitPhaseRad);
        slot.rig.rootGroup.updateMatrixWorld(true);

        const postStepDist = Math.hypot(
          slot.worldX - playerX,
          slot.worldZ - playerZ,
        );
        if (postStepDist <= LISETTE_CONTACT_RADIUS) {
          this.triggerSlotContactVanish(slot, soundEngine);
          triggeredContactShock = true;
          contactHitCount++;
          continue;
        }

        activeCloneCount++;
        if (postStepDist < nearestCloneDist) {
          nearestCloneDist = postStepDist;
        }

        this.hudCloneSnapshots.push({
          id: slot.id,
          phase: "chasing",
          worldX: slot.worldX,
          worldZ: slot.worldZ,
          mirrorWorldX: slot.mirror?.worldX ?? slot.worldX,
          mirrorWorldZ: slot.mirror?.worldZ ?? slot.worldZ,
          yaw: slot.yaw,
          distanceToPlayer: postStepDist,
        });
        continue;
      }

      // 4. VANISHING SHATTER BURST PHASE (0.0s .. 0.42s)
      if (slot.phase === "vanishing") {
        slot.phaseTimer += dt;
        const vNorm = slot.phaseTimer / 0.42;
        if (vNorm >= 1.0) {
          slot.phase = "dormant";
          slot.shatterGroup.visible = false;
          slot.portalGroup.visible = false;
          slot.rig.rootGroup.visible = false;
          this.scheduleCooldownIfWaveFinished();
        } else {
          slot.shatterGroup.position.set(
            slot.vanishOriginX,
            slot.vanishOriginY + 1.0,
            slot.vanishOriginZ,
          );
          slot.shatterMat.opacity = (1.0 - vNorm) * 0.92;
          const burstRadius = vNorm * 1.35;
          for (let s = 0; s < slot.shatterShardMeshes.length; s++) {
            const mesh = slot.shatterShardMeshes[s];
            const dir = slot.shatterShardDirs[s];
            mesh.position.set(
              dir.x * burstRadius,
              dir.y * burstRadius - vNorm * vNorm * 0.35,
              dir.z * burstRadius,
            );
            mesh.rotation.x += dt * 9.0;
            mesh.rotation.y += dt * 7.5;
          }
          slot.shatterGroup.updateMatrixWorld(true);
        }
      }
    }

    return {
      activeCloneCount,
      nearestCloneDist,
      waveDirectionLabel: activeCloneCount > 0 ? this.currentWaveLabel : null,
      cooldownRemainingSec:
        activeCloneCount > 0 ? 0 : Math.max(0, this.cooldownTimer),
      triggeredContactShock,
      contactHitCount,
      contactShockIntensity: this.contactShockIntensity,
      activeClones: this.hudCloneSnapshots,
    };
  }

  private triggerSlotContactVanish(
    slot: CloneSlot,
    soundEngine?: HorrorSoundEngine,
  ): void {
    // Immediately hide Lisette's 3D body at the moment of contact and burst into mirror shards
    slot.rig.rootGroup.visible = false;
    slot.portalGroup.visible = false;
    slot.emergenceShardsGroup.visible = false;

    slot.phase = "vanishing";
    slot.phaseTimer = 0;
    slot.vanishOriginX = slot.worldX;
    slot.vanishOriginY = slot.worldY;
    slot.vanishOriginZ = slot.worldZ;
    slot.shatterGroup.visible = true;
    slot.shatterGroup.position.set(
      slot.worldX,
      slot.worldY + 1.0,
      slot.worldZ,
    );
    slot.shatterGroup.updateMatrixWorld(true);
    slot.shatterMat.opacity = 0.95;

    this.contactShockIntensity = 1.0;
    soundEngine?.triggerContactVanishShockSfx();
  }

  private triggerSlotSilentVanish(slot: CloneSlot): void {
    slot.rig.rootGroup.visible = false;
    slot.portalGroup.visible = false;
    slot.emergenceShardsGroup.visible = false;

    slot.phase = "vanishing";
    slot.phaseTimer = 0;
    slot.vanishOriginX = slot.worldX;
    slot.vanishOriginY = slot.worldY;
    slot.vanishOriginZ = slot.worldZ;
    slot.shatterGroup.visible = true;
    slot.shatterGroup.position.set(
      slot.worldX,
      slot.worldY + 1.0,
      slot.worldZ,
    );
    slot.shatterGroup.updateMatrixWorld(true);
    slot.shatterMat.opacity = 0.55;
  }

  private scheduleCooldownIfWaveFinished(): void {
    const stillActive = this.slots.some((s) => s.phase !== "dormant");
    if (!stillActive) {
      this.cooldownTimer =
        LISETTE_COOLDOWN_MIN_SEC +
        Math.random() * (LISETTE_COOLDOWN_MAX_SEC - LISETTE_COOLDOWN_MIN_SEC);
      this.currentWaveLabel = null;
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.onVrmReadyCallback = null;
    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i];
      slot.rig.dispose();
      slot.portalRingMat.dispose();
      slot.portalCrackMat.dispose();
      slot.portalApertureMat.dispose();
      slot.portalFlashMat.dispose();
      slot.emergenceShardMat.dispose();
      slot.shatterMat.dispose();
    }
    for (let i = 0; i < this.sharedGeometries.length; i++) {
      this.sharedGeometries[i].dispose();
    }
    for (let i = 0; i < this.sharedMaterials.length; i++) {
      this.sharedMaterials[i].dispose();
    }
  }
}
