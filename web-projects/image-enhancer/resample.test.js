import { describe, expect, test } from "bun:test";
import { CLASSIC_MAX_PIXELS, classicPlan, lanczos, resizeRgba, unsharpMask } from "./resample.js";

/** An RGBA image filled with one colour. */
function solid(width, height, [r, g, b, a]) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let index = 0; index < data.length; index += 4) data.set([r, g, b, a], index);
  return data;
}

const pixel = (data, width, x, y) => [...data.slice((y * width + x) * 4, (y * width + x) * 4 + 4)];

describe("lanczos", () => {
  test("is 1 at the centre and 0 at every other whole step inside the window", () => {
    expect(lanczos(0, 3)).toBe(1);
    for (const x of [1, 2, -1, -2]) expect(Math.abs(lanczos(x, 3))).toBeLessThan(1e-12);
  });
  test("is 0 outside the window", () => {
    expect(lanczos(3, 3)).toBe(0);
    expect(lanczos(-4.5, 3)).toBe(0);
  });
});

describe("resizeRgba", () => {
  test("the same size gives the same pixels", () => {
    const source = new Uint8ClampedArray([10, 20, 30, 255, 200, 100, 50, 255, 0, 0, 0, 255, 255, 255, 255, 255]);
    expect([...resizeRgba(source, 2, 2, 2, 2)]).toEqual([...source]);
  });

  test("a flat colour stays flat at any size", () => {
    const out = resizeRgba(solid(3, 2, [120, 60, 30, 255]), 3, 2, 9, 6);
    expect(out.length).toBe(9 * 6 * 4);
    for (let index = 0; index < out.length; index += 4) expect([...out.slice(index, index + 4)]).toEqual([120, 60, 30, 255]);
  });

  test("a black-to-white step stays black on its black side and white on its white side", () => {
    // Four pixels wide: two black, two white.
    const source = new Uint8ClampedArray([0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255, 255, 255, 255, 255, 255]);
    const out = resizeRgba(source, 4, 1, 16, 1);
    expect(pixel(out, 16, 0, 0)[0]).toBeLessThan(10);
    expect(pixel(out, 16, 15, 0)[0]).toBeGreaterThan(245);
    // The middle is between the two.
    const middle = pixel(out, 16, 8, 0)[0];
    expect(middle).toBeGreaterThan(40);
    expect(middle).toBeLessThan(215);
  });

  test("a see-through pixel does not darken the colour beside it", () => {
    // Red, then fully transparent black: the red edge must stay red, not turn brown.
    const source = new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 0, 0]);
    const out = resizeRgba(source, 2, 1, 8, 1);
    for (let x = 0; x < 8; x++) {
      const [r, , , a] = pixel(out, 8, x, 0);
      if (a > 20) expect(r).toBeGreaterThan(240);
    }
  });
});

describe("unsharpMask", () => {
  test("leaves a flat image unchanged", () => {
    const flat = solid(5, 5, [90, 90, 90, 255]);
    expect([...unsharpMask(flat, 5, 5, 0.8, 1)]).toEqual([...flat]);
  });

  test("raises the contrast at an edge", () => {
    const width = 8;
    const source = new Uint8ClampedArray(width * 4);
    for (let x = 0; x < width; x++) source.set(x < 4 ? [80, 80, 80, 255] : [170, 170, 170, 255], x * 4);
    const out = unsharpMask(source, width, 1, 1, 1);
    expect(pixel(out, width, 3, 0)[0]).toBeLessThan(80);
    expect(pixel(out, width, 4, 0)[0]).toBeGreaterThan(170);
  });

  test("an amount of 0 changes nothing", () => {
    const source = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]);
    expect([...unsharpMask(source, 2, 1, 0, 1)]).toEqual([...source]);
  });
});

describe("classicPlan", () => {
  test("multiplies both sides", () => {
    expect(classicPlan(1000, 600, 3)).toEqual({ width: 3000, height: 1800, factor: 3, capped: false });
  });

  test("never goes past the pixel limit, and says so", () => {
    const plan = classicPlan(6000, 4000, 4);
    expect(plan.width * plan.height).toBeLessThanOrEqual(CLASSIC_MAX_PIXELS);
    expect(plan.capped).toBe(true);
    expect(plan.factor).toBeLessThan(4);
  });

  test("a factor below 1 is read as 1", () => {
    expect(classicPlan(100, 100, 0.5)).toEqual({ width: 100, height: 100, factor: 1, capped: false });
  });
});
