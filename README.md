# Guillem Poy — Portfolio

Personal portfolio website hosted on GitHub Pages.

**Live site:** [triunitystudios.com](https://triunitystudios.com)

## Structure

- **Main site** (`index.html`) — Data-driven portfolio. Content is loaded from JSON files (`data/`) and rendered dynamically with vanilla JS.
- **`web-projects/`** — Standalone mini-apps, separate from the main site.
- **`blog/`** — Long-form posts as plain HTML pages, each with its own look. Listed at [triunitystudios.com/blog/](https://triunitystudios.com/blog/), with an Atom feed at `blog/feed.xml`.

## Local Development

No build step. Serve files with any HTTP server.

**Recommended: [Live Server](https://marketplace.visualstudio.com/items?itemName=ritwickdey.LiveServer) for VS Code** — install the extension, then either click "Go Live" in the bottom status bar or right-click `index.html` and select "Open with Live Server". It auto-reloads the browser on file changes.

Alternatively, from the terminal:

```bash
python -m http.server 8000
```

### Generated files (SEO)

`sitemap.xml`, `blog/feed.xml` and the `GENERATED` comment-marked blocks inside `index.html`, `web-projects/index.html`, `blog/index.html` and each web-project page are derived from the `data/` JSON and from the blog posts' own `<head>` tags, so search engines can read the content without running JavaScript. Never edit them by hand. After changing `data/` or a post, regenerate them with [Bun](https://bun.sh):

```bash
bun scripts/generateSitemap.js
bun scripts/generateSeoBlocks.js
bun scripts/generateFeed.js
bun scripts/generateWebProjectMeta.js
```

To make this automatic on every commit, install [lefthook](https://github.com/evilmartians/lefthook) once (`winget install evilmartians.lefthook` on Windows, `brew install lefthook` on macOS) and run `lefthook install` in the repo. If you skip this, CI fails with a message telling you which script to run.

## Web Projects

Self-contained mini-apps in `web-projects/`. Browse them all in the **Playground** at [triunitystudios.com/web-projects/](https://triunitystudios.com/web-projects/), an index page that lists every project automatically from the portfolio data. "Playground" is the visitor-facing name of that page; the folder and the URL keep the `web-projects` name.

Projects that keep something you made can save it to **one private GitHub repository you own**, shared by every project on the site, through the [Cloud storage](https://triunitystudios.com/web-projects/cloud-storage/) page linked at the bottom of the Playground. Without it, each project keeps its data in your browser only.

- **`image-enhancer/`** — Upscale, relight, restore or cut out a photo (transparent background) with any AI image model on OpenRouter, guided by benchmark scores and live prices, or upscale it free with no AI; compare before and after at full size, and download it at full quality or sized for print at 300 DPI; bring your own OpenRouter key
- **`photo-scanner/`** — Turn photos of prints, frames and documents into flat scans: fix perspective and curved edges, reduce glare, and download a whole batch, with no photo leaving your device
- **`terrain-print/`** — Pick any area of the Moon, Mars or Earth and download a 3D-printable terrain model from real NASA, USGS and open elevation data: one tile, pieces that fit your printer bed, or a jigsaw puzzle in a frame, with a sea level you can raise or lower
- **`secret-santa/`** — Secret Santa ("amic invisible") with exclusions, shared as one link: each person picks their name and opens a present that shows only who they give to; in Catalan, Spanish and English
- **`ghana-ludo/`** — Ludo with the Ghanaian house rules: back, side and home kicks. Play alone against bots, or with friends on their own phones: one link seats everybody, and the phones play directly to each other
- **`ai-world-gen/`** — Describe a place and watch an AI build its map one tile at a time: a language model invents the world's vocabulary, a fast decision model (Jev) places every cell from its neighbours; bring your own OpenRouter key
- **`github-work-board/`** — A personal work board on your GitHub issues, with private notes only you can see; the notes are saved in your browser and, through the site's cloud storage, in a private repository you own, so they follow you between devices, and the page runs with no server
- **`mancala/`** — Two mancala games on one board: Kalah, and Ba-awa, the Ghanaian four-seed game with relay sowing and pits won between rounds; six AI opponents ranked by a tournament the project runs itself
- **`whatsapp-sticker-creator/`** — Turn a photo into a WhatsApp sticker: background removal you can paint over, framing, colour, captions and animated frames, all held to WhatsApp's own sticker rules; the animated WebP writer is its own, so nothing is fetched and nothing leaves the device
- **`global-news-map/`** — A world map of the day's news, pinned where it happened, read from Wikipedia's Current Events portal; any past day, with the original sources on every story
- **`akwaaba-monsters/`** — A handheld-style creature-collecting game set in tropical Ghana, from the first village to the first gym; no image or audio files anywhere, every creature and note is generated in the browser
- **`wildfire-watch/`** — A live wildfire map for Europe: satellite hotspots, wind, the official fire danger, burnt areas and towns at risk, plus a demo mode
- **`spanish-random-word/`** — A random everyday Spanish word from Spain; the definition stays hidden until you press the button
- **`unit-converter/`** — Type an amount and a unit in one box (`100 km`, `5'10"`, `1 1/2 cup`, `100 USD`) and see every unit it can be at once, currencies included
- **`sudoku-screenshot-coach/`** — Reads a sudoku out of a screenshot and explains the next best move, in English or Spanish
- **`ChatGPTPong/`** — Canvas-based Pong game
- **`gravity-sandbox/`** — Interactive N-body gravitational simulation
- **`photo-editor/`** — Mobile photo editor with drawing, stickers, filters, and cropping
- **`seasonal-color-classifier/`** — Classify hex colors into seasonal palettes
- **`github-stats-dashboard/`** — GitHub repository analytics dashboard
- **`random-option-picker/`** — Slot-machine style picker with shareable URLs and reproducible seeds
- **`taboo-game/`** — Deterministic multiplayer Taboo game across phones, no server required
- **`liga-under-tkd/`** — Live taekwondo tournament site (standings, combats, athlete profiles) read from a shared Google Sheet, in CA/ES/EN
- **`rps-mind-reader/`** — Rock-paper-scissors against an AI that learns your habits and adapts
- **`street-name-history/`** — Search any street, or tap one on a map, for all its names across languages, its former names, and its etymology (OpenStreetMap + Wikidata + OpenHistoricalMap)
- **`prime-sieve-arcs/`** — The Sieve of Eratosthenes as an animation: every prime hops over its multiples in glowing arcs
- **`whatsapp-no-contact/`** — Open a WhatsApp chat with any phone number without saving it as a contact: searchable country selector, number field, one button

## Blog

Posts live in `blog/<slug>/index.html` as plain HTML: the text is in the file, nothing is rendered by a script, and each post carries its own stylesheet. Every fact, including the numbers behind each chart, is readable text, because the posts are written to be read by search engines and language models as much as by people. The list at [triunitystudios.com/blog/](https://triunitystudios.com/blog/) and the Atom feed are generated from each post's `<head>`.

- **`why-a-blog-now/`** — Why writing for the open web makes sense again now that language models read it, and why these posts are plain HTML. The reference for the usual shape and length of a post
- **`ai-world-gen-thousands-of-tiny-decisions/`** — How the AI World Gen map generator asks a decision model (Jev) one question per tile, compared with two faster methods, and the Galtea evaluation loop that measured every change, with charts and every version's maps. The reference for charts and data
- **`tu-primer-agente/`** and **`your-first-agent/`** — A step-by-step tutorial, in Spanish and in English, for moving from a chat to your own AI agent: a folder on your computer with instructions, memory and recipes. It has an app picker, a folder check, and downloadable example folders

## Deployment

GitHub Pages with custom domain. A GitHub Actions workflow (`deploy.yml`) publishes the site after every merge to `main`.

Pull requests are tested automatically: a GitHub Actions workflow runs the full test suite (`bun test .` -- the web-project tests, the portfolio data validation, the blog tests and the `scripts/` tests) on every pull request, and a pull request cannot be merged while a test fails.
