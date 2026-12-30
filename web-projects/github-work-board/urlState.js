// What the address bar carries, and what it must never carry.
//
// The open view (and, in Settings, the open section), the chosen order and the filters in force, each left out when
// it is the default (root ADR 0006): a link that spells out a default adds
// noise and implies a choice nobody made. A list is written as one parameter
// per item (`?repo=a&repo=b`), never as one comma-separated value, so a name
// carrying a comma cannot break the link.
//
// Everything else the board knows is private. The tokens above all never go
// here, because a link is pasted into chat messages and written to server logs.
// `invariants.test.js` guards that.
//
// This module builds the search string and nothing else. `app.js` is what calls
// `history.replaceState`, never `pushState`: narrowing a list is not a place the
// back button should return to.

import { DEFAULT_RANGE, isDefaultRange, readRange } from "./doneRange.js";
import {
  DEFAULT_KIND,
  DEFAULT_REVIEW_APPROVALS,
  DEFAULT_REVIEW_DRAFTS,
  readKind,
  readReviewApprovals,
  readReviewDrafts,
} from "./filters.js";
import { DEFAULT_SECTION, readSection } from "./settingsSections.js";
import { DEFAULT_SORT_ID, readSortId } from "./sorting.js";

const SORT_PARAM = "sort";
// Which issue field the order "field" reads, by its name, and whether it is
// turned round. Written only while that order is in force (ADR 0055).
const SORT_FIELD_PARAM = "by";
const SORT_REVERSED_PARAM = "reversed";
const VIEW_PARAM = "view";
const KIND_PARAM = "kind";
// The owner half of a repository: an account or an organization (ADR 0009).
const OWNER_PARAM = "owner";
const REPOSITORY_PARAM = "repo";
const LABEL_PARAM = "label";
// A milestone is chosen by its name, like a label (ADR 0045).
const MILESTONE_PARAM = "milestone";
// A project is chosen by its name too, one parameter each (ADR 0051).
const PROJECT_PARAM = "project";
// A field value is chosen by its field's name and its words, `Effort: 3`,
// one parameter each (ADR 0047).
const FIELD_PARAM = "field";
// Where the work stands against its "blocked by" links, by the permanent ids
// in `BLOCKING_FILTERS` (ADR 0052).
const BLOCKING_PARAM = "blocking";
// Two filters over two different lists, so two names. `assignee` narrows the
// row of pull requests waiting on the reader, by whose work each one is.
// `reviewer` narrows the reader's own board, by who is in the review
// (ADR 0028). Both are permanent, because they travel in saved links.
// Which days the last column is about. It travels so that "what did we finish
// yesterday" is one link somebody can paste into the standup (ADR 0034).
const DONE_PARAM = "done";
const ASSIGNEE_PARAM = "assignee";
const REVIEWER_PARAM = "reviewer";
// Whether the review row leaves out the drafts: `reviews=ready`. Permanent,
// because it travels in saved links.
const REVIEW_DRAFTS_PARAM = "reviews";
// Whether the review row leaves out approved work: `approved=not-mine` or
// `approved=none`. Permanent, because it travels in saved links.
const REVIEW_APPROVALS_PARAM = "approved";
// Which section of Settings is open. Written only while Settings is, because
// it means nothing anywhere else (ADR 0048).
const SECTION_PARAM = "section";

/** The screens this page has. Named in links, so a name is never changed. */
// A view name travels in the address bar, so it is permanent, exactly like
// a sort id. "add-token" is its own screen because the guide it holds is
// long enough to bury the rest of Settings (ADR 0018). "cleanup" is the
// suggested cleanup of the data repository, opened from Settings (ADR 0043).
export const VIEWS = ["board", "settings", "add-token", "cleanup"];
export const DEFAULT_VIEW = "board";

/** One of the views above, whatever was asked for. */
export function readView(value) {
  return typeof value === "string" && VIEWS.includes(value) ? value : DEFAULT_VIEW;
}

function readList(params, name) {
  return params.getAll(name).filter((one) => typeof one === "string" && one !== "");
}

/** The view the address bar asks for, with anything unreadable falling back to the default. */
export function readStateFromSearch(search) {
  const params = new URLSearchParams(typeof search === "string" ? search : "");
  return {
    sortId: readSortId(params.get(SORT_PARAM)),
    sortField: params.get(SORT_FIELD_PARAM) ?? "",
    sortReversed: params.get(SORT_REVERSED_PARAM) === "1",
    view: readView(params.get(VIEW_PARAM)),
    kind: readKind(params.get(KIND_PARAM)),
    owners: readList(params, OWNER_PARAM),
    repositories: readList(params, REPOSITORY_PARAM),
    labels: readList(params, LABEL_PARAM),
    milestones: readList(params, MILESTONE_PARAM),
    projects: readList(params, PROJECT_PARAM),
    fields: readList(params, FIELD_PARAM),
    blocking: readList(params, BLOCKING_PARAM),
    assignees: readList(params, ASSIGNEE_PARAM),
    reviewers: readList(params, REVIEWER_PARAM),
    reviewDrafts: readReviewDrafts(params.get(REVIEW_DRAFTS_PARAM)),
    reviewApprovals: readReviewApprovals(params.get(REVIEW_APPROVALS_PARAM)),
    doneRange: readRange(params.get(DONE_PARAM) ?? DEFAULT_RANGE),
    section: readSection(params.get(SECTION_PARAM)),
  };
}

/** The search string for a view, or an empty string when nothing needs saying. */
export function buildSearch({
  sortId,
  sortField,
  sortReversed,
  view,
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
  doneRange,
  section,
} = {}) {
  const params = new URLSearchParams();
  const chosenView = readView(view);
  const chosenKind = readKind(kind);
  const chosenSort = readSortId(sortId);

  if (chosenView !== DEFAULT_VIEW) params.append(VIEW_PARAM, chosenView);
  if (chosenView === "settings" && readSection(section) !== DEFAULT_SECTION) {
    params.append(SECTION_PARAM, readSection(section));
  }
  if (chosenSort !== DEFAULT_SORT_ID) params.append(SORT_PARAM, chosenSort);
  if (chosenSort === "field") {
    if (typeof sortField === "string" && sortField !== "") params.append(SORT_FIELD_PARAM, sortField);
    if (sortReversed === true) params.append(SORT_REVERSED_PARAM, "1");
  }
  if (chosenKind !== DEFAULT_KIND) params.append(KIND_PARAM, chosenKind);
  for (const name of Array.isArray(owners) ? owners : []) {
    if (typeof name === "string" && name !== "") params.append(OWNER_PARAM, name);
  }
  for (const name of Array.isArray(repositories) ? repositories : []) {
    if (typeof name === "string" && name !== "") params.append(REPOSITORY_PARAM, name);
  }
  for (const name of Array.isArray(labels) ? labels : []) {
    if (typeof name === "string" && name !== "") params.append(LABEL_PARAM, name);
  }
  for (const name of Array.isArray(milestones) ? milestones : []) {
    if (typeof name === "string" && name !== "") params.append(MILESTONE_PARAM, name);
  }
  for (const name of Array.isArray(projects) ? projects : []) {
    if (typeof name === "string" && name !== "") params.append(PROJECT_PARAM, name);
  }
  for (const key of Array.isArray(fields) ? fields : []) {
    if (typeof key === "string" && key !== "") params.append(FIELD_PARAM, key);
  }
  for (const id of Array.isArray(blocking) ? blocking : []) {
    if (typeof id === "string" && id !== "") params.append(BLOCKING_PARAM, id);
  }

  for (const login of Array.isArray(assignees) ? assignees : []) {
    if (typeof login === "string" && login !== "") params.append(ASSIGNEE_PARAM, login);
  }
  for (const login of Array.isArray(reviewers) ? reviewers : []) {
    if (typeof login === "string" && login !== "") params.append(REVIEWER_PARAM, login);
  }

  if (readReviewDrafts(reviewDrafts) !== DEFAULT_REVIEW_DRAFTS) {
    params.append(REVIEW_DRAFTS_PARAM, readReviewDrafts(reviewDrafts));
  }
  if (readReviewApprovals(reviewApprovals) !== DEFAULT_REVIEW_APPROVALS) {
    params.append(REVIEW_APPROVALS_PARAM, readReviewApprovals(reviewApprovals));
  }

  if (!isDefaultRange(doneRange)) params.append(DONE_PARAM, readRange(doneRange));

  const search = params.toString();
  return search === "" ? "" : `?${search}`;
}
