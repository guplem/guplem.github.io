// Finds the borders of prints, frames and documents. Coarse search with Hough lines, then a sharp refine.

const COARSE_SIDE = 480;
const FINE_SIDE = 1200;

/** Area-averaged copy with the longest side at most maxSide, then a light 1-2-1 blur. */
function shrink(raster, maxSide) {
  const { data, width: sw, height: sh } = raster;
  const scale = Math.min(1, maxSide / Math.max(sw, sh));
  const w = Math.max(8, Math.round(sw * scale));
  const h = Math.max(8, Math.round(sh * scale));
  const small = new Float32Array(w * h * 3);
  const count = new Float32Array(w * h);
  for (let y = 0; y < sh; y += 1) {
    const ty = Math.min(h - 1, ((y * h) / sh) | 0);
    for (let x = 0; x < sw; x += 1) {
      const t = ty * w + Math.min(w - 1, ((x * w) / sw) | 0);
      const s = (y * sw + x) * 4;
      count[t] += 1;
      for (let c = 0; c < 3; c += 1) small[t * 3 + c] += data[s + c];
    }
  }
  for (let i = 0; i < w * h; i += 1) for (let c = 0; c < 3; c += 1) small[i * 3 + c] /= count[i] || 1;
  const pass = (src, dx, dy) => {
    const out = new Float32Array(src.length);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const a = (Math.max(0, y - dy) * w + Math.max(0, x - dx)) * 3;
        const b = (Math.min(h - 1, y + dy) * w + Math.min(w - 1, x + dx)) * 3;
        const i = (y * w + x) * 3;
        for (let c = 0; c < 3; c += 1) out[i + c] = (src[a + c] + 2 * src[i + c] + src[b + c]) / 4;
      }
    }
    return out;
  };
  return { data: pass(pass(small, 1, 0), 0, 1), width: w, height: h };
}

/** Sobel gradient of the strongest channel, scaled so that a step of h reads about h. */
function gradient({ data, width: w, height: h }) {
  const gx = new Float32Array(w * h);
  const gy = new Float32Array(w * h);
  const mag = new Float32Array(w * h);
  for (let y = 2; y < h - 2; y += 1) {
    for (let x = 2; x < w - 2; x += 1) {
      const i = y * w + x;
      for (let c = 0; c < 3; c += 1) {
        const p = (dx, dy) => data[(i + dy * w + dx) * 3 + c];
        const a = (p(1, -1) + 2 * p(1, 0) + p(1, 1) - p(-1, -1) - 2 * p(-1, 0) - p(-1, 1)) / 4;
        const b = (p(-1, 1) + 2 * p(0, 1) + p(1, 1) - p(-1, -1) - 2 * p(0, -1) - p(1, -1)) / 4;
        const m = Math.hypot(a, b);
        if (m > mag[i]) {
          mag[i] = m;
          gx[i] = a;
          gy[i] = b;
        }
      }
    }
  }
  return { gx, gy, mag, width: w, height: h };
}

/** Strongest lines of one family. A line is x*cos(t) + y*sin(t) = rho, with t near `base` degrees. */
function houghLines(grad, threshold, base, limit) {
  const { gx, gy, mag, width: w, height: h } = grad;
  const span = 35;
  const diag = Math.hypot(w, h);
  const step = 1.5;
  const bins = Math.ceil((2 * diag) / step) + 1;
  const angles = 2 * span + 1;
  const acc = new Float32Array(angles * bins);
  const cos = [];
  const sin = [];
  for (let a = 0; a < angles; a += 1) {
    const t = ((base - span + a) * Math.PI) / 180;
    cos.push(Math.cos(t));
    sin.push(Math.sin(t));
  }
  for (let y = 2; y < h - 2; y += 1) {
    for (let x = 2; x < w - 2; x += 1) {
      const i = y * w + x;
      const m = mag[i];
      if (m < threshold) continue;
      // Keep only the ridge of the gradient.
      const horizontal = Math.abs(gx[i]) > Math.abs(gy[i]);
      const off = horizontal ? 1 : w;
      if (m < mag[i - off] || m <= mag[i + off]) continue;
      let phi = (Math.atan2(gy[i], gx[i]) * 180) / Math.PI - base;
      phi = ((((phi + 90) % 180) + 180) % 180) - 90;
      const centre = Math.round(phi) + span;
      const weight = Math.min(1, m / 30) + 0.2;
      for (let a = Math.max(0, centre - 4); a <= Math.min(angles - 1, centre + 4); a += 1) {
        const r = (x * cos[a] + y * sin[a] + diag) / step;
        const r0 = r | 0;
        acc[a * bins + r0] += weight * (1 - (r - r0));
        acc[a * bins + r0 + 1] += weight * (r - r0);
      }
    }
  }
  const peaks = [];
  const minVotes = Math.min(w, h) * 0.08;
  for (let k = 0; k < acc.length; k += 1) if (acc[k] > minVotes) peaks.push(k);
  peaks.sort((p, q) => acc[q] - acc[p]);
  const lines = [];
  for (const k of peaks) {
    const a = (k / bins) | 0;
    const rho = (k % bins) * step - diag;
    const line = { cos: cos[a], sin: sin[a], rho, a };
    if (lines.some((o) => Math.abs(o.a - a) < 12 && Math.abs(o.rho - rho) < 9)) continue;
    lines.push(line);
    if (lines.length >= limit) break;
  }
  return lines;
}

function intersect(p, q) {
  const det = p.cos * q.sin - p.sin * q.cos;
  return { x: (p.rho * q.sin - q.rho * p.sin) / det, y: (p.cos * q.rho - q.cos * p.rho) / det };
}

/** Share of samples along the side a-b that sit on a gradient with the direction of the side. */
function support(grad, threshold, a, b, from, to, samples, reach = 4, unseen = 0) {
  const { gx, gy, mag, width: w, height: h } = grad;
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const nx = -(b.y - a.y) / length;
  const ny = (b.x - a.x) / length;
  let hits = 0;
  let seen = 0;
  for (let s = 0; s < samples; s += 1) {
    const t = from + ((to - from) * (s + 0.5)) / samples;
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;
    if (x < 2 || y < 2 || x > w - 3 || y > h - 3) continue;
    seen += 1;
    for (let d = -reach; d <= reach; d += 1) {
      const i = Math.round(y + ny * d) * w + Math.round(x + nx * d);
      if (mag[i] >= threshold && Math.abs(gx[i] * nx + gy[i] * ny) > 0.92 * mag[i]) {
        hits += 1;
        break;
      }
    }
  }
  return seen >= samples * 0.6 ? hits / seen : unseen;
}

function quadArea(c) {
  let area = 0;
  for (let i = 0; i < 4; i += 1) area += (c[i].x * c[(i + 1) % 4].y - c[(i + 1) % 4].x * c[i].y) / 2;
  return area;
}

function findQuads(grad, threshold) {
  const { width: w, height: h } = grad;
  const rows = houghLines(grad, threshold, 90, 14);
  const cols = houghLines(grad, threshold, 0, 14);
  const atX = (l) => (l.rho - (l.cos * w) / 2) / l.sin;
  const atY = (l) => (l.rho - (l.sin * h) / 2) / l.cos;
  rows.sort((p, q) => atX(p) - atX(q));
  cols.sort((p, q) => atY(p) - atY(q));
  const inside = (p) => p.x > -w * 0.03 && p.y > -h * 0.03 && p.x < w * 1.03 && p.y < h * 1.03;
  const quads = [];
  for (let t = 0; t < rows.length; t += 1) {
    for (let b = t + 1; b < rows.length; b += 1) {
      if (atX(rows[b]) - atX(rows[t]) < h * 0.18) continue;
      for (let l = 0; l < cols.length; l += 1) {
        for (let r = l + 1; r < cols.length; r += 1) {
          if (atY(cols[r]) - atY(cols[l]) < w * 0.18) continue;
          const corners = [
            intersect(rows[t], cols[l]),
            intersect(rows[t], cols[r]),
            intersect(rows[b], cols[r]),
            intersect(rows[b], cols[l]),
          ];
          if (!corners.every(inside)) continue;
          const area = quadArea(corners) / (w * h);
          if (area < 0.12) continue;
          let worst = 1;
          let mean = 0;
          let ends = 1;
          for (let i = 0; i < 4 && worst >= 0.5; i += 1) {
            const p = corners[i];
            const q = corners[(i + 1) % 4];
            const s = support(grad, threshold, p, q, 0.03, 0.97, 40);
            worst = Math.min(worst, s);
            mean += s / 4;
            // A corner cut off by the photo edge cannot be judged, so it passes.
            // A side that runs past its real corner has nothing under its end.
            ends = Math.min(ends, support(grad, threshold, p, q, 0.015, 0.1, 6, 6, 1), support(grad, threshold, p, q, 0.9, 0.985, 6, 6, 1));
          }
          if (worst < 0.5 || mean < 0.65 || ends < 0.3) continue;
          quads.push({ corners, area, score: ((worst + mean) / 2) * (0.6 + 0.4 * ends) });
        }
      }
    }
  }
  quads.sort((p, q) => q.score - p.score);
  const near = Math.hypot(w, h) * 0.025;
  const kept = [];
  for (const quad of quads) {
    if (kept.some((o) => o.corners.every((c, i) => Math.hypot(c.x - quad.corners[i].x, c.y - quad.corners[i].y) < near))) continue;
    kept.push(quad);
  }
  return kept;
}

/** Margins (top, right, bottom, left) between an outer quad and an inner one, as shares of the outer size. */
function margins(outer, inner) {
  const mid = (c, i) => ({ x: (c[i].x + c[(i + 1) % 4].x) / 2, y: (c[i].y + c[(i + 1) % 4].y) / 2 });
  return [0, 1, 2, 3].map((i) => {
    const a = outer[i];
    const b = outer[(i + 1) % 4];
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const p = mid(inner, i);
    const depth = ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / length;
    const across = Math.hypot(mid(outer, i).x - mid(outer, (i + 2) % 4).x, mid(outer, i).y - mid(outer, (i + 2) % 4).y);
    return depth / across;
  });
}

/** Start at the outermost strong quad, then step into a frame or mat when the margins are even. */
function chooseBest(quads) {
  const top = Math.max(...quads.map((q) => q.score));
  const strong = quads.filter((q) => q.score >= top * 0.75);
  let current = strong.reduce((a, b) => (b.area > a.area ? b : a));
  for (let step = 0; step < 2; step += 1) {
    const framed = strong.filter((q) => {
      const m = margins(current.corners, q.corners);
      return m.every((v) => v >= 0.02 && v <= 0.22) && Math.max(...m) <= 2.5 * Math.min(...m);
    });
    if (!framed.length) break;
    current = framed.reduce((a, b) => (b.score > a.score ? b : a));
  }
  return current;
}

/** Weighted least squares of d = k0 + k1 t (+ k2 t(1-t)), with outliers down-weighted. */
function robustFit(samples, curved) {
  const n = curved ? 3 : 2;
  const basis = (t) => [1, t, t * (1 - t)].slice(0, n);
  // Start from the median so that a few wild samples cannot pull the fit.
  const median = samples.map((s) => s.d).sort((a, b) => a - b)[samples.length >> 1];
  let fit = [median, 0, 0];
  const value = (t) => basis(t).reduce((sum, v, i) => sum + v * fit[i], 0);
  for (const cut of [8, 5, 3, 2, 1.5, 1.5, 1.5]) {
    const m = Array.from({ length: n }, () => new Array(n + 1).fill(0));
    for (const { t, d } of samples) {
      const e = Math.abs(d - value(t));
      const weight = e <= cut ? 1 : (cut / e) ** 3;
      const row = basis(t);
      for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) m[i][j] += weight * row[i] * row[j];
        m[i][n] += weight * row[i] * d;
      }
    }
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < n; j += 1) {
        if (i === j || !m[i][i]) continue;
        const f = m[j][i] / m[i][i];
        for (let k = i; k <= n; k += 1) m[j][k] -= f * m[i][k];
      }
    }
    fit = [0, 1, 2].map((i) => (i < n && m[i][i] ? m[i][n] / m[i][i] : 0));
  }
  const inliers = samples.filter((s) => Math.abs(s.d - value(s.t)) <= 2).length / samples.length;
  return { fit, inliers };
}

/** Looks for the edge along the normal of each side, and returns sharper corners and bows. */
function refine(image, corners) {
  const { data, width: w, height: h } = image;
  const read = (x, y, c) => {
    const x0 = Math.min(w - 2, Math.max(0, x | 0));
    const y0 = Math.min(h - 2, Math.max(0, y | 0));
    const fx = Math.min(1, Math.max(0, x - x0));
    const fy = Math.min(1, Math.max(0, y - y0));
    const i = (y0 * w + x0) * 3 + c;
    const a = data[i] + (data[i + 3] - data[i]) * fx;
    const b = data[i + w * 3] + (data[i + w * 3 + 3] - data[i + w * 3]) * fx;
    return a + (b - a) * fy;
  };
  const sides = corners.map((a, side) => {
    const b = corners[(side + 1) % 4];
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = -(b.y - a.y) / length;
    const ny = (b.x - a.x) / length;
    const reach = Math.max(6, Math.round(length * 0.035));
    const samples = [];
    for (let s = 0; s < 24; s += 1) {
      const t = 0.05 + (0.9 * s) / 23;
      const px = a.x + (b.x - a.x) * t;
      const py = a.y + (b.y - a.y) * t;
      if (px < 2 || py < 2 || px > w - 3 || py > h - 3) continue;
      const strength = (d) => {
        const x = px + nx * d;
        const y = py + ny * d;
        if (x < 2 || y < 2 || x > w - 3 || y > h - 3) return 0;
        let best = 0;
        for (let c = 0; c < 3; c += 1) best = Math.max(best, Math.abs(read(x + nx, y + ny, c) - read(x - nx, y - ny, c)));
        return best * (1 - (0.5 * Math.abs(d)) / reach);
      };
      let best = 0;
      let at = 0;
      for (let d = -reach; d <= reach; d += 1) {
        const v = strength(d);
        if (v > best) {
          best = v;
          at = d;
        }
      }
      if (best < 5) continue;
      const before = strength(at - 1);
      const after = strength(at + 1);
      const curve = before - 2 * best + after;
      samples.push({ t, d: at + (curve < 0 ? (0.5 * (before - after)) / curve : 0) });
    }
    let offset = [0, 0];
    let sag = 0;
    if (samples.length >= 12) {
      const line = robustFit(samples, false);
      const arc = robustFit(samples, true);
      const bow = arc.fit[2] / 4;
      const bowed = Math.abs(bow) > Math.max(1.2, length * 0.004) && arc.inliers >= 0.75 && arc.inliers > line.inliers + 0.1;
      const chosen = bowed ? arc : line;
      offset = [chosen.fit[0], chosen.fit[0] + chosen.fit[1]];
      if (bowed) sag = bow;
    }
    const from = { x: a.x + nx * offset[0], y: a.y + ny * offset[0] };
    const to = { x: b.x + nx * offset[1], y: b.y + ny * offset[1] };
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const cos = -Math.sin(angle);
    const sin = Math.cos(angle);
    return { cos, sin, rho: from.x * cos + from.y * sin, sag };
  });
  const limit = Math.hypot(w, h) * 0.03;
  const sharp = corners.map((c, i) => {
    const p = intersect(sides[(i + 3) % 4], sides[i]);
    return Math.hypot(p.x - c.x, p.y - c.y) < limit ? p : c;
  });
  const bows = sides.map((side, i) => {
    if (!side.sag) return null;
    const a = sharp[i];
    const b = sharp[(i + 1) % 4];
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: (a.x + b.x) / 2 - ((b.y - a.y) / length) * side.sag, y: (a.y + b.y) / 2 + ((b.x - a.x) / length) * side.sag };
  });
  return { corners: sharp, bows };
}

export function detectOutlines(raster) {
  const grad = gradient(shrink(raster, COARSE_SIDE));
  // The threshold follows the noise of the picture, inside fixed limits.
  const sample = [];
  for (let i = 0; i < grad.mag.length; i += 7) sample.push(grad.mag[i]);
  sample.sort((a, b) => a - b);
  const threshold = Math.min(14, Math.max(6, sample[sample.length >> 1] * 2.5));
  const quads = findQuads(grad, threshold);
  if (!quads.length) return { candidates: [], best: -1 };

  const best = chooseBest(quads);
  const chosen = [best];
  const outer = quads.filter((q) => q.score >= quads[0].score * 0.75).reduce((a, b) => (b.area > a.area ? b : a));
  // Extra candidates must differ in every corner, so that mixed versions of one rectangle do not fill the list.
  const apart = Math.hypot(grad.width, grad.height) * 0.03;
  const distinct = (q) => chosen.every((o) => o !== q && q.corners.every((c, i) => Math.hypot(c.x - o.corners[i].x, c.y - o.corners[i].y) > apart));
  if (outer !== best) chosen.push(outer);
  for (const quad of quads) if (chosen.length < 5 && distinct(quad)) chosen.push(quad);
  chosen.sort((a, b) => b.area - a.area);

  const fine = shrink(raster, FINE_SIDE);
  const sx = fine.width / grad.width;
  const sy = fine.height / grad.height;
  const unit = (p) => ({ x: Math.min(1, Math.max(0, p.x / fine.width)), y: Math.min(1, Math.max(0, p.y / fine.height)) });
  const candidates = chosen.map((quad) => {
    const { corners, bows } = refine(fine, quad.corners.map((p) => ({ x: p.x * sx, y: p.y * sy })));
    return { corners: corners.map(unit), edges: bows.map((p) => (p ? [unit(p)] : [])) };
  });
  return { candidates, best: chosen.indexOf(best) };
}
