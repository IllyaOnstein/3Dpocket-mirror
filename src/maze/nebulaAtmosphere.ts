/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pure mathematical modulation & performance-gating helpers for the animated
 * first-person sky nebula and realistic dynamic lighting effects.
 */

export type NebulaAtmospherePresetId =
  | "dream"
  | "blueprint"
  | "sanctuary"
  | "horror";

export interface NebulaLightingModulation {
  /** Subtle living hemisphere sky color RGB (0..1) synchronized with drifting nebula hues. */
  hemiSkyRgb: [number, number, number];
  /** Moonlight key light multiplier (cloud-veil modulation). */
  keyIntensityScale: number;
  /** Warm gold rim light multiplier. */
  rimIntensityScale: number;
  /** Volumetric god-ray opacity multiplier synced with moonlight cloud veils. */
  godRayOpacityScale: number;
  /** Focal shrine point light intensity (already scaled by brightness). */
  shrineIntensity: number;
  /** Focal central rotunda point light intensity (already scaled by brightness). */
  rotundaIntensity: number;
  /** Focal courtyard point light intensity (already scaled by brightness). */
  courtyardIntensity: number;
  /** First-person warm handheld lantern intensity (already scaled by brightness). */
  fpLanternIntensity: number;
  /** First-person handheld lantern warm RGB (0..1) with living flame warmth shift. */
  fpLanternRgb: [number, number, number];
  /** Soft candle halo sprite opacity breathing. */
  candleHaloOpacity: number;
}

export interface ReflectionRefreshGateParams {
  isSoftwareGl: boolean;
  isFirstPerson: boolean;
  isWhitebox: boolean;
  isHorrorMode: boolean;
  hasSceneMotion: boolean;
  forceRefresh: boolean;
  renderSeq: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number,
): [number, number, number] {
  const k = clamp(t, 0, 1);
  return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
}

const PRESET_SKY_PALETTES: Record<
  Exclude<NebulaAtmospherePresetId, "horror">,
  {
    primary: [number, number, number];
    secondary: [number, number, number];
    accent: [number, number, number];
    shrineBase: number;
    rotundaBase: number;
    courtyardBase: number;
  }
> = {
  dream: {
    // Cool sapphire -> soft amethyst-violet -> celestial ice-cyan
    primary: [0.42, 0.55, 1.0],
    secondary: [0.64, 0.48, 0.98],
    accent: [0.36, 0.72, 0.98],
    shrineBase: 48,
    rotundaBase: 42,
    courtyardBase: 45,
  },
  blueprint: {
    // Emerald-teal -> aquamarine -> pale celadon starlight
    primary: [0.47, 0.91, 0.78],
    secondary: [0.36, 0.82, 0.94],
    accent: [0.58, 0.96, 0.82],
    shrineBase: 52,
    rotundaBase: 42,
    courtyardBase: 45,
  },
  sanctuary: {
    // Royal amethyst -> rose-orchid -> warm violet moonlight
    primary: [0.7, 0.53, 1.0],
    secondary: [0.92, 0.52, 0.88],
    accent: [0.62, 0.66, 1.0],
    shrineBase: 58,
    rotundaBase: 42,
    courtyardBase: 45,
  },
};

/**
 * Computes smooth, realistic living light modulation synchronized with the
 * drifting sky nebula clouds and organic candlelight breathing.
 */
export function computeNebulaLightingModulation(
  elapsedTime: number,
  preset: NebulaAtmospherePresetId,
  isHorrorMode: boolean,
  terrorLevel = 0.25,
  brightnessMultiplier = 1.0,
): NebulaLightingModulation {
  const t = Number.isFinite(elapsedTime) ? elapsedTime : 0;
  const b = clamp(Number.isFinite(brightnessMultiplier) ? brightnessMultiplier : 1.0, 0.1, 3.0);
  const terror = clamp(Number.isFinite(terrorLevel) ? terrorLevel : 0.25, 0, 1);

  if (isHorrorMode || preset === "horror") {
    const flicker =
      Math.sin(t * 11.7) * 0.35 +
      Math.cos(t * 23.3) * 0.25 +
      Math.sin(t * 37.1) * 0.18;
    const dip = Math.sin(t * 3.1) < -0.82 ? 0.45 : 1.0;

    const flameWave =
      Math.sin(t * 7.3) * 0.07 +
      Math.cos(t * 13.7) * 0.05 +
      Math.sin(t * 23.1) * 0.03;
    const terrorFlicker = 1.0 - Math.sin(t * 3.7) * 0.06 * terror;

    return {
      hemiSkyRgb: [0.196, 0.392, 0.353], // #32645a
      keyIntensityScale: 1.0,
      rimIntensityScale: 1.0,
      godRayOpacityScale: 0.15,
      shrineIntensity: Math.max(4, (18 + flicker * 6 * terror) * dip) * b,
      rotundaIntensity: Math.max(4, (14 + flicker * 6 * terror) * dip) * b,
      courtyardIntensity: Math.max(4, 12 + flicker * 4) * b,
      fpLanternIntensity: Math.max(2.4, 3.9 * (1.0 + flameWave) * terrorFlicker) * b,
      fpLanternRgb: [1.0, 0.875, 0.627], // #ffdfa0
      candleHaloOpacity: clamp(0.54 + flameWave * 0.6, 0.38, 0.72),
    };
  }

  const pal = PRESET_SKY_PALETTES[preset];

  // Slow organic nebula river color wave (~18-26s cycle so it feels celestial, never disco)
  const nebulaPhaseA = Math.sin(t * 0.26) * 0.5 + 0.5;
  const nebulaPhaseB = Math.sin(t * 0.17 + 1.8) * 0.5 + 0.5;
  const skyMix1 = lerpRgb(pal.primary, pal.secondary, nebulaPhaseA * 0.42);
  const hemiSkyRgb = lerpRgb(skyMix1, pal.accent, nebulaPhaseB * 0.24);

  // Subtle moonlight cloud-veil transmission modulation (±7%)
  const cloudVeilWave =
    Math.sin(t * 0.42) * 0.045 + Math.cos(t * 0.29 + 0.9) * 0.025;
  const keyIntensityScale = 1.0 + cloudVeilWave;
  const rimIntensityScale = 1.0 + Math.sin(t * 0.55 + 1.2) * 0.055;

  // Volumetric god-rays breathe gently in sync with the drifting cosmic cloud veil
  const godRayOpacityScale = clamp(
    1.0 + cloudVeilWave * 2.2 + Math.sin(t * 0.78) * 0.06,
    0.78,
    1.26,
  );

  // Warm multi-harmonic candle/crystal radiance on landmark lights
  const shrineBreath = Math.sin(t * 2.1) * 3.4 + Math.cos(t * 4.7) * 1.1;
  const rotundaBreath = Math.sin(t * 1.65 + 0.8) * 2.6 + Math.cos(t * 3.9) * 0.9;
  const courtyardBreath = Math.sin(t * 1.4 + 2.1) * 2.2;

  // Realistic warm handheld lantern flame breath in non-horror First-Person mode
  const warmFlame =
    Math.sin(t * 5.4) * 0.055 +
    Math.cos(t * 11.2 + 0.6) * 0.032 +
    Math.sin(t * 17.8) * 0.015;
  const fpLanternIntensity = Math.max(0.55, 1.18 * (1.0 + warmFlame)) * b;
  // Subtle warm amber-gold hue shift as the lantern flame breathes
  const warmthT = clamp(0.5 + warmFlame * 4.0, 0, 1);
  const fpLanternRgb = lerpRgb(
    [1.0, 0.84, 0.56], // deeper golden candle flame
    [1.0, 0.92, 0.72], // brighter warm ivory-gold flame
    warmthT,
  );

  const candleHaloOpacity = clamp(0.72 + warmFlame * 1.1, 0.58, 0.86);

  return {
    hemiSkyRgb,
    keyIntensityScale,
    rimIntensityScale,
    godRayOpacityScale,
    shrineIntensity: (pal.shrineBase + shrineBreath) * b,
    rotundaIntensity: (pal.rotundaBase + rotundaBreath) * b,
    courtyardIntensity: (pal.courtyardBase + courtyardBreath) * b,
    fpLanternIntensity,
    fpLanternRgb,
    candleHaloOpacity,
  };
}

/**
 * Returns the subtle nebula atmosphere tint RGB for sky shaders matching the active preset.
 */
export function getNebulaAtmosphereTintRgb(
  preset: NebulaAtmospherePresetId,
): [number, number, number] {
  if (preset === "blueprint") return [0.78, 1.06, 0.98];
  if (preset === "sanctuary") return [1.08, 0.86, 1.06];
  if (preset === "horror") return [0.02, 0.04, 0.04];
  return [1.0, 0.98, 1.04]; // dream
}

/**
 * Gates offscreen planar mirror reflection passes so continuous first-person sky
 * nebula animation stays butter-smooth (zero redundant 60Hz offscreen re-renders
 * when stationary, while updating immediately during camera/player motion).
 */
export function shouldForcePlanarReflectionRefresh(
  params: ReflectionRefreshGateParams,
): boolean {
  if (params.forceRefresh || params.isWhitebox) return true;

  if (params.isSoftwareGl) {
    return (
      (params.isHorrorMode || params.hasSceneMotion) &&
      params.renderSeq % 8 === 0
    );
  }

  if (params.isHorrorMode || params.hasSceneMotion) {
    return true;
  }

  // Stationary in First-Person mode with flowing sky nebula:
  // refresh planar mirrors gently (~2Hz at 60fps) so mirror skies drift subtly
  // without paying the cost of offscreen passes on 29 out of 30 frames.
  if (params.isFirstPerson && params.renderSeq > 0 && params.renderSeq % 30 === 0) {
    return true;
  }

  return false;
}
