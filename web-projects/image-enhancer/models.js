// Which image models the page offers, and which options each one takes.
//
// The list comes live from OpenRouter's image catalogue,
// `GET /api/v1/images/models`, which needs no key. A row says which options a
// model takes in `supported_parameters`: `resolution` and `aspect_ratio` are
// enums, `input_references` is a range. This page edits a photo, so it keeps
// only the models that take at least one input image.
//
// The recommendations are two short hand-picked lists, checked against the live
// catalogue on 2026-12-08: one for photo work, and one for removing a
// background, made of models whose `background` option lists "transparent". A recommended model that OpenRouter drops simply
// disappears from the list; the reader can still pick any model by name.
//
// Pure: the fetch lives in `openRouterClient.js`.

/** Hand-picked models for photo enhancement, best first. The first one is the default. */
export const RECOMMENDED_MODELS = [
  { id: "google/gemini-3-pro-image", why: "Best detail and fidelity, up to 4K" },
  { id: "google/gemini-nano-banana-3", why: "Google's newest, up to 4K" },
  { id: "black-forest-labs/flux-3-1-image", why: "Faithful photo edits, up to 4K" },
  { id: "google/gemini-3.1-flash-image", why: "Fast and low cost" },
  { id: "openai/gpt-image-2", why: "Follows written instructions closely" },
];

export const DEFAULT_MODEL = RECOMMENDED_MODELS[0].id;

/**
 * Hand-picked models for removing a background, best first. Each one lists
 * "transparent" in its `background` option, so it returns real transparency.
 */
export const CUTOUT_MODELS = [
  { id: "sourceful/riverflow-v2.6-pro", why: "Clean edges, up to 4K" },
  { id: "bytedance-seed/seedream-5-5", why: "Low cost, up to 2K" },
  { id: "openai/gpt-image-2.6-sunburst", why: "Keeps fine detail consistent" },
];

export const DEFAULT_CUTOUT_MODEL = CUTOUT_MODELS[0].id;

/** Used when the catalogue cannot be read, so the page still works. */
export const FALLBACK_CATALOGUE = [
  { id: "google/gemini-3-pro-image", name: "Google: Nano Banana Pro (Gemini 3 Pro Image)", description: "", resolutions: ["1K", "2K", "4K"], aspectRatios: ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"], qualities: [], backgrounds: [], outputFormats: [] },
  { id: "google/gemini-nano-banana-3", name: "Google: Nano Banana 3", description: "", resolutions: ["1K", "2K", "4K"], aspectRatios: ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"], qualities: [], backgrounds: [], outputFormats: [] },
  { id: "black-forest-labs/flux-3-1-image", name: "Black Forest Labs: FLUX 3.1 Image", description: "", resolutions: ["1K", "1.5K", "2K", "2.5K", "3.5K", "4K"], aspectRatios: ["21:9", "2:1", "16:9", "3:2", "4:3", "5:4", "1:1", "4:5", "3:4", "2:3", "9:16", "1:2", "9:21", "auto"], qualities: ["low", "high"], backgrounds: [], outputFormats: ["jpeg", "png"] },
  { id: "google/gemini-3.1-flash-image", name: "Google: Nano Banana 2 (Gemini 3.1 Flash Image)", description: "", resolutions: ["1K", "2K", "4K"], aspectRatios: ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"], qualities: [], backgrounds: [], outputFormats: [] },
  { id: "openai/gpt-image-2", name: "OpenAI: GPT Image 2", description: "", resolutions: [], aspectRatios: ["1:1", "3:2", "2:3", "4:3", "3:4", "16:9", "9:16", "auto"], qualities: ["auto", "low", "medium", "high"], backgrounds: ["auto", "opaque"], outputFormats: ["png", "jpeg", "webp"] },
  { id: "sourceful/riverflow-v2.6-pro", name: "Sourceful: Riverflow V2.6 Pro", description: "", resolutions: ["1K", "2K", "4K"], aspectRatios: ["1:1", "4:3", "3:4", "3:2", "2:3", "5:4", "4:5", "16:9", "9:16", "21:9", "auto"], qualities: [], backgrounds: ["auto", "transparent", "opaque"], outputFormats: ["png", "jpeg", "webp"] },
  { id: "bytedance-seed/seedream-5-5", name: "ByteDance Seed: Seedream 5.5", description: "", resolutions: ["1K", "1.5K", "2K"], aspectRatios: ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9", "auto"], qualities: [], backgrounds: ["auto", "transparent", "opaque"], outputFormats: ["png", "jpeg"] },
  { id: "openai/gpt-image-2.6-sunburst", name: "OpenAI: GPT Image 2.6 Sunburst", description: "", resolutions: [], aspectRatios: ["1:1", "3:2", "2:3", "auto"], qualities: ["auto", "low", "medium", "high", "xhigh", "max"], backgrounds: ["auto", "transparent", "opaque"], outputFormats: ["png", "jpeg", "webp", "gif"] },
];

const enumValues = (parameter) =>
  parameter && Array.isArray(parameter.values) ? parameter.values.filter((value) => typeof value === "string") : [];

/** Read the catalogue payload into the models this page can use. */
export function readImageCatalogue(payload) {
  const rows = Array.isArray(payload?.data) ? payload.data : null;
  if (!rows) return FALLBACK_CATALOGUE;
  const models = [];
  for (const row of rows) {
    if (typeof row?.id !== "string" || row.id.includes(":batch")) continue;
    const parameters = row.supported_parameters ?? {};
    const references = parameters.input_references;
    if (!(references && Number(references.max) >= 1)) continue;
    models.push({
      id: row.id,
      name: typeof row.name === "string" && row.name ? row.name : row.id,
      description: typeof row.description === "string" ? row.description : "",
      resolutions: enumValues(parameters.resolution),
      aspectRatios: enumValues(parameters.aspect_ratio),
      qualities: enumValues(parameters.quality),
      backgrounds: enumValues(parameters.background),
      outputFormats: enumValues(parameters.output_format),
    });
  }
  if (models.length === 0) return FALLBACK_CATALOGUE;
  return models.sort((a, b) => a.name.localeCompare(b.name, "en"));
}

/** Whether a model can return a transparent background. */
export function supportsTransparency(model) {
  return (model?.backgrounds ?? []).includes("transparent");
}

/**
 * The recommendations that the catalogue still has, in order, each with its model.
 * The remove-background task ("cutout") has its own list.
 */
export function recommendedEntries(catalogue, presetId = "") {
  const entries = [];
  for (const pick of presetId === "cutout" ? CUTOUT_MODELS : RECOMMENDED_MODELS) {
    const model = catalogue.find((candidate) => candidate.id === pick.id);
    if (model) entries.push({ model, why: pick.why });
  }
  return entries;
}

/** "4K" -> 4, "1.5K" -> 1.5, "512" -> 0.5 (thousands of pixels). Unknown -> 0. */
export function resolutionValue(tier) {
  const match = /^(\d+(?:\.\d+)?)(K?)$/i.exec(String(tier).trim());
  if (!match) return 0;
  const number = Number(match[1]);
  return match[2] ? number : number / 1024;
}

/** The largest resolution tier a model offers, or null when it takes none. */
export function bestResolution(model) {
  const tiers = model?.resolutions ?? [];
  if (tiers.length === 0) return null;
  return tiers.reduce((best, tier) => (resolutionValue(tier) > resolutionValue(best) ? tier : best));
}

/** "high" when the model offers it, otherwise nothing (the model's own default). */
export function bestQuality(model) {
  return (model?.qualities ?? []).includes("high") ? "high" : null;
}

const ratioOf = (text) => {
  const match = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(text);
  return match ? Number(match[1]) / Number(match[2]) : null;
};

/** How far apart two shapes are, as a relative difference. */
const shapeDistance = (a, b) => Math.abs(Math.log(a / b));

/**
 * The aspect ratio to ask for, so the answer keeps the photo's shape.
 * The nearest ratio wins when it is within 4%; a shape further from every
 * ratio takes "auto" when the model offers it, so the model does not crop or pad.
 */
export function nearestAspectRatio(model, width, height) {
  const ratios = model?.aspectRatios ?? [];
  if (ratios.length === 0 || !(width > 0) || !(height > 0)) return null;
  const target = width / height;
  let best = null;
  let bestDistance = Infinity;
  for (const text of ratios) {
    const ratio = ratioOf(text);
    if (ratio === null) continue;
    const distance = shapeDistance(ratio, target);
    if (distance < bestDistance) {
      best = text;
      bestDistance = distance;
    }
  }
  if (bestDistance > Math.log(1.04) && ratios.includes("auto")) return "auto";
  return best ?? (ratios.includes("auto") ? "auto" : null);
}
