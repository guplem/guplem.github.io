// What this browser remembers: the OpenRouter key and the reader's choices.
// Nothing here is ever sent anywhere but OpenRouter, and the key only there
// (root ADR 0007). The storage tier is "this device": a key is a secret, and
// secrets never go to the cloud or into the link.
//
// Every function takes the storage to use, so this file is testable without a
// browser, and it is the only file that names `localStorage`.

import { projectKey, readJson, removeKey, writeJson } from "../cloud-storage/localStore.js";
import { DEFAULT_CUTOUT_MODEL, DEFAULT_MODEL } from "./models.js";
import { PAPER_SIZES } from "./printSize.js";
import { PRESETS } from "./presets.js";
import { PRIORITIES } from "./modelGuide.js";
import { SHARPEN_LEVELS } from "./resample.js";

const PROJECT = "image-enhancer";

/** Renaming a key loses what readers saved under it. `invariants.test.js` pins these. */
export const STORAGE_KEYS = {
  apiKey: projectKey(PROJECT, "apiKey"),
  prefs: projectKey(PROJECT, "prefs"),
};

export const DPI_CHOICES = [150, 240, 300, 600];
export const EXPORT_MODES = ["original", "fit", "fill"];
export const FORMATS = ["jpeg", "png"];
export const CLASSIC_FACTORS = [2, 3, 4];

export const DEFAULT_PREFS = {
  model: DEFAULT_MODEL,
  cutoutModel: DEFAULT_CUTOUT_MODEL,
  preset: PRESETS[0].id,
  faithful: true,
  exportMode: "original",
  paper: "a4",
  customWidthCm: 20,
  customHeightCm: 30,
  dpi: 300,
  format: "jpeg",
  // The model guide: what to optimise for, and whether each task's model follows its top pick.
  priority: "balanced",
  autoModel: true,
  autoCutoutModel: true,
  // The classic upscale.
  classicFactor: 2,
  classicSharpen: "light",
};

/** The storage a browser gives this page, or null. */
export function browserStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** The saved key, or "". */
export function readApiKey(storage) {
  const value = readJson(storage, STORAGE_KEYS.apiKey, "");
  return typeof value === "string" ? value.trim() : "";
}

/** Save the key. A blank key is not stored. */
export function saveApiKey(storage, key) {
  const clean = typeof key === "string" ? key.trim() : "";
  if (clean) writeJson(storage, STORAGE_KEYS.apiKey, clean);
}

/** Throw the key away. */
export function forgetApiKey(storage) {
  removeKey(storage, STORAGE_KEYS.apiKey);
}

const positive = (value, fallback, max) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 && number <= max && typeof value !== "boolean" && value !== "" ? number : fallback;
};

/** Check every saved choice on its own; a bad one falls back, the rest survive. */
export function normalisePrefs(raw) {
  const value = raw && typeof raw === "object" ? raw : {};
  const pick = (field, allowed) => (allowed.includes(value[field]) ? value[field] : DEFAULT_PREFS[field]);
  const text = (field) => (typeof value[field] === "string" && value[field].trim() ? value[field].trim() : DEFAULT_PREFS[field]);
  return {
    model: text("model"),
    cutoutModel: text("cutoutModel"),
    preset: pick("preset", PRESETS.map((preset) => preset.id)),
    faithful: typeof value.faithful === "boolean" ? value.faithful : DEFAULT_PREFS.faithful,
    exportMode: pick("exportMode", EXPORT_MODES),
    paper: pick("paper", [...PAPER_SIZES.map((paper) => paper.id), "custom"]),
    customWidthCm: positive(value.customWidthCm, DEFAULT_PREFS.customWidthCm, 500),
    customHeightCm: positive(value.customHeightCm, DEFAULT_PREFS.customHeightCm, 500),
    dpi: positive(value.dpi, DEFAULT_PREFS.dpi, 2400),
    format: pick("format", FORMATS),
    priority: pick("priority", PRIORITIES.map((priority) => priority.id)),
    autoModel: typeof value.autoModel === "boolean" ? value.autoModel : DEFAULT_PREFS.autoModel,
    autoCutoutModel: typeof value.autoCutoutModel === "boolean" ? value.autoCutoutModel : DEFAULT_PREFS.autoCutoutModel,
    classicFactor: pick("classicFactor", CLASSIC_FACTORS),
    classicSharpen: pick("classicSharpen", Object.keys(SHARPEN_LEVELS)),
  };
}

export function readPrefs(storage) {
  return normalisePrefs(readJson(storage, STORAGE_KEYS.prefs, null));
}

export function savePrefs(storage, prefs) {
  writeJson(storage, STORAGE_KEYS.prefs, normalisePrefs(prefs));
}
