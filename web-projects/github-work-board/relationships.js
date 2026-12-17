// What GitHub itself says one piece of work has to do with another.
//
// These are the real links, the ones GitHub's own "Relationships" panel shows,
// not anything read out of a description:
//
//   - **Parent issue**, from the sub-issues feature.
//   - **Blocked by**, from issue dependencies.
//   - **Development**, the pull requests that would close an issue, and from the
//     other side the issues a pull request closes.
//
// All of it arrives in one GraphQL call per token, keyed by the same node ids
// the board already holds for every item, so nothing has to be looked up twice
// and no relationship needs a call of its own. See ADR 0010.
//
// This module reads that answer and never throws: one unreadable node must not
// cost the relationships of every other item.

import { reviewPeople } from "./people.js";

const EMPTY = Object.freeze({
  self: null,
  parent: null,
  blockedBy: [],
  blocking: [],
  closedBy: [],
  closes: [],
  subIssues: { total: 0, completed: 0, children: [] },
});

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * Whether every reviewer who asked for changes has been asked to look again.
 *
 * GitHub never clears `reviewDecision`. A pull request that had changes
 * requested keeps that verdict for ever, even after the author does the work
 * and re-requests the review, and GitHub shows both at once: the red "Changes
 * requested" badge, and "Awaiting requested review from <name>". So the
 * verdict alone cannot say whose turn it is, and only this can.
 *
 * **Every** reviewer, not any one of them. Two reviewers asking for changes is
 * two people to satisfy; answering one and calling the work reviewed would
 * hide the other's changes.
 *
 * @param reviews `latestOpinionatedReviews.nodes`, one per reviewer
 * @param requests `reviewRequests.nodes`, who is being waited on right now
 */
export function askedToLookAgain(reviews, requests) {
  const waiting = new Set();
  for (const request of Array.isArray(requests) ? requests : []) {
    // A team has a name and no login, so it can never be the reviewer who
    // asked for changes, and it never satisfies this rule.
    const login = isPlainObject(request) ? request.requestedReviewer?.login : null;
    if (typeof login === "string" && login !== "") waiting.add(login);
  }

  const asked = [];
  for (const review of Array.isArray(reviews) ? reviews : []) {
    if (!isPlainObject(review) || review.state !== "CHANGES_REQUESTED") continue;
    const login = review.author?.login;
    // A review whose author is gone cannot be matched, so it is never answered.
    asked.push(typeof login === "string" && login !== "" ? login : "");
  }

  return asked.length > 0 && asked.every((login) => waiting.has(login));
}

/**
 * The logins whose latest verdict in `latestOpinionatedReviews.nodes` is an
 * approval. The review row hides work by it, and the "+N" mark wears a check.
 */
export function approverLogins(reviews) {
  return (Array.isArray(reviews) ? reviews : [])
    .filter((review) => isPlainObject(review) && review.state === "APPROVED")
    .map((review) => review.author?.login)
    .filter((login) => typeof login === "string" && login !== "");
}

/** How many of `latestOpinionatedReviews.nodes` are an approval. */
export function countApprovals(reviews) {
  return (Array.isArray(reviews) ? reviews : []).filter((review) => isPlainObject(review) && review.state === "APPROVED")
    .length;
}

/**
 * What the checks on a pull request's last commit add up to.
 *
 * GitHub rolls every check on a commit into one verdict, and it hangs off the
 * commit rather than off the pull request, so the query asks for the last
 * commit to reach it. A pull request with no checks at all has no rollup, and
 * that reads as "" rather than as a pass (ADR 0011).
 */
function readHeadSha(value) {
  const commit = isPlainObject(value) ? value.commits?.nodes?.[0]?.commit : null;
  const oid = commit?.oid;
  return typeof oid === "string" ? oid : "";
}

/** One linked item, or null when the answer does not describe one. */
function readLink(value) {
  if (!isPlainObject(value)) return null;
  const id = typeof value.id === "string" && value.id !== "" ? value.id : null;
  if (!id) return null;
  return {
    id,
    number: Number.isInteger(value.number) ? value.number : 0,
    title: typeof value.title === "string" ? value.title : "",
    url: typeof value.url === "string" ? value.url : "",
    // GitHub answers OPEN, CLOSED or MERGED. The board only ever asks whether
    // something is still open, so everything else settles to "closed".
    state: value.state === "OPEN" ? "open" : "closed",
    repository: typeof value.repository?.nameWithOwner === "string" ? value.repository.nameWithOwner : "",
    // Only a pull request carries these. They are what decides a column
    // (ADR 0011), and `reviewDecision` is GitHub's own verdict rather than
    // anything this board works out from a list of reviews.
    merged: value.merged === true,
    // A draft says "not ready yet", so its card is ongoing whatever else is
    // true of it (ADR 0011).
    isDraft: value.isDraft === true,
    reviewDecision: typeof value.reviewDecision === "string" ? value.reviewDecision : "",
    reviewRequestCount: Number.isInteger(value.reviewRequests?.totalCount) ? value.reviewRequests.totalCount : 0,
    // Whether the branch still merges cleanly. A branch that conflicts puts a
    // card in "Needs attention" (ADR 0011), beside a red check. GitHub works
    // `mergeable` out only when asked, so its first answer is often UNKNOWN,
    // which claims nothing.
    mergeable: typeof value.mergeable === "string" ? value.mergeable : "",
    // The commit the checks ran on. It is the key the board keeps their answer
    // under, and it changes the moment anybody pushes (ADR 0037).
    headSha: readHeadSha(value),
    // Filled in by `applyCheckSummaries` once GitHub has answered about that
    // commit. Nothing yet is not "no checks": it is "the board has not asked".
    checks: null,
    // The branch this pull request adds, and the one it targets. A stack is
    // read from these and from nothing else (ADR 0016).
    headRefName: typeof value.headRefName === "string" ? value.headRefName : "",
    baseRefName: typeof value.baseRefName === "string" ? value.baseRefName : "",
    // The repository's default branch. A base that is not it means a stack,
    // even when the other pull request is not on screen (ADR 0020).
    defaultBranch:
      typeof value.repository?.defaultBranchRef?.name === "string" ? value.repository.defaultBranchRef.name : "",
    askedAgain: askedToLookAgain(value.latestOpinionatedReviews?.nodes, value.reviewRequests?.nodes),
    // How many reviewers' latest verdict is an approval. One is enough for
    // "Ready to merge": GitHub keeps `reviewDecision` at REVIEW_REQUIRED until
    // the repository's own count is met, and that count is not readable with
    // the permissions this board asks for (ADR 0011).
    approvals: countApprovals(value.latestOpinionatedReviews?.nodes),
    // Who those approvals are from. The review row can hide what the reader,
    // or anybody, already approved.
    approvedBy: approverLogins(value.latestOpinionatedReviews?.nodes),
    // Everybody in the review, and what each of them is doing about it. The
    // card draws them so the reader can see who is blocking it and who they
    // can chase (ADR 0028).
    reviewers: reviewPeople(value.reviewRequests, value.latestOpinionatedReviews),
    // Whether the reader submitted any review here before, a plain comment
    // included. Only a pull request's own node carries the count, so a linked
    // one reads false. The review row raises these (ADR 0042).
    reviewedByReader: Number(value.readerReviews?.totalCount) > 0,
  };
}

/**
 * One child issue, as a work item rather than as a link.
 *
 * A parent's card lists its children and says which column each one is in, and
 * that column is worked out by the rule every other card uses. The rule reads a
 * work item: it asks for `kind`, and for `closedAt` to tell finished work from
 * open work (ADR 0011, ADR 0017). A link, the shape `parent` and `blockedBy`
 * come in, carries neither, so a child is read into the shape the rule expects.
 *
 * Sub-issues are issues, so `kind` is never anything else.
 */
export function readChildIssue(value) {
  if (!isPlainObject(value)) return null;
  const id = typeof value.id === "string" && value.id !== "" ? value.id : null;
  if (!id) return null;
  return {
    key: id,
    kind: "issue",
    number: Number.isInteger(value.number) ? value.number : 0,
    title: typeof value.title === "string" ? value.title : "",
    url: typeof value.url === "string" ? value.url : "",
    repository: typeof value.repository?.nameWithOwner === "string" ? value.repository.nameWithOwner : "",
    state: value.state === "OPEN" ? "open" : "closed",
    closedAt: typeof value.closedAt === "string" ? value.closedAt : "",
    mergedAt: "",
    labels: [],
    assignees: [],
  };
}

function readChildren(connection) {
  const nodes = isPlainObject(connection) && Array.isArray(connection.nodes) ? connection.nodes : [];
  return nodes.map(readChildIssue).filter(Boolean);
}

/**
 * Every child in one graph answer, once each.
 *
 * The board asks GitHub again about these, in the same pass, so a child is read
 * exactly like any other card: the pull requests that would close it, and
 * whether the reviewer who asked for changes has been asked to look again. The
 * ids are not known until the first answer arrives, which is why it takes a
 * second batch and not a second query shape (ADR 0010).
 */
export function childIssueIds(nodes) {
  const ids = [];
  for (const node of Array.isArray(nodes) ? nodes : []) {
    if (!isPlainObject(node)) continue;
    for (const child of readChildren(node.subIssues)) {
      if (!ids.includes(child.key)) ids.push(child.key);
    }
  }
  return ids;
}

function readLinks(connection) {
  const nodes = isPlainObject(connection) && Array.isArray(connection.nodes) ? connection.nodes : [];
  return nodes.map(readLink).filter(Boolean);
}

/** The GraphQL answer as one lookup, keyed by node id. */
export function normalizeRelationships(nodes) {
  const byId = {};
  for (const node of Array.isArray(nodes) ? nodes : []) {
    if (!isPlainObject(node)) continue;
    const id = typeof node.id === "string" && node.id !== "" ? node.id : null;
    if (!id) continue;
    byId[id] = {
      parent: readLink(node.parent),
      blockedBy: readLinks(node.blockedBy),
      blocking: readLinks(node.blocking),
      closedBy: readLinks(node.closedByPullRequestsReferences),
      closes: readLinks(node.closingIssuesReferences),
      self: readLink({ ...node, id }),
      subIssues: {
        total: Number.isInteger(node.subIssuesSummary?.total) ? node.subIssuesSummary.total : 0,
        completed: Number.isInteger(node.subIssuesSummary?.completed) ? node.subIssuesSummary.completed : 0,
        // The summary counts every child; this holds the ones GitHub was asked
        // for, so a parent with more children than that still says how many.
        children: readChildren(node.subIssues),
      },
    };
  }
  return byId;
}

/** What is known about one item. An item nobody asked about reads as empty, never as missing. */
/**
 * Whether the board asked GitHub about this item at all.
 *
 * Not the same question as "what does it link to": an item nobody asked about
 * and an item with no links both read as empty. A child listed on its parent's
 * card is the case that needs the difference, because the board asks about at
 * most one batch of children and a failed second pass asks about none. Without
 * this, every child the board knows nothing about would read as work with no
 * pull request, which is a state, and a wrong one (ADR 0010).
 */
export function knowsAbout(byId, key) {
  return isPlainObject(byId) && Object.hasOwn(byId, key);
}

export function readRelationship(byId, key) {
  return (isPlainObject(byId) ? byId[key] : null) ?? EMPTY;
}

/**
 * The blockers that still block.
 *
 * A closed blocker is history. Counting it would leave half the board marked
 * blocked for ever, and the word would stop meaning anything.
 */
export function openBlockers(relationship) {
  const blockers = Array.isArray(relationship?.blockedBy) ? relationship.blockedBy : [];
  return blockers.filter((one) => one.state === "open");
}

export function isBlocked(relationship) {
  return openBlockers(relationship).length > 0;
}

/**
 * The pull request an item's column and its review are read from, or null when
 * there is none.
 *
 * For a pull request, itself. For an issue, the pull requests GitHub says would
 * close it: the open one if there is one, and otherwise the merged one. An open
 * one beats a merged one because the work is not over: an issue that a merged
 * pull request closed and somebody reopened for more work lists both, and the
 * merged one would put it in "Done". A merged one still answers alone, because
 * a pull request merged into a branch that is not the default leaves its issue
 * open. A pull request that was closed without merging is abandoned work and
 * counts for nothing: reading it as progress would park the issue in a column
 * it is not in (ADR 0011).
 *
 * Of several open ones, the one furthest along answers (`howFarAlong`), and
 * GitHub's order breaks a tie. Two open pull requests for one issue happen:
 * the first waited on a reviewer while the second was approved and conflicted,
 * and reading the first left the card in "Awaiting review" (ADR 0011).
 *
 * One rule, asked twice: `columns.js` asks it for the column, and the card asks
 * it for the people, because the people a card draws are the people in that
 * pull request's review (ADR 0028). Two rules would let the two disagree.
 */
export function pullRequestFor(item, relationship) {
  if (item?.kind === "pull-request") return item;
  const linked = Array.isArray(relationship?.closedBy) ? relationship.closedBy : [];
  let best = null;
  for (const one of linked) {
    if (one.state !== "open") continue;
    if (best === null || howFarAlong(one) > howFarAlong(best)) best = one;
  }
  return best ?? linked.find((one) => one.merged) ?? null;
}

/**
 * How far along the life of a change one open pull request is: a draft, then
 * nobody asked, then a reviewer asked, then a verdict. A verdict is the last
 * word on the work, so it beats a review still waited on, and the column rules
 * then read that verdict, conflicts and red checks included (ADR 0011).
 */
function howFarAlong(pull) {
  if (pull.isDraft === true) return 0;
  const approved = Number.isFinite(pull.approvals) && pull.approvals > 0;
  if (approved || pull.reviewDecision === "APPROVED" || pull.reviewDecision === "CHANGES_REQUESTED") return 3;
  if (Number.isFinite(pull.reviewRequestCount) && pull.reviewRequestCount > 0) return 2;
  return 1;
}

/**
 * The items again, with what GitHub knows about a pull request's review put on
 * the item the board draws.
 *
 * The issues endpoint does not carry a review verdict, so a pull request on the
 * board would otherwise have no column of its own. The graph answer does carry
 * it, keyed by the same node id, so it is copied across once and every later
 * step reads one shape (ADR 0011).
 *
 * **An issue gets the review of the pull request that decides its column**, and
 * nothing else from it. On the board the question a face answers is "who am I
 * waiting for", and for an issue the answer is in that pull request, not in its
 * assignees. Putting the list on the item is what keeps the face, the filter
 * chips and the filter itself reading the same people (ADR 0028).
 */
export function applyPullRequestState(items, byId) {
  return (Array.isArray(items) ? items : []).map((item) => {
    if (item?.kind !== "pull-request") {
      if (item?.kind !== "issue") return item;
      const pull = pullRequestFor(item, readRelationship(byId, item.key));
      return { ...item, reviewers: pull?.reviewers ?? [] };
    }
    const self = readRelationship(byId, item.key).self;
    if (!self) return item;
    return {
      ...item,
      merged: self.merged,
      isDraft: self.isDraft,
      reviewDecision: self.reviewDecision,
      mergeable: self.mergeable,
      headSha: self.headSha,
      checks: self.checks,
      reviewRequestCount: self.reviewRequestCount,
      headRefName: self.headRefName,
      baseRefName: self.baseRefName,
      defaultBranch: self.defaultBranch,
      askedAgain: self.askedAgain,
      approvals: self.approvals,
      approvedBy: self.approvedBy,
      reviewers: self.reviewers,
      reviewedByReader: self.reviewedByReader,
    };
  });
}

/**
 * Write what GitHub said about each commit onto every link that names it.
 *
 * The board asks about a commit once and keeps the answer (`needsAsking` in
 * `checks.js`), so the answers arrive as a map from commit id to summary. Both
 * the pull request itself and the pull requests an issue closes carry a commit
 * id, and a rule reads whichever of the two answers the card: the column rule
 * asks an issue about the pull request that closes it (ADR 0011, ADR 0037).
 *
 * @param byId the lookup `normalizeRelationships` built
 * @param bySha commit id to summary, as `checks.js` counts one
 * @returns a new lookup; the one handed in is not touched
 */
export function applyCheckSummaries(byId, bySha) {
  const found = (link) => {
    if (!link || typeof link !== "object") return link;
    const summary = bySha instanceof Map ? bySha.get(link.headSha) : null;
    return summary ? { ...link, checks: summary } : link;
  };
  const out = {};
  for (const [id, one] of Object.entries(byId && typeof byId === "object" ? byId : {})) {
    out[id] = {
      ...one,
      self: found(one.self),
      closedBy: Array.isArray(one.closedBy) ? one.closedBy.map(found) : one.closedBy,
    };
  }
  return out;
}

/**
 * The list with each pull request tucked under the issue it closes.
 *
 * A pull request and the issue it closes are one piece of work, and two cards
 * for it is the board asking you to do the same thing twice. A pull request
 * whose issue is not on the board keeps its own place, because hiding it would
 * lose it.
 *
 * A pull request that closes two issues on the board goes inside both cards.
 * Each issue is its own piece of work with that pull request in it, and an
 * issue card with no pull request inside reads as if nothing were open for it.
 * So the same pull request can appear in two groups: anything that counts the
 * pull requests on the board must count each key once.
 *
 * @returns {{item: object, children: object[]}[]} top level in the order given
 */
export function groupByLinkedIssue(items, byId) {
  const list = Array.isArray(items) ? items : [];
  const present = new Set(list.map((item) => item?.key));
  const childrenOf = new Map();
  const nested = new Set();

  for (const item of list) {
    if (item?.kind !== "pull-request") continue;
    const homes = readRelationship(byId, item.key).closes.filter((one) => present.has(one.id));
    for (const home of homes) {
      if (!childrenOf.has(home.id)) childrenOf.set(home.id, []);
      const children = childrenOf.get(home.id);
      if (!children.includes(item)) children.push(item);
      nested.add(item.key);
    }
  }

  return list
    .filter((item) => !nested.has(item?.key))
    .map((item) => ({ item, children: childrenOf.get(item?.key) ?? [] }));
}

/**
 * The visible items again, with the other half of each pair put back.
 *
 * An issue and the pull request that closes it are one piece of work: the
 * issue says what to build and the pull request builds it. When a filter keeps
 * one half and drops the other, the card loses the part the reader was looking
 * for. So when either half passes the filters, both are shown, and
 * `groupByLinkedIssue` nests them in one card as usual (ADR 0054).
 *
 * Only one step: the partner of a partner does not come back, or one pull
 * request that closes two issues would pull the second one past every filter.
 * The pair is read the way `groupByLinkedIssue` reads it, from the pull
 * request's `closes`, so the two never disagree on what a pair is.
 *
 * @param visible the items that passed the filters
 * @param all every item on the board, in the board's order
 * @param byId the relationships, keyed by node id (ADR 0010)
 * @returns the items to show, in the order of `all`, each once
 */
export function withLinkedWork(visible, all, byId) {
  const shown = Array.isArray(visible) ? visible : [];
  const board = Array.isArray(all) ? all : [];
  const wanted = new Set(shown.map((item) => item?.key));
  const passed = new Set(wanted);
  for (const item of board) {
    if (item?.kind !== "pull-request") continue;
    const closes = readRelationship(byId, item.key).closes;
    const issues = Array.isArray(closes) ? closes.map((one) => one.id) : [];
    if (passed.has(item.key)) for (const id of issues) wanted.add(id);
    if (issues.some((id) => passed.has(id))) wanted.add(item.key);
  }
  const onBoard = new Set(board.map((item) => item?.key));
  const out = board.filter((item) => wanted.has(item?.key));
  // Anything visible that the board list does not hold keeps its place at the end.
  return out.concat(shown.filter((item) => !onBoard.has(item?.key)));
}
