// Write the DPI into a PNG or JPEG file, so a print shop reads the right size.
//
// A browser's canvas writes files at 72 DPI (or none), whatever the pixel count.
// The pixels are right, but a print dialog then shows a 3508 px wide A4 file as
// 1.2 metres wide. This module fixes the label:
//
// - PNG keeps the density in a `pHYs` chunk, in pixels per metre, right after
//   `IHDR`. Every chunk ends with a CRC-32 of its type and data.
// - JPEG keeps it in the JFIF `APP0` segment: a unit byte (1 = dots per inch)
//   then two 16-bit densities. Canvas JPEGs start with that segment.
//
// Pure: bytes in, bytes out. Bytes of another kind come back unchanged.

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

/** The CRC-32 that PNG chunks carry. */
export function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const INCH_PER_METRE = 1 / 0.0254;

const readU32 = (bytes, at) => ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0;
const writeU32 = (bytes, at, value) => {
  bytes[at] = (value >>> 24) & 255;
  bytes[at + 1] = (value >>> 16) & 255;
  bytes[at + 2] = (value >>> 8) & 255;
  bytes[at + 3] = value & 255;
};
const typeAt = (bytes, at) => String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);

const isPng = (bytes) => bytes.length > 8 && PNG_SIGNATURE.every((value, index) => bytes[index] === value);
const isJpeg = (bytes) => bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8;

/** The chunks of a PNG as [start, end) byte ranges with their type. */
function pngChunks(bytes) {
  const chunks = [];
  let at = 8;
  while (at + 12 <= bytes.length) {
    const length = readU32(bytes, at);
    const end = at + 12 + length;
    if (end > bytes.length) break;
    chunks.push({ type: typeAt(bytes, at + 4), start: at, end });
    at = end;
  }
  return chunks;
}

/** A PNG with its density set to `dpi`, in one pHYs chunk after IHDR. */
export function setPngDpi(bytes, dpi) {
  if (!isPng(bytes)) return bytes;
  const chunks = pngChunks(bytes);
  if (chunks[0]?.type !== "IHDR") return bytes;
  const perMetre = Math.round(dpi * INCH_PER_METRE);
  const phys = new Uint8Array(21);
  writeU32(phys, 0, 9);
  phys.set([112, 72, 89, 115], 4); // "pHYs"
  writeU32(phys, 8, perMetre);
  writeU32(phys, 12, perMetre);
  phys[16] = 1; // unit: metre
  writeU32(phys, 17, crc32(phys.subarray(4, 17)));

  const parts = [bytes.subarray(0, chunks[0].end), phys];
  for (const chunk of chunks.slice(1)) {
    if (chunk.type !== "pHYs") parts.push(bytes.subarray(chunk.start, chunk.end));
  }
  const last = chunks.at(-1);
  if (last.end < bytes.length) parts.push(bytes.subarray(last.end));
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/** The density a PNG declares, in DPI, or null. */
export function readPngDpi(bytes) {
  if (!isPng(bytes)) return null;
  const phys = pngChunks(bytes).find((chunk) => chunk.type === "pHYs");
  if (!phys || bytes[phys.start + 16] !== 1) return null;
  return Math.round(readU32(bytes, phys.start + 8) / INCH_PER_METRE);
}

const hasJfif = (bytes) =>
  bytes[2] === 0xff && bytes[3] === 0xe0 && typeAt(bytes, 6) === "JFIF" && bytes[10] === 0;

/** A JPEG with its JFIF density set to `dpi`. A JFIF header is added when there is none. */
export function setJpegDpi(bytes, dpi) {
  if (!isJpeg(bytes)) return bytes;
  const density = Math.max(1, Math.min(65535, Math.round(dpi)));
  if (hasJfif(bytes)) {
    const out = bytes.slice();
    out[13] = 1; // unit: dots per inch
    out[14] = density >> 8;
    out[15] = density & 255;
    out[16] = density >> 8;
    out[17] = density & 255;
    return out;
  }
  const app0 = [0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 1, density >> 8, density & 255, density >> 8, density & 255, 0, 0];
  const out = new Uint8Array(bytes.length + app0.length);
  out.set(bytes.subarray(0, 2), 0);
  out.set(app0, 2);
  out.set(bytes.subarray(2), 2 + app0.length);
  return out;
}

/** The density a JPEG declares in JFIF, in DPI, or null. */
export function readJpegDpi(bytes) {
  if (!isJpeg(bytes) || !hasJfif(bytes) || bytes[13] !== 1) return null;
  return (bytes[14] << 8) | bytes[15];
}

/** Set the DPI of a file by its type. Other types come back unchanged. */
export function withDpi(bytes, mimeType, dpi) {
  if (mimeType === "image/png") return setPngDpi(bytes, dpi);
  if (mimeType === "image/jpeg") return setJpegDpi(bytes, dpi);
  return bytes;
}
