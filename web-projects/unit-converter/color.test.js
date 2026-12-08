// Tests for colour reading and writing.
//
// A colour is not a unit with a factor, so it has its own module. These tests
// pin the three things that matter: every common way to write a colour is
// read, every format writes the same colour back, and a colour line never
// steals a line that was meant as a unit.

import { describe, expect, test } from "bun:test";
import { COLOR_FORMATS, NAMED_COLORS, colorFormats, parseColor, parseColorQuery } from "./color.js";
import { parseQuery } from "./parse.js";
import { matchesExactly } from "./search.js";
import { unitById } from "./units.js";

const rgba = (r, g, b, a = 1) => ({ r, g, b, a });

describe("parseColor", () => {
  test("reads hex in its four lengths", () => {
    expect(parseColor("#f80")).toEqual(rgba(255, 136, 0));
    expect(parseColor("#f808")).toEqual(rgba(255, 136, 0, 0.533));
    expect(parseColor("#FF8800")).toEqual(rgba(255, 136, 0));
    expect(parseColor("#ff880080")).toEqual(rgba(255, 136, 0, 0.5));
  });

  test("reads bare hex only when it cannot be a number", () => {
    expect(parseColor("ff8800")).toEqual(rgba(255, 136, 0));
    expect(parseColor("0x3a86ff")).toEqual(rgba(58, 134, 255));
    expect(parseColor("123456")).toBeNull();
    expect(parseColor("fab")).toBeNull();
  });

  test("reads rgb and rgba, with commas or spaces, numbers or percentages", () => {
    expect(parseColor("rgb(255, 136, 0)")).toEqual(rgba(255, 136, 0));
    expect(parseColor("rgba(255,136,0,0.5)")).toEqual(rgba(255, 136, 0, 0.5));
    expect(parseColor("rgb(255 136 0 / 50%)")).toEqual(rgba(255, 136, 0, 0.5));
    expect(parseColor("rgb(100%, 0%, 0%)")).toEqual(rgba(255, 0, 0));
    expect(parseColor("255, 136, 0")).toEqual(rgba(255, 136, 0));
  });

  test("reads hsl, hsv, hwb, cmyk and oklch", () => {
    expect(parseColor("hsl(32, 100%, 50%)")).toEqual(rgba(255, 136, 0));
    expect(parseColor("hsla(32deg 100% 50% / 0.25)")).toEqual(rgba(255, 136, 0, 0.25));
    expect(parseColor("hsv(32, 100%, 100%)")).toEqual(rgba(255, 136, 0));
    expect(parseColor("hsb(0, 0%, 100%)")).toEqual(rgba(255, 255, 255));
    expect(parseColor("hwb(0 0% 0%)")).toEqual(rgba(255, 0, 0));
    expect(parseColor("cmyk(0%, 47%, 100%, 0%)")).toEqual(rgba(255, 135, 0));
    expect(parseColor("oklch(62.8% 0.2577 29.23)")).toEqual(rgba(255, 0, 0));
  });

  test("reads CSS colour names in any case", () => {
    expect(parseColor("rebeccapurple")).toEqual(rgba(102, 51, 153));
    expect(parseColor("Red")).toEqual(rgba(255, 0, 0));
    expect(parseColor("transparent")).toEqual(rgba(0, 0, 0, 0));
  });

  test("refuses what is not a colour", () => {
    for (const text of ["", "100 km", "rgb(300, 0, 0)", "hsl(1, 2)", "#ff888", "#ggg", "blurple", "5 ft"]) {
      expect(parseColor(text)).toBeNull();
    }
  });
});

describe("parseColorQuery", () => {
  test("reads a target after a separator", () => {
    const parsed = parseColorQuery("#ff8800 to hsl");
    expect(parsed.color).toEqual(rgba(255, 136, 0));
    expect(parsed.targetId).toBe("hsl");
    expect(parseColorQuery("rgb(0,0,0) a hex").targetId).toBe("hex");
    expect(parseColorQuery("red in cmyk").targetId).toBe("cmyk");
  });

  test("says which format the colour was written in", () => {
    expect(parseColorQuery("#fff").sourceId).toBe("hex");
    expect(parseColorQuery("hsla(0,0%,0%,1)").sourceId).toBe("hsl");
    expect(parseColorQuery("navy").sourceId).toBe("name");
  });

  test("an unknown target leaves the colour standing", () => {
    const parsed = parseColorQuery("#fff to xyz");
    expect(parsed.color).toEqual(rgba(255, 255, 255));
    expect(parsed.targetId).toBeNull();
  });

  test("returns null for a unit line", () => {
    expect(parseColorQuery("100 km to mi")).toBeNull();
  });

  test("no CSS colour name is also the exact name of a unit", () => {
    // The page reads a whole-line colour name before units, so `pink` is a
    // colour and not a fuzzy guess at a pint. That is only safe while no name
    // is a unit written out in full.
    const clashes = Object.keys(NAMED_COLORS).filter((name) => {
      const unit = unitById(parseQuery(name).unitId);
      return unit && matchesExactly(unit, name);
    });
    expect(clashes).toEqual([]);
  });
});

describe("colorFormats", () => {
  test("writes every format for an opaque colour", () => {
    const written = Object.fromEntries(colorFormats(rgba(255, 136, 0)).map((row) => [row.id, row.text]));
    expect(written).toEqual({
      hex: "#ff8800",
      rgb: "rgb(255, 136, 0)",
      hsl: "hsl(32, 100%, 50%)",
      hsv: "hsv(32, 100%, 100%)",
      hwb: "hwb(32 0% 0%)",
      cmyk: "cmyk(0%, 47%, 100%, 0%)",
      oklch: expect.stringMatching(/^oklch\(\d+(\.\d+)?% [\d.]+ [\d.]+\)$/),
    });
  });

  test("keeps the alpha in every format that can hold it", () => {
    const written = Object.fromEntries(colorFormats(rgba(255, 0, 0, 0.5)).map((row) => [row.id, row.text]));
    expect(written.hex).toBe("#ff000080");
    expect(written.rgb).toBe("rgba(255, 0, 0, 0.5)");
    expect(written.hsl).toBe("hsla(0, 100%, 50%, 0.5)");
    expect(written.hwb).toBe("hwb(0 0% 0% / 0.5)");
    expect(written.oklch).toMatch(/ \/ 0\.5\)$/);
  });

  test("adds the CSS name only when one matches exactly", () => {
    expect(colorFormats(rgba(102, 51, 153)).find((row) => row.id === "name").text).toBe("rebeccapurple");
    expect(colorFormats(rgba(102, 51, 154)).some((row) => row.id === "name")).toBe(false);
  });

  test("every format reads back as the same colour", () => {
    const samples = [rgba(255, 136, 0), rgba(18, 52, 86), rgba(0, 0, 0), rgba(255, 255, 255), rgba(128, 128, 128, 0.5)];
    for (const color of samples) {
      for (const row of colorFormats(color)) {
        if (row.id === "cmyk" || row.id === "hsv" || row.id === "hsl" || row.id === "hwb") {
          // Whole percentages lose a little; one step of 255 either way is fine.
          const back = parseColor(row.text);
          for (const channel of ["r", "g", "b"]) expect(Math.abs(back[channel] - color[channel])).toBeLessThanOrEqual(2);
          continue;
        }
        expect(parseColor(row.text)).toEqual(color);
      }
    }
  });

  test("every format has an id the target reader knows", () => {
    for (const format of COLOR_FORMATS) expect(parseColorQuery(`#fff to ${format.id}`).targetId).toBe(format.id);
  });
});
