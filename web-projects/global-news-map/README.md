# Global News Map

A world map of the day's news. Every story is pinned where it happened.

The news comes from Wikipedia's [Current events portal](https://en.wikipedia.org/wiki/Portal:Current_events),
which volunteers write one page per day. Each story keeps the sources it was
reported by, so you can read the original article.

## Features

- **A pin per story**, placed on the most specific place the story names. A story
  about a town is pinned on the town, not on the country around it.
- **Choose a pin and every story at that place is marked in the list.** On a wide
  screen the page scrolls to the story's card, and hovering a card marks its pin.
  Pins that sit close together share one numbered marker, so a marker can cover
  more than one place: the page says when it does, and choosing the marker again
  moves to the next place on it.
- **A wide screen is a masonry.** The map stands top left, two columns wide, and
  every story is an open card in the columns around it and under it, each with
  its sources. The page scrolls; nothing else does.
- **On a phone every story folds to a summary**, and a chevron opens the rest of
  it with the sources that reported it. A tap on the story opens it as well, so
  one tap both puts the story on the map and shows the whole of it.
- **A folded story says what kind of story it is.** Every row carries the
  portal's own category as a small icon and a short name, next to the place. The
  name grows to the full category when you open the row.
- **Made for a phone.** The day and the map hold the top of the screen and never
  move. Only the list of stories scrolls under them, and the story at the top of
  that list is the one the map marks, so scrolling the list walks the map. Choose
  a pin and the list scrolls to its story.
- **Filter by category.** One row of buttons shows how many stories each category
  has, and filters the map and the list together. The filter is in the link.
- **Point at a pin** with a mouse to see its places and its headline.
- **Zoom in and the map follows what you read.** Once you have zoomed in, the map
  slides to keep the story you are reading in the middle of it. Zoomed all the
  way out it holds still, because every pin is already on screen. Your own
  dragging, pinching and zooming always wins.
- **Collapse the map** with the button on its top left corner and it shrinks to a
  bar, which gives most of the screen to the stories. The map stays there, small,
  showing the same ground: the whole world when you are zoomed out, the
  neighbourhood of the story you are reading when you are zoomed in. It keeps
  following the list, a tap on it makes it big again, and the bar still tells you
  when a day is loading, is empty, or could not be reached.
- **Places are named with their country**, so "Caen" reads as "Caen, France".
- **Any day**, back through the portal's whole history. Step a day at a time or
  type a date.
- **The sources**, linked, on every story. The page never becomes the source.
- **Stories with no place** are still listed, under their own heading, rather than
  being dropped.
- **Pan, zoom and pinch.** On a wide screen, hold Ctrl (or Command) and scroll to
  zoom; a bare wheel scrolls the page. The map is drawn from coastline data the
  page carries itself. There is no tile server, so nothing is requested while you move around.
- **English and Spanish**, chosen by your browser. The page shows no language
  picker; add `?lang=es` or `?lang=en` to the address to override it.
- **A shareable link.** Choose a day or open a story, and the address bar names
  it, together with the filter and the language.
- **A bookmark that stays fresh.** The plain address always opens on the latest
  complete day. Press "Latest" to get back to it.
- **No key, no account, no tracking.** The page talks only to Wikipedia and
  Wikidata, and to nothing else at all once the day has loaded.

## How it places a story

Wikipedia gives coordinates to articles about places and gives none to articles
about ideas. So the articles a story links are its candidate locations, and
asking for their coordinates filters the places from the rest by itself. No text
is interpreted.

When a story names a town, its province and its country all at once, the most
specific one gets the pin. Wikipedia stores a `dim` with each coordinate, the
size of the thing in metres, and the smallest one wins.

The country shown next to a place comes from Wikidata. A place that spans several
countries, such as the Strait of Hormuz, is shown without one, and a country is
never labelled with itself.

## The categories

The portal groups each day's stories under headings such as "Law and crime". Ten
of them do nearly all the work: counted over 710 real portal days from 2014 to
2026, they head more than 99% of every story. The page carries an icon and a
short name for each, in both languages.

Nothing on Wikipedia enforces those ten, though. Editors sometimes write a
retired name or a typo, so a heading the page does not recognise is shown exactly
as the editor wrote it, with no icon.

## How to Run

Open `index.html` in a browser, or serve it with any HTTP server:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000/web-projects/global-news-map/`.

## Tests

```bash
bun test
```

## Credits

- News text: Wikipedia's Current Events portal, used under
  [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- Country of each place: [Wikidata](https://www.wikidata.org/) (CC0). Country
  names come from the browser's own `Intl.DisplayNames`, so they follow the
  page's language.
- Coastlines: [Natural Earth](https://www.naturalearthdata.com/) 1:110m land
  polygons, public domain.
