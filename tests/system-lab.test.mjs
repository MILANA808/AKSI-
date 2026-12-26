import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const page = readFileSync(new URL("../system.html", import.meta.url), "utf8");

test("solar system lab declares the Sun and all eight planets", () => {
  for (const id of ["sun", "mercury", "venus", "earth", "mars", "jupiter", "saturn", "uranus", "neptune"]) {
    assert.match(page, new RegExp('id:"' + id + '"'));
  }
  assert.match(page, /Солнце/);
  assert.match(page, /Нептун/);
});

test("solar system controls are wired to real scene behavior", () => {
  for (const id of ["bodySelect", "speed", "orbits", "pause", "focus", "snapshot", "export", "reset"]) {
    assert.match(page, new RegExp('id="' + id + '"'));
  }
  assert.match(page, /addEventListener\("change"/);
  assert.match(page, /addEventListener\("input"/);
  assert.match(page, /simTime\+=delta\*speed/);
  assert.match(page, /renderer\.render\(scene,camera\)/);
});

test("planet selection updates the information panel and camera focus", () => {
  assert.match(page, /function updateInfo\(id\)/);
  assert.match(page, /function focusBody\(id\)/);
  assert.match(page, /raycaster\.intersectObjects/);
  assert.match(page, /controls\.target\.copy\(target\)/);
});

test("solar system exports a versioned JSON scene description and PNG frame", () => {
  assert.match(page, /AXI_SOLAR_SYSTEM_SCENE/);
  assert.match(page, /axi-solar-system\.json/);
  assert.match(page, /axi-solar-system\.png/);
  assert.match(page, /URL\.createObjectURL/);
});

test("model limitations are disclosed instead of claiming physical N-body simulation", () => {
  assert.match(page, /Модель художественная/);
  assert.match(page, /не гравитационная N-body симуляция/);
  assert.match(page, /illustrative-scaled-orbits-not-nbody/);
});

test("solar system uses the pinned Three.js import map and safe DOM text updates", () => {
  const match = page.match(/<script type="importmap">([\s\S]*?)<\/script>/);
  assert.ok(match, "system.html must define an import map");
  const map = JSON.parse(match[1]);
  assert.equal(map.imports.three, "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js");
  assert.equal(map.imports["three/addons/"], "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/");
  assert.match(page, /import \* as THREE from "three"/);
  assert.doesNotMatch(page, /\.innerHTML\s*=|\beval\s*\(|\bnew Function\s*\(/);
});

test("AXI home and planet lab link to the solar system lab", () => {
  const home = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const planet = readFileSync(new URL("../planet.html", import.meta.url), "utf8");
  assert.match(home, /href="\.\/system\.html"/);
  assert.match(home, /id="systemLab"/);
  assert.match(home, /systemLab'\)\.onclick/);
  assert.match(planet, /href="\.\/system\.html"/);
});

test("selected body remains centered while the simulation moves", () => {
  assert.match(page, /followSelected=true/);
  assert.match(page, /controls\.addEventListener\("start",\(\)=>\{followSelected=false\}\)/);
  assert.match(page, /camera\.position\.add\(shift\);controls\.target\.copy\(target\)/);
  assert.match(page, /<button class="btn secondary" id="focus">ФОКУС<\/button>/);
});

test("world editor shares navigation with the AXI product pages", () => {
  const world = readFileSync(new URL("../world.html", import.meta.url), "utf8");
  assert.match(world, /aria-label="Навигация AXI"/);
  assert.match(world, /href="\.\/index\.html"/);
  assert.match(world, /href="\.\/planet\.html"/);
  assert.match(world, /href="\.\/system\.html"/);
  assert.match(world, /aria-current="page"/);
});
