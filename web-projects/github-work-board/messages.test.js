import { describe, expect, test } from "bun:test";
import {
  MESSAGES,
  describeCleanup,
  escapeHtml,
  joinWithAnd,
  describeLastRefresh,
  describeOpened,
  keptCardsNote,
  describeFinished,
  describeWorkKind,
  describeReading,
  movedByHandTip,
  noteMenuLabel,
  noteRemovedStatus,
  copiedStatus,
  tokenCopiedStatus,
  backupCopiedStatus,
  tokenRemovedStatus,
  copyLineAddedStatus,
  copyLineRemovedStatus,
  notesDeletedStatus,
  noteKeptStatus,
  cardMovedStatus,
  priorityStatus,
  organisationSavedStatus,
  storageTokenStatus,
  describeMatches,
  priorityMarkTip,
  priorityMenuLabel,
  say,
  sayAwaitingApproval,
  snackbarHoldMs,
  sayEmptyBoard,
  summariseChecks,
  BOOT_STEPS,
  bootStepProgress,
  bootStepWords,
} from "./messages.js";
import { READ_DRAWING, READ_STEPS } from "./readProgress.js";

describe("summariseChecks", () => {
  const ok = (label) => ({ label, ok: true, detail: "fine" });
  const bad = (label) => ({ label, ok: false, detail: "not fine" });

  // The line on the folded row. It has to answer "do I need to open this?"
  // on its own, because a reader who has to unfold every token to find the
  // broken one is not being helped by the folding.
  test("says everything passed when everything did", () => {
    expect(summariseChecks([ok("Sign in"), ok("Work"), ok("Notes")])).toBe("All 3 checks passed");
  });

  test("names the one that failed, because one is the common case", () => {
    expect(summariseChecks([ok("Sign in"), ok("Work"), bad("Notes")])).toBe("Notes did not pass");
  });

  test("counts them when more than one failed", () => {
    expect(summariseChecks([ok("Sign in"), bad("Work"), bad("Notes")])).toBe("2 of 3 checks did not pass");
  });

  // An optional permission the token goes without is not a failure, and it
  // must not fold the row open as trouble (ADR 0051).
  test("leaves out an optional permission the token goes without", () => {
    const off = { label: "Projects", ok: false, skipped: true, detail: "Not granted." };
    expect(summariseChecks([ok("Sign in"), ok("Work"), off])).toBe("All 2 checks passed");
    expect(summariseChecks([ok("Sign in"), bad("Work"), off])).toBe("Work did not pass");
  });

  test("says so when there is nothing to show", () => {
    expect(summariseChecks([])).toBe("Not connected yet");
    expect(summariseChecks(null)).toBe("Not connected yet");
  });

  test("never throws, whatever it is handed", () => {
    expect(typeof summariseChecks([null, 7, { ok: true }])).toBe("string");
  });
});

describe("noteMenuLabel", () => {
  test("offers to add the first note, and to edit one that is there", () => {
    expect(noteMenuLabel("")).toBe("Add note");
    expect(noteMenuLabel("   ")).toBe("Add note");
    expect(noteMenuLabel("look at the rate limit")).toBe("Edit note");
  });

  test("never throws, whatever it is handed", () => {
    expect(noteMenuLabel(null)).toBe("Add note");
    expect(noteMenuLabel(7)).toBe("Add note");
  });
});

describe("joinWithAnd", () => {
  test("reads a list the way a person says it", () => {
    expect(joinWithAnd(["guplem"])).toBe("guplem");
    expect(joinWithAnd(["guplem", "Galtea-AI"])).toBe("guplem and Galtea-AI");
    expect(joinWithAnd(["a", "b", "c"])).toBe("a, b and c");
  });

  test("answers with nothing for nothing", () => {
    expect(joinWithAnd([])).toBe("");
    expect(joinWithAnd(null)).toBe("");
    expect(joinWithAnd(["", null, "a"])).toBe("a");
  });
});

describe("sayEmptyBoard", () => {
  // "Nothing is assigned to you" is a lie when the truth is "your token cannot
  // see the organisation your work lives in". The sentence has to say how far
  // the board can actually see.
  test("says how many tokens are in use and what they reach", () => {
    const sentence = sayEmptyBoard({ tokenCount: 2, owners: ["guplem", "Galtea-AI"] });
    expect(sentence).toContain("2 tokens");
    expect(sentence).toContain("guplem and Galtea-AI");
  });

  test("counts one token in the singular", () => {
    expect(sayEmptyBoard({ tokenCount: 1, owners: ["guplem"] })).toContain("1 token,");
  });

  test("says plainly when the tokens reached nowhere at all", () => {
    expect(sayEmptyBoard({ tokenCount: 1, owners: [] })).toContain("no repository");
  });

  test("never throws, whatever it is handed", () => {
    expect(typeof sayEmptyBoard()).toBe("string");
    expect(sayEmptyBoard({ tokenCount: 0 })).toContain("No token");
  });
});

describe("sayAwaitingApproval", () => {
  // The board cannot be sure: GitHub has no call that says "pending". So every
  // sentence says "may", and says what the board saw that made it ask (ADR 0041).
  test("names the token and the organisation when the board knows it", () => {
    const said = sayAwaitingApproval({ tokenName: "Work", organisation: "Galtea-AI" });
    expect(said.title).toBe("Work may be waiting for Galtea-AI to approve it");
    expect(said.detail).toContain("no private repository");
    expect(said.detail).toContain("public data");
    expect(said.next).toContain("an owner of Galtea-AI");
  });

  test("asks for the organisation when the board does not know it", () => {
    const said = sayAwaitingApproval({ tokenName: "Token 2", organisation: "" });
    expect(said.title).toBe("Token 2 may be waiting for an organisation to approve it");
    expect(said.next).toContain("Type the organisation");
  });

  test("never throws, whatever it is handed", () => {
    expect(typeof sayAwaitingApproval().title).toBe("string");
    expect(sayAwaitingApproval().title).toContain("This token");
  });
});

describe("say", () => {
  test("puts the parameters into the sentence", () => {
    expect(say("ui.deployed", { date: "17 September 2026", pr: "#120" })).toBe(
      "Deployed 17 September 2026 by pull request #120.",
    );
  });

  test("answers with the key when the message is missing, so nothing goes blank", () => {
    expect(say("ui.notAMessage")).toBe("ui.notAMessage");
  });

  test("leaves a placeholder alone when its value was not given", () => {
    expect(say("ui.deployed", { date: "today" })).toContain("{pr}");
  });

  test("every message the deploy line needs exists", () => {
    for (const key of ["ui.deployed", "ui.deployedUnknown", "ui.deployHistory"]) {
      expect(typeof MESSAGES[key]).toBe("string");
    }
  });
});

describe("escapeHtml", () => {
  // The page shows issue titles and note text that came from other people.
  // This is the only thing standing between that text and the token in storage.
  test("neutralises every character that can open a tag or an attribute", () => {
    expect(escapeHtml('<img src=x onerror="steal()">')).toBe(
      "&lt;img src=x onerror=&quot;steal()&quot;&gt;",
    );
    expect(escapeHtml("a & b")).toBe("a &amp; b");
    expect(escapeHtml("it's")).toBe("it&#39;s");
  });

  test("escapes the ampersand first, so an escape is not double-read", () => {
    expect(escapeHtml("&lt;")).toBe("&amp;lt;");
  });

  test("answers with an empty string for anything that is not text", () => {
    expect(escapeHtml(null)).toBe("");
    expect(escapeHtml(undefined)).toBe("");
    expect(escapeHtml(7)).toBe("7");
  });
});

// The status line is far from the card, so it names the card whose note went
// away, and says how to write one again (ADR 0014).
describe("describeMatches", () => {
  test("counts the cards a search left, in words", () => {
    expect(describeMatches(0)).toBe("No match");
    expect(describeMatches(1)).toBe("1 match");
    expect(describeMatches(4)).toBe("4 matches");
  });

  test("says nothing for a count it cannot read", () => {
    expect(describeMatches(-1)).toBe("");
    expect(describeMatches("3")).toBe("");
  });
});

describe("noteRemovedStatus", () => {
  // The line carries an "Undo" press, so it names the card and stops there.
  test("names the card, in one short sentence", () => {
    expect(noteRemovedStatus({ repository: "me/work", number: 87 })).toBe("Note removed from me/work #87.");
  });

  test("still says something for a card with no name", () => {
    expect(noteRemovedStatus(null).length).toBeGreaterThan(0);
  });
});

describe("priorityMenuLabel", () => {
  // A row names the priority it sets. The menu offers the two the card is
  // not in, so each label must say where the card goes (ADR 0044).
  test("names the priority each row sets", () => {
    expect(priorityMenuLabel("high")).toBe("High priority");
    expect(priorityMenuLabel("normal")).toBe("Normal priority");
    expect(priorityMenuLabel("low")).toBe("Not a priority");
  });

  test("anything it does not know is the ordinary priority", () => {
    expect(priorityMenuLabel("")).toBe("Normal priority");
    expect(priorityMenuLabel(null)).toBe("Normal priority");
  });
});

// The mark in the corner of a card says what the reader's own mark does when
// the pointer rests on it. Only the two marks the reader set draw one; an
// ordinary card has no mark and so no words (ADR 0026, ADR 0044).
describe("priorityMarkTip", () => {
  test("a raised card and a pushed-down card each say what the mark does", () => {
    expect(priorityMarkTip("high")).toContain("high priority");
    expect(priorityMarkTip("low")).toContain("not a priority");
    expect(priorityMarkTip("high")).not.toBe(priorityMarkTip("low"));
  });

  test("an ordinary card has no mark, so nothing to say", () => {
    expect(priorityMarkTip("normal")).toBe("");
    expect(priorityMarkTip("urgent")).toBe("");
  });
});

// The dot on a card moved by hand. It names both columns, so the reader sees
// what the move overrides without opening the menu (ADR 0011).
describe("movedByHandTip", () => {
  test("names the column the reader chose and the one the rules would choose", () => {
    const said = movedByHandTip("Ongoing", "To do");
    expect(said).toContain("Ongoing");
    expect(said).toContain("To do");
    // The words of the menu row that does it, or the reader looks for a choice
    // the menu does not have.
    expect(said).toContain("Hand back to the rules");
  });

  test("says so when the rules would put the card in the same place", () => {
    expect(movedByHandTip("Ongoing", "Ongoing")).toContain("same column");
  });

  // The orange dot says the move is not needed, so the words must say why.
  test("says the move is not needed when the rules agree", () => {
    expect(movedByHandTip("Ongoing", "Ongoing")).toContain("not needed");
    expect(movedByHandTip("Ongoing", "To do")).not.toContain("not needed");
  });
});

describe("describeReading says what the busy refresh button is waiting on (ADR 0039, ADR 0040)", () => {
  test("every step of a read has its own words", () => {
    const said = READ_STEPS.map((step) => describeReading({ step, waiting: [], tokenCount: 1 }));
    for (const line of said) expect(line.length).toBeGreaterThan(0);
    expect(new Set(said).size).toBe(READ_STEPS.length);
  });

  test("the last step is drawing the board, not asking GitHub", () => {
    expect(describeReading({ step: READ_DRAWING, waiting: [], tokenCount: 1 })).toBe("Drawing the board");
  });

  // One token needs no name: there is nothing to tell it apart from.
  test("with one token, the line names the step alone", () => {
    expect(describeReading({ step: "open-work", waiting: [{ index: 0, name: "Work" }], tokenCount: 1 })).toBe(
      "Reading your open issues and pull requests",
    );
  });

  // The tokens read at the same time, so when one is left on a step the line
  // names the token that the board still waits on.
  test("with one token still waiting, the line names it and where it sits", () => {
    expect(describeReading({ step: "reviews", waiting: [{ index: 1, name: "Acme" }], tokenCount: 3 })).toBe(
      "Reading the reviews waiting for you, with Acme (token 2 of 3)",
    );
  });

  test("a token with no name is called by its place", () => {
    expect(describeReading({ step: "reviews", waiting: [{ index: 1, name: " " }], tokenCount: 2 })).toBe(
      "Reading the reviews waiting for you, with token 2 of 2",
    );
  });

  // A list of names would not fit in the tooltip, so the line counts them.
  test("with several tokens still waiting, the line counts them", () => {
    const waiting = [
      { index: 0, name: "Mine" },
      { index: 2, name: "Acme" },
    ];
    expect(describeReading({ step: "checks", waiting, tokenCount: 3 })).toBe(
      "Reading the checks on your pull requests, with 2 of 3 tokens",
    );
  });

  // A step nobody knows must not leave the tooltip blank.
  test("a step nobody knows still says the board is reading", () => {
    expect(describeReading({ step: "nonsense", waiting: [], tokenCount: 1 })).toBe("Reading GitHub");
  });
});

describe("describeLastRefresh", () => {
  const at = (ms) => 1_000_000 + ms;
  const now = at(0);

  // The button says when the board last heard from GitHub, so the reader can
  // tell a quiet morning from a board that stopped asking (ADR 0029).
  test("says how long ago in the largest whole unit", () => {
    expect(describeLastRefresh(at(-3_000), now)).toBe("Refreshed just now");
    expect(describeLastRefresh(at(-34_000), now)).toBe("Refreshed 34 seconds ago");
    expect(describeLastRefresh(at(-60_000), now)).toBe("Refreshed 1 minute ago");
    expect(describeLastRefresh(at(-5 * 60_000), now)).toBe("Refreshed 5 minutes ago");
    expect(describeLastRefresh(at(-60 * 60_000), now)).toBe("Refreshed 1 hour ago");
    expect(describeLastRefresh(at(-3 * 60 * 60_000), now)).toBe("Refreshed 3 hours ago");
    expect(describeLastRefresh(at(-26 * 60 * 60_000), now)).toBe("Refreshed 1 day ago");
  });

  // "1 seconds ago" reads as a machine wrote it.
  test("one of anything is not plural", () => {
    expect(describeLastRefresh(at(-1 * 60_000), now)).toBe("Refreshed 1 minute ago");
    expect(describeLastRefresh(at(-2 * 60_000), now)).toBe("Refreshed 2 minutes ago");
  });

  // Under ten seconds, a number is noise: the reader pressed it a moment ago
  // and knows that.
  test("the first few seconds are just now", () => {
    expect(describeLastRefresh(at(-1), now)).toBe("Refreshed just now");
    expect(describeLastRefresh(at(-9_000), now)).toBe("Refreshed just now");
    expect(describeLastRefresh(at(-10_000), now)).toBe("Refreshed 10 seconds ago");
  });

  test("a board that has not read yet says so", () => {
    expect(describeLastRefresh(null, now)).toBe("Not refreshed yet");
    expect(describeLastRefresh(undefined, now)).toBe("Not refreshed yet");
    expect(describeLastRefresh("soon", now)).toBe("Not refreshed yet");
  });

  // A machine whose clock moved backwards must not say "refreshed in 4 hours".
  test("a clock that went backwards reads as just now", () => {
    expect(describeLastRefresh(at(5_000), now)).toBe("Refreshed just now");
  });
});

describe("the start-up screen says what it is doing (ADR 0036)", () => {
  // The page paints before it runs a line of its own code, so the first step is
  // written in `index.html` and the rest are set from here. The words live in
  // one place all the same.
  test("these are the steps, in the order they happen", () => {
    expect(BOOT_STEPS.map((one) => one.id)).toEqual(["code", "saved", "board"]);
    for (const step of BOOT_STEPS) expect(step.words.length).toBeGreaterThan(0);
  });

  test("each step says what is happening, and never nothing", () => {
    expect(bootStepWords("code")).toBe(BOOT_STEPS[0].words);
    expect(bootStepWords("board")).toBe(BOOT_STEPS[2].words);
    // A step nobody knows must not leave the line blank: a blank line and a
    // broken feature look the same.
    expect(bootStepWords("nonsense")).toBe(BOOT_STEPS[0].words);
  });

  // The bar only ever goes forward, and it is never empty: a bar at zero reads
  // as a page that has not started.
  test("the bar fills step by step, and ends full", () => {
    const filled = BOOT_STEPS.map((one) => bootStepProgress(one.id));
    expect(filled[0]).toBeGreaterThan(0);
    expect(filled).toEqual([...filled].sort((a, b) => a - b));
    expect(filled.at(-1)).toBe(100);
    expect(bootStepProgress("nonsense")).toBe(filled[0]);
  });
});

describe("summariseChecks with a check nothing could prove", () => {
  const ok = { label: "One", ok: true };
  const bad = { label: "Two", ok: false };
  // A check the board had nothing to run against is not a pass and not a
  // failure: the reader has no pull request with checks on it yet, so the board
  // cannot honestly say either (ADR 0005).
  const unknown = { label: "Three", ok: null };

  test("a check nothing proved is counted apart from the passes", () => {
    expect(summariseChecks([ok, ok, unknown])).toBe("2 checks passed, 1 not checked yet");
  });

  test("one failure is still named, whatever else is unknown", () => {
    expect(summariseChecks([ok, bad, unknown])).toBe("Two did not pass");
  });

  test("all passed still reads as all passed", () => {
    expect(summariseChecks([ok, ok])).toBe("All 2 checks passed");
  });

  test("nothing checked at all says so", () => {
    expect(summariseChecks([unknown, unknown])).toBe("2 checks not checked yet");
  });
});

describe("describeCleanup (ADR 0043)", () => {
  test("counts the notes on finished work", () => {
    expect(describeCleanup({ found: 1, unreadable: 0, failures: [], tokenCount: 1 }).status).toBe(
      "1 note is on finished work.",
    );
    expect(describeCleanup({ found: 3, unreadable: 0, failures: [], tokenCount: 1 }).status).toBe(
      "3 notes are on finished work.",
    );
  });

  test("says when there is nothing to clean up", () => {
    expect(describeCleanup({ found: 0, unreadable: 0, failures: [], tokenCount: 1 }).status).toBe(
      "Nothing to clean up. Every note is on work that is still open.",
    );
  });

  // A board that could not ask GitHub knows nothing about the notes. "Nothing
  // to clean up" would be a confident wrong answer, and calling every note
  // unreadable would be another.
  test("says the board could not ask when no token answered, and nothing else", () => {
    const said = describeCleanup({ found: 0, unreadable: 4, failures: ["Work: rejected."], tokenCount: 1 });
    expect(said.status).toBe("The board could not ask GitHub about your notes. Work: rejected.");
    expect(said.unreadable).toBe("");
  });

  test("says the list may be short when some tokens failed, and stays quiet on what nobody could read", () => {
    const said = describeCleanup({ found: 2, unreadable: 3, failures: ["Org: rejected."], tokenCount: 2 });
    expect(said.status).toBe("2 notes are on finished work. Some tokens could not answer, so this list may be short. Org: rejected.");
    expect(said.unreadable).toBe("");
  });

  test("names the notes on work no token could read", () => {
    expect(describeCleanup({ found: 0, unreadable: 1, failures: [], tokenCount: 1 }).unreadable).toBe(
      "1 more note is on work that none of your tokens can read, so the board leaves it alone.",
    );
    expect(describeCleanup({ found: 0, unreadable: 2, failures: [], tokenCount: 1 }).unreadable).toBe(
      "2 more notes are on work that none of your tokens can read, so the board leaves them alone.",
    );
  });
});

describe("snackbarHoldMs: how long a passing message stays on screen", () => {
  // A line like "Note removed ..." floats at the foot of the window and leaves on
  // its own. Too short and the reader misses it; for ever and it covers the
  // board long after it stopped meaning anything.
  test("an empty line is not held at all", () => {
    expect(snackbarHoldMs("")).toBe(0);
    expect(snackbarHoldMs("   ")).toBe(0);
    expect(snackbarHoldMs(null)).toBe(0);
  });

  test("a short line stays long enough to read twice", () => {
    expect(snackbarHoldMs("Note removed from acme-labs/api #418")).toBeGreaterThanOrEqual(4000);
  });

  // The line that says the browser would not copy carries the whole line to
  // copy by hand, so it has to stay up longer than a short line.
  test("a longer line stays longer", () => {
    const short = snackbarHoldMs("Note removed from acme-labs/api #418");
    const long = snackbarHoldMs(
      "This browser would not copy. The line is /implement-issue #418 in acme-labs/api, pick a rate limit store first",
    );
    expect(long).toBeGreaterThan(short);
  });

  test("nothing stays longer than ten seconds", () => {
    expect(snackbarHoldMs("word ".repeat(400))).toBe(10_000);
  });
});

// What the snackbar says after the reader does something. A press that changes
// nothing on screen, or changes it far from the pointer, leaves the reader
// unsure it worked; one short line confirms it (ADR 0004).
describe("confirmations: one line after an action", () => {
  const card = { repository: "acme-labs/api", number: 418 };

  test("a copy names what it copied", () => {
    expect(copiedStatus("fix/rate-limit")).toBe('Copied "fix/rate-limit".');
  });

  // The snackbar is one line at the foot of the window; a long link must not
  // fill it.
  test("a long copy is cut short with an ellipsis", () => {
    const said = copiedStatus("x".repeat(200));
    expect(said.length).toBeLessThan(80);
    expect(said).toContain("…");
  });

  test("a copy with nothing to name still says it copied", () => {
    expect(copiedStatus("")).toBe("Copied.");
    expect(copiedStatus(null)).toBe("Copied.");
  });

  // A token on screen is a token in a screen share (ADR 0015), so the line
  // that confirms the copy never carries the token itself.
  test("a copied token is never printed", () => {
    expect(tokenCopiedStatus()).not.toContain("ghp_");
    expect(tokenCopiedStatus()).toMatch(/^Token copied\./);
    expect(backupCopiedStatus(1)).toMatch(/^Your token copied as a backup\./);
    expect(backupCopiedStatus(3)).toMatch(/^3 tokens copied as one backup\./);
  });

  test("a removed token is named", () => {
    expect(tokenRemovedStatus("Work")).toBe('Token "Work" removed from this browser.');
    expect(tokenRemovedStatus("")).toBe("Token removed from this browser.");
  });

  test("a copy line added or removed is named", () => {
    expect(copyLineAddedStatus("Copy branch name")).toBe('Line "Copy branch name" added to the card menu.');
    expect(copyLineRemovedStatus("Copy branch name")).toBe('Line "Copy branch name" removed from the card menu.');
    expect(copyLineAddedStatus("")).toBe("Line added to the card menu.");
    expect(copyLineRemovedStatus(undefined)).toBe("Line removed from the card menu.");
  });

  test("deleted notes are counted", () => {
    expect(notesDeletedStatus(1)).toBe("Note deleted.");
    expect(notesDeletedStatus(4)).toBe("4 notes deleted.");
  });

  test("a kept note says the cleanup will leave it alone", () => {
    expect(noteKeptStatus()).toBe("Note kept. The cleanup will not suggest it again.");
  });

  // The card can land in a column scrolled out of sight, so the line names
  // the card and where it went.
  test("a moved card names the card and the column", () => {
    expect(cardMovedStatus(card, "Ongoing")).toBe("acme-labs/api #418 moved to Ongoing.");
    expect(cardMovedStatus({}, "Ongoing")).toBe("Moved to Ongoing.");
  });

  test("a priority mark names the card and the mark", () => {
    expect(priorityStatus(card, "high")).toBe("acme-labs/api #418 marked high priority.");
    expect(priorityStatus(card, "low")).toBe("acme-labs/api #418 marked not a priority.");
    expect(priorityStatus(card, "normal")).toBe("acme-labs/api #418 back to normal priority.");
  });

  test("a saved organisation is named, and an emptied one says so", () => {
    expect(organisationSavedStatus("acme-labs")).toBe('Organisation "acme-labs" saved.');
    expect(organisationSavedStatus("")).toBe("Organisation cleared.");
  });

  test("a token handed to storage is named", () => {
    expect(storageTokenStatus("Work")).toBe('Token "Work" now saves your half of the board.');
    expect(storageTokenStatus("")).toBe("This token now saves your half of the board.");
  });
});

// A review card says how long the pull request has been open, so the one that
// has waited longest is found without opening it. GitHub does not say when the
// review was asked for, so the card says "Opened", which is true, and never
// "Waiting", which would be a guess.
// A card in the last column says when the work landed, because that column is
// a log, and a log entry without its time is half an entry (ADR 0017).
describe("describeFinished: when a card in the last column landed", () => {
  const now = Date.parse("2026-10-28T12:00:00Z");

  test("a pull request says merged, an issue says closed", () => {
    expect(describeFinished({ kind: "pull-request", mergedAt: "2026-10-28T09:00:00Z" }, now)).toBe("Merged 3 hours ago");
    expect(describeFinished({ kind: "issue", state: "closed", closedAt: "2026-10-27T12:00:00Z" }, now)).toBe(
      "Closed 1 day ago",
    );
  });

  test("work that did not land says nothing", () => {
    expect(describeFinished({ kind: "pull-request", mergedAt: null }, now)).toBe("");
    expect(describeFinished(null, now)).toBe("");
  });
});

describe("describeOpened: how long a pull request has been open", () => {
  const now = Date.parse("2026-10-28T12:00:00Z");

  test("in the largest whole unit", () => {
    expect(describeOpened("2026-10-25T12:00:00Z", now)).toBe("Opened 3 days ago");
    expect(describeOpened("2026-10-28T07:00:00Z", now)).toBe("Opened 5 hours ago");
    expect(describeOpened("2026-10-28T11:59:00Z", now)).toBe("Opened 1 minute ago");
  });

  test("a moment ago reads as just now", () => {
    expect(describeOpened("2026-10-28T11:59:55Z", now)).toBe("Opened just now");
  });

  test("a date it cannot read says nothing", () => {
    expect(describeOpened("", now)).toBe("");
    expect(describeOpened("not a date", now)).toBe("");
  });

  test("a clock that moved backwards never says the future", () => {
    expect(describeOpened("2026-10-29T12:00:00Z", now)).toBe("Opened just now");
  });
});

// The kind icon now says the state by its shape, so the words a screen reader
// hears and the pointer shows must say the state too.
describe("describeWorkKind: the words behind the kind icon", () => {
  const issue = { kind: "issue", state: "open", isDraft: false, notPlanned: false, mergedAt: "" };
  const pull = { ...issue, kind: "pull-request" };

  test("names the kind and where the work stands", () => {
    expect(describeWorkKind(issue)).toBe("Open issue");
    expect(describeWorkKind({ ...issue, state: "closed" })).toBe("Closed issue");
    expect(describeWorkKind({ ...issue, state: "closed", notPlanned: true })).toBe("Issue closed as not planned");
    expect(describeWorkKind(pull)).toBe("Open pull request");
    expect(describeWorkKind({ ...pull, isDraft: true })).toBe("Draft pull request");
    expect(describeWorkKind({ ...pull, state: "closed", mergedAt: "2026-10-28T10:00:00Z" })).toBe("Merged pull request");
    expect(describeWorkKind({ ...pull, state: "closed" })).toBe("Closed pull request");
  });
});

describe("cards kept from an earlier read say so (ADR 0056)", () => {
  test("the note says the cards are not fresh", () => {
    expect(keptCardsNote()).toMatch(/last read that worked/);
  });
});
