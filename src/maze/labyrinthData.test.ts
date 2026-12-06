/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from "node:test";
import assert from "node:assert/strict";
import {
  MAP_WIDTH,
  MAP_HEIGHT,
  LANDMARKS,
  WALKABLE_GRID_2D,
  RAW_WALKABLE_TILES,
  WALKABLE_TILES,
  MIRROR_INSTANCES,
  CORRIDOR_WALL_MIRRORS,
  MAZE_EVENTS,
  CANDLE_COORDS,
  CROSS_COORDS,
  CAMERA_PRESETS,
  getTileElevation,
  tileToWorld,
  isWalkableTile,
} from "./labyrinthData";
import {
  FIRST_PERSON_SPAWNS,
  PLAYER_COLLISION_RADIUS,
  isPlayerFootprintWalkable,
  resolveFirstPersonStep,
  getSmoothFloorElevation,
  findNearestWalkableWorldPos,
} from "./firstPersonController";

test("Labyrinth grid dimensions, 1,568 raw tiles, and 1,831 fully connected walkable tiles are valid", () => {
  assert.equal(MAP_WIDTH, 79);
  assert.equal(MAP_HEIGHT, 80);
  assert.equal(WALKABLE_GRID_2D.length, 80);
  assert.equal(RAW_WALKABLE_TILES.length, 1568);
  assert.equal(WALKABLE_TILES.length, 1831);

  for (let y = 0; y < MAP_HEIGHT; y++) {
    assert.equal(
      WALKABLE_GRID_2D[y].length,
      79,
      `Row ${y} should have 79 columns`,
    );
  }

  for (const t of WALKABLE_TILES) {
    assert.equal(WALKABLE_GRID_2D[t.y][t.x], 1);
    assert.equal(t.worldX, t.x - 39);
    assert.equal(t.worldZ, t.y - 39.5);
    assert.ok(t.checkerParity === 0 || t.checkerParity === 1);
  }
});

test("Authoritative 197 mirror instances and 99 original game events are intact", () => {
  assert.equal(MIRROR_INSTANCES.length, 197);
  for (const m of MIRROR_INSTANCES) {
    assert.ok(m.widthTiles > 0 && m.heightTiles > 0);
    assert.ok(m.orientation === "horizontal" || m.orientation === "vertical");
  }

  assert.equal(MAZE_EVENTS.length, 99);
  const saveBox = MAZE_EVENTS.find((e) => e.name === "saveBox");
  assert.ok(saveBox, "saveBox event should exist at Central Pavilion");
  assert.equal(saveBox.gridX, 38);
  assert.equal(saveBox.gridY, 38);

  const scissors = MAZE_EVENTS.filter((e) => e.name.startsWith("Scissor"));
  assert.equal(scissors.length, 2, "Should contain both Scissor item events");

  assert.ok(CANDLE_COORDS.length >= 100);
  assert.ok(CROSS_COORDS.length >= 100);
});

test("CORRIDOR_WALL_MIRRORS encloses both sides of horizontal and vertical maze corridors", () => {
  assert.ok(
    CORRIDOR_WALL_MIRRORS.length >= 700,
    `Expected >= 700 corridor wall mirrors, got ${CORRIDOR_WALL_MIRRORS.length}`,
  );
  const northCount = CORRIDOR_WALL_MIRRORS.filter(
    (m) => m.side === "north",
  ).length;
  const southCount = CORRIDOR_WALL_MIRRORS.filter(
    (m) => m.side === "south",
  ).length;
  const westCount = CORRIDOR_WALL_MIRRORS.filter(
    (m) => m.side === "west",
  ).length;
  const eastCount = CORRIDOR_WALL_MIRRORS.filter(
    (m) => m.side === "east",
  ).length;

  assert.ok(northCount > 150, "North corridor sides should be enclosed by mirrors");
  assert.ok(southCount > 150, "South corridor sides should be enclosed by mirrors");
  assert.ok(westCount > 140, "West corridor sides should be enclosed by mirrors");
  assert.ok(eastCount > 140, "East corridor sides should be enclosed by mirrors");

  for (const m of CORRIDOR_WALL_MIRRORS) {
    assert.ok(m.widthTiles >= 1.0 && m.widthTiles <= 2.5);
    assert.ok(m.heightTiles >= 2.5 && m.heightTiles <= 3.0);
  }
});

test("Landmarks and world coordinate system align with origin (39, 39.5)", () => {
  assert.equal(LANDMARKS.sanctuaryAltar.world.worldX, -28);
  assert.equal(LANDMARKS.sanctuaryAltar.world.worldZ, -31.5);
  assert.equal(LANDMARKS.centralPavilion.world.worldX, -2);
  assert.equal(LANDMARKS.centralPavilion.world.worldZ, -0.5);
  assert.equal(LANDMARKS.exitGateway.world.worldX, -28);
  assert.equal(LANDMARKS.exitGateway.world.worldZ, -35.5);

  const [sx, sy, sz] = tileToWorld(11, 8);
  assert.equal(sx, -28);
  assert.equal(sz, -31.5);

  const [rx, ry, rz] = tileToWorld(37, 39);
  assert.equal(rx, -2);
  assert.equal(rz, -0.5);
  assert.equal(sy, ry, "Labyrinth floor should sit on a flat, level plane");
});

test("Walkability check and camera presets cover all key vistas", () => {
  assert.equal(isWalkableTile(37, 39), true, "Central Pavilion is walkable");
  assert.equal(isWalkableTile(11, 8), true, "Sanctuary Altar is walkable");
  assert.equal(isWalkableTile(0, 0), false, "Abyss void is not walkable");

  const ids = CAMERA_PRESETS.map((p) => p.id);
  assert.ok(ids.includes("panoramic"));
  assert.ok(ids.includes("orthographic"));
  assert.ok(ids.includes("shrine"));
  assert.ok(ids.includes("rotunda"));
  assert.ok(ids.includes("firstperson"));
});

test("First-Person spawn locations are walkable and collision resolution slides along mirror walls", () => {
  for (const sp of FIRST_PERSON_SPAWNS) {
    assert.equal(
      isPlayerFootprintWalkable(sp.worldX, sp.worldZ),
      true,
      `Spawn ${sp.id} (${sp.worldX}, ${sp.worldZ}) must be walkable`,
    );
  }

  // Walking North along the South Bridge (x = -2.0, z = 3.5 -> 2.5) should succeed without obstruction
  const forwardStep = resolveFirstPersonStep(-2.0, 3.5, 0, -1.0);
  assert.equal(forwardStep.blocked, false);
  assert.equal(forwardStep.worldX, -2.0);
  assert.ok(Math.abs(forwardStep.worldZ - 2.5) < 1e-9);

  // Attempting to walk diagonally North-East from (-2.0, 3.5) toward (-1.0, 2.7)
  // should block the East (+X) penetration at x <= -1.5 while sliding cleanly North (-Z) to z = 2.7!
  const slideStep = resolveFirstPersonStep(-2.0, 3.5, 1.0, -0.8);
  assert.equal(slideStep.blocked, true);
  assert.ok(
    slideStep.worldX <= -1.5 && slideStep.worldX > -2.0,
    `Expected X to be stopped by East mirror wall at <= -1.5, got ${slideStep.worldX}`,
  );
  assert.ok(
    Math.abs(slideStep.worldZ - 2.7) < 1e-6,
    `Expected Z to slide North along corridor to 2.7, got ${slideStep.worldZ}`,
  );

  // Nearest walkable snapping from an abyss coordinate (-38, -38) snaps onto a valid walkable tile
  const snapped = findNearestWalkableWorldPos(-38, -38);
  assert.equal(
    isPlayerFootprintWalkable(snapped.worldX, snapped.worldZ, 0),
    true,
  );

  // Smooth elevation matches tile elevation at integer grid centers
  const elevAtRotunda = getSmoothFloorElevation(-2.0, -0.5);
  assert.equal(elevAtRotunda, getTileElevation(37, 39));
});

test("Every walkable tile, spawn point, and landmark in the 79x80 labyrinth is 100% mutually reachable on foot", () => {
  // 1. Verify WALKABLE_GRID_2D forms a single 4-connected component
  const visitedGrid = Array.from({ length: MAP_HEIGHT }, () =>
    new Uint8Array(MAP_WIDTH),
  );
  let componentCount = 0;

  for (let y = 0; y < MAP_HEIGHT; y++) {
    for (let x = 0; x < MAP_WIDTH; x++) {
      if (WALKABLE_GRID_2D[y][x] === 1 && visitedGrid[y][x] === 0) {
        componentCount++;
        const q: [number, number][] = [[x, y]];
        visitedGrid[y][x] = 1;
        while (q.length > 0) {
          const [cx, cy] = q.shift()!;
          for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ]) {
            const nx = cx + dx;
            const ny = cy + dy;
            if (
              nx >= 0 &&
              nx < MAP_WIDTH &&
              ny >= 0 &&
              ny < MAP_HEIGHT &&
              visitedGrid[ny][nx] === 0 &&
              WALKABLE_GRID_2D[ny][nx] === 1
            ) {
              visitedGrid[ny][nx] = 1;
              q.push([nx, ny]);
            }
          }
        }
      }
    }
  }
  assert.equal(
    componentCount,
    1,
    "All walkable tiles must belong to a single connected labyrinth component",
  );

  // 2. Verify continuous 0.1-unit step reachability with full player collision radius from Central Pavilion spawn
  const step = 0.1;
  const key = (wx: number, wz: number) =>
    `${Math.round(wx * 10)},${Math.round(wz * 10)}`;
  const reached = new Set<string>();
  const start = FIRST_PERSON_SPAWNS[0];
  const queue: [number, number][] = [[start.worldX, start.worldZ]];
  reached.add(key(start.worldX, start.worldZ));

  while (queue.length > 0) {
    const [wx, wz] = queue.shift()!;
    for (const [dx, dz] of [
      [step, 0],
      [-step, 0],
      [0, step],
      [0, -step],
    ]) {
      const nx = wx + dx;
      const nz = wz + dz;
      const k = key(nx, nz);
      if (
        !reached.has(k) &&
        isPlayerFootprintWalkable(nx, nz, PLAYER_COLLISION_RADIUS)
      ) {
        reached.add(k);
        queue.push([nx, nz]);
      }
    }
  }

  for (const tile of WALKABLE_TILES) {
    assert.equal(
      reached.has(key(tile.worldX, tile.worldZ)),
      true,
      `Walkable tile (${tile.x}, ${tile.y}) at world (${tile.worldX}, ${tile.worldZ}) must be reachable on foot`,
    );
  }

  for (const sp of FIRST_PERSON_SPAWNS) {
    assert.equal(
      reached.has(key(sp.worldX, sp.worldZ)),
      true,
      `First-Person spawn ${sp.id} at (${sp.worldX}, ${sp.worldZ}) must be reachable on foot`,
    );
  }
});

test("Central Octagonal Mirror Pavilion has 8 inward-facing planar mirrors enclosing the center", async () => {
  const { CENTRAL_ROTUNDA_MIRROR_SPECS } = await import("./labyrinthData");
  assert.equal(CENTRAL_ROTUNDA_MIRROR_SPECS.length, 8);

  const cardinalCount = CENTRAL_ROTUNDA_MIRROR_SPECS.filter(
    (m) => m.isCardinalBridge,
  ).length;
  const diagonalCount = CENTRAL_ROTUNDA_MIRROR_SPECS.filter(
    (m) => !m.isCardinalBridge,
  ).length;
  assert.equal(cardinalCount, 4);
  assert.equal(diagonalCount, 4);

  for (const m of CENTRAL_ROTUNDA_MIRROR_SPECS) {
    const radius = Math.hypot(m.x, m.z);
    assert.ok(
      radius > 2.8 && radius < 3.5,
      `Mirror ${m.id} should sit on the ~3.15m octagonal ring, got ${radius}`,
    );
    // Local +Z normal rotated by rotY is (sin(rotY), cos(rotY)); dot with (x, z) must be negative (facing inward)
    const inwardDot = m.x * Math.sin(m.rotY) + m.z * Math.cos(m.rotY);
    assert.ok(
      inwardDot < -2.9,
      `Mirror ${m.id} normal must point inward toward the Rotunda center, got dot=${inwardDot}`,
    );
  }
});

test("Player can walk freely through the central mirror circle across all cardinal directions", () => {
  // Center of Rotunda is (-2.0, -0.5); the 8 mirrors sit at radius ~3.15m
  // 1. Walking North through the North mirror (-2.0, -2.5) -> (-2.0, -4.2)
  const stepNorth = resolveFirstPersonStep(-2.0, -2.5, 0, -1.7);
  assert.equal(stepNorth.blocked, false);
  assert.equal(stepNorth.worldX, -2.0);
  assert.ok(Math.abs(stepNorth.worldZ - -4.2) < 1e-6);

  // 2. Walking South through the South mirror (-2.0, 1.5) -> (-2.0, 3.2)
  const stepSouth = resolveFirstPersonStep(-2.0, 1.5, 0, 1.7);
  assert.equal(stepSouth.blocked, false);
  assert.equal(stepSouth.worldX, -2.0);
  assert.ok(Math.abs(stepSouth.worldZ - 3.2) < 1e-6);

  // 3. Walking East through the East mirror (-0.5, -0.5) -> (1.2, -0.5)
  const stepEast = resolveFirstPersonStep(-0.5, -0.5, 1.7, 0);
  assert.equal(stepEast.blocked, false);
  assert.ok(Math.abs(stepEast.worldX - 1.2) < 1e-6);
  assert.equal(stepEast.worldZ, -0.5);

  // 4. Walking West through the West mirror (-3.5, -0.5) -> (-5.2, -0.5)
  const stepWest = resolveFirstPersonStep(-3.5, -0.5, -1.7, 0);
  assert.equal(stepWest.blocked, false);
  assert.ok(Math.abs(stepWest.worldX - -5.2) < 1e-6);
  assert.equal(stepWest.worldZ, -0.5);
});

test("Horror Mode proximity engine computes elevated terror and heartbeat BPM near Central Pavilion and anomalies", async () => {
  const { computeHorrorProximity } = await import("./horrorAudioEngine");

  const atRotunda = computeHorrorProximity(-2.0, -0.5);
  assert.ok(
    atRotunda.terrorLevel >= 0.85,
    `Expected high terrorLevel at Central Pavilion center, got ${atRotunda.terrorLevel}`,
  );
  assert.ok(
    atRotunda.heartbeatBpm >= 115,
    `Expected rapid heartbeat BPM at Central Pavilion center, got ${atRotunda.heartbeatBpm}`,
  );

  const farCorridor = computeHorrorProximity(20.0, 20.0);
  assert.ok(
    farCorridor.terrorLevel >= 0.25 && farCorridor.terrorLevel < atRotunda.terrorLevel,
    `Expected lower baseline terrorLevel in distant corridor, got ${farCorridor.terrorLevel}`,
  );
  assert.ok(
    farCorridor.heartbeatBpm >= 58 && farCorridor.heartbeatBpm < atRotunda.heartbeatBpm,
  );
});

