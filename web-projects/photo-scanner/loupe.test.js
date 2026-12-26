import { describe, expect, test } from "bun:test";
import { placeLoupe } from "./loupe.js";

const viewport = { width: 1000, height: 700 };
const covers = (spot, size, point) => point.x >= spot.left && point.x <= spot.left + size && point.y >= spot.top && point.y <= spot.top + size;

describe("placeLoupe", () => {
  test("sits above the pointer when there is room", () => {
    const spot = placeLoupe({ x: 500, y: 500 }, 170, viewport);
    expect(spot.top + 170).toBeLessThan(500);
    expect(spot.left).toBe(415);
  });
  test("never leaves the screen and never covers the pointer", () => {
    for (const x of [0, 5, 180, 500, 995]) {
      for (const y of [0, 100, 250, 699]) {
        for (const view of [viewport, { width: 390, height: 700 }]) {
          const point = { x: Math.min(x, view.width), y };
          const spot = placeLoupe(point, 170, view);
          expect(spot.left).toBeGreaterThanOrEqual(0);
          expect(spot.top).toBeGreaterThanOrEqual(0);
          expect(spot.left + 170).toBeLessThanOrEqual(view.width);
          expect(spot.top + 170).toBeLessThanOrEqual(view.height);
          expect(covers(spot, 170, point)).toBe(false);
        }
      }
    }
  });
});
