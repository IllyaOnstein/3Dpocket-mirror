/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Interactive Real-Time Goldia Hair Bow Scale & Placement Tuner (`GoldiaBowTunerPanel.tsx`).
 */

import React, { useState } from "react";
import { Check, Copy, RotateCcw, SlidersHorizontal } from "lucide-react";
import {
  BowPlacementConfig,
  DEFAULT_GOLDIA_BOW_PLACEMENT,
  GOLDIA_BOW_PLACEMENT_LIMITS,
  getBowUniformScaleFactor,
  scaleBowPlacementProportionally,
} from "../maze/goldiaBowAccessory";
import {
  DEFAULT_UI_LANGUAGE,
  UiLanguage,
  UI_TEXT,
  t,
} from "../i18n/translations";

interface GoldiaBowTunerPanelProps {
  placement: BowPlacementConfig;
  onChange: (next: BowPlacementConfig) => void;
  onReset: () => void;
  onClose: () => void;
  uiLang?: UiLanguage;
}

const radToDeg = (rad: number) => Math.round((rad * 180) / Math.PI);

export const GoldiaBowTunerPanel: React.FC<GoldiaBowTunerPanelProps> = ({
  placement,
  onChange,
  onReset,
  onClose,
  uiLang = DEFAULT_UI_LANGUAGE,
}) => {
  const [copied, setCopied] = useState(false);

  const uniformScale = getBowUniformScaleFactor(placement);

  const updateField = <K extends keyof BowPlacementConfig>(
    key: K,
    val: number,
  ) => {
    onChange({
      ...placement,
      [key]: val,
    });
  };

  const handleCopyJson = () => {
    const payload = JSON.stringify(
      {
        scaleX: Number(placement.scaleX.toFixed(3)),
        scaleY: Number(placement.scaleY.toFixed(3)),
        scaleZ: Number(placement.scaleZ.toFixed(3)),
        positionX: Number(placement.positionX.toFixed(3)),
        positionY: Number(placement.positionY.toFixed(3)),
        positionZ: Number(placement.positionZ.toFixed(3)),
        rotationX: Number(placement.rotationX.toFixed(3)),
        rotationY: Number(placement.rotationY.toFixed(3)),
        rotationZ: Number(placement.rotationZ.toFixed(3)),
      },
      null,
      2,
    );
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(payload).catch(() => {});
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <aside
      data-testid="goldia-bow-tuner-panel"
      aria-label={t(UI_TEXT.bowTunerAria, uiLang)}
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed top-14 left-3 z-20 w-[276px] max-h-[calc(100vh-19rem)] overflow-y-auto rounded-xl bg-[#0d0f22]/95 border border-pink-400/35 p-2.5 text-slate-200 shadow-2xl"
    >
      <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-white/10">
        <div className="min-w-0">
          <h2 className="text-xs font-semibold text-pink-200 flex items-center gap-1.5 whitespace-nowrap">
            <SlidersHorizontal className="w-3.5 h-3.5 text-pink-400 shrink-0" />
            <span>{t(UI_TEXT.bowTunerTitle, uiLang)}</span>
          </h2>
          <p className="text-[10px] text-slate-400 whitespace-nowrap">
            {t(UI_TEXT.bowTunerSubtitle, uiLang)}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="reset-bow-placement-btn"
            onClick={onReset}
            title={t(UI_TEXT.bowResetTitle, uiLang)}
            className="px-2 py-0.5 text-[10px] font-medium rounded bg-pink-500/20 hover:bg-pink-500/30 text-pink-200 border border-pink-400/40 transition-colors flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-2.5 h-2.5" />
            {t(UI_TEXT.reset, uiLang)}
          </button>
          <button
            type="button"
            onClick={onClose}
            title={t(UI_TEXT.bowCloseTitle, uiLang)}
            className="px-2 py-0.5 text-[10px] font-medium rounded bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            {t(UI_TEXT.hide, uiLang)}
          </button>
        </div>
      </div>

      {/* 1. Overall Uniform Scale + Proportional Stepper */}
      <div className="mb-1.5 bg-[#14172b] px-2 py-1 rounded-lg border border-pink-400/20">
        <div className="flex items-center justify-between mb-0.5">
          <span className="text-[11px] text-pink-100 font-medium">
            {t(UI_TEXT.bowUniformScale, uiLang)}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              data-testid="bow-scale-down-btn"
              onClick={() =>
                onChange(
                  scaleBowPlacementProportionally(
                    placement,
                    uniformScale * 0.92,
                  ),
                )
              }
              className="px-1.5 py-0 text-[10px] rounded bg-white/10 hover:bg-white/20 text-slate-200 leading-4"
              aria-label="Scale down bow"
            >
              -
            </button>
            <span
              data-testid="val-bow-uniform-scale"
              className="font-mono text-pink-200 text-[10px] tabular-nums min-w-[36px] text-center"
            >
              {uniformScale.toFixed(2)}x
            </span>
            <button
              type="button"
              data-testid="bow-scale-up-btn"
              onClick={() =>
                onChange(
                  scaleBowPlacementProportionally(
                    placement,
                    uniformScale * 1.08,
                  ),
                )
              }
              className="px-1.5 py-0 text-[10px] rounded bg-white/10 hover:bg-white/20 text-slate-200 leading-4"
              aria-label="Scale up bow"
            >
              +
            </button>
          </div>
        </div>
        <input
          type="range"
          data-testid="slider-bow-uniform-scale"
          min="0.50"
          max="1.80"
          step="0.02"
          value={Number(uniformScale.toFixed(2))}
          onChange={(e) =>
            onChange(
              scaleBowPlacementProportionally(
                placement,
                parseFloat(e.target.value),
              ),
            )
          }
          onInput={(e) =>
            onChange(
              scaleBowPlacementProportionally(
                placement,
                parseFloat((e.target as HTMLInputElement).value),
              ),
            )
          }
          className="w-full h-1.5 accent-pink-400 bg-white/20 rounded cursor-pointer block"
          aria-label={t(UI_TEXT.bowUniformScale, uiLang)}
        />
      </div>

      {/* 2. Individual Proportion Ratios (Width / Height / Depth) */}
      <div className="text-[10px] text-slate-400 mb-1 font-medium">
        {t(UI_TEXT.bowProportionSection, uiLang)}
      </div>
      <div className="flex flex-col gap-1 mb-1.5 text-[11px]">
        <div className="bg-[#14172b] px-2 py-1 rounded-lg border border-white/10">
          <div className="flex items-center justify-between mb-0.5">
            <span className="text-slate-200">{t(UI_TEXT.bowScaleX, uiLang)}</span>
            <span
              data-testid="val-bow-scale-x"
              className="font-mono text-pink-200 text-[10px] tabular-nums"
            >
              {placement.scaleX.toFixed(3)}
            </span>
          </div>
          <input
            type="range"
            data-testid="slider-bow-scale-x"
            min={GOLDIA_BOW_PLACEMENT_LIMITS.scaleX.min}
            max={GOLDIA_BOW_PLACEMENT_LIMITS.scaleX.max}
            step="0.002"
            value={placement.scaleX}
            onChange={(e) =>
              updateField("scaleX", parseFloat(e.target.value))
            }
            onInput={(e) =>
              updateField(
                "scaleX",
                parseFloat((e.target as HTMLInputElement).value),
              )
            }
            className="w-full h-1.5 accent-pink-400 bg-white/20 rounded cursor-pointer block"
            aria-label={t(UI_TEXT.bowScaleX, uiLang)}
          />
        </div>

        <div className="bg-[#14172b] px-2 py-1 rounded-lg border border-white/10">
          <div className="flex items-center justify-between mb-0.5">
            <span className="text-slate-200">{t(UI_TEXT.bowScaleY, uiLang)}</span>
            <span
              data-testid="val-bow-scale-y"
              className="font-mono text-pink-200 text-[10px] tabular-nums"
            >
              {placement.scaleY.toFixed(3)}
            </span>
          </div>
          <input
            type="range"
            data-testid="slider-bow-scale-y"
            min={GOLDIA_BOW_PLACEMENT_LIMITS.scaleY.min}
            max={GOLDIA_BOW_PLACEMENT_LIMITS.scaleY.max}
            step="0.002"
            value={placement.scaleY}
            onChange={(e) =>
              updateField("scaleY", parseFloat(e.target.value))
            }
            onInput={(e) =>
              updateField(
                "scaleY",
                parseFloat((e.target as HTMLInputElement).value),
              )
            }
            className="w-full h-1.5 accent-pink-400 bg-white/20 rounded cursor-pointer block"
            aria-label={t(UI_TEXT.bowScaleY, uiLang)}
          />
        </div>

        <div className="bg-[#14172b] px-2 py-1 rounded-lg border border-white/10">
          <div className="flex items-center justify-between mb-0.5">
            <span className="text-slate-200">{t(UI_TEXT.bowScaleZ, uiLang)}</span>
            <span
              data-testid="val-bow-scale-z"
              className="font-mono text-pink-200 text-[10px] tabular-nums"
            >
              {placement.scaleZ.toFixed(3)}
            </span>
          </div>
          <input
            type="range"
            data-testid="slider-bow-scale-z"
            min={GOLDIA_BOW_PLACEMENT_LIMITS.scaleZ.min}
            max={GOLDIA_BOW_PLACEMENT_LIMITS.scaleZ.max}
            step="0.002"
            value={placement.scaleZ}
            onChange={(e) =>
              updateField("scaleZ", parseFloat(e.target.value))
            }
            onInput={(e) =>
              updateField(
                "scaleZ",
                parseFloat((e.target as HTMLInputElement).value),
              )
            }
            className="w-full h-1.5 accent-pink-400 bg-white/20 rounded cursor-pointer block"
            aria-label={t(UI_TEXT.bowScaleZ, uiLang)}
          />
        </div>
      </div>

      {/* 3. Position Offsets */}
      <div className="text-[10px] text-slate-400 mb-1 font-medium">
        {t(UI_TEXT.bowPositionSection, uiLang)}
      </div>
      <div className="flex flex-col gap-1 mb-1.5 text-[11px]">
        <div className="bg-[#14172b] px-2 py-1 rounded-lg border border-white/10">
          <div className="flex items-center justify-between mb-0.5">
            <span className="text-slate-200">{t(UI_TEXT.bowPosX, uiLang)}</span>
            <span
              data-testid="val-bow-pos-x"
              className="font-mono text-amber-200 text-[10px] tabular-nums"
            >
              ±{placement.positionX.toFixed(3)}m
            </span>
          </div>
          <input
            type="range"
            data-testid="slider-bow-pos-x"
            min={GOLDIA_BOW_PLACEMENT_LIMITS.positionX.min}
            max={GOLDIA_BOW_PLACEMENT_LIMITS.positionX.max}
            step="0.002"
            value={placement.positionX}
            onChange={(e) =>
              updateField("positionX", parseFloat(e.target.value))
            }
            onInput={(e) =>
              updateField(
                "positionX",
                parseFloat((e.target as HTMLInputElement).value),
              )
            }
            className="w-full h-1.5 accent-amber-400 bg-white/20 rounded cursor-pointer block"
            aria-label={t(UI_TEXT.bowPosX, uiLang)}
          />
        </div>

        <div className="bg-[#14172b] px-2 py-1 rounded-lg border border-white/10">
          <div className="flex items-center justify-between mb-0.5">
            <span className="text-slate-200">{t(UI_TEXT.bowPosY, uiLang)}</span>
            <span
              data-testid="val-bow-pos-y"
              className="font-mono text-amber-200 text-[10px] tabular-nums"
            >
              {placement.positionY >= 0 ? "+" : ""}
              {placement.positionY.toFixed(3)}m
            </span>
          </div>
          <input
            type="range"
            data-testid="slider-bow-pos-y"
            min={GOLDIA_BOW_PLACEMENT_LIMITS.positionY.min}
            max={GOLDIA_BOW_PLACEMENT_LIMITS.positionY.max}
            step="0.002"
            value={placement.positionY}
            onChange={(e) =>
              updateField("positionY", parseFloat(e.target.value))
            }
            onInput={(e) =>
              updateField(
                "positionY",
                parseFloat((e.target as HTMLInputElement).value),
              )
            }
            className="w-full h-1.5 accent-amber-400 bg-white/20 rounded cursor-pointer block"
            aria-label={t(UI_TEXT.bowPosY, uiLang)}
          />
        </div>

        <div className="bg-[#14172b] px-2 py-1 rounded-lg border border-white/10">
          <div className="flex items-center justify-between mb-0.5">
            <span className="text-slate-200">{t(UI_TEXT.bowPosZ, uiLang)}</span>
            <span
              data-testid="val-bow-pos-z"
              className="font-mono text-amber-200 text-[10px] tabular-nums"
            >
              {placement.positionZ >= 0 ? "+" : ""}
              {placement.positionZ.toFixed(3)}m
            </span>
          </div>
          <input
            type="range"
            data-testid="slider-bow-pos-z"
            min={GOLDIA_BOW_PLACEMENT_LIMITS.positionZ.min}
            max={GOLDIA_BOW_PLACEMENT_LIMITS.positionZ.max}
            step="0.002"
            value={placement.positionZ}
            onChange={(e) =>
              updateField("positionZ", parseFloat(e.target.value))
            }
            onInput={(e) =>
              updateField(
                "positionZ",
                parseFloat((e.target as HTMLInputElement).value),
              )
            }
            className="w-full h-1.5 accent-amber-400 bg-white/20 rounded cursor-pointer block"
            aria-label={t(UI_TEXT.bowPosZ, uiLang)}
          />
        </div>
      </div>

      {/* 4. Orientation Angles (Compact 2-column row) */}
      <div className="text-[10px] text-slate-400 mb-1 font-medium">
        {t(UI_TEXT.bowRotationSection, uiLang)}
      </div>
      <div className="grid grid-cols-2 gap-1.5 mb-2 text-[10px]">
        <div className="bg-[#14172b] px-2 py-1 rounded-lg border border-white/10">
          <div className="flex items-center justify-between mb-0.5">
            <span className="text-slate-200">{t(UI_TEXT.bowRotY, uiLang)}</span>
            <span
              data-testid="val-bow-rot-y"
              className="font-mono text-sky-200 tabular-nums"
            >
              {radToDeg(placement.rotationY)}°
            </span>
          </div>
          <input
            type="range"
            data-testid="slider-bow-rot-y"
            min={GOLDIA_BOW_PLACEMENT_LIMITS.rotationY.min}
            max={GOLDIA_BOW_PLACEMENT_LIMITS.rotationY.max}
            step="0.02"
            value={placement.rotationY}
            onChange={(e) =>
              updateField("rotationY", parseFloat(e.target.value))
            }
            onInput={(e) =>
              updateField(
                "rotationY",
                parseFloat((e.target as HTMLInputElement).value),
              )
            }
            className="w-full h-1.5 accent-sky-400 bg-white/20 rounded cursor-pointer block"
            aria-label={t(UI_TEXT.bowRotY, uiLang)}
          />
        </div>

        <div className="bg-[#14172b] px-2 py-1 rounded-lg border border-white/10">
          <div className="flex items-center justify-between mb-0.5">
            <span className="text-slate-200">{t(UI_TEXT.bowRotZ, uiLang)}</span>
            <span
              data-testid="val-bow-rot-z"
              className="font-mono text-sky-200 tabular-nums"
            >
              {radToDeg(placement.rotationZ)}°
            </span>
          </div>
          <input
            type="range"
            data-testid="slider-bow-rot-z"
            min={GOLDIA_BOW_PLACEMENT_LIMITS.rotationZ.min}
            max={GOLDIA_BOW_PLACEMENT_LIMITS.rotationZ.max}
            step="0.02"
            value={placement.rotationZ}
            onChange={(e) =>
              updateField("rotationZ", parseFloat(e.target.value))
            }
            onInput={(e) =>
              updateField(
                "rotationZ",
                parseFloat((e.target as HTMLInputElement).value),
              )
            }
            className="w-full h-1.5 accent-sky-400 bg-white/20 rounded cursor-pointer block"
            aria-label={t(UI_TEXT.bowRotZ, uiLang)}
          />
        </div>
      </div>

      {/* Footer Actions: Copy Current Config */}
      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/10">
        <button
          type="button"
          data-testid="copy-bow-placement-btn"
          onClick={handleCopyJson}
          className="flex-1 py-1 px-2 rounded-lg bg-[#181c36] hover:bg-[#23284a] border border-pink-400/30 text-[11px] font-medium text-pink-100 flex items-center justify-center gap-1.5 transition-colors"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-300" />
              <span>{t(UI_TEXT.bowCopied, uiLang)}</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 text-pink-300" />
              <span>{t(UI_TEXT.bowCopyValues, uiLang)}</span>
            </>
          )}
        </button>
        <button
          type="button"
          onClick={() => onChange({ ...DEFAULT_GOLDIA_BOW_PLACEMENT })}
          className="py-1 px-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-slate-300 hover:text-white transition-colors"
        >
          {t(UI_TEXT.bowRestoreRecommended, uiLang)}
        </button>
      </div>
    </aside>
  );
};
