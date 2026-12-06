/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Interactive 2D/3D Comparison Modal & Mini-Map Inspector for the Two Reference Images
 * (/assets/aistudio/_______26bd963c.png & /assets/aistudio/map224_d58af068.png)
 */

import React, { useState, useEffect } from "react";
import { X, Eye, Layers, Sparkles } from "lucide-react";
import {
  DEFAULT_UI_LANGUAGE,
  UiLanguage,
  UI_TEXT,
  t,
} from "../i18n/translations";
import { resolveRuntimeAssetUrl } from "../utils/assetUrl";

interface ReferenceComparisonModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectPreset: (presetId: string) => void;
  uiLang?: UiLanguage;
}

export const ReferenceComparisonModal: React.FC<
  ReferenceComparisonModalProps
> = ({ isOpen, onClose, onSelectPreset, uiLang = DEFAULT_UI_LANGUAGE }) => {
  const [activeTab, setActiveTab] = useState<
    "perspective" | "topdown" | "rotunda_cover"
  >("perspective");

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ref-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80"
    >
      <div className="relative w-full max-w-4xl rounded-xl bg-[#111326] border border-white/15 text-slate-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <h2
              id="ref-modal-title"
              className="text-lg font-semibold tracking-tight text-white"
            >
              Pocket Mirror: Goldenertraum — Map224 (Speculum Noctis)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
              {t(UI_TEXT.refModalSubtitle, uiLang)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Reference Comparison"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Segmented Control */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3 bg-[#0b0c19] border-b border-white/10">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#161930] rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab("perspective")}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === "perspective"
                  ? "bg-indigo-500 text-white shadow-sm"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              {t(UI_TEXT.refModalTab1, uiLang)}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("topdown")}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === "topdown"
                  ? "bg-indigo-500 text-white shadow-sm"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              {t(UI_TEXT.refModalTab2, uiLang)}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("rotunda_cover")}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === "rotunda_cover"
                  ? "bg-indigo-500 text-white shadow-sm"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              {t(UI_TEXT.refModalTab3, uiLang)}
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onSelectPreset(
                activeTab === "perspective"
                  ? "panoramic"
                  : activeTab === "topdown"
                    ? "orthographic"
                    : "rotunda",
              );
              onClose();
            }}
            className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Eye className="w-3.5 h-3.5" />
            {t(UI_TEXT.alignCameraBtn, uiLang)}
          </button>
        </div>

        {/* Image Preview */}
        <div className="p-6 bg-[#090a14] flex flex-col items-center">
          {activeTab === "perspective" ? (
            <div className="w-full overflow-hidden rounded-lg border border-white/10 bg-[#0d0e1c]">
              <img
                src={resolveRuntimeAssetUrl("/assets/aistudio/_______26bd963c.png")}
                alt="Reference 1: Elevated 3D Gothic Mirror Labyrinth Panorama"
                referrerPolicy="no-referrer"
                className="w-full max-h-[58vh] object-contain mx-auto"
              />
              <div className="px-4 py-3 bg-[#121428] border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                <span>{t(UI_TEXT.refModalCaption1Left, uiLang)}</span>
                <span className="text-amber-300">
                  {t(UI_TEXT.refModalCaption1Right, uiLang)}
                </span>
              </div>
            </div>
          ) : activeTab === "topdown" ? (
            <div className="w-full overflow-hidden rounded-lg border border-white/10 bg-[#05070c]">
              <img
                src={resolveRuntimeAssetUrl("/assets/aistudio/map224_d58af068.png")}
                alt="Reference 2: Top-Down 79x80 Tile Map224 Blueprint"
                referrerPolicy="no-referrer"
                className="w-full max-h-[58vh] object-contain mx-auto"
              />
              <div className="px-4 py-3 bg-[#121428] border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                <span>{t(UI_TEXT.refModalCaption2Left, uiLang)}</span>
                <span className="text-emerald-300">
                  {t(UI_TEXT.refModalCaption2Right, uiLang)}
                </span>
              </div>
            </div>
          ) : (
            <div className="w-full overflow-hidden rounded-lg border border-white/10 bg-[#040608]">
              <img
                src={resolveRuntimeAssetUrl("/assets/aistudio/_SF_MirrorMaze_Cover_adabf9ad.png")}
                alt="Reference 3: Central Octagonal Mirror Ring (!SF_MirrorMaze_Cover)"
                referrerPolicy="no-referrer"
                className="w-full max-h-[58vh] object-contain mx-auto"
              />
              <div className="px-4 py-3 bg-[#121428] border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                <span>{t(UI_TEXT.refModalCaption3Left, uiLang)}</span>
                <span className="text-amber-300">
                  {t(UI_TEXT.refModalCaption3Right, uiLang)}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
