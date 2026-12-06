/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pure state machine & timer/score calculations for Horror Mode survival runs:
 * - Tracks survival timer from pressing 'H' until Game Over or pressing 'H' again to stop.
 * - Counts Lisette contact collisions up to MAX_HORROR_HITS (10) -> triggers Game Over.
 */

export const MAX_HORROR_HITS = 10;

export type HorrorRunStatus = "idle" | "running" | "stopped" | "gameover";

export interface HorrorRunState {
  status: HorrorRunStatus;
  /** Epoch ms when the active run started, or null when not actively running. */
  startedAtMs: number | null;
  /** Accumulated survival time in milliseconds (frozen when stopped or gameover). */
  elapsedMs: number;
  /** Number of Lisette contact hits sustained in the current/last run (0 .. MAX_HORROR_HITS). */
  hitCount: number;
  /** Best survival score in milliseconds achieved during the session. */
  bestScoreMs: number;
}

export function createInitialHorrorRunState(): HorrorRunState {
  return {
    status: "idle",
    startedAtMs: null,
    elapsedMs: 0,
    hitCount: 0,
    bestScoreMs: 0,
  };
}

export function computeCurrentHorrorElapsedMs(
  state: HorrorRunState,
  nowMs: number,
): number {
  if (state.status === "running" && state.startedAtMs !== null) {
    return Math.max(0, state.elapsedMs + Math.max(0, nowMs - state.startedAtMs));
  }
  return Math.max(0, state.elapsedMs);
}

export function startHorrorRun(
  prev: HorrorRunState,
  nowMs: number,
): HorrorRunState {
  return {
    status: "running",
    startedAtMs: nowMs,
    elapsedMs: 0,
    hitCount: 0,
    bestScoreMs: prev.bestScoreMs,
  };
}

export function stopHorrorRun(
  prev: HorrorRunState,
  nowMs: number,
): HorrorRunState {
  if (prev.status !== "running") {
    return prev;
  }
  const finalElapsed = computeCurrentHorrorElapsedMs(prev, nowMs);
  return {
    status: "stopped",
    startedAtMs: null,
    elapsedMs: finalElapsed,
    hitCount: prev.hitCount,
    bestScoreMs: Math.max(prev.bestScoreMs, finalElapsed),
  };
}

export interface HorrorHitOutcome {
  nextState: HorrorRunState;
  didTriggerGameOver: boolean;
}

export function recordLisetteHit(
  prev: HorrorRunState,
  nowMs: number,
  hits = 1,
): HorrorHitOutcome {
  if (prev.status !== "running" || hits <= 0) {
    return { nextState: prev, didTriggerGameOver: false };
  }

  const nextHits = Math.min(MAX_HORROR_HITS, prev.hitCount + Math.floor(hits));
  if (nextHits >= MAX_HORROR_HITS) {
    const finalElapsed = computeCurrentHorrorElapsedMs(prev, nowMs);
    return {
      nextState: {
        status: "gameover",
        startedAtMs: null,
        elapsedMs: finalElapsed,
        hitCount: MAX_HORROR_HITS,
        bestScoreMs: Math.max(prev.bestScoreMs, finalElapsed),
      },
      didTriggerGameOver: true,
    };
  }

  return {
    nextState: {
      ...prev,
      hitCount: nextHits,
    },
    didTriggerGameOver: false,
  };
}

export function clearHorrorGameOver(prev: HorrorRunState): HorrorRunState {
  if (prev.status !== "gameover") return prev;
  return {
    ...prev,
    status: "stopped",
    startedAtMs: null,
  };
}

/**
 * Formats elapsed milliseconds as `MM:SS.d` (e.g. `01:23.4`) for crisp tabular HUD readout.
 */
export function formatHorrorTimerMs(ms: number): string {
  const safeMs = Math.max(0, Number.isFinite(ms) ? ms : 0);
  const totalTenths = Math.floor(safeMs / 100);
  const tenths = totalTenths % 10;
  const totalSeconds = Math.floor(totalTenths / 10);
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60);
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  return `${mm}:${ss}.${tenths}`;
}
