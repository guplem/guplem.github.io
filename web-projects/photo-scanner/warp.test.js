import { describe, expect, test } from "bun:test";
import { fullOutline, insertPoint } from "./outline.js";
import { paint } from "./testRaster.js";
import { applyH, outputSize, squareToQuad, warp } from "./warp.js";

const pixel = (raster, x, y) => raster.data[(y * raster.width + x) * 4];

describe("warp", () => {
  test("keeps a picture with a full outline", () => {
    const source = paint(40, 30, (x, y) => [x * 6, y * 8, 0]);
    expect(warp(source, fullOutline(), { width: 40, height: 30 }).data).toEqual(source.data);
  });

  test("flattens a pattern seen in perspective", () => {
    const quad = [{ x: 60, y: 40 }, { x: 340, y: 70 }, { x: 310, y: 260 }, { x: 80, y: 240 }];
    const H = squareToQuad(quad);
    const source = paint(400, 300, () => [0, 0, 0]);
    // Paint the left half of the flat card white, through the homography.
    for (let u = 0; u < 0.5; u += 0.002) {
      for (let v = 0; v < 1; v += 0.002) {
        const p = applyH(H, u, v);
        source.data[(Math.floor(p.y) * 400 + Math.floor(p.x)) * 4] = 255;
      }
    }
    const outline = { corners: quad.map((p) => ({ x: p.x / 400, y: p.y / 300 })), edges: [[], [], [], []] };
    const flat = warp(source, outline, { width: 100, height: 80 });
    for (const y of [3, 40, 76]) {
      expect(pixel(flat, 46, y)).toBeGreaterThan(200);
      expect(pixel(flat, 54, y)).toBeLessThan(50);
    }
  });

  test("straightens a curved top edge", () => {
    // The white area starts on a parabola that dips 20 px in the middle.
    const edge = (x) => 20 + 80 * (x / 200) * (1 - x / 200);
    const source = paint(200, 150, (x, y) => (y > edge(x) ? [255, 255, 255] : [0, 0, 0]));
    const corners = [{ x: 0, y: 20 / 150 }, { x: 1, y: 20 / 150 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
    const outline = insertPoint({ corners, edges: [[], [], [], []] }, 0, 0, { x: 0.5, y: 40 / 150 });
    const flat = warp(source, outline, { width: 200, height: 130 });
    for (const x of [10, 50, 100, 150, 190]) expect(pixel(flat, x, 5)).toBeGreaterThan(200);
  });

  test("recovers the true shape of a rectangle seen at an angle", () => {
    // A 3:2 card turned about both axes, seen by a pinhole camera.
    const [a, b] = [0.5, 0.35];
    const corners = [[-1.5, -1], [1.5, -1], [1.5, 1], [-1.5, 1]].map(([x, y]) => {
      const x1 = x * Math.cos(a);
      const z1 = x * Math.sin(a);
      const y2 = y * Math.cos(b) - z1 * Math.sin(b);
      const z2 = y * Math.sin(b) + z1 * Math.cos(b) + 7;
      return { x: 0.5 + (900 * x1) / z2 / 800, y: 0.5 + (900 * y2) / z2 / 600 };
    });
    const { width, height } = outputSize({ corners, edges: [[], [], [], []] }, 800, 600, "auto");
    expect(width / height).toBeCloseTo(1.5, 1);
  });

  test("honours a fixed aspect and the size cap", () => {
    expect(outputSize(fullOutline(), 4000, 3000, 2, 1000)).toEqual({ width: 1000, height: 500 });
    expect(outputSize(fullOutline(), 400, 300, "auto", null)).toEqual({ width: 400, height: 300 });
  });
});
