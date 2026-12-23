import { describe, test, expect } from "bun:test";
import { HOUSES, parseBoard } from "./board.js";
import { nextHint, reduceCandidates, solvePath } from "./coach.js";
import { FIRST_LEVEL, HINT_LEVELS, hintAtLevel, nextLevel } from "./hintLevels.js";
import { LANGUAGE_CODES } from "./i18n.js";

const PUZZLE = "53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79";
const hintFor = (lang) => nextHint(parseBoard(PUZZLE), lang, reduceCandidates(parseBoard(PUZZLE), undefined, lang).cands);

describe("hint levels", () => {
  test("go from the place, to the technique, to the move", () => {
    expect(HINT_LEVELS).toEqual(["where", "technique", "move"]);
    expect(FIRST_LEVEL).toBe("where");
    expect(nextLevel("where")).toBe("technique");
    expect(nextLevel("technique")).toBe("move");
    expect(nextLevel("move")).toBe("move");
  });

  test("the first level names a house that holds the target cell, and nothing else", () => {
    for (const lang of LANGUAGE_CODES) {
      const { explanation } = hintFor(lang);
      const hint = hintAtLevel(explanation, "where", lang);
      const { cell } = explanation.move.placements[0];
      expect(HOUSES[hint.house].cells).toContain(cell);
      expect(hint.highlight).toEqual({ focus: [], support: [], houses: [hint.house], placements: [], eliminations: [] });
      expect(hint.technique).toBeNull();
      expect(hint.text).not.toContain(explanation.technique.name);
    }
  });

  test("the second level adds the technique, and still keeps the cell and the digit back", () => {
    const { explanation } = hintFor("en");
    const hint = hintAtLevel(explanation, "technique", "en");
    expect(hint.technique).toBe(explanation.technique);
    expect(hint.highlight.focus).toEqual([]);
    expect(hint.highlight.placements).toEqual([]);
    expect(hint.text).not.toMatch(/r\dc\d/);
  });

  test("the last level highlights the whole move", () => {
    const { explanation } = hintFor("en");
    const { highlight } = hintAtLevel(explanation, "move", "en");
    expect(highlight.placements).toEqual(explanation.move.placements);
    expect(highlight.focus).toEqual(explanation.highlight.focus);
    expect(highlight.support).toEqual(explanation.highlight.support);
  });

  test("no early level gives away a cell on any step of a whole solve", () => {
    for (const { explanation, move } of solvePath(parseBoard(PUZZLE), "en").steps) {
      for (const level of ["where", "technique"]) {
        const hint = hintAtLevel(explanation, level, "en");
        expect(hint.text).not.toMatch(/r\dc\d/);
        for (const { cell } of move.placements) expect(HOUSES[hint.house].cells).toContain(cell);
      }
    }
  });
});
