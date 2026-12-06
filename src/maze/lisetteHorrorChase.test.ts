import test from "node:test";
import assert from "node:assert/strict";
import {
  ALL_CANDIDATE_SPAWN_MIRRORS,
  LISETTE_CHASE_SPEED,
  LISETTE_CONTACT_RADIUS,
  LISETTE_COOLDOWN_MAX_SEC,
  LISETTE_COOLDOWN_MIN_SEC,
  LISETTE_EMERGE_DURATION,
  LISETTE_INITIAL_EMERGE_DELAY_SEC,
  LISETTE_STAGGER_DELAY,
  LisetteHorrorChaseDirector,
  selectUnidirectionalWaveMirrors,
} from "./lisetteHorrorChase";
import {
  FIRST_PERSON_SPAWNS,
  PLAYER_WALK_SPEED,
} from "./firstPersonController";

test("calibrates Lisette chase speed slightly slower than player walking speed", () => {
  assert.equal(LISETTE_CHASE_SPEED > 3.5, true);
  assert.equal(LISETTE_CHASE_SPEED < PLAYER_WALK_SPEED, true);
  assert.equal(LISETTE_CHASE_SPEED * 1.02 < PLAYER_WALK_SPEED, true);
});

test("populates candidate spawn mirrors with walkable landing coordinates", () => {
  assert.equal(ALL_CANDIDATE_SPAWN_MIRRORS.length > 100, true);
  for (const mirror of ALL_CANDIDATE_SPAWN_MIRRORS.slice(0, 30)) {
    const nLen = Math.hypot(mirror.normalX, mirror.normalZ);
    assert.equal(Math.abs(nLen - 1) < 1e-3, true);
    const distFromGlass = Math.hypot(
      mirror.emergeFloorX - mirror.worldX,
      mirror.emergeFloorZ - mirror.worldZ,
    );
    assert.equal(distFromGlass > 0.1, true);
    assert.equal(distFromGlass < 2.5, true);
  }
});

test("selects 2 to 3 mirrors strictly within a single forward-biased directional sector (never surrounding the player)", () => {
  for (const spawn of FIRST_PERSON_SPAWNS) {
    const lookDirX = -Math.sin(spawn.yaw);
    const lookDirZ = -Math.cos(spawn.yaw);
    const selection = selectUnidirectionalWaveMirrors(
      spawn.worldX,
      spawn.worldZ,
      lookDirX,
      lookDirZ,
      3,
    );

    assert.equal(selection.mirrors.length >= 2, true);
    assert.equal(selection.mirrors.length <= 3, true);

    for (const m of selection.mirrors) {
      const vx = m.worldX - spawn.worldX;
      const vz = m.worldZ - spawn.worldZ;
      const dist = Math.hypot(vx, vz);
      assert.equal(dist > 1.5, true);
      const dotWithSector =
        (vx / dist) * selection.waveDirX + (vz / dist) * selection.waveDirZ;
      assert.equal(dotWithSector >= 0.58, true);
    }

    for (let i = 0; i < selection.mirrors.length; i++) {
      for (let j = i + 1; j < selection.mirrors.length; j++) {
        const m1 = selection.mirrors[i];
        const m2 = selection.mirrors[j];
        const v1x = m1.worldX - spawn.worldX;
        const v1z = m1.worldZ - spawn.worldZ;
        const d1 = Math.hypot(v1x, v1z);
        const v2x = m2.worldX - spawn.worldX;
        const v2z = m2.worldZ - spawn.worldZ;
        const d2 = Math.hypot(v2x, v2z);
        const pairDot = (v1x * v2x + v1z * v2z) / (d1 * d2);
        assert.equal(pairDot > 0.1, true);
      }
    }
  }
});

test("staggers 2-3 clones emerging from mirrors, chases the player, and vanishes on contact with a 5-8s cooldown", () => {
  const director = new LisetteHorrorChaseDirector();
  const spawn = FIRST_PERSON_SPAWNS[1];
  const lookDirX = -Math.sin(spawn.yaw);
  const lookDirZ = -Math.cos(spawn.yaw);

  director.setEnabled(true);
  director.triggerWaveNow(spawn.worldX, spawn.worldZ, lookDirX, lookDirZ);

  const step1 = director.update(
    0.05,
    spawn.worldX,
    spawn.worldZ,
    lookDirX,
    lookDirZ,
  );
  assert.equal(step1.activeClones.length, 1);
  assert.equal(step1.activeClones[0].phase, "emerging");

  const totalEmergeWait =
    LISETTE_STAGGER_DELAY * 2 + LISETTE_EMERGE_DURATION + 0.25;
  let stepChase = step1;
  for (let t = 0; t < totalEmergeWait; t += 0.1) {
    stepChase = director.update(
      0.1,
      spawn.worldX,
      spawn.worldZ,
      lookDirX,
      lookDirZ,
    );
  }

  assert.equal(stepChase.activeCloneCount >= 2, true);
  const firstChasingClone = stepChase.activeClones.find(
    (c) => c.phase === "chasing",
  );
  assert.equal(Boolean(firstChasingClone), true);

  if (firstChasingClone) {
    const countBeforeContact = stepChase.activeCloneCount;
    const contactStep = director.update(
      0.05,
      firstChasingClone.worldX + LISETTE_CONTACT_RADIUS * 0.25,
      firstChasingClone.worldZ,
      lookDirX,
      lookDirZ,
    );
    assert.equal(contactStep.triggeredContactShock, true);
    assert.equal(contactStep.activeCloneCount < countBeforeContact, true);
  }

  let currentStep = director.update(
    0.05,
    spawn.worldX,
    spawn.worldZ,
    lookDirX,
    lookDirZ,
  );
  for (
    let guard = 0;
    guard < 10 && currentStep.activeClones.length > 0;
    guard++
  ) {
    const target = currentStep.activeClones[0];
    currentStep = director.update(
      0.05,
      target.worldX,
      target.worldZ,
      lookDirX,
      lookDirZ,
    );
  }

  for (let k = 0; k < 7; k++) {
    currentStep = director.update(
      0.1,
      spawn.worldX,
      spawn.worldZ,
      lookDirX,
      lookDirZ,
    );
  }

  assert.equal(currentStep.activeCloneCount, 0);
  assert.equal(
    currentStep.cooldownRemainingSec >= LISETTE_COOLDOWN_MIN_SEC - 1.0,
    true,
  );
  assert.equal(
    currentStep.cooldownRemainingSec <= LISETTE_COOLDOWN_MAX_SEC + 0.2,
    true,
  );

  director.dispose();
});

test("selects visible inner rotunda mirrors when spawning a Horror wave inside Central Mirror Pavilion", () => {
  const central = FIRST_PERSON_SPAWNS[0];
  const lookDirX = -Math.sin(central.yaw);
  const lookDirZ = -Math.cos(central.yaw);
  const selection = selectUnidirectionalWaveMirrors(
    central.worldX,
    central.worldZ,
    lookDirX,
    lookDirZ,
    3,
  );

  assert.equal(selection.mirrors.length >= 2, true);
  assert.equal(
    selection.mirrors.every((m) => m.id.startsWith("rotunda_")),
    true,
    `Expected all mirrors inside Central Pavilion to be inner rotunda_* mirrors, got: ${selection.mirrors.map((m) => m.id).join(", ")}`,
  );
  assert.equal(
    selection.mirrors.some((m) => m.id === "rotunda_north"),
    true,
    "Expected rotunda_north directly in front of player to be selected",
  );

  const director = new LisetteHorrorChaseDirector();
  director.setEnabled(true);
  director.triggerWaveNow(central.worldX, central.worldZ, lookDirX, lookDirZ);
  const firstFrame = director.update(
    0.05,
    central.worldX,
    central.worldZ,
    lookDirX,
    lookDirZ,
  );
  assert.equal(firstFrame.activeClones.length, 1);
  const clone = firstFrame.activeClones[0];
  assert.equal(clone.phase, "emerging");
  const emergedMirror = ALL_CANDIDATE_SPAWN_MIRRORS.find(
    (m) =>
      Math.hypot(m.worldX - clone.mirrorWorldX, m.worldZ - clone.mirrorWorldZ) <
      0.01,
  );
  assert.equal(Boolean(emergedMirror), true);
  if (emergedMirror) {
    const signedOffsetAlongNormal =
      (clone.worldX - emergedMirror.worldX) * emergedMirror.normalX +
      (clone.worldZ - emergedMirror.worldZ) * emergedMirror.normalZ;
    assert.equal(
      signedOffsetAlongNormal > 0.05,
      true,
      `Expected emerging Lisette strictly in front of mirror glass (+normal), got offset ${signedOffsetAlongNormal.toFixed(3)}m`,
    );
  }
  director.dispose();
});

test("waits for 2 plays of OLD_eveningstroll-intro before summoning the first Lisette wave", () => {
  const director = new LisetteHorrorChaseDirector();
  const spawn = FIRST_PERSON_SPAWNS[0];
  const lookDirX = -Math.sin(spawn.yaw);
  const lookDirZ = -Math.cos(spawn.yaw);

  director.setEnabled(true);

  // During the first ~12s while introBgmReady is false, Lisette must NOT emerge
  let step = director.update(1.0, spawn.worldX, spawn.worldZ, lookDirX, lookDirZ, undefined, {
    introBgmReady: false,
  });
  assert.equal(step.activeClones.length, 0);

  for (let i = 0; i < 14; i++) {
    step = director.update(1.0, spawn.worldX, spawn.worldZ, lookDirX, lookDirZ, undefined, {
      introBgmReady: false,
    });
    assert.equal(step.activeClones.length, 0);
  }

  // As soon as 2nd intro loop ends (introBgmReady: true), Lisette immediately begins emerging
  step = director.update(0.05, spawn.worldX, spawn.worldZ, lookDirX, lookDirZ, undefined, {
    introBgmReady: true,
  });
  assert.equal(step.activeClones.length, 1);
  assert.equal(step.activeClones[0].phase, "emerging");
  director.dispose();

  // Fallback countdown when BGM is paused/muted waits full LISETTE_INITIAL_EMERGE_DELAY_SEC (~13.43s)
  const silentDirector = new LisetteHorrorChaseDirector();
  silentDirector.setEnabled(true);
  for (let sec = 0; sec < 12; sec++) {
    const s = silentDirector.update(1.0, spawn.worldX, spawn.worldZ, lookDirX, lookDirZ);
    assert.equal(s.activeClones.length, 0);
  }
  let emerged = false;
  for (let stepIdx = 0; stepIdx < 30 && !emerged; stepIdx++) {
    const s = silentDirector.update(0.1, spawn.worldX, spawn.worldZ, lookDirX, lookDirZ);
    if (s.activeClones.length > 0) emerged = true;
  }
  assert.equal(LISETTE_INITIAL_EMERGE_DELAY_SEC > 13.0, true);
  assert.equal(emerged, true);
  silentDirector.dispose();
});

