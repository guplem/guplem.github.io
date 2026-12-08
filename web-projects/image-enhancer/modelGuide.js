// Which model to use, and why: benchmark scores, prices and the recommendation.
//
// The scores are the Artificial Analysis image-editing leaderboard
// (BENCHMARK below): blind votes between two edits of the same photo, turned
// into Elo ratings. 100 points apart means the higher model wins about 64% of
// the votes. It measures editing in general, not upscaling or cut-outs alone,
// so it ranks models; it does not promise a result. Only models that OpenRouter
// carries are listed, matched by name. A model it has not measured gets no
// score, and the guide never guesses one.
//
// Update the table by reading the leaderboard again, and change `readOn`.
//
// Pure: no fetch, no DOM.

import { bestResolution, resolutionValue, supportsTransparency } from "./models.js";

export const BENCHMARK = {
  name: "Artificial Analysis Image Editing leaderboard",
  version: "AA-Image-Editing v2.1, overall",
  url: "https://artificialanalysis.ai/image/leaderboard/editing",
  readOn: "2026-12-08",
};

/**
 * Elo score, release month and the leaderboard's own price per image
 * (its "$ per 1k images" divided by 1,000), keyed by OpenRouter id.
 * Where the leaderboard lists several settings, the row is the one OpenRouter
 * runs by default or the best it allows (named in the comment).
 */
export const EDIT_SCORES = {
  "microsoft/mai-image-2.7": { elo: 1218, released: "2026-11", usdPerImage: 0.03482 },
  "openai/gpt-image-2.6-sunburst": { elo: 1211, released: "2026-11", usdPerImage: 0.21072 }, // (max)
  "openai/gpt-image-2.6-flare": { elo: 1207, released: "2026-11", usdPerImage: 0.21072 }, // (max)
  "openai/gpt-image-2.5-sunburst": { elo: 1205, released: "2026-09", usdPerImage: 0.21072 }, // (max)
  "openai/gpt-image-2.5-flare": { elo: 1188, released: "2026-09", usdPerImage: 0.21072 }, // (max)
  "microsoft/mai-image-2.7-flash": { elo: 1178, released: "2026-11", usdPerImage: 0.01024 },
  "black-forest-labs/flux-3-1-image": { elo: 1171, released: "2026-12", usdPerImage: 0.03 }, // (Quality)
  "bytedance-seed/seedream-5-5": { elo: 1157, released: "2026-11", usdPerImage: 0.028 },
  "microsoft/mai-image-2.6": { elo: 1152, released: "2026-08", usdPerImage: 0.03891 },
  "google/gemini-nano-banana-2.1": { elo: 1151, released: "2026-10", usdPerImage: 0.0336 },
  "microsoft/mai-image-2.6-flash": { elo: 1146, released: "2026-09", usdPerImage: 0.01946 },
  "openai/gpt-image-2": { elo: 1142, released: "2026-04", usdPerImage: 0.211 }, // (high)
  "bytedance-seed/seedream-5-0-pro": { elo: 1135, released: "2026-07", usdPerImage: 0.09 },
  "minimax/minimax-h3-image-highspeed": { elo: 1134, released: "2026-11", usdPerImage: 0.04525 },
  "minimax/minimax-h3-image": { elo: 1133, released: "2026-11", usdPerImage: 0.02654 },
  "meta/muse-image": { elo: 1132, released: "2026-07", usdPerImage: 0.01 },
  "google/gemini-3.1-flash-image": { elo: 1127, released: "2026-02", usdPerImage: 0.067 },
  "black-forest-labs/flux-3-image": { elo: 1121, released: "2026-10", usdPerImage: 0.048 },
  "x-ai/grok-imagine-image-2.0": { elo: 1116, released: "2026-08", usdPerImage: 0.06 },
  "google/gemini-3-pro-image": { elo: 1114, released: "2025-11", usdPerImage: 0.134 },
  "qwen/qwen-image-3-pro": { elo: 1093, released: "2026-07", usdPerImage: 0.04 },
  "tencent/hy-image-v3.5-preview": { elo: 1091, released: "2026-09", usdPerImage: 0.024 },
  "qwen/qwen-image-3": { elo: 1072, released: "2026-07", usdPerImage: 0.03 },
  "qwen/qwen-image-2.1-pro": { elo: 1069, released: "2026-10", usdPerImage: 0.03533 },
  "black-forest-labs/flux-3-image-klein": { elo: 1066, released: "2026-10", usdPerImage: 0.009 },
  "bytedance-seed/seedream-5-0-lite": { elo: 1062, released: "2026-02", usdPerImage: 0.035 },
  "qwen/qwen-image-2.1-turbo": { elo: 1060, released: "2026-10", usdPerImage: 0.016 },
  "google/gemini-3.1-flash-lite-image": { elo: 1053, released: "2026-06", usdPerImage: 0.0336 },
  "bytedance-seed/seedream-4.5": { elo: 1039, released: "2025-12", usdPerImage: 0.04 },
  "black-forest-labs/flux.2-pro": { elo: 1007, released: "2025-11", usdPerImage: 0.045 },
  "black-forest-labs/flux.2-max": { elo: 1001, released: "2025-12", usdPerImage: 0.14 },
  "black-forest-labs/flux.2-flex": { elo: 994, released: "2025-11", usdPerImage: 0.12 },
  "google/gemini-2.5-flash-image": { elo: 986, released: "2025-08", usdPerImage: 0.039 },
  "black-forest-labs/flux.2-klein-4b": { elo: 939, released: "2026-01", usdPerImage: 0.015 },
};

/**
 * Models the benchmark has not scored, tried by hand on a real photo and kept
 * for one task. A hand pick never gets an invented score: it shows as "tried by
 * hand", first for the best result and after the ranked models otherwise.
 * Add one only after a real run gave a result worth recommending.
 */
export const HAND_PICKS = [
  {
    id: "sourceful/riverflow-v2.6-pro",
    task: "cutout",
    reason: "Tried by hand: an excellent, clean cut-out",
    triedOn: "2026-12-08",
  },
];

export const PRIORITIES = [
  { id: "quality", label: "Best result" },
  { id: "balanced", label: "Best value" },
  { id: "cost", label: "Lowest cost" },
];

/** How many score points a model may trail the best one and still count as close. */
const CLOSE_TO_BEST = 75;
/** In "balanced", each doubling of the price costs this many score points. */
const POINTS_PER_DOUBLING = 50;
/** A small lift for models that reach 4K, when the task edits a photo. */
const FOUR_K_BONUS = 15;

/** The tasks the guide ranks for: an upscale needs 4K, a cut-out needs transparency. */
export const GUIDE_TASKS = ["upscale", "edit", "cutout"];

const reachesFourK = (model) => resolutionValue(bestResolution(model) ?? "") >= 4;

/** The benchmark row of a model, or null. A "-preview" id shares its model's row. */
export function editScore(modelId) {
  const id = String(modelId);
  return EDIT_SCORES[id] ?? EDIT_SCORES[id.replace(/-preview$/, "")] ?? null;
}

/**
 * The cost to show for one edit: OpenRouter's own price when it can be worked
 * out (see pricing.js), otherwise the price the benchmark measured.
 */
export function costFor(modelId, estimate) {
  if (estimate && estimate.usd !== null && estimate.usd !== undefined) {
    return { usd: estimate.usd, approximate: Boolean(estimate.approximate), source: "openrouter" };
  }
  const score = editScore(modelId);
  if (score && score.usdPerImage !== null) return { usd: score.usdPerImage, approximate: true, source: "benchmark" };
  return { usd: null, approximate: true, source: null };
}

const ordinal = (n) => (n === 1 ? "" : n === 2 ? "2nd " : n === 3 ? "3rd " : `${n}th `);

/**
 * Ranks the catalogue for a task ("upscale", "edit" or "cutout") and a priority.
 * An upscale keeps only models that list a 4K resolution: a model that answers
 * at 1K makes no print larger.
 * `costs` maps a model id to the result of costFor. Returns the best picks,
 * each with { model, elo, rank, cost, value, reason }, plus the task's hand picks
 * (HAND_PICKS) marked `handPicked`, with no score.
 */
export function recommend(catalogue, { task = "edit", priority = "balanced", costs = {}, limit = 4 } = {}) {
  const ids = new Set(catalogue.map((model) => model.id));
  const handPicks = HAND_PICKS.filter((pick) => pick.task === task && !editScore(pick.id))
    .map((pick) => ({ pick, model: catalogue.find((model) => model.id === pick.id) }))
    .filter((entry) => entry.model)
    .map(({ pick, model }) => ({
      model,
      elo: null,
      rank: null,
      cost: costs[model.id] ?? { usd: null, approximate: true, source: null },
      value: null,
      handPicked: true,
      reason: pick.reason,
    }));
  const eligible = catalogue.filter(
    (model) =>
      editScore(model.id) &&
      !(model.id.endsWith("-preview") && ids.has(model.id.replace(/-preview$/, ""))) &&
      (task !== "cutout" || supportsTransparency(model)) &&
      (task !== "upscale" || reachesFourK(model)),
  );
  if (eligible.length === 0) return handPicks.slice(0, limit);

  const byScore = [...eligible].sort((a, b) => editScore(b.id).elo - editScore(a.id).elo);
  const rankOf = new Map(byScore.map((model, index) => [model.id, index + 1]));
  const bestElo = editScore(byScore[0].id).elo;

  const rows = eligible.map((model) => {
    const elo = editScore(model.id).elo;
    const cost = costs[model.id] ?? { usd: null, approximate: true, source: null };
    const quality = elo + (task === "edit" && reachesFourK(model) ? FOUR_K_BONUS : 0);
    // The benchmark measured its price on a small image, so it says nothing about a 4K answer.
    const priced = cost.usd !== null && cost.usd > 0 && !(task === "upscale" && cost.source === "benchmark");
    let value;
    if (priority === "quality") value = quality;
    else if (!priced) value = null;
    else if (priority === "cost") value = elo >= bestElo - CLOSE_TO_BEST ? -cost.usd : null;
    else value = quality - POINTS_PER_DOUBLING * Math.log2(cost.usd / 0.04);
    return { model, elo, rank: rankOf.get(model.id), cost, value };
  });

  const ranked = rows.filter((row) => row.value !== null).sort((a, b) => b.value - a.value);
  const room = Math.max(0, limit - handPicks.length);
  const picks = ranked.slice(0, room);

  for (const row of picks) {
    if (priority === "quality") {
      row.reason = `${row.rank === 1 ? "Highest" : `${ordinal(row.rank)}highest`} editing score here`;
    } else if (priority === "cost") {
      row.reason = row === picks[0] ? "Cheapest model close to the best score" : "Close to the best score";
    } else {
      row.reason = row === picks[0] ? "Best score for its price" : "Good score for its price";
    }
  }
  // A hand pick leads the best result, and follows the ranking otherwise.
  return (priority === "quality" ? [...handPicks, ...picks] : [...picks, ...handPicks]).slice(0, limit);
}
