// Every sentence the page says, and the one escaper it uses.
//
// The page shows text written by other people (issue titles, label names). It
// reaches the screen through `textContent` everywhere except the deploy line,
// which needs a link inside a sentence and therefore needs `escapeHtml`.

import { finishedAt, workState } from "./workItems.js";

export const MESSAGES = {
  "ui.deployed": "Deployed {date} by pull request {pr}.",
  "ui.deployedUnknown": "Not published yet. See the {history}.",
  "ui.deployHistory": "history of this folder",
};

/**
 * One message, with `{name}` placeholders filled in.
 *
 * An unknown key answers with the key itself. A missing message must never show
 * as an empty line: a blank space and a broken feature look the same.
 */
export function say(key, params = {}) {
  const template = MESSAGES[key];
  if (typeof template !== "string") return String(key);
  return template.replace(/\{(\w+)\}/g, (whole, name) =>
    params && name in params ? String(params[name]) : whole,
  );
}

/**
 * The start-up screen's steps, in the order they happen.
 *
 * The browser paints `index.html` before it runs a line of the board's own
 * code, so the first step is written into that file and the rest are set from
 * `app.js` as each one starts. The words live here all the same, so the two
 * copies of the first one cannot drift (ADR 0036).
 */
export const BOOT_STEPS = [
  { id: "code", words: "Loading the board's code" },
  { id: "saved", words: "Reading what this browser saved" },
  { id: "board", words: "Opening your board" },
];

const BOOT_BY_ID = new Map(BOOT_STEPS.map((step) => [step.id, step]));

/** What the start-up screen says it is doing. A step nobody knows says the first one. */
export function bootStepWords(id) {
  return (BOOT_BY_ID.get(id) ?? BOOT_STEPS[0]).words;
}

/**
 * How full the start-up bar is, in whole percent.
 *
 * Never zero: a bar with nothing in it reads as a page that has not started,
 * which is the opposite of what this screen is for.
 */
export function bootStepProgress(id) {
  const at = BOOT_STEPS.findIndex((step) => step.id === id);
  return Math.round(((at < 0 ? 0 : at) + 1) * (100 / BOOT_STEPS.length));
}

/** What each step of a read waits on, as the busy refresh button's tooltip says it (ADR 0039). */
const READ_STEP_WORDS = new Map([
  ["identity", "Checking who the token belongs to"],
  ["open-work", "Reading your open issues and pull requests"],
  ["finished-work", "Reading the work you finished"],
  ["reviews", "Reading the reviews waiting for you"],
  ["approval", "Checking whether a token waits for an organisation to approve it"],
  ["relationships", "Reading how the items link to each other"],
  ["projects", "Reading the projects your work is in"],
  ["checks", "Reading the checks on your pull requests"],
]);

/**
 * What the board waits on right now, for the tooltip on the busy refresh button.
 *
 * Several tokens read at the same time (ADR 0040). `waiting` holds the tokens
 * still on this step, each as `{ index, name }`. When one is left, the line
 * names it and its place in the list; when more are left, it counts them. One
 * token needs no name. The drawing step asks GitHub nothing, so it names no
 * token either.
 */
export function describeReading({ step, waiting = [], tokenCount = 1 } = {}) {
  if (step === "drawing") return "Drawing the board";
  const words = READ_STEP_WORDS.get(step);
  if (!words) return "Reading GitHub";
  if (!(tokenCount > 1) || !Array.isArray(waiting) || waiting.length === 0) return words;
  if (waiting.length > 1) return `${words}, with ${waiting.length} of ${tokenCount} tokens`;
  const [{ index = 0, name: tokenName = "" } = {}] = waiting;
  const place = `token ${index + 1} of ${tokenCount}`;
  const name = typeof tokenName === "string" ? tokenName.trim() : "";
  return name === "" ? `${words}, with ${place}` : `${words}, with ${name} (${place})`;
}

// How long ago, in the units a person would say it in.
const SINCE = [
  { unit: "day", ms: 24 * 60 * 60_000 },
  { unit: "hour", ms: 60 * 60_000 },
  { unit: "minute", ms: 60_000 },
  { unit: "second", ms: 1000 },
];

/** Under this, a number is noise: the reader pressed it a moment ago. */
const JUST_NOW_MS = 10_000;

/**
 * When the board last heard from GitHub, for the refresh button to say.
 *
 * The board asks again on its own (ADR 0025), so the reader cannot tell a quiet
 * morning from a board that stopped asking. This is the sentence that tells
 * them (ADR 0029).
 *
 * @param lastAt when the last read finished, in milliseconds, or null
 * @param now the moment to measure against, in milliseconds
 */
export function describeLastRefresh(lastAt, now) {
  if (typeof lastAt !== "number" || !Number.isFinite(lastAt)) return "Not refreshed yet";
  // A clock that moved backwards must never say "refreshed in four hours".
  const waited = Math.max(0, now - lastAt);
  if (waited < JUST_NOW_MS) return "Refreshed just now";

  for (const { unit, ms } of SINCE) {
    const count = Math.floor(waited / ms);
    if (count >= 1) return `Refreshed ${count} ${unit}${count === 1 ? "" : "s"} ago`;
  }
  return "Refreshed just now";
}

/**
 * How long a pull request has been open, for its review card. GitHub does not
 * say when the review was asked for, so this says "Opened", which is true, and
 * never "Waiting", which would be a guess. Empty when the date is unreadable.
 */
export function describeOpened(createdAt, now) {
  return describeSince("Opened", createdAt, now);
}

const WORK_KIND_WORDS = {
  issue: {
    open: "Open issue",
    completed: "Closed issue",
    "not-planned": "Issue closed as not planned",
  },
  "pull-request": {
    open: "Open pull request",
    draft: "Draft pull request",
    merged: "Merged pull request",
    closed: "Closed pull request",
  },
};

/**
 * The words behind a card's kind icon, for a screen reader and the pointer.
 * The icon says the state by its shape, so the words say it too.
 */
export function describeWorkKind(item) {
  const kind = item?.kind === "pull-request" ? "pull-request" : "issue";
  return WORK_KIND_WORDS[kind][workState(item)] ?? WORK_KIND_WORDS[kind].open;
}

/**
 * When a card in the last column landed: "Merged 3 hours ago" for a pull
 * request, "Closed 1 day ago" for an issue. Empty for work that did not land
 * (ADR 0017).
 */
export function describeFinished(item, now) {
  const when = finishedAt(item);
  if (when === "") return "";
  return describeSince(item.kind === "pull-request" ? "Merged" : "Closed", when, now);
}

/** "<Verb> 3 days ago", in the largest whole unit; empty for an unreadable date. */
function describeSince(verb, isoDate, now) {
  const at = typeof isoDate === "string" ? Date.parse(isoDate) : Number.NaN;
  if (!Number.isFinite(at)) return "";
  const waited = Math.max(0, now - at);
  if (waited < JUST_NOW_MS) return `${verb} just now`;
  for (const { unit, ms } of SINCE) {
    const count = Math.floor(waited / ms);
    if (count >= 1) return `${verb} ${count} ${unit}${count === 1 ? "" : "s"} ago`;
  }
  return `${verb} just now`;
}

/**
 * What a failed read adds when the board still shows that token's cards from
 * the read before (ADR 0056). Old cards must never pass for fresh ones.
 */
export function keptCardsNote() {
  return "Its cards below are from the last read that worked.";
}

/** A passing message stays at least this long, and never longer than the cap. */
const SNACKBAR_MIN_MS = 4000;
const SNACKBAR_MAX_MS = 10_000;
/** About how long a reader takes over one word, read at a glance. */
const SNACKBAR_MS_PER_WORD = 300;

/**
 * How long a passing message stays in the snackbar at the foot of the window.
 *
 * "Note removed ..." and the like say something once and then mean
 * nothing, so they leave on their own. A longer line is held longer, because
 * the one that says the browser would not copy carries the whole line to copy
 * by hand. Zero means there is nothing to show.
 */
export function snackbarHoldMs(text) {
  if (typeof text !== "string" || text.trim() === "") return 0;
  const words = text.trim().split(/\s+/).length;
  return Math.min(SNACKBAR_MAX_MS, Math.max(SNACKBAR_MIN_MS, words * SNACKBAR_MS_PER_WORD));
}

/**
 * What the menu offers about a note: writing the first one is a different act
 * from changing one that is already there.
 */
export function noteMenuLabel(noteText) {
  return typeof noteText === "string" && noteText.trim() !== "" ? "Edit note" : "Add note";
}

/**
 * What the status line says when an emptied note box goes away. The line is far
 * from the card, so it names the card and the way to write a note again
 * (ADR 0014).
 */
export function noteRemovedStatus(item) {
  const name = cardName(item) === "" ? "" : ` from ${cardName(item)}`;
  return `Note removed${name}.`;
}

/** The longest copied text a confirmation repeats before it cuts the rest. */
const COPIED_SHOWN_CHARS = 48;

/** "acme-labs/api #418", or nothing when the card does not say where it lives. */
function cardName(item) {
  const card = item && typeof item === "object" ? item : {};
  return typeof card.repository === "string" && Number.isInteger(card.number) ? `${card.repository} #${card.number}` : "";
}

/** `"name"` with a space before it, or nothing for an empty name. */
function quoted(name) {
  return typeof name === "string" && name.trim() !== "" ? ` "${name.trim()}"` : "";
}

/*
 * The confirmations. A press that changes nothing on screen (a copy), or
 * changes it out of sight (a card moved to a scrolled column, a row gone from
 * Settings), leaves the reader unsure that it worked. Each line below goes to
 * the snackbar as a passing line, so it says so once and leaves (ADR 0004).
 */

/** After a copy: what went to the clipboard, cut short when it is long. */
export function copiedStatus(text) {
  if (typeof text !== "string" || text.trim() === "") return "Copied.";
  const shown = text.length > COPIED_SHOWN_CHARS ? `${text.slice(0, COPIED_SHOWN_CHARS - 1)}…` : text;
  return `Copied "${shown}".`;
}

/**
 * After a token is copied. It never repeats the token: a token on screen is a
 * token in a screen share (ADR 0015).
 */
export function tokenCopiedStatus() {
  return "Token copied. Paste it only where you keep passwords.";
}

/** After the backup of every token is copied. It never repeats the backup either. */
export function backupCopiedStatus(count) {
  const what = count === 1 ? "Your token copied as a backup" : `${count} tokens copied as one backup`;
  return `${what}. Keep it only where you keep passwords.`;
}

export function tokenRemovedStatus(name) {
  return `Token${quoted(name)} removed from this browser.`;
}

export function copyLineAddedStatus(label) {
  return `Line${quoted(label)} added to the card menu.`;
}

export function copyLineRemovedStatus(label) {
  return `Line${quoted(label)} removed from the card menu.`;
}

export function notesDeletedStatus(count) {
  return count === 1 ? "Note deleted." : `${count} notes deleted.`;
}

export function noteKeptStatus() {
  return "Note kept. The cleanup will not suggest it again.";
}

/** After a move: the card can land in a column out of sight, so the line names both. */
export function cardMovedStatus(item, columnLabel) {
  const name = cardName(item);
  return name === "" ? `Moved to ${columnLabel}.` : `${name} moved to ${columnLabel}.`;
}

/** After a priority mark: the card may climb or sink out of sight. */
export function priorityStatus(item, priority) {
  const name = cardName(item) || "Card";
  if (priority === "high") return `${name} marked high priority.`;
  if (priority === "low") return `${name} marked not a priority.`;
  return `${name} back to normal priority.`;
}

export function organisationSavedStatus(name) {
  return quoted(name) === "" ? "Organisation cleared." : `Organisation${quoted(name)} saved.`;
}

export function storageTokenStatus(name) {
  return quoted(name) === ""
    ? "This token now saves your half of the board."
    : `Token${quoted(name)} now saves your half of the board.`;
}

/**
 * The words on the menu row that sets one priority.
 *
 * The menu offers the priorities the card is not in, so each row names where
 * the card goes (ADR 0026, ADR 0044).
 */
export function priorityMenuLabel(priority) {
  if (priority === "high") return "High priority";
  if (priority === "low") return "Not a priority";
  return "Normal priority";
}

/**
 * What the mark in a card's corner says, on the pointer. Only the two marks
 * the reader set draw one, so an ordinary card has nothing to say
 * (ADR 0026, ADR 0044).
 */
export function priorityMarkTip(priority) {
  if (priority === "high") {
    return "You marked this high priority. In the smart order it reads first in its list, with anything it is stacked on.";
  }
  if (priority === "low") {
    return "You marked this not a priority. In the smart order it reads last in its list, with anything stacked on it.";
  }
  return "";
}

/**
 * What the dot on a card moved by hand says. It names both columns, so the
 * reader sees what the move overrides without opening the menu (ADR 0011).
 */
export function movedByHandTip(chosenLabel, automaticLabel) {
  const rules =
    chosenLabel === automaticLabel
      ? "The rules would put it in the same column today, so the move is not needed."
      : `The rules would put it in ${automaticLabel}.`;
  return `You moved this to ${chosenLabel} by hand. ${rules} Choose "Hand back to the rules" under "Move to" to undo that.`;
}

/**
 * The one line on a folded token row.
 *
 * It has to answer "do I need to open this?" on its own. A reader who must
 * unfold every token to find the broken one is not helped by the folding, so
 * one failure is named rather than counted (ADR 0018).
 */
export function summariseChecks(rows) {
  const given = (Array.isArray(rows) ? rows : []).filter((one) => one && typeof one === "object");
  if (given.length === 0) return "Not connected yet";
  // An optional permission the token goes without is neither a pass nor a
  // failure: the reader chose to leave it out (ADR 0051).
  const list = given.filter((one) => one.skipped !== true);

  // A check the board had nothing to run against is neither: the reader may
  // simply have no pull request with checks on it yet. Counting it as a pass
  // would say a token works when nothing has tried it (ADR 0005).
  const failed = list.filter((one) => one.ok === false);
  const unknown = list.filter((one) => one.ok !== true && one.ok !== false);
  if (failed.length === 1) return `${failed[0].label ?? "One check"} did not pass`;
  if (failed.length > 1) return `${failed.length} of ${list.length} checks did not pass`;

  const passed = list.length - unknown.length;
  if (unknown.length === 0) return `All ${list.length} checks passed`;
  if (passed === 0) return `${unknown.length} checks not checked yet`;
  return `${passed} checks passed, ${unknown.length} not checked yet`;
}


/** A list of names as a person would read it out. */
export function joinWithAnd(names) {
  const clean = (Array.isArray(names) ? names : []).filter((one) => typeof one === "string" && one !== "");
  if (clean.length === 0) return "";
  if (clean.length === 1) return clean[0];
  return `${clean.slice(0, -1).join(", ")} and ${clean.at(-1)}`;
}

/**
 * Why the board is empty.
 *
 * "Nothing is assigned to you" is a lie when the truth is "these tokens cannot
 * see where your work lives", and that second case is the common one: a
 * fine-grained token belongs to one owner, so a personal token sees nothing in
 * an organisation. The sentence therefore always says how far the board can
 * actually see (ADR 0007).
 */
export function sayEmptyBoard({ tokenCount = 0, owners = [] } = {}) {
  if (tokenCount === 0) return "No token is connected yet.";
  const counted = tokenCount === 1 ? "1 token" : `${tokenCount} tokens`;
  const reach =
    owners.length > 0
      ? `The board is using ${counted}, which reach ${joinWithAnd(owners)}.`
      : `The board is using ${counted}, and they reached no repository holding work for you.`;
  return `Nothing open is assigned to you. ${reach}`;
}

/**
 * What the board says about a token that may wait for an organisation's approval.
 *
 * Always "may": GitHub has no call that says a token is pending, so the board
 * says what it saw and lets the reader confirm it (ADR 0041). `next` is the one
 * thing to do, which depends on whether the board knows the organisation.
 */
export function sayAwaitingApproval({ tokenName = "", organisation = "" } = {}) {
  const name = typeof tokenName === "string" && tokenName.trim() !== "" ? tokenName.trim() : "This token";
  const known = typeof organisation === "string" && organisation.trim() !== "" ? organisation.trim() : "";
  return {
    title: `${name} may be waiting for ${known || "an organisation"} to approve it`,
    detail:
      "It signs in, but it reaches no private repository and found no work. An organisation can ask its owners " +
      "to approve each new token, and until one does, the token reads public data only.",
    next: known
      ? `Send this link to an owner of ${known}. They approve the token on that page, and the board finds the work on its next read.`
      : "Type the organisation the token is for, and the board gives you the page where its owners approve it.",
  };
}

/** Text made safe to put inside HTML. The ampersand goes first, or the rest double-escape. */
export function escapeHtml(text) {
  if (text === null || text === undefined) return "";
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * What the suggested cleanup says above its list, and under it (ADR 0043).
 *
 * `found` is how many notes sit on finished work, `unreadable` how many sit on
 * work that no token answered for, and `failures` holds one sentence per token
 * that could not answer.
 *
 * A token that failed knows nothing, so the board never counts a note as
 * unreadable while one did: the token that could read it may be the one that
 * failed. A board where no token answered says only that.
 */
export function describeCleanup({ found = 0, unreadable = 0, failures = [], tokenCount = 0 } = {}) {
  const failed = Array.isArray(failures) ? failures : [];
  if (failed.length > 0 && failed.length >= tokenCount) {
    return { status: `The board could not ask GitHub about your notes. ${failed.join(" ")}`, unreadable: "" };
  }
  const counted =
    found === 0
      ? "Nothing to clean up. Every note is on work that is still open."
      : found === 1
        ? "1 note is on finished work."
        : `${found} notes are on finished work.`;
  if (failed.length > 0) {
    return {
      status: `${counted} Some tokens could not answer, so this list may be short. ${failed.join(" ")}`,
      unreadable: "",
    };
  }
  const leftAlone =
    unreadable === 0
      ? ""
      : unreadable === 1
        ? "1 more note is on work that none of your tokens can read, so the board leaves it alone."
        : `${unreadable} more notes are on work that none of your tokens can read, so the board leaves them alone.`;
  return { status: counted, unreadable: leftAlone };
}

/** How many cards a search left, in the find box: "1 match", "4 matches". */
export function describeMatches(count) {
  if (!Number.isInteger(count) || count < 0) return "";
  if (count === 0) return "No match";
  return count === 1 ? "1 match" : `${count} matches`;
}
