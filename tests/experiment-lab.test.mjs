import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { evaluateSurface, normalizeExperimentConfig, sampleSurface, summarizeSurface, surfaceToCsv } from "../experiment-core.mjs";

test("configuration accepts the three declared models and clamps nothing silently", () => {
  assert.equal(normalizeExperimentConfig({ model: "wave" }).resolution, 48);
  assert.equal(normalizeExperimentConfig({ model: "potential" }).model, "potential");
  assert.equal(normalizeExperimentConfig({ model: "double-well" }).model, "double-well");
  assert.throws(() => normalizeExperimentConfig({ model: "unknown" }), /Unknown/);
  assert.throws(() => normalizeExperimentConfig({ amplitude: 0 }), /amplitude/);
  assert.throws(() => normalizeExperimentConfig({ resolution: 97 }), /resolution/);
});

test("wave surface is deterministic at a fixed time and changes with phase", () => {
  const config = { model: "wave", amplitude: 3, wavelength: 8, frequency: 0.5, resolution: 24 };
  const a = sampleSurface(config, 0);
  const b = sampleSurface(config, 0);
  const c = sampleSurface(config, 0.5);
  assert.deepEqual(Array.from(a.z), Array.from(b.z));
  assert.notDeepEqual(Array.from(a.z), Array.from(c.z));
  assert.equal(evaluateSurface("wave", 0, 0, config, 0), 0);
});

test("potential well has its minimum at the origin and tends toward zero away from it", () => {
  const config = { model: "potential", amplitude: 4, wavelength: 3, resolution: 24 };
  assert.equal(evaluateSurface("potential", 0, 0, config), -4);
  assert.ok(evaluateSurface("potential", 10, 10, config) > -0.001);
});

test("double-well surface has two low regions and a higher central ridge", () => {
  const config = { model: "double-well", amplitude: 2, wavelength: 6, resolution: 48 };
  const left = evaluateSurface("double-well", -6 * Math.sqrt(0.32), 0, config);
  const right = evaluateSurface("double-well", 6 * Math.sqrt(0.32), 0, config);
  const center = evaluateSurface("double-well", 0, 0, config);
  assert.ok(left < 1e-10);
  assert.ok(right < 1e-10);
  assert.ok(center > left);
});

test("sample grid has exact dimensions and finite values", () => {
  const result = sampleSurface({ model: "wave", resolution: 20 }, 1.25);
  assert.equal(result.side, 21);
  assert.equal(result.x.length, 441);
  assert.equal(result.y.length, 441);
  assert.equal(result.z.length, 441);
  for (const value of result.z) assert.ok(Number.isFinite(value));
});

test("surface summary reports consistent statistics", () => {
  const result = sampleSurface({ model: "potential", amplitude: 2, wavelength: 5, resolution: 16 });
  const stats = summarizeSurface(result);
  assert.equal(stats.samples, 289);
  assert.ok(stats.min <= stats.mean && stats.mean <= stats.max);
  assert.ok(stats.rms >= 0);
});

test("CSV export includes every sample and a header", () => {
  const result = sampleSurface({ resolution: 16 });
  const csv = surfaceToCsv(result);
  assert.ok(csv.startsWith("x,y,z\n"));
  assert.equal(csv.trim().split("\n").length, result.z.length + 1);
});

test("browser lab exposes working run, export, and WebXR controls without unsafe HTML sinks", () => {
  const page = readFileSync(new URL("../experiment-lab.html", import.meta.url), "utf8");
  for (const id of ["model", "amplitude", "wavelength", "frequency", "resolution", "run", "step", "reset", "exportCsv", "exportJson", "vrSlot"]) {
    assert.match(page, new RegExp('id="' + id + '"'));
  }
  assert.match(page, /renderer\.xr\.enabled\s*=\s*true/);
  assert.match(page, /VRButton\.createButton/);
  assert.match(page, /controller\.addEventListener\("select"/);
  assert.match(page, /surfaceToCsv/);
  assert.match(page, /sampleSurface/);
  assert.doesNotMatch(page, /\.innerHTML\s*=|\beval\s*\(|\bnew Function\s*\(/);
});

test("home navigation exposes the experiment laboratory", () => {
  const home = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(home, /href="\.\/experiment-lab\.html"/);
});


test("live lab renders result tables and a time-series chart linked to the 3D model", () => {
  const page = readFileSync(new URL("../experiment-lab.html", import.meta.url), "utf8");
  for (const id of ["resultsPanel", "tableTime", "tableMin", "tableMax", "tableMean", "tableRms", "sampleRows", "historyChart", "liveIndicator", "baselineToggle", "baselineInfo", "comparisonRows"]) {
    assert.match(page, new RegExp('id="' + id + '"'));
  }
  assert.match(page, /function updateResultTables\(sample, stats\)/);
  assert.match(page, /function drawHistoryChart\(\)/);
  assert.match(page, /history\.push/);
  assert.match(page, /baseline = \{ stats: summarizeSurface\(lastSample\)/);
  assert.match(page, /current-before/);
  assert.match(page, /surface\.rotation\.y\s*=\s*Math\.sin\(simTime/);
  assert.match(page, /renderer\.setAnimationLoop/);
});


test("embedded browser module parses as valid JavaScript", () => {
  const page = readFileSync(new URL("../experiment-lab.html", import.meta.url), "utf8");
  const marker = '<script type="module">';
  const start = page.indexOf(marker);
  const end = page.indexOf("</script>", start + marker.length);
  assert.notEqual(start, -1, "inline module script is missing");
  assert.notEqual(end, -1, "inline module script is not closed");
  assert.equal(page.indexOf(marker, start + marker.length), -1, "expected exactly one inline module script");
  const result = spawnSync(process.execPath, ["--input-type=module", "--check"], { input: page.slice(start + marker.length, end), encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr || result.stdout || "embedded module syntax check failed");
});
