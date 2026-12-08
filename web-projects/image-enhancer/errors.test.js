import { describe, expect, test } from "bun:test";
import { explainFailure } from "./errors.js";

describe("explainFailure: a sentence that names the fix", () => {
  test("a refused key", () => {
    expect(explainFailure({ status: 401, message: "No auth" })).toMatch(/key/i);
  });
  test("no credit", () => {
    expect(explainFailure({ status: 402, message: "" })).toMatch(/credit/i);
  });
  test("too many requests", () => {
    expect(explainFailure({ status: 429, message: "" })).toMatch(/wait/i);
  });
  test("never completed", () => {
    expect(explainFailure({ status: 0, message: "The request never completed." })).toMatch(/connection|time/i);
  });
  test("a request the model refused keeps OpenRouter's own words", () => {
    expect(explainFailure({ status: 400, message: "Image too large" })).toContain("Image too large");
  });
  test("a cancelled request says so", () => {
    expect(explainFailure({ status: 0, message: "cancelled" })).toMatch(/cancel/i);
  });
  test("anything else still gives a sentence with the status", () => {
    expect(explainFailure({ status: 503, message: "" })).toContain("503");
  });
});
