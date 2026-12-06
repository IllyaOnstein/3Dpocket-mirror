/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Character Studio Rig, Sculptor Turntable Pedestal & 25-Bone Gait Engine (`characterWhitebox.ts`).
 *
 * All procedural rough character meshes for Goldia and Lisette have been removed and
 * replaced 100% by their VRM 1.0 models (`/assets/aistudio/goldia.vrm` and `/assets/aistudio/lisette.vrm`)
 * via `vrmLisetteLoader.ts` (`attachCharacterVrmToRig`).
 *
 * This module provides:
 * - The Sculptor's Turntable Pedestal (`pedestalGroup`)
 * - The 25-Bone Hierarchical Skeleton (`THREE.Skeleton` + toggleable 3D joint/link visualizers)
 * - Pure biomechanical gait evaluation (`walk`, `run`, `idle`, `curtsy`, `pose`)
 * - Turnaround & Portrait camera presets (`TURNAROUND_CAMERA_VIEWS`)
 */

import * as THREE from "three";

export type ClayFinishMode = "painted" | "clay" | "wireframe" | "silhouette";

export type TurnaroundViewId =
  | "perspective"
  | "front"
  | "side"
  | "back"
  | "threeQuarter"
  | "faceFront"
  | "faceThreeQuarter"
  | "faceSide";

export type CharacterAnimationMode =
  | "walk"
  | "run"
  | "idle"
  | "curtsy"
  | "pose";

export type CharacterBoneId =
  | "root"
  | "pelvis"
  | "skirtBell"
  | "spine"
  | "chest"
  | "neck"
  | "head"
  | "leftHairWing"
  | "rightHairWing"
  | "ponytail"
  | "laceBow"
  | "leftShoulder"
  | "leftForeArm"
  | "leftHand"
  | "rightShoulder"
  | "rightForeArm"
  | "rightHand"
  | "leftUpLeg"
  | "leftLeg"
  | "leftFoot"
  | "leftToe"
  | "rightUpLeg"
  | "rightLeg"
  | "rightFoot"
  | "rightToe";

export type CharacterModelId = "goldia" | "lisette";

export interface EulerTriplet {
  x: number;
  y: number;
  z: number;
}

export interface CharacterSkeletalPose {
  mode: CharacterAnimationMode;
  phaseRad: number;
  pelvisOffset: EulerTriplet;
  pelvisRot: EulerTriplet;
  spineRot: EulerTriplet;
  chestRot: EulerTriplet;
  neckRot: EulerTriplet;
  headRot: EulerTriplet;
  leftHipRot: EulerTriplet;
  leftKneeRot: EulerTriplet;
  leftAnkleRot: EulerTriplet;
  rightHipRot: EulerTriplet;
  rightKneeRot: EulerTriplet;
  rightAnkleRot: EulerTriplet;
  leftShoulderRot: EulerTriplet;
  leftElbowRot: EulerTriplet;
  leftWristRot: EulerTriplet;
  rightShoulderRot: EulerTriplet;
  rightElbowRot: EulerTriplet;
  rightWristRot: EulerTriplet;
  skirtSwayRot: EulerTriplet;
  leftHairWingRot: EulerTriplet;
  rightHairWingRot: EulerTriplet;
  ponytailRot: EulerTriplet;
  laceBowRot: EulerTriplet;
}

export const CHARACTER_ANIMATION_MODES: ReadonlyArray<{
  id: CharacterAnimationMode;
  label: string;
  shortLabel: string;
  defaultCycleHz: number;
}> = [
  {
    id: "walk",
    label: "自然行走 (Walk)",
    shortLabel: "走路 (Walk)",
    defaultCycleHz: 1.05,
  },
  {
    id: "run",
    label: "轻盈奔跑 (Run)",
    shortLabel: "跑步 (Run)",
    defaultCycleHz: 1.75,
  },
  {
    id: "idle",
    label: "待机呼吸 (Idle)",
    shortLabel: "待机 (Idle)",
    defaultCycleHz: 0.45,
  },
  {
    id: "curtsy",
    label: "哥特提裙礼 (Curtsy)",
    shortLabel: "提裙礼 (Curtsy)",
    defaultCycleHz: 0.38,
  },
  {
    id: "pose",
    label: "静态三视图 (Pose)",
    shortLabel: "三视图定姿",
    defaultCycleHz: 0.0,
  },
];

/**
 * Pure biomechanical & secondary-physics gait evaluator for the 25-bone character rig.
 * Coordinate convention: Character faces +Z; +X is Left, -X is Right, +Y is Up.
 * For downward-hanging limbs (Thigh, Calf, UpperArm, ForeArm, HairWings, Ponytail):
 *   rotation.x < 0 swings FORWARD (+Z)
 *   rotation.x > 0 swings BACKWARD (-Z)
 *   Therefore: Knee flexion (backward) is always >= 0, and Elbow flexion (forward) is always <= 0.
 */
export function evaluateCharacterGaitPose(
  mode: CharacterAnimationMode,
  phaseRad: number,
  intensity = 1.0,
): CharacterSkeletalPose {
  const amp = Math.max(0, Math.min(2.0, intensity));
  const p = phaseRad;

  if (mode === "pose") {
    return {
      mode,
      phaseRad: p,
      pelvisOffset: { x: 0, y: 0, z: 0 },
      pelvisRot: { x: 0, y: 0, z: 0 },
      spineRot: { x: 0, y: 0, z: 0 },
      chestRot: { x: 0, y: 0, z: 0 },
      neckRot: { x: 0, y: 0, z: 0 },
      headRot: { x: 0, y: 0, z: 0 },
      leftHipRot: { x: 0.04, y: -0.04, z: -0.02 },
      leftKneeRot: { x: 0.02, y: 0, z: 0 },
      leftAnkleRot: { x: -0.02, y: 0, z: 0 },
      rightHipRot: { x: -0.04, y: 0.03, z: 0.03 },
      rightKneeRot: { x: 0.02, y: 0, z: 0 },
      rightAnkleRot: { x: 0.02, y: 0, z: 0 },
      leftShoulderRot: { x: 0, y: 0, z: 0 },
      leftElbowRot: { x: 0, y: 0, z: 0 },
      leftWristRot: { x: 0, y: 0, z: 0 },
      rightShoulderRot: { x: 0, y: 0, z: 0 },
      rightElbowRot: { x: 0, y: 0, z: 0 },
      rightWristRot: { x: 0, y: 0, z: 0 },
      skirtSwayRot: { x: 0, y: 0, z: 0 },
      leftHairWingRot: { x: 0, y: 0, z: 0 },
      rightHairWingRot: { x: 0, y: 0, z: 0 },
      ponytailRot: { x: 0, y: 0, z: 0 },
      laceBowRot: { x: 0, y: 0, z: 0 },
    };
  }

  if (mode === "idle") {
    const breath = Math.sin(p) * amp;
    const sway = Math.sin(p * 0.5) * amp;
    const breeze = Math.sin(p - 0.65) * amp;
    return {
      mode,
      phaseRad: p,
      pelvisOffset: { x: sway * 0.008, y: Math.max(0, breath) * 0.006, z: 0 },
      pelvisRot: { x: 0, y: sway * 0.03, z: sway * 0.022 },
      spineRot: { x: breath * 0.018, y: -sway * 0.02, z: -sway * 0.015 },
      chestRot: { x: breath * 0.028, y: -sway * 0.025, z: 0 },
      neckRot: { x: -breath * 0.015, y: sway * 0.02, z: 0 },
      headRot: {
        x: -breath * 0.022,
        y: sway * 0.05,
        z: Math.cos(p * 0.5) * 0.025 * amp,
      },
      leftHipRot: { x: 0.04, y: -0.04, z: -0.02 - sway * 0.018 },
      leftKneeRot: { x: 0.02 + Math.max(0, -breath) * 0.02, y: 0, z: 0 },
      leftAnkleRot: { x: -0.02, y: 0, z: 0 },
      rightHipRot: { x: -0.04, y: 0.03, z: 0.035 - sway * 0.018 },
      rightKneeRot: { x: 0.02 + Math.max(0, breath) * 0.02, y: 0, z: 0 },
      rightAnkleRot: { x: 0.02, y: 0, z: 0 },
      leftShoulderRot: {
        x: Math.sin(p - 0.3) * 0.035 * amp,
        y: 0,
        z: 0.02 + Math.max(0, breath) * 0.025,
      },
      leftElbowRot: { x: -0.08 - Math.max(0, breath) * 0.03, y: 0, z: 0 },
      leftWristRot: { x: Math.cos(p) * 0.03 * amp, y: 0, z: 0 },
      rightShoulderRot: {
        x: -Math.sin(p - 0.3) * 0.035 * amp,
        y: 0,
        z: -0.02 - Math.max(0, breath) * 0.025,
      },
      rightElbowRot: { x: -0.08 - Math.max(0, breath) * 0.03, y: 0, z: 0 },
      rightWristRot: { x: -Math.cos(p) * 0.03 * amp, y: 0, z: 0 },
      skirtSwayRot: {
        x: breeze * 0.016,
        y: sway * 0.025,
        z: breeze * 0.02,
      },
      leftHairWingRot: {
        x: 0.025 + Math.max(0, breeze) * 0.035,
        y: sway * 0.025,
        z: (0.018 + breeze * 0.022) * amp,
      },
      rightHairWingRot: {
        x: 0.025 + Math.max(0, breeze) * 0.035,
        y: sway * 0.025,
        z: (-0.018 + breeze * 0.022) * amp,
      },
      ponytailRot: {
        x: 0.035 + breeze * 0.04,
        y: sway * 0.04,
        z: 0.025 + Math.cos(p - 0.8) * 0.045 * amp,
      },
      laceBowRot: {
        x: breeze * 0.025,
        y: 0,
        z: Math.cos(p - 0.5) * 0.03 * amp,
      },
    };
  }

  if (mode === "curtsy") {
    const w = ((1 - Math.cos(p)) * 0.5) * amp;
    const flourish = Math.sin(p) * amp;
    return {
      mode,
      phaseRad: p,
      pelvisOffset: { x: 0.012 * w, y: -0.026 * w, z: -0.02 * w },
      pelvisRot: { x: 0.05 * w, y: 0.08 * w, z: -0.03 * w },
      spineRot: { x: 0.12 * w, y: -0.05 * w, z: 0.02 * w },
      chestRot: { x: 0.10 * w, y: -0.04 * w, z: 0.018 * w },
      neckRot: { x: 0.06 * w, y: 0.025 * w, z: 0 },
      headRot: { x: 0.14 * w, y: 0.05 * w, z: 0.045 * w },
      leftHipRot: { x: 0.10 * w, y: -0.06 * w, z: -0.08 * w },
      leftKneeRot: { x: 0.44 * w, y: 0, z: 0 },
      leftAnkleRot: { x: 0.18 * w, y: 0, z: 0 },
      rightHipRot: { x: -0.22 * w, y: 0.05 * w, z: 0.04 * w },
      rightKneeRot: { x: 0.38 * w, y: 0, z: 0 },
      rightAnkleRot: { x: -0.16 * w, y: 0, z: 0 },
      leftShoulderRot: { x: -0.06 * w, y: 0.05 * w, z: 0.14 * w },
      leftElbowRot: { x: -0.18 * w, y: 0, z: -0.05 * w },
      leftWristRot: { x: 0.12 * w, y: 0, z: 0.15 * w },
      rightShoulderRot: { x: -0.06 * w, y: -0.05 * w, z: -0.14 * w },
      rightElbowRot: { x: -0.18 * w, y: 0, z: 0.05 * w },
      rightWristRot: { x: 0.12 * w, y: 0, z: -0.15 * w },
      skirtSwayRot: { x: -0.08 * w, y: flourish * 0.04, z: flourish * 0.03 },
      leftHairWingRot: { x: -0.06 * w, y: 0, z: 0.08 * w },
      rightHairWingRot: { x: -0.06 * w, y: 0, z: -0.08 * w },
      ponytailRot: { x: -0.05 * w, y: flourish * 0.06, z: 0.1 * w },
      laceBowRot: { x: -0.04 * w, y: 0, z: 0.06 * w },
    };
  }

  // Locomotion modes: "walk" vs "run"
  const isRun = mode === "run";
  const leftPhase = p;
  const rightPhase = p + Math.PI;

  const evalLeg = (lp: number, side: 1 | -1) => {
    const hipSwingAmp = (isRun ? 0.54 : 0.36) * amp;
    const hipBias = (isRun ? 0.06 : 0.02) * amp;
    const hipX = -Math.sin(lp) * hipSwingAmp + hipBias;
    const hipY = Math.cos(lp) * (isRun ? 0.035 : 0.025) * amp;
    const hipZ =
      side * (isRun ? -0.018 : -0.022) +
      Math.cos(lp) * (isRun ? 0.022 : 0.018) * amp;

    const swingWave = Math.max(0, Math.cos(lp - 0.32));
    const stanceCushion = Math.max(0, Math.sin(lp - 0.95));
    const kneeX =
      (isRun ? 0.12 : 0.05) +
      swingWave * (isRun ? 1.02 : 0.60) * amp +
      stanceCushion * (isRun ? 0.22 : 0.14) * amp;

    const stanceWeight = Math.max(0, -Math.sin(lp));
    const targetFlatAnkle = -(hipX + kneeX * 0.65);
    const swingAnkle = -0.15 * swingWave * amp;
    const pushOffAnkle =
      Math.max(0, Math.sin(lp - Math.PI * 1.2)) *
      (isRun ? 0.28 : 0.18) *
      amp;
    const ankleX = THREE.MathUtils.lerp(
      swingAnkle,
      targetFlatAnkle + pushOffAnkle,
      stanceWeight,
    );

    return {
      hip: { x: hipX, y: hipY, z: hipZ },
      knee: { x: kneeX, y: 0, z: 0 },
      ankle: { x: ankleX, y: 0, z: 0 },
    };
  };

  const leftLeg = evalLeg(leftPhase, 1);
  const rightLeg = evalLeg(rightPhase, -1);

  const evalArm = (ap: number, side: 1 | -1) => {
    const swingAmp = (isRun ? 0.48 : 0.28) * amp;
    const shoulderX = Math.sin(ap) * swingAmp + (isRun ? -0.04 : 0.02);
    const shoulderY = -Math.sin(ap) * (isRun ? 0.05 : 0.03) * amp;
    const shoulderZ =
      side * (isRun ? 0.025 : 0.02) +
      side * Math.cos(ap) * (isRun ? 0.012 : 0.008) * amp;

    const forwardDrive = Math.max(0, -Math.sin(ap - 0.15));
    const baseElbow = isRun ? -0.94 : -0.20;
    const elbowX =
      baseElbow * Math.min(1, amp) -
      forwardDrive * (isRun ? 0.32 : 0.20) * amp;

    const wristX =
      (isRun ? -0.10 : -0.05) +
      Math.sin(ap - 0.45) * (isRun ? 0.12 : 0.08) * amp;

    return {
      shoulder: { x: shoulderX, y: shoulderY, z: shoulderZ },
      elbow: { x: elbowX, y: 0, z: 0 },
      wrist: { x: wristX, y: 0, z: side * 0.03 },
    };
  };

  const leftArm = evalArm(leftPhase, 1);
  const rightArm = evalArm(rightPhase, -1);

  const doubleStepSin = Math.sin(p * 2);
  const doubleStepCos = Math.cos(p * 2);
  const pelvisY = isRun
    ? (doubleStepCos * 0.015 + 0.020) * amp
    : (doubleStepCos * 0.007 + 0.012) * amp;
  const pelvisX = -Math.cos(p) * (isRun ? 0.015 : 0.012) * amp;
  const pelvisZ = doubleStepSin * (isRun ? 0.010 : 0.005) * amp;

  return {
    mode,
    phaseRad: p,
    pelvisOffset: { x: pelvisX, y: pelvisY, z: pelvisZ },
    pelvisRot: {
      x: (isRun ? 0.055 : 0.02) * amp + doubleStepSin * (isRun ? 0.022 : 0.012) * amp,
      y: Math.sin(p) * (isRun ? 0.095 : 0.068) * amp,
      z: Math.cos(p) * (isRun ? 0.048 : 0.042) * amp,
    },
    spineRot: {
      x: (isRun ? 0.095 : 0.03) * amp + doubleStepCos * (isRun ? 0.02 : 0.01) * amp,
      y: -Math.sin(p) * (isRun ? 0.065 : 0.045) * amp,
      z: -Math.cos(p) * (isRun ? 0.032 : 0.026) * amp,
    },
    chestRot: {
      x: (isRun ? 0.065 : 0.02) * amp + doubleStepSin * (isRun ? 0.018 : 0.01) * amp,
      y: -Math.sin(p) * (isRun ? 0.085 : 0.055) * amp,
      z: -Math.cos(p) * (isRun ? 0.026 : 0.02) * amp,
    },
    neckRot: {
      x: (isRun ? -0.075 : -0.025) * amp,
      y: Math.sin(p) * (isRun ? 0.028 : 0.016) * amp,
      z: Math.cos(p) * (isRun ? 0.005 : 0.003) * amp,
    },
    headRot: {
      x: (isRun ? -0.115 : -0.035) * amp - doubleStepCos * (isRun ? 0.02 : 0.012) * amp,
      y: Math.sin(p) * (isRun ? 0.032 : 0.018) * amp,
      z: Math.cos(p) * (isRun ? 0.006 : 0.004) * amp,
    },
    leftHipRot: leftLeg.hip,
    leftKneeRot: leftLeg.knee,
    leftAnkleRot: leftLeg.ankle,
    rightHipRot: rightLeg.hip,
    rightKneeRot: rightLeg.knee,
    rightAnkleRot: rightLeg.ankle,
    leftShoulderRot: leftArm.shoulder,
    leftElbowRot: leftArm.elbow,
    leftWristRot: leftArm.wrist,
    rightShoulderRot: rightArm.shoulder,
    rightElbowRot: rightArm.elbow,
    rightWristRot: rightArm.wrist,
    skirtSwayRot: {
      x:
        (isRun ? 0.09 : 0.035) * amp +
        Math.sin(p * 2 - 0.5) * (isRun ? 0.065 : 0.035) * amp,
      y: Math.sin(p - 0.35) * (isRun ? 0.1 : 0.065) * amp,
      z: Math.cos(p - 0.35) * (isRun ? 0.075 : 0.048) * amp,
    },
    leftHairWingRot: {
      x:
        (isRun ? 0.095 : 0.045) * amp +
        Math.sin(p * 2 - 0.65) * (isRun ? 0.06 : 0.035) * amp,
      y: Math.sin(p - 0.45) * (isRun ? 0.065 : 0.038) * amp,
      z:
        (isRun ? 0.045 : 0.02) * amp +
        Math.cos(p - 0.5) * (isRun ? 0.05 : 0.03) * amp,
    },
    rightHairWingRot: {
      x:
        (isRun ? 0.095 : 0.045) * amp +
        Math.sin(p * 2 - 0.65) * (isRun ? 0.06 : 0.035) * amp,
      y: Math.sin(p - 0.45) * (isRun ? 0.065 : 0.038) * amp,
      z:
        -(isRun ? 0.045 : 0.02) * amp +
        Math.cos(p - 0.5) * (isRun ? 0.05 : 0.03) * amp,
    },
    ponytailRot: {
      x:
        (isRun ? 0.125 : 0.06) * amp +
        Math.sin(p * 2 - 0.8) * (isRun ? 0.08 : 0.045) * amp,
      y: Math.cos(p - 0.6) * (isRun ? 0.09 : 0.05) * amp,
      z:
        (isRun ? 0.065 : 0.035) * amp +
        Math.sin(p * 2 - 0.95) * (isRun ? 0.08 : 0.045) * amp,
    },
    laceBowRot: {
      x:
        (isRun ? 0.06 : 0.03) * amp +
        Math.sin(p * 2 - 0.55) * (isRun ? 0.045 : 0.025) * amp,
      y: 0,
      z: Math.cos(p - 0.5) * (isRun ? 0.05 : 0.03) * amp,
    },
  };
}

export interface CharacterWhiteboxPartSummary {
  id: string;
  label: string;
  category: "primary" | "secondary" | "accent";
  meshCount: number;
}

export interface CharacterWhiteboxMetadata {
  characterId: CharacterModelId;
  characterName: string;
  totalHeight: number;
  baseRadius: number;
  boneCount: number;
  partSummaries: readonly CharacterWhiteboxPartSummary[];
}

export interface BuiltCharacterWhitebox {
  rootGroup: THREE.Group;
  characterGroup: THREE.Group;
  pedestalGroup: THREE.Group;
  skeleton: THREE.Skeleton;
  bones: Record<CharacterBoneId, THREE.Bone>;
  metadata: CharacterWhiteboxMetadata;
  setFinishMode: (mode: ClayFinishMode) => void;
  setWireframeOverlay: (enabled: boolean) => void;
  setBangsVisible: (visible: boolean) => void;
  setGoldiaBowPlacement?: (placement: {
    scaleX: number;
    scaleY: number;
    scaleZ: number;
    positionX: number;
    positionY: number;
    positionZ: number;
    rotationX: number;
    rotationY: number;
    rotationZ: number;
  }) => void;
  setFirstPersonHeadHidden: (hidden: boolean) => void;
  setFirstPersonHeadLook: (pitchRad: number, yawOffsetRad?: number) => void;
  setPlaceholderVisible?: (visible: boolean) => void;
  setTurntableAngle: (angleRad: number) => void;
  setAnimationMode: (mode: CharacterAnimationMode) => void;
  getAnimationMode: () => CharacterAnimationMode;
  setAnimationSpeed: (speed: number) => void;
  setSkeletonVisible: (visible: boolean) => void;
  applyPoseAtPhase: (mode: CharacterAnimationMode, phaseRad: number) => void;
  updateAnimation: (elapsedSec: number, autoRotate: boolean) => void;
  dispose: () => void;
}

/**
 * Camera offsets relative to character root (-2.0, -5.76, -0.5).
 */
export const TURNAROUND_CAMERA_VIEWS: Record<
  TurnaroundViewId,
  {
    label: string;
    offset: [number, number, number];
    targetOffset: [number, number, number];
    fov: number;
  }
> = {
  perspective: {
    label: "透视环绕 (Perspective)",
    offset: [0.95, 1.05, 3.4],
    targetOffset: [0.0, 0.88, 0.0],
    fov: 44,
  },
  front: {
    label: "正视图 (FRONT)",
    offset: [0.0, 1.02, 3.45],
    targetOffset: [0.0, 0.88, 0.0],
    fov: 44,
  },
  side: {
    label: "侧视图 (SIDE)",
    offset: [3.45, 1.02, 0.0],
    targetOffset: [0.0, 0.88, 0.0],
    fov: 44,
  },
  back: {
    label: "背视图 (BACK)",
    offset: [0.0, 1.02, -3.45],
    targetOffset: [0.0, 0.88, 0.0],
    fov: 44,
  },
  threeQuarter: {
    label: "45° 特写 (3/4 View)",
    offset: [0.68, 1.626, 0.92],
    targetOffset: [0.0, 1.62, 0.02],
    fov: 24,
  },
  faceFront: {
    label: "面部正视 (教程图1)",
    offset: [0.0, 1.626, 1.22],
    targetOffset: [0.0, 1.62, 0.02],
    fov: 22,
  },
  faceThreeQuarter: {
    label: "面部斜侧 (教程图3)",
    offset: [-0.72, 1.626, 0.96],
    targetOffset: [0.0, 1.62, 0.02],
    fov: 22,
  },
  faceSide: {
    label: "面部正侧 (教程图4)",
    offset: [1.22, 1.622, 0.03],
    targetOffset: [0.0, 1.616, 0.03],
    fov: 22,
  },
};

export const CHARACTER_WHITEBOX_PARTS: readonly CharacterWhiteboxPartSummary[] = [
  {
    id: "vrm_face_mesh",
    label: "VRM 1.0 面部与表情网格 (Face.baked & Expressions)",
    category: "primary",
    meshCount: 1,
  },
  {
    id: "vrm_hair_mesh",
    label: "VRM 1.0 多层波浪长发与 SpringBone 物理链 (Hair001.baked)",
    category: "primary",
    meshCount: 1,
  },
  {
    id: "vrm_body_mesh",
    label: "VRM 1.0 角色素体与骨骼蒙皮 (Body.baked)",
    category: "secondary",
    meshCount: 1,
  },
  {
    id: "vrm_cloth_mesh",
    label: "VRM 1.0 哥特洛丽塔礼服与鞋履蒙皮 (Cloth.baked)",
    category: "primary",
    meshCount: 1,
  },
  {
    id: "turntable_pedestal",
    label: "雕塑家石质刻度转台与鎏金底座环 (Sculptor Turntable Pedestal)",
    category: "accent",
    meshCount: 3,
  },
];

/**
 * Computes radial pleated lathe profile points for reference tests.
 */
export function computeSkirtLatheProfile(
  steps = 18,
  topRadius = 0.135,
  bottomRadius = 0.52,
  height = 0.56,
): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const flare = Math.pow(t, 0.78) * 0.88 + Math.pow(t, 2.4) * 0.12;
    const r = topRadius + (bottomRadius - topRadius) * flare;
    const y = (1 - t) * height;
    pts.push([Number(r.toFixed(4)), Number(y.toFixed(4))]);
  }
  return pts;
}

/**
 * Builds the Character Studio Rig (`THREE.Group`) with bottom-center pivot at `y = 0`.
 * Contains the Sculptor Turntable Pedestal and 25-bone hierarchical skeleton (`THREE.Skeleton`).
 * Both Goldia (`goldia.vrm`) and Lisette (`lisette.vrm`) VRM 1.0 avatars attach directly onto
 * `characterGroup` via `attachCharacterVrmToRig`.
 */
export function buildCharacterWhitebox(
  characterModelId: CharacterModelId = "goldia",
): BuiltCharacterWhitebox {
  const isLisette = characterModelId === "lisette";
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const goldHardwareMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf5c342,
      emissive: 0x2a1c02,
      emissiveIntensity: 0.35,
      roughness: 0.24,
      metalness: 0.8,
      envMapIntensity: 0.65,
    }),
  );

  const pedestalStoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x45404d,
      roughness: 0.68,
      metalness: 0.12,
      envMapIntensity: 0.36,
    }),
  );

  const rootGroup = new THREE.Group();
  rootGroup.name = "CharacterWhiteboxRoot";

  const pedestalGroup = new THREE.Group();
  pedestalGroup.name = "SculptorTurntablePedestal";
  rootGroup.add(pedestalGroup);

  const characterGroup = new THREE.Group();
  characterGroup.name = "GothicLolitaWhiteboxCharacter";
  rootGroup.add(characterGroup);

  // ---------------------------------------------------------------------------
  // 1. SCULPTOR TURNTABLE PEDESTAL
  // ---------------------------------------------------------------------------
  const baseDiscGeo = trackGeo(
    new THREE.CylinderGeometry(0.58, 0.64, 0.06, 48),
  );
  const baseDisc = new THREE.Mesh(baseDiscGeo, pedestalStoneMat);
  baseDisc.position.y = -0.03;
  baseDisc.receiveShadow = true;
  pedestalGroup.add(baseDisc);

  const bevelRingGeo = trackGeo(new THREE.TorusGeometry(0.57, 0.011, 10, 64));
  bevelRingGeo.rotateX(Math.PI * 0.5);
  const bevelRing = new THREE.Mesh(bevelRingGeo, goldHardwareMat);
  bevelRing.position.y = 0.002;
  bevelRing.receiveShadow = true;
  pedestalGroup.add(bevelRing);

  const contactGeo = trackGeo(new THREE.CircleGeometry(0.42, 32));
  contactGeo.rotateX(-Math.PI * 0.5);
  const contactMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x120e16,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
  );
  const contactDisc = new THREE.Mesh(contactGeo, contactMat);
  contactDisc.position.y = 0.004;
  pedestalGroup.add(contactDisc);

  // ---------------------------------------------------------------------------
  // 2. 25-BONE HIERARCHICAL SKELETON (`THREE.Bone` + `THREE.Skeleton`)
  // ---------------------------------------------------------------------------
  const makeBone = (
    name: string,
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
  ): THREE.Bone => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x, y, z);
    parent.add(b);
    return b;
  };

  const rootBone = makeBone("Root", characterGroup, 0, 0, 0);
  const pelvisBone = makeBone("Pelvis", rootBone, 0, 0.68, 0);
  const skirtBellBone = makeBone("SkirtBell", pelvisBone, 0, 0.34, 0);

  const leftUpLegBone = makeBone("LeftUpLeg", pelvisBone, 0.052, 0, 0);
  const leftLegBone = makeBone("LeftLeg", leftUpLegBone, 0, -0.3, 0);
  const leftFootBone = makeBone("LeftFoot", leftLegBone, 0, -0.315, 0);
  const leftToeBone = makeBone("LeftToe", leftFootBone, 0, -0.045, 0.072);

  const rightUpLegBone = makeBone("RightUpLeg", pelvisBone, -0.052, 0, 0);
  const rightLegBone = makeBone("RightLeg", rightUpLegBone, 0, -0.3, 0);
  const rightFootBone = makeBone("RightFoot", rightLegBone, 0, -0.315, 0);
  const rightToeBone = makeBone("RightToe", rightFootBone, 0, -0.045, 0.072);

  const spineBone = makeBone("Spine", pelvisBone, 0, 0.37, 0);
  const chestBone = makeBone("Chest", spineBone, 0, 0.23, 0);

  const leftShoulderBone = makeBone("LeftShoulder", chestBone, 0.15, 0.14, 0);
  const leftForeArmBone = makeBone(
    "LeftForeArm",
    leftShoulderBone,
    0.035,
    -0.23,
    0.01,
  );
  const leftHandBone = makeBone(
    "LeftHand",
    leftForeArmBone,
    0.02,
    -0.22,
    0.03,
  );

  const rightShoulderBone = makeBone(
    "RightShoulder",
    chestBone,
    -0.15,
    0.14,
    0,
  );
  const rightForeArmBone = makeBone(
    "RightForeArm",
    rightShoulderBone,
    -0.035,
    -0.23,
    0.01,
  );
  const rightHandBone = makeBone(
    "RightHand",
    rightForeArmBone,
    -0.02,
    -0.22,
    0.03,
  );

  const neckBone = makeBone("Neck", chestBone, 0, 0.2, 0);
  const headBone = makeBone("Head", neckBone, 0, 0.08, 0);

  const leftHairWingBone = makeBone(
    "LeftHairWing",
    headBone,
    0.11,
    0.16,
    -0.08,
  );
  const rightHairWingBone = makeBone(
    "RightHairWing",
    headBone,
    -0.11,
    0.16,
    -0.08,
  );
  const ponytailBone = makeBone("Ponytail", headBone, 0.12, 0.19, -0.02);
  const laceBowBone = makeBone("LaceBow", headBone, 0.142, 0.195, -0.012);

  const bones: Record<CharacterBoneId, THREE.Bone> = {
    root: rootBone,
    pelvis: pelvisBone,
    skirtBell: skirtBellBone,
    spine: spineBone,
    chest: chestBone,
    neck: neckBone,
    head: headBone,
    leftHairWing: leftHairWingBone,
    rightHairWing: rightHairWingBone,
    ponytail: ponytailBone,
    laceBow: laceBowBone,
    leftShoulder: leftShoulderBone,
    leftForeArm: leftForeArmBone,
    leftHand: leftHandBone,
    rightShoulder: rightShoulderBone,
    rightForeArm: rightForeArmBone,
    rightHand: rightHandBone,
    leftUpLeg: leftUpLegBone,
    leftLeg: leftLegBone,
    leftFoot: leftFootBone,
    leftToe: leftToeBone,
    rightUpLeg: rightUpLegBone,
    rightLeg: rightLegBone,
    rightFoot: rightFootBone,
    rightToe: rightToeBone,
  };

  const boneList = Object.values(bones);
  rootGroup.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(boneList);

  // Build High-Visibility 3D Skeleton Joint & Bone Link Visualizer (toggled via setSkeletonVisible)
  const skeletonVisualizerNodes: THREE.Object3D[] = [];
  const jointSphereGeo = trackGeo(new THREE.SphereGeometry(0.015, 10, 8));
  const jointPrimaryMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      depthTest: false,
      transparent: true,
      opacity: 0.92,
    }),
  );
  const boneLinkMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      depthTest: false,
      transparent: true,
      opacity: 0.86,
    }),
  );

  for (const b of boneList) {
    const jMesh = new THREE.Mesh(jointSphereGeo, jointPrimaryMat);
    jMesh.name = "RootJointVisualizer";
    jMesh.renderOrder = 999;
    jMesh.visible = false;
    b.add(jMesh);
    skeletonVisualizerNodes.push(jMesh);

    for (const child of b.children) {
      if ((child as THREE.Bone).isBone) {
        const len = child.position.length();
        if (len > 0.015) {
          const linkGeo = trackGeo(
            new THREE.ConeGeometry(0.01, len, 6, 1, false),
          );
          linkGeo.translate(0, len * 0.5, 0);
          linkGeo.rotateX(Math.PI * 0.5);
          const linkMesh = new THREE.Mesh(linkGeo, boneLinkMat);
          linkMesh.name = "RootJointVisualizer";
          linkMesh.lookAt(child.position);
          linkMesh.renderOrder = 998;
          linkMesh.visible = false;
          b.add(linkMesh);
          skeletonVisualizerNodes.push(linkMesh);
        }
      }
    }
  }

  for (const anchorName of [
    "PelvisRigAnchor",
    "SpineRigAnchor",
    "ChestRigAnchor",
    "HeadRigAnchor",
    "SkirtRigAnchor",
  ]) {
    const anchor = new THREE.Group();
    anchor.name = anchorName;
    characterGroup.add(anchor);
  }

  // Lightweight temporary silhouette shown only while the 15-17MB VRM 1.0 file downloads & parses
  const placeholderGroup = new THREE.Group();
  placeholderGroup.name = "CharacterLoadingPlaceholder";
  const placeholderHeadGroup = new THREE.Group();
  placeholderHeadGroup.name = "CharacterLoadingPlaceholderHead";
  placeholderGroup.add(placeholderHeadGroup);

  const placeholderMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isLisette ? 0xd2c4dc : 0xf2dfc0,
      emissive: isLisette ? 0x1e1326 : 0x261c0c,
      emissiveIntensity: 0.3,
      roughness: 0.45,
      metalness: 0.08,
      transparent: true,
      opacity: 0.78,
    }),
  );

  const phSkirtGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.44, 0.62, 18));
  const phSkirtMesh = new THREE.Mesh(phSkirtGeo, placeholderMat);
  phSkirtMesh.position.set(0, 0.65, 0);
  placeholderGroup.add(phSkirtMesh);

  const phTorsoGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 0.42, 14));
  const phTorsoMesh = new THREE.Mesh(phTorsoGeo, placeholderMat);
  phTorsoMesh.position.set(0, 1.15, 0);
  placeholderGroup.add(phTorsoMesh);

  const phArmGeo = trackGeo(new THREE.CapsuleGeometry(0.038, 0.36, 4, 8));
  const phLeftArm = new THREE.Mesh(phArmGeo, placeholderMat);
  phLeftArm.position.set(0.19, 1.12, 0.02);
  phLeftArm.rotation.z = 0.22;
  placeholderGroup.add(phLeftArm);

  const phRightArm = new THREE.Mesh(phArmGeo, placeholderMat);
  phRightArm.position.set(-0.19, 1.12, 0.02);
  phRightArm.rotation.z = -0.22;
  placeholderGroup.add(phRightArm);

  const phHeadGeo = trackGeo(new THREE.SphereGeometry(0.125, 16, 14));
  const phHeadMesh = new THREE.Mesh(phHeadGeo, placeholderMat);
  phHeadMesh.position.set(0, 1.56, 0.01);
  placeholderHeadGroup.add(phHeadMesh);

  characterGroup.add(placeholderGroup);

  const setPlaceholderVisible = (visible: boolean) => {
    placeholderGroup.visible = visible;
  };

  const setFinishMode = (_mode: ClayFinishMode) => {
    // VRM finish mode switching is handled by attachCharacterVrmToRig in vrmLisetteLoader.ts
  };

  const setWireframeOverlay = (_enabled: boolean) => {
    // VRM wireframe overlay switching is handled by attachCharacterVrmToRig in vrmLisetteLoader.ts
  };

  const setTurntableAngle = (angleRad: number) => {
    characterGroup.rotation.y = angleRad;
  };

  let currentAnimMode: CharacterAnimationMode = "walk";
  let currentAnimSpeed = 1.0;

  const setEulerTriplet = (target: THREE.Euler, rot: EulerTriplet) => {
    target.set(rot.x, rot.y, rot.z);
  };

  const applyPoseToSkeleton = (pose: CharacterSkeletalPose) => {
    pelvisBone.position.set(
      pose.pelvisOffset.x,
      0.68 + pose.pelvisOffset.y,
      pose.pelvisOffset.z,
    );
    setEulerTriplet(pelvisBone.rotation, pose.pelvisRot);
    setEulerTriplet(skirtBellBone.rotation, pose.skirtSwayRot);
    setEulerTriplet(spineBone.rotation, pose.spineRot);
    setEulerTriplet(chestBone.rotation, pose.chestRot);
    setEulerTriplet(neckBone.rotation, pose.neckRot);
    setEulerTriplet(headBone.rotation, pose.headRot);

    setEulerTriplet(leftUpLegBone.rotation, pose.leftHipRot);
    setEulerTriplet(leftLegBone.rotation, pose.leftKneeRot);
    setEulerTriplet(leftFootBone.rotation, pose.leftAnkleRot);

    setEulerTriplet(rightUpLegBone.rotation, pose.rightHipRot);
    setEulerTriplet(rightLegBone.rotation, pose.rightKneeRot);
    setEulerTriplet(rightFootBone.rotation, pose.rightAnkleRot);

    setEulerTriplet(leftShoulderBone.rotation, pose.leftShoulderRot);
    setEulerTriplet(leftForeArmBone.rotation, pose.leftElbowRot);
    setEulerTriplet(leftHandBone.rotation, pose.leftWristRot);

    setEulerTriplet(rightShoulderBone.rotation, pose.rightShoulderRot);
    setEulerTriplet(rightForeArmBone.rotation, pose.rightElbowRot);
    setEulerTriplet(rightHandBone.rotation, pose.rightWristRot);

    setEulerTriplet(leftHairWingBone.rotation, pose.leftHairWingRot);
    setEulerTriplet(rightHairWingBone.rotation, pose.rightHairWingRot);
    setEulerTriplet(ponytailBone.rotation, pose.ponytailRot);
    setEulerTriplet(laceBowBone.rotation, pose.laceBowRot);

    rootGroup.updateMatrixWorld(true);
    skeleton.update();
  };

  const applyPoseAtPhase = (mode: CharacterAnimationMode, phaseRad: number) => {
    const pose = evaluateCharacterGaitPose(mode, phaseRad, 1.0);
    applyPoseToSkeleton(pose);
  };

  const setAnimationMode = (mode: CharacterAnimationMode) => {
    currentAnimMode = mode;
    if (mode === "pose") {
      applyPoseAtPhase("pose", 0);
    }
  };

  const getAnimationMode = () => currentAnimMode;

  const setAnimationSpeed = (speed: number) => {
    currentAnimSpeed = Math.max(0, Math.min(2.5, speed));
  };

  const setSkeletonVisible = (visible: boolean) => {
    for (const node of skeletonVisualizerNodes) {
      node.visible = visible;
    }
  };

  const setBangsVisible = (_visible: boolean) => {
    // VRM front hair bangs visibility is handled by attachCharacterVrmToRig in vrmLisetteLoader.ts
  };

  const setFirstPersonHeadHidden = (hidden: boolean) => {
    placeholderHeadGroup.visible = !hidden;
  };

  const setFirstPersonHeadLook = (
    pitchRad: number,
    yawOffsetRad = 0,
  ) => {
    headBone.rotation.x = THREE.MathUtils.clamp(-pitchRad * 0.65, -0.55, 0.55);
    headBone.rotation.y = THREE.MathUtils.clamp(yawOffsetRad, -0.65, 0.65);
    rootGroup.updateMatrixWorld(true);
  };

  // Apply initial default pose at t = 0
  applyPoseAtPhase(currentAnimMode, 0);

  const updateAnimation = (elapsedSec: number, autoRotate: boolean) => {
    if (autoRotate) {
      characterGroup.rotation.y = elapsedSec * 0.45;
    }
    const modeCfg =
      CHARACTER_ANIMATION_MODES.find((m) => m.id === currentAnimMode) ??
      CHARACTER_ANIMATION_MODES[0];
    const phaseRad =
      elapsedSec *
      modeCfg.defaultCycleHz *
      Math.PI *
      2 *
      currentAnimSpeed;
    const pose = evaluateCharacterGaitPose(currentAnimMode, phaseRad, 1.0);
    applyPoseToSkeleton(pose);
  };

  const dispose = () => {
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
  };

  return {
    rootGroup,
    characterGroup,
    pedestalGroup,
    skeleton,
    bones,
    metadata: {
      characterId: isLisette ? "lisette" : "goldia",
      characterName: isLisette ? "莉塞特 (Lisette · VRM)" : "歌蒂亚 (Goldia · VRM)",
      totalHeight: 1.84,
      baseRadius: 0.64,
      boneCount: boneList.length,
      partSummaries: CHARACTER_WHITEBOX_PARTS,
    },
    setFinishMode,
    setWireframeOverlay,
    setBangsVisible,
    setFirstPersonHeadHidden,
    setFirstPersonHeadLook,
    setPlaceholderVisible,
    setTurntableAngle,
    setAnimationMode,
    getAnimationMode,
    setAnimationSpeed,
    setSkeletonVisible,
    applyPoseAtPhase,
    updateAnimation,
    dispose,
  };
}
