# ADR 0009: Read a photo of paper

## Context

The tool was built for screenshots. The owner asked it to read any picture of any
sudoku, and photos of printed ones above all. Paper breaks what a screen promises:

- **The page bends.** A rule is not one straight row of pixels, so a check that
  counts dense rows misses it.
- **The light is uneven.** A shadow or a dark corner is darker than faint ink.
- **The picture is blurred, and taken at an angle, on its side or upside down.**
- **Things touch the grid.** A finger or a dark block next to the grid joins its
  outline and pulls a corner away.

The pipeline before this change read 26 of 203 real newspaper photos without a
mistake.

## Decision

**Find the grid by its 180 pieces of rule, pull it straight, and level the light
of each cell.**

- `lattice.js` looks for each rule one cell at a time, near the place where it
  should be. A piece counts when it is dense and clearly denser than the paper
  beside it. The share of pieces found is the score of a candidate.
- The crossings that it finds pull the corners into place (`refineQuad`). Then
  `straighten` moves each point along the bent rules, and the picture is read a
  second time with that bend taken out.
- Corners come from two methods: the extreme points of the shape, and the line
  that most of each side agrees on (`cornersBySides`). The second ignores a finger.
- `levelCell` removes the slope of the light inside each cell.
- `readAnyWayUp` in `recognize.js` reads the grid on its four sides and keeps the
  one whose marks look most like digits. The first side wins a near tie.
- The network names the digits (ADR 0002). The rules of sudoku settle the doubtful
  ones (ADR 0003). On a page filled in by hand, the clearest digits fix the answer,
  and the answer decides the doubtful digits. A digit that was read clearly stays,
  even when it is wrong: then the player wrote it wrong.

## Measured

From the public set `wichtounet/sudoku_dataset`. "Right" means all 81 cells.

| Pictures | Before | After |
|---|---|---|
| 163 photos used while the work went on | 19 | 157 |
| 40 photos kept apart, read once at the end | 7 | 40 |
| 5 photos filled in by hand | not measured | 4 |
| 60 drawn app screenshots | 58 | 60 |

24 of the photos were also turned (10 to 200 degrees) and leaned. At least 21 of
24 were right in each case.

## Consequences

**Positive:** one path reads a screenshot, a newspaper and a photo on its side.

**Negative:**

- A reading takes about half a second on a computer, and two to three seconds for
  the hardest pictures. A phone is slower.
- The photos all come from phones of about 2010 and mostly from newspapers.
  Handwriting was measured on five pictures only, so expect more mistakes there.
- The whole grid must be in the picture. Very strong bends, a fold through a digit
  and a hard-edged shadow inside one cell can still fail. The page always lets the
  player correct the grid.
