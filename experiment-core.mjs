const MODELS = new Set(["wave", "potential", "double-well"]);

function finiteRange(value, name, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max) {
    throw new RangeError(`${name} must be between ${min} and ${max}`);
  }
  return number;
}

export function normalizeExperimentConfig(input = {}) {
  const model = String(input.model || "wave");
  if (!MODELS.has(model)) throw new TypeError("Unknown experiment model");
  const resolution = Number(input.resolution ?? 48);
  if (!Number.isInteger(resolution) || resolution < 16 || resolution > 96) {
    throw new RangeError("resolution must be an integer from 16 to 96");
  }
  return Object.freeze({
    model,
    amplitude: finiteRange(input.amplitude ?? 2, "amplitude", 0.1, 8),
    wavelength: finiteRange(input.wavelength ?? 8, "wavelength", 1, 20),
    frequency: finiteRange(input.frequency ?? 0.35, "frequency", 0, 3),
    resolution
  });
}

export function evaluateSurface(model, x, y, config, time = 0) {
  const p = normalizeExperimentConfig({ ...config, model });
  const xx = Number(x), yy = Number(y), t = Number(time);
  if (![xx, yy, t].every(Number.isFinite)) throw new TypeError("Coordinates and time must be finite");
  const r2 = xx * xx + yy * yy;
  if (p.model === "wave") {
    const phase = (2 * Math.PI / p.wavelength) * Math.sqrt(r2) - 2 * Math.PI * p.frequency * t;
    return p.amplitude * Math.sin(phase);
  }
  if (p.model === "potential") {
    const sigma = p.wavelength;
    return -p.amplitude * Math.exp(-r2 / (2 * sigma * sigma));
  }
  const nx = xx / p.wavelength;
  const ny = yy / p.wavelength;
  return p.amplitude * 3 * ((nx * nx - 0.32) ** 2 + 0.18 * ny * ny);
}

export function sampleSurface(input = {}, time = 0, extent = 12) {
  const config = normalizeExperimentConfig(input);
  const span = finiteRange(extent, "extent", 1, 100);
  const t = Number(time);
  if (!Number.isFinite(t) || t < 0) throw new RangeError("time must be finite and non-negative");
  const side = config.resolution + 1;
  const x = new Float32Array(side * side);
  const y = new Float32Array(side * side);
  const z = new Float32Array(side * side);
  let index = 0;
  for (let row = 0; row < side; row++) {
    const py = -span + (2 * span * row) / config.resolution;
    for (let col = 0; col < side; col++) {
      const px = -span + (2 * span * col) / config.resolution;
      x[index] = px;
      y[index] = py;
      z[index] = evaluateSurface(config.model, px, py, config, t);
      index++;
    }
  }
  return Object.freeze({ config, time: t, extent: span, side, x, y, z });
}

export function summarizeSurface(sample) {
  if (!sample || !sample.z || sample.z.length === 0) throw new TypeError("A non-empty surface sample is required");
  let min = Infinity, max = -Infinity, sum = 0, squares = 0;
  for (const raw of sample.z) {
    const value = Number(raw);
    if (!Number.isFinite(value)) throw new TypeError("Surface values must be finite");
    min = Math.min(min, value);
    max = Math.max(max, value);
    sum += value;
    squares += value * value;
  }
  const count = sample.z.length;
  return Object.freeze({
    samples: count,
    min,
    max,
    mean: sum / count,
    rms: Math.sqrt(squares / count)
  });
}

export function surfaceToCsv(sample) {
  if (!sample || !sample.x || !sample.y || !sample.z ||
      sample.x.length !== sample.y.length || sample.x.length !== sample.z.length) {
    throw new TypeError("Invalid surface sample");
  }
  const rows = ["x,y,z"];
  for (let i = 0; i < sample.z.length; i++) {
    rows.push([sample.x[i], sample.y[i], sample.z[i]].map(value => Number(value).toPrecision(8)).join(","));
  }
  return rows.join("\n") + "\n";
}
