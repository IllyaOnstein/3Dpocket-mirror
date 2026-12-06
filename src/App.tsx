/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useCallback, useEffect } from "react";
import {
  MirrorLabyrinthCanvas,
  ExplorerPose,
  VirtualMoveCommand,
  FirstPersonTeleportTarget,
} from "./components/MirrorLabyrinthCanvas";
import { ControlDock } from "./components/ControlDock";
import { ReferenceComparisonModal } from "./components/ReferenceComparisonModal";
import { AtmospherePresetId } from "./maze/lightingRig";
import {
  FIRST_PERSON_SPAWNS,
  MirrorReflectionTuningParams,
  DEFAULT_MIRROR_REFLECTION_TUNING,
} from "./maze/firstPersonController";
import {
  HorrorProximityState,
  computeHorrorProximity,
} from "./maze/horrorAudioEngine";
import {
  CharacterAnimationMode,
  CharacterModelId,
  ClayFinishMode,
  TurnaroundViewId,
} from "./maze/characterWhitebox";
import {
  BowPlacementConfig,
  DEFAULT_GOLDIA_BOW_PLACEMENT,
  loadSavedGoldiaBowPlacement,
  sanitizeGoldiaBowPlacement,
  saveGoldiaBowPlacement,
} from "./maze/goldiaBowAccessory";
import { Download, X } from "lucide-react";
import {
  DEFAULT_UI_LANGUAGE,
  UiLanguage,
  UI_TEXT,
  t,
  toggleUiLanguage,
} from "./i18n/translations";
import { bgmManager } from "./maze/bgmManager";
import {
  HorrorRunState,
  clearHorrorGameOver,
  createInitialHorrorRunState,
  recordLisetteHit,
  startHorrorRun,
  stopHorrorRun,
} from "./maze/horrorRunState";
import {
  HorrorGameOverOverlay,
  HorrorScoreTimerHud,
  preloadGameOverVideo,
} from "./components/HorrorScoreAndGameOver";

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class ViewportErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : String(error),
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-screen h-screen bg-[#0d0e1c] text-slate-100 flex flex-col items-center justify-center p-6 text-center">
          <h1 className="text-lg font-semibold text-amber-200 font-serif mb-2">
            {t(UI_TEXT.errorBoundaryTitle, DEFAULT_UI_LANGUAGE)}
          </h1>
          <p className="text-xs text-slate-400 max-w-md mb-4">
            {this.state.message ||
              t(UI_TEXT.errorBoundaryFallback, DEFAULT_UI_LANGUAGE)}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 text-xs font-medium text-slate-950 bg-amber-300 hover:bg-amber-200 rounded-lg transition-colors"
          >
            {t(UI_TEXT.reload3dLabyrinth, DEFAULT_UI_LANGUAGE)}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <ViewportErrorBoundary>
      <LabyrinthAppContent />
    </ViewportErrorBoundary>
  );
}

function LabyrinthAppContent() {
  const [uiLang, setUiLang] = useState<UiLanguage>(DEFAULT_UI_LANGUAGE);
  const [isGuiVisible, setIsGuiVisible] = useState<boolean>(false);
  const [activePresetId, setActivePresetId] = useState<string>("firstperson");
  const [atmosphere, setAtmosphere] = useState<AtmospherePresetId>("dream");
  const [isHorrorMode, setIsHorrorMode] = useState<boolean>(false);
  const [isHorrorMuted, setIsHorrorMuted] = useState<boolean>(false);
  const [horrorRun, setHorrorRun] = useState<HorrorRunState>(() =>
    createInitialHorrorRunState(),
  );
  const horrorRunRef = React.useRef<HorrorRunState>(horrorRun);
  const wasBgmEnabledBeforeGameOverRef = React.useRef<boolean>(true);
  const gameOverEnteredAtRef = React.useRef<number>(0);
  const [horrorProximity, setHorrorProximity] = useState<HorrorProximityState>(
    () =>
      computeHorrorProximity(
        FIRST_PERSON_SPAWNS[0].worldX,
        FIRST_PERSON_SPAWNS[0].worldZ,
      ),
  );
  const [qualityTier, setQualityTier] = useState<"780m" | "high" | "offline">(
    "780m",
  );
  const [showForegroundFrame, setShowForegroundFrame] = useState<boolean>(true);
  const [isDockCollapsed, setIsDockCollapsed] = useState<boolean>(false);
  const [isRefModalOpen, setIsRefModalOpen] = useState<boolean>(false);
  const [brightness, setBrightness] = useState<number>(1.0);
  const [mirrorTuning, setMirrorTuning] =
    useState<MirrorReflectionTuningParams>(() => ({
      ...DEFAULT_MIRROR_REFLECTION_TUNING,
    }));
  const [bowPlacement, setBowPlacement] = useState<BowPlacementConfig>(() =>
    loadSavedGoldiaBowPlacement(),
  );

  const handleBowPlacementChange = useCallback((next: BowPlacementConfig) => {
    const sanitized = sanitizeGoldiaBowPlacement(next);
    setBowPlacement(sanitized);
    saveGoldiaBowPlacement(sanitized);
  }, []);

  const handleResetBowPlacement = useCallback(() => {
    const resetVal = { ...DEFAULT_GOLDIA_BOW_PLACEMENT };
    setBowPlacement(resetVal);
    saveGoldiaBowPlacement(resetVal);
  }, []);

  // Character Whitebox Studio Turnaround, Face Sculpt Inspection, Skeletal Gait & Finish State
  const [characterModelId, setCharacterModelId] =
    useState<CharacterModelId>("goldia");
  const [whiteboxView, setWhiteboxView] =
    useState<TurnaroundViewId>("front");
  const [clayFinish, setClayFinish] = useState<ClayFinishMode>("painted");
  const [showWireframeOverlay, setShowWireframeOverlay] =
    useState<boolean>(false);
  const [showFrontBangs, setShowFrontBangs] = useState<boolean>(true);
  const [turntableAngleDeg, setTurntableAngleDeg] = useState<number>(0);
  const [autoRotateTurntable, setAutoRotateTurntable] =
    useState<boolean>(false);
  const [showReferenceSheetOverlay, setShowReferenceSheetOverlay] =
    useState<boolean>(true);
  const [characterAnimMode, setCharacterAnimMode] =
    useState<CharacterAnimationMode>("pose");
  const [characterAnimSpeed, setCharacterAnimSpeed] = useState<number>(1.0);
  const [showSkeletonOverlay, setShowSkeletonOverlay] =
    useState<boolean>(false);

  const handleSelectWhiteboxView = useCallback((view: TurnaroundViewId) => {
    setWhiteboxView(view);
    setAutoRotateTurntable(false);
    setTurntableAngleDeg(0);
    if (
      view === "faceFront" ||
      view === "faceThreeQuarter" ||
      view === "faceSide"
    ) {
      setCharacterAnimMode("pose");
    }
  }, []);

  // Offline High-Res Super-Sampled Render State
  const [offlineRenderTrigger, setOfflineRenderTrigger] = useState<number>(0);
  const [summonWaveTrigger, setSummonWaveTrigger] = useState<number>(0);
  const [offlineRenderUrl, setOfflineRenderUrl] = useState<string | null>(null);
  const [characterVrmStatus, setCharacterVrmStatus] = useState<{
    loading: boolean;
    characterId: CharacterModelId;
  }>({ loading: true, characterId: "goldia" });
  const [explorerPosition, setExplorerPosition] = useState<[number, number]>([
    FIRST_PERSON_SPAWNS[0].gridX,
    FIRST_PERSON_SPAWNS[0].gridY,
  ]);
  const explorerPoseRef = React.useRef<ExplorerPose>({
    tile: [FIRST_PERSON_SPAWNS[0].gridX, FIRST_PERSON_SPAWNS[0].gridY],
    worldX: FIRST_PERSON_SPAWNS[0].worldX,
    worldZ: FIRST_PERSON_SPAWNS[0].worldZ,
    yaw: FIRST_PERSON_SPAWNS[0].yaw,
  });
  const poseListenerRef = React.useRef<((pose: ExplorerPose) => void) | null>(
    null,
  );
  const handleExplorerPoseChange = useCallback((pose: ExplorerPose) => {
    explorerPoseRef.current = pose;
    poseListenerRef.current?.(pose);
  }, []);
  const [virtualMoveCommand, setVirtualMoveCommand] =
    useState<VirtualMoveCommand>(null);
  const [teleportTarget, setTeleportTarget] =
    useState<FirstPersonTeleportTarget | null>(null);

  const updateHorrorRun = useCallback((next: HorrorRunState) => {
    horrorRunRef.current = next;
    setHorrorRun(next);
    (window as unknown as Record<string, unknown>).__HORROR_RUN_STATE__ = next;
  }, []);

  const handleToggleHorrorMode = useCallback(() => {
    const now = Date.now();
    if (horrorRunRef.current.status === "gameover") {
      if (now - gameOverEnteredAtRef.current < 600) return;
      bgmManager.setExternalSuspended(false);
      const next = startHorrorRun(horrorRunRef.current, now);
      updateHorrorRun(next);
      setIsHorrorMode(true);
      if (wasBgmEnabledBeforeGameOverRef.current) {
        bgmManager.play().catch(() => {});
      }
      return;
    }

    if (!isHorrorMode) {
      updateHorrorRun(startHorrorRun(horrorRunRef.current, now));
      setIsHorrorMode(true);
    } else {
      updateHorrorRun(stopHorrorRun(horrorRunRef.current, now));
      setIsHorrorMode(false);
    }
  }, [isHorrorMode, updateHorrorRun]);

  const handleLisetteContactHit = useCallback(
    (hits: number) => {
      const now = Date.now();
      const outcome = recordLisetteHit(horrorRunRef.current, now, hits);
      if (outcome.nextState === horrorRunRef.current) return;
      updateHorrorRun(outcome.nextState);
      if (outcome.didTriggerGameOver) {
        gameOverEnteredAtRef.current = now;
        wasBgmEnabledBeforeGameOverRef.current = bgmManager.getState().isEnabled;
        bgmManager.setExternalSuspended(true);
        bgmManager.pause();
        setIsHorrorMode(false);
      }
    },
    [updateHorrorRun],
  );

  const handleGameOverRetry = useCallback(() => {
    bgmManager.setExternalSuspended(false);
    const next = startHorrorRun(horrorRunRef.current, Date.now());
    updateHorrorRun(next);
    setIsHorrorMode(true);
    if (wasBgmEnabledBeforeGameOverRef.current) {
      bgmManager.play().catch(() => {});
    }
  }, [updateHorrorRun]);

  const handleGameOverReturn = useCallback(() => {
    bgmManager.setExternalSuspended(false);
    const next = clearHorrorGameOver(horrorRunRef.current);
    updateHorrorRun(next);
    setIsHorrorMode(false);
    if (wasBgmEnabledBeforeGameOverRef.current) {
      bgmManager.play().catch(() => {});
    }
  }, [updateHorrorRun]);

  // Keep all background music strictly suspended during Game Over and preload the MP4 on Horror Mode entry
  useEffect(() => {
    const isGameOver = horrorRun.status === "gameover";
    bgmManager.setExternalSuspended(isGameOver);
    if (isGameOver) {
      bgmManager.pause();
    }
  }, [horrorRun.status]);

  useEffect(() => {
    if (isHorrorMode) {
      void preloadGameOverVideo();
    }
  }, [isHorrorMode]);

  // Expose initial diagnostic state on window
  useEffect(() => {
    (window as unknown as Record<string, unknown>).__HORROR_RUN_STATE__ =
      horrorRunRef.current;
  }, []);

  // Keyboard shortcuts: 'H' to toggle Horror Mode (and start/stop survival timer), 'G' to toggle GUI visibility
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName;
      if (
        isRefModalOpen ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        activeTag === "INPUT" ||
        activeTag === "TEXTAREA" ||
        activeTag === "SELECT" ||
        (document.activeElement as HTMLElement | null)?.isContentEditable
      ) {
        return;
      }
      if (e.code === "KeyH" || e.key.toLowerCase() === "h") {
        if (e.repeat) return;
        if (horrorRunRef.current.status !== "gameover") {
          bgmManager.unlockIfEnabled();
        }
        handleToggleHorrorMode();
      } else if (e.code === "KeyG" || e.key.toLowerCase() === "g") {
        if (e.repeat) return;
        setIsGuiVisible((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isRefModalOpen, handleToggleHorrorMode]);

  const handleSelectAtmosphere = useCallback(
    (atm: AtmospherePresetId) => {
      if (horrorRunRef.current.status === "running") {
        updateHorrorRun(stopHorrorRun(horrorRunRef.current, Date.now()));
      }
      setIsHorrorMode(false);
      setAtmosphere(atm);
    },
    [updateHorrorRun],
  );

  const handleSelectPreset = useCallback((id: string) => {
    setActivePresetId(id);
    setVirtualMoveCommand(null);
    if (id === "firstperson") {
      // Player is Goldia in First-Person mode
      setCharacterModelId("goldia");
    }
    if (id === "orthographic") {
      setAtmosphere("blueprint");
    } else if (
      id === "whitebox" ||
      id === "panoramic" ||
      id === "rotunda" ||
      id === "courtyard" ||
      id === "firstperson"
    ) {
      setAtmosphere("dream");
    } else if (id === "shrine") {
      setAtmosphere("sanctuary");
    }
  }, []);

  const handleTeleportFirstPerson = useCallback(
    (worldX: number, worldZ: number, yaw?: number, pitch?: number) => {
      setTeleportTarget((prev) => ({
        worldX,
        worldZ,
        yaw,
        pitch,
        seq: (prev?.seq ?? 0) + 1,
      }));
    },
    [],
  );

  const handleCaptureOfflineRender = useCallback(() => {
    setOfflineRenderTrigger((c) => c + 1);
  }, []);

  const handleSummonChaseWave = useCallback(() => {
    bgmManager.unlockIfEnabled();
    if (horrorRunRef.current.status !== "running") {
      updateHorrorRun(startHorrorRun(horrorRunRef.current, Date.now()));
    }
    setIsHorrorMode(true);
    setSummonWaveTrigger((c) => c + 1);
  }, [updateHorrorRun]);

  const handleOfflineRenderComplete = useCallback((dataUrl: string) => {
    setOfflineRenderUrl(dataUrl);
  }, []);

  return (
    <main
      data-state="playing"
      data-preset={activePresetId}
      data-horror={isHorrorMode ? "on" : "off"}
      data-lang={uiLang}
      data-gui-visible={isGuiVisible ? "true" : "false"}
      data-tile={`${explorerPosition[0]},${explorerPosition[1]}`}
      className="relative w-screen h-screen overflow-hidden bg-[#0d0e1c] select-none"
    >
      {/* Isolated Full-Viewport 3D WebGL Canvas */}
      <MirrorLabyrinthCanvas
        activePresetId={activePresetId}
        atmosphere={atmosphere}
        isHorrorMode={isHorrorMode}
        isHorrorMuted={isHorrorMuted}
        qualityTier={qualityTier}
        showForegroundFrame={showForegroundFrame}
        offlineRenderTrigger={offlineRenderTrigger}
        onOfflineRenderComplete={handleOfflineRenderComplete}
        onExplorerTileChange={setExplorerPosition}
        onExplorerPoseChange={handleExplorerPoseChange}
        onHorrorProximityChange={setHorrorProximity}
        onLisetteContactHit={handleLisetteContactHit}
        isHorrorGameOver={horrorRun.status === "gameover"}
        virtualMoveCommand={virtualMoveCommand}
        teleportTarget={teleportTarget}
        brightness={brightness}
        whiteboxView={whiteboxView}
        clayFinish={clayFinish}
        showWireframeOverlay={showWireframeOverlay}
        showFrontBangs={showFrontBangs}
        turntableAngleDeg={turntableAngleDeg}
        autoRotateTurntable={autoRotateTurntable}
        characterAnimMode={characterAnimMode}
        characterAnimSpeed={characterAnimSpeed}
        showSkeletonOverlay={showSkeletonOverlay}
        characterModelId={characterModelId}
        summonWaveTrigger={summonWaveTrigger}
        mirrorTuning={mirrorTuning}
        bowPlacement={bowPlacement}
        onCharacterVrmStatusChange={setCharacterVrmStatus}
        uiLang={uiLang}
        isGuiVisible={isGuiVisible}
      />

      {/* Top Bar Contract, First-Person HUD & Collapsible Bottom Control Dock */}
      <ControlDock
        uiLang={uiLang}
        onToggleUiLang={() => setUiLang((prev) => toggleUiLanguage(prev))}
        isGuiVisible={isGuiVisible}
        onToggleGuiVisible={() => setIsGuiVisible((v) => !v)}
        characterModelId={characterModelId}
        onSelectCharacterModelId={setCharacterModelId}
        characterVrmStatus={characterVrmStatus}
        activePresetId={activePresetId}
        onSelectPreset={handleSelectPreset}
        atmosphere={atmosphere}
        onSelectAtmosphere={handleSelectAtmosphere}
        isHorrorMode={isHorrorMode}
        onToggleHorrorMode={handleToggleHorrorMode}
        isHorrorMuted={isHorrorMuted}
        onToggleHorrorMuted={() => setIsHorrorMuted((v) => !v)}
        horrorProximity={horrorProximity}
        onSummonChaseWave={handleSummonChaseWave}
        qualityTier={qualityTier}
        onSelectQuality={setQualityTier}
        showForegroundFrame={showForegroundFrame}
        onToggleForegroundFrame={() => setShowForegroundFrame((v) => !v)}
        isCollapsed={isDockCollapsed}
        onToggleCollapse={() => setIsDockCollapsed((v) => !v)}
        onOpenReferenceModal={() => setIsRefModalOpen(true)}
        onCaptureOfflineRender={handleCaptureOfflineRender}
        isRenderingOffline={false}
        explorerPosition={explorerPosition}
        explorerPoseRef={explorerPoseRef}
        poseListenerRef={poseListenerRef}
        virtualMoveCommand={virtualMoveCommand}
        onVirtualMoveChange={setVirtualMoveCommand}
        onTeleportFirstPerson={handleTeleportFirstPerson}
        brightness={brightness}
        onBrightnessChange={setBrightness}
        whiteboxView={whiteboxView}
        onSelectWhiteboxView={handleSelectWhiteboxView}
        clayFinish={clayFinish}
        onSelectClayFinish={setClayFinish}
        showWireframeOverlay={showWireframeOverlay}
        onToggleWireframeOverlay={() => setShowWireframeOverlay((v) => !v)}
        showFrontBangs={showFrontBangs}
        onToggleFrontBangs={() => setShowFrontBangs((v) => !v)}
        turntableAngleDeg={turntableAngleDeg}
        onTurntableAngleChange={(deg) => {
          setAutoRotateTurntable(false);
          setTurntableAngleDeg(deg);
        }}
        autoRotateTurntable={autoRotateTurntable}
        onToggleAutoRotateTurntable={() => setAutoRotateTurntable((v) => !v)}
        showReferenceSheetOverlay={showReferenceSheetOverlay}
        onToggleReferenceSheetOverlay={() =>
          setShowReferenceSheetOverlay((v) => !v)
        }
        characterAnimMode={characterAnimMode}
        onSelectCharacterAnimMode={setCharacterAnimMode}
        characterAnimSpeed={characterAnimSpeed}
        onCharacterAnimSpeedChange={setCharacterAnimSpeed}
        showSkeletonOverlay={showSkeletonOverlay}
        onToggleSkeletonOverlay={() => setShowSkeletonOverlay((v) => !v)}
        mirrorTuning={mirrorTuning}
        onMirrorTuningChange={setMirrorTuning}
        bowPlacement={bowPlacement}
        onBowPlacementChange={handleBowPlacementChange}
        onResetBowPlacement={handleResetBowPlacement}
      />

      {/* Top-Left Survival Timer / Score & 10-Hit Counter */}
      <HorrorScoreTimerHud
        runState={horrorRun}
        isGuiVisible={isGuiVisible}
        isFirstPerson={activePresetId === "firstperson"}
        uiLang={uiLang}
      />

      {/* Fullscreen Game Over Video Overlay (10 Lisette Collisions) */}
      {horrorRun.status === "gameover" && (
        <HorrorGameOverOverlay
          runState={horrorRun}
          uiLang={uiLang}
          onRetry={handleGameOverRetry}
          onReturnToLabyrinth={handleGameOverReturn}
        />
      )}

      {/* Reference Comparison Modal (Reference 1 & Reference 2) */}
      <ReferenceComparisonModal
        isOpen={isRefModalOpen}
        onClose={() => setIsRefModalOpen(false)}
        onSelectPreset={handleSelectPreset}
        uiLang={uiLang}
      />

      {/* Offline Super-Sampled Render Preview & Download Modal */}
      {offlineRenderUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="offline-render-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85"
        >
          <div className="relative w-full max-w-3xl rounded-xl bg-[#111326] border border-white/15 text-slate-100 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
              <div>
                <h2
                  id="offline-render-title"
                  className="text-base font-semibold text-white"
                >
                  {t(UI_TEXT.offlineModalTitle, uiLang)}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {t(UI_TEXT.offlineModalSubtitle, uiLang)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOfflineRenderUrl(null)}
                aria-label="Close Offline Render Preview"
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 bg-[#090a14] flex flex-col items-center gap-4">
              <img
                src={offlineRenderUrl}
                alt="High-Resolution Offline Render of Speculum Noctis Mirror Labyrinth"
                className="w-full max-h-[56vh] object-contain rounded-lg border border-white/10"
              />
              <div className="flex items-center justify-end gap-3 w-full">
                <button
                  type="button"
                  onClick={() => setOfflineRenderUrl(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 rounded-lg transition-colors"
                >
                  {t(UI_TEXT.close, uiLang)}
                </button>
                <a
                  href={offlineRenderUrl}
                  download={`speculum-noctis-${activePresetId}.png`}
                  className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-950 bg-amber-300 hover:bg-amber-200 rounded-lg transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  {t(UI_TEXT.downloadPng, uiLang)}
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
