import { describe, expect, test } from "bun:test";
import { DEFAULT_PREFS, forgetApiKey, normalisePrefs, readApiKey, readPrefs, saveApiKey, savePrefs } from "./settings.js";
import { DEFAULT_CUTOUT_MODEL, DEFAULT_MODEL } from "./models.js";

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    map,
  };
}

describe("the key", () => {
  test("is saved trimmed and read back", () => {
    const storage = memoryStorage();
    saveApiKey(storage, "  sk-or-123  ");
    expect(readApiKey(storage)).toBe("sk-or-123");
  });
  test("a blank key is not stored", () => {
    const storage = memoryStorage();
    saveApiKey(storage, "   ");
    expect(storage.map.size).toBe(0);
  });
  test("forget removes it", () => {
    const storage = memoryStorage();
    saveApiKey(storage, "sk-or-123");
    forgetApiKey(storage);
    expect(readApiKey(storage)).toBe("");
  });
  test("a browser that refuses storage reads as no key", () => {
    const broken = { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("no"); }, removeItem: () => {} };
    expect(() => saveApiKey(broken, "sk")).not.toThrow();
    expect(readApiKey(broken)).toBe("");
    expect(readApiKey(null)).toBe("");
  });
});

describe("the preferences", () => {
  test("default to the recommended model and a 300 DPI A4 print", () => {
    expect(DEFAULT_PREFS.model).toBe(DEFAULT_MODEL);
    expect(DEFAULT_PREFS.dpi).toBe(300);
    expect(DEFAULT_PREFS.paper).toBe("a4");
    expect(DEFAULT_PREFS.preset).toBe("enhance");
  });

  test("round-trip through storage", () => {
    const storage = memoryStorage();
    savePrefs(storage, { ...DEFAULT_PREFS, dpi: 600, format: "png" });
    expect(readPrefs(storage).dpi).toBe(600);
    expect(readPrefs(storage).format).toBe("png");
  });

  test("bad values fall back one by one, good ones survive", () => {
    const prefs = normalisePrefs({ dpi: -4, format: "gif", exportMode: "fill", preset: "lighting", customWidthCm: "x", model: "" });
    expect(prefs.dpi).toBe(DEFAULT_PREFS.dpi);
    expect(prefs.format).toBe(DEFAULT_PREFS.format);
    expect(prefs.exportMode).toBe("fill");
    expect(prefs.preset).toBe("lighting");
    expect(prefs.customWidthCm).toBe(DEFAULT_PREFS.customWidthCm);
    expect(prefs.model).toBe(DEFAULT_MODEL);
  });

  test("nothing stored reads as the defaults", () => {
    expect(readPrefs(memoryStorage())).toEqual(DEFAULT_PREFS);
  });
});

describe("the cut-out model is a choice of its own", () => {
  test("defaults to the recommended cut-out model", () => {
    expect(DEFAULT_PREFS.cutoutModel).toBe(DEFAULT_CUTOUT_MODEL);
  });
  test("survives a round trip, and a blank one falls back", () => {
    expect(normalisePrefs({ cutoutModel: "a/b" }).cutoutModel).toBe("a/b");
    expect(normalisePrefs({ cutoutModel: " " }).cutoutModel).toBe(DEFAULT_CUTOUT_MODEL);
  });
});

describe("the model guide and the classic upscale choices", () => {
  test("default to the best-value pick, followed until the reader picks a model", () => {
    expect(DEFAULT_PREFS.priority).toBe("balanced");
    expect(DEFAULT_PREFS.autoModel).toBe(true);
    expect(DEFAULT_PREFS.autoCutoutModel).toBe(true);
  });

  test("the cut-out follows the guide on its own: picking a photo model leaves it alone", () => {
    const prefs = normalisePrefs({ autoModel: false });
    expect(prefs.autoModel).toBe(false);
    expect(prefs.autoCutoutModel).toBe(true);
    expect(normalisePrefs({ autoCutoutModel: false }).autoCutoutModel).toBe(false);
  });

  test("default to a 2x upscale with light sharpening", () => {
    expect(DEFAULT_PREFS.classicFactor).toBe(2);
    expect(DEFAULT_PREFS.classicSharpen).toBe("light");
  });

  test("keep good values and drop bad ones", () => {
    const good = normalisePrefs({ priority: "cost", autoModel: false, classicFactor: 4, classicSharpen: "off" });
    expect([good.priority, good.autoModel, good.classicFactor, good.classicSharpen]).toEqual(["cost", false, 4, "off"]);
    const bad = normalisePrefs({ priority: "free", autoModel: "no", classicFactor: 7, classicSharpen: "max" });
    expect([bad.priority, bad.autoModel, bad.classicFactor, bad.classicSharpen]).toEqual(["balanced", true, 2, "light"]);
  });
});
