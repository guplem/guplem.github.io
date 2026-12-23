import { describe, test, expect } from "bun:test";
import { cellAt, formatBoard, parseBoard } from "./board.js";
import { photograph, renderSudokuScreenshot } from "./vision/testFixtures.js";
import { gridQuality, readPuzzleFromImage, repairReading } from "./recognize.js";

const PUZZLE =
  "530070000" + "600195000" + "098000060" + "800060003" + "400803001" + "700020006" + "060000280" + "000419005" + "000080079";

/**
 * Build the reading object the repair step consumes: every digit is near certain,
 * except the cells in `doubts`, which map a cell to `{digit: chance}`.
 */
function reading(text, doubts = {}) {
  const digits = parseBoard(text);
  const chances = Array.from(digits, (digit, cell) => {
    if (digit === 0 && !doubts[cell]) return null;
    const chance = new Float32Array(10).fill(1e-6);
    chance[digit] = 0.99;
    for (const [other, value] of Object.entries(doubts[cell] ?? {})) chance[other] = value;
    return chance;
  });
  return { digits, chances };
}

describe("readPuzzleFromImage", () => {
  test("reads a puzzle out of a screenshot that holds other things", () => {
    const shot = renderSudokuScreenshot({ puzzle: PUZZLE, clutter: true });
    const result = readPuzzleFromImage(shot.rgba, shot.width, shot.height);
    expect(result.ok).toBe(true);
    expect(formatBoard(result.digits, "0")).toBe(PUZZLE);
    expect(result.quad).toHaveLength(4);
    expect(result.warped).toHaveLength(result.warpSize * result.warpSize);
    expect(result.score).toBeGreaterThan(0.8);
  });

  test("reports the grid it found, so the page can draw it over the image", () => {
    const shot = renderSudokuScreenshot({ puzzle: PUZZLE, clutter: true });
    const result = readPuzzleFromImage(shot.rgba, shot.width, shot.height);
    expect(result.quad[0].x).toBeCloseTo(shot.origin.x, -1);
    expect(result.quad[0].y).toBeCloseTo(shot.origin.y, -1);
  });

  test("explains itself when the image holds no grid", () => {
    const width = 300;
    const height = 200;
    const rgba = new Uint8ClampedArray(width * height * 4).fill(255);
    const result = readPuzzleFromImage(rgba, width, height);
    expect(result.ok).toBe(false);
    expect(result.reason.length).toBeGreaterThan(10);
    expect(result.digits).toBeNull();
  });

  test("flags the cells it is least sure about", () => {
    const shot = renderSudokuScreenshot({ puzzle: PUZZLE, clutter: false });
    const result = readPuzzleFromImage(shot.rgba, shot.width, shot.height);
    expect(Array.isArray(result.uncertainCells)).toBe(true);
    for (const cell of result.uncertainCells) expect(result.digits[cell]).not.toBe(0);
  });
});

describe("a photo of a printed page", () => {
  const read = (options) => {
    const shot = renderSudokuScreenshot({ puzzle: PUZZLE, cell: 60, lineWidth: 1, clutter: true });
    const photo = photograph(shot, options);
    return formatBoard(readPuzzleFromImage(photo.rgba, photo.width, photo.height).digits ?? new Int8Array(81), "0");
  };
  const CASES = {
    "out of focus, with little contrast": { blur: 2, contrast: 0.35, noise: 5 },
    "with a shadow across it": { shadow: 0.6, blur: 1, noise: 4 },
    "on paper that bends": { bend: 14, blur: 1 },
    "taken at an angle": { lean: 0.35, turn: 8, blur: 1 },
    "stored on its side": { turn: 90, blur: 1 },
    "upside down": { turn: 180, blur: 1 },
    "with all of it at once": { turn: -12, lean: 0.2, bend: 8, blur: 1, contrast: 0.5, shadow: 0.4, noise: 4 },
  };
  for (const [name, options] of Object.entries(CASES)) {
    test(`reads one ${name}`, () => expect(read(options)).toBe(PUZZLE));
  }
});

describe("gridQuality", () => {
  test("rates a proper puzzle highest", () => {
    expect(gridQuality(parseBoard(PUZZLE))).toBe(2);
  });

  test("rates a grid with several solutions in the middle", () => {
    const board = parseBoard(PUZZLE);
    board[cellAt(0, 0)] = 0;
    board[cellAt(0, 2)] = 0;
    board[cellAt(1, 0)] = 0;
    board[cellAt(2, 1)] = 0;
    board[cellAt(2, 2)] = 0;
    expect(gridQuality(board)).toBeLessThan(2);
  });

  test("rates a broken grid lowest", () => {
    const board = parseBoard(PUZZLE);
    board[cellAt(0, 2)] = 5; // a second 5 in row 1
    expect(gridQuality(board)).toBe(0);
  });
});

describe("repairReading", () => {
  test("leaves a puzzle that already reads correctly alone", () => {
    const result = repairReading(reading(PUZZLE));
    expect(result.repaired).toBe(false);
    expect(result.repairs).toEqual([]);
    expect(formatBoard(result.digits, "0")).toBe(PUZZLE);
  });

  test("swaps a misread digit for the next most likely one that fits", () => {
    // r1c3 is a 4. Read as 5, it is a second 5 in row 1.
    const broken = parseBoard(PUZZLE);
    broken[cellAt(0, 2)] = 5;
    const result = repairReading(reading(formatBoard(broken, "0"), { [cellAt(0, 2)]: { 5: 0.6, 4: 0.3 } }));
    expect(result.repaired).toBe(true);
    expect(result.repairs).toEqual([{ cell: cellAt(0, 2), from: 5, to: 4 }]);
    expect(gridQuality(result.digits)).toBe(2);
  });

  test("blanks a mark that was most likely no digit at all", () => {
    const broken = parseBoard(PUZZLE);
    broken[cellAt(0, 2)] = 5;
    const result = repairReading(reading(formatBoard(broken, "0"), { [cellAt(0, 2)]: { 5: 0.5, 0: 0.4 } }));
    expect(result.repairs).toEqual([{ cell: cellAt(0, 2), from: 5, to: 0 }]);
  });

  test("fixes two misread digits at once", () => {
    const broken = parseBoard(PUZZLE);
    broken[cellAt(0, 0)] = 6; // a 5, now a second 6 in its box
    broken[cellAt(8, 8)] = 7; // a 9, now a second 7 in its row
    const doubts = { [cellAt(0, 0)]: { 6: 0.5, 5: 0.4 }, [cellAt(8, 8)]: { 7: 0.5, 9: 0.4 } };
    const result = repairReading(reading(formatBoard(broken, "0"), doubts));
    expect(formatBoard(result.digits, "0")).toBe(PUZZLE);
  });

  test("does not bend an unfinished puzzle into a unique one against the evidence", () => {
    // Few clues allow many answers, and every one of them was read clearly.
    const few = PUZZLE.slice(0, 27) + "0".repeat(54);
    expect(repairReading(reading(few)).repaired).toBe(false);
  });

  // A page filled in by hand gives many doubtful digits at once, more than a
  // search one change at a time can reach. The sure ones already fix the answer.
  test("settles many doubtful digits of a full page by the answer of the sure ones", () => {
    const answer = "534678912672195348198342567859761423426853791713924856961537284287419635345286179";
    const board = parseBoard(answer);
    const doubts = {};
    for (const cell of [2, 13, 24, 35, 46, 57, 68, 79]) {
      const right = board[cell];
      board[cell] = (right % 9) + 1;
      doubts[cell] = { [board[cell]]: 0.6, [right]: 0.2 };
    }
    const result = repairReading(reading(formatBoard(board, "0"), doubts));
    expect(formatBoard(result.digits, "0")).toBe(answer);
    expect(result.repairs).toHaveLength(8);
  });

  test("leaves a digit alone that the player clearly wrote wrong", () => {
    const answer = "534678912672195348198342567859761423426853791713924856961537284287419635345286179";
    const written = `9${answer.slice(1)}`; // r1c1 is a 5, and the page shows a clear 9
    expect(formatBoard(repairReading(reading(written)).digits, "0")).toBe(written);
  });

  test("gives up cleanly when nothing it tries helps", () => {
    // Every row filled with 1s: no small change can rescue this.
    const result = repairReading(reading("1".repeat(81)));
    expect(result.repaired).toBe(false);
    expect(result.digits).toEqual(new Int8Array(81).fill(1));
  });
});
