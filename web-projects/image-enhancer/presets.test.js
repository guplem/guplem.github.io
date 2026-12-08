import { describe, expect, test } from "bun:test";
import { FAITHFUL_RULES, PRESETS, buildPrompt, presetById } from "./presets.js";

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
