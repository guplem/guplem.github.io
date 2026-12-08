// What one edit costs, estimated before it runs.
//
// OpenRouter lists each model's prices at
// `GET /api/v1/images/models/{id}/endpoints` (no key needed). A price row has a
// `billable` (output_image, input_image, input_text, ...), a `unit` (image,
// token, megapixel, request) and sometimes a `variant` that names a resolution
// ("2k"), a quality and a resolution ("high_4k"), or "high_resolution".
//
// A price per image is exact. A price per token needs the tokens one image
// takes: Google publishes them for its models (OUTPUT_TOKENS, read from
// ai.google.dev on 2026-12-08); other token-priced models get no estimate here,
// and the model guide falls back to a measured price. A price per megapixel
// depends on the output size. Both are marked approximate.
//
// Pure: the fetch lives in `openRouterClient.js`.

/** Output tokens per image, by resolution, from Google's pricing page (2026-12-08). */
const OUTPUT_TOKENS = {
  "google/gemini-3-pro-image": { "1k": 1120, "2k": 1120, "4k": 2000 },
  "google/gemini-3.1-flash-image": { "512": 747, "1k": 1120, "2k": 1680, "4k": 2520 },
  "google/gemini-nano-banana-3": { "1k": 1120, "2k": 1680, "4k": 3780 },
  "google/gemini-nano-banana-2.1": { "1k": 1120, "2k": 1680, "4k": 3780 },
  "google/gemini-3.1-flash-lite-image": { "1k": 1120 },
  "google/gemini-2.5-flash-image": { "1k": 1290 },
};

/** Tokens one input photo takes on a token-priced model: a rough figure. */
const INPUT_IMAGE_TOKENS = 1120;
/** Tokens the written instruction takes: a rough figure. */
const INPUT_TEXT_TOKENS = 300;

/** Variants that are extras the page never asks for. */
const IGNORED_VARIANTS = new Set(["high_thinking_surcharge", "style_references", "moodboards"]);
const QUALITY_RANK = { low: 1, medium: 2, high: 3 };

const tierKey = (resolution) => String(resolution ?? "").trim().toLowerCase();
const tierSize = (key) => {
  const match = /^(\d+(?:\.\d+)?)(k?)$/.exec(key);
  if (!match) return 0;
  return match[2] ? Number(match[1]) * 1024 : Number(match[1]);
};

/** The output tokens one image takes on a token-priced model, or null when unknown. */
export function outputTokens(modelId, resolution) {
  const table = OUTPUT_TOKENS[String(modelId).replace(/-preview$/, "")];
  if (!table) return null;
  const key = tierKey(resolution);
  if (table[key]) return table[key];
  // No resolution sent: the model's smallest listed tier is its default.
  if (!key) return Object.values(table)[0];
  return null;
}

/** Splits "high_4k" into { quality: "high", tier: "4k" }. */
function readVariant(variant) {
  if (!variant) return { quality: null, tier: null };
  const match = /^(low|medium|high)_(.+)$/.exec(variant);
  if (match && match[2] !== "resolution") return { quality: match[1], tier: match[2] };
  return { quality: null, tier: variant };
}

/** The one row of a billable that matches the resolution and quality. */
function pickRow(rows, resolution, quality) {
  if (rows.length === 0) return null;
  const key = tierKey(resolution);
  const parsed = rows.map((row) => ({ row, ...readVariant(row.variant) }));
  const atTier = parsed.filter((item) => item.tier === key);
  if (atTier.length > 0) {
    const exact = atTier.find((item) => item.quality === (quality ?? null));
    if (exact) return exact.row;
    return atTier.reduce((best, item) => ((QUALITY_RANK[item.quality] ?? 0) > (QUALITY_RANK[best.quality] ?? 0) ? item : best)).row;
  }
  const high = parsed.find((item) => item.tier === "high_resolution");
  if (high && tierSize(key) >= 2048) return high.row;
  const base = parsed.find((item) => item.tier === null);
  if (base) return base.row;
  // Resolution-priced but no tier asked for: the smallest tier is the default.
  const sized = parsed.filter((item) => tierSize(item.tier ?? "") > 0);
  if (sized.length > 0) {
    const smallest = Math.min(...sized.map((item) => tierSize(item.tier)));
    const atSmallest = sized.filter((item) => tierSize(item.tier) === smallest);
    return atSmallest.reduce((best, item) => ((QUALITY_RANK[item.quality] ?? 0) > (QUALITY_RANK[best.quality] ?? 0) ? item : best)).row;
  }
  return parsed[0].row;
}

/** Megapixels for a resolution tier: "2K" is about 2048 × 2048. */
const tierMegapixels = (resolution) => {
  const size = tierSize(tierKey(resolution));
  return size > 0 ? (size * size) / 1_000_000 : 1;
};

/**
 * Estimates one edit: one photo in, one image out.
 * Returns { usd, approximate }; usd is null when the price cannot be worked out.
 */
export function estimateCost(modelId, rows, { resolution = null, quality = null, outputMegapixels = null, inputMegapixels = 1 } = {}) {
  const usable = (rows ?? []).filter((row) => !IGNORED_VARIANTS.has(row.variant) && row.unit !== "request");
  const output = pickRow(usable.filter((row) => row.billable === "output_image"), resolution, quality);
  if (!output) return { usd: null, approximate: true };

  let usd = 0;
  let approximate = false;
  if (output.unit === "image") {
    usd += output.cost_usd;
  } else if (output.unit === "megapixel") {
    usd += output.cost_usd * (outputMegapixels ?? tierMegapixels(resolution));
    approximate = true;
  } else if (output.unit === "token") {
    const tokens = outputTokens(modelId, resolution);
    if (tokens === null) return { usd: null, approximate: true };
    usd += output.cost_usd * tokens;
    approximate = true;
  } else {
    return { usd: null, approximate: true };
  }

  const input = pickRow(usable.filter((row) => row.billable === "input_image"), resolution, null);
  if (input) {
    if (input.unit === "image") usd += input.cost_usd;
    else if (input.unit === "megapixel") usd += input.cost_usd * inputMegapixels;
    else if (input.unit === "token") usd += input.cost_usd * INPUT_IMAGE_TOKENS;
    if (input.unit !== "image") approximate = true;
  }
  const text = usable.find((row) => row.billable === "input_text" && row.unit === "token");
  if (text) {
    usd += text.cost_usd * INPUT_TEXT_TOKENS;
    approximate = true;
  }
  return { usd: Math.round(usd * 1e6) / 1e6, approximate };
}

/** The price rows of a model's first endpoint, or [] when the payload is broken. */
export function readEndpointPricing(payload) {
  const body = payload?.data ?? payload;
  const endpoint = Array.isArray(body?.endpoints) ? body.endpoints[0] : null;
  const rows = Array.isArray(endpoint?.pricing) ? endpoint.pricing : [];
  return rows.filter(
    (row) => typeof row?.billable === "string" && typeof row?.unit === "string" && Number.isFinite(row?.cost_usd),
  );
}
