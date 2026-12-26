import { describe, expect, test } from "bun:test";
import { detectOutlines } from "./detect.js";
import { insidePolygon, paint, random } from "./testRaster.js";

const W = 800;
const HEIGHT = 600;
const card = [{ x: 150, y: 90 }, { x: 650, y: 130 }, { x: 620, y: 500 }, { x: 130, y: 470 }];

function scene(layers, { table = 50, noise = 18 } = {}) {
  const next = random(7);
  return paint(W, HEIGHT, (x, y) => {
    let value = table;
    for (const layer of layers) if (insidePolygon(layer.points, x, y)) value = layer.value;
    const grain = (next() - 0.5) * noise;
    return [value + grain, value + grain, value + grain];
  });
}

/** Largest corner error as a share of the image width. */
const error = (outline, truth) =>
  Math.max(...outline.corners.map((c, i) => Math.hypot(c.x * W - truth[i].x, c.y * HEIGHT - truth[i].y) / W));

const inset = (quad, share) => {
  const cx = quad.reduce((s, p) => s + p.x / 4, 0);
  const cy = quad.reduce((s, p) => s + p.y / 4, 0);
  return quad.map((p) => ({ x: p.x + (cx - p.x) * share, y: p.y + (cy - p.y) * share }));
};

describe("detectOutlines", () => {
  test("finds a tilted light card on a dark noisy table", () => {
    const { candidates, best } = detectOutlines(scene([{ points: card, value: 215 }]));
    expect(error(candidates[best], card)).toBeLessThan(0.015);
  });

  test("prefers the picture inside a frame and lists the frame first", () => {
    const picture = inset(card, 0.18);
    const { candidates, best } = detectOutlines(scene([{ points: card, value: 210 }, { points: picture, value: 110 }]));
    expect(error(candidates[0], card)).toBeLessThan(0.015);
    expect(error(candidates[best], picture)).toBeLessThan(0.015);
  });

  test("ignores an off-centre rectangle inside the photo", () => {
    const window = [{ x: 200, y: 160 }, { x: 380, y: 170 }, { x: 375, y: 330 }, { x: 195, y: 320 }];
    const { candidates, best } = detectOutlines(scene([{ points: card, value: 215 }, { points: window, value: 100 }]));
    expect(error(candidates[best], card)).toBeLessThan(0.015);
  });

  test("finds a low contrast card", () => {
    const { candidates, best } = detectOutlines(scene([{ points: card, value: 130 }], { table: 100, noise: 10 }));
    expect(error(candidates[best], card)).toBeLessThan(0.015);
  });

  test("gives nothing for a plain picture", () => {
    expect(detectOutlines(scene([]))).toEqual({ candidates: [], best: -1 });
  });

  test("adds one point to a bowed edge", () => {
    const top = Array.from({ length: 41 }, (_, i) => {
      const t = i / 40;
      return { x: 150 + 500 * t, y: 110 - 48 * t * (1 - t) };
    });
    const points = [...top, { x: 650, y: 500 }, { x: 150, y: 500 }];
    const { candidates, best } = detectOutlines(scene([{ points, value: 215 }]));
    const outline = candidates[best];
    expect(outline.edges[0]).toHaveLength(1);
    expect(outline.edges[0][0].y * HEIGHT).toBeCloseTo(98, -1);
    expect(outline.edges[2]).toHaveLength(0);
    expect(error(outline, [top[0], top[40], points[41], points[42]])).toBeLessThan(0.015);
  });

  test("is fast enough on a 1400 px picture", () => {
    const next = random(3);
    const big = paint(1400, 1050, (x, y) => {
      const value = x > 250 && x < 1150 && y > 150 && y < 900 ? 120 + 90 * next() : 40 + 40 * next();
      return [value, value, value];
    });
    const start = performance.now();
    detectOutlines(big);
    const ms = performance.now() - start;
    console.log(`detect 1400 px: ${ms.toFixed(0)} ms`);
    expect(ms).toBeLessThan(3000);
  });
});

test("finds a sheet with one corner just outside the photo", () => {
  const width = 640;
  const height = 480;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const sheet = x > 170 && x < 470 && y > 50 && y < 455 + (x - 170) * 0.1;
      data.set(sheet ? [240, 238, 230, 255] : [90, 65, 45, 255], (y * width + x) * 4);
    }
  }
  const { candidates, best } = detectOutlines({ data, width, height });
  expect(best).toBeGreaterThanOrEqual(0);
  expect(candidates[best].corners[0].x).toBeCloseTo(170 / width, 1);
  expect(candidates[best].corners[2].y).toBeGreaterThan(0.97);
});
