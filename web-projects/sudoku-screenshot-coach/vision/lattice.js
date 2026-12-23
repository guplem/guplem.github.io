// Finds the ten by ten crossings of a sudoku inside a flattened square, and
// straightens the square so that every crossing sits where it should.
//
// Four corners flatten a flat page. A newspaper on a table is not flat: its
// rules bend, so one straight row of pixels never holds a whole rule. This
// module looks at each rule one cell at a time. The 180 short pieces answer two
// questions: is this a sudoku at all, and where does the paper bend? See
// adr/0009.

/** Lines of a sudoku in each direction. */
const LINES = 10;
/** Share of a piece of rule that must be ink. */
const PIECE_DENSITY = 0.6;
/** How much denser than the paper beside it a piece must be. */
const PIECE_LEAD = 0.35;
/** Where "beside" is, as a share of a cell. */
const BESIDE = 0.17;
/** How far a piece may sit from its place, as a share of a cell. */
const REACH = 0.27;

/** Grow the ink one pixel across the rule, so that a slanted piece still reads as dense. */
function thicken(mask, size, across) {
  const out = new Uint8Array(mask.length);
  for (let index = 0; index < mask.length; index += 1) {
    if (mask[index] || mask[index - across] || mask[index + across]) out[index] = 1;
  }
  return out;
}

/**
 * Look for the piece of rule `line` that runs along cell `along`.
 * @returns {{offset: number, density: number}} how far from its place the
 *   densest row of ink sits, and how dense it is. Near ones win a tie.
 */
function findPiece(mask, size, margin, line, along, horizontal) {
  const step = (size - margin * 2) / 9;
  const reach = Math.round(step * REACH);
  const inset = Math.round(step * 0.12);
  const from = margin + Math.round(along * step) + inset;
  const to = margin + Math.round((along + 1) * step) - inset;
  const densityAt = (offset) => {
    const at = margin + Math.round(line * step) + offset;
    if (at < 0 || at >= size) return 0;
    let ink = 0;
    for (let run = from; run < to; run += 1) ink += horizontal ? mask[at * size + run] : mask[run * size + at];
    return ink / (to - from);
  };
  const beside = Math.round(step * BESIDE);
  let best = { offset: 0, density: 0 };
  let bestScore = -1;
  for (let offset = -reach; offset <= reach; offset += 1) {
    const density = densityAt(offset);
    const score = density - Math.abs(offset) * 0.004;
    if (score > bestScore) {
      bestScore = score;
      best = { offset, density };
    }
  }
  // Text and texture are dense everywhere. A rule has clean paper beside it.
  const around = (densityAt(best.offset - beside) + densityAt(best.offset + beside)) / 2;
  if (best.density - around < PIECE_LEAD) best.density = 0;
  return best;
}

/**
 * Measure the 180 pieces of rule in a flattened square.
 * @param {Uint8Array} mask 1 where there is ink
 * @param {number} size side of the square
 * @param {number} [margin] pixels of the picture kept outside the sudoku on each
 *   side, so that a rule just past a badly placed corner can still be found
 * @returns {{score: number, rows: Array, cols: Array}} `score` is the share of
 *   the pieces that are there, from 0 to 1. `rows[line][cell]` and
 *   `cols[line][cell]` hold the offset of each piece, or null when it is missing.
 */
export function measureLattice(mask, size, margin = 0) {
  const forRows = thicken(mask, size, size);
  const forCols = thicken(mask, size, 1);
  let found = 0;
  const measure = (thick, horizontal) =>
    Array.from({ length: LINES }, (_, line) =>
      Array.from({ length: 9 }, (_, along) => {
        const piece = findPiece(thick, size, margin, line, along, horizontal);
        if (piece.density < PIECE_DENSITY) return null;
        found += 1;
        return piece.offset;
      })
    );
  const rows = measure(forRows, true);
  const cols = measure(forCols, false);
  return { score: found / (LINES * 9 * 2), rows, cols };
}

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length === 0 ? 0 : sorted[Math.floor(sorted.length / 2)];
};

/**
 * The offset of one direction at every crossing.
 * Paper bends gently, so each crossing takes the middle value of the pieces
 * around it. One piece that locked onto a digit or a crease cannot move it.
 */
function smoothOffsets(pieces) {
  return Array.from({ length: LINES }, (_, line) =>
    Array.from({ length: LINES }, (_, crossing) => {
      const near = [];
      for (let l = line - 1; l <= line + 1; l += 1) {
        for (let along = crossing - 2; along <= crossing + 1; along += 1) {
          const offset = pieces[l]?.[along];
          if (offset === null || offset === undefined) continue;
          // The pieces of the line itself count double.
          near.push(offset);
          if (l === line) near.push(offset);
        }
      }
      return median(near);
    })
  );
}

/**
 * A function that sends a point of the straight square to the bent one.
 * @param {{rows: Array, cols: Array}} lattice the result of `measureLattice`
 * @param {number} size side of the square
 * @returns {(u: number, v: number) => {x: number, y: number}}
 */
export function straighten(lattice, size) {
  const step = size / 9;
  const dy = smoothOffsets(lattice.rows); // [row line][column crossing]
  const dx = smoothOffsets(lattice.cols); // [column line][row crossing]
  return (u, v) => {
    const col = Math.min(8, Math.max(0, Math.floor(u / step)));
    const row = Math.min(8, Math.max(0, Math.floor(v / step)));
    const fx = u / step - col;
    const fy = v / step - row;
    const blend = (a, b, c, d) => (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
    return {
      x: u + blend(dx[col][row], dx[col + 1][row], dx[col][row + 1], dx[col + 1][row + 1]),
      y: v + blend(dy[row][col], dy[row][col + 1], dy[row + 1][col], dy[row + 1][col + 1]),
    };
  };
}
