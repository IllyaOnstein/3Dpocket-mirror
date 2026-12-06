/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_HORROR_HITS,
  createInitialHorrorRunState,
  startHorrorRun,
  stopHorrorRun,
  recordLisetteHit,
  computeCurrentHorrorElapsedMs,
  clearHorrorGameOver,
  formatHorrorTimerMs,
} from "./horrorRunState";

test("horror run starts on H, ticks elapsed score, and stops cleanly when H is pressed again", () => {
  const init = createInitialHorrorRunState();
  assert.equal(init.status, "idle");
  assert.equal(init.hitCount, 0);
  assert.equal(computeCurrentHorrorElapsedMs(init, 1000), 0);

  const running = startHorrorRun(init, 10_000);
  assert.equal(running.status, "running");
  assert.equal(computeCurrentHorrorElapsedMs(running, 14_350), 4_350);
  assert.equal(formatHorrorTimerMs(4_350), "00:04.3");

  const stopped = stopHorrorRun(running, 22_800);
  assert.equal(stopped.status, "stopped");
  assert.equal(stopped.elapsedMs, 12_800);
  assert.equal(stopped.bestScoreMs, 12_800);
  // Elapsed stays frozen after stopping
  assert.equal(computeCurrentHorrorElapsedMs(stopped, 99_000), 12_800);
});

test("triggers Game Over exactly at 10 Lisette hits and freezes score", () => {
  let state = startHorrorRun(createInitialHorrorRunState(), 1_000);

  for (let i = 1; i < MAX_HORROR_HITS; i++) {
    const step = recordLisetteHit(state, 1_000 + i * 1_000, 1);
    assert.equal(step.didTriggerGameOver, false);
    assert.equal(step.nextState.status, "running");
    assert.equal(step.nextState.hitCount, i);
    state = step.nextState;
  }

  // 10th collision triggers Game Over
  const lethal = recordLisetteHit(state, 15_400, 1);
  assert.equal(lethal.didTriggerGameOver, true);
  assert.equal(lethal.nextState.status, "gameover");
  assert.equal(lethal.nextState.hitCount, 10);
  assert.equal(lethal.nextState.elapsedMs, 14_400);
  assert.equal(lethal.nextState.bestScoreMs, 14_400);
  assert.equal(formatHorrorTimerMs(lethal.nextState.elapsedMs), "00:14.4");

  // Extra hits after Game Over are ignored
  const extra = recordLisetteHit(lethal.nextState, 20_000, 2);
  assert.equal(extra.didTriggerGameOver, false);
  assert.equal(extra.nextState.hitCount, 10);
});

test("starting a new run resets timer and hitCount while preserving bestScoreMs", () => {
  let state = startHorrorRun(createInitialHorrorRunState(), 0);
  state = recordLisetteHit(state, 50_000, 10).nextState;
  assert.equal(state.status, "gameover");
  assert.equal(state.bestScoreMs, 50_000);

  const cleared = clearHorrorGameOver(state);
  assert.equal(cleared.status, "stopped");

  const retried = startHorrorRun(state, 60_000);
  assert.equal(retried.status, "running");
  assert.equal(retried.hitCount, 0);
  assert.equal(retried.elapsedMs, 0);
  assert.equal(retried.bestScoreMs, 50_000);
  assert.equal(formatHorrorTimerMs(125_600), "02:05.6");
});
