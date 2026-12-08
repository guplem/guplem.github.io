// Background removal: check the model's cut-out, and lay its mask over the photo.
//
// A model that removes a background redraws the whole picture, subject included,
// so a face or a label can come back slightly changed. When the cut-out lines up
// with the photo, the page keeps the photo's own pixels and takes only the
// transparency from the model. When it does not line up, the page keeps the
// model's cut-out as it is. `maskFits` makes that call.
//
// Pure: every function works on RGBA arrays (4 bytes a pixel) of the same size,
// as `getImageData` gives them.

/** Below this alpha, a pixel counts as see-through. */
const SEE_THROUGH = 250;
/** At or above this alpha, a pixel is solid subject, and its colour is compared. */
const SOLID = 200;
/** Mean colour difference per channel (0-255) under which the cut-out fits the photo. */
const FIT_ERROR = 24;
/** The subject must cover at least this share of the picture to be compared. */
const MIN_COVERAGE = 0.01;

/** The share of pixels that are see-through, 0 to 1. */
export function transparentShare(rgba) {
  const count = rgba.length / 4;
  if (count === 0) return 0;
  let clear = 0;
  for (let index = 3; index < rgba.length; index += 4) if (rgba[index] < SEE_THROUGH) clear += 1;
  return clear / count;
}

/**
 * Whether the cut-out shows the same subject in the same place as the photo.
 * @returns {{fits: boolean, error: number, coverage: number}} error is the mean
 *   difference per channel over the solid pixels; coverage is their share.
 */
export function maskFits(original, cutout) {
  if (original.length !== cutout.length || original.length === 0) return { fits: false, error: Infinity, coverage: 0 };
  let solid = 0;
  let difference = 0;
  for (let index = 0; index < cutout.length; index += 4) {
    if (cutout[index + 3] < SOLID) continue;
    solid += 1;
    difference +=
      Math.abs(original[index] - cutout[index]) +
      Math.abs(original[index + 1] - cutout[index + 1]) +
      Math.abs(original[index + 2] - cutout[index + 2]);
  }
  const coverage = solid / (cutout.length / 4);
  const error = solid ? difference / (solid * 3) : Infinity;
  return { fits: coverage >= MIN_COVERAGE && error <= FIT_ERROR, error, coverage };
}

/** The photo's colours with the mask's transparency, as a new array. */
export function applyMask(original, mask) {
  const out = new Uint8ClampedArray(original);
  for (let index = 3; index < out.length; index += 4) out[index] = mask[index];
  return out;
}
