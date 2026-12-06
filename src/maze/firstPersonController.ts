/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * First-Person Labyrinth Movement, Wall/Mirror Collision Resolution,
 * Smooth Terraced Elevation Interpolation, and Spawn Landmarks.
 */

import {
  MAP_WIDTH,
  MAP_HEIGHT,
  TILE_SIZE,
  WALKABLE_GRID_2D,
  LANDMARKS,
  getTileElevation,
} from "./labyrinthData";

export const PLAYER_EYE_HEIGHT = 1.48;
export const FP_CHARACTER_SCALE = 0.88;
export const PLAYER_COLLISION_RADIUS = 0.21;
export const PLAYER_WALK_SPEED = 5.4;
export const PLAYER_SPRINT_MULTIPLIER = 1.65;
export const PLAYER_TURN_SPEED = 1.85; // rad/sec for Q/E or Left/Right arrow keys
export const FP_DEFAULT_FOV = 62;
export const FP_MIN_FOV = 24;
export const FP_MAX_FOV = 95;

/**
 * Computes the next clamped First-Person vertical FOV (in degrees) from a mouse-wheel event.
 * Negative deltaY (scroll up) narrows FOV to zoom in; positive deltaY (scroll down) widens FOV to zoom out.
 */
export function computeNextFirstPersonFov(
  currentFov: number,
  deltaY: number,
  deltaMode = 0,
): number {
  const baseFov = Number.isFinite(currentFov) ? currentFov : FP_DEFAULT_FOV;
  if (!Number.isFinite(deltaY) || deltaY === 0) {
    return Math.max(FP_MIN_FOV, Math.min(FP_MAX_FOV, baseFov));
  }
  const modeScale = deltaMode === 1 ? 16 : deltaMode === 2 ? 400 : 1;
  const clampedDeltaPx = Math.max(-160, Math.min(160, deltaY * modeScale));
  const nextFov = baseFov + clampedDeltaPx * 0.04;
  return Math.max(FP_MIN_FOV, Math.min(FP_MAX_FOV, Number(nextFov.toFixed(2))));
}

export interface FirstPersonSpawnPoint {
  id: string;
  name: string;
  subtitle: string;
  gridX: number;
  gridY: number;
  worldX: number;
  worldZ: number;
  /** Heading yaw in radians: 0 = North (-Z), PI/2 = West (-X), -PI/2 = East (+X), PI = South (+Z) */
  yaw: number;
  pitch: number;
}

export const FIRST_PERSON_SPAWNS: readonly FirstPersonSpawnPoint[] = [
  {
    id: "central_pavilion",
    name: "Central Mirror Pavilion",
    subtitle: "Goldia Before the Octagonal 8-Mirror Ring",
    gridX: 37,
    gridY: 38,
    worldX: -2.0,
    worldZ: -1.4,
    yaw: 0,
    pitch: 0.0,
  },
  {
    id: "east_gallery",
    name: "Grand East Mirror Gallery",
    subtitle: "Long Double-Sided Mirror Avenue",
    gridX: 52,
    gridY: 40,
    worldX: 12.5,
    worldZ: 0.4,
    yaw: 0.05,
    pitch: 0.0,
  },
  {
    id: "sanctuary_approach",
    name: "Rose Sanctuary Altar",
    subtitle: "Before the Sovereign Throne & Triptych Mirrors",
    gridX: 11,
    gridY: 6,
    worldX: -28.0,
    worldZ: -33.8,
    yaw: 0,
    pitch: 0.0,
  },
  {
    id: "cloister_plaza",
    name: "Lower Cloister Plaza",
    subtitle: "South-West Candlelit Mirror Courtyard",
    gridX: 18,
    gridY: 56,
    worldX: -21.0,
    worldZ: 16.5,
    yaw: 0,
    pitch: 0.0,
  },
  {
    id: "nw_labyrinth",
    name: "Upper Labyrinth Crossroads",
    subtitle: "North-West Mirror Corridor Junction",
    gridX: 20,
    gridY: 26,
    worldX: -19.0,
    worldZ: -13.5,
    yaw: -Math.PI * 0.35,
    pitch: 0.0,
  },
];

/**
 * Precomputed 79x80 regularized walkability grid matching `generateCorridorWallMirrors()`
 * (includes the 3-tile-wide Rose Sanctuary ceremonial approach and outer-corner notch completion).
 */
const REGULARIZED_WALK_GRID: readonly (readonly number[])[] = (() => {
  const raw = (x: number, y: number): number => {
    if (x < 0 || x >= MAP_WIDTH || y < 0 || y >= MAP_HEIGHT) return 0;
    if (x >= 10 && x <= 12 && y >= 8 && y <= 12) return 1;
    return WALKABLE_GRID_2D[y]?.[x] === 1 ? 1 : 0;
  };

  return Array.from({ length: MAP_HEIGHT }, (_, y) =>
    Array.from({ length: MAP_WIDTH }, (__, x) => {
      if (raw(x, y) === 1) return 1;
      const n = raw(x, y - 1);
      const s = raw(x, y + 1);
      const w = raw(x - 1, y);
      const e = raw(x + 1, y);
      if (n + s + w + e !== 2) return 0;
      const dy = n ? -1 : s ? 1 : 0;
      const dx = w ? -1 : e ? 1 : 0;
      if (dx === 0 || dy === 0) return 0;
      if (raw(x + dx, y + dy) === 1 && raw(x - dx, y - dy) === 0) {
        if (raw(x + dx, y - dy) === 0 || raw(x - dx, y + dy) === 0) {
          return 1;
        }
      }
      return 0;
    }),
  );
})();

/**
 * Converts continuous world `(wx, wz)` to continuous grid `(gx, gy)`.
 */
export function worldToGridContinuous(
  wx: number,
  wz: number,
): [number, number] {
  return [wx / TILE_SIZE + 39, wz / TILE_SIZE + 39.5];
}

/**
 * Converts continuous world `(wx, wz)` to rounded integer tile coordinates `[tx, ty]`.
 */
export function worldToTileClamped(wx: number, wz: number): [number, number] {
  const [gx, gy] = worldToGridContinuous(wx, wz);
  const tx = Math.max(0, Math.min(MAP_WIDTH - 1, Math.round(gx)));
  const ty = Math.max(0, Math.min(MAP_HEIGHT - 1, Math.round(gy)));
  return [tx, ty];
}

/**
 * Checks whether a single point `(wx, wz)` in world space lies on a walkable
 * corridor tile or inside one of the two grand octagonal mirror plazas.
 */
export function isWorldPointOnWalkableFloor(wx: number, wz: number): boolean {
  // 1. Central Octagonal Mirror Pavilion interior and passages through the 8 mirrors to connecting corridors
  const rotundaWorld = LANDMARKS.centralPavilion.world;
  const dxRot = wx - rotundaWorld.worldX;
  const dzRot = wz - rotundaWorld.worldZ;
  const distRot = Math.hypot(dxRot, dzRot);
  if (
    distRot <= 3.25 ||
    (Math.abs(dxRot) <= 0.68 && Math.abs(dzRot) <= 4.65) ||
    (Math.abs(dzRot) <= 0.68 && Math.abs(dxRot) <= 4.65)
  ) {
    return true;
  }

  // 2. Rose Sanctuary Octagonal Altar Dais interior floor (centered at z = sanctuaryWorld.worldZ - 1.5)
  const sanctuaryWorld = LANDMARKS.sanctuaryAltar.world;
  if (
    Math.hypot(wx - sanctuaryWorld.worldX, wz - (sanctuaryWorld.worldZ - 1.5)) <=
    3.42
  ) {
    return true;
  }

  // 3. Regularized 79x80 corridor tile grid
  const [gx, gy] = worldToGridContinuous(wx, wz);
  const ix = Math.round(gx);
  const iy = Math.round(gy);
  if (ix < 0 || ix >= MAP_WIDTH || iy < 0 || iy >= MAP_HEIGHT) return false;
  return REGULARIZED_WALK_GRID[iy]?.[ix] === 1;
}

/**
 * Checks whether a cylindrical player footprint of `radius` centered at `(wx, wz)`
 * fits cleanly inside the mirror-enclosed corridor without clipping into mirror frames.
 */
export function isPlayerFootprintWalkable(
  wx: number,
  wz: number,
  radius = PLAYER_COLLISION_RADIUS,
): boolean {
  if (!isWorldPointOnWalkableFloor(wx, wz)) return false;
  if (radius <= 0) return true;

  const diag = radius * 0.7071;
  return (
    isWorldPointOnWalkableFloor(wx + radius, wz) &&
    isWorldPointOnWalkableFloor(wx - radius, wz) &&
    isWorldPointOnWalkableFloor(wx, wz + radius) &&
    isWorldPointOnWalkableFloor(wx, wz - radius) &&
    isWorldPointOnWalkableFloor(wx + diag, wz + diag) &&
    isWorldPointOnWalkableFloor(wx - diag, wz + diag) &&
    isWorldPointOnWalkableFloor(wx + diag, wz - diag) &&
    isWorldPointOnWalkableFloor(wx - diag, wz - diag)
  );
}

// Precomputed deflection angles (in radians) for smooth tangential sliding along
// curved octagonal pavilion walls and corridor doorway corners
const SLIDE_DEFLECTION_ANGLES: readonly [number, number][] = [
  0.42, -0.42, 0.78, -0.78, 1.12, -1.12, 1.38, -1.38,
].map((ang) => [Math.cos(ang), Math.sin(ang)]);

/**
 * Resolves a desired horizontal step `(dx, dz)` from `(wx, wz)` with smooth axis-separated
 * and tangential wall sliding along the corridor mirrors and octagonal plazas.
 */
export function resolveFirstPersonStep(
  wx: number,
  wz: number,
  dx: number,
  dz: number,
  radius = PLAYER_COLLISION_RADIUS,
): { worldX: number; worldZ: number; blocked: boolean } {
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-6) {
    return { worldX: wx, worldZ: wz, blocked: false };
  }

  // Sub-step large deltas so fast movement never tunnels through thin corners
  const steps = Math.max(1, Math.ceil(dist / 0.16));
  const stepX = dx / steps;
  const stepZ = dz / steps;

  let curX = wx;
  let curZ = wz;
  let anyBlocked = false;

  for (let s = 0; s < steps; s++) {
    const nextX = curX + stepX;
    const nextZ = curZ + stepZ;

    if (isPlayerFootprintWalkable(nextX, nextZ, radius)) {
      curX = nextX;
      curZ = nextZ;
      continue;
    }

    anyBlocked = true;

    // Prioritize whichever axis has the larger movement intent
    const preferX = Math.abs(stepX) >= Math.abs(stepZ);
    const canSlideX =
      Math.abs(stepX) > 1e-5 && isPlayerFootprintWalkable(nextX, curZ, radius);
    const canSlideZ =
      Math.abs(stepZ) > 1e-5 && isPlayerFootprintWalkable(curX, nextZ, radius);

    if (preferX && canSlideX) {
      curX = nextX;
      continue;
    }
    if (!preferX && canSlideZ) {
      curZ = nextZ;
      continue;
    }
    if (canSlideX) {
      curX = nextX;
      continue;
    }
    if (canSlideZ) {
      curZ = nextZ;
      continue;
    }

    // Tangential deflection sliding: smoothly glides along curved octagonal walls
    // and nudges around corridor doorway corners even when moving along a cardinal axis
    for (let i = 0; i < SLIDE_DEFLECTION_ANGLES.length; i++) {
      const [cosA, sinA] = SLIDE_DEFLECTION_ANGLES[i];
      const defX = (stepX * cosA - stepZ * sinA) * 0.78;
      const defZ = (stepX * sinA + stepZ * cosA) * 0.78;
      if (isPlayerFootprintWalkable(curX + defX, curZ + defZ, radius)) {
        curX += defX;
        curZ += defZ;
        break;
      }
    }
  }

  return { worldX: curX, worldZ: curZ, blocked: anyBlocked };
}

/**
 * Computes a smooth, continuous floor elevation at world `(wx, wz)` by bilinearly
 * blending `getTileElevation` across the 4 nearest grid cells.
 */
export function getSmoothFloorElevation(wx: number, wz: number): number {
  const [gx, gy] = worldToGridContinuous(wx, wz);
  const x0 = Math.max(0, Math.min(MAP_WIDTH - 1, Math.floor(gx)));
  const y0 = Math.max(0, Math.min(MAP_HEIGHT - 1, Math.floor(gy)));
  const x1 = Math.max(0, Math.min(MAP_WIDTH - 1, x0 + 1));
  const y1 = Math.max(0, Math.min(MAP_HEIGHT - 1, y0 + 1));

  const tx = gx - x0;
  const ty = gy - y0;

  const e00 = getTileElevation(x0, y0);
  const e10 = getTileElevation(x1, y0);
  const e01 = getTileElevation(x0, y1);
  const e11 = getTileElevation(x1, y1);

  const top = e00 * (1 - tx) + e10 * tx;
  const bot = e01 * (1 - tx) + e11 * tx;
  return top * (1 - ty) + bot * ty;
}

/**
 * Finds the nearest valid walkable world coordinate to `(wx, wz)` so entering
 * First-Person mode from any camera angle snaps cleanly onto a walkable corridor bridge.
 */
export function findNearestWalkableWorldPos(
  wx: number,
  wz: number,
): { worldX: number; worldZ: number; gridX: number; gridY: number } {
  if (isPlayerFootprintWalkable(wx, wz)) {
    const [gx, gy] = worldToTileClamped(wx, wz);
    return { worldX: wx, worldZ: wz, gridX: gx, gridY: gy };
  }

  const [startGx, startGy] = worldToTileClamped(wx, wz);
  let bestGx = FIRST_PERSON_SPAWNS[0].gridX;
  let bestGy = FIRST_PERSON_SPAWNS[0].gridY;
  let bestDistSq = Infinity;

  // Prefer tiles where the full player collision cylinder fits cleanly
  for (let y = 0; y < MAP_HEIGHT; y++) {
    for (let x = 0; x < MAP_WIDTH; x++) {
      if (REGULARIZED_WALK_GRID[y]?.[x] === 1) {
        const candidateWx = (x - 39) * TILE_SIZE;
        const candidateWz = (y - 39.5) * TILE_SIZE;
        if (!isPlayerFootprintWalkable(candidateWx, candidateWz)) continue;
        const dSq =
          (x - startGx) * (x - startGx) + (y - startGy) * (y - startGy);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestGx = x;
          bestGy = y;
        }
      }
    }
  }

  return {
    worldX: (bestGx - 39) * TILE_SIZE,
    worldZ: (bestGy - 39.5) * TILE_SIZE,
    gridX: bestGx,
    gridY: bestGy,
  };
}

/**
 * Computes the exact world Y elevation where Goldia's boots rest flush on the floor:
 * - Inside the Central Mirror Pavilion (`dist <= 4.35` from `(-2.0, -0.5)`), the raised
 *   octagonal floor disk top surface sits at `baseTileY + 0.18` (`-5.82`), ramping smoothly
 *   to the corridor tile top (`baseTileY = -6.0`) across `4.35..4.75`.
 * - Inside the Rose Sanctuary Octagonal Altar Dais (`(-28.0, -33.0)`), the stepped marble
 *   altar and Sovereign Mirror base sit at `baseTileY + 0.55` (`-5.45`), ramping smoothly
 *   down the crimson carpet approach (`2.85..4.25`) to `baseTileY`.
 * - Everywhere else on corridor tiles, returns `baseTileY`.
 */
export function getCharacterGroundHeight(
  wx: number,
  wz: number,
  baseTileY?: number,
): number {
  const baseY =
    typeof baseTileY === "number" ? baseTileY : getSmoothFloorElevation(wx, wz);

  const rotundaWorld = LANDMARKS.centralPavilion.world;
  const distRot = Math.hypot(
    wx - rotundaWorld.worldX,
    wz - rotundaWorld.worldZ,
  );
  if (distRot <= 4.35) {
    return baseY + 0.18;
  }
  if (distRot < 4.75) {
    const t = (distRot - 4.35) / 0.4;
    return baseY + 0.18 * (1 - t);
  }

  const sanctuaryWorld = LANDMARKS.sanctuaryAltar.world;
  const distSanct = Math.hypot(
    wx - sanctuaryWorld.worldX,
    wz - (sanctuaryWorld.worldZ - 1.5),
  );
  if (distSanct <= 2.85) {
    return baseY + 0.55;
  }
  if (distSanct < 4.25) {
    const t = (distSanct - 2.85) / 1.4;
    return baseY + 0.55 * (1 - t);
  }

  return baseY;
}

export interface MirrorReflectionTuningParams {
  /** Ratio of player-to-mirror distance preserved in reflection (0.05 = close to glass, 1.0 = raw 2x optical distance) */
  distanceRatio: number;
  /** Additional depth offset along mirror normal in meters (negative = closer to mirror, positive = deeper) */
  depthOffset: number;
  /** Vertical height offset of reflected character in meters (negative = lower in mirror, positive = higher) */
  verticalOffset: number;
  /** Uniform scale of Goldia's 3D character model in First-Person mode (default 0.88) */
  characterScale: number;
  /** First-person camera eye height above floor in meters (default 1.48) */
  eyeHeight: number;
  /** Horizontal lateral shift parallel to mirror surface in meters (negative = left, positive = right) */
  lateralOffset: number;
}

export const DEFAULT_MIRROR_REFLECTION_TUNING: Readonly<MirrorReflectionTuningParams> =
  {
    distanceRatio: 0.18,
    depthOffset: 0.0,
    verticalOffset: -0.1,
    characterScale: FP_CHARACTER_SCALE,
    eyeHeight: PLAYER_EYE_HEIGHT,
    lateralOffset: 0.0,
  };

export interface MirrorReflectionPreset {
  id: string;
  label: string;
  description: string;
  params: Readonly<MirrorReflectionTuningParams>;
}

export const MIRROR_REFLECTION_PRESETS: readonly MirrorReflectionPreset[] = [
  {
    id: "intuitive",
    label: "直觉近景 (默认)",
    description: "消除2倍虚像缩远，平视对齐双眼与裙摆",
    params: DEFAULT_MIRROR_REFLECTION_TUNING,
  },
  {
    id: "fullbody",
    label: "全身穿衣镜",
    description: "稍退半步，在镜框内完整收入头顶至靴底",
    params: {
      distanceRatio: 0.34,
      depthOffset: 0.06,
      verticalOffset: -0.18,
      characterScale: 0.82,
      eyeHeight: 1.42,
      lateralOffset: 0.0,
    },
  },
  {
    id: "portrait",
    label: "半身特写",
    description: "贴近镜面玻璃，突出面部神态与哥特领口",
    params: {
      distanceRatio: 0.11,
      depthOffset: -0.03,
      verticalOffset: -0.06,
      characterScale: 0.92,
      eyeHeight: 1.5,
      lateralOffset: 0.0,
    },
  },
  {
    id: "optical",
    label: "1:1 物理远距",
    description: "原始几何反射 (2倍光学视距，不作拉近或下沉)",
    params: {
      distanceRatio: 1.0,
      depthOffset: 0.0,
      verticalOffset: 0.0,
      characterScale: 1.0,
      eyeHeight: 1.56,
      lateralOffset: 0.0,
    },
  },
];

/**
 * Clamps user-supplied mirror reflection tuning parameters to safe physical bounds.
 */
export function sanitizeMirrorReflectionTuning(
  input?: Partial<MirrorReflectionTuningParams>,
): MirrorReflectionTuningParams {
  const clamp = (val: number | undefined, def: number, min: number, max: number) =>
    typeof val === "number" && Number.isFinite(val)
      ? Math.max(min, Math.min(max, val))
      : def;

  return {
    distanceRatio: clamp(
      input?.distanceRatio,
      DEFAULT_MIRROR_REFLECTION_TUNING.distanceRatio,
      0.05,
      1.2,
    ),
    depthOffset: clamp(
      input?.depthOffset,
      DEFAULT_MIRROR_REFLECTION_TUNING.depthOffset,
      -0.6,
      1.2,
    ),
    verticalOffset: clamp(
      input?.verticalOffset,
      DEFAULT_MIRROR_REFLECTION_TUNING.verticalOffset,
      -0.6,
      0.6,
    ),
    characterScale: clamp(
      input?.characterScale,
      DEFAULT_MIRROR_REFLECTION_TUNING.characterScale,
      0.5,
      1.35,
    ),
    eyeHeight: clamp(
      input?.eyeHeight,
      DEFAULT_MIRROR_REFLECTION_TUNING.eyeHeight,
      1.0,
      1.85,
    ),
    lateralOffset: clamp(
      input?.lateralOffset,
      DEFAULT_MIRROR_REFLECTION_TUNING.lateralOffset,
      -0.5,
      0.5,
    ),
  };
}

export interface GoldiaFirstPersonTransformState {
  groundY: number;
  bodyYaw: number;
  headPitch: number;
  gaitMode: "run" | "walk" | "idle";
  eyeX: number;
  eyeY: number;
  eyeZ: number;
  lookDirX: number;
  lookDirY: number;
  lookDirZ: number;
}

/**
 * Pure helper that computes Goldia's first-person 3D avatar transform, gait mode,
 * and eye-level camera placement from the player's first-person controller state.
 */
export function computeGoldiaFirstPersonState(params: {
  fpX: number;
  fpZ: number;
  fpFloorY?: number;
  fpYaw: number;
  fpPitch: number;
  fpWalkPhase: number;
  fpBobWeight: number;
  isMoving: boolean;
  isSprinting: boolean;
  shockIntensity?: number;
  elapsedSec?: number;
  eyeHeight?: number;
}): GoldiaFirstPersonTransformState {
  const groundY = getCharacterGroundHeight(
    params.fpX,
    params.fpZ,
    params.fpFloorY,
  );

  // In Goldia's VRM local coordinates, +Z is her front face.
  // Since fpYaw = 0 looks North along -Z, bodyYaw = fpYaw + Math.PI aligns her front (+Z)
  // with the player's horizontal look vector (-sin(fpYaw), 0, -cos(fpYaw)).
  const bodyYaw = params.fpYaw + Math.PI;
  const headPitch = Math.max(-0.55, Math.min(0.55, params.fpPitch));
  const gaitMode: "run" | "walk" | "idle" = params.isMoving
    ? params.isSprinting
      ? "run"
      : "walk"
    : "idle";

  const bobY = Math.sin(params.fpWalkPhase) * 0.036 * params.fpBobWeight;
  const bobSway =
    Math.cos(params.fpWalkPhase * 0.5) * 0.016 * params.fpBobWeight;

  const shock = params.shockIntensity ?? 0;
  const elapsed = params.elapsedSec ?? 0;
  const shakeX = shock > 0.01 ? Math.sin(elapsed * 58.0) * 0.085 * shock : 0;
  const shakeY = shock > 0.01 ? Math.cos(elapsed * 67.0) * 0.075 * shock : 0;
  const shakePitch =
    shock > 0.01 ? Math.sin(elapsed * 49.0) * 0.045 * shock : 0;

  const effPitch = params.fpPitch + shakePitch;
  const cosPitch = Math.cos(effPitch);
  const lookDirX = -Math.sin(params.fpYaw) * cosPitch;
  const lookDirY = Math.sin(effPitch);
  const lookDirZ = -Math.cos(params.fpYaw) * cosPitch;

  // Keep horizontal eye position coaxial with Goldia's spine `(fpX, fpZ)` so the virtual
  // reflection ray `eye - reflectionCamera.position = 2 * d * mirrorNormal` is 100% collinear
  // with Goldia's mirror-normal offset from every viewing angle.
  const rightX = Math.cos(params.fpYaw);
  const rightZ = -Math.sin(params.fpYaw);

  const resolvedEyeHeight =
    typeof params.eyeHeight === "number" && Number.isFinite(params.eyeHeight)
      ? params.eyeHeight
      : PLAYER_EYE_HEIGHT;

  const eyeX = params.fpX + rightX * (bobSway + shakeX);
  const eyeY = groundY + resolvedEyeHeight + bobY + shakeY;
  const eyeZ = params.fpZ + rightZ * (bobSway + shakeX);

  return {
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
  };
}

export interface MirrorReflectedGoldiaPlacement {
  reflX: number;
  reflY: number;
  reflZ: number;
  characterScale: number;
  effectiveMirrorDist: number;
}

/**
 * Computes Goldia's per-mirror reflection placement so her reflection in any mirror
 * matches natural first-person perspective intuition and responds to live user tuning:
 * 1. Compresses or adjusts the virtual reflection distance along `-mirrorNormal`
 *    using `distanceRatio` and `depthOffset`.
 * 2. Adjusts vertical placement using `verticalOffset` and lateral placement parallel
 *    to the mirror surface using `lateralOffset`.
 */
export function computeMirrorReflectedGoldiaTransform(params: {
  fpX: number;
  fpZ: number;
  groundY: number;
  mirrorPlaneX: number;
  mirrorPlaneZ: number;
  mirrorNormalX: number;
  mirrorNormalZ: number;
  isCharacterOnlyMirror: boolean;
  tuning?: Partial<MirrorReflectionTuningParams>;
}): MirrorReflectedGoldiaPlacement {
  const t = sanitizeMirrorReflectionTuning(params.tuning);

  const nLen =
    Math.hypot(params.mirrorNormalX, params.mirrorNormalZ) || 1.0;
  const nx = params.mirrorNormalX / nLen;
  const nz = params.mirrorNormalZ / nLen;

  // Right tangent vector parallel to the mirror glass from the viewer's perspective
  const tangentRightX = nz;
  const tangentRightZ = -nx;

  const dPlayer =
    (params.fpX - params.mirrorPlaneX) * nx +
    (params.fpZ - params.mirrorPlaneZ) * nz;

  const corridorExtraDrop = params.isCharacterOnlyMirror
    ? 0.05 * Math.max(0, 1 - t.distanceRatio)
    : 0.0;
  const reflY = params.groundY + t.verticalOffset - corridorExtraDrop;

  if (dPlayer <= 0.14) {
    return {
      reflX: params.fpX + tangentRightX * t.lateralOffset,
      reflY,
      reflZ: params.fpZ + tangentRightZ * t.lateralOffset,
      characterScale: t.characterScale,
      effectiveMirrorDist: Math.max(0, dPlayer),
    };
  }

  // Pull Goldia along the exact reflection ray (-nx, -nz) toward the mirror plane
  const effectiveMirrorDist = Math.max(
    0.08,
    dPlayer * t.distanceRatio + t.depthOffset,
  );
  const pullDist = dPlayer - effectiveMirrorDist;

  const reflX =
    params.fpX - nx * pullDist + tangentRightX * t.lateralOffset;
  const reflZ =
    params.fpZ - nz * pullDist + tangentRightZ * t.lateralOffset;

  return {
    reflX,
    reflY,
    reflZ,
    characterScale: t.characterScale,
    effectiveMirrorDist,
  };
}


