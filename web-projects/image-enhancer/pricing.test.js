import { describe, expect, test } from "bun:test";
import { estimateCost, outputTokens, readEndpointPricing } from "./pricing.js";

// Real rows from `GET /api/v1/images/models/{id}/endpoints` (2026-12-08).
const row = (billable, unit, cost_usd, variant = null) => ({ billable, unit, cost_usd, variant });

const RIVERFLOW = [row("output_image", "image", 0.13), row("output_image", "image", 0.15, "2k"), row("output_image", "image", 0.17, "4k")];
const FLUX_31 = [
  row("output_image", "image", 0.0075, "low_1k"),
  row("output_image", "image", 0.02, "low_2k"),
  row("output_image", "image", 0.055, "low_4k"),
  row("output_image", "image", 0.015, "high_1k"),
  row("output_image", "image", 0.03, "high_2k"),
  row("output_image", "image", 0.14, "high_4k"),
];
const SEEDREAM = [row("output_image", "image", 0.02), row("output_image", "image", 0.035, "high_resolution"), row("input_image", "image", 0.008)];
const GEMINI_PRO = [row("input_image", "token", 2e-6), row("output_image", "token", 0.00012)];
const FLUX2_PRO = [row("output_image", "megapixel", 0.03)];
const GPT = [row("input_image", "token", 8e-6), row("input_text", "token", 5e-6), row("output_image", "token", 3e-5)];
const KREA = [row("output_image", "image", 0.03), row("output_image", "image", 0.06, "2k"), row("input_image", "image", 0.02), row("input_image", "image", 0.07, "2k"), row("output_image", "request", 0.02, "high_thinking_surcharge")];

describe("estimateCost", () => {
  test("a flat price per image is exact", () => {
    expect(estimateCost("x/riverflow", RIVERFLOW, { resolution: "1K" })).toEqual({ usd: 0.13, approximate: false });
  });

  test("a price per resolution takes the tier asked for", () => {
    expect(estimateCost("x/riverflow", RIVERFLOW, { resolution: "4K" }).usd).toBe(0.17);
    expect(estimateCost("x/riverflow", RIVERFLOW, { resolution: "2K" }).usd).toBe(0.15);
  });

  test("a price per quality and resolution takes both", () => {
    expect(estimateCost("x/flux", FLUX_31, { resolution: "4K", quality: "high" }).usd).toBe(0.14);
    expect(estimateCost("x/flux", FLUX_31, { resolution: "2K", quality: "low" }).usd).toBe(0.02);
  });

  test("with no quality sent, the highest quality tier is assumed", () => {
    expect(estimateCost("x/flux", FLUX_31, { resolution: "1K" }).usd).toBe(0.015);
  });

  test("the input photo is added when it is charged", () => {
    expect(estimateCost("x/seed", SEEDREAM, { resolution: "1K" }).usd).toBeCloseTo(0.028, 6);
  });

  test("a high-resolution price applies from 2K up", () => {
    expect(estimateCost("x/seed", SEEDREAM, { resolution: "2K" }).usd).toBeCloseTo(0.043, 6);
  });

  test("a resolution-priced input takes its tier too, and a surcharge is left out", () => {
    expect(estimateCost("krea/k3-edit", KREA, { resolution: "2K" }).usd).toBeCloseTo(0.13, 6);
  });

  test("a price per token uses the documented tokens per image, and is marked approximate", () => {
    const cost = estimateCost("google/gemini-3-pro-image", GEMINI_PRO, { resolution: "4K" });
    expect(cost.approximate).toBe(true);
    // 2,000 output tokens at $120 per million, plus about 1,120 input tokens.
    expect(cost.usd).toBeCloseTo(0.24 + 1120 * 2e-6, 4);
  });

  test("a price per token with no known token count gives no estimate", () => {
    expect(estimateCost("openai/gpt-image-2", GPT, {})).toEqual({ usd: null, approximate: true });
  });

  test("a price per megapixel uses the output size", () => {
    const cost = estimateCost("x/flux2", FLUX2_PRO, { outputMegapixels: 4 });
    expect(cost.usd).toBeCloseTo(0.12, 6);
    expect(cost.approximate).toBe(true);
  });

  test("no rows give no estimate", () => {
    expect(estimateCost("x/none", [], {})).toEqual({ usd: null, approximate: true });
  });
});

describe("outputTokens", () => {
  test("follows Google's published counts", () => {
    expect(outputTokens("google/gemini-3-pro-image", "2K")).toBe(1120);
    expect(outputTokens("google/gemini-3.1-flash-image", "4K")).toBe(2520);
    expect(outputTokens("google/gemini-nano-banana-3", "4K")).toBe(3780);
  });
  test("a preview id shares its model's counts", () => {
    expect(outputTokens("google/gemini-3-pro-image-preview", "4K")).toBe(2000);
  });
  test("unknown models give null", () => {
    expect(outputTokens("openai/gpt-image-2", "1K")).toBe(null);
  });
});

describe("readEndpointPricing", () => {
  test("takes the rows of the first endpoint", () => {
    const payload = { id: "a/b", endpoints: [{ pricing: RIVERFLOW }, { pricing: [] }] };
    expect(readEndpointPricing(payload)).toEqual(RIVERFLOW);
  });
  test("also reads the payload wrapped in data", () => {
    expect(readEndpointPricing({ data: { endpoints: [{ pricing: RIVERFLOW }] } })).toEqual(RIVERFLOW);
  });
  test("drops broken rows, and a broken payload gives none", () => {
    expect(readEndpointPricing({ data: { endpoints: [{ pricing: [{ billable: "output_image" }, RIVERFLOW[0]] }] } })).toEqual([RIVERFLOW[0]]);
    expect(readEndpointPricing(null)).toEqual([]);
  });
});
