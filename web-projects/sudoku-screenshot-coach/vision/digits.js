// Reads the 81 digits out of a grid that `detect.js` has pulled flat.
//
// Each cell is judged on its own: split it into ink and paper, take the shape
// that could be a digit, and hand a small picture of it to the network in
// `digitNet.js`. The network answers with a chance for every digit, and for "not
// a digit", which the repair step in `recognize.js` needs as much as the answer.

import { labelComponents } from "./detect.js";
import { PATCH_SIZE, digitChances } from "./digitNet.js";

/** Share of the cell trimmed off each edge, to drop the grid lines. */
export const CELL_MARGIN = 0.13;
/**
 * A digit fills a good part of its cell. Measured on real screenshots, a digit
 * stands about seven tenths as tall as the trimmed cell and a pencil mark about
 * three tenths, so a shape below this share of the cell is not a digit.
 */
export const MIN_DIGIT_HEIGHT_OF_CELL = 0.31;
/**
 * A digit is also close in height to the other digits of the same grid. This is
 * the share of the measured digit height a shape must reach. It carries grids
 * whose digits are drawn small, where the fixed share above is too generous.
 */
export const MIN_DIGIT_HEIGHT_OF_REFERENCE = 0.55;
/**
 * How far apart the two brightness groups of a cell must sit before the darker
 * one counts as ink. Below this the cell holds one shade with a little wobble,
 * which is an empty cell, plain or highlighted. This is enough on a screen.
 */
export const MIN_CELL_CONTRAST = 45;
/**
 * A blurred or badly lit photo has far less contrast, so the limit follows the
 * grid: this share of what its clearest cells show, and never below the noise.
 */
const MIN_CONTRAST_OF_REFERENCE = 0.3;
const MIN_PHOTO_CONTRAST = 10;

/**
 * How likely a digit must be before the cell holds it. It is below a half on
 * purpose: a thin 1 often reads as "perhaps not a digit", and a mark in an empty
 * cell seldom gets this far. Measured on real photos and app screenshots: lower
 * lets stains in, higher loses thin digits.
 */
const MIN_DIGIT_CHANCE = 0.25;

/** Thickest leftover of a rule at the edge of a trimmed cell, as a share of it. */
const RULE_LEFTOVER = 0.16;

/** Where one cell sits inside the flattened grid. */
export function cellRegion(row, col, warpSize) {
  const size = warpSize / 9;
  return { x: Math.round(col * size), y: Math.round(row * size), size: Math.round(size) };
}

/** How many times to fit the light over a cell, dropping the ink each time. */
const LIGHT_ROUNDS = 3;

/**
 * Take the slope of the light out of one cell.
 *
 * The edge of a shadow makes one side of a cell darker than the other, and the
 * step between the two sides can be bigger than the step between ink and paper.
 * So the brightness of the paper is fitted as a tilted plane, and the cell is
 * laid flat. A cell of a screenshot has no slope, so it stays as it is.
 */
export function levelCell(gray, size) {
  const middle = (size - 1) / 2;
  let plane = [0, 0, -Infinity]; // slope across, slope down, height in the middle
  for (let round = 0; round < LIGHT_ROUNDS; round += 1) {
    let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0, sz = 0, sxz = 0, syz = 0;
    for (let index = 0; index < gray.length; index += 1) {
      const x = (index % size) - middle;
      const y = Math.floor(index / size) - middle;
      const z = gray[index];
      // Ink sits below the plane. Leave it out, so that only paper is fitted.
      if (z < plane[0] * x + plane[1] * y + plane[2] - 2) continue;
      n += 1;
      sx += x;
      sy += y;
      sz += z;
      sxx += x * x;
      sxy += x * y;
      syy += y * y;
      sxz += x * z;
      syz += y * z;
    }
    if (n < size) break;
    // Two unknown slopes, after the means are taken out.
    const xx = sxx - (sx * sx) / n;
    const xy = sxy - (sx * sy) / n;
    const yy = syy - (sy * sy) / n;
    const xz = sxz - (sx * sz) / n;
    const yz = syz - (sy * sz) / n;
    const det = xx * yy - xy * xy;
    if (Math.abs(det) < 1e-6) break;
    const a = (xz * yy - yz * xy) / det;
    const b = (yz * xx - xz * xy) / det;
    plane = [a, b, (sz - a * sx - b * sy) / n];
  }
  return gray.map((z, index) => z - plane[0] * ((index % size) - middle) - plane[1] * (Math.floor(index / size) - middle));
}

/**
 * Find the brightness that splits one cell into ink and paper, judging it
 * against itself.
 *
 * The cut is Otsu's: the brightness that best separates the pixels of the cell
 * into two groups. Judging the cell on its own is what makes a highlighted cell
 * readable. An app paints a block of colour behind a digit, and a threshold
 * taken over the whole page marks part of that block as ink, where it merges
 * with the digit into one shape that fills the cell. Inside the cell the block
 * is simply the background, and only the digit is ink. See adr/0005.
 *
 * @param {Uint8ClampedArray} gray the brightness of every pixel of the cell
 * @param {number} size the side of the square patch
 * @returns {{cut: number, dark: number, light: number, contrast: number}} the
 *   last darkest level that is ink, the mean of each group, and their distance
 */
export function splitCell(gray, size) {
  const total = size * size;
  const histogram = new Uint32Array(256);
  for (let index = 0; index < total; index += 1) histogram[gray[index]] += 1;

  let sum = 0;
  for (let level = 0; level < 256; level += 1) sum += level * histogram[level];

  let darkCount = 0;
  let darkSum = 0;
  let bestSpread = -1;
  let cut = 0;
  let darkMean = 0;
  let lightMean = 0;
  for (let level = 0; level < 256; level += 1) {
    darkCount += histogram[level];
    if (darkCount === 0) continue;
    const lightCount = total - darkCount;
    if (lightCount === 0) break;
    darkSum += level * histogram[level];
    const meanDark = darkSum / darkCount;
    const meanLight = (sum - darkSum) / lightCount;
    // Otsu: the cut that pushes the two group means furthest apart.
    const spread = darkCount * lightCount * (meanDark - meanLight) ** 2;
    if (spread > bestSpread) {
      bestSpread = spread;
      cut = level;
      darkMean = meanDark;
      lightMean = meanLight;
    }
  }

  return { cut, dark: darkMean, light: lightMean, contrast: bestSpread < 0 ? 0 : lightMean - darkMean };
}

/**
 * Cut one cell out of the flattened grid, trimming the margin that holds the rules.
 * @param {number} [stride] pixels per row of `warped`, when it is not the whole grid
 */
export function cropCell(warped, warpSize, row, col, stride = warpSize) {
  const region = cellRegion(row, col, warpSize);
  const margin = Math.round(region.size * CELL_MARGIN);
  const cropSize = region.size - margin * 2;
  const gray = new Uint8ClampedArray(cropSize * cropSize);
  for (let y = 0; y < cropSize; y += 1) {
    for (let x = 0; x < cropSize; x += 1) {
      const sx = Math.min(warpSize - 1, region.x + margin + x);
      const sy = Math.min(warpSize - 1, region.y + margin + y);
      gray[y * cropSize + x] = warped[sy * stride + sx];
    }
  }
  return { gray: levelCell(gray, cropSize), cropSize };
}

/**
 * Pick the one shape in a cell that could be a digit.
 *
 * A cell may hold a digit, several pencil marks, a leftover piece of a rule, or
 * a block of highlight colour. Each of those is a separate connected shape, so
 * the search takes the tallest one and keeps only shapes that belong with it:
 * a piece directly above or below it that overlaps it sideways, which is how a
 * digit breaks apart when a thin stroke drops out of the threshold.
 *
 * @returns {{box: object, mask: Uint8Array}|null} the shape and a mask holding
 *   only its pixels, so nothing else in the cell reaches the classifier.
 */
function mainShape(crop, cropSize) {
  const { labels, components } = labelComponents(crop, cropSize, cropSize);
  const usable = components.filter((component) => {
    const width = component.maxX - component.minX + 1;
    const height = component.maxY - component.minY + 1;
    if (component.count < 5) return false; // speckle
    // What is left of a rule hugs one edge of the cell, long and thin.
    const atSide = component.minX === 0 || component.maxX === cropSize - 1;
    const atEnd = component.minY === 0 || component.maxY === cropSize - 1;
    if (atSide && width <= cropSize * RULE_LEFTOVER && height > width * 2) return false;
    if (atEnd && height <= cropSize * RULE_LEFTOVER && width > height * 2) return false;
    // A highlight behind the cell fills it corner to corner. A digit never does.
    if (width > cropSize * 0.9 && height > cropSize * 0.9) return false;
    return true;
  });
  if (usable.length === 0) return null;

  const tallest = usable.reduce((best, component) =>
    component.maxY - component.minY > best.maxY - best.minY ? component : best
  );
  const group = usable.filter((component) => {
    if (component === tallest) return true;
    const overlap = Math.min(component.maxX, tallest.maxX) - Math.max(component.minX, tallest.minX) + 1;
    const narrower = Math.min(component.maxX - component.minX, tallest.maxX - tallest.minX) + 1;
    const gap = Math.max(tallest.minY - component.maxY, component.minY - tallest.maxY);
    return overlap >= narrower * 0.5 && gap <= 3;
  });

  const ids = new Set(group.map((component) => component.id));
  const shapeMask = new Uint8Array(crop.length);
  let count = 0;
  for (let index = 0; index < crop.length; index += 1) {
    if (ids.has(labels[index])) {
      shapeMask[index] = 1;
      count += 1;
    }
  }
  const box = {
    x: Math.min(...group.map((component) => component.minX)),
    y: Math.min(...group.map((component) => component.minY)),
    width: Math.max(...group.map((component) => component.maxX)) - Math.min(...group.map((component) => component.minX)) + 1,
    height: Math.max(...group.map((component) => component.maxY)) - Math.min(...group.map((component) => component.minY)) + 1,
    count,
  };
  return { box, mask: shapeMask };
}

/**
 * Cut the picture of a digit that the network reads: a square around the shape,
 * with the digit in the middle, 0 for paper and 1 for ink.
 *
 * It keeps the grey of the photo instead of the black and white mask, because on
 * a blurred digit the greys are what tells a 6 from an 8. Ink of any other shape
 * counts as paper, so a pencil mark in the corner never reaches the network.
 */
function digitPatch(gray, size, { box, mask, ink }, { light, contrast }) {
  const side = Math.max(box.width, box.height) * 1.3;
  const left = box.x + (box.width - side) / 2;
  const top = box.y + (box.height - side) / 2;
  const inkAt = (x, y) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return 0;
    const index = y * size + x;
    if (ink[index] && !mask[index]) return 0;
    return Math.max(0, Math.min(1.25, (light - gray[index]) / contrast));
  };
  const patch = new Float32Array(PATCH_SIZE * PATCH_SIZE);
  for (let v = 0; v < PATCH_SIZE; v += 1) {
    for (let u = 0; u < PATCH_SIZE; u += 1) {
      const x = left + ((u + 0.5) * side) / PATCH_SIZE - 0.5;
      const y = top + ((v + 0.5) * side) / PATCH_SIZE - 0.5;
      const x0 = Math.floor(x);
      const y0 = Math.floor(y);
      const fx = x - x0;
      const fy = y - y0;
      patch[v * PATCH_SIZE + u] =
        (inkAt(x0, y0) * (1 - fx) + inkAt(x0 + 1, y0) * fx) * (1 - fy) +
        (inkAt(x0, y0 + 1) * (1 - fx) + inkAt(x0 + 1, y0 + 1) * fx) * fy;
    }
  }
  return patch;
}

/**
 * Find what one cell holds, and draw the picture the network reads.
 * The training scripts call this too, so the network learns from exactly what
 * the page will show it.
 * @param {number} minContrast how far apart ink and paper must sit
 * @returns {{box: object, patch: Float32Array}|null} null for an empty cell
 */
export function readCell(gray, size, minContrast) {
  const split = splitCell(gray, size);
  if (split.contrast < minContrast) return null;
  const ink = gray.map((value) => (value <= split.cut ? 1 : 0));
  const shape = mainShape(ink, size);
  if (!shape) return null;
  return { box: shape.box, patch: digitPatch(gray, size, { ...shape, ink }, split) };
}

/**
 * Decide whether a shape is a digit rather than noise or a leftover rule.
 * @param {number} minHeight the height a digit must reach in this grid
 */
function looksLikeDigit(box, cropSize, minHeight) {
  if (box.count < 6) return false;
  if (box.height < minHeight) return false;
  if (box.width > box.height * 1.6) return false; // a leftover rule is wide and flat
  if (box.count / (box.width * box.height) < 0.12) return false; // too sparse to be a stroke
  return true;
}

/**
 * Read all 81 cells of a flattened grid.
 *
 * It runs in two passes. The first finds the main shape in every cell and
 * measures it. The second throws away every shape much shorter than the digits
 * in this grid, which is what separates a player's pencil marks from the digits
 * themselves, and reads what is left.
 *
 * @param {Uint8ClampedArray} warped the grid pulled flat, `warpSize` on a side
 * @param {number} warpSize
 * @returns {{digits: Int8Array, confidences: Float32Array, chances: Array,
 *   text: string, filled: number, digitHeight: number, certainty: number}}
 *   `chances` holds the answer of the network per cell, or null for a cell with
 *   nothing in it. `confidences` is the lead of the answer over the next one.
 *   `certainty` is how much of a digit the marks in this grid look like, from 0
 *   to 1; a grid read sideways scores low.
 */
export function readGrid(warped, warpSize) {
  const crops = Array.from({ length: 81 }, (_, cell) => cropCell(warped, warpSize, Math.floor(cell / 9), cell % 9));
  const { cropSize } = crops[0];

  // The clearest tenth of the cells says how dark ink is in this picture.
  const contrasts = crops.map(({ gray }) => splitCell(gray, cropSize).contrast).sort((a, b) => a - b);
  const minContrast = Math.min(
    MIN_CELL_CONTRAST,
    Math.max(MIN_PHOTO_CONTRAST, contrasts[72] * MIN_CONTRAST_OF_REFERENCE)
  );
  const cells = crops.map(({ gray }) => readCell(gray, cropSize, minContrast));

  // How tall a digit is in this grid: the tall end of what was found, ignoring
  // the very tallest so one odd shape cannot move the mark.
  const heights = cells.filter(Boolean).map(({ box }) => box.height).sort((a, b) => a - b);
  const reference = heights.length > 0 ? heights[Math.floor((heights.length - 1) * 0.9)] : 0;
  const minHeight = Math.max(cropSize * MIN_DIGIT_HEIGHT_OF_CELL, reference * MIN_DIGIT_HEIGHT_OF_REFERENCE);

  const digits = new Int8Array(81);
  const confidences = new Float32Array(81);
  const chances = new Array(81).fill(null);
  let filled = 0;
  let certainty = 0;
  let marks = 0;
  cells.forEach((found, cell) => {
    if (!found || !looksLikeDigit(found.box, cropSize, minHeight)) return;
    chances[cell] = digitChances(found.patch);
    const ranked = Array.from(chances[cell].keys()).sort((a, b) => chances[cell][b] - chances[cell][a]);
    const best = ranked.find((digit) => digit !== 0);
    const isDigit = chances[cell][best] >= MIN_DIGIT_CHANCE;
    digits[cell] = isDigit ? best : 0;
    // A digit that only just beat "not a digit" gets no lead, so the page flags it.
    confidences[cell] = Math.max(0, chances[cell][ranked[0]] - chances[cell][ranked[1]]) * (ranked[0] === digits[cell] ? 1 : 0);
    marks += 1;
    if (!isDigit) return;
    filled += 1;
    certainty += chances[cell][best];
  });

  const text = Array.from(digits, (digit) => digit || ".").join("");
  return { digits, confidences, chances, text, filled, digitHeight: reference, certainty: marks ? certainty / marks : 0 };
}
