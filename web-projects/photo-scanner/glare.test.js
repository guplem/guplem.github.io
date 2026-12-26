import { describe, expect, test } from "bun:test";
import { removeGlare, suggestGlare } from "./glare.js";
import { paint, random } from "./testRaster.js";

const W = 600;
const H = 450;
const on = { enabled: true, strength: 100, sensitivity: 50, softness: 40 };

const photo = (x, y) => {
  const stripe = (Math.floor(x / 14) + Math.floor(y / 14)) % 2 ? 30 : -30;
  return [110 + stripe, 80 + stripe, 70 + stripe];
};

/** A soft white veil that burns out in the middle. */
const glared = (x, y) => {
  const a = Math.min(1, 1.3 * Math.exp(-((x - 300) ** 2 + (y - 220) ** 2) / (2 * 40 ** 2)));
  return photo(x, y).map((v) => v + (255 - v) * a);
};

const errorNear = (raster, truth, radius) => {
  let sum = 0;
  let count = 0;
  for (let y = 220 - radius; y < 220 + radius; y += 1) {
    for (let x = 300 - radius; x < 300 + radius; x += 1) {
      for (let c = 0; c < 3; c += 1) sum += Math.abs(raster.data[(y * W + x) * 4 + c] - truth.data[(y * W + x) * 4 + c]);
      count += 3;
    }
  }
  return sum / count;
};

const page = () => {
  const next = random(5);
  return paint(W, H, (x, y) => {
    const ink = y % 24 < 7 && x > 60 && x < 540 && next() > 0.45;
    const value = ink ? 40 : 238 + next() * 6 - (x / W) * 25;
    return [value, value, value];
  });
};

describe("glare", () => {
  test("brings a glared photo closer to the clean one", () => {
    const clean = paint(W, H, photo);
    const dirty = paint(W, H, glared);
    const fixed = removeGlare(dirty, on);
    expect(errorNear(fixed, clean, 70)).toBeLessThan(errorNear(dirty, clean, 70) * 0.55);
    expect(fixed.data[0]).toBe(dirty.data[0]);
    expect(suggestGlare(dirty)).toMatchObject({ reason: "found", glare: { enabled: true } });
  });

  test("leaves a white document alone", () => {
    const doc = page();
    expect(suggestGlare(doc)).toMatchObject({ reason: "document", glare: { enabled: false } });
    const out = removeGlare(doc, on);
    let changed = 0;
    for (let i = 0; i < doc.data.length; i += 4) if (Math.abs(out.data[i] - doc.data[i]) > 4) changed += 1;
    expect(changed / (W * H)).toBeLessThan(0.002);
  });

  test("returns an equal copy when it is off", () => {
    const dirty = paint(W, H, glared);
    const out = removeGlare(dirty, { ...on, enabled: false });
    expect(out.data).not.toBe(dirty.data);
    expect(out.data).toEqual(dirty.data);
  });

  test("suggests nothing for a clean photo", () => {
    expect(suggestGlare(paint(W, H, photo))).toMatchObject({ reason: "none", glare: { enabled: false } });
  });

  test("reports soft glare as uncertain, and does not switch on", () => {
    const soft = paint(W, H, (x, y) => {
      const veil = 0.86 * Math.exp(-(((x - 300) / 80) ** 2) - ((y - 225) / 70) ** 2);
      return photo(x, y).map((v) => v + (255 - v) * veil);
    });
    const { glare, reason, share } = suggestGlare(soft);
    expect(reason).toBe("maybe");
    expect(glare.enabled).toBe(false);
    expect(glare.sensitivity).toBeGreaterThan(50);
    expect(share).toBeGreaterThan(0.003);
  });
});
