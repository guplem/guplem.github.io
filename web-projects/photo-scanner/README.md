# Photo Scanner

Turn phone photos of printed photographs, framed pictures and documents into flat scans.
Everything runs in the browser. Your photos never leave the device, and nothing is saved.

## Features

- Add one photo or many: drag and drop, file picker, or paste.
- Finds the borders, including outer and inner borders of a frame, and reduces glare. Both are optional.
- Outline editor with a magnifier: drag the corners, bend an edge, or fix extra points on a curved edge.
- Undo and redo, and rotation.
- Final shapes for prints, ID photos, paper and screens. The page cuts or stretches the picture to fit, and says how much.
- A line under the glare controls says why glare reduction is on or off.
- Review the batch with the arrow keys, then download one image or all of them as a ZIP.

Glare that burned to pure white has no detail left. The tool fills it from around it.

## How to run

Serve the repository with any HTTP server, for example `python -m http.server 8000`,
and open `/web-projects/photo-scanner/`. Run the tests with `bun test` in this folder.
