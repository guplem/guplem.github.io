import { describe, expect, test } from "bun:test";
import { automaticColumn } from "./columns.js";
import {
  applyCheckSummaries,
  applyPullRequestState,
  pullRequestFor,
  askedToLookAgain,
  childIssueIds,
  groupByLinkedIssue,
  withLinkedWork,
  isBlocked,
  knowsAbout,
  normalizeRelationships,
  openBlockers,
  readChildIssue,
  readRelationship,
} from "./relationships.js";

/** Reviews and review requests in the shape GraphQL answers with. */
const reviews = (...pairs) => pairs.map(([login, state]) => ({ state, author: { login } }));
const requested = (...logins) => logins.map((login) => ({ requestedReviewer: login ? { login } : {} }));

describe("askedToLookAgain", () => {
  // The case this exists for, taken from a real pull request: GitHub shows
  // "Changes requested" and "Awaiting requested review from sergiromero-galtea"
  // at the same time, because a re-request does not clear the old verdict.
  test("the one reviewer who asked for changes was asked to look again", () => {
    expect(askedToLookAgain(reviews(["sergiromero-galtea", "CHANGES_REQUESTED"]), requested("sergiromero-galtea"))).toBe(
      true,
    );
  });

  test("nobody asked for changes, so there is nothing to answer", () => {
    expect(askedToLookAgain(reviews(["ana", "APPROVED"]), requested("ana"))).toBe(false);
    expect(askedToLookAgain([], requested("ana"))).toBe(false);
  });

  test("a different reviewer was asked, so the changes are still outstanding", () => {
    expect(askedToLookAgain(reviews(["ana", "CHANGES_REQUESTED"]), requested("bruno"))).toBe(false);
    expect(askedToLookAgain(reviews(["ana", "CHANGES_REQUESTED"]), [])).toBe(false);
  });

  // Two reviewers asking for changes is two people to satisfy. Answering one
  // of them and calling the work reviewed would hide the other's changes,
  // which is exactly the mistake this rule is meant to stop.
  test("every reviewer who asked for changes must be asked again, not just one", () => {
    const both = reviews(["ana", "CHANGES_REQUESTED"], ["bruno", "CHANGES_REQUESTED"]);
    expect(askedToLookAgain(both, requested("ana"))).toBe(false);
    expect(askedToLookAgain(both, requested("ana", "bruno"))).toBe(true);
  });

  // A team has a name and no login, so it can never be the person who asked
  // for changes. A review whose author is gone cannot be matched either.
  test("a team asked to review answers nobody, and a review with no author counts for nothing", () => {
    expect(askedToLookAgain(reviews(["ana", "CHANGES_REQUESTED"]), requested(null))).toBe(false);
    expect(askedToLookAgain([{ state: "CHANGES_REQUESTED", author: null }], requested("ana"))).toBe(false);
  });

  test("never throws, whatever it is handed", () => {
    expect(askedToLookAgain(null, null)).toBe(false);
    expect(askedToLookAgain("reviews", 7)).toBe(false);
    expect(askedToLookAgain([null, 7], [null, 7])).toBe(false);
  });
});

/** The shape GitHub's GraphQL answer has, cut down to what the board reads. */
const ANSWER = [
  {
    __typename: "Issue",
    id: "I_child",
    parent: {
      id: "I_parent",
      number: 4508,
      title: "Start a test case from an uploaded conversation history",
      url: "https://github.com/Galtea-AI/monorepo/issues/4508",
    },
    blockedBy: {
      nodes: [
        { id: "I_done", number: 4692, title: "Already done", state: "CLOSED", url: "u1" },
        { id: "I_waiting", number: 4700, title: "Still open", state: "OPEN", url: "u2" },
      ],
    },
    subIssuesSummary: { total: 14, completed: 12 },
    closedByPullRequestsReferences: {
      nodes: [
        {
          id: "PR_a",
          number: 5093,
          title: "feat(api): upload a dataset",
          state: "OPEN",
          url: "u3",
          reviewDecision: "CHANGES_REQUESTED",
          mergeable: "CONFLICTING",
          commits: { nodes: [{ commit: { oid: "sha_1" } }] },
          reviewRequests: { totalCount: 1, nodes: [{ requestedReviewer: { login: "sergiromero-galtea" } }] },
          latestOpinionatedReviews: {
            nodes: [{ state: "CHANGES_REQUESTED", author: { login: "sergiromero-galtea" } }],
          },
        },
      ],
    },
  },
  {
    __typename: "PullRequest",
    id: "PR_a",
    closingIssuesReferences: {
      nodes: [{ id: "I_child", number: 4693, title: "Upload a dataset", state: "OPEN", url: "u4" }],
    },
  },
];

describe("normalizeRelationships", () => {
  const byId = normalizeRelationships(ANSWER);

  test("reads the parent issue", () => {
    expect(readRelationship(byId, "I_child").parent).toMatchObject({ id: "I_parent", number: 4508 });
  });

  test("reads every blocker, with whether it is still open", () => {
    expect(readRelationship(byId, "I_child").blockedBy.map((one) => [one.number, one.state])).toEqual([
      [4692, "closed"],
      [4700, "open"],
    ]);
  });

  test("reads the pull requests that would close an issue, and the issues a pull request closes", () => {
    expect(readRelationship(byId, "I_child").closedBy.map((one) => one.id)).toEqual(["PR_a"]);
    expect(readRelationship(byId, "PR_a").closes.map((one) => one.id)).toEqual(["I_child"]);
  });

  test("reads how far a parent's children have got", () => {
    expect(readRelationship(byId, "I_child").subIssues).toMatchObject({ total: 14, completed: 12 });
  });

  // The whole column rule for a pull request rides on these four, so they are
  // read off the linked pull request as well as off the pull request itself.
  test("reads the review state of a linked pull request, re-request included", () => {
    expect(readRelationship(byId, "I_child").closedBy[0]).toMatchObject({
      reviewDecision: "CHANGES_REQUESTED",
      reviewRequestCount: 1,
      askedAgain: true,
    });
  });

  // The same rule runs on the pull request linked from an issue, so what says
  // "the author has work to do" is read there too (ADR 0011). The checks are
  // filed under the commit they ran on, and the board asks about that commit
  // separately (ADR 0037).
  test("reads the merge state and the last commit of a linked pull request", () => {
    expect(readRelationship(byId, "I_child").closedBy[0]).toMatchObject({
      mergeable: "CONFLICTING",
      headSha: "sha_1",
      checks: null,
    });
  });

  // A draft is ongoing whatever else is true of it, and an issue's column is
  // read off the pull request that closes it, so the link has to say so
  // (ADR 0011).
  test("reads whether a linked pull request is a draft", () => {
    expect(readRelationship(byId, "I_child").closedBy[0].isDraft).toBe(false);
    const draft = normalizeRelationships([
      {
        __typename: "Issue",
        id: "I_d",
        closedByPullRequestsReferences: { nodes: [{ id: "PR_d", number: 9, state: "OPEN", isDraft: true }] },
      },
    ]);
    expect(readRelationship(draft, "I_d").closedBy[0].isDraft).toBe(true);
  });

  // The column rule asks an issue about the pull request that closes it, so the
  // answer has to reach that link too, not only the pull request's own card
  // (ADR 0011, ADR 0037).
  test("a commit's answer reaches the pull request an issue closes with", () => {
    const answered = applyCheckSummaries(byId, new Map([["sha_1", { verdict: "failed" }]]));
    expect(readRelationship(answered, "I_child").closedBy[0].checks).toEqual({ verdict: "failed" });
  });

  // One unreadable node must not cost the relationships of every other item.
  test("never throws, whatever GitHub sends", () => {
    for (const junk of [null, undefined, "answer", [null, 7, {}, { id: "" }]]) {
      expect(() => normalizeRelationships(junk)).not.toThrow();
    }
    const partial = normalizeRelationships([null, { __typename: "Issue", id: "I_x" }]);
    expect(readRelationship(partial, "I_x")).toMatchObject({ parent: null, blockedBy: [], closedBy: [], closes: [] });
  });

  test("an item nobody asked about reads as empty, not as missing", () => {
    expect(readRelationship(byId, "never-seen")).toMatchObject({ parent: null, blockedBy: [] });
    expect(readRelationship(null, "I_child")).toMatchObject({ blockedBy: [] });
  });
});

describe("openBlockers and isBlocked", () => {
  const byId = normalizeRelationships(ANSWER);

  // A closed blocker is history. Counting it would mark half the board blocked
  // for ever, and the word would stop meaning anything.
  test("only a blocker that is still open blocks anything", () => {
    expect(openBlockers(readRelationship(byId, "I_child")).map((one) => one.number)).toEqual([4700]);
    expect(isBlocked(readRelationship(byId, "I_child"))).toBe(true);
  });

  test("nothing open means nothing blocked", () => {
    const clear = normalizeRelationships([
      { __typename: "Issue", id: "I_y", blockedBy: { nodes: [{ id: "a", number: 1, state: "CLOSED" }] } },
    ]);
    expect(isBlocked(readRelationship(clear, "I_y"))).toBe(false);
    expect(isBlocked(null)).toBe(false);
  });
});

describe("groupByLinkedIssue", () => {
  const byId = normalizeRelationships(ANSWER);
  const issue = { key: "I_child", kind: "issue", number: 4693 };
  const pull = { key: "PR_a", kind: "pull-request", number: 5093 };
  const other = { key: "PR_b", kind: "pull-request", number: 6000 };

  // The pull request and the issue it closes are one piece of work. Two cards
  // for it is the board telling you to do the same thing twice.
  test("puts a pull request under the issue it closes", () => {
    const groups = groupByLinkedIssue([issue, pull], byId);
    expect(groups.map((one) => one.item.key)).toEqual(["I_child"]);
    expect(groups[0].children.map((one) => one.key)).toEqual(["PR_a"]);
  });

  // One pull request can close two issues. Each issue is still one piece of
  // work with that pull request in it, so each card shows it. Nesting it under
  // the first issue only left the second card looking like it had none.
  test("puts a pull request under every issue it closes that is on the board", () => {
    const links = normalizeRelationships([
      {
        __typename: "PullRequest",
        id: "PR_both",
        closingIssuesReferences: { nodes: [{ id: "I_one" }, { id: "I_two" }] },
      },
    ]);
    const shared = { key: "PR_both", kind: "pull-request" };
    const groups = groupByLinkedIssue(
      [{ key: "I_one", kind: "issue" }, shared, { key: "I_two", kind: "issue" }],
      links,
    );
    expect(groups.map((one) => [one.item.key, one.children.map((child) => child.key)])).toEqual([
      ["I_one", ["PR_both"]],
      ["I_two", ["PR_both"]],
    ]);
  });

  test("keeps a pull request on its own when its issue is not on the board", () => {
    const groups = groupByLinkedIssue([pull], byId);
    expect(groups.map((one) => one.item.key)).toEqual(["PR_a"]);
    expect(groups[0].children).toEqual([]);
  });

  test("keeps a pull request that closes nothing on its own", () => {
    expect(groupByLinkedIssue([other], byId).map((one) => one.item.key)).toEqual(["PR_b"]);
  });

  // The order the caller chose is the order the reader asked for.
  test("keeps the order it was given for the top level", () => {
    const groups = groupByLinkedIssue([other, issue, pull], byId);
    expect(groups.map((one) => one.item.key)).toEqual(["PR_b", "I_child"]);
  });

  test("survives being handed something that is not a list", () => {
    expect(groupByLinkedIssue(null, byId)).toEqual([]);
    expect(groupByLinkedIssue([issue], null)).toEqual([{ item: issue, children: [] }]);
  });
});

describe("the people in a pull request's review (ADR 0028)", () => {
  const graph = (over) => [
    {
      __typename: "PullRequest",
      id: "PR_1",
      number: 1,
      state: "OPEN",
      repository: { nameWithOwner: "me/repo" },
      reviewRequests: { totalCount: 0, nodes: [] },
      latestOpinionatedReviews: { nodes: [] },
      closingIssuesReferences: { nodes: [] },
      ...over,
    },
  ];

  test("the reviewers reach the card, with their state", () => {
    const links = normalizeRelationships(
      graph({
        reviewRequests: { totalCount: 1, nodes: [{ requestedReviewer: { login: "ana", avatarUrl: "a" } }] },
        latestOpinionatedReviews: { nodes: [{ state: "CHANGES_REQUESTED", author: { login: "ivan", avatarUrl: "i" } }] },
      }),
    );
    const [item] = applyPullRequestState([{ key: "PR_1", kind: "pull-request" }], links);
    expect(item.reviewers.map((one) => [one.login, one.state])).toEqual([
      ["ivan", "changes-requested"],
      ["ana", "asked"],
    ]);
  });

  // One approval is enough for "Ready to merge" (ADR 0011), and GitHub's
  // verdict stays at REVIEW_REQUIRED until the repository's count is met, so
  // the approvals are counted from each reviewer's latest verdict.
  test("counts the approvals, one per reviewer, on the card and on the link", () => {
    const links = normalizeRelationships(
      graph({
        latestOpinionatedReviews: {
          nodes: [
            { state: "APPROVED", author: { login: "ana" } },
            { state: "COMMENTED", author: { login: "ivan" } },
            { state: "APPROVED", author: { login: "eva" } },
            { state: "DISMISSED", author: { login: "leo" } },
            null,
          ],
        },
      }),
    );
    const [item] = applyPullRequestState([{ key: "PR_1", kind: "pull-request" }], links);
    expect(item.approvals).toBe(2);
    const [none] = applyPullRequestState([{ key: "PR_1", kind: "pull-request" }], normalizeRelationships(graph({})));
    expect(none.approvals).toBe(0);
  });

  // The review row can hide what the reader, or anybody, already approved.
  // `approvedBy` holds every login whose latest verdict is an approval, also
  // when that person was asked to look again: GitHub still counts it.
  test("says who approved, by login", () => {
    const links = normalizeRelationships(
      graph({
        latestOpinionatedReviews: {
          nodes: [
            { state: "APPROVED", author: { login: "ana" } },
            { state: "CHANGES_REQUESTED", author: { login: "ivan" } },
            { state: "APPROVED", author: null },
          ],
        },
      }),
    );
    const [item] = applyPullRequestState([{ key: "PR_1", kind: "pull-request" }], links);
    expect(item.approvedBy).toEqual(["ana"]);
    const [none] = applyPullRequestState([{ key: "PR_1", kind: "pull-request" }], normalizeRelationships(graph({})));
    expect(none.approvedBy).toEqual([]);
  });

  // The review row puts a pull request the reader already reviewed above one
  // they never opened (ADR 0042). The query counts the reader's own submitted
  // reviews, a plain comment included, which `latestOpinionatedReviews` leaves out.
  test("a pull request the reader reviewed before says so on the card", () => {
    const links = normalizeRelationships(graph({ readerReviews: { totalCount: 2 } }));
    const [item] = applyPullRequestState([{ key: "PR_1", kind: "pull-request" }], links);
    expect(item.reviewedByReader).toBe(true);
  });

  // No count is "the board did not ask", which must never read as a review.
  test("no review from the reader, or no answer at all, is not a review", () => {
    for (const over of [{ readerReviews: { totalCount: 0 } }, {}, { readerReviews: null }]) {
      const [item] = applyPullRequestState([{ key: "PR_1", kind: "pull-request" }], normalizeRelationships(graph(over)));
      expect(item.reviewedByReader).toBe(false);
    }
  });

  test("nobody in the review is an empty list, never undefined", () => {
    const links = normalizeRelationships(graph());
    const [item] = applyPullRequestState([{ key: "PR_1", kind: "pull-request" }], links);
    expect(item.reviewers).toEqual([]);
  });

  // A conflict and a red check put the card in "Needs attention", and the rule
  // reads them off the item, so they have to be copied across like the rest
  // (ADR 0011).
  test("whether the branch merges, and the commit the checks ran on, reach the card", () => {
    const links = normalizeRelationships(
      graph({
        mergeable: "CONFLICTING",
        commits: { nodes: [{ commit: { oid: "sha_1" } }] },
      }),
    );
    const [item] = applyPullRequestState([{ key: "PR_1", kind: "pull-request" }], links);
    expect(item.mergeable).toBe("CONFLICTING");
    expect(item.headSha).toBe("sha_1");
  });

  // The graph says whether a pull request is a draft as of this read, so the
  // card takes that answer over the one the list call carried (ADR 0011).
  test("whether a pull request is a draft reaches the card", () => {
    const draft = normalizeRelationships(graph({ isDraft: true }));
    const [item] = applyPullRequestState([{ key: "PR_1", kind: "pull-request", isDraft: false }], draft);
    expect(item.isDraft).toBe(true);
    const ready = normalizeRelationships(graph({ isDraft: false }));
    const [again] = applyPullRequestState([{ key: "PR_1", kind: "pull-request", isDraft: true }], ready);
    expect(again.isDraft).toBe(false);
  });

  // An answer GitHub has not been asked for yet is null, and null is not "no
  // checks": the card draws no dot either way, and the rules claim nothing
  // (ADR 0037).
  test("a pull request the board has not asked about carries no verdict", () => {
    const links = normalizeRelationships(graph({ commits: { nodes: [{ commit: {} }] } }));
    const [item] = applyPullRequestState([{ key: "PR_1", kind: "pull-request" }], links);
    expect(item.checks).toBe(null);
    expect(item.headSha).toBe("");
    expect(item.mergeable).toBe("");
  });

  // What the board asked GitHub about each commit, handed back to every link
  // that names that commit: the card reads it off the pull request, and the
  // column rule reads it off the pull request an issue closes (ADR 0037).
  test("a commit's answer reaches the pull request that sits on it", () => {
    const links = normalizeRelationships(graph({ commits: { nodes: [{ commit: { oid: "sha_1" } }] } }));
    const answered = applyCheckSummaries(links, new Map([["sha_1", { verdict: "failed" }]]));
    const [item] = applyPullRequestState([{ key: "PR_1", kind: "pull-request" }], answered);
    expect(item.checks).toEqual({ verdict: "failed" });
  });

  test("a commit nobody answered about is left alone", () => {
    const links = normalizeRelationships(graph({ commits: { nodes: [{ commit: { oid: "sha_1" } }] } }));
    const answered = applyCheckSummaries(links, new Map());
    const [item] = applyPullRequestState([{ key: "PR_1", kind: "pull-request" }], answered);
    expect(item.checks).toBe(null);
  });

  // An issue carries no review of its own, so it borrows the one from the pull
  // request that decides its column: on the board a face answers "who am I
  // waiting for" (ADR 0028). An issue with no pull request has nobody, and an
  // empty list is never undefined, so every later step reads one shape.
  test("an issue gets the review of the pull request that decides its column", () => {
    const [alone] = applyPullRequestState([{ key: "I_1", kind: "issue" }], {});
    expect(alone.reviewers).toEqual([]);

    const people = [{ login: "ana", name: "Ana", avatarUrl: "", state: "asked" }];
    const links = { I_1: { closedBy: [{ id: "PR_1", state: "open", merged: false, reviewers: people }] } };
    const [withPull] = applyPullRequestState([{ key: "I_1", kind: "issue" }], links);
    expect(withPull.reviewers).toEqual(people);
  });
});

// A card that has children lists them, and each one carries the column it
// would sit in. That column is worked out by the same rule every card uses, so
// a child has to arrive in the shape that rule reads (ADR 0010, ADR 0011).
describe("the children of an issue", () => {
  const WITH_CHILDREN = [
    {
      __typename: "Issue",
      id: "I_parent",
      subIssuesSummary: { total: 3, completed: 1 },
      subIssues: {
        totalCount: 3,
        nodes: [
          {
            id: "I_one",
            number: 11,
            title: "Read the file",
            url: "https://github.com/me/work/issues/11",
            state: "CLOSED",
            closedAt: "2026-09-22T08:00:00Z",
            repository: { nameWithOwner: "me/work" },
          },
          {
            id: "I_two",
            number: 12,
            title: "Write the file",
            url: "https://github.com/me/work/issues/12",
            state: "OPEN",
            closedAt: null,
            repository: { nameWithOwner: "me/work" },
          },
        ],
      },
    },
  ];

  const byId = normalizeRelationships(WITH_CHILDREN);

  test("every child GitHub answered with is on the parent", () => {
    expect(readRelationship(byId, "I_parent").subIssues.children.map((one) => one.number)).toEqual([11, 12]);
  });

  // The summary is the count of every child; the list is only the ones asked
  // for. A parent with more children than the query asks for still says how
  // many there are.
  test("the count comes from the summary, not from the length of the list", () => {
    expect(readRelationship(byId, "I_parent").subIssues).toMatchObject({ total: 3, completed: 1 });
    expect(readRelationship(byId, "I_parent").subIssues.children.length).toBe(2);
  });

  test("a card with no children says so, and never answers undefined", () => {
    expect(readRelationship(byId, "I_nobody").subIssues).toEqual({ total: 0, completed: 0, children: [] });
  });

  // The shape the column rule reads. A child arriving as a link, the shape the
  // parent and the blockers use, would have no `kind` and no `closedAt`, and
  // every closed child would read as unfinished.
  test("a child is a work item, so the column rule can read it", () => {
    const [closed, open] = readRelationship(byId, "I_parent").subIssues.children;
    expect(closed).toMatchObject({
      key: "I_one",
      kind: "issue",
      number: 11,
      title: "Read the file",
      url: "https://github.com/me/work/issues/11",
      repository: "me/work",
      state: "closed",
      closedAt: "2026-09-22T08:00:00Z",
    });
    expect(open).toMatchObject({ key: "I_two", state: "open", closedAt: "" });
  });

  test("the column rule answers for a child", () => {
    const [closed, open] = readRelationship(byId, "I_parent").subIssues.children;
    expect(automaticColumn(closed, null)).toBe("done");
    expect(automaticColumn(open, null)).toBe("todo");
  });

  test("never throws, whatever GitHub answers", () => {
    expect(readChildIssue(null)).toBe(null);
    expect(readChildIssue({ number: 7 })).toBe(null);
    expect(normalizeRelationships([{ __typename: "Issue", id: "I_x", subIssues: { nodes: [7, null] } }])).toMatchObject({
      I_x: { subIssues: { children: [] } },
    });
  });
});

// The board asks again about the children it has just heard of, so a child
// gets the same reading as any other card: the pull requests that would close
// it, and whether their reviewers have been asked to look again (ADR 0010).
describe("childIssueIds", () => {
  test("names every child in the answer, once each", () => {
    const nodes = [
      { __typename: "Issue", id: "I_a", subIssues: { nodes: [{ id: "I_one" }, { id: "I_two" }] } },
      { __typename: "Issue", id: "I_b", subIssues: { nodes: [{ id: "I_two" }] } },
      { __typename: "Issue", id: "I_c" },
    ];
    expect(childIssueIds(nodes)).toEqual(["I_one", "I_two"]);
  });

  test("never throws, whatever GitHub answers", () => {
    expect(childIssueIds(null)).toEqual([]);
    expect(childIssueIds([null, 7, { subIssues: { nodes: [{}, { id: "" }] } }])).toEqual([]);
  });
});

// "Nobody asked" and "nothing to say" are different answers, and only one of
// them may become a state on the screen (ADR 0010).
describe("knowsAbout", () => {
  const byId = normalizeRelationships([{ __typename: "Issue", id: "I_asked" }]);

  test("says whether GitHub was asked about this item", () => {
    expect(knowsAbout(byId, "I_asked")).toBe(true);
    expect(knowsAbout(byId, "I_never")).toBe(false);
  });

  test("never throws, whatever it is handed", () => {
    expect(knowsAbout(null, "I_asked")).toBe(false);
    expect(knowsAbout(byId, undefined)).toBe(false);
  });
});

const issueItem = (over = {}) => ({ key: "I_1", kind: "issue", number: 1, ...over });
const prItem = (over = {}) => ({ key: "PR_1", kind: "pull-request", number: 2, ...over });
const linked = (over = {}) => ({
  id: "PR_1",
  number: 2,
  title: "the work",
  url: "u",
  state: "open",
  merged: false,
  reviewDecision: "",
  reviewRequestCount: 0,
  reviewers: [],
  ...over,
});
const rel = (closedBy = []) => ({ closedBy, closes: [], blockedBy: [], parent: null });

// A card in a column says who the board is waiting on, and for an issue that
// is whoever is in the review of the pull request that decides its column
// (ADR 0028, ADR 0011).
describe("pullRequestFor", () => {
  test("a pull request is its own", () => {
    const self = prItem();
    expect(pullRequestFor(self, null)).toBe(self);
  });

  test("an issue answers with the pull request its column is read from", () => {
    const open = linked({ id: "PR_open" });
    expect(pullRequestFor(issueItem(), rel([open]))).toBe(open);
  });

  // The same order the column rule reads in: an open one is the work still
  // going on, a merged one answers only when nothing is open, and a closed
  // unmerged one is abandoned work that counts for nothing.
  test("a merged pull request answers when nothing is open, and an abandoned one counts for nothing", () => {
    const merged = linked({ id: "PR_merged", merged: true, state: "closed" });
    expect(pullRequestFor(issueItem(), rel([merged]))).toBe(merged);
    const abandoned = linked({ id: "PR_dead", state: "closed", merged: false });
    expect(pullRequestFor(issueItem(), rel([abandoned]))).toBeNull();
  });

  // The real case: an issue was closed by a merged pull request for the API,
  // then reopened for the dashboard part, which a second pull request still
  // builds. GitHub lists both as closing it. Reading the merged one put the
  // issue in "Done" while its work was still open.
  test("an open pull request beats a merged one, because the work is not over", () => {
    const merged = linked({ id: "PR_merged", merged: true, state: "closed" });
    const open = linked({ id: "PR_open" });
    expect(pullRequestFor(issueItem(), rel([merged, open]))).toBe(open);
    expect(pullRequestFor(issueItem(), rel([open, merged]))).toBe(open);
  });

  // The real case: an issue had two open pull requests for the same work. The
  // first in GitHub's list waited on a reviewer; the second was approved and
  // conflicted. Reading the first one put the card in "Awaiting review" while
  // the approved one waited on its author (ADR 0011).
  test("of several open pull requests, the one furthest along decides", () => {
    const waiting = linked({ id: "PR_waiting", reviewRequestCount: 1, mergeable: "CONFLICTING" });
    const approved = linked({ id: "PR_approved", approvals: 1, reviewRequestCount: 1, mergeable: "CONFLICTING" });
    expect(pullRequestFor(issueItem(), rel([waiting, approved]))).toBe(approved);
    expect(pullRequestFor(issueItem(), rel([approved, waiting]))).toBe(approved);
  });

  test("a verdict beats a reviewer asked, which beats nobody asked, which beats a draft", () => {
    const draft = linked({ id: "PR_draft", isDraft: true, approvals: 1 });
    const fresh = linked({ id: "PR_fresh" });
    const asked = linked({ id: "PR_asked", reviewRequestCount: 1 });
    const changes = linked({ id: "PR_changes", reviewDecision: "CHANGES_REQUESTED" });
    expect(pullRequestFor(issueItem(), rel([draft, fresh]))).toBe(fresh);
    expect(pullRequestFor(issueItem(), rel([fresh, asked]))).toBe(asked);
    expect(pullRequestFor(issueItem(), rel([asked, changes]))).toBe(changes);
  });

  test("open pull requests equally far along keep GitHub's order", () => {
    const first = linked({ id: "PR_first", reviewRequestCount: 1 });
    const second = linked({ id: "PR_second", reviewRequestCount: 2 });
    expect(pullRequestFor(issueItem(), rel([first, second]))).toBe(first);
  });

  test("work with no pull request answers with nothing", () => {
    expect(pullRequestFor(issueItem(), rel([]))).toBeNull();
    expect(pullRequestFor(null, null)).toBeNull();
  });
});

describe("withLinkedWork (ADR 0054)", () => {
  const links = normalizeRelationships([
    { __typename: "PullRequest", id: "PR_a", closingIssuesReferences: { nodes: [{ id: "I_a" }] } },
    { __typename: "PullRequest", id: "PR_both", closingIssuesReferences: { nodes: [{ id: "I_b" }, { id: "I_c" }] } },
  ]);
  const issueA = { key: "I_a", kind: "issue" };
  const pullA = { key: "PR_a", kind: "pull-request" };
  const issueB = { key: "I_b", kind: "issue" };
  const issueC = { key: "I_c", kind: "issue" };
  const pullBoth = { key: "PR_both", kind: "pull-request" };
  const lonely = { key: "I_lonely", kind: "issue" };
  const all = [pullA, issueA, issueB, pullBoth, issueC, lonely];
  const keys = (list) => list.map((one) => one.key);

  // The case this exists for: a project filter keeps the issue, and the pull
  // request that does the work is not in the project, so the card lost it.
  test("brings back the pull request that closes a visible issue", () => {
    expect(keys(withLinkedWork([issueA], all, links))).toEqual(["PR_a", "I_a"]);
  });

  test("brings back the issue a visible pull request closes", () => {
    expect(keys(withLinkedWork([pullA], all, links))).toEqual(["PR_a", "I_a"]);
  });

  // A pull request that closes two issues is the work of both, so both come.
  test("brings back every issue a visible pull request closes", () => {
    expect(keys(withLinkedWork([pullBoth], all, links))).toEqual(["I_b", "PR_both", "I_c"]);
  });

  // One step only: the pull request comes back with its issue, but the other
  // issue it closes did not pass and was not paired with anything that did.
  test("brings back the partner only, never the partner's other partners", () => {
    expect(keys(withLinkedWork([issueB], all, links))).toEqual(["I_b", "PR_both"]);
  });

  test("adds nothing to work with no partner, and nothing not on the board", () => {
    expect(keys(withLinkedWork([lonely], all, links))).toEqual(["I_lonely"]);
    expect(keys(withLinkedWork([issueA], [issueA], links))).toEqual(["I_a"]);
  });

  test("keeps the order of the whole list and lists each item once", () => {
    expect(keys(withLinkedWork([issueA, pullA], all, links))).toEqual(["PR_a", "I_a"]);
  });

  test("survives being handed something that is not a list", () => {
    expect(withLinkedWork(null, all, links)).toEqual([]);
    expect(keys(withLinkedWork([issueA], null, links))).toEqual(["I_a"]);
    expect(keys(withLinkedWork([issueA], all, null))).toEqual(["I_a"]);
  });
});
