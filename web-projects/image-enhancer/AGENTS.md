# web-projects/image-enhancer/AGENTS.md

> **SCOPE:** These rules apply to files under `web-projects/image-enhancer/`.

Image Enhancer sends one photo and one instruction to an OpenRouter image model, shows the answer, and saves it at full quality or at a print size. Storage tier: **This device** (the key and the choices; photos stay in memory).

## Module map

| File | Role |
|---|---|
| `app.js` | The only file that touches the DOM: drop and paste, the slider, the full-size viewer, the download buttons |
| `openRouterClient.js` | The only file that calls `fetch`, and only `openrouter.ai` |
| `imageRequest.js` | The Images API body, the reading of its answer, and how much to shrink a photo before it is sent |
| `models.js` | Reads the image catalogue, the two recommended lists (photo work, and cut-outs), the best resolution and the nearest aspect ratio |
| `presets.js` | The tasks, their prompts, `FAITHFUL_RULES`, and `CUTOUT_RULES` for the remove-background task |
| `cutout.js` | Background removal: how much of a picture is transparent, whether the model's cut-out lines up with the photo, and the mask laid over the photo |
| `printSize.js` | Paper sizes and the pixel plan for a paper at a DPI |
| `dpiMetadata.js` | Writes the DPI into a PNG (`pHYs`) or a JPEG (JFIF) without touching the pixels |
| `files.js` | Decodes a result's `data:` URL and names the saved file |
| `settings.js` | The only file that names `localStorage` (through `../cloud-storage/localStore.js`) |
| `errors.js` | Turns a failed call into a sentence that names the fix |
| `deployStamp.js`, `deployText.js` | The "deployed at" footer (root ADR 0013) |
| `invariants.test.js` | Guards the key rules: one network file, one host, one storage file, fixed storage keys, no third-party script |

## Rules

- **Use the Images API, not chat completions.** `POST /api/v1/images` with the photo in `input_references`, and `GET /api/v1/images/models` for the catalogue. See ADR 0001.
- **Read a model's options from the catalogue, never assume them.** `resolution`, `aspect_ratio` and `quality` are enums per model in `supported_parameters`; send only what the model lists.
- **The print size is local work.** No model returns an exact paper size, so `printSize.js` plans the pixels and `app.js` resizes on a canvas. Do not ask a model for a pixel size.
- **The full-quality download never re-encodes.** It saves the decoded bytes of the answer and only adds the DPI label. Keep it one click, above the photo, and in the full-size viewer.
- **Remove a background only with a model that lists `"transparent"` in its `background` option.** The task keeps its own saved model (`cutoutModel`), and its model list shows only those models. Send `background: "transparent"`, and `output_format: "png"` when the model lists it.
- **Keep the photo's pixels when the cut-out lines up.** `maskFits` compares the solid part of the cut-out with the photo at a small size. When it fits, the result is the photo at its full size with the model's transparency (`applyMask`). Otherwise the model's own cut-out stays, and the page says that the model changed the subject. See ADR 0002.
- **Never store a photo or a result.** They are megabytes each (root ADR 0007).

## Gotchas

- **A class that sets `display` beats the `hidden` attribute.** `style.css` carries `[hidden] { display: none !important; }`; keep it, or the drop zone and the busy card show when they should not.
- **The 1:1 view uses device pixels:** the image is drawn at `width / devicePixelRatio` CSS pixels, so one image pixel is one screen pixel. "Before" is drawn at the result's size, so a spot stays put when you switch.
- **The after layer of the slider has its own checkerboard.** Without it, the photo underneath shows through a cut-out, and the background looks as if it was not removed.
- **A cut-out saved as JPEG gets a white background,** because JPEG has no transparency. The task switches the format to PNG, and the Download options say so if the reader picks JPEG.
- **Upload limits:** photos over 4096 px on the long edge or 16 megapixels are shrunk before they are sent (`uploadScale`), because image models cap their input near there.
- **Image models are slow at 4K.** The client allows 300 seconds, and Cancel aborts the request.
