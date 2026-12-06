import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  HORROR_SFX_URLS,
  HorrorSoundEngine,
  LISETTE_VOICE_URLS,
  MIRROR_BREAK_SFX_URL,
  pickRandomLisetteVoiceUrl,
} from "./horrorAudioEngine";
import { LisetteHorrorChaseDirector } from "./lisetteHorrorChase";
import { LANDMARKS } from "./labyrinthData";

test("LISETTE_VOICE_URLS registers all 12 unique Lisette audio files on disk", () => {
  assert.equal(LISETTE_VOICE_URLS.length, 12);
  assert.equal(new Set(LISETTE_VOICE_URLS).size, 12);

  for (const url of LISETTE_VOICE_URLS) {
    const relPath = url.replace(/^\//, "");
    const absPath = path.resolve(process.cwd(), "public", relPath);
    assert.equal(
      fs.existsSync(absPath),
      true,
      `Missing Lisette voice file at ${absPath}`,
    );
  }
});

test("pickRandomLisetteVoiceUrl selects random valid clips without immediate back-to-back repeat", () => {
  let previous: string | null = null;
  const seen = new Set<string>();

  for (let i = 0; i < 40; i++) {
    const picked = pickRandomLisetteVoiceUrl(previous, () => (i * 0.27) % 1);
    assert.equal(LISETTE_VOICE_URLS.includes(picked), true);
    if (previous) {
      assert.notEqual(picked, previous);
    }
    seen.add(picked);
    previous = picked;
  }

  assert.equal(seen.size >= 8, true);
});

test("HorrorSoundEngine triggers random Lisette voices only when active and unmuted", () => {
  const engine = new HorrorSoundEngine();

  // Inactive by default
  assert.equal(engine.triggerLisetteVoiceSfx(4.0), null);

  // Active & unmuted: every summoned Lisette plays a random voice without skipping
  engine.setEnabled(true);
  const first = engine.triggerLisetteVoiceSfx(4.0);
  const secondInSameWave = engine.triggerLisetteVoiceSfx(4.0, false);
  const thirdInSameWave = engine.triggerLisetteVoiceSfx(4.0, false);
  assert.equal(first !== null && LISETTE_VOICE_URLS.includes(first), true);
  assert.equal(
    secondInSameWave !== null && LISETTE_VOICE_URLS.includes(secondInSameWave),
    true,
  );
  assert.equal(
    thirdInSameWave !== null && LISETTE_VOICE_URLS.includes(thirdInSameWave),
    true,
  );
  assert.notEqual(secondInSameWave, first);
  assert.notEqual(thirdInSameWave, secondInSameWave);
  assert.equal(engine.getVoiceTelemetry().playCount, 3);

  // Muted suppresses playback
  engine.setMuted(true);
  assert.equal(engine.triggerLisetteVoiceSfx(4.0, true), null);

  // Unmuted restores playback with a different clip
  engine.setMuted(false);
  const fourth = engine.triggerLisetteVoiceSfx(4.0, true);
  assert.equal(fourth !== null && LISETTE_VOICE_URLS.includes(fourth), true);
  assert.notEqual(fourth, thirdInSameWave);

  engine.setEnabled(false);
  assert.equal(engine.getVoiceTelemetry().isPlaying, false);
  engine.dispose();
});

test("LisetteHorrorChaseDirector invokes triggerLisetteVoiceSfx on Lisette mirror emergence", () => {
  const director = new LisetteHorrorChaseDirector();
  const spawn = LANDMARKS.centralPavilion.world;

  const voiceCalls: Array<{ dist: number; forceInterrupt: boolean }> = [];
  const spyEngine = {
    triggerMirrorEmergeSfx: () => {},
    triggerApparitionFootstep: () => {},
    triggerContactVanishShockSfx: () => {},
    triggerLisetteVoiceSfx: (dist: number, forceInterrupt = false) => {
      voiceCalls.push({ dist, forceInterrupt });
      return LISETTE_VOICE_URLS[0];
    },
  } as unknown as HorrorSoundEngine;

  director.setEnabled(true);
  director.triggerWaveNow(spawn.worldX, spawn.worldZ, 0, -1);

  director.update(0.05, spawn.worldX, spawn.worldZ, 0, -1, spyEngine);
  assert.equal(voiceCalls.length, 1);
  assert.equal(voiceCalls[0].forceInterrupt, true);

  // Advance past stagger delay for clone 2 emergence
  for (let i = 0; i < 24; i++) {
    director.update(0.05, spawn.worldX, spawn.worldZ, 0, -1, spyEngine);
  }
  assert.equal(voiceCalls.length >= 2, true);
  assert.equal(voiceCalls[1].forceInterrupt, false);

  director.dispose();
});

test("MIRROR_BREAK_SFX_URL exists on disk and drives crack, emerge, and contact vanish SFX", () => {
  const relPath = MIRROR_BREAK_SFX_URL.replace(/^\//, "");
  const absPath = path.resolve(process.cwd(), "public", relPath);
  assert.equal(fs.existsSync(absPath), true, `Missing ${absPath}`);

  const engine = new HorrorSoundEngine();
  assert.equal(engine.getMirrorBreakCount(), 0);

  // Inactive ignores calls
  engine.triggerMirrorEmergeSfx(4.0);
  assert.equal(engine.getMirrorBreakCount(), 0);

  engine.setEnabled(true);
  engine.triggerMirrorCrackSfx(0.6);
  engine.triggerMirrorEmergeSfx(3.5);
  engine.triggerContactVanishShockSfx();
  assert.equal(engine.getMirrorBreakCount(), 3);

  engine.setMuted(true);
  engine.triggerMirrorEmergeSfx(3.5);
  assert.equal(engine.getMirrorBreakCount(), 3);

  engine.setMuted(false);
  for (const url of HORROR_SFX_URLS) {
    const abs = path.resolve(process.cwd(), "public", url.replace(/^\//, ""));
    assert.equal(fs.existsSync(abs), true, `Missing horror SFX asset: ${abs}`);
  }
  engine.triggerFootstep(false);
  engine.triggerApparitionFootstep(3.0);
  const counts = engine.getSfxPlayCounts();
  assert.equal(counts.playerFootstep, 1);
  assert.equal(counts.lisetteFootstep, 1);
  assert.equal(counts.contactShock, 1);

  engine.dispose();
});
