// Which column a piece of work belongs in.
//
// The columns are the ordinary life of a change: there is nothing yet, there is
// a branch, somebody was asked to look, they answered, it landed. Nothing here
// is a status a person has to keep up to date by hand, because a board that
// asks you to maintain it is a second job. The rules read what GitHub already
// knows, and the reader can override any single card when GitHub's answer is
// not the truth (ADR 0011).
//
// **A column id is written into `board.json`** the moment somebody moves a card
// by hand, so an id is permanent, exactly like a sort id or a storage key.

import { attentionReasons, changesRequested } from "./attention.js";
import { pullRequestFor } from "./relationships.js";
import { finishedAt } from "./workItems.js";

/** What an item carries when its column is left to the rules. */
export const AUTOMATIC = "automatic";

/**
 * The order here is the order on screen, and nothing else depends on it: the
 * ids are what is written into `board.json`, and they never move.
 *
 * "Needs attention" sits beside "Ongoing" because it is the same activity: in
 * both the work is with the person who wrote it. So the two columns a person
 * moves between all day are next to each other, and the three that mean
 * "waiting on somebody else" run on from there.
 */
export const COLUMNS = [
  { id: "todo", label: "To do", hint: "Assigned to you, with no pull request yet" },
  { id: "ongoing", label: "Ongoing", hint: "A pull request exists, and it is a draft or nobody has been asked to review it" },
  {
    // The id is `needs-changes` because it is written into `board.json`, and an
    // id is never renamed. The column grew from reviews to everything that
    // waits on the author, and the label says so.
    id: "needs-changes",
    label: "Needs attention",
    hint: "The branch conflicts, a check is red, or a reviewer asked for changes",
  },
  { id: "awaiting-review", label: "Awaiting review", hint: "A reviewer was asked, no verdict yet" },
  { id: "ready-to-merge", label: "Ready to merge", hint: "Approved" },
  { id: "done", label: "Done", hint: "Merged or closed in the days you chose" },
];

export const COLUMN_IDS = COLUMNS.map((column) => column.id);

/**
 * What to call a column when the work is only mentioned on a card, rather than
 * sitting in that column itself.
 *
 * One label changes. The board's last column holds what finished today,
 * because that is all the board ever asks GitHub for (ADR 0017). A child
 * listed on its parent's card was never filtered that way, so "Done today"
 * would be a claim about a date nobody checked.
 */
export function stateLabel(columnId) {
  if (columnId === "done") return "Done";
  return COLUMNS.find((column) => column.id === columnId)?.label ?? "";
}

const KNOWN = new Set(COLUMN_IDS);

/** A column the board knows, or `AUTOMATIC` for anything else. */
export function readColumnId(value) {
  return typeof value === "string" && KNOWN.has(value) ? value : AUTOMATIC;
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/** The state of the pull request this item's column depends on. */
function pullRequestState(item, relationship) {
  const pull = pullRequestFor(item, relationship);
  if (!pull) return NONE;
  if (item?.kind === "pull-request") return readState(item, item.merged === true);
  if (pull.merged) return NONE_MERGED;
  return readState(pull, false);
}

const NONE = {
  merged: false,
  draft: false,
  reviewDecision: "",
  reviewRequestCount: 0,
  askedAgain: false,
  approvals: 0,
  mergeable: "",
  checks: null,
  exists: false,
};
const NONE_MERGED = { ...NONE, merged: true, exists: true };

/** The fields a column decision reads, taken off whichever pull request answers it. */
function readState(source, merged) {
  return {
    merged,
    // The pull request item carries `isDraft` from the list call, and the
    // graph answer copies its own over it (`applyPullRequestState`).
    draft: source.isDraft === true,
    reviewDecision: typeof source.reviewDecision === "string" ? source.reviewDecision : "",
    reviewRequestCount: Number.isFinite(source.reviewRequestCount) ? source.reviewRequestCount : 0,
    askedAgain: source.askedAgain === true,
    approvals: Number.isFinite(source.approvals) ? source.approvals : 0,
    // What GitHub says about the merge, and what the board worked out about the
    // checks on the last commit. Both put a card in "Needs attention"
    // (ADR 0011, ADR 0037).
    mergeable: typeof source.mergeable === "string" ? source.mergeable : "",
    checks: source.checks ?? null,
    exists: true,
  };
}

/**
 * The column the rules put this item in.
 *
 * The order of the rules is the whole decision, because an item can answer
 * several of them at once.
 *
 * 1. **Merged beats everything**: it is over.
 * 2. **A draft is ongoing**, whatever else is true of it. A draft says "not
 *    ready yet", so its author is still working on it: a request for changes,
 *    a reviewer asked, an approval, a conflict or a red check is part of that
 *    work, and GitHub will not merge a draft anyway. The card still draws its
 *    pills, so nothing is hidden.
 * 3. **Changes nobody has answered** beat the rest: a reviewer has asked for
 *    work, so the card is with its author. Changes requested that have been
 *    answered is not changes requested at all: the reviewer was asked again,
 *    so the wait is theirs.
 * 4. **One approval is a verdict, and it beats a reviewer still asked.** A
 *    repository can want two approvals, and GitHub keeps its verdict at
 *    REVIEW_REQUIRED until both arrive, with the second reviewer still asked.
 *    The reader acts on the first one, so the card is ready to merge, unless
 *    a conflict or a red check hands it back to the author.
 * 5. **A reviewer who has been asked beats a conflict and a red check.** All
 *    are real, and the column answers the more useful question: what is this
 *    waiting on? In a busy repository the target branch moves all day, so a
 *    conflict that left this column would have the author fix it again and
 *    again before any verdict. The card draws its pills wherever it sits, so
 *    nothing is hidden, and in the smart order it climbs to the top of the
 *    column (ADR 0011, ADR 0026).
 * 6. **A conflict or a red check with nobody waited on** is the author's move,
 *    approval or no approval, so approved work that conflicts or has a red
 *    check is not ready to merge.
 */
export function automaticColumn(item, relationship) {
  const self = isPlainObject(item) ? item : {};
  // Finished work is done, whatever else is true of it. A pull request closed
  // without merging is not finished: `finishedAt` answers "" for it (ADR 0017).
  if (finishedAt(self) !== "") return "done";
  const pull = pullRequestState(self, relationship);
  if (pull.merged) return "done";
  if (!pull.exists) return "todo";
  // A draft is work its author has not finished, so it is ongoing, even with
  // changes requested (ADR 0011).
  if (pull.draft) return "ongoing";
  const reasons = attentionReasons(pull);
  // Changes nobody has answered want the person who wrote the work, and no
  // review moves them (ADR 0011).
  if (changesRequested(pull)) return "needs-changes";
  // One approval is a verdict. A request for changes that still stands, even
  // one the author answered, blocks the merge on GitHub, so it is never ready
  // (ADR 0011).
  if (approved(pull)) return reasons.length > 0 ? "needs-changes" : "ready-to-merge";
  // Only somebody actually being asked counts. `REVIEW_REQUIRED` does not: it
  // is the branch rule saying the repository wants a review before a merge, so
  // every open pull request in such a repository carries it, including one
  // nobody has looked at (ADR 0011).
  if (pull.reviewRequestCount > 0) return "awaiting-review";
  // A conflict or a red check, and nobody else to wait for. That is the
  // author's move, and it beats an approval: such work cannot merge. The
  // author fixes a conflict once, after the verdict (ADR 0011).
  if (reasons.length > 0) return "needs-changes";
  return "ongoing";
}

/** GitHub's own approval, or at least one reviewer's, with no changes standing. */
function approved(pull) {
  if (pull.reviewDecision === "CHANGES_REQUESTED") return false;
  return pull.reviewDecision === "APPROVED" || pull.approvals > 0;
}

/**
 * Why this item is in "Needs attention", as reason ids in reading order.
 *
 * Empty for work that is not held up, for work with no pull request, and for
 * work that merged. The card draws one pill per reason, because a column with
 * three ways into it has to say which one this card took (ADR 0011).
 */
export function attentionFor(item, relationship) {
  const self = isPlainObject(item) ? item : {};
  if (finishedAt(self) !== "") return [];
  const pull = pullRequestState(self, relationship);
  if (pull.merged || !pull.exists) return [];
  return attentionReasons(pull);
}

/**
 * The column this item is shown in: the reader's choice when they made one,
 * and the rule when they did not.
 *
 * GitHub can say approved while a comment on the pull request asks for one more
 * change. The reader knows which of those is true, so their hand wins.
 */
export function columnFor(item, relationship, overrideId) {
  const chosen = readColumnId(overrideId);
  return chosen === AUTOMATIC ? automaticColumn(item, relationship) : chosen;
}

/**
 * Where a card moved by hand sits, and where the rules would put it, by the
 * columns' names. Null when the card follows the rules. The dot on a moved
 * card says both, so the reader sees what the move overrides (ADR 0011).
 */
export function handMove(item, relationship, overrideId) {
  const chosen = readColumnId(overrideId);
  if (chosen === AUTOMATIC) return null;
  return { chosen: stateLabel(chosen), automatic: stateLabel(automaticColumn(item, relationship)) };
}

/** What an empty column says, in its own words, keyed by column id. */
const EMPTY_TEXT = {
  todo: "Nothing to do",
  ongoing: "Nothing ongoing",
  "needs-changes": "Nothing needs your attention",
  "awaiting-review": "Nothing awaiting review",
  "ready-to-merge": "Nothing ready to merge",
  done: "Nothing finished in these days",
};

/** The words an empty column shows, or plain words for a column it does not know. */
export function emptyColumnText(columnId) {
  return EMPTY_TEXT[columnId] ?? "Nothing here";
}

/**
 * What the "move to" menu offers for one card.
 *
 * Every column, with exactly one checked: the one the card sits in, whoever
 * put it there, so the menu reads like the board. `automatic` names the column
 * the rules would pick, and `moved` says whether the reader overrode them, so
 * the menu can offer to hand the card back (ADR 0011).
 */
export function moveOptions(item, relationship, overrideId) {
  const automatic = automaticColumn(item, relationship);
  const chosen = readColumnId(overrideId);
  const moved = chosen !== AUTOMATIC;
  const sitsIn = moved ? chosen : automatic;
  return {
    columns: COLUMNS.map((column) => ({ id: column.id, label: column.label, current: column.id === sitsIn })),
    automatic: { id: automatic, label: COLUMNS.find((column) => column.id === automatic)?.label ?? automatic },
    moved,
  };
}

/**
 * The whole board: every column, in order, with the groups that belong in it.
 *
 * Empty columns come back too. A column that disappears when nothing is in it
 * makes the board change shape as work moves, and the reader loses the place
 * they were looking at.
 *
 * @param groups `{item, children}` pairs from `relationships.groupByLinkedIssue`
 * @param relationships what GitHub links to each item, keyed by item key
 * @param overrides the column each item was moved to by hand, keyed by item key
 */
export function groupIntoColumns(groups, relationships, overrides) {
  const list = Array.isArray(groups) ? groups : [];
  const board = COLUMNS.map((column) => ({ column, groups: [] }));
  const byId = new Map(board.map((entry) => [entry.column.id, entry]));

  for (const group of list) {
    const key = group?.item?.key;
    const relationship = isPlainObject(relationships) ? relationships[key] : null;
    const chosen = isPlainObject(overrides) ? overrides[key] : null;
    byId.get(columnFor(group?.item, relationship, chosen))?.groups.push(group);
  }

  // The last column is the one that is a log rather than a queue, so it
  // reads newest first whatever order the reader asked for: the useful end of
  // a log is the thing that just landed. A card moved there by hand carries no
  // moment, so it goes last rather than disappearing (ADR 0017).
  const done = byId.get("done");
  if (done) {
    done.groups = done.groups
      .map((group, index) => ({ group, index, when: Date.parse(finishedAt(group?.item)) }))
      .sort((a, b) => {
        const left = Number.isNaN(a.when) ? null : a.when;
        const right = Number.isNaN(b.when) ? null : b.when;
        if (left === right) return a.index - b.index;
        if (left === null) return 1;
        if (right === null) return -1;
        return right - left;
      })
      .map((one) => one.group);
  }
  return board;
}
