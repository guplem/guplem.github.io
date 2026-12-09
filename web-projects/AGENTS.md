# web-projects/AGENTS.md

> **SCOPE:** These rules apply when working on files under `web-projects/`. Each project inside is self-contained and independent from the main portfolio site -- except the `index.html` directory index (see "The Index Page" below), the shared `cloud-storage/` module (see "Storage" below), and the shared `online-sync/` module (see "Online play" below).

## Overview

Collection of small, standalone web projects -- games, tools, experiments, demos. Often AI-generated. Each is fully self-contained and independent from the main portfolio site, except the directory index (`index.html`) and the shared `cloud-storage/` and `online-sync/` modules, all described below.

## Conventions

- **One folder per project** -- all assets live inside the project folder
- **Self-contained** -- own HTML, CSS, JS. No shared dependencies with the main site or other projects. The only imports allowed from outside a project's folder are `../cloud-storage/` (root ADR 0016) and `../online-sync/` (root ADR 0017)
- **No build tools, no frameworks** -- vanilla HTML/CSS/JS preferred
- **Tab icon** -- every HTML page declares a `<link rel="icon">` (an inline SVG `data:` URI is fine), because the site has no `/favicon.ico`. `scripts/webProjectIcons.test.js` enforces this
- **Works standalone** -- each project should work by opening its HTML file directly or via any HTTP server
- **Head block for search and link previews** -- every page linked from a `data/projects/*.json` carries an empty `<!-- BEGIN GENERATED:WEB-PROJECT-META -->` / `<!-- END GENERATED:WEB-PROJECT-META -->` pair after its `<link rel="canonical">`. `bun scripts/generateWebProjectMeta.js` fills it with JSON-LD and Open Graph from the project's JSON, and its drift test fails on a page without the pair (root ADR 0010)
- **About line (recommended, not required)** -- add one or two plain sentences that say what the tool does when the page's HTML holds little text before its script runs, so a search engine can read what the page is for. Write it in the HTML, never only from JS; a page that translates it keeps the English text in the HTML and a test that ties it to the catalogue. Skip it where it adds nothing or does not fit the layout. `global-news-map` is the reference: a `<p class="about">` at the top of its footer

## The Index Page (`index.html`)

`web-projects/index.html` is the landing page for `https://triunitystudios.com/web-projects/`. Visitors see it as the **Playground**: that is the name in its `<h1>` and `<title>`, and the name the main page links to (the first `.works-doorway` link at the end of the works section in the root `index.html`). The folder, the URL and every path keep the `web-projects` name. Keep the two labels the same when you rename one. It is one of the **three deliberate exceptions** to the self-contained rule above: it is a portfolio-level directory index, so it reads the portfolio data (`../data/projects/*.json`) and reuses the site's global tokens (`../css/global/variables.css`, `../css/global/base.css`). See ADR 0008.

- **Never hardcode the project list.** It is derived live: a project is listed when it has a link that is **not** `type: "github"` whose URL (after stripping the `triunitystudios.com` origin) starts with `web-projects/`. Adding such a project to the portfolio data makes it appear here automatically.
- The grid also carries a **generated static fallback block** between `GENERATED:WEB-PROJECTS` markers so crawlers see the list without JS (root ADR 0010). Never hand-edit it; regenerate with `bun scripts/generateSeoBlocks.js`. The static cards mirror the `app.js` card markup exactly; at load `app.js` **adopts** them when their text matches the live-derived cards (wiring search to them, no entrance-animation replay) and only swaps them when they drift.
- **Mirror sync rule (nothing enforces this automatically):** `createProjectCard()` in `app.js` and `buildWebProjectsIndexHtml()` in `scripts/generateSeoBlocks.js` must produce the same cards. A TEXT mismatch triggers the swap (flicker returns, a `console.warn` fires). A MARKUP-only mismatch is silent and worse: the old static markup gets adopted and the `app.js` change never appears on load. Change both together and regenerate.
- The fragile matching/selection logic is pure and Bun-tested in `discovery.js` / `discovery.test.js`; `app.js` only fetches and renders. Keep new logic in `discovery.js` with tests.
- **The search box pins itself to the top of the screen** on the first typed character (`shouldPinSearchToTop()` in `discovery.js`), so the visitor sees only the box and the filtered cards. Two parts hold it up, and each one looks removable on its own:
  - `body.searching main { min-height: 100vh }` in `style.css`. A filter can leave one card, and a short page cannot scroll far enough to put the box at the top. This rule buys that height. Delete it and the pin fails silently, but only for narrow queries.
  - `app.js` filters the cards and sets the `searching` class **before** it scrolls. The browser scrolls against the height the page has at that moment.

  The scroll passes `behavior: "smooth"` and must keep its own `prefers-reduced-motion` check: an explicit `behavior` in JavaScript wins over the `scroll-behavior` that `css/global/base.css` sets.
- **The card entrance plays once.** Its stagger comes from `entranceDelayMs()` in `discovery.js`, which `app.js` and the static fallback both read. The first keystroke adds `entrance-done` to the grid, so a card that a search hides and shows again does not replay it (root ADR 0018).
- **On a phone, a search also shortens every card** to the title and one line of the description, with no image, so the visitor scans the whole result list at once. This is pure CSS in `style.css`: `body.searching` inside a `@media (max-width: 767px)` block, which is the site's phone breakpoint. Both conditions carry meaning. A phone with an empty box keeps the full cards, and a big screen keeps them during a search too. `body.searching` now drives two features, the pin and the short card, so treat that class as a contract and not as a local detail.
- Do **not** make individual projects depend on the index, and do not import the index's files into a project.

## The "deployed at" footer (recommended for new projects)

Every new web-project should end with a footer line saying when it was deployed
and which pull request deployed it, linked. The number is **written into the
page** before the pull request merges, not fetched at load. Root ADR 0013 holds
the reasoning, including the three ways the fetched version got it wrong.

To add it to a project:

1. Copy `deployStamp.js` and `deployStamp.test.js` from `sudoku-screenshot-coach`.
   It is pure: it reads two meta tags and writes the sentence. It fetches nothing
   and stores nothing.
2. Put a `<p id="deploy-line" class="deploy-line"></p>` in the footer, and this
   block in the `<head>`, placeholder values and all:

   ```html
   <!-- BEGIN GENERATED:DEPLOY -->
   <meta name="deploy-pull-request" content="0" />
   <meta name="deploy-date" content="1970-01-01T00:00:00.000Z" />
   <!-- END GENERATED:DEPLOY -->
   ```

3. Call `renderDeployLine(element, readStamp(document), lang, t, escape, path)` at
   start-up, and again when the language changes.

`scripts/generateDeployStamp.js` finds the block in every page under
`web-projects/` automatically, so there is nothing to register.

Rules that matter:

- **The stamp lives in the same file as the page it describes.** Never move it to
  a `deploy.json` or any other separate file. A separate file is cached by the
  browser independently of the HTML, so the page would show a number belonging to
  a version the reader is not running. That exact bug is why this design exists.
- **Never let the line go blank.** A player reported the footer as missing when it
  was merely empty, because a blank line and an absent feature look the same. A
  page with no stamp still names the branch and links the folder's history.
- **Stamp the pull request in a second commit, after you open it.** The number
  does not exist before the pull request does. The required `test` check runs
  `generateDeployStamp.js --check`, so the first run on an unstamped branch fails
  on purpose and nothing merges unstamped.
- **"No checks reported" on a pull request usually means a stamp conflict, not
  a broken GitHub.** Every pull request stamps all pages with its own number, so
  a pull request that merges before yours puts its number where yours goes, and
  your branch conflicts. A conflicting pull request has no merge commit for
  GitHub to build, so **no workflow starts at all**, and the pull request shows
  no failing check to explain it. Read `gh pr view <N> --json mergeStateStatus`:
  `DIRTY` confirms it. The fix is one merge: merge `origin/main`, resolve
  only the two stamp lines in each `index.html`, run the stamp script again
  with your own number, and push. Never take your whole side of a page: a page
  that `main` also changed loses that change, and nothing but a test of that
  page notices. When your branch changed only the stamp in a page, take
  `main`'s whole page (`git checkout origin/main -- <page>`) and stamp it.
  Do not push empty commits to "wake up" the checks, and do not reopen the
  pull request. Neither starts a run, because the cause is the conflict.
- **Do not promise more than is true.** The page now makes no network calls at
  all, so a "nothing leaves your device" claim can be absolute. Keep it accurate
  if that ever changes.

**When a third project adopts this, promote it** to a shared module under
`web-projects/` and record the exception to the self-contained rule in an ADR,
the way the directory index and `cloud-storage/` did. Two copies is cheaper than
a new exception; four copies is not.

## Report a problem (recommended, not required)

Most web-projects carry one plain link that opens the repository's issue form,
`.github/ISSUE_TEMPLATE/web-project.yml`, with the project already named. A
visitor then only says what happened. Place it where it fits the project: the
bottom of a settings screen, the footer, or an about or help panel. Leave it
out where it would spoil the piece, or where nobody would report anything
(ChatGPTPong is kept exactly as ChatGPT wrote it). It needs no script:

```html
<a target="_blank" rel="noopener noreferrer"
  href="https://github.com/guplem/guplem.github.io/issues/new?template=web-project.yml&amp;project=<PROJECT_SLUG>&amp;title=%5B<PROJECT_SLUG>%5D%20">Report a problem</a>
```

- **`<PROJECT_SLUG>` is the folder name**, in both places. `scripts/webProjectReportLink.test.js` fails on a link that names another folder, which is what a link copied from another project does.
- **The `project` field id in the form is permanent.** Every link fills it in by that id, so a rename empties the field in every link at once.
- **Say that a report needs a GitHub account and is public**, beside the link. A visitor must not write private details into it by surprise.
- **The form exists only on `main`.** GitHub reads issue templates from the default branch, so a link tested from a branch opens the plain issue page.

## Storage (`cloud-storage/`)

A project's data falls into one of three tiers, chosen when the project is created. The `/add-web-project` skill asks which, and scaffolds the tier's files (root ADR 0016):

| Tier | When | What to use |
|---|---|---|
| **None** | Toys, demos, anything whose state fits the URL | URL state (root ADR 0006) |
| **This device** (the default) | Preferences, small caches, secrets, binaries, and any data a person would not mind losing | `cloud-storage/localStore.js`, key `<slug>.<name>` |
| **Cloud** | Data whose loss hurts (hours of game progress, notes written over weeks), or a project whose point is to follow the person across devices or to keep a history | `cloud-storage/envelope.js` and the store, see `cloud-storage/AGENTS.md` |

**Cloud is the exception, not the rule.** Setting it up costs the person a GitHub token and a repository, once, and on a phone that is real work. A small experiment does not earn it: recents, a record against the computer, generation settings and a round history all stay on this device. The work board earned it for notes written over weeks; akwaaba-monsters earned it for hours of progress. **Ask the user of the session** which tier a new project gets, unless the answer is plain from the description. Two things never sync whatever the tier: secrets and multi-MB binaries.

`web-projects/cloud-storage/` is the shared module and the second exception to the self-contained rule. Its `AGENTS.md` holds the module map and the adoption checklist; its `PLAN.md` holds the phased plan and which phase has landed. A page that imports it holds a token, so it loads no third-party code.

## Online play (`online-sync/`)

`web-projects/online-sync/` is the shared module for real-time play between devices, with no server, and the third exception to the self-contained rule (root ADR 0017). Browsers connect over WebRTC; a person carries the pairing codes as a link or a QR code; one host page holds the only true state and runs the game's reducer. Its `AGENTS.md` holds the module map, the rules and the adoption checklist. `ghana-ludo/` is the reference adopter.

## Architecture Decision Records (ADRs)

A decision specific to one web-project lives in that project's own `adr/` folder (`web-projects/<project>/adr/`), **numbered per project from `0001`** -- not in the root `adr/`. Cross-cutting web-project patterns (e.g. URL-as-state, localStorage) and main-site decisions stay in root `adr/`.

Reference convention so per-project numbers stay unambiguous: inside a project, `ADR 000N` means that project's own ADR; a root ADR is written `root ADR 00NN`; links always use the full path (which includes the project). The root `AGENTS.md` keeps a master index of every ADR (root and per-project).

## Test-Driven Development (mandatory)

All new web-projects use TDD with [Bun's built-in test runner](https://bun.sh/docs/cli/test) (`bun test`). No config or `package.json` required.

**Workflow:** When a feature is requested, write failing tests first (RED), then write the minimum code to pass (GREEN), then refactor if needed. Repeat for each feature.

**Tests are documentation.** Every non-visual feature must have corresponding tests. This ensures AI agents always have a complete picture of the project's expected behavior and constraints, not just the implementation.

**Structure:**
- Place test files next to source files: `script.test.js` alongside `script.js`
- Run tests with `bun test` from the project folder
- Tests must pass before a feature is considered complete

**Scope:** Test logic, calculations, data transformations, state management, and any non-visual behavior. Visual/DOM rendering does not need test coverage.


## Adding a New Web Project

**Use the `/add-web-project` command.** It automates the full scaffolding checklist. This command must be used whenever creating a new web-project.

**Every web-project in the portfolio has a listing image**, added in the same pull request as its data file. Prefer a crafted image (a headline over a cropped screenshot) to a full-page screenshot, because the card is too small for the page's own text. Keep its HTML source in `resources/images/projects/sources/`. Capture every file with `bun scripts/captureProjectImage.js`, because a browser pane screenshot never reaches the disk. Step 6c of the `add-web-project` skill holds the procedure.

## Existing Projects

- **image-enhancer** -- Enhance a photo with any OpenRouter image model: upscale, fix lighting, remove the background, restore, clean a low-light shot, or a custom instruction, with rules that keep the photo the same photo. Background removal asks a model that returns real transparency to keep the main subject; when its cut-out lines up with the photo, the page keeps the photo's own pixels and takes only the outline. Uses the Images API (`/api/v1/images`) and reads each model's resolutions and aspect ratios from its catalogue; a before/after slider and a full-screen 1:1 viewer; a one-click full-quality download of the model's own bytes, and a print download resized in the browser to a paper size at a DPI, with the DPI written into the PNG or JPEG. A model guide ranks the models for the task by a dated blind-vote editing benchmark (Artificial Analysis) and by the price of one run, read live from OpenRouter, for the reader's priority (best result, best value, lowest cost); upscaling suggests only 4K models, and a sortable table compares them all. A classic Lanczos upscale runs free in a worker, with no key. Bring-your-own key, kept in this browser and sent to one host; `invariants.test.js` pins that (TDD-covered pure modules, see image-enhancer ADR 0001-0003 and root ADR 0007 and 0013)
- **secret-santa** -- "Amic invisible": a Secret Santa draw shared as one link, in Catalan, Spanish and English (picked from the system language). A shared link opens a large, plain name list for anyone; the organiser's editor and share screen (copy the link, or a ready message in any of the three languages, then the phone's share menu) hide behind a small link at the bottom. An optional note of up to 100 characters shows after the reveal. This device remembers who opened each draw, behind a small "let me change who I am" link. The organiser lists the people and taps who each one may not give to; the link carries the names, the exclusions and a fresh seed per draw, never the result, and every phone works out the same result from the event and the seed. A person picks their name, confirms through a warning that names them twice, and opens an animated present. Shuffles first so every valid draw is equally likely, with an exact search as the fallback for tight exclusions (TDD-covered pure modules, see secret-santa ADR 0001 and root ADR 0006, 0007 and 0013)
- **terrain-print** -- Pick any area of the Moon, Mars or Earth on a Leaflet map and download closed meshes for a slicer: one tile, pieces that each fit the printer bed, or a jigsaw puzzle with seeded locking knobs, with an optional frame tray, as 3MF (one coloured object per part) or STL. Heights come from sources a browser can read directly (Esri LERC tile caches, USGS GeoTIFF files read row by row with range requests, AWS Terrain Tiles), at the coarsest level that still matches one model step; a tiled copy is calibrated against the NASA file first, because one stores the Moon doubled. Every model point is placed by an azimuthal projection around the selection centre, so poles print true; the sea floods to any level on Earth and Mars, and the colour plan gives the filament swap layers. The build runs in a worker; three.js draws the preview (TDD-covered pure modules, see terrain-print ADR 0001-0004 and root ADR 0006, 0007 and 0013)
- **spanish-random-word** -- "Palabra al azar": a random everyday Spanish word from Spain, with its definition hidden behind a show/hide button. The word list (`words.js`, about 6,300 words, 53 KB) is built offline by `tools/buildWordList.js` from an OpenSubtitles frequency list and the Spanish Wiktionary dump; the definition of the one word on screen comes from the Wiktionary API at run time. One pure module, `wikitext.js`, decides both which words go in the list and which senses the page shows, so the two never disagree; it drops senses labelled old, cultured or rare and senses used only outside Spain. The word lives in the link (`?palabra=casa`) (TDD-covered pure modules, see spanish-random-word ADR 0001 and root ADR 0006 and 0013)
- **ghana-ludo** -- Ludo with the Ghanaian house rules (back kick, side kick with its step back, home kick and the walk back out), each switchable by the host. Alone against greedy bots, with a second person on the host's phone, or online with friends through the shared `online-sync/` module: the phones pair with a QR code or a link and talk directly over WebRTC, the host applies every move, and a lost player sits back down with a new invite. The rules replicate `just-lads.com/ludo`, read as a spec and rewritten test-first, with seeded random full games checking the board invariants; `#demo` deals a fixed round in progress (TDD-covered pure modules, see ghana-ludo ADR 0001-0002 and root ADR 0013, 0016 and 0017)
- **wildfire-watch** -- A wildfire map for Europe, built to judge risk, in two modes. Live mode (the default): NASA FIRMS hotspots from four satellites joined into fires and cross-checked between satellites, Open-Meteo wind and forecast, the EFFIS Fire Weather Index and burnt areas, EEA Natura 2000 sites and GeoNames towns, all keyless. A scheduled Action (`.github/workflows/wildfire-feed.yml`) copies the FIRMS files to the `wildfire-feed` branch, because they send no CORS header. Demo mode (`?mode=demo`) shows the original Deepfire/MTG/WeatherNext/ELMFIRE design on invented data. Impact alerts, a timeline of real past pixels and a rough wind-shaped future, and a hotspot caveat on every fire; Leaflet with OpenStreetMap tiles (TDD-covered pure modules, see wildfire-watch ADR 0001-0003 and root ADR 0006, 0007 and 0013)
- **ai-world-gen** -- A map generator with two kinds of AI, started at the AI Hackathon Barcelona 2026. A text model writes a world's vocabulary once (types with placement rules, flags, a visual tag, their own `instanceFields`, and the world's `structures`); code draws each structure as a rectangle with a door (`blueprint.js`) before any cell is decided, and a decision model (TypeSafe's Jev, through OpenRouter's `alpha/decisions` endpoint) then places the rest one cell at a time from its neighbours and its part of that plan, live on a canvas drawn in one of four art styles (Urizen 1-bit sprites, emoji, roguelike letters, flat blocks) that all read the same visual tag. Every preset ships its vocabulary, so a preset world makes no creative call, and the vocabulary is an editable box on the setup screen. Five generation orders behind one `nextCoordinate(placed)` interface, a flood fill that reports sealed-off regions, an inspector with each cell's probabilities, a JSON save, and a PNG of the whole map in the style on screen. Every iteration is measured against seven written specifications in Galtea, not eyeballed. Bring-your-own OpenRouter key, kept in this browser and sent to one host; `invariants.test.js` pins that, and `README.md` holds the phase roadmap and the open questions (TDD-covered pure modules, see ai-world-gen ADR 0001-0005 and root ADR 0006, 0007, 0012 and 0013)
- **github-work-board** -- A personal work board on top of GitHub issues, with private notes that follow the reader between devices. The page has no server: a fine-grained token the reader pastes goes to `api.github.com` from the browser, and their private half lives as one JSON file in the shared cloud storage (`cloud-storage/`, root ADR 0016), mirrored in this browser and saved to a private repository they own. Two devices editing at once merge record by record rather than file by file, so nothing written is overwritten, and a failed call names the permission to add instead of repeating GitHub's own wording. **Held to a higher bar than the rest of the playground**: it handles a real credential, so `invariants.test.js` guards the decisions that are cheap to undo and expensive to notice, and `.claude/skills/change-the-board/SKILL.md` is the procedure for any change in that folder (TDD-covered pure modules, see github-work-board ADR 0001-0054 and root ADR 0002, 0007, 0012, 0013 and 0016)
- **mancala** -- Two mancala games on one board: Kalah, and Ba-awa, the Ghanaian four-seed game where one move relays round the board many times, a pit holding exactly four is taken by whoever owns it, and four captured seeds buy one pit for the next round until a player holds ten. One engine per rule set behind one four-call interface, so the six AI opponents and the animated board work on both without knowing which is on the table; the opponents are ordered by a round-robin tournament (`bun benchmark.js`) rather than by opinion, and the three numbers the tradition leaves to the players were chosen from measured self-play. Hold a pit and the engine, not the screen, answers where its last seed would land; every flying seed starts and ends on a place its pit draws, so nothing jumps as it arrives (TDD-covered pure modules, see mancala ADR 0001-0006 and root ADR 0006, 0007 and 0013)
- **whatsapp-sticker-creator** -- Turns a photo into a WhatsApp sticker: background removal you can paint over, framing, colour, captions in seven styles, and up to 60 animated frames each edited on its own. Carries its own animated-WebP writer, because a browser can encode one still picture and no browser can encode an animation, so frames are packed into the container rather than compressed; its own ZIP writer exports the pack in both layouts something else can install, since WhatsApp reads packs only from an installed app. Every limit comes from the validator WhatsApp ships rather than its written guide, which differs on four rules (TDD-covered pure modules, see whatsapp-sticker-creator ADR 0001-0005 and root ADR 0002, 0007, 0012 and 0013)
- **global-news-map** -- A world map of one day's news, read from Wikipedia's Current Events portal and pinned where each story happened. Places a story by asking the API for coordinates on every article it links, then taking the smallest (Wikipedia geotags places but not ideas, so the lookup is also the filter); draws the world on a canvas from Natural Earth coastlines it carries, so nothing but the news is ever fetched. On a wide screen the map stands top left and every story is an open card placed in the shortest column around it; on a phone the day and the map hold the top of the screen and only the list scrolls, and the story at the top of that list is the one the map marks; a map the reader has zoomed into slides to that story, and one button collapses the map to a bar that still carries a small live one. Every folded row also carries the portal's category as an icon and a short name, read onto a fixed set of ten with the editor's own words as the fallback (TDD-covered pure modules, see global-news-map ADR 0001-0006 and root ADR 0006, 0012 and 0013)
- **akwaaba-monsters** -- A creature-collecting role playing game in the shape of a Game Boy Advance title, set in tropical Ghana: 21 creatures, 10 maps, 14 trainers, a full turn-based battle system and a save that exports to a file and follows the player through the shared cloud storage (root ADR 0016). Ships no image, font or audio files: every picture is rasterised from a shape list and every note is played by the browser at load. Built to grow one area at a time, and the tests check the world (that every map joins up, that every trainer can be reached) as well as the code (TDD-covered, see akwaaba-monsters ADR 0001-0010 and root ADR 0007)
- **unit-converter** -- Type an amount and a unit in one box and every unit it can be appears at once, with no category picker and no dropdowns. Reads compound amounts (`5'10"`, `1h30m`), fractions, European and English decimal marks and currency signs; covers 17 kinds of measurement and 59 currencies with live rates over a bundled offline snapshot, plus colours (hex, rgb, hsl, hsv, hwb, cmyk, oklch and CSS names) on a side path of their own; answers are ordered by how common the unit is plus how readable that particular number is (TDD-covered pure modules, see unit-converter ADR 0001-0004 and root ADR 0006, 0007 and 0013)
- **sudoku-screenshot-coach** -- Reads a sudoku out of a screenshot that holds other things too, then explains the next best move with the technique a human player would use, in English or Spanish. Own computer-vision pipeline (no OCR library) that ignores pencil marks and repairs misreadings with the rules of sudoku; 23 solving techniques with generated justifications, including chains and the two that argue from the puzzle having a single answer; carries the "deployed at" footer described above (TDD-covered, see sudoku-screenshot-coach ADR 0001-0007 and root ADR 0013)
- **whatsapp-no-contact** -- Opens a WhatsApp chat with any phone number, with no saved contact, by building an `api.whatsapp.com/send` link. Holds a searchable 227-country dial-code list, the trunk-zero and E.164 rules, URL state and a localStorage recents list, all in TDD-covered pure modules (see root ADR 0006 and 0007)
- **prime-sieve-arcs** -- The Sieve of Eratosthenes as a canvas animation: each prime hops over its multiples in glowing half-circle arcs, and the numbers no hop lands on are the primes. The art style was measured out of a committed reference frame, which is the spec (TDD-covered pure logic, see prime-sieve-arcs ADR 0001 and 0002)
- **street-name-history** -- Search any street, or tap one on a Leaflet map, to see all its names across languages, its former names, and its etymology; federates OpenStreetMap (Nominatim search, reverse and lookup), Wikidata, and OpenHistoricalMap client-side (TDD-covered pure modules, see street-name-history ADR 0001 and 0002)
- **ChatGPTPong** -- Classic Pong game generated entirely by ChatGPT (GPT-3.5) in Dec 2022
- **gravity-sandbox** -- Interactive N-body gravitational simulation with slingshot spawning, merging, trails, and presets
- **photo-editor** -- Mobile photo editor with drawing, stickers, filters, and cropping
- **seasonal-color-classifier** -- Color analysis tool that classifies colors into seasonal palettes
- **github-stats-dashboard** -- GitHub repository analytics dashboard with issues, PRs, commits, contributors, and language breakdowns
- **random-option-picker** -- Slot-machine style random picker with shareable URLs and reproducible seeds (TDD-covered, mulberry32 PRNG)
- **taboo-game** -- Deterministic multiplayer Taboo game with no server; every client derives the same state from shared seed + turn (TDD-covered, see taboo-game ADR 0001)
- **liga-under-tkd** -- Live taekwondo tournament site; reads a shared Google Sheet via the gviz endpoint and computes standings/combats/profiles in CA/ES/EN (TDD-covered pure modules, see liga-under-tkd ADR 0001)
- **rps-mind-reader** -- Rock-paper-scissors against an adaptive AI that learns your patterns (a Bayesian mixture of variable-order context models weighted by predictive log-likelihood, each voting for the expected-value-optimal counter; algorithm chosen and guarded by `benchmark.js`, a dev-only opponent-battery harness); state persists in localStorage, with a statistics page charting win/loss/tie trends and AI prediction confidence over time (TDD-covered, see root ADR 0007 and rps-mind-reader ADR 0001)
