/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_UI_LANGUAGE,
  toggleUiLanguage,
  t,
  UI_TEXT,
  PRESET_LABELS,
  SPAWN_LABELS,
  MIRROR_PRESET_LABELS,
  WHITEBOX_VIEW_LABELS,
  CLAY_FINISH_LABELS,
  ANIM_MODE_LABELS,
  ATMOSPHERE_LABELS,
  translateWaveDirectionLabel,
} from "./translations";

test("default language is English and toggles cleanly between en and zh", () => {
  assert.equal(DEFAULT_UI_LANGUAGE, "en");
  assert.equal(toggleUiLanguage("en"), "zh");
  assert.equal(toggleUiLanguage("zh"), "en");
});

test("start button and show/hide GUI controls have accurate EN/ZH translations", () => {
  assert.equal(t(UI_TEXT.startButton, "en"), "Start (H)");
  assert.equal(t(UI_TEXT.startButton, "zh"), "开始 (H)");
  assert.match(t(UI_TEXT.startButtonTitle, "en"), /\(Shortcut: H\)/);
  assert.match(t(UI_TEXT.startButtonTitle, "zh"), /\(快捷键: H\)/);
  assert.equal(t(UI_TEXT.showGui, "en"), "Show GUI (G)");
  assert.equal(t(UI_TEXT.showGui, "zh"), "显示界面 (G)");
  assert.equal(t(UI_TEXT.hideGui, "en"), "Hide GUI (G)");
  assert.equal(t(UI_TEXT.hideGui, "zh"), "隐藏界面 (G)");
  assert.match(t(UI_TEXT.showGuiTitle, "en"), /\(Shortcut: G\)/);
  assert.match(t(UI_TEXT.hideGuiTitle, "zh"), /\(快捷键: G\)/);
});

test("every UI_TEXT entry provides non-empty English and Chinese translations", () => {
  for (const [key, pair] of Object.entries(UI_TEXT)) {
    assert.ok(pair.en.trim().length > 0, `Missing EN text for ${key}`);
    assert.ok(pair.zh.trim().length > 0, `Missing ZH text for ${key}`);
  }
});

test("preset, spawn, mirror, whitebox, finish, anim, and atmosphere maps are complete", () => {
  for (const map of [
    SPAWN_LABELS,
    WHITEBOX_VIEW_LABELS,
    CLAY_FINISH_LABELS,
    ANIM_MODE_LABELS,
    ATMOSPHERE_LABELS,
  ]) {
    for (const [k, pair] of Object.entries(map)) {
      assert.ok(pair.en.trim().length > 0, `Missing EN for ${k}`);
      assert.ok(pair.zh.trim().length > 0, `Missing ZH for ${k}`);
    }
  }
  for (const [k, item] of Object.entries(PRESET_LABELS)) {
    assert.ok(item.name.en.trim().length > 0, `Missing preset name EN for ${k}`);
    assert.ok(item.name.zh.trim().length > 0, `Missing preset name ZH for ${k}`);
    assert.ok(item.subtitle.en.trim().length > 0, `Missing preset sub EN for ${k}`);
    assert.ok(item.subtitle.zh.trim().length > 0, `Missing preset sub ZH for ${k}`);
  }
  for (const [k, item] of Object.entries(MIRROR_PRESET_LABELS)) {
    assert.ok(item.label.en.trim().length > 0, `Missing mirror label EN for ${k}`);
    assert.ok(item.label.zh.trim().length > 0, `Missing mirror label ZH for ${k}`);
  }
});

test("translateWaveDirectionLabel translates Chinese corridor labels to English", () => {
  assert.equal(
    translateWaveDirectionLabel("视野前方 · 北侧镜廊", "en"),
    "Ahead · North Mirror Corridor",
  );
  assert.equal(
    translateWaveDirectionLabel("同向东侧镜廊", "en"),
    "East Mirror Corridor",
  );
  assert.equal(
    translateWaveDirectionLabel("视野前方 · 北侧镜廊", "zh"),
    "视野前方 · 北侧镜廊",
  );
  assert.equal(translateWaveDirectionLabel(null, "en"), "Forward Corridor");
});
