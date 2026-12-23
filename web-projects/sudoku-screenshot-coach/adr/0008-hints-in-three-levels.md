# ADR 0008: Hints in three levels, with the answer last

## Context

The coach showed the digit, the cell and the reason as soon as a puzzle loaded.
A player who is stuck often needs only a nudge. The page gave them the answer
before they could ask for less, so the tool taught less than it knew how to.

The answer was also hard to use. The text names cells of the grid, and the grid
and the text were never on screen together, on a phone or on a desktop.

## Decision

**A hint has three levels: where to look, which technique, and then the move.**

- `hintLevels.js` decides what each level may show. The first two levels never
  name the cell or the digit. The same function returns the grid highlight, so
  the grid cannot give away more than the words do.
- Every grid change starts the next hint at the first level.
- One press on "Show the move" skips to the answer from any level. A checkbox
  turns the levels off, for a player who wants only answers.
- The grid and the coaching sit side by side on a wide screen, and the grid
  stays in view. On a phone the coaching comes right after the grid, and the
  notes come after the coaching.
- A digit that the starting digits prove wrong is named by its cell, but the
  page does not say which digit belongs there. `solver.findMistakes` accuses
  nothing when the starting digits allow more than one answer.

## Consequences

**Positive:**

- A player can get help and still find the move alone.
- The reason and the cells it names are read together.

**Negative:**

- A player who wants the answer presses one more button, or sets the checkbox
  once per visit. The choice is not stored.
- The coach's own notes still give a naked single away, because a cell with one
  note is the answer. The notes are off until the player asks for them.
- A digit loaded from a picture or a link counts as a starting digit. The page
  cannot tell a clue from a digit that the player wrote in their own app, so it
  cannot name a mistake that arrived with the picture.
