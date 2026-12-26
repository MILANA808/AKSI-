import test from "node:test";
import assert from "node:assert/strict";
import { createWorldProjectStore, normalizeWorldConfig } from "../world-projects.mjs";
function memoryStorage() {
  const map = new Map();
  return { getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value), removeItem: key => map.delete(key) };
}
test("world config normalizes allowed ranges and preserves deterministic seed", () => {
  const value=normalizeWorldConfig({mode:"planet",density:999999,motion:-1,glow:500,seed:123});
  assert.equal(value.mode,"planet");
  assert.equal(value.density,120000);
  assert.equal(value.motion,0);
  assert.equal(value.glow,100);
  assert.equal(value.seed,123);
});
test("world library saves, lists, restores and removes local projects", () => {
  const store=createWorldProjectStore(memoryStorage());
  const saved=store.save({name:"Туманная долина",mode:"nebula",density:72000,motion:65,glow:80,seed:42});
  assert.equal(store.list().length,1);
  assert.equal(store.list()[0].id,saved.id);
  assert.equal(store.get(saved.id).seed,42);
  assert.equal(store.remove(saved.id),0);
  assert.equal(store.list().length,0);
});
test("world library rejects unknown modes and invalid seeds", () => {
  assert.throws(()=>normalizeWorldConfig({mode:"not-a-world"}),/Неизвестный/);
  assert.throws(()=>normalizeWorldConfig({seed:-4}),/seed/);
});
test("world library caps stored projects at one hundred", () => {
  const store=createWorldProjectStore(memoryStorage());
  for(let i=1;i<=105;i++)store.save({name:"World "+i,seed:i});
  assert.equal(store.list().length,100);
});
