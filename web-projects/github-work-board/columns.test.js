import { describe, expect, test } from "bun:test";
import {
  AUTOMATIC,
  COLUMNS,
  attentionFor,
  automaticColumn,
  columnFor,
  emptyColumnText,
  groupIntoColumns,
  handMove,
  moveOptions,
  readColumnId,
  stateLabel,
} from "./columns.js";

const issue = (over = {}) => ({ key: "I_1", kind: "issue", number: 1, ...over });
const pull = (over = {}) => ({ key: "PR_1", kind: "pull-request", number: 2, ...over });

/** A linked pull request as `relationships.js` reads it. */
const linkedPull = (over = {}) => ({
  id: "PR_1",
  number: 2,
  title: "the work",
  url: "u",
  state: "open",
  merged: false,
  reviewDecision: "",
  reviewRequestCount: 0,
  ...over,
});

const links = (closedBy = []) => ({ closedBy, closes: [], blockedBy: [], parent: null });

describe("COLUMNS", () => {
  // The order on screen. "Needs attention" sits beside "Ongoing" because it is
  // the same activity: work that came back to the person who wrote it.
  test("they read left to right in the order work travels", () => {
    expect(COLUMNS.map((one) => one.id)).toEqual([
      "todo",
      "ongoing",
      "needs-changes",
      "awaiting-review",
      "ready-to-merge",
      "done",
    ]);
  });

  test("every column has something to put at the top of it", () => {
    for (const column of COLUMNS) expect(column.label.length).toBeGreaterThan(0);
  });

  // The last column takes a range of days (ADR 0034), so its name away from
  // the board cannot promise "today". Its heading says the range itself.
  test("the last column is called Done, with no day in its name", () => {
    expect(COLUMNS.find((column) => column.id === "done").label).toBe("Done");
  });
});

describe("readColumnId", () => {
  test("keeps a column the board knows", () => {
    expect(readColumnId("done")).toBe("done");
  });

  test("anything else means automatic", () => {
    expect(readColumnId("in-progress")).toBe(AUTOMATIC);
    expect(readColumnId("")).toBe(AUTOMATIC);
    expect(readColumnId(null)).toBe(AUTOMATIC);
    expect(readColumnId(7)).toBe(AUTOMATIC);
  });
});

describe("automaticColumn", () => {
  // The real case (Galtea-AI/monorepo#8890): two open pull requests close one
  // issue. The first waits on a reviewer; the second is approved and
  // conflicts, so the work waits on its author, not on the review.
  test("an issue whose approved pull request conflicts needs attention, whatever its other pull request waits on", () => {
    const waiting = linkedPull({ id: "PR_a", reviewRequestCount: 1, mergeable: "CONFLICTING" });
    const approved = linkedPull({ id: "PR_b", approvals: 1, reviewRequestCount: 1, mergeable: "CONFLICTING" });
    expect(automaticColumn(issue(), links([waiting, approved]))).toBe("needs-changes");
  });

  test("an issue with no pull request is still to do", () => {
    expect(automaticColumn(issue(), links())).toBe("todo");
  });

  test("a pull request with nobody asked to review it is ongoing", () => {
    expect(automaticColumn(issue(), links([linkedPull()]))).toBe("ongoing");
  });

  test("a reviewer asked and no verdict yet is awaiting review", () => {
    expect(automaticColumn(issue(), links([linkedPull({ reviewRequestCount: 1 })]))).toBe("awaiting-review");
  });

  // REVIEW_REQUIRED is a fact about the repository, not about this pull
  // request: the branch rule wants a review before a merge. Every open pull
  // request in such a repository says it, including one nobody has looked at,
  // so reading it as "a reviewer was asked" filled the column with fresh work.
  test("a repository that requires a review has not thereby asked anybody", () => {
    expect(automaticColumn(issue(), links([linkedPull({ reviewDecision: "REVIEW_REQUIRED" })]))).toBe("ongoing");
  });

  test("a repository that requires a review, with a reviewer asked, is awaiting review", () => {
    const asked = linkedPull({ reviewDecision: "REVIEW_REQUIRED", reviewRequestCount: 1 });
    expect(automaticColumn(issue(), links([asked]))).toBe("awaiting-review");
  });

  test("an approval is ready to merge", () => {
    expect(automaticColumn(issue(), links([linkedPull({ reviewDecision: "APPROVED" })]))).toBe("ready-to-merge");
  });

  test("changes requested needs changes", () => {
    expect(automaticColumn(issue(), links([linkedPull({ reviewDecision: "CHANGES_REQUESTED" })]))).toBe(
      "needs-changes",
    );
  });

  // The board asks GitHub only for open work, so a merged pull request never
  // arrived and "Done" was a column that could not fill. It is now fed by a
  // second question, for what finished today (ADR 0017).
  test("work that finished is done, whatever else is true of it", () => {
    const merged = pull({ mergedAt: "2026-09-21T12:00:00Z", state: "closed" });
    expect(automaticColumn(merged, null)).toBe("done");
    const closedIssue = issue({ state: "closed", closedAt: "2026-09-21T08:00:00Z" });
    expect(automaticColumn(closedIssue, links())).toBe("done");
  });

  // Abandoned work is not finished work. It must not be reported as shipped.
  test("a pull request closed without merging is not done", () => {
    expect(automaticColumn(pull({ state: "closed", mergedAt: "" }), null)).not.toBe("done");
  });

  test("a merged pull request is done", () => {
    expect(automaticColumn(issue(), links([linkedPull({ merged: true, state: "closed" })]))).toBe("done");
  });

  // GitHub leaves the verdict at "changes requested" for ever: asking the same
  // reviewer to look again does not clear it. So the verdict alone parks
  // finished work in "Needs attention", which is the one place a person looks to
  // find work that is theirs. `askedAgain` is what says the ball moved back.
  test("changes requested, then the same reviewer asked again, is awaiting review", () => {
    const answered = linkedPull({ reviewDecision: "CHANGES_REQUESTED", reviewRequestCount: 1, askedAgain: true });
    expect(automaticColumn(issue(), links([answered]))).toBe("awaiting-review");
    expect(automaticColumn(pull({ ...answered, key: "PR_1" }), null)).toBe("awaiting-review");
  });

  test("changes requested with nobody asked again stays in needs changes", () => {
    const waiting = linkedPull({ reviewDecision: "CHANGES_REQUESTED", reviewRequestCount: 1, askedAgain: false });
    expect(automaticColumn(issue(), links([waiting]))).toBe("needs-changes");
  });

  // A conflict and a red check are the same sentence as changes requested:
  // the work cannot go forward until its author does something. So they share
  // one column, and the card says which of the three it is (ADR 0011).
  test("a branch that no longer merges cleanly needs attention", () => {
    const stuck = linkedPull({ mergeable: "CONFLICTING" });
    expect(automaticColumn(issue(), links([stuck]))).toBe("needs-changes");
    expect(automaticColumn(pull({ ...stuck, key: "PR_1" }), null)).toBe("needs-changes");
  });

  // Nobody else has a move to make on it, so the red check is the whole answer.
  test("checks that came back red need attention when nobody is waited on", () => {
    expect(automaticColumn(issue(), links([linkedPull({ checks: { verdict: "failed" } })]))).toBe("needs-changes");
  });

  // The reviewer's move outranks the author's here. The card still draws its
  // "Checks failed" pill wherever it sits, so nothing is hidden by this, and
  // the column answers the more useful question: what is this waiting on?
  // (ADR 0011)
  test("a reviewer who has been asked beats a red check", () => {
    const waiting = linkedPull({ reviewRequestCount: 1, checks: { verdict: "failed" } });
    expect(automaticColumn(issue(), links([waiting]))).toBe("awaiting-review");
  });

  // A conflict waits for the verdict too. In a busy repository the target
  // branch moves all day, so a conflict that pulled the card out of "Awaiting
  // review" would send the author to fix it again and again while the reviewer
  // has not answered. Fixed once, after the verdict, is enough (ADR 0011).
  test("a reviewer who has been asked beats a conflict", () => {
    const waiting = linkedPull({ reviewRequestCount: 1, mergeable: "CONFLICTING" });
    expect(automaticColumn(issue(), links([waiting]))).toBe("awaiting-review");
    expect(automaticColumn(pull({ ...waiting, key: "PR_1" }), null)).toBe("awaiting-review");
  });

  // The card still says why it would want its author, wherever it sits.
  test("a conflict waiting on a reviewer still carries its pill", () => {
    const waiting = linkedPull({ reviewRequestCount: 1, mergeable: "CONFLICTING" });
    expect(attentionFor(issue(), links([waiting]))).toEqual(["conflicts"]);
  });

  // Once the reviewer has answered, the conflict is the author's move again.
  test("a conflict beats an approval", () => {
    const approved = linkedPull({ reviewDecision: "APPROVED", mergeable: "CONFLICTING" });
    expect(automaticColumn(issue(), links([approved]))).toBe("needs-changes");
  });

  // A repository can ask for two approvals, and GitHub then keeps the verdict
  // at REVIEW_REQUIRED after the first one, with the second reviewer still in
  // the request list. One approval is the signal the reader acts on: the work
  // is one press away, and only the reader knows whether the second matters.
  test("one approval is ready to merge, even with another reviewer still asked", () => {
    const one = linkedPull({ reviewDecision: "REVIEW_REQUIRED", reviewRequestCount: 1, approvals: 1 });
    expect(automaticColumn(issue(), links([one]))).toBe("ready-to-merge");
    expect(automaticColumn(pull({ ...one, key: "PR_1" }), null)).toBe("ready-to-merge");
  });

  // A repository with no review rule answers no verdict at all.
  test("one approval with no verdict from GitHub is ready to merge", () => {
    expect(automaticColumn(issue(), links([linkedPull({ approvals: 1 })]))).toBe("ready-to-merge");
  });

  test("GitHub's own approval with another reviewer still asked is ready to merge", () => {
    const approved = linkedPull({ reviewDecision: "APPROVED", reviewRequestCount: 1 });
    expect(automaticColumn(issue(), links([approved]))).toBe("ready-to-merge");
  });

  // A draft says "not ready yet": its author is still working on it, so the
  // card is ongoing whatever else is true. A verdict, a reviewer asked, a
  // conflict or a red check on a draft is part of that work. The pills still
  // say why, so nothing is hidden (ADR 0011).
  test("a draft is ongoing, even with changes requested", () => {
    const asked = linkedPull({ isDraft: true, reviewDecision: "CHANGES_REQUESTED" });
    expect(automaticColumn(issue(), links([asked]))).toBe("ongoing");
    expect(automaticColumn(pull({ ...asked, key: "PR_1" }), null)).toBe("ongoing");
  });

  test("a draft is ongoing with a reviewer asked, an approval, a conflict or a red check", () => {
    for (const over of [
      { reviewRequestCount: 1 },
      { approvals: 1 },
      { reviewDecision: "APPROVED" },
      { mergeable: "CONFLICTING" },
      { checks: { verdict: "failed" } },
    ]) {
      expect(automaticColumn(issue(), links([linkedPull({ isDraft: true, ...over })]))).toBe("ongoing");
    }
  });

  test("a merged draft is still done", () => {
    expect(automaticColumn(issue(), links([linkedPull({ isDraft: true, merged: true, state: "closed" })]))).toBe(
      "done",
    );
  });

  test("a draft keeps its attention pills, so the card still says what is wrong", () => {
    const asked = linkedPull({ isDraft: true, reviewDecision: "CHANGES_REQUESTED" });
    expect(attentionFor(issue(), links([asked]))).toEqual(["changes-requested"]);
  });

  // An approval is a verdict, and a verdict hands a conflict back to its author.
  test("one approval with a conflict or a red check needs attention", () => {
    const conflict = linkedPull({ reviewRequestCount: 1, approvals: 1, mergeable: "CONFLICTING" });
    const red = linkedPull({ reviewRequestCount: 1, approvals: 1, checks: { verdict: "failed" } });
    expect(automaticColumn(issue(), links([conflict]))).toBe("needs-changes");
    expect(automaticColumn(issue(), links([red]))).toBe("needs-changes");
  });

  // GitHub blocks the merge while a request for changes stands, so another
  // reviewer's approval does not make the work ready. Answered changes wait on
  // the reviewer who asked for them.
  test("an approval does not beat changes requested, answered or not", () => {
    const waiting = linkedPull({ reviewDecision: "CHANGES_REQUESTED", approvals: 1 });
    const answered = linkedPull({
      reviewDecision: "CHANGES_REQUESTED",
      reviewRequestCount: 1,
      askedAgain: true,
      approvals: 1,
    });
    expect(automaticColumn(issue(), links([waiting]))).toBe("needs-changes");
    expect(automaticColumn(issue(), links([answered]))).toBe("awaiting-review");
  });

  // The reviewer asked for work and has not been asked to look again, so the
  // move is the author's whatever else is true.
  test("changes requested still beats a reviewer who has been asked", () => {
    const asked = linkedPull({ reviewDecision: "CHANGES_REQUESTED", reviewRequestCount: 1 });
    expect(automaticColumn(issue(), links([asked]))).toBe("needs-changes");
  });

  // Most pull requests are pending for their first minutes, and GitHub works
  // `mergeable` out only when asked, so its first answer is often UNKNOWN.
  test("checks still running, and a conflict GitHub has not worked out, are not attention", () => {
    expect(automaticColumn(issue(), links([linkedPull({ checks: { verdict: "ongoing" }, mergeable: "UNKNOWN" })]))).toBe(
      "ongoing",
    );
  });

  // An approved pull request with a red check waits on nobody but its author,
  // so it is not ready to merge.
  test("a red check beats an approval", () => {
    const approved = linkedPull({ reviewDecision: "APPROVED", checks: { verdict: "failed" } });
    expect(automaticColumn(issue(), links([approved]))).toBe("needs-changes");
  });

  // Merged work is over, and a merged pull request keeps whatever verdict and
  // whatever check state it had.
  test("merged work is done even with a red check", () => {
    const merged = linkedPull({ merged: true, state: "closed", checks: { verdict: "failed" } });
    expect(automaticColumn(issue(), links([merged]))).toBe("done");
  });

  // Somebody can approve and somebody else can ask for changes. The work to do
  // is the changes, so that is the column it belongs in.
  test("changes requested beats an approval", () => {
    const both = linkedPull({ reviewDecision: "CHANGES_REQUESTED", reviewRequestCount: 2 });
    expect(automaticColumn(issue(), links([both]))).toBe("needs-changes");
  });

  // An open issue with a merged pull request and an open one was reopened for
  // more work, and the open one is that work. "Done" would hide it.
  test("an open issue with an open pull request is not done, even next to a merged one", () => {
    const open = linkedPull({ reviewDecision: "CHANGES_REQUESTED", reviewRequestCount: 2 });
    const merged = linkedPull({ id: "PR_2", merged: true, state: "closed" });
    expect(automaticColumn(issue(), links([open, merged]))).toBe("needs-changes");
    expect(automaticColumn(issue(), links([merged, open]))).toBe("needs-changes");
  });

  // A pull request somebody closed without merging is abandoned work. Reading
  // it as progress would park the issue in a column it is not in.
  test("a pull request closed without merging counts for nothing", () => {
    expect(automaticColumn(issue(), links([linkedPull({ state: "closed", merged: false })]))).toBe("todo");
  });

  test("a pull request on the board is judged by its own state", () => {
    expect(automaticColumn(pull({ reviewDecision: "APPROVED" }), links())).toBe("ready-to-merge");
    expect(automaticColumn(pull({ merged: true }), links())).toBe("done");
    expect(automaticColumn(pull({ reviewRequestCount: 1 }), links())).toBe("awaiting-review");
    expect(automaticColumn(pull(), links())).toBe("ongoing");
  });

  test("never throws, whatever it is handed", () => {
    for (const junk of [null, undefined, {}, "item"]) {
      expect(COLUMNS.map((one) => one.id)).toContain(automaticColumn(junk, junk));
    }
  });
});

describe("columnFor", () => {
  // The reader's hand wins. GitHub says approved; a comment asked for one more
  // change; the reader knows which of those is true.
  test("a column chosen by hand beats the rule", () => {
    const relationship = links([linkedPull({ reviewDecision: "APPROVED" })]);
    expect(columnFor(issue(), relationship, "needs-changes")).toBe("needs-changes");
  });

  test("automatic falls back to the rule", () => {
    const relationship = links([linkedPull({ reviewDecision: "APPROVED" })]);
    expect(columnFor(issue(), relationship, AUTOMATIC)).toBe("ready-to-merge");
    expect(columnFor(issue(), relationship, "")).toBe("ready-to-merge");
    expect(columnFor(issue(), relationship, null)).toBe("ready-to-merge");
  });

  test("a column that no longer exists falls back to the rule, not to nothing", () => {
    expect(columnFor(issue(), links(), "a-column-we-removed")).toBe("todo");
  });
});

// The dot on a card moved by hand names both columns: where the reader put it
// and where the rules would. The page asks here for both, and never works out
// the rule's column by itself (ADR 0011).
describe("handMove", () => {
  const relationship = links([linkedPull({ reviewDecision: "APPROVED" })]);

  test("names the column chosen by hand and the one the rules would choose", () => {
    expect(handMove(issue(), relationship, "ongoing")).toEqual({ chosen: "Ongoing", automatic: "Ready to merge" });
  });

  test("a card left to the rules was not moved", () => {
    expect(handMove(issue(), relationship, "")).toBe(null);
    expect(handMove(issue(), relationship, AUTOMATIC)).toBe(null);
    expect(handMove(issue(), relationship, "someday")).toBe(null);
  });
});

describe("moveOptions", () => {
  const relationship = links([linkedPull({ reviewDecision: "APPROVED" })]);

  test("offers every column, in board order", () => {
    expect(moveOptions(issue(), relationship, "").columns.map((one) => one.id)).toEqual(COLUMNS.map((one) => one.id));
  });

  test("says which column the rules would pick", () => {
    expect(moveOptions(issue(), relationship, "").automatic).toEqual({ id: "ready-to-merge", label: "Ready to merge" });
  });

  // Exactly one column is checked: the one the card sits in, whoever put it
  // there. The menu then reads like the board.
  test("on the rules, checks the column the rules picked and is not moved", () => {
    const menu = moveOptions(issue(), relationship, "");
    expect(menu.moved).toBe(false);
    expect(menu.columns.filter((one) => one.current).map((one) => one.id)).toEqual(["ready-to-merge"]);
  });

  test("moved by hand, checks the chosen column and says so", () => {
    const menu = moveOptions(issue(), relationship, "needs-changes");
    expect(menu.moved).toBe(true);
    expect(menu.columns.filter((one) => one.current).map((one) => one.id)).toEqual(["needs-changes"]);
  });

  test("never throws, whatever it is handed", () => {
    const menu = moveOptions(null, null, null);
    expect(menu.columns.length).toBe(COLUMNS.length);
    expect(menu.moved).toBe(false);
  });
});

describe("the done column reads newest first", () => {
  // Every other column is a queue of work to pick up, so the reader's order
  // decides it. "Done today" is a log of what landed, and the useful end of a
  // log is the newest one (ADR 0017).
  const done = (number, when) => ({
    item: pull({ key: `PR_${number}`, number, state: "closed", mergedAt: when }),
    children: [],
  });

  test("the latest thing to land is at the top, whatever order was asked for", () => {
    const board = groupIntoColumns(
      [done(1, "2026-09-21T08:00:00Z"), done(3, "2026-09-21T15:00:00Z"), done(2, "2026-09-21T11:00:00Z")],
      {},
      {},
    );
    const column = board.find((one) => one.column.id === "done");
    expect(column.groups.map((g) => g.item.number)).toEqual([3, 2, 1]);
  });

  // A card moved to "Done" by hand has no moment attached. It must not fall
  // out, and it must not push finished work down the list.
  test("a card moved there by hand goes last, and never disappears", () => {
    const byHand = { item: pull({ key: "PR_9", number: 9 }), children: [] };
    const board = groupIntoColumns([byHand, done(1, "2026-09-21T08:00:00Z")], {}, { PR_9: "done" });
    const column = board.find((one) => one.column.id === "done");
    expect(column.groups.map((g) => g.item.number)).toEqual([1, 9]);
  });

  test("no other column is reordered", () => {
    const first = { item: pull({ key: "PR_1", number: 1 }), children: [] };
    const second = { item: pull({ key: "PR_2", number: 2 }), children: [] };
    const board = groupIntoColumns([second, first], {}, {});
    const ongoing = board.find((one) => one.column.id === "ongoing");
    expect(ongoing.groups.map((g) => g.item.number)).toEqual([2, 1]);
  });
});

describe("groupIntoColumns", () => {
  const groups = [
    { item: issue({ key: "a" }), children: [] },
    { item: issue({ key: "b" }), children: [] },
    { item: pull({ key: "c", merged: true }), children: [] },
  ];
  const relationships = { b: links([linkedPull({ reviewDecision: "APPROVED" })]) };

  test("every column comes back, in order, even when empty", () => {
    const board = groupIntoColumns(groups, relationships, {});
    expect(board.map((one) => one.column.id)).toEqual(COLUMNS.map((one) => one.id));
  });

  test("each group lands in its column", () => {
    const board = groupIntoColumns(groups, relationships, {});
    const keysIn = (id) => board.find((one) => one.column.id === id).groups.map((g) => g.item.key);
    expect(keysIn("todo")).toEqual(["a"]);
    expect(keysIn("ready-to-merge")).toEqual(["b"]);
    expect(keysIn("done")).toEqual(["c"]);
  });

  test("a hand-placed card moves column and keeps its order", () => {
    const board = groupIntoColumns(groups, relationships, { b: "todo" });
    const todo = board.find((one) => one.column.id === "todo");
    expect(todo.groups.map((g) => g.item.key)).toEqual(["a", "b"]);
  });

  test("survives being handed nothing", () => {
    expect(groupIntoColumns(null, null, null).map((one) => one.column.id)).toEqual(COLUMNS.map((one) => one.id));
  });
});

// A child listed on its parent's card is not a card on the board, so the one
// column whose name says "today" would be a lie for work that closed last week
// (ADR 0017).
describe("attentionFor", () => {
  // The card draws one pill per reason, so it needs the reasons and not only
  // the column they add up to.
  test("says why the card is in the column, in reading order", () => {
    const bad = linkedPull({ mergeable: "CONFLICTING", checks: { verdict: "failed" }, reviewDecision: "CHANGES_REQUESTED" });
    expect(attentionFor(issue(), links([bad]))).toEqual(["conflicts", "checks-failed", "changes-requested"]);
    expect(attentionFor(pull({ ...bad, key: "PR_1" }), null)).toEqual([
      "conflicts",
      "checks-failed",
      "changes-requested",
    ]);
  });

  test("work with no pull request, and finished work, have nothing in the way", () => {
    expect(attentionFor(issue(), links([]))).toEqual([]);
    const merged = linkedPull({ merged: true, state: "closed", checks: { verdict: "failed" } });
    expect(attentionFor(issue(), links([merged]))).toEqual([]);
  });
});

describe("stateLabel", () => {
  test("every column is called what the board calls it", () => {
    expect(stateLabel("ongoing")).toBe("Ongoing");
    expect(stateLabel("awaiting-review")).toBe("Awaiting review");
    expect(stateLabel("needs-changes")).toBe("Needs attention");
    expect(stateLabel("ready-to-merge")).toBe("Ready to merge");
    expect(stateLabel("todo")).toBe("To do");
  });

  test("finished work is done, with no claim about when", () => {
    expect(stateLabel("done")).toBe("Done");
  });

  test("a column nobody knows has no name", () => {
    expect(stateLabel("made-up")).toBe("");
    expect(stateLabel(null)).toBe("");
  });
});

// An empty column says what is missing in its own words, not "Nothing here".
describe("emptyColumnText", () => {
  test("names what the column would hold", () => {
    expect(emptyColumnText("todo")).toBe("Nothing to do");
    expect(emptyColumnText("ongoing")).toBe("Nothing ongoing");
    expect(emptyColumnText("needs-changes")).toBe("Nothing needs your attention");
    expect(emptyColumnText("awaiting-review")).toBe("Nothing awaiting review");
    expect(emptyColumnText("ready-to-merge")).toBe("Nothing ready to merge");
    expect(emptyColumnText("done")).toBe("Nothing finished in these days");
  });

  test("every column has its words", () => {
    for (const column of COLUMNS) expect(emptyColumnText(column.id)).not.toBe("Nothing here");
  });

  test("a column it does not know falls back to plain words", () => {
    expect(emptyColumnText("nope")).toBe("Nothing here");
  });
});
