import { describe, expect, test } from "bun:test";
import { baseName, insetOutline, outputName, stepCandidate, uniqueNames } from "./batch.js";

describe("names", () => {
  test("adds -scan and the format extension", () => {
    expect(outputName("IMG 01.HEIC", "jpeg")).toBe("IMG 01-scan.jpg");
    expect(outputName("a.b.png", "png")).toBe("a.b-scan.png");
    expect(outputName("", "png")).toBe("photo-scan.png");
    expect(baseName("x/y.jpg")).toBe("x-y");
  });
  test("numbers duplicates without creating a new clash", () => {
    expect(uniqueNames(["a.jpg", "a.jpg", "a-2.jpg", "A.jpg"])).toEqual(["a.jpg", "a-2.jpg", "a-2-2.jpg", "A-3.jpg"]);
  });
});

describe("stepCandidate", () => {
  test("stays inside the list", () => {
    expect(stepCandidate(0, -1, 3)).toBe(0);
    expect(stepCandidate(1, 1, 3)).toBe(2);
    expect(stepCandidate(2, 1, 3)).toBe(2);
    expect(stepCandidate(-1, 1, 3)).toBe(0);
  });
});

test("insetOutline moves each corner inwards and keeps edges straight", () => {
  const outline = insetOutline(0.05);
  expect(outline.corners[0]).toEqual({ x: 0.05, y: 0.05 });
  expect(outline.corners[2]).toEqual({ x: 0.95, y: 0.95 });
  expect(outline.edges).toEqual([[], [], [], []]);
});
