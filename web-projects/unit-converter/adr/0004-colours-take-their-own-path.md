# ADR 0004: Colours take their own path beside the units

## Context

Readers asked to convert colours too: `#ff8800` to `rgba`, `hsl` to hex, and so on. The page converts everything else through `units.js` and `convert.js`. That engine holds one number per value and one factor per unit, relative to a base unit.

A colour does not fit that model. It has three channels and an alpha. Each notation is a different shape: hex is one string, `rgb()` and `hsl()` are functions, CMYK has four channels. No factor turns one into another.

## Decision

Colours live in their own pure module, `color.js`, and never in `units.js` or `CATEGORIES`.

- `color.js` holds every colour as sRGB (`r`, `g`, `b` from 0 to 255, `a` from 0 to 1). Each notation only knows how to read into sRGB and write out of it.
- `app.js` asks `parseColorQuery` before the unit path. When it answers, the page shows a swatch and one row per notation: HEX, RGB, HSL, HSV, HWB, CMYK, OKLCH, and the CSS name when one matches exactly. The unit path does not run for that line.
- A target works as it does for units: `#ff8800 to hsl` puts HSL in the card at the top.
- Three rules keep a colour line from taking a unit line:
  - Bare hex (with no `#` or `0x`) needs six or eight digits and at least one letter. `123456` stays a number, and `fab` stays a half-typed word.
  - A CSS colour name counts only when it is the whole line. It wins over a fuzzy unit guess, so `pink` is a colour and not a pint.
  - `color.test.js` fails when a CSS colour name is the exact name of a unit. Then a unit written in full always wins.
- The "Colour" chip sits with the category chips, but `app.js` adds it, so `units.js` stays a list of units only.

## Consequences

- Adding a notation touches one file and its test. The unit engine does not change.
- ADR 0001 still holds: there is no picker. The typed text alone says that the line is a colour.
- CMYK is a simple estimate with no colour profile. Its row says so, because print shops use profiles and get different numbers.
- HSV and CMYK cannot hold transparency, so they describe the colour as if it were opaque. Every other notation keeps the alpha.
- Recent lines and shared links work for colours as they do for units. The `to` parameter in the link holds unit ids only, so a colour target lives in the typed line (`q`).
