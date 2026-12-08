// The enhancement presets, and the prompt each one sends.
//
// An image model edits more than it is asked to: it may move a hand, change a
// face, or add a cloud. `FAITHFUL_RULES` is the guard against that, added to
// every preset prompt and, when the reader keeps the switch on, to a custom one.
//
// Pure: text in, text out.

export const FAITHFUL_RULES =
  "Keep the same photo: the same composition, framing, subjects, faces and identities, poses, text, and objects. " +
  "Do not add, remove, move, or restyle anything. The result must look like a real photograph, not an illustration.";

/**
 * Each preset: what it does, and the prompt it sends.
 * `exportMode` is the download size the preset selects: "original" or "fit" (print).
 */
export const PRESETS = [
  {
    id: "enhance",
    label: "Enhance & upscale",
    summary: "Sharper detail and more pixels, same photo",
    exportMode: "original",
    prompt:
      "Upscale and enhance this photo to the highest quality. Recover fine detail and texture, sharpen edges cleanly, " +
      "remove compression artefacts, blur and noise, and keep colours natural.",
  },
  {
    id: "lighting",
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
    label: "Print-ready",
    summary: "Maximum resolution, exported at 300 DPI for paper",
    exportMode: "fit",
    prompt:
      "Prepare this photo for a high-quality print. Upscale it to the highest resolution with crisp, natural fine " +
      "detail, clean edges, no noise and no compression artefacts. Keep colours accurate and avoid oversharpening halos.",
  },
  {
    id: "restore",
    label: "Restore old photo",
    summary: "Remove scratches, dust, fading and stains",
    exportMode: "original",
    prompt:
      "Restore this old photo. Remove scratches, dust, creases, stains and film grain, repair damaged areas, recover " +
      "faded contrast and detail, and sharpen softly. Keep it black and white if it is black and white.",
  },
  {
    id: "denoise",
    label: "Clean low-light shot",
    summary: "Remove noise and blur from a dark photo",
    exportMode: "original",
    prompt:
      "This photo was taken in low light. Remove the noise and grain, reduce motion blur, recover detail in dark areas " +
      "and brighten it naturally, without making it look like daylight.",
  },
  {
    id: "custom",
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
  if (faithful) parts.push(FAITHFUL_RULES);
  return parts.join("\n\n");
}
