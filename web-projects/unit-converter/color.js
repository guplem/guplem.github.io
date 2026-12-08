// Colours: reading one in any common notation and writing it in all of them.
//
// A colour is not a unit with a factor. It has three or four channels, and each
// notation is a different shape (hex, rgb, hsl, cmyk...), so it cannot live in
// `units.js` and go through `convert.js`. It gets its own path instead, and the
// page checks for a colour before it reads the line as an amount and a unit.
//
// Every colour is held as sRGB: `r`, `g`, `b` as whole numbers from 0 to 255,
// and `a` from 0 to 1. Every notation is read into that and written out of it,
// so a format only has to know its own relation to sRGB.
//
// Two rules keep a colour line from stealing a unit line:
//   - bare hex (no `#`) is read only at six or eight digits with a letter in
//     it, so `123456` stays a number and `fab` stays a half-typed word;
//   - a CSS colour name is read only when it is the whole line. It wins over
//     a fuzzy unit guess (`pink` is not a pint), and `color.test.js` fails if
//     any name is ever the exact name of a unit.

/** The notations the page writes, in the order it shows them. */
export const COLOR_FORMATS = [
  { id: "hex", label: "HEX" },
  { id: "rgb", label: "RGB" },
  { id: "hsl", label: "HSL" },
  { id: "hsv", label: "HSV" },
  { id: "hwb", label: "HWB" },
  { id: "cmyk", label: "CMYK" },
  { id: "oklch", label: "OKLCH" },
  { id: "name", label: "CSS" },
];

/** What a person may type after `to` for each format. */
const TARGET_WORDS = {
  hex: "hex", hexadecimal: "hex", "#": "hex",
  rgb: "rgb", rgba: "rgb",
  hsl: "hsl", hsla: "hsl",
  hsv: "hsv", hsb: "hsv",
  hwb: "hwb",
  cmyk: "cmyk",
  oklch: "oklch",
  name: "name", css: "name", nombre: "name",
};

/** The same separators `parse.js` reads between an amount and a target. */
const SEPARATORS = [" to ", " into ", " in ", " as ", " a ", " en ", "->", "→", "⇒", ">", "="];

/** The CSS Color Module Level 4 named colours, as hex. */
// prettier-ignore
const NAMES_HEX = {
  aliceblue: "f0f8ff", antiquewhite: "faebd7", aqua: "00ffff", aquamarine: "7fffd4", azure: "f0ffff",
  beige: "f5f5dc", bisque: "ffe4c4", black: "000000", blanchedalmond: "ffebcd", blue: "0000ff",
  blueviolet: "8a2be2", brown: "a52a2a", burlywood: "deb887", cadetblue: "5f9ea0", chartreuse: "7fff00",
  chocolate: "d2691e", coral: "ff7f50", cornflowerblue: "6495ed", cornsilk: "fff8dc", crimson: "dc143c",
  cyan: "00ffff", darkblue: "00008b", darkcyan: "008b8b", darkgoldenrod: "b8860b", darkgray: "a9a9a9",
  darkgreen: "006400", darkgrey: "a9a9a9", darkkhaki: "bdb76b", darkmagenta: "8b008b", darkolivegreen: "556b2f",
  darkorange: "ff8c00", darkorchid: "9932cc", darkred: "8b0000", darksalmon: "e9967a", darkseagreen: "8fbc8f",
  darkslateblue: "483d8b", darkslategray: "2f4f4f", darkslategrey: "2f4f4f", darkturquoise: "00ced1",
  darkviolet: "9400d3", deeppink: "ff1493", deepskyblue: "00bfff", dimgray: "696969", dimgrey: "696969",
  dodgerblue: "1e90ff", firebrick: "b22222", floralwhite: "fffaf0", forestgreen: "228b22", fuchsia: "ff00ff",
  gainsboro: "dcdcdc", ghostwhite: "f8f8ff", gold: "ffd700", goldenrod: "daa520", gray: "808080",
  green: "008000", greenyellow: "adff2f", grey: "808080", honeydew: "f0fff0", hotpink: "ff69b4",
  indianred: "cd5c5c", indigo: "4b0082", ivory: "fffff0", khaki: "f0e68c", lavender: "e6e6fa",
  lavenderblush: "fff0f5", lawngreen: "7cfc00", lemonchiffon: "fffacd", lightblue: "add8e6", lightcoral: "f08080",
  lightcyan: "e0ffff", lightgoldenrodyellow: "fafad2", lightgray: "d3d3d3", lightgreen: "90ee90", lightgrey: "d3d3d3",
  lightpink: "ffb6c1", lightsalmon: "ffa07a", lightseagreen: "20b2aa", lightskyblue: "87cefa",
  lightslategray: "778899", lightslategrey: "778899", lightsteelblue: "b0c4de", lightyellow: "ffffe0",
  lime: "00ff00", limegreen: "32cd32", linen: "faf0e6", magenta: "ff00ff", maroon: "800000",
  mediumaquamarine: "66cdaa", mediumblue: "0000cd", mediumorchid: "ba55d3", mediumpurple: "9370db",
  mediumseagreen: "3cb371", mediumslateblue: "7b68ee", mediumspringgreen: "00fa9a", mediumturquoise: "48d1cc",
  mediumvioletred: "c71585", midnightblue: "191970", mintcream: "f5fffa", mistyrose: "ffe4e1", moccasin: "ffe4b5",
  navajowhite: "ffdead", navy: "000080", oldlace: "fdf5e6", olive: "808000", olivedrab: "6b8e23",
  orange: "ffa500", orangered: "ff4500", orchid: "da70d6", palegoldenrod: "eee8aa", palegreen: "98fb98",
  paleturquoise: "afeeee", palevioletred: "db7093", papayawhip: "ffefd5", peachpuff: "ffdab9", peru: "cd853f",
  pink: "ffc0cb", plum: "dda0dd", powderblue: "b0e0e6", purple: "800080", rebeccapurple: "663399",
  red: "ff0000", rosybrown: "bc8f8f", royalblue: "4169e1", saddlebrown: "8b4513", salmon: "fa8072",
  sandybrown: "f4a460", seagreen: "2e8b57", seashell: "fff5ee", sienna: "a0522d", silver: "c0c0c0",
  skyblue: "87ceeb", slateblue: "6a5acd", slategray: "708090", slategrey: "708090", snow: "fffafa",
  springgreen: "00ff7f", steelblue: "4682b4", tan: "d2b48c", teal: "008080", thistle: "d8bfd8",
  tomato: "ff6347", transparent: "00000000", turquoise: "40e0d0", violet: "ee82ee", wheat: "f5deb3",
  white: "ffffff", whitesmoke: "f5f5f5", yellow: "ffff00", yellowgreen: "9acd32",
};

/* -------------------------------------------------------------------------- */
/* Small numeric helpers                                                      */
/* -------------------------------------------------------------------------- */

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const byte = (unit) => Math.round(clamp(unit, 0, 1) * 255);
/** Round to `places` decimals and drop the trailing zeros: `0.50` -> `0.5`. */
const round = (value, places = 0) => {
  const factor = 10 ** places;
  const result = Math.round(value * factor) / factor;
  return Object.is(result, -0) ? 0 : result;
};

/**
 * The shortest decimal alpha that turns back into the same byte.
 * `0x80` is 0.5, not 0.502, so `#ff000080` and `rgba(255, 0, 0, 0.5)` are equal.
 */
function alphaFromByte(value) {
  for (let places = 1; places <= 3; places += 1) {
    const candidate = round(value / 255, places);
    if (Math.round(candidate * 255) === value) return candidate;
  }
  return round(value / 255, 3);
}

/* -------------------------------------------------------------------------- */
/* Between the notations and sRGB                                             */
/* -------------------------------------------------------------------------- */

function readHexDigits(digits) {
  const full = digits.length <= 4 ? [...digits].map((digit) => digit + digit).join("") : digits;
  const channel = (index) => parseInt(full.slice(index, index + 2), 16);
  return { r: channel(0), g: channel(2), b: channel(4), a: full.length === 8 ? alphaFromByte(channel(6)) : 1 };
}

/** Hue (degrees), saturation and lightness (0 to 1) into channels from 0 to 1. */
function hslToRgb(h, s, l) {
  const k = (n) => (n + h / 30) % 12;
  const chroma = s * Math.min(l, 1 - l);
  const f = (n) => l - chroma * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)];
}

function hsvToRgb(h, s, v) {
  const f = (n) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [f(5), f(3), f(1)];
}

function hwbToRgb(h, w, b) {
  if (w + b >= 1) {
    const grey = w / (w + b);
    return [grey, grey, grey];
  }
  return hslToRgb(h, 1, 0.5).map((channel) => channel * (1 - w - b) + w);
}

/** Hue, the largest channel and the smallest, shared by HSL, HSV and HWB. */
function hueOf(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let hue = 0;
  if (delta !== 0) {
    if (max === r) hue = ((g - b) / delta) % 6;
    else if (max === g) hue = (b - r) / delta + 2;
    else hue = (r - g) / delta + 4;
  }
  return { hue: (hue * 60 + 360) % 360, max, min, delta };
}

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const fromLinear = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

/** sRGB (0 to 1) into OKLCH, through OKLab (Björn Ottosson's published matrices). */
function rgbToOklch(r, g, b) {
  const [lr, lg, lb] = [r, g, b].map(toLinear);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const C = Math.hypot(A, B);
  const H = C < 1e-4 ? 0 : (Math.atan2(B, A) * 180) / Math.PI;
  return { L, C, H: (H + 360) % 360 };
}

function oklchToRgb(L, C, H) {
  const A = C * Math.cos((H * Math.PI) / 180);
  const B = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map(fromLinear);
}

/** Every named colour, read once into sRGB. */
export const NAMED_COLORS = Object.fromEntries(Object.entries(NAMES_HEX).map(([name, hex]) => [name, readHexDigits(hex)]));

/* -------------------------------------------------------------------------- */
/* Reading                                                                    */
/* -------------------------------------------------------------------------- */

/** One function argument as a number: `50%` against `scale`, `120deg` as degrees. */
function readArgument(text, { percentOf = 1, kind = "number" } = {}) {
  const match = /^([+-]?(?:\d+\.?\d*|\.\d+))(%|deg|turn|rad)?$/i.exec(text);
  if (!match) return null;
  const value = Number(match[1]);
  const suffix = (match[2] ?? "").toLowerCase();
  if (suffix === "%") return (value / 100) * percentOf;
  if (kind === "hue") {
    if (suffix === "turn") return value * 360;
    if (suffix === "rad") return (value * 180) / Math.PI;
    return value;
  }
  return suffix === "" ? value : null;
}

/** Split `a, b, c / d` or `a b c / d` into the channel words and the alpha word. */
function splitArguments(inside) {
  const [channels, alpha, extra] = inside.split("/");
  if (extra !== undefined) return null;
  const words = channels.trim().split(/\s*,\s*|\s+/).filter(Boolean);
  if (alpha !== undefined) words.push(alpha.trim());
  return words;
}

const inRange = (value, low, high) => value !== null && value >= low && value <= high;

function readAlpha(word) {
  if (word === undefined) return 1;
  const alpha = readArgument(word);
  return inRange(alpha, 0, 1) ? round(alpha, 3) : null;
}

const fromUnits = ([r, g, b], a) => (a === null ? null : { r: byte(r), g: byte(g), b: byte(b), a });

/** Each function notation: how many channels it takes and how it turns them into sRGB. */
const READERS = {
  rgb(words) {
    if (words.length < 3 || words.length > 4) return null;
    const channels = words.slice(0, 3).map((word) => readArgument(word, { percentOf: 255 }));
    if (!channels.every((value) => inRange(value, 0, 255))) return null;
    return fromUnits(channels.map((value) => value / 255), readAlpha(words[3]));
  },
  hsl(words) {
    if (words.length < 3 || words.length > 4) return null;
    const h = readArgument(words[0], { kind: "hue" });
    const s = readArgument(words[1], { percentOf: 1 });
    const l = readArgument(words[2], { percentOf: 1 });
    if (h === null || !words[1].endsWith("%") || !words[2].endsWith("%") || !inRange(s, 0, 1) || !inRange(l, 0, 1)) return null;
    return fromUnits(hslToRgb(((h % 360) + 360) % 360, s, l), readAlpha(words[3]));
  },
  hsv(words) {
    if (words.length < 3 || words.length > 4) return null;
    const h = readArgument(words[0], { kind: "hue" });
    const s = readArgument(words[1], { percentOf: 100 });
    const v = readArgument(words[2], { percentOf: 100 });
    if (h === null || !inRange(s, 0, 100) || !inRange(v, 0, 100)) return null;
    return fromUnits(hsvToRgb(((h % 360) + 360) % 360, s / 100, v / 100), readAlpha(words[3]));
  },
  hwb(words) {
    if (words.length < 3 || words.length > 4) return null;
    const h = readArgument(words[0], { kind: "hue" });
    const w = readArgument(words[1], { percentOf: 1 });
    const b = readArgument(words[2], { percentOf: 1 });
    if (h === null || !inRange(w, 0, 1) || !inRange(b, 0, 1)) return null;
    return fromUnits(hwbToRgb(((h % 360) + 360) % 360, w, b), readAlpha(words[3]));
  },
  cmyk(words) {
    if (words.length !== 4) return null;
    const [c, m, y, k] = words.map((word) => readArgument(word, { percentOf: 100 }));
    if (![c, m, y, k].every((value) => inRange(value, 0, 100))) return null;
    const ink = (channel) => (1 - channel / 100) * (1 - k / 100);
    return fromUnits([ink(c), ink(m), ink(y)], 1);
  },
  oklch(words) {
    if (words.length < 3 || words.length > 4) return null;
    const L = readArgument(words[0], { percentOf: 1 });
    const C = readArgument(words[1], { percentOf: 0.4 });
    const H = readArgument(words[2], { kind: "hue" });
    if (!inRange(L, 0, 1) || !inRange(C, 0, 0.5) || H === null) return null;
    return fromUnits(oklchToRgb(L, C, H), readAlpha(words[3]));
  },
};

const FUNCTION_NAMES = { rgb: "rgb", rgba: "rgb", hsl: "hsl", hsla: "hsl", hsv: "hsv", hsb: "hsv", hwb: "hwb", cmyk: "cmyk", oklch: "oklch" };

/** Read one colour and say which notation it was written in, or null. */
function readColor(text) {
  const raw = String(text ?? "").trim();
  if (raw === "") return null;
  const lower = raw.toLowerCase();

  if (Object.hasOwn(NAMED_COLORS, lower)) return { color: { ...NAMED_COLORS[lower] }, sourceId: "name" };

  const hashed = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(lower);
  if (hashed) return { color: readHexDigits(hashed[1]), sourceId: "hex" };
  const prefixed = /^0x([0-9a-f]{6}|[0-9a-f]{8})$/.exec(lower);
  if (prefixed) return { color: readHexDigits(prefixed[1]), sourceId: "hex" };
  const bare = /^([0-9a-f]{6}|[0-9a-f]{8})$/.exec(lower);
  if (bare && /[a-f]/.test(lower)) return { color: readHexDigits(bare[1]), sourceId: "hex" };

  const call = /^([a-z]+)\s*\((.*)\)$/.exec(lower);
  if (call && FUNCTION_NAMES[call[1]]) {
    const words = splitArguments(call[2]);
    const color = words ? READERS[FUNCTION_NAMES[call[1]]](words) : null;
    return color ? { color, sourceId: FUNCTION_NAMES[call[1]] } : null;
  }

  // Three bare channels, the way a design tool copies them: `255, 136, 0`.
  const triple = /^(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})$/.exec(lower);
  if (triple) {
    const color = READERS.rgb(triple.slice(1));
    return color ? { color, sourceId: "rgb" } : null;
  }
  return null;
}

/** Read one colour written in any notation the page knows, or return null. */
export function parseColor(text) {
  return readColor(text)?.color ?? null;
}

/**
 * Read a whole line as a colour, with an optional target after a separator.
 *
 * @returns {{ color: {r:number,g:number,b:number,a:number}, sourceId: string, targetId: string|null }|null}
 *   null when the left side is not a colour, so the page reads the line as units.
 */
export function parseColorQuery(text) {
  const raw = String(text ?? "").trim();
  const lower = raw.toLowerCase();
  for (const separator of SEPARATORS) {
    const at = lower.lastIndexOf(separator);
    if (at <= 0) continue;
    const left = readColor(raw.slice(0, at));
    if (!left) continue;
    const target = lower.slice(at + separator.length).trim();
    return { ...left, targetId: TARGET_WORDS[target] ?? null };
  }
  const whole = readColor(raw);
  return whole ? { ...whole, targetId: null } : null;
}

/* -------------------------------------------------------------------------- */
/* Writing                                                                    */
/* -------------------------------------------------------------------------- */

const hex2 = (value) => value.toString(16).padStart(2, "0");
const pct = (unit) => `${round(unit * 100)}%`;

/** The CSS name of a colour, when one matches it exactly. */
function nameOf({ r, g, b, a }) {
  for (const [name, color] of Object.entries(NAMED_COLORS)) {
    if (color.r === r && color.g === g && color.b === b && color.a === a) return name;
  }
  return null;
}

/**
 * Write one colour in every notation the page knows.
 *
 * Formats that can carry transparency keep it; HSV and CMYK cannot, so they
 * describe the colour as if it were opaque. The CSS name appears only when one
 * names this exact colour.
 *
 * @returns {{ id: string, label: string, text: string }[]} in the order of COLOR_FORMATS
 */
export function colorFormats(color) {
  const { r, g, b, a } = color;
  const opaque = a === 1;
  const [ur, ug, ub] = [r, g, b].map((channel) => channel / 255);
  const { hue, max, min, delta } = hueOf(ur, ug, ub);
  const h = round(hue) % 360;

  const lightness = (max + min) / 2;
  const hslSaturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1));
  const hsvSaturation = max === 0 ? 0 : delta / max;
  const key = 1 - max;
  const ink = (channel) => (key === 1 ? 0 : (1 - channel - key) / (1 - key));
  const { L, C, H } = rgbToOklch(ur, ug, ub);
  const alphaTail = opaque ? "" : ` / ${a}`;

  const texts = {
    hex: `#${hex2(r)}${hex2(g)}${hex2(b)}${opaque ? "" : hex2(Math.round(a * 255))}`,
    rgb: opaque ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${a})`,
    hsl: opaque
      ? `hsl(${h}, ${pct(hslSaturation)}, ${pct(lightness)})`
      : `hsla(${h}, ${pct(hslSaturation)}, ${pct(lightness)}, ${a})`,
    hsv: `hsv(${h}, ${pct(hsvSaturation)}, ${pct(max)})`,
    hwb: `hwb(${h} ${pct(min)} ${pct(1 - max)}${alphaTail})`,
    cmyk: `cmyk(${pct(ink(ur))}, ${pct(ink(ug))}, ${pct(ink(ub))}, ${pct(key)})`,
    oklch: `oklch(${round(L * 100, 2)}% ${round(C, 4)} ${C < 1e-4 ? 0 : round(H, 2)}${alphaTail})`,
    name: nameOf(color),
  };

  return COLOR_FORMATS.filter((format) => texts[format.id] !== null).map((format) => ({ ...format, text: texts[format.id] }));
}

/** The CSS value a swatch is painted with, transparency included. */
export function swatchOf({ r, g, b, a }) {
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}
