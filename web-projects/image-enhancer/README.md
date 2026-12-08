# Image Enhancer

Enhance a photo with an AI image model on OpenRouter: upscale it, fix its lighting, remove its background, restore it, or follow your own instruction, then download it at full quality or sized for print at 300 DPI.

## Try it

[triunitystudios.com/web-projects/image-enhancer/](https://triunitystudios.com/web-projects/image-enhancer/)

1. Add your OpenRouter key (the button at the top right). It stays in your browser.
2. Drop a photo, paste it, or choose a file.
3. Pick a task and a model, then press **Enhance**.
4. Compare before and after, open **Full size** to check the detail, and press **Download full quality**.

## Features

- **Seven tasks**: enhance and upscale, fix lighting, print-ready, remove the background, restore an old photo, clean a low-light shot, or a custom instruction. Extra instructions can be added to any task.
- **Background removal that finds the subject**: the model keeps the main subject (a person, an animal, a product, with what it holds or wears) and makes the rest transparent. When its cut-out lines up with your photo, the page keeps your own pixels at full resolution and takes only the outline from the model. The task has its own list of models that return real transparency.
- **Keeps the photo the same photo**: a switch adds rules that tell the model not to add, move or restyle anything.
- **Recommended models, or any model**: a short hand-picked list, plus every OpenRouter image model that takes a photo as input, searchable. Each model is asked for its largest size (up to 4K) and the aspect ratio nearest the photo.
- **Full-quality preview**: a before/after slider, and a full-screen viewer with fit or 1:1 pixels, drag to move, and before/after at the same spot.
- **One-click download**: the model's own file, untouched, with the DPI written in.
- **Print sizes**: resize to a paper (10 x 15 cm to 50 x 70 cm, or custom) at 150, 240, 300 or 600 DPI, fit or fill, as JPEG or PNG. The page says when the print may look soft.
- **Private by design**: the page talks only to openrouter.ai, with your own key. Photos stay in memory for the session.

## How to Run

Open `index.html` in a browser, or serve the repository with any HTTP server (`python -m http.server 8000`).

## Tests

```bash
bun test
```
