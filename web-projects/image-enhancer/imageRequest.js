// The body sent to OpenRouter's Images API, and the reading of its answer.
//
// Endpoint: `POST /api/v1/images`. The photo goes in `input_references` as a
// `data:` URL, so nothing is uploaded anywhere but OpenRouter. The answer holds
// the picture in `data[0]`, as `b64_json` (inline bytes, asked for here) or as a
// `url`. `usage.cost` is the price in US dollars, when OpenRouter reports it.
//
// Pure: the fetch lives in `openRouterClient.js`.

/** The request body for one enhancement. Options the model does not take are left out. */
export function buildImageRequest({ model, prompt, imageDataUrl, resolution, aspectRatio, quality, background = null, outputFormat = null }) {
  const body = {
    model,
    prompt,
    n: 1,
    response_format: "b64_json",
    input_references: [{ type: "image_url", image_url: { url: imageDataUrl } }],
  };
  if (resolution) body.resolution = resolution;
  if (aspectRatio) body.aspect_ratio = aspectRatio;
  if (quality) body.quality = quality;
  if (background) body.background = background;
  if (outputFormat) body.output_format = outputFormat;
  return body;
}

/** The picture in an answer, as something an <img> can show. */
export function readImageResponse(payload) {
  const item = Array.isArray(payload?.data) ? payload.data[0] : null;
  const cost = Number(payload?.usage?.cost);
  const costUsd = Number.isFinite(cost) ? cost : null;
  if (item && typeof item.b64_json === "string" && item.b64_json) {
    const type = typeof item.media_type === "string" && item.media_type ? item.media_type : "image/png";
    return { ok: true, src: `data:${type};base64,${item.b64_json}`, costUsd };
  }
  if (item && typeof item.url === "string" && item.url) return { ok: true, src: item.url, costUsd };
  return { ok: false, message: "The model answered, but with no image. Try again, or try another model." };
}

/** The longest edge and the pixel count a photo may have when it is sent. */
export const UPLOAD_MAX_EDGE = 4096;
export const UPLOAD_MAX_PIXELS = 16_000_000;

/**
 * How much to shrink a photo before it is sent: 1 for most photos.
 * Image models cap their input near 16 megapixels, and a larger upload only
 * costs time, since no model answers with more than about 4K.
 */
export function uploadScale(width, height) {
  if (!(width > 0) || !(height > 0)) return 1;
  return Math.min(1, UPLOAD_MAX_EDGE / Math.max(width, height), Math.sqrt(UPLOAD_MAX_PIXELS / (width * height)));
}
