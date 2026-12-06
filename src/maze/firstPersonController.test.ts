import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  FIRST_PERSON_SPAWNS,
  FP_CHARACTER_SCALE,
  FP_DEFAULT_FOV,
  FP_MIN_FOV,
  FP_MAX_FOV,
  computeNextFirstPersonFov,
  MIRROR_REFLECTION_PRESETS,
  sanitizeMirrorReflectionTuning,
  getCharacterGroundHeight,
  computeGoldiaFirstPersonState,
  computeMirrorReflectedGoldiaTransform,
  isPlayerFootprintWalkable,
  resolveFirstPersonStep,
} from "./firstPersonController";

describe("Goldia First-Person Controller & Mirror Reflection Alignment", () => {
  it("spawns Goldia in the Central Mirror Pavilion facing the North mirror on walkable floor", () => {
    const centralSpawn = FIRST_PERSON_SPAWNS[0];
    assert.equal(centralSpawn.id, "central_pavilion");
    assert.equal(centralSpawn.yaw, 0);
    assert.equal(
      isPlayerFootprintWalkable(centralSpawn.worldX, centralSpawn.worldZ),
      true,
      "Central pavilion spawn must be walkable",
    );

    const groundY = getCharacterGroundHeight(
      centralSpawn.worldX,
      centralSpawn.worldZ,
      -6.0,
    );
    assert.ok(
      Math.abs(groundY - -5.82) < 1e-4,
      `Expected rotunda groundY -5.82, got ${groundY}`,
    );
  });

  it("transitions Goldia ground height smoothly across rotunda disk (-5.82), corridor (-6.0), and Rose Sanctuary dais (-5.45)", () => {
    const rotundaY = getCharacterGroundHeight(-2.0, -0.5, -6.0);
    const corridorY = getCharacterGroundHeight(13.0, 0.5, -6.0);
    const sanctuaryY = getCharacterGroundHeight(-28.0, -33.8, -6.0);
    assert.ok(Math.abs(rotundaY - -5.82) < 1e-4);
    assert.ok(Math.abs(corridorY - -6.0) < 1e-4);
    assert.ok(Math.abs(sanctuaryY - -5.45) < 1e-4);
  });

  it("aligns Goldia VRM bodyYaw (+Z front) with player look vector and selects gait mode", () => {
    const idleState = computeGoldiaFirstPersonState({
      fpX: -2.0,
      fpZ: -2.0,
      fpFloorY: -6.0,
      fpYaw: 0,
      fpPitch: 0,
      fpWalkPhase: 0,
      fpBobWeight: 0,
      isMoving: false,
      isSprinting: false,
      eyeHeight: 1.42,
    });
    assert.equal(idleState.gaitMode, "idle");
    assert.ok(Math.abs(idleState.bodyYaw - Math.PI) < 1e-6);
    assert.ok(Math.abs(idleState.eyeY - (-5.82 + 1.42)) < 1e-5);
    // Forward vector of Goldia (+Z rotated by bodyYaw around Y) must match horizontal lookDir
    const goldiaFrontX = Math.sin(idleState.bodyYaw);
    const goldiaFrontZ = Math.cos(idleState.bodyYaw);
    assert.ok(Math.abs(goldiaFrontX - 0) < 1e-5);
    assert.ok(Math.abs(goldiaFrontZ - -1) < 1e-5);

    const walkState = computeGoldiaFirstPersonState({
      fpX: -2.0,
      fpZ: -2.0,
      fpFloorY: -6.0,
      fpYaw: Math.PI * 0.5,
      fpPitch: 0.1,
      fpWalkPhase: 1.2,
      fpBobWeight: 1.0,
      isMoving: true,
      isSprinting: false,
    });
    assert.equal(walkState.gaitMode, "walk");

    const runState = computeGoldiaFirstPersonState({
      fpX: -2.0,
      fpZ: -2.0,
      fpFloorY: -6.0,
      fpYaw: -Math.PI * 0.5,
      fpPitch: 0,
      fpWalkPhase: 2.4,
      fpBobWeight: 1.0,
      isMoving: true,
      isSprinting: true,
    });
    assert.equal(runState.gaitMode, "run");
  });

  it("pulls Goldia closer to the mirror plane and lowers her vertical placement for natural first-person reflections", () => {
    // North mirror at z = -3.68, normal = (0, 0, +1), player at (-2.0, -2.0) (dPlayer = 1.68m)
    const centralRefl = computeMirrorReflectedGoldiaTransform({
      fpX: -2.0,
      fpZ: -2.0,
      groundY: -5.82,
      mirrorPlaneX: -2.0,
      mirrorPlaneZ: -3.68,
      mirrorNormalX: 0,
      mirrorNormalZ: 1,
      isCharacterOnlyMirror: false,
    });
    assert.equal(centralRefl.reflX, -2.0);
    assert.ok(
      centralRefl.reflZ < -3.2 && centralRefl.reflZ > -3.55,
      `Expected reflZ to be pulled closer to North mirror (-3.68), got ${centralRefl.reflZ}`,
    );
    assert.ok(centralRefl.reflY < -5.82);
    assert.equal(centralRefl.characterScale, FP_CHARACTER_SCALE);

    // Corridor mirror at z = -1.04, normal = (0, 0, +1), player at (12.5, 0.2)
    const corridorRefl = computeMirrorReflectedGoldiaTransform({
      fpX: 12.5,
      fpZ: 0.2,
      groundY: -6.0,
      mirrorPlaneX: 12.5,
      mirrorPlaneZ: -1.04,
      mirrorNormalX: 0,
      mirrorNormalZ: 1,
      isCharacterOnlyMirror: true,
    });
    assert.equal(corridorRefl.reflX, 12.5);
    assert.ok(corridorRefl.reflZ < -0.65 && corridorRefl.reflZ > -0.9);
    assert.ok(Math.abs(corridorRefl.reflY - -6.141) < 1e-3);
  });

  it("applies user-adjustable mirror reflection tuning parameters and presets accurately", () => {
    assert.equal(MIRROR_REFLECTION_PRESETS.length, 4);

    // 1:1 optical preset should keep Goldia at her exact physical floor coordinates
    const opticalPreset = MIRROR_REFLECTION_PRESETS.find(
      (p) => p.id === "optical",
    )!;
    const opticalRefl = computeMirrorReflectedGoldiaTransform({
      fpX: -2.0,
      fpZ: -2.0,
      groundY: -5.82,
      mirrorPlaneX: -2.0,
      mirrorPlaneZ: -3.68,
      mirrorNormalX: 0,
      mirrorNormalZ: 1,
      isCharacterOnlyMirror: false,
      tuning: opticalPreset.params,
    });
    assert.ok(Math.abs(opticalRefl.reflX - -2.0) < 1e-6);
    assert.ok(Math.abs(opticalRefl.reflZ - -2.0) < 1e-6);
    assert.ok(Math.abs(opticalRefl.reflY - -5.82) < 1e-6);
    assert.equal(opticalRefl.characterScale, 1.0);

    // Custom lateralOffset, verticalOffset, and characterScale
    const customRefl = computeMirrorReflectedGoldiaTransform({
      fpX: -2.0,
      fpZ: -2.0,
      groundY: -5.82,
      mirrorPlaneX: -2.0,
      mirrorPlaneZ: -3.68,
      mirrorNormalX: 0,
      mirrorNormalZ: 1,
      isCharacterOnlyMirror: false,
      tuning: {
        distanceRatio: 0.5,
        depthOffset: 0.1,
        verticalOffset: -0.25,
        characterScale: 0.75,
        lateralOffset: 0.2,
      },
    });
    // Viewer looks North (-Z), so mirror normal is +Z (0, 1); tangentRight is (+1, 0)
    assert.ok(Math.abs(customRefl.reflX - -1.8) < 1e-5);
    assert.ok(Math.abs(customRefl.reflY - (-5.82 - 0.25)) < 1e-5);
    assert.equal(customRefl.characterScale, 0.75);

    // Clamping out-of-range values
    const clamped = sanitizeMirrorReflectionTuning({
      distanceRatio: -5,
      characterScale: 99,
      eyeHeight: 0.1,
    });
    assert.equal(clamped.distanceRatio, 0.05);
    assert.equal(clamped.characterScale, 1.35);
    assert.equal(clamped.eyeHeight, 1.0);
  });

  it("resolves Goldia movement steps inside the Central Mirror Pavilion", () => {
    const stepRes = resolveFirstPersonStep(-2.0, -2.0, 0, -0.35);
    assert.equal(stepRes.blocked, false);
    assert.ok(stepRes.worldZ < -2.0);
  });

  it("zooms First-Person FOV smoothly with mouse wheel and clamps within safe bounds", () => {
    const zoomedIn = computeNextFirstPersonFov(FP_DEFAULT_FOV, -100);
    assert.ok(zoomedIn < FP_DEFAULT_FOV, "Scroll up should narrow FOV (zoom in)");

    const zoomedOut = computeNextFirstPersonFov(FP_DEFAULT_FOV, 100);
    assert.ok(zoomedOut > FP_DEFAULT_FOV, "Scroll down should widen FOV (zoom out)");

    // Line mode (deltaMode = 1) scales by 16px per line
    const lineZoom = computeNextFirstPersonFov(FP_DEFAULT_FOV, -3, 1);
    assert.ok(lineZoom < FP_DEFAULT_FOV);

    // Clamping at min/max bounds
    let minFov = FP_DEFAULT_FOV;
    for (let i = 0; i < 30; i++) minFov = computeNextFirstPersonFov(minFov, -120);
    assert.equal(minFov, FP_MIN_FOV);

    let maxFov = FP_DEFAULT_FOV;
    for (let i = 0; i < 30; i++) maxFov = computeNextFirstPersonFov(maxFov, 120);
    assert.equal(maxFov, FP_MAX_FOV);
  });
});


