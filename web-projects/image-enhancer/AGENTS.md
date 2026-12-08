# web-projects/image-enhancer/AGENTS.md

> **SCOPE:** These rules apply to files under `web-projects/image-enhancer/`.

Image Enhancer sends one photo and one instruction to an OpenRouter image model, shows the answer, and saves it at full quality or at a print size. Storage tier: **This device** (the key and the choices; photos stay in memory).

## Module map

| File | Role |
|---|---|
| `app.js` | The only file that touches the DOM: drop and paste, the slider, the full-size viewer, the download buttons |
| `openRouterClient.js` | The only file that calls `fetch`, and only `openrouter.ai` |
| `imageRequest.js` | The Images API body, the reading of its answer, and how much to shrink a photo before it is sent |
| `models.js` | Reads the image catalogue (with the day OpenRouter added each model), the two fallback lists of defaults, the best resolution and the nearest aspect ratio |
| `modelGuide.js` | The benchmark table (`EDIT_SCORES`, with its source and the day it was read), the hand picks (`HAND_PICKS`), the cost to show for a model, and `recommend()`, which ranks the catalogue for a task and a priority |
| `pricing.js` | Reads a model's price rows and estimates one run: per image, per token (Google's published token counts), or per megapixel |
| `resample.js` | The classic upscale: Lanczos-3 resizing with alpha weighting, an unsharp mask, and the size plan under 36 megapixels |
| `resampleWorker.js` | Runs `resample.js` off the main thread; the only worker |
| `presets.js` | The tasks, their prompts, `FAITHFUL_RULES`, `CUTOUT_RULES` for the remove-background task, and each task's `guideTask` ("upscale", "edit", "cutout"); the classic upscale is `local` |
| `cutout.js` | Background removal: how much of a picture is transparent, whether the model's cut-out lines up with the photo, and the mask laid over the photo |
| `printSize.js` | Paper sizes and the pixel plan for a paper at a DPI |
| `dpiMetadata.js` | Writes the DPI into a PNG (`pHYs`) or a JPEG (JFIF) without touching the pixels |
| `files.js` | Decodes a result's `data:` URL and names the saved file |
| `settings.js` | The only file that names `localStorage` (through `../cloud-storage/localStore.js`) |
| `errors.js` | Turns a failed call into a sentence that names the fix |
| `deployStamp.js`, `deployText.js` | The "deployed at" footer (root ADR 0013) |
| `invariants.test.js` | Guards the key rules: one network file, one host, one storage file, fixed storage keys, no third-party script, and a classic upscale that imports nothing but the resampler |

## Rules

- **Use the Images API, not chat completions.** `POST /api/v1/images` with the photo in `input_references`, and `GET /api/v1/images/models` for the catalogue. See ADR 0001.
- **Read a model's options from the catalogue, never assume them.** `resolution`, `aspect_ratio` and `quality` are enums per model in `supported_parameters`; send only what the model lists.
- **The print size is local work.** No model returns an exact paper size, so `printSize.js` plans the pixels and `app.js` resizes on a canvas. Do not ask a model for a pixel size.
- **The full-quality download never re-encodes.** It saves the decoded bytes of the answer and only adds the DPI label. Keep it one click, above the photo, and in the full-size viewer.
- **Remove a background only with a model that lists `"transparent"` in its `background` option.** The task keeps its own saved model (`cutoutModel`), and its model list shows only those models. Send `background: "transparent"`, and `output_format: "png"` when the model lists it.
- **Keep the photo's pixels when the cut-out lines up.** `maskFits` compares the solid part of the cut-out with the photo at a small size. When it fits, the result is the photo at its full size with the model's transparency (`applyMask`). Otherwise the model's own cut-out stays, and the page says that the model changed the subject. See ADR 0002.
- **Never store a photo or a result.** They are megabytes each (root ADR 0007).
- **A model with no score can still be suggested, only as a hand pick.** `HAND_PICKS` in `modelGuide.js` holds models tried by hand on a real photo, each with its task, a reason and the day it was tried. A hand pick shows first for "Best result" and after the ranked models otherwise, always labelled "tried by hand". Never estimate a score for it from its price, its name or a sibling model.
- **Never invent a benchmark score or a price.** A score comes only from the table in `modelGuide.js`, which names its source and the day it was read. A model it lacks shows "Not scored yet". A price comes from OpenRouter's price rows (`pricing.js`); where those cannot be turned into a figure, the benchmark's measured price is shown and marked. See ADR 0003.
- **An upscale is only suggested with a model that lists 4K.** A model that answers at 1K makes no print larger. Its price is ranked only from OpenRouter's own rows, because the benchmark measured a small image.
- **Until the reader picks a model, the model is the guide's top pick.** `autoModel` (photo tasks) and `autoCutoutModel` (the cut-out) say so; picking a model clears the flag for that task, and pressing a priority sets it again.
- **The classic upscale is local.** It needs no key, makes no call, and runs in `resampleWorker.js`. A photo stays JPEG at quality 0.95, and a picture with transparency stays PNG.

## Gotchas

- **A class that sets `display` beats the `hidden` attribute.** `style.css` carries `[hidden] { display: none !important; }`; keep it, or the drop zone and the busy card show when they should not.
- **The 1:1 view uses device pixels:** the image is drawn at `width / devicePixelRatio` CSS pixels, so one image pixel is one screen pixel. "Before" is drawn at the result's size, so a spot stays put when you switch.
- **The after layer of the slider has its own checkerboard.** Without it, the photo underneath shows through a cut-out, and the background looks as if it was not removed.
- **A cut-out saved as JPEG gets a white background,** because JPEG has no transparency. The task switches the format to PNG, and the Download options say so if the reader picks JPEG.
- **Upload limits:** photos over 4096 px on the long edge or 16 megapixels are shrunk before they are sent (`uploadScale`), because image models cap their input near there.
- **Image models are slow at 4K.** The client allows 300 seconds, and Cancel aborts the request.
- **The price list is per model, and needs one call each.** `loadPrices()` asks for every model in the catalogue, six at a time, after the catalogue loads, then ranks again. The calls need no key.
- **The benchmark table goes stale.** When you touch the guide, read the leaderboard again, update `EDIT_SCORES` and `BENCHMARK.readOn`, and add any new OpenRouter model you can match by name. Match by name only when the leaderboard names the same model; leave a doubtful one out.
- **The classic upscale holds a 36-megapixel picture in floats.** About 9 seconds for a 4000 x 3000 photo at 2x, and a few hundred megabytes of memory. `classicPlan` caps the size for that reason.
