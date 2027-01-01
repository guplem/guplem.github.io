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
/** The almond opens like an eye. */
function open(c, e, k, whole = k) {
  if (k <= 0) return; if (k >= 1) return fill(c, e);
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

export const SCENES = [
  { id: 'vuelo', name: 'Vuelo', text: 'Cada franja crece de una punta a la otra, como una pincelada. La almendra se abre al final y el nombre sube letra a letra.', settled: 2.75, draw(c, t) {
    camera(c, inOut(part(t, 1.15, .95)));
    const g = (e, from, long, f) => { const k = inOutSoft(part(t, from, long)), d = 90 * (1 - outCubic(part(t, from, long))); c.save(); c.translate(-S.brow.u[0] * d, -S.brow.u[1] * d); f(c, e, k); c.restore(); };
    g(S.brow, .1, .95, grow); g(S.p3, .24, .9, grow); g(S.p4, .38, .85, grow);
    g(S.finL, .3, .9, brush); g(S.finR, .48, .95, brush);
    open(c, S.iris, outCubic(part(t, .85, .65)));
    rise(c, P.word, LINE1, t, 1.45, .05, .75); spread(c, t, 2, .7);
  } },
  { id: 'encaje', name: 'Encaje', text: 'Las seis piezas llegan deslizándose por su propia línea y encajan a la vez. El nombre sale de detrás del símbolo.', settled: 2.6, draw(c, t) {
    const k = inOut(part(t, 1.1, 1)); camera(c, k);
    const u = S.brow.u, way = { brow: [u[0], u[1], 620], p3: [-u[0], -u[1], 620], p4: [u[0], u[1], 520], finL: [-u[0], -u[1], 300], finR: [u[0], u[1], 300], iris: [-u[1], u[0], 260] };
    Object.entries(way).forEach(([n, [x, y, far]], i) => {
      const from = .05 + i * .08, d = far * (1 - outQuint(part(t, from, 1.15)));
      moved(c, x * d, y * d, soft(part(t, from + .06, .42)), () => fill(c, S[n]));
    });
    const w = outQuint(part(t, 1.3, 1.1)); if (w > 0) {
      c.save(); c.beginPath(); c.rect(600, -420, 1700, 560); c.clip(); c.translate(-1650 * (1 - w), 0); P.word.forEach(e => fill(c, e)); c.restore();
    }
    spread(c, t, 1.9, .7);
  } },
  { id: 'trazo', name: 'Trazo', text: 'Una línea fina dibuja primero los contornos, como un plano. Después el logo entero se rellena de una pasada.', settled: 3.2, draw(c, t) {
    camera(c, inOut(part(t, .9, 1.1)));
    const ink = (e, from, long) => { const k = inOut(part(t, from, long)); if (k <= .004) return; c.lineWidth = 8; c.lineCap = 'round'; c.strokeStyle = c.fillStyle;
      for (const l of lines(e)) { c.setLineDash([l.long * k, l.long * 2]); c.stroke(l.path); } c.setLineDash([]); };
    const sweep = inOutSoft(part(t, 1.95, 1.05)), out = 1 - part(t, 2.95, .2);
    c.save(); c.globalAlpha *= out;
    ['brow', 'p3', 'p4', 'finL', 'finR', 'iris'].forEach((n, i) => ink(S[n], .05 + i * .09, 1.2));
    P.word.forEach((e, i) => ink(e, 1 + i * .09, .75)); P.sub.forEach((e, i) => ink(e, 1.35 + i * .07, .6)); c.restore();
    if (sweep > 0) { const x = mix(P.bb[0] - 420, P.bb[2] + 60, sweep); c.save(); c.beginPath(); c.moveTo(-3000, -900); c.lineTo(x + 420, -900); c.lineTo(x - 260, 900); c.lineTo(-3000, 900); c.clip();
      [...Object.values(S), ...P.word, ...P.sub].forEach(e => fill(c, e)); c.restore(); }
  } },
  { id: 'mirada', name: 'Mirada', text: 'La almendra se abre como un ojo, las demás piezas nacen a su alrededor, parpadea una vez y aparece el nombre.', settled: 3.15, draw(c, t) {
    camera(c, inOut(part(t, 1.6, .95)), 1.3);
    const eye = centre(S.iris.box);
    [['finL', 0], ['finR', .05], ['brow', .06], ['p3', .16], ['p4', .26]].forEach(([n, after]) => {
      const k = outQuint(part(t, .5 + after, 1)), z = mix(.55, 1, k); if (k <= 0) return;
      c.save(); c.globalAlpha *= soft(part(t, .5 + after, .4)); c.translate(...eye); c.scale(z, z); c.translate(-eye[0], -eye[1]); fill(c, S[n]); c.restore();
    });
    const blink = 1 - .94 * Math.sin(Math.PI * soft(part(t, 1.42, .3)));
    const lid = outCubic(part(t, .08, .6)); open(c, S.iris, lid * blink, lid);
    rise(c, P.word, LINE1, t, 1.85, .05, .75); spread(c, t, 2.4, .7);
  } },
];
function inOutSoft(k) { return mix(soft(k), outCubic(k), .55); }

export const HOLD = 1.5, FADE = .55;
export const long = s => s.settled + HOLD + FADE;

/** Draws one frame. A very slow push forward keeps the picture alive while the logo stands. */
export function draw(c, scene, t, w, h, { ink = '#fff', size = .6 } = {}) {
  const all = long(scene), z = Math.min(w * size / (P.bb[2] - P.bb[0]), h * .5 / (P.bb[3] - P.bb[1])) * mix(.985, 1.02, t / all);
  c.clearRect(0, 0, w, h); c.save(); c.fillStyle = ink; c.globalAlpha = 1 - soft(part(t, all - FADE, FADE));
  c.translate(w / 2, h / 2); c.scale(z, z); c.translate(-MID[0], -MID[1]); scene.draw(c, t); c.restore();
}
