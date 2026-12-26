import { describe, expect, test } from "bun:test";
import { edgeCurve, fullOutline, insertPoint, isUsable, movePoint, nearestOnOutline, removePoint } from "./outline.js";

describe("outline", () => {
  test("a straight edge stays straight", () => {
    for (const p of edgeCurve(fullOutline(), 0, 2)) expect(p.y).toBeCloseTo(0, 6);
  });

  test("a curve passes through an inserted point and leaves the original unchanged", () => {
    const base = fullOutline();
    const bent = insertPoint(base, 0, 0, { x: 0.5, y: 0.1 });
    expect(base.edges[0]).toHaveLength(0);
    const nearest = nearestOnOutline(bent, { x: 0.5, y: 0.1 }, 1);
    expect(nearest.distance).toBeLessThan(0.002);
    expect(removePoint(bent, { kind: "point", edge: 0, index: 0 }).edges[0]).toHaveLength(0);
  });

  test("tells where a new point goes", () => {
    const bent = insertPoint(fullOutline(), 0, 0, { x: 0.5, y: 0 });
    expect(nearestOnOutline(bent, { x: 0.8, y: 0.01 }, 1)).toMatchObject({ edge: 0, index: 1 });
  });

  test("clamps moves and rejects crossed corners", () => {
    const moved = movePoint(fullOutline(), { kind: "corner", corner: 0 }, { x: -1, y: 0.2 });
    expect(moved.corners[0]).toEqual({ x: 0, y: 0.2 });
    expect(isUsable(moved)).toBe(true);
    expect(isUsable(movePoint(fullOutline(), { kind: "corner", corner: 0 }, { x: 1, y: 1 }))).toBe(false);
  });
});
