# ADR 0002: Read the digits with a small network trained here, not with an OCR library

## Context

The tool must read the digits of a sudoku. The normal answer is "use an OCR
library" (OCR is optical character recognition, software that turns a picture of
text into text). The options:

- **An OCR library, such as Tesseract compiled to WebAssembly.** It downloads
  several megabytes and starts slowly. It is built for words, so it does badly on
  one digit with nothing around it.
- **Comparison with reference pictures.** The reader squeezes each digit into a
  small picture and takes the nearest of a set of drawn ones. The first version
  did this. It read screenshots well, because a screen draws every digit sharp.
- **A small neural network.** It needs a set of examples and scripts to train it,
  and its numbers cannot be read by a person.

Then the owner asked for photos of sudokus on paper. The comparison was measured
on 163 real photos of newspapers, taken with phones. A blurred 5 sat nearer to
the picture of a 6 than to that of a 5, and a 6 nearer to an 8. No threshold
fixes that. The two pictures really are close, and the reader had no way to know
which small difference matters.

## Decision

**Name each digit with a small network that this project trains and runs itself.**

- `vision/digitNet.js` runs the network in about a hundred lines of plain
  JavaScript. `vision/digitWeights.js` holds its 38,000 numbers in 51 KB. The page
  loads no library and still sends nothing anywhere.
- It answers with a chance for each digit, and for **"not a digit"**. So a stain or
  a crease stays out of the grid, and the repair step knows what else a cell could
  be (ADR 0003).
- `tools/train-digits/` holds everything needed to train it again. The examples are
  drawn from free typefaces and from handwritten digits, then blurred, turned,
  shaded and given noise. Every example goes through the same `readCell` that the
  page uses, so the network trains on what it will see.
- **The real photos are not used for training.** They only measure the result.

## Consequences

**Positive:**

- It reads print and handwriting, sharp or blurred, with one method.
- The reading is the same on every device. It no longer depends on installed fonts.
- "Not a digit" also tells which way up a photo is: digits on their side are not
  digits (ADR 0009).

**Negative:**

- Nobody can read the numbers. A wrong reading is explained by looking at the
  picture of the cell, not at the network. The tests and the photos are the check.
- A change to how a cell is cut needs a new training run.
- Handwriting is read less well than print. A 7 with a bar and a 1 with a long
  flag are the usual mistakes. The repair step and the player catch the rest.
