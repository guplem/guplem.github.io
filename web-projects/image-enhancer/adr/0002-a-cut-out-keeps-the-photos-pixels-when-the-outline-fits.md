# 0002. A cut-out keeps the photo's pixels when the model's outline fits

## Context

The remove-background task asks an image model to keep the main subject and make everything else transparent. Only some models on OpenRouter return real transparency: those whose `background` option lists `"transparent"` (13 models on 2026-12-08).

A model does not cut the photo. It draws a new picture. The subject comes back close to the original, but a face, a label or a texture can change a little, and the size is the model's, not the photo's. A reader who removes a background expects the same subject, pixel for pixel.

Other ways to find the subject were weighed:

- A segmentation model that runs in the browser needs a third-party script or a large model file. The page holds a key, so it loads no third-party code (`invariants.test.js`).
- Asking a model for a black-and-white mask gives a picture with no transparency to check, and a mask that may not line up.

## Decision

- Ask a transparency model for the cut-out, with a prompt that names the main subject, and send `background: "transparent"`.
- Compare the answer with the photo at a small size (`maskFits` in `cutout.js`): the shapes must match, and the solid part of the cut-out must have about the same colours as the photo under it.
- When it fits, keep the photo's own pixels at the photo's full size, and take only the transparency from the model (`applyMask`).
- When it does not fit, keep the model's cut-out, and say on the page that the model changed the subject a little.
- When the answer has no transparency at all, show it and say so, and suggest another model.

## Consequences

- In the common case, the subject is untouched, at full resolution. Only its outline comes from the model.
- The model's mask is scaled to the photo's size, so a 1K or 2K mask over a large photo gives a softer edge than the model drew.
- A model that moves or redraws the subject still gives a usable result, labelled as such. Two thresholds decide between the two results: a mean difference of 24 per channel, and at least 1% of the picture solid. `cutout.test.js` pins them by example.
