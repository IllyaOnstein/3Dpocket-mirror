/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Top-Left Horror Survival Timer / Score HUD & Fullscreen Game Over Video Overlay.
 */

import React, { useEffect, useRef, useState } from "react";
import { RotateCcw, Skull, Timer, Trophy, Volume2, VolumeX, ArrowLeft } from "lucide-react";
import { UiLanguage } from "../i18n/translations";
import {
  HorrorRunState,
  MAX_HORROR_HITS,
  computeCurrentHorrorElapsedMs,
  formatHorrorTimerMs,
} from "../maze/horrorRunState";
import { resolveRuntimeAssetUrl } from "../utils/assetUrl";

export const GAME_OVER_VIDEO_URL = "/assets/aistudio/GameOver_5135ee8d.mp4";

let cachedGameOverBlobUrl: string | null = null;
let gameOverPreloadPromise: Promise<string> | null = null;

/**
 * Quietly fetches and caches the 15 MB Game Over video in memory once Horror Mode starts,
 * so playback begins instantaneously from RAM without network buffering or range-request stutter.
 */
export function preloadGameOverVideo(): Promise<string> {
  if (cachedGameOverBlobUrl) {
    return Promise.resolve(cachedGameOverBlobUrl);
  }
  if (gameOverPreloadPromise) {
    return gameOverPreloadPromise;
  }
  if (typeof window === "undefined" || typeof fetch === "undefined") {
    return Promise.resolve(GAME_OVER_VIDEO_URL);
  }

  const resolvedVideoUrl = resolveRuntimeAssetUrl(GAME_OVER_VIDEO_URL);
  gameOverPreloadPromise = fetch(resolvedVideoUrl)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.blob();
    })
    .then((blob) => {
      const objectUrl = URL.createObjectURL(blob);
      cachedGameOverBlobUrl = objectUrl;
      return objectUrl;
    })
    .catch(() => {
      gameOverPreloadPromise = null;
      return resolvedVideoUrl;
    });

  return gameOverPreloadPromise;
}

interface HorrorScoreTimerHudProps {
  runState: HorrorRunState;
  isGuiVisible: boolean;
  isFirstPerson: boolean;
  uiLang: UiLanguage;
}

export const HorrorScoreTimerHud: React.FC<HorrorScoreTimerHudProps> = ({
  runState,
  isGuiVisible,
  isFirstPerson,
  uiLang,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (runState.status !== "running") {
      return;
    }
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 100);
    return () => window.clearInterval(id);
  }, [runState.status, runState.startedAtMs]);

  const currentElapsedMs = computeCurrentHorrorElapsedMs(runState, nowMs);
  const formattedTime = formatHorrorTimerMs(currentElapsedMs);
  const formattedBest = formatHorrorTimerMs(
    Math.max(runState.bestScoreMs, currentElapsedMs),
  );

  // Position cleanly in top-left corner without colliding with top bar, first-person minimap, or centered mouselook banner
  const positionClass = !isGuiVisible
    ? "top-2 left-3 z-40"
    : isFirstPerson
      ? "top-[92px] left-[276px] z-30"
      : "top-14 left-3 z-30";

  const isRunning = runState.status === "running";
  const isGameOver = runState.status === "gameover";
  const isStopped = runState.status === "stopped";

  const statusText =
    uiLang === "zh"
      ? isRunning
        ? "逃亡计时中"
        : isGameOver
          ? "挑战失败"
          : isStopped
            ? "已停止 · 本局得分"
            : "按 H 开始计时"
      : isRunning
        ? "SURVIVAL SCORE"
        : isGameOver
          ? "GAME OVER"
          : isStopped
            ? "STOPPED · SCORE"
            : "PRESS H TO START";

  const borderClass = isGameOver
    ? "border-rose-500/70 bg-[#1a070d]/92 shadow-[0_0_20px_rgba(244,63,94,0.3)]"
    : isRunning
      ? "border-teal-400/55 bg-[#071414]/90 shadow-[0_0_18px_rgba(45,212,191,0.22)]"
      : isStopped
        ? "border-amber-400/50 bg-[#0d0f22]/90 shadow-lg"
        : "border-white/15 bg-[#090a16]/85 shadow-lg";

  const timerColorClass = isGameOver
    ? "text-rose-300"
    : isRunning
      ? "text-emerald-300"
      : isStopped
        ? "text-amber-300"
        : "text-slate-200";

  return (
    <aside
      data-testid="horror-score-timer-hud"
      data-run-status={runState.status}
      data-hit-count={runState.hitCount}
      data-elapsed-ms={Math.round(currentElapsedMs)}
      aria-label={uiLang === "zh" ? "恐怖模式生存计时与得分" : "Horror Survival Timer & Score"}
      className={`fixed ${positionClass} pointer-events-none select-none rounded-xl border px-2.5 py-1.5 backdrop-blur-sm transition-colors ${borderClass}`}
    >
      <div className="flex items-center gap-2.5">
        <div className="flex flex-col">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wider uppercase text-slate-300">
            <Timer
              className={`w-3 h-3 shrink-0 ${
                isRunning
                  ? "text-emerald-300"
                  : isGameOver
                    ? "text-rose-400"
                    : "text-amber-300"
              }`}
            />
            <span>{statusText}</span>
          </div>
          <div
            data-testid="horror-timer-display"
            className={`font-mono text-lg leading-tight font-bold tabular-nums tracking-tight ${timerColorClass}`}
          >
            {formattedTime}
          </div>
        </div>

        {(isRunning || isStopped || isGameOver) && (
          <div className="pl-2.5 border-l border-white/15 flex flex-col items-end gap-0.5">
            <div className="flex items-center gap-1 text-[10px] font-medium text-rose-200/90 tabular-nums">
              <Skull className="w-3 h-3 text-rose-400 shrink-0" />
              <span data-testid="horror-hit-counter">
                {uiLang === "zh" ? "受击" : "Hits"} {runState.hitCount}/
                {MAX_HORROR_HITS}
              </span>
            </div>
            {/* Compact 10-pip hit meter */}
            <div
              className="flex items-center gap-0.5"
              aria-hidden="true"
            >
              {Array.from({ length: MAX_HORROR_HITS }).map((_, idx) => (
                <span
                  key={idx}
                  className={`w-1.5 h-2 rounded-[1px] transition-colors ${
                    idx < runState.hitCount
                      ? "bg-rose-500 shadow-[0_0_4px_rgba(244,63,94,0.85)]"
                      : "bg-white/15"
                  }`}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {runState.bestScoreMs > 0 && (
        <div className="mt-1 pt-1 border-t border-white/10 flex items-center justify-between gap-2 text-[10px] text-amber-200/80 tabular-nums">
          <span className="flex items-center gap-1">
            <Trophy className="w-2.5 h-2.5 text-amber-300 shrink-0" />
            {uiLang === "zh" ? "最高纪录" : "Best"}
          </span>
          <span className="font-mono font-semibold">{formattedBest}</span>
        </div>
      )}
    </aside>
  );
};

interface HorrorGameOverOverlayProps {
  runState: HorrorRunState;
  uiLang: UiLanguage;
  onRetry: () => void;
  onReturnToLabyrinth: () => void;
}

export const HorrorGameOverOverlay: React.FC<HorrorGameOverOverlayProps> = ({
  runState,
  uiLang,
  onRetry,
  onReturnToLabyrinth,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const resolvedFallbackVideoUrl = resolveRuntimeAssetUrl(GAME_OVER_VIDEO_URL);
  const [videoSrc, setVideoSrc] = useState<string>(
    () => cachedGameOverBlobUrl ?? resolvedFallbackVideoUrl,
  );
  const [isVideoMuted, setIsVideoMuted] = useState(false);
  const [videoEnded, setVideoEnded] = useState(false);

  useEffect(() => {
    let active = true;
    if (!cachedGameOverBlobUrl) {
      void preloadGameOverVideo().then((resolvedUrl) => {
        if (!active) return;
        // Swap to blob URL only if video hasn't already progressed significantly
        const vid = videoRef.current;
        if (
          resolvedUrl !== resolvedFallbackVideoUrl &&
          resolvedUrl !== GAME_OVER_VIDEO_URL &&
          (!vid || vid.currentTime < 0.25)
        ) {
          setVideoSrc(resolvedUrl);
        }
      });
    }
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    let cancelled = false;
    setVideoEnded(false);
    vid.currentTime = 0;
    vid.muted = false;
    setIsVideoMuted(false);

    const startPlayback = () => {
      if (cancelled) return;
      vid.play().catch((err) => {
        if (cancelled) return;
        // Fallback only when browser autoplay blocks unmuted playback
        if (err && (err.name === "NotAllowedError" || err.name === "AbortError")) {
          vid.muted = true;
          setIsVideoMuted(true);
          vid.play().catch(() => {});
        }
      });
    };

    if (vid.readyState >= 3) {
      startPlayback();
    } else {
      vid.addEventListener("canplay", startPlayback, { once: true });
    }

    return () => {
      cancelled = true;
      vid.removeEventListener("canplay", startPlayback);
      vid.pause();
    };
  }, [videoSrc]);

  const handleReplay = () => {
    const vid = videoRef.current;
    if (!vid) return;
    setVideoEnded(false);
    vid.currentTime = 0;
    vid.play().catch(() => {});
  };

  const toggleVideoMute = () => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.muted = !vid.muted;
    setIsVideoMuted(vid.muted);
  };

  const finalScore = formatHorrorTimerMs(runState.elapsedMs);
  const bestScore = formatHorrorTimerMs(runState.bestScoreMs);

  return (
    <div
      data-testid="horror-gameover-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={uiLang === "zh" ? "恐怖模式失败结算" : "Horror Mode Game Over"}
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed inset-0 z-50 bg-black flex items-center justify-center overflow-hidden select-none"
    >
      <video
        ref={videoRef}
        data-testid="horror-gameover-video"
        src={videoSrc}
        playsInline
        preload="auto"
        onEnded={() => setVideoEnded(true)}
        className="w-full h-full object-contain"
      />

      {/* Top-right subtle video audio toggle */}
      <button
        type="button"
        onClick={toggleVideoMute}
        aria-label={isVideoMuted ? "Unmute Game Over audio" : "Mute Game Over audio"}
        className="fixed top-4 right-4 z-10 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/80 border border-rose-400/35 text-rose-200 hover:bg-rose-950/80 text-xs transition-colors"
      >
        {isVideoMuted ? (
          <>
            <VolumeX className="w-3.5 h-3.5" />
            <span>{uiLang === "zh" ? "点击开启音效" : "Unmute Audio"}</span>
          </>
        ) : (
          <>
            <Volume2 className="w-3.5 h-3.5" />
            <span>{uiLang === "zh" ? "音效开启" : "Sound On"}</span>
          </>
        )}
      </button>

      {/* Clean Bottom Score & Action Bar (keeps center GAME OVER emblem unobstructed) */}
      <div
        className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-10 flex flex-wrap items-center justify-center gap-3 px-5 py-3 rounded-2xl border border-rose-500/40 bg-[#0b0408]/90 shadow-[0_0_40px_rgba(0,0,0,0.9)] transition-opacity duration-500 ${
          videoEnded ? "opacity-100" : "opacity-95"
        }`}
      >
        <div className="flex items-center gap-4 pr-3 border-r border-white/15">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-rose-300/85">
              {uiLang === "zh" ? "本局生存得分" : "Survival Score"}
            </div>
            <div
              data-testid="gameover-final-score"
              className="font-mono text-xl font-bold text-amber-200 tabular-nums"
            >
              {finalScore}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              {uiLang === "zh" ? "受击次数" : "Lisette Hits"}
            </div>
            <div className="font-mono text-sm font-semibold text-rose-300 tabular-nums">
              {runState.hitCount} / {MAX_HORROR_HITS}
            </div>
          </div>
          {runState.bestScoreMs > 0 && (
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                {uiLang === "zh" ? "最高纪录" : "Best"}
              </div>
              <div className="font-mono text-sm font-semibold text-amber-300 tabular-nums">
                {bestScore}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="gameover-retry-btn"
            onClick={onRetry}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shadow-lg transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{uiLang === "zh" ? "重新挑战 (H)" : "Retry Horror"}</span>
          </button>

          <button
            type="button"
            data-testid="gameover-replay-btn"
            onClick={handleReplay}
            className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 text-xs font-medium transition-colors cursor-pointer"
          >
            {uiLang === "zh" ? "重播视频" : "Replay"}
          </button>

          <button
            type="button"
            data-testid="gameover-return-btn"
            onClick={onReturnToLabyrinth}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#14162e] hover:bg-[#1e2144] border border-amber-300/35 text-amber-200 text-xs font-medium transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{uiLang === "zh" ? "返回镜廊" : "Return"}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
