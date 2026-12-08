// Runs the classic upscale (resample.js) off the main thread, so the page stays
// responsive while a large picture is resized. It receives the photo's RGBA
// pixels and sends back the upscaled ones. It makes no network call.

import { classicUpscale } from "./resample.js";

self.onmessage = (event) => {
  const { buffer, width, height, factor, sharpen } = event.data;
  try {
    const result = classicUpscale(new Uint8ClampedArray(buffer), width, height, { factor, sharpen });
    self.postMessage(
      { ok: true, buffer: result.data.buffer, width: result.width, height: result.height, factor: result.factor, capped: result.capped },
      [result.data.buffer],
    );
  } catch (error) {
    self.postMessage({ ok: false, message: String(error?.message ?? error) });
  }
};
