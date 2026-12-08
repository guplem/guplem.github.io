import { describe, expect, test } from "bun:test";
import { buildImageRequest, readImageResponse, uploadScale } from "./imageRequest.js";

const PHOTO = "data:image/jpeg;base64,AAAA";

describe("buildImageRequest", () => {
  test("sends the photo as one reference and asks for inline bytes", () => {
    const body = buildImageRequest({ model: "m/x", prompt: "Fix it", imageDataUrl: PHOTO, resolution: "4K", aspectRatio: "3:2", quality: null });
    expect(body).toEqual({
      model: "m/x",
      prompt: "Fix it",
      n: 1,
      response_format: "b64_json",
      input_references: [{ type: "image_url", image_url: { url: PHOTO } }],
      resolution: "4K",
      aspect_ratio: "3:2",
    });
  });

  test("leaves out the options the model does not take", () => {
    const body = buildImageRequest({ model: "m/x", prompt: "Fix it", imageDataUrl: PHOTO, resolution: null, aspectRatio: null, quality: "high" });
    expect("resolution" in body).toBe(false);
    expect("aspect_ratio" in body).toBe(false);
    expect(body.quality).toBe("high");
  });
});

describe("readImageResponse", () => {
  test("turns inline bytes into a data URL", () => {
    const result = readImageResponse({ data: [{ b64_json: "QUJD", media_type: "image/png" }], usage: { cost: 0.134 } });
    expect(result).toEqual({ ok: true, src: "data:image/png;base64,QUJD", costUsd: 0.134 });
  });

  test("a missing media type is read as PNG", () => {
    expect(readImageResponse({ data: [{ b64_json: "QUJD" }] }).src).toBe("data:image/png;base64,QUJD");
  });

  test("a link is used as it is", () => {
    const result = readImageResponse({ data: [{ url: "https://cdn.example/x.png" }] });
    expect(result).toEqual({ ok: true, src: "https://cdn.example/x.png", costUsd: null });
  });

  test("an answer with no picture says so", () => {
    const result = readImageResponse({ data: [] });
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/no image/i);
    expect(readImageResponse(undefined).ok).toBe(false);
  });
});

describe("uploadScale: how much to shrink a photo before it is sent", () => {
  test("a normal photo is sent as it is", () => {
    expect(uploadScale(3000, 2000)).toBe(1);
  });
  test("a long edge over 4096 px is brought down to 4096", () => {
    expect(uploadScale(8192, 4096)).toBeCloseTo(0.5, 5);
  });
  test("more than 16 megapixels is brought down to 16", () => {
    const scale = uploadScale(4096, 4096);
    expect(4096 * scale * 4096 * scale).toBeLessThanOrEqual(16_000_000);
    expect(scale).toBeGreaterThan(0.97);
  });
  test("a broken size gives 1", () => {
    expect(uploadScale(0, 0)).toBe(1);
  });
});

describe("buildImageRequest for a cut-out", () => {
  test("asks for a transparent PNG when the model takes both options", () => {
    const body = buildImageRequest({ model: "m/x", prompt: "Cut", imageDataUrl: PHOTO, resolution: null, aspectRatio: null, quality: null, background: "transparent", outputFormat: "png" });
    expect(body.background).toBe("transparent");
    expect(body.output_format).toBe("png");
  });
  test("sends neither when they are not given", () => {
    const body = buildImageRequest({ model: "m/x", prompt: "Fix", imageDataUrl: PHOTO, resolution: null, aspectRatio: null, quality: null });
    expect("background" in body).toBe(false);
    expect("output_format" in body).toBe(false);
  });
});
