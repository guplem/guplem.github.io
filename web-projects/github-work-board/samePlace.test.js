import { describe, expect, test } from "bun:test";
import { samePlace } from "./samePlace.js";

describe("finding the control the reader was on after a redraw", () => {
  test("the same words in the same place win", () => {
    // Every row of swatches has a "Blue": the place tells them apart.
    expect(samePlace(["Red", "Blue", "Red", "Blue"], { label: "Blue", index: 3 })).toBe(3);
  });

  test("a control that moved is found by its words", () => {
    expect(samePlace(["new", "bug", "ui"], { label: "bug", index: 0 })).toBe(1);
  });

  test("a control whose words changed is found by its place", () => {
    expect(samePlace(["Hide the children"], { label: "Show the 3 children", index: 0 })).toBe(0);
  });

  test("a control that is gone is not guessed", () => {
    expect(samePlace(["bug"], { label: "ui", index: 1 })).toBe(-1);
    expect(samePlace([], { label: "ui", index: 0 })).toBe(-1);
    expect(samePlace(null, null)).toBe(-1);
  });
});
