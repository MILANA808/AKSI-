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

test("planet lab import map is valid and resolves Three.js addon bare imports", () => {
  const page = readFileSync(new URL("../planet.html", import.meta.url), "utf8");
  const match = page.match(/<script type="importmap">([\s\S]*?)<\/script>/);
  assert.ok(match, "planet.html must define an import map before its module script");
  const importMap = JSON.parse(match[1]);
  assert.equal(importMap.imports.three, "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js");
  assert.equal(importMap.imports["three/addons/"], "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/");
  assert.match(page, /import \* as THREE from "three"/);
  assert.match(page, /from "three\/addons\/controls\/OrbitControls\.js"/);
});

test("procedural relief does not depend on ambient random state", () => {
  const engine = readFileSync(new URL("../world-engine.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(engine, /Math\.random/);
});

test("vegetation instances are offset by their scaled half-height", () => {
  const engine = readFileSync(new URL("../world-engine.mjs", import.meta.url), "utf8");
  assert.match(engine, /radius \+ height \+ 0\.035 \+ 0\.31 \* scale/);
});

test("planet lab exposes and exports deterministic visual storm intensity", () => {
  const page = readFileSync(new URL("../planet.html", import.meta.url), "utf8");
  const engine = readFileSync(new URL("../world-engine.mjs", import.meta.url), "utf8");
  assert.match(page, /id="weather"/);
  assert.match(page, /weatherIntensity: currentWeatherIntensity/);
  assert.match(page, /STORM FRONT POINTS \(VISUAL\)/);
  assert.match(engine, /const weatherIntensity = clamp\(Number\(options\.weatherIntensity \?\? 0\.35\), 0, 1\)/);
  assert.match(engine, /stormFronts\.rotation\.y/);
  assert.match(engine, /stormMaterial\.opacity = weatherIntensity/);
  assert.match(engine, /stormPoints: stormPositions\.length \/ 3/);
  assert.match(engine, /visual weather layer/);
  assert.match(engine, /physically simulated climate model/);
});

test("storm intensity is clamped to a normalized range", () => {
  const engine = readFileSync(new URL("../world-engine.mjs", import.meta.url), "utf8");
  assert.match(engine, /clamp\(Number\(options\.weatherIntensity \?\? 0\.35\), 0, 1\)/);
});

test("cloud and storm sliders keep exported settings synchronized", () => {
  const page = readFileSync(new URL("../planet.html", import.meta.url), "utf8");
  assert.match(page, /clouds.*addEventListener\("input"[\s\S]*?currentCloudiness = Number\(event\.target\.value\) \/ 100/);
  assert.match(page, /weather.*addEventListener\("input"[\s\S]*?currentWeatherIntensity = Number\(event\.target\.value\) \/ 100/);
});

test("storm sampling uses an isolated seeded stream", () => {
  const engine = readFileSync(new URL("../world-engine.mjs", import.meta.url), "utf8");
  const stormStart = engine.indexOf("const stormPositions");
  const stormEnd = engine.indexOf("const stormGeometry", stormStart);
  assert.ok(stormStart >= 0 && stormEnd > stormStart);
  const stormSampling = engine.slice(stormStart, stormEnd);
  assert.match(stormSampling, /const stormRandom = seededRandom\(\(seed \^ 0x9e3779b9\) >>> 0\)/);
  assert.match(stormSampling, /stormRandom\(\)/);
  assert.doesNotMatch(stormSampling, /\brandom\(\)/);
});
