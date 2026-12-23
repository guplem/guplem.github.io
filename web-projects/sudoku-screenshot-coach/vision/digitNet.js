// The small neural network that names a digit.
//
// It is 38,000 trained numbers and four steps: two layers that look for strokes
// (a convolution, then a "keep the strongest" that halves the picture) and two
// that weigh them. `tools/train-digits/` holds the scripts that train it. The
// steps here are written out by hand, so the page needs no library. ADR 0002
// says why a network replaced the comparison with reference pictures.

import { DIGIT_WEIGHTS } from "./digitWeights.js";

/** Side of the picture the network reads. */
export const PATCH_SIZE = 20;
/** Channels of the two stroke layers, and size of the layer before the answer. */
const FIRST = 16;
const SECOND = 32;
const HIDDEN = 64;
/** The answers: 0 for "not a digit", then the digits 1 to 9. */
const ANSWERS = 10;

let layers = null;

/** Unpack the base64 text into numbers, once. */
function weights() {
  if (layers) return layers;
  layers = {};
  for (const [name, { scale, data }] of Object.entries(DIGIT_WEIGHTS)) {
    const bytes = atob(data);
    layers[name] = Float32Array.from(bytes, (char) => ((char.charCodeAt(0) << 24) >> 24) * scale);
  }
  return layers;
}

/** A 3 x 3 convolution without padding, with negative results cut to zero. */
function convolve(input, side, channels, kernel, bias, outputs) {
  const outSide = side - 2;
  const out = new Float32Array(outSide * outSide * outputs);
  for (let y = 0; y < outSide; y += 1) {
    for (let x = 0; x < outSide; x += 1) {
      const at = (y * outSide + x) * outputs;
      for (let o = 0; o < outputs; o += 1) out[at + o] = bias[o];
      for (let ky = 0; ky < 3; ky += 1) {
        for (let kx = 0; kx < 3; kx += 1) {
          for (let c = 0; c < channels; c += 1) {
            const value = input[((y + ky) * side + x + kx) * channels + c];
            if (value === 0) continue;
            const from = ((ky * 3 + kx) * channels + c) * outputs;
            for (let o = 0; o < outputs; o += 1) out[at + o] += value * kernel[from + o];
          }
        }
      }
      for (let o = 0; o < outputs; o += 1) if (out[at + o] < 0) out[at + o] = 0;
    }
  }
  return out;
}

/** Keep the strongest value of every 2 x 2 block, then place the result in a
 *  square of `target`, which may leave an empty last row and column. */
function shrink(input, side, channels, target) {
  const out = new Float32Array(target * target * channels);
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      for (let c = 0; c < channels; c += 1) {
        const to = ((y >> 1) * target + (x >> 1)) * channels + c;
        const value = input[(y * side + x) * channels + c];
        if (value > out[to]) out[to] = value;
      }
    }
  }
  return out;
}

/** Every output is a weighted sum of every input. */
function dense(input, matrix, bias, outputs) {
  const out = Float32Array.from(bias);
  for (let i = 0; i < input.length; i += 1) {
    if (input[i] === 0) continue;
    for (let o = 0; o < outputs; o += 1) out[o] += input[i] * matrix[i * outputs + o];
  }
  return out;
}

/**
 * Name the digit in a picture.
 * @param {Float32Array} patch `PATCH_SIZE` squared values, 0 for paper and 1 for ink
 * @returns {Float32Array} ten chances that add up to 1: index 0 is "not a
 *   digit", index 1 to 9 the digit
 */
export function digitChances(patch) {
  const w = weights();
  let data = convolve(patch, 20, 1, w.k1, w.b1, FIRST); // 18 x 18
  data = shrink(data, 18, FIRST, 10); // 9 x 9, with one empty row and column
  data = convolve(data, 10, FIRST, w.k2, w.b2, SECOND); // 8 x 8
  data = shrink(data, 8, SECOND, 4); // 4 x 4
  data = dense(data, w.w3, w.b3, HIDDEN).map((value) => Math.max(0, value));
  data = dense(data, w.w4, w.b4, ANSWERS);
  const top = Math.max(...data);
  const powers = data.map((value) => Math.exp(value - top));
  const sum = powers.reduce((total, value) => total + value, 0);
  return powers.map((value) => value / sum);
}
