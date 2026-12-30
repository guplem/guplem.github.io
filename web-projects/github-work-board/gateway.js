// The only file in this project that touches the network.
//
// It asks GitHub and hands the answer over. It decides nothing: what an answer
// means lives in `workItems.js`, `relationships.js` and `githubErrors.js`, which
// are pure and tested. The board file is not read or written here: the shared
// cloud storage does that with its own gateway (root ADR 0016). Keeping the boundary in one file is what lets every
// other module run under `bun test` with no browser and no network, and it is
// the only place the token is ever attached to a request.
//
// Every call answers with the same shape, and never throws:
//   { ok: true, data }
//   { ok: false, status, message, need }
// `need` is the permission the call required, so the reader can be told which
// one to add. `status: 0` means the request never reached GitHub at all.

import { CHECKS_READ } from "./checks.js";
import { readAnswer, readGraphAnswer } from "./gatewayAnswer.js";
import { PERMISSIONS } from "./permissions.js";
import { OPEN_WORK_MAX_PAGES } from "./refresh.js";
import { childIssueIds } from "./relationships.js";

const API = "https://api.github.com";
const TIMEOUT_MS = 15000;

/**
 * Ask GitHub every time, and let GitHub answer "nothing changed".
 *
 * GitHub answers an authenticated REST call with `Cache-Control: private,
 * max-age=60`. Left alone, the browser serves its own copy for that whole
 * minute, so a board set to refresh every 30 seconds would show the same answer
 * twice and look broken (ADR 0025).
 *
 * `no-cache` is not `no-store`. The browser keeps the copy and asks GitHub
 * whether it is still good, sending the `ETag` it already holds. GitHub answers
 * `304 Not Modified` when nothing changed, the browser hands over the copy it
 * had, and **a 304 costs nothing against the rate limit**. So this makes the
 * board more correct and cheaper at the same time.
 */
const CACHE_MODE = "no-cache";

async function call(token, path, { method = "GET", body = null, need = "" } = {}) {
  const headers = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers["Content-Type"] = "application/json";

  let response;
  try {
    response = await fetch(`${API}${path}`, {
      method,
      headers,
      cache: CACHE_MODE,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout ? AbortSignal.timeout(TIMEOUT_MS) : undefined,
    });
  } catch {
    return { ok: false, status: 0, message: "The request never completed.", need };
  }

  const payload = await response.json().catch(() => null);
  return readAnswer(response, payload, need);
}

/** One GraphQL query. GraphQL says 200 even when it answers nothing (`gatewayAnswer.js`). */
async function graph(token, query, variables, need) {
  return readGraphAnswer(await call(token, "/graphql", { method: "POST", need, body: { query, variables } }), need);
}

/** Who the token belongs to. Also the cheapest proof that the token is valid at all. */
export function fetchViewer(token) {
  return call(token, "/user", { need: PERMISSIONS.metadata });
}


/**
 * The workflow runs on one commit.
 *
 * This is how the board reads the checks, because `statusCheckRollup` needs a
 * permission a fine-grained token cannot carry (ADR 0037). It answers the runs
 * of GitHub Actions, and not a check posted by another service, which is the
 * price of the only door that opens.
 *
 * `exclude_pull_requests` drops the pull request objects GitHub otherwise
 * repeats inside every run, which is most of the answer's size and none of its
 * use here.
 */
export function fetchWorkflowRuns(token, repository, sha = "") {
  const where = String(repository).split("/").map(encodeURIComponent).join("/");
  // No commit means "any run in this repository", which is what Settings asks
  // to prove the token may read them at all (ADR 0005).
  const only = sha === "" ? "per_page=1" : `head_sha=${encodeURIComponent(sha)}&per_page=${CHECKS_READ}`;
  return call(token, `/repos/${where}/actions/runs?${only}&exclude_pull_requests=true`, {
    need: PERMISSIONS.actionsRead,
  });
}

/**
 * One issue by its number, for the fields it carries.
 *
 * Asked only while the board is sorted by a field, about an issue that a pull
 * request on screen closes and that is not the reader's own (ADR 0055). REST
 * and not the relationship query: the answer has the shape `fields.js` reads
 * already, and every reader would pay for the query on every refresh.
 */
export function fetchIssue(token, repository, number) {
  const where = String(repository).split("/").map(encodeURIComponent).join("/");
  return call(token, `/repos/${where}/issues/${Number(number)}`, { need: PERMISSIONS.issuesRead });
}

/**
 * One repository this token can reach, whichever GitHub names first.
 *
 * Settings needs somewhere to try a repository permission, and a token that has
 * returned no work still reaches repositories. A token that reaches none is
 * broken in a way the row can say plainly.
 */
export function fetchFirstRepository(token) {
  return call(token, "/user/repos?per_page=1&sort=pushed", { need: PERMISSIONS.metadata });
}

/**
 * One private repository this token can reach, or none.
 *
 * A token waiting for an organisation's approval reads public data only, so
 * this answers an empty list for it. The board asks only about a token that
 * found no work at all (ADR 0041).
 */
export function fetchPrivateRepository(token) {
  return call(token, "/user/repos?visibility=private&per_page=1", { need: PERMISSIONS.metadata });
}

/**
 * The organisations a person belongs to in public.
 *
 * `GET /user/orgs` answers an empty list to every fine-grained token, so this
 * public list is the only one a token can read. A membership is private by
 * default, so it is often empty too (ADR 0041).
 */
export function fetchPublicOrganisations(token, login) {
  return call(token, `/users/${encodeURIComponent(login)}/orgs?per_page=100`, { need: PERMISSIONS.metadata });
}

/**
 * Every open issue assigned to the token's owner, across every repository the
 * token can read. Pull requests come back in this answer too, and the board
 * keeps both (ADR 0006).
 *
 * It follows the pages, or the work past the first 100 items is missing and
 * nothing says so. A page that fails fails the read: half a list looks exactly
 * like a whole one, and the board keeps its last answer instead (ADR 0056).
 */
export async function fetchAssignedIssues(token) {
  const all = [];
  for (let page = 1; page <= OPEN_WORK_MAX_PAGES; page += 1) {
    const answer = await call(token, `/issues?filter=assigned&state=open&sort=updated&per_page=100&page=${page}`, {
      need: PERMISSIONS.issuesRead,
    });
    if (!answer.ok) return answer;
    const rows = Array.isArray(answer.data) ? answer.data : [];
    all.push(...rows);
    if (rows.length < 100) break;
  }
  return { ok: true, data: all };
}

/** How many closed items one page holds, and how many pages the board will ask for. */
export const FINISHED_PAGE_SIZE = 100;
export const FINISHED_MAX_PAGES = 5;

/**
 * The work assigned to this token's owner that has already closed.
 *
 * The board otherwise asks only for open work, so a merged pull request never
 * reached it and "Done" was a column that could not fill (ADR 0017).
 *
 * `since` filters on when a thing was last touched, not on when it closed, so
 * this answer also holds work closed months ago that somebody commented on
 * this morning. `workItems.finishedBetween` is what narrows it to the truth.
 *
 * **It follows the pages.** One day of finished work fits in one page and the
 * loop stops after it, but the last column can be asked about a whole week,
 * which was measured at more than a hundred items on a real account. Without
 * this, a week would quietly under-report (ADR 0034). Five pages is the stop:
 * a reader asking about a range that big is past what a board can show anyway,
 * and an unbounded loop on somebody's rate limit is not a thing to ship.
 *
 * A page that fails after the first one keeps what already arrived: a partial
 * answer to "what finished last week" beats no answer at all.
 */
export async function fetchFinishedWork(token, since) {
  const from = encodeURIComponent(typeof since === "string" ? since : "");
  const all = [];
  for (let page = 1; page <= FINISHED_MAX_PAGES; page += 1) {
    const answer = await call(
      token,
      `/issues?filter=assigned&state=closed&since=${from}&sort=updated&per_page=${FINISHED_PAGE_SIZE}&page=${page}`,
      { need: PERMISSIONS.issuesRead },
    );
    if (!answer.ok) return page === 1 ? answer : { ok: true, data: all };
    const rows = Array.isArray(answer.data) ? answer.data : [];
    all.push(...rows);
    if (rows.length < FINISHED_PAGE_SIZE) break;
  }
  return { ok: true, data: all };
}

/**
 * Everything GitHub itself links to an item: its parent issue, what blocks it,
 * and the pull requests that would close it.
 *
 * One call for a whole batch, keyed by the node ids the board already holds, so
 * no relationship costs a call of its own. GraphQL takes at most 100 ids at a
 * time, and the caller sends one batch per token: a node id from one owner is
 * not readable by another owner's token (ADR 0010).
 *
 * `includeClosedPrs` must stay true. A merged pull request is a closed one, so
 * leaving it out would hide exactly the work that belongs in "Done today".
 *
 * The two branch names are asked for because a stacked pull request is one
 * whose `baseRefName` is another's `headRefName`. That is the only honest way
 * to read a stack: a "depends on #4979" in a description is a guess (ADR 0016).
 *
 * The reviews are asked for because GitHub never clears `reviewDecision`. Only
 * the reviewers waited on right now, set beside the reviewers who asked for
 * changes, say whose turn it is (ADR 0011). `latestOpinionatedReviews` answers
 * one review per reviewer and leaves out plain comments, which carry no
 * verdict.
 *
 * `name` and `avatarUrl` are asked for on both the requested reviewer and the
 * review's author so a card can draw a face for each of them (ADR 0028).
 *
 * `isDraft` is asked for because a draft is ongoing whatever else is true of
 * it: its author is still working on it (ADR 0011). A scalar field adds no
 * points to the query.
 *
 * `mergeable` is asked for because a branch that conflicts wants the author, so
 * it belongs in "Needs attention" beside changes requested (ADR 0011). GitHub
 * works it out only when somebody asks, so the first answer for a quiet pull
 * request is `UNKNOWN` and the next refresh answers properly.
 *
 * **The last commit is asked for its id, and never for its
 * `statusCheckRollup`.** The rollup is the obvious way to read the checks, and
 * it is unreadable here: it needs the Checks permission, and GitHub offers no
 * such permission on a fine-grained token, which is the only kind this board
 * asks for. It answers null, with no error the reader would ever see. The board
 * reads the workflow runs on that commit id instead, through `fetchWorkflowRuns`
 * below (ADR 0037).
 *
 * `subIssues` names the children, and `closedAt` with `state` is what says
 * whether a child is finished. Twenty of them, because the list itself is free:
 * it adds no nested connection, so 10 and 50 both cost the same 18 points. What
 * it does spend is room in the second pass below, which is one batch of 100
 * ids, so twenty is five parents' worth of children before anybody loses a
 * state. Nothing else about a child is asked for here:
 * the second pass below asks about the children themselves, with this same
 * query, so a child is read exactly like any other card.
 *
 * **Five pull requests that would close an issue, not twenty.** GraphQL is
 * charged by how much a query could return, and that one number decided most
 * of the bill: a full batch of 100 items cost 42 points at twenty and costs 12
 * at five, measured with `rateLimit(dryRun: true)`. Nothing reads past the
 * merged one or the first open one (`columns.pullRequestState`), and the room
 * that made is what pays for the second pass below (ADR 0025).
 *
 * **`readerReviews` counts the reader's own submitted reviews, comments
 * included.** The review row raises a pull request the reader reviewed before
 * (ADR 0042). `latestOpinionatedReviews` cannot answer it, because it leaves a
 * plain comment out. `first: 1` with only `totalCount` read costs nothing: a
 * full batch measured 18 points with it and 18 without. It is asked only when
 * the login is known, because an empty `author` counts everybody's reviews.
 */
const RELATIONSHIPS_QUERY = `query($ids: [ID!]!, $login: String, $knowsReader: Boolean!) {
  nodes(ids: $ids) {
    __typename
    ... on Issue {
      id
      parent { id number title url repository { nameWithOwner } }
      blockedBy(first: 20) { nodes { id number title state url } }
      subIssuesSummary { total completed }
      subIssues(first: 20) {
        nodes { id number title url state closedAt repository { nameWithOwner } }
      }
      closedByPullRequestsReferences(first: 5, includeClosedPrs: true) {
        nodes {
          id number title state url isDraft merged reviewDecision mergeable headRefName baseRefName
          repository { nameWithOwner defaultBranchRef { name } }
          commits(last: 1) { nodes { commit { oid } } }
          reviewRequests(first: 20) { totalCount nodes { requestedReviewer { ... on User { login name avatarUrl } } } }
          latestOpinionatedReviews(first: 20) { nodes { state author { login avatarUrl ... on User { name } } } }
        }
      }
    }
    ... on PullRequest {
      id
      number
      title
      url
      state
      isDraft
      merged
      reviewDecision
      mergeable
      headRefName
      baseRefName
      repository { nameWithOwner defaultBranchRef { name } }
      commits(last: 1) { nodes { commit { oid } } }
      reviewRequests(first: 20) { totalCount nodes { requestedReviewer { ... on User { login name avatarUrl } } } }
      latestOpinionatedReviews(first: 20) { nodes { state author { login avatarUrl ... on User { name } } } }
      readerReviews: reviews(first: 1, author: $login, states: [APPROVED, CHANGES_REQUESTED, COMMENTED, DISMISSED]) @include(if: $knowsReader) { totalCount }
      closingIssuesReferences(first: 20) { nodes { id number title state url } }
    }
  }
}`;

/** How many ids GraphQL accepts in one `nodes` call. */
export const RELATIONSHIP_BATCH = 100;

async function askAbout(token, ids, login) {
  const found = [];
  for (let start = 0; start < ids.length; start += RELATIONSHIP_BATCH) {
    const batch = ids.slice(start, start + RELATIONSHIP_BATCH);
    const variables = { ids: batch, login, knowsReader: login !== null };
    const answer = await graph(token, RELATIONSHIPS_QUERY, variables, PERMISSIONS.issuesRead);
    if (!answer.ok) return { ok: false, answer, found };
    // GraphQL answers 200 with an `errors` array when part of a query fails.
    // A partial answer is still worth keeping: the board shows what it got.
    found.push(...(Array.isArray(answer.data?.data?.nodes) ? answer.data.data.nodes : []));
  }
  return { ok: true, found };
}

/**
 * @param login the token owner's login, so each pull request can say whether
 *   they reviewed it before (ADR 0042); empty when unknown
 */
export async function fetchRelationships(token, ids, login = "") {
  const wanted = Array.isArray(ids) ? ids.filter((id) => typeof id === "string" && id !== "") : [];
  if (wanted.length === 0) return { ok: true, data: [] };
  const reader = typeof login === "string" && login !== "" ? login : null;

  const first = await askAbout(token, wanted, reader);
  if (!first.ok) return first.answer;

  // A child is not on the board and its id is not known until the answer above
  // arrives, so it takes a second pass. The same query, so a child is read
  // exactly like any other card, and only when a card on the board has children
  // at all (ADR 0010).
  const asked = new Set(wanted);
  // One batch, never more. A board of a hundred parents with ten children each
  // would otherwise spend ten more calls on work that is only mentioned on a
  // card. A child nobody asked about has no answer here, and `app.js` says
  // nothing about its column rather than guessing one (ADR 0025).
  const children = childIssueIds(first.found)
    .filter((id) => !asked.has(id))
    .slice(0, RELATIONSHIP_BATCH);
  if (children.length === 0) return { ok: true, data: first.found };

  // A failed second pass costs the children's columns and nothing else, so the
  // board keeps the answer it already has rather than reporting an error over
  // work that is only mentioned on a card.
  const second = await askAbout(token, children, reader);
  return { ok: true, data: [...first.found, ...second.found] };
}

/**
 * The GitHub projects each item is in, by name and link (ADR 0051).
 *
 * **A query of its own, never a field in the relationship query.**
 * `projectItems` needs the organisation permission "Projects: read", which is
 * optional. GitHub refuses an item the token may not read with an `errors`
 * entry and a null in its place, and a null inside a list it promises is
 * never empty climbs up to the whole node. In the relationship query that
 * would take the item's parent, blockers and pull requests with it. Here it
 * takes the projects and nothing else.
 *
 * Ten projects for each item: nobody files one issue in more. A full batch
 * costs about one point, because `projectItems` is the only connection and
 * nothing is nested under it (ADR 0025, `GRAPHQL_POINTS_PER_TOKEN`). Only the
 * name and the link are asked for; a project's own fields are not read
 * (ADR 0047). Never nest a connection under it without measuring again.
 *
 * The answer is the whole GraphQL body, `{ data, errors }`, so
 * `projects.readProjectsAnswer` can tell a missing permission from a project
 * that is simply out of reach. A batch that fails keeps the batches before it.
 */
const PROJECTS_QUERY = `query($ids: [ID!]!) {
  nodes(ids: $ids) {
    ... on Issue { id projectItems(first: 10) { nodes { project { id title url closed } } } }
    ... on PullRequest { id projectItems(first: 10) { nodes { project { id title url closed } } } }
  }
}`;

export async function fetchProjects(token, ids) {
  const wanted = Array.isArray(ids) ? ids.filter((id) => typeof id === "string" && id !== "") : [];
  const nodes = [];
  const errors = [];
  for (let start = 0; start < wanted.length; start += RELATIONSHIP_BATCH) {
    const batch = wanted.slice(start, start + RELATIONSHIP_BATCH);
    const answer = await graph(token, PROJECTS_QUERY, { ids: batch }, PERMISSIONS.projectsRead);
    if (!answer.ok) return start === 0 ? answer : { ok: true, data: { data: { nodes }, errors } };
    nodes.push(...(Array.isArray(answer.data?.data?.nodes) ? answer.data.data.nodes : []));
    if (Array.isArray(answer.data?.errors)) errors.push(...answer.data.errors);
  }
  return { ok: true, data: { data: { nodes }, errors } };
}

/**
 * Whether each item a note is filed under is still open, for the suggested
 * cleanup (ADR 0043).
 *
 * Asked only when the reader opens that screen, never on a refresh: a reader
 * with three hundred notes would otherwise spend three calls per token on every
 * tick (ADR 0025). The query asks for the item and nothing linked to it, so a
 * full batch costs one point.
 *
 * Every token is asked about every id, because a note does not say which owner
 * its item belongs to. A token answers null for an item it cannot see, which
 * `cleanup.readItemStates` skips. A failed batch keeps the batches already
 * answered: a partial cleanup list is still a true one.
 */
const ITEM_STATES_QUERY = `query($ids: [ID!]!) {
  nodes(ids: $ids) {
    __typename
    ... on Issue { id number title url state closedAt repository { nameWithOwner } }
    ... on PullRequest { id number title url state merged closedAt repository { nameWithOwner } }
  }
}`;

export async function fetchItemStates(token, ids) {
  const wanted = Array.isArray(ids) ? ids.filter((id) => typeof id === "string" && id !== "") : [];
  const found = [];
  for (let start = 0; start < wanted.length; start += RELATIONSHIP_BATCH) {
    const batch = wanted.slice(start, start + RELATIONSHIP_BATCH);
    const answer = await graph(token, ITEM_STATES_QUERY, { ids: batch }, PERMISSIONS.issuesRead);
    if (!answer.ok) return start === 0 ? answer : { ok: true, data: found };
    found.push(...(Array.isArray(answer.data?.data?.nodes) ? answer.data.data.nodes : []));
  }
  return { ok: true, data: found };
}

/**
 * Every open pull request waiting for a review from this token's owner.
 *
 * A review waiting on you is not assigned to you, so the issues endpoint never
 * shows it. Search is the only endpoint that answers "waiting on me", and it
 * answers in a slightly different shape: `workItems.js` reads both (ADR 0013).
 */
export function fetchReviewRequests(token) {
  const query = encodeURIComponent("is:open is:pr review-requested:@me archived:false");
  return call(token, `/search/issues?q=${query}&per_page=100&sort=updated&order=asc`, {
    need: PERMISSIONS.pullRequestsRead,
  });
}


