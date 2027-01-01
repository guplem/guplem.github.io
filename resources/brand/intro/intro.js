// The Triunity Studios opening. Each scene is a pure function of the time, so any frame can be drawn alone.
import { P } from './parts.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const part = (t, from, long) => clamp((t - from) / long);
const mix = (a, b, k) => a + (b - a) * k;
const outCubic = k => 1 - (1 - k) ** 3;
const outQuint = k => 1 - (1 - k) ** 5;
const inOut = k => k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2;
const soft = k => k * k * (3 - 2 * k);

const S = P.sym, NS = 'http://www.w3.org/2000/svg';
const centre = b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
const MID = [(P.bb[0] + P.bb[2]) / 2, (P.bb[1] + P.bb[3]) / 2];
const SYM = centre(P.sb);
const path = new Map();
const shape = e => path.get(e) ?? path.set(e, new Path2D(e.d)).get(e);
// One length per closed line: a dash pattern begins again at each of them.
const lengths = new Map();
function lines(e) {
  if (!lengths.has(e)) lengths.set(e, e.d.split('M').slice(1).map(s => {
    const p = document.createElementNS(NS, 'path'); p.setAttribute('d', 'M' + s);
    return { path: new Path2D('M' + s), long: p.getTotalLength() };
  }));
  return lengths.get(e);
}
const fill = (c, e) => c.fill(shape(e), 'evenodd');

/** A long piece grows from one tip to the other, and its end is round at each moment. */
function grow(c, e, k, back = false) {
  if (k <= 0) return;
  if (k >= 1) return fill(c, e);
  const s = e.sec, x0 = s[0][0], x1 = s.at(-1)[0], tau = (x1 - x0) * .4, head = k * (x1 - x0 + tau);
  const [ux, uy] = e.u, up = [], low = [];
  for (const [x, a, b] of s) {
    const z = clamp((head - (back ? x1 - x : x - x0)) / tau); if (z <= 0) continue;
    const w = Math.sqrt(1 - (1 - z) ** 2), m = (a + b) / 2, h = (b - a) / 2 * w;
    const at = y => [e.A[0] + ux * x - uy * y, e.A[1] + uy * x + ux * y];
    up.push(at(m - h)); low.push(at(m + h));
  }
  if (up.length < 2) return;
  c.beginPath(); for (const [x, y] of [...up, ...low.reverse()]) c.lineTo(x, y); c.fill();
}
/** The almond opens like an eye. Above 1 it is a little wider than at rest. */
function lids(c, e, k, whole) { if (Math.abs(k - 1) < 1e-4) fill(c, e); else if (k > 0) open(c, e, k, whole); }
function open(c, e, k, whole = k) {
  if (k <= 0) return;
  const [ux, uy] = e.u, n = e.sec.length, up = [], low = [], mid = (e.sec[0][0] + e.sec[n - 1][0]) / 2, wide = mix(.35, 1, outCubic(clamp(whole * 1.6)));
  for (const [x0, a, b] of e.sec) {
    const x = mid + (x0 - mid) * wide, m = (a + b) / 2, h = (b - a) / 2 * k;
    const at = y => [e.A[0] + ux * x - uy * y, e.A[1] + uy * x + ux * y];
    up.push(at(m - h)); low.push(at(m + h));
  }
  c.beginPath(); for (const [x, y] of [...up, ...low.reverse()]) c.lineTo(x, y); c.fill();
}
/** A fin is not a plain band, so a growing round brush paints it from its tip. */
const BRUSH = { finL: [-500, 302, -230, 215, 300], finR: [207, 214, 440, -130, 335] };
function brush(c, e, k) {
  if (k <= 0) return; if (k >= 1) return fill(c, e);
  const [ax, ay, bx, by, r] = BRUSH[e === S.finL ? 'finL' : 'finR'];
  c.save(); c.beginPath();
  for (let i = 0; i <= 40; i++) { const q = k * i / 40, x = mix(ax, bx, q), y = mix(ay, by, q), R = mix(8, r, q); c.moveTo(x + R, y); c.arc(x, y, R, 0, 7); }
  c.clip(); fill(c, e); c.restore();
}
function moved(c, dx, dy, a, draw) { if (a <= 0) return; c.save(); c.globalAlpha *= clamp(a); c.translate(dx, dy); draw(); c.restore(); }

// ---- letters
const LINE1 = [-345, 92], LINE2 = [94, 243];
function rise(c, list, [top, low], t, from, step, long) {
  list.forEach((e, i) => {
    const k = outQuint(part(t, from + i * step, long)); if (k <= 0) return;
    c.save(); c.beginPath(); c.rect(e.box[0] - 6, top, e.box[2] - e.box[0] + 12, low - top); c.clip();
    c.translate(0, (low - top) * (1 - k)); fill(c, e); c.restore();
  });
}
function spread(c, t, from, long) {
  const m = (P.sub[0].box[0] + P.sub.at(-1).box[2]) / 2;
  P.sub.forEach((e, i) => {
    const k = outCubic(part(t, from + Math.abs(i - 3) * .05, long));
    moved(c, (centre(e.box)[0] - m) * -.28 * (1 - k), 0, soft(part(t, from + Math.abs(i - 3) * .05, long * .7)), () => fill(c, e));
  });
}
/** The symbol begins large in the middle, and goes to its place when the name comes. */
function camera(c, k, big = 1.3) {
  const z = mix(big, 1, k);
  c.translate(MID[0], MID[1]); c.scale(z, z); c.translate(-mix(SYM[0], MID[0], k), -mix(SYM[1], MID[1], k));
}

const inQuad = k => k * k;
/** After a thing lands, it rings like the bar that was struck. */
const ring = (t, size = 1) => t <= 0 ? 0 : size * Math.exp(-t / .095) * Math.sin(t * 2 * Math.PI / .25);
/** From 0 to 1, and it arrives exactly on the note with speed. Then it swings over its place and rests. */
const land = (t, note, way, over = .1) => inQuad(part(t, note - way, way)) + ring(t - note, over);

/** The picture plays the melody: each part of the logo lands on its own note. */
export const mirada = s => ({ settled: s.end[1], draw(c, t) {
  const b = s.bounce;
  const [shut, wake] = s.blink, first = s.name[0], last = s.end[1];
  camera(c, inOut(part(t, wake + .02, Math.max(.45, first - wake + .1))), 1.3);
  // The whole logo feels the last note.
  const beat = 1 + ring(t - last, .022 * Math.max(b, .6)); c.translate(...MID); c.scale(beat, beat); c.translate(-MID[0], -MID[1]);
  const eye = centre(S.iris.box);
  ['brow', 'finL', 'finR', 'p3', 'p4'].forEach((n, i) => {
    const note = s.pieces[i], k = land(t, note, .15, .16 * b), z = mix(.62, 1, k), a = soft(part(t, note - .13, .12)); if (a <= 0) return;
    c.save(); c.globalAlpha *= a; c.translate(...eye); c.scale(z, z); c.translate(-eye[0], -eye[1]); fill(c, S[n]); c.restore();
  });
  // Shut on the first click, open again on the second.
  const lid = part(t, s.eye - .34, .34), up = soft(lid) + ring(t - s.eye, .16 * b);
  const close = inQuad(part(t, shut - .09, .09)), open2 = part(t, wake - .07, .07) ** 2, look = t < shut ? 1 - .95 * close : .05 + .95 * open2 + ring(t - wake, .14 * b);
  lids(c, S.iris, up * look, lid);
  const syllables = [[0, 1, 2], [3], [4, 5], [6, 7]];
  syllables.forEach((letters, i) => letters.forEach((l, j) => {
    const e = P.word[l], note = s.name[i] - (letters.length - 1 - j) * .022, k = land(t, note, .14, .07 * b); if (t <= note - .14) return;
    c.save(); c.beginPath(); c.rect(e.box[0] - 8, -460, e.box[2] - e.box[0] + 16, 460 + LINE1[1]); c.clip(); c.translate(0, 440 * (1 - k)); fill(c, e); c.restore();
  }));
  [[0, 1, 2], [3, 4, 5, 6]].forEach((letters, i) => letters.forEach((l, j) => {
    const e = P.sub[l], note = s.end[i] - (letters.length - 1 - j) * .016, [x, y] = centre(e.box), z = mix(.3, 1, land(t, note, .12, .16 * b)), a = soft(part(t, note - .12, .09)); if (a <= 0) return;
    c.save(); c.globalAlpha *= a; c.translate(x, y); c.scale(z, z); c.translate(-x, -y); fill(c, e); c.restore();
  }));
} });
function inOutSoft(k) { return mix(soft(k), outCubic(k), .55); }

export const HOLD = 1.5, FADE = .55;
export const long = s => s.settled + HOLD + FADE;

/** Draws one frame. A very slow push forward keeps the picture alive while the logo stands. */
export function draw(c, scene, t, w, h, { ink = '#fff', size = .6 } = {}) {
  const all = long(scene), z = Math.min(w * size / (P.bb[2] - P.bb[0]), h * .5 / (P.bb[3] - P.bb[1])) * mix(.985, 1.02, t / all);
  c.clearRect(0, 0, w, h); c.save(); c.fillStyle = ink; c.globalAlpha = 1 - soft(part(t, all - FADE, FADE));
  c.translate(w / 2, h / 2); c.scale(z, z); c.translate(-MID[0], -MID[1]); scene.draw(c, t); c.restore();
}
