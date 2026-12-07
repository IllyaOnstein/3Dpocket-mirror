/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from "node:test";
import assert from "node:assert/strict";
import {
  bgmManager,
  BGM_TRACKS,
  resolveBgmTrackForState,
} from "./bgmManager";

test("bgmManager initializes with default track and state", () => {
  const state = bgmManager.getState();
  assert.equal(state.trackId, "chimerical_presence");
  assert.equal(state.trackTitle, "Chimerical Presence");
  assert.equal(
    state.activeUrl,
    "/assets/aistudio/19_chimerical_presence.mp3",
  );
  assert.equal(state.isEnabled, true);
  assert.equal(state.isMuted, false);
  assert.equal(typeof state.isPlaying, "boolean");
  assert.equal(typeof state.volume, "number");
  assert.ok(state.volume >= 0 && state.volume <= 1);
});

test("resolveBgmTrackForState switches to OLD_eveningstroll in Horror Mode and 20_evening_stroll when first Lisette appears", () => {
  assert.equal(resolveBgmTrackForState(false, false), "chimerical_presence");
  assert.equal(resolveBgmTrackForState(false, true), "chimerical_presence");
  assert.equal(resolveBgmTrackForState(true, false), "old_eveningstroll");
  assert.equal(resolveBgmTrackForState(true, true), "evening_stroll_20");

  assert.equal(
    BGM_TRACKS.old_eveningstroll.urls[0],
    "/assets/aistudio/OLD_eveningstroll-intro_bba2bd54.mp3",
  );
  assert.equal(
    BGM_TRACKS.evening_stroll_20.urls[0],
    "/assets/aistudio/20_evening_stroll_71a0607c.mp3",
  );
});

test("bgmManager setTrack transitions cleanly between normal, horror intro, and Lisette chase tracks", () => {
  const seenTracks: string[] = [];
  const unsub = bgmManager.subscribe((st) => {
    seenTracks.push(st.trackId);
  });

  bgmManager.setTrack("old_eveningstroll");
  assert.equal(bgmManager.getState().trackId, "old_eveningstroll");
  assert.equal(bgmManager.getState().trackTitle, "OLD Evening Stroll");
  assert.equal(
    bgmManager.getState().activeUrl,
    "/assets/aistudio/OLD_eveningstroll-intro_bba2bd54.mp3",
  );

  // Calling setTrack with the same track is a no-op
  const lenBeforeSame = seenTracks.length;
  bgmManager.setTrack("old_eveningstroll");
  assert.equal(seenTracks.length, lenBeforeSame);

  bgmManager.setTrack("evening_stroll_20");
  assert.equal(bgmManager.getState().trackId, "evening_stroll_20");
  assert.equal(bgmManager.getState().trackTitle, "20. Evening Stroll");
  assert.equal(
    bgmManager.getState().activeUrl,
    "/assets/aistudio/20_evening_stroll_71a0607c.mp3",
  );

  bgmManager.setTrack("chimerical_presence");
  assert.equal(bgmManager.getState().trackId, "chimerical_presence");
  assert.equal(bgmManager.getState().trackTitle, "Chimerical Presence");
  unsub();
});

test("bgmManager handles volume clamping and mute toggling", () => {
  bgmManager.setVolume(0.75);
  assert.equal(bgmManager.getState().volume, 0.75);

  bgmManager.setMuted(true);
  assert.equal(bgmManager.getState().isMuted, true);

  bgmManager.setMuted(false);
  assert.equal(bgmManager.getState().isMuted, false);

  // Volume clamping
  bgmManager.setVolume(1.5);
  assert.equal(bgmManager.getState().volume, 1.0);

  bgmManager.setVolume(-0.2);
  assert.equal(bgmManager.getState().volume, 0.0);

  // Restore pleasant ambient volume
  bgmManager.setVolume(0.5);
  assert.equal(bgmManager.getState().volume, 0.5);
});

test("bgmManager notifies reactive subscribers on state changes", () => {
  let callCount = 0;
  let lastMuted = false;

  const unsubscribe = bgmManager.subscribe((st) => {
    callCount++;
    lastMuted = st.isMuted;
  });

  assert.ok(callCount >= 1, "Initial subscription fires once with current state");

  bgmManager.setMuted(true);
  assert.equal(lastMuted, true);

  bgmManager.setMuted(false);
  assert.equal(lastMuted, false);

  unsubscribe();
  const countAfterUnsub = callCount;
  bgmManager.setMuted(true);
  assert.equal(callCount, countAfterUnsub, "Unsubscribed listener is not called");
  bgmManager.setMuted(false);
});

test("bgmManager pause and togglePlay maintain consistent state without throwing in headless env", () => {
  bgmManager.pause();
  assert.equal(bgmManager.getState().isPlaying, false);

  bgmManager.togglePlay();
  assert.equal(typeof bgmManager.getState().isPlaying, "boolean");
});

test("bgmManager keeps BGM silent across track switches when suspended for Game Over", async () => {
  bgmManager.setTrack("evening_stroll_20");
  bgmManager.setExternalSuspended(true);
  bgmManager.pause();

  // Simulates exiting Horror Mode to normal atmosphere while Game Over screen is visible
  bgmManager.setTrack("chimerical_presence");
  bgmManager.unlockIfEnabled();
  bgmManager.togglePlay();
  await bgmManager.play();

  const st = bgmManager.getState();
  assert.equal(st.trackId, "chimerical_presence");
  assert.equal(st.isSuspended, true);
  assert.equal(st.isPlaying, false);

  bgmManager.setExternalSuspended(false);
  assert.equal(bgmManager.getState().isSuspended, false);
});

test("bgmManager unlockIfEnabled and rapid track switching keep track metadata consistent", async () => {
  await bgmManager.play();
  bgmManager.setTrack("chimerical_presence");
  bgmManager.unlockIfEnabled();
  assert.equal(bgmManager.getState().isEnabled, true);

  bgmManager.setTrack("old_eveningstroll");
  assert.equal(bgmManager.getState().trackId, "old_eveningstroll");
  bgmManager.setTrack("evening_stroll_20");
  assert.equal(bgmManager.getState().trackId, "evening_stroll_20");
  bgmManager.setTrack("chimerical_presence");
  assert.equal(bgmManager.getState().trackId, "chimerical_presence");
  assert.equal(bgmManager.getState().isEnabled, true);
});

