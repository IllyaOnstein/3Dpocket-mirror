/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Background Music (BGM) Manager for the Dream Mirror Labyrinth.
 * Plays the iconic music box soundtrack "19. Chimerical Presence" (Pocket Mirror: GoldenerTraum).
 * Includes user-gesture unlock, seamless looping, volume control, and reactive listeners.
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

class BgmManager {
  private audio: HTMLAudioElement | null = null;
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
  private isSwitchingTrack = false;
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
  private currentFallbackIdx = 0;

  constructor() {
    if (typeof window !== "undefined") {
      this.initAudio();
      this.setupAutoPlayOnFirstGesture();
      (window as unknown as Record<string, unknown>).__BGM_STATE__ =
        this.getState();
    }
  }

  private getActiveUrls(): readonly string[] {
    return BGM_TRACKS[this.currentTrackId].urls;
  }

  private initAudio(): void {
    if (this.audio) return;
    try {
      const urls = this.getActiveUrls();
      this.audio = new Audio(
        resolveRuntimeAssetUrl(urls[this.currentFallbackIdx]),
      );
      this.audio.loop = true;
      this.audio.autoplay = false;
      this.audio.preload = "auto";
      this.audio.volume = this.volume;

      this.audio.addEventListener("canplay", () => {
        if (
          !this.isSwitchingTrack &&
          !this.userExplicitlyPaused &&
          !this.externalSuspended &&
          !this.isPlaying &&
          this.audio?.paused
        ) {
          this.audio.play().catch(() => {
            this.attachUnlockListeners();
          });
        }
      });

      this.audio.addEventListener("play", () => {
        if (this.externalSuspended || this.userExplicitlyPaused) {
          this.audio?.pause();
          this.isPlaying = false;
          this.notify();
          return;
        }
        this.isPlaying = true;
        this.removeUnlockListeners();
        this.notify();
      });

      this.audio.addEventListener("pause", () => {
        if (this.isSwitchingTrack) return;
        // If the browser or pointer-lock transition transiently paused the audio
        // without the user requesting pause or a cutscene suspending BGM, auto-resume
        if (
          !this.userExplicitlyPaused &&
          !this.externalSuspended &&
          this.audio &&
          !this.audio.ended
        ) {
          this.audio.play().catch(() => {
            this.isPlaying = false;
            this.attachUnlockListeners();
            this.notify();
          });
          return;
        }
        this.isPlaying = false;
        this.notify();
      });

      this.audio.addEventListener("ended", () => {
        if (this.currentTrackId === "old_eveningstroll") {
          this.introLoopsCompleted++;
          if (
            this.audio &&
            this.introLoopsCompleted >= HORROR_INTRO_LOOPS_BEFORE_LISETTE
          ) {
            this.audio.loop = true;
          }
          this.notify();
        }
        if (
          this.audio &&
          !this.userExplicitlyPaused &&
          !this.externalSuspended &&
          !this.isSwitchingTrack
        ) {
          this.audio.currentTime = 0;
          this.audio.play().catch(() => {});
        }
      });

      this.audio.addEventListener("error", () => {
        // Fall back to alternative audio format if current format fails
        const activeUrls = this.getActiveUrls();
        if (this.currentFallbackIdx < activeUrls.length - 1) {
          this.currentFallbackIdx++;
          if (this.audio) {
            this.audio.autoplay = false;
            this.audio.src = resolveRuntimeAssetUrl(
              activeUrls[this.currentFallbackIdx],
            );
            this.audio.load();
            if (!this.userExplicitlyPaused && !this.externalSuspended) {
              this.audio.play().catch(() => {
                this.attachUnlockListeners();
              });
            }
          }
        }
      });
    } catch {
      // Audio not supported in this environment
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
        if (this.audio && !this.audio.paused && this.isPlaying) {
          this.removeUnlockListeners();
          return;
        }
        this.lastAutoUnlockAt = Date.now();
        this.play()
          .then(() => {
            if (this.isPlaying) {
              this.removeUnlockListeners();
            }
          })
          .catch(() => {
            // Keep listeners attached so the next valid gesture unlocks playback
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
    if (!this.unlockListenersActive || !this.onUserGestureBound || typeof window === "undefined") {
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

    // Attempt instant autoplay; if blocked by browser policy, keep gesture listeners armed until play succeeds
    this.play().catch(() => {
      this.attachUnlockListeners();
    });
  }

  public getState(): BgmState {
    const activeUrls = this.getActiveUrls();
    return {
      isPlaying: this.isPlaying,
      isEnabled: !this.userExplicitlyPaused,
      isSuspended: this.externalSuspended,
      isMuted: this.isMuted,
      volume: this.volume,
      trackId: this.currentTrackId,
      trackTitle: this.trackTitle,
      trackTooltip: this.trackTooltip,
      activeUrl:
        activeUrls[this.currentFallbackIdx] ?? activeUrls[0] ?? "",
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
    const spec = BGM_TRACKS[trackId];
    this.currentTrackId = trackId;
    this.trackTitle = spec.title;
    this.trackTooltip = spec.tooltip;
    this.currentFallbackIdx = 0;
    this.introLoopsCompleted = 0;

    if (this.audio) {
      this.isSwitchingTrack = true;
      try {
        this.audio.autoplay = false;
        this.audio.pause();
        this.audio.src = resolveRuntimeAssetUrl(spec.urls[0]);
        this.audio.currentTime = 0;
        // Keep native loop off for the first 2 plays of the Horror intro so `ended` counts each loop accurately
        this.audio.loop = trackId !== "old_eveningstroll";
        this.audio.muted = this.isMuted;
        this.audio.volume = this.volume;
        this.audio.load();
      } finally {
        this.isSwitchingTrack = false;
      }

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
      this.removeUnlockListeners();
      if (this.audio && !this.audio.paused) {
        this.audio.pause();
      }
      this.isPlaying = false;
    }
    this.notify();
  }

  public unlockIfEnabled(): void {
    if (!this.userExplicitlyPaused && !this.externalSuspended && !this.isPlaying) {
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
      if (this.audio && !this.audio.paused) {
        this.audio.pause();
      }
      this.isPlaying = false;
      this.notify();
      return;
    }
    this.userExplicitlyPaused = false;
    if (!this.audio) this.initAudio();
    if (!this.audio) return;

    this.audio.muted = this.isMuted;
    this.audio.volume = this.volume;
    try {
      await this.audio.play();
      if (this.externalSuspended) {
        this.audio.pause();
        this.isPlaying = false;
        this.notify();
        return;
      }
      this.isPlaying = true;
      this.removeUnlockListeners();
      this.notify();
    } catch (err) {
      this.isPlaying = false;
      if (!this.externalSuspended) {
        this.attachUnlockListeners();
      }
      this.notify();
      throw err;
    }
  }

  public pause(): void {
    this.userExplicitlyPaused = true;
    this.removeUnlockListeners();
    if (!this.audio) {
      this.isPlaying = false;
      this.notify();
      return;
    }
    this.audio.pause();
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
    if (this.audio) {
      this.audio.volume = this.volume;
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
    if (this.audio) {
      this.audio.muted = muted;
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
