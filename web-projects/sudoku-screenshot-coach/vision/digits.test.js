import { describe, test, expect } from "bun:test";
import { toGray } from "./imaging.js";
import { findGrid } from "./detect.js";
import { MIN_CELL_CONTRAST, cellRegion, levelCell, readCell, readGrid, splitCell } from "./digits.js";
import { renderSudokuScreenshot } from "./testFixtures.js";

const PUZZLE =
  "530070000" + "600195000" + "098000060" + "800060003" + "400803001" + "700020006" + "060000280" + "000419005" + "000080079";
const DENSE = "123456789456789123789123456214365897365897214897214365531642978642978531978531642";

/** Read a rendered screenshot end to end and return the digits as one string. */
function readScreenshot(options) {
  const shot = renderSudokuScreenshot(options);
  const gray = toGray(shot.rgba, shot.width, shot.height);
  const found = findGrid(gray, shot.width, shot.height);
  expect(found).not.toBeNull();
  return { shot, found, result: readGrid(found.warped, found.warpSize) };
}

describe("cellRegion", () => {
  test("splits the flattened grid into 81 equal cells", () => {
    const region = cellRegion(0, 0, 432);
    expect(region.size).toBe(48);
    expect(region).toMatchObject({ x: 0, y: 0 });
    expect(cellRegion(8, 8, 432)).toMatchObject({ x: 384, y: 384, size: 48 });
  });
});

describe("splitCell", () => {
  /** The ink of a cell, or null when it holds a single shade. */
  const cellInkMask = (gray, size) => {
    const { cut, contrast } = splitCell(gray, size);
    return contrast < MIN_CELL_CONTRAST ? null : gray.map((value) => (value <= cut ? 1 : 0));
  };

  /** A square patch of one brightness, with a darker bar drawn in the middle. */
  function patch(background, barLevel, size = 32) {
    const gray = new Uint8ClampedArray(size * size).fill(background);
    if (barLevel !== null) {
      for (let y = 8; y < 24; y += 1) for (let x = 12; x < 20; x += 1) gray[y * size + x] = barLevel;
    }
    return gray;
  }

  const inkAt = (mask, size, x, y) => mask[y * size + x];

  test("marks a dark digit on a white cell", () => {
    const mask = cellInkMask(patch(240, 40), 32);
    expect(mask).not.toBeNull();
    expect(inkAt(mask, 32, 16, 16)).toBe(1); // inside the bar
    expect(inkAt(mask, 32, 2, 2)).toBe(0); // background
  });

  // The key case: an app paints a block of colour behind a digit to highlight
  // it. Thresholded against the whole page, part of that block reads as ink and
  // merges with the digit. Judged inside the cell, the block is background and
  // only the digit is ink. See adr/0005.
  test("marks only the digit when the cell sits on a block of colour", () => {
    const mask = cellInkMask(patch(176, 48), 32);
    expect(mask).not.toBeNull();
    expect(inkAt(mask, 32, 16, 16)).toBe(1); // the digit
    expect(inkAt(mask, 32, 2, 2)).toBe(0); // the block behind it is not ink
    let ink = 0;
    for (const value of mask) ink += value;
    expect(ink).toBe(16 * 8); // exactly the bar, nothing more
  });

  test("reports nothing for a cell of one flat colour", () => {
    expect(cellInkMask(patch(240, null), 32)).toBeNull(); // empty white cell
    expect(cellInkMask(patch(176, null), 32)).toBeNull(); // empty highlighted cell
    expect(cellInkMask(patch(60, null), 32)).toBeNull(); // empty dark cell
  });

  test("ignores the small brightness wobble a photo or a JPEG leaves behind", () => {
    const size = 32;
    const gray = new Uint8ClampedArray(size * size);
    for (let i = 0; i < gray.length; i += 1) gray[i] = 235 + ((i * 7) % 12);
    expect(cellInkMask(gray, size)).toBeNull();
  });

  test("finds a faint digit as long as it stands out from its background", () => {
    const mask = cellInkMask(patch(200, 120), 32);
    expect(mask).not.toBeNull();
    expect(inkAt(mask, 32, 16, 16)).toBe(1);
  });
});

describe("levelCell", () => {
  const size = 32;
  const slope = (extra = () => 0) =>
    Uint8ClampedArray.from({ length: size * size }, (_, i) => 120 + (i % size) * 3 + extra(i % size, Math.floor(i / size)));

  test("lays a cell with the edge of a shadow across it flat", () => {
    const flat = levelCell(slope(), size);
    expect(Math.max(...flat) - Math.min(...flat)).toBeLessThan(3);
  });

  test("keeps the digit when it takes the shadow out", () => {
    const flat = levelCell(slope((x, y) => (x > 13 && x < 18 && y > 6 && y < 26 ? -50 : 0)), size);
    expect(flat[16 * size + 15]).toBeLessThan(flat[16 * size + 3] - 35);
    expect(flat[16 * size + 15]).toBeLessThan(flat[16 * size + 28] - 35);
  });
});

describe("readCell", () => {
  /** A cell with a tall stroke in the middle, and perhaps a mark in the corner. */
  const cell = (mark) => {
    const size = 32;
    const gray = new Uint8ClampedArray(size * size).fill(240);
    for (let y = 6; y < 26; y += 1) for (let x = 15; x < 18; x += 1) gray[y * size + x] = 40;
    if (mark) for (let y = 6; y < 12; y += 1) for (let x = 6; x < 11; x += 1) gray[y * size + x] = 40;
    return readCell(gray, size, MIN_CELL_CONTRAST);
  };

  test("ignores ink that lies outside the shape it picked", () => {
    // A narrow digit such as a 1 leaves a wide space on both sides. A pencil mark
    // in that space must not reach the network: it once turned a 1 into a 4.
    expect([...cell(true).patch]).toEqual([...cell(false).patch]);
  });

  test("gives nothing for an empty cell", () => {
    expect(readCell(new Uint8ClampedArray(32 * 32).fill(240), 32, MIN_CELL_CONTRAST)).toBeNull();
  });
});

describe("readGrid", () => {
  test("reads every digit of a clean screenshot", () => {
    const { result } = readScreenshot({ puzzle: PUZZLE, clutter: false });
    expect(result.text).toBe(PUZZLE.replace(/0/g, "."));
  });

  test("reads the puzzle out of a cluttered screenshot", () => {
    const { result } = readScreenshot({ puzzle: PUZZLE, clutter: true });
    expect(result.text).toBe(PUZZLE.replace(/0/g, "."));
  });

  test("reads a full grid, with no cell mistaken for empty", () => {
    const { result } = readScreenshot({ puzzle: DENSE, clutter: true });
    expect(result.text).toBe(DENSE);
    expect(result.filled).toBe(81);
  });

  test("reads a light-on-dark screenshot", () => {
    const { result } = readScreenshot({ puzzle: PUZZLE, clutter: true, darkMode: true });
    expect(result.text).toBe(PUZZLE.replace(/0/g, "."));
  });

  test("reads a small puzzle inside a large screenshot", () => {
    const { result } = readScreenshot({
      puzzle: PUZZLE,
      cell: 30,
      originX: 380,
      originY: 260,
      width: 1000,
      height: 820,
      clutter: true,
    });
    expect(result.text).toBe(PUZZLE.replace(/0/g, "."));
  });

  test("marks every empty cell as empty and gives it no confidence", () => {
    const { result } = readScreenshot({ puzzle: ".".repeat(81), clutter: true });
    expect(result.text).toBe(".".repeat(81));
    expect(result.filled).toBe(0);
    for (const confidence of result.confidences) expect(confidence).toBe(0);
  });

  // A player's pencil marks are the hardest thing in a real screenshot: they are
  // digits, drawn in the same font, inside the cells. They are told apart by
  // size, so the reader measures the digits it can see and rejects anything much
  // shorter. See adr/0003.
  test("ignores the pencil marks a player writes in the corners", () => {
    const notes = {
      0: [5, 8],
      1: [8],
      9: [5, 7],
      20: [3, 6],
      21: [6],
      40: [2, 3],
      41: [6],
      60: [1, 8],
      75: [7],
      80: [1, 8],
    };
    const { result } = readScreenshot({ puzzle: PUZZLE, cell: 54, clutter: true, notes });
    expect(result.text).toBe(PUZZLE.replace(/0/g, "."));
  });

  test("ignores pencil marks that sit in the same cell as a digit", () => {
    // r1c1 holds a 5 in this puzzle; the marks around it must not change it.
    const { result } = readScreenshot({ puzzle: PUZZLE, cell: 54, clutter: false, notes: { 0: [2, 4] } });
    expect(result.text).toBe(PUZZLE.replace(/0/g, "."));
  });

  test("ignores the solid block an app paints on an empty selected cell", () => {
    const { result } = readScreenshot({ puzzle: PUZZLE, cell: 54, clutter: true, highlights: [2] });
    expect(result.text).toBe(PUZZLE.replace(/0/g, "."));
  });

  // An app highlights every cell holding the digit the player picked, so the
  // digit sits on a block of colour. Thresholded against the page, the block and
  // the digit merge into one shape that fills the cell, and the digit is lost.
  // See adr/0005.
  test("reads a digit that sits on a highlighted cell", () => {
    // r1c1 (5), r1c2 (3), r2c1 (6) and r5c1 (4) all hold digits in this puzzle.
    const { result } = readScreenshot({
      puzzle: PUZZLE,
      cell: 54,
      clutter: true,
      highlights: [0, 1, 9, 36],
    });
    expect(result.text).toBe(PUZZLE.replace(/0/g, "."));
  });

  test("reads highlighted and plain cells alike across a whole grid", () => {
    // Every cell that holds a 9 is highlighted, the way an app marks a picked digit.
    const highlights = [];
    for (let cell = 0; cell < 81; cell += 1) if (PUZZLE[cell] === "9") highlights.push(cell);
    const { result } = readScreenshot({ puzzle: PUZZLE, cell: 54, clutter: true, highlights });
    expect(result.text).toBe(PUZZLE.replace(/0/g, "."));
  });

  test("reports the chances behind every digit it reads", () => {
    const { result } = readScreenshot({ puzzle: PUZZLE, clutter: false });
    for (let cell = 0; cell < 81; cell += 1) {
      if (result.digits[cell] === 0) continue;
      expect(result.confidences[cell]).toBeGreaterThan(0);
      expect(result.chances[cell][result.digits[cell]]).toBe(Math.max(...result.chances[cell]));
    }
  });
});
