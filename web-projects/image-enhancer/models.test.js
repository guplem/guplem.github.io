import { describe, expect, test } from "bun:test";
import {
  CUTOUT_MODELS,
  DEFAULT_CUTOUT_MODEL,
  DEFAULT_MODEL,
  FALLBACK_CATALOGUE,
  RECOMMENDED_MODELS,
  bestQuality,
  bestResolution,
  nearestAspectRatio,
  readImageCatalogue,
  recommendedEntries,
  resolutionValue,
  supportsTransparency,
} from "./models.js";

// A trimmed copy of a real `GET /api/v1/images/models` row (2026-12-08).
const PRO = {
  id: "google/gemini-3-pro-image",
  name: "Google: Nano Banana Pro (Gemini 3 Pro Image)",
  description: "Google's most advanced image model.",
  supported_parameters: {
    resolution: { type: "enum", values: ["1K", "2K", "4K"] },
    aspect_ratio: { type: "enum", values: ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"] },
    n: { type: "range", min: 1, max: 1 },
    input_references: { type: "range", min: 0, max: 14 },
  },
};
const GPT = {
  id: "openai/gpt-image-2",
  name: "OpenAI: GPT Image 2",
  description: "OpenAI's image model.",
  supported_parameters: {
    aspect_ratio: { type: "enum", values: ["1:1", "3:2", "2:3", "auto"] },
    quality: { type: "enum", values: ["auto", "low", "medium", "high"] },
    input_references: { type: "range", min: 0, max: 16 },
  },
};
const TEXT_ONLY = {
  id: "recraft/recraft-v2",
  name: "Recraft V2",
  supported_parameters: { aspect_ratio: { type: "enum", values: ["1:1"] }, n: { type: "range", min: 1, max: 1 } },
};

describe("readImageCatalogue", () => {
  test("keeps only models that take an input image, and reads their options", () => {
    const catalogue = readImageCatalogue({ data: [PRO, TEXT_ONLY, GPT] });
    expect(catalogue.map((model) => model.id)).toEqual(["google/gemini-3-pro-image", "openai/gpt-image-2"]);
    const pro = catalogue[0];
    expect(pro.name).toBe("Google: Nano Banana Pro (Gemini 3 Pro Image)");
    expect(pro.resolutions).toEqual(["1K", "2K", "4K"]);
    expect(pro.aspectRatios).toContain("16:9");
    expect(pro.qualities).toEqual([]);
    expect(catalogue[1].qualities).toEqual(["auto", "low", "medium", "high"]);
    expect(catalogue[1].resolutions).toEqual([]);
  });

  test("sorts by name and skips batch variants", () => {
    const batch = { ...PRO, id: "google/gemini-3-pro-image:batch", name: "AAA batch" };
    const catalogue = readImageCatalogue({ data: [PRO, GPT, batch] });
    expect(catalogue.map((model) => model.id)).toEqual(["google/gemini-3-pro-image", "openai/gpt-image-2"]);
  });

  test("a broken payload gives the fallback list, never an empty one", () => {
    expect(readImageCatalogue(null)).toEqual(FALLBACK_CATALOGUE);
    expect(readImageCatalogue({ data: "nope" })).toEqual(FALLBACK_CATALOGUE);
    expect(readImageCatalogue({ data: [TEXT_ONLY] })).toEqual(FALLBACK_CATALOGUE);
  });
});

describe("the recommended models", () => {
  test("the default is the first recommendation", () => {
    expect(RECOMMENDED_MODELS[0].id).toBe(DEFAULT_MODEL);
  });

  test("every recommendation says why in a few words, and is in the fallback list", () => {
    for (const pick of RECOMMENDED_MODELS) {
      expect(pick.why.length).toBeGreaterThan(5);
      expect(pick.why.length).toBeLessThan(60);
      expect(FALLBACK_CATALOGUE.some((model) => model.id === pick.id)).toBe(true);
    }
  });

  test("recommendedEntries keeps the order and drops a model the catalogue no longer has", () => {
    const entries = recommendedEntries([GPT, PRO].map((row) => readImageCatalogue({ data: [row] })[0]));
    expect(entries.map((entry) => entry.model.id)).toEqual(
      RECOMMENDED_MODELS.map((pick) => pick.id).filter((id) => id === PRO.id || id === GPT.id),
    );
    expect(entries[0].why.length).toBeGreaterThan(0);
  });
});

describe("bestResolution", () => {
  test("reads tier names as numbers", () => {
    expect(resolutionValue("4K")).toBe(4);
    expect(resolutionValue("1.5K")).toBe(1.5);
    expect(resolutionValue("512")).toBe(0.5);
    expect(resolutionValue("nonsense")).toBe(0);
  });

  test("picks the largest tier the model offers", () => {
    expect(bestResolution({ resolutions: ["1K", "4K", "2K"] })).toBe("4K");
    expect(bestResolution({ resolutions: ["1K", "1.5K", "2.5K"] })).toBe("2.5K");
  });

  test("a model with no tiers gets none", () => {
    expect(bestResolution({ resolutions: [] })).toBeNull();
  });
});

describe("bestQuality", () => {
  test("asks for high when the model has it", () => {
    expect(bestQuality({ qualities: ["auto", "low", "high"] })).toBe("high");
  });
  test("asks for nothing otherwise", () => {
    expect(bestQuality({ qualities: [] })).toBeNull();
    expect(bestQuality({ qualities: ["low"] })).toBeNull();
  });
});

describe("nearestAspectRatio", () => {
  const pro = { aspectRatios: PRO.supported_parameters.aspect_ratio.values };

  test("an exact match is used", () => {
    expect(nearestAspectRatio(pro, 3000, 2000)).toBe("3:2");
    expect(nearestAspectRatio(pro, 4032, 3024)).toBe("4:3");
    expect(nearestAspectRatio(pro, 1080, 1920)).toBe("9:16");
  });

  test("a close shape takes the nearest ratio", () => {
    // 1.52 is within a few percent of 3:2.
    expect(nearestAspectRatio(pro, 1520, 1000)).toBe("3:2");
  });

  test("an odd shape takes auto when the model offers it, so nothing is cropped", () => {
    const withAuto = { aspectRatios: ["1:1", "16:9", "auto"] };
    expect(nearestAspectRatio(withAuto, 1170, 2532)).toBe("auto");
  });

  test("an odd shape without auto still takes the nearest ratio", () => {
    expect(nearestAspectRatio(pro, 1170, 2532)).toBe("9:16");
  });

  test("a model with no ratios gets none", () => {
    expect(nearestAspectRatio({ aspectRatios: [] }, 100, 100)).toBeNull();
  });
});

describe("transparency", () => {
  const RIVERFLOW = {
    id: "sourceful/riverflow-v2.6-pro",
    name: "Sourceful: Riverflow V2.6 Pro",
    supported_parameters: {
      resolution: { type: "enum", values: ["1K", "2K", "4K"] },
      output_format: { type: "enum", values: ["png", "jpeg", "webp"] },
      background: { type: "enum", values: ["auto", "transparent", "opaque"] },
      input_references: { type: "range", min: 0, max: 10 },
    },
  };

  test("the catalogue reads the background and format options", () => {
    const [model] = readImageCatalogue({ data: [RIVERFLOW] });
    expect(model.backgrounds).toEqual(["auto", "transparent", "opaque"]);
    expect(model.outputFormats).toEqual(["png", "jpeg", "webp"]);
    expect(supportsTransparency(model)).toBe(true);
  });

  test("a model without the option cannot cut out", () => {
    const [model] = readImageCatalogue({ data: [PRO] });
    expect(model.backgrounds).toEqual([]);
    expect(supportsTransparency(model)).toBe(false);
  });

  test("every cut-out recommendation is in the fallback list and can cut out", () => {
    expect(CUTOUT_MODELS[0].id).toBe(DEFAULT_CUTOUT_MODEL);
    for (const pick of CUTOUT_MODELS) {
      const model = FALLBACK_CATALOGUE.find((item) => item.id === pick.id);
      expect(model).toBeDefined();
      expect(supportsTransparency(model)).toBe(true);
    }
  });

  test("the photo recommendations are models that cannot cut out, so the lists stay apart", () => {
    const cutoutIds = new Set(CUTOUT_MODELS.map((pick) => pick.id));
    for (const pick of RECOMMENDED_MODELS) expect(cutoutIds.has(pick.id)).toBe(false);
  });

  test("recommendedEntries gives the list for the task", () => {
    const entries = recommendedEntries(FALLBACK_CATALOGUE, "cutout");
    expect(entries.map((entry) => entry.model.id)).toEqual(CUTOUT_MODELS.map((pick) => pick.id));
  });
});
