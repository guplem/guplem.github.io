import { describe, expect, test } from "bun:test";
import { crc32, readPngDpi, readJpegDpi, setJpegDpi, setPngDpi, withDpi } from "./dpiMetadata.js";

const ascii = (text) => [...text].map((char) => char.charCodeAt(0));
const u32 = (value) => [(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255];

/** A chunk with a correct CRC. */
function chunk(type, data) {
  const typed = new Uint8Array([...ascii(type), ...data]);
  return [...u32(data.length), ...typed, ...u32(crc32(typed))];
}

/** The smallest valid-looking PNG: signature, IHDR, optional extra chunks, IDAT, IEND. */
function png(extra = []) {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  const ihdr = chunk("IHDR", [...u32(1), ...u32(1), 8, 2, 0, 0, 0]);
  return new Uint8Array([...signature, ...ihdr, ...extra, ...chunk("IDAT", [1, 2, 3]), ...chunk("IEND", [])]);
}

/** A JPEG that starts with a JFIF APP0 segment, as canvas.toBlob writes it. */
function jfifJpeg() {
  const app0 = [0xff, 0xe0, 0, 16, ...ascii("JFIF"), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0];
  return new Uint8Array([0xff, 0xd8, ...app0, 0xff, 0xda, 0, 2, 0xff, 0xd9]);
}

describe("crc32", () => {
  test("matches the standard check value", () => {
    expect(crc32(new Uint8Array(ascii("123456789")))).toBe(0xcbf43926);
  });
});

describe("setPngDpi", () => {
  test("adds a pHYs chunk right after IHDR with pixels per metre", () => {
    const out = setPngDpi(png(), 300);
    expect(readPngDpi(out)).toBe(300);
    // 8 signature + 25 IHDR, then pHYs.
    expect(String.fromCharCode(...out.slice(37, 41))).toBe("pHYs");
    expect(out.length).toBe(png().length + 21);
  });

  test("replaces an existing pHYs instead of adding a second one", () => {
    const old = chunk("pHYs", [...u32(2835), ...u32(2835), 1]);
    const out = setPngDpi(png(old), 600);
    expect(readPngDpi(out)).toBe(600);
    const text = String.fromCharCode(...out);
    expect(text.split("pHYs").length - 1).toBe(1);
  });

  test("the new chunk carries a valid CRC", () => {
    const out = setPngDpi(png(), 300);
    const typed = out.slice(37, 37 + 4 + 9);
    const stored = (out[50] << 24) | (out[51] << 16) | (out[52] << 8) | out[53];
    expect(stored >>> 0).toBe(crc32(typed));
  });

  test("bytes that are not a PNG come back unchanged", () => {
    const junk = new Uint8Array([1, 2, 3]);
    expect(setPngDpi(junk, 300)).toBe(junk);
  });
});

describe("setJpegDpi", () => {
  test("writes the density into an existing JFIF header", () => {
    const out = setJpegDpi(jfifJpeg(), 300);
    expect(readJpegDpi(out)).toBe(300);
    expect(out.length).toBe(jfifJpeg().length);
  });

  test("adds a JFIF header to a JPEG that has none", () => {
    const bare = new Uint8Array([0xff, 0xd8, 0xff, 0xdb, 0, 2, 0xff, 0xd9]);
    const out = setJpegDpi(bare, 240);
    expect(readJpegDpi(out)).toBe(240);
    expect(out.length).toBe(bare.length + 18);
  });

  test("bytes that are not a JPEG come back unchanged", () => {
    const junk = new Uint8Array([1, 2, 3]);
    expect(setJpegDpi(junk, 300)).toBe(junk);
  });
});

describe("withDpi", () => {
  test("picks the writer by file type", () => {
    expect(readPngDpi(withDpi(png(), "image/png", 300))).toBe(300);
    expect(readJpegDpi(withDpi(jfifJpeg(), "image/jpeg", 300))).toBe(300);
  });
  test("another type comes back unchanged", () => {
    const bytes = png();
    expect(withDpi(bytes, "image/webp", 300)).toBe(bytes);
  });
});
