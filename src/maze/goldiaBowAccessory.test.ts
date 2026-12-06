import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import {
  DEFAULT_GOLDIA_BOW_PLACEMENT,
  GOLDIA_BOW_FBX_URL,
  GOLDIA_BOW_PINK_HEX,
  GOLDIA_BOW_PLACEMENT_LIMITS,
  buildTwinPinkBowsFromFbxGroup,
  createMirroredXGeometry,
  extractNormalizedBowGeometry,
  getBowUniformScaleFactor,
  sanitizeGoldiaBowPlacement,
  scaleBowPlacementProportionally,
} from "./goldiaBowAccessory";

test("goldia_bow.fbx exists on disk, excludes Text label mesh, and builds symmetric pink hair bows", () => {
  assert.equal(GOLDIA_BOW_FBX_URL, "/assets/aistudio/goldia_bow.fbx");

  const diskPath = path.resolve(
    process.cwd(),
    "public/assets/aistudio/goldia_bow.fbx",
  );
  assert.equal(fs.existsSync(diskPath), true, "Expected goldia_bow.fbx to exist");

  const buf = fs.readFileSync(diskPath);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const fbxGroup = new FBXLoader().parse(ab, "");

  const normResult = extractNormalizedBowGeometry(fbxGroup);
  assert.ok(
    normResult.rawSpan > 100 && normResult.rawSpan < 200,
    `Expected raw FBX bow span (~144), got ${normResult.rawSpan}`,
  );

  const normBox = normResult.normalizedGeometry.boundingBox;
  assert.ok(normBox);
  const normSize = new THREE.Vector3();
  normBox.getSize(normSize);
  assert.ok(
    Math.abs(Math.max(normSize.x, normSize.y, normSize.z) - 1.0) < 0.02,
    `Expected normalized max span ~1.0, got ${normSize.toArray()}`,
  );
  // Top loops should extend above knot (y > 0.2), tails should hang below knot (y < -0.5)
  assert.ok(normBox.max.y > 0.25);
  assert.ok(normBox.min.y < -0.55);

  const built = buildTwinPinkBowsFromFbxGroup(fbxGroup);
  assert.equal(built.containerGroup.name, "GoldiaTwinPinkHairBows");
  assert.equal(built.containerGroup.children.length, 2);
  assert.equal(built.leftBowMesh.name, "GoldiaLeftHairBow");
  assert.equal(built.rightBowMesh.name, "GoldiaRightHairBow");

  // Ensure the unwanted "Text" mesh from Bow.fbx is NOT present anywhere in the built group
  let foundTextMesh = false;
  built.containerGroup.traverse((obj) => {
    if (obj.name.toLowerCase().includes("text")) {
      foundTextMesh = true;
    }
  });
  assert.equal(foundTextMesh, false);

  // Verify pink ribbon material color
  assert.equal(built.pinkMaterial.color.getHex(), GOLDIA_BOW_PINK_HEX);
  assert.equal(built.pinkMaterial.side, THREE.DoubleSide);

  // Verify strict left/right symmetry around Goldia's head
  assert.equal(
    built.leftBowMesh.position.x,
    -built.rightBowMesh.position.x,
  );
  assert.equal(built.leftBowMesh.position.y, built.rightBowMesh.position.y);
  assert.equal(built.leftBowMesh.position.z, built.rightBowMesh.position.z);
  assert.equal(built.leftBowMesh.rotation.y, -built.rightBowMesh.rotation.y);
  assert.equal(built.leftBowMesh.rotation.z, -built.rightBowMesh.rotation.z);

  // Placement hugs Goldia's outer side-hair locks beside her eyes/cheeks and keeps tall ribbon proportions
  assert.ok(
    DEFAULT_GOLDIA_BOW_PLACEMENT.positionX >= 0.102 &&
      DEFAULT_GOLDIA_BOW_PLACEMENT.positionX <= 0.120,
  );
  assert.ok(
    DEFAULT_GOLDIA_BOW_PLACEMENT.positionY >= 0.045 &&
      DEFAULT_GOLDIA_BOW_PLACEMENT.positionY <= 0.070,
  );
  assert.ok(
    DEFAULT_GOLDIA_BOW_PLACEMENT.scaleY > DEFAULT_GOLDIA_BOW_PLACEMENT.scaleX,
  );

  // Verify live updatePlacement updates both bows symmetrically
  built.updatePlacement({
    ...DEFAULT_GOLDIA_BOW_PLACEMENT,
    scaleX: 0.145,
    scaleY: 0.175,
    positionX: 0.13,
    positionY: 0.072,
  });
  assert.equal(built.leftBowMesh.scale.x, 0.145);
  assert.equal(built.rightBowMesh.scale.y, 0.175);
  assert.equal(built.leftBowMesh.position.x, 0.13);
  assert.equal(built.rightBowMesh.position.x, -0.13);
  assert.equal(built.leftBowMesh.position.y, 0.072);
  assert.equal(built.rightBowMesh.position.y, 0.072);

  built.dispose();
});

test("sanitizeGoldiaBowPlacement clamps bounds and scaleBowPlacementProportionally preserves ratio", () => {
  const clamped = sanitizeGoldiaBowPlacement({
    scaleX: 99,
    scaleY: -5,
    positionX: Number.NaN,
    positionY: -1,
  });
  assert.equal(clamped.scaleX, GOLDIA_BOW_PLACEMENT_LIMITS.scaleX.max);
  assert.equal(clamped.scaleY, GOLDIA_BOW_PLACEMENT_LIMITS.scaleY.min);
  assert.equal(clamped.positionX, DEFAULT_GOLDIA_BOW_PLACEMENT.positionX);
  assert.equal(clamped.positionY, GOLDIA_BOW_PLACEMENT_LIMITS.positionY.min);

  const scaledUp = scaleBowPlacementProportionally(
    DEFAULT_GOLDIA_BOW_PLACEMENT,
    1.5,
  );
  assert.ok(Math.abs(getBowUniformScaleFactor(scaledUp) - 1.5) < 0.01);
  const ratioBefore =
    DEFAULT_GOLDIA_BOW_PLACEMENT.scaleY / DEFAULT_GOLDIA_BOW_PLACEMENT.scaleX;
  const ratioAfter = scaledUp.scaleY / scaledUp.scaleX;
  assert.ok(Math.abs(ratioBefore - ratioAfter) < 0.01);
});

test("createMirroredXGeometry flips X coordinates and preserves valid normals", () => {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array([
    1, 0, 0,
    0, 1, 0,
    0, 0, 1,
  ]);
  const normals = new Float32Array([
    1, 0, 0,
    0, 1, 0,
    0, 0, 1,
  ]);
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));

  const mirrored = createMirroredXGeometry(geo);
  const mPos = mirrored.getAttribute("position");
  const mNorm = mirrored.getAttribute("normal");

  // Vertex 0 had x=1 -> becomes x=-1; vertices 1 & 2 swapped for winding order
  assert.equal(mPos.getX(0), -1);
  assert.equal(mPos.getY(1), 0);
  assert.equal(mPos.getZ(1), 1);
  assert.equal(mPos.getY(2), 1);
  assert.equal(mPos.getZ(2), 0);
  assert.equal(mNorm.getX(0), -1);

  geo.dispose();
  mirrored.dispose();
});
