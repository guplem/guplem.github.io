// A hint in three levels: where to look, which technique, and then the move.
//
// A player who only needs a nudge should not be handed the answer. The first
// two levels never name the cell or the digit, in words or on the grid. The
// last one is the full explanation from `explain.js`. See ADR 0008.

import { houseIdOf, houseName } from "./board.js";
import { DEFAULT_LANGUAGE, t } from "./i18n.js";

/** The levels, from the one that gives least away to the one that gives all. */
export const HINT_LEVELS = ["where", "technique", "move"];
export const FIRST_LEVEL = HINT_LEVELS[0];
export const LAST_LEVEL = HINT_LEVELS.at(-1);

/** The level after this one. The last level is followed by itself. */
export function nextLevel(level) {
  return HINT_LEVELS[Math.min(HINT_LEVELS.indexOf(level) + 1, HINT_LEVELS.length - 1)];
}

/**
 * The row, column or box to point the player at.
 * It is a house the technique argues from when that house holds the target
 * cell, and the box of the target cell otherwise.
 */
function houseToLookAt({ move, highlight }) {
  const target = move.placements[0]?.cell ?? move.eliminations[0].cell;
  const holdsTarget = (house) => ["row", "col", "box"].some((type) => houseIdOf(target, type) === house);
  return highlight.houses.find(holdsTarget) ?? houseIdOf(target, "box");
}

/**
 * What to show the player at one level.
 * @param {object} explanation the result of `explainMove`
 * @param {"where"|"technique"|"move"} level
 * @param {string} [lang] language code
 * @returns {{level: string, house: number, text: string, technique: object|null, highlight: object}}
 *   `technique` stays null until the level that names it. `highlight` holds what
 *   the grid may colour, so the grid cannot give away more than the words do.
 */
export function hintAtLevel(explanation, level, lang = DEFAULT_LANGUAGE) {
  const house = houseToLookAt(explanation);
  const { move } = explanation;
  const full = level === LAST_LEVEL;
  const kind = move.placements.length > 0 ? "place" : "eliminate";
  return {
    level,
    house,
    text: full ? explanation.action : t(lang, `hint.where.${kind}`, { house: houseName(house, lang) }),
    technique: level === FIRST_LEVEL ? null : explanation.technique,
    highlight: full
      ? { ...explanation.highlight, placements: move.placements, eliminations: move.eliminations }
      : { focus: [], support: [], houses: [house], placements: [], eliminations: [] },
  };
}
