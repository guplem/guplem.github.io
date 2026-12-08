import { describe, expect, test } from "bun:test";
import { applyMask, maskFits, transparentShare } from "./cutout.js";

/** RGBA pixels from [r, g, b, a] tuples. */
const pixels = (...tuples) => new Uint8ClampedArray(tuples.flat());

describe("transparentShare", () => {
  test("counts the pixels that are see-through", () => {
    expect(transparentShare(pixels([0, 0, 0, 0], [9, 9, 9, 255], [9, 9, 9, 128], [9, 9, 9, 255]))).toBe(0.5);
  });
  test("an opaque picture has none", () => {
    expect(transparentShare(pixels([1, 2, 3, 255], [1, 2, 3, 255]))).toBe(0);
  });
  test("an empty picture has none", () => {
    expect(transparentShare(new Uint8ClampedArray(0))).toBe(0);
  });
});

describe("maskFits: does the model's cut-out line up with the photo?", () => {
  const original = pixels([200, 10, 10, 255], [10, 200, 10, 255], [10, 10, 200, 255], [90, 90, 90, 255]);

  test("the same subject in the same place fits", () => {
    // The subject is the first two pixels, a little changed in colour; the rest is cut away.
    const cutout = pixels([205, 14, 8, 255], [12, 196, 10, 255], [0, 0, 0, 0], [0, 0, 0, 0]);
    const verdict = maskFits(original, cutout);
    expect(verdict.fits).toBe(true);
    expect(verdict.error).toBeLessThan(10);
    expect(verdict.coverage).toBe(0.5);
  });

  test("a subject that moved or was redrawn does not fit", () => {
    const cutout = pixels([10, 200, 10, 255], [200, 10, 10, 255], [0, 0, 0, 0], [0, 0, 0, 0]);
    expect(maskFits(original, cutout).fits).toBe(false);
  });

  test("a cut-out that kept nothing does not fit", () => {
    const cutout = pixels([0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]);
    const verdict = maskFits(original, cutout);
    expect(verdict.fits).toBe(false);
    expect(verdict.coverage).toBe(0);
  });

  test("pictures of different sizes do not fit", () => {
    expect(maskFits(original, pixels([0, 0, 0, 255])).fits).toBe(false);
  });
});

describe("applyMask", () => {
  test("keeps the photo's colours and takes the cut-out's transparency", () => {
    const original = pixels([200, 10, 10, 255], [10, 200, 10, 255]);
    const mask = pixels([1, 1, 1, 255], [1, 1, 1, 40]);
    expect([...applyMask(original, mask)]).toEqual([200, 10, 10, 255, 10, 200, 10, 40]);
  });

  test("never changes the photo it was given", () => {
    const original = pixels([200, 10, 10, 255]);
    applyMask(original, pixels([0, 0, 0, 0]));
    expect(original[3]).toBe(255);
  });
});
