import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { evaluateCharacterGaitPose } from "./characterWhitebox";
import {
  GOLDIA_VRM_ASSET_URL,
  GOLDIA_VRM_SCALE,
  LISETTE_VRM_ASSET_URL,
  LISETTE_VRM_SCALE,
  LOWER_ARM_EULER_ORDER,
  UPPER_ARM_EULER_ORDER,
  VRM_CHARACTER_CONFIGS,
  retargetGaitToVrmPose,
} from "./vrmLisetteLoader";

test("Goldia and Lisette VRM 1.0 asset files exist on disk and contain valid glTF 2.0 + VRMC_vrm humanoid metadata", () => {
  assert.equal(GOLDIA_VRM_ASSET_URL, "/assets/aistudio/goldia.vrm");
  assert.equal(LISETTE_VRM_ASSET_URL, "/assets/aistudio/lisette.vrm");
  assert.equal(VRM_CHARACTER_CONFIGS.goldia.url, GOLDIA_VRM_ASSET_URL);
  assert.equal(VRM_CHARACTER_CONFIGS.lisette.url, LISETTE_VRM_ASSET_URL);

  assert.ok(
    GOLDIA_VRM_SCALE > 1.05 && GOLDIA_VRM_SCALE < 1.2,
    `Expected GOLDIA_VRM_SCALE (${GOLDIA_VRM_SCALE}) to scale 1.649m VRM to 1.84m`,
  );
  assert.ok(
    LISETTE_VRM_SCALE > 1.05 && LISETTE_VRM_SCALE < 1.2,
    `Expected LISETTE_VRM_SCALE (${LISETTE_VRM_SCALE}) to scale 1.659m VRM to 1.84m`,
  );

  for (const [charId, relPath, expectedMetaName] of [
    ["goldia", "public/assets/aistudio/goldia.vrm", "goldia"],
    ["lisette", "public/assets/aistudio/lisette.vrm", "莉塞特"],
  ] as const) {
    const vrmDiskPath = path.resolve(process.cwd(), relPath);
    assert.equal(
      fs.existsSync(vrmDiskPath),
      true,
      `Expected ${relPath} (${charId}) to exist`,
    );

    const buf = fs.readFileSync(vrmDiskPath);
    const magic = buf.toString("ascii", 0, 4);
    const version = buf.readUInt32LE(4);
    const chunk0Len = buf.readUInt32LE(12);
    const gltf = JSON.parse(buf.toString("utf8", 20, 20 + chunk0Len));

    assert.equal(magic, "glTF");
    assert.equal(version, 2);
    assert.ok(gltf.extensions?.VRMC_vrm, `Expected VRMC_vrm 1.0 extension in ${relPath}`);
    assert.equal(gltf.extensions.VRMC_vrm.meta?.name, expectedMetaName);
    assert.ok(
      Object.keys(gltf.extensions.VRMC_vrm.humanoid?.humanBones ?? {}).length >= 50,
      `Expected full 53-bone VRM humanoid mapping in ${relPath}`,
    );
  }
});

test("retargetGaitToVrmPose converts T-pose VRM arms to natural A-pose downward stance and preserves counter-phase walk/run swing in 3D sagittal plane", () => {
  const poseRest = evaluateCharacterGaitPose("pose", 0);
  const vrmRest = retargetGaitToVrmPose(poseRest);

  // In VRM T-pose, LeftUpperArm (+X) needs negative Z rotation (~-1.00 rad) to adduct down cleanly outside the bell skirt,
  // and RightUpperArm (-X) needs positive Z rotation (~+1.00 rad).
  assert.ok(
    vrmRest.leftUpperArmRot.z < -0.95,
    `Expected leftUpperArmRot.z (${vrmRest.leftUpperArmRot.z}) < -0.95 rad to adduct arm down from T-pose`,
  );
  assert.ok(
    vrmRest.rightUpperArmRot.z > 0.95,
    `Expected rightUpperArmRot.z (${vrmRest.rightUpperArmRot.z}) > +0.95 rad to adduct arm down from T-pose`,
  );

  // At walk mid-stride (phase = π/2): Left leg swings forward (x < 0), Right leg extends back (x > 0),
  // while Left arm swings backward (x > 0) and Right arm swings forward (x < 0).
  const walkStride = evaluateCharacterGaitPose("walk", Math.PI * 0.5);
  const vrmWalk = retargetGaitToVrmPose(walkStride);

  assert.ok(vrmWalk.leftUpperLegRot.x < -0.2);
  assert.ok(vrmWalk.rightUpperLegRot.x > 0.2);
  assert.ok(vrmWalk.leftUpperArmRot.x > 0.15);
  assert.ok(vrmWalk.rightUpperArmRot.x < -0.15);

  // Elbow flexion bends forward in VRM local coordinates: leftLowerArm.y < 0, rightLowerArm.y > 0
  const runStride = evaluateCharacterGaitPose("run", Math.PI * 0.5);
  const vrmRun = retargetGaitToVrmPose(runStride);
  assert.ok(vrmRun.leftLowerArmRot.y < -0.5);
  assert.ok(vrmRun.rightLowerArmRot.y > 0.5);

  // Build an exact VRM 1.0 T-pose arm hierarchy (arms extending along +X and -X)
  // and verify that across 0..360° of 'run' and 'walk', both elbows and hands swing
  // predominantly forward/backward along Z rather than flapping sideways along X,
  // while keeping sufficient lateral clearance outside the bell skirt.
  const chest = new THREE.Group();
  const leftShoulder = new THREE.Group();
  leftShoulder.position.set(0.06, 0, 0);
  const leftUpperArm = new THREE.Group();
  leftUpperArm.position.set(0.09, 0, 0);
  const leftLowerArm = new THREE.Group();
  leftLowerArm.position.set(0.25, 0, 0); // +X in VRM T-pose
  const leftHand = new THREE.Group();
  leftHand.position.set(0.23, 0, 0); // +X in VRM T-pose
  chest.add(leftShoulder);
  leftShoulder.add(leftUpperArm);
  leftUpperArm.add(leftLowerArm);
  leftLowerArm.add(leftHand);

  const rightShoulder = new THREE.Group();
  rightShoulder.position.set(-0.06, 0, 0);
  const rightUpperArm = new THREE.Group();
  rightUpperArm.position.set(-0.09, 0, 0);
  const rightLowerArm = new THREE.Group();
  rightLowerArm.position.set(-0.25, 0, 0); // -X in VRM T-pose
  const rightHand = new THREE.Group();
  rightHand.position.set(-0.23, 0, 0); // -X in VRM T-pose
  chest.add(rightShoulder);
  rightShoulder.add(rightUpperArm);
  rightUpperArm.add(rightLowerArm);
  rightLowerArm.add(rightHand);

  for (const mode of ["walk", "run"] as const) {
    let minHandX = Infinity;
    let maxHandX = -Infinity;
    let minHandZ = Infinity;
    let maxHandZ = -Infinity;
    let minElbowZ = Infinity;
    let maxElbowZ = -Infinity;

    for (let deg = 0; deg < 360; deg += 15) {
      const p = (deg * Math.PI) / 180;
      const vPose = retargetGaitToVrmPose(evaluateCharacterGaitPose(mode, p));

      leftShoulder.rotation.order = "XYZ";
      leftShoulder.rotation.set(
        vPose.leftShoulderRot.x,
        vPose.leftShoulderRot.y,
        vPose.leftShoulderRot.z,
      );
      leftUpperArm.rotation.order = UPPER_ARM_EULER_ORDER;
      leftUpperArm.rotation.set(
        vPose.leftUpperArmRot.x,
        vPose.leftUpperArmRot.y,
        vPose.leftUpperArmRot.z,
      );
      leftLowerArm.rotation.order = LOWER_ARM_EULER_ORDER;
      leftLowerArm.rotation.set(
        vPose.leftLowerArmRot.x,
        vPose.leftLowerArmRot.y,
        vPose.leftLowerArmRot.z,
      );

      rightShoulder.rotation.order = "XYZ";
      rightShoulder.rotation.set(
        vPose.rightShoulderRot.x,
        vPose.rightShoulderRot.y,
        vPose.rightShoulderRot.z,
      );
      rightUpperArm.rotation.order = UPPER_ARM_EULER_ORDER;
      rightUpperArm.rotation.set(
        vPose.rightUpperArmRot.x,
        vPose.rightUpperArmRot.y,
        vPose.rightUpperArmRot.z,
      );
      rightLowerArm.rotation.order = LOWER_ARM_EULER_ORDER;
      rightLowerArm.rotation.set(
        vPose.rightLowerArmRot.x,
        vPose.rightLowerArmRot.y,
        vPose.rightLowerArmRot.z,
      );

      chest.updateMatrixWorld(true);
      const lElbowPos = leftLowerArm.getWorldPosition(new THREE.Vector3());
      const lHandPos = leftHand.getWorldPosition(new THREE.Vector3());

      minHandX = Math.min(minHandX, lHandPos.x);
      maxHandX = Math.max(maxHandX, lHandPos.x);
      minHandZ = Math.min(minHandZ, lHandPos.z);
      maxHandZ = Math.max(maxHandZ, lHandPos.z);
      minElbowZ = Math.min(minElbowZ, lElbowPos.z);
      maxElbowZ = Math.max(maxElbowZ, lElbowPos.z);

      // Hand stays gracefully poised just outside the skirt (0.26..0.38m) without splaying out like T-pose
      assert.ok(
        lHandPos.x >= 0.26 && lHandPos.x <= 0.39,
        `In ${mode} at ${deg}°, expected leftHand.x (${lHandPos.x.toFixed(3)}) within [0.26, 0.39] to clear skirt naturally`,
      );
      assert.ok(
        lElbowPos.x >= 0.18 && lElbowPos.x <= 0.28,
        `In ${mode} at ${deg}°, expected leftElbow.x (${lElbowPos.x.toFixed(3)}) within [0.18, 0.28]`,
      );
    }

    const handSpanX = maxHandX - minHandX;
    const handSpanZ = maxHandZ - minHandZ;
    const elbowSpanZ = maxElbowZ - minElbowZ;

    // Both elbow and hand must have strong forward/backward sagittal Z swing
    assert.ok(
      elbowSpanZ > (mode === "run" ? 0.16 : 0.10),
      `Expected ${mode} elbow sagittal Z swing (${elbowSpanZ.toFixed(3)}m) to be substantial`,
    );
    assert.ok(
      handSpanZ > (mode === "run" ? 0.24 : 0.18),
      `Expected ${mode} hand sagittal Z swing (${handSpanZ.toFixed(3)}m) to be substantial`,
    );
    // Lateral X drift of the hand must be much smaller than sagittal Z swing (no sideways flapping!)
    assert.ok(
      handSpanX < handSpanZ * 0.25,
      `Expected ${mode} lateral hand X drift (${handSpanX.toFixed(3)}m) < 25% of sagittal Z swing (${handSpanZ.toFixed(3)}m)`,
    );
  }
});

test("retargetGaitToVrmPose keeps forearms, wrists, palms, and fingertips strictly outside Goldia & Lisette VRM bell skirts across all 360° gait phases", () => {
  for (const relPath of [
    "public/assets/aistudio/goldia.vrm",
    "public/assets/aistudio/lisette.vrm",
  ]) {
    const buf = fs.readFileSync(path.resolve(process.cwd(), relPath));
    const chunk0Len = buf.readUInt32LE(12);
    const gltf = JSON.parse(buf.toString("utf8", 20, 20 + chunk0Len));
    const binBuf = buf.subarray(20 + chunk0Len + 8);

    const skirtPts: Array<[number, number, number]> = [];
    for (const m of gltf.meshes) {
      if (!m.name.includes("Body")) continue;
      for (const prim of m.primitives) {
        const acc = gltf.accessors[prim.attributes.POSITION];
        const bv = gltf.bufferViews[acc.bufferView];
        const offset = (bv.byteOffset || 0) + (acc.byteOffset || 0);
        const stride = bv.byteStride || 12;
        for (let i = 0; i < acc.count; i++) {
          const x = binBuf.readFloatLE(offset + i * stride);
          const y = binBuf.readFloatLE(offset + i * stride + 4);
          const z = binBuf.readFloatLE(offset + i * stride + 8);
          if (y >= 0.60 && y <= 1.25 && Math.hypot(x, z) < 0.6) {
            skirtPts.push([x, y, z]);
          }
        }
      }
    }

    const hb = gltf.extensions.VRMC_vrm.humanoid.humanBones;
    const getT = (k: string) => gltf.nodes[hb[k].node].translation as [number, number, number];

    const hips = new THREE.Group();
    hips.position.set(...getT("hips"));
    const spine = new THREE.Group();
    spine.position.set(...getT("spine"));
    const chest = new THREE.Group();
    chest.position.set(...getT("chest"));
    const lSh = new THREE.Group();
    lSh.position.set(...getT("leftShoulder"));
    const lUA = new THREE.Group();
    lUA.position.set(...getT("leftUpperArm"));
    const lLA = new THREE.Group();
    lLA.position.set(...getT("leftLowerArm"));
    const lHa = new THREE.Group();
    lHa.position.set(...getT("leftHand"));
    const lFin = new THREE.Group();
    lFin.position.set(0.11, 0, 0);
    hips.add(spine);
    spine.add(chest);
    chest.add(lSh);
    lSh.add(lUA);
    lUA.add(lLA);
    lLA.add(lHa);
    lHa.add(lFin);

    const rSh = new THREE.Group();
    rSh.position.set(...getT("rightShoulder"));
    const rUA = new THREE.Group();
    rUA.position.set(...getT("rightUpperArm"));
    const rLA = new THREE.Group();
    rLA.position.set(...getT("rightLowerArm"));
    const rHa = new THREE.Group();
    rHa.position.set(...getT("rightHand"));
    const rFin = new THREE.Group();
    rFin.position.set(-0.11, 0, 0);
    chest.add(rSh);
    rSh.add(rUA);
    rUA.add(rLA);
    rLA.add(rHa);
    rHa.add(rFin);

    const checkRadialClearance = (pt: THREE.Vector3, radius: number) => {
      const ptR = Math.hypot(pt.x, pt.z);
      const ptAng = Math.atan2(pt.z, pt.x);
      let maxSkirtR = 0;
      for (const [sx, sy, sz] of skirtPts) {
        if (Math.abs(sy - pt.y) > 0.03) continue;
        const angDiff = Math.abs(
          Math.atan2(
            Math.sin(Math.atan2(sz, sx) - ptAng),
            Math.cos(Math.atan2(sz, sx) - ptAng),
          ),
        );
        if (angDiff < 0.25) {
          const sr = Math.hypot(sx, sz);
          if (sr > maxSkirtR) maxSkirtR = sr;
        }
      }
      return ptR - radius - maxSkirtR;
    };

    for (const mode of ["pose", "idle", "walk", "run", "curtsy"] as const) {
      for (let deg = 0; deg < 360; deg += 15) {
        const vp = retargetGaitToVrmPose(
          evaluateCharacterGaitPose(mode, (deg * Math.PI) / 180),
        );
        hips.rotation.set(vp.hipsRot.x, vp.hipsRot.y, vp.hipsRot.z);
        spine.rotation.set(vp.spineRot.x, vp.spineRot.y, vp.spineRot.z);
        chest.rotation.set(vp.chestRot.x, vp.chestRot.y, vp.chestRot.z);

        lSh.rotation.order = "XYZ";
        lSh.rotation.set(vp.leftShoulderRot.x, vp.leftShoulderRot.y, vp.leftShoulderRot.z);
        lUA.rotation.order = UPPER_ARM_EULER_ORDER;
        lUA.rotation.set(vp.leftUpperArmRot.x, vp.leftUpperArmRot.y, vp.leftUpperArmRot.z);
        lLA.rotation.order = LOWER_ARM_EULER_ORDER;
        lLA.rotation.set(vp.leftLowerArmRot.x, vp.leftLowerArmRot.y, vp.leftLowerArmRot.z);
        lHa.rotation.order = "XYZ";
        lHa.rotation.set(vp.leftHandRot.x, vp.leftHandRot.y, vp.leftHandRot.z);

        rSh.rotation.order = "XYZ";
        rSh.rotation.set(vp.rightShoulderRot.x, vp.rightShoulderRot.y, vp.rightShoulderRot.z);
        rUA.rotation.order = UPPER_ARM_EULER_ORDER;
        rUA.rotation.set(vp.rightUpperArmRot.x, vp.rightUpperArmRot.y, vp.rightUpperArmRot.z);
        rLA.rotation.order = LOWER_ARM_EULER_ORDER;
        rLA.rotation.set(vp.rightLowerArmRot.x, vp.rightLowerArmRot.y, vp.rightLowerArmRot.z);
        rHa.rotation.order = "XYZ";
        rHa.rotation.set(vp.rightHandRot.x, vp.rightHandRot.y, vp.rightHandRot.z);

        hips.updateMatrixWorld(true);

        for (const [side, elNode, haNode, finNode] of [
          ["left", lLA, lHa, lFin],
          ["right", rLA, rHa, rFin],
        ] as const) {
          const pEl = elNode.getWorldPosition(new THREE.Vector3());
          const pWr = haNode.getWorldPosition(new THREE.Vector3());
          const pFi = finNode.getWorldPosition(new THREE.Vector3());
          for (const [part, pt, r] of [
            ["midForearm", pEl.clone().lerp(pWr, 0.5), 0.025],
            ["wrist", pWr, 0.022],
            ["palm", pWr.clone().lerp(pFi, 0.5), 0.02],
            ["fingertips", pFi, 0.015],
          ] as const) {
            const margin = checkRadialClearance(pt, r);
            assert.ok(
              margin >= 0.01,
              `${relPath} ${mode} ${side} ${part} at ${deg}° clipped skirt (margin=${(margin * 100).toFixed(1)}cm)`,
            );
          }
        }
      }
    }
  }
});

test("tuneVrmSpringBonePhysics and updateHairPhysicsForGait give hair realistic gravity and prevent weightless floating when running", async () => {
  const {
    tuneVrmSpringBonePhysics,
    updateHairPhysicsForGait,
  } = await import("./vrmLisetteLoader");

  // Create mock VRM spring bone setup with typical VRoid default values (gravityPower: 0, dragForce: 0.4, center: null)
  const hairBangsJoint = {
    bone: { name: "J_Sec_Hair1_01", position: new THREE.Vector3(0, 0.15, 0.03) } as unknown as THREE.Object3D,
    settings: {
      hitRadius: 0.01,
      stiffness: 1.0,
      gravityPower: 0,
      gravityDir: new THREE.Vector3(0, -1, 0),
      dragForce: 0.4,
    },
    center: null as THREE.Object3D | null,
  };

  const hairBackJoint = {
    bone: { name: "J_Sec_Hair2_10", position: new THREE.Vector3(0, -0.1, -0.05) } as unknown as THREE.Object3D,
    settings: {
      hitRadius: 0.01,
      stiffness: 1.0,
      gravityPower: 0,
      gravityDir: new THREE.Vector3(0, -1, 0),
      dragForce: 0.4,
    },
    center: null as THREE.Object3D | null,
  };

  const skirtJoint = {
    bone: { name: "J_Sec_L_SkirtSide1_01", position: new THREE.Vector3(0.1, -0.3, 0) } as unknown as THREE.Object3D,
    settings: {
      hitRadius: 0.015,
      stiffness: 1.0,
      gravityPower: 0,
      gravityDir: new THREE.Vector3(0, -1, 0),
      dragForce: 0.4,
    },
    center: null as THREE.Object3D | null,
  };

  const mockVrm = {
    springBoneManager: {
      joints: new Set([hairBangsJoint, hairBackJoint, skirtJoint]),
    },
  } as unknown as import("@pixiv/three-vrm").VRM;

  const mockRoot = new THREE.Group();
  mockRoot.name = "MockVRMRoot";

  // 1. Initial tune: fixes VRoid zero gravity and binds center to model root
  const summary = tuneVrmSpringBonePhysics(mockVrm, mockRoot);
  assert.equal(summary.hairJointsCount, 2);
  assert.equal(summary.skirtJointsCount, 1);

  // All joints must integrate in model space (center === mockRoot) so maze translation doesn't blow hair up
  assert.equal(hairBangsJoint.center, mockRoot);
  assert.equal(hairBackJoint.center, mockRoot);
  assert.equal(skirtJoint.center, mockRoot);

  // Hair joints must have real downward gravity (> 1.8 m/s²) and damping (>= 0.7), eliminating zero-weight floating
  assert.ok(hairBangsJoint.settings.gravityPower >= 2.0);
  assert.ok(hairBackJoint.settings.gravityPower >= 2.4);
  assert.ok(hairBackJoint.settings.dragForce >= 0.7);
  assert.ok(hairBackJoint.settings.stiffness >= 2.0);

  // 2. Dynamic gait update: In "run", hair gets strong downward gravity (>= 2.5) with controlled airstream trail (-0.38 z)
  updateHairPhysicsForGait(mockVrm, "run");
  assert.ok(
    hairBackJoint.settings.gravityPower >= 2.5,
    `Expected run gravityPower (${hairBackJoint.settings.gravityPower}) >= 2.5 (strong downward hold)`,
  );
  assert.ok(
    hairBackJoint.settings.gravityDir.y < -0.90,
    `Expected gravityDir.y (${hairBackJoint.settings.gravityDir.y}) strongly downward`,
  );
  assert.ok(
    hairBackJoint.settings.gravityDir.z < -0.25,
    `Expected gravityDir.z (${hairBackJoint.settings.gravityDir.z}) to trail backward naturally`,
  );
  assert.ok(hairBackJoint.settings.dragForce >= 0.72);

  // 3. Dynamic gait update: In "idle", hair rests vertically with gravityDir.y = -1.0
  updateHairPhysicsForGait(mockVrm, "idle");
  assert.equal(hairBackJoint.settings.gravityDir.y, -1.0);
  assert.equal(hairBackJoint.settings.gravityDir.z, 0);
  assert.ok(hairBackJoint.settings.gravityPower >= 2.0);
});

test("deduplicateVrmTextures shares GPU THREE.Texture instances across multiple clones and disposes duplicates", async () => {
  const { deduplicateVrmTextures, getSharedVrmTextureCount } = await import(
    "./vrmLisetteLoader"
  );
  const testUrl = "/assets/aistudio/__test_clone_dedup__.vrm";

  const makeCloneScene = () => {
    const root = new THREE.Group();
    const texA = new THREE.Texture();
    texA.name = "BodyTex";
    let disposedA = false;
    texA.dispose = () => {
      disposedA = true;
    };

    const texShade = new THREE.Texture();
    texShade.name = "ShadeTex";
    let disposedShade = false;
    texShade.dispose = () => {
      disposedShade = true;
    };

    const shaderMat = new THREE.ShaderMaterial({
      uniforms: {
        map: { value: texA },
        shadeMultiplyTexture: { value: texShade },
      },
    }) as THREE.ShaderMaterial & {
      map?: THREE.Texture;
      shadeMultiplyTexture?: THREE.Texture;
    };
    shaderMat.name = "MToonBody";
    shaderMat.map = texA;
    shaderMat.shadeMultiplyTexture = texShade;

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), shaderMat);
    mesh.name = "Body.baked";
    root.add(mesh);

    return {
      root,
      shaderMat,
      texA,
      texShade,
      wasDisposed: () => ({ disposedA, disposedShade }),
    };
  };

  const c1 = makeCloneScene();
  const c2 = makeCloneScene();

  deduplicateVrmTextures(testUrl, c1.root);
  assert.equal(getSharedVrmTextureCount(testUrl), 2);
  assert.equal(c1.texA.userData.__isSharedVrmTexture, true);
  assert.equal(c1.wasDisposed().disposedA, false);

  deduplicateVrmTextures(testUrl, c2.root);
  // Clone 2 must reuse Clone 1's shared textures and dispose its duplicate parsed textures
  assert.equal(c2.shaderMat.map, c1.texA);
  assert.equal(c2.shaderMat.uniforms.map.value, c1.texA);
  assert.equal(c2.shaderMat.shadeMultiplyTexture, c1.texShade);
  assert.equal(c2.shaderMat.uniforms.shadeMultiplyTexture.value, c1.texShade);
  assert.equal(c2.wasDisposed().disposedA, true);
  assert.equal(c2.wasDisposed().disposedShade, true);
});


