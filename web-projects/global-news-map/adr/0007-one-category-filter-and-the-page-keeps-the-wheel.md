# ADR 0007: One category filter for the map and the list, and the page keeps the wheel

## Context

A day holds 10 to 20 stories from up to ten categories. The page showed the
category of each story, but a reader who wanted only the sports had to scan
every row.

Two controls also worked against the reader:

- On a wide screen the map is most of the first screen, and it took every turn of
  the mouse wheel to zoom. A reader who scrolled down to the stories got stuck on
  the map.
- The date box wrote its date in the browser's format. A Spanish page showed
  12/22/2026.

## Decision

**One row of buttons filters the map and the list together.** `filters.js` counts
the categories of the day, and `app.js` builds "All" and one button for each.

- The reader chooses one category at a time. A second press on it shows the whole
  day again.
- The filter is in the link as `?category=sports` (root ADR 0006).
- The filter stays on when the reader steps to another day. If that day has no
  such story, the filter goes off. An empty page with a filter that the reader
  forgot looks like a broken day.
- If the link opens a story that the filter hides, the story wins.
- A story under a heading that the page does not recognise (ADR 0005) gets no
  button. "All" shows it.
- Nothing animates when the reader filters (root ADR 0018).
- On a phone the row is the first thing in the scrolling list, not a part of the
  fixed top. It scrolls away, so it takes no height from the reader (ADR 0004).

**On a wide screen a bare wheel scrolls the page.** The map zooms with Ctrl or
Command held, with a trackpad pinch, with a double click, and with its buttons. A
short line says so, at most twice per visit. On a narrow screen the page does not
scroll, so there the wheel still zooms the map.

**The page writes the day in words, and the browser's date box lies over the
words, transparent.** A press opens the browser's calendar. A keyboard gets the
visible box back, because the reader types into its parts.

## Consequences

- `state.pins` and `state.unplaced` hold what is on screen. `state.whole` holds
  the full day, and only the filter code reads it.
- Colour does not carry the category. Ten colours are too many to tell apart, and
  orange already means "a story" and "this story". An icon carries it.
- Rejected: several categories at once. A day is short, and a second press to
  remove the first category costs more than it gives.
- Rejected: a calendar of our own. The browser's one is accessible, and on a phone
  it is the one the reader knows.
