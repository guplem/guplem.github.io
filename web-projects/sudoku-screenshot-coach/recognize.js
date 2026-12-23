// Screenshot in, puzzle out.
//
// This module joins the three vision steps into one call, and then does
// something a plain reader cannot: it checks the answer against the rules of
// sudoku. A misread digit usually breaks the grid, and the rules point straight
// at the cell the reader was least sure about. That check turns "the tool read a
// 5 instead of a 6" from a silent wrong answer into a fixed one.

import { CELL_COUNT, cloneBoard, isConsistent } from "./board.js";
import { DEFAULT_LANGUAGE, t } from "./i18n.js";
import { countSolutions, solve } from "./solver.js";
import { findGrid, turnSquare } from "./vision/detect.js";
import { readGrid } from "./vision/digits.js";
import { toGray } from "./vision/imaging.js";

/** Below this, a reading is worth a second look and gets flagged in the UI. */
export const LOW_CONFIDENCE = 0.18;

/**
 * How well a grid holds up against the rules.
 * @returns {number} 2 when exactly one solution exists, 1 when several do,
 *   0 when the grid breaks a rule or cannot be completed at all.
 */
export function gridQuality(board) {
  if (!isConsistent(board)) return 0;
  const count = countSolutions(board, 2);
  if (count === 0) return 0;
  return count === 1 ? 2 : 1;
}

/** Most changes to look at, and most grids to solve, before giving up. */
const MAX_TRIALS = 4000;
const MAX_CHECKS = 150;
/** How many cells one repair may change. */
const MAX_CHANGES = 4;
/**
 * The most a repair may go against the reader. The number is a sum of
 * logarithms: 3 means that the reader found the change twenty times less likely
 * than what it read, 7 a thousand times. A grid that breaks the rules is wrong
 * for sure, so it may go further. A grid with several answers may just be unfinished,
 * so only a near tie may change it.
 */
const MAX_COST_BROKEN = 7;
const MAX_COST_LOOSE = 3;

/** Share of the marks that must agree with an answer before it settles the rest. */
const MIN_AGREEMENT = 0.8;
/** Fewest marks for that share to mean anything. */
const MIN_MARKS = 30;
/** A digit less likely than this is not what the page says, whatever the answer is. */
const MIN_CHANCE = 0.001;

/**
 * Settle the doubtful digits by the answer that the sure ones lead to.
 *
 * A page filled in by hand can hold ten doubtful digits. The clearest digits are
 * taken as clues, one by one, until only one answer is left. When most of the
 * page agrees with that answer, it decides the doubtful cells. A digit that was
 * read clearly stays as it is, even when it is wrong: then the player wrote it
 * wrong, and the coach must say so instead of hiding it.
 * @returns {Array<{cell, from, to}>} the changes, or an empty list
 */
function settleByAnswer({ digits, chances }) {
  const marks = [];
  digits.forEach((digit, cell) => {
    if (digit !== 0) marks.push({ cell, digit, chance: chances[cell][digit] });
  });
  if (marks.length < MIN_MARKS) return [];
  marks.sort((a, b) => b.chance - a.chance);

  let clues = new Int8Array(CELL_COUNT);
  let unique = false;
  for (const { cell, digit } of marks) {
    const next = cloneBoard(clues);
    next[cell] = digit;
    const quality = gridQuality(next);
    if (quality === 0) continue; // it contradicts the clearer ones
    clues = next;
    unique = quality === 2;
    if (unique) break;
  }
  if (!unique) return [];

  const answer = solve(clues);
  const agreeing = marks.filter(({ cell, digit }) => answer[cell] === digit).length;
  if (agreeing / marks.length < MIN_AGREEMENT) return [];
  return marks
    .filter(({ cell, digit }) => answer[cell] !== digit && chances[cell][answer[cell]] >= MIN_CHANCE)
    .map(({ cell, digit }) => ({ cell, from: digit, to: answer[cell] }));
}

/**
 * Try to fix a reading that breaks the rules.
 *
 * The reader gives a chance to every digit in every cell. A change costs as much
 * as it goes against those chances. The search walks through sets of changes from
 * the cheapest up, and keeps the first one that makes a proper puzzle. So it finds
 * the most likely grid that obeys the rules, even when two digits are wrong.
 *
 * @param {{digits: Int8Array, chances: Array<Float32Array|null>}} reading
 * @returns {{digits: Int8Array, repaired: boolean, repairs: Array<{cell, from, to}>, quality: number}}
 */
export function repairReading({ digits, chances }) {
  const original = cloneBoard(digits);
  const startQuality = gridQuality(original);
  const untouched = { digits: original, repaired: false, repairs: [], quality: startQuality };
  if (startQuality === 2) return untouched;

  const settled = settleByAnswer({ digits, chances });
  if (settled.length > 0) {
    const board = cloneBoard(original);
    for (const { cell, to } of settled) board[cell] = to;
    return { digits: board, repaired: true, repairs: settled, quality: gridQuality(board) };
  }

  const maxCost = startQuality === 0 ? MAX_COST_BROKEN : MAX_COST_LOOSE;
  const changes = [];
  chances.forEach((chance, cell) => {
    if (!chance) return;
    chance.forEach((value, digit) => {
      if (digit === original[cell]) return;
      const cost = Math.log(chance[original[cell]] / (value + 1e-7));
      if (cost <= maxCost) changes.push({ cell, from: original[cell], to: digit, cost: Math.max(0, cost) });
    });
  });
  changes.sort((a, b) => a.cost - b.cost);

  // Every set of changes, cheapest first. A set grows in two ways: add the next
  // change, or swap its last change for the next one. That reaches each set once.
  const queue = [];
  const push = (picks) => {
    const cost = picks.reduce((sum, index) => sum + changes[index].cost, 0);
    if (cost > maxCost) return;
    let at = queue.length;
    while (at > 0 && queue[at - 1].cost < cost) at -= 1;
    queue.splice(at, 0, { picks, cost });
  };
  if (changes.length > 0) push([0]);

  let best = untouched;
  let checks = 0;
  for (let trial = 0; trial < MAX_TRIALS && checks < MAX_CHECKS && queue.length > 0; trial += 1) {
    const { picks } = queue.pop();
    const last = picks[picks.length - 1];
    if (last + 1 < changes.length) {
      push([...picks.slice(0, -1), last + 1]);
      if (picks.length < MAX_CHANGES) push([...picks, last + 1]);
    }
    const repairs = picks.map((index) => changes[index]);
    if (new Set(repairs.map(({ cell }) => cell)).size < repairs.length) continue;
    const board = cloneBoard(original);
    for (const { cell, to } of repairs) board[cell] = to;
    if (!isConsistent(board)) continue;
    checks += 1;
    const quality = gridQuality(board);
    if (quality <= best.quality) continue;
    best = { digits: board, repaired: true, repairs: repairs.map(({ cell, from, to }) => ({ cell, from, to })), quality };
    if (quality === 2) break;
  }
  return best;
}

/** A photo is turned only when another side up reads better by this much. */
const TURN_LEAD = 0.1;

/**
 * Read a flattened grid whichever way up it is.
 * A phone often stores a photo on its side. The digits say which side is up: the
 * network finds few digits in a grid that lies on its side.
 */
function readAnyWayUp(square, size) {
  let best = { warped: square, reading: readGrid(square, size), turns: 0 };
  let turned = square;
  for (let turns = 1; turns < 4; turns += 1) {
    turned = turnSquare(turned, size);
    const reading = readGrid(turned, size);
    if (reading.certainty > best.reading.certainty + TURN_LEAD) best = { warped: turned, reading, turns };
  }
  return best;
}

/**
 * Read a puzzle out of a screenshot.
 * @param {Uint8ClampedArray} rgba the raw pixels, four bytes per pixel
 * @param {number} width
 * @param {number} height
 * @returns {{ok: boolean, reason?: string, digits: Int8Array|null, text: string,
 *   confidences: Float32Array|null, uncertainCells: number[], repairs: Array,
 *   quad: Array|null, warped: Uint8ClampedArray|null, warpSize: number, score: number,
 *   inverted: boolean, filled: number}}
 */
export function readPuzzleFromImage(rgba, width, height, lang = DEFAULT_LANGUAGE) {
  const empty = {
    ok: false,
    digits: null,
    text: "",
    confidences: null,
    uncertainCells: [],
    repairs: [],
    quad: null,
    warped: null,
    warpSize: 0,
    score: 0,
    inverted: false,
    filled: 0,
  };

  const gray = toGray(rgba, width, height);
  const found = findGrid(gray, width, height);
  if (!found) {
    return {
      ...empty,
      reason: t(lang, "read.noGrid"),
    };
  }

  const { warped, reading } = readAnyWayUp(found.warped, found.warpSize);
  const repair = repairReading(reading);

  const uncertainCells = [];
  for (let cell = 0; cell < CELL_COUNT; cell += 1) {
    if (repair.digits[cell] !== 0 && (reading.confidences[cell] ?? 0) < LOW_CONFIDENCE) uncertainCells.push(cell);
  }

  let text = "";
  for (let cell = 0; cell < CELL_COUNT; cell += 1) text += repair.digits[cell] === 0 ? "." : String(repair.digits[cell]);
  let filled = 0;
  for (let cell = 0; cell < CELL_COUNT; cell += 1) if (repair.digits[cell] !== 0) filled += 1;

  return {
    ok: true,
    digits: repair.digits,
    text,
    confidences: reading.confidences,
    uncertainCells,
    repairs: repair.repairs,
    quality: repair.quality,
    quad: found.quad,
    warped,
    warpSize: found.warpSize,
    score: found.score,
    inverted: found.inverted,
    filled,
  };
}
