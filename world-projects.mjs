const KEY = "axi.worlds.v1";
const MODES = new Set(["nebula", "planet", "portal", "spiral", "ocean"]);
const clamp = (n, min, max) => Math.min(max, Math.max(min, Number(n)));
function safeName(value) {
  const name = String(value || "Без названия").trim().slice(0, 60);
  return name || "Без названия";
}
export function normalizeWorldConfig(input = {}) {
  const mode = String(input.mode || "nebula");
  if (!MODES.has(mode)) throw new TypeError("Неизвестный тип вселенной");
  const density = clamp(input.density ?? 72000, 12000, 120000);
  const seed = Number(input.seed ?? 1);
  if (!Number.isInteger(seed) || seed < 1 || seed > 2147483647) throw new TypeError("Некорректный seed");
  return {
    version: 1,
    name: safeName(input.name),
    mode,
    density: Math.round(density / 4000) * 4000,
    motion: Math.round(clamp(input.motion ?? 65, 0, 100)),
    glow: Math.round(clamp(input.glow ?? 80, 10, 100)),
    seed,
    createdAt: typeof input.createdAt === "string" ? input.createdAt : new Date().toISOString()
  };
}
export function createWorldProjectStore(storage = globalThis.localStorage) {
  if (!storage) throw new TypeError("Локальное хранилище недоступно");
  function read() {
    let value;
    try { value = JSON.parse(storage.getItem(KEY) || "[]"); }
    catch { throw new Error("Библиотека миров повреждена или недоступна"); }
    if (!Array.isArray(value)) throw new Error("Неверный формат библиотеки миров");
    return value;
  }
  return Object.freeze({
    list() { return read().map(item => ({ ...normalizeWorldConfig(item), id: item.id })); },
    save(input) {
      const project = normalizeWorldConfig(input);
      const projects = read();
      const id = String(input.id || (globalThis.crypto?.randomUUID?.() || "axi-" + project.seed + "-" + Date.now()));
      const saved = { ...project, id };
      const next = [saved, ...projects.filter(item => item.id !== id)].slice(0, 100);
      storage.setItem(KEY, JSON.stringify(next));
      return saved;
    },
    get(id) {
      const found = read().find(item => item.id === id);
      return found ? { ...normalizeWorldConfig(found), id: found.id } : null;
    },
    remove(id) {
      const next = read().filter(item => item.id !== id);
      storage.setItem(KEY, JSON.stringify(next));
      return next.length;
    },
    clear() { storage.removeItem(KEY); }
  });
}
export const worldProjectStore = createWorldProjectStore();
