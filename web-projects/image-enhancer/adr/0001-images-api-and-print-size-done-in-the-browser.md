# 0001. Use OpenRouter's Images API, and make the print size in the browser

## Context

The page edits one photo with an AI image model and must also give a file that prints well, for example A4 at 300 DPI (2480 x 3508 pixels).

OpenRouter offers two ways to get an image from a model:

- `POST /api/v1/chat/completions` with `modalities: ["image", "text"]`. Only some models answer there, and the options differ per provider.
- `POST /api/v1/images`, the dedicated Images API. It takes the photo in `input_references`, and `GET /api/v1/images/models` lists, per model, the `resolution`, `aspect_ratio` and `quality` values that it accepts. On 2026-12-08 it listed 68 models, most of which take an input image.

No model returns an exact paper size. The largest answers are about 4K on the long edge, in fixed tiers and fixed aspect ratios. A browser canvas also writes files at 72 DPI or with no DPI at all, so a print dialog shows a correct file at the wrong size.

## Decision

- Use the Images API for every call, and read each model's options from the image catalogue. Ask for the model's largest resolution tier, the aspect ratio nearest the photo (or `auto` when no ratio is close), and `high` quality when the model offers it.
- Make the print size in the browser. `printSize.js` plans the pixels for a paper at a DPI (fit or fill, with the paper turned to match the photo). `app.js` resizes on a canvas. `dpiMetadata.js` writes the DPI into the file: a `pHYs` chunk in a PNG, the JFIF density in a JPEG.
- Keep a one-click full-quality download that saves the model's own bytes, with only the DPI label added.

## Consequences

- A new image model on OpenRouter appears in the list with no code change, with its own options.
- The page never sends an option that a model does not accept, so a 400 error comes from the request content, not from the shape.
- A print larger than the model's answer is a resize, not new detail. The page says so: past 1.5 times the stretch, it warns that the print may look soft.
- The DPI writers are small and tested, but they handle only PNG and JPEG. A model that answers in WebP gets its full-quality file without a DPI label.
