# web-projects/sudoku-screenshot-coach/AGENTS.md

Reads a sudoku out of a screenshot or a photo of paper and explains the next move with the technique
a human player would use, in English or Spanish. Vanilla ES modules, no build
step, nothing fetched at run time.
Human docs: [README.md](README.md). Decision records: [ADR 0001](adr/0001-explain-with-human-techniques-not-a-solver.md),
[ADR 0002](adr/0002-read-digits-with-a-small-network-not-an-ocr-library.md),
[ADR 0003](adr/0003-tell-pencil-marks-from-digits-by-measured-size.md),
[ADR 0004](adr/0004-one-message-catalogue-for-generated-explanations.md),
[ADR 0005](adr/0005-judge-the-grid-at-full-resolution-and-each-cell-against-itself.md),
[ADR 0006](adr/0006-one-candidate-state-shared-by-the-grid-and-the-coach.md),
[ADR 0007](adr/0007-uniqueness-techniques-run-only-on-a-grid-with-one-answer.md),
[ADR 0008](adr/0008-hints-in-three-levels.md),
[ADR 0009](adr/0009-read-a-photo-of-paper.md).

## Module map (pure logic is separated from the DOM so it can be unit-tested)

| File | Pure? | Responsibility |
|---|---|---|
| `board.js` | yes | The 9x9 model: houses, peers, candidate masks, parse and format, conflict checks. |
| `solver.js` | yes | Backtracking solver. Proves a grid is legal, unique, and finishes what techniques cannot. `findMistakes` names the added digits that the starting digits prove wrong. |
| `techniques.js` | yes | The 23 solving techniques. Each `find(state)` returns a Move with its evidence, or null. |
| `explain.js` | yes | Move plus evidence to sentences, through `i18n.js`. Writes no text of its own. |
| `coach.js` | yes | Picks the next best move, reduces candidates, explains one cell's notes, walks a whole solve, rates difficulty. |
| `hintLevels.js` | yes | What each level of a hint may say and highlight: where, technique, move. ADR 0008. |
| `history.js` | yes | Undo and redo over whole snapshots of the grid. |
| `recognize.js` | yes | Screenshot to 81 digits: joins the vision steps, then repairs the reading with the rules. |
| `i18n.js` | yes | The one message catalogue, `t()` and `joinList()`. Root of all text. |
| `urlState.js` | yes | Parse and serialize `p` (puzzle), `m` (mode) and `lang`. Root ADR 0006. |
| `vision/imaging.js` | yes | Grayscale, downscale, integral image, adaptive threshold, dilate. |
| `vision/detect.js` | yes | Connected shapes, corner finding, homography, warp, and the order of the searches. |
| `vision/lattice.js` | yes | Finds the 180 pieces of rule in a flattened grid, scores it, and straightens bent paper. ADR 0009. |
| `vision/digits.js` | yes | Cell cropping, per-cell thresholding, light levelling, shape picking, and the picture the network reads. |
| `vision/digitNet.js` | yes | Runs the small network: a digit picture in, ten chances out. ADR 0002. |
| `vision/digitWeights.js` | yes | The trained numbers. Generated: never edit it by hand. |
| `tools/train-digits/` | no | The scripts that train the network. The page never loads them. |
| `vision/testFixtures.js` | yes | Test-only. Draws synthetic screenshots with clutter, pencil marks and highlights, and turns one into a photo of a page (`photograph`). |
| `techniqueFixtures.js` | yes | Test-only. One grid per technique, read by `techniques.test.js` and `explain.test.js`. |
| `deployStamp.js` | yes | Reads the deploy stamp out of this page's `<head>` and writes the "deployed at" line. Fetches nothing. Root ADR 0013. |
| `app.js` | no | DOM controller: input, board painting, coaching output, language switch. |
| `*.test.js` | no | Bun tests. Run `bun test` here. |

Data flow: `app.js` gets an image -> `recognize.readPuzzleFromImage` ->
`vision/detect.findGrid` (locate and flatten) -> `vision/digits.readGrid` (read
81 cells) -> `recognize.repairReading` (check against the rules) -> the player
edits -> `coach.nextHint` -> `techniques` find a Move -> `explain` writes it ->
`app.js` paints it.

## Non-obvious conventions and gotchas

- **A technique must never guess.** A Move reports only what the rules force,
  plus the evidence that forces it. The soundness sweep in `techniques.test.js`
  runs every technique against dozens of generated grids and fails if any move
  ever eliminates a candidate the real solution needs. Add a technique and that
  sweep covers it at once. Do not weaken it.
- **Uniqueness techniques read `state.unique`, and it defaults to false.** Unique
  Rectangle and BUG+1 argue that the puzzle has exactly one answer. On a grid with
  two answers that argument is wrong, and a misread screenshot often gives such a
  grid. `makeState` defaults the flag to false; only a caller that has counted the
  solutions may set it. Never make a technique assume it. See ADR 0007.
- **The rank lives in the catalogue and nowhere else.** `TECHNIQUES` stamps it
  onto every move a finder returns, so a finder cannot drift from the order the
  coach teaches in. Two finders had already drifted before the stamping went in.
- **A new technique needs a fixture in `techniqueFixtures.js`.** Two tests walk
  every catalogue entry through its fixture: one checks the finder reports a move,
  the other checks the move turns into finished sentences in every language. A
  technique with no fixture fails the first of them.
- **`explain.js` contains no sentences.** Every string is a key in `i18n.js`.
  Adding a technique means adding `technique.<id>.name`, `.summary`, `.how` and
  its explanation keys in **every** language, or `i18n.test.js` fails. See ADR 0004.
- **Phrase a message so its slots keep their order in every language.** The
  explanation code fills slots by name and never reorders them.
- **`digitPatch` must ignore ink of any other shape in the cell.** A narrow digit
  such as a 1 leaves a wide space on both sides, and a pencil mark in that space
  once turned a real 1 into a 4. There is a test for it.
- **Train the network again after any change to how a cell is cut.** The training
  samples go through `cropCell` and `readCell`, so a change there shows the
  network pictures it has never seen. `tools/train-digits/README.md` holds the steps.
- **Judge the reader on real photos, not on the training number.** Clone the public
  `wichtounet/sudoku_dataset` (200 newspaper photos with answers) outside this
  repository. It states no licence, so never commit its photos and never train on them.
- **Pencil marks are told from digits by height, not by position.** Take the
  tallest connected shape in the cell, then compare it with the digit height
  measured across this grid. The numbers behind the thresholds are in ADR 0003,
  measured from a real screenshot. Change them only against new measurements.
- **The grid finder tries both polarities and three amounts of gap-closing.** A
  dark-mode screenshot is a light grid on a dark page, and a hairline rule breaks
  into pieces unless the ink is grown first. The winner is the candidate whose
  flattened square really holds the pieces of ten lines each way, not the biggest shape.
- **Candidates are found on the small image but scored on the full-size one.**
  Do not move the scoring back onto the downscaled image to save time. A phone
  screenshot is tall, so fitting its longest side to the working limit shrinks
  the width by more than half, and a hairline rule averages away. Measured, the
  same grid scores 0.70 small and 1.00 full size. See ADR 0005.
- **A candidate must be mostly empty, not just full of lines.** A solid block has
  a dense row at every position and would score a perfect grid. The ink-share
  check is what rejects it; keep it ahead of the line count.
- **Each cell is thresholded against its own pixels** (`splitCell`, Otsu). An
  app paints a block of colour behind a digit, and a threshold taken across the
  page marks part of that block as ink, where it merges with the digit into one
  cell-filling shape. Never go back to a single mask for the whole grid.
- **The coach always offers the easiest technique that applies.** That ordering
  is the product, not an implementation detail. `TECHNIQUES` is sorted by rank
  and `findEasiestMove` takes the first hit.
- **The grid never shows a candidate the coach can rule out.** `state.cands` is
  `reduceCandidates(board)`, recomputed whenever the board changes, and the same
  set goes into `nextHint`. Never draw the grid from `computeCandidates`: the
  coach can prove more than the rules alone, and a grid drawn from the rules
  alone contradicts its own advice. A player reported that twice. See ADR 0006.
- **Marking a candidate as struck is not enough.** That was the first fix and the
  player read the struck 5 as a normal candidate anyway. A digit the tool can
  disprove must not be in the list at all.
- **The eliminations are still taught, in the past tense.** `reduceCandidates`
  returns every step explained, and the page lists them as "how the candidates
  were narrowed". Removing that list would silently drop Pointing Pairs, Claiming
  and the wings from everything the tool teaches.
- **A narrower cell reads as a broken cell, so the page explains each one.** A
  player saw one note where their own app showed two and reported the reader as
  broken. The reader had read nothing: it never looks at pencil marks. Keep
  `explainCellCandidates` and the notes panel, and keep the wording that
  says the notes are computed and never read from the picture. This has now been
  reported three times, from three directions, on the same grid. See ADR 0006.
- **A narrowing step owns only the candidates it really removed.** Use
  `step.removals`, not `step.move.eliminations`, to say which technique took a
  candidate. A later technique often names an elimination an earlier one already
  applied, and the full list would credit the wrong one.
- **Keep the candidates derived, never edited.** They are a pure function of the
  board, so no sequence of edits can leave them stale or reasoned from a grid the
  player has since corrected.
- **The footer line reads this page's own `<head>`, and fetches nothing.** The
  pull request number and date are stamped into `index.html` by
  `bun scripts/generateDeployStamp.js` when `deploy.yml` publishes the site. The
  committed page keeps a placeholder. So the line
  is a property of the file: a browser serving a cached page serves that page's
  own number and cannot claim a version the reader is not looking at. Never move
  the stamp into a separate file, and never fetch it: both bring back bugs a
  player reported. It must also never go blank, so an unstamped page still names
  the branch and links the folder's history. Root ADR 0013.
- **The page makes no network requests at all.** That is what lets the footer
  sentence promise your picture never leaves your device with no exception
  attached. A browser check counts the requests. Keep it at zero, or reword the
  promise.
- **Never change a grid snapshot in place.** `state.board`, `state.givens` and
  `state.uncertain` are the objects that `history.js` holds. Send every edit
  through `setDigits` or `commit`, which build new ones. A direct write corrupts
  what undo brings back.
- **The first two hint levels must not name the cell or the digit**, in words or
  on the grid. Take both from `hintAtLevel`. See ADR 0008.
- **A step of the full solution is painted on its own grid.** `state.preview`
  holds the board of that moment, and `state.board` stays the player's own.
- **Keep the order of `SEARCHES` in `vision/detect.js`.** The normal threshold runs
  first, and the gentle ones run only when it finds no clear grid, because they see
  more noise. See ADR 0005 and ADR 0009.
- **Never look for a rule as one straight row of pixels.** Paper bends, so
  `lattice.js` looks at each rule one cell at a time. A piece must also stand out
  from the paper beside it, or a block of text scores as a grid.
- **The solver must see a digit with no place left** (`placeLoneDigits`). A bad
  reading is a sparse grid with no answer, and without that check the search froze
  the page for minutes.
- **All external text is escaped through `escapeHtml` before `innerHTML`.** The
  explanations are generated, but they carry digits and cell names built from
  user-editable state. Keep the escaping.

## Adding a technique

1. Write `find(state)` in `techniques.js`, returning a Move with its evidence.
   Leave `rank` out: the catalogue stamps it.
2. Add the catalogue entry with its `id`, `rank` and `categoryKey`. Give it the
   rank a human teacher would, and renumber the entries after it.
3. Check `DIFFICULTY_TIERS` in `coach.js` still covers the last rank.
4. Add `technique.<id>.name`, `.summary` and `.how` to `i18n.js` in every language.
5. Add an explainer to `EXPLAINERS` in `explain.js` and its sentence keys.
6. Add a fixture to `techniqueFixtures.js`: a grid that holds just that pattern.
   Two tests then walk it, and the soundness sweep covers the technique too.
7. Write a focused test that names the exact cells and digits the move reports.
