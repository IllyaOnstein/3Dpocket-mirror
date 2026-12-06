/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Studio PBR Lighting Rig, Atmosphere & Progressive Offline Super-Sampling Accumulator
 * for the 3D Dream Mirror Labyrinth.
 */

import * as THREE from "three";
import { LANDMARKS, tileToWorld } from "./labyrinthData";
import {
  NebulaLightingModulation,
  computeNebulaLightingModulation,
} from "./nebulaAtmosphere";

export type AtmospherePresetId =
  | "dream"
  | "blueprint"
  | "sanctuary"
  | "horror";

export interface LabyrinthLightingRig {
  lightsGroup: THREE.Group;
  shrineLight: THREE.PointLight;
  rotundaLight: THREE.PointLight;
  courtyardLight: THREE.PointLight;
  lanternLights: THREE.PointLight[];
  keyLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  applyAtmospherePreset: (
    preset: AtmospherePresetId,
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    isFirstPerson?: boolean,
    brightnessMultiplier?: number,
  ) => void;
  updateLights: (
    elapsedTime: number,
    isHorrorMode?: boolean,
    terrorLevel?: number,
  ) => NebulaLightingModulation;
}

export function getBaseExposure(
  preset: AtmospherePresetId,
  isFirstPerson = false,
): number {
  if (preset === "horror") return isFirstPerson ? 0.96 : 0.92;
  if (preset === "sanctuary") return isFirstPerson ? 1.25 : 1.2;
  if (preset === "blueprint") return 1.22;
  return 1.15;
}

export function createLabyrinthLighting(
  scene: THREE.Scene,
  isSoftwareGl: boolean,
): LabyrinthLightingRig {
  const lightsGroup = new THREE.Group();

  // 1. Hemisphere Fill: Cool sapphire cathedral vault sky vs deep obsidian-violet abyss ground
  const hemiLight = new THREE.HemisphereLight(0x6b8cff, 0x18122b, 1.35);
  hemiLight.position.set(0, 50, 0);
  lightsGroup.add(hemiLight);

  // 2. Primary Key Light: Moonlight streaming from upper-right cathedral lancet windows
  const keyLight = new THREE.DirectionalLight(0xa8c5ff, 1.85);
  keyLight.position.set(32, 48, 22);
  keyLight.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    const d = 38;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.camera.near = 8;
    keyLight.shadow.camera.far = 105;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    keyLight.shadow.camera.updateProjectionMatrix();
  }
  lightsGroup.add(keyLight);

  // 3. Warm Rim / Backlight to catch the gilded gold mirror frames & finials
  const goldRimLight = new THREE.DirectionalLight(0xffcf87, 1.15);
  goldRimLight.position.set(-28, 30, -34);
  lightsGroup.add(goldRimLight);

  // 4. Focal Point Light 1: Rose Altar & Sovereign Throne (-28, -31.5) from speculum_noctis_map_data.json
  const [sx, sy, sz] = tileToWorld(
    LANDMARKS.sanctuaryAltar.grid.x,
    LANDMARKS.sanctuaryAltar.grid.y,
  );
  const shrineLight = new THREE.PointLight(
    LANDMARKS.sanctuaryAltar.lightColor,
    62,
    30,
    1.55,
  );
  shrineLight.position.set(sx, sy + 2.8, sz + 2.0);
  lightsGroup.add(shrineLight);

  // 5. Focal Point Light 2: Central Octagonal Mirror Gazebo (-2, -0.5) from speculum_noctis_map_data.json
  const [rx, ry, rz] = tileToWorld(
    LANDMARKS.centralPavilion.grid.x,
    LANDMARKS.centralPavilion.grid.y,
  );
  const rotundaLight = new THREE.PointLight(
    LANDMARKS.centralPavilion.lightColor,
    42,
    24,
    1.6,
  );
  rotundaLight.position.set(rx, ry + 3.0, rz);
  lightsGroup.add(rotundaLight);

  // 6. Focal Point Light 3: South-West CircleLisette Cloister Sanctuary (grid 18, 55 -> world -21, 15.5)
  const [cx, cy, cz] = tileToWorld(18, 55);
  const courtyardLight = new THREE.PointLight(0xc8bcff, 45, 25, 1.6);
  courtyardLight.position.set(cx, cy + 3.2, cz);
  lightsGroup.add(courtyardLight);

  const lanternLights: THREE.PointLight[] = [];

  // Freeze all light world matrices once (lights never move in world space)
  lightsGroup.updateMatrixWorld(true);
  lightsGroup.traverse((obj) => {
    obj.matrixAutoUpdate = false;
    obj.matrixWorldAutoUpdate = false;
  });

  scene.add(lightsGroup);

  let activePreset: AtmospherePresetId = "dream";
  let activeBrightness = 1.0;
  let baseKeyIntensity = 1.85;
  let baseRimIntensity = 1.15;

  const setSceneBgAndFog = (
    targetScene: THREE.Scene,
    hex: number,
    density: number,
  ) => {
    if (targetScene.background instanceof THREE.Color) {
      targetScene.background.setHex(hex);
    } else {
      targetScene.background = new THREE.Color(hex);
    }
    if (targetScene.fog instanceof THREE.FogExp2) {
      targetScene.fog.color.setHex(hex);
      targetScene.fog.density = density;
    } else {
      targetScene.fog = new THREE.FogExp2(hex, density);
    }
  };

  const applyAtmospherePreset = (
    preset: AtmospherePresetId,
    targetScene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    isFirstPerson = false,
    brightnessMultiplier = 1.0,
  ) => {
    const b = Math.max(0.1, Math.min(3.0, brightnessMultiplier));
    activePreset = preset;
    activeBrightness = b;
    if (preset === "horror") {
      // Map224 Authentic Psychological Horror Mode:
      // Dark abyssal void (#000202), balanced darkness fog so the player's handheld lantern
      // clearly lights up the immediate path & surrounding corridor walls (8-14m),
      // while distant corridors beyond the lantern reach fade into pitch-black darkness.
      const fogDensity = isFirstPerson ? 0.038 : 0.016;
      setSceneBgAndFog(targetScene, 0x000202, fogDensity);
      targetScene.environmentIntensity = (isFirstPerson ? 0.03 : 0.08) * b;
      hemiLight.color.setHex(0x32645a);
      hemiLight.groundColor.setHex(0x010202);
      hemiLight.intensity = (isFirstPerson ? 0.06 : 0.22) * b;
      keyLight.color.setHex(0x52998a);
      baseKeyIntensity = (isFirstPerson ? 0.05 : 0.38) * b;
      keyLight.intensity = baseKeyIntensity;
      goldRimLight.color.setHex(0x768856);
      baseRimIntensity = (isFirstPerson ? 0.0 : 0.15) * b;
      goldRimLight.intensity = baseRimIntensity;
      // Top-left Sanctuary in map224.png has an eerie violet-magenta curse beacon
      shrineLight.color.setHex(0xd946ef);
      shrineLight.intensity = (isFirstPerson ? 24 : 32) * b;
      // Central Mirror Circle in map224.png has a haunting emerald-teal aura
      rotundaLight.color.setHex(0x4fd1b5);
      rotundaLight.intensity = (isFirstPerson ? 18 : 28) * b;
      // SW Cloister has a cold spectral jade-cyan glow
      courtyardLight.color.setHex(0x5eead4);
      courtyardLight.intensity = (isFirstPerson ? 14 : 24) * b;
    } else if (preset === "dream") {
      targetScene.environmentIntensity = 1.0 * b;
      // Reference 1: Cinematic Dreamy Midnight Indigo-Violet & Rose-Gold
      setSceneBgAndFog(targetScene, 0x0d0e1c, 0.0075);
      hemiLight.color.setHex(0x6b8cff);
      hemiLight.groundColor.setHex(0x18122b);
      hemiLight.intensity = 1.35 * b;
      keyLight.color.setHex(0xa8c5ff);
      baseKeyIntensity = 1.85 * b;
      keyLight.intensity = baseKeyIntensity;
      goldRimLight.color.setHex(0xffcf87);
      baseRimIntensity = 1.15 * b;
      goldRimLight.intensity = baseRimIntensity;
      shrineLight.color.setHex(0xf078ff);
      shrineLight.intensity = 48 * b;
      rotundaLight.color.setStyle(LANDMARKS.centralPavilion.lightColor);
      rotundaLight.intensity = 42 * b;
      courtyardLight.color.setHex(0xc8bcff);
      courtyardLight.intensity = 45 * b;
    } else if (preset === "blueprint") {
      // Reference 2: Map224 Emerald-Teal & Pitch-Black Cartographic Mood
      targetScene.environmentIntensity = 1.0 * b;
      setSceneBgAndFog(targetScene, 0x030508, 0.0045);
      hemiLight.color.setHex(0x78e8c8);
      hemiLight.groundColor.setHex(0x081412);
      hemiLight.intensity = 1.55 * b;
      keyLight.color.setHex(0xb8ffe8);
      baseKeyIntensity = 1.95 * b;
      keyLight.intensity = baseKeyIntensity;
      goldRimLight.color.setHex(0xffcf87);
      baseRimIntensity = 1.15 * b;
      goldRimLight.intensity = baseRimIntensity;
      shrineLight.color.setHex(0xff6ec7);
      shrineLight.intensity = 52 * b;
      rotundaLight.color.setStyle(LANDMARKS.centralPavilion.lightColor);
      rotundaLight.intensity = 42 * b;
      courtyardLight.color.setHex(0xc8bcff);
      courtyardLight.intensity = 45 * b;
    } else if (preset === "sanctuary") {
      // Ethereal Amethyst & Gilded Rose Twilight
      targetScene.environmentIntensity = 1.0 * b;
      setSceneBgAndFog(targetScene, 0x140d24, 0.008);
      hemiLight.color.setHex(0xb388ff);
      hemiLight.groundColor.setHex(0x241038);
      hemiLight.intensity = 1.45 * b;
      keyLight.color.setHex(0xe2b8ff);
      baseKeyIntensity = 1.9 * b;
      keyLight.intensity = baseKeyIntensity;
      goldRimLight.color.setHex(0xffcf87);
      baseRimIntensity = 1.15 * b;
      goldRimLight.intensity = baseRimIntensity;
      shrineLight.color.setHex(0xff66cc);
      shrineLight.intensity = 58 * b;
      rotundaLight.color.setStyle(LANDMARKS.centralPavilion.lightColor);
      rotundaLight.intensity = 42 * b;
      courtyardLight.color.setHex(0xc8bcff);
      courtyardLight.intensity = 45 * b;
    }
    renderer.toneMappingExposure = getBaseExposure(preset, isFirstPerson) * b;
  };

  const updateLights = (
    elapsedTime: number,
    isHorrorMode = false,
    terrorLevel = 0.25,
  ): NebulaLightingModulation => {
    const mod = computeNebulaLightingModulation(
      elapsedTime,
      activePreset,
      isHorrorMode,
      terrorLevel,
      activeBrightness,
    );

    if (!isHorrorMode && activePreset !== "horror") {
      hemiLight.color.setRGB(
        mod.hemiSkyRgb[0],
        mod.hemiSkyRgb[1],
        mod.hemiSkyRgb[2],
        THREE.SRGBColorSpace,
      );
      keyLight.intensity = baseKeyIntensity * mod.keyIntensityScale;
      goldRimLight.intensity = baseRimIntensity * mod.rimIntensityScale;
    }

    shrineLight.intensity = mod.shrineIntensity;
    rotundaLight.intensity = mod.rotundaIntensity;
    courtyardLight.intensity = mod.courtyardIntensity;

    return mod;
  };

  return {
    lightsGroup,
    shrineLight,
    rotundaLight,
    courtyardLight,
    lanternLights,
    keyLight,
    hemiLight,
    applyAtmospherePreset,
    updateLights,
  };
}
