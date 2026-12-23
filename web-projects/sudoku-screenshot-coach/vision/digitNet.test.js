import { describe, test, expect } from "bun:test";
import { PATCH_SIZE, digitChances } from "./digitNet.js";

describe("digitChances", () => {
  test("answers with ten chances that add up to 1", () => {
    const chances = digitChances(new Float32Array(PATCH_SIZE * PATCH_SIZE));
    expect(chances).toHaveLength(10);
    expect(chances.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 4);
  });

  test("reads a plain upright stroke as a 1", () => {
    const patch = new Float32Array(PATCH_SIZE * PATCH_SIZE);
    for (let y = 3; y < 17; y += 1) for (let x = 9; x < 12; x += 1) patch[y * PATCH_SIZE + x] = 1;
    const chances = digitChances(patch);
    expect(chances.indexOf(Math.max(...chances))).toBe(1);
  });
});
