# The animated opening of the logo

The logo appears piece by piece, and each piece lands on its own note. It lasts 5.75 seconds. The picture and the melody come from one score, so they always fit.

To see it, serve the repository (`python -m http.server 8000`) and open `/resources/brand/intro/`.

| File | What it is |
|---|---|
| `score.json` | The source: each beat with its note. Both the picture and the melody read it |
| `melody.py` | Makes `melody.wav` from the score (Python with numpy). It gives the same bytes each time |
| `melody.wav` | The chosen melody, 48 kHz, 16 bit, no compression |
| `intro.js` | Draws any moment of the animation on a canvas. `mirada` is the chosen scene |
| `score.js` | Turns the score into seconds for `intro.js` |
| `parts.js` | The pieces of the logo as paths, with the cross sections that the eye needs |
| `index.html` | A page that plays it |
| `drafts/` | The animations and melodies that were not chosen, as they were. Nobody maintains them |

The chosen melody has no sound when the eye blinks, and no small high note after the logo is complete. To hear them, set `blinkSounds` or `answerSounds` to `true` in `score.json` and run `python melody.py`. The three files `drafts/melodies/trio-*.wav` have one or both of these sounds.

Terra Imperii (`guplem/Terra-Imperii`, folder `art/studio/`) has its own copy of the score, the melody script and the logo.
