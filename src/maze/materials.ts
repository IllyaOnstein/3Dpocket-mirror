/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * High-Fidelity Procedural Texture & Shader Material Library for the 3D Dream Mirror Labyrinth.
 * Zero external image/404 dependencies — all textures are generated via HTML5 2D Canvas and GLSL.
 */

import * as THREE from "three";
import { resolveRuntimeAssetUrl } from "../utils/assetUrl";

export interface Map224FloorTextures {
  controlMap: THREE.Texture;
  diamondAlbedo: THREE.Texture;
  diamondDetail: THREE.Texture;
  cobbleAlbedo: THREE.Texture;
  cobbleDetail: THREE.Texture;
  cracksAtlas: THREE.Texture;
}

const MAP224_FLOOR_TEX_URLS = {
  controlMap: "/assets/textures/map224_floor_control.png",
  diamondAlbedo: "/assets/textures/map224_diamond_albedo.png",
  diamondDetail: "/assets/textures/map224_diamond_detail.png",
  cobbleAlbedo: "/assets/textures/map224_cobble_albedo.png",
  cobbleDetail: "/assets/textures/map224_cobble_detail.png",
  cracksAtlas: "/assets/textures/map224_cracks.png",
} as const;

export async function loadMap224FloorTextures(): Promise<Map224FloorTextures | null> {
  const loader = new THREE.TextureLoader();
  try {
    const [
      controlMap,
      diamondAlbedo,
      diamondDetail,
      cobbleAlbedo,
      cobbleDetail,
      cracksAtlas,
    ] = await Promise.all([
      loader.loadAsync(resolveRuntimeAssetUrl(MAP224_FLOOR_TEX_URLS.controlMap)),
      loader.loadAsync(resolveRuntimeAssetUrl(MAP224_FLOOR_TEX_URLS.diamondAlbedo)),
      loader.loadAsync(resolveRuntimeAssetUrl(MAP224_FLOOR_TEX_URLS.diamondDetail)),
      loader.loadAsync(resolveRuntimeAssetUrl(MAP224_FLOOR_TEX_URLS.cobbleAlbedo)),
      loader.loadAsync(resolveRuntimeAssetUrl(MAP224_FLOOR_TEX_URLS.cobbleDetail)),
      loader.loadAsync(resolveRuntimeAssetUrl(MAP224_FLOOR_TEX_URLS.cracksAtlas)),
    ]);

    controlMap.colorSpace = THREE.NoColorSpace;
    controlMap.wrapS = THREE.ClampToEdgeWrapping;
    controlMap.wrapT = THREE.ClampToEdgeWrapping;
    controlMap.minFilter = THREE.LinearFilter;
    controlMap.magFilter = THREE.LinearFilter;
    controlMap.generateMipmaps = false;

    for (const tex of [diamondAlbedo, cobbleAlbedo]) {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
    }

    for (const tex of [diamondDetail, cobbleDetail, cracksAtlas]) {
      tex.colorSpace = THREE.NoColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
    }

    return {
      controlMap,
      diamondAlbedo,
      diamondDetail,
      cobbleAlbedo,
      cobbleDetail,
      cracksAtlas,
    };
  } catch (err) {
    console.warn("Falling back to procedural floor canvas textures:", err);
    return null;
  }
}

export function disposeMap224FloorTextures(
  textures: Map224FloorTextures | null | undefined,
): void {
  if (!textures) return;
  textures.controlMap.dispose();
  textures.diamondAlbedo.dispose();
  textures.diamondDetail.dispose();
  textures.cobbleAlbedo.dispose();
  textures.cobbleDetail.dispose();
  textures.cracksAtlas.dispose();
}

export interface LabyrinthMaterials {
  checkeredMarble: THREE.MeshStandardMaterial;
  rotundaFloor: THREE.MeshStandardMaterial;
  mossySlate: THREE.MeshStandardMaterial;
  shrineMarble: THREE.MeshStandardMaterial;
  gildedGold: THREE.MeshStandardMaterial;
  goldenRose: THREE.MeshStandardMaterial;
  antiqueGoldBack: THREE.MeshStandardMaterial;
  antiqueBronze: THREE.MeshStandardMaterial;
  mirrorGlass: THREE.MeshStandardMaterial;
  mirrorBacking: THREE.MeshStandardMaterial;
  shrineMirrorGlass: THREE.MeshStandardMaterial;
  gothicMasonry: THREE.MeshStandardMaterial;
  stainedGlass: THREE.MeshStandardMaterial;
  crimsonVelvet: THREE.MeshStandardMaterial;
  candleWax: THREE.MeshStandardMaterial;
  sanctuaryCandleWax: THREE.MeshStandardMaterial;
  candleFlame: THREE.MeshBasicMaterial;
  greenCandleFlame: THREE.MeshBasicMaterial;
  sanctuaryCandleFlame: THREE.MeshBasicMaterial;
  candleHaloSprite: THREE.SpriteMaterial;
  greenCandleHaloSprite: THREE.SpriteMaterial;
  lanternGlow: THREE.MeshBasicMaterial;
  wroughtIron: THREE.MeshStandardMaterial;
  roseCrystal: THREE.MeshStandardMaterial;
  godRay: THREE.ShaderMaterial;
  starryNebulaSky: THREE.MeshBasicMaterial;
  starryNebulaDome: THREE.ShaderMaterial;
  nebulaCloudVeil: THREE.ShaderMaterial;
  starSparklePoints: THREE.ShaderMaterial;
  setHorrorMode: (enabled: boolean, terrorLevel?: number) => void;
  setAtmosphereVisuals: (
    tintRgb: readonly [number, number, number],
    brightnessMultiplier: number,
  ) => void;
  setDynamicLightEffects: (
    godRayOpacityScale: number,
    candleHaloOpacity: number,
  ) => void;
  setFloorKit3DMode: (enabled: boolean) => void;
  updateUniforms: (elapsedTime: number) => void;
  dispose: () => void;
}

/**
 * Universal cross-browser rounded rectangle path helper ensuring compatibility
 * even on WebViews or browsers without native CanvasRenderingContext2D.roundRect.
 */
function safeRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  if (typeof (ctx as unknown as { roundRect?: Function }).roundRect === "function") {
    (ctx as unknown as { roundRect: Function }).roundRect(x, y, w, h, r);
  } else {
    const radius = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
  }
}

/**
 * Generates a 512x512 Harlequin Diamond Checkered Marble texture matching the reference images:
 * - Pale iridescent pearl/ice-mint tiles (#dce8f7 - #eef8ff) with subtle marble veining
 * - Deep obsidian-teal slate tiles (#121828 - #1b2438) with authentic inset double-bevel diamond borders
 */
function createCheckeredMarbleTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext("2d")!;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d")!;

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext("2d")!;

  // Base fill
  ctx.fillStyle = "#141a2c";
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#c0c0c0";
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = "#353535";
  rCtx.fillRect(0, 0, size, size);

  // Draw 4x4 diamond harlequin grid per tile
  const gridN = 4;
  const step = size / gridN;

  for (let gy = -1; gy <= gridN; gy++) {
    for (let gx = -1; gx <= gridN; gx++) {
      const cx = (gx + 0.5) * step;
      const cy = (gy + 0.5) * step;
      const half = step * 0.5;

      // 1. Light Pearl/Ice-Mint Diamond Tile
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx, cy - half);
      ctx.lineTo(cx + half, cy);
      ctx.lineTo(cx, cy + half);
      ctx.lineTo(cx - half, cy);
      ctx.closePath();

      const grad = ctx.createLinearGradient(
        cx - half,
        cy - half,
        cx + half,
        cy + half,
      );
      if ((gx + gy) % 2 === 0) {
        grad.addColorStop(0, "#e2f0f7");
        grad.addColorStop(0.5, "#d2e2f2");
        grad.addColorStop(1, "#c0d2ea");
      } else {
        grad.addColorStop(0, "#dae8f5");
        grad.addColorStop(0.5, "#cbd9ec");
        grad.addColorStop(1, "#b8c8e2");
      }
      ctx.fillStyle = grad;
      ctx.fill();

      // Subtle inner bevel highlight on light diamond
      const innerL = half * 0.78;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.42)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy - innerL);
      ctx.lineTo(cx + innerL, cy);
      ctx.lineTo(cx, cy + innerL);
      ctx.lineTo(cx - innerL, cy);
      ctx.closePath();
      ctx.stroke();

      // Subtle marble vein
      ctx.strokeStyle = "rgba(115, 145, 175, 0.28)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - half * 0.6, cy - half * 0.2);
      ctx.quadraticCurveTo(
        cx,
        cy + half * 0.15,
        cx + half * 0.55,
        cy - half * 0.1,
      );
      ctx.stroke();

      // Grout border
      ctx.strokeStyle = "#0b101d";
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.restore();

      // 2. Dark Obsidian-Teal Diamond Tile with Inset Bevel Outline (matching _SF_MirrorMaze_Cover)
      const dcx = gx * step;
      const dcy = gy * step;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(dcx, dcy - half);
      ctx.lineTo(dcx + half, dcy);
      ctx.lineTo(dcx, dcy + half);
      ctx.lineTo(dcx - half, dcy);
      ctx.closePath();
      const dGrad = ctx.createLinearGradient(
        dcx - half,
        dcy - half,
        dcx + half,
        dcy + half,
      );
      dGrad.addColorStop(0, "#1d2b3a");
      dGrad.addColorStop(0.5, "#141f2c");
      dGrad.addColorStop(1, "#0d1520");
      ctx.fillStyle = dGrad;
      ctx.fill();
      ctx.strokeStyle = "#080c14";
      ctx.lineWidth = 3.5;
      ctx.stroke();

      // Inset bevel diamond inside dark tile
      const innerD = half * 0.72;
      ctx.strokeStyle = "rgba(110, 155, 175, 0.26)";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(dcx, dcy - innerD);
      ctx.lineTo(dcx + innerD, dcy);
      ctx.lineTo(dcx, dcy + innerD);
      ctx.lineTo(dcx - innerD, dcy);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();

      // Bump map grout grooves
      bCtx.save();
      bCtx.beginPath();
      bCtx.moveTo(cx, cy - half);
      ctx.lineTo(cx + half, cy);
      bCtx.lineTo(cx + half, cy);
      bCtx.lineTo(cx, cy + half);
      bCtx.lineTo(cx - half, cy);
      bCtx.closePath();
      bCtx.fillStyle = "#e8e8e8";
      bCtx.fill();
      bCtx.strokeStyle = "#202020";
      bCtx.lineWidth = 5;
      bCtx.stroke();
      bCtx.restore();

      // Roughness map (polished marble centers, rougher grout)
      rCtx.save();
      rCtx.beginPath();
      rCtx.moveTo(cx, cy - half);
      rCtx.lineTo(cx + half, cy);
      rCtx.lineTo(cx, cy + half);
      rCtx.lineTo(cx - half, cy);
      rCtx.closePath();
      rCtx.fillStyle = "#222222";
      rCtx.fill();
      rCtx.strokeStyle = "#b0b0b0";
      rCtx.lineWidth = 5;
      rCtx.stroke();
      rCtx.restore();
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, bumpMap, roughnessMap };
}

/**
 * Generates a bespoke 1024x1024 texture for the Central Mirror Circle (`_SF_MirrorMaze_Cover_adabf9ad.png`):
 * - Outer ring: dark cracked mossy cobblestone slabs with deep mortar crevices
 * - Inner octagon: 45-degree diagonal Harlequin diamond tiles (pale ice-mint/ivory & dark obsidian-teal with inner bevels)
 * - Authentic broken/fractured edge tiles at NE, W, SW, SE where dark cracked stone shows through!
 */
function createRotundaFloorTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  const bCanvas = document.createElement("canvas");
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext("2d")!;

  // 1. Fill entire disk with dark cracked cobblestone / mossy slate background
  ctx.fillStyle = "#0e1719";
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#303030";
  bCtx.fillRect(0, 0, size, size);

  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Draw weathered stone slabs across the whole canvas
  const stoneN = 16;
  const stoneStep = size / stoneN;
  for (let r = 0; r < stoneN; r++) {
    for (let c = 0; c < stoneN; c++) {
      const sx = c * stoneStep + (r % 2 === 0 ? 0 : stoneStep * 0.4);
      const sy = r * stoneStep;
      const sw = stoneStep * (0.86 + rand() * 0.12);
      const sh = stoneStep * (0.84 + rand() * 0.12);
      const dist = Math.hypot(
        (sx + sw * 0.5 - size * 0.5) / (size * 0.5),
        (sy + sh * 0.5 - size * 0.5) / (size * 0.5),
      );
      const l = Math.max(8, Math.round((24 - dist * 12) + rand() * 7));
      ctx.fillStyle = `hsl(${182 + (rand() - 0.5) * 18}, 32%, ${l}%)`;
      ctx.beginPath();
      safeRoundRect(ctx, sx + 2, sy + 2, sw - 4, sh - 4, 6);
      ctx.fill();
      ctx.strokeStyle = "#060b0c";
      ctx.lineWidth = 3;
      ctx.stroke();

      // Cracks inside stone slab
      ctx.strokeStyle = "rgba(5, 10, 12, 0.65)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sx + sw * 0.2, sy + sh * 0.3);
      ctx.lineTo(sx + sw * 0.55, sy + sh * 0.6);
      ctx.lineTo(sx + sw * 0.8, sy + sh * 0.45);
      ctx.stroke();
    }
  }

  // 2. Clip to the inner Octagonal / Irregular Harlequin Diamond Floor (with authentic chipped notches at NE, W, SW, SE)
  const center = size * 0.5;
  const innerRadius = size * 0.355;

  // Broken edge notches matching `_SF_MirrorMaze_Cover_adabf9ad.png`
  const brokenZones = [
    { x: center + innerRadius * 0.52, y: center - innerRadius * 0.68, r: 46 }, // NE broken tile
    { x: center - innerRadius * 0.88, y: center - innerRadius * 0.08, r: 42 }, // W broken edge
    { x: center + innerRadius * 0.48, y: center + innerRadius * 0.52, r: 44 }, // SE inner broken tile
    { x: center - innerRadius * 0.45, y: center + innerRadius * 0.72, r: 40 }, // SW broken edge
    { x: center + innerRadius * 0.82, y: center + innerRadius * 0.15, r: 38 }, // E broken edge
  ];

  // Draw 45-degree diamond harlequin grid inside the octagon
  const dStep = 74; // matches ~9.5 diamonds across the inner ring as in _SF_MirrorMaze_Cover
  const half = dStep * 0.5;
  const range = 8;

  for (let gy = -range; gy <= range; gy++) {
    for (let gx = -range; gx <= range; gx++) {
      // Two interleaved diamond lattices: (gx + 0.5, gy + 0.5) = Light Ivory-Mint, (gx, gy) = Dark Obsidian-Teal
      const pairs: { cx: number; cy: number; isLight: boolean }[] = [
        {
          cx: center + (gx + 0.5) * dStep,
          cy: center + (gy + 0.5) * dStep,
          isLight: true,
        },
        {
          cx: center + gx * dStep,
          cy: center + gy * dStep,
          isLight: false,
        },
      ];

      for (const { cx, cy, isLight } of pairs) {
        const dx = cx - center;
        const dy = cy - center;
        // Octagonal distance metric
        const octDist = Math.max(
          Math.abs(dx),
          Math.abs(dy),
          (Math.abs(dx) + Math.abs(dy)) * 0.7071,
        );
        if (octDist > innerRadius) continue;

        // Check if this diamond falls inside one of the authentic broken-tile notches
        const isBroken = brokenZones.some(
          (bz) => Math.hypot(cx - bz.x, cy - bz.y) < bz.r,
        );
        if (isBroken) continue;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cx, cy - half);
        ctx.lineTo(cx + half, cy);
        ctx.lineTo(cx, cy + half);
        ctx.lineTo(cx - half, cy);
        ctx.closePath();

        if (isLight) {
          // Pale luminous ice-mint / ivory marble diamond
          const grad = ctx.createLinearGradient(
            cx - half,
            cy - half,
            cx + half,
            cy + half,
          );
          grad.addColorStop(0, "#e6f6f2");
          grad.addColorStop(0.5, "#d2e9e4");
          grad.addColorStop(1, "#b8d6d0");
          ctx.fillStyle = grad;
          ctx.fill();

          // Subtle inner bevel & marble veining
          const inR = half * 0.76;
          ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(cx, cy - inR);
          ctx.lineTo(cx + inR, cy);
          ctx.lineTo(cx, cy + inR);
          ctx.lineTo(cx - inR, cy);
          ctx.closePath();
          ctx.stroke();

          ctx.strokeStyle = "rgba(80, 120, 120, 0.25)";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(cx - half * 0.5, cy - half * 0.15);
          ctx.quadraticCurveTo(cx, cy + half * 0.2, cx + half * 0.45, cy - half * 0.1);
          ctx.stroke();
        } else {
          // Deep dark obsidian-teal diamond with crisp inset bevel outline
          const dGrad = ctx.createLinearGradient(
            cx - half,
            cy - half,
            cx + half,
            cy + half,
          );
          dGrad.addColorStop(0, "#1c3036");
          dGrad.addColorStop(0.5, "#112025");
          dGrad.addColorStop(1, "#0a1418");
          ctx.fillStyle = dGrad;
          ctx.fill();

          const inD = half * 0.7;
          ctx.strokeStyle = "rgba(115, 165, 165, 0.34)";
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(cx, cy - inD);
          ctx.lineTo(cx + inD, cy);
          ctx.lineTo(cx, cy + inD);
          ctx.lineTo(cx - inD, cy);
          ctx.closePath();
          ctx.stroke();
        }

        // Crisp dark mortar line around diamond
        ctx.strokeStyle = "#070e10";
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(cx, cy - half);
        ctx.lineTo(cx + half, cy);
        ctx.lineTo(cx, cy + half);
        ctx.lineTo(cx - half, cy);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();

        // Bump map for raised diamond tile
        bCtx.save();
        bCtx.beginPath();
        bCtx.moveTo(cx, cy - half);
        bCtx.lineTo(cx + half, cy);
        bCtx.lineTo(cx, cy + half);
        bCtx.lineTo(cx - half, cy);
        bCtx.closePath();
        bCtx.fillStyle = "#efefef";
        bCtx.fill();
        bCtx.strokeStyle = "#181818";
        bCtx.lineWidth = 4;
        bCtx.stroke();
        bCtx.restore();
      }
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

/**
 * Generates the dark olive-bronze / antique wood-slate backing texture seen on the rear
 * of the 3 southern mirrors in `_SF_MirrorMaze_Cover_adabf9ad.png`.
 */
function createMirrorBackingTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 384;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "#3a2d22");
  grad.addColorStop(0.5, "#2b2119");
  grad.addColorStop(1, "#1d1610");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Fine vertical antique walnut woodgrain streaks
  for (let x = 2; x < w; x += 4) {
    const shade = ((x * 37) % 19) / 19;
    ctx.fillStyle =
      shade > 0.5
        ? `rgba(74, 56, 40, ${0.08 + shade * 0.10})`
        : `rgba(14, 10, 7, ${0.10 + (1 - shade) * 0.12})`;
    ctx.fillRect(x, 0, 2, h);
  }

  // Dark recessed border shadow inside the frame
  ctx.strokeStyle = "rgba(8, 6, 4, 0.82)";
  ctx.lineWidth = 14;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates a soft radial misty warm golden-orange halo texture for candle flames.
 */
function createCandleHaloTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    2,
    size * 0.5,
    size * 0.5,
    size * 0.5,
  );
  grad.addColorStop(0, "rgba(255, 240, 180, 0.95)");
  grad.addColorStop(0.25, "rgba(255, 185, 95, 0.55)");
  grad.addColorStop(0.6, "rgba(215, 130, 65, 0.18)");
  grad.addColorStop(1, "rgba(180, 90, 40, 0.0)");

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

/**
 * Generates a 512x512 Mossy Slate / Cobblestone texture for secondary terraces ('+' in map224).
 */
function createMossySlateTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  const bCanvas = document.createElement("canvas");
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext("2d")!;

  ctx.fillStyle = "#161d2b";
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#303030";
  bCtx.fillRect(0, 0, size, size);

  // Deterministic pseudo-random Voronoi/flagstone blocks
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const rows = 6;
  const cols = 6;
  const cellW = size / cols;
  const cellH = size / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cellW + (r % 2 === 0 ? 0 : cellW * 0.45);
      const y = r * cellH;
      const w = cellW * (0.88 + rand() * 0.1);
      const h = cellH * (0.86 + rand() * 0.1);

      const hue = 205 + (rand() - 0.5) * 22;
      const sat = 28 + rand() * 14;
      const light = 20 + rand() * 12;

      for (const ox of [-size, 0, size]) {
        ctx.fillStyle = `hsl(${hue}, ${sat}%, ${light}%)`;
        ctx.beginPath();
        safeRoundRect(ctx, x + ox + 3, y + 3, w - 6, h - 6, 8);
        ctx.fill();
        ctx.strokeStyle = "#0b0e18";
        ctx.lineWidth = 3;
        ctx.stroke();

        bCtx.fillStyle = `rgb(${Math.round(160 + rand() * 60)}, ${Math.round(160 + rand() * 60)}, ${Math.round(160 + rand() * 60)})`;
        bCtx.beginPath();
        safeRoundRect(bCtx, x + ox + 4, y + 4, w - 8, h - 8, 8);
        bCtx.fill();
      }
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

/**
 * Generates an ultra-detailed 1024x2048 Gothic Cathedral Colorful Mosaic Rose Stained Glass
 * texture (`map` + leaded `bumpMap`) mapped in exact 1:1 physical meter coordinates with
 * `createHighPolyGothicCathedralWindowGeometries(5.4, 16.8, 0.75)`:
 * - Monumental 3-Ring Rayonnant Rose Window at `(0, 0.715H)` with 12 inner ruby/gold/amethyst
 *   mosaic petals, 12 middle sapphire/magenta/emerald/amber faceted lancet petals, and 12 outer
 *   scalloped rose medallion lobes
 * - Apex 8-Petal Crown Rose Oculus at `(0, 0.895H)` + Twin Spandrel Rose Oculi at `(±0.68*ihw, 0.575H)`
 * - 4 Pointed Lancet Windows filled with jewel-toned diamond/polygonal mosaic tesserae and
 *   16 stacked Cathedral Rose & Quatrefoil Stained-Glass Medallions
 */
function createStainedGlassTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 1024;
  const h = 2048;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext("2d")!;

  // Exact physical dimensions matching createHighPolyGothicCathedralWindowGeometries(5.4, 16.8, 0.75)
  const winW = 5.4;
  const winH = 16.8;
  const border = winW * 0.088;
  const innerW = winW - border * 2.2;
  const ihw = innerW * 0.5;
  const innerH = winH - border * 1.25;
  const glassW = innerW * 1.02;
  const glassH = innerH;

  const scaleX = w / glassW;
  const scaleY = h / glassH;
  const toX = (gx: number) => (gx / glassW + 0.5) * w;
  const toY = (gy: number) => (1.0 - gy / glassH) * h;

  // 1. Deep nocturnal stained-glass midnight base
  ctx.fillStyle = "#08091a";
  ctx.fillRect(0, 0, w, h);

  bCtx.fillStyle = "#484848";
  bCtx.fillRect(0, 0, w, h);

  // Pure, hyper-saturated Cathedral Stained-Glass Jewel Palette (zero white washout)
  // [highlightCore, midJewel, deepRim]
  const jewelPalette: [string, string, string][] = [
    ["#ff5277", "#e60039", "#6b001b"], // 0: Notre-Dame Ruby Crimson
    ["#38e8ff", "#0077ea", "#082567"], // 1: Chartres Sapphire & Electric Cyan
    ["#fff066", "#ffaa00", "#804000"], // 2: Imperial Amber & Sunburst Gold
    ["#e066ff", "#9900e6", "#3b0066"], // 3: Sainte-Chapelle Royal Amethyst
    ["#33ff99", "#00b359", "#004422"], // 4: Cathedral Emerald Green
    ["#ff66cc", "#d90077", "#590030"], // 5: Rose-Window Magenta
    ["#66b3ff", "#1a53ff", "#091b66"], // 6: Deep Celestial Cobalt
    ["#ff9933", "#e63900", "#661400"], // 7: Fiery Carnelian Orange-Red
  ];

  const hash2D = (ix: number, iy: number): number => {
    const s = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
    return s - Math.floor(s);
  };

  // 2. Full-Window Colorful Mosaic Tesserae Quilt (教堂彩色马赛克菱形与三角彩窗拼花)
  const dStepX = glassW / 18; // ~0.246m per mosaic diamond
  const dStepY = dStepX;
  const cols = Math.ceil(glassW / dStepX) + 2;
  const rows = Math.ceil(glassH / dStepY) + 2;

  for (let r = -1; r <= rows; r++) {
    for (let c = -1; c <= cols; c++) {
      const gx = (c - cols * 0.5) * dStepX + (r % 2 === 0 ? 0 : dStepX * 0.5);
      const gy = r * dStepY * 0.5;

      const cx = toX(gx);
      const cy = toY(gy);
      const rx = dStepX * 0.5 * scaleX;
      const ry = dStepY * 0.5 * scaleY;

      // Split each diamond into 4 individual triangular stained-glass mosaic shards
      // so every single diamond has multi-color jewel mosaic facets!
      const triDirs: [number, number, number, number][] = [
        [0, -ry, rx, 0],   // Top-Right shard
        [rx, 0, 0, ry],    // Bottom-Right shard
        [0, ry, -rx, 0],   // Bottom-Left shard
        [-rx, 0, 0, -ry],  // Top-Left shard
      ];

      for (let t = 0; t < 4; t++) {
        const [x1, y1, x2, y2] = triDirs[t];
        const hVal = hash2D(c * 4 + t, r * 3 + t);
        const palIdx = Math.floor(hVal * jewelPalette.length) % jewelPalette.length;
        const [cCore, cMid, cRim] = jewelPalette[palIdx];

        const scx = cx + (x1 + x2) * 0.3;
        const scy = cy + (y1 + y2) * 0.3;
        const sGrad = ctx.createRadialGradient(
          scx,
          scy,
          1,
          scx,
          scy,
          Math.max(rx, ry) * 0.68,
        );
        sGrad.addColorStop(0.0, cCore);
        sGrad.addColorStop(0.48, cMid);
        sGrad.addColorStop(0.92, cRim);
        sGrad.addColorStop(1.0, "#050711");

        ctx.fillStyle = sGrad;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + x1, cy + y1);
        ctx.lineTo(cx + x2, cy + y2);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = "#050710";
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }

      // Bold outer lead came around diamond
      ctx.strokeStyle = "#04050c";
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.moveTo(cx, cy - ry);
      ctx.lineTo(cx + rx, cy);
      ctx.lineTo(cx, cy + ry);
      ctx.lineTo(cx - rx, cy);
      ctx.closePath();
      ctx.stroke();

      // Bump map raised lead came
      bCtx.strokeStyle = "#e0e0e0";
      bCtx.lineWidth = 3.0;
      bCtx.beginPath();
      bCtx.moveTo(cx, cy - ry);
      bCtx.lineTo(cx + rx, cy);
      bCtx.lineTo(cx, cy + ry);
      bCtx.lineTo(cx - rx, cy);
      bCtx.closePath();
      bCtx.stroke();
    }
  }

  // Helper to draw an isotropic 3D-space multi-petal mosaic rose window at (gx, gy) with radius R_m
  const drawMosaicRoseMedallion = (
    gx: number,
    gy: number,
    R: number,
    numPetals: number,
    paletteOffset: number,
    hasOuterLobes = false,
  ) => {
    ctx.save();
    ctx.translate(toX(gx), toY(gy));
    ctx.scale(scaleX, -scaleY);

    bCtx.save();
    bCtx.translate(toX(gx), toY(gy));
    bCtx.scale(scaleX, -scaleY);

    const leadW = 0.024;
    const pickJewel = (idx: number) =>
      jewelPalette[(idx + paletteOffset) % jewelPalette.length];

    // Dark iron-lead backing disk with outer golden-ruby mosaic border ring
    ctx.fillStyle = "#04050d";
    ctx.beginPath();
    ctx.arc(0, 0, R * 1.03, 0, Math.PI * 2);
    ctx.fill();

    // Outer Scalloped Mosaic Rose Lobes & Quatrefoil Rim (for the Grand Rose Window)
    if (hasOuterLobes) {
      const rRingInner = R * 0.70;
      const rRingOuter = R * 0.97;
      for (let i = 0; i < numPetals; i++) {
        const a0 = (i / numPetals) * Math.PI * 2;
        const a1 = ((i + 1) / numPetals) * Math.PI * 2;
        const aMid = (a0 + a1) * 0.5;
        const [cCore, cMid, cRim] = pickJewel(i * 3 + 1);

        const lobeCx = Math.cos(aMid) * (R * 0.835);
        const lobeCy = Math.sin(aMid) * (R * 0.835);
        const pGrad = ctx.createRadialGradient(
          lobeCx,
          lobeCy,
          R * 0.01,
          lobeCx,
          lobeCy,
          R * 0.19,
        );
        pGrad.addColorStop(0.0, cCore);
        pGrad.addColorStop(0.45, cMid);
        pGrad.addColorStop(0.88, cRim);
        pGrad.addColorStop(1.0, "#050712");

        ctx.fillStyle = pGrad;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a0) * rRingInner, Math.sin(a0) * rRingInner);
        ctx.quadraticCurveTo(
          Math.cos(aMid) * (rRingOuter * 1.04),
          Math.sin(aMid) * (rRingOuter * 1.04),
          Math.cos(a1) * rRingInner,
          Math.sin(a1) * rRingInner,
        );
        ctx.arc(0, 0, rRingInner, a1, a0, true);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#04050c";
        ctx.lineWidth = leadW;
        ctx.stroke();

        // 6-petal contrasting jewel rosette inside each outer lobe
        const lRad = R * 0.135;
        for (let k = 0; k < 6; k++) {
          const ka0 = (k / 6) * Math.PI * 2;
          const ka1 = ((k + 1) / 6) * Math.PI * 2;
          const [kcCore, kcMid] = pickJewel(i + k * 2);
          ctx.fillStyle = k % 2 === 0 ? kcCore : kcMid;
          ctx.beginPath();
          ctx.moveTo(lobeCx, lobeCy);
          ctx.arc(lobeCx, lobeCy, lRad, ka0, ka1);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = "#04050c";
          ctx.lineWidth = leadW * 0.65;
          ctx.stroke();
        }

        // Golden starburst center of outer lobe
        ctx.fillStyle = "#ffe033";
        ctx.beginPath();
        ctx.arc(lobeCx, lobeCy, lRad * 0.32, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#04050c";
        ctx.lineWidth = leadW * 0.5;
        ctx.stroke();
      }
    }

    // Middle Rayonnant Lancet Petals Ring (r = 0.36R .. 0.72R or 0.96R)
    const rMidIn = R * 0.36;
    const rMidOut = hasOuterLobes ? R * 0.72 : R * 0.96;
    for (let i = 0; i < numPetals; i++) {
      const a0 = (i / numPetals) * Math.PI * 2;
      const a1 = ((i + 1) / numPetals) * Math.PI * 2;
      const aMid = (a0 + a1) * 0.5;
      const dA = (a1 - a0) * 0.5;

      // Interstitial mosaic spandrel between petals (vivid contrasting color)
      const [spCore, spMid, spRim] = pickJewel(i * 2 + 4);
      ctx.fillStyle = spMid;
      ctx.beginPath();
      ctx.arc(0, 0, rMidOut, a0, a1);
      ctx.arc(0, 0, rMidIn, a1, a0, true);
      ctx.closePath();
      ctx.fill();

      // 4 Faceted Mosaic Sub-Tiles along each middle petal (alternating Ruby, Gold, Sapphire, Emerald, Amethyst)
      const facetSteps = 4;
      for (let fs = 0; fs < facetSteps; fs++) {
        const t0 = fs / facetSteps;
        const t1 = (fs + 1) / facetSteps;
        const r0 = rMidIn + (rMidOut - rMidIn) * t0;
        const r1 = rMidIn + (rMidOut - rMidIn) * t1;
        const w0 = Math.sin(t0 * Math.PI * 0.85 + 0.15) * dA * 0.90;
        const w1 = Math.sin(t1 * Math.PI * 0.85 + 0.15) * dA * 0.90;

        // Left and Right half-facets of each petal segment have distinct mosaic colors
        for (const side of [-1, 1] as const) {
          const [fCore, fMid, fRim] = pickJewel(i * 3 + fs * 2 + (side > 0 ? 1 : 0));
          const fMidR = (r0 + r1) * 0.5;
          const fAng = aMid + side * (w0 + w1) * 0.25;
          const fx = Math.cos(fAng) * fMidR;
          const fy = Math.sin(fAng) * fMidR;
          const fGrad = ctx.createRadialGradient(
            fx,
            fy,
            R * 0.005,
            fx,
            fy,
            (r1 - r0) * 0.85,
          );
          fGrad.addColorStop(0.0, fCore);
          fGrad.addColorStop(0.45, fMid);
          fGrad.addColorStop(0.90, fRim);
          fGrad.addColorStop(1.0, "#050712");

          ctx.fillStyle = fGrad;
          ctx.beginPath();
          ctx.moveTo(Math.cos(aMid) * r0, Math.sin(aMid) * r0);
          ctx.lineTo(
            Math.cos(aMid + side * w0) * r0,
            Math.sin(aMid + side * w0) * r0,
          );
          ctx.lineTo(
            Math.cos(aMid + side * w1) * r1,
            Math.sin(aMid + side * w1) * r1,
          );
          if (fs === facetSteps - 1) {
            ctx.lineTo(
              Math.cos(aMid) * (r1 + (rMidOut - rMidIn) * 0.07),
              Math.sin(aMid) * (r1 + (rMidOut - rMidIn) * 0.07),
            );
          } else {
            ctx.lineTo(Math.cos(aMid) * r1, Math.sin(aMid) * r1);
          }
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = "#04050c";
          ctx.lineWidth = leadW * 0.8;
          ctx.stroke();
        }
      }

      // Glowing diamond jewel nestled in the spandrel between petal tips
      const spR = rMidIn + (rMidOut - rMidIn) * 0.80;
      const spX = Math.cos(a0) * spR;
      const spY = Math.sin(a0) * spR;
      ctx.fillStyle = spCore;
      ctx.beginPath();
      ctx.arc(spX, spY, R * 0.055, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#04050c";
      ctx.lineWidth = leadW * 0.8;
      ctx.stroke();
    }

    // Inner 12-Petal Ruby, Gold & Amethyst Heart Rosette (r = 0.14R .. 0.36R)
    const rIn0 = R * 0.14;
    const rIn1 = R * 0.36;
    for (let i = 0; i < numPetals; i++) {
      const a0 = (i / numPetals) * Math.PI * 2;
      const a1 = ((i + 1) / numPetals) * Math.PI * 2;
      const aMid = (a0 + a1) * 0.5;
      // Alternate Ruby Crimson, Imperial Gold, Chartres Sapphire, and Amethyst
      const [cCore, cMid, cRim] = pickJewel(i);

      const px = Math.cos(aMid) * ((rIn0 + rIn1) * 0.5);
      const py = Math.sin(aMid) * ((rIn0 + rIn1) * 0.5);
      const gIn = ctx.createRadialGradient(px, py, R * 0.008, px, py, R * 0.14);
      gIn.addColorStop(0.0, cCore);
      gIn.addColorStop(0.45, cMid);
      gIn.addColorStop(0.90, cRim);
      gIn.addColorStop(1.0, "#050712");

      ctx.fillStyle = gIn;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a0) * rIn0, Math.sin(a0) * rIn0);
      ctx.quadraticCurveTo(
        Math.cos(aMid) * (rIn1 * 1.08),
        Math.sin(aMid) * (rIn1 * 1.08),
        Math.cos(a1) * rIn0,
        Math.sin(a1) * rIn0,
      );
      ctx.arc(0, 0, rIn0, a1, a0, true);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#04050c";
      ctx.lineWidth = leadW * 0.85;
      ctx.stroke();
    }

    // Central Golden-Ruby Starburst Core (r = 0 .. 0.14R)
    const coreGrad = ctx.createRadialGradient(0, 0, R * 0.01, 0, 0, R * 0.145);
    coreGrad.addColorStop(0.0, "#fff066");
    coreGrad.addColorStop(0.45, "#ffaa00");
    coreGrad.addColorStop(0.82, "#e60039");
    coreGrad.addColorStop(1.0, "#050712");
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(0, 0, rIn0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#04050c";
    ctx.lineWidth = leadW;
    ctx.stroke();

    // Concentric lead & stone wheel rings on bumpMap
    bCtx.strokeStyle = "#ffffff";
    bCtx.lineWidth = leadW * 1.5;
    for (const rad of [rIn0, rIn1, rMidOut, R]) {
      bCtx.beginPath();
      bCtx.arc(0, 0, rad, 0, Math.PI * 2);
      bCtx.stroke();
    }

    bCtx.restore();
    ctx.restore();
  };

  // 3. Four Pointed Lancet Columns with Stacked Colorful Mosaic Rose Medallions (y = 0 .. 0.56H)
  const subBoundaries = [-ihw, -ihw * 0.5, 0, ihw * 0.5, ihw];
  const lancetMedallionY = [
    winH * 0.095,
    winH * 0.195,
    winH * 0.325,
    winH * 0.435,
  ];
  for (let i = 0; i < 4; i++) {
    const xLeft = subBoundaries[i];
    const xRight = subBoundaries[i + 1];
    const lx = (xLeft + xRight) * 0.5;
    const lancetW = xRight - xLeft;

    // Vivid ruby & gold mosaic border along each pointed lancet arch
    const lTopY = winH * 0.62;
    const lSpringY = winH * 0.50;
    ctx.save();
    ctx.strokeStyle = i % 2 === 0 ? "#ffaa00" : "#ff2a6d";
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.moveTo(toX(xLeft + 0.06), toY(0.4));
    ctx.lineTo(toX(xLeft + 0.06), toY(lSpringY));
    ctx.quadraticCurveTo(
      toX(xLeft + lancetW * 0.15),
      toY(lTopY - 0.35),
      toX(lx),
      toY(lTopY),
    );
    ctx.quadraticCurveTo(
      toX(xRight - lancetW * 0.15),
      toY(lTopY - 0.35),
      toX(xRight - 0.06),
      toY(lSpringY),
    );
    ctx.lineTo(toX(xRight - 0.06), toY(0.4));
    ctx.stroke();
    ctx.restore();

    // Lancet head trefoil rose cusp at y = 0.555H
    drawMosaicRoseMedallion(lx, winH * 0.555, lancetW * 0.25, 6, i * 2, false);

    // 4 Stacked Stained-Glass Rose Medallions inside each lancet
    for (let m = 0; m < lancetMedallionY.length; m++) {
      const my = lancetMedallionY[m];
      drawMosaicRoseMedallion(
        lx,
        my,
        lancetW * 0.41,
        8,
        i * 3 + m * 2,
        false,
      );
    }
  }

  // 4. Grand Upper Tympanum 12-Petal Cathedral Rose Window at (0, 0.715H), radius = 0.88 * ihw
  const grandRoseY = winH * 0.715;
  const grandRoseR = ihw * 0.88;
  drawMosaicRoseMedallion(0, grandRoseY, grandRoseR, 12, 0, true);

  // 5. Twin Lower Spandrel Rose Oculi at (±0.68 * ihw, 0.575H) & Apex Crown Rose Oculus at (0, 0.895H)
  drawMosaicRoseMedallion(-ihw * 0.68, winH * 0.575, ihw * 0.23, 8, 2, false);
  drawMosaicRoseMedallion(ihw * 0.68, winH * 0.575, ihw * 0.23, 8, 5, false);
  drawMosaicRoseMedallion(0, winH * 0.895, ihw * 0.34, 8, 1, false);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

/**
 * Generates an iridescent dreamy mirror reflection texture with diagonal light bands
 * and crystalline diamond caustics matching `_SF_MirrorMaze_Cover_adabf9ad.png` & `_______26bd963c.png`.
 */
function createDreamMirrorTexture(
  maxAnisotropy: number,
  isRoseShrine = false,
): THREE.CanvasTexture {
  const w = 256;
  const h = 384;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  if (isRoseShrine) {
    grad.addColorStop(0, "#e9c8ff");
    grad.addColorStop(0.32, "#b585e8");
    grad.addColorStop(0.68, "#5d3b96");
    grad.addColorStop(1, "#251447");
  } else {
    grad.addColorStop(0, "#b8dceb");
    grad.addColorStop(0.30, "#75a3b8");
    grad.addColorStop(0.62, "#3c5f72");
    grad.addColorStop(0.88, "#1e3442");
    grad.addColorStop(1, "#0f1c26");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle reflected dreamy nebula & starlight in the upper mirror glass (reflecting the starry nebula ceiling)
  ctx.save();
  const nebGrad1 = ctx.createRadialGradient(
    w * 0.35,
    h * 0.16,
    4,
    w * 0.35,
    h * 0.16,
    w * 0.48,
  );
  nebGrad1.addColorStop(0, "rgba(236, 125, 255, 0.36)");
  nebGrad1.addColorStop(0.5, "rgba(138, 92, 246, 0.22)");
  nebGrad1.addColorStop(1, "rgba(138, 92, 246, 0.0)");
  ctx.fillStyle = nebGrad1;
  ctx.fillRect(0, 0, w, h * 0.45);

  const nebGrad2 = ctx.createRadialGradient(
    w * 0.72,
    h * 0.22,
    4,
    w * 0.72,
    h * 0.22,
    w * 0.42,
  );
  nebGrad2.addColorStop(0, "rgba(110, 231, 255, 0.34)");
  nebGrad2.addColorStop(0.55, "rgba(96, 165, 250, 0.18)");
  nebGrad2.addColorStop(1, "rgba(96, 165, 250, 0.0)");
  ctx.fillStyle = nebGrad2;
  ctx.fillRect(0, 0, w, h * 0.48);

  // Tiny reflected ceiling stars in upper mirror third
  for (let s = 0; s < 18; s++) {
    const sx = ((s * 67 + 23) % 97) / 97 * (w - 24) + 12;
    const sy = ((s * 43 + 11) % 89) / 89 * (h * 0.34) + 10;
    const sr = s % 4 === 0 ? 1.8 : 1.1;
    ctx.fillStyle = s % 3 === 0 ? "rgba(255, 248, 210, 0.85)" : "rgba(255, 255, 255, 0.78)";
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Delicate diagonal crystal specular light glints (high-contrast antique mercury glass)
  ctx.save();
  ctx.fillStyle = isRoseShrine
    ? "rgba(255, 235, 255, 0.24)"
    : "rgba(220, 248, 255, 0.22)";
  ctx.beginPath();
  ctx.moveTo(0, h * 0.58);
  ctx.lineTo(w * 0.72, 0);
  ctx.lineTo(w, 0);
  ctx.lineTo(0, h * 0.86);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "rgba(230, 250, 255, 0.14)";
  ctx.beginPath();
  ctx.moveTo(w * 0.12, h);
  ctx.lineTo(w, h * 0.22);
  ctx.lineTo(w, h * 0.42);
  ctx.lineTo(w * 0.34, h);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Faint reflected checkered diamond pattern in lower mirror third
  ctx.save();
  ctx.globalAlpha = 0.22;
  const step = 28;
  for (let y = h * 0.56; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      ctx.fillStyle =
        (Math.floor(x / step) + Math.floor(y / step)) % 2 === 0
          ? "#ffffff"
          : "#142228";
      ctx.beginPath();
      ctx.moveTo(x, y - step * 0.5);
      ctx.lineTo(x + step * 0.5, y);
      ctx.lineTo(x, y + step * 0.5);
      ctx.lineTo(x - step * 0.5, y);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();

  // Inner dark bevel shadow around the glass edge (matching _SF_MirrorMaze_Cover)
  ctx.strokeStyle = isRoseShrine
    ? "rgba(70, 30, 95, 0.55)"
    : "rgba(20, 42, 48, 0.65)";
  ctx.lineWidth = 10;
  ctx.strokeRect(3, 3, w - 6, h - 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates a 512x512 intricate Baroque Acanthus & Rococo Scrollwork Relief texture set
 * (Color/Patina Map, High-Depth Relief Bump Map, and Specular Roughness Map) for the gilded mirror frames.
 * Produces deep antique olive-bronze crevices (#3b300a) and gleaming burnished gold ridges (#f5e082)
 * matching the richly carved scrollwork of `_SF_MirrorMaze_Cover_adabf9ad.png` and `_______26bd963c.png`.
 */
function createBaroqueGoldReliefTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext("2d")!;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d")!;

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext("2d")!;

  // 1. Warm, luminous 24k antique gold leaf base
  const baseGrad = ctx.createLinearGradient(0, 0, size, size);
  baseGrad.addColorStop(0, "#d8b460");
  baseGrad.addColorStop(0.35, "#ead082");
  baseGrad.addColorStop(0.65, "#c59c46");
  baseGrad.addColorStop(1, "#dfbd66");
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = "#484848";
  rCtx.fillRect(0, 0, size, size);

  // 2. Subtle fine-brushed gold leaf grain & delicate micro-hammered patina (lets real 3D geometry & AO shine)
  let seed = 4099;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < 900; i++) {
    const x = nextRand() * size;
    const y = nextRand() * size;
    const len = 14 + nextRand() * 34;
    const dark = nextRand() > 0.48;
    ctx.fillStyle = dark ? "rgba(110, 76, 18, 0.08)" : "rgba(255, 244, 198, 0.09)";
    ctx.fillRect(x, y, len, 1.5);
    bCtx.fillStyle = dark ? "rgba(92, 92, 92, 0.22)" : "rgba(176, 176, 176, 0.22)";
    bCtx.fillRect(x, y, len, 1.5);
    rCtx.fillStyle = dark ? "rgba(96, 96, 96, 0.25)" : "rgba(42, 42, 42, 0.25)";
    rCtx.fillRect(x, y, len, 1.5);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1.5, 2.0);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1.5, 2.0);
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1.5, 2.0);
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, bumpMap, roughnessMap };
}

function applyMap224WorldFloorShader(
  material: THREE.MeshStandardMaterial,
  opts: {
    timeUniform: { value: number };
    horrorUniform: { value: number };
    floorKit3DUniform: { value: number };
    floorTextures: Map224FloorTextures | null | undefined;
    role: 0 | 1 | 2 | 3; // 0=corridor diamond, 1=rotunda, 2=terrace/cliff cobble, 3=shrine dais
  },
): void {
  const { timeUniform, horrorUniform, floorKit3DUniform, floorTextures, role } = opts;
  material.customProgramCacheKey = () =>
    `map224-floor-v4-r${role}-${floorTextures ? "tex" : "proc"}`;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;
    shader.uniforms.uHorror = horrorUniform;
    shader.uniforms.uFloorKit3D = floorKit3DUniform;
    if (floorTextures) {
      shader.uniforms.uFloorControlMap = { value: floorTextures.controlMap };
      shader.uniforms.uDiamondAlbedo = { value: floorTextures.diamondAlbedo };
      shader.uniforms.uDiamondDetail = { value: floorTextures.diamondDetail };
      shader.uniforms.uCobbleAlbedo = { value: floorTextures.cobbleAlbedo };
      shader.uniforms.uCobbleDetail = { value: floorTextures.cobbleDetail };
      shader.uniforms.uCracksAtlas = { value: floorTextures.cracksAtlas };
    }

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vWorldPos;
        varying vec3 vWorldNormalFloor;
        varying vec2 vFloorMetaUv;`,
      )
      .replace(
        "#include <worldpos_vertex>",
        `#include <worldpos_vertex>
        vFloorMetaUv = uv;
        vec4 customFloorWorldPos = vec4(transformed, 1.0);
        vec3 customFloorWorldNorm = objectNormal;
        #ifdef USE_INSTANCING
          customFloorWorldPos = instanceMatrix * customFloorWorldPos;
          customFloorWorldNorm = mat3(instanceMatrix) * customFloorWorldNorm;
        #endif
        vWorldPos = (modelMatrix * customFloorWorldPos).xyz;
        vWorldNormalFloor = normalize(mat3(modelMatrix) * customFloorWorldNorm);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uTime;
        uniform float uHorror;
        uniform float uFloorKit3D;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormalFloor;
        varying vec2 vFloorMetaUv;
        ${
          floorTextures
            ? `
        uniform sampler2D uFloorControlMap;
        uniform sampler2D uDiamondAlbedo;
        uniform sampler2D uDiamondDetail;
        uniform sampler2D uCobbleAlbedo;
        uniform sampler2D uCobbleDetail;
        uniform sampler2D uCracksAtlas;
        `
            : ""
        }`,
      )
      .replace(
        "#include <map_fragment>",
        floorTextures
          ? `
        vec2 m224CtrlUv = clamp(
          vec2((vWorldPos.x + 39.5) / 79.0, 1.0 - (vWorldPos.z + 40.0) / 80.0),
          vec2(0.0005),
          vec2(0.9995)
        );
        vec3 m224Ctrl = texture2D(uFloorControlMap, m224CtrlUv).rgb;
        vec2 m224DiamUv = vec2(vWorldPos.x + 39.5, vWorldPos.z + 40.0);
        vec2 m224CobUvBase = m224DiamUv * 0.45;
        float cliffWallMask = 1.0 - smoothstep(0.35, 0.72, abs(vWorldNormalFloor.y));

        // 2-step Parallax Offset Mapping on cobblestone heightfield (cobbleDetail.a)
        vec3 viewDirW = normalize(cameraPosition - vWorldPos);
        vec2 cobParallaxDir = viewDirW.xz / max(abs(viewDirW.y), 0.40);
        float cobH1 = texture2D(uCobbleDetail, m224CobUvBase).a;
        vec2 m224CobUv1 = m224CobUvBase - cobParallaxDir * ((1.0 - cobH1) * 0.022 * (1.0 - cliffWallMask));
        float cobH2 = texture2D(uCobbleDetail, m224CobUv1).a;
        vec2 m224CobUv = m224CobUvBase - cobParallaxDir * ((1.0 - 0.5 * (cobH1 + cobH2)) * 0.038 * (1.0 - cliffWallMask));

        vec3 m224DiamAlb = texture2D(uDiamondAlbedo, m224DiamUv).rgb;
        vec4 m224DiamDet = texture2D(uDiamondDetail, m224DiamUv);
        vec3 m224CobAlb = texture2D(uCobbleAlbedo, m224CobUv).rgb;
        vec4 m224CobDet = texture2D(uCobbleDetail, m224CobUv);
        vec3 m224Crack1 = texture2D(uCracksAtlas, m224DiamUv * 0.27).rgb;
        vec3 m224Crack2 = texture2D(uCracksAtlas, vec2(m224DiamUv.y, -m224DiamUv.x) * 0.17 + vec2(0.37, 0.71)).rgb;

        vec2 cliffSideUv = vec2(vWorldPos.x + vWorldPos.z, vWorldPos.y * 1.45) * 0.65;
        vec3 cliffCobAlb = texture2D(uCobbleAlbedo, cliffSideUv).rgb;
        vec4 cliffCobDet = texture2D(uCobbleDetail, cliffSideUv);
        vec3 finalCobAlb = mix(m224CobAlb, cliffCobAlb, cliffWallMask);
        vec4 finalCobDet = mix(m224CobDet, cliffCobDet, cliffWallMask);

        float shardOffset = (m224Crack1.b - 0.5) * 0.065 + (m224Crack2.b - 0.5) * 0.025;
        float diamLuma = dot(m224DiamAlb, vec3(0.3, 0.5, 0.2));
        float groutSnap = (1.0 - smoothstep(0.0, 0.06, diamLuma)) * 0.025;
        float crustVal = m224Ctrl.r + shardOffset - groutSnap;
        ${role === 3 ? "crustVal = max(crustVal, 0.58);" : ""}

        float crustAa = max(fwidth(crustVal), 0.0045);
        float isMarbleCrustFallback = ${
          role === 2
            ? "0.0;"
            : "(1.0 - cliffWallMask) * smoothstep(0.50 - crustAa, 0.50 + crustAa, crustVal);"
        }

        // 3-Zone 3D FloorKit shading driven by UVMap = (matType, metaAO):
        //   0.00 = polished marble face, 0.35 = chamfer bevel, 0.50 = raw cleaved marble side, 1.00 = mortar/quarry bed
        float matType = vFloorMetaUv.x;
        float metaAO = mix(1.0, clamp(vFloorMetaUv.y, 0.22, 1.0), step(0.5, uFloorKit3D));
        float marbleTopMask3D = ${
          role === 2 ? "0.0;" : "1.0 - smoothstep(0.32, 0.44, matType);"
        }
        float cleavedEdgeMask3D = ${
          role === 2
            ? "0.0;"
            : "smoothstep(0.36, 0.47, matType) * (1.0 - smoothstep(0.56, 0.78, matType));"
        }
        float marbleTopMask = mix(isMarbleCrustFallback, marbleTopMask3D, step(0.5, uFloorKit3D));
        float cleavedEdgeMask = cleavedEdgeMask3D * step(0.5, uFloorKit3D);

        float distBelowCrust = clamp((0.50 - crustVal) / 0.075, 0.0, 1.0);
        float crustDropShadow = mix(mix(0.22, 1.0, pow(distBelowCrust, 0.72)), 1.0, step(0.5, uFloorKit3D));
        vec3 stoneShaded = finalCobAlb * crustDropShadow;

        // Restored angular branching stone fissures (prominent near breaks, etched across corridors)
        float fractureStress = clamp(1.0 - max(crustVal - 0.50, 0.0) / 0.30, 0.22, 1.0);
        float crackCore = clamp(m224Crack1.r + m224Crack2.r * 0.58, 0.0, 1.0) * fractureStress;
        float crackRim = clamp(m224Crack1.g + m224Crack2.g * 0.48, 0.0, 1.0) * fractureStress * (1.0 - crackCore);
        float marbleLip = smoothstep(0.522, 0.507, crustVal) * smoothstep(0.498, 0.504, crustVal) * (1.0 - step(0.5, uFloorKit3D));

        vec3 marbleShaded = mix(m224DiamAlb, vec3(0.010, 0.022, 0.018), crackCore * 0.90);
        marbleShaded += crackRim * vec3(0.20, 0.30, 0.25);
        marbleShaded = mix(marbleShaded, vec3(0.68, 0.80, 0.74), marbleLip * 0.50);

        // Raw cleaved 3.8cm crystalline marble slab cross-section (step 4cm inward to read interior marble hue)
        vec3 interiorDiamAlb = texture2D(uDiamondAlbedo, m224DiamUv - vWorldNormalFloor.xz * 0.04).rgb;
        vec3 cleavedShaded = mix(interiorDiamAlb * 0.78, cliffCobAlb * 1.15, 0.42) + vec3(0.03, 0.05, 0.045);

        vec3 m224BaseCol = mix(stoneShaded, marbleShaded, marbleTopMask);
        m224BaseCol = mix(m224BaseCol, cleavedShaded, cleavedEdgeMask);

        float diamRough = mix(m224DiamDet.b, 0.95, crackCore);
        float cobRough = mix(0.56, 0.96, clamp(finalCobDet.b, 0.0, 1.0));
        float cleavedRough = mix(0.76, 0.92, cliffCobDet.b);
        float m224Rough = mix(cobRough, diamRough, marbleTopMask);
        m224Rough = mix(m224Rough, cleavedRough, cleavedEdgeMask);

        // Restrict crisp clearcoat strictly to flat horizontal polished marble diamond faces (exclude tilted shards & vertical walls)
        float diamEdgeMask = smoothstep(0.45, 0.75, m224DiamDet.b);
        float bevelMask = smoothstep(0.26, 0.42, matType) * step(0.5, uFloorKit3D);
        float flatFloorMask = smoothstep(0.988, 0.999, vWorldNormalFloor.y);
        float m224ClearcoatMask = marbleTopMask * flatFloorMask * (1.0 - diamEdgeMask) * (1.0 - crackCore) * (1.0 - bevelMask);

        vec2 m224Nxy = mix(m224CobDet.rg, m224DiamDet.rg, marbleTopMask) * 2.0 - 1.0;
        m224Nxy += marbleTopMask * vec2(crackRim - crackCore) * 0.72;
        m224Nxy += marbleTopMask * marbleLip * vec2(dFdx(crustVal), dFdy(crustVal)) * 20.0;

        vec3 cliffTangent = normalize(cross(vec3(0.0, 1.0, 0.0), vWorldNormalFloor + vec3(0.0001, 0.0, 0.0001)));
        vec3 cliffBitangent = cross(vWorldNormalFloor, cliffTangent);
        vec2 cliffNxy = cliffCobDet.rg * 2.0 - 1.0;
        vec3 cliffPerturb = (cliffTangent * cliffNxy.x + cliffBitangent * cliffNxy.y) * 0.95;
        vec3 horizPerturb = vec3(m224Nxy.x, 0.0, m224Nxy.y) * mix(1.12, 0.85, marbleTopMask);
        vec3 m224WorldPerturb = mix(horizPerturb, cliffPerturb, cliffWallMask);

        float voidDropFade = smoothstep(-0.56, -0.14, vWorldPos.y);
        float cliffAO = mix(0.48, 1.0, m224Ctrl.g);
        cliffAO *= ${role === 2 ? "(0.38 + 0.62 * voidDropFade)" : "(0.56 + 0.44 * voidDropFade)"};
        float finalFloorAO = mix(cliffAO, metaAO * mix(0.68, 1.0, voidDropFade), step(0.5, uFloorKit3D));

        // Balanced linear calibration preserving Cycles-baked emerald-malachite & ice-alabaster richness
        vec3 dreamCol = m224BaseCol * ${role === 1 ? "0.84" : "0.92"};
        vec3 horrorCol = m224BaseCol * 1.15;
        m224BaseCol = mix(dreamCol, horrorCol, clamp(uHorror, 0.0, 1.0));
        m224BaseCol *= finalFloorAO;
        ${role === 3 ? "m224BaseCol = mix(m224BaseCol, m224BaseCol * vec3(1.16, 0.86, 1.24), 0.65);" : ""}
        diffuseColor.rgb *= m224BaseCol;
        `
          : `#include <map_fragment>`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        floorTextures
          ? `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(clamp(m224Rough, 0.10, 0.98), 1.0, clamp(uHorror, 0.0, 1.0));
        `
          : `#include <roughnessmap_fragment>`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        floorTextures
          ? `
        #include <normal_fragment_maps>
        normal = normalize(normal + (viewMatrix * vec4(m224WorldPerturb, 0.0)).xyz);
        `
          : `#include <normal_fragment_maps>`,
      )
      .replace(
        "#include <clearcoat_normal_fragment_maps>",
        floorTextures
          ? `
        #include <clearcoat_normal_fragment_maps>
        #ifdef USE_CLEARCOAT
          clearcoatNormal = normalize(clearcoatNormal + (viewMatrix * vec4(m224WorldPerturb * 0.18, 0.0)).xyz);
        #endif
        `
          : `#include <clearcoat_normal_fragment_maps>`,
      )
      .replace(
        "#include <lights_physical_fragment>",
        floorTextures
          ? `
        #include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat *= m224ClearcoatMask * (1.0 - clamp(uHorror, 0.0, 1.0));
          material.clearcoatRoughness = clamp(mix(0.08, 0.36, m224Rough), 0.06, 0.95);
        #endif
        `
          : `#include <lights_physical_fragment>`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        floorTextures
          ? `
        #include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(0.54, 0.05, 0.32) * m224Ctrl.b * (0.55 + 0.45 * voidDropFade);
        `
          : `#include <emissivemap_fragment>`,
      )
      .replace(
        "#include <dithering_fragment>",
        `
        float wave1 = sin(vWorldPos.x * 0.35 + vWorldPos.z * 0.25 + uTime * 0.6) * 0.5 + 0.5;
        float wave2 = cos(vWorldPos.x * 0.22 - vWorldPos.z * 0.38 - uTime * 0.4) * 0.5 + 0.5;
        vec3 dreamTint = mix(vec3(0.92, 0.98, 1.02), vec3(0.99, 0.94, 1.06), wave1 * wave2);
        vec3 horrorTint = mix(vec3(0.76, 0.96, 0.88), vec3(0.88, 1.02, 0.94), wave1 * wave2);
        gl_FragColor.rgb *= mix(dreamTint, horrorTint, clamp(uHorror, 0.0, 1.0));
        #include <dithering_fragment>
        `,
      );
  };
}

export function createLabyrinthMaterials(
  renderer: THREE.WebGLRenderer,
  floorTextures?: Map224FloorTextures | null,
): LabyrinthMaterials {
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

  if (floorTextures) {
    floorTextures.diamondAlbedo.anisotropy = maxAnisotropy;
    floorTextures.diamondDetail.anisotropy = maxAnisotropy;
    floorTextures.cobbleAlbedo.anisotropy = maxAnisotropy;
    floorTextures.cobbleDetail.anisotropy = maxAnisotropy;
    floorTextures.cracksAtlas.anisotropy = maxAnisotropy;
  }

  const checkered = createCheckeredMarbleTextures(maxAnisotropy);
  const rotundaFloorTex = createRotundaFloorTextures(maxAnisotropy);
  const slate = createMossySlateTextures(maxAnisotropy);
  const stainedGlassTex = createStainedGlassTexture(maxAnisotropy);
  const mirrorTex = createDreamMirrorTexture(maxAnisotropy, false);
  const mirrorBackTex = createMirrorBackingTexture(maxAnisotropy);
  const shrineMirrorTex = createDreamMirrorTexture(maxAnisotropy, true);
  const candleHaloTex = createCandleHaloTexture();
  const baroqueGoldTex = createBaroqueGoldReliefTextures(maxAnisotropy);
  const starryNebulaTex = createStarryNebulaCeilingTexture(maxAnisotropy);
  const nebulaFlowTex = createSeamlessNebulaFlowTexture(maxAnisotropy);
  const nebulaVeilTex = createNebulaCloudVeilTexture(maxAnisotropy);
  const starSparkleTex = createStarSparkleSpriteTexture();

  const timeUniform = { value: 0 };
  const horrorUniform = { value: 0 };
  const floorKit3DUniform = { value: 0 };
  const atmosphereTintUniform = { value: new THREE.Vector3(1.0, 0.98, 1.04) };
  const skyBrightnessUniform = { value: 1.0 };
  const godRayOpacityScaleUniform = { value: 1.0 };
  const moonDirUniform = {
    value: new THREE.Vector3(32, 48, 22).normalize(),
  };

  // 1. Checkered Harlequin Marble Floor with authentic world-space Map224 blending
  const checkeredMarble = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: floorTextures ? null : checkered.map,
    bumpMap: floorTextures ? null : checkered.bumpMap,
    bumpScale: floorTextures ? 0.0 : 0.035,
    roughnessMap: floorTextures ? null : checkered.roughnessMap,
    vertexColors: true,
    roughness: floorTextures ? 1.0 : 0.24,
    metalness: floorTextures ? 0.04 : 0.18,
    envMapIntensity: floorTextures ? 0.95 : 1.35,
    clearcoat: floorTextures ? 0.72 : 0.0,
    clearcoatRoughness: floorTextures ? 0.14 : 0.2,
  });
  applyMap224WorldFloorShader(checkeredMarble, {
    timeUniform,
    horrorUniform,
    floorKit3DUniform,
    floorTextures,
    role: 0,
  });

  // 1b. Bespoke Central Mirror Ring Floor (world-aligned seamlessly with surrounding avenues)
  const rotundaFloor = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: floorTextures ? null : rotundaFloorTex.map,
    bumpMap: floorTextures ? null : rotundaFloorTex.bumpMap,
    bumpScale: floorTextures ? 0.0 : 0.04,
    vertexColors: true,
    roughness: floorTextures ? 1.0 : 0.26,
    metalness: floorTextures ? 0.04 : 0.16,
    envMapIntensity: floorTextures ? 0.88 : 1.3,
    clearcoat: floorTextures ? 0.68 : 0.0,
    clearcoatRoughness: floorTextures ? 0.16 : 0.2,
  });
  applyMap224WorldFloorShader(rotundaFloor, {
    timeUniform,
    horrorUniform,
    floorKit3DUniform,
    floorTextures,
    role: 1,
  });

  // 2. Mossy Slate / Dark Jade Cobblestone Terrace & Cliff Cornice
  const mossySlate = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: floorTextures ? null : slate.map,
    bumpMap: floorTextures ? null : slate.bumpMap,
    bumpScale: floorTextures ? 0.0 : 0.05,
    vertexColors: true,
    roughness: floorTextures ? 1.0 : 0.52,
    metalness: floorTextures ? 0.02 : 0.15,
    envMapIntensity: floorTextures ? 0.30 : 0.9,
  });
  applyMap224WorldFloorShader(mossySlate, {
    timeUniform,
    horrorUniform,
    floorKit3DUniform,
    floorTextures,
    role: 2,
  });

  // 3. Shrine Rose-Tinted Checkered Marble
  const shrineMarble = new THREE.MeshPhysicalMaterial({
    color: 0xf6c8ff,
    map: floorTextures ? null : checkered.map,
    bumpMap: floorTextures ? null : checkered.bumpMap,
    bumpScale: floorTextures ? 0.0 : 0.035,
    roughness: floorTextures ? 1.0 : 0.16,
    metalness: floorTextures ? 0.12 : 0.25,
    emissive: new THREE.Color(0x521d6e),
    emissiveIntensity: 0.35,
    envMapIntensity: floorTextures ? 1.15 : 1.5,
    clearcoat: floorTextures ? 0.78 : 0.0,
    clearcoatRoughness: floorTextures ? 0.12 : 0.2,
  });
  applyMap224WorldFloorShader(shrineMarble, {
    timeUniform,
    horrorUniform,
    floorKit3DUniform,
    floorTextures,
    role: 3,
  });

  // 4. Ornate Burnished 24K Antique Gold for Baroque Mirror Frames & Scrollwork (with baked BVHTree AO vertexColors)
  const gildedGold = new THREE.MeshStandardMaterial({
    color: 0xedd38a,
    map: baroqueGoldTex.map,
    bumpMap: baroqueGoldTex.bumpMap,
    bumpScale: 0.012,
    roughnessMap: baroqueGoldTex.roughnessMap,
    vertexColors: true,
    roughness: 0.27,
    metalness: 0.86,
    emissive: new THREE.Color(0x281b05),
    emissiveIntensity: 0.14,
    envMapIntensity: 1.65,
  });

  // 4a. Pure Satin-Polished 24K Golden Rose Material
  const goldenRose = new THREE.MeshStandardMaterial({
    color: 0xefd37f,
    vertexColors: true,
    roughness: 0.24,
    metalness: 0.84,
    emissive: new THREE.Color(0x261a04),
    emissiveIntensity: 0.15,
    envMapIntensity: 1.72,
    side: THREE.DoubleSide,
  });

  // 4b. Shadowed Antique Olive-Gold for Back-facing Mirror Frames (matching southern mirrors in _SF_MirrorMaze_Cover)
  const antiqueGoldBack = new THREE.MeshStandardMaterial({
    color: 0xb69c48,
    map: baroqueGoldTex.map,
    bumpMap: baroqueGoldTex.bumpMap,
    bumpScale: 0.012,
    roughnessMap: baroqueGoldTex.roughnessMap,
    vertexColors: true,
    roughness: 0.35,
    metalness: 0.78,
    emissive: new THREE.Color(0x1b1504),
    emissiveIntensity: 0.14,
    envMapIntensity: 1.35,
  });

  // 5. Antique Dark Bronze for Structural Supports, Moldings & Stepped Pedestals
  const antiqueBronze = new THREE.MeshStandardMaterial({
    color: 0x624d39,
    vertexColors: true,
    bumpMap: baroqueGoldTex.bumpMap,
    bumpScale: 0.016,
    roughness: 0.42,
    metalness: 0.74,
    envMapIntensity: 1.25,
  });

  // 6. Standing Baroque Mirror Glass (Deep Antique Silvered Mercury-Glass Surface)
  const mirrorGlass = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: mirrorTex,
    roughness: 0.05,
    metalness: 0.78,
    emissive: new THREE.Color(0x3a647a),
    emissiveMap: mirrorTex,
    emissiveIntensity: 0.22,
    envMapIntensity: 2.1,
  });

  // Inject realistic grazing-angle nebula skylight Fresnel sheen (Dream) & spectral celadon cracks (Horror)
  mirrorGlass.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;
    shader.uniforms.uHorror = horrorUniform;
    shader.vertexShader = shader.vertexShader.replace(
      "#include <common>",
      `#include <common>
      varying vec3 vMirrorWorldPos;
      varying vec3 vMirrorWorldNormal;`,
    );
    shader.vertexShader = shader.vertexShader.replace(
      "#include <worldpos_vertex>",
      `#include <worldpos_vertex>
      vec4 customMirrorWorldPos = vec4(transformed, 1.0);
      vec3 customMirrorNormal = objectNormal;
      #ifdef USE_INSTANCING
        customMirrorWorldPos = instanceMatrix * customMirrorWorldPos;
        customMirrorNormal = mat3(instanceMatrix) * customMirrorNormal;
      #endif
      vMirrorWorldPos = (modelMatrix * customMirrorWorldPos).xyz;
      vMirrorWorldNormal = normalize(mat3(modelMatrix) * customMirrorNormal);`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <common>",
      `#include <common>
      uniform float uTime;
      uniform float uHorror;
      varying vec3 vMirrorWorldPos;
      varying vec3 vMirrorWorldNormal;`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <dithering_fragment>",
      `
      if (uHorror > 0.01) {
        vec2 mUv = fract(vMirrorWorldPos.xz * 0.42 + vec2(vMirrorWorldPos.y * 0.38));
        vec2 center = vec2(0.48, 0.56);
        vec2 d = mUv - center;
        float r = length(d) + 1e-4;
        float ang = atan(d.y, d.x);
        float spokes = abs(sin(ang * 7.0 + sin(r * 18.0) * 0.35));
        float rings = abs(sin(r * 22.0 - ang * 1.5));
        float crackLine = smoothstep(0.05, 0.0, spokes) * smoothstep(0.52, 0.04, r)
                        + smoothstep(0.06, 0.0, rings) * smoothstep(0.42, 0.05, r) * 0.6;
        crackLine = clamp(crackLine, 0.0, 1.0) * uHorror;
        // Tint mirror glass toward Map224 pale celadon-mint & deep abyssal slate-teal
        float luma = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
        vec3 mintGlass = vec3(luma * 0.76 + 0.06, luma * 0.98 + 0.10, luma * 0.88 + 0.08);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, mintGlass, uHorror * 0.78);
        // Cold spectral ice-mint & dark abyssal fracture lines
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.85, 1.0, 0.96), crackLine * 0.75);
      } else {
        // Subtle living nebula skylight Fresnel sheen across corridor mirrors
        vec3 mViewDir = normalize(cameraPosition - vMirrorWorldPos);
        float mFresnel = pow(1.0 - clamp(abs(dot(normalize(vMirrorWorldNormal), mViewDir)), 0.0, 1.0), 2.4);
        float driftBand = 0.5 + 0.5 * sin(
          vMirrorWorldPos.x * 0.24 - vMirrorWorldPos.z * 0.19 + vMirrorWorldPos.y * 0.45 + uTime * 0.48
        );
        vec3 nebulaSheen = mix(vec3(0.46, 0.74, 1.0), vec3(0.86, 0.54, 1.0), driftBand);
        gl_FragColor.rgb += nebulaSheen * (mFresnel * 0.20 + driftBand * 0.045);
      }
      #include <dithering_fragment>
      `,
    );
  };

  // 6b. Mirror Backside (Dark Antique Walnut-Bronze Wainscot Paneling)
  const mirrorBacking = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: mirrorBackTex,
    vertexColors: true,
    roughness: 0.56,
    metalness: 0.24,
    emissive: new THREE.Color(0x100c08),
    emissiveMap: mirrorBackTex,
    emissiveIntensity: 0.16,
    envMapIntensity: 0.9,
  });

  // 7. Grand Shrine Sanctuary Mirror Glass
  const shrineMirrorGlass = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: shrineMirrorTex,
    roughness: 0.04,
    metalness: 0.55,
    emissive: new THREE.Color(0xd88cff),
    emissiveMap: shrineMirrorTex,
    emissiveIntensity: 0.75,
    envMapIntensity: 2.2,
  });

  // 8. Deep Indigo-Violet Gothic Cathedral Masonry (sculpted archivolts, tracery & clustered piers)
  const gothicMasonry = new THREE.MeshStandardMaterial({
    color: 0x24284c,
    bumpMap: slate.bumpMap,
    bumpScale: 0.05,
    roughness: 0.52,
    metalness: 0.32,
    emissive: new THREE.Color(0x0d1026),
    emissiveIntensity: 0.38,
    envMapIntensity: 1.15,
  });

  // 9. Luminous Cathedral Colorful Mosaic Rose Stained Glass Windows
  const stainedGlass = new THREE.MeshStandardMaterial({
    color: 0x26283d,
    map: stainedGlassTex.map,
    bumpMap: stainedGlassTex.bumpMap,
    bumpScale: 0.032,
    roughness: 0.18,
    metalness: 0.08,
    envMapIntensity: 0.28,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: stainedGlassTex.map,
    emissiveIntensity: 0.96,
  });

  // 10. Royal Crimson Velvet for the Sanctuary Throne & Carpet
  const crimsonVelvet = new THREE.MeshStandardMaterial({
    color: 0x8f1d45,
    roughness: 0.82,
    metalness: 0.08,
    emissive: new THREE.Color(0x300616),
    emissiveIntensity: 0.25,
  });

  // 11. Crimson-Red Taper Candle Wax with warm subsurface top-rim translucency (matching _SF_MirrorMaze_Cover & Map224)
  const candleWax = new THREE.MeshStandardMaterial({
    color: 0xe64840,
    vertexColors: true,
    roughness: 0.36,
    metalness: 0.04,
    emissive: new THREE.Color(0x7a1c14),
    emissiveIntensity: 0.48,
  });

  // 11b. Rose-Crimson Ritual Wax for NW Rose Sanctuary Perimeter Candles
  const sanctuaryCandleWax = new THREE.MeshStandardMaterial({
    color: 0xf4608e,
    roughness: 0.34,
    metalness: 0.03,
    emissive: new THREE.Color(0x9a1e58),
    emissiveIntensity: 0.56,
  });

  // 12. Warm Layered Teardrop Candle Flame (white-gold core to amber-orange tip)
  const candleFlame = new THREE.MeshBasicMaterial({
    color: 0xffe8a8,
    vertexColors: true,
  });

  // 12a. Ghostly Phosphor Emerald-Green Ground Candle Flame (Map224 signature green wisps)
  const greenCandleFlame = new THREE.MeshBasicMaterial({
    color: 0x58ff9a,
  });

  // 12a2. Rose-Gold Flame for Sanctuary Ritual Tapers
  const sanctuaryCandleFlame = new THREE.MeshBasicMaterial({
    color: 0xffd6e6,
  });

  // 12b. Soft Misty Candle Halo Sprite
  const candleHaloSprite = new THREE.SpriteMaterial({
    map: candleHaloTex,
    color: 0xffd480,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  // 12c. Soft Eerie Green Halo Sprite
  const greenCandleHaloSprite = new THREE.SpriteMaterial({
    map: candleHaloTex,
    color: 0x3eff8a,
    transparent: true,
    opacity: 0.54,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  // 13. Warm Street Lantern Glass Glow
  const lanternGlow = new THREE.MeshBasicMaterial({
    color: 0xffdf9e,
  });

  // 14. Dark Weathered Graveyard Slate-Timber (Simple Latin Crosses in map224_d58af068.png)
  const wroughtIron = new THREE.MeshStandardMaterial({
    color: 0x1f282e,
    vertexColors: true,
    bumpMap: slate.bumpMap,
    bumpScale: 0.018,
    roughness: 0.82,
    metalness: 0.12,
    emissive: new THREE.Color(0x05080a),
    emissiveIntensity: 0.14,
    envMapIntensity: 0.65,
  });

  // 14b. Ethereal Rose-Quartz Apparition & Mirror-Crack Crystal Material
  const roseCrystal = new THREE.MeshStandardMaterial({
    color: 0xff6ec7,
    roughness: 0.15,
    metalness: 0.4,
    emissive: new THREE.Color(0xc81d77),
    emissiveIntensity: 0.85,
  });

  // 14c. Physically Feathered Volumetric Moonlight & Nebula God-Ray Shaft Shader (Zero Extra Draw Calls)
  const godRayColorUniform = { value: new THREE.Color(0x88b4ff) };
  const godRayBaseOpacityUniform = { value: 0.165 };
  const godRay = new THREE.ShaderMaterial({
    uniforms: {
      uTime: timeUniform,
      uHorror: horrorUniform,
      uColor: godRayColorUniform,
      uBaseOpacity: godRayBaseOpacityUniform,
      uOpacityScale: godRayOpacityScaleUniform,
      uAtmosphereTint: atmosphereTintUniform,
      uBrightness: skyBrightnessUniform,
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uHorror;
      uniform vec3 uColor;
      uniform float uBaseOpacity;
      uniform float uOpacityScale;
      uniform vec3 uAtmosphereTint;
      uniform float uBrightness;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        if (uHorror > 0.85) discard;
        vec3 toCam = cameraPosition - vWorldPos;
        float camDist = length(toCam);
        vec3 viewDir = toCam / max(camDist, 0.001);

        // Smooth cylindrical Fresnel feathering eliminates geometric cone silhouettes
        float ndotv = abs(dot(normalize(vWorldNormal), viewDir));
        float edgeFeather = pow(clamp(ndotv, 0.0, 1.0), 1.65);

        // Organic vertical beam attenuation (brightest in upper-mid cathedral air, dissolves softly at ends)
        float bottomFade = smoothstep(0.0, 0.36, vUv.y);
        float topFade = smoothstep(1.0, 0.74, vUv.y);
        float verticalMask = bottomFade * topFade;

        // Avoid harsh clipping when walking right into a shaft
        float nearFade = smoothstep(1.8, 7.2, camDist);

        // Subtle animated crepuscular beam striations & drifting luminous dust shimmer
        float beamStreaks = 0.78 + 0.22 * sin(vUv.x * 18.8495 + uTime * 0.35 + vWorldPos.x * 0.08)
                                       * cos(vUv.y * 6.283 - uTime * 0.28);
        float dustMote = 0.88 + 0.12 * sin(vWorldPos.y * 0.7 - uTime * 0.9 + vWorldPos.z * 0.3);

        // Chromatic moonlight-to-lavender/gold cathedral stained-glass dispersion along shaft height
        vec3 lowerTint = uColor * vec3(0.86, 0.96, 1.15);
        vec3 upperTint = mix(uColor, vec3(0.95, 0.76, 1.0), 0.35);
        vec3 shaftColor = mix(lowerTint, upperTint, smoothstep(0.15, 0.88, vUv.y));
        shaftColor *= uAtmosphereTint * clamp(uBrightness, 0.4, 1.8);

        float alpha = uBaseOpacity * uOpacityScale * edgeFeather * verticalMask * nearFade
                    * beamStreaks * dustMote * (1.0 - uHorror * 0.92);
        gl_FragColor = vec4(shaftColor, clamp(alpha, 0.0, 0.32));
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    toneMapped: false,
  });

  // 15. Vaulted Starry Sky & Dreamy Nebula Ceiling Material (downward-facing FrontSide vault)
  const starryNebulaSky = new THREE.MeshBasicMaterial({
    map: starryNebulaTex,
    color: 0xffffff,
    side: THREE.FrontSide,
    fog: false,
    toneMapped: false,
  });

  // 15b. GPU-Flowing 360-Degree Celestial Starry Sky, Swirling Nebula & Moonlight Scattering Dome
  const starryNebulaDome = new THREE.ShaderMaterial({
    uniforms: {
      uStarMap: { value: starryNebulaTex },
      uFlowMap: { value: nebulaFlowTex },
      uTime: timeUniform,
      uHorror: horrorUniform,
      uMoonDir: moonDirUniform,
      uAtmosphereTint: atmosphereTintUniform,
      uBrightness: skyBrightnessUniform,
    },
    vertexShader: `
      varying vec3 vLocalDir;
      void main() {
        vLocalDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uStarMap;
      uniform sampler2D uFlowMap;
      uniform float uTime;
      uniform float uHorror;
      uniform vec3 uMoonDir;
      uniform vec3 uAtmosphereTint;
      uniform float uBrightness;
      varying vec3 vLocalDir;

      void main() {
        if (uHorror > 0.92) {
          gl_FragColor = vec4(0.0, 0.008, 0.008, 1.0);
          return;
        }

        vec3 dir = normalize(vLocalDir);
        float elev = max(dir.y, 0.0);

        // Zenith-pinch-free dome projection: smooth continuous coordinates straight overhead!
        vec2 domeUv = dir.xz / (abs(dir.y) + 0.62);

        // 1. Deep nocturnal cosmic sky & crisp sidereal starfield (slow serene drift)
        float starDrift = uTime * 0.0065;
        vec2 starUv = domeUv * 0.62 + vec2(starDrift, starDrift * 0.34);
        vec3 baseSky = texture2D(uStarMap, starUv).rgb;

        // Organic chromatic star twinkle selectively boosting bright pinpoint stars
        float starLuma = dot(baseSky, vec3(0.299, 0.587, 0.114));
        float starMask = smoothstep(0.40, 0.86, starLuma);
        float twinkleWave = sin(starUv.x * 185.0 + uTime * 2.8) * cos(starUv.y * 165.0 - uTime * 2.3);
        float twinkleWave2 = sin((starUv.x + starUv.y) * 110.0 - uTime * 3.7);
        float twinkleBoost = 1.0 + starMask * (twinkleWave * 0.34 + twinkleWave2 * 0.20);
        baseSky *= twinkleBoost;

        // 2. Dual-Layer Domain-Warped Flowing Nebula Gas Currents (ultra-fast 2-tap fluid advection)
        float t1 = uTime * 0.048;
        float t2 = uTime * 0.034;

        // Fluid curl distortion makes cosmic nebula clouds visibly billow, shear & swirl smoothly
        vec2 curlWarp = vec2(
          sin(domeUv.y * 3.8 + uTime * 0.42) * 0.068 + cos(domeUv.x * 2.6 - uTime * 0.31) * 0.036,
          cos(domeUv.x * 3.6 - uTime * 0.38) * 0.068 + sin(domeUv.y * 2.9 + uTime * 0.28) * 0.036
        );

        vec2 flowUvA = domeUv * 0.42 + vec2(t1, -t1 * 0.66) + curlWarp;
        vec2 flowUvB = domeUv * 0.66 + vec2(-t2 * 0.72, -t2 * 0.94) - curlWarp * 0.85;

        vec3 nebA = texture2D(uFlowMap, flowUvA).rgb;
        vec3 nebB = texture2D(uFlowMap, flowUvB).rgb;

        // Constructive interference creates luminous ionized nebula filaments & aurora ribbons
        vec3 flowingNebula = nebA * 0.82 + nebB * 0.72;
        float ionizedCore = clamp(dot(nebA, nebB) * 3.4, 0.0, 1.0);
        float ribbonWave = 0.5 + 0.5 * sin(domeUv.x * 2.4 - domeUv.y * 1.9 + uTime * 0.58);
        vec3 auroraHighlight = mix(
          vec3(0.98, 0.48, 0.96),
          vec3(0.40, 0.90, 1.0),
          ribbonWave
        );
        flowingNebula += auroraHighlight * ionizedCore * 0.62;

        // Flowing celestial light streams stay vivid from eye-level horizon up to zenith
        float upperVaultWeight = smoothstep(-0.12, 0.32, dir.y);
        vec3 skyColor = baseSky * 0.80 + flowingNebula * (0.62 + 0.44 * upperVaultWeight);

        // 3. Realistic Celestial Moonlight Source, Mie Atmospheric Corona & Starlight Scattering
        float moonDot = max(dot(dir, normalize(uMoonDir)), 0.0);
        // Wide atmospheric Rayleigh/Mie scatter around moon direction
        float moonMie = pow(moonDot, 5.0) * 0.34 + pow(moonDot, 18.0) * 0.42;
        // Soft lunar halo + crisp luminous moon core partially veiled by drifting nebula gas
        float cloudOcclusion = 1.0 - clamp(dot(nebA, vec3(0.33)) * 0.48, 0.0, 0.38);
        float moonHalo = pow(moonDot, 78.0) * 0.82 * cloudOcclusion;
        float moonCore = smoothstep(0.9962, 0.9993, moonDot) * 1.45 * cloudOcclusion;

        vec3 moonScatterColor = vec3(0.64, 0.82, 1.0) * moonMie
                              + vec3(0.90, 0.94, 1.0) * moonHalo
                              + vec3(1.0, 0.98, 0.92) * moonCore;
        skyColor += moonScatterColor;

        // Soft nocturnal atmospheric horizon glow for realistic depth transition behind cathedral arches
        float horizonGlow = pow(1.0 - elev, 3.6) * smoothstep(-0.25, 0.08, dir.y);
        skyColor += vec3(0.11, 0.14, 0.28) * horizonGlow * 0.55;

        // Apply atmosphere preset tint & user brightness safely with soft highlight roll-off
        skyColor *= uAtmosphereTint * clamp(uBrightness, 0.35, 1.85);
        skyColor = skyColor / (vec3(1.0) + skyColor * 0.22);

        // Clean dark transition in Horror Mode
        skyColor = mix(skyColor, vec3(0.0, 0.008, 0.008), clamp(uHorror, 0.0, 1.0));
        gl_FragColor = vec4(skyColor, 1.0);
      }
    `,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
    toneMapped: false,
  });

  // 16. Volumetric Overhead Parallax Flowing Nebula Cloud Veil (Downward-facing FrontSide arched canopy)
  const nebulaCloudVeil = new THREE.ShaderMaterial({
    uniforms: {
      uFlowMap: { value: nebulaFlowTex },
      uVeilMask: { value: nebulaVeilTex },
      uTime: timeUniform,
      uHorror: horrorUniform,
      uMoonDir: moonDirUniform,
      uAtmosphereTint: atmosphereTintUniform,
      uBrightness: skyBrightnessUniform,
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uFlowMap;
      uniform sampler2D uVeilMask;
      uniform float uTime;
      uniform float uHorror;
      uniform vec3 uMoonDir;
      uniform vec3 uAtmosphereTint;
      uniform float uBrightness;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        if (uHorror > 0.85) discard;

        // Seamless radial edge mask guarantees ZERO hard canopy boundary
        vec2 centered = vUv - 0.5;
        float r = length(centered);
        float radialMask = smoothstep(0.50, 0.16, r);
        if (radialMask <= 0.001) discard;

        // Faster closer-altitude counter-flowing wisps create rich 3D parallax against outer sky dome
        float t = uTime * 0.068;
        vec2 warp = vec2(
          sin(vUv.y * 6.5 + uTime * 0.55) * 0.056,
          cos(vUv.x * 6.2 - uTime * 0.46) * 0.056
        );
        vec2 uv1 = vUv * 1.60 + vec2(t, -t * 0.62) + warp;
        vec2 uv2 = vUv * 2.25 + vec2(-t * 0.55, -t * 0.82) - warp * 0.78;

        vec3 gas1 = texture2D(uFlowMap, uv1).rgb;
        vec3 gas2 = texture2D(uFlowMap, uv2).rgb;
        vec3 baseVeil = texture2D(uVeilMask, vUv).rgb;

        vec3 cloudColor = gas1 * 0.72 + gas2 * 0.58 + baseVeil * 0.24;

        // Forward-scattered moonlight rim illumination along drifting nebula wisps
        vec3 viewToSky = normalize(vWorldPos - cameraPosition);
        float forwardScatter = pow(max(dot(viewToSky, normalize(uMoonDir)), 0.0), 3.6);
        float wispDensity = clamp(dot(cloudColor, vec3(0.35, 0.35, 0.35)), 0.0, 1.0);
        vec3 silverRim = vec3(0.76, 0.88, 1.0) * forwardScatter * wispDensity * 0.85;

        vec3 finalRgb = (cloudColor + silverRim) * uAtmosphereTint * clamp(uBrightness, 0.4, 1.75);
        float alpha = radialMask * (0.34 + 0.32 * wispDensity) * (1.0 - uHorror);

        gl_FragColor = vec4(finalRgb, clamp(alpha, 0.0, 0.68));
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.FrontSide,
    fog: false,
    toneMapped: false,
  });

  // 17. GPU-Animated Twinkling & Gently Drifting 4-Point Celestial Star Canopy Points Shader
  const starSparklePoints = new THREE.ShaderMaterial({
    uniforms: {
      uSprite: { value: starSparkleTex },
      uTime: timeUniform,
      uHorror: horrorUniform,
      uBrightness: skyBrightnessUniform,
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vColor;
      varying float vTwinkle;

      void main() {
        vColor = color;

        // Deterministic per-star phase from initial coordinates
        float phase = position.x * 0.43 + position.z * 0.61 + position.y * 0.29;

        // Serene overhead celestial drift wrapped seamlessly inside [-46, 46]
        vec3 pos = position;
        pos.x = mod(pos.x + uTime * 0.22 + 46.0, 92.0) - 46.0;
        pos.z = mod(pos.z - uTime * 0.14 + 46.0, 92.0) - 46.0;
        pos.y += sin(uTime * 0.45 + phase) * 0.18;

        // Multi-harmonic organic starlight scintillation
        float tw1 = 0.5 + 0.5 * sin(uTime * (1.8 + fract(abs(phase)) * 2.2) + phase * 3.7);
        float tw2 = 0.5 + 0.5 * cos(uTime * 3.1 - phase * 2.3);
        vTwinkle = 0.48 + 0.52 * (tw1 * 0.68 + tw2 * 0.32);

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        float depth = max(1.5, -mvPosition.z);
        float sizePulse = 0.78 + 0.44 * vTwinkle;
        gl_PointSize = clamp((168.0 / depth) * sizePulse, 2.0, 20.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D uSprite;
      uniform float uHorror;
      uniform float uBrightness;
      varying vec3 vColor;
      varying float vTwinkle;

      void main() {
        if (uHorror > 0.85) discard;
        vec4 tex = texture2D(uSprite, gl_PointCoord);
        if (tex.a < 0.02) discard;
        vec3 col = vColor * tex.rgb * (0.85 + 0.45 * vTwinkle) * clamp(uBrightness, 0.4, 1.7);
        float alpha = tex.a * vTwinkle * 0.90 * (1.0 - uHorror);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });

  const setHorrorMode = (enabled: boolean, terrorLevel = 0.35) => {
    const h = enabled ? Math.min(1.0, 0.62 + terrorLevel * 0.38) : 0.0;
    horrorUniform.value = h;

    if (enabled) {
      // Authentic Map224 Abyssal Palette:
      // Turn off floor reflections completely in horror mode ("把地面反光关掉，因为没有光了"):
      // roughness = 1.0 (completely matte), metalness = 0.0, envMapIntensity = 0.0 (zero reflection), clearcoat = 0.0
      checkeredMarble.color.setHex(floorTextures ? 0xa6c4b8 : 0x566d66);
      checkeredMarble.roughness = 1.0;
      checkeredMarble.metalness = 0.0;
      checkeredMarble.envMapIntensity = 0.0;
      checkeredMarble.clearcoat = 0.0;
      checkeredMarble.clearcoatRoughness = 1.0;

      rotundaFloor.color.setHex(floorTextures ? 0xaecbc0 : 0x5c756e);
      rotundaFloor.roughness = 1.0;
      rotundaFloor.metalness = 0.0;
      rotundaFloor.envMapIntensity = 0.0;
      rotundaFloor.clearcoat = 0.0;
      rotundaFloor.clearcoatRoughness = 1.0;

      mossySlate.color.setHex(floorTextures ? 0x82a699 : 0x3c544c);
      mossySlate.roughness = 1.0;
      mossySlate.metalness = 0.0;
      mossySlate.envMapIntensity = 0.0;

      gildedGold.color.setHex(0x7a7238);
      gildedGold.emissive.setHex(0x141604);
      gildedGold.emissiveIntensity = 0.06;
      goldenRose.color.setHex(0x7a7238);
      goldenRose.emissive.setHex(0x141604);
      goldenRose.emissiveIntensity = 0.05;
      mirrorGlass.emissive.setHex(0x122420);
      mirrorGlass.emissiveIntensity = 0.08 + terrorLevel * 0.06;
      // NW Sanctuary in map224.png has an eerie violet-magenta curse glow
      shrineMarble.color.setHex(0x784a86);
      shrineMarble.roughness = 1.0;
      shrineMarble.metalness = 0.0;
      shrineMarble.envMapIntensity = 0.0;
      shrineMarble.clearcoat = 0.0;
      shrineMarble.clearcoatRoughness = 1.0;
      shrineMarble.emissive.setHex(0x380e42);
      shrineMarble.emissiveIntensity = 0.18;
      shrineMirrorGlass.emissive.setHex(0x8a46aa);
      shrineMirrorGlass.emissiveIntensity = 0.32;
      // Pitch-black abyssal void outside the corridors (matching map224.png)
      gothicMasonry.color.setHex(0x040807);
      gothicMasonry.emissive.setHex(0x010202);
      stainedGlass.emissive.setHex(0x0e2420);
      stainedGlass.emissiveIntensity = 0.12;
      godRayColorUniform.value.setHex(0x4fd1b5);
      godRayBaseOpacityUniform.value = 0.015;
      starryNebulaSky.color.setHex(0x000202);
      // Red taper candles with warm-amber/crimson-orange pinpoint flames as in map224.png
      candleFlame.color.setHex(0xffa852);
      greenCandleFlame.color.setHex(0x40ff88);
      sanctuaryCandleFlame.color.setHex(0xff8ec4);
      sanctuaryCandleWax.emissiveIntensity = 0.68;
      candleHaloSprite.color.setHex(0xff6a28);
      candleHaloSprite.opacity = 0.58;
      greenCandleHaloSprite.opacity = 0.64;
      wroughtIron.color.setHex(0x161f1e);
      roseCrystal.emissive.setHex(0xb832cd);
      roseCrystal.emissiveIntensity = 0.65;
    } else {
      checkeredMarble.color.setHex(0xffffff);
      checkeredMarble.roughness = floorTextures ? 1.0 : 0.24;
      checkeredMarble.metalness = floorTextures ? 0.04 : 0.18;
      checkeredMarble.envMapIntensity = floorTextures ? 0.95 : 1.35;
      checkeredMarble.clearcoat = floorTextures ? 0.72 : 0.0;
      checkeredMarble.clearcoatRoughness = floorTextures ? 0.14 : 0.2;

      rotundaFloor.color.setHex(0xffffff);
      rotundaFloor.roughness = floorTextures ? 1.0 : 0.26;
      rotundaFloor.metalness = floorTextures ? 0.04 : 0.16;
      rotundaFloor.envMapIntensity = floorTextures ? 0.88 : 1.3;
      rotundaFloor.clearcoat = floorTextures ? 0.68 : 0.0;
      rotundaFloor.clearcoatRoughness = floorTextures ? 0.16 : 0.2;

      mossySlate.color.setHex(0xffffff);
      mossySlate.roughness = floorTextures ? 1.0 : 0.52;
      mossySlate.metalness = floorTextures ? 0.02 : 0.15;
      mossySlate.envMapIntensity = floorTextures ? 0.30 : 0.9;

      gildedGold.color.setHex(0xedd38a);
      gildedGold.emissive.setHex(0x281b05);
      gildedGold.emissiveIntensity = 0.14;
      goldenRose.color.setHex(0xefd37f);
      goldenRose.emissive.setHex(0x261a04);
      goldenRose.emissiveIntensity = 0.15;
      mirrorGlass.emissive.setHex(0x3a647a);
      mirrorGlass.emissiveIntensity = 0.22;
      shrineMarble.color.setHex(0xf6c8ff);
      shrineMarble.roughness = floorTextures ? 1.0 : 0.16;
      shrineMarble.metalness = floorTextures ? 0.12 : 0.25;
      shrineMarble.envMapIntensity = floorTextures ? 1.15 : 1.5;
      shrineMarble.clearcoat = floorTextures ? 0.78 : 0.0;
      shrineMarble.clearcoatRoughness = floorTextures ? 0.12 : 0.2;
      shrineMarble.emissive.setHex(0x521d6e);
      shrineMarble.emissiveIntensity = 0.35;
      shrineMirrorGlass.emissive.setHex(0xd88cff);
      shrineMirrorGlass.emissiveIntensity = 0.75;
      stainedGlass.emissive.setHex(0xffffff);
      stainedGlass.emissiveIntensity = 0.96;
      gothicMasonry.color.setHex(0x24284c);
      gothicMasonry.emissive.setHex(0x0d1026);
      godRayColorUniform.value.setHex(0x88b4ff);
      godRayBaseOpacityUniform.value = 0.165;
      starryNebulaSky.color.setHex(0xffffff);
      candleFlame.color.setHex(0xffe8a8);
      greenCandleFlame.color.setHex(0x58ff9a);
      sanctuaryCandleFlame.color.setHex(0xffd6e6);
      sanctuaryCandleWax.emissiveIntensity = 0.56;
      candleHaloSprite.color.setHex(0xffd480);
      candleHaloSprite.opacity = 0.72;
      greenCandleHaloSprite.opacity = 0.54;
      wroughtIron.color.setHex(0x1f282e);
      roseCrystal.emissive.setHex(0xc81d77);
      roseCrystal.emissiveIntensity = 0.85;
    }
  };

  const setAtmosphereVisuals = (
    tintRgb: readonly [number, number, number],
    brightnessMultiplier: number,
  ) => {
    atmosphereTintUniform.value.set(tintRgb[0], tintRgb[1], tintRgb[2]);
    skyBrightnessUniform.value = Math.max(0.25, Math.min(2.2, brightnessMultiplier));
  };

  const setDynamicLightEffects = (
    godRayOpacityScale: number,
    candleHaloOpacity: number,
  ) => {
    godRayOpacityScaleUniform.value = godRayOpacityScale;
    candleHaloSprite.opacity = candleHaloOpacity;
    greenCandleHaloSprite.opacity = candleHaloOpacity * 0.82;
  };

  const setFloorKit3DMode = (enabled: boolean) => {
    floorKit3DUniform.value = enabled ? 1.0 : 0.0;
  };

  return {
    checkeredMarble,
    rotundaFloor,
    mossySlate,
    shrineMarble,
    gildedGold,
    goldenRose,
    antiqueGoldBack,
    antiqueBronze,
    mirrorGlass,
    mirrorBacking,
    shrineMirrorGlass,
    gothicMasonry,
    stainedGlass,
    crimsonVelvet,
    candleWax,
    sanctuaryCandleWax,
    candleFlame,
    greenCandleFlame,
    sanctuaryCandleFlame,
    candleHaloSprite,
    greenCandleHaloSprite,
    lanternGlow,
    wroughtIron,
    roseCrystal,
    godRay,
    starryNebulaSky,
    starryNebulaDome,
    nebulaCloudVeil,
    starSparklePoints,
    setHorrorMode,
    setAtmosphereVisuals,
    setDynamicLightEffects,
    setFloorKit3DMode,
    updateUniforms: (elapsedTime: number) => {
      timeUniform.value = elapsedTime;
    },
    dispose: () => {
      checkered.map.dispose();
      checkered.bumpMap.dispose();
      checkered.roughnessMap.dispose();
      rotundaFloorTex.map.dispose();
      rotundaFloorTex.bumpMap.dispose();
      slate.map.dispose();
      slate.bumpMap.dispose();
      stainedGlassTex.map.dispose();
      stainedGlassTex.bumpMap.dispose();
      mirrorTex.dispose();
      mirrorBackTex.dispose();
      shrineMirrorTex.dispose();
      candleHaloTex.dispose();
      baroqueGoldTex.map.dispose();
      baroqueGoldTex.bumpMap.dispose();
      baroqueGoldTex.roughnessMap.dispose();
      starryNebulaTex.dispose();
      nebulaFlowTex.dispose();
      nebulaVeilTex.dispose();
      starSparkleTex.dispose();
      checkeredMarble.dispose();
      rotundaFloor.dispose();
      mossySlate.dispose();
      shrineMarble.dispose();
      gildedGold.dispose();
      goldenRose.dispose();
      antiqueGoldBack.dispose();
      antiqueBronze.dispose();
      mirrorGlass.dispose();
      mirrorBacking.dispose();
      shrineMirrorGlass.dispose();
      gothicMasonry.dispose();
      stainedGlass.dispose();
      crimsonVelvet.dispose();
      candleWax.dispose();
      sanctuaryCandleWax.dispose();
      candleFlame.dispose();
      greenCandleFlame.dispose();
      sanctuaryCandleFlame.dispose();
      candleHaloSprite.dispose();
      greenCandleHaloSprite.dispose();
      lanternGlow.dispose();
      wroughtIron.dispose();
      roseCrystal.dispose();
      godRay.dispose();
      starryNebulaSky.dispose();
      starryNebulaDome.dispose();
      nebulaCloudVeil.dispose();
      starSparklePoints.dispose();
    },
  };
}

/**
 * Generates a 1024x1024 High-Definition Seamless Celestial Starry Sky & Dreamy Nebula texture
 * featuring silky multi-layered amethyst-violet, rose-magenta, sapphire-cyan, and champagne-gold
 * galactic nebula clouds, cosmic dust lanes, 2,800 multi-spectral pinpoint stars,
 * and crisp 4-point diffraction stars.
 */
function createStarryNebulaCeilingTexture(
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  // 1. Deep nocturnal velvet-indigo & cosmic midnight base
  const bgGrad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.05,
    size * 0.5,
    size * 0.5,
    size * 0.75,
  );
  bgGrad.addColorStop(0.0, "#110b2e");
  bgGrad.addColorStop(0.45, "#0a0822");
  bgGrad.addColorStop(0.8, "#060618");
  bgGrad.addColorStop(1.0, "#040512");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, size, size);

  let seed = 918273;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Helper to paint an ultra-soft elliptical nebula cloud billow (wrapping across edges for seamless tiling)
  const drawNebulaCloud = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    angle: number,
    c0: string,
    c1: string,
  ) => {
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const px = cx + ox;
        const py = cy + oy;
        const maxR = Math.max(rx, ry);
        if (
          px + maxR < 0 ||
          px - maxR > size ||
          py + maxR < 0 ||
          py - maxR > size
        ) {
          continue;
        }
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(angle);
        ctx.scale(1, ry / Math.max(1, rx));
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
        g.addColorStop(0.0, c0);
        g.addColorStop(0.42, c1);
        g.addColorStop(0.75, c1.replace(/0\.\d+\)/, "0.05)"));
        g.addColorStop(1.0, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  };

  // 2. Sweeping Grand Galactic Nebula River & Multi-Layered Dreamy Nebula Clouds
  ctx.save();
  ctx.globalCompositeOperation = "screen";

  const mainNebulaClusters: [
    number,
    number,
    number,
    number,
    number,
    string,
    string,
  ][] = [
    // Primary sweeping Dream Nebula river
    [
      size * 0.18,
      size * 0.82,
      290,
      165,
      -0.65,
      "rgba(168, 85, 247, 0.46)",
      "rgba(109, 40, 217, 0.20)",
    ],
    [
      size * 0.34,
      size * 0.64,
      330,
      180,
      -0.58,
      "rgba(236, 72, 153, 0.44)",
      "rgba(147, 51, 234, 0.22)",
    ],
    [
      size * 0.5,
      size * 0.5,
      360,
      200,
      -0.52,
      "rgba(192, 132, 252, 0.48)",
      "rgba(99, 102, 241, 0.22)",
    ],
    [
      size * 0.68,
      size * 0.34,
      320,
      175,
      -0.62,
      "rgba(56, 189, 248, 0.44)",
      "rgba(124, 58, 237, 0.20)",
    ],
    [
      size * 0.84,
      size * 0.18,
      280,
      155,
      -0.7,
      "rgba(244, 114, 182, 0.42)",
      "rgba(79, 70, 229, 0.18)",
    ],
    // Secondary Aurora Cyan & Orchid Nebula Wings
    [
      size * 0.25,
      size * 0.28,
      270,
      170,
      0.45,
      "rgba(56, 189, 248, 0.40)",
      "rgba(45, 212, 191, 0.16)",
    ],
    [
      size * 0.76,
      size * 0.72,
      285,
      170,
      0.52,
      "rgba(217, 70, 239, 0.42)",
      "rgba(124, 58, 237, 0.18)",
    ],
    // Luminous Champagne-Gold, Rose-Pink & Ice-Cyan Nebula Cores
    [
      size * 0.48,
      size * 0.5,
      175,
      100,
      -0.48,
      "rgba(253, 224, 71, 0.30)",
      "rgba(244, 114, 182, 0.15)",
    ],
    [
      size * 0.34,
      size * 0.64,
      155,
      90,
      -0.6,
      "rgba(251, 207, 232, 0.36)",
      "rgba(192, 132, 252, 0.16)",
    ],
    [
      size * 0.66,
      size * 0.35,
      160,
      95,
      -0.55,
      "rgba(165, 243, 252, 0.38)",
      "rgba(56, 189, 248, 0.16)",
    ],
  ];

  for (const [cx, cy, rx, ry, ang, c0, c1] of mainNebulaClusters) {
    drawNebulaCloud(cx, cy, rx, ry, ang, c0, c1);
  }

  // 130 procedural soft FBM-style nebula cloud billows (zero hard lines!)
  const palette: [string, string][] = [
    ["rgba(192, 132, 252, 0.24)", "rgba(126, 34, 206, 0.08)"],
    ["rgba(244, 114, 182, 0.23)", "rgba(190, 24, 93, 0.08)"],
    ["rgba(56, 189, 248, 0.23)", "rgba(3, 105, 161, 0.08)"],
    ["rgba(129, 140, 248, 0.22)", "rgba(67, 56, 202, 0.08)"],
    ["rgba(253, 224, 71, 0.16)", "rgba(217, 119, 6, 0.05)"],
    ["rgba(94, 234, 212, 0.20)", "rgba(15, 118, 110, 0.06)"],
  ];

  for (let i = 0; i < 130; i++) {
    const t = i / 130;
    const alongBand = i % 4 !== 0;
    const bx = alongBand
      ? size * (0.05 + t * 0.9) + (rand() - 0.5) * 320
      : rand() * size;
    const by = alongBand
      ? size * (0.95 - t * 0.9) + (rand() - 0.5) * 320
      : rand() * size;
    const rx = 50 + rand() * 140;
    const ry = rx * (0.45 + rand() * 0.45);
    const ang = (rand() - 0.5) * Math.PI;
    const [c0, c1] = palette[i % palette.length];
    drawNebulaCloud(
      ((bx % size) + size) % size,
      ((by % size) + size) % size,
      rx,
      ry,
      ang,
      c0,
      c1,
    );
  }
  ctx.restore();

  // 3. Dark Cosmic Dust Rifts weaving through the galactic band for astronomical depth contrast
  for (let i = 0; i < 22; i++) {
    const t = i / 22;
    const dx = size * (0.12 + t * 0.76) + (rand() - 0.5) * 140;
    const dy = size * (0.88 - t * 0.76) + (rand() - 0.5) * 140;
    drawNebulaCloud(
      dx,
      dy,
      65 + rand() * 85,
      26 + rand() * 34,
      -0.6 + (rand() - 0.5) * 0.4,
      "rgba(4, 5, 18, 0.48)",
      "rgba(7, 9, 26, 0.20)",
    );
  }

  // 4. 2,800 Multi-Spectral Pinpoint & Twinkling Stars
  const starColors = [
    "#ffffff",
    "#e0f2fe",
    "#fae8ff",
    "#fef08a",
    "#bae6fd",
    "#fbcfe8",
    "#ddd6fe",
  ];
  for (let s = 0; s < 2800; s++) {
    const sx = rand() * size;
    const sy = rand() * size;
    const mag = rand();
    const radius = mag > 0.96 ? 1.55 : mag > 0.78 ? 1.05 : 0.65;
    const alpha = 0.4 + mag * 0.6;
    ctx.fillStyle = starColors[s % starColors.length];
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(sx, sy, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1.0;

  // 5. 65 Delicate 4-Point Diffraction Hero Stars (refined size so they never look bloated)
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (let h = 0; h < 65; h++) {
    const hx = (0.04 + rand() * 0.92) * size;
    const hy = (0.04 + rand() * 0.92) * size;
    const isMajor = h < 20;
    const glowR = isMajor ? 7.5 + rand() * 4.5 : 4.5 + rand() * 3.0;
    const spikeLen = isMajor ? 10 + rand() * 6 : 5.5 + rand() * 3.5;

    const haloColor =
      h % 4 === 0
        ? "rgba(254, 240, 138, 0.88)"
        : h % 4 === 1
          ? "rgba(186, 230, 253, 0.92)"
          : h % 4 === 2
            ? "rgba(245, 208, 254, 0.90)"
            : "rgba(255, 255, 255, 0.95)";

    const sGrad = ctx.createRadialGradient(hx, hy, 0.4, hx, hy, glowR);
    sGrad.addColorStop(0.0, "#ffffff");
    sGrad.addColorStop(0.32, haloColor);
    sGrad.addColorStop(1.0, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = sGrad;
    ctx.beginPath();
    ctx.arc(hx, hy, glowR, 0, Math.PI * 2);
    ctx.fill();

    // Crisp 4-point star flare spikes
    ctx.strokeStyle = haloColor;
    ctx.lineWidth = isMajor ? 1.15 : 0.85;
    ctx.beginPath();
    ctx.moveTo(hx - spikeLen, hy);
    ctx.lineTo(hx + spikeLen, hy);
    ctx.moveTo(hx, hy - spikeLen);
    ctx.lineTo(hx, hy + spikeLen);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates a 512x512 radially-faded circular Volumetric Dream Nebula Canopy texture
 * with zero outer border edges for the parallax ceiling nebula canopy.
 */
function createNebulaCloudVeilTexture(
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  ctx.clearRect(0, 0, size, size);

  let seed = 7719;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const puffs: [number, number, number, string][] = [
    [size * 0.5, size * 0.5, size * 0.45, "rgba(192, 132, 252, 0.48)"],
    [size * 0.35, size * 0.42, size * 0.32, "rgba(244, 114, 182, 0.46)"],
    [size * 0.65, size * 0.56, size * 0.34, "rgba(56, 189, 248, 0.44)"],
    [size * 0.46, size * 0.62, size * 0.26, "rgba(253, 224, 71, 0.32)"],
    [size * 0.56, size * 0.36, size * 0.28, "rgba(94, 234, 212, 0.38)"],
    [size * 0.32, size * 0.64, size * 0.25, "rgba(168, 85, 247, 0.40)"],
    [size * 0.68, size * 0.34, size * 0.26, "rgba(236, 72, 153, 0.38)"],
  ];

  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (const [cx, cy, r, c0] of puffs) {
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
    g.addColorStop(0.0, c0);
    g.addColorStop(0.5, c0.replace(/0\.\d+\)/, "0.18)"));
    g.addColorStop(1.0, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Embedded sparkling starlight cluster inside the nebula canopy
  for (let i = 0; i < 90; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = Math.sqrt(rand()) * size * 0.4;
    const sx = size * 0.5 + Math.cos(angle) * dist;
    const sy = size * 0.5 + Math.sin(angle) * dist;
    const sr = i % 7 === 0 ? 1.8 : 1.0;
    ctx.fillStyle =
      i % 3 === 0
        ? "rgba(255, 250, 210, 0.85)"
        : i % 3 === 1
          ? "rgba(224, 242, 254, 0.85)"
          : "rgba(255, 255, 255, 0.8)";
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

/**
 * Generates a 128x128 4-point glowing star flare sprite texture for 3D celestial star particles.
 */
function createStarSparkleSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const c = size * 0.5;

  const grad = ctx.createRadialGradient(c, c, 1, c, c, c);
  grad.addColorStop(0.0, "rgba(255, 255, 255, 1.0)");
  grad.addColorStop(0.22, "rgba(235, 245, 255, 0.82)");
  grad.addColorStop(0.55, "rgba(192, 168, 255, 0.25)");
  grad.addColorStop(1.0, "rgba(0, 0, 0, 0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // 4-point star flare spikes
  ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
  ctx.beginPath();
  ctx.moveTo(c, 4);
  ctx.quadraticCurveTo(c + 4, c - 4, size - 4, c);
  ctx.quadraticCurveTo(c + 4, c + 4, c, size - 4);
  ctx.quadraticCurveTo(c - 4, c + 4, 4, c);
  ctx.quadraticCurveTo(c - 4, c - 4, c, 4);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

/**
 * Generates a 512x512 seamless, star-free pure nebula gas & ionized filament texture
 * with full 3x3 edge wrapping so GPU UV-advected flow shaders drift and swirl endlessly
 * with zero seams or smeared stars.
 */
function createSeamlessNebulaFlowTexture(
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, size, size);

  let seed = 48271;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const drawWrappedBillow = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    angle: number,
    c0: string,
    c1: string,
  ) => {
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const px = cx + ox;
        const py = cy + oy;
        const maxR = Math.max(rx, ry);
        if (
          px + maxR < 0 ||
          px - maxR > size ||
          py + maxR < 0 ||
          py - maxR > size
        ) {
          continue;
        }
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(angle);
        ctx.scale(1, ry / Math.max(1, rx));
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
        g.addColorStop(0.0, c0);
        g.addColorStop(0.45, c1);
        g.addColorStop(1.0, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  };

  ctx.save();
  ctx.globalCompositeOperation = "screen";

  const gasPalette: [string, string][] = [
    ["rgba(168, 85, 247, 0.36)", "rgba(91, 33, 182, 0.12)"], // Royal amethyst
    ["rgba(244, 114, 182, 0.34)", "rgba(157, 23, 77, 0.11)"], // Dreamy rose-magenta
    ["rgba(56, 189, 248, 0.35)", "rgba(14, 116, 144, 0.11)"], // Celestial ice-cyan
    ["rgba(129, 140, 248, 0.30)", "rgba(55, 48, 163, 0.10)"], // Midnight sapphire-indigo
    ["rgba(253, 224, 71, 0.22)", "rgba(217, 119, 6, 0.06)"], // Champagne starlight gold
    ["rgba(94, 234, 212, 0.28)", "rgba(15, 118, 110, 0.08)"], // Aurora teal
  ];

  // Sweeping luminous galactic gas billows & wispy filaments (wrapped across tile seams)
  for (let i = 0; i < 95; i++) {
    const alongStream = i % 3 !== 0;
    const t = i / 95;
    const cx = alongStream
      ? (t * size + (rand() - 0.5) * 180 + size) % size
      : rand() * size;
    const cy = alongStream
      ? ((1 - t) * size + (rand() - 0.5) * 180 + size) % size
      : rand() * size;
    const isFilament = i % 4 === 0;
    const rx = isFilament ? 68 + rand() * 88 : 42 + rand() * 78;
    const ry = isFilament ? rx * (0.22 + rand() * 0.18) : rx * (0.48 + rand() * 0.38);
    const angle = alongStream
      ? -0.62 + (rand() - 0.5) * 0.65
      : (rand() - 0.5) * Math.PI;
    const [c0, c1] = gasPalette[i % gasPalette.length];
    drawWrappedBillow(cx, cy, rx, ry, angle, c0, c1);
  }
  ctx.restore();

  // Subtle dark cosmic dust lanes carved between billows for crisp flowing contrast
  for (let i = 0; i < 16; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    drawWrappedBillow(
      cx,
      cy,
      55 + rand() * 65,
      20 + rand() * 24,
      -0.6 + (rand() - 0.5) * 0.8,
      "rgba(2, 3, 10, 0.55)",
      "rgba(4, 5, 16, 0.22)",
    );
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}
