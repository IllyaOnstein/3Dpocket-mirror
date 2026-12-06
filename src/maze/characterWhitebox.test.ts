import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  CHARACTER_WHITEBOX_PARTS,
  CHARACTER_ANIMATION_MODES,
  TURNAROUND_CAMERA_VIEWS,
  computeSkirtLatheProfile,
  evaluateCharacterGaitPose,
  buildCharacterWhitebox,
} from "./characterWhitebox";

test("character whitebox part manifest covers all primary, secondary, and accent silhouette tiers", () => {
  assert.ok(CHARACTER_WHITEBOX_PARTS.length >= 4);
  const categories = new Set(CHARACTER_WHITEBOX_PARTS.map((p) => p.category));
  assert.equal(categories.has("primary"), true);
  assert.equal(categories.has("secondary"), true);
  assert.equal(categories.has("accent"), true);
});

test("turnaround camera views include full-body and portrait face close-up presets", () => {
  assert.ok(TURNAROUND_CAMERA_VIEWS.front);
  assert.ok(TURNAROUND_CAMERA_VIEWS.side);
  assert.ok(TURNAROUND_CAMERA_VIEWS.back);
  assert.ok(TURNAROUND_CAMERA_VIEWS.perspective);
  assert.ok(TURNAROUND_CAMERA_VIEWS.threeQuarter);
  assert.ok(TURNAROUND_CAMERA_VIEWS.faceFront);
  assert.ok(TURNAROUND_CAMERA_VIEWS.faceThreeQuarter);
  assert.ok(TURNAROUND_CAMERA_VIEWS.faceSide);
  // Front camera looks from +Z, Back camera looks from -Z, Side camera looks from +X
  assert.ok(TURNAROUND_CAMERA_VIEWS.front.offset[2] > 0);
  assert.ok(TURNAROUND_CAMERA_VIEWS.back.offset[2] < 0);
  assert.ok(TURNAROUND_CAMERA_VIEWS.side.offset[0] > 0);
  assert.equal(TURNAROUND_CAMERA_VIEWS.faceFront.fov, 22);
  assert.equal(TURNAROUND_CAMERA_VIEWS.faceThreeQuarter.fov, 22);
  assert.equal(TURNAROUND_CAMERA_VIEWS.faceSide.fov, 22);
});

test("computeSkirtLatheProfile expands monotonically from waist to ruffled bell hem", () => {
  const profile = computeSkirtLatheProfile(12, 0.135, 0.52, 0.56);
  assert.equal(profile.length, 13);
  assert.equal(profile[0][0], 0.135);
  assert.equal(profile[profile.length - 1][0], 0.52);
  for (let i = 1; i < profile.length; i++) {
    assert.ok(
      profile[i][0] >= profile[i - 1][0],
      `Expected skirt radius at step ${i} (${profile[i][0]}) >= step ${i - 1} (${profile[i - 1][0]})`,
    );
  }
});

test("evaluateCharacterGaitPose enforces biomechanical walk/run symmetry, counter-phase arms, and anatomical joint limits", () => {
  assert.ok(CHARACTER_ANIMATION_MODES.length >= 5);

  // 1. Half-cycle phase symmetry between Left and Right legs in walk & run
  for (const mode of ["walk", "run"] as const) {
    for (let deg = 0; deg < 360; deg += 30) {
      const p1 = (deg * Math.PI) / 180;
      const p2 = p1 + Math.PI;
      const pose1 = evaluateCharacterGaitPose(mode, p1);
      const pose2 = evaluateCharacterGaitPose(mode, p2);

      assert.ok(
        Math.abs(pose1.leftHipRot.x - pose2.rightHipRot.x) < 1e-6,
        `Expected leftHipRot.x at ${deg}° to equal rightHipRot.x at ${deg + 180}°`,
      );
      assert.ok(
        Math.abs(pose1.leftKneeRot.x - pose2.rightKneeRot.x) < 1e-6,
        `Expected leftKneeRot.x at ${deg}° to equal rightKneeRot.x at ${deg + 180}°`,
      );

      // Anatomical joint constraints: knee bends backward (>= 0), elbow bends forward (<= 0)
      assert.ok(pose1.leftKneeRot.x >= 0, "Left knee must not hyperextend forward");
      assert.ok(pose1.rightKneeRot.x >= 0, "Right knee must not hyperextend forward");
      assert.ok(pose1.leftElbowRot.x <= 0, "Left elbow must bend forward (<= 0)");
      assert.ok(pose1.rightElbowRot.x <= 0, "Right elbow must bend forward (<= 0)");
    }
  }

  // 2. At phase = π/2, Left leg swings forward (hip.x < 0) while Left arm swings backward (shoulder.x > 0) and Right arm swings forward (shoulder.x < 0)
  const walkMidStride = evaluateCharacterGaitPose("walk", Math.PI * 0.5);
  assert.ok(walkMidStride.leftHipRot.x < -0.2);
  assert.ok(walkMidStride.rightHipRot.x > 0.2);
  assert.ok(walkMidStride.leftShoulderRot.x > 0.2);
  assert.ok(walkMidStride.rightShoulderRot.x < -0.2);

  // 3. Run mode produces larger hip stride, deeper knee bend, deeper elbow bend, and stronger ponytail follow-through than Walk mode
  const runMidStride = evaluateCharacterGaitPose("run", Math.PI * 0.5);
  assert.ok(
    Math.abs(runMidStride.leftHipRot.x) > Math.abs(walkMidStride.leftHipRot.x),
  );
  assert.ok(
    Math.abs(runMidStride.leftElbowRot.x) > Math.abs(walkMidStride.leftElbowRot.x),
  );

  const walkSwing = evaluateCharacterGaitPose("walk", 0.3);
  const runSwing = evaluateCharacterGaitPose("run", 0.3);
  assert.ok(runSwing.leftKneeRot.x > walkSwing.leftKneeRot.x);
  assert.ok(runSwing.ponytailRot.x > walkSwing.ponytailRot.x);

  // 4. Running hair dynamics: hair has natural weight so it doesn't fly up/float (> 0.3 rad),
  // but remains dynamic (> 0.05 rad) rather than completely static.
  for (let deg = 0; deg < 360; deg += 30) {
    const p = (deg * Math.PI) / 180;
    const runPose = evaluateCharacterGaitPose("run", p);
    assert.ok(
      runPose.ponytailRot.x < 0.25,
      `Expected run ponytailRot.x (${runPose.ponytailRot.x}) < 0.25 rad (controlled lift, not floating)`,
    );
    assert.ok(
      runPose.ponytailRot.x > 0.02,
      `Expected run ponytailRot.x (${runPose.ponytailRot.x}) > 0.02 rad (not completely static)`,
    );
    assert.ok(
      runPose.leftHairWingRot.x < 0.20,
      `Expected run leftHairWingRot.x (${runPose.leftHairWingRot.x}) < 0.20 rad`,
    );
    assert.ok(
      runPose.leftHairWingRot.x > 0.02,
      `Expected run leftHairWingRot.x (${runPose.leftHairWingRot.x}) > 0.02 rad`,
    );
  }
});

test("buildCharacterWhitebox constructs VRM rig container with 25-bone THREE.Skeleton, sculptor pedestal, and zero legacy procedural character meshes", () => {
  const built = buildCharacterWhitebox();
  assert.equal(built.metadata.totalHeight, 1.84);
  assert.equal(built.metadata.boneCount, 25);
  assert.equal(built.skeleton.bones.length, 25);

  // Verify the sculptor turntable pedestal exists on rootGroup
  const pedestal = built.rootGroup.getObjectByName("SculptorTurntablePedestal");
  assert.ok(pedestal, "Expected SculptorTurntablePedestal in rootGroup");

  // Verify legacy procedural body/hair/dress meshes have been completely removed
  assert.equal(
    built.characterGroup.getObjectByName("CascadingWavyHairAndPonytail"),
    undefined,
    "Legacy procedural hair group must not exist",
  );
  assert.equal(
    built.characterGroup.getObjectByName("DrapedOverskirt"),
    undefined,
    "Legacy procedural overskirt must not exist",
  );

  // Verify skeletal gait animation moves the left & right feet in opposite Z directions
  built.applyPoseAtPhase("run", Math.PI * 0.5);
  const leftFootPos = built.bones.leftFoot.getWorldPosition(new THREE.Vector3());
  const rightFootPos = built.bones.rightFoot.getWorldPosition(new THREE.Vector3());
  assert.ok(
    leftFootPos.z > rightFootPos.z + 0.15,
    `Expected left foot forward of right foot at phase π/2, got left.z=${leftFootPos.z.toFixed(3)}, right.z=${rightFootPos.z.toFixed(3)}`,
  );

  built.setSkeletonVisible(true);
  built.setAnimationMode("walk");
  assert.equal(built.getAnimationMode(), "walk");
  built.setAnimationSpeed(1.25);
  built.updateAnimation(0.5, false);

  built.setFinishMode("wireframe");
  built.setFinishMode("silhouette");
  built.setFinishMode("clay");
  built.setFinishMode("painted");
  built.setWireframeOverlay(true);
  const placeholder = built.characterGroup.getObjectByName(
    "CharacterLoadingPlaceholder",
  );
  assert.ok(placeholder, "Expected CharacterLoadingPlaceholder while VRM loads");
  assert.equal(placeholder.visible, true);
  built.setPlaceholderVisible?.(false);
  assert.equal(placeholder.visible, false);

  built.setTurntableAngle(Math.PI * 0.5);
  assert.ok(Math.abs(built.characterGroup.rotation.y - Math.PI * 0.5) < 1e-6);
  built.dispose();
});

test("character model id differentiates Goldia (player) and Lisette (mirror chaser) metadata", () => {
  const goldia = buildCharacterWhitebox("goldia");
  const lisette = buildCharacterWhitebox("lisette");

  assert.equal(goldia.metadata.characterId, "goldia");
  assert.equal(goldia.metadata.characterName, "歌蒂亚 (Goldia · VRM)");
  assert.equal(lisette.metadata.characterId, "lisette");
  assert.equal(lisette.metadata.characterName, "莉塞特 (Lisette · VRM)");

  goldia.dispose();
  lisette.dispose();
});
