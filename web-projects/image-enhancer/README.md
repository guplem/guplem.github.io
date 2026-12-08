# Image Enhancer

Enhance a photo with an AI image model on OpenRouter: upscale it, fix its lighting, restore it, or follow your own instruction, then download it at full quality or sized for print at 300 DPI.

## Try it

[triunitystudios.com/web-projects/image-enhancer/](https://triunitystudios.com/web-projects/image-enhancer/)

1. Add your OpenRouter key (the button at the top right). It stays in your browser.
2. Drop a photo, paste it, or choose a file.
3. Pick a task and a model, then press **Enhance**.
4. Compare before and after, open **Full size** to check the detail, and press **Download full quality**.

## Features

- **Six tasks**: enhance and upscale, fix lighting, print-ready, restore an old photo, clean a low-light shot, or a custom instruction. Extra instructions can be added to any task.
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
