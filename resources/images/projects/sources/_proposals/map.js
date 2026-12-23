// The real generated map (aiWorldGen.webp), read back as pixels and as visual tags.
import { drawTag } from "/web-projects/ai-world-gen/render.js";
export { drawTag };
const load = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i; };
export const picture = await load("/resources/images/projects/aiWorldGen.webp");
export const sheet = await load("/web-projects/ai-world-gen/tileset.png");
const cv = document.createElement("canvas"); cv.width = cv.height = 768; const g = cv.getContext("2d", { willReadFrequently: true }); g.drawImage(picture, 0, 0);
const d = g.getImageData(0, 0, 768, 768).data;
/** The colour of one art pixel, 0 to 191 on both axes. */
export const at = (x, y) => { const k = ((y * 4 + 2) * 768 + x * 4 + 2) * 4; return [d[k], d[k + 1], d[k + 2]]; };
const KEY = { g: "grass", d: "dirt", T: "tree", S: "stone-wall", r: "stone-floor", D: "wood-door", h: "field", W: "wood-wall", f: "floor", c: "chest", b: "barrel", t: "table", p: "villager" };
export const rows = ["gggTTTTTTggggggg", "SSSSgTTTTgggggTg", "SrrSTTTTggggggTg", "SrrSTTTTgggggggg", "SDSSgggggggggggg", "hdhgggggWWWWgggg", "gggggtgbWffWgggg", "ggdddgggWcfWddgg", "dgdddggpWWDWdddd", "ggdddgggggdddddd", "ddddddhddddddddd", "ggddddgddddddddg", "ggddddddddddgggg", "gggggggggggggggg", "gdddddgggggggggg", "gggdgggggggggggg"];
export const code = (x, y) => rows[y][x];
export const tag = (x, y) => KEY[rows[y][x]];
/** One tile as its own canvas; the two ground tiles are lifted a little so a small card shows them. */
export function tile(x, y, size, clear = false) {
  const c = document.createElement("canvas"); c.width = c.height = size; const k = c.getContext("2d"), u = size / 12, soil = "gd".includes(code(x, y));
  if (!clear) { k.fillStyle = "#0b0b0e"; k.fillRect(0, 0, size, size); }
  for (let j = 0; j < 12; j++) for (let i = 0; i < 12; i++) { const p = at(x * 12 + i, y * 12 + j); if (Math.max(...p) < 24) continue; const [r, gg, b] = soil ? p.map((v) => Math.min(255, v * 1.9)) : p; k.fillStyle = `rgb(${r},${gg},${b})`; k.fillRect(Math.floor(i * u), Math.floor(j * u), Math.ceil(u), Math.ceil(u)); }
  return c;
}
