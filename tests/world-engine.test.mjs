import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { samplePlanetHeight } from "../world-engine.mjs";

test("planet relief is deterministic for a fixed seed and direction", () => {
  const a = samplePlanetHeight(0.3, 0.7, -0.2, 42);
  const b = samplePlanetHeight(0.3, 0.7, -0.2, 42);
  assert.equal(a, b);
});

test("planet relief is invariant to direction vector scale", () => {
  const a = samplePlanetHeight(1, 2, 3, 77);
  const b = samplePlanetHeight(10, 20, 30, 77);
  assert.ok(Math.abs(a - b) < 1e-12);
});

test("planet relief is finite and bounded across sampled directions", () => {
  for (let i = 1; i <= 240; i += 1) {
    const x = Math.sin(i * 1.71), y = Math.cos(i * 0.91), z = Math.sin(i * 0.37 + 2);
    const height = samplePlanetHeight(x, y, z, 20261227);
    assert.ok(Number.isFinite(height));
    assert.ok(height > -5 && height < 5);
  }
});

test("different seeds produce different terrain signatures", () => {
  const directions = [[1,0,0],[0,1,0],[0,0,1],[1,2,3],[-2,1,4],[3,-2,1]];
  const signature = seed => directions.map(([x,y,z]) => samplePlanetHeight(x,y,z,seed));
  assert.notDeepEqual(signature(100), signature(101));
});

test("zero direction returns a safe neutral height", () => {
  assert.equal(samplePlanetHeight(0, 0, 0, 1), 0);
});

test("planet lab page is wired to the engine and avoids HTML string injection", () => {
  const page = readFileSync(new URL("../planet.html", import.meta.url), "utf8");
  assert.match(page, /createProceduralPlanet/);
  assert.match(page, /planet\.update/);
  assert.match(page, /LAND VERTEX SHARE/);
  assert.doesNotMatch(page, /\.innerHTML\s*=/);
});

test("planet lab import map resolves Three.js addon bare imports", () => {
  const page = readFileSync(new URL("../planet.html", import.meta.url), "utf8");
  assert.match(page, /<script type="importmap">[\s\S]*?"three":/);
  assert.match(page, /"three\/addons\/":/);
  assert.match(page, /import \* as THREE from "three"/);
  assert.match(page, /from "three\/addons\/controls\/OrbitControls\.js"/);
});
