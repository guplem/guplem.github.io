import { describe, test, expect } from "bun:test";
import { summariseScans, mtgIndex, mtgOnlySpots } from "./mtg.js";

const MIN = 60_000;
const t = Date.parse("2026-09-25T12:00:00Z");
const pixel = (lat, lon, scan, frp = 10, confidence = "medium") => ({ lat, lon, frp, confidence, time: scan + 2 * MIN, scan, source: "MTG" });
const fire = (lat, lon) => ({ detections: [{ lat, lon }] });

describe("summariseScans", () => {
  test("turns repeated scans of one place into one cell", () => {
    const cells = summariseScans([pixel(42, 1.8, t, 10), pixel(42, 1.8, t + 10 * MIN, 30, "high"), pixel(42, 1.8, t + 20 * MIN, 20)]);
    expect(cells.length).toBe(1);
    expect(cells[0]).toMatchObject({ scans: 3, first: t, last: t + 20 * MIN, frp: 20, confidence: "high" });
    expect(cells[0].lat).toBeCloseTo(42, 5);
  });
  test("counts scans, not pixels", () => {
    const [cell] = summariseScans([pixel(42.001, 1.801, t, 10), pixel(42.002, 1.802, t, 5)]);
    expect(cell.scans).toBe(1);
    expect(cell.frp).toBe(15);
  });
});

describe("mtgIndex", () => {
  const near = mtgIndex(summariseScans([pixel(42, 1.8, t), pixel(42.01, 1.82, t + 50 * MIN), pixel(43, 1.8, t)]));
  test("merges what MTG saw next to a fire", () => {
    expect(near(fire(42.005, 1.805))).toEqual({ first: t, last: t + 50 * MIN });
  });
  test("is null when MTG saw nothing near", () => {
    expect(near(fire(42.5, 1.8))).toBeNull();
  });
  test("works at high latitude, where a degree of longitude is short", () => {
    const north = mtgIndex(summariseScans([pixel(68, 20, t)]));
    expect(north(fire(68, 20.06))).not.toBeNull();
    expect(north(fire(68, 20.1))).toBeNull();
  });
});

describe("mtgOnlySpots", () => {
  test("keeps a place seen in two scans that matches no fire", () => {
    const cells = summariseScans([pixel(42, 1.8, t), pixel(42, 1.8, t + 10 * MIN), pixel(43, 1.8, t), pixel(43, 1.8, t + 10 * MIN)]);
    const spots = mtgOnlySpots(cells, [fire(42, 1.8)]);
    expect(spots.length).toBe(1);
    expect(spots[0]).toMatchObject({ first: t, last: t + 10 * MIN, scans: 2 });
    expect(spots[0].lat).toBeCloseTo(43, 5);
  });
  test("drops a place seen in one scan only, even over two cells", () => {
    expect(mtgOnlySpots(summariseScans([pixel(42, 1.8, t), pixel(42.02, 1.8, t)]), [])).toEqual([]);
  });
  test("joins neighbouring cells into one spot", () => {
    const cells = summariseScans([pixel(42, 1.8, t), pixel(42.02, 1.8, t + 10 * MIN)]);
    expect(cells.length).toBe(2);
    expect(mtgOnlySpots(cells, []).length).toBe(1);
  });
});
