// Classic upscaling: Lanczos resampling and an unsharp mask, on plain RGBA
// arrays. No model, no network: the page runs this in a worker (resampleWorker.js).

/** The largest picture the classic upscale makes, in pixels (6,000 × 6,000). */
export const CLASSIC_MAX_PIXELS = 36_000_000;

/** The Lanczos window function with `a` lobes. */
export function lanczos(x, a = 3) {
  if (x === 0) return 1;
  if (x <= -a || x >= a) return 0;
  const px = Math.PI * x;
  return (a * Math.sin(px) * Math.sin(px / a)) / (px * px);
}

/** For each output position, the source indexes and normalised weights. */
function weightsFor(sourceSize, targetSize, a) {
  const scale = targetSize / sourceSize;
  const stretch = scale < 1 ? 1 / scale : 1; // widen the window when shrinking
  const support = a * stretch;
  const table = [];
  for (let out = 0; out < targetSize; out++) {
    const centre = (out + 0.5) / scale - 0.5;
    const first = Math.ceil(centre - support);
    const last = Math.floor(centre + support);
    const indexes = [];
    const weights = [];
    let total = 0;
    for (let index = first; index <= last; index++) {
      const weight = lanczos((index - centre) / stretch, a);
      if (weight === 0) continue;
      indexes.push(Math.min(sourceSize - 1, Math.max(0, index)));
      weights.push(weight);
      total += weight;
    }
    for (let k = 0; k < weights.length; k++) weights[k] /= total;
    table.push({ indexes, weights });
  }
  return table;
}

/**
 * Resizes an RGBA picture with Lanczos-3. Colour is weighted by alpha, so a
 * see-through pixel never darkens the colour beside it.
 */
export function resizeRgba(source, width, height, targetWidth, targetHeight, a = 3) {
  // Premultiply into floats.
  const pre = new Float32Array(width * height * 4);
  for (let index = 0; index < pre.length; index += 4) {
    const alpha = source[index + 3] / 255;
    pre[index] = source[index] * alpha;
    pre[index + 1] = source[index + 1] * alpha;
    pre[index + 2] = source[index + 2] * alpha;
    pre[index + 3] = source[index + 3];
  }

  // Horizontal pass: width -> targetWidth.
  const columns = weightsFor(width, targetWidth, a);
  const middle = new Float32Array(targetWidth * height * 4);
  for (let y = 0; y < height; y++) {
    const row = y * width * 4;
    for (let x = 0; x < targetWidth; x++) {
      const { indexes, weights } = columns[x];
      let r = 0, g = 0, b = 0, al = 0;
      for (let k = 0; k < indexes.length; k++) {
        const at = row + indexes[k] * 4;
        const w = weights[k];
        r += pre[at] * w;
        g += pre[at + 1] * w;
        b += pre[at + 2] * w;
        al += pre[at + 3] * w;
      }
      const to = (y * targetWidth + x) * 4;
      middle[to] = r;
      middle[to + 1] = g;
      middle[to + 2] = b;
      middle[to + 3] = al;
    }
  }

  // Vertical pass: height -> targetHeight, then un-premultiply.
  const rows = weightsFor(height, targetHeight, a);
  const out = new Uint8ClampedArray(targetWidth * targetHeight * 4);
  for (let y = 0; y < targetHeight; y++) {
    const { indexes, weights } = rows[y];
    for (let x = 0; x < targetWidth; x++) {
      let r = 0, g = 0, b = 0, al = 0;
      for (let k = 0; k < indexes.length; k++) {
        const at = (indexes[k] * targetWidth + x) * 4;
        const w = weights[k];
        r += middle[at] * w;
        g += middle[at + 1] * w;
        b += middle[at + 2] * w;
        al += middle[at + 3] * w;
      }
      const to = (y * targetWidth + x) * 4;
      const alpha = Math.min(255, Math.max(0, al));
      if (alpha < 0.5) {
        out[to + 3] = 0;
        continue;
      }
      const unit = alpha / 255;
      out[to] = Math.round(r / unit);
      out[to + 1] = Math.round(g / unit);
      out[to + 2] = Math.round(b / unit);
      out[to + 3] = Math.round(alpha);
    }
  }
  return out;
}

/** A normalised Gaussian kernel of radius 3 sigma. */
function gaussianKernel(sigma) {
  const radius = Math.max(1, Math.ceil(sigma * 3));
  const kernel = new Float32Array(radius * 2 + 1);
  let total = 0;
  for (let k = -radius; k <= radius; k++) {
    kernel[k + radius] = Math.exp(-(k * k) / (2 * sigma * sigma));
    total += kernel[k + radius];
  }
  for (let k = 0; k < kernel.length; k++) kernel[k] /= total;
  return { kernel, radius };
}

/**
 * Sharpens with an unsharp mask: each colour moves away from its blurred
 * neighbourhood by `amount`. Alpha is left as it is. One colour channel is
 * blurred at a time, so a large picture needs two float planes, not six.
 */
export function unsharpMask(source, width, height, amount, sigma = 1) {
  const out = new Uint8ClampedArray(source);
  if (amount <= 0) return out;
  const { kernel, radius } = gaussianKernel(sigma);
  const pixels = width * height;
  const plane = new Float32Array(pixels);
  const across = new Float32Array(pixels);
  for (let channel = 0; channel < 3; channel++) {
    for (let p = 0; p < pixels; p++) plane[p] = source[p * 4 + channel];
    // Blur along each row into `across`.
    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = 0; x < width; x++) {
        let sum = 0;
        for (let k = -radius; k <= radius; k++) {
          const sx = x + k < 0 ? 0 : x + k >= width ? width - 1 : x + k;
          sum += plane[row + sx] * kernel[k + radius];
        }
        across[row + x] = sum;
      }
    }
    // Blur down each column, and apply the mask as each value is ready.
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let sum = 0;
        for (let k = -radius; k <= radius; k++) {
          const sy = y + k < 0 ? 0 : y + k >= height ? height - 1 : y + k;
          sum += across[sy * width + x] * kernel[k + radius];
        }
        const at = (y * width + x) * 4 + channel;
        const original = source[at];
        out[at] = Math.round(original + amount * (original - sum));
      }
    }
  }
  return out;
}

/** The output size for an upscale by `factor`, kept under CLASSIC_MAX_PIXELS. */
export function classicPlan(width, height, factor) {
  let scale = Math.max(1, factor);
  let capped = false;
  if (width * height * scale * scale > CLASSIC_MAX_PIXELS) {
    scale = Math.sqrt(CLASSIC_MAX_PIXELS / (width * height));
    capped = true;
  }
  const targetWidth = Math.max(1, Math.floor(width * scale));
  const targetHeight = Math.max(1, Math.floor(height * scale));
  return {
    width: targetWidth,
    height: targetHeight,
    factor: capped ? Math.round((targetWidth / width) * 100) / 100 : scale,
    capped,
  };
}

/** The sharpen choices of the classic upscale, by name. */
export const SHARPEN_LEVELS = {
  off: 0,
  light: 0.4,
  strong: 0.9,
};

/** Runs the whole classic upscale: resize, then sharpen at the new size. */
export function classicUpscale(source, width, height, { factor, sharpen = "light" }) {
  const plan = classicPlan(width, height, factor);
  const resized = resizeRgba(source, width, height, plan.width, plan.height);
  const amount = SHARPEN_LEVELS[sharpen] ?? 0;
  const sigma = Math.max(0.6, Math.min(2, plan.factor * 0.5));
  const data = amount > 0 ? unsharpMask(resized, plan.width, plan.height, amount, sigma) : resized;
  return { data, ...plan };
}
