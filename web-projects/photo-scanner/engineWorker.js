// Keeps one full-size bitmap per picture and makes rasters on demand.
import { detectOutlines } from "./detect.js";
import { removeGlare, suggestGlare } from "./glare.js";
import { outputSize, warp } from "./warp.js";

const MAX_FULL = 6000;
const PREVIEW_SIDE = 1400;
const images = new Map();
let cached = null; // The last preview raster, so that slider moves stay fast.

function bitmapOf(id) {
  const bitmap = images.get(id);
  if (!bitmap) throw new Error("This picture is not loaded.");
  return bitmap;
}

function rasterOf(bitmap, maxSide) {
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const context = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true });
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, width, height);
  return context.getImageData(0, 0, width, height);
}

function preview(id) {
  if (cached?.id !== id) cached = { id, raster: rasterOf(bitmapOf(id), PREVIEW_SIDE) };
  return cached.raster;
}

async function toBitmap({ data, width, height }, rotation) {
  const bitmap = await createImageBitmap(new ImageData(data, width, height));
  if (!rotation) return bitmap;
  const turned = rotation % 180 !== 0;
  const canvas = new OffscreenCanvas(turned ? height : width, turned ? width : height);
  const context = canvas.getContext("2d");
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate((rotation * Math.PI) / 180);
  context.drawImage(bitmap, -width / 2, -height / 2);
  bitmap.close();
  return canvas.transferToImageBitmap();
}

const operations = {
  async load({ id, bitmap }) {
    let full = bitmap;
    const scale = MAX_FULL / Math.max(bitmap.width, bitmap.height);
    if (scale < 1) {
      full = await createImageBitmap(bitmap, {
        resizeWidth: Math.round(bitmap.width * scale),
        resizeHeight: Math.round(bitmap.height * scale),
        resizeQuality: "high",
      });
      bitmap.close();
    }
    images.get(id)?.close();
    images.set(id, full);
    if (cached?.id === id) cached = null;
    return { width: full.width, height: full.height };
  },
  detect: ({ id }) => detectOutlines(preview(id)),
  suggestGlare({ id, outline }) {
    const raster = preview(id);
    const size = outputSize(outline, raster.width, raster.height, "auto", 900);
    return suggestGlare(warp(raster, outline, size));
  },
  async render({ id, outline, aspect = "auto", rotation = 0, glare, maxSide = null }) {
    const source = maxSide ? preview(id) : rasterOf(bitmapOf(id), MAX_FULL);
    const size = outputSize(outline, source.width, source.height, aspect, maxSide);
    let result = warp(source, outline, size);
    if (glare?.enabled) result = removeGlare(result, glare);
    return toBitmap(result, rotation);
  },
  forget({ id }) {
    images.get(id)?.close();
    images.delete(id);
    if (cached?.id === id) cached = null;
  },
};

self.onmessage = async ({ data: { request, op, args } }) => {
  try {
    const result = await operations[op](args);
    self.postMessage({ request, result }, result instanceof ImageBitmap ? [result] : []);
  } catch (error) {
    self.postMessage({ request, error: String(error?.message || error) });
  }
};
