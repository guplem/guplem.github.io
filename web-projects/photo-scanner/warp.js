// Flattens the outlined area: perspective through a homography, curved edges through a Coons patch.
import { edgeCurve } from "./outline.js";

/** Homography from the unit square (TL, TR, BR, BL) to the four points q. */
export function squareToQuad(q) {
  const [a, b, c, d] = q;
  const sx = a.x - b.x + c.x - d.x;
  const sy = a.y - b.y + c.y - d.y;
  const dx1 = b.x - c.x;
  const dx2 = d.x - c.x;
  const dy1 = b.y - c.y;
  const dy2 = d.y - c.y;
  const det = dx1 * dy2 - dx2 * dy1 || 1e-9;
  const g = (sx * dy2 - dx2 * sy) / det;
  const h = (dx1 * sy - sx * dy1) / det;
  return [b.x - a.x + g * b.x, d.x - a.x + h * d.x, a.x, b.y - a.y + g * b.y, d.y - a.y + h * d.y, a.y, g, h, 1];
}

export function applyH(m, x, y) {
  const w = m[6] * x + m[7] * y + m[8];
  return { x: (m[0] * x + m[1] * y + m[2]) / w, y: (m[3] * x + m[4] * y + m[5]) / w };
}

function invert(m) {
  const [a, b, c, d, e, f, g, h, i] = m;
  return [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d];
}

const toPixels = (points, w, h) => points.map((p) => ({ x: p.x * w, y: p.y * h }));

const lengthOf = (points) => points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i].x, p.y - points[i].y), 0);

/** True width/height of the rectangle seen in perspective (Zhang and He). Null when it degenerates. */
export function perspectiveAspect(corners, srcW, srcH) {
  const [tl, tr, br, bl] = corners.map((p) => [p.x * srcW - srcW / 2, p.y * srcH - srcH / 2, 1]);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const k2 = dot(cross(tl, br), bl) / dot(cross(tr, br), bl);
  const k3 = dot(cross(tl, br), tr) / dot(cross(bl, br), tr);
  const n2 = tr.map((v, i) => k2 * v - tl[i]);
  const n3 = bl.map((v, i) => k3 * v - tl[i]);
  const len2 = n2[0] ** 2 + n2[1] ** 2;
  const len3 = n3[0] ** 2 + n3[1] ** 2;
  let ratio2;
  if (Math.abs(n2[2]) < 1e-3 || Math.abs(n3[2]) < 1e-3) {
    ratio2 = len2 / len3;
  } else {
    const f2 = -(n2[0] * n3[0] + n2[1] * n3[1]) / (n2[2] * n3[2]);
    if (!(f2 > 0)) return null;
    ratio2 = (len2 / f2 + n2[2] ** 2) / (len3 / f2 + n3[2] ** 2);
  }
  const ratio = Math.sqrt(ratio2);
  return Number.isFinite(ratio) && ratio > 0 ? ratio : null;
}

export function outputSize(outline, srcW, srcH, aspect = "auto", maxSide = null) {
  const side = (i) => lengthOf(toPixels(edgeCurve(outline, i, srcW / srcH), srcW, srcH));
  const [top, right, bottom, left] = [0, 1, 2, 3].map(side);
  let ratio = typeof aspect === "number" && aspect > 0 ? aspect : null;
  if (!ratio) {
    const sides = (top + bottom) / (left + right || 1);
    ratio = perspectiveAspect(outline.corners, srcW, srcH);
    if (!ratio || ratio / sides > 1.6 || sides / ratio > 1.6) ratio = sides || 1;
  }
  let width = Math.max(top, bottom, Math.max(left, right) * ratio);
  let height = width / ratio;
  const limit = maxSide || 10000;
  const scale = Math.min(1, limit / Math.max(width, height));
  width = Math.max(1, Math.round(width * scale));
  height = Math.max(1, Math.round(height * scale));
  return { width, height };
}

/** Points at equal arc-length steps of a polyline, read at t in 0..1. */
function alongPolyline(points, ts) {
  const acc = [0];
  for (let i = 1; i < points.length; i += 1) acc.push(acc[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
  const total = acc[acc.length - 1];
  let j = 1;
  return ts.map((t) => {
    const s = t * total;
    while (j < points.length - 1 && acc[j] < s) j += 1;
    const k = (s - acc[j - 1]) / (acc[j] - acc[j - 1] || 1);
    const a = points[j - 1];
    const b = points[j];
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
  });
}

export function warp(raster, outline, { width, height }) {
  const { data: src, width: sw, height: sh } = raster;
  const quad = toPixels(outline.corners, sw, sh);
  const H = squareToQuad(quad);
  const inverse = invert(H);

  let area = 0;
  for (let i = 0; i < 4; i += 1) area += (quad[i].x * quad[(i + 1) % 4].y - quad[(i + 1) % 4].x * quad[i].y) / 2;
  const n = Math.abs(area) / (width * height) > 1.5 ? 2 : 1;
  const cols = width * n;
  const rows = height * n;

  // Displacement of each curved edge from the straight side, in the rectified square.
  const table = (edge, count, flip, base) => {
    const curve = toPixels(edgeCurve(outline, edge, sw / sh, 128), sw, sh).map((p) => applyH(inverse, p.x, p.y));
    if (flip) curve.reverse();
    const ts = Array.from({ length: count }, (_, i) => (i + 0.5) / count);
    const out = new Float64Array(count * 2);
    const straight = outline.edges[edge].length === 0;
    if (!straight) {
      alongPolyline(curve, ts).forEach((p, i) => {
        const [bx, by] = base(ts[i]);
        out[i * 2] = p.x - bx;
        out[i * 2 + 1] = p.y - by;
      });
    }
    return out;
  };
  const top = table(0, cols, false, (u) => [u, 0]);
  const bottom = table(2, cols, true, (u) => [u, 1]);
  const left = table(3, rows, true, (v) => [0, v]);
  const right = table(1, rows, false, (v) => [1, v]);

  const out = new Uint8ClampedArray(width * height * 4);
  const acc = new Float32Array(width * 4);
  const maxX = sw - 1;
  const maxY = sh - 1;
  for (let y = 0; y < height; y += 1) {
    acc.fill(0);
    for (let j = 0; j < n; j += 1) {
      const row = y * n + j;
      const v = (row + 0.5) / rows;
      const lx = left[row * 2];
      const ly = left[row * 2 + 1];
      const rx = right[row * 2];
      const ry = right[row * 2 + 1];
      for (let col = 0; col < cols; col += 1) {
        const u = (col + 0.5) / cols;
        const c = col * 2;
        const px = u + (1 - v) * top[c] + v * bottom[c] + (1 - u) * lx + u * rx;
        const py = v + (1 - v) * top[c + 1] + v * bottom[c + 1] + (1 - u) * ly + u * ry;
        const w = H[6] * px + H[7] * py + 1;
        let sx = (H[0] * px + H[1] * py + H[2]) / w - 0.5;
        let sy = (H[3] * px + H[4] * py + H[5]) / w - 0.5;
        sx = sx < 0 ? 0 : sx > maxX ? maxX : sx;
        sy = sy < 0 ? 0 : sy > maxY ? maxY : sy;
        const x0 = sx | 0;
        const y0 = sy | 0;
        const fx = sx - x0;
        const fy = sy - y0;
        const i00 = (y0 * sw + x0) * 4;
        const i10 = x0 < maxX ? i00 + 4 : i00;
        const i01 = y0 < maxY ? i00 + sw * 4 : i00;
        const i11 = i01 + i10 - i00;
        const k = ((col / n) | 0) * 4;
        for (let ch = 0; ch < 4; ch += 1) {
          const a = src[i00 + ch] + (src[i10 + ch] - src[i00 + ch]) * fx;
          const b = src[i01 + ch] + (src[i11 + ch] - src[i01 + ch]) * fx;
          acc[k + ch] += a + (b - a) * fy;
        }
      }
    }
    const offset = y * width * 4;
    for (let k = 0; k < width * 4; k += 1) out[offset + k] = acc[k] / (n * n);
  }
  return { data: out, width, height };
}
