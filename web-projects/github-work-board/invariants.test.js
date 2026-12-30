// The promises this project must not break by accident.
//
// Every test here guards a decision that is cheap to undo without noticing and
// expensive to discover later: a renamed storage key that loses every saved
// setting, a note keyed by something that is not permanent, a second file that
// quietly starts calling the network. A normal unit test says "this function
// works". These say "this decision still holds". When one fails, read the ADR
// it names before you change the test.

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "bun:test";
import { DOCUMENT_PATH, RECORD_MAPS, SCHEMA_VERSION, migrate } from "./boardDocument.js";
import { DEFAULT_REFRESH, OFF } from "./refresh.js";
import { BOOT_STEPS, bootStepProgress } from "./messages.js";
import { SORT_OPTIONS, reviewSortId } from "./sorting.js";
import { DEFAULT_RANGE, RANGE_PRESETS, readRange } from "./doneRange.js";
import { buildSearch, readStateFromSearch } from "./urlState.js";
import { COLUMN_IDS } from "./columns.js";
import { BLOCKING_FILTERS, KIND_FILTERS } from "./filters.js";
import { normalizeWorkItem } from "./workItems.js";
import { PERMISSIONS, REQUIRED_PERMISSIONS } from "./permissions.js";
import { LEGACY_KEYS, STORAGE_KEYS } from "./settings.js";
import { COPY_ICONS, PLACEHOLDERS, STARTING_ACTIONS } from "./copyActions.js";
import { SETTINGS_ENTRIES, SETTINGS_SECTIONS } from "./settingsSections.js";

const FOLDER = import.meta.dir;
const sourceFiles = readdirSync(FOLDER).filter((name) => name.endsWith(".js") && !name.endsWith(".test.js"));
// Git on Windows can check files out with other line endings, and a test that
// looks for "\n" must not fail there.
const read = (name) => readFileSync(join(FOLDER, name), "utf8").replaceAll("\r\n", "\n");

/** The body of a named function in a source file, by its own braces. */
function functionBody(source, opener) {
  const start = source.indexOf(opener);
  if (start < 0) return "";
  // The first brace after the parameter list, so a destructured parameter is
  // not mistaken for the body.
  const head = /\)\s*\{/.exec(source.slice(start));
  if (!head) return "";
  let at = start + head.index + head[0].length;
  let depth = 1;
  while (at < source.length && depth > 0) {
    if (source[at] === "{") depth += 1;
    if (source[at] === "}") depth -= 1;
    at += 1;
  }
  return source.slice(start, at);
}

/** Each `@media (prefers-reduced-motion...)` block, by its own braces. */
function reducedMotionBlocks(css) {
  const blocks = [];
  for (const match of css.matchAll(/@media[^{]*prefers-reduced-motion[^{]*\{/g)) {
    let depth = 1;
    let at = match.index + match[0].length;
    while (at < css.length && depth > 0) {
      if (css[at] === "{") depth += 1;
      if (css[at] === "}") depth -= 1;
      at += 1;
    }
    blocks.push(css.slice(match.index, at));
  }
  return blocks;
}

describe("the note key is permanent (ADR 0002)", () => {
  test("a note is keyed by the GitHub node id, never by repository and number", () => {
    const raw = { node_id: "I_permanent", number: 42, title: "t", html_url: "u" };
    expect(normalizeWorkItem(raw).key).toBe("I_permanent");
    expect(normalizeWorkItem(raw).key).not.toContain("42");
  });

  test("an issue moved to another repository keeps the key its note is filed under", () => {
    const before = normalizeWorkItem({ node_id: "I_permanent", number: 42, repository: { full_name: "me/old" } });
    const after = normalizeWorkItem({ node_id: "I_permanent", number: 7, repository: { full_name: "me/new" } });
    expect(after.key).toBe(before.key);
  });
});

describe("the stored document (ADR 0002)", () => {
  test("the storage keys are exactly these, because renaming one loses the saved value", () => {
    expect(STORAGE_KEYS).toEqual({
      tokens: "github-work-board.tokens",
      lastCounts: "github-work-board.lastCounts",
      autoRefresh: "github-work-board.autoRefresh",
    });
  });

  // The one-token version of the board wrote these two, and `readTokens` still
  // reads them so that nobody has to set the board up again. Dropping the
  // migration strands every reader who connected before the change.
  // The board kept its own data repository before the shared cloud storage
  // existed (root ADR 0016). `legacyStorage.js` reads it once and hands it to
  // the shared setting, so nobody sets the board up again.
  test("the keys the one-token version and the own-repository version wrote are still read", () => {
    expect(LEGACY_KEYS).toEqual({
      token: "github-work-board.token",
      grantedPermissions: "github-work-board.grantedPermissions",
      dataRepo: "github-work-board.dataRepo",
      filtersOpen: "github-work-board.filtersOpen",
    });
  });

  // The file name is also the legacy path: the board read `board.json` from the
  // root of its own repository before the shared folder existed, and the store
  // still reads it from there once when the new path is missing.
  test("the file name in the data repository never changes", () => {
    expect(DOCUMENT_PATH).toBe("board.json");
  });

  test("the schema version only ever goes up", () => {
    expect(Number.isInteger(SCHEMA_VERSION)).toBe(true);
    expect(SCHEMA_VERSION).toBeGreaterThanOrEqual(1);
  });

  // Additive only. A build that drops a map it does not know about deletes the
  // work of every newer build the moment an older tab saves.
  test("migrate keeps every record map, including ones it has never heard of", () => {
    const doc = migrate({ schemaVersion: 99, invented: { a: { updatedAt: "2026-01-01T00:00:00.000Z" } } }, "now");
    expect(doc.invented).toBeDefined();
    for (const map of RECORD_MAPS) expect(doc[map]).toBeDefined();
  });
});

// The one failure that reaches the reader as a blank page.
//
// `app.js` and `gateway.js` have no unit tests by design: anything worth a test
// belongs in a pure module. So nothing ever loaded them, a syntax error in
// either passed every test, and the browser then refused the whole module and
// left every button dead. A parse is not a test of behaviour; it is the floor
// under one (ADR 0003).
describe("every file the browser loads can be parsed", () => {
  test("every source file parses", () => {
    const transpiler = new Bun.Transpiler({ loader: "js" });
    for (const name of sourceFiles) {
      expect(`${name} parses`).toBe(
        (() => {
          try {
            transpiler.scan(read(name));
            return `${name} parses`;
          } catch (error) {
            return `${name} does NOT parse: ${error.message}`;
          }
        })(),
      );
    }
  });
});

describe("the shape of the project (ADR 0001, ADR 0003)", () => {
  // One file touches the network. That is what makes every other module pure,
  // testable without a browser, and unable to leak the token by accident.
  test("only gateway.js calls the network", () => {
    const callers = sourceFiles.filter((name) => name !== "gateway.js" && /\bfetch\s*\(/.test(read(name)));
    expect(callers).toEqual([]);
  });

  // Reaching for localStorage directly is how a value ends up stored under a
  // key nothing else knows about, and how a module stops being testable.
  test("only settings.js touches localStorage", () => {
    const callers = sourceFiles.filter((name) => name !== "settings.js" && /localStorage/.test(read(name)));
    expect(callers).toEqual([]);
  });

  test("the token key appears in one file only", () => {
    const holders = sourceFiles.filter((name) => read(name).includes(STORAGE_KEYS.tokens));
    expect(holders).toEqual(["settings.js"]);
  });

  // Root ADR 0002 and the web-projects rule: a project imports nothing from
  // outside its own folder except the shared cloud storage (root ADR 0016),
  // and loads nothing from a CDN.
  test("nothing is imported from outside this folder, except cloud-storage", () => {
    for (const name of sourceFiles) {
      const outside = [...read(name).matchAll(/from\s+["'](\.\.\/[^"']+)["']/g)].map((match) => match[1]);
      for (const path of outside) expect(path).toMatch(/^\.\.\/cloud-storage\//);
      expect(read(name)).not.toMatch(/from\s+["']https?:/);
    }
  });

  // The board file goes through the shared store, which owns the mirror, the
  // question and the save schedule (root ADR 0016). A second path to the
  // Contents API here would be a second copy of exactly the code that must not
  // drift, and would skip the mirror.
  test("the board file is read and written only through the shared store", () => {
    for (const name of sourceFiles) expect(read(name)).not.toMatch(/\/contents\//);
    expect(read("app.js")).toMatch(/openStore\(/);
  });
});

describe("the token never leaves the browser except toward GitHub (ADR 0001)", () => {
  test("no module writes the token into the address bar", () => {
    for (const name of sourceFiles) {
      const source = read(name);
      expect(source).not.toMatch(/(searchParams|URLSearchParams)[\s\S]{0,80}token/i);
    }
  });

  test("gateway.js sends it to api.github.com and nowhere else", () => {
    const hosts = [...read("gateway.js").matchAll(/https?:\/\/([a-z0-9.-]+)/g)].map((match) => match[1]);
    expect([...new Set(hosts)]).toEqual(["api.github.com"]);
  });
});

// Cheap to delete, and the damage is invisible: the board keeps working, every
// test stays green, and the reader simply sees an answer that is up to a minute
// old. That is the failure this project exists to prevent (ADR 0003).
describe("the browser never answers for GitHub (ADR 0025)", () => {
  // GitHub answers an authenticated call with `Cache-Control: max-age=60`. With
  // no `cache` option the browser serves its own copy for that minute, so a
  // board refreshing every 30 seconds shows the same answer twice.
  test("every call asks GitHub, rather than reading the browser's own copy", () => {
    const source = read("gateway.js");
    expect(source).toMatch(/cache:\s*(CACHE_MODE|["']no-cache["'])/);
    expect(source).toContain('"no-cache"');
  });

  // `no-store` would also be fresh, and would cost a full call every time.
  // `no-cache` revalidates with the ETag the browser already holds, and a 304
  // costs nothing against the rate limit. The difference is the whole point.
  test("it revalidates rather than refusing to store", () => {
    expect(read("gateway.js")).not.toMatch(/cache:\s*["']no-store["']/);
  });
});

// Visual work is exempt from TDD (root ADR 0012), and this is not a test of how
// the page looks. It is a test that every part a person can point at answers
// them. The first version of this page shipped with no hover state on any
// button at all, which reads as a dead control, and nothing caught it.
describe("every control answers the pointer and the keyboard (ADR 0004)", () => {
  const css = read("style.css");

  test("each button variant has a hover state", () => {
    const variants = [...css.matchAll(/^\.(button-[a-z]+)\s*\{/gm)].map((match) => match[1]);
    expect(variants.length).toBeGreaterThan(0);
    for (const variant of variants) {
      expect(`${variant} has :hover`).toBe(
        css.includes(`.${variant}:hover`) ? `${variant} has :hover` : `${variant} has NO :hover`,
      );
    }
  });

  test("buttons answer a press and a keyboard focus", () => {
    expect(css).toContain(".button:active");
    expect(css).toContain(".button:focus-visible");
  });

  test("text boxes answer hover and focus", () => {
    expect(css).toContain(".input:hover");
    expect(css).toContain(".input:focus");
  });

  // The header was sticky because the settings screen was taller than a window
  // and the only way out sat at the top of it (ADR 0008). The token guide moved
  // to its own screen (ADR 0018), settings shrank to about a screen, and the
  // header scrolls with the page again (ADR 0023). What still has to hold: the
  // one screen that is still long carries a way back at the end of it.
  test("every screen carries a way back, and the long one carries it twice", () => {
    const page = read("index.html");
    expect(page).toContain('id="view-toggle"');
    expect(page).toContain('id="cancel-add-token"');
  });

  // The way back sat on the right of the masthead, where a reader looks for a
  // way forward, and it wore the Settings icon. It is a button of its own now,
  // at the top left of the screen it leaves, with an arrow, and it is the
  // first thing in <main> so it sits above every sub-screen's heading
  // (ADR 0008).
  test("the way back is on the left, above the screen, and points back", () => {
    const page = read("index.html");
    const main = page.slice(page.indexOf("<main>"));
    expect(main.indexOf('id="view-back"')).toBeGreaterThan(-1);
    expect(main.indexOf('id="view-back"')).toBeLessThan(main.indexOf("<section"));
    const masthead = page.slice(page.indexOf('<header class="masthead">'), page.indexOf("</header>"));
    expect(masthead).not.toContain("view-back");
    expect(masthead).not.toContain("view-toggle-arrow");
  });

  // The masthead sat inside the centred page, so on Settings its name and its
  // buttons stopped short of the window's edges. It sits outside the page now.
  test("the masthead is outside the centred page", () => {
    const page = read("index.html");
    expect(page.indexOf('<header class="masthead">')).toBeLessThan(page.indexOf('<div class="page">'));
  });

  // The find box sits on the left, beside the board's name, where a reader
  // looks for a search box. A merge once moved it back among the controls on
  // the right, and nothing failed (ADR 0038).
  test("the find box sits beside the name, not among the controls", () => {
    const page = read("index.html");
    const masthead = page.slice(page.indexOf('<header class="masthead">'), page.indexOf("</header>"));
    const start = masthead.indexOf('<div class="masthead-start">');
    const controls = masthead.indexOf('<div class="masthead-controls">');
    const find = masthead.indexOf('id="find-control"');
    expect(start).toBeGreaterThan(-1);
    expect(find).toBeGreaterThan(start);
    expect(find).toBeLessThan(controls);
  });

  // Without this one rule, every element the page hides with `hidden` and also
  // gives a `display` to stays on screen: an empty filter row, a "clear the
  // filters" button with no filters, a settings button inside settings. The
  // author rule beats the browser's own, and nothing errors.
  test("the hidden attribute actually hides", () => {
    expect(css).toMatch(/\[hidden\]\s*\{[^}]*display:\s*none\s*!important/);
  });

  test("a filter chip answers hover, a press and a keyboard focus", () => {
    expect(css).toContain(".chip:hover");
    expect(css).toContain(".chip:active");
    expect(css).toContain(".chip:focus-visible");
  });

  // Nothing may appear out of nothing after a pause. Every list the board is
  // about to fill draws a placeholder in the shape of what is coming first.
  test("there are placeholders, and they hold still for a reader who asked for less motion", () => {
    expect(css).toContain(".skeleton");
    expect(css).toContain("@keyframes skeleton-sweep");
    const quiet = css.slice(css.indexOf("prefers-reduced-motion"));
    expect(quiet).toContain(".skeleton");
    expect(quiet).toContain("animation: none");
  });

  // A board placeholder is the real part in grey, so the page's own rules
  // size it and it cannot drift from the part that replaces it. A free-standing
  // bar of a guessed width is what made the filter bar and the cards jump.
  test("the board's placeholders are grey copies of the real parts (ADR 0004)", () => {
    const app = read("app.js");
    const start = app.indexOf("function renderLoading()");
    const loading = app.slice(start, app.indexOf("\n}\n", start));
    expect(loading).not.toContain("buildSkeletonBar");
    expect(loading).toContain("buildSkeletonColumn");
    expect(css).toContain(".skeleton-ghost");
    expect(css.slice(css.indexOf("prefers-reduced-motion"))).toContain(".skeleton-ghost");
  });

  test("the card's own button and its menu answer hover, a press and a focus", () => {
    expect(css).toContain(".icon-button:hover");
    expect(css).toContain(".icon-button:active");
    expect(css).toContain(".icon-button:focus-visible");
    expect(css).toContain(".menu-item:hover");
    expect(css).toContain(".menu-item:focus-visible");
  });

  // A menu inside a card would be clipped by the columns, which scroll
  // sideways. Only the top layer escapes that (ADR 0012).
  test("the card menu is a popover, so the scrolling columns cannot clip it", () => {
    const page = read("index.html");
    expect(page).toContain('id="card-menu"');
    expect(page).toContain('popover="auto"');
    expect(css).toContain(":popover-open");
  });

  // A finger has no hover, so a button that appears on hover would never appear
  // at all on a phone.
  test("the card's button is always there without a pointer", () => {
    expect(css).toContain("(hover: none)");
  });

  test("the sort dropdown answers hover and focus", () => {
    expect(css).toContain(".select:hover");
    expect(css).toContain(".select:focus-visible");
  });

  test("an issue card answers the pointer and a focus inside it", () => {
    expect(css).toContain(".issue:hover");
    expect(css).toContain(".issue:focus-within");
  });

  // Feedback is not decoration: a reader who asked for less motion still needs
  // to see which control is under the pointer, so only the movement goes.
  test("reduced motion drops the movement and keeps the colours", () => {
    const blocks = reducedMotionBlocks(css);
    expect(blocks.length).toBeGreaterThan(0);
    expect(blocks.some((block) => block.includes("transition-duration"))).toBe(true);
    // Read the blocks themselves, not the rest of the file after them. The
    // first version sliced to the end and failed on the next rule anybody
    // appended, which says nothing about this decision.
    for (const block of blocks) expect(block).not.toContain(":hover");
  });
});

describe("the board says it is reading, whoever asked (ADR 0029)", () => {
  const app = read("app.js");

  // The scheduled read is the one nobody started, so it is the one that needs
  // saying. It draws no placeholders and no status line (ADR 0025), so the
  // button is the only place the board can say it is asking.
  test("every read turns the button, not only the pressed one", () => {
    expect(functionBody(app, "async function connectAll(")).toContain("renderRefreshBusy()");
  });

  // Two places writing the same state is how the press and the schedule drift
  // apart: one of them ends up leaving the button down, or up, on its own.
  test("one function owns whether the button is down", () => {
    expect(/refreshNow\.(set|remove)Attribute\(/.test(app)).toBe(false);
    expect(/refreshNow\.disabled\s*=/.test(app)).toBe(false);
    expect(functionBody(app, "function renderRefreshBusy(")).toContain("aria-busy");
  });
});

describe("the busy refresh button says what the read waits on (ADR 0039)", () => {
  // Every disabled `.button` takes no pointer events, so the pointer falls
  // through to the row behind it. Without this one exception the tooltip
  // never opens during a read, which is the only time it says something new,
  // and nothing fails.
  test("the pointer still reaches the refresh button while it is down", () => {
    const rule = read("style.css").match(/#refresh-now:disabled\s*\{([^}]*)\}/);
    expect(rule?.[1]).toContain("pointer-events: auto");
  });

  // The words change with each step, so they are written whenever the button's
  // state is, and an open tooltip takes them at once.
  test("the tooltip words follow the read", () => {
    const app = read("app.js");
    expect(functionBody(app, "function renderRefreshBusy(")).toContain("renderRefreshTip()");
    expect(functionBody(app, "function renderRefreshTip(")).toContain("describeReading(");
  });
});

describe("the tokens and their first calls are asked together (ADR 0040)", () => {
  const app = read("app.js");

  // A loop with an `await` inside reads exactly like this one did, and it makes
  // every token wait for the one before it. Nothing fails: the board is only
  // slower, by one whole read for each token.
  test("every token reads at the same time", () => {
    const body = functionBody(app, "async function connectAll(");
    expect(body).toMatch(/Promise\.all\(\s*state\.tokens\.map\(/);
    expect(body).not.toMatch(/for \([^)]*state\.tokens[^)]*\)\s*\{[^}]*await inspectToken/);
  });

  // None of the first four calls needs another's answer, so none waits.
  test("one token's first four calls go together", () => {
    const body = functionBody(app, "async function inspectToken(");
    const together = body.match(/await Promise\.all\(\[([\s\S]*?)\]\)/)?.[1] ?? "";
    for (const call of ["fetchViewer(", "fetchAssignedIssues(", "fetchFinishedWork(", "fetchReviewRequests("]) {
      expect(together).toContain(call);
    }
  });

  // The browser opens the secure connection to GitHub while the scripts load,
  // so the first call does not pay for it.
  test("the page opens the connection to GitHub before the scripts run", () => {
    expect(read("index.html")).toMatch(/<link rel="preconnect" href="https:\/\/api\.github\.com" crossorigin/);
  });
});

describe("the page shows nothing it has not decided (ADR 0036)", () => {
  const html = read("index.html");

  // The browser paints this file before it runs a line of the board's code, so
  // whatever is visible in it is what a reader sees first. The setup screen was
  // visible, and it flashed at every reader who already has a token.
  test("every screen starts hidden, and the start-up screen is the one that shows", () => {
    for (const id of ["setup", "board", "settings-view", "add-token-view", "cleanup-view"]) {
      expect(new RegExp(`<section id="${id}"[^>]*\\shidden`).test(html)).toBe(true);
    }
    expect(/<section id="boot"[^>]*\shidden/.test(html)).toBe(false);
  });

  // The first step is the one nothing can set, because the code that would set
  // it is what the reader is waiting for. So it is written in the HTML, and
  // this keeps the two copies the same word.
  test("the first step is written in the page with the same words as the module", () => {
    expect(html).toContain(BOOT_STEPS[0].words);
  });

  test("the start-up screen goes away in one place, so it cannot be left up", () => {
    const app = read("app.js");
    expect(functionBody(app, "function finishBoot(")).toContain("hidden");
    expect(functionBody(app, "function showView(")).toContain("finishBoot()");
  });

  // The bar slides to full before the start-up screen goes, so for that moment
  // `showView` has already unhidden the next screen. Without this rule the two
  // are on the page at once, and the page jumps twice instead of once.
  test("the next screen waits, hidden, while the bar fills", () => {
    const css = read("style.css");
    const rule = [...css.matchAll(/([^{}]*#boot:not\(\[hidden\]\)[^{}]*)\{([^}]*)\}/g)].find((match) =>
      match[2].includes("display: none"),
    );
    expect(rule).toBeDefined();
    for (const id of ["setup", "board", "settings-view", "add-token-view", "cleanup-view", "find-control", "view-toggle", "view-back"]) {
      expect(rule[1]).toContain(`#${id}`);
    }
    expect(rule[2]).toContain("display: none");
  });

  // A first mark written in the stylesheet is painted already filled, and on a
  // fast load the bar looks frozen at a third. So the bar starts empty, and
  // the inline script slides it to the mark that the bar holds. A CSS
  // animation was tried and rejected: a step that lands while it runs makes
  // the bar jump, and a transition carries on from where the bar is.
  test("the start-up bar slides in from empty, it does not appear part-filled", () => {
    const fill = read("style.css").match(/\.boot-bar-fill\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(fill).toMatch(/\bwidth:\s*0;/);
    expect(fill).toContain("transition: width");
    expect(html).toContain('fill.style.width = bar.getAttribute("aria-valuenow") + "%"');
  });

  test("the mark the bar slides to is the first step's mark", () => {
    const at = /id="boot-bar"[^>]*aria-valuenow="(\d+)"/.exec(html)?.[1];
    expect(Number(at)).toBe(bootStepProgress(BOOT_STEPS[0].id));
  });
});

describe("what the board waits on a person for is readable (ADR 0028)", () => {
  const css = read("style.css");

  /** The value of one property inside one rule, by the rule's own braces. */
  const propertyOf = (rule, property) => {
    const at = css.indexOf(`${rule} {`);
    if (at < 0) return "";
    const body = css.slice(at, css.indexOf("}", at));
    return new RegExp(`${property}:\s*([^;]+);`).exec(body)?.[1]?.trim() ?? "";
  };

  // The ring is the whole signal. At one pixel the reader could not tell an
  // approval from a review still waiting without resting on every face.
  test("the review ring is thicker than a plain face's edge", () => {
    const plain = Number.parseFloat(propertyOf(".avatar", "border"));
    const ring = Number.parseFloat(propertyOf(".avatar[data-review]", "border-width"));
    expect(ring).toBeGreaterThanOrEqual(2);
    expect(ring).toBeGreaterThan(plain);
  });

  // A thicker ring eats into the picture, because the border is inside the
  // box. The box grows by the same amount, so every face stays one size.
  test("a ringed face is as big a face as a plain one", () => {
    const plainBox = Number.parseFloat(propertyOf(".avatar", "width"));
    const plainEdge = Number.parseFloat(propertyOf(".avatar", "border")) / 16;
    const ringedBox = Number.parseFloat(propertyOf(".avatar[data-review]", "width"));
    const ringEdge = Number.parseFloat(propertyOf(".avatar[data-review]", "border-width")) / 16;
    expect(ringedBox - 2 * ringEdge).toBeCloseTo(plainBox - 2 * plainEdge, 5);
  });
});

describe("the checks are read where a fine-grained token can read them (ADR 0037)", () => {
  // `statusCheckRollup` is the obvious field and it answers null here, with no
  // error a reader would ever see: it needs the Checks permission, and GitHub
  // offers no such permission on a fine-grained token, which is the only kind
  // this board asks for. A later pass that "simplifies" the Actions call back
  // into the query would put a dot on the page that can never light up.
  test("the query never asks for GitHub's own rollup", () => {
    expect(read("gateway.js")).not.toContain("statusCheckRollup {");
  });

  test("the checks come from the Actions API, and the token asks for it", () => {
    expect(read("gateway.js")).toContain("/actions/runs?");
    expect(REQUIRED_PERMISSIONS.map((one) => one.name)).toContain("Actions");
  });
});

describe("the projects are asked for apart, and are optional (ADR 0051)", () => {
  // `projectItems` needs the optional "Projects: read". A refusal nulls the
  // whole node it sits in, so inside the relationship query it would take
  // every parent, blocker and pull request with it, on every token without
  // the permission, and nothing would say why.
  test("the relationship query never asks for the projects", () => {
    const gateway = read("gateway.js");
    const relationships = gateway.slice(
      gateway.indexOf("const RELATIONSHIPS_QUERY"),
      gateway.indexOf("export const RELATIONSHIP_BATCH"),
    );
    expect(relationships.length).toBeGreaterThan(0);
    expect(relationships).not.toContain("projectItems");
    expect(gateway).toContain("const PROJECTS_QUERY");
  });

  // Every token made before the feature lacks it. A required permission would
  // tell each of them that something is broken.
  test("Projects stays optional", () => {
    expect(REQUIRED_PERMISSIONS.find((one) => one.name === "Projects")?.optional).toBe(true);
  });
});

describe("a sort order named in a link keeps its name (ADR 0006)", () => {
  // The chosen order travels in the address bar, so a renamed id silently
  // breaks every link anybody saved or shared.
  test("these are the orders, and an id is never renamed", () => {
    expect(SORT_OPTIONS.map((option) => option.id).sort()).toEqual([
      "created-asc",
      "created-desc",
      "field",
      "label",
      "noted-first",
      "repository",
      "smart",
      "title",
      "updated-asc",
      "updated-desc",
    ]);
  });
});

// The grouping by a field is laid over the finished smart order. Run it earlier
// and a later pass breaks the groups apart; leave it off one list and the review
// row drifts away from the columns, as it did twice before (ADR 0016, ADR 0055).
describe("the order by a field runs last, on both lists (ADR 0055)", () => {
  const source = read("app.js");

  test("the columns and the review row are both grouped, after the smart passes", () => {
    expect(source).toMatch(/groupByField\(smart, /);
    expect(source).toMatch(/groupItemsByField\(smartRow, /);
  });

  // The extra calls are the price of this one order, so no other order pays it.
  test("the linked issues are asked about only in this order (ADR 0025)", () => {
    expect(source).toMatch(/async function askLinkedFields\(\) \{\s*if \(state\.sortId !== "field"\) return;/);
  });

  test("the name of each parameter in the link is permanent", () => {
    expect(readStateFromSearch("?sort=field&by=Effort&reversed=1")).toMatchObject({
      sortId: "field",
      sortField: "Effort",
      sortReversed: true,
    });
  });
});

// A line that names another item and the card it names are drawn in different
// places, by different functions, and nothing but this test ties the two
// attributes together. Rename either and the light goes out in silence
// (ADR 0035).
describe("a reference points at a card, and the card answers (ADR 0035)", () => {
  const source = read("app.js");

  test("the card carries its key, and a reference carries the key it points at", () => {
    expect(source).toContain("card.dataset.key = item.key");
    expect(source).toContain("dataset.pointsAt");
    expect(source).toContain('.issue[data-key]');
  });

  test("the pills, the children and every link line point at something", () => {
    expect(source).toMatch(/function buildChildPill[\s\S]*pill\.dataset\.pointsAt/);
    expect(source).toMatch(/function buildChildRow[\s\S]*dataset\.pointsAt/);
    expect(source).toMatch(/function buildLinkLine[\s\S]*anchor\.dataset\.pointsAt/);
  });

  // The light is drawn by a rule in the style sheet, so a class nobody styles
  // is a light nobody sees.
  test("the style sheet draws the card it points at", () => {
    expect(read("style.css")).toContain(".issue.item-lit");
  });
});

// The badge and the light answer two questions about the same chain, and the
// board drew only the light: a stacked pull request in a column said nothing
// about which stack it was in, while the same pull request in the review row
// said it plainly (ADR 0020, ADR 0027).
describe("a card in a column says which stack it is in (ADR 0020)", () => {
  const source = read("app.js");

  test("the board works out its own badges, over the board", () => {
    expect(source).toContain("state.stackBadges = stackPositions(onBoard)");
  });

  test("a card in a column and a card nested in one both carry the badge", () => {
    expect(source).toMatch(/function buildGroupCard[\s\S]*stack: state\.stackBadges\[item\.key\]/);
    expect(source).toMatch(/function buildGroupCard[\s\S]*stack: state\.stackBadges\[child\.key\]/);
  });
});

describe("a range of days named in a link keeps its name (ADR 0034)", () => {
  // The days the last column is about travel in the address bar, so a renamed
  // preset silently breaks every "what did we finish yesterday" link anybody
  // saved, and a changed written form breaks the ones holding two dates.
  test("these are the presets, and an id is never renamed", () => {
    expect(RANGE_PRESETS.map((one) => one.id)).toEqual(["today", "yesterday", "last-7-days"]);
    expect(DEFAULT_RANGE).toBe("today");
  });

  test("two days are written one way, and only that way is read back", () => {
    expect(readRange("2026-09-15..2026-09-19")).toBe("2026-09-15..2026-09-19");
    expect(readRange("15/09/2026-19/09/2026")).toBe(DEFAULT_RANGE);
  });

  // The column asks GitHub for a different window, so the range has to reach
  // the call. Read the board file alone and this looks like a redraw.
  test("changing the range asks GitHub again", () => {
    const source = read("app.js");
    expect(source).toContain("rangeBounds(state.doneRange");
    expect(source).toMatch(/function chooseDoneRange[\s\S]*connectAll\(\{ quiet: true \}\)/);
  });
});

// Both halves of this are one line each in `app.js`, and both fail silently:
// widen the guard and an order named after a date stops giving a date order,
// drop the pass and the mark quietly becomes decoration.
describe("only the smart order moves a card the reader pushed down (ADR 0026)", () => {
  const source = read("app.js");

  test("the sink runs behind the same guard as the stack pass (ADR 0016)", () => {
    const guarded = /usesSmartOrder\(state\.sortId\)[\s\S]{0,240}sinkLowPriority/;
    expect(source).toMatch(guarded);
  });

  // The bug this caught, in the pass that added the rule: a doc comment written
  // between `.column` and `.issue[data-priority="low"]` collapsed to nothing, so
  // the rule silently became `.column .issue[...]` and a marked review card
  // never faded. Nothing failed, because CSS has no test (root ADR 0012).
  test("the faint card fades outside a column too, so the review row fades", () => {
    const selectors = [...read("style.css").matchAll(/([^{}]*data-priority[^{}]*)\{/g)].map((match) =>
      match[1].replace(/\/\*[\s\S]*?\*\//g, "").trim(),
    );
    expect(selectors.length).toBeGreaterThan(0);
    // A dark-theme guard in front is not a place, so it may stay (ADR 0024).
    const themeGuard = /^:root(:not\(\[data-theme="light"\]\)|\[data-theme="dark"\])\s+/;
    for (const selector of selectors) {
      for (const one of selector.split(",")) expect(one.trim().replace(themeGuard, "").startsWith(".issue")).toBe(true);
    }
  });

  // The bug this caught: `.issues.nested .icon-button` has the same weight as
  // `.issue[data-priority] > .icon-button` and comes later in the file, so on a
  // nested pull request with a mark the menu button stayed in the corner. The
  // flame sat on top of it, and the menu could not be opened (ADR 0044).
  test("the menu button on a nested marked card moves aside, after the nested rule", () => {
    const css = read("style.css");
    const nested = css.indexOf(".issues.nested .icon-button {");
    const moved = css.indexOf(".issues.nested .issue[data-priority] > .icon-button {");
    expect(nested).toBeGreaterThan(-1);
    expect(moved).toBeGreaterThan(nested);
  });

  // Fainter is not an order, so it is the one half that every order gets.
  test("the faint card is drawn whatever the order", () => {
    expect(source).toMatch(/data-priority/);
    const paints = source.slice(source.indexOf("card.className = \"issue\""), source.indexOf("data-priority") + 200);
    expect(paints).not.toContain("sortId");
  });
});

// The reader can choose dark on a light machine (ADR 0024). A rule written
// only inside the media query never reaches them, and the page stays half
// light: the ground is dark and the badge on it keeps its light colour.
// Nothing errors, and it is invisible unless somebody sets both the other way
// round.
describe("a dark rule reaches the reader who chose dark (ADR 0024)", () => {
  test("every dark block also answers the explicit choice", () => {
    const css = read("style.css");
    const blocks = [...css.matchAll(/@media \(prefers-color-scheme: dark\)\s*\{/g)];
    expect(blocks.length).toBeGreaterThan(0);
    for (const block of blocks) {
      // The first selector inside the block, which is what the guard sits on.
      const after = css.slice(block.index + block[0].length, block.index + block[0].length + 160);
      expect(after).toContain(':root:not([data-theme="light"])');
    }
  });

  // Each of those has a twin outside the media query, or choosing dark on a
  // dark machine would be the only way to see it.
  test("the explicit choice is answered as often as the machine is asked", () => {
    const css = read("style.css");
    const asked = [...css.matchAll(/:root:not\(\[data-theme="light"\]\)/g)].length;
    const chosen = [...css.matchAll(/:root\[data-theme="dark"\]/g)].length;
    expect(chosen).toBeGreaterThanOrEqual(asked);
  });
});

// This one really happened, and nothing caught it. `applyAutoRefresh` read
// `state.refreshId === DEFAULT_REFRESH` to mean "off", which was true only
// while the default was "off". The day the default became a real schedule, the
// line inverted: no timer on the default, and a useless timer on "off". Every
// test stayed green, because no test runs `app.js` (ADR 0025).
describe("off is not whatever the default happens to be (ADR 0025)", () => {
  test("the page asks whether the schedule is off, never whether it is the default", () => {
    const source = read("app.js");
    expect(source).not.toMatch(/refreshId\s*===\s*DEFAULT_REFRESH/);
    expect(source).toMatch(/refreshId\s*===\s*OFF/);
  });

  test("the two are different values, so the mistake is visible", () => {
    expect(OFF).not.toBe(DEFAULT_REFRESH);
  });
});

// The row shipped without this, and it was invisible because the badge is
// right: a card badged "1 of 3" sat last, and only somebody who read the badges
// noticed the order disagreed with them (ADR 0016).
describe("the review row is ordered by the same rules as a column (ADR 0016, ADR 0026)", () => {
  test("the smart order runs the stack pass on the row, not only on the board", () => {
    const source = read("app.js");
    expect(source).toMatch(/usesSmartOrder\(state\.sortId\)[\s\S]{0,160}orderItemsForMerging/);
  });

  // The row drifted away from the columns once already, one pass at a time.
  // The passes that belong to both run in both places, in the same order: the
  // stacks first, then the cards the reader raised, then the cards the reader
  // pushed down.
  test("the row sinks what the reader pushed down, exactly as a column does", () => {
    const source = read("app.js");
    expect(source).toMatch(
      /sinkLowPriorityItems\(\s*raiseHighPriorityItems\(\s*raiseReviewedBeforeItems\(\s*orderItemsForMerging/,
    );
    expect(source).toMatch(/sinkLowPriority\([\s\S]{0,160}orderStacksForMerging/);
  });

  // The reader's two marks run last, in both lists, and in this order: the
  // raise, then the sink. Their hand beats every rule, and a pushed-down base
  // still takes a raised top down with it, so a stack reads bottom first
  // (ADR 0044, ADR 0026, ADR 0016).
  test("the reader's raise runs after the rules and before the reader's sink, in both lists", () => {
    const source = read("app.js");
    expect(source.match(/raiseHighPriority\(/g) ?? []).toHaveLength(1);
    expect(source.match(/raiseHighPriorityItems\(/g) ?? []).toHaveLength(1);
    expect(source).toMatch(/sinkLowPriority\(\s*raiseHighPriority\(\s*sinkBlocked\(/);
    expect(source).toMatch(/sinkLowPriorityItems\(\s*raiseHighPriorityItems\(/);
  });

  // One pass belongs to the board alone, on purpose. The work that wants its
  // author (changes requested, then a red check, then a conflict) rises to the
  // top of its column, because a red check no longer moves a card out of its
  // column (ADR 0011). The row answers a different question, "what am I being
  // asked to read", and a broken pull request is not the one to read first. So
  // the row does not raise, and this test says so rather than leaving the next
  // reader to guess whether it was forgotten (ADR 0026).
  test("the row does not raise the work that wants its author, and that is deliberate", () => {
    const source = read("app.js");
    expect(source.match(/raiseNeedsAttention\(/g) ?? []).toHaveLength(1);
    expect(source).toMatch(/raiseNeedsAttention\([\s\S]{0,60}orderStacksForMerging/);
  });

  // A blocked card sinks below the work that can start now, on the board only.
  // The order of the passes is the decision: the attention raise, then the
  // blocked sink, then the reader's own marks, so their hand still wins
  // (ADR 0026, ADR 0044). The row holds pull requests alone, and GitHub has no
  // `blockedBy` on one.
  test("the board sinks blocked work after the attention raise", () => {
    const source = read("app.js");
    expect(source.match(/sinkBlocked\(/g) ?? []).toHaveLength(1);
    expect(source).toMatch(/sinkBlocked\(\s*raiseNeedsAttention\(/);
  });

  // The work that blocks other work climbs before the attention raise and the
  // blocked sink. Both of those keep the order handed in, so a blocker still
  // reads before what it blocks inside each half. Move this pass after the
  // sink and a blocked blocker climbs over the free work; drop it and a card
  // reads above its own blocker again (ADR 0050).
  test("the board raises blocking work first, so a blocker reads before what it blocks", () => {
    const source = read("app.js");
    expect(source.match(/raiseBlockingWork\(/g) ?? []).toHaveLength(1);
    expect(source).toMatch(/raiseNeedsAttention\(\s*raiseBlockingWork\(\s*orderStacksForMerging\(plain\)/);
  });

  // One pass belongs to the row alone, on purpose. A pull request the reader
  // reviewed before is half-done work, so it reads before a review nobody has
  // started. The board holds the reader's own work, not reviews, so it has
  // nothing to raise. The order is the decision: the stacks, then this raise,
  // then the reader's own sink, so their hand still wins (ADR 0042, ADR 0026).
  test("the row raises what the reader reviewed before, and the board does not", () => {
    const source = read("app.js");
    expect(source.match(/raiseReviewedBeforeItems\(/g) ?? []).toHaveLength(1);
    expect(source).toMatch(/raiseReviewedBeforeItems\(\s*orderItemsForMerging\(queued\),\s*reviewedBeforeKeys\(queued\)/);
  });

  // Trim this field and every review reads as a first one: nothing errors, and
  // the row quietly goes back to oldest first (ADR 0042).
  test("the query asks whether the reader reviewed each pull request before", () => {
    const query = read("gateway.js");
    expect(query).toMatch(/readerReviews: reviews\([^)]*author: \$login/);
    expect(query).toContain("COMMENTED");
  });

  // The comparator half of smart is still the date order the row is built
  // from. Only the pass is new.
  test("the row still compares by how long something has waited", () => {
    expect(reviewSortId("smart")).toBe("updated-asc");
  });
});

// Two filters over two different lists, sharing one address bar. A reader
// seeing `?assignee=octocat&reviewer=octocat` must be able to learn from the
// code, not from guesswork, that these narrow two different lists (ADR 0028).
describe("the two person filters keep their names (ADR 0009, ADR 0028)", () => {
  test("assignee narrows the review row, reviewer narrows the board", () => {
    const search = buildSearch({ assignees: ["octocat"], reviewers: ["hubot"] });
    expect(search).toContain("assignee=octocat");
    expect(search).toContain("reviewer=hubot");
    expect(readStateFromSearch(search).assignees).toEqual(["octocat"]);
    expect(readStateFromSearch(search).reviewers).toEqual(["hubot"]);
  });

  // One parameter per person, never a comma-joined value (ADR 0009).
  test("each person is their own parameter", () => {
    expect(buildSearch({ reviewers: ["a", "b"] })).toBe("?reviewer=a&reviewer=b");
  });

  test("the two names are not each other, and not one of the older five", () => {
    const names = ["view", "sort", "kind", "repo", "label", "assignee", "reviewer"];
    expect(new Set(names).size).toBe(names.length);
  });
});

describe("a filter named in a link keeps its name (ADR 0009)", () => {
  // The chosen kind travels in the address bar, so a renamed id silently
  // breaks every link anybody saved.
  test("these are the kinds, and an id is never renamed", () => {
    expect(KIND_FILTERS.map((one) => one.id)).toEqual(["all", "issue", "pull-request"]);
  });

  // `?blocking=not-blocked` is how a reader hides the work nobody can start,
  // and that link is saved (ADR 0052).
  test("these are the blocking states, and an id is never renamed", () => {
    expect(BLOCKING_FILTERS.map((one) => one.id)).toEqual(["not-blocked", "blocked", "blocking"]);
  });

  // The two ids that also name a work item's own kind. Renaming one of these
  // would break the filter and the badge on every card at the same time.
  test("the kind ids match what a work item calls itself", () => {
    expect(normalizeWorkItem({ node_id: "I_x" }).kind).toBe("issue");
    expect(normalizeWorkItem({ node_id: "P_x", pull_request: {} }).kind).toBe("pull-request");
  });
});

// A milestone pill filters the board by the milestone's name, and that name
// travels in the link like a label does (ADR 0045).
describe("a milestone named in a link keeps its name (ADR 0009, ADR 0045)", () => {
  test("the parameter is `milestone`, one per milestone", () => {
    expect(buildSearch({ milestones: ["Sprint 12", "Launch"] })).toBe("?milestone=Sprint+12&milestone=Launch");
    expect(readStateFromSearch("?milestone=Launch").milestones).toEqual(["Launch"]);
  });
});

// Everything on a card that the filter bar offers is also a press on the card:
// the milestone's name, a field value, a reviewer's face, a label and the
// repository. Labels were plain text for months while every pill beside them
// filtered, and nothing failed (ADR 0049).
describe("a card's labels and repository filter the board (ADR 0045, ADR 0049)", () => {
  test("app.js toggles every filter list the bar offers from a card", () => {
    const app = read("app.js");
    for (const list of ["repositories", "labels", "milestones", "fields", "reviewers"]) {
      expect(app).toContain(`state.${list} = toggleInList(state.${list},`);
    }
  });
});

// A filter the link carries and start-up never reads is worse than no filter:
// the board opens unfiltered, and the next change of order rewrites the link
// without it. The two person filters were lost this way, with every test green,
// until this test (ADR 0009, ADR 0028).
describe("start-up restores every filter a link carries (ADR 0009)", () => {
  test("app.js copies every list the address bar reads into the board's state", () => {
    const app = read("app.js");
    for (const name of Object.keys(readStateFromSearch(""))) {
      expect(app).toContain(`state.${name} = asked.${name};`);
    }
  });
});

// A column id is written into board.json the moment a card is moved by hand,
// so it is as permanent as a storage key (ADR 0011).
describe("a column a card was moved to keeps its name (ADR 0011)", () => {
  // The set, not the order: the order is only how they read left to right, and
  // moving one costs nothing. Renaming or dropping one strands every card that
  // was moved into it by hand.
  test("these are the columns, and an id is never renamed or dropped", () => {
    expect([...COLUMN_IDS].sort()).toEqual([
      "awaiting-review",
      "done",
      "needs-changes",
      "ongoing",
      "ready-to-merge",
      "todo",
    ]);
  });

  test("the saved document carries a map for them", () => {
    expect(RECORD_MAPS).toContain("columns");
  });
});

// A permission list written twice is a permission list that drifts. The code
// asks GitHub for the access; the page and the README only report what the code
// asks for. ADR 0005.
describe("the permission list is written once (ADR 0005)", () => {
  // The board reads GitHub and writes nothing there: the reader's half goes
  // through the shared cloud storage, with its own token (root ADR 0016).
  // Issues asked for "Read and write" from the first version, with no call that wrote. A
  // token on a page like this one should carry no access it does not use.
  test("every permission is read-only, because the board writes nothing to GitHub", () => {
    for (const permission of REQUIRED_PERMISSIONS) {
      expect(`${permission.name}: ${permission.level}`).toBe(`${permission.name}: Read-only`);
    }
    expect(Object.values(PERMISSIONS).filter((need) => /write/i.test(need))).toEqual([]);
  });

  test("the page does not spell out the permissions, it carries the slot the code fills", () => {
    const page = read("index.html");
    expect(page).toContain('class="permissions"');
    for (const permission of REQUIRED_PERMISSIONS) {
      expect(`index.html names ${permission.name}: ${page.includes(`<code>${permission.name}</code>`)}`).toBe(
        `index.html names ${permission.name}: false`,
      );
    }
    expect(page).not.toContain("Read and write");
    expect(page).not.toContain("Read-only");
  });

  // The README is read by a person setting the board up for the first time,
  // before the page can tell them anything.
  test("the README names every permission the code asks for, at the level it asks for", () => {
    const readme = read("README.md");
    for (const permission of REQUIRED_PERMISSIONS) {
      expect(`README covers ${permission.name}`).toBe(
        readme.includes(`\`${permission.name}\` → ${permission.level}`)
          ? `README covers ${permission.name}`
          : `README is MISSING ${permission.name} → ${permission.level}`,
      );
    }
  });

  // The welcome screen and Settings both explain how to make a token. One
  // `<template>`, cloned into every slot, is what stops the two drifting apart
  // (ADR 0008).
  test("the guide for making a token is written once", () => {
    const page = read("index.html");
    expect(page.match(/id="token-guide"/g).length).toBe(1);
    expect(page.match(/class="token-guide-slot"/g).length).toBeGreaterThan(1);
    expect(page.match(/class="permissions"/g).length).toBe(1);
  });

  test("the reader is offered the token page wherever a permission is named", () => {
    expect(read("index.html")).toContain("settings/personal-access-tokens");
    expect(read("README.md")).toContain("settings/personal-access-tokens");
  });
});

// Settings can hand a token back, because GitHub never will. That is a
// deliberate trade and it rests on two things that a tidying pass would remove
// without any test going red (ADR 0015).
describe("handing a token back (ADR 0015)", () => {
  test("the warning stands between the reader and a readable token", () => {
    expect(read("index.html")).toContain('id="token-warning"');
    expect(read("app.js")).toContain("askBeforeShowing");
  });

  // A token belongs in this browser and in a password manager. Writing one
  // into `board.json` would put a live credential in a GitHub repository,
  // where it is copied to every device and kept in the file's history.
  test("a backup is never written to the notes file and never sent anywhere", () => {
    expect(RECORD_MAPS).not.toContain("tokens");
    for (const name of ["gateway.js", "boardDocument.js", "legacyStorage.js"]) {
      expect(`${name} knows about backups: ${read(name).includes("Backup")}`).toBe(`${name} knows about backups: false`);
    }
  });
});

// GitHub's own links, not anything read out of a description. The moment this
// is done by reading text, it is wrong for every issue whose description is
// written differently (ADR 0010).
describe("relationships come from GitHub's graph (ADR 0010)", () => {
  test("nothing parses a description looking for a linked issue", () => {
    for (const name of sourceFiles) {
      const source = read(name);
      expect(source).not.toMatch(/\b(closes|fixes|resolves)\s*#/i);
      expect(source).not.toMatch(/body[\s\S]{0,40}match[\s\S]{0,40}#/i);
    }
  });

  test("the relationship query asks GitHub for each kind by name", () => {
    const query = read("gateway.js");
    for (const field of ["parent", "blockedBy", "closedByPullRequestsReferences", "closingIssuesReferences"]) {
      expect(query).toContain(field);
    }
  });

  // Trim either of these from the query and `askedAgain` is false on every
  // card. Nothing errors, every test that builds its own answer stays green,
  // and answered work sits in "Needs attention" for ever (ADR 0011).
  test("the query asks who is waited on and who asked for changes", () => {
    const query = read("gateway.js");
    expect(query).toContain("latestOpinionatedReviews");
    expect(query).toContain("requestedReviewer");
  });

  // Trim this and every draft reads as ready: a draft with changes requested
  // lands in "Needs attention" while its author is still working on it, and
  // every test that builds its own answer stays green (ADR 0011).
  test("the query asks whether a pull request is a draft", () => {
    const gateway = read("gateway.js");
    const query = gateway.slice(gateway.indexOf("const RELATIONSHIPS_QUERY"), gateway.indexOf("}`;", gateway.indexOf("const RELATIONSHIPS_QUERY")));
    expect(query.match(/\bisDraft\b/g)?.length).toBe(2);
  });

  // Trim either of these and "Needs attention" quietly shrinks back to reviews
  // alone: a branch that conflicts and a red check read as nothing, and every
  // test that builds its own answer stays green (ADR 0011).
  test("the query asks whether the branch merges and how the checks ended", () => {
    const query = read("gateway.js");
    expect(query).toContain("mergeable");
    expect(query).toContain("statusCheckRollup");
  });
});

describe("the page itself", () => {
  test("carries the deploy stamp block the generator looks for (root ADR 0013)", () => {
    const page = read("index.html");
    expect(page).toContain("<!-- BEGIN GENERATED:DEPLOY -->");
    expect(page).toContain("<!-- END GENERATED:DEPLOY -->");
    expect(page).toContain('id="deploy-line"');
  });
});

// An emptied note box goes away, but only once the reader has left it. A box
// that removed itself on the keystroke that emptied it would vanish under the
// cursor of a reader who cleared it to retype it (ADR 0014).
describe("an emptied note box goes when the reader leaves it (ADR 0014)", () => {
  test("the box is removed on blur, and the typing never removes it", () => {
    const builder = functionBody(read("app.js"), "function buildNoteBox(");
    expect(builder).toContain('"blur"');
    const typing = builder.slice(builder.indexOf('"input"'), builder.indexOf('"blur"'));
    expect(typing).not.toContain("remove");
  });
});

// A placeholder is written into board.json the moment the reader saves a line,
// so renaming one silently empties that part of every line they already wrote
// (ADR 0031). The same rule a column id lives under (ADR 0011).
describe("a placeholder the reader typed keeps its name (ADR 0031)", () => {
  test("these are the placeholders, and a name is never changed or dropped", () => {
    expect(PLACEHOLDERS.map((one) => one.token)).toEqual(["{N}", "{URL}", "{TITLE}", "{REPO}", "{BRANCH}"]);
  });

  // An icon id is written into board.json the moment the reader picks it. A
  // renamed id draws the plain copy icon on every line that used it.
  test("an icon id the reader picked keeps its name", () => {
    for (const id of ["copy", "link", "terminal", "message", "send", "branch", "pull-request", "bot", "eye", "check", "rocket", "star"]) {
      expect(COPY_ICONS.map((one) => one.id)).toContain(id);
    }
  });

  // The starting line is read in under this id, and a reader who edits or
  // removes it writes a record under the same id. A renamed id brings back a
  // line every reader removed (ADR 0031).
  test("the line the board starts with keeps its id", () => {
    expect(STARTING_ACTIONS.map((one) => one.id)).toEqual(["branch-name"]);
  });

  // "Copy branch name" was a fixed row once (ADR 0021). A second one beside the
  // starting line would put the branch in the menu twice.
  test("the branch is copied by a line, not by a fixed row", () => {
    expect(read("index.html")).not.toContain("menu-branch");
    expect(read("app.js")).not.toContain("menu-branch");
  });

  test("the saved document carries a map for the lines themselves", () => {
    expect(RECORD_MAPS).toContain("copyActions");
  });

  // The rule that decides which line a card offers lives in `cardMenu.js`, with
  // every other row. Three ad-hoc conditions in `app.js` is what ADR 0022 was
  // written to stop, and a fourth would start it again.
  test("app.js asks the menu module which lines a card offers", () => {
    const page = read("app.js");
    expect(page).toContain("cardMenuRows");
    expect(page).not.toContain("canFillTemplate");
  });
});

// A card lists its children and says which column each one is in. Three things
// make that true, and each of them is one edit away from being quietly untrue.
describe("a child on its parent's card (ADR 0010, ADR 0011)", () => {
  // The reader can move any card by hand, and their hand wins over the rule.
  // A badge built from `automaticColumn` would say one thing on the parent and
  // the card itself would sit somewhere else.
  test("the page asks for a column with the reader's own choice, never for the rule alone", () => {
    const page = read("app.js");
    expect(page).toContain("columnFor");
    expect(`app.js works out a column by itself: ${page.includes("automaticColumn")}`).toBe(
      "app.js works out a column by itself: false",
    );
  });

  // "Nobody asked" reads exactly like "no pull request", and one of those is a
  // state the board must not show.
  test("a state is only shown for a child the board asked GitHub about", () => {
    expect(read("app.js")).toContain("knowsAbout(state.links, child.key)");
  });

  // The GraphQL budget is points, and the points come from these two numbers.
  // Raising either one raises what every refresh costs, and nothing else on
  // the page would change (ADR 0025).
  test("the query stays the size the measured budget was measured at", () => {
    const query = read("gateway.js");
    expect(query).toContain("closedByPullRequestsReferences(first: 5, includeClosedPrs: true)");
    expect(query).toContain("subIssues(first: 20)");
  });
});

// The board draws its own tooltip, and a `title` attribute would quietly bring
// the operating system's back beside it (ADR 0033).
describe("one tooltip, and it is the board's (ADR 0033)", () => {
  test("no module writes a title attribute, and the tab keeps its own", () => {
    for (const name of sourceFiles) {
      const source = read(name);
      const written = [...source.matchAll(/(\w+)\.title\s*=(?!=)/g)].map((found) => found[1]);
      expect(`${name} writes title on: ${written.filter((one) => one !== "document").join(", ")}`).toBe(
        `${name} writes title on: `,
      );
    }
    expect(read("app.js")).toContain("document.title = tabTitle");
  });

  test("the page carries no title attribute either", () => {
    expect(read("index.html")).not.toMatch(/\stitle="/);
  });

  // In the top layer, like the card menu, or the columns would clip it as they
  // scroll (ADR 0012).
  test("the tooltip is a popover, and a manual one so it never closes the menu", () => {
    expect(read("index.html")).toMatch(/id="tooltip"[^>]*popover="manual"/);
  });
});

describe("a search hides cards and nothing else (ADR 0038)", () => {
  // A board that opens from a saved link with one card on it looks broken, and
  // the reader would not know why the rest is gone.
  test("the link never carries the search", () => {
    expect(buildSearch({ findText: "312" })).toBe(buildSearch({}));
    expect(read("urlState.js")).not.toMatch(/find/i);
  });

  // The tab and the badges count the board. Finding one card must not turn the
  // tab into "(1)", which reads as "one thing waits for you".
  test("the counts are taken from the lists before the search narrows them", () => {
    const render = functionBody(read("app.js"), "function renderBoard(");
    const counting = render.slice(render.indexOf("const keysByArea"), render.indexOf("countingSettings()"));
    expect(counting).toContain("waiting");
    expect(counting).not.toMatch(/\bfound\b|shownBoard/);
  });

  // The search runs over GitHub's answer already in memory. A call per key
  // would spend the search budget of 30 a minute in one word (ADR 0025).
  // The reader asked for a loose search by default: any case, part of a word,
  // part of a number. The two presses start off, and nothing turns them on.
  test("match case and whole word start off", () => {
    expect(read("app.js")).toMatch(/findMatchCase: false,\s*findWholeWord: false,/);
    expect(read("index.html")).toMatch(/id="find-match-case"[^>]*aria-pressed="false"/);
    expect(read("index.html")).toMatch(/id="find-whole-word"[^>]*aria-pressed="false"/);
  });

  test("the search module asks nothing of the network and stores nothing", () => {
    const source = read("boardSearch.js");
    expect(source).not.toMatch(/fetch|import /);
  });
});

describe("a token that found nothing says it may wait for approval (ADR 0041)", () => {
  const app = read("app.js");

  // Every call a pending token makes answers 200, so the board is empty and
  // nothing errors. Drop the question and the reader is back to an empty board
  // with no route to the cause, which is the failure this decision fixed.
  test("the read asks about approval, and only for a token that found nothing", () => {
    const body = functionBody(app, "async function inspectToken(");
    expect(body).toContain("shouldAskAboutApproval(");
    expect(body).toContain('onStep("approval")');
  });

  // On an empty board only, a reader whose personal token finds work would
  // never see it, and that reader is the usual case.
  test("the callout is drawn on every board, not only on an empty one", () => {
    expect(functionBody(app, "function renderBoard(")).toContain("renderApproval()");
    expect(read("index.html")).toMatch(/<div id="token-approval"[^>]*\shidden>/);
  });
});

describe("the suggested cleanup deletes nothing it cannot prove, and asks only when opened (ADR 0043)", () => {
  const app = read("app.js");

  // The cleanup asks GitHub about every note, which is a call per token per
  // hundred notes. On the refresh path that would multiply by the schedule
  // (ADR 0025); opened by hand it costs once.
  test("the refresh never asks about the notes", () => {
    expect(functionBody(app, "async function connectAll(")).not.toContain("fetchItemStates");
    expect(functionBody(app, "async function inspectToken(")).not.toContain("fetchItemStates");
  });

  // A deleted note keeps its key, or the other device's older copy comes back
  // on the next merge (ADR 0002). `deleteNotes` is the one way the cleanup
  // writes a note.
  test("the cleanup empties a note through deleteNotes, never by removing its key", () => {
    expect(app).toContain("deleteNotes(");
    expect(read("cleanup.js")).not.toMatch(/\bdelete\s+\w+\[/);
  });

  test("the reader's choice to keep a note travels in the board file", () => {
    expect(RECORD_MAPS).toContain("cleanup");
  });
});

// ADR 0047: which parts of a card the reader sees is theirs, and follows them.
describe("the parts of a card", () => {
  // In `board.json`, never in `localStorage`: a choice made on the laptop has
  // to be there on the desktop, exactly like the colours (ADR 0024).
  test("the reader's choice travels in the board file, in a map of its own", () => {
    expect(RECORD_MAPS).toContain("cardParts");
  });

  // A switch the card ignores looks finished and does nothing. Every part is
  // asked about by name where the card is built.
  test("the card asks about every part before it draws it", () => {
    const app = read("app.js");
    for (const part of ["people", "labels", "milestone", "fields", "links", "children"]) {
      expect(app).toContain(`shows("${part}")`);
    }
  });
});

// ADR 0048: Settings is split into sections, and its search reads a written list.
describe("the sections of Settings", () => {
  const html = read("index.html");
  const app = read("app.js");

  // The search finds a setting in the list and scrolls to the row that carries
  // its id. A row renamed on one side and not the other is a result that goes
  // nowhere, and nothing errors.
  test("every setting the search can find is a row on the page, and every row is findable", () => {
    const onPage = [...html.matchAll(/data-setting="([^"]+)"/g)].map((match) => match[1]);
    expect([...onPage].sort()).toEqual(SETTINGS_ENTRIES.map((entry) => entry.id).sort());
  });

  // Every section is a pane, and every pane starts hidden, so the page never
  // flashes all five at once before app.js picks one (ADR 0036).
  test("every section has one pane, and it starts hidden", () => {
    for (const section of SETTINGS_SECTIONS) {
      const pane = new RegExp(`<div class="card settings-pane" data-section="${section.id}" hidden>`);
      expect(pane.test(html)).toBe(true);
    }
    expect([...html.matchAll(/data-section="/g)].length).toBe(SETTINGS_SECTIONS.length);
  });

  // Proving every permission costs one call each per token. It runs when the
  // reader opens the tokens, not when they come to change a colour.
  test("the permissions are checked only when the tokens section opens", () => {
    expect(app).toMatch(/section === "tokens"[^\n]*\n?[^\n]*checkEveryToken\(\)/);
  });

  // The count is announced, never the list (WCAG 4.1.3); the status line is
  // on the page from the start, empty, so a screen reader is listening to it.
  test("the search announces a count from a status line the page already has", () => {
    expect(html).toMatch(/id="settings-find-status"[^>]*role="status"/);
  });
});

// This one really happened. `.issues` is a grid, and a grid track with no size
// is as wide as the widest thing in it that cannot wrap. One long label, field
// value or milestone name on one card widened every card in that column, and
// the cards spilled over the next column. Nothing errors, and it shows only
// with somebody's real labels (ADR 0018).
// The browser's own scroll bars are thick grey slabs with arrow buttons on
// Windows, and they sat under the review row and the columns in a page that
// is otherwise all soft greys. The page draws thin ones in its own colours,
// once, for every scrolling part, in both themes (ADR 0004).
describe("the scroll bars are the page's own (ADR 0004)", () => {
  const css = read("style.css");

  test("every scrolling part draws a thin bar in the foreground colour", () => {
    const all = css.match(/\n\*\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(all).toContain("scrollbar-width: thin");
    const root = css.match(/\n:root\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(root).toMatch(/scrollbar-color: hsl\(var\(--foreground\) \/ [0-9.]+\) transparent/);
  });

  // Safari reads neither property, only the older pseudo-elements.
  test("a browser without scrollbar-color gets the same bar", () => {
    expect(css).toContain("@supports not (scrollbar-color: auto)");
    expect(css).toContain("::-webkit-scrollbar-thumb");
  });
});

describe("a card is never wider than its column (ADR 0018)", () => {
  const css = read("style.css");

  test("the list of cards gives its one track the column's width and no more", () => {
    const rule = css.match(/\n\.issues\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(rule).toContain("grid-template-columns: minmax(0, 1fr)");
  });

  // The review row is an `.issues` list too, but it lays its cards out
  // sideways, one auto-sized column each. The one track above became its first
  // column: it squeezed the first card to a sliver, the sliver grew hundreds of
  // pixels tall, and every card in the row stretched to match (ADR 0013).
  test("the review row has no column of its own, only one per card", () => {
    const rule = css.match(/\n\.issues\.reviews-list\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(rule).toContain("grid-template-columns: none");
  });

  // A scrolling row clips on every side, so the room a card lifts into on
  // hover, and the ring a lit stack draws round it, is padded into the row.
  // That padding once sat on `.reviews-list`, and the later `.issues` rule
  // and `.reviews .issues` rule set it back to 0: a hovered stacked card lost
  // its top border, and nothing failed. The room lives in a rule that wins
  // on both counts, written after both of them.
  test("the review row keeps room for a lifted card, after the rules that reset it", () => {
    const at = (pattern) => css.search(pattern);
    const room = css.match(/\n\.reviews \.issues\.reviews-list\s*\{([^}]*)\}/);
    expect(room?.[1] ?? "").toContain("padding:");
    expect(room?.[1] ?? "").toContain("margin:");
    expect(at(/\n\.reviews \.issues\.reviews-list\s*\{/)).toBeGreaterThan(at(/\n\.issues\s*\{/));
    expect(at(/\n\.reviews \.issues\.reviews-list\s*\{/)).toBeGreaterThan(
      at(/\n\.column \.issues,\n\.reviews \.issues\s*\{/),
    );
  });

  // Fitting the card is half of it: a pill or a word wider than the card then
  // spills out of the card instead, so each one must be able to break.
  test("a pill and a title on a card can break to fit it", () => {
    const pill = css.match(/\n\.issue \.badge\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(pill).toContain("max-width: 100%");
    expect(pill).toContain("white-space: normal");
    const title = [...css.matchAll(/\n\.issue-title\s*\{([^}]*)\}/g)].map((match) => match[1]).join("");
    expect(title).toContain("overflow-wrap: anywhere");
  });

  // This one really happened too. A milestone name that broke onto two lines
  // made the pill two lines tall, but `.badge` centres its children, so the
  // share half stayed one line tall. Its green fill and its hover colour
  // covered a strip in the middle of the pill, not the whole half (ADR 0045).
  test("both halves of a milestone pill fill its full height", () => {
    const rule = css.match(/\n\.badge-milestone\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(rule).toContain("align-items: stretch");
  });
});

describe("the snackbar speaks on every screen (ADR 0004)", () => {
  // It sat inside the board view, so a copy, a removed token or a deleted
  // note in Settings or the cleanup was confirmed on a hidden element, and
  // the reader saw nothing. Outside every view, it is seen wherever the
  // reader is.
  test("the snackbar is outside every view", () => {
    const html = read("index.html");
    const status = html.indexOf('id="board-status"');
    expect(status).toBeGreaterThan(-1);
    expect(status).toBeGreaterThan(html.indexOf("</main>"));
  });

  // A copy closes the menu or changes only the button's word, so a copy
  // that works confirms itself in the snackbar too (ADR 0021).
  test("a copy that works says so", () => {
    const app = read("app.js");
    expect(app).toMatch(/writeText\(filled\);\s*setStatus\(copiedStatus\(filled\)/);
    expect(app).toMatch(/writeText\(text\);\s*setStatus\(said/);
  });
});

// The filters run before the pull requests nest in their issue cards. Called
// item by item, they drop the pull request from a card whose issue passed a
// project filter, and nothing fails (ADR 0054).
describe("an issue and its pull request pass the filters together (ADR 0054)", () => {
  test("the board filters through filterBoardItems, never filterWorkItems alone", () => {
    const app = read("app.js");
    expect(app).toContain("filterBoardItems(state.items, state)");
    expect(app).not.toMatch(/filterWorkItems\(/);
  });
});

describe("a scheduled read touches nothing the reader is doing (ADR 0025)", () => {
  const app = read("app.js");
  const connect = functionBody(app, "async function connectAll(");

  // `showView` on Settings proves every permission of every token, and on the
  // cleanup it asks GitHub about every note. A quiet read that called it paid
  // for both every minute (ADR 0005, ADR 0043, ADR 0048).
  test("a quiet read never opens the view again", () => {
    const calls = [...connect.matchAll(/^(.*)showView\(/gm)].map((match) => match[1].trim());
    expect(calls).toEqual(["", "if (!quiet)"]);
    expect(connect.indexOf("showView(")).toBeGreaterThan(connect.indexOf("if (!quiet) {"));
  });

  // The entry a read started with is old by the time the read ends. Written
  // back whole, it undid a name typed while the read ran.
  test("a read writes back only what it learned about a token", () => {
    expect(connect).toContain("const { owners, itemCount } = result.entry;");
    expect(connect).not.toMatch(/updateToken\([^)]*result\.entry\)/);
  });

  // A removed token, a new range or a sign-out starts over while a read is
  // still out. The old read can end last, and must then write nothing.
  test("a read that another one replaced writes nothing", () => {
    expect(connect).toContain("const turn = ++readTurn;");
    const answered = connect.indexOf("if (turn !== readTurn) return;", connect.indexOf("await Promise.all("));
    expect(answered).toBeGreaterThan(-1);
    expect(answered).toBeLessThan(connect.indexOf("state.tokens = updateToken("));
    expect(connect.slice(connect.indexOf("} finally {"))).toContain("if (turn === readTurn)");
    expect(functionBody(app, "function signOut(")).toContain("readTurn += 1;");
  });

  // "Note removed ... Undo" was wiped a second later by the save it caused,
  // because a save that worked cleared the line whatever the line said.
  test("a read and a save take back only their own status line", () => {
    expect(app).not.toMatch(/setStatus\(sync\.state/);
    expect(connect).not.toContain('setStatus("")');
  });

  // Removing a token says "Token removed ..." and reads again at once, and the
  // read's own line covered it before anybody could see it.
  test("a read does not cover a confirmation or a save that fails", () => {
    expect(connect).toContain('if (statusPassing === null && statusOwner !== "save") setStatus("Reading GitHub..."');
  });

  // The cards are rebuilt when a read or another device's save lands. The box
  // being typed in goes with them, so the cursor has to be put back.
  test("a redraw gives the cursor back to the note being written", () => {
    const body = functionBody(app, "function renderBoard(");
    expect(body.indexOf("noteBeingWritten()")).toBeLessThan(body.indexOf("replaceChildren("));
    expect(body).toContain("resumeWriting(");
  });
});

describe("a search sets every filter aside (ADR 0038)", () => {
  test("each filter group that a search skips fades", () => {
    const body = functionBody(read("app.js"), "function renderBoard(");
    for (const id of ["board-filters", "assignee-group", "review-draft-group", "review-approval-group"]) {
      expect(body).toContain(`element("${id}").classList.toggle("filters-set-aside"`);
    }
  });
});

describe("an edited copy line starts from the stored line (ADR 0031)", () => {
  // The row keeps the line as it was drawn. Spreading that copy into a write
  // put the old name back when the reader typed in the other box.
  test("no edit writes the line the row was drawn with", () => {
    expect(read("app.js")).not.toContain("{ ...action,");
  });
});

describe("a failed read keeps the last good answer (ADR 0056)", () => {
  const app = read("app.js");
  const connect = functionBody(app, "async function connectAll(");

  test("every token's answer goes through the module that keeps it", () => {
    expect(connect).toContain("keepLastAnswers(");
    expect(functionBody(app, "function signOut(")).toContain("state.lastAnswers = new Map();");
  });

  // "Refreshed just now" over a read that never reached GitHub was not true.
  test("the time on the page moves only when GitHub answered", () => {
    expect(connect).toMatch(/if \(heard\) \{\s*state\.lastReadAt = Date\.now\(\);/);
    expect(connect).toContain("state.lastAskedAt = Date.now();");
    expect(functionBody(app, "function tickRefresh(")).toContain("lastAt: state.lastAskedAt");
  });

  test("every GraphQL answer is checked for a failure that says 200", () => {
    const gateway = read("gateway.js");
    expect(gateway.match(/"\/graphql"/g)).toHaveLength(1);
    expect(functionBody(gateway, "async function graph(")).toContain("readGraphAnswer(");
  });
});

describe("a redraw takes nothing from the reader's hands", () => {
  const app = read("app.js");

  // Every list here is rebuilt whole, and the control that had the keyboard
  // goes with it: a press on a filter sent the keyboard back to the page's top.
  test("every list that is rebuilt gives the keyboard its place back", () => {
    for (const name of ["renderBoard", "renderFilters", "renderTokenList", "renderAppearance", "renderCopyActions", "renderCounting", "renderCardParts", "renderThemeSwitch"]) {
      const body = functionBody(app, `function ${name}(`);
      expect(body).toContain("const place = markPlace();");
      expect(body).toContain("returnToPlace(place);");
    }
  });

  test("the open checks of a token stay open", () => {
    expect(functionBody(app, "function renderTokenList(")).toContain("details.token-checks[open]");
  });
});

describe("a message shows on the screen that caused it", () => {
  const app = read("app.js");
  const html = read("index.html");

  // Both went to a line on another screen, so the press looked dead.
  test("the welcome screen and the copy lines have a line of their own", () => {
    expect(html.slice(html.indexOf('id="setup"'), html.indexOf('id="board"'))).toContain('id="setup-notice"');
    const lines = html.slice(html.indexOf('data-section="copy-lines"'), html.indexOf('id="add-token-view"'));
    expect(lines).toContain('id="copy-line-notice"');
    expect(app).toContain('showNotice("copy-line-notice", "A line needs something');
    expect(functionBody(app, "function connectPastedToken(")).not.toContain('"add-token-notice"');
    expect(functionBody(app, "function restoreBackup(")).not.toContain('"add-token-notice"');
  });
});

describe("the menu opens the columns, and a press never shuts them (ADR 0012)", () => {
  // The pointer opens the list on its way to the press, so a press that
  // toggles closes what the reader asked for.
  test("the press on Move to only opens", () => {
    expect(read("app.js")).toContain('move.setAttribute("popovertargetaction", "show");');
  });
});

describe("a read does not prove every permission again (ADR 0005, ADR 0048)", () => {
  // Opening Settings by its link ran the whole check three times.
  test("the view a read opens asks nothing about the tokens", () => {
    const connect = functionBody(read("app.js"), "async function connectAll(");
    const calls = connect.match(/showView\([^;]*;/g);
    expect(calls).toHaveLength(2);
    for (const call of calls) expect(call).toContain("prove: false");
  });
});

describe("a note is never cut off (ADR 0014)", () => {
  const app = read("app.js");

  // A hidden box measures nothing. A board drawn behind the start-up screen or
  // behind Settings set every note to no height, and showed half a line.
  test("the notes are measured again when the board comes into view", () => {
    for (const name of ["renderBoard", "finishBoot", "showView"]) {
      expect(functionBody(app, `function ${name}(`)).toContain("fitNotes();");
    }
  });
});
