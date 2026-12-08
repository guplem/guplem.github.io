// The only file in this project that touches the network, and it talks to one
// host: openrouter.ai. The key is sent here and nowhere else.
//
// Four calls:
//   - `checkKey()`        GET  /api/v1/auth/key       (is the key good, how much is used)
//   - `listImageModels()` GET  /api/v1/images/models  (the image catalogue, needs no key)
//   - `modelPricing()`    GET  /api/v1/images/models/{id}/endpoints (one model's prices, needs no key)
//   - `enhanceImage()`    POST /api/v1/images         (one edited image; body from `imageRequest.js`)
//
// Every call answers with the same shape and never throws:
//   { ok: true, data, elapsedMs }  or  { ok: false, status, message }
// `status` 0 means the request never completed; the message "cancelled" means
// the reader pressed Cancel.
//
// Browser CORS was checked on 2026-12-08: OpenRouter answers
// `Access-Control-Allow-Origin: *` on `/api/v1/images`, `/api/v1/images/models`
// and `/api/v1/images/models/{id}/endpoints`,
// and its preflight allows the Authorization, HTTP-Referer and X-Title headers.

const API = "https://openrouter.ai";

/** Identifies this app on OpenRouter's usage pages. */
const APP_HEADERS = {
  "HTTP-Referer": "https://triunitystudios.com/web-projects/image-enhancer/",
  "X-Title": "Image Enhancer",
};

/** A signal that fires on the reader's cancel or on the timeout, whichever comes first. */
function combinedSignal(signal, timeoutMs) {
  const timeout = AbortSignal.timeout?.(timeoutMs);
  if (!signal) return timeout;
  if (!timeout) return signal;
  return AbortSignal.any ? AbortSignal.any([signal, timeout]) : signal;
}

async function call({ path, method = "GET", apiKey = "", body = null, timeoutMs = 30000, signal = null }) {
  const headers = { Accept: "application/json", ...APP_HEADERS };
  if (body !== null) headers["Content-Type"] = "application/json";
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  const started = performance.now();
  let response;
  try {
    response = await fetch(`${API}${path}`, {
      method,
      headers,
      body: body === null ? undefined : JSON.stringify(body),
      signal: combinedSignal(signal, timeoutMs),
    });
  } catch {
    if (signal?.aborted) return { ok: false, status: 0, message: "cancelled" };
    return { ok: false, status: 0, message: "" };
  }
  // A large image arrives slowly: a cut-off body must read as a failure.
  const payload = await response.json().catch(() => undefined);
  const elapsedMs = Math.round(performance.now() - started);
  if (signal?.aborted) return { ok: false, status: 0, message: "cancelled" };
  if (!response.ok) {
    const message = payload?.error?.message ?? payload?.message ?? response.statusText ?? "";
    return { ok: false, status: response.status, message: String(message), elapsedMs };
  }
  if (payload === undefined) return { ok: false, status: 0, message: "The answer was cut off before it arrived in full.", elapsedMs };
  return { ok: true, data: payload, elapsedMs };
}

/** Whether a key works, and what OpenRouter knows about it (label, usage, limit). */
export function checkKey(apiKey) {
  return call({ path: "/api/v1/auth/key", apiKey, timeoutMs: 20000 });
}

/** Every image model OpenRouter serves. Needs no key. */
export function listImageModels() {
  return call({ path: "/api/v1/images/models", timeoutMs: 30000 });
}

/** One model's endpoints with their price rows (read by `pricing.js`). Needs no key. */
export function modelPricing(modelId) {
  const path = String(modelId).split("/").map(encodeURIComponent).join("/");
  return call({ path: `/api/v1/images/models/${path}/endpoints`, timeoutMs: 20000 });
}

/** Send one enhancement. Image models can take a few minutes at 4K. */
export function enhanceImage({ apiKey, body, signal }) {
  return call({ path: "/api/v1/images", method: "POST", apiKey, body, signal, timeoutMs: 300000 });
}
