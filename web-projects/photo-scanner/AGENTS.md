# web-projects/photo-scanner/AGENTS.md

Browser tool that flattens phone photos of prints and documents. No server, no library, no network. Storage tier: none.

## Module map

| File | Role |
|---|---|
| `app.js` | Page glue: queue, automatic pass, carousel, preview, downloads |
| `editor.js` | SVG outline editor and the magnifier |
| `batch.js`, `history.js`, `loupe.js`, `zip.js`, `renderCache.js` | Pure rules: names, shapes, undo, magnifier position, ZIP, stored previews |
| `outline.js` | The outline model and its curved edges |
| `detect.js` | Border candidates |
| `warp.js` | Flattens the outline to a rectangle |
| `glare.js` | Glare reduction and its suggested settings |
| `shape.js` | Final formats, and the plan to cut or stretch the picture to one |
| `glareStatus.js` | The line that explains why glare reduction is on or off |
| `engine.js`, `engineWorker.js` | Run the heavy work in a Web Worker |

## Contract

- Outline coordinates are 0 to 1 of the source image. `corners` are TL, TR, BR, BL.
- `edges[i]` holds the extra points from `corners[i]` to `corners[(i+1)%4]`, in that order.
- `detectOutlines` returns candidates outermost first.
- `engine.render` with `maxSide: null` renders from the full pixels. A number renders from the preview.
- Glare is `{enabled, strength, sensitivity, softness}`.
- `suggestGlare` returns `{glare, reason, share}`. Only `reason: "found"` switches glare reduction on. Clouds and pale tables look like soft glare, so `"maybe"` only tells the reader.
- `crop` in `engine.render` holds shares of the picture after the rotation. `aspect` applies before the rotation.
- A final shape never changes the outline.

## Gotchas

- The page must explain each state: what a choice changes, and why an automatic step did nothing. The owner asked for this.
- Set the size of `#result` in `layoutResult()`. A CSS `max-width` beside a `max-height` stretches a tall picture and hides every shape change.
- `renderCache.js` owns the previews at rest. Do not close a bitmap that comes from it.
- `LOUPE_SIZE` in `editor.js` and the `.loupe` size in `style.css` must match.
- Keep the SVG handle elements between redraws. A new element loses keyboard focus.
- The editor detects double taps itself. Do not add a `dblclick` listener, or one gesture runs twice.
- The editor adds an edge point only after the pointer moves. A plain click must change nothing.
- The canvases and the overlay must keep the same CSS size. Set both in `layout()`.
- Decode with `imageOrientation: "from-image"` everywhere, or the outline and the pixels disagree.
