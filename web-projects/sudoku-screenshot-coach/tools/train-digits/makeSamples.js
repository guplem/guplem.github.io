// Step 2 of 3: spoil the clean glyphs the way a camera does, and pass each cell
// through the same code the page uses, so the network trains on what it will see.
//
// Usage: bun makeSamples.js <folder> <count> <seed> <train|check>
// Writes <kind>.x.bin (float32 pictures) and <kind>.y.bin (labels, 0 = not a digit).

import { readFileSync, writeFileSync } from "node:fs";
import { PATCH_SIZE } from "../../vision/digitNet.js";
import { cropCell, readCell } from "../../vision/digits.js";
import { FONT_5X7 } from "../../vision/testFixtures.js";

const [folder, countText, seedText, kind] = process.argv.slice(2);
const count = Number(countText);
const CELL = 48;
const GLYPH = 64;
/** Font families the network never trains on, kept to check it. */
const HELD_OUT = ["font:lora", "font:karla", "font:archivo", "font:kalam", "font:arvo", "font:cabin"];

let seed = Number(seedText);
/** mulberry32: a small random generator that gives the same samples every time. */
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const between = (low, high) => low + (high - low) * random();
const chance = (share) => random() < share;
const pick = (list) => list[Math.floor(random() * list.length)];

const pixels = readFileSync(`${folder}/glyphs.bin`);
const about = JSON.parse(readFileSync(`${folder}/glyphs.json`, "utf8"));
const byKind = { font: Array.from({ length: 10 }, () => []), hand: Array.from({ length: 10 }, () => []) };
about.forEach(([digit, group], index) => {
  const isCheck = group === "hand" ? index % 10 === 0 : HELD_OUT.includes(group);
  if (isCheck !== (kind === "check")) return;
  byKind[group === "hand" ? "hand" : "font"][digit].push(pixels.subarray(index * GLYPH * GLYPH, (index + 1) * GLYPH * GLYPH));
});

/** The 5 x 7 pixel digits of the test screenshots, as one more typeface. */
const pixelGlyph = (digit) => {
  const rows = FONT_5X7[digit];
  const out = new Uint8Array(GLYPH * GLYPH);
  for (let y = 0; y < 56; y += 1) {
    for (let x = 0; x < 40; x += 1) if (rows[Math.floor(y / 8)][Math.floor(x / 8)] === "#") out[(y + 4) * GLYPH + x + 12] = 255;
  }
  return out;
};
const PIXEL = Array.from({ length: 10 }, (_, digit) => (digit ? pixelGlyph(digit) : null));

/** A 7 with a bar through its stem, the way much of Europe writes it. */
const barred = (glyph) => {
  const out = Uint8Array.from(glyph);
  const middle = between(28, 38);
  const tilt = between(-0.35, 0.1);
  const half = between(8, 17);
  const thick = between(1.5, 4);
  const row = Math.round(middle);
  let sum = 0;
  let weight = 0;
  for (let x = 0; x < GLYPH; x += 1) {
    sum += x * glyph[row * GLYPH + x];
    weight += glyph[row * GLYPH + x];
  }
  const stem = weight ? sum / weight : GLYPH / 2;
  for (let y = 0; y < GLYPH; y += 1) {
    for (let x = 0; x < GLYPH; x += 1) {
      if (Math.abs(x - stem) < half && Math.abs(y - middle - tilt * (x - stem)) < thick) out[y * GLYPH + x] = 255;
    }
  }
  return out;
};

const glyphFor = (digit) => {
  const roll = random();
  if (roll < 0.02) return PIXEL[digit];
  const byHand = roll < 0.4;
  const glyph = pick(byKind[byHand ? "hand" : "font"][digit]);
  return digit === 7 && chance(byHand ? 0.5 : 0.12) ? barred(glyph) : glyph;
};

/** Add a glyph to an ink plane, turned, slanted and stretched. */
function stamp(plane, glyph, { x, y, height, angle, slant, stretch, level }) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const scale = GLYPH / ((height * GLYPH) / (GLYPH - 8));
  const reach = Math.ceil(height);
  for (let py = Math.floor(y - reach); py <= y + reach; py += 1) {
    for (let px = Math.floor(x - reach); px <= x + reach; px += 1) {
      if (px < 0 || py < 0 || px >= CELL || py >= CELL) continue;
      let ink = 0;
      for (const [ox, oy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
        const dx = px + ox - x;
        const dy = py + oy - y;
        const ry = -sin * dx + cos * dy;
        const rx = (cos * dx + sin * dy) / stretch + slant * ry;
        const gx = Math.floor(rx * scale + GLYPH / 2);
        const gy = Math.floor(ry * scale + GLYPH / 2);
        if (gx >= 0 && gy >= 0 && gx < GLYPH && gy < GLYPH) ink += glyph[gy * GLYPH + gx];
      }
      const index = py * CELL + px;
      plane[index] = Math.max(plane[index], (ink / 1020) * level);
    }
  }
}

/** Average over a square window, twice, which is close to a lens out of focus. */
function blur(plane, radius) {
  if (radius <= 0) return plane;
  let current = plane;
  const whole = Math.ceil(radius);
  const edge = 1 - (whole - radius);
  for (let pass = 0; pass < 2; pass += 1) {
    for (const step of [1, CELL]) {
      const next = new Float32Array(current.length);
      for (let index = 0; index < current.length; index += 1) {
        const at = step === 1 ? index % CELL : Math.floor(index / CELL);
        let sum = 0;
        let weight = 0;
        for (let k = -whole; k <= whole; k += 1) {
          if (at + k < 0 || at + k >= CELL) continue;
          const w = Math.abs(k) === whole ? edge : 1;
          sum += current[index + k * step] * w;
          weight += w;
        }
        next[index] = sum / weight;
      }
      current = next;
    }
  }
  return current;
}

const steady = () => ({ angle: between(-0.16, 0.16), slant: between(-0.2, 0.2), stretch: between(0.8, 1.2) });

/** Small candidate digits, the pencil marks of a player. */
function pencilMarks(plane) {
  const marks = 1 + Math.floor(random() * 5);
  for (let mark = 0; mark < marks; mark += 1) {
    const digit = 1 + Math.floor(random() * 9);
    stamp(plane, glyphFor(digit), { x: between(8, 40), y: between(8, 40), height: between(7, 13), ...steady(), level: between(0.5, 1) });
  }
}

function sample() {
  const plane = new Float32Array(CELL * CELL);
  let label = 0;
  const roll = random();
  if (roll < 0.84) {
    const digit = 1 + Math.floor(random() * 9);
    label = digit;
    const shape = steady();
    // A digit turned on its side is not a digit. That is how the reader tells
    // which way up a photo is. A 1, an 8 and the look-alikes stay out of it.
    if (chance(0.09)) {
      const turn = pick([1, 2, 3]);
      const looksAlike = turn === 2 ? [1, 2, 5, 6, 8, 9].includes(digit) : digit === 8 || digit === 1;
      if (!looksAlike) {
        shape.angle += (turn * Math.PI) / 2;
        label = 0;
      }
    }
    stamp(plane, glyphFor(digit), {
      x: CELL / 2 + between(-4, 4),
      y: CELL / 2 + between(-4, 4),
      height: between(17, 38),
      ...shape,
      level: 1,
    });
    if (chance(0.06)) pencilMarks(plane);
  } else if (roll < 0.9) {
    pencilMarks(plane);
  } else if (roll < 0.96) {
    // A pen stroke, a crease or a stain.
    let x = between(4, 44);
    let y = between(4, 44);
    let heading = between(0, Math.PI * 2);
    const bend = between(-0.25, 0.25);
    const width = between(0.6, 2.5);
    for (let step = 0; step < between(8, 60); step += 1) {
      for (let py = Math.floor(y - 3); py <= y + 3; py += 1) {
        for (let px = Math.floor(x - 3); px <= x + 3; px += 1) {
          if (px >= 0 && py >= 0 && px < CELL && py < CELL && Math.hypot(px - x, py - y) < width) plane[py * CELL + px] = 1;
        }
      }
      x += Math.cos(heading);
      y += Math.sin(heading);
      heading += bend + between(-0.1, 0.1);
    }
  }

  // The rules around the cell, not quite where they should be.
  for (const [edge, down] of [[0, false], [CELL, false], [0, true], [CELL, true]]) {
    const at = edge + between(-3, 3) + (chance(0.08) ? (edge ? -1 : 1) * between(3, 9) : 0);
    const thick = between(0.5, 2.5);
    const level = between(0.4, 1);
    const lean = between(-0.05, 0.05);
    for (let run = 0; run < CELL; run += 1) {
      for (let across = 0; across < CELL; across += 1) {
        if (Math.abs(across - at - lean * (run - CELL / 2)) > thick) continue;
        const index = down ? across * CELL + run : run * CELL + across;
        plane[index] = Math.max(plane[index], level);
      }
    }
  }

  const soft = blur(plane, chance(0.25) ? 0 : between(0.2, 3.2));
  const paper = between(90, 250);
  const contrast = Math.min(paper - 5, chance(0.35) ? between(18, 60) : between(50, 235));
  const noise = (chance(0.3) ? 0 : between(0, 0.09)) * contrast;
  const slopeX = chance(0.6) ? between(-0.8, 0.8) * contrast : 0;
  const slopeY = chance(0.6) ? between(-0.8, 0.8) * contrast : 0;
  const gray = new Uint8ClampedArray(CELL * CELL);
  for (let index = 0; index < gray.length; index += 1) {
    const lit = slopeX * ((index % CELL) / CELL - 0.5) + slopeY * (Math.floor(index / CELL) / CELL - 0.5);
    gray[index] = paper + lit - soft[index] * contrast + (random() + random() + random() - 1.5) * 2 * noise;
  }
  // One cell on its own is a flattened grid of a single cell.
  const crop = cropCell(gray, CELL * 9, 0, 0, CELL);
  const cell = readCell(crop.gray, crop.cropSize, 10);
  // The page throws a low shape away before it asks the network.
  if (!cell || cell.box.height < crop.cropSize * 0.3) return null;
  return { label, patch: cell.patch };
}

const x = new Float32Array(count * PATCH_SIZE * PATCH_SIZE);
const y = new Uint8Array(count);
for (let made = 0; made < count; ) {
  const one = sample();
  if (!one) continue;
  x.set(one.patch, made * PATCH_SIZE * PATCH_SIZE);
  y[made] = one.label;
  made += 1;
}
writeFileSync(`${folder}/${kind}.${seedText}.x.bin`, x);
writeFileSync(`${folder}/${kind}.${seedText}.y.bin`, y);
