// A personal world is data only. Shared or imported worlds can never carry code:
// every field is checked against an allow-list and clamped here.
export const WORLD_THEMES = ["cosmic", "inverted", "heaven", "highway", "lunar", "sunset"];
export const OBJECT_TYPES = ["armchair", "lamp", "books", "frame", "plant", "records", "telescope", "arch", "car", "moon", "table", "stairs"];
export const SWATCHES = ["#ff4929", "#ffc34d", "#164bc4", "#6536c9", "#75d9f2", "#c4c5c9", "#fff5df", "#2b2160"];

const num = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

export function starterWorld(theme = "cosmic") {
  const o = (id, type, color, x, z, r = 0, s = 1) => ({ id, type, color, x, z, r, s });
  return {
    version: 1, theme, gravity: "down",
    objects: [
      o("a", "armchair", "#ff4929", -3, -3, 0.5), o("l", "lamp", "#ffc34d", -7, -5), o("b", "books", "#2b2160", -7.6, -1, 1.57),
      o("f", "frame", "#164bc4", 2, -6), o("p", "plant", "#ffc34d", 5, -6), o("r", "records", "#6536c9", 1, 1, -0.3), o("g", "arch", "#c4c5c9", 8, -6, -0.4),
    ],
  };
}

export function normalizeWorld(w) {
  if (!w || !Array.isArray(w.objects)) return starterWorld();
  return {
    version: 1,
    theme: WORLD_THEMES.includes(w.theme) ? w.theme : "cosmic",
    gravity: w.gravity === "inverted" ? "inverted" : "down",
    objects: w.objects.slice(0, 40).filter((o) => o && OBJECT_TYPES.includes(o.type)).map((o, i) => ({
      id: String(o.id ?? i).slice(0, 24),
      type: o.type,
      color: /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : "#6536c9",
      x: num(o.x, -12.5, 12.5, 0), z: num(o.z, -12.5, 12.5, 0),
      r: num(o.r, -7, 7, 0), s: num(o.s, 0.4, 2.2, 1),
    })),
  };
}
