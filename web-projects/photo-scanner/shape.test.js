import { describe, expect, test } from "bun:test";
import { DEFAULT_SHAPE, FORMATS, fitBox, planShape } from "./shape.js";

const choose = (changes) => ({ ...DEFAULT_SHAPE, ...changes });
const landscape = { width: 1500, height: 1000 };
/** The width / height that the engine delivers for a plan. */
const finalRatio = (plan, natural, rotation) => {
  const before = plan.aspect === "auto" ? natural.width / natural.height : plan.aspect;
  const full = rotation % 180 ? 1 / before : before;
  return plan.crop ? (full * plan.crop.width) / plan.crop.height : full;
};

describe("planShape", () => {
  test("original keeps the shape of the border", () => {
    expect(planShape(DEFAULT_SHAPE, landscape, 0)).toMatchObject({ mode: "original", aspect: "auto", crop: null });
  });
  test("every format gives its exact ratio, cut or stretched, in every rotation", () => {
    for (const { id, ratio } of FORMATS) {
      if (!ratio) continue;
      for (const natural of [landscape, { width: 700, height: 1000 }]) {
        for (const rotation of [0, 90, 180, 270]) {
          for (const fit of ["auto", "crop", "stretch"]) {
            for (const swap of [false, true]) {
              const plan = planShape(choose({ shape: id, fit, swap }), natural, rotation);
              const got = finalRatio(plan, natural, rotation);
              expect(Math.abs(got / (plan.landscape ? ratio : 1 / ratio) - 1)).toBeLessThan(0.006);
            }
          }
        }
      }
    }
  });
  test("cuts a large difference and says how much", () => {
    const plan = planShape(choose({ shape: "1:1" }), landscape, 0);
    expect(plan.mode).toBe("crop");
    expect(plan.message).toContain("33% is cut from the sides");
  });
  test("stretches a small difference, so an A4 sheet loses no text", () => {
    expect(planShape(choose({ shape: "a4" }), { width: 1000, height: 1380 }, 0).mode).toBe("stretch");
  });
  test("the position moves the cut from one end to the other", () => {
    expect(planShape(choose({ shape: "1:1", position: 0 }), landscape, 0).crop.x).toBe(0);
    const end = planShape(choose({ shape: "1:1", position: 100 }), landscape, 0).crop;
    expect(end.x + end.width).toBeCloseTo(1);
  });
  test("an ID photo starts upright, and a print follows the picture", () => {
    expect(planShape(choose({ shape: "id-eu" }), landscape, 0).landscape).toBe(false);
    expect(planShape(choose({ shape: "13x18" }), landscape, 0).landscape).toBe(true);
    expect(planShape(choose({ shape: "13x18" }), landscape, 90).landscape).toBe(false);
  });
});

describe("fitBox", () => {
  test("two tall shapes get different boxes, and each keeps its ratio", () => {
    const room = { width: 600, height: 500 };
    expect(fitBox(700, 1000, room)).toEqual({ width: 350, height: 500 });
    expect(fitBox(500, 1000, room)).toEqual({ width: 250, height: 500 });
    expect(fitBox(2000, 1000, room)).toEqual({ width: 600, height: 300 });
  });
});
