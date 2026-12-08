import { describe, expect, test } from "bun:test";
import { CUTOUT_RULES, FAITHFUL_RULES, PRESETS, buildPrompt, presetById } from "./presets.js";

describe("PRESETS", () => {
  test("every preset has a unique id, a label and a one-line summary", () => {
    const ids = PRESETS.map((preset) => preset.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const preset of PRESETS) {
      expect(preset.label.length).toBeGreaterThan(0);
      expect(preset.summary.length).toBeGreaterThan(0);
      expect(preset.summary.length).toBeLessThan(70);
    }
  });

  test("the first preset is the default, and custom is last", () => {
    expect(PRESETS[0].id).toBe("enhance");
    expect(PRESETS.at(-1).id).toBe("custom");
  });

  test("the print preset opens the print export", () => {
    expect(presetById("print").exportMode).toBe("fit");
  });

  test("an unknown id gives the default preset", () => {
    expect(presetById("nope").id).toBe("enhance");
  });
});

describe("buildPrompt", () => {
  test("a preset prompt ends with the rules that keep the photo the same photo", () => {
    const prompt = buildPrompt({ presetId: "lighting", extra: "", faithful: true });
    expect(prompt.startsWith(presetById("lighting").prompt)).toBe(true);
    expect(prompt).toContain(FAITHFUL_RULES);
  });

  test("extra instructions are added as their own line", () => {
    const prompt = buildPrompt({ presetId: "enhance", extra: "  Make the sky bluer. ", faithful: true });
    expect(prompt).toContain("Additional instructions: Make the sky bluer.");
  });

  test("custom uses only the reader's words, plus the rules when asked", () => {
    expect(buildPrompt({ presetId: "custom", extra: "Turn it into winter", faithful: false })).toBe("Turn it into winter");
    expect(buildPrompt({ presetId: "custom", extra: "Turn it into winter", faithful: true })).toBe(`Turn it into winter\n\n${FAITHFUL_RULES}`);
  });

  test("custom with no words gives an empty prompt, so the page can refuse to send it", () => {
    expect(buildPrompt({ presetId: "custom", extra: "   ", faithful: true })).toBe("");
  });

  test("without the rules a preset prompt is only the preset", () => {
    expect(buildPrompt({ presetId: "restore", extra: "", faithful: false })).toBe(presetById("restore").prompt);
  });
});

describe("the remove-background preset", () => {
  test("asks for a transparent background", () => {
    expect(presetById("cutout").background).toBe("transparent");
  });

  test("the other presets ask for no background", () => {
    for (const preset of PRESETS.filter((item) => item.id !== "cutout")) expect(preset.background).toBeUndefined();
  });

  test("its prompt names the main subject and transparency", () => {
    const prompt = buildPrompt({ presetId: "cutout", extra: "", faithful: true });
    expect(prompt).toMatch(/main subject/i);
    expect(prompt).toMatch(/transparent/i);
  });

  test("it uses its own rules, because the general ones forbid removing anything", () => {
    const prompt = buildPrompt({ presetId: "cutout", extra: "Keep the dog's leash", faithful: true });
    expect(prompt).toContain(CUTOUT_RULES);
    expect(prompt).not.toContain(FAITHFUL_RULES);
    expect(prompt).toContain("Additional instructions: Keep the dog's leash");
  });
});

describe("the classic upscale preset", () => {
  test("runs in this browser, with no model and no prompt", () => {
    const classic = presetById("classic");
    expect(classic.id).toBe("classic");
    expect(classic.local).toBe(true);
    expect(classic.prompt).toBe("");
  });

  test("it is the only local preset", () => {
    expect(PRESETS.filter((preset) => preset.local).map((preset) => preset.id)).toEqual(["classic"]);
  });
});

describe("the task each preset asks the model guide about", () => {
  test("upscaling presets need 4K, the cut-out needs transparency, the rest are edits", () => {
    expect(presetById("enhance").guideTask).toBe("upscale");
    expect(presetById("print").guideTask).toBe("upscale");
    expect(presetById("cutout").guideTask).toBe("cutout");
    for (const id of ["lighting", "restore", "denoise", "custom"]) expect(presetById(id).guideTask).toBe("edit");
  });

  test("every model preset names a task, and the local one names none", () => {
    for (const preset of PRESETS) {
      if (preset.local) expect(preset.guideTask).toBeUndefined();
      else expect(["upscale", "edit", "cutout"]).toContain(preset.guideTask);
    }
  });
});

describe("the main button says what the task does", () => {
  test("every task has a short action and a busy label", () => {
    for (const preset of PRESETS) {
      expect(preset.action.length).toBeGreaterThan(2);
      expect(preset.action.length).toBeLessThanOrEqual(20);
      expect(preset.working).toEndWith("…");
    }
  });

  test("the cut-out removes, the classic upscale upscales, and no two tasks share a label", () => {
    expect(presetById("cutout").action).toBe("Remove background");
    expect(presetById("classic").action).toBe("Upscale");
    expect(new Set(PRESETS.map((preset) => preset.action)).size).toBe(PRESETS.length);
  });
});
