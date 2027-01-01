# guplem.github.io

Personal portfolio website for Guillem Poy, hosted on GitHub Pages at `triunitystudios.com`. Vanilla HTML/CSS/JavaScript -- no build system, no bundler, no framework.

Delegate to these agents at the right moment (each agent's own description says what it does). They fall into two groups, by when they run.

**Before you implement (explore agents, launched as preparation):**

- **pattern-scout**: before implementing any non-trivial feature, and any time you ask "how do we do X here?". Returns real code examples with the rules distilled from them.
- **adr-checker** (consult mode): before implementing in an area an ADR (Architecture Decision Record, a short note on why a design choice was made) covers. The "Architecture Decision Records (ADRs)" section lists them. Returns the decisions the work must follow.

**After you implement, before you ship:**

- **docs-checker**: after a change that could affect documented content. Checks every documentation location (code comments, `README.md` files, `AGENTS.md` files, ADRs) against the code and fixes drift.
- **validate**: just before creating a PR or pushing. Runs the repo's checks the way CI does (`bun test .`) and reports pass or fail.
- **adr-checker** (maintain mode): after you introduce a new architectural pattern or change one an ADR records. Creates or updates the ADR.

Beyond these, spawn subagents freely: hand off research, code exploration, and parallel analysis so the files they read stay out of your own context. Give each subagent one task.

When the user's request is broad or exploratory, ask whether they'd like to run multi-agent research (`/research-agents`) before proceeding.

## Writing style

The people who read your output may read English as a second language and may be new to the area. Two layers apply. This section is the one home for both: no other file restates them.

**Layer 1 covers every piece of prose you write**: chat replies, PR and issue text, review comments, commit messages, and every document below. It follows Zinsser's four principles, which are simplicity, brevity, clarity, and humanity.

- **Short sentences, one idea each.** Use common words. Avoid idioms, slang, and cultural references.
- **Lead with the answer**, then only the detail that changes what the reader does. Cut filler and hedging. Do not use em dashes.
- **Assume a short attention span.** The reader usually skims to make a quick decision (which PR to review, which issue to pick), with little context and little time; put the single most important thing first, and make each part land even if they stop after the first line.
- **Gloss each jargon term, acronym, or tool/library name on first use** in one short clause, or pick a simpler word.
- **Explain a concept briefly before going deeper.** Do not assume a flow, tool, or pattern is already known.
- **Assume junior-level knowledge of the area.** Name the things you reference (files, commands, terms) instead of assuming the reader can guess.

**Layer 2 adds ASD-STE100 on top, for technical documents only**: `AGENTS.md` and area docs, ADRs, `README.md`, skills, subagents, and code comments. ASD-STE100 (Simplified Technical English) is a controlled-English standard from the aerospace industry. A maintenance manual must carry one reading and one only, and these documents have the same job.

- **Active voice only.** Name the actor: "the hook formats the file", not "the file gets formatted".
- **One meaning per word, and the same word for the same thing every time.** Never swap in a synonym for variety.
- **One instruction per sentence, and start the sentence with the verb.** Write "Run the migration", not "The migration should be run".
- **No `-ing` verb form as a noun or as a sentence opener.** Write "Use the skill to create a branch", not "Creating a branch is done with the skill".
- **About 20 words per sentence at most** (25 in descriptive text).
- **Leave out no word that guards the meaning.** Write "the file that you changed" when "the file you changed" could be misread.

Both layers cover prose only. Neither covers code identifiers or text you quote word for word.

## Documentation Structure

**README.md** files are human-facing. **AGENTS.md** (root) and the child **AGENTS.md** files (one per area, each loaded through a one-line `CLAUDE.md` shim) are agent-facing. They are complementary, not overlapping.

| Content | README.md | AGENTS.md |
|---|---|---|
| What the project is, key features | Yes | No |
| How to install, run, deploy | Yes | Only as quick reference |
| Architecture, data flow, layers | No | Yes |
| Coding patterns, conventions, rules | No | Yes |
| Gotchas an agent would hit | No | Yes |
| Adding a new project (full procedure) | No | Yes |
| List of projects/tools (for discoverability) | Yes | Yes (with agent context) |

When adding new content, ask: "Would a human need this to get started?" (README) or "Would an agent need this to avoid breaking patterns?" (AGENTS.md).

### File map

| File | Scope |
|---|---|
| `AGENTS.md` (this file) | Global: architecture, patterns, gotchas, pointers to child docs |
| `data/AGENTS.md` | Portfolio data: schema, description style, skills/tags guidance, adding projects |
| `js/layoutBuilder/AGENTS.md` | Layout modules: responsibilities, data flow, key patterns |
| `js/planetSimulation/AGENTS.md` | Particle simulation: architecture, config, performance |
| `blog/AGENTS.md` | Blog: the plain-HTML rule, the reference posts, the owner's content and fact-check rules, the head-as-record rule, per-post styling |
| `web-projects/AGENTS.md` | Web projects: conventions, TDD with Bun, full checklist for adding a new web-project |
| `web-projects/ai-world-gen/AGENTS.md` | ai-world-gen: module map, the two OpenRouter endpoints and their shapes, the per-cell state rules, the tileset gotchas |
| `web-projects/ai-world-gen/README.md` | ai-world-gen: the concept, the phase roadmap with progress, and the open questions (the project's memory between sessions) |
| `web-projects/image-enhancer/AGENTS.md` | image-enhancer: module map, the Images API, print-size and cut-out rules, the model guide and price rules, the classic upscale, the full-quality download rule, the hidden-attribute and 1:1 gotchas |
| `web-projects/photo-scanner/AGENTS.md` | photo-scanner: module map, the outline and engine contract, editor gotchas |
| `web-projects/online-sync/AGENTS.md` | online-sync: the shared real-time module map, its rules, the adoption checklist, the WebRTC, broker and QR gotchas |
| `web-projects/ghana-ludo/AGENTS.md` | ghana-ludo: module map, the rules-module invariants, the side-kick and target-layer gotchas |
| `web-projects/github-work-board/AGENTS.md` | github-work-board: module map, the higher reliability bar and why, the GitHub API gotchas |
| `web-projects/cloud-storage/AGENTS.md` | cloud-storage: the shared storage module map, its rules, the adoption checklist |
| `web-projects/cloud-storage/PLAN.md` | cloud-storage: the phased plan for the standard, and which phase has landed |
| `web-projects/github-work-board/.claude/skills/change-the-board/SKILL.md` | github-work-board: the procedure for any change in that folder |
| `web-projects/rps-mind-reader/AGENTS.md` | rps-mind-reader: predictor architecture + contracts, R&D workflow, strategies tried/rejected |
| `web-projects/prime-sieve-arcs/AGENTS.md` | prime-sieve-arcs: the measured reference frames as spec, the scanner and pen model, geometry gotchas |
| `web-projects/sudoku-screenshot-coach/AGENTS.md` | sudoku-screenshot-coach: module map, the technique/explanation contract, vision gotchas |
| `web-projects/wildfire-watch/AGENTS.md` | wildfire-watch: the two modes, module map, the feed pipeline, the EUMETView gotchas, the never-fake-fires rules, the wind-direction and map-pane gotchas |
| `web-projects/spanish-random-word/AGENTS.md` | spanish-random-word: module map, the one-rules-module rule, the Wiktionary dump and rate-limit gotchas |
| `web-projects/secret-santa/AGENTS.md` | secret-santa: module map, the permanent-draw rule, the URL parameters |
| `web-projects/unit-converter/AGENTS.md` | unit-converter: module map, the one-input-box contract, unit-catalogue and number-parsing gotchas |
| `web-projects/mancala/AGENTS.md` | mancala: the engine contract both rule sets answer, how to add a third, the Ba-awa traps |
| `web-projects/global-news-map/AGENTS.md` | global-news-map: module map, the CORS and UTC gotchas, how a story gets its pin |
| `web-projects/whatsapp-sticker-creator/AGENTS.md` | whatsapp-sticker-creator: module map, the WebP container details that silently break a sticker, the pipeline order |
| `web-projects/akwaaba-monsters/AGENTS.md` | akwaaba-monsters: the engine/content line, the permanent-identifier rule, how to add an area |
| `web-projects/akwaaba-monsters/ROADMAP.md` | akwaaba-monsters: what the first area left out, and where each missing piece plugs in |
| `web-projects/terrain-print/AGENTS.md` | terrain-print: module map, the data-source and calibration rules, the watertight-mesh rule, the tile-grid and Leaflet gotchas |
| `resources/brand/README.md` | The SVG masters of the Triunity Studios logo, when to use each one, and the two WebP copies to export again after a change |
| `resources/brand/intro/README.md` | The animated opening of the logo: the score that drives picture and sound, how to play it, and how to make it again |
| `resources/brand/sources/README.md` | The archived scripts that drew the logo, and how to run them |
| `adr/*.md`, `web-projects/*/adr/*.md` | Architecture Decision Records: why behind key choices (root = main-site/cross-cutting; per-project = project-specific) |
| `README.md` (root) | Human-facing: what the site is, how to run locally, project list |
| `web-projects/*/README.md` | Human-facing: per-project features, how to run |
| `CLAUDE.md` (root + each area) | One-line `@AGENTS.md` shim so Claude Code loads the sibling map on demand; never edit it |
| `.claude/skills/*/SKILL.md` | On-demand procedures (how to do X); load only when the task matches |

**All of these files are living: keep them true.** When you learn something that helps future agents, update the right file in the same session. When a file holds wrong or outdated information, fix it or remove it. This covers code comments too. After implementation, the **docs-checker** agent catches drift you missed.

## Development

**No build step.** Serve files locally with any HTTP server:
```bash
python -m http.server 8000
```
No linter or package manager for the main site. Web-projects use Bun's test runner (`bun test`) for their pure logic -- see `web-projects/AGENTS.md`.

**CI:** `.github/workflows/test.yml` runs `bun test .` (the whole suite: web-projects tests, the data validation test, the `textCore` tests, and the `scripts/` tests -- the SEO-artifact drift tests, the font, web-project tab-icon, report-link and interface-rule guard tests, and the portfolio-image capture script's own tests), plus the blog's tests (`blog/tu-primer-agente/agentCore.test.js`, and `examples.test.js`, which keeps each example folder and its zip identical) on every pull request and push to `main`, and it is a required status check on `main` -- a PR with a failing test cannot be merged. Keep tests green; a new web-project's tests are picked up automatically. See ADR 0009.

Whenever you need to confirm the code still passes, delegate to the `validate` agent (it runs the checks the way CI does).

## Architecture

### Data-Driven Content

All portfolio content lives in JSON files -- never edit HTML to change content:
- `data/info.json` -- Site metadata, personal info, contact details
- `data/projects/index.json` -- Manifest of all project filenames
- `data/projects/*.json` -- One file per portfolio project (conforms to `data/schemas/project.schema.json`)

See `data/AGENTS.md` for field reference and detailed guidance.

`js/layoutBuilder/dataFiller.js` orchestrates page rendering at load time, delegating to focused modules. `textUtils.fetchAllWorks()` loads all projects from the manifest.

### JavaScript Module System

All JS uses ES6 modules (`type="module"` with `defer`). Key modules:

| Directory | Purpose |
|---|---|
| `js/layoutBuilder/` | Content generation -- see `js/layoutBuilder/AGENTS.md` for module breakdown |
| `js/planetSimulation/` | Canvas-based interactive particle physics background (120 particles, gravity, collisions) |
| `js/utils/` | `textCore.js` (pure text/filter helpers, Bun-tested), `textUtils.js` (fetch + markdown->HTML via marked, re-exports `textCore`), `uiUtils.js` (DOM helpers) |

### CSS Structure

- `css/global/variables.css` -- Design tokens: palette (`--bg-dark`, `--accent`, `--accent-secondary`), spacing, typography, shadows, radii, transitions
- `css/global/layout.css` -- Navigation, section containers, section headers
- `css/global/base.css` -- Base typography
- `css/sections/` -- Per-section styles (hero, works, about, contact, additional)

### Blog

`blog/` holds long-form posts as plain HTML pages: the text is in the file, no script renders it, and each post owns its look on a thin shared skeleton (`blog/blog.css`). A post is written for crawlers and language models, so every fact in it (chart numbers and picture descriptions included) is text in the file. A post may add a script and a tested pure module for an interactive extra, and it may ship downloadable example folders (`blog/tu-primer-agente/` and `blog/your-first-agent/`, one tutorial in two languages). A post's `<head>` is its only metadata record; `scripts/blogPosts.js` reads it to write the index block, `blog/feed.xml` and the sitemap entries. See `blog/AGENTS.md` and ADR 0015. Whenever you add or rework a post, use the `add-blog-post` skill.

### Web Projects

`web-projects/` contains standalone mini-apps -- small games, tools, and experiments, often AI-generated. Each project is fully self-contained (own HTML/CSS/JS) with no shared dependencies with the main portfolio site -- with three exceptions: the `web-projects/index.html` directory index, which is data-driven and reuses the site's global CSS (see ADR 0008), the shared `web-projects/cloud-storage/` module, which any project may import to keep its data in the reader's private GitHub repository (see ADR 0016), and the shared `web-projects/online-sync/` module for real-time play between devices with no server (see ADR 0017). See `web-projects/AGENTS.md` for detailed guidance when working there.

## Key Patterns and Gotchas

**External CDN dependency:** `marked` is imported via `esm.sh` CDN -- no local node_modules. `textUtils.loadMarkdownParser()` imports it dynamically and falls back to `markdownToBlockHtml()` in `textCore.js`, so a CDN failure stops nothing on the main page. Never import it statically.

**Self-hosted font:** the Inter font is self-hosted at `resources/fonts/InterVariable.woff2` (not Google Fonts). A blog post may add a second self-hosted font (`resources/fonts/PlusJakartaSans-Latin.woff2`, with its licence next to it) but still loads Inter. Every HTML page that uses the site font must include both a `<link rel="preload" ... as="font" ... crossorigin>` for it and a link to `css/global/fonts.css`. `scripts/fontSelfHosted.test.js` enforces this.

**Caching:** Both JSON fetches and markdown->HTML conversions are cached in `Map` objects. Clear browser cache after updating data files during development.

**Filter normalization:** `idFromText()` in `textUtils.js` strips punctuation/spaces/special chars and capitalizes -- used for element IDs and type/skill button filter matching. Must be consistent across button-based filter code. The free-text work search (`workMatchesText` in `textUtils.js`) intentionally does NOT use `idFromText()` -- it matches raw lowercase substrings so users can type naturally.

**Interface rules (phones and motion):** `scripts/interfaceRules.test.js` guards the phone and motion rules of the shared CSS (ADR 0018). It fails on an ungated `:hover`, `transition: all`, motion on a layout property or on `box-shadow`, or an unstable `100vh` or `100dvh`. It also fails on a missing touch rule in `base.css` and on a page that blocks zoom. To exempt one spot, put an `interface-rule-exception: <reason>` comment right before it. No test can judge three rules, so follow them by hand:
- Give new motion a named purpose: feedback, a state change, or where a thing came from.
- Never play an entrance or a reveal on a surface used often: filters, search, keyboard actions, scrolling. Press feedback on a button is the exception. Keep an entrance and a stagger at 300ms or less.
- Check a touch change on a real phone. Desktop emulation shows none of these problems.

**Three-state work filters:** every type and skill chip in the filter rows cycles none -> include -> exclude -> none (a chip on a work card only toggles include), and carries its state as a value in `data-tag-filter`, never in a boolean `selected` attribute (see ADR 0014 and `js/layoutBuilder/AGENTS.md`).

**Masonry layout:** Work cards use JS-based column balancing (not CSS Grid). `displayFilteredWorks()` recalculates on resize (debounced 100ms).

**Generated SEO artifacts (never hand-edit):** `sitemap.xml`, `blog/feed.xml` and the `<!-- BEGIN GENERATED:<NAME> -->` ... `<!-- END GENERATED:<NAME> -->` blocks in `index.html`, `web-projects/index.html` and `blog/index.html` are derived from `data/` and from the blog posts' `<head>` tags by `bun scripts/generateSitemap.js`, `bun scripts/generateSeoBlocks.js` and `bun scripts/generateFeed.js` (see ADR 0010 and ADR 0015). The `GENERATED:WEB-PROJECT-META` block (JSON-LD and Open Graph) in the `<head>` of every web-project page comes from `bun scripts/generateWebProjectMeta.js`. After any edit to `data/info.json`, `data/projects/*.json` or a post's head, run the four scripts (automatic with the lefthook pre-commit hook); CI drift tests fail otherwise. The static head metadata in `index.html` (title/description) must stay identical to `web-title`/`web-description` in `data/info.json` (enforced by a drift test in `scripts/generateSeoBlocks.test.js`).

**The deploy stamp (never hand-edit, and it is not generated from `data/`):** the `GENERATED:DEPLOY` block in a web-project's `index.html` holds the pull request number that last merged. The committed page carries a placeholder (`content="0"` and a 1970 date). `.github/workflows/deploy.yml` writes the real number into the published copy only, with `bun scripts/generateDeployStamp.js --subject <commit subject> --date <date>`. **Never commit a stamped page**: a test fails when a committed page carries a number. For a local test, run `bun scripts/generateDeployStamp.js --pr N --date ISO`, then `--clear` before you commit. See ADR 0013.

**Scheduled data job:** `.github/workflows/wildfire-feed.yml` runs every 30 minutes and force-pushes the `wildfire-feed` branch, which holds only the wildfire-watch fire feed. Never merge, protect or delete that branch. See `web-projects/wildfire-watch/AGENTS.md` and wildfire-watch ADR 0002.

**Adding a new project:** For web-projects, use the `/add-web-project` command -- it automates the full scaffolding checklist. For other projects, see `data/AGENTS.md` for the data-only steps.

## Test-Driven Development (mandatory for testable logic)

New behaviour in pure logic is developed **test-first, red-green**: write a failing Bun test that pins the behaviour you want (**red**), make it pass with the smallest change (**green**), then clean up with the test as your safety net. Bug fixes in tested areas start with a test that reproduces the bug.

- Applies to all pure logic: web-project game/tool logic, `js/utils/textCore.js`-style modules, data validation, predictor logic. `web-projects/AGENTS.md` holds the per-project test checklist.
- The existing exemption stands: visual/DOM rendering code does not need test coverage. Keep DOM glue thin and push anything worth testing into a pure module so it is testable.
- The gate: CI runs `bun test .` on every PR and the `test` check is required on `main` (root ADR 0009), so red tests cannot merge. Rationale: `adr/0012-red-green-tdd-for-testable-logic.md`.

## Architecture Decision Records (ADRs)

ADRs capture the **why** behind architectural choices (format: Context, Decision, Consequences). They live in two places:

- **Root `adr/`** -- main-site and cross-cutting decisions. Numbered globally; gaps are fine (numbers are stable identifiers and are never reused).
- **`web-projects/<project>/adr/`** -- decisions specific to one web-project. Numbered **per project** from `0001`.

Reference a project ADR with its project so the number is unambiguous (path, or "rps-mind-reader ADR 0001"). Inside a project, `ADR 000N` means that project's own; a root ADR is written `root ADR 00NN`.

### Root ADRs

| ADR | Topic |
|---|---|
| [0001](adr/0001-data-driven-content-via-json.md) | Data-driven content via JSON instead of CMS or SSG |
| [0002](adr/0002-no-build-system.md) | No build system -- vanilla JS with CDN imports |
| [0003](adr/0003-web-worker-for-particle-simulation.md) | Web Worker for particle simulation physics |
| [0004](adr/0004-js-masonry-layout.md) | JS-based masonry layout instead of CSS Grid |
| [0005](adr/0005-cdn-for-dependencies.md) | esm.sh CDN for the marked JS dependency; fonts are self-hosted, not CDN-loaded |
| [0006](adr/0006-url-as-state-for-web-projects.md) | URL query params as source of truth for shareable web-projects |
| [0007](adr/0007-localstorage-for-private-session-persistence.md) | localStorage for private-session persistence in web-projects |
| [0008](adr/0008-web-projects-index-from-portfolio-data.md) | Web-projects index page derived from portfolio data (not self-contained) |
| [0009](adr/0009-github-actions-ci-for-bun-tests.md) | GitHub Actions CI runs the full Bun test suite on pull requests |
| [0010](adr/0010-pre-commit-generated-static-seo-content.md) | Pre-commit generated static SEO content (sitemap + HTML fallback blocks) |
| [0011](adr/0011-agent-docs-structure.md) | AGENTS.md root map + shim, skills, area docs are AGENTS.md + CLAUDE.md shim pairs |
| [0012](adr/0012-red-green-tdd-for-testable-logic.md) | Red-green TDD mandatory for pure logic; DOM rendering exempt |
| [0013](adr/0013-deployed-at-footer-stamped-into-the-page.md) | "Deployed at" footer stamped into the published files by the deploy, never committed, never fetched |
| [0014](adr/0014-three-state-work-filters.md) | Three-state work filter chips, with one button that teaches the third state |
| [0015](adr/0015-blog-posts-are-plain-html-read-from-the-page.md) | Blog posts are plain HTML, and the post's own head is its only metadata record |
| [0016](adr/0016-shared-cloud-storage-for-web-projects.md) | Shared cloud storage for web-projects: one token, one private repository, one folder per project, and a local mirror as the fallback |
| [0017](adr/0017-peer-to-peer-sync-for-web-projects-with-one-host.md) | Peer-to-peer sync for web-projects: WebRTC behind one link, public brokers as the meeting point, one authoritative host, the shared `online-sync/` module |
| [0018](adr/0018-interface-rules-for-phones-and-motion.md) | Interface rules for phones and motion, guarded by `scripts/interfaceRules.test.js` |

### Per-project ADRs

| ADR | Topic |
|---|---|
| [taboo-game 0001](web-projects/taboo-game/adr/0001-deterministic-multiplayer-without-server.md) | Deterministic multiplayer without a server |
| [liga-under-tkd 0001](web-projects/liga-under-tkd/adr/0001-google-sheet-as-database.md) | Google Sheet as the live database via gviz |
| [rps-mind-reader 0001](web-projects/rps-mind-reader/adr/0001-custom-statistical-predictor-no-ml-library.md) | Custom statistical predictor instead of an ML library |
| [rps-mind-reader 0002](web-projects/rps-mind-reader/adr/0002-predictor-evaluation-methodology.md) | Predictor evaluation methodology: recorded real people decide, plus a switching battery |
| [street-name-history 0001](web-projects/street-name-history/adr/0001-federated-geodata-sources.md) | Federate Nominatim + Wikidata + OpenHistoricalMap client-side; Nominatim (not Overpass) as sole OSM tag source |
| [street-name-history 0002](web-projects/street-name-history/adr/0002-tap-a-street-with-nominatim-reverse.md) | Pick a tapped street with Nominatim reverse at street zoom, and reject any answer that is not a street |
| [prime-sieve-arcs 0001](web-projects/prime-sieve-arcs/adr/0001-reference-frame-measured-as-the-spec.md) | Recover the construction by measuring the reference frame, and keep that frame as the spec |
| [prime-sieve-arcs 0002](web-projects/prime-sieve-arcs/adr/0002-redraw-every-frame-zooming-camera.md) | Redraw every frame because the camera zooms out, so any frame can be drawn directly |
| [whatsapp-no-contact 0001](web-projects/whatsapp-no-contact/adr/0001-loose-number-checks-no-phone-library.md) | Check numbers loosely against E.164 and ship no phone-number library |
| [sudoku-screenshot-coach 0001](web-projects/sudoku-screenshot-coach/adr/0001-explain-with-human-techniques-not-a-solver.md) | Explain moves with human techniques, not with the solver's answer |
| [sudoku-screenshot-coach 0002](web-projects/sudoku-screenshot-coach/adr/0002-read-digits-with-a-small-network-not-an-ocr-library.md) | Read digits with a small network trained in the project, not with an OCR library |
| [sudoku-screenshot-coach 0003](web-projects/sudoku-screenshot-coach/adr/0003-tell-pencil-marks-from-digits-by-measured-size.md) | Tell pencil marks from digits by measured size, and repair the rest with the rules |
| [sudoku-screenshot-coach 0004](web-projects/sudoku-screenshot-coach/adr/0004-one-message-catalogue-for-generated-explanations.md) | One message catalogue, so generated explanations translate too |
| [sudoku-screenshot-coach 0005](web-projects/sudoku-screenshot-coach/adr/0005-judge-the-grid-at-full-resolution-and-each-cell-against-itself.md) | Judge the grid at full resolution, and each cell against itself |
| [sudoku-screenshot-coach 0006](web-projects/sudoku-screenshot-coach/adr/0006-one-candidate-state-shared-by-the-grid-and-the-coach.md) | One candidate state, shared by the grid and the coach |
| [sudoku-screenshot-coach 0007](web-projects/sudoku-screenshot-coach/adr/0007-uniqueness-techniques-run-only-on-a-grid-with-one-answer.md) | Uniqueness techniques run only on a grid with one answer |
| [sudoku-screenshot-coach 0008](web-projects/sudoku-screenshot-coach/adr/0008-hints-in-three-levels.md) | Hints in three levels, with the answer last |
| [sudoku-screenshot-coach 0009](web-projects/sudoku-screenshot-coach/adr/0009-read-a-photo-of-paper.md) | Read a photo of paper: rules found piece by piece, bent paper straightened, any side up |
| [spanish-random-word 0001](web-projects/spanish-random-word/adr/0001-word-list-in-the-repo-definitions-from-wiktionary.md) | The word list lives in the repository, and the definitions come from Wiktionary |
| [unit-converter 0001](web-projects/unit-converter/adr/0001-one-input-box-instead-of-pickers.md) | One input box carries the whole interface; no category picker, no dropdowns |
| [unit-converter 0002](web-projects/unit-converter/adr/0002-answer-every-unit-ordered-by-usefulness.md) | Answer every compatible unit at once, ordered by commonness plus readability |
| [unit-converter 0003](web-projects/unit-converter/adr/0003-live-rates-over-a-bundled-snapshot.md) | Live exchange rates over a bundled snapshot, and always say which is in use |
| [unit-converter 0004](web-projects/unit-converter/adr/0004-colours-take-their-own-path.md) | Colours take their own path beside the units, read before the unit parser |
| [akwaaba-monsters 0001](web-projects/akwaaba-monsters/adr/0001-draw-and-play-everything-from-code.md) | Draw every picture from code, not from image files |
| [akwaaba-monsters 0002](web-projects/akwaaba-monsters/adr/0002-one-versioned-save-additive-only.md) | One versioned save document, only ever added to, so a save survives new areas |
| [akwaaba-monsters 0003](web-projects/akwaaba-monsters/adr/0003-an-area-is-one-file.md) | An area is one file, and adding one changes no engine code |
| [akwaaba-monsters 0004](web-projects/akwaaba-monsters/adr/0004-generated-audio-not-audio-files.md) | Generate the music, do not ship it |
| [akwaaba-monsters 0005](web-projects/akwaaba-monsters/adr/0005-early-game-balance-copies-emerald.md) | The early game copies Pokemon Emerald, number for number |
| [akwaaba-monsters 0006](web-projects/akwaaba-monsters/adr/0006-three-layouts-and-a-fractional-scale-on-a-dense-screen.md) | Three layouts, and a fractional pixel scale on a dense screen |
| [akwaaba-monsters 0007](web-projects/akwaaba-monsters/adr/0007-the-screen-trails-the-engine-by-one-event.md) | The screen keeps its own copy of the battle and trails the engine by one event |
| [akwaaba-monsters 0008](web-projects/akwaaba-monsters/adr/0008-ground-tiles-and-things-that-stand-on-them.md) | A tile is either ground or a thing standing on it, and each screen declares its ground |
| [akwaaba-monsters 0009](web-projects/akwaaba-monsters/adr/0009-the-pad-follows-the-finger-and-buzzes.md) | The pad follows the finger, and the phone buzzes for every press |
| [akwaaba-monsters 0010](web-projects/akwaaba-monsters/adr/0010-machines-are-tiles-you-walk-up-to.md) | A machine is a tile you walk up to, and the box left the menu |
| [global-news-map 0001](web-projects/global-news-map/adr/0001-wikipedia-current-events-as-the-news-source.md) | Wikipedia's Current Events portal as the news source, not a news API |
| [global-news-map 0002](web-projects/global-news-map/adr/0002-place-a-story-by-the-smallest-linked-place.md) | Place a story by the smallest place it links, and read no sentences |
| [global-news-map 0003](web-projects/global-news-map/adr/0003-draw-the-map-from-carried-coastlines.md) | Draw the map from coastlines the page carries, not from map tiles |
| [global-news-map 0004](web-projects/global-news-map/adr/0004-on-a-phone-the-list-drives-the-map.md) | On a phone the map holds still and the list drives it |
| [global-news-map 0005](web-projects/global-news-map/adr/0005-a-fixed-set-of-ten-categories-with-a-fallback.md) | A fixed set of ten categories, and the portal's own words when it is none of them |
| [global-news-map 0006](web-projects/global-news-map/adr/0006-on-a-wide-screen-the-stories-are-open-cards-around-the-map.md) | On a wide screen the stories are open cards in a masonry around the map, with no panel |
| [global-news-map 0007](web-projects/global-news-map/adr/0007-one-category-filter-and-the-page-keeps-the-wheel.md) | One category filter for the map and the list, and on a wide screen the wheel scrolls the page |
| [ghana-ludo 0001](web-projects/ghana-ludo/adr/0001-replicate-the-rules-not-the-code.md) | Replicate the reference game's rules, read as a spec, not its code |
| [ghana-ludo 0002](web-projects/ghana-ludo/adr/0002-the-host-plays-bots-and-forced-moves.md) | The host plays the bots and the forced moves, outside the reducer |
| [mancala 0001](web-projects/mancala/adr/0001-two-engines-behind-one-interface.md) | Two rule sets, two engines, one interface |
| [mancala 0002](web-projects/mancala/adr/0002-the-setup-is-in-the-link-the-position-is-not.md) | The link carries the setup, never the position |
| [mancala 0003](web-projects/mancala/adr/0003-the-numbers-the-tradition-leaves-out.md) | Decide the numbers the tradition leaves to the players, and measure them |
| [mancala 0004](web-projects/mancala/adr/0004-rank-the-opponents-by-a-measured-tournament.md) | Rank the opponents by a measured tournament, not by opinion |
| [mancala 0005](web-projects/mancala/adr/0005-the-screen-trails-the-engine-by-one-event.md) | The engine answers with events, and the screen trails it by one |
| [mancala 0006](web-projects/mancala/adr/0006-a-hold-looks-ahead-and-plays-nothing.md) | A hold looks ahead, the engine answers the look, and the release plays nothing |
| [whatsapp-sticker-creator 0001](web-projects/whatsapp-sticker-creator/adr/0001-pack-frames-into-an-animated-webp-rather-than-encode-one.md) | Pack still frames into an animated WebP, rather than encode one |
| [whatsapp-sticker-creator 0002](web-projects/whatsapp-sticker-creator/adr/0002-find-the-background-by-colour-from-the-frame-edges.md) | Find the background by colour from the frame edges, with no model |
| [whatsapp-sticker-creator 0003](web-projects/whatsapp-sticker-creator/adr/0003-follow-the-validator-whatsapp-ships-not-only-its-written-guide.md) | Follow the validator WhatsApp ships, not only its written guide |
| [whatsapp-sticker-creator 0004](web-projects/whatsapp-sticker-creator/adr/0004-keep-the-pack-in-indexeddb-not-localstorage.md) | Keep the pack in IndexedDB, not localStorage |
| [whatsapp-sticker-creator 0005](web-projects/whatsapp-sticker-creator/adr/0005-hand-over-the-files-because-a-web-page-cannot-install-a-pack.md) | Hand over the files, because a web page cannot install a pack |
| [whatsapp-sticker-creator 0006](web-projects/whatsapp-sticker-creator/adr/0006-sample-a-video-into-frames-and-lower-the-rate-not-the-length.md) | Sample a video into frames, and lower the rate, not the length |
| [github-work-board 0001](web-projects/github-work-board/adr/0001-the-token-lives-in-this-browser.md) | The token lives in this browser, and the page says so |
| [github-work-board 0002](web-projects/github-work-board/adr/0002-merge-record-by-record-not-file-by-file.md) | Merge record by record, and let the remote side win a tie |
| [github-work-board 0003](web-projects/github-work-board/adr/0003-tests-that-guard-decisions-not-only-behaviour.md) | Tests that guard decisions, not only behaviour |
| [github-work-board 0004](web-projects/github-work-board/adr/0004-one-set-of-parts-in-the-shape-shadcn-uses.md) | One set of parts, in the shape shadcn/ui uses |
| [github-work-board 0005](web-projects/github-work-board/adr/0005-the-permission-list-lives-in-the-code.md) | The permission list lives in the code, and the page asks for a wider token |
| [github-work-board 0006](web-projects/github-work-board/adr/0006-one-list-of-work-items-and-the-order-lives-in-the-link.md) | One list of work items, and the chosen order lives in the link |
| [github-work-board 0007](web-projects/github-work-board/adr/0007-one-token-per-owner-and-an-empty-board-explains-itself.md) | One token per owner, and an empty board that explains itself |
| [github-work-board 0008](web-projects/github-work-board/adr/0008-settings-is-a-view-and-the-token-guide-is-written-once.md) | Settings is a view in the link, and the token guide is written once |
| [github-work-board 0009](web-projects/github-work-board/adr/0009-filters-widen-within-a-kind-and-narrow-across-kinds.md) | Filters widen within one kind and narrow across kinds |
| [github-work-board 0010](web-projects/github-work-board/adr/0010-relationships-come-from-githubs-graph.md) | Relationships come from GitHub's graph, batched per token |
| [github-work-board 0011](web-projects/github-work-board/adr/0011-columns-are-read-from-github-and-overridden-by-hand.md) | Columns are read from GitHub, and overridden by hand |
| [github-work-board 0012](web-projects/github-work-board/adr/0012-the-card-menu-lives-in-the-top-layer.md) | The card menu lives in the top layer, and one menu serves the board |
| [github-work-board 0013](web-projects/github-work-board/adr/0013-work-waiting-on-you-is-a-row-above-the-board.md) | Work waiting on you is a row above the board, not a column in it |
| [github-work-board 0014](web-projects/github-work-board/adr/0014-a-note-box-appears-only-when-there-is-a-note.md) | A note box appears only when there is a note |
| [github-work-board 0015](web-projects/github-work-board/adr/0015-settings-hands-the-token-back.md) | Settings hands the token back, behind one warning |
| [github-work-board 0016](web-projects/github-work-board/adr/0016-the-smart-order-puts-a-stack-in-merge-order.md) | The smart order is oldest first, with each stack in merge order |
| [github-work-board 0017](web-projects/github-work-board/adr/0017-done-is-today-and-the-board-asks-a-second-question.md) | "Done" is today, and it takes a second question |
| [github-work-board 0018](web-projects/github-work-board/adr/0018-five-columns-two-headings-and-a-screen-for-adding-a-token.md) | Five columns, two headings, and a screen for adding a token |
| [github-work-board 0019](web-projects/github-work-board/adr/0019-the-notes-say-whether-they-are-getting-through.md) | The notes say whether they are getting through |
| [github-work-board 0020](web-projects/github-work-board/adr/0020-a-review-card-says-which-stack-it-is-in.md) | A card says which stack it is in, and where |
| [github-work-board 0021](web-projects/github-work-board/adr/0021-a-title-is-split-and-a-branch-is-one-tap-away.md) | A title is split from the change it announces, and a branch is one tap away |
| [github-work-board 0022](web-projects/github-work-board/adr/0022-a-note-belongs-to-the-work-not-to-the-card.md) | A note belongs to the work, not to the place the card sits |
| [github-work-board 0023](web-projects/github-work-board/adr/0023-the-order-goes-to-the-top-and-the-header-scrolls-away.md) | The order goes to the top, and the header scrolls away |
| [github-work-board 0024](web-projects/github-work-board/adr/0024-how-the-board-looks-is-the-readers-and-travels-with-them.md) | How the board looks is the reader's, and travels with them |
| [github-work-board 0025](web-projects/github-work-board/adr/0025-the-board-asks-again-on-a-schedule-this-browser-keeps.md) | The board asks again on a schedule this browser keeps |
| [github-work-board 0026](web-projects/github-work-board/adr/0026-work-the-reader-pushed-down-sinks-and-takes-its-stack-with-it.md) | Work the reader pushed down sinks, and takes what waits on it |
| [github-work-board 0027](web-projects/github-work-board/adr/0027-a-stack-lights-up-and-its-number-says-what-it-is.md) | A stack lights up, and its number says which pull request it is |
| [github-work-board 0028](web-projects/github-work-board/adr/0028-a-card-shows-the-people-and-which-people-depends-on-the-list.md) | A card shows the people, and which people depends on the list |
| [github-work-board 0029](web-projects/github-work-board/adr/0029-a-button-that-asks-now-and-says-when-it-last-did.md) | A button that asks now, and says when it last did |
| [github-work-board 0030](web-projects/github-work-board/adr/0030-the-tab-carries-the-number-and-the-reader-decides-what-it-counts.md) | The tab carries the number, and the reader decides what it counts |
| [github-work-board 0031](web-projects/github-work-board/adr/0031-a-line-you-copy-from-a-card-is-written-by-the-reader.md) | A line you copy from a card is written by the reader |
| [github-work-board 0032](web-projects/github-work-board/adr/0032-the-children-read-by-what-wants-a-person.md) | The children are a row of pills, and the list is one press away |
| [github-work-board 0033](web-projects/github-work-board/adr/0033-the-board-draws-its-own-tooltip.md) | The board draws its own tooltip |
| [github-work-board 0034](web-projects/github-work-board/adr/0034-the-last-column-takes-a-range-of-days.md) | The last column takes a range of days, and the range is in the link |
| [github-work-board 0035](web-projects/github-work-board/adr/0035-a-reference-lights-the-card-it-names.md) | A reference lights the card it names |
| [github-work-board 0036](web-projects/github-work-board/adr/0036-the-page-starts-on-a-start-up-screen.md) | The page starts on a start-up screen, and every other screen starts hidden |
| [github-work-board 0037](web-projects/github-work-board/adr/0037-a-dot-says-how-the-checks-are-going.md) | A dot says how the checks are going, read from the Actions API |
| [github-work-board 0038](web-projects/github-work-board/adr/0038-a-search-hides-cards-and-nothing-else.md) | A search hides cards and nothing else |
| [github-work-board 0039](web-projects/github-work-board/adr/0039-a-thin-bar-says-how-far-the-read-has-gone.md) | A thin bar says how far the read has gone |
| [github-work-board 0040](web-projects/github-work-board/adr/0040-the-tokens-and-their-first-calls-are-asked-together.md) | The tokens, and their first calls, are asked together |
| [github-work-board 0041](web-projects/github-work-board/adr/0041-a-token-that-finds-nothing-may-wait-for-approval.md) | A token that finds nothing may wait for approval, and the board says where to approve it |
| [github-work-board 0042](web-projects/github-work-board/adr/0042-a-review-you-started-comes-before-a-new-one.md) | A review you started comes before a new one |
| [github-work-board 0043](web-projects/github-work-board/adr/0043-the-cleanup-suggests-notes-on-finished-work.md) | The cleanup suggests the notes on finished work, and deletes nothing it cannot prove |
| [github-work-board 0044](web-projects/github-work-board/adr/0044-work-the-reader-raised-climbs-and-wears-a-flame.md) | Work the reader raised climbs with its stack, and wears a flame |
| [github-work-board 0045](web-projects/github-work-board/adr/0045-a-milestone-is-a-pill-with-a-link-and-a-filter.md) | A milestone is a pill with a link half and a filter half |
| [github-work-board 0046](web-projects/github-work-board/adr/0046-the-menu-speaks-in-icons-and-a-moved-card-wears-a-dot.md) | The menu speaks in icons, and a card moved by hand wears a dot |
| [github-work-board 0047](web-projects/github-work-board/adr/0047-issue-fields-come-free-and-the-reader-chooses-what-a-card-shows.md) | Issue fields come free with each issue, and the reader chooses what a card shows |
| [github-work-board 0048](web-projects/github-work-board/adr/0048-settings-is-split-into-sections-and-the-section-is-in-the-link.md) | Settings is split into sections, the section is in the link, and a search finds any setting |
| [github-work-board 0049](web-projects/github-work-board/adr/0049-the-filters-are-one-bar-a-kind-switch-and-one-menu-per-filter.md) | The filters are one bar, a kind switch and one menu per filter |
| [github-work-board 0050](web-projects/github-work-board/adr/0050-a-blocker-reads-before-the-work-it-blocks.md) | A blocker reads before the work it blocks, and the one that holds up most reads first |
| [github-work-board 0051](web-projects/github-work-board/adr/0051-the-projects-are-a-pill-and-their-permission-is-optional.md) | The projects are a pill and a filter, and their permission is optional |
| [github-work-board 0052](web-projects/github-work-board/adr/0052-the-blocking-filter-reads-githubs-links.md) | The blocking filter reads GitHub's links, and "Not blocked" hides what nobody can start |
| [github-work-board 0053](web-projects/github-work-board/adr/0053-approved-work-is-read-from-the-latest-verdicts.md) | Approved work is read from the latest verdicts, and the review row can hide it |
| [github-work-board 0054](web-projects/github-work-board/adr/0054-an-issue-and-its-pull-request-pass-the-filters-together.md) | An issue and its pull request pass the filters together |
| [github-work-board 0055](web-projects/github-work-board/adr/0055-the-board-sorts-by-an-issue-field-over-the-smart-order.md) | The board sorts by an issue field, in groups laid over the smart order |
| [github-work-board 0056](web-projects/github-work-board/adr/0056-a-failed-read-keeps-the-last-good-answer.md) | A failed read keeps the last good answer |
| [wildfire-watch 0001](web-projects/wildfire-watch/adr/0001-demo-data-behind-the-real-data-shapes.md) | Keep a demo mode on invented data, in the same shapes as the live data |
| [wildfire-watch 0002](web-projects/wildfire-watch/adr/0002-copy-the-fire-files-with-a-scheduled-action.md) | Copy the fire files with a scheduled GitHub Action, and read the copy |
| [wildfire-watch 0003](web-projects/wildfire-watch/adr/0003-live-mode-reads-keyless-sources-and-names-each-one.md) | The live mode reads only keyless sources, and each layer names its source |
| [ai-world-gen 0001](web-projects/ai-world-gen/adr/0001-openrouter-is-the-one-gateway-and-the-key-lives-here.md) | OpenRouter is the one gateway (browser CORS verified), and the key lives in this browser |
| [ai-world-gen 0002](web-projects/ai-world-gen/adr/0002-one-creative-call-then-one-typed-decision-per-cell.md) | One creative call writes the vocabulary; one typed decision per cell places it |
| [ai-world-gen 0003](web-projects/ai-world-gen/adr/0003-one-tileset-and-a-tag-between-the-vocabulary-and-the-tile.md) | One tileset for every setting, a visual tag between the vocabulary and the tile, and art styles that read the tag |
| [ai-world-gen 0004](web-projects/ai-world-gen/adr/0004-ship-the-vocabulary-for-every-preset-and-let-the-reader-edit-it.md) | Ship the vocabulary for every preset, and let the reader edit it on the setup screen |
| [ai-world-gen 0005](web-projects/ai-world-gen/adr/0005-the-map-is-evaluated-against-specifications-in-galtea.md) | The map is evaluated against written specifications, in Galtea, before every iteration |
| [image-enhancer 0001](web-projects/image-enhancer/adr/0001-images-api-and-print-size-done-in-the-browser.md) | Use OpenRouter's Images API, and make the print size in the browser |
| [image-enhancer 0002](web-projects/image-enhancer/adr/0002-a-cut-out-keeps-the-photos-pixels-when-the-outline-fits.md) | A cut-out keeps the photo's pixels when the model's outline fits |
| [image-enhancer 0003](web-projects/image-enhancer/adr/0003-recommend-from-a-dated-benchmark-and-live-prices.md) | Recommend models from a dated benchmark and live prices, and upscale without AI too |
| [photo-scanner 0001](web-projects/photo-scanner/adr/0001-coons-patch-in-rectified-space-and-no-library.md) | Flatten with a Coons patch in rectified space, and detect with no library |
| [secret-santa 0001](web-projects/secret-santa/adr/0001-the-link-carries-the-event-and-the-seed-never-the-result.md) | The link carries the event and the seed, never the result, and the draw output is permanent |
| [terrain-print 0001](web-projects/terrain-print/adr/0001-read-heights-the-browser-can-reach-at-the-resolution-the-print-shows.md) | Read heights from sources the browser can reach, at the resolution the print can show |
| [terrain-print 0002](web-projects/terrain-print/adr/0002-measure-a-tiled-copy-against-the-nasa-file-before-trusting-it.md) | Measure a tiled copy against the NASA file before trusting it |
| [terrain-print 0003](web-projects/terrain-print/adr/0003-mesh-pieces-with-marching-squares-on-the-height-grid.md) | Mesh every piece with marching squares on the height grid |
| [terrain-print 0004](web-projects/terrain-print/adr/0004-project-around-the-centre-and-size-the-box-by-the-view.md) | Project around the centre of the selection, and size the box by the view |

**Create a new ADR** when making an architectural decision with trade-offs worth preserving. A decision specific to one web-project goes in that project's `adr/` (next per-project number); a main-site or cross-cutting decision (including web-project-wide patterns like URL-as-state or localStorage) goes in root `adr/` (next global number).

**Keep ADRs current.** When a change affects an existing decision, update the relevant ADR. ADRs are living: when a change affects a decision, update its ADR in place so it always describes the current design. Do not create successor ADRs or "superseded by" chains; history lives in git. Both index tables above must reflect the contents of `adr/` and every `web-projects/*/adr/`.

## GitHub Issues, PRs, and Other Artifacts

- **Always self-assign PRs** when creating them.
- **Always link PRs to issues** using `Closes #N` in the PR body so issues auto-close on merge.
- **Always add the `waiting-for-human-check` label** when creating GitHub issues, pull requests, or any other reviewable artifact. This signals that no human has verified the content yet -- it is direct AI output. Once a human reviews it, the label is removed. The label communicates state (unreviewed), not origin.

If the repository does not have a `waiting-for-human-check` label, create it first:
```bash
gh label create "waiting-for-human-check" --description "No human has verified this yet -- direct AI output" --color "D93F0B"
```

Whenever you create a GitHub issue, use the `create-issue` skill. Whenever you implement one, use the `implement-issue` skill. Whenever you review a PR, use the `review-pr` skill.

## Git Workflow

- **Ship the work without a second question.** When the owner asks for a change, deliver it the whole way: commit, push, open the pull request, and let it merge. Do not stop to ask for permission between those steps. Stop only when a check fails, or when a step needs a decision that the owner alone can make.
- Branch from `main`, PR back to `main` (merging deploys the live site through `deploy.yml`). **Never push to `main`.** Whenever you create a branch, use the `create-branch` skill.
- Conventional commits: `feat:`, `fix:`, `refactor:`, `chore:`, `docs:`, `test:`. Whenever you commit, use the `write-commit` skill.
- CI runs `bun test .` on every PR; the `test` check is required on `main`, so a PR with failing tests cannot merge.
- **PRs merge automatically, with no human review gate.** The `merge` job in `.github/workflows/test.yml` merges every non-draft PR from this repository after the `test` job passes, then starts `deploy.yml`. The tests are the review, which is what makes the TDD protocol above non-negotiable. This flow fits how most work here is produced: fast, AI-generated ("vibe-coded") changes, concentrated in `web-projects/` but not limited to it. The rule does not depend on who wrote the code: a hand-coded project can live in `web-projects/`, and a vibe-coded change can land elsewhere; either way a green `test` check is the only gate. The `waiting-for-human-check` label still marks a PR as unverified but does not block the merge. Open a PR as a draft if you do not want it to merge yet.

## Refactoring Safety

Whenever you rename or refactor a symbol, use the `rename-symbol` skill.

## Debugging

Whenever a fix attempt fails or a bug needs root-causing, use the `debug` skill.

## Writing Prompts for Agents and Rules

Whenever you author or edit an AI-facing file (root `AGENTS.md`, the child `AGENTS.md` files, skills under `.claude/skills/`, subagents under `.claude/agents/`, spawned-agent prompts), use the `write-ai-instructions` skill.

## Self-Updating Rules

Whenever you discover something **extremely hard to find, deeply non-obvious, and time-saving for future sessions**, hit a pattern that **diverges from what an AI would write by default**, the user says **"every time" / "always" / "never"**, or **feedback on your own work reveals a standard you should have followed** (a PR review comment, a user correction, a failed check), persist it immediately (narrowest scope that fits: the relevant child `AGENTS.md` over this file when it is area-specific) instead of applying it only this session. Persist it in these shared, committed files, never in personal memory or the global config, so the whole team gets the lesson. For where to write it, use the `write-ai-instructions` skill.

## Deployment

GitHub Pages with custom domain (`CNAME` -> `triunitystudios.com`). HTTPS is enforced by GitHub Pages itself (repository Pages settings), not by any file in the repo. `.github/workflows/deploy.yml` publishes the site (Pages source "GitHub Actions"). The `merge` job in `test.yml` starts it after it merges a PR, and a merge that a person makes starts it through the push to `main`. There is no server-side routing; every URL maps directly to a file.
