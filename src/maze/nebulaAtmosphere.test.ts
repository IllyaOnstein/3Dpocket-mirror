/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from "node:test";
import assert from "node:assert/strict";
import {
  computeNebulaLightingModulation,
  getNebulaAtmosphereTintRgb,
  shouldForcePlanarReflectionRefresh,
} from "./nebulaAtmosphere";

test("computeNebulaLightingModulation produces smooth, bounded living lighting in dream mode", () => {
  const m0 = computeNebulaLightingModulation(0, "dream", false, 0.25, 1.0);
  const m5 = computeNebulaLightingModulation(5.2, "dream", false, 0.25, 1.0);

  // Sky light color stays within valid 0..1 bounds and subtly shifts over time
  for (const ch of [...m0.hemiSkyRgb, ...m5.hemiSkyRgb]) {
    assert.ok(ch >= 0 && ch <= 1, `channel ${ch} out of range`);
  }
  const colorDiff =
    Math.abs(m0.hemiSkyRgb[0] - m5.hemiSkyRgb[0]) +
    Math.abs(m0.hemiSkyRgb[1] - m5.hemiSkyRgb[1]) +
    Math.abs(m0.hemiSkyRgb[2] - m5.hemiSkyRgb[2]);
  assert.ok(colorDiff > 0.01, "sky color should subtly evolve as nebula flows");

  // Moonlight key modulation stays gentle (never strobing)
  assert.ok(m0.keyIntensityScale >= 0.9 && m0.keyIntensityScale <= 1.1);
  assert.ok(m5.keyIntensityScale >= 0.9 && m5.keyIntensityScale <= 1.1);

  // God-ray shimmer stays subtle and bounded
  assert.ok(m0.godRayOpacityScale >= 0.75 && m0.godRayOpacityScale <= 1.3);
  assert.ok(m5.fpLanternIntensity > 0.5 && m5.fpLanternIntensity < 2.0);
});

test("computeNebulaLightingModulation scales focal lights with brightnessMultiplier", () => {
  const normal = computeNebulaLightingModulation(2.0, "dream", false, 0.2, 1.0);
  const bright = computeNebulaLightingModulation(2.0, "dream", false, 0.2, 2.0);
  assert.ok(Math.abs(bright.shrineIntensity - normal.shrineIntensity * 2.0) < 1e-6);
  assert.ok(Math.abs(bright.rotundaIntensity - normal.rotundaIntensity * 2.0) < 1e-6);
  assert.ok(Math.abs(bright.fpLanternIntensity - normal.fpLanternIntensity * 2.0) < 1e-6);
});

test("computeNebulaLightingModulation enforces dark horror mode atmosphere", () => {
  const h = computeNebulaLightingModulation(3.5, "horror", true, 0.85, 1.0);
  assert.ok(h.godRayOpacityScale <= 0.2);
  assert.ok(h.fpLanternIntensity >= 2.4);
  assert.deepEqual(getNebulaAtmosphereTintRgb("horror"), [0.02, 0.04, 0.04]);
});

test("shouldForcePlanarReflectionRefresh prevents 60Hz offscreen thrashing during stationary nebula flow", () => {
  // Stationary first-person frame on GPU: most frames must NOT force reflection re-render
  let forcedCount = 0;
  for (let seq = 1; seq <= 60; seq++) {
    const forced = shouldForcePlanarReflectionRefresh({
      isSoftwareGl: false,
      isFirstPerson: true,
      isWhitebox: false,
      isHorrorMode: false,
      hasSceneMotion: false,
      forceRefresh: false,
      renderSeq: seq,
    });
    if (forced) forcedCount++;
  }
  assert.equal(forcedCount, 2, "only 2 low-cadence idle reflection syncs per 60 frames");

  // Active player/camera motion on GPU immediately refreshes reflections
  assert.equal(
    shouldForcePlanarReflectionRefresh({
      isSoftwareGl: false,
      isFirstPerson: true,
      isWhitebox: false,
      isHorrorMode: false,
      hasSceneMotion: true,
      forceRefresh: false,
      renderSeq: 7,
    }),
    true,
  );

  // Software WebGL stays idle-free when stationary so headless renders stay fast
  assert.equal(
    shouldForcePlanarReflectionRefresh({
      isSoftwareGl: true,
      isFirstPerson: true,
      isWhitebox: false,
      isHorrorMode: false,
      hasSceneMotion: false,
      forceRefresh: false,
      renderSeq: 30,
    }),
    false,
  );
});
