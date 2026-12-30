# js/layoutBuilder/AGENTS.md

## Overview

This directory handles all dynamic content rendering: fetching JSON data, building DOM elements, managing work filters, and laying out project cards.

## Module Responsibilities

| File | Purpose |
|---|---|
| `dataFiller.js` | Orchestrator. Wires up all data sources to DOM elements. Imports and delegates to the other modules. |
| `sectionFiller.js` | Generic section rendering: `fillWithData()` (JSON field to DOM element), `displayAdditionalSections()`, `displayContactInfo()` |
| `workCards.js` | Work card creation and masonry layout. `displayFilteredWorks()` builds the card grid. `getFilteredWorks()` applies current filter state. Card images/titles are real `<a href>` anchors to the primary link (crawler-followable, issue #37), not click handlers. |
| `workFilters.js` | Filter state (`includedWorkTypes`, `excludedWorkTypes`, `includedWorkSkills`, `excludedWorkSkills` arrays; `workSearchQuery` string via `getWorkSearchQuery`/`setWorkSearchQuery`), filter button creation (`fillWithGroupedButtons`), chip painting (`paintTagFilterButton`, `syncFilterControls`), click handlers, the skill-exclusion button, the clear-filters button, collapsible sections |
| `structure.js` | Window resize handler (debounced 100ms). Triggers `displayFilteredWorks()` and canvas `init()` on width change. Also wires the top nav: it toggles `#siteNav.visible` from scroll direction and mouse position, with the rules in `navReveal.js`. |
| `navReveal.js` | Pure, Bun-tested nav rules: scrolling down reveals the nav, scrolling up hides it (with a 16px threshold against jitter), and a mouse near the top edge shows it. On every section, not only past the hero. |

## Data Flow

1. `dataFiller.js` runs on module load. It calls `fillWithData()` for static sections and `fillWithGroupedButtons()` for filter buttons
2. `structure.js` fires `displayFilteredWorks()` on `DOMContentLoaded` and on resize, also toggles `#siteNav.visible` on scroll and on mouse moves near the top edge
3. Filter clicks (`workFilters.js`) move one tag to its next state, repaint every control with `syncFilterControls()`, then call `displayFilteredWorks()`; typing in the `#myWorkSearch` box updates `workSearchQuery` (debounced) and re-renders the same way
4. `displayFilteredWorks()` reads all works via `fetchAllWorks()`, applies filters (`workMatchesTagFilters` for the type and skill chips, AND `workMatchesText` for the free-text search), sorts by date, and distributes cards across masonry columns

## Key Patterns

- **Circular dependency avoidance:** `workFilters.js` uses dynamic `import("./workCards.js")` to call `displayFilteredWorks()`, avoiding a circular import between filters and cards.
- **One failed file stops nothing:** `fetchAllWorks()` leaves out a project whose file does not load. `displayFilteredWorks()` waits for `loadMarkdownParser()` before it clears the grid; keep that order, or a slow CDN shows an empty grid.
- **Masonry layout:** JS-based column balancing (not CSS Grid). Columns = `floor(windowWidth / 360px)`. Cards go into the shortest column.
- **Filter normalization:** Type/skill button matching uses `idFromText()` from `textUtils.js` to normalize strings (capitalized, no spaces/punctuation).
- **Three-state chips (root ADR 0014):** every type and skill chip in the filter rows cycles none -> include -> exclude -> none. A skill chip on a work card only toggles none <-> include (`onClickCardSkill()` and `nextCardTagFilterState()`), because an exclude from a card hides the card under the pointer; pass `{ onCard: true }` to `paintTagFilterButton()` so its tooltip matches. The state is a value in `data-tag-filter` (absent while the chip filters nothing), never the old boolean `selected` attribute: CSS matches `[selected]` by presence, so a value in it still applies the include look. Paint a chip only through `paintTagFilterButton()`, which the filter rows and the card chips share, and repaint after every state change with `syncFilterControls()`.
- **The skill-exclusion button:** `#myWorkExcludeToggle` in `index.html` names its target skill in `data-tag-id` (an `idFromText()` id, e.g. `VibeCoded`) and its display name in `data-tag-label`. `enableTagExclusionToggle()` enables it when a project carries that skill and hides it when none does, so a renamed skill leaves a hidden button instead of a dead one. It starts `disabled`, not `hidden`, so it holds its space while the data loads.
- **Free-text search:** the `#myWorkSearch` box filters by raw, case-insensitive substring match over title/description/skills (`textUtils.workMatchesText`), combined (AND) with the type/skill buttons. It deliberately does NOT use `idFromText()`: that normalization is only for button matching, not human-readable search. The re-render is debounced ~120ms (`setWorkSearchQuery` in `workFilters.js`).
- **No card entrance:** the static cards are on screen before the script runs, so an entrance would make visible cards blink. A filter, a search or a resize re-renders every card, and motion on each of those reads as delay.
- **Card images are moved, not rebuilt:** `workCards.js` keeps every card `<img>` in the `cardImages` map and moves the same element into the new card on each render. The first render takes the elements of the static cards. A new element would show an empty frame again. The `data-loaded` attribute ends the placeholder tint, because some images are transparent.
- **SEO fallback replacement:** target containers start with static `GENERATED:*` fallback blocks (root ADR 0010). `fillWithData()`, `displayFilteredWorks()`, and `displayAdditionalSections()` clear the container right before injecting the dynamic content, never before the data is ready (a failed fetch must leave the fallback visible) and never by appending after it (that duplicates content). The hero is special: its static markup mirrors the dynamic render, and `fillWithData(..., keepMatchingStaticFallback = true)` keeps it when the text matches, so the `heroIn` animation never replays (no flicker). The comparison strips ALL whitespace: generated markup has newlines between elements, DOM-built fragments do not.
- **Card mirror rule:** `createWorkCard()` and `buildWorksHtml()` in `scripts/generateSeoBlocks.js` must produce the same card, and the arguments of `fillWithGroupedButtons()` must match those of `buildTagChipsHtml()`. If they differ, the grid jumps when the live version replaces the static one. The static grid carries `data-static` until the first render. `structure.js` and the `onerror` in `index.html` open the collapsed grid when the script fails, because nothing else can.
- **Mirror sync rule (nothing enforces this automatically):** the hero render and `buildHeroHtml()` in `scripts/generateSeoBlocks.js` must produce the same output. Changing the hero's TEXT out of sync makes the swap (and the flicker) return: a `console.warn` fires. Changing only its MARKUP out of sync is worse and silent: the text still matches, the old static markup gets adopted, and your change never appears on load. Any change to the hero render goes together with the same change in the generator + regeneration.
