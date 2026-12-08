// Turning a result into a file to save: its bytes, its extension, its name.
//
// The full-quality download saves the model's own bytes, decoded from the
// `data:` URL the answer came in, so not one pixel is re-encoded. Only the DPI
// label is added (`dpiMetadata.js`).
//
// Pure: strings in, bytes and strings out.

/** The bytes and type inside a base64 `data:` URL, or null for anything else. */
export function dataUrlToBytes(src) {
  const match = /^data:([^;,]+);base64,(.*)$/s.exec(String(src));
  if (!match) return null;
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return { bytes, mimeType: match[1] };
}

const EXTENSIONS = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/avif": "avif" };

/** The file extension for an image type; PNG when unknown. */
export function extensionFor(mimeType) {
  return EXTENSIONS[mimeType] ?? "png";
}

/** "Holiday 2024.JPG" + lighting -> "Holiday-2024-enhanced-lighting.png"; a print adds paper and DPI. */
export function downloadName({ sourceName, preset, extension, paper = null, dpi = null }) {
  const base =
    String(sourceName ?? "")
      .replace(/\.[^.]+$/, "")
      .replace(/[^\w-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "photo";
  const size = paper && dpi ? `-${paper}-${dpi}dpi` : "";
  return `${base}-enhanced-${preset}${size}.${extension}`;
}
