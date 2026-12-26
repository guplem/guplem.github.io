// Reduces reflections: removes the white veil, and fills the burnt cores from the surroundings.
// Masks and fill are computed on a small copy, then applied to the full pixels.

const WORK_SIDE = 900;
export const DEFAULT_GLARE = { enabled: false, strength: 80, sensitivity: 50, softness: 40 };

const MAX_VEIL = 0.8;
const unmix = (seen, veil) => Math.max(0, (seen - 255 * veil) / (1 - veil));

const smooth = (lo, hi, v) => {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};

function shrink(raster) {
  const { data, width: sw, height: sh } = raster;
  const scale = Math.min(1, WORK_SIDE / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * scale));
  const h = Math.max(1, Math.round(sh * scale));
  const rgb = [new Float32Array(w * h), new Float32Array(w * h), new Float32Array(w * h)];
  const count = new Float32Array(w * h);
  for (let y = 0; y < sh; y += 1) {
    const ty = Math.min(h - 1, ((y * h) / sh) | 0);
    for (let x = 0; x < sw; x += 1) {
      const t = ty * w + Math.min(w - 1, ((x * w) / sw) | 0);
      const s = (y * sw + x) * 4;
      count[t] += 1;
      for (let c = 0; c < 3; c += 1) rgb[c][t] += data[s + c];
    }
  }
  for (const plane of rgb) for (let i = 0; i < w * h; i += 1) plane[i] /= count[i] || 1;
  return { rgb, w, h };
}

/** Running-window filter along both axes. mode: "mean", "min" or "max". */
function filter(src, w, h, r, mode) {
  if (r < 1) return src;
  const pass = (input, length, lines, step, stride) => {
    const out = new Float32Array(input.length);
    for (let l = 0; l < lines; l += 1) {
      const start = l * stride;
      const at = (i) => input[start + Math.min(length - 1, Math.max(0, i)) * step];
      if (mode === "mean") {
        let sum = 0;
        for (let i = -r; i <= r; i += 1) sum += at(i);
        for (let i = 0; i < length; i += 1) {
          out[start + i * step] = sum / (2 * r + 1);
          sum += at(i + r + 1) - at(i - r);
        }
      } else {
        const pick = mode === "min" ? Math.min : Math.max;
        for (let i = 0; i < length; i += 1) {
          let v = at(i);
          for (let k = 1; k <= r; k += 1) v = pick(v, at(i - k), at(i + k));
          out[start + i * step] = v;
        }
      }
    }
    return out;
  };
  return pass(pass(src, w, h, 1, w), h, w, w, 1);
}

/** Wide local background: a low percentile per cell, the median of the neighbourhood, then bilinear. */
function background(plane, w, h) {
  const cell = Math.max(4, Math.round(Math.max(w, h) / 24));
  const gw = Math.ceil(w / cell);
  const gh = Math.ceil(h / cell);
  const grid = new Float32Array(gw * gh);
  for (let gy = 0; gy < gh; gy += 1) {
    for (let gx = 0; gx < gw; gx += 1) {
      const values = [];
      for (let y = gy * cell; y < Math.min(h, (gy + 1) * cell); y += 1) {
        for (let x = gx * cell; x < Math.min(w, (gx + 1) * cell); x += 1) values.push(plane[y * w + x]);
      }
      values.sort((a, b) => a - b);
      grid[gy * gw + gx] = values[(values.length * 0.4) | 0];
    }
  }
  const wide = new Float32Array(gw * gh);
  for (let gy = 0; gy < gh; gy += 1) {
    for (let gx = 0; gx < gw; gx += 1) {
      const values = [];
      for (let y = Math.max(0, gy - 4); y <= Math.min(gh - 1, gy + 4); y += 1) {
        for (let x = Math.max(0, gx - 4); x <= Math.min(gw - 1, gx + 4); x += 1) values.push(grid[y * gw + x]);
      }
      values.sort((a, b) => a - b);
      wide[gy * gw + gx] = values[(values.length * 0.45) | 0];
    }
  }
  return resize(filter(wide, gw, gh, 1, "mean"), gw, gh, w, h);
}

function resize(src, sw, sh, w, h) {
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) {
    const fy = Math.min(sh - 1, Math.max(0, ((y + 0.5) * sh) / h - 0.5));
    const y0 = fy | 0;
    const y1 = Math.min(sh - 1, y0 + 1);
    for (let x = 0; x < w; x += 1) {
      const fx = Math.min(sw - 1, Math.max(0, ((x + 0.5) * sw) / w - 0.5));
      const x0 = fx | 0;
      const x1 = Math.min(sw - 1, x0 + 1);
      const a = src[y0 * sw + x0] + (src[y0 * sw + x1] - src[y0 * sw + x0]) * (fx - x0);
      const b = src[y1 * sw + x0] + (src[y1 * sw + x1] - src[y1 * sw + x0]) * (fx - x0);
      out[y * w + x] = a + (b - a) * (fy - y0);
    }
  }
  return out;
}

/** Glare reflections fade softly. A blob with a hard rim is more likely a white object. */
function softenHardBlobs(mask, light, low, peakFrom, w, h) {
  const seen = new Uint8Array(w * h);
  const stack = [];
  for (let start = 0; start < w * h; start += 1) {
    if (seen[start] || mask[start] <= 0.2) continue;
    seen[start] = 1;
    stack.push(start);
    const blob = [];
    let steps = 0;
    let rim = 0;
    let peak = 0;
    while (stack.length) {
      const i = stack.pop();
      blob.push(i);
      peak = Math.max(peak, low[i]);
      const x = i % w;
      const y = (i / w) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (mask[j] > 0.2) {
          if (!seen[j]) {
            seen[j] = 1;
            stack.push(j);
          }
        } else {
          const inner = Math.min(h - 1, Math.max(0, y - 2 * dy)) * w + Math.min(w - 1, Math.max(0, x - 2 * dx));
          const outer = Math.min(h - 1, Math.max(0, y + 2 * dy)) * w + Math.min(w - 1, Math.max(0, x + 2 * dx));
          steps += Math.abs(light[inner] - light[outer]);
          rim += 1;
        }
      }
    }
    // A real reflection is close to white at its centre. A pale surface is not.
    const factor = (1 - 0.85 * smooth(45, 90, rim ? steps / rim : 0)) * smooth(peakFrom, peakFrom + 20, peak);
    for (const i of blob) mask[i] *= factor;
  }
}

function analyse(raster, { sensitivity, softness }) {
  const small = shrink(raster);
  const { rgb, w, h } = small;
  const light = new Float32Array(w * h);
  const low = new Float32Array(w * h);
  const sat = new Float32Array(w * h);
  for (let i = 0; i < w * h; i += 1) {
    const hi = Math.max(rgb[0][i], rgb[1][i], rgb[2][i]);
    low[i] = Math.min(rgb[0][i], rgb[1][i], rgb[2][i]);
    light[i] = 0.299 * rgb[0][i] + 0.587 * rgb[1][i] + 0.114 * rgb[2][i];
    sat[i] = hi ? (hi - low[i]) / hi : 0;
  }
  const bgLight = background(light, w, h);
  const bgLow = background(low, w, h);
  const threshold = 225 - sensitivity * 1.1;
  const excess = 40 - sensitivity * 0.4;
  let mask = new Float32Array(w * h);
  for (let i = 0; i < w * h; i += 1) {
    mask[i] = smooth(threshold, threshold + 30, light[i]) * (1 - smooth(0.25, 0.6, sat[i])) * smooth(excess, excess + 35, light[i] - bgLight[i]);
  }
  // Opening removes specks.
  const speck = Math.max(1, Math.round(Math.max(w, h) / 300));
  mask = filter(filter(mask, w, h, speck, "min"), w, h, speck, "max");
  softenHardBlobs(mask, light, low, 280 - sensitivity, w, h);
  return { small, light, low, bgLow, mask };
}

/** Fills the pixels with weight 0 from coarser levels of a masked mean pyramid. */
function pushPull(planes, weight, w, h) {
  if (w <= 1 && h <= 1) return planes;
  const hw = Math.ceil(w / 2);
  const hh = Math.ceil(h / 2);
  const half = planes.map(() => new Float32Array(hw * hh));
  const halfWeight = new Float32Array(hw * hh);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      const j = (y >> 1) * hw + (x >> 1);
      halfWeight[j] += weight[i];
      for (let c = 0; c < planes.length; c += 1) half[c][j] += planes[c][i] * weight[i];
    }
  }
  for (let j = 0; j < hw * hh; j += 1) {
    if (halfWeight[j] > 0) for (const plane of half) plane[j] /= halfWeight[j];
    halfWeight[j] = Math.min(1, halfWeight[j]);
  }
  const up = pushPull(half, halfWeight, hw, hh).map((plane) => resize(plane, hw, hh, w, h));
  return planes.map((plane, c) => plane.map((v, i) => v * weight[i] + up[c][i] * (1 - weight[i])));
}

export function removeGlare(raster, glare) {
  const copy = { data: new Uint8ClampedArray(raster.data), width: raster.width, height: raster.height };
  if (!glare?.enabled || !glare.strength) return copy;
  const settings = { ...DEFAULT_GLARE, ...glare };
  const { small, low, bgLow, mask } = analyse(raster, settings);
  const { rgb, w, h } = small;
  if (!mask.some((v) => v > 0.05)) return copy;

  const unit = Math.max(w, h) / 900;
  const spread = Math.max(1, Math.round((3 + settings.softness / 6) * unit));
  const grown = filter(mask, w, h, spread, "max");
  const alpha = filter(filter(grown, w, h, spread, "mean"), w, h, spread, "mean");

  // The veil is the share of white mixed into each pixel: seen = under * (1 - veil) + 255 * veil.
  let veil = new Float32Array(w * h);
  for (let i = 0; i < w * h; i += 1) veil[i] = (Math.max(0, low[i] - bgLow[i]) / Math.max(1, 255 - bgLow[i])) * alpha[i];
  const blur = Math.max(1, Math.round(6 * unit));
  veil = filter(filter(veil, w, h, blur, "mean"), w, h, blur, "mean");

  for (let i = 0; i < w * h; i += 1) veil[i] = Math.min(MAX_VEIL, veil[i]);

  const clipped = new Float32Array(w * h);
  for (let i = 0; i < w * h; i += 1) clipped[i] = Math.max(smooth(240, 252, low[i]), smooth(0.6, 0.8, veil[i])) * smooth(0.05, 0.4, alpha[i]);
  const hole = filter(clipped, w, h, Math.max(1, Math.round(4 * unit)), "max");
  const core = filter(hole, w, h, Math.max(1, Math.round(3 * unit)), "mean");
  const weight = hole.map((v) => (v > 0.02 ? 0 : 1));
  const fill = pushPull(rgb.map((plane) => plane.map((v, i) => unmix(v, veil[i]))), weight, w, h);

  const { data, width, height } = copy;
  const layers = [alpha, veil, core, ...fill];
  const strength = settings.strength / 100;
  // One row at a time keeps the memory low for large pictures.
  for (let y = 0; y < height; y += 1) {
    const fy = Math.min(h - 1, Math.max(0, ((y + 0.5) * h) / height - 0.5));
    const y0 = fy | 0;
    const down = y0 < h - 1 ? w : 0;
    const ty = fy - y0;
    for (let x = 0; x < width; x += 1) {
      const fx = Math.min(w - 1, Math.max(0, ((x + 0.5) * w) / width - 0.5));
      const x0 = fx | 0;
      const right = x0 < w - 1 ? 1 : 0;
      const tx = fx - x0;
      const i = y0 * w + x0;
      const at = (p) => {
        const a = p[i] + (p[i + right] - p[i]) * tx;
        return a + (p[i + down] + (p[i + down + right] - p[i + down]) * tx - a) * ty;
      };
      const amount = at(layers[0]);
      if (amount < 0.004) continue;
      const v = at(layers[1]);
      const k = at(layers[2]);
      const o = (y * width + x) * 4;
      for (let c = 0; c < 3; c += 1) {
        let value = unmix(data[o + c], v);
        if (k > 0.004) value += (at(layers[3 + c]) - value) * k;
        data[o + c] = data[o + c] + (value - data[o + c]) * strength;
      }
    }
  }
  return copy;
}

/** A soft reflection shows only at this sensitivity, and so do clouds and pale tables. */
const SOFT_SENSITIVITY = 70;

/**
 * Looks for glare.
 * @returns glare: settings to start with, reason: "found" | "maybe" | "none" | "document" | "wide", share: of the picture
 */
export function suggestGlare(raster) {
  const { small, mask } = analyse(raster, DEFAULT_GLARE);
  const { rgb, w, h } = small;
  const answer = (reason, share = 0, changes = {}) => ({ glare: { ...DEFAULT_GLARE, ...changes }, reason, share });
  let paper = 0;
  for (let i = 0; i < w * h; i += 1) {
    const hi = Math.max(rgb[0][i], rgb[1][i], rgb[2][i]);
    const low = Math.min(rgb[0][i], rgb[1][i], rgb[2][i]);
    if (low > 140 && hi - low < hi * 0.2) paper += 1;
  }
  // A mostly bright and grey picture is a document.
  if (paper > w * h * 0.55) return answer("document");
  const shareOf = (values) => values.reduce((sum, v) => sum + (v > 0.35 ? 1 : 0), 0) / (w * h);
  const share = shareOf(mask);
  if (share >= 0.35) return answer("wide", share);
  if (share > 0.003) return answer("found", share, { enabled: true });
  const soft = shareOf(analyse(raster, { ...DEFAULT_GLARE, sensitivity: SOFT_SENSITIVITY }).mask);
  if (soft > 0.003) return answer("maybe", soft, { sensitivity: SOFT_SENSITIVITY });
  return answer("none");
}
