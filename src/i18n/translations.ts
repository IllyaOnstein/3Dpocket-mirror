/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Bilingual UI Translation Registry (English default / Simplified Chinese).
 */

export type UiLanguage = "en" | "zh";

export const DEFAULT_UI_LANGUAGE: UiLanguage = "en";

export function toggleUiLanguage(current: UiLanguage): UiLanguage {
  return current === "en" ? "zh" : "en";
}

export interface LocalizedPair {
  en: string;
  zh: string;
}

export function t(pair: LocalizedPair, lang: UiLanguage): string {
  return lang === "zh" ? pair.zh : pair.en;
}

export const PRESET_LABELS: Record<
  string,
  { name: LocalizedPair; shortName: LocalizedPair; subtitle: LocalizedPair }
> = {
  whitebox: {
    name: { en: "Character Whitebox", zh: "角色模型检视" },
    shortName: { en: "Character", zh: "角色检视" },
    subtitle: {
      en: "3D Turnaround · FRONT / SIDE / BACK Sculpt",
      zh: "3D 角色转台 · 正/侧/背三视图检视",
    },
  },
  panoramic: {
    name: { en: "Cinematic Overview", zh: "全景俯瞰" },
    shortName: { en: "Panorama", zh: "全景俯瞰" },
    subtitle: {
      en: "Reference 1 · Elevated Isometric Panorama",
      zh: "参考视角 1 · 高空全景鸟瞰",
    },
  },
  orthographic: {
    name: { en: "Cartographer Blueprint", zh: "地图蓝图俯视" },
    shortName: { en: "Blueprint", zh: "地图蓝图" },
    subtitle: {
      en: "Reference 2 · Map224 Top-Down Alignment",
      zh: "参考视角 2 · Map224 平面蓝图对齐",
    },
  },
  shrine: {
    name: { en: "Rose Mirror Sanctuary", zh: "玫瑰镜之圣殿" },
    shortName: { en: "Rose Shrine", zh: "玫瑰圣殿" },
    subtitle: {
      en: "Rose Altar & Sovereign Throne (-28.0, -31.5)",
      zh: "玫瑰祭坛与女王镜座 (-28.0, -31.5)",
    },
  },
  rotunda: {
    name: { en: "Central Mirror Pavilion", zh: "中央八角镜亭" },
    shortName: { en: "Central Ring", zh: "中央镜亭" },
    subtitle: {
      en: "Central Octagonal Mirror Ring (-2.0, -0.5)",
      zh: "中央八角镜环 (-2.0, -0.5)",
    },
  },
  courtyard: {
    name: { en: "Lower Cloister Plaza", zh: "西南回廊广场" },
    shortName: { en: "Cloister", zh: "回廊广场" },
    subtitle: {
      en: "South-West CircleLisette Sanctuary (-21.0, 15.5)",
      zh: "西南烛光回廊广场 (-21.0, 15.5)",
    },
  },
  firstperson: {
    name: { en: "First-Person Walk", zh: "第一人称漫游" },
    shortName: { en: "1st-Person", zh: "第一人称" },
    subtitle: {
      en: "First-Person Walk · WASD Move · Mouse / Q&E Look",
      zh: "第一人称漫游 · WASD 移动 · 鼠标 / Q&E 环顾",
    },
  },
};

export const SPAWN_LABELS: Record<string, LocalizedPair> = {
  central_pavilion: {
    en: "Central Mirror Pavilion",
    zh: "中央八角镜亭",
  },
  east_gallery: {
    en: "Grand East Mirror Gallery",
    zh: "东侧镜面长廊",
  },
  sanctuary_approach: {
    en: "Rose Sanctuary Altar",
    zh: "玫瑰圣殿祭坛",
  },
  cloister_plaza: {
    en: "Lower Cloister Plaza",
    zh: "西南回廊广场",
  },
  nw_labyrinth: {
    en: "Upper Labyrinth Crossroads",
    zh: "西北迷宫岔路",
  },
};

export const MIRROR_PRESET_LABELS: Record<
  string,
  { label: LocalizedPair; description: LocalizedPair }
> = {
  intuitive: {
    label: { en: "Intuitive Close", zh: "直觉近景 (默认)" },
    description: {
      en: "Removes 2x virtual shrink, aligns eyes & dress naturally",
      zh: "消除2倍虚像缩远，平视对齐双眼与裙摆",
    },
  },
  fullbody: {
    label: { en: "Full-Body Mirror", zh: "全身穿衣镜" },
    description: {
      en: "Steps back slightly to frame head to boots inside the arch",
      zh: "稍退半步，在镜框内完整收入头顶至靴底",
    },
  },
  portrait: {
    label: { en: "Half-Body Portrait", zh: "半身特写" },
    description: {
      en: "Close to the glass to highlight face and Gothic collar",
      zh: "贴近镜面玻璃，突出面部神态与哥特领口",
    },
  },
  optical: {
    label: { en: "1:1 Optical Distance", zh: "1:1 物理远距" },
    description: {
      en: "Raw geometric reflection (2x optical distance, no pull-in)",
      zh: "原始几何反射 (2倍光学视距，不作拉近或下沉)",
    },
  },
};

export const WHITEBOX_VIEW_LABELS: Record<string, LocalizedPair> = {
  faceFront: { en: "Face Front (0°)", zh: "面部正视 (0°)" },
  faceThreeQuarter: { en: "Face 3/4 (38°)", zh: "面部斜侧 (38°)" },
  faceSide: { en: "Face Side (90°)", zh: "面部正侧 (90°)" },
  perspective: { en: "Orbit Full", zh: "全身环绕" },
  front: { en: "Full Front", zh: "全身正视" },
  side: { en: "Full Side", zh: "全身侧视" },
  back: { en: "Full Back", zh: "全身背视" },
};

export const CLAY_FINISH_LABELS: Record<string, LocalizedPair> = {
  painted: { en: "Painted", zh: "全彩" },
  clay: { en: "Clay", zh: "石膏白模" },
  silhouette: { en: "Silhouette", zh: "纯白剪影" },
  wireframe: { en: "Wireframe", zh: "纯线框" },
};

export const ANIM_MODE_LABELS: Record<string, LocalizedPair> = {
  walk: { en: "Walk", zh: "走路 (Walk)" },
  run: { en: "Run", zh: "跑步 (Run)" },
  idle: { en: "Idle", zh: "待机 (Idle)" },
  curtsy: { en: "Curtsy", zh: "提裙礼 (Curtsy)" },
  pose: { en: "Pose", zh: "三视图定姿" },
};

export const ATMOSPHERE_LABELS: Record<string, LocalizedPair> = {
  dream: { en: "Dream Indigo", zh: "幽梦靛蓝" },
  blueprint: { en: "Map224 Teal", zh: "Map224 青冥" },
  sanctuary: { en: "Rose Sanctuary", zh: "玫瑰圣殿" },
};

export function translateWaveDirectionLabel(
  rawLabel: string | null | undefined,
  lang: UiLanguage,
): string {
  if (!rawLabel) {
    return lang === "zh" ? "前方镜廊" : "Forward Corridor";
  }
  if (lang === "zh") return rawLabel;

  const compass = rawLabel.includes("北侧")
    ? "North"
    : rawLabel.includes("南侧")
      ? "South"
      : rawLabel.includes("东侧")
        ? "East"
        : rawLabel.includes("西侧")
          ? "West"
          : "";
  const isAhead = rawLabel.includes("视野前方");
  if (isAhead) {
    return compass
      ? `Ahead · ${compass} Mirror Corridor`
      : "Ahead · Mirror Corridor";
  }
  return compass ? `${compass} Mirror Corridor` : "Mirror Corridor";
}

export const UI_TEXT = {
  // Top-right corner persistent & utility buttons
  showGui: { en: "Show GUI (G)", zh: "显示界面 (G)" },
  hideGui: { en: "Hide GUI (G)", zh: "隐藏界面 (G)" },
  showGuiTitle: {
    en: "Show GUI Controls (Shortcut: G)",
    zh: "显示界面控件 (快捷键: G)",
  },
  hideGuiTitle: {
    en: "Hide GUI Controls (Shortcut: G)",
    zh: "隐藏界面控件 (快捷键: G)",
  },
  langSwitchLabel: { en: "EN / 中文", zh: "中文 / EN" },
  langSwitchTitle: {
    en: "Switch GUI Language to Chinese",
    zh: "切换界面语言为英文 (English)",
  },
  startButton: { en: "Start (H)", zh: "开始 (H)" },
  startButtonTitle: {
    en: "Start / Toggle Abyssal Mirror Horror Mode (Shortcut: H)",
    zh: "开始 / 切换深渊镜面恐怖模式 (快捷键: H)",
  },

  // Top Header
  labyrinthVistasAria: { en: "Labyrinth Vistas", zh: "迷宫视角" },
  playBgmTitle: {
    en: "Play BGM: 19. Chimerical Presence",
    zh: "播放背景音乐: 19. Chimerical Presence",
  },
  pauseBgmTitle: {
    en: "Pause BGM: 19. Chimerical Presence",
    zh: "暂停背景音乐: 19. Chimerical Presence",
  },
  playBgmAria: { en: "Play BGM", zh: "播放音乐" },
  pauseBgmAria: { en: "Pause BGM", zh: "暂停音乐" },
  muteBgmTitle: { en: "Mute BGM", zh: "静音背景音乐" },
  unmuteBgmTitle: { en: "Unmute BGM", zh: "取消背景音乐静音" },
  brightnessShort: { en: "Brightness", zh: "亮度" },
  brightnessColon: { en: "Brightness:", zh: "亮度:" },
  brightnessTitlePrefix: {
    en: "3D Scene Exposure & Brightness",
    zh: "3D 场景曝光与亮度",
  },
  brightnessResetTitle: {
    en: "Reset Default Brightness (100%)",
    zh: "恢复默认亮度 (100%)",
  },
  compareRefViews: { en: "Reference Views", zh: "参考图对比" },

  // VRM loading badge
  loadingCharacterPrefix: { en: "Loading ", zh: "正在载入" },
  loadingCharacterSuffix: { en: " 3D Model...", zh: " 角色 3D 模型..." },
  goldiaDisplayName: { en: "Goldia", zh: "「歌蒂亚」(Goldia)" },
  lisetteDisplayName: { en: "Lisette", zh: "「莉塞特」(Lisette)" },

  // First-Person Explorer HUD
  fpHudAria: {
    en: "First-Person Labyrinth Navigation Controls",
    zh: "第一人称迷宫导航控制",
  },
  fpTitle: { en: "Goldia 1st-Person", zh: "歌蒂亚第一人称" },
  fpLiveMirror: { en: "Live Mirror", zh: "实时倒影" },
  tileLabel: { en: "Tile", zh: "坐标" },
  mirrorTuneBtn: { en: "Mirror Tune", zh: "倒影调节" },
  mirrorTuneBtnTitle: {
    en: "Show/Hide Mirror Reflection Tuner",
    zh: "展开/收起镜面倒影参数调节面板",
  },
  minimapTitle: {
    en: "Click any walkable corridor to step there",
    zh: "点击任意可通行走廊传送至此",
  },
  chasingSuffix: { en: "Chasing", zh: "体追逐" },
  mirrorAnomalyCooldown: {
    en: "Mirror Anomaly Cooldown",
    zh: "镜面异变冷却",
  },
  nextWaveCooldown: {
    en: "Next Mirror Shatter",
    zh: "下波破镜冷却",
  },
  summonChaseNow: {
    en: "Summon Mirror Chase Now",
    zh: "立即触发前方破镜追逐",
  },
  summonChaseDock: {
    en: "Summon Mirror Chase",
    zh: "召唤破镜追逐",
  },
  summonChaseTitle: {
    en: "Immediately summon 2-3 Lisette clones from mirrors in your forward direction",
    zh: "立即在前方视野镜面召唤 2-3 体莉塞特破镜追逐",
  },
  startingLocations: { en: "Starting Locations:", zh: "起始传送点:" },
  fpControlHint: {
    en: "WASD / Arrows walk · Mouse look · Scroll wheel zoom (Click locks 360°)",
    zh: "WASD / 方向键移动 · 鼠标环顾 · 滚轮缩放视角（点击锁定360°）",
  },
  turnLeftAria: { en: "Turn Left (Q)", zh: "左转 (Q)" },
  walkForwardAria: { en: "Walk Forward (W)", zh: "前进 (W)" },
  turnRightAria: { en: "Turn Right (E)", zh: "右转 (E)" },
  strafeLeftAria: { en: "Strafe Left (A)", zh: "左移 (A)" },
  walkBackwardAria: { en: "Walk Backward (S)", zh: "后退 (S)" },
  strafeRightAria: { en: "Strafe Right (D)", zh: "右移 (D)" },

  // Mirror Reflection Tuner Panel
  mirrorTunerAria: {
    en: "Mirror Reflection Parameter Tuner",
    zh: "镜面倒影效果参数调节",
  },
  mirrorTunerTitle: { en: "Mirror Reflection Tuner", zh: "镜面倒影参数调节" },
  mirrorTunerSubtitle: {
    en: "Tune mirror distance, height, scale & eye level",
    zh: "实时微调镜中远近、高低、体型与视线",
  },
  reset: { en: "Reset", zh: "重置" },
  hide: { en: "Hide", zh: "收起" },
  resetMirrorTitle: {
    en: "Restore default intuitive close-up parameters",
    zh: "恢复默认直觉近景参数",
  },
  collapsePanelTitle: { en: "Collapse panel", zh: "收起面板" },
  quickPresets: { en: "Quick Presets:", zh: "快捷预设:" },
  sliderDistanceRatio: {
    en: "Mirror Distance Ratio (Closer Left)",
    zh: "镜中远近比例 (越左越近)",
  },
  sliderVerticalOffset: {
    en: "Vertical Offset (Lower Negative)",
    zh: "镜中上下高度 (负值下沉)",
  },
  sliderCharacterScale: {
    en: "Character Scale",
    zh: "角色体型缩放 (模型大小)",
  },
  sliderEyeHeight: {
    en: "First-Person Eye Height",
    zh: "第一人称视线高度",
  },
  sliderDepthOffset: {
    en: "Depth Offset (m)",
    zh: "前后深度微调 (米)",
  },
  sliderLateralOffset: {
    en: "Lateral Offset (m)",
    zh: "左右水平偏移 (米)",
  },

  // Goldia Bow Tuner Panel
  bowTunerAria: {
    en: "Hair Bow Scale & Placement Tuner",
    zh: "蝴蝶结比例与位置实时调节",
  },
  bowTunerTitle: { en: "Hair Bow Scale & Pos", zh: "蝴蝶结比例与位置" },
  bowTunerSubtitle: {
    en: "Mirrored left/right · Auto-saved",
    zh: "左右双侧同步生效 · 自动保存",
  },
  bowResetTitle: {
    en: "Restore default bow scale and placement",
    zh: "恢复默认蝴蝶结比例与位置",
  },
  bowCloseTitle: {
    en: "Collapse bow tuner panel",
    zh: "收起蝴蝶结调节面板",
  },
  bowUniformScale: { en: "Uniform Scale", zh: "整体等比缩放" },
  bowProportionSection: {
    en: "Dimensions (Scale):",
    zh: "长宽厚比例 (Scale):",
  },
  bowScaleX: { en: "Width (X)", zh: "横向宽度 (X)" },
  bowScaleY: { en: "Height (Y · Ribbon Tails)", zh: "纵向高度 (Y · 垂尾长短)" },
  bowScaleZ: { en: "Depth (Z · Fullness)", zh: "前后厚度 (Z · 立体饱满度)" },
  bowPositionSection: { en: "Placement (Position):", zh: "佩戴位置 (Position):" },
  bowPosX: { en: "Lateral Spread (X)", zh: "左右外展间距 (X)" },
  bowPosY: { en: "Vertical Height (Y)", zh: "上下高度 (Y · 眼眉↔耳颊)" },
  bowPosZ: { en: "Depth Offset (Z)", zh: "前后深度 (Z · 靠前↔靠后)" },
  bowRotationSection: { en: "Tilt Angle (Rotation):", zh: "贴合角度 (Rotation):" },
  bowRotY: { en: "Yaw", zh: "外偏 Yaw" },
  bowRotZ: { en: "Roll", zh: "侧斜 Roll" },
  bowCopied: { en: "Values Copied", zh: "已复制参数" },
  bowCopyValues: { en: "Copy Values", zh: "复制当前数值" },
  bowRestoreRecommended: { en: "Recommended", zh: "恢复推荐" },

  // Character Reference Sheet Card
  refSheetGoldiaTitle: {
    en: "Goldia VRM 1.0 & Reference Sheet",
    zh: "「歌蒂亚」(Goldia) VRM 1.0 角色模型与原画对照",
  },
  refSheetLisetteTitle: {
    en: "Lisette VRM 1.0 & Reference Sheet",
    zh: "「莉塞特」(Lisette) VRM 1.0 角色模型与原画对照",
  },
  refSheetGoldiaSubtitle: {
    en: "Loaded Goldia VRM 1.0 (SpringBone physics & 25-bone gait)",
    zh: "已载入歌蒂亚 VRM 1.0 模型 (含 SpringBone 物理与 25 骨骼步态重定向)",
  },
  refSheetLisetteSubtitle: {
    en: "Loaded Lisette VRM 1.0 (SpringBone physics & 25-bone gait)",
    zh: "已载入莉塞特 VRM 1.0 模型 (含 SpringBone 物理与 25 骨骼步态重定向)",
  },
  refTab34: { en: "3/4 Red-Line", zh: "斜侧红线(图3)" },
  refTabSide: { en: "Side Red-Line", zh: "正侧红线(图4)" },
  refTabFront: { en: "Front Base", zh: "正视基准(图1)" },
  refTabTurnaround: { en: "Turnaround", zh: "全身三视图" },
  refTip34: {
    en: "Notes: Recessed orbits · Smooth cheek · Low baby-fat center",
    zh: "要点: 眼窝微收 · 颧骨不凸 · 婴儿肥重心低",
  },
  refTipSide: {
    en: "Notes: Glabella dip · Petite upturned nose · Crisp jawline",
    zh: "要点: 山根凹陷 · 挺翘小鼻 · 清晰上扬下颌底线",
  },
  refTipFront: {
    en: "Notes: Youthful heart-shaped chin · Amethyst eye alignment",
    zh: "要点: 幼态圆润心形下颌 · 紫晶眼贴合度100%",
  },
  refTipGoldia: {
    en: "Goldia Turnaround: Curled bangs · Twin pink ribbons · Layered curls",
    zh: "歌蒂亚三视图: 齐碎内扣微卷刘海 · 耳侧双粉红蝶结 · 华丽千层大波浪发瀑",
  },
  refTipLisette: {
    en: "Height: 1.84m · 25-Bone Hierarchical Rig",
    zh: "身高: 1.84m · 25骨骼层级绑骨",
  },
  inspectFaceNoBangs: { en: "Inspect Face (No Bangs)", zh: "切换露脸检视" },
  restoreFrontBangs: { en: "Restore Front Bangs", zh: "恢复前发刘海" },

  // Bottom Control Dock
  showControls: { en: "Show Controls", zh: "显示控制栏" },
  hideControls: { en: "Hide Controls", zh: "收起控制栏" },
  vistaColon: { en: "Vista:", zh: "视角:" },
  paletteColon: { en: "Palette:", zh: "氛围:" },
  characterColon: { en: "Character:", zh: "角色:" },
  goldiaChip: {
    en: "Goldia (VRM) · Player",
    zh: "歌蒂亚 (Goldia · VRM) · 玩家主角",
  },
  lisetteChip: {
    en: "Lisette (VRM) · Pursuer",
    zh: "莉塞特 (Lisette · VRM) · 镜中追逐者",
  },
  viewColon: { en: "View:", zh: "视角:" },
  finishColon: { en: "Finish:", zh: "材质:" },
  bangsShown: { en: "Bangs: Shown", zh: "刘海: 显示" },
  bangsHidden: { en: "Face Inspect (No Bangs)", zh: "露脸检视 (无刘海)" },
  wireframeOn: { en: "Wireframe: On", zh: "线框: 开" },
  wireframeOff: { en: "Wireframe: Off", zh: "线框: 关" },
  autoRotateOn: { en: "Spin: On", zh: "自转: 开" },
  autoRotateOff: { en: "Spin: Off", zh: "自转: 关" },
  angleColon: { en: "Angle:", zh: "角度:" },
  refSheetShown: { en: "Ref Sheet: Shown", zh: "参考图: 显示" },
  refSheetHidden: { en: "Ref Sheet: Hidden", zh: "参考图: 隐藏" },
  bowTunerOn: { en: "Bow Tuner: On", zh: "蝴蝶结调参: 开" },
  bowTunerOff: { en: "Bow Tuner: Off", zh: "蝴蝶结调参: 关" },
  boneRigColon: {
    en: "25-Bone Rig:",
    zh: "骨骼动作 (25-Bone Rig):",
  },
  animSpeedColon: { en: "Gait Speed:", zh: "步频速率:" },
  skeletonOn: { en: "Skeleton: On (25 Joints)", zh: "骨骼显示: 开 (25关节)" },
  skeletonOff: { en: "Skeleton: Off", zh: "骨骼显示: 关" },
  renderModeColon: { en: "Render Mode:", zh: "渲染模式:" },
  audioMuted: { en: "Muted", zh: "已静音" },
  audioOn: { en: "Audio On", zh: "音效开启" },
  bgmPlaying: { en: "BGM: Playing", zh: "BGM: 播放中" },
  bgmPaused: { en: "BGM: Paused", zh: "BGM: 已暂停" },
  exitFirstPerson: { en: "Exit First-Person Walk", zh: "退出第一人称" },
  enterFirstPerson: {
    en: "Walk in Labyrinth (1st-Person)",
    zh: "第一人称漫游",
  },
  foregroundMirrorsOn: { en: "Foreground Mirrors: On", zh: "前景镜框: 开" },
  foregroundMirrorsOff: { en: "Foreground Mirrors: Off", zh: "前景镜框: 关" },
  pulseLabel: { en: "Pulse", zh: "心率" },
  offlineRenderBtn: {
    en: "Offline High-Res Render",
    zh: "离线高清渲染",
  },
  offlineRenderingBtn: {
    en: "Rendering 4K Frame...",
    zh: "正在渲染 4K...",
  },

  // Reference Comparison Modal
  refModalSubtitle: {
    en: "79 × 80 Grid · 1,568 Walkable Corridor Tiles · 197 Standing Mirror Units · 8 Central Baroque Mirrors",
    zh: "79 × 80 网格 · 1,568 个可通行走廊格 · 197 面立式镜体 · 8 面中央巴洛克巨镜",
  },
  refModalTab1: { en: "Reference 1 · 3D Panorama", zh: "参考图 1 · 3D 全景" },
  refModalTab2: {
    en: "Reference 2 · Map224 Blueprint",
    zh: "参考图 2 · Map224 蓝图",
  },
  refModalTab3: {
    en: "Reference 3 · Central Mirror Ring",
    zh: "参考图 3 · 中央八角镜环",
  },
  alignCameraBtn: {
    en: "Align 3D Camera to This View",
    zh: "将 3D 摄像机对齐此视角",
  },
  refModalCaption1Left: {
    en: "Focal Landmarks: Upper-Left Rose Mirror Sanctuary · Central Octagonal Mirror Ring · Lower-Left Cloister Courtyard",
    zh: "核心地标: 左上玫瑰镜殿 · 中央八角镜环 · 左下回廊广场",
  },
  refModalCaption1Right: {
    en: "Foreground Giant Gothic Framing Mirrors & Volumetric God-Rays",
    zh: "前景哥特巨型框景镜与体积圣光",
  },
  refModalCaption2Left: {
    en: "Exact 3792 × 3840px (79 × 80 Tiles @ 48px) Digital Cartography",
    zh: "精确 3792 × 3840px (79 × 80 格 @ 48px) 数字地图拓扑",
  },
  refModalCaption2Right: {
    en: "1:1 Checkered Diamond Bridges · Mossy Terraces · 197 Standing Mirrors",
    zh: "1:1 菱格棋盘廊桥 · 苔藓平台 · 197 面立镜",
  },
  refModalCaption3Left: {
    en: "8 Inward-Facing Baroque Mirrors (N/NW/NE/W/E Reflective Front · SW/S/SE Dark Wood Back)",
    zh: "8 面朝内巴洛克巨镜 (北/西北/东北/西/东反射面 · 西南/南/东南暗木背板)",
  },
  refModalCaption3Right: {
    en: "45° Harlequin Diamond Floor · Chipped Stone Edges · 11 Crimson Taper Candles",
    zh: "45° 菱格大理石地面 · 残缺石阶边缘 · 11 支绯红长烛",
  },

  // Offline Render Modal & Error Boundary
  offlineModalTitle: {
    en: "Offline High-Resolution Super-Sampled Render Complete",
    zh: "离线超采样高清渲染完成",
  },
  offlineModalSubtitle: {
    en: "Rendered with multi-sample anti-aliasing and full studio PBR reflections",
    zh: "已完成多重采样抗锯齿与完整工作室 PBR 反射渲染",
  },
  close: { en: "Close", zh: "关闭" },
  downloadPng: { en: "Download PNG", zh: "下载 PNG" },
  errorBoundaryTitle: {
    en: "Speculum Noctis — 3D Viewport Reset Required",
    zh: "Speculum Noctis — 需要重置 3D 视口",
  },
  errorBoundaryFallback: {
    en: "The browser WebGL context encountered an interruption.",
    zh: "浏览器 WebGL 渲染上下文发生中断。",
  },
  reload3dLabyrinth: {
    en: "Reload 3D Labyrinth",
    zh: "重新载入 3D 迷宫",
  },

  // Canvas Overlays
  mouseLookLockedPrefix: {
    en: "3D Mouse Look Locked · Move mouse to look 360° · Press",
    zh: "3D 鼠标视角已锁定 · 移动鼠标 360° 环顾 · 按",
  },
  mouseLookLockedSuffix: {
    en: "or Right-Click to unlock cursor",
    zh: "或右键解锁光标",
  },
  mouseLookUnlockedPrefix: {
    en: "Move mouse to look around ·",
    zh: "移动鼠标环顾四周 ·",
  },
  mouseLookUnlockedAction: {
    en: "Click viewport to lock 360° mouse",
    zh: "点击画面锁定 360° 鼠标视角",
  },
  mouseLookUnlockedSuffix: {
    en: "(ESC or Right-Click unlocks)",
    zh: "(按 ESC 或右键解锁)",
  },
  loadingTitleSub: {
    en: "Pocket Mirror · Speculum Noctis 3D Labyrinth",
    zh: "Pocket Mirror · 黄金之梦 3D 镜之迷宫",
  },
  loadingDesc: {
    en: "Weaving mirror corridors, stained glass & luminous shaders...",
    zh: "正在编织千镜回廊、彩色花窗与微光材质...",
  },
  errorOverlayTitle: {
    en: "Labyrinth Load Notice",
    zh: "迷宫载入提示",
  },
  errorOverlayReload: {
    en: "Reload 3D Labyrinth",
    zh: "重新载入 3D 迷宫",
  },
} as const;
