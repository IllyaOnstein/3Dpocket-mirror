/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Background Music (BGM) Manager for the Dream Mirror Labyrinth.
 * Plays the iconic music box soundtrack "19. Chimerical Presence" (Pocket Mirror: GoldenerTraum).
 * Includes user-gesture unlock, isolated per-track audio elements (zero switch aborts),
 * seamless looping, volume control, and reactive listeners.
 */

export type BgmTrackId =
  | "chimerical_presence"
  | "old_eveningstroll"
  | "evening_stroll_20";

import { resolveRuntimeAssetUrl } from "../utils/assetUrl";

export interface BgmTrackSpec {
  id: BgmTrackId;
  title: string;
  tooltip: string;
  urls: readonly string[];
}

export const BGM_TRACKS: Record<BgmTrackId, BgmTrackSpec> = {
  chimerical_presence: {
    id: "chimerical_presence",
    title: "Chimerical Presence",
    tooltip: "19. Chimerical Presence (Pocket Mirror: GoldenerTraum)",
    urls: [
      "/assets/aistudio/19_chimerical_presence.mp3",
      "/assets/aistudio/19_chimerical_presence_5f62d5cb.ogg",
    ],
  },
  old_eveningstroll: {
    id: "old_eveningstroll",
    title: "OLD Evening Stroll",
    tooltip: "OLD Evening Stroll (Horror Mode Intro)",
    urls: ["/assets/aistudio/OLD_eveningstroll-intro_bba2bd54.mp3"],
  },
  evening_stroll_20: {
    id: "evening_stroll_20",
    title: "20. Evening Stroll",
    tooltip: "20. Evening Stroll (Pocket Mirror: GoldenerTraum)",
    urls: ["/assets/aistudio/20_evening_stroll_71a0607c.mp3"],
  },
};

export const HORROR_INTRO_DURATION_SEC = 6.713469;
export const HORROR_INTRO_LOOPS_BEFORE_LISETTE = 2;

export function resolveBgmTrackForState(
  isHorrorMode: boolean,
  hasLisetteAppeared: boolean,
): BgmTrackId {
  if (!isHorrorMode) return "chimerical_presence";
  return hasLisetteAppeared ? "evening_stroll_20" : "old_eveningstroll";
}

export interface BgmState {
  isPlaying: boolean;
  isEnabled: boolean;
  isSuspended: boolean;
  isMuted: boolean;
  volume: number;
  trackId: BgmTrackId;
  trackTitle: string;
  trackTooltip: string;
  activeUrl: string;
  introLoopsCompleted: number;
}

export type BgmListener = (state: BgmState) => void;

interface TrackAudioEntry {
  trackId: BgmTrackId;
  audio: HTMLAudioElement;
  fallbackIdx: number;
}

class BgmManager {
  private trackEntries = new Map<BgmTrackId, TrackAudioEntry>();
  private isPlaying = false;
  private isMuted = false;
  private volume = 0.5;
  private currentTrackId: BgmTrackId = "chimerical_presence";
  private trackTitle = BGM_TRACKS.chimerical_presence.title;
  private trackTooltip = BGM_TRACKS.chimerical_presence.tooltip;
  private listeners = new Set<BgmListener>();
  private autoPlayAttached = false;
  private userExplicitlyPaused = false;
  private externalSuspended = false;
  private playGeneration = 0;
  private lastAutoUnlockAt = 0;
  private unlockListenersActive = false;
  private introLoopsCompleted = 0;
  private onUserGestureBound: ((e: Event) => void) | null = null;
  private readonly gestureEvents = [
    "pointerdown",
    "pointerup",
    "mousedown",
    "mouseup",
    "click",
    "keydown",
    "touchstart",
  ] as const;

  constructor() {
    if (typeof window !== "undefined") {
      this.getOrCreateTrackEntry(this.currentTrackId);
      this.setupAutoPlayOnFirstGesture();
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") {
          this.unlockIfEnabled();
        }
      });
      document.addEventListener("pointerlockchange", () => {
        this.unlockIfEnabled();
      });
      (window as unknown as Record<string, unknown>).__BGM_STATE__ =
        this.getState();
    }
  }

  private getActiveAudio(): HTMLAudioElement | null {
    return this.trackEntries.get(this.currentTrackId)?.audio ?? null;
  }

  private getOrCreateTrackEntry(trackId: BgmTrackId): TrackAudioEntry | null {
    const existing = this.trackEntries.get(trackId);
    if (existing) return existing;
    if (typeof Audio === "undefined") return null;

    const spec = BGM_TRACKS[trackId];
    try {
      const audio = new Audio(resolveRuntimeAssetUrl(spec.urls[0]));
      audio.loop = trackId !== "old_eveningstroll";
      audio.autoplay = false;
      audio.preload = "auto";
      audio.muted = this.isMuted;
      audio.volume = this.volume;

      const entry: TrackAudioEntry = { trackId, audio, fallbackIdx: 0 };
      this.trackEntries.set(trackId, entry);

      const isActiveEntry = () =>
        this.currentTrackId === entry.trackId &&
        this.trackEntries.get(this.currentTrackId) === entry;

      audio.addEventListener("canplay", () => {
        if (!isActiveEntry()) return;
        if (
          !this.userExplicitlyPaused &&
          !this.externalSuspended &&
          audio.paused
        ) {
          this.play().catch(() => {
            this.attachUnlockListeners();
          });
        }
      });

      audio.addEventListener("playing", () => {
        if (!isActiveEntry()) return;
        if (this.externalSuspended || this.userExplicitlyPaused) {
          audio.pause();
          this.isPlaying = false;
          this.notify();
          return;
        }
        this.isPlaying = true;
        this.removeUnlockListeners();
        this.notify();
      });

      audio.addEventListener("play", () => {
        if (!isActiveEntry()) return;
        if (this.externalSuspended || this.userExplicitlyPaused) {
          audio.pause();
          this.isPlaying = false;
          this.notify();
          return;
        }
        if (!this.isPlaying) {
          this.isPlaying = true;
          this.notify();
        }
      });

      audio.addEventListener("pause", () => {
        if (!isActiveEntry()) return;
        // Auto-resume if a transient browser/pointer-lock interruption paused the active track
        if (
          !this.userExplicitlyPaused &&
          !this.externalSuspended &&
          !audio.ended
        ) {
          this.play().catch(() => {
            this.isPlaying = false;
            this.attachUnlockListeners();
            this.notify();
          });
          return;
        }
        this.isPlaying = false;
        this.notify();
      });

      audio.addEventListener("ended", () => {
        if (!isActiveEntry()) return;
        if (entry.trackId === "old_eveningstroll") {
          this.introLoopsCompleted++;
          if (this.introLoopsCompleted >= HORROR_INTRO_LOOPS_BEFORE_LISETTE) {
            audio.loop = true;
          }
          this.notify();
        }
        if (!this.userExplicitlyPaused && !this.externalSuspended) {
          audio.currentTime = 0;
          audio.play().catch(() => {
            this.attachUnlockListeners();
          });
        }
      });

      audio.addEventListener("error", () => {
        if (entry.fallbackIdx < spec.urls.length - 1) {
          entry.fallbackIdx++;
          audio.autoplay = false;
          audio.src = resolveRuntimeAssetUrl(spec.urls[entry.fallbackIdx]);
          audio.load();
          if (
            isActiveEntry() &&
            !this.userExplicitlyPaused &&
            !this.externalSuspended
          ) {
            this.play().catch(() => {
              this.attachUnlockListeners();
            });
          } else if (isActiveEntry()) {
            this.notify();
          }
        }
      });

      return entry;
    } catch {
      return null;
    }
  }

  private attachUnlockListeners(): void {
    if (this.unlockListenersActive || typeof window === "undefined") return;
    this.unlockListenersActive = true;

    if (!this.onUserGestureBound) {
      this.onUserGestureBound = () => {
        if (this.userExplicitlyPaused || this.externalSuspended) {
          this.removeUnlockListeners();
          return;
        }
        const activeAudio = this.getActiveAudio();
        if (activeAudio && !activeAudio.paused && this.isPlaying) {
          this.removeUnlockListeners();
          return;
        }
        this.lastAutoUnlockAt = Date.now();
        this.play()
          .then(() => {
            const audio = this.getActiveAudio();
            if (this.isPlaying && audio && !audio.paused) {
              this.removeUnlockListeners();
            }
          })
          .catch(() => {
            // Keep listeners attached until a trusted user gesture succeeds
          });
      };
    }

    for (const ev of this.gestureEvents) {
      window.addEventListener(ev, this.onUserGestureBound, {
        capture: true,
        passive: true,
      });
      document.addEventListener(ev, this.onUserGestureBound, {
        capture: true,
        passive: true,
      });
    }
  }

  private removeUnlockListeners(): void {
    if (
      !this.unlockListenersActive ||
      !this.onUserGestureBound ||
      typeof window === "undefined"
    ) {
      return;
    }
    this.unlockListenersActive = false;
    for (const ev of this.gestureEvents) {
      window.removeEventListener(ev, this.onUserGestureBound, true);
      document.removeEventListener(ev, this.onUserGestureBound, true);
    }
  }

  private setupAutoPlayOnFirstGesture(): void {
    if (this.autoPlayAttached || typeof window === "undefined") return;
    this.autoPlayAttached = true;

    this.play().catch(() => {
      this.attachUnlockListeners();
    });
  }

  public getState(): BgmState {
    const spec = BGM_TRACKS[this.currentTrackId];
    const entry = this.trackEntries.get(this.currentTrackId);
    const idx = entry?.fallbackIdx ?? 0;
    return {
      isPlaying: this.isPlaying,
      isEnabled: !this.userExplicitlyPaused,
      isSuspended: this.externalSuspended,
      isMuted: this.isMuted,
      volume: this.volume,
      trackId: this.currentTrackId,
      trackTitle: this.trackTitle,
      trackTooltip: this.trackTooltip,
      activeUrl: spec.urls[idx] ?? spec.urls[0] ?? "",
      introLoopsCompleted: this.introLoopsCompleted,
    };
  }

  public hasCompletedHorrorIntro(
    requiredLoops = HORROR_INTRO_LOOPS_BEFORE_LISETTE,
  ): boolean {
    return (
      this.currentTrackId === "old_eveningstroll" &&
      this.introLoopsCompleted >= requiredLoops
    );
  }

  public setTrack(trackId: BgmTrackId): void {
    if (this.currentTrackId === trackId) return;

    const prevTrackId = this.currentTrackId;
    const prevEntry = this.trackEntries.get(prevTrackId);
    const spec = BGM_TRACKS[trackId];

    // Switch identity & bump generation BEFORE pausing previous track so any async
    // "pause" event or pending play() rejection from prevEntry is cleanly ignored.
    this.playGeneration++;
    this.currentTrackId = trackId;
    this.trackTitle = spec.title;
    this.trackTooltip = spec.tooltip;
    this.introLoopsCompleted = 0;

    if (prevEntry && !prevEntry.audio.paused) {
      prevEntry.audio.pause();
    }

    const nextEntry = this.getOrCreateTrackEntry(trackId);
    if (nextEntry) {
      nextEntry.audio.currentTime = 0;
      nextEntry.audio.loop = trackId !== "old_eveningstroll";
      nextEntry.audio.muted = this.isMuted;
      nextEntry.audio.volume = this.volume;

      if (!this.userExplicitlyPaused && !this.externalSuspended) {
        this.isPlaying = false;
        this.notify();
        this.play().catch(() => {});
        return;
      }
    }

    this.isPlaying = false;
    this.notify();
  }

  public setExternalSuspended(suspended: boolean): void {
    this.externalSuspended = suspended;
    if (suspended) {
      this.playGeneration++;
      this.removeUnlockListeners();
      for (const entry of this.trackEntries.values()) {
        if (!entry.audio.paused) {
          entry.audio.pause();
        }
      }
      this.isPlaying = false;
    }
    this.notify();
  }

  public unlockIfEnabled(): void {
    if (this.userExplicitlyPaused || this.externalSuspended) return;
    const activeAudio = this.getActiveAudio();
    if (!this.isPlaying || (activeAudio && activeAudio.paused)) {
      this.play().catch(() => {});
    }
  }

  public subscribe(listener: BgmListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    const state = this.getState();
    if (typeof window !== "undefined") {
      (window as unknown as Record<string, unknown>).__BGM_STATE__ = state;
    }
    this.listeners.forEach((fn) => {
      try {
        fn(state);
      } catch {
        // Ignore listener errors
      }
    });
  }

  public async play(): Promise<void> {
    if (this.externalSuspended) {
      const audio = this.getActiveAudio();
      if (audio && !audio.paused) {
        audio.pause();
      }
      this.isPlaying = false;
      this.notify();
      return;
    }
    this.userExplicitlyPaused = false;
    const targetTrack = this.currentTrackId;
    const entry = this.getOrCreateTrackEntry(targetTrack);
    if (!entry) return;

    const gen = ++this.playGeneration;
    entry.audio.muted = this.isMuted;
    entry.audio.volume = this.volume;

    try {
      await entry.audio.play();
      if (gen !== this.playGeneration || targetTrack !== this.currentTrackId) {
        if (!entry.audio.paused && targetTrack !== this.currentTrackId) {
          entry.audio.pause();
        }
        return;
      }
      if (this.externalSuspended || this.userExplicitlyPaused) {
        entry.audio.pause();
        this.isPlaying = false;
        this.notify();
        return;
      }
      this.isPlaying = true;
      this.removeUnlockListeners();
      this.notify();
    } catch (err) {
      if (gen !== this.playGeneration || targetTrack !== this.currentTrackId) {
        return;
      }
      this.isPlaying = false;
      if (!this.externalSuspended && !this.userExplicitlyPaused) {
        this.attachUnlockListeners();
      }
      this.notify();
      throw err;
    }
  }

  public pause(): void {
    this.playGeneration++;
    this.userExplicitlyPaused = true;
    this.removeUnlockListeners();
    for (const entry of this.trackEntries.values()) {
      if (!entry.audio.paused) {
        entry.audio.pause();
      }
    }
    this.isPlaying = false;
    this.notify();
  }

  public togglePlay(): void {
    if (this.externalSuspended) return;
    // Guard against pointerdown auto-unlock starting playback milliseconds before
    // the same click reaches the Play button's onClick handler
    if (this.isPlaying && Date.now() - this.lastAutoUnlockAt < 450) {
      return;
    }
    if (this.isPlaying) {
      this.pause();
    } else {
      this.play().catch(() => {});
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    for (const entry of this.trackEntries.values()) {
      entry.audio.volume = this.volume;
    }
    if (this.volume === 0 && !this.isMuted) {
      this.setMuted(true);
    } else if (this.volume > 0 && this.isMuted) {
      this.setMuted(false);
    } else {
      this.notify();
    }
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    for (const entry of this.trackEntries.values()) {
      entry.audio.muted = muted;
    }
    this.notify();
  }

  public toggleMute(): void {
    this.setMuted(!this.isMuted);
    if (!this.isMuted && !this.isPlaying && !this.externalSuspended) {
      this.play().catch(() => {});
    }
  }
}

export const bgmManager = new BgmManager();
