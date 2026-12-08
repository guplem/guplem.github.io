import { describe, expect, test } from "bun:test";
import {
  CM_PER_INCH,
  PAPER_SIZES,
  printDimensions,
  exportPlan,
  stretchVerdict,
} from "./printSize.js";

describe("printDimensions: how big a picture prints at a given DPI", () => {
  test("3000 x 2000 px at 300 DPI prints at 10 x 6.67 inches", () => {
    const size = printDimensions(3000, 2000, 300);
    expect(size.widthIn).toBeCloseTo(10, 5);
    expect(size.heightIn).toBeCloseTo(6.6667, 3);
    expect(size.widthCm).toBeCloseTo(25.4, 5);
    expect(size.heightCm).toBeCloseTo(16.933, 2);
  });

  test("a non-positive DPI gives zero, never infinity", () => {
    expect(printDimensions(1000, 1000, 0)).toEqual({ widthIn: 0, heightIn: 0, widthCm: 0, heightCm: 0 });
  });

  test("one inch is 2.54 cm", () => {
    expect(CM_PER_INCH).toBe(2.54);
  });
});

describe("PAPER_SIZES", () => {
  test("every paper has a unique id, a label, and a positive size in cm", () => {
    const ids = PAPER_SIZES.map((paper) => paper.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const paper of PAPER_SIZES) {
      expect(paper.label.length).toBeGreaterThan(0);
      expect(paper.widthCm).toBeGreaterThan(0);
      expect(paper.heightCm).toBeGreaterThan(0);
    }
  });

  test("A4 is 21 x 29.7 cm", () => {
    const a4 = PAPER_SIZES.find((paper) => paper.id === "a4");
    expect(a4.widthCm).toBe(21);
    expect(a4.heightCm).toBe(29.7);
  });
});

describe("exportPlan: the pixel size of the downloaded file", () => {
  test("original mode keeps the pixels and only records the DPI", () => {
    const plan = exportPlan({ sourceWidth: 2048, sourceHeight: 1536, mode: "original", dpi: 300 });
    expect(plan).toEqual({ width: 2048, height: 1536, crop: null, scale: 1, dpi: 300 });
  });

  test("fit on A4 at 300 DPI: a landscape photo turns the paper landscape and fits inside it", () => {
    // A4 landscape at 300 DPI is 3508 x 2480 px. A 3:2 photo is width-bound: 3508 x 2339.
    const plan = exportPlan({ sourceWidth: 3000, sourceHeight: 2000, mode: "fit", paper: { widthCm: 21, heightCm: 29.7 }, dpi: 300 });
    expect(plan.width).toBe(3508);
    expect(plan.height).toBe(2339);
    expect(plan.crop).toBeNull();
    expect(plan.scale).toBeCloseTo(3508 / 3000, 5);
  });

  test("fill on A4 at 300 DPI gives exactly the paper's pixels and a centred crop of the source", () => {
    const plan = exportPlan({ sourceWidth: 3000, sourceHeight: 2000, mode: "fill", paper: { widthCm: 21, heightCm: 29.7 }, dpi: 300 });
    expect(plan.width).toBe(3508);
    expect(plan.height).toBe(2480);
    // The paper is 1.4145 wide per tall; the source is 1.5, so the sides are cut.
    expect(plan.crop.y).toBe(0);
    expect(plan.crop.height).toBe(2000);
    expect(plan.crop.width).toBe(Math.round(2000 * (3508 / 2480)));
    expect(plan.crop.x).toBe(Math.round((3000 - plan.crop.width) / 2));
  });

  test("a portrait photo keeps the paper portrait", () => {
    const plan = exportPlan({ sourceWidth: 2000, sourceHeight: 3000, mode: "fill", paper: { widthCm: 21, heightCm: 29.7 }, dpi: 300 });
    expect(plan.width).toBe(2480);
    expect(plan.height).toBe(3508);
  });

  test("a square photo keeps the paper as written", () => {
    const plan = exportPlan({ sourceWidth: 1000, sourceHeight: 1000, mode: "fit", paper: { widthCm: 10, heightCm: 15 }, dpi: 300 });
    expect(plan.width).toBe(1181);
    expect(plan.height).toBe(1181);
  });

  test("a bad paper or DPI falls back to the original pixels", () => {
    const plan = exportPlan({ sourceWidth: 800, sourceHeight: 600, mode: "fit", paper: { widthCm: 0, heightCm: 0 }, dpi: 300 });
    expect(plan.width).toBe(800);
    expect(plan.height).toBe(600);
  });
});

describe("stretchVerdict: whether the print will look soft", () => {
  test("shrinking or keeping the size is fine", () => {
    expect(stretchVerdict(0.5)).toBe("good");
    expect(stretchVerdict(1)).toBe("good");
  });
  test("up to 1.5x stretch is acceptable", () => {
    expect(stretchVerdict(1.4)).toBe("ok");
  });
  test("past 1.5x the print may look soft", () => {
    expect(stretchVerdict(1.6)).toBe("soft");
    expect(stretchVerdict(3)).toBe("soft");
  });
});
