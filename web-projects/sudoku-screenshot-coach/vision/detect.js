// Finds the sudoku grid inside a screenshot that holds other things too.
//
// The idea: the grid lines of a sudoku touch each other, so the whole grid is
// one connected shape of ink. The search therefore labels every connected shape,
// keeps the ones that could be a square frame, and then proves which one is the
// puzzle by pulling it flat and looking for its lines (`lattice.js`). A header bar or a photo can
// be bigger than the puzzle, but only the puzzle has ten evenly spaced lines in
// both directions.
//
// Every step runs on plain typed arrays, so the detector is testable without a
// browser.

import { measureLattice, straighten } from "./lattice.js";
import { adaptiveThreshold, countInk, dilate, downscale, invertGray } from "./imaging.js";

/** Longest side the search works at. Bigger images are slow and no more accurate. */
export const WORK_MAX_DIM = 900;
/** Side of the flattened grid the rest of the pipeline reads. 9 cells of 48 px. */
export const WARP_SIZE = 432;
/**
 * Most of a sudoku is empty. A shape whose ink covers more than this share of
 * the flattened square is a block of colour, not a grid.
 */
const MAX_INK_SHARE = 0.5;

/**
 * The searches, one after the other, until one finds a clear grid. `locate` is
 * the threshold that finds shapes on the small image, and `judge` the one that
 * checks the rules of a candidate. An empty one is the normal threshold.
 *
 * The first finds a screenshot. The next ones look through a narrow window and
 * accept a small step in brightness, which finds the faint rules of a dark theme
 * and the grey hairlines of a newspaper. They also pick up more noise, so keep
 * them last. See adr/0005 and adr/0009.
 */
const FAINT = { radius: 8, tolerance: 4 };
const SEARCHES = [
  { locate: {}, judge: {} },
  { locate: {}, judge: FAINT },
  { locate: { radius: 12, tolerance: 5 }, judge: FAINT },
  { locate: { radius: 20, tolerance: 3 }, judge: { radius: 8, tolerance: 2.5 } },
];
/** A score that ends the search. */
const GOOD_SCORE = 0.93;
/** Points taken along each side of a shape. */
const SIDE_POINTS = 40;
/** Below this a candidate is not worth pulling into place. */
const REFINE_SCORE = 0.55;

/**
 * Group the ink into connected shapes, counting diagonal contact as connected.
 * @returns {{labels: Int32Array, components: Array<{id, count, minX, minY, maxX, maxY}>}}
 *   `labels` holds 0 for background and the component id, starting at 1, elsewhere.
 */
export function labelComponents(mask, width, height) {
  const labels = new Int32Array(width * height);
  const components = [];
  const stack = new Int32Array(width * height);
  let nextLabel = 0;

  for (let start = 0; start < mask.length; start += 1) {
    if (!mask[start] || labels[start] !== 0) continue;
    nextLabel += 1;
    let top = 0;
    stack[top] = start;
    top += 1;
    labels[start] = nextLabel;
    let count = 0;
    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;

    while (top > 0) {
      top -= 1;
      const index = stack[top];
      const x = index % width;
      const y = (index - x) / width;
      count += 1;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      for (let dy = -1; dy <= 1; dy += 1) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;
          const neighbour = ny * width + nx;
          if (!mask[neighbour] || labels[neighbour] !== 0) continue;
          labels[neighbour] = nextLabel;
          stack[top] = neighbour;
          top += 1;
        }
      }
    }
    components.push({ id: nextLabel, count, minX, minY, maxX, maxY });
  }
  return { labels, components };
}

/**
 * The four corners of a shape, clockwise from the top left.
 * The top-left corner is the pixel with the smallest x + y, the bottom-right the
 * largest, and the other two come from x - y. That holds for a square however it
 * is rotated a little, which is what a photographed or scrolled grid looks like.
 */
export function cornersOfComponent(labels, width, height, component) {
  let minSum = Infinity;
  let maxSum = -Infinity;
  let minDiff = Infinity;
  let maxDiff = -Infinity;
  let topLeft = null;
  let bottomRight = null;
  let bottomLeft = null;
  let topRight = null;

  for (let y = component.minY; y <= component.maxY; y += 1) {
    for (let x = component.minX; x <= component.maxX; x += 1) {
      if (labels[y * width + x] !== component.id) continue;
      const sum = x + y;
      const diff = x - y;
      if (sum < minSum) {
        minSum = sum;
        topLeft = { x, y };
      }
      if (sum > maxSum) {
        maxSum = sum;
        bottomRight = { x, y };
      }
      if (diff < minDiff) {
        minDiff = diff;
        bottomLeft = { x, y };
      }
      if (diff > maxDiff) {
        maxDiff = diff;
        topRight = { x, y };
      }
    }
  }
  if (!topLeft || !topRight || !bottomRight || !bottomLeft) return null;
  return [topLeft, topRight, bottomRight, bottomLeft];
}

/**
 * Solve the 3x3 projective transform that sends each `from` point to the
 * matching `to` point. Pass the flat square as `from` and the quad found in the
 * image as `to`, so the result maps an output pixel back to the pixel to sample.
 * More than four pairs give the transform that fits them all best.
 * @returns {Float64Array|null} nine numbers, row major, or null when the points
 *   are degenerate (three of them on one line).
 */
export function solveHomography(from, to) {
  let a = [];
  let b = [];
  for (let index = 0; index < from.length; index += 1) {
    const { x: u, y: v } = from[index];
    const { x, y } = to[index];
    a.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
    b.push(x);
    a.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
    b.push(y);
  }
  if (from.length > 4) {
    // More points than unknowns: solve for the least squared error.
    const rows = a;
    const sides = b;
    const sumOver = (value) => rows.reduce((sum, row, index) => sum + value(row, index), 0);
    a = Array.from({ length: 8 }, (_, i) => Array.from({ length: 8 }, (_, j) => sumOver((row) => row[i] * row[j])));
    b = Array.from({ length: 8 }, (_, i) => sumOver((row, index) => row[i] * sides[index]));
  }

  // Gaussian elimination with partial pivoting on the 8x8 system.
  for (let col = 0; col < 8; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < 8; row += 1) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
    if (Math.abs(a[pivot][col]) < 1e-9) return null;
    [a[col], a[pivot]] = [a[pivot], a[col]];
    [b[col], b[pivot]] = [b[pivot], b[col]];
    for (let row = 0; row < 8; row += 1) {
      if (row === col) continue;
      const factor = a[row][col] / a[col][col];
      if (factor === 0) continue;
      for (let k = col; k < 8; k += 1) a[row][k] -= factor * a[col][k];
      b[row] -= factor * b[col];
    }
  }

  const h = new Float64Array(9);
  for (let index = 0; index < 8; index += 1) h[index] = b[index] / a[index][index];
  h[8] = 1;
  return h;
}

/** Send one point through a transform. */
export function applyHomography(matrix, u, v) {
  const w = matrix[6] * u + matrix[7] * v + matrix[8];
  return {
    x: (matrix[0] * u + matrix[1] * v + matrix[2]) / w,
    y: (matrix[3] * u + matrix[4] * v + matrix[5]) / w,
  };
}

/** Read a pixel with bilinear blending, so the warp does not look blocky. */
function sampleBilinear(gray, width, height, x, y) {
  const cx = Math.min(width - 1, Math.max(0, x));
  const cy = Math.min(height - 1, Math.max(0, y));
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const x1 = Math.min(width - 1, x0 + 1);
  const y1 = Math.min(height - 1, y0 + 1);
  const fx = cx - x0;
  const fy = cy - y0;
  const top = gray[y0 * width + x0] * (1 - fx) + gray[y0 * width + x1] * fx;
  const bottom = gray[y1 * width + x0] * (1 - fx) + gray[y1 * width + x1] * fx;
  return top * (1 - fy) + bottom * fy;
}

/**
 * Pull the quad the transform describes into a flat square image of `size` pixels.
 * `edge` of those pixels on each side show what lies around the quad.
 */
export function warpGray(gray, width, height, matrix, size, edge = 0) {
  const out = new Uint8ClampedArray(size * size);
  for (let v = 0; v < size; v += 1) {
    for (let u = 0; u < size; u += 1) {
      const point = applyHomography(matrix, u + 0.5 - edge, v + 0.5 - edge);
      out[v * size + u] = Math.round(sampleBilinear(gray, width, height, point.x, point.y));
    }
  }
  return out;
}

/** Narrowest shape, width against height, that can be a sudoku seen at an angle. */
const MIN_RATIO = 0.45;

/** Reject a quad that cannot be a square, not even one seen at a sharp angle. */
function looksSquare(quad) {
  const sides = [0, 1, 2, 3].map((index) => {
    const a = quad[index];
    const b = quad[(index + 1) % 4];
    return Math.hypot(b.x - a.x, b.y - a.y);
  });
  const shortest = Math.min(...sides);
  const longest = Math.max(...sides);
  if (shortest < 24) return false;
  if (longest / shortest > 2.2) return false;
  // The two diagonals of a square stay close to equal.
  const d1 = Math.hypot(quad[2].x - quad[0].x, quad[2].y - quad[0].y);
  const d2 = Math.hypot(quad[3].x - quad[1].x, quad[3].y - quad[1].y);
  return Math.max(d1, d2) / Math.min(d1, d2) <= 1.8;
}

const FLAT_SQUARE = (size) => [
  { x: 0, y: 0 },
  { x: size, y: 0 },
  { x: size, y: size },
  { x: 0, y: size },
];

/** Pixels of the picture to look at around the flattened grid. */
const EDGE = 16;

/** Flatten one candidate and measure how much of a sudoku it holds. */
function judgeQuad(quad, full, warpSize, { radius, tolerance }) {
  const matrix = solveHomography(FLAT_SQUARE(warpSize), quad);
  if (!matrix) return null;
  const size = warpSize + EDGE * 2;
  const warped = warpGray(full.gray, full.width, full.height, matrix, size, EDGE);
  const mask = adaptiveThreshold(warped, size, size, radius, tolerance);
  const lattice = measureLattice(mask, size, EDGE);
  // A filled block has ink in every row, so it would pass for a rule everywhere.
  const score = countInk(mask) / mask.length > MAX_INK_SHARE ? 0 : lattice.score;
  return { quad, matrix, lattice, score };
}

/**
 * The corners as the four sides of a shape see them, clockwise from the top left.
 * A finger or a shadow on one side of the grid joins its outline and drags a
 * corner with it. So each side is the straight line that most of the outermost
 * ink agrees on, and the corners are where those lines cross. It works for a grid
 * that is not turned far; `cornersOfComponent` covers the rest.
 */
export function cornersBySides(labels, width, component) {
  const { id, minX, maxX, minY, maxY } = component;
  const isInk = (x, y) => labels[y * width + x] === id;
  /** Outermost ink along one side, as [position along the side, depth] pairs. */
  const outline = (length, depthLength, at) => {
    const points = [];
    for (let k = 0; k <= SIDE_POINTS; k += 1) {
      const along = Math.round((k / SIDE_POINTS) * length);
      for (let depth = 0; depth < depthLength / 3; depth += 1) {
        if (!at(along, depth)) continue;
        points.push([along, depth]);
        break;
      }
    }
    return points;
  };
  /** The line depth = a + b * along that most points agree on. */
  const agree = (points, tolerance) => {
    let best = { votes: 0, a: 0, b: 0 };
    for (let i = 0; i < points.length; i += 1) {
      for (let j = i + 6; j < points.length; j += 1) {
        const b = (points[j][1] - points[i][1]) / (points[j][0] - points[i][0]);
        const a = points[i][1] - b * points[i][0];
        let votes = 0;
        for (const [along, depth] of points) if (Math.abs(a + b * along - depth) <= tolerance) votes += 1;
        if (votes > best.votes) best = { votes, a, b };
      }
    }
    return best;
  };
  const w = maxX - minX;
  const h = maxY - minY;
  const tolerance = Math.max(1.5, Math.min(w, h) * 0.008);
  const top = agree(outline(w, h, (along, depth) => isInk(minX + along, minY + depth)), tolerance);
  const bottom = agree(outline(w, h, (along, depth) => isInk(minX + along, maxY - depth)), tolerance);
  const left = agree(outline(h, w, (along, depth) => isInk(minX + depth, minY + along)), tolerance);
  const right = agree(outline(h, w, (along, depth) => isInk(maxX - depth, minY + along)), tolerance);
  if (Math.min(top.votes, bottom.votes, left.votes, right.votes) < 6) return null;
  /** Where y = p + q * x meets x = r + s * y. */
  const cross = (p, q, r, s) => {
    const x = (r + s * p) / (1 - s * q);
    return { x: minX + x, y: minY + p + q * x };
  };
  return [
    cross(top.a, top.b, left.a, left.b),
    cross(top.a, top.b, w - right.a, -right.b),
    cross(h - bottom.a, -bottom.b, w - right.a, -right.b),
    cross(h - bottom.a, -bottom.b, left.a, left.b),
  ];
}

/** How many times to pull the corners into place. */
const REFINE_ROUNDS = 4;

/**
 * Move the corners to where the rules say they are.
 * The corners come from the outline of one shape, and a shadow or a letter that
 * touches the outline pulls them away. The hundred crossings inside the grid
 * outvote one bad corner.
 */
function refineQuad(candidate, full, warpSize, rules) {
  let best = candidate;
  for (let round = 0; round < REFINE_ROUNDS; round += 1) {
    const bend = straighten(best.lattice, warpSize);
    const flat = [];
    const real = [];
    for (let row = 0; row <= 9; row += 1) {
      for (let col = 0; col <= 9; col += 1) {
        const point = bend((col * warpSize) / 9, (row * warpSize) / 9);
        flat.push({ x: col / 9, y: row / 9 });
        real.push(applyHomography(best.matrix, point.x, point.y));
      }
    }
    const fit = solveHomography(flat, real);
    if (!fit) break;
    const quad = FLAT_SQUARE(1).map(({ x, y }) => applyHomography(fit, x, y));
    const next = judgeQuad(quad, full, warpSize, rules);
    if (!next || next.score < best.score) break;
    best = { ...best, ...next };
  }
  return best;
}

/** Two candidates score alike when they sit this close. */
const SCORE_TIE = 0.02;

/**
 * Is this candidate a better grid than the one held so far?
 * A clearly higher score wins. When two scores are alike, the larger region
 * wins: a small patch of texture can imitate a grid once it is blown up to the
 * flattened square, and the real puzzle is the biggest thing that looks like one.
 */
function isBetter(candidate, best) {
  if (!best) return true;
  if (candidate.score > best.score + SCORE_TIE) return true;
  if (best.score > candidate.score + SCORE_TIE) return false;
  return candidate.area > best.area;
}

/**
 * Try one polarity and one amount of gap-closing, and return the best quad.
 *
 * Candidates are located on the small working image, because labelling every
 * connected shape is the expensive step. Each candidate is then scored on a warp
 * taken from the FULL-resolution image. That split matters: a hairline rule does
 * not survive the downscale, so a score measured on the small image misses real
 * grids. See adr/0005.
 *
 * @param {{gray, width, height, back}} work the downscaled image; `back` maps
 *   a working coordinate to a full-resolution one
 * @param {{gray, width, height}} full the image at its own resolution
 * @param {{locate: object, judge: object}} search one entry of `SEARCHES`
 */
function searchOnce(work, full, dilateRadius, warpSize, search) {
  const { gray, width, height } = work;
  const ink = adaptiveThreshold(gray, width, height, search.locate.radius, search.locate.tolerance);
  const mask = dilate(ink, width, height, dilateRadius);
  const { labels, components } = labelComponents(mask, width, height);
  const minSide = Math.max(30, Math.round(Math.min(width, height) * 0.08));

  const candidates = components
    .filter((component) => {
      const boxWidth = component.maxX - component.minX + 1;
      const boxHeight = component.maxY - component.minY + 1;
      if (boxWidth < minSide || boxHeight < minSide) return false;
      const ratio = boxWidth / boxHeight;
      return ratio > MIN_RATIO && ratio < 1 / MIN_RATIO;
    })
    .sort((a, b) => (b.maxX - b.minX) * (b.maxY - b.minY) - (a.maxX - a.minX) * (a.maxY - a.minY))
    .slice(0, 12);

  let best = null;
  for (const component of candidates) {
    const area = (component.maxX - component.minX + 1) * (component.maxY - component.minY + 1);
    for (const corners of [cornersOfComponent(labels, width, height, component), cornersBySides(labels, width, component)]) {
      if (!corners || !looksSquare(corners)) continue;
      // Move the corners to full-resolution coordinates before warping.
      const quad = corners.map((corner) => ({ x: corner.x * work.back, y: corner.y * work.back }));
      const judged = judgeQuad(quad, full, warpSize, search.judge);
      if (!judged) continue;
      const candidate = { ...judged, area, search };
      if (isBetter(candidate, best)) best = candidate;
      if (judged.score >= GOOD_SCORE) break;
    }
  }
  return best;
}

/** The best candidate over both polarities and every amount of gap-closing. */
function searchPolarities(small, back, original, warpSize, search) {
  let best = null;
  for (const inverted of [false, true]) {
    // A light grid on a dark page becomes a dark grid on a light page.
    const work = {
      gray: inverted ? invertGray(small.data) : small.data,
      width: small.width,
      height: small.height,
      back,
    };
    const full = { ...original, gray: inverted ? invertGray(original.gray) : original.gray };
    for (const dilateRadius of [0, 1, 2]) {
      const found = searchOnce(work, full, dilateRadius, warpSize, search);
      if (found && isBetter(found, best)) best = { ...found, inverted };
      // A perfect score cannot be beaten, so stop early.
      if (best && best.score >= 1) return best;
    }
  }
  return best;
}

/**
 * Find the sudoku grid in a grayscale image.
 * @param {Uint8ClampedArray} gray brightness of every pixel
 * @param {number} width
 * @param {number} height
 * @param {{warpSize?: number, minScore?: number, maxDim?: number}} [options]
 * @returns {{quad: Array<{x,y}>, score: number, warped: Uint8ClampedArray,
 *   warpSize: number, inverted: boolean}|null}
 *   `quad` is in the coordinates of the image that was passed in. `warped` is the
 *   grid pulled flat, ready for the digit reader. Null means nothing scored well
 *   enough to call a grid.
 */
export function findGrid(gray, width, height, options = {}) {
  const { warpSize = WARP_SIZE, minScore = 0.75, maxDim = WORK_MAX_DIM } = options;
  const small = downscale(gray, width, height, maxDim);
  const back = 1 / small.scale;

  let best = null;
  for (const search of SEARCHES) {
    const found = searchPolarities(small, back, { gray, width, height }, warpSize, search);
    if (found && isBetter(found, best)) best = found;
    if (best && best.score >= GOOD_SCORE) break;
  }

  if (!best || best.score < REFINE_SCORE) return null;
  const source = best.inverted ? invertGray(gray) : gray;
  best = refineQuad(best, { gray: source, width, height }, warpSize, best.search.judge);
  if (best.score < minScore) return null;

  // Read the picture once more, along the bent rules this time.
  const bend = straighten(best.lattice, warpSize);
  const warped = new Uint8ClampedArray(warpSize * warpSize);
  for (let v = 0; v < warpSize; v += 1) {
    for (let u = 0; u < warpSize; u += 1) {
      const flat = bend(u + 0.5, v + 0.5);
      const point = applyHomography(best.matrix, flat.x, flat.y);
      warped[v * warpSize + u] = Math.round(sampleBilinear(source, width, height, point.x, point.y));
    }
  }
  return { quad: best.quad, score: best.score, warped, warpSize, inverted: best.inverted };
}

/** Turn a square picture a quarter turn clockwise. */
export function turnSquare(square, size) {
  const out = new Uint8ClampedArray(square.length);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) out[x * size + (size - 1 - y)] = square[y * size + x];
  }
  return out;
}
