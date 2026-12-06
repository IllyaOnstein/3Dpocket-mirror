/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Ergonomic UI Layout for the 3D Dream Mirror Labyrinth:
 * - Strict 3-zone Top Bar Contract (Brand wordmark | Single-line camera links including First-Person Walk | Compare Reference CTA)
 * - First-Person Labyrinth Explorer HUD (Interactive 79x80 Mini-Map, 5 Spawn Landmarks, and On-Screen Walk/Look Pad)
 * - Collapsible Bottom Control Dock (solid rgba surface with zero backdrop-filter over WebGL)
 */

import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Compass,
  Download,
  Sparkles,
  Sun,
  Layers,
  Footprints,
  MapPin,
  RotateCcw,
  RotateCw,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Skull,
  Volume2,
  VolumeX,
  Activity,
  Music,
  Play,
  Pause,
  SlidersHorizontal,
  Eye,
  EyeOff,
  Languages,
} from "lucide-react";
import { bgmManager, BgmState } from "../maze/bgmManager";
import { resolveRuntimeAssetUrl } from "../utils/assetUrl";
import {
  ANIM_MODE_LABELS,
  ATMOSPHERE_LABELS,
  CLAY_FINISH_LABELS,
  DEFAULT_UI_LANGUAGE,
  MIRROR_PRESET_LABELS,
  PRESET_LABELS,
  SPAWN_LABELS,
  UI_TEXT,
  UiLanguage,
  WHITEBOX_VIEW_LABELS,
  t,
  translateWaveDirectionLabel,
} from "../i18n/translations";
import {
  CAMERA_PRESETS,
  MAP_WIDTH,
  MAP_HEIGHT,
  WALKABLE_TILES,
  CORRIDOR_WALL_MIRRORS,
} from "../maze/labyrinthData";
import {
  FIRST_PERSON_SPAWNS,
  FirstPersonSpawnPoint,
  MirrorReflectionTuningParams,
  DEFAULT_MIRROR_REFLECTION_TUNING,
  MIRROR_REFLECTION_PRESETS,
} from "../maze/firstPersonController";
import { AtmospherePresetId } from "../maze/lightingRig";
import { HorrorProximityState } from "../maze/horrorAudioEngine";
import {
  ExplorerPose,
  VirtualMoveCommand,
} from "./MirrorLabyrinthCanvas";
import {
  CHARACTER_ANIMATION_MODES,
  CharacterAnimationMode,
  CharacterModelId,
  ClayFinishMode,
  TurnaroundViewId,
} from "../maze/characterWhitebox";
import {
  BowPlacementConfig,
  DEFAULT_GOLDIA_BOW_PLACEMENT,
} from "../maze/goldiaBowAccessory";
import { GoldiaBowTunerPanel } from "./GoldiaBowTunerPanel";

interface ControlDockProps {
  characterModelId?: CharacterModelId;
  onSelectCharacterModelId?: (id: CharacterModelId) => void;
  characterVrmStatus?: { loading: boolean; characterId: CharacterModelId };
  activePresetId: string;
  onSelectPreset: (id: string) => void;
  atmosphere: AtmospherePresetId;
  onSelectAtmosphere: (atm: AtmospherePresetId) => void;
  isHorrorMode: boolean;
  onToggleHorrorMode: () => void;
  isHorrorMuted: boolean;
  onToggleHorrorMuted: () => void;
  horrorProximity: HorrorProximityState;
  qualityTier: "780m" | "high" | "offline";
  onSelectQuality: (tier: "780m" | "high" | "offline") => void;
  showForegroundFrame: boolean;
  onToggleForegroundFrame: () => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onOpenReferenceModal: () => void;
  onCaptureOfflineRender: () => void;
  isRenderingOffline: boolean;
  explorerPosition: [number, number];
  explorerPoseRef: React.MutableRefObject<ExplorerPose>;
  poseListenerRef: React.MutableRefObject<((pose: ExplorerPose) => void) | null>;
  virtualMoveCommand: VirtualMoveCommand;
  onVirtualMoveChange: (cmd: VirtualMoveCommand) => void;
  onTeleportFirstPerson: (
    worldX: number,
    worldZ: number,
    yaw?: number,
    pitch?: number,
  ) => void;
  brightness: number;
  onBrightnessChange: (b: number) => void;
  whiteboxView: TurnaroundViewId;
  onSelectWhiteboxView: (view: TurnaroundViewId) => void;
  clayFinish: ClayFinishMode;
  onSelectClayFinish: (finish: ClayFinishMode) => void;
  showWireframeOverlay: boolean;
  onToggleWireframeOverlay: () => void;
  showFrontBangs: boolean;
  onToggleFrontBangs: () => void;
  turntableAngleDeg: number;
  onTurntableAngleChange: (deg: number) => void;
  autoRotateTurntable: boolean;
  onToggleAutoRotateTurntable: () => void;
  showReferenceSheetOverlay: boolean;
  onToggleReferenceSheetOverlay: () => void;
  characterAnimMode: CharacterAnimationMode;
  onSelectCharacterAnimMode: (mode: CharacterAnimationMode) => void;
  characterAnimSpeed: number;
  onCharacterAnimSpeedChange: (speed: number) => void;
  showSkeletonOverlay: boolean;
  onToggleSkeletonOverlay: () => void;
  onSummonChaseWave?: () => void;
  mirrorTuning?: MirrorReflectionTuningParams;
  onMirrorTuningChange?: (next: MirrorReflectionTuningParams) => void;
  bowPlacement?: BowPlacementConfig;
  onBowPlacementChange?: (next: BowPlacementConfig) => void;
  onResetBowPlacement?: () => void;
  uiLang?: UiLanguage;
  onToggleUiLang?: () => void;
  isGuiVisible?: boolean;
  onToggleGuiVisible?: () => void;
}

export const ControlDock: React.FC<ControlDockProps> = ({
  characterModelId = "goldia",
  onSelectCharacterModelId,
  characterVrmStatus,
  activePresetId,
  onSelectPreset,
  atmosphere,
  onSelectAtmosphere,
  isHorrorMode,
  onToggleHorrorMode,
  isHorrorMuted,
  onToggleHorrorMuted,
  horrorProximity,
  qualityTier,
  onSelectQuality,
  showForegroundFrame,
  onToggleForegroundFrame,
  isCollapsed,
  onToggleCollapse,
  onOpenReferenceModal,
  onCaptureOfflineRender,
  isRenderingOffline,
  explorerPosition,
  explorerPoseRef,
  poseListenerRef,
  virtualMoveCommand,
  onVirtualMoveChange,
  onTeleportFirstPerson,
  brightness,
  onBrightnessChange,
  whiteboxView,
  onSelectWhiteboxView,
  clayFinish,
  onSelectClayFinish,
  showWireframeOverlay,
  onToggleWireframeOverlay,
  showFrontBangs,
  onToggleFrontBangs,
  turntableAngleDeg,
  onTurntableAngleChange,
  autoRotateTurntable,
  onToggleAutoRotateTurntable,
  showReferenceSheetOverlay,
  onToggleReferenceSheetOverlay,
  characterAnimMode,
  onSelectCharacterAnimMode,
  characterAnimSpeed,
  onCharacterAnimSpeedChange,
  showSkeletonOverlay,
  onToggleSkeletonOverlay,
  onSummonChaseWave,
  mirrorTuning = DEFAULT_MIRROR_REFLECTION_TUNING,
  onMirrorTuningChange,
  bowPlacement = DEFAULT_GOLDIA_BOW_PLACEMENT,
  onBowPlacementChange,
  onResetBowPlacement,
  uiLang = DEFAULT_UI_LANGUAGE,
  onToggleUiLang,
  isGuiVisible = false,
  onToggleGuiVisible,
}) => {
  const activePreset =
    CAMERA_PRESETS.find((p) => p.id === activePresetId) ?? CAMERA_PRESETS[0];
  const isFirstPerson = activePresetId === "firstperson";
  const isWhiteboxMode = activePresetId === "whitebox";
  const [showMirrorTuner, setShowMirrorTuner] = useState<boolean>(true);
  const [showBowTuner, setShowBowTuner] = useState<boolean>(true);

  const updateMirrorParam = <K extends keyof MirrorReflectionTuningParams>(
    key: K,
    val: MirrorReflectionTuningParams[K],
  ) => {
    onMirrorTuningChange?.({
      ...mirrorTuning,
      [key]: val,
    });
  };

  const isMirrorPresetActive = (p: Readonly<MirrorReflectionTuningParams>) =>
    Math.abs(mirrorTuning.distanceRatio - p.distanceRatio) < 0.005 &&
    Math.abs(mirrorTuning.depthOffset - p.depthOffset) < 0.005 &&
    Math.abs(mirrorTuning.verticalOffset - p.verticalOffset) < 0.005 &&
    Math.abs(mirrorTuning.characterScale - p.characterScale) < 0.005 &&
    Math.abs(mirrorTuning.eyeHeight - p.eyeHeight) < 0.005 &&
    Math.abs(mirrorTuning.lateralOffset - p.lateralOffset) < 0.005;

  const [refTab, setRefTab] = useState<
    "turnaround" | "tutorial34" | "tutorialSide" | "tutorialFront"
  >("turnaround");

  useEffect(() => {
    if (whiteboxView === "faceThreeQuarter") {
      setRefTab("tutorial34");
    } else if (whiteboxView === "faceSide") {
      setRefTab("tutorialSide");
    } else if (whiteboxView === "faceFront") {
      setRefTab("tutorialFront");
    } else if (
      whiteboxView === "front" ||
      whiteboxView === "side" ||
      whiteboxView === "back" ||
      whiteboxView === "perspective"
    ) {
      setRefTab("turnaround");
    }
  }, [whiteboxView]);

  const [bgmState, setBgmState] = useState<BgmState>(() =>
    bgmManager.getState(),
  );

  useEffect(() => {
    return bgmManager.subscribe(setBgmState);
  }, []);

  const minimapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapStaticRef = useRef<HTMLCanvasElement | null>(null);

  // Draw live 79x80 Labyrinth Mini-Map imperatively without React re-renders
  useEffect(() => {
    if (!isGuiVisible || !isFirstPerson) {
      poseListenerRef.current = null;
      return;
    }

    const drawMinimap = (pose: ExplorerPose) => {
      const canvas = minimapCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const W = canvas.width;
      const H = canvas.height;
      const scaleX = W / MAP_WIDTH;
      const scaleY = H / MAP_HEIGHT;

      // Cache static labyrinth geometry (1,568 tiles + 815 mirror walls + 5 spawns) once
      if (
        !minimapStaticRef.current ||
        minimapStaticRef.current.width !== W ||
        minimapStaticRef.current.height !== H
      ) {
        const offscreen = document.createElement("canvas");
        offscreen.width = W;
        offscreen.height = H;
        const sCtx = offscreen.getContext("2d");
        if (sCtx) {
          sCtx.fillStyle = "#080914";
          sCtx.fillRect(0, 0, W, H);

          // 1. Draw 1,568 walkable corridor tiles
          for (let i = 0; i < WALKABLE_TILES.length; i++) {
            const t = WALKABLE_TILES[i];
            sCtx.fillStyle = t.checkerParity === 0 ? "#4e5c8a" : "#252c4a";
            sCtx.fillRect(
              t.x * scaleX,
              t.y * scaleY,
              Math.ceil(scaleX),
              Math.ceil(scaleY),
            );
          }

          // 2. Draw gold mirror walls enclosing both sides of every road
          sCtx.fillStyle = "#ecc454";
          for (let i = 0; i < CORRIDOR_WALL_MIRRORS.length; i++) {
            const m = CORRIDOR_WALL_MIRRORS[i];
            sCtx.fillRect(
              m.gridX * scaleX - 0.8,
              m.gridY * scaleY - 0.8,
              1.6,
              1.6,
            );
          }

          // 3. Draw Spawn Landmarks
          for (const sp of FIRST_PERSON_SPAWNS) {
            sCtx.fillStyle = "#818cf8";
            sCtx.beginPath();
            sCtx.arc(
              sp.gridX * scaleX,
              sp.gridY * scaleY,
              2.5,
              0,
              Math.PI * 2,
            );
            sCtx.fill();
          }
        }
        minimapStaticRef.current = offscreen;
      }

      ctx.drawImage(minimapStaticRef.current, 0, 0);

      // 3b. Draw Active Lisette Apparition Clones & Mirror Portals in Horror Mode
      if (pose.activeClones && pose.activeClones.length > 0) {
        for (let i = 0; i < pose.activeClones.length; i++) {
          const c = pose.activeClones[i];
          const mx = (c.mirrorWorldX + 39) * scaleX;
          const my = (c.mirrorWorldZ + 39.5) * scaleY;
          const cx = (c.worldX + 39) * scaleX;
          const cy = (c.worldZ + 39.5) * scaleY;

          // Mirror portal fracture marker
          ctx.beginPath();
          ctx.arc(mx, my, 2.6, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(192, 132, 252, 0.85)";
          ctx.fill();

          // Trajectory line from mirror to Lisette
          ctx.beginPath();
          ctx.moveTo(mx, my);
          ctx.lineTo(cx, cy);
          ctx.strokeStyle = "rgba(244, 63, 94, 0.55)";
          ctx.lineWidth = 1.1;
          ctx.stroke();

          // Chasing Lisette crimson-rose marker
          ctx.beginPath();
          ctx.arc(cx, cy, c.phase === "emerging" ? 3.2 : 3.8, 0, Math.PI * 2);
          ctx.fillStyle = c.phase === "emerging" ? "#e879f9" : "#f43f5e";
          ctx.fill();
          ctx.lineWidth = 1.2;
          ctx.strokeStyle = "#ffffff";
          ctx.stroke();
        }
      }

      // 4. Draw Player Position & Viewing Cone (yaw = 0 points North / -Y on map)
      const px = (pose.worldX + 39) * scaleX;
      const py = (pose.worldZ + 39.5) * scaleY;
      const dirX = -Math.sin(pose.yaw);
      const dirY = -Math.cos(pose.yaw);
      const headingAngle = Math.atan2(dirY, dirX);

      // Golden FOV wedge
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.arc(px, py, 20, headingAngle - 0.52, headingAngle + 0.52);
      ctx.closePath();
      ctx.fillStyle = "rgba(250, 204, 21, 0.28)";
      ctx.fill();
      ctx.restore();

      // Player marker dot
      ctx.beginPath();
      ctx.arc(px, py, 4.0, 0, Math.PI * 2);
      ctx.fillStyle = "#fde047";
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#090a16";
      ctx.stroke();
    };

    drawMinimap(explorerPoseRef.current);
    poseListenerRef.current = drawMinimap;
    return () => {
      if (poseListenerRef.current === drawMinimap) {
        poseListenerRef.current = null;
      }
    };
  }, [isGuiVisible, isFirstPerson, explorerPoseRef, poseListenerRef]);

  const handleMinimapClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = minimapCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const normX = (e.clientX - rect.left) / rect.width;
    const normY = (e.clientY - rect.top) / rect.height;
    const gx = normX * MAP_WIDTH;
    const gy = normY * MAP_HEIGHT;
    const wx = gx - 39;
    const wz = gy - 39.5;
    onTeleportFirstPerson(wx, wz);
  };

  const [activeKeyCommands, setActiveKeyCommands] = useState<
    ReadonlySet<Exclude<VirtualMoveCommand, null>>
  >(() => new Set());

  useEffect(() => {
    if (!isFirstPerson) {
      setActiveKeyCommands(new Set());
      return;
    }

    const mapEventToCmds = (
      e: KeyboardEvent,
    ): Exclude<VirtualMoveCommand, null>[] => {
      const cmds: Exclude<VirtualMoveCommand, null>[] = [];
      const k = (e.key || "").toLowerCase();
      const kc = e.keyCode || e.which;
      if (
        e.code === "KeyW" ||
        e.code === "ArrowUp" ||
        k === "w" ||
        k === "ｗ" ||
        k === "arrowup" ||
        kc === 87 ||
        kc === 38
      ) {
        cmds.push("forward");
      }
      if (
        e.code === "KeyS" ||
        e.code === "ArrowDown" ||
        k === "s" ||
        k === "ｓ" ||
        k === "arrowdown" ||
        kc === 83 ||
        kc === 40
      ) {
        cmds.push("backward");
      }
      if (e.code === "KeyA" || k === "a" || k === "ａ" || kc === 65) {
        cmds.push("strafeLeft");
      }
      if (e.code === "KeyD" || k === "d" || k === "ｄ" || kc === 68) {
        cmds.push("strafeRight");
      }
      if (
        e.code === "KeyQ" ||
        e.code === "ArrowLeft" ||
        k === "q" ||
        k === "ｑ" ||
        k === "arrowleft" ||
        kc === 81 ||
        kc === 37
      ) {
        cmds.push("turnLeft");
      }
      if (
        e.code === "KeyE" ||
        e.code === "ArrowRight" ||
        k === "e" ||
        k === "ｅ" ||
        k === "arrowright" ||
        kc === 69 ||
        kc === 39
      ) {
        cmds.push("turnRight");
      }
      return cmds;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const cmds = mapEventToCmds(e);
      if (cmds.length === 0) return;
      setActiveKeyCommands((prev) => {
        let changed = false;
        const next = new Set(prev);
        for (const c of cmds) {
          if (!next.has(c)) {
            next.add(c);
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const cmds = mapEventToCmds(e);
      if (cmds.length === 0) return;
      setActiveKeyCommands((prev) => {
        let changed = false;
        const next = new Set(prev);
        for (const c of cmds) {
          if (next.delete(c)) changed = true;
        }
        return changed ? next : prev;
      });
    };

    const clearAll = () => {
      setActiveKeyCommands((prev) => (prev.size > 0 ? new Set() : prev));
      onVirtualMoveChange(null);
    };

    const onGlobalPointerUp = () => onVirtualMoveChange(null);

    window.addEventListener("keydown", onKeyDown, { capture: true });
    window.addEventListener("keyup", onKeyUp, { capture: true });
    window.addEventListener("blur", clearAll);
    window.addEventListener("pointerup", onGlobalPointerUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown, { capture: true });
      window.removeEventListener("keyup", onKeyUp, { capture: true });
      window.removeEventListener("blur", clearAll);
      window.removeEventListener("pointerup", onGlobalPointerUp);
    };
  }, [isFirstPerson, onVirtualMoveChange]);

  const handleSelectSpawn = (sp: FirstPersonSpawnPoint) => {
    if (activePresetId !== "firstperson") {
      onSelectPreset("firstperson");
    }
    onTeleportFirstPerson(sp.worldX, sp.worldZ, sp.yaw, sp.pitch);
  };

  const isCmdActive = (cmd: Exclude<VirtualMoveCommand, null>) =>
    virtualMoveCommand === cmd || activeKeyCommands.has(cmd);

  const bindMoveButton = (cmd: Exclude<VirtualMoveCommand, null>) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      onVirtualMoveChange(cmd);
    },
    onPointerUp: () => onVirtualMoveChange(null),
    onPointerLeave: () => {
      if (virtualMoveCommand === cmd) onVirtualMoveChange(null);
    },
    onPointerCancel: () => onVirtualMoveChange(null),
  });

  const presetTitle = (id: string, fallback: string) =>
    PRESET_LABELS[id] ? t(PRESET_LABELS[id].name, uiLang) : fallback;
  const presetNavTitle = (id: string, fallback: string) =>
    PRESET_LABELS[id] ? t(PRESET_LABELS[id].shortName, uiLang) : fallback;
  const presetSub = (id: string, fallback: string) =>
    PRESET_LABELS[id] ? t(PRESET_LABELS[id].subtitle, uiLang) : fallback;

  return (
    <>
      {/* Always-Visible Top-Right Controls: Start (Horror Mode) & Show/Hide GUI */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="fixed top-2 right-3 z-40 flex items-center gap-1.5"
      >
        <button
          type="button"
          data-testid="horror-mode-toggle"
          aria-pressed={isHorrorMode}
          onClick={(e) => {
            e.currentTarget.blur();
            bgmManager.unlockIfEnabled();
            onToggleHorrorMode();
          }}
          title={t(UI_TEXT.startButtonTitle, uiLang)}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg border shadow-lg transition-colors whitespace-nowrap shrink-0 ${
            isHorrorMode
              ? "bg-teal-500 text-slate-950 border-emerald-300 font-semibold shadow-[0_0_14px_rgba(45,212,191,0.55)]"
              : "bg-[#090a16]/90 border-teal-500/45 text-teal-200 hover:bg-[#14162e] hover:text-white hover:border-teal-400/80 font-medium"
          }`}
        >
          <Skull className="w-3.5 h-3.5 shrink-0" />
          <span>{t(UI_TEXT.startButton, uiLang)}</span>
        </button>

        <button
          type="button"
          data-testid="gui-visibility-toggle"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleGuiVisible?.();
          }}
          aria-pressed={isGuiVisible}
          aria-label={
            isGuiVisible
              ? t(UI_TEXT.hideGui, uiLang)
              : t(UI_TEXT.showGui, uiLang)
          }
          title={
            isGuiVisible
              ? t(UI_TEXT.hideGuiTitle, uiLang)
              : t(UI_TEXT.showGuiTitle, uiLang)
          }
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#090a16]/90 border border-amber-300/45 text-amber-200 hover:bg-[#14162e] hover:border-amber-300/80 hover:text-white shadow-lg transition-colors whitespace-nowrap shrink-0"
        >
          {isGuiVisible ? (
            <EyeOff className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          ) : (
            <Eye className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          )}
          <span>
            {isGuiVisible
              ? t(UI_TEXT.hideGui, uiLang)
              : t(UI_TEXT.showGui, uiLang)}
          </span>
        </button>
      </div>

      {isGuiVisible && (
        <>
      {/* Top Bar Contract: 3 zones + top-right persistent Start (H) & Hide GUI (G) slot */}
      <header
        onPointerDown={(e) => e.stopPropagation()}
        className="fixed top-0 left-0 right-0 z-20 flex flex-wrap md:flex-nowrap items-center justify-between gap-3 px-4 py-2 pr-[248px] bg-[#090a16]/90 border-b border-white/10"
      >
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onSelectPreset("panoramic");
          }}
          className="text-sm sm:text-base font-bold tracking-wider text-amber-200 whitespace-nowrap shrink-0 font-serif"
        >
          Speculum Noctis
        </a>

        {/* Zone 2: Clean single-line text navigation links (includes First-Person Walk) */}
        <nav
          aria-label={t(UI_TEXT.labyrinthVistasAria, uiLang)}
          className="hidden md:flex items-center gap-3 text-xs font-medium text-slate-300 min-w-0 overflow-x-auto"
        >
          {CAMERA_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelectPreset(preset.id)}
              className={`transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
                activePresetId === preset.id
                  ? "text-amber-300 border-amber-400"
                  : "text-slate-300 border-transparent hover:text-white"
              }`}
            >
              {presetNavTitle(preset.id, preset.name)}
            </button>
          ))}
        </nav>

        {/* Zone 3: Soundtrack Player, Compare Ref, Start (Horror Mode), Language Toggle */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Labyrinth BGM Player Widget */}
          <div
            data-bgm-track={bgmState.trackId}
            className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#14162e]/90 border border-amber-300/30 text-amber-100 shadow-sm"
          >
            <button
              type="button"
              onClick={() => bgmManager.togglePlay()}
              title={
                bgmState.isPlaying
                  ? t(UI_TEXT.pauseBgmTitle, uiLang)
                  : t(UI_TEXT.playBgmTitle, uiLang)
              }
              className="p-0.5 rounded hover:bg-white/10 text-amber-300 transition-colors"
              aria-label={
                bgmState.isPlaying
                  ? t(UI_TEXT.pauseBgmAria, uiLang)
                  : t(UI_TEXT.playBgmAria, uiLang)
              }
            >
              {bgmState.isPlaying ? (
                <Pause className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current" />
              )}
            </button>

            <div
              className="flex items-center gap-1 cursor-pointer"
              onClick={() => bgmManager.togglePlay()}
              title={bgmState.trackTooltip}
            >
              <Music
                className={`w-3.5 h-3.5 ${
                  bgmState.isPlaying ? "text-amber-300" : "text-slate-400"
                }`}
              />
              <span className="hidden 2xl:inline text-[11px] font-medium tracking-tight text-amber-200/90 whitespace-nowrap">
                {bgmState.trackTitle}
              </span>
            </div>

            {/* Static equalizer soundwave indicator */}
            {bgmState.isPlaying && (
              <div
                className="flex items-end gap-0.5 h-3 px-0.5"
                aria-hidden="true"
              >
                <span className="w-0.5 h-2 bg-amber-300" />
                <span className="w-0.5 h-3 bg-amber-300" />
                <span className="w-0.5 h-1.5 bg-amber-300" />
              </div>
            )}

            {/* Volume Mute Toggle */}
            <button
              type="button"
              onClick={() => bgmManager.toggleMute()}
              title={
                bgmState.isMuted
                  ? t(UI_TEXT.unmuteBgmTitle, uiLang)
                  : t(UI_TEXT.muteBgmTitle, uiLang)
              }
              className="p-0.5 rounded hover:bg-white/10 text-slate-300 hover:text-white transition-colors ml-0.5"
              aria-label={
                bgmState.isMuted
                  ? t(UI_TEXT.unmuteBgmTitle, uiLang)
                  : t(UI_TEXT.muteBgmTitle, uiLang)
              }
            >
              {bgmState.isMuted ? (
                <VolumeX className="w-3.5 h-3.5 text-slate-400" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-amber-300" />
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenReferenceModal}
            className="px-2.5 py-1.5 text-xs font-medium text-slate-950 bg-amber-300 hover:bg-amber-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {t(UI_TEXT.compareRefViews, uiLang)}
          </button>

          {/* Bilingual EN / 中文 Language Switcher */}
          <button
            type="button"
            data-testid="lang-toggle-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleUiLang?.();
            }}
            title={t(UI_TEXT.langSwitchTitle, uiLang)}
            aria-label={t(UI_TEXT.langSwitchTitle, uiLang)}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#161932] border border-white/15 text-slate-200 hover:text-white hover:border-amber-300/50 transition-colors whitespace-nowrap shrink-0"
          >
            <Languages className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span>{t(UI_TEXT.langSwitchLabel, uiLang)}</span>
          </button>
        </div>
      </header>

      {/* Non-intrusive 3D Character Model Loading Indicator (shown only while 15-17MB VRM downloads/parses) */}
      {characterVrmStatus?.loading && (
        <div
          data-testid="character-vrm-loading-badge"
          role="status"
          aria-live="polite"
          className={`fixed ${
            isFirstPerson ? "top-22" : "top-14"
          } left-1/2 -translate-x-1/2 z-20 pointer-events-none flex items-center gap-2 px-3 py-1 rounded-md bg-[#0d0f22]/95 border border-amber-300/35 text-[11px] text-amber-200 shadow-lg whitespace-nowrap`}
        >
          <span className="w-3 h-3 rounded-full border-2 border-amber-300/30 border-t-amber-300 animate-spin shrink-0" />
          <span>
            {t(UI_TEXT.loadingCharacterPrefix, uiLang)}
            {characterVrmStatus.characterId === "lisette"
              ? t(UI_TEXT.lisetteDisplayName, uiLang)
              : t(UI_TEXT.goldiaDisplayName, uiLang)}
            {t(UI_TEXT.loadingCharacterSuffix, uiLang)}
          </span>
        </div>
      )}

      {/* First-Person Labyrinth Explorer HUD (Mini-Map, Spawn Points & Walk Pad) */}
      {isFirstPerson && (
        <aside
          aria-label={t(UI_TEXT.fpHudAria, uiLang)}
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed top-14 left-3 z-20 w-64 rounded-xl bg-[#0d0f22]/95 border border-white/15 p-3 text-slate-200 shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
            <div className="min-w-0 flex-1">
              <h2 className="text-xs font-semibold text-amber-200 flex items-center gap-1.5 whitespace-nowrap">
                <Footprints className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="truncate">{t(UI_TEXT.fpTitle, uiLang)}</span>
              </h2>
              <p className="text-[11px] text-slate-400 tabular-nums whitespace-nowrap truncate">
                {t(UI_TEXT.tileLabel, uiLang)} ({explorerPosition[0]}, {explorerPosition[1]}) · {t(UI_TEXT.fpLiveMirror, uiLang)}
              </p>
            </div>
            <button
              type="button"
              data-testid="toggle-mirror-tuner-btn"
              onClick={() => setShowMirrorTuner((v) => !v)}
              title={t(UI_TEXT.mirrorTuneBtnTitle, uiLang)}
              className={`px-2 py-1 rounded-md text-[10px] font-medium border transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 ${
                showMirrorTuner
                  ? "bg-amber-400/20 border-amber-400/50 text-amber-200"
                  : "bg-[#161932] border-white/10 text-slate-300 hover:text-white"
              }`}
            >
              <SlidersHorizontal className="w-3 h-3 shrink-0" />
              {t(UI_TEXT.mirrorTuneBtn, uiLang)}
            </button>
          </div>

          {/* Interactive 79x80 Labyrinth Mini-Map */}
          <div className="mt-2 relative rounded-lg overflow-hidden border border-white/10 bg-[#080914]">
            <canvas
              ref={minimapCanvasRef}
              width={200}
              height={116}
              onClick={handleMinimapClick}
              title={t(UI_TEXT.minimapTitle, uiLang)}
              className="w-full h-[116px] block cursor-crosshair"
            />
          </div>

          {isHorrorMode && (
            <div className="mt-2 pt-1.5 border-t border-white/10 flex flex-col gap-1 text-[11px]">
              <div className="flex items-center justify-between text-rose-300 tabular-nums">
                <span>
                  {(horrorProximity.activeCloneCount ?? 0) > 0
                    ? `${translateWaveDirectionLabel(horrorProximity.waveDirectionLabel, uiLang)} · ${horrorProximity.activeCloneCount}${uiLang === "zh" ? t(UI_TEXT.chasingSuffix, uiLang) : " " + t(UI_TEXT.chasingSuffix, uiLang)}`
                    : `${t(UI_TEXT.mirrorAnomalyCooldown, uiLang)} · ${(horrorProximity.cooldownRemainingSec ?? 0).toFixed(1)}s`}
                </span>
                {(horrorProximity.activeCloneCount ?? 0) > 0 &&
                  typeof horrorProximity.nearestCloneDist === "number" &&
                  Number.isFinite(horrorProximity.nearestCloneDist) && (
                    <span className="font-mono text-rose-200">
                      {horrorProximity.nearestCloneDist.toFixed(1)}m
                    </span>
                  )}
              </div>
              {onSummonChaseWave && (
                <button
                  type="button"
                  data-testid="fp-summon-chase-wave"
                  onClick={onSummonChaseWave}
                  className="w-full py-1 px-2 rounded-md bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 font-medium transition-colors text-center"
                >
                  {t(UI_TEXT.summonChaseNow, uiLang)}
                </button>
              )}
            </div>
          )}

          {/* Curated Spawn Points inside the Mirror Maze */}
          <div className="mt-2">
            <div className="text-[11px] font-medium text-slate-400 mb-1 flex items-center gap-1">
              <MapPin className="w-3 h-3 text-amber-300" />
              {t(UI_TEXT.startingLocations, uiLang)}
            </div>
            <div className="grid grid-cols-1 gap-1">
              {FIRST_PERSON_SPAWNS.map((sp) => {
                const isNear =
                  Math.hypot(
                    explorerPosition[0] - sp.gridX,
                    explorerPosition[1] - sp.gridY,
                  ) < 2.5;
                const spLabel = SPAWN_LABELS[sp.id]
                  ? t(SPAWN_LABELS[sp.id], uiLang)
                  : sp.name;
                return (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => handleSelectSpawn(sp)}
                    className={`w-full text-left px-2 py-1 rounded-md text-[11px] transition-colors flex items-center justify-between ${
                      isNear
                        ? "bg-amber-400/20 text-amber-200 border border-amber-400/40"
                        : "bg-[#161932] text-slate-300 hover:text-white hover:bg-white/10"
                    }`}
                  >
                    <span className="truncate">{spLabel}</span>
                    <span className="text-[10px] text-slate-400 tabular-nums shrink-0 ml-1">
                      ({sp.gridX},{sp.gridY})
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Interactive On-Screen Walk & Turn Pad */}
          <div className="mt-2 pt-2 border-t border-white/10">
            <div className="grid grid-cols-3 gap-1 text-xs">
              <button
                type="button"
                aria-label={t(UI_TEXT.turnLeftAria, uiLang)}
                {...bindMoveButton("turnLeft")}
                className={`flex items-center justify-center gap-1 py-1 rounded-md font-medium transition-colors ${
                  isCmdActive("turnLeft")
                    ? "bg-amber-400 text-slate-950"
                    : "bg-[#161932] text-slate-200 hover:bg-white/10"
                }`}
              >
                <RotateCcw className="w-3 h-3" />
                Q
              </button>
              <button
                type="button"
                aria-label={t(UI_TEXT.walkForwardAria, uiLang)}
                {...bindMoveButton("forward")}
                className={`flex items-center justify-center gap-1 py-1 rounded-md font-medium transition-colors ${
                  isCmdActive("forward")
                    ? "bg-amber-400 text-slate-950"
                    : "bg-[#161932] text-slate-200 hover:bg-white/10"
                }`}
              >
                <ArrowUp className="w-3 h-3" />
                W
              </button>
              <button
                type="button"
                aria-label={t(UI_TEXT.turnRightAria, uiLang)}
                {...bindMoveButton("turnRight")}
                className={`flex items-center justify-center gap-1 py-1 rounded-md font-medium transition-colors ${
                  isCmdActive("turnRight")
                    ? "bg-amber-400 text-slate-950"
                    : "bg-[#161932] text-slate-200 hover:bg-white/10"
                }`}
              >
                <RotateCw className="w-3 h-3" />
                E
              </button>

              <button
                type="button"
                aria-label={t(UI_TEXT.strafeLeftAria, uiLang)}
                {...bindMoveButton("strafeLeft")}
                className={`flex items-center justify-center gap-1 py-1 rounded-md font-medium transition-colors ${
                  isCmdActive("strafeLeft")
                    ? "bg-amber-400 text-slate-950"
                    : "bg-[#161932] text-slate-200 hover:bg-white/10"
                }`}
              >
                <ArrowLeft className="w-3 h-3" />
                A
              </button>
              <button
                type="button"
                aria-label={t(UI_TEXT.walkBackwardAria, uiLang)}
                {...bindMoveButton("backward")}
                className={`flex items-center justify-center gap-1 py-1 rounded-md font-medium transition-colors ${
                  isCmdActive("backward")
                    ? "bg-amber-400 text-slate-950"
                    : "bg-[#161932] text-slate-200 hover:bg-white/10"
                }`}
              >
                <ArrowDown className="w-3 h-3" />
                S
              </button>
              <button
                type="button"
                aria-label={t(UI_TEXT.strafeRightAria, uiLang)}
                {...bindMoveButton("strafeRight")}
                className={`flex items-center justify-center gap-1 py-1 rounded-md font-medium transition-colors ${
                  isCmdActive("strafeRight")
                    ? "bg-amber-400 text-slate-950"
                    : "bg-[#161932] text-slate-200 hover:bg-white/10"
                }`}
              >
                <ArrowRight className="w-3 h-3" />
                D
              </button>
            </div>
            <p className="text-[10px] text-slate-400 mt-1.5 text-center leading-tight">
              {t(UI_TEXT.fpControlHint, uiLang)}
            </p>
          </div>
        </aside>
      )}

      {/* Interactive First-Person Mirror Reflection Parameter Tuner Card */}
      {isFirstPerson && showMirrorTuner && (
        <aside
          data-testid="mirror-reflection-tuner-panel"
          aria-label={t(UI_TEXT.mirrorTunerAria, uiLang)}
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed top-14 right-3 z-20 w-[288px] rounded-xl bg-[#0d0f22]/95 border border-amber-300/30 p-3 text-slate-200 shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-white/10">
            <div className="min-w-0">
              <h2 className="text-xs font-semibold text-amber-200 flex items-center gap-1.5 whitespace-nowrap">
                <SlidersHorizontal className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>{t(UI_TEXT.mirrorTunerTitle, uiLang)}</span>
              </h2>
              <p className="text-[10px] text-slate-400 whitespace-nowrap truncate">
                {t(UI_TEXT.mirrorTunerSubtitle, uiLang)}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                data-testid="reset-mirror-tuning-btn"
                onClick={() =>
                  onMirrorTuningChange?.({
                    ...DEFAULT_MIRROR_REFLECTION_TUNING,
                  })
                }
                title={t(UI_TEXT.resetMirrorTitle, uiLang)}
                className="px-2 py-0.5 text-[10px] font-medium rounded bg-amber-400/20 hover:bg-amber-400/30 text-amber-200 border border-amber-400/40 transition-colors whitespace-nowrap shrink-0"
              >
                {t(UI_TEXT.reset, uiLang)}
              </button>
              <button
                type="button"
                onClick={() => setShowMirrorTuner(false)}
                title={t(UI_TEXT.collapsePanelTitle, uiLang)}
                className="px-2 py-0.5 text-[10px] font-medium rounded bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                {t(UI_TEXT.hide, uiLang)}
              </button>
            </div>
          </div>

          {/* 4 Quick Presets */}
          <div className="mb-2.5">
            <div className="text-[10px] text-slate-400 mb-1">
              {t(UI_TEXT.quickPresets, uiLang)}
            </div>
            <div className="grid grid-cols-2 gap-1">
              {MIRROR_REFLECTION_PRESETS.map((preset) => {
                const active = isMirrorPresetActive(preset.params);
                const labelInfo = MIRROR_PRESET_LABELS[preset.id];
                const presetLabel = labelInfo
                  ? t(labelInfo.label, uiLang)
                  : preset.label;
                const presetDesc = labelInfo
                  ? t(labelInfo.description, uiLang)
                  : preset.description;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`mirror-preset-${preset.id}`}
                    onClick={() =>
                      onMirrorTuningChange?.({ ...preset.params })
                    }
                    title={presetDesc}
                    className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors text-center truncate ${
                      active
                        ? "bg-amber-400 text-slate-950 font-semibold shadow-sm"
                        : "bg-[#161932] text-slate-300 hover:text-white hover:bg-white/10"
                    }`}
                  >
                    {presetLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 6 Live Parameter Sliders */}
          <div className="flex flex-col gap-2 text-[11px]">
            {/* 1. Distance Ratio */}
            <div className="bg-[#14172b] px-2.5 py-1.5 rounded-lg border border-white/10">
              <div className="flex items-center justify-between mb-0.5">
                <span className="text-slate-200 font-medium">
                  {t(UI_TEXT.sliderDistanceRatio, uiLang)}
                </span>
                <span
                  data-testid="val-distance-ratio"
                  className="font-mono text-amber-200 text-[10px] tabular-nums"
                >
                  {Math.round(mirrorTuning.distanceRatio * 100)}%
                </span>
              </div>
              <input
                type="range"
                data-testid="slider-distance-ratio"
                min="0.05"
                max="1.00"
                step="0.01"
                value={mirrorTuning.distanceRatio}
                onChange={(e) =>
                  updateMirrorParam("distanceRatio", parseFloat(e.target.value))
                }
                onInput={(e) =>
                  updateMirrorParam(
                    "distanceRatio",
                    parseFloat((e.target as HTMLInputElement).value),
                  )
                }
                className="w-full h-1.5 accent-amber-400 bg-white/20 rounded cursor-pointer"
                aria-label={t(UI_TEXT.sliderDistanceRatio, uiLang)}
              />
            </div>

            {/* 2. Vertical Offset */}
            <div className="bg-[#14172b] px-2.5 py-1.5 rounded-lg border border-white/10">
              <div className="flex items-center justify-between mb-0.5">
                <span className="text-slate-200 font-medium">
                  {t(UI_TEXT.sliderVerticalOffset, uiLang)}
                </span>
                <span
                  data-testid="val-vertical-offset"
                  className="font-mono text-amber-200 text-[10px] tabular-nums"
                >
                  {mirrorTuning.verticalOffset >= 0 ? "+" : ""}
                  {mirrorTuning.verticalOffset.toFixed(2)}m
                </span>
              </div>
              <input
                type="range"
                data-testid="slider-vertical-offset"
                min="-0.50"
                max="0.50"
                step="0.01"
                value={mirrorTuning.verticalOffset}
                onChange={(e) =>
                  updateMirrorParam(
                    "verticalOffset",
                    parseFloat(e.target.value),
                  )
                }
                onInput={(e) =>
                  updateMirrorParam(
                    "verticalOffset",
                    parseFloat((e.target as HTMLInputElement).value),
                  )
                }
                className="w-full h-1.5 accent-amber-400 bg-white/20 rounded cursor-pointer"
                aria-label={t(UI_TEXT.sliderVerticalOffset, uiLang)}
              />
            </div>

            {/* 3. Character Scale */}
            <div className="bg-[#14172b] px-2.5 py-1.5 rounded-lg border border-white/10">
              <div className="flex items-center justify-between mb-0.5">
                <span className="text-slate-200 font-medium">
                  {t(UI_TEXT.sliderCharacterScale, uiLang)}
                </span>
                <span
                  data-testid="val-character-scale"
                  className="font-mono text-amber-200 text-[10px] tabular-nums"
                >
                  {mirrorTuning.characterScale.toFixed(2)}x
                </span>
              </div>
              <input
                type="range"
                data-testid="slider-character-scale"
                min="0.55"
                max="1.30"
                step="0.01"
                value={mirrorTuning.characterScale}
                onChange={(e) =>
                  updateMirrorParam(
                    "characterScale",
                    parseFloat(e.target.value),
                  )
                }
                onInput={(e) =>
                  updateMirrorParam(
                    "characterScale",
                    parseFloat((e.target as HTMLInputElement).value),
                  )
                }
                className="w-full h-1.5 accent-amber-400 bg-white/20 rounded cursor-pointer"
                aria-label={t(UI_TEXT.sliderCharacterScale, uiLang)}
              />
            </div>

            {/* 4. First-Person Eye Height */}
            <div className="bg-[#14172b] px-2.5 py-1.5 rounded-lg border border-white/10">
              <div className="flex items-center justify-between mb-0.5">
                <span className="text-slate-200 font-medium">
                  {t(UI_TEXT.sliderEyeHeight, uiLang)}
                </span>
                <span
                  data-testid="val-eye-height"
                  className="font-mono text-amber-200 text-[10px] tabular-nums"
                >
                  {mirrorTuning.eyeHeight.toFixed(2)}m
                </span>
              </div>
              <input
                type="range"
                data-testid="slider-eye-height"
                min="1.05"
                max="1.80"
                step="0.01"
                value={mirrorTuning.eyeHeight}
                onChange={(e) =>
                  updateMirrorParam("eyeHeight", parseFloat(e.target.value))
                }
                onInput={(e) =>
                  updateMirrorParam(
                    "eyeHeight",
                    parseFloat((e.target as HTMLInputElement).value),
                  )
                }
                className="w-full h-1.5 accent-amber-400 bg-white/20 rounded cursor-pointer"
                aria-label={t(UI_TEXT.sliderEyeHeight, uiLang)}
              />
            </div>

            {/* 5. Depth Offset */}
            <div className="bg-[#14172b] px-2.5 py-1.5 rounded-lg border border-white/10">
              <div className="flex items-center justify-between mb-0.5">
                <span className="text-slate-200 font-medium">
                  {t(UI_TEXT.sliderDepthOffset, uiLang)}
                </span>
                <span
                  data-testid="val-depth-offset"
                  className="font-mono text-amber-200 text-[10px] tabular-nums"
                >
                  {mirrorTuning.depthOffset >= 0 ? "+" : ""}
                  {mirrorTuning.depthOffset.toFixed(2)}m
                </span>
              </div>
              <input
                type="range"
                data-testid="slider-depth-offset"
                min="-0.45"
                max="0.80"
                step="0.01"
                value={mirrorTuning.depthOffset}
                onChange={(e) =>
                  updateMirrorParam("depthOffset", parseFloat(e.target.value))
                }
                onInput={(e) =>
                  updateMirrorParam(
                    "depthOffset",
                    parseFloat((e.target as HTMLInputElement).value),
                  )
                }
                className="w-full h-1.5 accent-amber-400 bg-white/20 rounded cursor-pointer"
                aria-label={t(UI_TEXT.sliderDepthOffset, uiLang)}
              />
            </div>

            {/* 6. Lateral Offset */}
            <div className="bg-[#14172b] px-2.5 py-1.5 rounded-lg border border-white/10">
              <div className="flex items-center justify-between mb-0.5">
                <span className="text-slate-200 font-medium">
                  {t(UI_TEXT.sliderLateralOffset, uiLang)}
                </span>
                <span
                  data-testid="val-lateral-offset"
                  className="font-mono text-amber-200 text-[10px] tabular-nums"
                >
                  {mirrorTuning.lateralOffset >= 0 ? "+" : ""}
                  {mirrorTuning.lateralOffset.toFixed(2)}m
                </span>
              </div>
              <input
                type="range"
                data-testid="slider-lateral-offset"
                min="-0.45"
                max="0.45"
                step="0.01"
                value={mirrorTuning.lateralOffset}
                onChange={(e) =>
                  updateMirrorParam("lateralOffset", parseFloat(e.target.value))
                }
                onInput={(e) =>
                  updateMirrorParam(
                    "lateralOffset",
                    parseFloat((e.target as HTMLInputElement).value),
                  )
                }
                className="w-full h-1.5 accent-amber-400 bg-white/20 rounded cursor-pointer"
                aria-label={t(UI_TEXT.sliderLateralOffset, uiLang)}
              />
            </div>
          </div>
        </aside>
      )}

      {/* Interactive Goldia Hair Bow Scale & Placement Tuner Card */}
      {isWhiteboxMode &&
        characterModelId === "goldia" &&
        showBowTuner &&
        onBowPlacementChange && (
          <GoldiaBowTunerPanel
            placement={bowPlacement}
            onChange={onBowPlacementChange}
            onReset={() =>
              onResetBowPlacement
                ? onResetBowPlacement()
                : onBowPlacementChange({ ...DEFAULT_GOLDIA_BOW_PLACEMENT })
            }
            onClose={() => setShowBowTuner(false)}
            uiLang={uiLang}
          />
        )}

      {/* Character Turnaround & Face Modeling Tutorial Reference Sheet Card */}
      {isWhiteboxMode && showReferenceSheetOverlay && (
        <aside
          aria-label="Character Turnaround Reference Sheet"
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed top-14 right-3 z-20 w-72 sm:w-80 rounded-xl bg-[#0d0f22]/95 border border-amber-300/30 p-2.5 text-slate-200 shadow-2xl"
        >
          <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-white/10">
            <div>
              <h2 className="text-xs font-semibold text-amber-200">
                {characterModelId === "goldia"
                  ? t(UI_TEXT.refSheetGoldiaTitle, uiLang)
                  : t(UI_TEXT.refSheetLisetteTitle, uiLang)}
              </h2>
              <p className="text-[10px] text-slate-400">
                {characterModelId === "goldia"
                  ? t(UI_TEXT.refSheetGoldiaSubtitle, uiLang)
                  : t(UI_TEXT.refSheetLisetteSubtitle, uiLang)}
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleReferenceSheetOverlay}
              className="px-2 py-0.5 text-[10px] font-medium rounded bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white transition-colors"
            >
              {t(UI_TEXT.hide, uiLang)}
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1 mb-2 p-0.5 bg-[#161932] rounded-lg text-[10px]">
            {(
              [
                ["tutorial34", t(UI_TEXT.refTab34, uiLang), "faceThreeQuarter"],
                ["tutorialSide", t(UI_TEXT.refTabSide, uiLang), "faceSide"],
                ["tutorialFront", t(UI_TEXT.refTabFront, uiLang), "faceFront"],
                ["turnaround", t(UI_TEXT.refTabTurnaround, uiLang), null],
              ] as const
            ).map(([tid, label, targetView]) => (
              <button
                key={tid}
                type="button"
                onClick={() => {
                  setRefTab(tid);
                  if (targetView) {
                    onSelectWhiteboxView(targetView);
                  }
                }}
                className={`py-1 px-1 rounded font-medium transition-colors text-center truncate ${
                  refTab === tid
                    ? "bg-amber-400 text-slate-950 font-semibold"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="rounded-lg overflow-hidden border border-white/10 bg-[#14172b]">
            {refTab === "tutorial34" && (
              <img
                src={resolveRuntimeAssetUrl(
                  "/assets/aistudio/v2-30a52dc7118801f626e106da084b5eff_1440w_b250c4b2.jpg",
                )}
                alt="3/4 Oblique Anime Face Silhouette Red-Line Reference (Low Center of Gravity, Zero Cheekbone Bulge)"
                referrerPolicy="no-referrer"
                className="w-full h-auto object-contain block"
              />
            )}
            {refTab === "tutorialSide" && (
              <img
                src={resolveRuntimeAssetUrl(
                  "/assets/aistudio/v2-29c0ec88777119639bbe90d7c5645b36_1440w_e1144430.jpg",
                )}
                alt="Side Profile Anime Face Red-Line Reference (Glabella Dip, Upturned Nose, E-line & Upward Submental Jawline)"
                referrerPolicy="no-referrer"
                className="w-full h-auto object-contain block"
              />
            )}
            {refTab === "tutorialFront" && (
              <img
                src={resolveRuntimeAssetUrl(
                  "/assets/aistudio/v2-ecfc38051770cfe5b24d08c4b2aef0f3_1440w_dcf2ee0d.jpg",
                )}
                alt="Front View Anime Face Reference"
                referrerPolicy="no-referrer"
                className="w-full h-auto object-contain block max-h-48 mx-auto"
              />
            )}
            {refTab === "turnaround" && (
              <img
                src={resolveRuntimeAssetUrl(
                  characterModelId === "goldia"
                    ? "/assets/aistudio/Generated_Image_October_27__2026_-_9_05PM_fd63ff22.jpg"
                    : "/assets/aistudio/Generated_Image_October_30__2026_-_10_19PM_cd5220c7.jpg",
                )}
                alt={
                  characterModelId === "goldia"
                    ? "Goldia Turnaround Sheet (FRONT, SIDE, BACK)"
                    : "Lisette Turnaround Sheet (FRONT, SIDE, BACK)"
                }
                referrerPolicy="no-referrer"
                className="w-full h-auto object-contain block"
              />
            )}
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-300">
            <span>
              {refTab === "tutorial34"
                ? t(UI_TEXT.refTip34, uiLang)
                : refTab === "tutorialSide"
                  ? t(UI_TEXT.refTipSide, uiLang)
                  : refTab === "tutorialFront"
                    ? t(UI_TEXT.refTipFront, uiLang)
                    : characterModelId === "goldia"
                      ? t(UI_TEXT.refTipGoldia, uiLang)
                      : t(UI_TEXT.refTipLisette, uiLang)}
            </span>
            <button
              type="button"
              onClick={onToggleFrontBangs}
              className="text-amber-300 hover:underline font-medium shrink-0 ml-1"
            >
              {showFrontBangs
                ? t(UI_TEXT.inspectFaceNoBangs, uiLang)
                : t(UI_TEXT.restoreFrontBangs, uiLang)}
            </button>
          </div>
        </aside>
      )}

      {/* Unified Collapsible Bottom Control Dock */}
      <div className="fixed inset-x-0 bottom-2 z-20 flex justify-center px-3 pointer-events-none">
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="w-full max-w-[1180px] pointer-events-auto transition-transform duration-200"
          style={{
            transform: isCollapsed
              ? "translateY(calc(100% - 28px))"
              : "translateY(0)",
          }}
        >
          {/* Collapse / Expand Toggle Tab */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-expanded={!isCollapsed}
              aria-label={
                isCollapsed
                  ? t(UI_TEXT.showControls, uiLang)
                  : t(UI_TEXT.hideControls, uiLang)
              }
              className="flex items-center gap-1.5 px-4 py-0.5 text-xs font-medium text-slate-200 bg-[#0d0f22]/95 border border-b-0 border-white/15 rounded-t-lg hover:text-amber-200 transition-colors whitespace-nowrap shrink-0"
            >
              {isCollapsed ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  {t(UI_TEXT.showControls, uiLang)}
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  {t(UI_TEXT.hideControls, uiLang)}
                </>
              )}
            </button>
          </div>

          {/* Main Control Panel Surface (solid rgba, zero backdrop-filter over WebGL) */}
          <div className="px-3.5 py-2 rounded-xl bg-[#0d0f22]/95 border border-white/15 text-slate-200 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* Camera View Selector */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="flex items-center gap-1 text-xs text-slate-400 mr-1 whitespace-nowrap shrink-0">
                  <Camera className="w-3.5 h-3.5 text-amber-300" />
                  {t(UI_TEXT.vistaColon, uiLang)}
                </span>
                <div className="flex items-center gap-1 p-0.5 bg-[#161932] rounded-lg overflow-x-auto max-w-full">
                  {CAMERA_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onSelectPreset(preset.id)}
                      className={`px-2 py-0.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        activePresetId === preset.id
                          ? "bg-indigo-500 text-white shadow-sm"
                          : "text-slate-300 hover:text-white"
                      }`}
                    >
                      {presetTitle(preset.id, preset.name)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Atmosphere & Color Grading */}
              <div className="flex items-center gap-1.5">
                <span className="flex items-center gap-1 text-xs text-slate-400 mr-1 whitespace-nowrap shrink-0">
                  <Sun className="w-3.5 h-3.5 text-amber-300" />
                  {t(UI_TEXT.paletteColon, uiLang)}
                </span>
                <div className="flex items-center gap-1 p-0.5 bg-[#161932] rounded-lg">
                  {(["dream", "blueprint", "sanctuary"] as const).map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelectAtmosphere(id)}
                      className={`px-2 py-0.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        !isHorrorMode && atmosphere === id
                          ? "bg-amber-400 text-slate-950 shadow-sm"
                          : "text-slate-300 hover:text-white"
                      }`}
                    >
                      {t(ATMOSPHERE_LABELS[id], uiLang)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Brightness / Exposure Regulator */}
              <div className="flex items-center gap-2 px-2.5 py-0.5 bg-[#161932] rounded-lg border border-white/10 shrink-0">
                <span className="flex items-center gap-1.5 text-xs text-slate-300 whitespace-nowrap">
                  <Sun className="w-3.5 h-3.5 text-amber-300" />
                  <span>{t(UI_TEXT.brightnessColon, uiLang)}</span>
                </span>
                <input
                  type="range"
                  min="0.3"
                  max="2.2"
                  step="0.05"
                  value={brightness}
                  onChange={(e) => onBrightnessChange(parseFloat(e.target.value))}
                  onInput={(e) =>
                    onBrightnessChange(
                      parseFloat((e.target as HTMLInputElement).value),
                    )
                  }
                  className="w-16 sm:w-24 h-1.5 accent-amber-400 bg-white/20 rounded cursor-pointer"
                  title={`${t(UI_TEXT.brightnessTitlePrefix, uiLang)}: ${Math.round(brightness * 100)}%`}
                  aria-label={t(UI_TEXT.brightnessTitlePrefix, uiLang)}
                />
                <span className="text-[11px] font-mono text-amber-200 min-w-[34px] text-right">
                  {Math.round(brightness * 100)}%
                </span>
                {Math.abs(brightness - 1.0) > 0.01 && (
                  <button
                    type="button"
                    onClick={() => onBrightnessChange(1.0)}
                    title={t(UI_TEXT.brightnessResetTitle, uiLang)}
                    className="text-[10px] text-slate-400 hover:text-amber-300 px-1 py-0.5 rounded hover:bg-white/10 transition-colors"
                  >
                    {t(UI_TEXT.reset, uiLang)}
                  </button>
                )}
              </div>
            </div>

            {/* Dedicated Character Whitebox Studio Turnaround & Clay Finish Bar */}
            {isWhiteboxMode && (
              <div className="mt-1.5 pt-1.5 border-t border-amber-300/20 flex flex-wrap items-center justify-between gap-2 text-xs">
                {/* Character Model Switcher (Goldia vs Lisette) */}
                <div className="flex items-center gap-1 flex-wrap">
                  <span className="text-amber-200 font-medium whitespace-nowrap shrink-0">
                    {t(UI_TEXT.characterColon, uiLang)}
                  </span>
                  <div className="flex items-center gap-1 p-0.5 bg-[#161932] rounded-lg">
                    <button
                      type="button"
                      data-testid="char-select-goldia"
                      onClick={() => onSelectCharacterModelId?.("goldia")}
                      className={`px-2.5 py-0.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        characterModelId === "goldia"
                          ? "bg-amber-400 text-slate-950 font-semibold shadow-sm"
                          : "text-slate-300 hover:text-white"
                      }`}
                    >
                      {t(UI_TEXT.goldiaChip, uiLang)}
                    </button>
                    <button
                      type="button"
                      data-testid="char-select-lisette"
                      onClick={() => onSelectCharacterModelId?.("lisette")}
                      className={`px-2.5 py-0.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        characterModelId === "lisette"
                          ? "bg-purple-500 text-white font-semibold shadow-sm"
                          : "text-slate-300 hover:text-white"
                      }`}
                    >
                      {t(UI_TEXT.lisetteChip, uiLang)}
                    </button>
                  </div>
                </div>

                {/* Turnaround & Face Close-Up Camera Views */}
                <div className="flex items-center gap-1 flex-wrap">
                  <span className="text-amber-200 font-medium whitespace-nowrap shrink-0">
                    {t(UI_TEXT.viewColon, uiLang)}
                  </span>
                  <div className="flex items-center gap-1 p-0.5 bg-[#161932] rounded-lg flex-wrap">
                    {(
                      [
                        "faceFront",
                        "faceThreeQuarter",
                        "faceSide",
                        "perspective",
                        "front",
                        "side",
                        "back",
                      ] as const
                    ).map((vid) => (
                      <button
                        key={vid}
                        type="button"
                        data-testid={`whitebox-view-${vid}`}
                        onClick={() => onSelectWhiteboxView(vid)}
                        className={`px-2 py-0.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          whiteboxView === vid
                            ? "bg-amber-400 text-slate-950 shadow-sm font-semibold"
                            : "text-slate-300 hover:text-white"
                        }`}
                      >
                        {t(WHITEBOX_VIEW_LABELS[vid], uiLang)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Painted / Clay / Silhouette / Wireframe Finish Switcher + Bangs Toggle */}
                <div className="flex items-center gap-1 flex-wrap">
                  <span className="text-slate-400 whitespace-nowrap shrink-0">
                    {t(UI_TEXT.finishColon, uiLang)}
                  </span>
                  <div className="flex items-center gap-1 p-0.5 bg-[#161932] rounded-lg">
                    {(
                      ["painted", "clay", "silhouette", "wireframe"] as const
                    ).map((fid) => (
                      <button
                        key={fid}
                        type="button"
                        onClick={() => onSelectClayFinish(fid)}
                        className={`px-2 py-0.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          clayFinish === fid
                            ? "bg-indigo-500 text-white shadow-sm"
                            : "text-slate-300 hover:text-white"
                        }`}
                      >
                        {t(CLAY_FINISH_LABELS[fid], uiLang)}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    data-testid="toggle-front-bangs"
                    onClick={onToggleFrontBangs}
                    className={`px-2 py-0.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      !showFrontBangs
                        ? "bg-amber-400 text-slate-950 border-amber-300 font-semibold"
                        : "bg-[#161932] border-white/10 text-slate-300 hover:text-white"
                    }`}
                  >
                    {showFrontBangs
                      ? t(UI_TEXT.bangsShown, uiLang)
                      : t(UI_TEXT.bangsHidden, uiLang)}
                  </button>

                  <button
                    type="button"
                    onClick={onToggleWireframeOverlay}
                    className={`px-2 py-0.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      showWireframeOverlay
                        ? "bg-amber-400/20 border-amber-400/60 text-amber-200"
                        : "bg-[#161932] border-white/10 text-slate-300 hover:text-white"
                    }`}
                  >
                    {showWireframeOverlay
                      ? t(UI_TEXT.wireframeOn, uiLang)
                      : t(UI_TEXT.wireframeOff, uiLang)}
                  </button>
                </div>

                {/* Turntable Rotation & Reference Sheet Toggle */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={onToggleAutoRotateTurntable}
                    className={`px-2 py-0.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      autoRotateTurntable
                        ? "bg-emerald-500 text-slate-950 border-emerald-400"
                        : "bg-[#161932] border-white/10 text-slate-300 hover:text-white"
                    }`}
                  >
                    {autoRotateTurntable
                      ? t(UI_TEXT.autoRotateOn, uiLang)
                      : t(UI_TEXT.autoRotateOff, uiLang)}
                  </button>

                  <div className="flex items-center gap-1 px-2 py-0.5 bg-[#161932] rounded-lg border border-white/10">
                    <span className="text-[11px] text-slate-300 whitespace-nowrap">
                      {t(UI_TEXT.angleColon, uiLang)}
                    </span>
                    <input
                      type="range"
                      min="0"
                      max="360"
                      step="5"
                      value={turntableAngleDeg}
                      onChange={(e) =>
                        onTurntableAngleChange(parseFloat(e.target.value))
                      }
                      onInput={(e) =>
                        onTurntableAngleChange(
                          parseFloat((e.target as HTMLInputElement).value),
                        )
                      }
                      className="w-14 h-1.5 accent-amber-400 bg-white/20 rounded cursor-pointer"
                      aria-label={t(UI_TEXT.angleColon, uiLang)}
                    />
                    <span className="text-[10px] font-mono text-amber-200 min-w-[26px] text-right tabular-nums">
                      {Math.round(turntableAngleDeg)}°
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={onToggleReferenceSheetOverlay}
                    className={`px-2 py-0.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      showReferenceSheetOverlay
                        ? "bg-amber-400/20 border-amber-400/60 text-amber-200"
                        : "bg-[#161932] border-white/10 text-slate-300 hover:text-white"
                    }`}
                  >
                    {showReferenceSheetOverlay
                      ? t(UI_TEXT.refSheetShown, uiLang)
                      : t(UI_TEXT.refSheetHidden, uiLang)}
                  </button>

                  {characterModelId === "goldia" && (
                    <button
                      type="button"
                      data-testid="toggle-bow-tuner-btn"
                      onClick={() => setShowBowTuner((v) => !v)}
                      className={`px-2 py-0.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        showBowTuner
                          ? "bg-pink-500/25 border-pink-400/60 text-pink-200"
                          : "bg-[#161932] border-white/10 text-slate-300 hover:text-white"
                      }`}
                    >
                      {showBowTuner
                        ? t(UI_TEXT.bowTunerOn, uiLang)
                        : t(UI_TEXT.bowTunerOff, uiLang)}
                    </button>
                  )}
                </div>

                {/* 25-Bone Skeletal Action & Gait Row: Walk / Run / Idle / Curtsy / Pose + Speed + Skeleton Overlay */}
                <div className="w-full pt-1.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="flex items-center gap-1 text-emerald-300 font-medium whitespace-nowrap shrink-0">
                      <Activity className="w-3.5 h-3.5" />
                      {t(UI_TEXT.boneRigColon, uiLang)}
                    </span>
                    <div className="flex items-center gap-1 p-0.5 bg-[#161932] rounded-lg flex-wrap">
                      {CHARACTER_ANIMATION_MODES.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          data-testid={`char-anim-${m.id}`}
                          onClick={() => onSelectCharacterAnimMode(m.id)}
                          className={`px-2.5 py-0.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                            characterAnimMode === m.id
                              ? "bg-emerald-400 text-slate-950 shadow-sm font-semibold"
                              : "text-slate-300 hover:text-white"
                          }`}
                        >
                          {ANIM_MODE_LABELS[m.id]
                            ? t(ANIM_MODE_LABELS[m.id], uiLang)
                            : m.shortLabel}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 px-2.5 py-0.5 bg-[#161932] rounded-lg border border-white/10">
                      <span className="text-[11px] text-slate-300 whitespace-nowrap">
                        {t(UI_TEXT.animSpeedColon, uiLang)}
                      </span>
                      <input
                        type="range"
                        min="0.2"
                        max="2.0"
                        step="0.1"
                        value={characterAnimSpeed}
                        onChange={(e) =>
                          onCharacterAnimSpeedChange(parseFloat(e.target.value))
                        }
                        onInput={(e) =>
                          onCharacterAnimSpeedChange(
                            parseFloat((e.target as HTMLInputElement).value),
                          )
                        }
                        className="w-16 h-1.5 accent-emerald-400 bg-white/20 rounded cursor-pointer"
                        aria-label={t(UI_TEXT.animSpeedColon, uiLang)}
                      />
                      <span className="text-[10px] font-mono text-emerald-200 min-w-[28px] text-right tabular-nums">
                        {characterAnimSpeed.toFixed(1)}x
                      </span>
                    </div>

                    <button
                      type="button"
                      data-testid="toggle-skeleton-overlay"
                      onClick={onToggleSkeletonOverlay}
                      className={`px-2.5 py-0.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        showSkeletonOverlay
                          ? "bg-sky-400/25 border-sky-300/70 text-sky-200 shadow-sm"
                          : "bg-[#161932] border-white/10 text-slate-300 hover:text-white"
                      }`}
                    >
                      {showSkeletonOverlay
                        ? t(UI_TEXT.skeletonOn, uiLang)
                        : t(UI_TEXT.skeletonOff, uiLang)}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Second Row: GPU Performance Profile, Audio/Chase Helpers (when active), BGM, First-Person Quick Toggle, Foreground Framing & Offline Render */}
            <div className="mt-1.5 pt-1.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="flex items-center gap-1 text-slate-400 whitespace-nowrap shrink-0">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-300" />
                  {t(UI_TEXT.renderModeColon, uiLang)}
                </span>
                <div className="flex items-center gap-1 p-1 bg-[#161932] rounded-lg">
                  <button
                    type="button"
                    onClick={() => onSelectQuality("780m")}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      qualityTier === "780m"
                        ? "bg-emerald-500 text-slate-950"
                        : "text-slate-300 hover:text-white"
                    }`}
                  >
                    Radeon 780M iGPU
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectQuality("high")}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      qualityTier === "high"
                        ? "bg-emerald-500 text-slate-950"
                        : "text-slate-300 hover:text-white"
                    }`}
                  >
                    Studio High
                  </button>
                </div>

                {isHorrorMode && (
                  <>
                    <button
                      type="button"
                      data-testid="horror-audio-mute-toggle"
                      onClick={onToggleHorrorMuted}
                      title={
                        isHorrorMuted
                          ? t(UI_TEXT.unmuteBgmTitle, uiLang)
                          : t(UI_TEXT.muteBgmTitle, uiLang)
                      }
                      className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                        isHorrorMuted
                          ? "bg-[#161932] border-white/10 text-slate-400 hover:text-white"
                          : "bg-teal-950/80 border-teal-400/40 text-teal-200 hover:text-white"
                      }`}
                    >
                      {isHorrorMuted ? (
                        <>
                          <VolumeX className="w-3.5 h-3.5" />
                          {t(UI_TEXT.audioMuted, uiLang)}
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5 text-teal-300" />
                          {t(UI_TEXT.audioOn, uiLang)}
                        </>
                      )}
                    </button>

                    {onSummonChaseWave && (
                      <button
                        type="button"
                        data-testid="dock-summon-chase-wave"
                        onClick={onSummonChaseWave}
                        title={t(UI_TEXT.summonChaseTitle, uiLang)}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-400/50 bg-rose-950/80 text-rose-200 hover:bg-rose-900/90 hover:text-white transition-colors whitespace-nowrap shrink-0"
                      >
                        {t(UI_TEXT.summonChaseDock, uiLang)}
                      </button>
                    )}
                  </>
                )}

                <button
                  type="button"
                  onClick={() => bgmManager.togglePlay()}
                  title={bgmState.trackTooltip}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    bgmState.isPlaying
                      ? "bg-amber-400/20 border-amber-400/50 text-amber-200"
                      : "bg-[#161932] border-white/10 text-slate-400 hover:text-white"
                  }`}
                >
                  <Music className="w-3.5 h-3.5 text-amber-300" />
                  {bgmState.isPlaying
                    ? t(UI_TEXT.bgmPlaying, uiLang)
                    : t(UI_TEXT.bgmPaused, uiLang)}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onSelectPreset(
                      isFirstPerson ? "panoramic" : "firstperson",
                    )
                  }
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    isFirstPerson
                      ? "bg-amber-400 text-slate-950 border-amber-300 font-semibold"
                      : "bg-[#161932] border-white/10 text-amber-200 hover:text-white"
                  }`}
                >
                  <Footprints className="w-3.5 h-3.5" />
                  {isFirstPerson
                    ? t(UI_TEXT.exitFirstPerson, uiLang)
                    : t(UI_TEXT.enterFirstPerson, uiLang)}
                </button>

                <button
                  type="button"
                  onClick={onToggleForegroundFrame}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    showForegroundFrame
                      ? "bg-indigo-500/25 border-indigo-400/50 text-indigo-200"
                      : "bg-[#161932] border-white/10 text-slate-400 hover:text-white"
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  {showForegroundFrame
                    ? t(UI_TEXT.foregroundMirrorsOn, uiLang)
                    : t(UI_TEXT.foregroundMirrorsOff, uiLang)}
                </button>
              </div>

              {/* Active Vista Metadata / Unboxed Horror Pulse Readout & Offline Render Action */}
              <div className="flex items-center gap-3">
                {isHorrorMode ? (
                  <div
                    data-testid="horror-chase-status-readout"
                    className="hidden lg:flex items-center gap-1.5 text-teal-300/90 tabular-nums"
                  >
                    <Activity className="w-3.5 h-3.5 text-teal-400" />
                    <span>
                      {t(UI_TEXT.pulseLabel, uiLang)}{" "}
                      {horrorProximity.heartbeatBpm} BPM
                    </span>
                    <span>·</span>
                    <span
                      className={
                        (horrorProximity.activeCloneCount ?? 0) > 0
                          ? "text-rose-300 font-medium"
                          : "text-teal-300/90"
                      }
                    >
                      {(horrorProximity.activeCloneCount ?? 0) > 0
                        ? `${translateWaveDirectionLabel(horrorProximity.waveDirectionLabel, uiLang)} · ${horrorProximity.activeCloneCount}${uiLang === "zh" ? t(UI_TEXT.chasingSuffix, uiLang) : " " + t(UI_TEXT.chasingSuffix, uiLang)} (${(horrorProximity.nearestCloneDist ?? 0).toFixed(1)}m)`
                        : `${t(UI_TEXT.nextWaveCooldown, uiLang)} ${(horrorProximity.cooldownRemainingSec ?? 0).toFixed(1)}s`}
                    </span>
                  </div>
                ) : (
                  <div className="hidden lg:flex items-center gap-1.5 text-slate-400 tabular-nums">
                    <Compass className="w-3.5 h-3.5 text-slate-500" />
                    <span>
                      {presetSub(activePreset.id, activePreset.subtitle)}
                    </span>
                    <span>·</span>
                    <span>
                      {t(UI_TEXT.tileLabel, uiLang)} ({explorerPosition[0]},{" "}
                      {explorerPosition[1]})
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={onCaptureOfflineRender}
                  disabled={isRenderingOffline}
                  className="flex items-center gap-1.5 px-3 py-1.5 font-medium bg-indigo-500 hover:bg-indigo-400 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  {isRenderingOffline
                    ? t(UI_TEXT.offlineRenderingBtn, uiLang)
                    : t(UI_TEXT.offlineRenderBtn, uiLang)}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
        </>
      )}
    </>
  );
};
