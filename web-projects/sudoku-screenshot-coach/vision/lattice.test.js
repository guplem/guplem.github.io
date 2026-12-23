import { describe, test, expect } from "bun:test";
import { measureLattice, straighten } from "./lattice.js";

const SIZE = 432;
const STEP = 48;

/** The rules of a sudoku, two pixels wide, each moved by `shift(line, along)`. */
function drawRules(shift = () => 0) {
  const mask = new Uint8Array(SIZE * SIZE);
  for (let line = 0; line <= 9; line += 1) {
    for (let run = 0; run < SIZE; run += 1) {
      const at = Math.min(SIZE - 2, Math.max(0, Math.round(line * STEP + shift(line, run))));
      for (const wide of [0, 1]) {
        mask[(at + wide) * SIZE + run] = 1;
        mask[run * SIZE + at + wide] = 1;
      }
    }
  }
  return mask;
}

describe("measureLattice", () => {
  test("scores ten rules each way near 1", () => {
    expect(measureLattice(drawRules(), SIZE).score).toBeGreaterThan(0.95);
  });

  test("still finds rules that bend, which no straight row of pixels holds", () => {
    const bent = drawRules((line, run) => 8 * Math.sin((run / SIZE) * Math.PI * 2));
    expect(measureLattice(bent, SIZE).score).toBeGreaterThan(0.9);
  });

  test("scores a blank square and a filled one at 0", () => {
    expect(measureLattice(new Uint8Array(SIZE * SIZE), SIZE).score).toBe(0);
    // Every row of a filled block is dense, but no rule stands out from the paper.
    expect(measureLattice(new Uint8Array(SIZE * SIZE).fill(1), SIZE).score).toBeLessThan(0.3);
  });

  test("scores a texture low, however dense it is", () => {
    const mask = Uint8Array.from({ length: SIZE * SIZE }, (_, i) => ((i * 7919) % 10 < 5 ? 1 : 0));
    expect(measureLattice(mask, SIZE).score).toBeLessThan(0.3);
  });

  test("scores a box with nothing inside low", () => {
    const mask = new Uint8Array(SIZE * SIZE);
    for (let i = 0; i < SIZE; i += 1) for (const at of [i, (SIZE - 1) * SIZE + i, i * SIZE, i * SIZE + SIZE - 1]) mask[at] = 1;
    expect(measureLattice(mask, SIZE).score).toBeLessThan(0.35);
  });
});

describe("straighten", () => {
  test("leaves a straight grid alone", () => {
    const bend = straighten(measureLattice(drawRules(), SIZE), SIZE);
    const point = bend(200, 100);
    expect(Math.abs(point.x - 200)).toBeLessThan(2);
    expect(Math.abs(point.y - 100)).toBeLessThan(2);
  });

  test("follows the rules of a page that moved to one side", () => {
    const bend = straighten(measureLattice(drawRules(() => 7), SIZE), SIZE);
    const point = bend(STEP * 4, STEP * 4);
    expect(Math.abs(point.x - STEP * 4 - 7)).toBeLessThan(2);
    expect(Math.abs(point.y - STEP * 4 - 7)).toBeLessThan(2);
  });
});
