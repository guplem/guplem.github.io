// The outline of the picture: four corners plus optional extra points on each edge.
// All coordinates are normalised to the source image (0..1).

const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp01 = (v) => Math.min(1, Math.max(0, v));

export function fullOutline() {
  return {
    corners: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }],
    edges: [[], [], [], []],
  };
}

export function cloneOutline(outline) {
  return {
    corners: outline.corners.map((p) => ({ ...p })),
    edges: outline.edges.map((edge) => edge.map((p) => ({ ...p }))),
  };
}

/** Centripetal Catmull-Rom segment from p1 to p2 at t in 0..1. */
function catmull(p0, p1, p2, p3, t) {
  const knot = (a, b) => Math.max(1e-6, Math.sqrt(dist(a, b)));
  const t1 = knot(p0, p1);
  const t2 = t1 + knot(p1, p2);
  const t3 = t2 + knot(p2, p3);
  const u = t1 + (t2 - t1) * t;
  const mix = (a, b, ta, tb) => lerp(a, b, (u - ta) / (tb - ta));
  const a1 = mix(p0, p1, 0, t1);
  const a2 = mix(p1, p2, t1, t2);
  const a3 = mix(p2, p3, t2, t3);
  return mix(mix(a1, a2, 0, t2), mix(a2, a3, t1, t3), t1, t2);
}

/** Samples of one edge. Each sample also carries the index of its segment. */
function sampleEdge(outline, edge, aspect, samples) {
  // Work in units of image width, so that distances are true.
  const scale = (p) => ({ x: p.x, y: p.y / aspect });
  const points = [outline.corners[edge], ...outline.edges[edge], outline.corners[(edge + 1) % 4]].map(scale);
  const n = points.length;
  // A phantom end point continues the parabola through the last three points.
  const phantom = (a, b, c) => ({ x: 3 * a.x - 3 * b.x + c.x, y: 3 * a.y - 3 * b.y + c.y });
  const full = n > 2
    ? [phantom(points[0], points[1], points[2]), ...points, phantom(points[n - 1], points[n - 2], points[n - 3])]
    : points;
  const lengths = points.slice(1).map((p, i) => dist(p, points[i]));
  const total = lengths.reduce((a, b) => a + b, 0) || 1;
  const out = [];
  for (let s = 0; s < n - 1; s += 1) {
    const count = Math.max(2, Math.round((samples * lengths[s]) / total));
    for (let i = s === 0 ? 0 : 1; i <= count; i += 1) {
      const t = i / count;
      const p = n > 2 ? catmull(full[s], full[s + 1], full[s + 2], full[s + 3], t) : lerp(points[0], points[1], t);
      out.push({ x: p.x, y: p.y * aspect, segment: s });
    }
  }
  return out;
}

export function edgeCurve(outline, edge, aspect = 1, samples = 32) {
  return sampleEdge(outline, edge, aspect, samples).map(({ x, y }) => ({ x, y }));
}

export function nearestOnOutline(outline, point, aspect = 1) {
  let best = null;
  for (let edge = 0; edge < 4; edge += 1) {
    const curve = sampleEdge(outline, edge, aspect, 64);
    for (let i = 1; i < curve.length; i += 1) {
      const a = curve[i - 1];
      const b = curve[i];
      const dx = b.x - a.x;
      const dy = (b.y - a.y) / aspect;
      const px = point.x - a.x;
      const py = (point.y - a.y) / aspect;
      const t = clamp01((px * dx + py * dy) / (dx * dx + dy * dy || 1));
      const distance = Math.hypot(px - dx * t, py - dy * t);
      if (!best || distance < best.distance) best = { edge, index: b.segment, point: lerp(a, b, t), distance };
    }
  }
  return best;
}

export function insertPoint(outline, edge, index, point) {
  const next = cloneOutline(outline);
  next.edges[edge].splice(index, 0, { x: clamp01(point.x), y: clamp01(point.y) });
  return next;
}

export function movePoint(outline, handle, point) {
  const next = cloneOutline(outline);
  const p = { x: clamp01(point.x), y: clamp01(point.y) };
  if (handle.kind === "corner") next.corners[handle.corner] = p;
  else next.edges[handle.edge][handle.index] = p;
  return next;
}

export function removePoint(outline, handle) {
  const next = cloneOutline(outline);
  if (handle.kind === "point") next.edges[handle.edge].splice(handle.index, 1);
  return next;
}

/** True when the corners form a convex, clockwise (on screen) shape that is not tiny. */
export function isUsable(outline) {
  const c = outline.corners;
  let area = 0;
  for (let i = 0; i < 4; i += 1) {
    const a = c[i];
    const b = c[(i + 1) % 4];
    const d = c[(i + 2) % 4];
    if ((b.x - a.x) * (d.y - b.y) - (b.y - a.y) * (d.x - b.x) <= 1e-6) return false;
    area += (a.x * b.y - b.x * a.y) / 2;
  }
  return area > 0.002;
}
