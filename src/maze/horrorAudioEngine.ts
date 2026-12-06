/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Procedural Web Audio Horror Soundscape & Spatial Anomaly Sensor for Speculum Noctis.
 * Zero external audio files required — synthesizes real-time abyssal drones,
 * proximity-accelerated lub-dub heartbeats, echoing marble footsteps, and mirror crack SFX.
 */

import { LANDMARKS, MAZE_EVENTS } from "./labyrinthData";
import { resolveRuntimeAssetUrl } from "../utils/assetUrl";

export interface LisetteCloneHudInfo {
  id: number;
  phase: "emerging" | "chasing" | "vanishing";
  worldX: number;
  worldZ: number;
  mirrorWorldX: number;
  mirrorWorldZ: number;
  yaw: number;
  distanceToPlayer: number;
}

export interface HorrorProximityState {
  /** Normalized psychological terror intensity [0.0 .. 1.0] based on proximity to anomalies */
  terrorLevel: number;
  /** Distance in world meters to the nearest horror anomaly or mirror crack */
  nearestAnomalyDist: number;
  /** Label of the nearest triggered anomaly (if within 9m) */
  nearestAnomalyName: string | null;
  /** Current synthesized heartbeat rate in BPM (58 .. 136) */
  heartbeatBpm: number;
  /** Number of active Lisette clones currently emerging or chasing */
  activeCloneCount?: number;
  /** Distance in meters to the nearest active Lisette clone */
  nearestCloneDist?: number;
  /** Human-readable unidirectional wave approach direction */
  waveDirectionLabel?: string | null;
  /** Cooldown seconds remaining before the next mirror emergence wave */
  cooldownRemainingSec?: number;
  /** Active Lisette clone positions for real-time mini-map rendering */
  activeClones?: readonly LisetteCloneHudInfo[];
}

interface AnomalyPoint {
  worldX: number;
  worldZ: number;
  radius: number;
  weight: number;
  label: string;
}

const HORROR_ANOMALY_POINTS: readonly AnomalyPoint[] = (() => {
  const pts: AnomalyPoint[] = [
    {
      worldX: LANDMARKS.centralPavilion.world.worldX,
      worldZ: LANDMARKS.centralPavilion.world.worldZ,
      radius: 8.5,
      weight: 0.92,
      label: "Central Mirror Ring Reflection",
    },
    {
      worldX: LANDMARKS.sanctuaryAltar.world.worldX,
      worldZ: LANDMARKS.sanctuaryAltar.world.worldZ,
      radius: 9.0,
      weight: 0.85,
      label: "Sovereign Rose Altar",
    },
  ];

  for (const ev of MAZE_EVENTS) {
    if (
      ev.name.includes("Crack") ||
      ev.name.includes("Scissor") ||
      ev.name.includes("Lisette")
    ) {
      const isCrack = ev.name.includes("Crack");
      const isScissor = ev.name.includes("Scissor");
      pts.push({
        worldX: ev.worldX,
        worldZ: ev.worldZ,
        radius: isCrack ? 7.5 : isScissor ? 8.0 : 6.5,
        weight: isCrack ? 1.0 : isScissor ? 0.95 : 0.78,
        label: isCrack
          ? "Fractured Mirror Rift"
          : isScissor
            ? "Golden Scissor Relic"
            : "Mirror Apparition",
      });
    }
  }

  return pts;
})();

/**
 * Evaluates psychological horror intensity and heartbeat BPM at world coordinates `(wx, wz)`.
 */
export function computeHorrorProximity(
  wx: number,
  wz: number,
): HorrorProximityState {
  let maxTerror = 0.22; // Baseline eerie tension in Horror Mode
  let nearestDist = Infinity;
  let nearestName: string | null = null;

  for (let i = 0; i < HORROR_ANOMALY_POINTS.length; i++) {
    const p = HORROR_ANOMALY_POINTS[i];
    const d = Math.hypot(wx - p.worldX, wz - p.worldZ);
    if (d < nearestDist) {
      nearestDist = d;
      if (d <= p.radius) {
        nearestName = p.label;
      }
    }
    if (d < p.radius) {
      const falloff = 1.0 - d / p.radius;
      const localTerror = 0.22 + falloff * falloff * 0.78 * p.weight;
      if (localTerror > maxTerror) {
        maxTerror = localTerror;
      }
    }
  }

  const terrorLevel = Math.min(1.0, Math.max(0.2, maxTerror));
  const heartbeatBpm = Math.round(58 + terrorLevel * 76);

  return {
    terrorLevel,
    nearestAnomalyDist: nearestDist,
    nearestAnomalyName: nearestName,
    heartbeatBpm,
  };
}

/**
 * The 12 Lisette voice lines played randomly whenever a Lisette apparition emerges.
 */
export const LISETTE_VOICE_URLS: readonly string[] = [
  "/assets/aistudio/VA_Lisette_Laughing_5_RM_6d752176.mp3",
  "/assets/aistudio/VA_Lisette_Laughing_6_RM_65cae7d1.mp3",
  "/assets/aistudio/VA_Lisette_Pained_2_RM_93489868.mp3",
  "/assets/aistudio/VA_Lisette_Pained_3_RM_b3a2cc94.mp3",
  "/assets/aistudio/VA_Lisette_Screams_1_RM_91a8e824.mp3",
  "/assets/aistudio/VA_Lisette_Screams_2_RM_bd7efbc7.mp3",
  "/assets/aistudio/VA_Lisette_Screams_3_RM_e609fa81.mp3",
  "/assets/aistudio/VA_Lisette_Screams_4_RM_12c23d4a.mp3",
  "/assets/aistudio/VA_Lisette_Wonder_laugh_1_RM_6aefe10b.mp3",
  "/assets/aistudio/VA_Lisette_Wonder_laugh_2_RM_bdab63e9.mp3",
  "/assets/aistudio/VA_Lisette_Wonder_laugh_6_RM_3ba50dc5.mp3",
  "/assets/aistudio/VA_Lisette_Wonder_laugh_7_RM_55ea410c.mp3",
];

/**
 * Realistic glass/mirror shatter sound effect played on mirror breaks & contact shatters.
 */
export const MIRROR_BREAK_SFX_URL = "/assets/aistudio/SE_Break_RM_cdde1c48.mp3";

/** Player marble corridor footstep SFX */
export const PLAYER_FOOTSTEP_SFX_URL = "/assets/aistudio/_______59ea53bd.mp3";

/** Chasing Lisette rapid heel footstep SFX */
export const LISETTE_FOOTSTEP_SFX_URL = "/assets/aistudio/______f76ff3e9.mp3";

/** Proximity-accelerated lub-dub heartbeat SFX */
export const HEARTBEAT_SFX_URL = "/assets/aistudio/____ca7d229f.mp3";

/** High-impact hit/slash shock SFX when Lisette collides with the player */
export const CONTACT_SHOCK_SFX_URL = "/assets/aistudio/_____b63a1c9e.mp3";

export const HORROR_SFX_URLS: readonly string[] = [
  MIRROR_BREAK_SFX_URL,
  PLAYER_FOOTSTEP_SFX_URL,
  LISETTE_FOOTSTEP_SFX_URL,
  HEARTBEAT_SFX_URL,
  CONTACT_SHOCK_SFX_URL,
];

/**
 * Picks a random Lisette voice clip URL, avoiding immediate back-to-back repeats.
 */
export function pickRandomLisetteVoiceUrl(
  lastUrl?: string | null,
  rng: () => number = Math.random,
): string {
  const candidates =
    lastUrl && LISETTE_VOICE_URLS.length > 1
      ? LISETTE_VOICE_URLS.filter((url) => url !== lastUrl)
      : LISETTE_VOICE_URLS;
  const idx = Math.min(
    candidates.length - 1,
    Math.max(0, Math.floor(rng() * candidates.length)),
  );
  return candidates[idx];
}

export interface LisetteVoiceTelemetry {
  lastVoiceUrl: string | null;
  playCount: number;
  isPlaying: boolean;
}

/**
 * Real-time Procedural Web Audio Synthesizer & Voice Player for Psychological Mirror Horror.
 */
export class HorrorSoundEngine {
  private ctx: AudioContext | null = null;
  private outputLimiter: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private voiceBus: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private isActive = false;
  private isMuted = false;
  private currentTerror = 0.25;
  private nextHeartbeatTime = 0;

  private voiceBufferCache = new Map<string, AudioBuffer>();
  private voiceDecodePromises = new Map<string, Promise<AudioBuffer | null>>();
  private hasStartedVoicePreload = false;
  private activeVoiceEntries = new Set<{ src: AudioBufferSourceNode; gain: GainNode }>();
  private activeSfxEntries = new Set<{ src: AudioBufferSourceNode; gain: GainNode }>();
  private isVoicePlaying = false;
  private lastVoiceUrl: string | null = null;
  private voicePlayCount = 0;
  private voicePlaybackToken = 0;
  private activeMirrorBreakSource: AudioBufferSourceNode | null = null;
  private activeMirrorBreakGain: GainNode | null = null;
  private mirrorBreakToken = 0;
  private lastMirrorBreakAtMs = 0;
  private mirrorBreakPlayCount = 0;
  private playerFootstepPlayCount = 0;
  private lisetteFootstepPlayCount = 0;
  private heartbeatPlayCount = 0;
  private contactShockPlayCount = 0;
  private lastPlayerFootstepAtMs = 0;
  private lastApparitionFootstepAtMs = 0;

  private syncVoiceDebugState(): void {
    if (typeof window !== "undefined") {
      (window as unknown as Record<string, unknown>).__LISETTE_VOICE_STATE__ =
        this.getVoiceTelemetry();
      (window as unknown as Record<string, unknown>).__MIRROR_BREAK_SFX_COUNT__ =
        this.mirrorBreakPlayCount;
      (window as unknown as Record<string, unknown>).__HORROR_SFX_COUNTS__ =
        this.getSfxPlayCounts();
    }
  }

  public getVoiceTelemetry(): LisetteVoiceTelemetry {
    return {
      lastVoiceUrl: this.lastVoiceUrl,
      playCount: this.voicePlayCount,
      isPlaying: this.isVoicePlaying,
    };
  }

  public getMirrorBreakCount(): number {
    return this.mirrorBreakPlayCount;
  }

  public getSfxPlayCounts() {
    return {
      mirrorBreak: this.mirrorBreakPlayCount,
      playerFootstep: this.playerFootstepPlayCount,
      lisetteFootstep: this.lisetteFootstepPlayCount,
      heartbeat: this.heartbeatPlayCount,
      contactShock: this.contactShockPlayCount,
    };
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.outputLimiter = this.ctx.createDynamicsCompressor();
      this.outputLimiter.threshold.value = -6;
      this.outputLimiter.knee.value = 8;
      this.outputLimiter.ratio.value = 6;
      this.outputLimiter.attack.value = 0.004;
      this.outputLimiter.release.value = 0.14;
      this.outputLimiter.connect(this.ctx.destination);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.isMuted ? 0 : 0.75;
      this.masterGain.connect(this.outputLimiter);

      this.voiceBus = this.ctx.createGain();
      this.voiceBus.gain.value = this.isMuted ? 0 : 1.15;
      this.voiceBus.connect(this.outputLimiter);

      // Create 2-second white/pink noise buffer for footsteps, whispers, and glass cracks
      const sr = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, sr * 2, sr);
      const data = buf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.18) * 0.35;
      }
      this.noiseBuffer = buf;

      // Setup continuous abyssal sub-bass drone
      this.droneFilter = this.ctx.createBiquadFilter();
      this.droneFilter.type = "lowpass";
      this.droneFilter.frequency.value = 95;
      this.droneFilter.Q.value = 3.2;

      this.droneGain = this.ctx.createGain();
      this.droneGain.gain.value = 0.0001;

      this.droneOsc1 = this.ctx.createOscillator();
      this.droneOsc1.type = "sawtooth";
      this.droneOsc1.frequency.value = 46.25; // Deep F#1 abyssal drone

      this.droneOsc2 = this.ctx.createOscillator();
      this.droneOsc2.type = "triangle";
      this.droneOsc2.frequency.value = 69.3; // Eerie tritone/fifth overtone

      this.droneOsc1.connect(this.droneFilter);
      this.droneOsc2.connect(this.droneFilter);
      this.droneFilter.connect(this.droneGain);
      this.droneGain.connect(this.masterGain);

      this.droneOsc1.start();
      this.droneOsc2.start();
    }

    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public stopAllSfx(fadeSec = 0.03): void {
    this.stopLisetteVoice(fadeSec);
    this.stopMirrorBreakSfx(fadeSec);
    const entries = Array.from(this.activeSfxEntries);
    this.activeSfxEntries.clear();
    for (const entry of entries) {
      if (this.ctx) {
        try {
          const now = this.ctx.currentTime;
          entry.gain.gain.cancelScheduledValues(now);
          entry.gain.gain.setValueAtTime(Math.max(0.0001, entry.gain.gain.value), now);
          entry.gain.gain.exponentialRampToValueAtTime(0.0001, now + fadeSec);
          entry.src.stop(now + fadeSec + 0.015);
        } catch {
          try {
            entry.src.stop();
          } catch {
            // Ignore already stopped source
          }
        }
      }
    }
  }

  public setEnabled(enabled: boolean): void {
    this.isActive = enabled;
    if (!enabled) {
      this.stopAllSfx(0.03);
      if (this.ctx && this.droneGain) {
        const now = this.ctx.currentTime;
        this.droneGain.gain.cancelScheduledValues(now);
        this.droneGain.gain.setTargetAtTime(0.0001, now, 0.03);
      }
      if (this.ctx && this.masterGain) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.0001, now, 0.03);
      }
      this.syncVoiceDebugState();
      return;
    }

    const ctx = this.ensureContext();
    this.syncVoiceDebugState();
    if (!ctx || !this.droneGain) return;
    const now = ctx.currentTime;
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.isMuted ? 0.0 : 0.75, now, 0.06);
    }
    this.droneGain.gain.setTargetAtTime(0.18, now, 0.4);
    this.nextHeartbeatTime = now + 0.25;
    this.preloadLisetteVoices();
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (muted) {
      this.stopLisetteVoice(0.05);
      this.stopMirrorBreakSfx(0.02);
    }
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0.0 : 0.75,
        this.ctx.currentTime,
        0.08,
      );
    }
    if (this.ctx && this.voiceBus) {
      this.voiceBus.gain.setTargetAtTime(
        muted ? 0.0 : 1.15,
        this.ctx.currentTime,
        0.08,
      );
    }
  }

  /**
   * Updates continuous drone modulation and schedules dynamic lub-dub heartbeats.
   */
  public update(elapsedSec: number, terrorLevel: number): void {
    if (!this.isActive || this.isMuted) return;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;

    this.currentTerror = terrorLevel;
    const now = ctx.currentTime;

    // Modulate abyssal drone filter cutoff and subtle pitch drift
    if (this.droneFilter && this.droneGain && this.droneOsc2) {
      const targetCutoff =
        82 + terrorLevel * 115 + Math.sin(elapsedSec * 1.3) * 14;
      this.droneFilter.frequency.setTargetAtTime(targetCutoff, now, 0.1);
      this.droneGain.gain.setTargetAtTime(
        0.14 + terrorLevel * 0.16,
        now,
        0.15,
      );
      this.droneOsc2.frequency.setTargetAtTime(
        69.3 + Math.sin(elapsedSec * 0.45) * 1.8 * terrorLevel,
        now,
        0.1,
      );
    }

    // Schedule lub-dub heartbeat pulses
    if (now >= this.nextHeartbeatTime) {
      const bpm = 58 + terrorLevel * 76;
      const beatInterval = 60 / bpm;
      this.scheduleHeartbeatPulse(now, 0.24 + terrorLevel * 0.38);
      this.nextHeartbeatTime = now + beatInterval;
    }
  }

  private scheduleHeartbeatPulse(startTime: number, volume: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain) return;

    this.heartbeatPlayCount++;
    this.syncVoiceDebugState();

    const rate = 0.94 + Math.min(0.28, this.currentTerror * 0.26);
    if (
      this.playCachedSfxSample(
        HEARTBEAT_SFX_URL,
        0.52 + volume * 0.85,
        rate,
        false,
        startTime,
      )
    ) {
      return;
    }

    // Dual-thud "Lub-Dub" synthesized fallback while MP3 decodes
    const pulses: [number, number, number, number][] = [
      [0.0, 58, 28, volume],
      [0.19, 48, 24, volume * 0.72],
    ];

    for (const [offset, startFreq, endFreq, amp] of pulses) {
      const t0 = startTime + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(startFreq, t0);
      osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + 0.14);

      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(amp, t0 + 0.022);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.17);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.18);
    }
  }

  /**
   * Plays realistic player footsteps in the marble corridor (with synthesized fallback while decoding).
   */
  public triggerFootstep(isSprinting = false): void {
    if (!this.isActive || this.isMuted) return;

    const nowWallMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    const minGapMs = isSprinting ? 210 : 285;
    if (nowWallMs - this.lastPlayerFootstepAtMs < minGapMs) return;
    this.lastPlayerFootstepAtMs = nowWallMs;

    this.playerFootstepPlayCount++;
    this.syncVoiceDebugState();

    const stepGain = isSprinting ? 0.62 : 0.44;
    const stepRate = (isSprinting ? 1.12 : 0.98) + (Math.random() - 0.5) * 0.08;
    if (this.playCachedSfxSample(PLAYER_FOOTSTEP_SFX_URL, stepGain, stepRate, false)) {
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const baseAmp = isSprinting ? 0.22 : 0.14;

    // Synthesized fallback while MP3 finishes its initial fetch/decode
    const taps: [number, number][] = [
      [0.0, baseAmp],
      [0.165, baseAmp * 0.36],
    ];

    for (const [delaySec, tapAmp] of taps) {
      const t0 = now + delaySec;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(
        380 + (Math.random() - 0.5) * 90,
        t0,
      );
      filter.Q.value = 3.8;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(tapAmp, t0 + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.075);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(t0, Math.random() * 0.8, 0.09);
    }
  }

  private playCachedSfxSample(
    url: string,
    gainLevel: number,
    playbackRate = 1.0,
    playWhenDecoded = false,
    scheduleAtTime?: number,
  ): boolean {
    if (!this.isActive || this.isMuted) return false;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return true;

    const startBuffer = (buffer: AudioBuffer | null) => {
      if (!buffer || !this.isActive || this.isMuted || !this.ctx || !this.masterGain) {
        return;
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = playbackRate;

      const gain = this.ctx.createGain();
      gain.gain.value = Math.max(0.04, Math.min(1.3, gainLevel));

      src.connect(gain);
      gain.connect(this.masterGain);
      const entry = { src, gain };
      this.activeSfxEntries.add(entry);
      src.onended = () => {
        this.activeSfxEntries.delete(entry);
      };
      if (typeof scheduleAtTime === "number" && scheduleAtTime > this.ctx.currentTime) {
        src.start(scheduleAtTime);
      } else {
        src.start();
      }
    };

    const cached = this.voiceBufferCache.get(url);
    if (cached) {
      startBuffer(cached);
      return true;
    }

    void this.loadVoiceBuffer(url).then((decoded) => {
      if (decoded && playWhenDecoded) {
        startBuffer(decoded);
      }
    });
    return false;
  }

  public stopMirrorBreakSfx(fadeSec = 0.03): void {
    this.mirrorBreakToken++;
    const src = this.activeMirrorBreakSource;
    const gain = this.activeMirrorBreakGain;
    this.activeMirrorBreakSource = null;
    this.activeMirrorBreakGain = null;

    if (src && this.ctx && gain) {
      try {
        const now = this.ctx.currentTime;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + fadeSec);
        src.stop(now + fadeSec + 0.015);
      } catch {
        try {
          src.stop();
        } catch {
          // Ignore already stopped source
        }
      }
    }
  }

  private playMirrorBreakSample(
    gainLevel: number,
    playbackRate = 1.0,
    minCooldownMs = 0,
  ): boolean {
    if (!this.isActive || this.isMuted) return false;

    const nowWallMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (
      this.ctx &&
      minCooldownMs > 0 &&
      nowWallMs - this.lastMirrorBreakAtMs < minCooldownMs
    ) {
      return true;
    }

    this.lastMirrorBreakAtMs = nowWallMs;
    this.mirrorBreakPlayCount++;
    this.syncVoiceDebugState();

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return true;

    // Fade out any still-playing glass break tail so multiple mirror breaks never stack into cacophony
    this.stopMirrorBreakSfx(0.025);
    const token = ++this.mirrorBreakToken;

    const startBuffer = (buffer: AudioBuffer | null) => {
      if (
        !buffer ||
        token !== this.mirrorBreakToken ||
        !this.isActive ||
        this.isMuted ||
        !this.ctx ||
        !this.masterGain
      ) {
        return;
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = playbackRate;

      const gain = this.ctx.createGain();
      gain.gain.value = Math.max(0.05, Math.min(1.15, gainLevel));

      src.connect(gain);
      gain.connect(this.masterGain);
      this.activeMirrorBreakSource = src;
      this.activeMirrorBreakGain = gain;
      src.onended = () => {
        if (this.activeMirrorBreakSource === src) {
          this.activeMirrorBreakSource = null;
          this.activeMirrorBreakGain = null;
        }
      };
      src.start();
    };

    const cached = this.voiceBufferCache.get(MIRROR_BREAK_SFX_URL);
    if (cached) {
      startBuffer(cached);
      return true;
    }

    void this.loadVoiceBuffer(MIRROR_BREAK_SFX_URL).then((decoded) => {
      if (decoded && token === this.mirrorBreakToken) {
        startBuffer(decoded);
      }
    });
    return false;
  }

  /**
   * Plays the real mirror shatter sound effect (or synthesized glass fracture fallback while decoding).
   */
  public triggerMirrorCrackSfx(intensity = 0.4): void {
    if (!this.isActive || this.isMuted) return;

    const sampleGain = Math.min(0.9, 0.28 + intensity * 0.56);
    const rate = 0.96 + Math.random() * 0.08;
    if (this.playMirrorBreakSample(sampleGain, rate, 1200)) {
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    const now = ctx.currentTime;

    // Synthesized fallback while MP3 finishes its initial fetch/decode
    const snapOffsets = [0.0, 0.065, 0.14];
    for (let i = 0; i < snapOffsets.length; i++) {
      const t0 = now + snapOffsets[i];
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.setValueAtTime(1850 + i * 620, t0);

      const gain = ctx.createGain();
      const amp = intensity * (i === 0 ? 0.28 : 0.16);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(amp, t0 + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.06);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(t0, Math.random() * 0.5, 0.07);
    }

    const osc = ctx.createOscillator();
    const ringGain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(690, now + 0.55);

    ringGain.gain.setValueAtTime(0.0001, now);
    ringGain.gain.linearRampToValueAtTime(intensity * 0.09, now + 0.02);
    ringGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);

    osc.connect(ringGain);
    ringGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  /**
   * Plays the physical mirror shatter SFX + low breach impact thud
   * when a Lisette clone breaks through a corridor mirror.
   */
  public triggerMirrorEmergeSfx(distanceMeters = 6.0): void {
    if (!this.isActive || this.isMuted) return;

    const atten = Math.max(0.35, Math.min(1.0, 1.0 / (1.0 + distanceMeters * 0.08)));
    this.playMirrorBreakSample(0.88 * atten, 0.98 + Math.random() * 0.06, 250);

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // Low physical breakthrough thud complementing the crisp glass shatter
    const thumpOsc = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thumpOsc.type = "sine";
    thumpOsc.frequency.setValueAtTime(82, now + 0.04);
    thumpOsc.frequency.exponentialRampToValueAtTime(28, now + 0.28);

    thumpGain.gain.setValueAtTime(0.0001, now + 0.04);
    thumpGain.gain.linearRampToValueAtTime(0.36 * atten, now + 0.06);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.31);

    thumpOsc.connect(thumpGain);
    thumpGain.connect(this.masterGain);
    thumpOsc.start(now + 0.04);
    thumpOsc.stop(now + 0.32);
  }

  /**
   * Plays rapid pursuing footsteps from a chasing Lisette apparition,
   * attenuated by distance to the player (with synthesized fallback while decoding).
   */
  public triggerApparitionFootstep(distanceMeters: number): void {
    if (!this.isActive || this.isMuted) return;

    const atten = Math.max(0.08, Math.min(1.0, 1.0 / (1.0 + distanceMeters * 0.16)));
    if (atten < 0.09) return;

    const nowWallMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (nowWallMs - this.lastApparitionFootstepAtMs < 155) return;
    this.lastApparitionFootstepAtMs = nowWallMs;

    this.lisetteFootstepPlayCount++;
    this.syncVoiceDebugState();

    const rate = 0.95 + Math.random() * 0.14;
    if (this.playCachedSfxSample(LISETTE_FOOTSTEP_SFX_URL, 0.72 * atten, rate, false)) {
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(640 + (Math.random() - 0.5) * 110, now);
    filter.Q.value = 4.5;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.24 * atten, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.068);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 0.9, 0.075);
  }

  /**
   * Plays high-impact mirror shatter + slash/impact shock + shock thump when a chasing Lisette touches the player.
   */
  public triggerContactVanishShockSfx(): void {
    if (!this.isActive || this.isMuted) return;

    this.contactShockPlayCount++;
    this.playMirrorBreakSample(1.05, 1.05);
    this.playCachedSfxSample(CONTACT_SHOCK_SFX_URL, 1.1, 1.0, true);

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // Sub-bass cardiac shock thump
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = "sine";
    subOsc.frequency.setValueAtTime(92, now);
    subOsc.frequency.exponentialRampToValueAtTime(26, now + 0.34);

    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.42, now + 0.015);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);

    subOsc.connect(subGain);
    subGain.connect(this.masterGain);
    subOsc.start(now);
    subOsc.stop(now + 0.38);
  }

  private loadVoiceBuffer(url: string): Promise<AudioBuffer | null> {
    const cached = this.voiceBufferCache.get(url);
    if (cached) return Promise.resolve(cached);

    const existingPromise = this.voiceDecodePromises.get(url);
    if (existingPromise) return existingPromise;

    const ctx = this.ensureContext();
    if (!ctx || typeof fetch === "undefined") {
      return Promise.resolve(null);
    }

    const promise = fetch(resolveRuntimeAssetUrl(url))
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((arr) => ctx.decodeAudioData(arr))
      .then((decoded) => {
        this.voiceBufferCache.set(url, decoded);
        return decoded;
      })
      .catch(() => {
        this.voiceDecodePromises.delete(url);
        return null;
      });

    this.voiceDecodePromises.set(url, promise);
    return promise;
  }

  private preloadLisetteVoices(): void {
    if (this.hasStartedVoicePreload) return;
    this.hasStartedVoicePreload = true;
    for (let i = 0; i < HORROR_SFX_URLS.length; i++) {
      void this.loadVoiceBuffer(HORROR_SFX_URLS[i]);
    }
    for (let i = 0; i < LISETTE_VOICE_URLS.length; i++) {
      void this.loadVoiceBuffer(LISETTE_VOICE_URLS[i]);
    }
  }

  public stopLisetteVoice(fadeSec = 0.08): void {
    this.voicePlaybackToken++;
    this.isVoicePlaying = false;

    const entries = Array.from(this.activeVoiceEntries);
    this.activeVoiceEntries.clear();

    for (const entry of entries) {
      if (this.ctx) {
        try {
          const now = this.ctx.currentTime;
          entry.gain.gain.cancelScheduledValues(now);
          entry.gain.gain.setValueAtTime(Math.max(0.0001, entry.gain.gain.value), now);
          entry.gain.gain.exponentialRampToValueAtTime(0.0001, now + fadeSec);
          entry.src.stop(now + fadeSec + 0.02);
        } catch {
          try {
            entry.src.stop();
          } catch {
            // Ignore already stopped source
          }
        }
      }
    }
    this.syncVoiceDebugState();
  }

  /**
   * Plays a random Lisette voice line every time a Lisette apparition is summoned from a mirror.
   * Each newly summoned clone gets its own voice line; `forceInterrupt` clears prior voices on manual summon.
   */
  public triggerLisetteVoiceSfx(
    distanceMeters = 6.0,
    forceInterrupt = false,
  ): string | null {
    if (!this.isActive || this.isMuted) return null;

    if (forceInterrupt && this.activeVoiceEntries.size > 0) {
      this.stopLisetteVoice(0.06);
    }

    const url = pickRandomLisetteVoiceUrl(this.lastVoiceUrl);
    this.lastVoiceUrl = url;
    this.voicePlayCount++;
    this.isVoicePlaying = true;
    const minTokenForCancel = this.voicePlaybackToken;
    this.syncVoiceDebugState();

    const ctx = this.ensureContext();
    if (!ctx || !this.voiceBus) {
      this.isVoicePlaying = false;
      this.syncVoiceDebugState();
      return url;
    }

    const playDecoded = (buffer: AudioBuffer | null) => {
      if (
        !buffer ||
        this.voicePlaybackToken > minTokenForCancel ||
        !this.isActive ||
        this.isMuted ||
        !this.ctx ||
        !this.voiceBus
      ) {
        if (this.activeVoiceEntries.size === 0) {
          this.isVoicePlaying = false;
          this.syncVoiceDebugState();
        }
        return;
      }

      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }

      const atten = Math.max(
        0.75,
        Math.min(1.0, 1.0 / (1.0 + distanceMeters * 0.025)),
      );
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;

      const gain = this.ctx.createGain();
      gain.gain.value = 1.42 * atten;

      src.connect(gain);
      gain.connect(this.voiceBus);

      const entry = { src, gain };
      this.activeVoiceEntries.add(entry);
      this.isVoicePlaying = true;
      this.syncVoiceDebugState();

      src.onended = () => {
        this.activeVoiceEntries.delete(entry);
        this.isVoicePlaying = this.activeVoiceEntries.size > 0;
        this.syncVoiceDebugState();
      };

      src.start();
    };

    const cached = this.voiceBufferCache.get(url);
    if (cached) {
      playDecoded(cached);
    } else {
      void this.loadVoiceBuffer(url).then(playDecoded);
    }

    return url;
  }

  public dispose(): void {
    this.stopLisetteVoice(0.02);
    this.stopMirrorBreakSfx(0.02);
    try {
      this.droneOsc1?.stop();
      this.droneOsc2?.stop();
      this.ctx?.close();
    } catch {
      // Ignore already-closed audio context errors
    }
    this.ctx = null;
    this.voiceBufferCache.clear();
    this.voiceDecodePromises.clear();
  }
}
