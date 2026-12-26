const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const smooth = value => value * value * (3 - 2 * value);
const lerp = (a, b, t) => a + (b - a) * t;

function hash3(x, y, z, seed) {
  let h = Math.imul(x | 0, 374761393)
    + Math.imul(y | 0, 668265263)
    + Math.imul(z | 0, 2246822519)
    + Math.imul(seed | 0, 3266489917);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function valueNoise3(x, y, z, seed) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const tx = smooth(x - ix), ty = smooth(y - iy), tz = smooth(z - iz);
  const c000 = hash3(ix, iy, iz, seed), c100 = hash3(ix + 1, iy, iz, seed);
  const c010 = hash3(ix, iy + 1, iz, seed), c110 = hash3(ix + 1, iy + 1, iz, seed);
  const c001 = hash3(ix, iy, iz + 1, seed), c101 = hash3(ix + 1, iy, iz + 1, seed);
  const c011 = hash3(ix, iy + 1, iz + 1, seed), c111 = hash3(ix + 1, iy + 1, iz + 1, seed);
  const x00 = lerp(c000, c100, tx), x10 = lerp(c010, c110, tx);
  const x01 = lerp(c001, c101, tx), x11 = lerp(c011, c111, tx);
  return lerp(lerp(x00, x10, ty), lerp(x01, x11, ty), tz);
}

function fbm3(x, y, z, seed) {
  let total = 0, amplitude = 0.56, frequency = 1, normalization = 0;
  for (let octave = 0; octave < 5; octave += 1) {
    total += (valueNoise3(x * frequency, y * frequency, z * frequency, seed + octave * 1013) * 2 - 1) * amplitude;
    normalization += amplitude;
    amplitude *= 0.5;
    frequency *= 2.03;
  }
  return total / normalization;
}

/** Deterministic relief height for a normalized direction on a unit sphere. */
export function samplePlanetHeight(x, y, z, seed = 1) {
  const length = Math.hypot(x, y, z);
  if (!Number.isFinite(length) || length === 0) return 0;
  const nx = x / length, ny = y / length, nz = z / length;
  const continents = fbm3(nx * 2.35 + 7, ny * 2.35 - 13, nz * 2.35 + 3, seed | 0);
  const detail = fbm3(nx * 8.5 - 5, ny * 8.5 + 2, nz * 8.5 + 11, (seed + 37) | 0);
  const ridges = 1 - Math.abs(fbm3(nx * 5.1, ny * 5.1, nz * 5.1, (seed + 91) | 0));
  return continents * 2.45 + detail * 0.58 + ridges * 0.3 - 0.12;
}

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function colorForBiome(THREE, height, moisture) {
  const color = new THREE.Color();
  if (height < -1.45) color.set("#092c5c");
  else if (height < -0.08) color.set("#146c98");
  else if (height < 0.38) color.set("#d6c18a");
  else if (height < 1.55) color.set(moisture > 0.22 ? "#397b50" : "#899451");
  else if (height < 2.55) color.set("#777b79");
  else color.set("#edf3f5");
  return color;
}

/**
 * Build a deterministic Three.js planet: displaced terrain, submerged ocean,
 * biome vertex colors, cloud points, atmosphere, forest instances, city lights and a moon.
 */
export function createProceduralPlanet(THREE, options = {}) {
  if (!THREE?.Group || !THREE?.SphereGeometry || !THREE?.Mesh) {
    throw new TypeError("A compatible Three.js namespace is required");
  }
  const seed = (Number.isInteger(options.seed) ? options.seed : 1) >>> 0;
  const radius = clamp(Number(options.radius) || 18, 8, 48);
  const segments = Math.round(clamp(Number(options.segments) || 96, 48, 160));
  const cloudiness = clamp(Number(options.cloudiness ?? 0.62), 0, 1);
  const weatherIntensity = clamp(Number(options.weatherIntensity ?? 0.35), 0, 1);
  const random = seededRandom(seed || 1);
  const group = new THREE.Group();
  const terrainGeometry = new THREE.SphereGeometry(radius, segments, Math.floor(segments * 0.66));
  const positions = terrainGeometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  let landVertices = 0;

  for (let i = 0; i < positions.count; i += 1) {
    const normal = new THREE.Vector3(positions.getX(i), positions.getY(i), positions.getZ(i)).normalize();
    const height = samplePlanetHeight(normal.x, normal.y, normal.z, seed);
    const moisture = (fbm3(normal.x * 7 + 19, normal.y * 7 - 4, normal.z * 7 + 8, (seed + 211) | 0) + 1) / 2;
    const surfaceRadius = radius + height;
    positions.setXYZ(i, normal.x * surfaceRadius, normal.y * surfaceRadius, normal.z * surfaceRadius);
    const color = colorForBiome(THREE, height, moisture);
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
    if (height > 0.08) landVertices += 1;
  }
  terrainGeometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  terrainGeometry.computeVertexNormals();
  const terrainMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.015 });
  const terrain = new THREE.Mesh(terrainGeometry, terrainMaterial);
  terrain.name = "procedural-terrain";
  terrain.castShadow = true;
  terrain.receiveShadow = true;
  group.add(terrain);

  const water = new THREE.Mesh(
    new THREE.SphereGeometry(radius + 0.035, segments, Math.floor(segments * 0.66)),
    new THREE.MeshPhysicalMaterial({ color: 0x125b91, roughness: 0.24, metalness: 0.08, clearcoat: 0.72, clearcoatRoughness: 0.22 })
  );
  water.name = "global-ocean";
  group.add(water);

  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.095, 64, 48),
    new THREE.MeshBasicMaterial({ color: 0x5dbdff, transparent: true, opacity: 0.105, side: THREE.BackSide, depthWrite: false })
  );
  atmosphere.name = "atmosphere";
  group.add(atmosphere);

  const cloudPositions = [];
  const cloudCount = Math.floor(1900 * cloudiness);
  for (let i = 0; i < cloudCount; i += 1) {
    const y = random() * 2 - 1;
    const angle = random() * Math.PI * 2;
    const ring = Math.sqrt(1 - y * y);
    const x = ring * Math.cos(angle), z = ring * Math.sin(angle);
    const coverage = fbm3(x * 6.5 + 31, y * 6.5 - 9, z * 6.5 + 14, (seed + 503) | 0);
    if (coverage > -0.08) {
      const r = radius * (1.045 + random() * 0.018);
      cloudPositions.push(x * r, y * r, z * r);
    }
  }
  const cloudGeometry = new THREE.BufferGeometry();
  cloudGeometry.setAttribute("position", new THREE.Float32BufferAttribute(cloudPositions, 3));
  const clouds = new THREE.Points(
    cloudGeometry,
    new THREE.PointsMaterial({ color: 0xe5f4ff, size: 0.34, transparent: true, opacity: 0.43, depthWrite: false, sizeAttenuation: true })
  );
  clouds.name = "cloud-bands";
  group.add(clouds);

  // Stylized, deterministic storm fronts: a visual weather layer, not a
  // physically simulated climate model.
  const stormPositions = [];
  const stormRandom = seededRandom((seed ^ 0x9e3779b9) >>> 0);
  const stormCount = Math.floor(1500 * weatherIntensity);
  for (let i = 0; i < stormCount; i += 1) {
    const y = stormRandom() * 2 - 1;
    const angle = stormRandom() * Math.PI * 2;
    const ring = Math.sqrt(1 - y * y);
    const x = ring * Math.cos(angle), z = ring * Math.sin(angle);
    const coverage = fbm3(x * 4.2 + 43, y * 4.2 + 17, z * 4.2 - 29, (seed + 809) | 0);
    if (coverage > -0.12) {
      const r = radius * (1.052 + stormRandom() * 0.012);
      stormPositions.push(x * r, y * r, z * r);
    }
  }
  const stormGeometry = new THREE.BufferGeometry();
  stormGeometry.setAttribute("position", new THREE.Float32BufferAttribute(stormPositions, 3));
  const stormMaterial = new THREE.PointsMaterial({
    color: 0x71839a,
    size: 0.62,
    transparent: true,
    opacity: weatherIntensity * 0.22,
    depthWrite: false,
    sizeAttenuation: true
  });
  const stormFronts = new THREE.Points(stormGeometry, stormMaterial);
  stormFronts.name = "visual-storm-fronts";
  group.add(stormFronts);

  const treeGeometry = new THREE.ConeGeometry(0.12, 0.62, 5);
  const treeMaterial = new THREE.MeshStandardMaterial({ color: 0x2e6846, roughness: 0.94 });
  const trees = new THREE.InstancedMesh(treeGeometry, treeMaterial, 300);
  const dummy = new THREE.Object3D();
  let treeCount = 0;
  for (let i = 0; i < 2600 && treeCount < 300; i += 1) {
    const y = random() * 1.5 - 0.75;
    const angle = random() * Math.PI * 2;
    const ring = Math.sqrt(1 - y * y);
    const normal = new THREE.Vector3(ring * Math.cos(angle), y, ring * Math.sin(angle));
    const height = samplePlanetHeight(normal.x, normal.y, normal.z, seed);
    const moisture = (fbm3(normal.x * 7 + 19, normal.y * 7 - 4, normal.z * 7 + 8, (seed + 211) | 0) + 1) / 2;
    if (height < 0.48 || moisture < 0.35 || random() > 0.22) continue;
    const scale = 0.65 + random() * 0.7;
    dummy.position.copy(normal.clone().multiplyScalar(radius + height + 0.035 + 0.31 * scale));
    dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    trees.setMatrixAt(treeCount, dummy.matrix);
    treeCount += 1;
  }
  trees.count = treeCount;
  trees.instanceMatrix.needsUpdate = true;
  trees.name = "vegetation-instances";
  group.add(trees);

  const cityPositions = [];
  for (let i = 0; i < 3200; i += 1) {
    const y = random() * 1.62 - 0.81;
    const angle = random() * Math.PI * 2;
    const ring = Math.sqrt(1 - y * y);
    const normal = new THREE.Vector3(ring * Math.cos(angle), y, ring * Math.sin(angle));
    const height = samplePlanetHeight(normal.x, normal.y, normal.z, seed);
    if (height < 0.52 || random() > 0.105) continue;
    const r = radius + height + 0.13;
    cityPositions.push(normal.x * r, normal.y * r, normal.z * r);
  }
  const cityGeometry = new THREE.BufferGeometry();
  cityGeometry.setAttribute("position", new THREE.Float32BufferAttribute(cityPositions, 3));
  const cityLights = new THREE.Points(
    cityGeometry,
    new THREE.PointsMaterial({ color: 0xffd18a, size: 0.28, transparent: true, opacity: 0.88, depthWrite: false })
  );
  cityLights.name = "settlement-lights";
  group.add(cityLights);

  const moonOrbit = new THREE.Group();
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.125, 28, 20),
    new THREE.MeshStandardMaterial({ color: 0x9da8ba, roughness: 0.96, metalness: 0.02 })
  );
  moon.position.set(radius * 2.05, radius * 0.28, 0);
  moon.name = "moon";
  moonOrbit.add(moon);
  group.add(moonOrbit);

  const landRatio = landVertices / positions.count;
  return {
    group,
    stats: {
      seed,
      vertices: positions.count,
      landRatio,
      cloudPoints: cloudPositions.length / 3,
      stormPoints: stormPositions.length / 3,
      treeInstances: treeCount,
      cityLights: cityPositions.length / 3
    },
    update(timeSeconds, motion = 1) {
      const speed = clamp(Number(motion), 0, 1);
      group.rotation.y = timeSeconds * 0.012 * speed;
      clouds.rotation.y = -timeSeconds * 0.019 * speed;
      stormFronts.rotation.y = timeSeconds * 0.008 * speed;
      stormMaterial.opacity = weatherIntensity * (0.16 + 0.06 * (0.5 + 0.5 * Math.sin(timeSeconds * 0.21)));
      moonOrbit.rotation.y = timeSeconds * 0.032 * speed;
    },
    dispose() {
      group.traverse(object => {
        if (object.geometry) object.geometry.dispose();
        if (object.material) {
          if (Array.isArray(object.material)) object.material.forEach(material => material.dispose());
          else object.material.dispose();
        }
      });
    }
  };
}
