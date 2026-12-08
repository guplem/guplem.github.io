// The enhancement presets, and the prompt each one sends.
//
// An image model edits more than it is asked to: it may move a hand, change a
// face, or add a cloud. `FAITHFUL_RULES` is the guard against that, added to a
// preset prompt or a custom one while the reader keeps the switch on. The
// remove-background preset sends `CUTOUT_RULES` instead, whatever the switch says,
// because the general rules forbid removing anything.
//
// Pure: text in, text out.

export const FAITHFUL_RULES =
  "Keep the same photo: the same composition, framing, subjects, faces and identities, poses, text, and objects. " +
  "Do not add, remove, move, or restyle anything. The result must look like a real photograph, not an illustration.";

/**
 * The rules for a cut-out. The general rules above forbid removing anything, so
 * the remove-background preset carries its own.
 */
export const CUTOUT_RULES =
  "Keep the subject exactly as it is: the same pixels, colours, size, position and framing. Do not redraw, restyle or " +
  "retouch it. Add no shadow, outline, glow or new background. The output must be the same size as the input.";

/**
 * Each preset: what it does, and the prompt it sends.
 * `action` names the main button for this task, and `working` replaces it while the task runs.
 * `exportMode` is the download size the preset selects: "original" or "fit" (print).
 * `guideTask` is what the model guide ranks for (modelGuide.js): "upscale" needs
 * a model that reaches 4K. `local` marks the classic upscale, which runs in this
 * browser (resample.js) and sends nothing.
 */
export const PRESETS = [
  {
    id: "enhance",
    action: "Enhance",
    working: "Enhancing…",
    guideTask: "upscale",
    label: "Enhance & upscale",
    summary: "Sharper detail and more pixels, same photo",
    exportMode: "original",
    prompt:
      "Upscale and enhance this photo to the highest quality. Recover fine detail and texture, sharpen edges cleanly, " +
      "remove compression artefacts, blur and noise, and keep colours natural.",
  },
  {
    id: "lighting",
    action: "Fix lighting",
    working: "Fixing the lighting…",
    guideTask: "edit",
    label: "Fix lighting",
    summary: "Balanced exposure, shadows and white balance",
    exportMode: "original",
    prompt:
      "Fix the lighting of this photo as a professional retoucher would. Balance the exposure, lift dark shadows and " +
      "recover blown highlights, correct the white balance to natural tones, and add gentle, realistic contrast. " +
      "Keep the light direction and the mood of the scene.",
  },
  {
    id: "print",
    action: "Prepare for print",
    working: "Preparing for print…",
    guideTask: "upscale",
    label: "Print-ready",
    summary: "Maximum resolution, exported at 300 DPI for paper",
    exportMode: "fit",
    prompt:
      "Prepare this photo for a high-quality print. Upscale it to the highest resolution with crisp, natural fine " +
      "detail, clean edges, no noise and no compression artefacts. Keep colours accurate and avoid oversharpening halos.",
  },
  {
    id: "classic",
    action: "Upscale",
    working: "Upscaling…",
    label: "Classic upscale",
    summary: "No AI: free, private, more pixels only",
    exportMode: "original",
    local: true,
    prompt: "",
  },
  {
    id: "cutout",
    action: "Remove background",
    working: "Removing the background…",
    guideTask: "cutout",
    label: "Remove background",
    summary: "Transparent PNG of the main subject",
    exportMode: "original",
    background: "transparent",
    rules: CUTOUT_RULES,
    prompt:
      "Remove the background of this photo. First find the main subject: the person, people, animal, product or " +
      "object the photo is about, together with everything it holds, wears or carries. Keep that main subject " +
      "complete, with precise edges around hair, fur and fine details, and make everything else fully transparent.",
  },
  {
    id: "restore",
    action: "Restore photo",
    working: "Restoring…",
    guideTask: "edit",
    label: "Restore old photo",
    summary: "Remove scratches, dust, fading and stains",
    exportMode: "original",
    prompt:
      "Restore this old photo. Remove scratches, dust, creases, stains and film grain, repair damaged areas, recover " +
      "faded contrast and detail, and sharpen softly. Keep it black and white if it is black and white.",
  },
  {
    id: "denoise",
    action: "Clean up photo",
    working: "Cleaning up…",
    guideTask: "edit",
    label: "Clean low-light shot",
    summary: "Remove noise and blur from a dark photo",
    exportMode: "original",
    prompt:
      "This photo was taken in low light. Remove the noise and grain, reduce motion blur, recover detail in dark areas " +
      "and brighten it naturally, without making it look like daylight.",
  },
  {
    id: "custom",
    action: "Apply edit",
    working: "Editing…",
    guideTask: "edit",
    label: "Custom",
    summary: "Write your own instruction",
    exportMode: "original",
    prompt: "",
  },
];

/** A preset by id; an unknown id gives the first one. */
export function presetById(id) {
  return PRESETS.find((preset) => preset.id === id) ?? PRESETS[0];
}

/**
 * The prompt to send. Custom with no words gives "", which the page refuses to send.
 * @param {{presetId: string, extra: string, faithful: boolean}} options
 */
export function buildPrompt({ presetId, extra, faithful }) {
  const preset = presetById(presetId);
  const words = String(extra ?? "").trim();
  if (preset.id === "custom") {
    if (!words) return "";
    return faithful ? `${words}\n\n${FAITHFUL_RULES}` : words;
  }
  const parts = [preset.prompt];
  if (words) parts.push(`Additional instructions: ${words}`);
  // A preset with its own rules always sends them: they are what the task means.
  if (preset.rules) parts.push(preset.rules);
  else if (faithful) parts.push(FAITHFUL_RULES);
  return parts.join("\n\n");
}
