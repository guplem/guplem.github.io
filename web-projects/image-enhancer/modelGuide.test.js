import { describe, expect, test } from "bun:test";
import { BENCHMARK, EDIT_SCORES, HAND_PICKS, PRIORITIES, costFor, editScore, recommend } from "./modelGuide.js";

const model = (id, extra = {}) => ({ id, name: id, resolutions: [], backgrounds: [], ...extra });

describe("the benchmark table", () => {
  test("names its source, its version and the day it was read", () => {
    expect(BENCHMARK.url).toStartWith("https://artificialanalysis.ai/");
    expect(BENCHMARK.readOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(BENCHMARK.version).toBeTruthy();
  });

  test("every row is an OpenRouter id with a plausible score, a release month and a price", () => {
    for (const [id, row] of Object.entries(EDIT_SCORES)) {
      expect(id).toMatch(/^[a-z0-9-]+\/[a-z0-9.-]+$/);
      expect(row.elo).toBeGreaterThan(500);
      expect(row.elo).toBeLessThan(1600);
      expect(row.released).toMatch(/^\d{4}-\d{2}$/);
      expect(row.usdPerImage === null || row.usdPerImage >= 0).toBe(true);
    }
  });

  test("a preview id shares its model's score; an unmeasured model has none", () => {
    expect(editScore("google/gemini-3-pro-image-preview")).toEqual(editScore("google/gemini-3-pro-image"));
    expect(editScore("someone/unknown-model")).toBe(null);
  });
});

describe("costFor", () => {
  test("prefers OpenRouter's own price", () => {
    expect(costFor("google/gemini-3-pro-image", { usd: 0.25, approximate: true })).toEqual({ usd: 0.25, approximate: true, source: "openrouter" });
  });
  test("falls back to the benchmark's measured price when OpenRouter's cannot be worked out", () => {
    const cost = costFor("openai/gpt-image-2", { usd: null, approximate: true });
    expect(cost.source).toBe("benchmark");
    expect(cost.usd).toBeCloseTo(EDIT_SCORES["openai/gpt-image-2"].usdPerImage, 6);
  });
  test("an unknown price stays unknown", () => {
    expect(costFor("someone/unknown-model", null)).toEqual({ usd: null, approximate: true, source: null });
  });
});

describe("recommend", () => {
  // Three measured models and one the benchmark has not measured.
  const top = model("openai/gpt-image-2.6-sunburst", { backgrounds: ["transparent"] }); // 1211, dear
  const cheapGood = model("microsoft/mai-image-2.7-flash", { backgrounds: ["transparent"] }); // 1178, cheap
  const midRes = model("black-forest-labs/flux-3-1-image", { resolutions: ["1K", "4K"] }); // 1171
  const unmeasured = model("sourceful/riverflow-v2.6-pro", { backgrounds: ["transparent"], resolutions: ["4K"] });
  const catalogue = [unmeasured, midRes, cheapGood, top];
  const costs = {
    "openai/gpt-image-2.6-sunburst": { usd: 0.21, approximate: true, source: "benchmark" },
    "microsoft/mai-image-2.7-flash": { usd: 0.01, approximate: true, source: "benchmark" },
    "black-forest-labs/flux-3-1-image": { usd: 0.14, approximate: false, source: "openrouter" },
    "sourceful/riverflow-v2.6-pro": { usd: 0.17, approximate: false, source: "openrouter" },
  };

  test("offers three priorities", () => {
    expect(PRIORITIES.map((priority) => priority.id)).toEqual(["quality", "balanced", "cost"]);
  });

  test("best quality puts the highest score first", () => {
    const picks = recommend(catalogue, { task: "edit", priority: "quality", costs });
    expect(picks[0].model.id).toBe("openai/gpt-image-2.6-sunburst");
    expect(picks.map((pick) => pick.model.id)).not.toContain("sourceful/riverflow-v2.6-pro");
  });

  test("lowest cost takes the cheapest model close to the best score, then goes up in price", () => {
    const picks = recommend(catalogue, { task: "edit", priority: "cost", costs });
    expect(picks.map((pick) => pick.model.id)).toEqual(["microsoft/mai-image-2.7-flash", "black-forest-labs/flux-3-1-image", "openai/gpt-image-2.6-sunburst"]);
  });

  test("balanced trades a small score loss for a large saving", () => {
    const picks = recommend(catalogue, { task: "edit", priority: "balanced", costs });
    expect(picks[0].model.id).toBe("microsoft/mai-image-2.7-flash");
  });

  test("balanced does not take a much worse model to save a little", () => {
    const dearTop = { ...costs, "microsoft/mai-image-2.7-flash": { usd: 0.2, approximate: false, source: "openrouter" } };
    const ids = recommend(catalogue, { task: "edit", priority: "balanced", costs: dearTop }).map((pick) => pick.model.id);
    expect(ids.indexOf("openai/gpt-image-2.6-sunburst")).toBeLessThan(ids.indexOf("microsoft/mai-image-2.7-flash"));
  });

  test("the upscale task only offers models that reach 4K, because a smaller answer is no upscale", () => {
    const picks = recommend(catalogue, { task: "upscale", priority: "quality", costs });
    expect(picks.map((pick) => pick.model.id)).toEqual(["black-forest-labs/flux-3-1-image"]);
  });

  test("an upscale ranks by price only with OpenRouter's own price, because the benchmark's is for a small image", () => {
    const fourK = model("minimax/minimax-h3-image", { resolutions: ["1K", "4K"] });
    const benchmarkOnly = { ...costs, "minimax/minimax-h3-image": { usd: 0.027, approximate: true, source: "benchmark" } };
    const ids = recommend([...catalogue, fourK], { task: "upscale", priority: "cost", costs: benchmarkOnly }).map((pick) => pick.model.id);
    expect(ids).toEqual(["black-forest-labs/flux-3-1-image"]);
  });

  test("a preview id is not listed beside the finished model", () => {
    const pair = [model("google/gemini-3-pro-image"), model("google/gemini-3-pro-image-preview")];
    expect(recommend(pair, { task: "edit", priority: "quality" }).map((pick) => pick.model.id)).toEqual(["google/gemini-3-pro-image"]);
  });

  test("the cut-out task only offers models that return transparency (and its hand pick)", () => {
    const picks = recommend(catalogue, { task: "cutout", priority: "quality", costs });
    expect(picks.map((pick) => pick.model.id)).toEqual([
      "sourceful/riverflow-v2.6-pro",
      "openai/gpt-image-2.6-sunburst",
      "microsoft/mai-image-2.7-flash",
    ]);
  });

  test("a model with no known price is left out of the cost priorities, not the quality one", () => {
    const noPrice = { ...costs, "openai/gpt-image-2.6-sunburst": { usd: null, approximate: true, source: null } };
    expect(recommend(catalogue, { task: "edit", priority: "quality", costs: noPrice })[0].model.id).toBe("openai/gpt-image-2.6-sunburst");
    expect(recommend(catalogue, { task: "edit", priority: "balanced", costs: noPrice }).map((pick) => pick.model.id)).not.toContain(
      "openai/gpt-image-2.6-sunburst",
    );
  });

  test("each pick carries its score, its rank among the measured models, its cost and a reason", () => {
    const [first] = recommend(catalogue, { task: "edit", priority: "quality", costs });
    expect(first.elo).toBe(EDIT_SCORES["openai/gpt-image-2.6-sunburst"].elo);
    expect(first.rank).toBe(1);
    expect(first.cost.usd).toBe(0.21);
    expect(first.reason).toBeString();
    expect(first.reason.length).toBeGreaterThan(5);
  });

  test("gives at most the number asked for", () => {
    expect(recommend(catalogue, { task: "edit", priority: "quality", costs, limit: 2 })).toHaveLength(2);
  });

  test("an empty catalogue gives no picks", () => {
    expect(recommend([], { task: "edit", priority: "quality", costs })).toEqual([]);
  });
});

describe("hand-picked models", () => {
  const scored = model("microsoft/mai-image-2.7", { backgrounds: ["transparent"] });
  const riverflow = model("sourceful/riverflow-v2.6-pro", { backgrounds: ["transparent"], resolutions: ["4K"] });
  const catalogue = [scored, riverflow];
  const costs = {
    "microsoft/mai-image-2.7": { usd: 0.035, approximate: true, source: "benchmark" },
    "sourceful/riverflow-v2.6-pro": { usd: 0.17, approximate: false, source: "openrouter" },
  };

  test("each one names its task, a reason and the day it was tried, and has no benchmark score", () => {
    for (const pick of HAND_PICKS) {
      expect(["upscale", "edit", "cutout"]).toContain(pick.task);
      expect(pick.reason.length).toBeGreaterThan(10);
      expect(pick.triedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  test("Riverflow V2.6 Pro is a cut-out pick, because its cut-outs were excellent when tried", () => {
    expect(HAND_PICKS.some((pick) => pick.id === "sourceful/riverflow-v2.6-pro" && pick.task === "cutout")).toBe(true);
  });

  test("for the best result, a hand pick comes first, and says it was tried by hand", () => {
    const picks = recommend(catalogue, { task: "cutout", priority: "quality", costs });
    expect(picks.map((pick) => pick.model.id)).toEqual(["sourceful/riverflow-v2.6-pro", "microsoft/mai-image-2.7"]);
    expect(picks[0].handPicked).toBe(true);
    expect(picks[0].elo).toBe(null);
    expect(picks[0].reason).toMatch(/tried by hand/i);
  });

  test("for value or cost, a hand pick still shows, after the ranked models", () => {
    for (const priority of ["balanced", "cost"]) {
      const ids = recommend(catalogue, { task: "cutout", priority, costs }).map((pick) => pick.model.id);
      expect(ids).toEqual(["microsoft/mai-image-2.7", "sourceful/riverflow-v2.6-pro"]);
    }
  });

  test("a hand pick shows only for its own task, and only when the catalogue has it", () => {
    expect(recommend(catalogue, { task: "edit", priority: "quality", costs }).map((pick) => pick.model.id)).toEqual(["microsoft/mai-image-2.7"]);
    expect(recommend([scored], { task: "cutout", priority: "quality", costs }).map((pick) => pick.model.id)).toEqual(["microsoft/mai-image-2.7"]);
  });

  test("the limit counts the hand pick", () => {
    expect(recommend(catalogue, { task: "cutout", priority: "quality", costs, limit: 1 }).map((pick) => pick.model.id)).toEqual([
      "sourceful/riverflow-v2.6-pro",
    ]);
  });
});
