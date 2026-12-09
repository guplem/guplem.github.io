// Narrowing the list: by kind, by organization, by repository, by label, by milestone, by
// project, by issue field (`fields.js`), by blocking, and by person.
//
// Two rules, and they pull in opposite directions on purpose:
//
//   - **Within one kind of filter, the chosen values widen.** Two labels means
//     "either of these". Somebody who picks `bug` and then `urgent` is casting a
//     wider net, not asking for the items carrying both, which is usually none.
//   - **Across the kinds of filter, each one narrows.** A kind and a repository
//     chosen together means both must hold.
//
// The chosen values travel in the address bar (`urlState.js`), so a filtered
// board can be sent to yourself or bookmarked. See ADR 0009.

import { availableFieldFilters, filterByFields } from "./fields.js";
import { openBlockers, readRelationship, withLinkedWork } from "./relationships.js";

/** The kinds a person can ask for. Named in links, so an id is never changed. */
export const DEFAULT_KIND = "all";

export const KIND_FILTERS = [
  { id: "all", label: "All" },
  { id: "issue", label: "Issues" },
  { id: "pull-request", label: "Pull requests" },
];

const KNOWN_KINDS = new Set(KIND_FILTERS.map((one) => one.id));

/** One of the kinds above, whatever was asked for. */
export function readKind(value) {
  return typeof value === "string" && KNOWN_KINDS.has(value) ? value : DEFAULT_KIND;
}

/**
 * Whether the review row shows the drafts. Named in links, so an id is never
 * changed. "ready" leaves the drafts out: a draft says "not ready yet", so a
 * reader clearing their reviews may want only the work that asks for them now.
 */
export const DEFAULT_REVIEW_DRAFTS = "all";

export const REVIEW_DRAFT_FILTERS = [
  { id: "all", label: "All" },
  { id: "ready", label: "Not drafts" },
];

const KNOWN_REVIEW_DRAFTS = new Set(REVIEW_DRAFT_FILTERS.map((one) => one.id));

/** One of the draft choices above, whatever was asked for. */
export function readReviewDrafts(value) {
  return typeof value === "string" && KNOWN_REVIEW_DRAFTS.has(value) ? value : DEFAULT_REVIEW_DRAFTS;
}

/** The review row's pull requests, with the drafts left out when the reader asked. Order is kept. */
export function filterReviewDrafts(items, choice) {
  const list = Array.isArray(items) ? items : [];
  if (readReviewDrafts(choice) !== "ready") return [...list];
  return list.filter((item) => item?.isDraft !== true);
}

/**
 * Whether the review row shows the work already approved. Named in links, so
 * an id is never changed. "not-mine" leaves out what the reader approved, so
 * only the work still waiting on their verdict stays. "none" leaves out what
 * anybody approved, so the reviews nobody has cleared come first.
 */
export const DEFAULT_REVIEW_APPROVALS = "all";

export const REVIEW_APPROVAL_FILTERS = [
  { id: "all", label: "All" },
  { id: "not-mine", label: "Not approved by me" },
  { id: "none", label: "No approvals" },
];

const KNOWN_REVIEW_APPROVALS = new Set(REVIEW_APPROVAL_FILTERS.map((one) => one.id));

/** One of the approval choices above, whatever was asked for. */
export function readReviewApprovals(value) {
  return typeof value === "string" && KNOWN_REVIEW_APPROVALS.has(value) ? value : DEFAULT_REVIEW_APPROVALS;
}

/**
 * The review row's pull requests, with the approved ones left out when the
 * reader asked. Order is kept. A login matches in any case, as on GitHub.
 *
 * @param readers the logins the reader signed in with
 */
export function filterReviewApprovals(items, choice, readers = []) {
  const list = Array.isArray(items) ? items : [];
  const chosen = readReviewApprovals(choice);
  if (chosen === DEFAULT_REVIEW_APPROVALS) return [...list];
  const reader = new Set((Array.isArray(readers) ? readers : []).map((login) => String(login).toLowerCase()));
  return list.filter((item) => {
    const approvers = (Array.isArray(item?.approvedBy) ? item.approvedBy : []).map((login) => String(login).toLowerCase());
    if (chosen === "none") return approvers.length === 0;
    return !approvers.some((login) => reader.has(login));
  });
}

function asList(value) {
  return Array.isArray(value) ? value.filter((one) => typeof one === "string" && one !== "") : [];
}

/**
 * Where a piece of work stands against GitHub's "blocked by" links (ADR 0052).
 * Named in links, so an id is never changed. "Not blocked" is the one a
 * reader picks to hide the work nobody can start yet.
 */
export const BLOCKING_FILTERS = [
  { id: "not-blocked", label: "Not blocked" },
  { id: "blocked", label: "Blocked" },
  { id: "blocking", label: "Blocks other work" },
];

const KNOWN_BLOCKING = new Set(BLOCKING_FILTERS.map((one) => one.id));

/** The blocking states asked for, with any id the page does not know left out. */
function readBlocking(value) {
  return asList(value).filter((one) => KNOWN_BLOCKING.has(one));
}

function openBlockerIds(links, key) {
  return openBlockers(readRelationship(links, key)).map((link) => link.id);
}

/**
 * The blocking states of each item, keyed by the item, each a Set of ids.
 *
 * - **Blocked**: an open blocker, read through `openBlockers`, the rule that
 *   draws the "Blocked" pill. A pull request is as blocked as an issue it
 *   would close, because it travels in that issue's card (ADR 0016).
 * - **Not blocked**: everything else, work with no relationships read included.
 * - **Blocks other work**: an open blocker of another item in the list. Only
 *   the work handed in counts, as in the smart order (ADR 0050).
 *
 * @param items the board's work items
 * @param links the relationships, keyed by node id (ADR 0010)
 */
export function blockingStates(items, links) {
  const list = (Array.isArray(items) ? items : []).filter((item) => item && typeof item.key === "string");
  const holdingUp = new Set();
  for (const item of list) {
    for (const id of openBlockerIds(links, item.key)) if (id !== item.key) holdingUp.add(id);
  }
  const states = new Map();
  for (const item of list) {
    const closes = Array.isArray(readRelationship(links, item.key).closes) ? readRelationship(links, item.key).closes : [];
    const blocked =
      openBlockerIds(links, item.key).length > 0 ||
      (item.kind === "pull-request" && closes.some((issue) => openBlockerIds(links, issue?.id).length > 0));
    const own = new Set([blocked ? "blocked" : "not-blocked"]);
    if (holdingUp.has(item.key)) own.add("blocking");
    states.set(item.key, own);
  }
  return states;
}

/**
 * The owner half of `owner/repository`: the account or the organisation the
 * work lives in. An empty string when the name has no owner.
 */
export function ownerOf(repository) {
  if (typeof repository !== "string") return "";
  const slash = repository.indexOf("/");
  return slash > 0 ? repository.slice(0, slash) : "";
}

/** The items still worth showing. The list handed in is not changed or reordered. */
export function filterWorkItems(items, { kind, owners, repositories, labels, milestones, projects, fields, blocking, links } = {}) {
  const list = Array.isArray(items) ? items : [];
  const wantedKind = readKind(kind);
  // The whole owner, so `acme` never takes in `acme-labs`.
  const wantedOwners = new Set(asList(owners));
  const wantedRepositories = new Set(asList(repositories));
  const wantedLabels = new Set(asList(labels));
  // By name, across repositories, the way a label is chosen (ADR 0045).
  const wantedMilestones = new Set(asList(milestones));
  // By name too: one project holds work from many repositories (ADR 0051).
  const wantedProjects = new Set(asList(projects));
  // Read from GitHub's links, over the whole list handed in (ADR 0052).
  const wantedBlocking = readBlocking(blocking);
  const states = wantedBlocking.length > 0 ? blockingStates(list, links) : null;

  // Each field is a kind of its own: two values of one field widen, two
  // fields narrow (ADR 0047).
  return filterByFields(list, fields).filter((item) => {
    if (wantedKind !== DEFAULT_KIND && item?.kind !== wantedKind) return false;
    if (wantedOwners.size > 0 && !wantedOwners.has(ownerOf(item?.repository))) return false;
    if (wantedRepositories.size > 0 && !wantedRepositories.has(item?.repository)) return false;
    if (wantedLabels.size > 0) {
      const carried = Array.isArray(item?.labels) ? item.labels : [];
      if (!carried.some((label) => wantedLabels.has(label?.name))) return false;
    }
    if (wantedMilestones.size > 0 && !wantedMilestones.has(item?.milestone?.title)) return false;
    if (wantedProjects.size > 0) {
      const carried = Array.isArray(item?.projects) ? item.projects : [];
      if (!carried.some((project) => wantedProjects.has(project?.title))) return false;
    }
    if (states && !wantedBlocking.some((id) => states.get(item?.key)?.has(id))) return false;
    return true;
  });
}

/**
 * The items where one of the chosen people appears, under the field named.
 *
 * Two lists ask two different questions of the same shape of answer. The review
 * row asks whose work this is, so it reads `assignees`. The board asks who is in
 * the review, so it reads `reviewers` (ADR 0028). Within the filter the chosen
 * people widen, exactly like labels: two people means either of them (ADR 0009).
 *
 * @param items the list to narrow
 * @param logins the people the reader chose
 * @param field `"assignees"` or `"reviewers"`
 */
export function filterByPerson(items, logins, field) {
  const list = Array.isArray(items) ? items : [];
  const wanted = new Set(asList(logins));
  if (wanted.size === 0) return [...list];
  return list.filter((item) => {
    const people = Array.isArray(item?.[field]) ? item[field] : [];
    return people.some((one) => wanted.has(one?.login));
  });
}

/**
 * The items the board draws, with every filter the reader chose.
 *
 * An issue and the pull request that closes it are one piece of work, so when
 * either one passes the filters, both are shown and nest in one card
 * (ADR 0054). The kind switch runs after that pairing, because it says which
 * cards to draw: "Pull requests" never brings an issue card back.
 *
 * @param items every item on the board
 * @param choices the board state: the chosen filters, `reviewers` and `links`
 */
export function filterBoardItems(items, choices = {}) {
  const list = Array.isArray(items) ? items : [];
  const passed = filterByPerson(filterWorkItems(list, { ...choices, kind: DEFAULT_KIND }), choices.reviewers, "reviewers");
  return filterWorkItems(withLinkedWork(passed, list, choices.links), { kind: choices.kind });
}

/** Everybody the list names under one field, each once, in the order they read. */
function availablePeople(items, field) {
  const byLogin = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    for (const one of Array.isArray(item?.[field]) ? item[field] : []) {
      if (one && typeof one.login === "string" && one.login !== "" && !byLogin.has(one.login)) {
        byLogin.set(one.login, one);
      }
    }
  }
  return [...byLogin.values()].sort((a, b) =>
    String(a.name ?? a.login).localeCompare(String(b.name ?? b.login), undefined, { sensitivity: "base" }),
  );
}

/** Everybody the review row's work is assigned to. */
export function availableAssignees(items) {
  return availablePeople(items, "assignees");
}

/** Everybody in a review on the board. */
export function availableReviewers(items) {
  return availablePeople(items, "reviewers");
}

function sortedUnique(values) {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}

/** Every repository the list mentions, each once. */
export function availableRepositories(items) {
  const list = Array.isArray(items) ? items : [];
  return sortedUnique(list.map((item) => item?.repository).filter((name) => typeof name === "string" && name !== ""));
}

/** Every owner the list's repositories belong to, each once. */
export function availableOwners(items) {
  return sortedUnique(availableRepositories(items).map(ownerOf).filter((name) => name !== ""));
}

/** Every label the list carries, each once. */
export function availableLabels(items) {
  const list = Array.isArray(items) ? items : [];
  const names = list.flatMap((item) => (Array.isArray(item?.labels) ? item.labels.map((label) => label?.name) : []));
  return sortedUnique(names.filter((name) => typeof name === "string" && name !== ""));
}

/** Every milestone the list is in, each once, by name. */
export function availableMilestones(items) {
  const list = Array.isArray(items) ? items : [];
  const names = list.map((item) => item?.milestone?.title);
  return sortedUnique(names.filter((name) => typeof name === "string" && name !== ""));
}

/** Every project the list is in, each once, by name (ADR 0051). */
export function availableProjects(items) {
  const list = Array.isArray(items) ? items : [];
  const names = list.flatMap((item) => (Array.isArray(item?.projects) ? item.projects.map((one) => one?.title) : []));
  return sortedUnique(names.filter((name) => typeof name === "string" && name !== ""));
}

/** The tooltip on a card's label, which is a filter chip (ADR 0049). */
export function labelFilterTip(name, pressed) {
  return pressed ? `Show everything again, not only ${name}` : `Show only the work labelled ${name}`;
}

/** The tooltip on a card's repository name, which is a filter chip (ADR 0049). */
export function repositoryFilterTip(name, pressed) {
  return pressed ? `Show everything again, not only ${name}` : `Show only the work in ${name}`;
}

/** A value added when it is missing, removed when it is there. The list is not changed. */
export function toggleInList(list, value) {
  const current = asList(list);
  return current.includes(value) ? current.filter((one) => one !== value) : [...current, value];
}

/**
 * How many narrowings are in force.
 *
 * The "clear" button appears only when this is more than zero, so it is what
 * gives the reader a way out of a list they have filtered down to nothing.
 */
export function activeFilterCount({
  kind,
  owners,
  repositories,
  labels,
  milestones,
  projects,
  fields,
  blocking,
  assignees,
  reviewers,
  reviewDrafts,
  reviewApprovals,
} = {}) {
  return (
    (readKind(kind) === DEFAULT_KIND ? 0 : 1) +
    (readReviewDrafts(reviewDrafts) === DEFAULT_REVIEW_DRAFTS ? 0 : 1) +
    (readReviewApprovals(reviewApprovals) === DEFAULT_REVIEW_APPROVALS ? 0 : 1) +
    asList(owners).length +
    asList(repositories).length +
    asList(labels).length +
    asList(milestones).length +
    asList(projects).length +
    asList(fields).length +
    readBlocking(blocking).length +
    asList(assignees).length +
    asList(reviewers).length
  );
}

/**
 * How many of the board's own narrowings are in force.
 *
 * The assignee control, the draft choice and the approval choice narrow the
 * review row, not the board, so the count on the filter bar leaves them out
 * (ADR 0049).
 */
export function boardFilterCount(chosen = {}) {
  return activeFilterCount({
    ...chosen,
    assignees: [],
    reviewDrafts: DEFAULT_REVIEW_DRAFTS,
    reviewApprovals: DEFAULT_REVIEW_APPROVALS,
  });
}

/**
 * The menus the filter bar offers, one per kind of filter, built from what the
 * list actually holds (ADR 0009, ADR 0049).
 *
 * An organization, a repository or a reviewer is offered only when there are two to choose
 * between, because one can never narrow anything; a label, a milestone, a
 * project or an issue field is offered from one, because it narrows the work that lacks it.
 * A menu the reader chose from always stays, so a choice can be seen and
 * undone. Each option says whether it is chosen, and `count` is how many are.
 *
 * @param items the board's work items
 * @param chosen the reader's filters: `owners`, `repositories`, `reviewers`, `labels`,
 *   `milestones`, `projects`, `fields` and `blocking`, each a list of keys,
 *   and `links`, the relationships the blocking menu reads (ADR 0052)
 */
export function filterMenus(items, chosen) {
  const list = Array.isArray(items) ? items : [];
  const picked = chosen && typeof chosen === "object" ? chosen : {};
  // `narrow` answers the list one value alone would leave, so each option can
  // say how much work carries it; `plural` names the things the menu holds.
  const menu = (id, label, plural, values, chosenKeys, least, narrow) => {
    const wanted = new Set(asList(chosenKeys));
    const options = values.map(({ key, text }) => ({ key, text, chosen: wanted.has(key), matches: narrow(key).length }));
    const count = id.startsWith("field:") ? options.filter((one) => one.chosen).length : wanted.size;
    const hint = `Two ${plural} match either`;
    return options.length >= least || count > 0 ? [{ id, label, options, count, hint }] : [];
  };
  const plain = (names) => names.map((name) => ({ key: name, text: name }));
  // The blocking menu offers a state only while some work carries it, or
  // while it is chosen. A board where nothing is blocked and nothing blocks
  // gets no menu: "Not blocked" alone could narrow nothing (ADR 0052).
  const states = [...blockingStates(list, picked.links).values()];
  const carried = (id) => states.filter((one) => one.has(id)).length;
  const chosenBlocking = new Set(readBlocking(picked.blocking));
  const blockingValues = BLOCKING_FILTERS.filter((one) => carried(one.id) > 0 || chosenBlocking.has(one.id)).map(
    (one) => ({ key: one.id, text: one.label }),
  );
  const blockingMenu =
    carried("blocked") + carried("blocking") > 0 || chosenBlocking.size > 0
      ? menu("blocking", "Blocking", "states", blockingValues, [...chosenBlocking], 1, (key) =>
          filterWorkItems(list, { blocking: [key], links: picked.links }),
        )
      : [];
  return [
    // First, because it is the widest: one organization holds many repositories.
    ...menu("owner", "Organization", "organizations", plain(availableOwners(list)), picked.owners, 2, (key) =>
      filterWorkItems(list, { owners: [key] }),
    ),
    ...menu("repository", "Repository", "repositories", plain(availableRepositories(list)), picked.repositories, 2, (key) =>
      filterWorkItems(list, { repositories: [key] }),
    ),
    ...menu(
      "reviewer",
      "Reviewer",
      "reviewers",
      availableReviewers(list).map((person) => ({ key: person.login, text: person.name || person.login })),
      picked.reviewers,
      2,
      (key) => filterByPerson(list, [key], "reviewers"),
    ),
    ...menu("label", "Label", "labels", plain(availableLabels(list)), picked.labels, 1, (key) =>
      filterWorkItems(list, { labels: [key] }),
    ),
    ...menu("milestone", "Milestone", "milestones", plain(availableMilestones(list)), picked.milestones, 1, (key) =>
      filterWorkItems(list, { milestones: [key] }),
    ),
    ...menu("project", "Project", "projects", plain(availableProjects(list)), picked.projects, 1, (key) =>
      filterWorkItems(list, { projects: [key] }),
    ),
    ...availableFieldFilters(list).flatMap((field) =>
      menu(`field:${field.name}`, field.name, "values", field.values, picked.fields, 1, (key) => filterByFields(list, [key])),
    ),
    ...blockingMenu,
  ];
}
