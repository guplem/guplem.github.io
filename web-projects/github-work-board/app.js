// The page. It listens, calls the modules, and builds elements. It holds no
// logic worth a test: anything that could be wrong belongs in a pure module.
//
// Two rules hold here and `invariants.test.js` guards both:
//   - Nothing reaches the screen through `innerHTML` except the deploy line,
//     which carries its own escaper. Titles come from other people.
//   - Storage is only ever touched through `settings.js`. The board file goes
//     through the shared cloud storage's store, which owns the local mirror,
//     the save schedule and the question when two copies meet (root ADR 0016).
//
// The board reads from every saved token and merges the answers, because a
// fine-grained token belongs to one owner and most people's work is spread
// across their own account and one or more organisations (ADR 0007).

import {
  DOCUMENT_PATH,
  PROJECT,
  RECORD_MAPS,
  readFieldOrder,
  writeFieldOrder,
  readAreaShown,
  readCardPartShown,
  writeCardPartShown,
  readColumn,
  readColumnColour,
  readCopyActions,
  readCounting,
  hasNoteText,
  readNote,
  readPriority,
  readTheme,
  removeCopyAction,
  writeAreaShown,
  writeColumn,
  writeColumnColour,
  editCopyAction,
  writeCopyAction,
  writeCounting,
  writeNote,
  writeNoteSuggested,
  writePriority,
  writeTheme,
} from "./boardDocument.js";
import {
  cleanupCandidates,
  cleanupSuggestions,
  deleteNotes,
  readItemStates,
  unreadableCount,
} from "./cleanup.js";
import {
  COLUMN_COLOURS,
  DEFAULT_COLOUR,
  REVIEW_ROW_ID,
  THEMES,
  colourableAreas,
  columnsInView,
} from "./appearance.js";
import { attentionReason } from "./attention.js";
import { describeChecks, needsAsking, readWorkflowRuns } from "./checks.js";
import {
  DEFAULT_RANGE,
  RANGE_PRESETS,
  rangeBounds,
  rangeDates,
  rangeFromDates,
  rangeHint,
  rangeLabel,
  readRange,
} from "./doneRange.js";
import {
  COLUMNS,
  attentionFor,
  columnFor,
  handMove,
  groupIntoColumns,
  emptyColumnText,
  moveOptions,
  stateLabel,
} from "./columns.js";
import { readStamp, renderDeployLine } from "./deployStamp.js";
import {
  fetchAssignedIssues,
  fetchFinishedWork,
  fetchItemStates,
  fetchProjects,
  fetchRelationships,
  fetchReviewRequests,
  fetchFirstRepository,
  fetchIssue,
  fetchPrivateRepository,
  fetchPublicOrganisations,
  fetchViewer,
  fetchWorkflowRuns,
} from "./gateway.js";
import {
  TOKEN_STATUS_URL,
  approvalOrganisations,
  approvalPageUrl,
  readsOnlyPublicData,
  shouldAskAboutApproval,
} from "./approval.js";
import {
  DEFAULT_KIND,
  DEFAULT_REVIEW_APPROVALS,
  DEFAULT_REVIEW_DRAFTS,
  KIND_FILTERS,
  REVIEW_APPROVAL_FILTERS,
  REVIEW_DRAFT_FILTERS,
  activeFilterCount,
  availableAssignees,
  availableLabels,
  availableMilestones,
  availableProjects,
  availableRepositories,
  availableReviewers,
  boardFilterCount,
  filterByPerson,
  filterMenus,
  filterReviewApprovals,
  filterReviewDrafts,
  filterBoardItems,
  labelFilterTip,
  repositoryFilterTip,
  toggleInList,
} from "./filters.js";
import { describeFailure, describeMissingPermission } from "./githubErrors.js";
import { READ_PARTS, isPassingFailure, keepLastAnswers } from "./lastAnswers.js";
import { samePlace } from "./samePlace.js";
import {
  bootStepProgress,
  bootStepWords,
  describeCleanup,
  describeLastRefresh,
  describeOpened,
  keptCardsNote,
  describeFinished,
  describeWorkKind,
  describeReading,
  escapeHtml,
  movedByHandTip,
  noteMenuLabel,
  noteRemovedStatus,
  snackbarHoldMs,
  backupCopiedStatus,
  cardMovedStatus,
  copiedStatus,
  copyLineAddedStatus,
  copyLineRemovedStatus,
  noteKeptStatus,
  notesDeletedStatus,
  organisationSavedStatus,
  priorityStatus,
  storageTokenStatus,
  tokenCopiedStatus,
  tokenRemovedStatus,
  priorityMarkTip,
  priorityMenuLabel,
  say,
  sayAwaitingApproval,
  sayEmptyBoard,
  summariseChecks,
  describeMatches,
} from "./messages.js";
import { CONNECTION_CHECKS, PERMISSIONS, REQUIRED_PERMISSIONS, permissionFor } from "./permissions.js";
import { READ_STEPS, readProgress, readingNow, stepsDone } from "./readProgress.js";
import { DEFAULT_REFRESH, OFF, REFRESH_CHOICES, refreshDue } from "./refresh.js";
import {
  addToken,
  browserStorage,
  forgetAllTokens,
  readAutoRefresh,
  readLastCounts,
  readTokens,
  removeToken,
  renameToken,
  saveAutoRefresh,
  saveLastCounts,
  saveTokens,
  updateToken,
} from "./settings.js";
import { adoptLegacyStorage } from "./legacyStorage.js";
import { openStore } from "../cloud-storage/cloudStore.js";
import { askCopyQuestion, mountCloudSettings } from "../cloud-storage/cloudSettingsPanel.js";
import {
  DEFAULT_REPO_NAME as CLOUD_REPO_NAME,
  readToken as readCloudToken,
  saveRepo as saveCloudRepo,
  saveToken as saveCloudToken,
} from "../cloud-storage/cloudSettings.js";
import { skeletonCardShape, skeletonColumns, skeletonCount, skeletonFilterLabels } from "./skeletons.js";
import {
  describeStackPosition,
  orderItemsForMerging,
  orderStacksForMerging,
  stackLights,
  stackPositions,
  unseenStackBase,
} from "./stacks.js";
import { MENU_ICON_PATHS, cardMenuRows } from "./cardMenu.js";
import { TOOLTIP_DELAY_MS, tipPlacement } from "./tooltip.js";
import { childSummary, childrenProgress, childrenToggleLabel, orderChildren } from "./children.js";
import {
  COPY_ICONS,
  EXAMPLE_ACTIONS,
  PLACEHOLDERS,
  fillCopyTemplate,
  pickEmoji,
  readCopyIcon,
  writtenByReader,
  MOVE_PATHS,
  moveCopyAction,
} from "./copyActions.js";
import { readTitle } from "./titles.js";
import { CARD_PARTS } from "./cardParts.js";
import {
  DEFAULT_SECTION,
  SETTINGS_SECTIONS,
  matchSettings,
  parentSection,
  readSection,
} from "./settingsSections.js";
import { availableFieldFilters, fieldFilterKey, fieldText, isFilterableField, readFieldValues } from "./fields.js";
import { MILESTONE_PATHS, milestoneFilterTip, milestoneLinkTip, milestoneProgress } from "./milestones.js";
import {
  PROJECT_PATHS,
  applyProjects,
  normalizeProjects,
  projectFilterTip,
  projectLinkTip,
  readProjectsAnswer,
} from "./projects.js";
import {
  APPROVED_PATHS,
  initialsOf,
  otherPeople,
  othersApproved,
  othersBadge,
  othersHeading,
  personLabel,
} from "./people.js";
import {
  HIGH,
  LOW,
  NORMAL,
  PRIORITY_PATHS,
  raiseBlockingWork,
  raiseHighPriority,
  raiseHighPriorityItems,
  raiseNeedsAttention,
  raiseReviewedBeforeItems,
  sinkBlocked,
  sinkLowPriority,
  sinkLowPriorityItems,
} from "./priority.js";
import { countBoard, describeBreakdown, describeExcluded, tabTitle } from "./counting.js";
import { readSearch, searchGroups, searchItems } from "./boardSearch.js";
import { DEFAULT_SORT_ID, SORT_OPTIONS, describeSort, reviewSortId, sortWorkItems, usesSmartOrder } from "./sorting.js";
import {
  chosenField,
  describeFieldOrder,
  fieldsBehind,
  groupByField,
  groupItemsByField,
  linkedIssuesToAsk,
  moveValue,
  orderValues,
  sortableFields,
} from "./fieldSort.js";
import { DEFAULT_VIEW, buildSearch, readStateFromSearch } from "./urlState.js";
import {
  applyCheckSummaries,
  applyPullRequestState,
  groupByLinkedIssue,
  isBlocked,
  knowsAbout,
  normalizeRelationships,
  openBlockers,
  readRelationship,
} from "./relationships.js";
import { encodeTokenBackup, looksLikeBackup, readTokenBackup } from "./tokenBackup.js";
import {
  describeTokenFound,
  describeTokenReach,
  failedReads,
  keepProvedRows,
  offersTokenSettings,
  suggestedTokenName,
} from "./tokenIdentity.js";
import {
  workIcon,
  countByKind,
  finishedBetween,
  normalizeWorkItems,
  ownersOf,
  uniqueByKey,
  withoutItems,
  workState,
} from "./workItems.js";


/**
 * How often the board checks whether a refresh is due.
 *
 * It is not the refresh interval. The shortest schedule is 30 seconds, and a
 * tab that comes back into view should not wait most of that before it catches
 * up, so the board asks the question often and acts on it rarely (ADR 0025).
 */
const REFRESH_TICK_MS = 5000;

/**
 * How long the refresh button stays down after it is pressed.
 *
 * It is not a delay before asking: the asking starts at once. It is the
 * shortest time the button can come back up, so a press that GitHub answers in
 * 80 milliseconds still reads as something that happened, and so the button
 * cannot be pressed ten times in a second and spend the rate limit ten times
 * (ADR 0029).
 */
const MANUAL_REFRESH_REST_MS = 1000;

/**
 * How often the words "Refreshed ... ago" are written again. They sit in the
 * masthead, so they move seldom, and never on the schedule that asks GitHub:
 * a board set to "Off" ages too (ADR 0029).
 */
const LAST_READ_WORDS_MS = 30_000;
const PROJECT_PATH = "web-projects/github-work-board";

const storage = browserStorage();
const element = (id) => document.getElementById(id);
const newId = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : `t${Date.now()}${Math.random()}`);

/**
 * The board's half of the data, opened in `start()`. It hands the document
 * over, keeps the local mirror, and saves to cloud storage a second after the
 * last change (root ADR 0016). `state.board` is always its current document.
 */
let store = null;

/** The cloud storage panel inside Settings, mounted in `start()`. */
let cloudPanel = null;

/** Everything the page holds between events. The board document is the only part written back. */
const state = {
  tokens: [],
  login: null,
  // Every account the reader signed in with, one per token that answered. A
  // card counts the people other than these (ADR 0028).
  readers: [],
  board: null,
  items: [],
  reviews: [],
  links: {},
  // Which stack each card on screen belongs to, keyed by item, valued by the
  // key of the stack's bottom. Read while a card is built (ADR 0027).
  stackRoots: {},
  // How many cards each shown column held at the last draw, for the placeholders (ADR 0004).
  drawnColumns: {},
  // Where each card on the board sits in its stack, keyed by item. The review
  // row works this out for itself, over its own cards (ADR 0020, ADR 0027).
  stackBadges: {},
  // Every work item on screen, in any list. A card whose base branch one of
  // these adds is stacked on something shown (ADR 0020).
  shownItems: [],
  menuItem: null,
  menuAnchor: null,
  // The line in Settings the icon picker is pointed at, and the press that
  // opened it. `actionId` is null for the new line, which has no id yet.
  iconPickerFor: null,
  iconPickerAnchor: null,
  // The icon picked for the new line, before Add writes it (ADR 0031).
  newCopyIcon: "",
  // Cards whose note box is open although the note is still empty. Only for
  // this visit: a box somebody opened and left empty is not worth saving.
  notesOpen: new Set(),
  // Parents whose whole list of children is open. Only for this visit, and the
  // list is rebuilt on every refresh, so it has to outlive the elements it
  // belongs to (ADR 0032).
  childrenOpen: new Set(),
  // What the last connection proved about each token, keyed by its id. The
  // checks live inside the token they are about, folded (ADR 0018).
  checks: {},
  // Tokens the reader asked to see in full, and whether they have read the
  // warning. Both last for this visit only: a board that opens with a
  // credential on screen is a board nobody can share a screen with (ADR 0015).
  revealed: new Set(),
  warningRead: false,
  onWarningAccepted: null,
  sortId: DEFAULT_SORT_ID,
  // The two halves of the order "By field", both in the link: which field, ""
  // for the first choice, and whether it is turned round (ADR 0055).
  sortField: "",
  sortReversed: false,
  // The fields of the issues that pull requests here close and that are not the
  // reader's own, as `{ fields, askedAt }` by node id. GitHub's data, so it
  // lasts for this visit and is never saved.
  linkedFields: new Map(),
  // Which token read each item's links, so an issue it links to is asked about
  // with a token that can see it (ADR 0010).
  linkReaders: new Map(),
  // Which days the last column is about, and whether its picker is open. The
  // range travels in the link; the open picker lasts for this visit (ADR 0034).
  doneRange: DEFAULT_RANGE,
  donePickerOpen: false,
  // How often this browser asks GitHub again, the timer that asks, and when the
  // last answer arrived. The schedule stays in this browser, because it decides
  // what this device spends of the reader's rate limit (ADR 0025).
  // What GitHub said about the checks on one commit, kept by commit id. A
  // commit that passed is asked about once, and the board reads its own answer
  // on every refresh after that (ADR 0037).
  checksBySha: new Map(),
  // Settings is proving every permission on every token right now (ADR 0005).
  checking: false,
  refreshId: DEFAULT_REFRESH,
  refreshTimer: null,
  // When GitHub last answered, for the words beside the button, and when the
  // board last asked, for the schedule. A read that failed moves only the
  // second one (ADR 0029, ADR 0056).
  lastReadAt: null,
  lastAskedAt: null,
  // What each token answered last, by token id, for a read that fails for a
  // reason that passes on its own (ADR 0056).
  lastAnswers: new Map(),
  // The button stays down for a moment after a press it has already answered,
  // so a read GitHub finished in 80 milliseconds still reads as something that
  // happened (ADR 0029).
  refreshResting: false,
  view: DEFAULT_VIEW,
  // The section of Settings that is open, and in the link while it is (ADR 0048).
  section: DEFAULT_SECTION,
  kind: DEFAULT_KIND,
  // The owners the board is narrowed to: an account or an organization.
  owners: [],
  repositories: [],
  labels: [],
  // Chosen by name, like a label, from the filter group or a card's pill
  // (ADR 0045).
  milestones: [],
  // Chosen by name, like a milestone, from the filter menu or a card's pill
  // (ADR 0051).
  projects: [],
  // Issue field values the board is narrowed to, as `Effort: 3` (ADR 0047).
  fields: [],
  // Where the work stands against its "blocked by" links, by the ids in
  // `BLOCKING_FILTERS`. Read with `state.links` (ADR 0052).
  blocking: [],
  // Two filters over two lists: the row of reviews narrows by whose work each
  // pull request is, and the board narrows by who is in the review (ADR 0028).
  assignees: [],
  reviewers: [],
  // Whether the review row leaves out the drafts: "all" or "ready".
  reviewDrafts: DEFAULT_REVIEW_DRAFTS,
  // Whether the review row leaves out approved work: "all", "not-mine" (what
  // the reader approved) or "none" (what anybody approved).
  reviewApprovals: DEFAULT_REVIEW_APPROVALS,
  // Which filter menu is open, and the button that opened it (ADR 0049).
  filterMenuId: null,
  filterMenuAnchor: null,
  // What the reader typed in the find box. Only for this visit, and never in
  // the link: a board that opens with most of its cards hidden looks broken
  // (ADR 0038).
  findText: "",
  // The two presses in the find box, both off: a search ignores the case and
  // finds part of a word or a number. For this visit only, like the text.
  findMatchCase: false,
  findWholeWord: false,
  loading: false,
  // How far the read in progress has gone, for the busy refresh button's
  // tooltip. Null when no read runs (ADR 0039).
  reading: null,
  // The tokens that may wait for an organisation to approve them, keyed by
  // token id, with the organisations they may wait on. Learned on every read,
  // never saved: approval can land at any moment (ADR 0041).
  awaitingApproval: new Map(),
  // The public organisations of each login, asked once a visit.
  publicOrganisations: new Map(),
  // What GitHub said about the items the notes are filed under, for the
  // suggested cleanup. Asked each time that screen opens and never saved:
  // it is GitHub's data, not the reader's (ADR 0043). Null until asked.
  cleanupStates: null,
  cleanupAsking: false,
  // A sentence for each token that could not answer, so the screen says the
  // list may be short.
  cleanupFailures: [],
};


/* -------------------------------------------------------------------------- */
/* Small builders                                                             */
/* -------------------------------------------------------------------------- */

/** How long the snackbar takes to fade out; `style.css` fades it over the same time. */
const SNACKBAR_LEAVE_MS = 180;
let statusTimer = null;
// The passing line on show, or null when the line stays until it is replaced.
let statusPassing = null;
// Who wrote a line that stays ("read", "save"), so only they take it back.
let statusOwner = null;
let statusListening = false;

/**
 * The board's one status line, drawn as a snackbar at the foot of the window.
 *
 * It sits outside every view, so it speaks on Settings and the cleanup too.
 * A passing line ("Copied ...", "Note removed ...", "Token removed ...")
 * confirms something the reader just did, and leaves on its own after
 * `snackbarHoldMs`, and waits while the pointer rests on it, so a reader who
 * is selecting its text does not lose it. Any other line stays until the next
 * one replaces it, because it says something is still true ("Reading
 * GitHub...", a save that does not get through).
 */
function setStatus(text, { passing = false, action = null, owner = null } = {}) {
  const line = element("board-status");
  if (!statusListening) {
    statusListening = true;
    line.addEventListener("pointerenter", () => {
      if (statusPassing === null) return;
      clearTimeout(statusTimer);
      line.removeAttribute("data-leaving");
    });
    line.addEventListener("pointerleave", () => {
      if (statusPassing !== null) holdStatus();
    });
  }
  clearTimeout(statusTimer);
  line.removeAttribute("data-leaving");
  line.textContent = text;
  // One press that undoes what the line reports, at its end. It goes with the
  // line, and the next line replaces it.
  if (action && text !== "") {
    const press = document.createElement("button");
    press.type = "button";
    press.className = "snackbar-action";
    press.textContent = action.label;
    press.addEventListener("click", () => {
      setStatus("");
      action.run();
    });
    line.append(press);
  }
  statusPassing = passing && text !== "" ? text : null;
  statusOwner = owner;
  if (statusPassing !== null) holdStatus();
}

/**
 * Take a line back once it is no longer true, and only when it still shows.
 *
 * A save that worked used to clear the snackbar whatever was in it, so "Note
 * removed ... Undo" left a second later, wiped by the save it caused.
 */
function clearStatus(owner) {
  if (statusOwner === owner) setStatus("");
}

function holdStatus() {
  const line = element("board-status");
  clearTimeout(statusTimer);
  line.removeAttribute("data-leaving");
  statusTimer = setTimeout(() => {
    line.setAttribute("data-leaving", "");
    statusTimer = setTimeout(() => {
      line.removeAttribute("data-leaving");
      line.textContent = "";
      statusPassing = null;
    }, SNACKBAR_LEAVE_MS);
  }, snackbarHoldMs(statusPassing));
}

/** What names the part of the page a control sits in, and keeps its name in a redraw. */
const PLACE_ANCHORS = "[data-key], [data-copy-action], [id]";

/** True while the board itself puts the keyboard back, so nothing lights or explains itself. */
let returningToPlace = false;

const wordsOf = (control) => control.getAttribute("aria-label") ?? control.textContent;

/** Every control in `anchor` with the same shape as `control`: its tag and its first class. */
function controlsLike(anchor, { tag, className }) {
  return [...anchor.querySelectorAll(className === "" ? tag : `${tag}.${CSS.escape(className)}`)];
}

/**
 * Where the keyboard is, before a list is rebuilt.
 *
 * Every list on this page is rebuilt whole, and the control with the focus goes
 * with it. The next Tab then started from the top of the page, after every
 * press on a filter and after every scheduled read.
 */
function markPlace() {
  const control = document.activeElement;
  const anchor = control === document.body ? null : control?.closest(PLACE_ANCHORS);
  if (!anchor) return null;
  const shape = { tag: control.localName, className: control.classList[0] ?? "" };
  const typing = control instanceof HTMLInputElement && (control.type === "text" || control.type === "search");
  return {
    control,
    anchorId: anchor.id,
    anchorKey: anchor.dataset.key ?? "",
    anchorLine: anchor.dataset.copyAction ?? "",
    shape,
    was: { label: wordsOf(control), index: controlsLike(anchor, shape).indexOf(control) },
    ring: control.matches(":focus-visible"),
    typed: typing ? { value: control.value, start: control.selectionStart, end: control.selectionEnd } : null,
  };
}

/**
 * Put the keyboard back on the same control after the redraw, with the words
 * that were being typed. It does nothing when the control is still there, when
 * it is gone for good, or when something else took the focus on purpose.
 */
function returnToPlace(place) {
  if (place === null || place.control.isConnected) return;
  if (document.activeElement !== null && document.activeElement !== document.body) return;
  const anchor =
    place.anchorId !== ""
      ? element(place.anchorId)
      : document.querySelector(
          place.anchorKey !== ""
            ? `[data-key="${CSS.escape(place.anchorKey)}"]`
            : `[data-copy-action="${CSS.escape(place.anchorLine)}"]`,
        );
  if (!anchor) return;
  const alike = controlsLike(anchor, place.shape);
  // A control with an id is its own anchor.
  const control = place.was.index === -1 ? anchor : alike[samePlace(alike.map(wordsOf), place.was)];
  if (!control) return;
  if (place.typed) control.value = place.typed.value;
  returningToPlace = true;
  control.focus({ preventScroll: true, focusVisible: place.ring });
  returningToPlace = false;
  if (place.typed) control.setSelectionRange(place.typed.start, place.typed.end);
}

/**
 * One icon, drawn from SVG paths on a 24 by 24 grid. This project carries no
 * icon set and imports nothing (ADR 0001), so the module that owns what an
 * icon means also holds its paths.
 */
function drawIcon(paths, className = "icon") {
  const drawing = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  drawing.setAttribute("viewBox", "0 0 24 24");
  drawing.setAttribute("aria-hidden", "true");
  drawing.setAttribute("focusable", "false");
  drawing.setAttribute("class", className);
  for (const d of paths) {
    const line = document.createElementNS("http://www.w3.org/2000/svg", "path");
    line.setAttribute("d", d);
    drawing.append(line);
  }
  return drawing;
}

/** The icon on a line the reader wrote: one from the list, or one emoji (ADR 0031). */
function drawCopyIcon(stored) {
  const icon = readCopyIcon(stored);
  if (icon.kind === "icon") return drawIcon(icon.paths);
  const emoji = document.createElement("span");
  emoji.className = "icon icon-emoji";
  emoji.setAttribute("aria-hidden", "true");
  emoji.textContent = icon.text;
  return emoji;
}

/** One row of the setup guide's permission list, from `permissions.js`. */
function buildPermissionRow(permission) {
  const row = document.createElement("li");
  row.className = "permission";

  const name = document.createElement("code");
  name.className = "permission-name";
  name.textContent = permission.name;

  const level = document.createElement("span");
  level.className = "badge permission-level";
  level.textContent = permission.level;

  const why = document.createElement("span");
  why.className = "permission-why";
  why.textContent = permission.why;

  row.append(name, level, why);
  return row;
}

/**
 * Put the "how to make a token" guide into every slot that asks for it.
 *
 * It is written once, as a `<template>` in the page, and shown on the welcome
 * screen and on the add-token screen. Writing it twice is how the two copies
 * drift, which is the same failure ADR 0005 removed from the permission list
 * itself.
 */
function fillTokenGuides() {
  const guide = element("token-guide");
  for (const slot of document.querySelectorAll(".token-guide-slot")) {
    const copy = guide.content.cloneNode(true);
    // GitHub's form keeps the two kinds in two lists, so the guide does too
    // (ADR 0051).
    const ownedBy = (owner) => REQUIRED_PERMISSIONS.filter((one) => one.owner === owner).map(buildPermissionRow);
    copy.querySelector(".permissions").replaceChildren(...ownedBy("repository"));
    copy.querySelector(".organisation-permissions").replaceChildren(...ownedBy("organisation"));
    slot.replaceChildren(copy);
  }
}

function buildCheckRow({ label, ok, detail, skipped = false }) {
  const row = document.createElement("li");
  // Three answers: it worked, it did not, or the board is asking right now.
  // Nothing stays unanswered, because Settings proves every permission
  // (ADR 0005).
  // A fourth: an optional permission the token goes without (ADR 0051).
  row.className = skipped
    ? "check skipped"
    : ok === true
      ? "check ok"
      : ok === false
        ? "check failed"
        : "check unchecked";
  const mark = document.createElement("span");
  mark.className = skipped
    ? "badge badge-outline"
    : ok === true
      ? "badge badge-success"
      : ok === false
        ? "badge badge-destructive"
        : "badge badge-outline";
  mark.textContent = skipped ? "Optional" : ok === true ? "Done" : ok === false ? "Fix" : "Asking";
  const body = document.createElement("div");
  const name = document.createElement("p");
  name.className = "check-label";
  name.textContent = label;
  body.append(name);
  if (detail) {
    const why = document.createElement("p");
    why.className = "check-detail";
    why.textContent = detail;
    body.append(why);
  }
  // A row that asks the reader to change the token carries the way to do it.
  if (offersTokenSettings({ ok })) {
    const link = document.createElement("a");
    link.className = "check-link";
    link.href = TOKEN_STATUS_URL;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "Open GitHub's token settings";
    body.append(link);
  }
  row.append(mark, body);
  return row;
}

/** The icon for one kind of change, drawn from its paths (ADR 0001). */
function buildChangeIcon(type, breaking) {
  const drawing = drawIcon(type.paths, `icon change-icon change-${type.id}${breaking ? " is-breaking" : ""}`);
  const name = document.createElementNS("http://www.w3.org/2000/svg", "title");
  name.textContent = breaking ? `${type.label}, and it breaks something` : type.label;
  drawing.append(name);
  return drawing;
}

/**
 * One pill saying why a card wants its author: a conflict, a red check, or
 * changes a reviewer asked for.
 *
 * "Needs attention" is one column with three ways into it, so the card has to
 * say which one it took. Hovering the pill says what to do about it (ADR 0011).
 */
function buildAttentionPill(reason) {
  const pill = document.createElement("span");
  pill.className = `badge badge-attention attention-${reason.id}`;

  pill.append(drawIcon(reason.paths), document.createTextNode(reason.label));
  explain(pill, reason.detail);
  return pill;
}

/**
 * One issue field on a card: its name, quiet, and its value (ADR 0047).
 *
 * A number or an option is a filter chip, pressed while the board is narrowed
 * to it. A date or a free text is only words: a chip for it would match one
 * card.
 */
function buildFieldPill(field, canFilter) {
  const filters = canFilter && isFilterableField(field);
  const pill = document.createElement(filters ? "button" : "span");
  pill.className = "badge badge-field";
  if (field.color) pill.setAttribute("data-option-colour", field.color.toLowerCase());
  const name = document.createElement("span");
  name.className = "field-name";
  name.textContent = field.name;
  const value = document.createElement("span");
  value.className = "field-value";
  value.textContent = fieldText(field);
  pill.append(name, value);
  if (filters) {
    const key = fieldFilterKey(field);
    const pressed = state.fields.includes(key);
    pill.type = "button";
    pill.setAttribute("aria-pressed", pressed ? "true" : "false");
    explain(pill, pressed ? `Show everything again, not only ${key}` : `Show only the work with ${key}`);
    pill.addEventListener("click", () => {
      state.fields = toggleInList(state.fields, key);
      afterFilterChange();
    });
  }
  return pill;
}

/**
 * One label on a card. On the board it is a filter chip: a press narrows the
 * board to the work with that label, and it is pressed while it does
 * (ADR 0049).
 *
 * @param canFilter false on a review card, which the board's filters never narrow
 */
function buildLabelChip(name, canFilter) {
  const chip = document.createElement(canFilter ? "button" : "span");
  chip.className = "badge badge-outline";
  chip.textContent = name;
  if (canFilter) {
    const pressed = state.labels.includes(name);
    chip.type = "button";
    chip.setAttribute("aria-pressed", pressed ? "true" : "false");
    explain(chip, labelFilterTip(name, pressed));
    chip.addEventListener("click", () => {
      state.labels = toggleInList(state.labels, name);
      afterFilterChange();
    });
  }
  return chip;
}

/**
 * The milestone a card is in, as one pill with two halves (ADR 0045).
 *
 * The icon and the share are a link to the milestone on GitHub. The name
 * narrows the board to that milestone, and is pressed while it does.
 *
 * @param milestone `{title, url, openCount, closedCount}`
 * @param canFilter false on a review card, which the board's filters never narrow
 */
function buildMilestonePill(milestone, canFilter) {
  const pill = document.createElement("span");
  pill.className = "badge badge-milestone";

  const progress = milestoneProgress(milestone);
  const link = document.createElement(milestone.url === "" ? "span" : "a");
  link.className = "milestone-link";
  if (milestone.url !== "") {
    link.href = milestone.url;
    link.target = "_blank";
    link.rel = "noopener";
  }
  link.append(drawIcon(MILESTONE_PATHS));
  if (progress.label !== "") link.append(document.createTextNode(progress.label));
  link.setAttribute("aria-label", milestoneLinkTip(milestone));
  explain(link, milestoneLinkTip(milestone));
  // How far the milestone is, as a fill behind the link half on hover.
  if (progress.percent !== null) link.style.setProperty("--milestone-progress", `${progress.percent}%`);

  const name = document.createElement(canFilter ? "button" : "span");
  name.className = "milestone-name";
  name.textContent = milestone.title;
  if (canFilter) {
    const pressed = state.milestones.includes(milestone.title);
    name.type = "button";
    name.setAttribute("aria-pressed", pressed ? "true" : "false");
    explain(name, milestoneFilterTip(milestone, pressed));
    name.addEventListener("click", () => {
      state.milestones = toggleInList(state.milestones, milestone.title);
      afterFilterChange();
    });
  }

  pill.append(link, name);
  return pill;
}

/**
 * One GitHub project a card is in, as a pill with two halves, like the
 * milestone's (ADR 0045, ADR 0051).
 *
 * The icon is a link to the project on GitHub. The name narrows the board to
 * that project, and is pressed while it does.
 *
 * @param project `{title, url}`
 * @param canFilter false on a review card, which the board's filters never narrow
 */
function buildProjectPill(project, canFilter) {
  const pill = document.createElement("span");
  pill.className = "badge badge-milestone badge-project";

  const link = document.createElement(project.url === "" ? "span" : "a");
  link.className = "milestone-link project-link";
  if (project.url !== "") {
    link.href = project.url;
    link.target = "_blank";
    link.rel = "noopener";
  }
  link.append(drawIcon(PROJECT_PATHS));
  link.setAttribute("aria-label", projectLinkTip(project));
  explain(link, projectLinkTip(project));

  const name = document.createElement(canFilter ? "button" : "span");
  name.className = "milestone-name project-name";
  name.textContent = project.title;
  if (canFilter) {
    const pressed = state.projects.includes(project.title);
    name.type = "button";
    name.setAttribute("aria-pressed", pressed ? "true" : "false");
    explain(name, projectFilterTip(project, pressed));
    name.addEventListener("click", () => {
      state.projects = toggleInList(state.projects, project.title);
      afterFilterChange();
    });
  }

  pill.append(link, name);
  return pill;
}

/**
 * The mark in the corner of a card the reader marked: the flame for "high
 * priority", the arrow for "not a priority". It is the icon the menu row
 * draws. It sits where the card's menu button is, and the button moves one
 * place left on such a card, so the two never cover each other (ADR 0026,
 * ADR 0044).
 */
function buildPriorityMark(priority) {
  const mark = document.createElement("span");
  mark.className = "priority-mark";
  mark.setAttribute("role", "img");
  mark.setAttribute("aria-label", priorityMenuLabel(priority));
  mark.append(drawIcon(PRIORITY_PATHS[priority]));
  explain(mark, priorityMarkTip(priority));
  return mark;
}

/**
 * What the dot on a card moved by hand says: the column the reader chose and
 * the one the rules would choose (ADR 0011).
 */
function movedTip(item, column) {
  const move = handMove(item, readRelationship(state.links, item.key), column);
  return move ? movedByHandTip(move.chosen, move.automatic) : "";
}

/**
 * One card. A nested pull request keeps the menu but not the move: it travels
 * in its issue's column, because the pair is one piece of work (ADR 0010), so
 * moving it on its own would do nothing, but copying its branch still does
 * (ADR 0021).
 *
 * `people` says whose faces the card draws, which depends on the list the card
 * is in and not on whether it can be moved (ADR 0028):
 *
 *   - `reviewers`: everybody in the review, for a card on the board. "Who am I
 *     waiting for."
 *   - `assignees`: whose work this is, for a card in the review row. "Who is
 *     asking me."
 *   - `none`: for an issue whose pull request is nested under it, because that
 *     card draws the same faces one line below.
 *
 * `area` is the part of the board the card is drawn in, the review row or its
 * column, so the menu offers only the lines the reader meant for there
 * (ADR 0031).
 */
function buildWorkItemCard(
  item,
  { withMenu = true, compact = false, stack = null, people = "reviewers", area = "" } = {},
) {

  // The reader chooses which of these parts their cards carry, in Settings
  // (ADR 0047). The title, the pills and the note always stay.
  const shows = (part) => readCardPartShown(state.board, part);

  const card = document.createElement("li");
  card.className = "issue";
  // Which item this card is. Anything that names an item elsewhere on the
  // board points at it with this key, and the card lights up (ADR 0035).
  card.dataset.key = item.key;
  // What GitHub links to this item. The card asks it three times over: what
  // blocks it, what holds it up, and who is in its review.
  const relationship = readRelationship(state.links, item.key);
  // Fainter with an arrow in the corner, or bordered with a flame there,
  // wherever it is drawn, in every order. Only the smart order moves it as well (ADR 0026, ADR 0044).
  const priority = readPriority(state.board, item.key);
  if (priority !== NORMAL) card.setAttribute("data-priority", priority);
  // Which stack this card belongs to, out of everything drawn right now. The
  // hover lights up the rest of the stack by matching on it (ADR 0027).
  const inStack = state.stackRoots[item.key];
  if (inStack) card.setAttribute("data-stack", inStack);

  const heading = document.createElement("p");
  heading.className = "issue-where";

  const more = document.createElement("button");
  more.type = "button";
  more.className = "icon-button";
  more.setAttribute("aria-haspopup", "menu");
  more.setAttribute("aria-expanded", "false");
  more.setAttribute("aria-label", `Actions for ${item.repository} #${item.number}`);
  const dots = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  dots.setAttribute("viewBox", "0 0 24 24");
  dots.setAttribute("aria-hidden", "true");
  dots.setAttribute("class", "icon");
  for (const x of [5, 12, 19]) {
    const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    dot.setAttribute("cx", String(x));
    dot.setAttribute("cy", "12");
    dot.setAttribute("r", "1.6");
    dot.setAttribute("fill", "currentColor");
    dot.setAttribute("stroke", "none");
    dots.append(dot);
  }
  more.append(dots);
  // A card moved by hand no longer follows the rules. The dot says so, and
  // the button stays in sight so the dot can (ADR 0011).
  const column = readColumn(state.board, item.key);
  const handRows = cardMenuRows(item, { canMove: withMenu, column, relationship });
  if (handRows.moved) {
    // Orange when the rules would put the card there anyway (ADR 0046).
    more.setAttribute("data-moved", handRows.needless ? "needless" : "");
    explain(more, movedTip(item, column));
  }
  // The browser opens the menu, through `popovertarget`. Calling `showPopover`
  // from a click handler instead means the same click reaches the page and the
  // browser light-dismisses the menu it has just opened: it flashes and closes.
  more.setAttribute("popovertarget", "card-menu");
  more.addEventListener("click", () => {
    state.menuItem = item;
    state.menuAnchor = more;
    // Only a card in a column can be moved between columns (ADR 0022).
    state.menuCanMove = withMenu;
    state.menuArea = area;
  });
  card.append(more);
  if (priority !== NORMAL) card.append(buildPriorityMark(priority));

  // The kind as an icon, the way GitHub draws it: its shape and its colour
  // both say where the work stands, so a draft needs no pill of its own. The
  // words are there for a screen reader and on the pointer.
  const kindWord = describeWorkKind(item);
  const kind = drawIcon(workIcon(item), `icon kind-icon kind-${workState(item)}`);
  kind.setAttribute("aria-hidden", "false");
  kind.setAttribute("role", "img");
  kind.setAttribute("aria-label", kindWord);
  const kindHolder = document.createElement("span");
  kindHolder.className = "kind-mark";
  kindHolder.append(kind);
  explain(kindHolder, kindWord);
  heading.append(kindHolder);

  // A nested pull request is almost always in its issue's own repository, so
  // the name is repetition taking the width the title needs. It stays one
  // hover away (ADR 0018).
  // Only the board's filters can narrow by it, so on a review card the name is
  // text, the way a milestone's name is (ADR 0009, ADR 0049).
  const canFilter = people !== "assignees";
  const where = document.createElement(canFilter && !compact ? "button" : "span");
  where.className = "issue-repo";
  where.textContent = compact ? "" : item.repository;
  if (canFilter && !compact) {
    const pressed = state.repositories.includes(item.repository);
    where.type = "button";
    where.setAttribute("aria-pressed", pressed ? "true" : "false");
    explain(where, repositoryFilterTip(item.repository, pressed));
    where.addEventListener("click", () => {
      state.repositories = toggleInList(state.repositories, item.repository);
      afterFilterChange();
    });
  }
  const number = document.createElement("span");
  number.className = "issue-number";
  number.textContent = `#${item.number}`;
  if (compact) explain(number, item.repository);
  if (!compact) heading.append(where);
  heading.append(number);

  // How the checks on the last commit are going, after the number, because it
  // is a thing only a pull request has (ADR 0037).
  const checks = buildChecksDot(item.checks);
  if (checks) heading.append(checks);

  // Whether the reader carries this alone. On the board that is the other
  // assignees; in the review row it is the other people in the review. The
  // reader alone draws nothing (ADR 0028).
  const others = shows("people") ? buildOthersBadge(item, area === REVIEW_ROW_ID) : null;
  if (others) heading.append(others);
  card.append(heading);

  // `fix(api):` is the same on hundreds of cards and the rest is the only part
  // worth reading, so the prefix becomes an icon and a small word (ADR 0021).
  const read = readTitle(item.title);
  const link = document.createElement("a");
  link.className = "issue-title";
  link.href = item.url;
  link.target = "_blank";
  link.rel = "noopener";
  // The whole title, for anybody who wants the words back.
  explain(link, item.title);
  if (read.type) {
    link.append(buildChangeIcon(read.type, read.breaking));
    if (read.scope !== "") {
      const scope = document.createElement("span");
      scope.className = "issue-scope";
      scope.textContent = read.scope;
      link.append(scope);
    }
  }
  link.append(document.createTextNode(read.description));
  card.append(link);

  // What the work is waiting on, under the title where the eye lands next:
  // the stack it is in, a blocker, and the reasons it wants its
  // author. Drawn on every card that has one, wherever it sits: a card the
  // reader moved by hand still conflicts (ADR 0011).
  const flags = document.createElement("p");
  flags.className = "issue-flags";

  // Three cards from one person are often one stack, and the row of reviews
  // gives no other sign of it or of which to read first (ADR 0020).
  if (stack) {
    const inStack = document.createElement("span");
    inStack.className = "badge badge-stack";

    // The number is the bottom of the stack. On its own it says nothing about
    // what that pull request is, so hovering it answers that and nothing else
    // (ADR 0027).
    const which = document.createElement("span");
    which.className = "stack-number";
    which.textContent = `Stack #${stack.stack}`;
    explain(which, stack.title === "" ? `Pull request #${stack.stack}` : `#${stack.stack} ${stack.title}`);

    const position = document.createElement("span");
    position.className = "stack-position";
    // A stack that branches gives the pull requests on one level a letter
    // each, or eight of them would all read "2 of 9" (ADR 0020).
    const words = describeStackPosition(stack);
    position.textContent = `· ${words.text}`;
    explain(position, words.tip);

    inStack.append(which, position);
    flags.append(inStack);
  } else {
    // Stacked on a pull request the board is not showing: there is no number
    // or position to count, but the pill still says it is not on the main branch.
    const base = unseenStackBase(item, state.shownItems);
    if (base !== null) {
      const inStack = document.createElement("span");
      inStack.className = "badge badge-stack";
      const which = document.createElement("span");
      which.className = "stack-number";
      which.textContent = "Stack";
      explain(which, `Targets the branch ${base}, not the main branch. It is stacked on a pull request that is not on the board.`);
      inStack.append(which);
      flags.append(inStack);
    }
  }

  for (const id of attentionFor(item, relationship)) {
    const reason = attentionReason(id);
    if (reason) flags.append(buildAttentionPill(reason));
  }

  // A blocked card names what blocks it in the same red pill, so the state and
  // its cause read as one thing (ADR 0032). It comes last, so its chips take
  // the room left on the row. With the links hidden, the pill says "Blocked".
  if (isBlocked(relationship)) flags.append(buildBlockedBy(openBlockers(relationship), shows("links")));
  if (flags.childElementCount > 0) card.append(flags);

  // "Sub-issue of", not "Part of": the card has to say what the relationship is
  // as well as which issue it is with, because the reader meets this card in a
  // column, away from its parent (ADR 0010).
  // The links sit in their own section under a thin line, one row each: the
  // relationship on the left, the items it names on the right.
  const relations = document.createElement("div");
  relations.className = "issue-relations";
  if (relationship.parent && shows("links")) relations.append(buildLinkLine("Sub-issue of", [relationship.parent]));
  if (relationship.subIssues.total > 0 && shows("children")) relations.append(buildChildren(item, relationship.subIssues));
  if (relations.childElementCount > 0) card.append(relations);


  // The box is not there until there is a note in it, or until the reader asks
  // for one from the menu. An empty box on every card is forty invitations to
  // write something nobody wanted to write (ADR 0014).
  const written = readNote(state.board, item.key);
  if (hasNoteText(written) || state.notesOpen.has(item.key)) card.append(buildNoteBox(item, written));

  // The foot of the card: what the work is about on the left (labels, the
  // milestone, the issue fields), and who it is with on the right. A pull
  // request nested in this card goes above it (`buildGroupCard`).
  const tags = document.createElement("div");
  tags.className = "issue-tags";

  // The milestone, then the projects, close the labels. Each label, like the
  // milestone's name and each project's name, filters the board. Only the
  // board's filters can narrow by them, so on a review card they are text
  // (ADR 0009, ADR 0045, ADR 0049, ADR 0051).
  const labelList = shows("labels") ? item.labels : [];
  const milestone = shows("milestone") ? item.milestone : null;
  // The projects follow the milestone, one pill each (ADR 0051).
  const projects = shows("projects") ? (item.projects ?? []) : [];
  if (labelList.length > 0 || milestone || projects.length > 0) {
    const labels = document.createElement("p");
    labels.className = "issue-labels";
    for (const label of labelList) labels.append(buildLabelChip(label.name, canFilter));
    if (milestone) labels.append(buildMilestonePill(milestone, canFilter));
    for (const project of projects) labels.append(buildProjectPill(project, canFilter));
    tags.append(labels);
  }

  // The issue fields that are set, one pill each (ADR 0047). Like the
  // milestone's name, a number or an option filters the board, and only on
  // the board.
  const fields = shows("fields") ? (item.fields ?? []) : [];
  if (fields.length > 0) {
    const row = document.createElement("p");
    row.className = "issue-fields";
    for (const field of fields) row.append(buildFieldPill(field, canFilter));
    tags.append(row);
  }

  // Who this is about. In the review row that is whose work it is; on the
  // board it is who is in the review, each face carrying what the board waits
  // on them for (ADR 0028). An issue carries the review of the pull request its
  // column is read from, put there by `applyPullRequestState`.
  const faces =
    people === "assignees"
      ? buildFaces(item.assignees, {
          chosen: state.assignees,
          onToggle: (login) => {
            state.assignees = toggleInList(state.assignees, login);
            afterFilterChange();
          },
        })
      : people === "reviewers"
        ? buildFaces(item.reviewers, {
            state: true,
            chosen: state.reviewers,
            onToggle: (login) => {
              state.reviewers = toggleInList(state.reviewers, login);
              afterFilterChange();
            },
          })
        : null;
  const showFaces = faces && shows("people") && faces.childElementCount > 0;

  // A review card names whose work it is beside the face, and how long it has
  // been open on the right, so the oldest one is found without opening it.
  const inReviewRow = people === "assignees";
  const opened = inReviewRow ? describeOpened(item.createdAt, Date.now()) : "";

  if (tags.childElementCount > 0 || showFaces || opened !== "") {
    const foot = document.createElement("div");
    foot.className = inReviewRow ? "issue-foot issue-foot-review" : "issue-foot";
    if (inReviewRow) {
      const who = document.createElement("span");
      who.className = "issue-who";
      if (showFaces) who.append(faces);
      const only = Array.isArray(item.assignees) && item.assignees.length === 1 ? item.assignees[0] : null;
      if (only && shows("people")) {
        const name = document.createElement("span");
        name.className = "issue-who-name";
        name.textContent = only.name || only.login;
        who.append(name);
      }
      if (who.childElementCount > 0) foot.append(who);
      if (opened !== "") {
        const age = document.createElement("span");
        age.className = "issue-age";
        age.textContent = opened;
        foot.append(age);
      }
      if (tags.childElementCount > 0) card.append(tags);
    } else {
      if (tags.childElementCount > 0) foot.append(tags);
      if (showFaces) foot.append(faces);
    }
    if (foot.childElementCount > 0) card.append(foot);
  }

  // The last column is a log, so each of its cards says when the work landed
  // (ADR 0017).
  const landed = area === "done" ? describeFinished(item, Date.now()) : "";
  if (landed !== "") {
    const line = document.createElement("p");
    line.className = "issue-landed";
    line.append(drawIcon(["M20 6 9 17l-5-5"]), document.createTextNode(landed));
    card.append(line);
  }

  return card;
}

/* -------------------------------------------------------------------------- */
/* Placeholders while the board waits                                         */
/* -------------------------------------------------------------------------- */

/** One grey bar. `width` is any CSS length. */
function buildSkeletonBar(width, extra = "") {
  const bar = document.createElement("span");
  bar.className = `skeleton ${extra}`.trim();
  bar.style.width = width;
  return bar;
}

/**
 * A segment of a switch while the board waits. A word the board already knows
 * ("All", "Everyone") is drawn for real, pressed or not, and cannot be pressed
 * yet. A word that comes from GitHub, such as a person's name, is grey.
 */
function buildSkeletonSegment(label, pressed, { known = true } = {}) {
  const segment = known ? document.createElement("button") : buildGhost("span", "segment", label);
  if (known) {
    segment.type = "button";
    segment.className = "segment";
    segment.disabled = true;
    segment.textContent = label;
  }
  segment.setAttribute("aria-pressed", pressed ? "true" : "false");
  return segment;
}

/**
 * A grey copy of one real part: the same element and classes, with words of
 * about the right length, unseen. The page's own CSS sizes and places it, so
 * the placeholder has the shape of the part that replaces it (ADR 0004).
 */
function buildGhost(tag, className, words = "") {
  const part = document.createElement(tag);
  part.className = `${className} skeleton-ghost`.trim();
  part.textContent = words;
  part.setAttribute("aria-hidden", "true");
  return part;
}

/** Words of about the length the real ones had, for a ghost to carry. */
const GHOST_WORDS = {
  repository: "owner/repository",
  number: "#1234",
  title: "A title of about this length here",
  labels: ["a label", "another"],
  fields: ["Field value", "Field 3", "Field value"],
  person: "Person",
  age: "Opened 9 days ago",
};

/**
 * A placeholder in the shape of a work item card, built from the card's own
 * classes: the kind and the repository, the title, then the rows of labels and
 * fields that most cards carried last time (`shape`). A review card ends with
 * whose work it is and how long it has been open, like the real one.
 */
function buildSkeletonCard({ shape = { labels: true, fields: false }, review = false } = {}) {
  const shows = (part) => readCardPartShown(state.board, part);
  const card = document.createElement("li");
  card.className = "issue skeleton-card";

  const where = document.createElement("p");
  where.className = "issue-where";
  where.append(
    buildGhost("span", "kind-mark skeleton-icon"),
    buildGhost("span", "issue-repo", GHOST_WORDS.repository),
    buildGhost("span", "issue-number", GHOST_WORDS.number),
  );

  const title = document.createElement("span");
  title.className = "issue-title";
  title.append(buildGhost("span", "", GHOST_WORDS.title));
  card.append(where, title);

  const tags = document.createElement("div");
  tags.className = "issue-tags";
  if (shape.labels && shows("labels")) {
    const labels = document.createElement("p");
    labels.className = "issue-labels";
    labels.append(...GHOST_WORDS.labels.map((words) => buildGhost("span", "badge badge-outline", words)));
    tags.append(labels);
  }
  // A review card never carries the fields: a pull request has none.
  if (shape.fields && shows("fields") && !review) {
    const fields = document.createElement("p");
    fields.className = "issue-fields";
    fields.append(...GHOST_WORDS.fields.map((words) => buildGhost("span", "badge badge-field", words)));
    tags.append(fields);
  }

  if (review) {
    if (tags.childElementCount > 0) card.append(tags);
    const foot = document.createElement("div");
    foot.className = "issue-foot issue-foot-review";
    if (shows("people")) {
      const who = document.createElement("span");
      who.className = "issue-who";
      const faces = document.createElement("p");
      faces.className = "issue-people";
      faces.append(buildGhost("span", "avatar"));
      who.append(faces, buildGhost("span", "issue-who-name", GHOST_WORDS.person));
      foot.append(who);
    }
    foot.append(buildGhost("span", "issue-age", GHOST_WORDS.age));
    card.append(foot);
  } else if (tags.childElementCount > 0) {
    const foot = document.createElement("div");
    foot.className = "issue-foot";
    foot.append(tags);
    card.append(foot);
  }
  return card;
}

/**
 * A placeholder column: the real heading, name and colour included, because
 * the board knows those before GitHub answers. Only the count and the cards
 * are grey. A column that was empty last time draws its dashed box (ADR 0004).
 */
function buildSkeletonColumn(column, cards, shape) {
  const section = document.createElement("section");
  section.className = "column";
  section.dataset.columnId = column.id;
  const head = document.createElement("div");
  head.className = "column-head";
  const name = document.createElement("h3");
  name.className = "column-name";
  name.textContent = column.id === "done" ? rangeLabel(state.doneRange, new Date()) : column.label;
  head.append(name, buildGhost("span", "badge column-count", "0"));
  if (column.id === "done") {
    const { toggle } = buildDoneRange();
    toggle.disabled = true;
    head.append(toggle);
  }
  section.append(head);
  if (cards === 0) {
    section.append(buildGhost("p", "column-empty", emptyColumnText(column.id)));
  } else {
    const list = document.createElement("ul");
    list.className = "issues";
    list.replaceChildren(...times(cards, () => buildSkeletonCard({ shape })));
    section.append(list);
  }
  paint(section, column.id);
  return section;
}

/**
 * A placeholder filter button: the real button, with the menu's real name
 * unseen, so it has the real width (ADR 0049).
 */
function buildSkeletonFilterButton(label) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "button button-outline filter-button skeleton-ghost";
  button.disabled = true;
  button.setAttribute("aria-hidden", "true");
  const name = document.createElement("span");
  name.textContent = label;
  button.append(name, buildChevronDown());
  return button;
}

/** A placeholder in the shape of a token row: a label, a name box, two lines of facts, two buttons. */
function buildSkeletonTokenRow() {
  const row = document.createElement("li");
  row.className = "token-row skeleton-card";
  const lines = document.createElement("div");
  lines.className = "token-lines";
  lines.append(
    buildSkeletonBar("9rem"),
    buildSkeletonBar("11rem", "skeleton-input"),
    buildSkeletonBar("45%"),
    buildSkeletonBar("60%"),
  );
  const actions = document.createElement("div");
  actions.className = "token-actions";
  actions.append(buildSkeletonBar("3.5rem", "skeleton-button"), buildSkeletonBar("5.5rem", "skeleton-button"));
  row.append(lines, actions);
  const fold = document.createElement("div");
  fold.className = "token-checks";
  fold.append(buildSkeletonBar("9rem"));
  row.append(fold);
  return row;
}

/**
 * Show or hide the "Waiting for you" heading and the review row under it.
 * With no review waiting, the row is noise above the board (ADR 0013).
 */
function showReviewRow(shown) {
  element("board-heading").hidden = !shown;
  element("reviews").hidden = !shown;
}

const times = (count, make) => Array.from({ length: count }, make);

/**
 * Draw the shape of what is coming, before it comes.
 *
 * Nothing on this page appears out of nothing after a pause (ADR 0004). The
 * counts come from what the board held last time, so the placeholder is close to
 * the right size and the page barely moves when the real thing lands.
 */
function renderLoading() {
  const last = readLastCounts(storage);
  const shape = skeletonCardShape(last);
  // A row that was empty last time stays hidden while the board waits, so the
  // placeholders match what is coming (ADR 0004, ADR 0013).
  // A part the reader hid gets no placeholder either.
  showReviewRow(last.reviews !== 0 && readAreaShown(state.board, REVIEW_ROW_ID));
  paint(element("reviews"), REVIEW_ROW_ID);
  element("reviews-empty").hidden = true;
  element("reviews-count").replaceChildren(buildGhost("span", "", "0"));
  element("reviews-count").classList.add("skeleton-ghost");
  element("reviews-list").replaceChildren(
    ...times(skeletonCount(last.reviews, 2), () => buildSkeletonCard({ shape, review: true })),
  );
  element("reviews-list").style.minHeight = last.reviewsHeight > 0 ? `${last.reviewsHeight}px` : "";
  // The switch for whose work a review is, with the names it held last time.
  const assignees = Array.isArray(last.assignees) ? last.assignees : [];
  element("assignee-group").hidden = assignees.length < 2;
  element("assignee-filters").replaceChildren(
    buildSkeletonSegment("Everyone", state.assignees.length === 0),
    ...assignees.map((name) => buildSkeletonSegment(name, false, { known: false })),
  );
  // The draft switch has fixed words, so it is drawn for real (ADR 0004).
  element("review-draft-filters").replaceChildren(
    ...REVIEW_DRAFT_FILTERS.map((one) => buildSkeletonSegment(one.label, state.reviewDrafts === one.id)),
  );
  element("review-approval-filters").replaceChildren(
    ...REVIEW_APPROVAL_FILTERS.map((one) => buildSkeletonSegment(one.label, state.reviewApprovals === one.id)),
  );

  const shownColumns = COLUMNS.filter((column) => readAreaShown(state.board, column.id));
  const columns = element("board-columns");
  columns.setAttribute("aria-busy", "true");
  fitColumns(shownColumns.length);
  // What each column held last time, so each placeholder column is about the
  // height of the real one (ADR 0004).
  const cardCounts = skeletonColumns(
    last,
    shownColumns.map((column) => column.id),
  );
  columns.replaceChildren(
    ...shownColumns.map((column, index) =>
      buildSkeletonColumn(column, cardCounts[index], skeletonCardShape(last, column.id)),
    ),
  );
  element("board-empty").hidden = true;

  // One placeholder button per menu the bar held last time, each as wide as
  // its name, so the bar does not move when the real menus land (ADR 0004,
  // ADR 0049). The kind switch is drawn for real: its words never change.
  element("kind-filters").replaceChildren(
    ...KIND_FILTERS.map((kind) => buildSkeletonSegment(kind.label, state.kind === kind.id)),
  );
  element("filter-menus").replaceChildren(...skeletonFilterLabels(last).map(buildSkeletonFilterButton));
  element("clear-board-filters").hidden = true;

  element("tokens").replaceChildren(
    ...times(skeletonCount(last.tokens ?? state.tokens.length, 1), buildSkeletonTokenRow),
  );
}

/**
 * Tell the CSS how many columns share the window. Five fill it and the sixth
 * scrolls; with some hidden, the columns that are left take the free width.
 */
function fitColumns(shownCount) {
  element("board-columns").style.setProperty("--columns-in-view", String(columnsInView(shownCount)));
}

/**
 * Paint the page from the document: the theme on the root, and a colour on the
 * review row and on each column.
 *
 * A part with no record wears the colour the board ships for it; a record
 * always wins, including one that says "None". `data-colour` is absent only
 * when the answer is "None", never merely because nobody has touched that
 * part yet (ADR 0024).
 */
function paint(element_, areaId) {
  if (!element_) return;
  const colour = readColumnColour(state.board, areaId);
  const chosen = COLUMN_COLOURS.find((one) => one.id === colour);
  if (!chosen || chosen.id === DEFAULT_COLOUR) {
    element_.removeAttribute("data-colour");
    element_.style.removeProperty("--tint");
    return;
  }
  element_.setAttribute("data-colour", chosen.id);
  element_.style.setProperty("--tint", chosen.tint);
}

/** The arrow on the press that opens a list: pointing down when it is open. */
function buildChevron(open) {
  return drawIcon(["M9 6l6 6-6 6"], `icon chevron${open ? " is-open" : ""}`);
}

/** The theme the reader chose, on the root element where the tokens read it. */
function paintTheme() {
  const theme = readTheme(state.board);
  if (theme === "auto") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", theme);
  renderThemeSwitch();
}

/** The icon for each theme in the masthead's switch, on a 24 by 24 grid. */
const THEME_ICONS = {
  auto: ["M4 5h16v11H4Z", "M9 20h6", "M12 16v4"],
  light: [
    "M16 12a4 4 0 1 1-8 0a4 4 0 1 1 8 0Z",
    "M12 2v2",
    "M12 20v2",
    "m4.9 4.9 1.4 1.4",
    "m17.7 17.7 1.4 1.4",
    "M2 12h2",
    "M20 12h2",
    "m4.9 19.1 1.4-1.4",
    "m17.7 6.3 1.4-1.4",
  ],
  dark: ["M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"],
};

/** Write the reader's theme, wherever they chose it: the masthead or Settings. */
function chooseTheme(id) {
  state.board = writeTheme(state.board, id, new Date().toISOString());
  scheduleSave();
  paintTheme();
  renderAppearance();
}

/** The masthead's theme switch: the machine's setting, light, or dark (ADR 0024). */
function renderThemeSwitch() {
  const place = markPlace();
  const theme = readTheme(state.board);
  element("theme-switch").replaceChildren(
    ...THEMES.map((one) => {
      const segment = buildSegment("", theme === one.id, () => chooseTheme(one.id));
      segment.classList.add("segment-icon");
      segment.setAttribute("aria-label", one.id === "auto" ? "Theme: follow this device" : `Theme: ${one.label}`);
      segment.append(drawIcon(THEME_ICONS[one.id] ?? THEME_ICONS.auto));
      explain(segment, one.id === "auto" ? "Follow this device" : one.label);
      return segment;
    }),
  );
  returnToPlace(place);
}

/**
 * One person's face, which is also the button that narrows the list to them.
 *
 * The picture comes from GitHub and can fail to arrive: the circle carries the
 * person's initials underneath, so a face that never loads still says who it is
 * (ADR 0028).
 *
 * @param person `{login, name, avatarUrl}`
 * @param state what the board is waiting on them for, or "" on a review card
 * @param pressed whether the list is already narrowed to them
 */
function buildFace(person, state, pressed, onToggle) {
  const face = document.createElement("button");
  face.type = "button";
  face.className = "avatar";
  if (state !== "") face.setAttribute("data-review", state);
  face.setAttribute("aria-pressed", pressed ? "true" : "false");
  const says = personLabel(person, state);
  explain(face, says);
  face.setAttribute("aria-label", `Show only ${says}`);

  const initials = document.createElement("span");
  initials.className = "avatar-initials";
  initials.textContent = initialsOf(person);
  face.append(initials);

  if (person.avatarUrl !== "") {
    const picture = document.createElement("img");
    picture.className = "avatar-picture";
    picture.src = person.avatarUrl;
    picture.alt = "";
    picture.loading = "lazy";
    // Nothing to report and nothing the reader can do: the initials are
    // already there, so the picture simply leaves.
    picture.addEventListener("error", () => picture.remove());
    face.append(picture);
  }

  face.addEventListener("click", onToggle);
  return face;
}

/**
 * One dot for the checks on a pull request's last commit, or nothing.
 *
 * Green, red or grey is the whole of it at a glance, and resting on it gives
 * the breakdown in words. The words are also on the dot for a screen reader,
 * because a colour is not an answer for everybody (ADR 0004, ADR 0037). A pull
 * request nothing ran on draws no dot: no checks is not a pass.
 */
function buildChecksDot(summary) {
  const says = describeChecks(summary);
  if (says === "") return null;
  const dot = document.createElement("span");
  dot.className = "check-dot";
  dot.setAttribute("data-checks", summary.verdict);
  explain(dot, says);
  const words = document.createElement("span");
  words.className = "visually-hidden";
  words.textContent = says;
  dot.append(words);
  return dot;
}

/**
 * "+2" in a card's heading when two people other than the reader share the
 * work, or nothing. Resting on it lists each of them, face and name.
 */
function buildOthersBadge(item, inReviewRow) {
  const others = otherPeople(item, { inReviewRow, readers: state.readers });
  const words = othersBadge(others);
  if (words === "") return null;
  const badge = document.createElement("span");
  badge.className = "badge badge-outline badge-others";
  badge.textContent = words;
  // In the review row, a green check says somebody else already approved.
  // The tooltip below names who.
  if (inReviewRow && othersApproved(item, state.readers)) {
    badge.classList.add("badge-others-approved");
    badge.append(drawIcon(APPROVED_PATHS));
  }
  // Focusable, so a keyboard reaches the list too (ADR 0033).
  badge.tabIndex = 0;
  const heading = othersHeading(others.length, { inReviewRow });
  const lines = others.map((person) => personLabel(person, inReviewRow ? (person.state ?? "") : ""));
  badge.setAttribute("aria-label", `${heading}: ${lines.join(", ")}`);
  explain(badge, [heading, ...lines].join("\n"));
  tipPeople.set(badge, { heading, people: others.map((person, index) => ({ person, words: lines[index] })) });
  return badge;
}

/** The row of faces on a card, or nothing when there is nobody to draw. */
function buildFaces(people, { state = false, chosen, onToggle }) {
  if (!Array.isArray(people) || people.length === 0) return null;
  const row = document.createElement("p");
  row.className = "issue-people";
  for (const person of people) {
    row.append(buildFace(person, state ? (person.state ?? "") : "", chosen.includes(person.login), () => onToggle(person.login)));
  }
  return row;
}

/** One filter chip. Pressed or not, and it says which through `aria-pressed`. */
function buildChip(label, pressed, onToggle) {
  const chip = document.createElement("button");
  chip.type = "button";
  chip.className = "chip";
  chip.setAttribute("aria-pressed", pressed ? "true" : "false");
  chip.textContent = label;
  chip.addEventListener("click", onToggle);
  return chip;
}

/** One choice in a segmented switch: the kind of work, or whose work a review is. */
function buildSegment(label, pressed, onPress) {
  const segment = document.createElement("button");
  segment.type = "button";
  segment.className = "segment";
  segment.setAttribute("aria-pressed", pressed ? "true" : "false");
  segment.textContent = label;
  segment.addEventListener("click", onPress);
  return segment;
}

/** The list in state that one filter menu chooses into. */
const FILTER_LISTS = {
  owner: "owners",
  repository: "repositories",
  reviewer: "reviewers",
  label: "labels",
  milestone: "milestones",
  project: "projects",
  blocking: "blocking",
};

function filterListOf(menuId) {
  return menuId.startsWith("field:") ? "fields" : FILTER_LISTS[menuId];
}

/**
 * The filter bar: a switch for the kind, and one menu per kind of filter,
 * built from what the list actually holds (ADR 0009, ADR 0049). A filter that
 * can only ever empty the board is not offered.
 */
function renderFilters() {
  const place = markPlace();
  element("kind-filters").replaceChildren(
    ...KIND_FILTERS.map((kind) =>
      buildSegment(kind.label, state.kind === kind.id, () => {
        state.kind = kind.id;
        afterFilterChange();
      }),
    ),
  );

  const menus = filterMenus(state.items, state);
  element("filter-menus").replaceChildren(...menus.map(buildFilterButton));
  element("clear-board-filters").hidden = boardFilterCount(state) === 0;
  // The button the open menu belongs to was just drawn again.
  if (state.filterMenuId !== null) {
    state.filterMenuAnchor =
      [...element("filter-menus").children].find((button) => button.dataset.menu === state.filterMenuId) ?? null;
    state.filterMenuAnchor?.setAttribute("aria-expanded", "true");
    if (element("filter-menu").matches(":popover-open")) fillFilterMenu();
  }

  // Whose work each review is: everyone, or the people the reader picked.
  const assignees = availableAssignees(withoutItems(state.reviews, state.items));
  element("assignee-group").hidden = assignees.length < 2;
  element("assignee-filters").replaceChildren(
    buildSegment("Everyone", state.assignees.length === 0, () => {
      state.assignees = [];
      afterFilterChange();
    }),
    ...assignees.map((person) =>
      buildSegment(person.name, state.assignees.includes(person.login), () => {
        state.assignees = toggleInList(state.assignees, person.login);
        afterFilterChange();
      }),
    ),
  );

  // Every review, or only the ones that are not drafts.
  element("review-draft-filters").replaceChildren(
    ...REVIEW_DRAFT_FILTERS.map((one) =>
      buildSegment(one.label, state.reviewDrafts === one.id, () => {
        state.reviewDrafts = one.id;
        afterFilterChange();
      }),
    ),
  );

  // Every review, or only the ones the reader, or anybody, has not approved.
  element("review-approval-filters").replaceChildren(
    ...REVIEW_APPROVAL_FILTERS.map((one) =>
      buildSegment(one.label, state.reviewApprovals === one.id, () => {
        state.reviewApprovals = one.id;
        afterFilterChange();
      }),
    ),
  );
  returnToPlace(place);
}

/** One button in the filter bar. It opens the shared menu, filled for it. */
function buildFilterButton(menu) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = menu.count > 0 ? "button button-outline filter-button is-active" : "button button-outline filter-button";
  button.dataset.menu = menu.id;
  button.setAttribute("aria-haspopup", "menu");
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("popovertarget", "filter-menu");
  const name = document.createElement("span");
  name.textContent = menu.label;
  button.append(name);
  if (menu.count > 0) {
    const count = document.createElement("span");
    count.className = "filter-count";
    count.textContent = String(menu.count);
    count.setAttribute("aria-label", `${menu.count} chosen`);
    button.append(count);
  }
  button.append(buildChevronDown());
  button.addEventListener("click", () => {
    state.filterMenuId = menu.id;
    state.filterMenuAnchor = button;
  });
  return button;
}

function buildChevronDown() {
  return drawIcon(["m6 9 6 6 6-6"], "icon chevron-down");
}

/** The open filter menu's rows: one per choice, each a box the reader ticks. */
/** What the reader typed in the open filter menu's find box. */
let filterFind = "";

/** How many options a filter menu holds before it offers a find box. */
const FILTER_FIND_FROM = 6;

function fillFilterMenu() {
  const menu = filterMenus(state.items, state).find((one) => one.id === state.filterMenuId);
  const list = element("filter-menu");
  list.setAttribute("aria-label", menu ? menu.label : "Filter");

  const rows = (menu?.options ?? []).map((option) => {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "menu-item filter-option";
    row.setAttribute("role", "menuitemcheckbox");
    row.setAttribute("aria-checked", option.chosen ? "true" : "false");
    row.dataset.text = option.text.toLowerCase();
    const box = document.createElement("span");
    box.className = "filter-box";
    box.append(drawIcon(["m5 12 5 5 9-10"], "icon filter-tick"));
    const label = document.createElement("span");
    label.className = "menu-label";
    label.textContent = option.text;
    // How much of the board carries this value, before it is chosen.
    const matches = document.createElement("span");
    matches.className = "filter-matches";
    matches.textContent = String(option.matches);
    row.append(box, label, matches);
    row.addEventListener("click", () => {
      const field = filterListOf(menu.id);
      state[field] = toggleInList(state[field], option.key);
      afterFilterChange();
    });
    return row;
  });
  const narrow = () => {
    const words = filterFind.trim().toLowerCase();
    for (const row of rows) row.hidden = words !== "" && !row.dataset.text.includes(words);
  };

  const parts = [];
  if (rows.length >= FILTER_FIND_FROM) {
    const find = document.createElement("input");
    find.type = "search";
    find.className = "input filter-find";
    const name = menu.label.toLowerCase();
    find.placeholder = `Find ${/^[aeiou]/.test(name) ? "an" : "a"} ${name}`;
    find.setAttribute("aria-label", find.placeholder);
    find.autocomplete = "off";
    find.value = filterFind;
    find.addEventListener("input", () => {
      filterFind = find.value;
      narrow();
    });
    parts.push(find);
  }
  parts.push(...rows);
  narrow();

  // The foot: how two choices in this menu combine, and, once something in it
  // is chosen, a way to empty this one filter without touching the others.
  if (menu) {
    const foot = document.createElement("div");
    foot.className = "filter-foot";
    const hint = document.createElement("span");
    hint.textContent = menu.hint;
    foot.append(hint);
    if (menu.count > 0) {
      const clear = document.createElement("button");
      clear.type = "button";
      clear.className = "filter-menu-clear";
      clear.textContent = "Clear";
      clear.addEventListener("click", () => {
        const field = filterListOf(menu.id);
        // Every issue field shares one list, so a field menu takes out its own
        // values only; any other menu owns its whole list.
        const own = new Set(menu.options.map((option) => option.key));
        state[field] = field === "fields" ? state[field].filter((key) => !own.has(key)) : [];
        afterFilterChange();
      });
      foot.append(clear);
    }
    parts.push(buildMenuSeparator(), foot);
  }
  list.replaceChildren(...parts);
}

function afterFilterChange() {
  rememberUrl();
  renderFilters();
  renderBoard();
}

function clearFilters() {
  state.kind = DEFAULT_KIND;
  state.owners = [];
  state.repositories = [];
  state.labels = [];
  state.milestones = [];
  state.projects = [];
  state.fields = [];
  state.blocking = [];
  state.assignees = [];
  state.reviewers = [];
  state.reviewDrafts = DEFAULT_REVIEW_DRAFTS;
  state.reviewApprovals = DEFAULT_REVIEW_APPROVALS;
  afterFilterChange();
}

/**
 * One saved token: a name the reader owns, and one line of facts under it.
 *
 * The name is theirs because GitHub does not say which owner a token is scoped
 * to. The board suggests one from where the token found work, and never
 * overwrites what the reader typed (ADR 0007).
 */
function buildTokenRow(entry, index) {
  const row = document.createElement("li");
  row.className = "token-row";

  const reach = document.createElement("div");
  reach.className = "token-lines";

  const suggestion = suggestedTokenName(entry, index);
  const name = document.createElement("input");
  name.className = "input token-name";
  name.type = "text";
  name.value = entry.name || suggestion;
  name.placeholder = suggestion;
  name.id = `token-name-${entry.id}`;
  // On change, not on input: renaming must not save on every keystroke. And on
  // blur, because a redraw puts typed words back into a new box, and a browser
  // reports no change for words that a script wrote.
  let kept = name.value;
  const keepName = () => {
    if (name.value === kept) return;
    kept = name.value;
    state.tokens = renameToken(state.tokens, entry.id, name.value);
    saveTokens(storage, state.tokens);
  };
  name.addEventListener("change", keepName);
  name.addEventListener("blur", () => {
    // Taken off the page by a redraw: the reader is still typing in it.
    if (name.isConnected) keepName();
  });
  // A visible label, so the box reads as the reader's own name for the token
  // and not as something GitHub said (ADR 0007).
  const label = document.createElement("label");
  label.className = "token-name-label";
  label.htmlFor = name.id;
  label.textContent = "Your name for this token";
  reach.append(label, name);

  // Where the token found work: the one fact the board knows about its reach.
  const found = document.createElement("p");
  found.className = "token-found";
  found.textContent = describeTokenFound(entry);
  reach.append(found);

  const detail = document.createElement("p");
  detail.className = "check-detail";
  detail.textContent = describeTokenReach(entry);
  reach.append(detail);

  // GitHub shows a token once and never again, so this browser holds the only
  // copy, and Copy hands it back through the warning (ADR 0015). The token in
  // full is never offered: it only appears when the clipboard was refused.
  if (state.revealed.has(entry.id)) {
    const full = document.createElement("code");
    full.className = "token-revealed";
    full.textContent = entry.token;
    reach.append(full);
  }

  const actions = document.createElement("div");
  actions.className = "token-actions";

  const copy = document.createElement("button");
  copy.type = "button";
  copy.className = "button button-ghost";
  copy.textContent = "Copy";
  copy.addEventListener("click", () => {
    askBeforeShowing(() =>
      copyToClipboard(entry.token, copy, "Copy", () => revealToken(entry.id), tokenCopiedStatus()),
    );
  });

  const drop = document.createElement("button");
  drop.type = "button";
  drop.className = "button button-danger";
  drop.textContent = "Remove";
  drop.addEventListener("click", () => {
    const removedName = entry.name || name.value;
    state.tokens = removeToken(state.tokens, entry.id);
    saveTokens(storage, state.tokens);
    if (state.tokens.length === 0) return signOut();
    setStatus(tokenRemovedStatus(removedName), { passing: true });
    connectAll();
  });

  // A token the board already holds is usually the one that should write the
  // board file too. One press hands it to cloud storage, with the default
  // repository name, instead of asking the reader to paste it twice.
  if (!readCloudToken(storage)) {
    const use = document.createElement("button");
    use.type = "button";
    use.className = "button button-ghost";
    use.textContent = "Use as storage token";
    explain(use, `Save your half of the board with this token, in a private repository named ${CLOUD_REPO_NAME} on its account.`);
    use.addEventListener("click", async () => {
      use.disabled = true;
      const viewer = await fetchViewer(entry.token);
      const login = viewer.ok ? String(viewer.data?.login ?? "") : "";
      if (login === "") {
        use.disabled = false;
        return showNotice("settings-notice", describeFailure(viewer));
      }
      saveCloudToken(storage, { token: entry.token, name: entry.name, login });
      saveCloudRepo(storage, { owner: login, repo: CLOUD_REPO_NAME });
      cloudPanel?.refresh();
      store.reconnect();
      renderTokenList();
      setStatus(storageTokenStatus(name.value), { passing: true });
    });
    actions.append(use);
  }

  actions.append(copy, drop);
  row.append(reach, actions);

  // What this token proved, folded. One line says whether anything needs
  // attention, so nobody has to open every token to find the broken one
  // (ADR 0018).
  const proved = Array.isArray(state.checks[entry.id]) ? state.checks[entry.id] : [];
  const fold = document.createElement("details");
  fold.className = "token-checks";
  fold.dataset.token = entry.id;
  const summary = document.createElement("summary");
  summary.className = "token-checks-summary";
  summary.textContent = summariseChecks(proved);
  if (proved.some((one) => one?.ok !== true && one?.skipped !== true)) fold.classList.add("has-trouble");
  const list = document.createElement("ul");
  list.className = "checks";
  list.replaceChildren(...proved.map(buildCheckRow));
  fold.append(summary, list);
  row.append(fold);

  return row;
}

/**
 * Put one token on screen, and take every other one back off it.
 *
 * Only a refused clipboard calls this. Nothing on the row offers it, because
 * Copy is enough on a browser that has a clipboard.
 */
function revealToken(id) {
  state.revealed = new Set([id]);
  renderTokenList();
}

/**
 * Run something that puts a token where it can be read, once the reader has
 * seen the warning.
 *
 * The warning is read once a visit. Repeating it on every press would train the
 * reader to click it away, which is the opposite of what a warning is for.
 */
function askBeforeShowing(run) {
  if (state.warningRead) return run();
  state.onWarningAccepted = run;
  element("token-warning").showModal();
}

/**
 * Put text on the clipboard and say so, on the button that asked and in the
 * snackbar (`said`, or the copied text itself).
 *
 * A browser refuses the clipboard outside a secure page, and the reader must
 * not be left thinking a copy happened. `whenRefused` is the way out that needs
 * no clipboard: show the token so it can be selected by hand.
 */
async function copyToClipboard(text, button, label, whenRefused, said = copiedStatus(text)) {
  try {
    await navigator.clipboard.writeText(text);
    setStatus(said, { passing: true });
    button.textContent = "Copied";
    setTimeout(() => {
      button.textContent = label;
    }, 1500);
  } catch {
    // The general words first: `whenRefused` may have better ones.
    showNotice("settings-notice", "This browser refused the clipboard. Select the text and copy it.");
    whenRefused();
  }
}

/* -------------------------------------------------------------------------- */
/* Rendering                                                                  */
/* -------------------------------------------------------------------------- */

/** The note box for one card, which exists only once there is a note or a request for one. */
/**
 * Make a note box exactly as tall as the note in it, and no taller.
 *
 * One line to start. Most notes are a few words, and an empty box three lines
 * high costs more of a column than every note on the board put together.
 *
 * It measures, so the box has to be on the page already: a box that is not in
 * the document has no height to read. `renderBoard` runs it over the board
 * once the cards are in place, which is why this is not a `requestAnimationFrame`
 * inside the builder. A hidden tab never runs those, so a board drawn in a tab
 * the reader has not looked at yet would keep every note one line high and cut
 * the rest off.
 */
function fitNote(note) {
  note.style.height = "auto";
  // The box is `border-box`, so its height has to carry the border as well, or
  // the last line is short by two pixels and the box starts scrolling.
  note.style.height = `${note.scrollHeight + (note.offsetHeight - note.clientHeight)}px`;
}

/**
 * Fit every note on the board. A hidden box measures nothing, so this runs
 * after a draw and again each time the board comes into view: a read can end
 * behind the start-up screen or behind Settings.
 */
function fitNotes() {
  for (const note of document.querySelectorAll(".issue .note")) fitNote(note);
}

/** The speech bubble in the corner of a note: the reader's own words. */
const NOTE_BUBBLE_PATH = "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z";

/** How long an emptied note box takes to fold away. `style.css` holds the same number. */
const NOTE_LEAVE_MS = 200;

/** Which note the reader is typing in, and where the cursor is, or null. */
function noteBeingWritten() {
  const note = document.activeElement;
  if (!note?.matches?.(".issue .note")) return null;
  return { id: note.id, start: note.selectionStart, end: note.selectionEnd };
}

/**
 * Put the cursor back in the note after the cards were rebuilt.
 *
 * A read, or a save from another device, can land while the reader types. The
 * schedule waits for a focused box, but a read that already left does not.
 */
function resumeWriting(writing) {
  if (writing === null) return;
  const note = document.getElementById(writing.id);
  if (!note) return;
  note.focus({ preventScroll: true });
  note.setSelectionRange(writing.start, writing.end);
}

function buildNoteBox(item, written) {
  // The box, a speech bubble in its corner, and one quiet line under it that
  // shows while the reader writes: who sees the note, and that it saves itself.
  const box = document.createElement("div");
  box.className = "note-box";
  const hint = document.createElement("p");
  hint.className = "note-hint";
  hint.textContent = "Only you see this. It saves by itself.";

  const note = document.createElement("textarea");
  note.className = "input note";
  note.id = `note-${item.key}`;
  note.rows = 1;
  note.placeholder = "A note only you can see";
  note.value = written;
  note.setAttribute("aria-label", `Note on ${item.repository} #${item.number}`);

  // Whether this box has held words this visit. A box opened from the menu and
  // left empty held no note, so it closes without a word in the status line.
  let held = hasNoteText(written);
  // The last words the box held, for the line's "Undo" once it is emptied.
  let lastWords = held ? written : "";

  // While the reader is in the box, a redraw keeps it, even emptied.
  note.addEventListener("focus", () => state.notesOpen.add(item.key));

  note.addEventListener("input", () => {
    state.board = writeNote(state.board, item.key, note.value, new Date().toISOString());
    scheduleSave();
    fitNote(note);
    if (hasNoteText(note.value)) {
      held = true;
      lastWords = note.value;
    }
  });

  // Emptied and left, the note is gone, so the box folds away and the status
  // line says so. Only on leaving, never on the keystroke that emptied it: a
  // reader who cleared the box to retype it is still in it (ADR 0014).
  note.addEventListener("blur", () => {
    // Another window took the focus, and the box still holds it in this page.
    if (document.activeElement === note || !note.isConnected) return;
    if (hasNoteText(note.value)) return;
    // Spaces alone are no note, so they are not kept either.
    if (note.value !== "") {
      state.board = writeNote(state.board, item.key, "", new Date().toISOString());
      scheduleSave();
    }
    state.notesOpen.delete(item.key);
    if (held) {
      const words = lastWords;
      setStatus(noteRemovedStatus(item), {
        passing: true,
        action: {
          label: "Undo",
          run: () => {
            state.board = writeNote(state.board, item.key, words, new Date().toISOString());
            scheduleSave();
            renderBoard();
          },
        },
      });
    }
    // A height to fold from: an `auto` height does not animate.
    box.style.height = `${box.offsetHeight}px`;
    box.classList.add("is-leaving");
    // A timer, not `animationend`: with reduced motion there is no animation,
    // and the box must still go.
    setTimeout(() => box.remove(), NOTE_LEAVE_MS);
  });
  box.append(drawIcon([NOTE_BUBBLE_PATH], "icon note-icon"), note, hint);
  return box;
}

/* -------------------------------------------------------------------------- */
/* The tooltip                                                                */
/* -------------------------------------------------------------------------- */

/**
 * What one thing explains when the pointer rests on it.
 *
 * Everything the board explains on hover goes through here, and nothing sets
 * `title`. A `title` is the operating system's tooltip: it cannot be themed,
 * it cannot be laid out, and it reads a breakdown of six lines as one cramped
 * block (ADR 0033). `invariants.test.js` holds the page to it.
 */
function explain(target, words) {
  if (typeof words === "string" && words.trim() !== "") target.setAttribute("data-tip", words);
  else target.removeAttribute("data-tip");
}

/**
 * The people a tooltip lists with their pictures, keyed by the element it is
 * about. Its `data-tip` keeps the same words, so the plain text still says it
 * all when this is missing.
 */
const tipPeople = new WeakMap();

/** One line of a people tooltip: the face, then the words. */
function buildTipPerson({ person, words }) {
  const row = document.createElement("span");
  row.className = "tooltip-person";
  const face = document.createElement("span");
  face.className = "avatar avatar-small";
  face.setAttribute("aria-hidden", "true");
  const initials = document.createElement("span");
  initials.className = "avatar-initials";
  initials.textContent = initialsOf(person);
  face.append(initials);
  if (person.avatarUrl !== "") {
    const picture = document.createElement("img");
    picture.className = "avatar-picture";
    picture.src = person.avatarUrl;
    picture.alt = "";
    picture.addEventListener("error", () => picture.remove());
    face.append(picture);
  }
  const name = document.createElement("span");
  name.textContent = words;
  row.append(face, name);
  return row;
}

/** The thing the tooltip is about right now, and the wait before it appears. */
let tipFor = null;
let tipTimer = 0;

function hideTip() {
  clearTimeout(tipTimer);
  tipFor = null;
  const tip = element("tooltip");
  if (tip?.matches(":popover-open")) tip.hidePopover();
}

/**
 * Show one, and put it where it fits.
 *
 * Filled and opened before it is placed, because an element with no size
 * cannot be placed: `tipPlacement` reads the tooltip's own width and height.
 */
function showTip(target) {
  const words = target.dataset.tip ?? "";
  if (words === "") return;
  const tip = element("tooltip");
  tipFor = target;
  const people = tipPeople.get(target);
  if (people) {
    const heading = document.createElement("span");
    heading.className = "tooltip-heading";
    heading.textContent = people.heading;
    tip.replaceChildren(heading, ...people.people.map(buildTipPerson));
  } else {
    tip.textContent = words;
  }
  // An open tooltip can take new words, as the refresh button's does during a
  // read. A second `showPopover` on an open one throws.
  if (!tip.matches(":popover-open")) tip.showPopover();
  const at = tipPlacement(target.getBoundingClientRect(), tip.getBoundingClientRect(), {
    width: window.innerWidth,
    height: window.innerHeight,
  });
  tip.style.left = `${at.left}px`;
  tip.style.top = `${at.top}px`;
  tip.setAttribute("data-side", at.side);
}

const tipTarget = (node) => (node instanceof Element ? node.closest("[data-tip]") : null);

/**
 * One set of listeners for the whole page.
 *
 * The board rebuilds every card each time it asks GitHub, so a listener per
 * element would be a listener per card per minute. The page is asked instead,
 * which also covers everything drawn after this runs.
 */
function wireTooltip() {
  document.addEventListener("pointerover", (event) => {
    // A finger has no hover. A tap would otherwise leave a tooltip behind it,
    // which is what `title` gets right by doing nothing at all on touch.
    if (event.pointerType !== "mouse") return;
    const target = tipTarget(event.target);
    if (!target || target === tipFor) return;
    hideTip();
    tipTimer = setTimeout(() => showTip(target), TOOLTIP_DELAY_MS);
  });

  document.addEventListener("pointerout", (event) => {
    const from = tipTarget(event.target);
    if (!from || tipTarget(event.relatedTarget) === from) return;
    hideTip();
  });

  // A keyboard has no pointer to rest, so focus says it at once.
  document.addEventListener("focusin", (event) => {
    if (returningToPlace) return;
    const target = tipTarget(event.target);
    hideTip();
    if (target) showTip(target);
  });
  document.addEventListener("focusout", hideTip);

  // Escape closes it, the way it closes the menu. Scrolling and resizing move
  // the thing it points at, and a tooltip beside nothing is worse than none.
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") hideTip();
  });
  document.addEventListener("click", hideTip);
  window.addEventListener("resize", hideTip);
  // Capturing, because the columns scroll and a scroll inside them does not
  // reach the window.
  window.addEventListener("scroll", hideTip, true);
}

/* -------------------------------------------------------------------------- */
/* The card menu                                                              */
/* -------------------------------------------------------------------------- */

/**
 * One row in the card menu for a line the reader wrote.
 *
 * The row is named by the reader and copies their own text, filled from this
 * card. What it will copy is on the row as its tooltip, so the reader can tell
 * two similar lines apart without pressing either (ADR 0031).
 */
function buildCopyMenuRow(action, item) {
  const row = document.createElement("button");
  row.type = "button";
  row.className = "menu-item";
  row.setAttribute("role", "menuitem");
  fillMenuRow(row, drawCopyIcon(action.icon), action.label);
  const filled = fillCopyTemplate(action.template, item);
  explain(row, filled);
  row.addEventListener("click", async () => {
    closeCardMenu();
    try {
      // The menu closes on the press, so nothing on screen shows the copy
      // happened. The snackbar says so, and floats, so it moves nothing
      // (ADR 0021).
      await navigator.clipboard.writeText(filled);
      setStatus(copiedStatus(filled), { passing: true });
    } catch {
      // Nowhere to put it but the status line, which is at least selectable.
      setStatus(`This browser would not copy. The line is ${filled}`, { passing: true });
    }
  });
  return row;
}

/**
 * An icon and words in one menu row. The words sit in their own span, so they
 * can change on their own and end in an ellipsis when they are long.
 */
function fillMenuRow(row, icon, words) {
  const label = document.createElement("span");
  label.className = "menu-label";
  label.textContent = words;
  row.replaceChildren(icon, label);
}

/**
 * Put a menu next to the thing that opened it, and keep it on the screen.
 *
 * A popover lives in the browser's top layer, so nothing clips it, and nothing
 * positions it either: it has to be placed by hand. The clamp is what stops a
 * menu opened by the last card in the last column from hanging off the edge.
 */
function placeMenu(menu, anchor, { beside = false, fromLeft = false } = {}) {
  const at = anchor.getBoundingClientRect();
  const size = menu.getBoundingClientRect();
  const gap = 4;
  const below = fromLeft ? at.left : at.right - size.width;
  const left = beside ? at.right + gap : below;
  const top = beside ? at.top : at.bottom + gap;
  menu.style.left = `${Math.max(gap, Math.min(left, window.innerWidth - size.width - gap))}px`;
  menu.style.top = `${Math.max(gap, Math.min(top, window.innerHeight - size.height - gap))}px`;
}

/**
 * Fill the list of columns for whichever card the menu is pointed at.
 *
 * One menu serves the whole board, rather than one menu per card: a board of
 * forty cards would otherwise carry eighty menus nobody has opened (ADR 0012).
 * It is filled before it is shown, so it has its size when it is placed.
 */
function fillMoveMenu() {
  const item = state.menuItem;
  const submenu = element("card-submenu");
  if (!item) return submenu.replaceChildren();
  const menu = moveOptions(item, readRelationship(state.links, item.key), readColumn(state.board, item.key));

  // One write for every way out: the column picked, or "" for the rules.
  // The card may leave the reader's view, so the snackbar says where it went.
  const choose = (columnId, label) => {
    state.board = writeColumn(state.board, item.key, columnId, new Date().toISOString());
    scheduleSave();
    closeCardMenu();
    renderBoard();
    setStatus(cardMovedStatus(item, label), { passing: true });
  };

  const heading = document.createElement("div");
  heading.className = "menu-heading";
  heading.setAttribute("role", "presentation");
  heading.textContent = "Put this card in";

  const rows = menu.columns.map((option) => {
    const choice = document.createElement("button");
    choice.type = "button";
    choice.className = option.current ? "menu-item is-current" : "menu-item";
    choice.setAttribute("role", "menuitemradio");
    choice.setAttribute("aria-checked", option.current ? "true" : "false");

    // The dot wears the colour the reader gave that column, so the menu and
    // the board agree on which place is which (ADR 0024).
    const dot = document.createElement("span");
    dot.className = "menu-column-dot";
    paint(dot, option.id);
    const label = document.createElement("span");
    label.className = "menu-label";
    label.textContent = option.label;
    choice.append(dot, label);
    if (option.current) choice.append(drawIcon(["M5 12l5 5 9-10"], "icon menu-check"));

    // Picking the column the card already sits in changes nothing, so it only
    // closes the menu: on the rules it must not turn into a hand move.
    choice.addEventListener("click", () => (option.current ? closeCardMenu() : choose(option.id, option.label)));
    return choice;
  });

  // The foot says who put the card where it is. A card the reader moved gets
  // the way back to the rules, one click away (ADR 0011).
  let foot;
  if (menu.moved) {
    foot = document.createElement("button");
    foot.type = "button";
    foot.className = "menu-item";
    foot.setAttribute("role", "menuitem");
    const label = document.createElement("span");
    label.className = "menu-label";
    label.textContent = `Hand back to the rules (${menu.automatic.label})`;
    foot.append(drawIcon(["M3 12a9 9 0 1 0 3-6.7", "M3 4v5h5"]), label);
    foot.addEventListener("click", () => choose("", menu.automatic.label));
  } else {
    foot = document.createElement("p");
    foot.className = "menu-note";
    foot.textContent = "The rules put it here.";
  }

  submenu.replaceChildren(heading, ...rows, buildMenuSeparator(), foot);
}

/** A thin line between two groups of rows in a menu. */
function buildMenuSeparator() {
  const line = document.createElement("div");
  line.className = "menu-separator";
  line.setAttribute("role", "separator");
  return line;
}

function closeCardMenu() {
  element("card-submenu").hidePopover();
  element("card-menu").hidePopover();
}

/** One row of links on a card: a label, then each linked item as a chip. */
function buildLinkLine(label, links) {
  const line = document.createElement("div");
  line.className = "issue-links";

  const name = document.createElement("span");
  name.className = "link-label";
  name.textContent = label;
  line.append(name);

  for (const link of links) line.append(buildLinkChip(link));
  return line;
}

/**
 * The red pill of a blocked card, followed by one chip per open blocker. With
 * the links hidden, the pill alone, and it says "Blocked" (ADR 0032).
 */
function buildBlockedBy(blockers, withLinks) {
  const group = document.createElement("span");
  group.className = "blocked-by";

  const pill = document.createElement("span");
  pill.className = "badge badge-blocked";
  pill.textContent = withLinks ? "Blocked by" : "Blocked";
  group.append(pill);

  if (withLinks) for (const link of blockers) group.append(buildLinkChip(link));
  return group;
}

function buildLinkChip(link) {
  const anchor = document.createElement("a");
  anchor.href = link.url;
  anchor.target = "_blank";
  anchor.rel = "noopener";
  anchor.className = "issue-link link-chip";
  anchor.textContent = `#${link.number} ${link.title}`;
  // The chip is one line and may cut the title short, so resting on it
  // gives the whole of it.
  explain(anchor, `#${link.number} ${link.title}`);
  // Point at the card this chip names, so hovering the chip finds it
  // (ADR 0035).
  anchor.dataset.pointsAt = link.id;
  return anchor;
}

/**
 * One child of an issue: the issue itself, and the column it is in.
 *
 * The column is the same answer the board would give the child if it were a
 * card: the rule reads GitHub, and a column the reader chose by hand wins over
 * the rule, so the parent's list can never disagree with the child's own card
 * (ADR 0011).
 */
function buildChildRow({ item: child, columnId }) {
  const row = document.createElement("li");
  row.className = "child";

  // A dot in the colour of the column the child sits in, like its pill; an
  // unasked child keeps a hollow one (ADR 0010, ADR 0032).
  const dot = document.createElement("span");
  dot.className = "child-dot";
  if (columnId !== "") {
    dot.setAttribute("data-column", columnId);
    paint(dot, columnId);
  }

  const link = document.createElement("a");
  link.className = "issue-link child-title";
  link.dataset.pointsAt = child.key;
  link.href = child.url;
  link.target = "_blank";
  link.rel = "noopener";
  const number = document.createElement("span");
  number.className = "child-number";
  number.textContent = `#${child.number}`;
  link.append(number, document.createTextNode(` ${child.title}`));
  explain(link, `#${child.number} ${child.title}`);

  row.append(dot, link);

  // Only a child the board actually asked GitHub about gets a state. It asks
  // about one batch of children, so a board with a great many says nothing
  // about the last of them rather than reading them all as "To do" (ADR 0010).
  if (columnId !== "") {
    // The state in quiet words: the dot already carries the column's colour
    // (ADR 0024, ADR 0032).
    const where = document.createElement("span");
    where.className = "child-state";
    where.textContent = stateLabel(columnId);
    row.append(where);
  }
  return row;
}

/** The column each child is in, or "" when the board never asked about it. */
function childRows(children) {
  return orderChildren(
    children.map((child) => ({
      item: child,
      columnId: knowsAbout(state.links, child.key)
        ? columnFor(child, readRelationship(state.links, child.key), readColumn(state.board, child.key))
        : "",
    })),
  );
}

/**
 * One pill: one child, painted with the colour of the column it sits in.
 *
 * The pill carries no words, so it is a link to the issue and its whole
 * meaning is in the tooltip. A child the board could not ask GitHub about is
 * left unpainted rather than read as "To do" (ADR 0010, ADR 0032).
 */
function buildChildPill(row) {
  const pill = document.createElement("a");
  pill.className = "child-pill";
  pill.dataset.pointsAt = row.item.key;
  pill.href = row.item.url;
  pill.target = "_blank";
  pill.rel = "noopener";
  pill.setAttribute("aria-label", childSummary(row));
  if (row.columnId !== "") {
    pill.setAttribute("data-column", row.columnId);
    paint(pill, row.columnId);
  }
  explain(pill, childSummary(row));
  return pill;
}

/**
 * The children of an issue: one pill each, the count beside them, and the list
 * one press below.
 *
 * The card used to say "3 of 8 done" and list five children. The number said
 * how much was left and nothing about what it was, and the list took five rows
 * of a card that sits in a column beside five others. The pills answer "how is
 * this going" in one line, each painted with the colour of the column that
 * child is in, and the list is there for anybody who asks (ADR 0032).
 *
 * What GitHub did not answer with is a link to the issue itself, because
 * "and 7 more" with nowhere to go is worse than not saying it.
 */
function buildChildren(item, subIssues) {
  const box = document.createElement("div");
  box.className = "issue-children";

  const rows = childRows(subIssues.children);
  const progress = childrenProgress(subIssues);

  // "Children" and how many are closed on one line, the pills under it, and
  // the list, when it is open, under the pills. The press that opens or shuts
  // the list closes the section, so it stays where the reader's eye ends.
  const heading = document.createElement("p");
  heading.className = "children-head";
  const label = document.createElement("span");
  label.className = "link-label";
  label.textContent = "Children";
  const value = document.createElement("span");
  value.className = "children-count";
  value.textContent = progress.label;
  heading.append(label, value);

  const pills = document.createElement("div");
  pills.className = "child-pills";
  pills.replaceChildren(...rows.map(buildChildPill));
  box.append(heading, pills);

  const open = state.childrenOpen.has(item.key);
  if (open && rows.length > 0) {
    const list = document.createElement("ul");
    list.className = "children";
    list.replaceChildren(...rows.map(buildChildRow));
    box.append(list);
  }

  if (rows.length > 0) {
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "button button-ghost children-toggle";
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    toggle.append(document.createTextNode(childrenToggleLabel(open, rows.length)), buildChevron(open));
    toggle.addEventListener("click", () => {
      if (open) state.childrenOpen.delete(item.key);
      else state.childrenOpen.add(item.key);
      renderBoard();
    });
    box.append(toggle);
  }

  // Only what GitHub did not answer with at all. The children in the list are
  // one press away and are not "more on GitHub".
  const missing = subIssues.total - subIssues.children.length;
  if (missing > 0) {
    const more = document.createElement("a");
    more.className = "children-more";
    more.href = item.url;
    more.target = "_blank";
    more.rel = "noopener";
    more.textContent = `and ${missing} more on GitHub`;
    box.append(more);
  }

  return box;
}

/**
 * One card, with any pull request that closes it nested inside. `area` is the
 * column it is drawn in, and the nested pull request travels in it too.
 */
function buildGroupCard({ item, children }, area) {
  // The nested pull request draws the review, so the issue above it must not
  // draw the same faces again (ADR 0028).
  //
  // The badge goes on whichever card is the pull request, which is the same
  // card the stack lights up: an issue is never in a stack, because a stack is
  // read from branch names and an issue has none (ADR 0020, ADR 0027).
  const card = buildWorkItemCard(item, {
    people: children.length > 0 ? "none" : "reviewers",
    stack: state.stackBadges[item.key] ?? null,
    area,
  });
  if (children.length === 0) return card;

  // An issue is never in a stack itself, but the card the reader is pointing at
  // in a column is this one, so it lights up with the pull request inside it.
  // Without this, hovering a stack lit a small box inside a card instead of the
  // card (ADR 0027).
  const lit = children.map((child) => state.stackRoots[child.key]).find(Boolean);
  if (lit && !card.hasAttribute("data-stack")) card.setAttribute("data-stack", lit);

  const nest = document.createElement("ul");
  nest.className = "issues nested";
  nest.replaceChildren(
    ...children.map((child) =>
      buildWorkItemCard(child, {
        withMenu: false,
        compact: true,
        people: "reviewers",
        stack: state.stackBadges[child.key] ?? null,
        area,
      }),
    ),
  );
  // Above the card's foot, so the issue's labels close the card and the pull
  // request reads as part of the work, not as something after it.
  card.insertBefore(nest, card.querySelector(":scope > .issue-foot"));
  return card;
}

/**
 * The days the last column is about, and the control that changes them.
 *
 * A standup asks "what did you finish yesterday", and on a Monday it asks
 * about last week, so the column takes a range rather than only today. Three
 * presets are the words people use out loud; the two date boxes are the
 * calendar for everything else, and a browser draws them itself (ADR 0034).
 */
function buildDoneRange() {
  const open = state.donePickerOpen;
  const toggle = document.createElement("button");
  toggle.type = "button";
  // Not the card's own `icon-button`: that one is positioned in the corner of
  // the card it belongs to, and this one sits in a row of headings.
  toggle.className = "done-range-toggle";
  toggle.setAttribute("aria-expanded", open ? "true" : "false");
  toggle.append(buildCalendarIcon());
  explain(toggle, "Choose which days this column is about");
  toggle.addEventListener("click", () => {
    state.donePickerOpen = !state.donePickerOpen;
    renderBoard();
  });

  // The panel sits under the whole heading rather than under the press, so it
  // takes the width of the column and nothing has to be positioned by hand.
  if (!open) return { toggle, panel: null };

  const panel = document.createElement("div");
  panel.className = "done-range-panel";

  const presets = document.createElement("div");
  presets.className = "chips";
  presets.setAttribute("role", "group");
  presets.setAttribute("aria-label", "Which days this column is about");
  for (const preset of RANGE_PRESETS) {
    presets.append(
      buildChip(preset.label, state.doneRange === preset.id, () => {
        chooseDoneRange(preset.id);
      }),
    );
  }
  panel.append(presets);

  // The browser draws the calendar, in the reader's own language and with
  // their own first day of the week. Nothing here has to.
  const dates = rangeDates(state.doneRange, new Date());
  const row = document.createElement("div");
  row.className = "field-row done-range-dates";
  const from = document.createElement("input");
  from.type = "date";
  from.className = "input";
  from.value = dates.from;
  from.setAttribute("aria-label", "First day");
  const to = document.createElement("input");
  to.type = "date";
  to.className = "input";
  to.value = dates.to;
  to.setAttribute("aria-label", "Last day");
  const apply = document.createElement("button");
  apply.type = "button";
  apply.className = "button button-outline";
  apply.textContent = "Show";
  apply.addEventListener("click", () => {
    chooseDoneRange(rangeFromDates(from.value, to.value));
  });
  row.append(from, to, apply);
  panel.append(row);

  return { toggle, panel };
}

/** The calendar on the press that opens the picker. */
function buildCalendarIcon() {
  return drawIcon(["M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z", "M3 10h18", "M8 3v4", "M16 3v4"]);
}

/**
 * Show a different set of days in the last column.
 *
 * The range decides what the board asks GitHub for, so it takes a read rather
 * than only a redraw. The read is quiet: the board already holds a good answer
 * for every other column, and replacing a good answer with placeholders would
 * make a change of days look like a reload (ADR 0029).
 */
function chooseDoneRange(range) {
  const chosen = readRange(range);
  if (chosen === state.doneRange) {
    state.donePickerOpen = false;
    renderBoard();
    return;
  }
  state.doneRange = chosen;
  state.donePickerOpen = false;
  rememberUrl();
  renderBoard();
  connectAll({ quiet: true }).catch(() => {});
}

/** One column: its name, how much is in it, and the cards. */
function buildColumn({ column, groups }, counted, emptyText = emptyColumnText(column.id)) {
  const section = document.createElement("section");
  section.className = "column";
  section.dataset.columnId = column.id;
  section.setAttribute("aria-label", column.label);

  const head = document.createElement("div");
  head.className = "column-head";

  // The last column says which days it is about, because the reader can move
  // it off today and a heading that still said "Done today" would be a lie
  // (ADR 0034).
  const isDone = column.id === "done";
  const name = document.createElement("h3");
  name.className = "column-name";
  name.textContent = isDone ? rangeLabel(state.doneRange, new Date()) : column.label;
  explain(name, isDone ? rangeHint(state.doneRange, new Date()) : column.hint);

  // The number the reader asked for, which is not always how many cards are
  // there: a part of the board can be set to leave out the work pushed down,
  // and then it has to say so (ADR 0026, ADR 0030).
  const count = document.createElement("span");
  count.className = "badge column-count";
  count.textContent = String(counted?.count ?? groups.length);
  const left = describeExcluded(counted?.excluded ?? 0);
  explain(count, left);
  head.append(name, count);
  const picker = isDone ? buildDoneRange() : null;
  if (picker) head.append(picker.toggle);

  const list = document.createElement("ul");
  list.className = "issues";
  list.replaceChildren(...groups.map((group) => buildGroupCard(group, column.id)));

  section.append(head);
  if (picker?.panel) section.append(picker.panel);

  if (groups.length === 0) {
    const empty = document.createElement("p");
    empty.className = "column-empty";
    empty.textContent = emptyText;
    section.append(empty);
    return section;
  }

  section.append(list);
  return section;
}

/**
 * Light up every card in one stack, and nothing else.
 *
 * A stack is scattered: its cards can sit in two columns, or in a column and
 * the review row, and the order alone does not say which belong together. The
 * pointer answers that, and so does the keyboard, because a card is reachable
 * by tab and a reader who never uses a mouse asks the same question (ADR 0027).
 *
 * @param root the key of the stack's bottom, or "" to light nothing
 */
function lightStack(root) {
  for (const card of document.querySelectorAll(".issue[data-stack]")) {
    card.classList.toggle("stack-lit", root !== "" && card.dataset.stack === root);
  }
}

/**
 * Light up the one card a line or a pill points at.
 *
 * A parent's card names its children, and a card names what blocks it and what
 * it is part of. Every one of those is somewhere else on the board, and finding
 * it meant reading the number off every card. Pointing at the reference now
 * lights the card it means (ADR 0035).
 *
 * @param key the item the reference names, or "" to light nothing
 */
function lightItem(key) {
  for (const card of document.querySelectorAll(".issue[data-key]")) {
    card.classList.toggle("item-lit", key !== "" && card.dataset.key === key);
  }
}

/** What each part of the board counts, as the reader set it (ADR 0030). */
function countingSettings() {
  const chosen = {};
  for (const area of colourableAreas()) chosen[area.id] = readCounting(state.board, area.id);
  return chosen;
}

/**
 * The number on the page and the name of the browser tab.
 *
 * The tab is the point: a board sitting behind three other tabs is a board
 * nobody looks at, and the number is what brings the reader back on purpose
 * rather than on a hunch (ADR 0030).
 */
function showTotal(counts) {
  document.title = tabTitle(counts.total);
  const badge = element("board-total");
  badge.textContent = counts.total > 0 ? `(${counts.total})` : "";
  badge.hidden = counts.total === 0;
  explain(badge, describeBreakdown(counts.parts));
}

/** The cards the reader marked with one priority, out of the ones on screen right now. */
function priorityKeys(items, priority) {
  const marked = new Set();
  for (const item of items) {
    if (item && readPriority(state.board, item.key) === priority) marked.add(item.key);
  }
  return marked;
}

/**
 * The reasons each card wants its author: changes requested, a red check, a
 * conflict.
 *
 * Read through `attentionFor`, which is what draws the pills, so the card that
 * climbs is always a card wearing the pill that says why. A second rule of its
 * own could disagree with the pill, and the reader would see a card at the top
 * with nothing on it to say why (ADR 0011).
 */
function attentionByKey(items) {
  const found = new Map();
  for (const item of items) {
    if (!item) continue;
    const reasons = attentionFor(item, readRelationship(state.links, item.key));
    if (reasons.length > 0) found.set(item.key, reasons);
  }
  return found;
}

/**
 * The pull requests the reader reviewed before, which the review row raises
 * (ADR 0042).
 */
function reviewedBeforeKeys(items) {
  return new Set(items.filter((item) => item?.reviewedByReader === true).map((item) => item.key));
}

/**
 * The cards that GitHub says are blocked by open work.
 *
 * Read through `isBlocked`, which is what draws the "Blocked" badge, so the
 * card that sinks is always a card wearing that badge.
 */
function blockedKeys(items) {
  const blocked = new Set();
  for (const item of items) {
    if (item && isBlocked(readRelationship(state.links, item.key))) blocked.add(item.key);
  }
  return blocked;
}

/**
 * The open work blocking each card, keyed by the card. The blocking pass reads
 * it to put a blocker before the card it blocks (ADR 0050).
 */
function blockersByKey(items) {
  const found = new Map();
  for (const item of items) {
    const ids = item ? openBlockers(readRelationship(state.links, item.key)).map((link) => link.id) : [];
    if (ids.length > 0) found.set(item.key, ids);
  }
  return found;
}

/** The fields of every issue the board knows, by node id: its own work first, then the linked ones. */
function issueFields() {
  const found = new Map([...state.linkedFields].map(([id, one]) => [id, one.fields]));
  for (const item of state.items) if (item.kind === "issue") found.set(item.key, item.fields ?? []);
  return found;
}

/**
 * The order by a field as the board applies it, or null in any other order:
 * the field, its values in the order they read, and whose fields a card reads
 * (ADR 0055).
 */
function fieldOrder() {
  if (state.sortId !== "field") return null;
  const byId = issueFields();
  const fields = sortableFields([...byId.values()]);
  const name = chosenField(fields, state.sortField);
  const field = fields.find((one) => one.name === name) ?? null;
  const values = orderValues(field, readFieldOrder(state.board, name));
  if (state.sortReversed) values.reverse();
  return { fields, field, name, values, fieldsOf: (item) => fieldsBehind(item, state.links, byId) };
}

/** The two controls beside the order, which only the order by a field has. */
function renderSortField(order) {
  const press = element("sort-field");
  const reverse = element("sort-reverse");
  press.hidden = order === null;
  reverse.hidden = order === null;
  if (order === null) {
    explain(element("sort"), describeSort(state.sortId));
    return;
  }
  // On the order only. The press opens a menu right under itself, and it keeps
  // the focus, so a tooltip of its own would lie over that menu.
  explain(element("sort"), describeFieldOrder(order.name, order.values));
  element("sort-field-name").textContent = order.name || "No fields";
  press.setAttribute("aria-label", order.name === "" ? "Sort by a field" : `Sorted by ${order.name}. Change it`);
  reverse.setAttribute("aria-pressed", state.sortReversed ? "true" : "false");
  explain(reverse, state.sortReversed ? "Reversed. Press to turn it back" : "Reverse the order");
}

/** Save what the order menu changed in the link, and draw both again. */
function afterSortChange() {
  rememberUrl();
  renderBoard();
  if (element("sort-menu").matches(":popover-open")) fillSortMenu();
}

/** One arrow that moves a value up or down the list, as the list reads now. */
function buildValueMove(order, value, step) {
  const press = document.createElement("button");
  press.type = "button";
  press.className = "button button-outline icon-only";
  press.dataset.step = String(step);
  const index = order.values.indexOf(value);
  press.disabled = index + step < 0 || index + step >= order.values.length;
  press.setAttribute("aria-label", `Move ${value} ${step < 0 ? "up" : "down"}`);
  press.append(drawIcon(step < 0 ? MOVE_PATHS.up : MOVE_PATHS.down));
  press.addEventListener("click", () => {
    const moved = moveValue(order.values, value, step);
    // The menu shows the order as it reads; the file holds it the right way round.
    if (state.sortReversed) moved.reverse();
    state.board = writeFieldOrder(state.board, order.name, moved, new Date().toISOString());
    scheduleSave();
    afterSortChange();
    // The keyboard stays on the value, so several presses move it several places.
    const row = [...element("sort-menu").querySelectorAll(".sort-value")].find((one) => one.dataset.value === value);
    const same = row?.querySelector(`[data-step="${step}"]`);
    (same && !same.disabled ? same : row?.querySelector(`[data-step="${-step}"]`))?.focus();
  });
  return press;
}

/** The order menu: every field there is, then the values of the one in force. */
function fillSortMenu() {
  const order = fieldOrder();
  if (order === null) return;
  const heading = (text) => {
    const line = document.createElement("p");
    line.className = "menu-heading";
    line.textContent = text;
    return line;
  };
  const note = (text) => {
    const line = document.createElement("p");
    line.className = "menu-note";
    line.textContent = text;
    return line;
  };

  if (order.fields.length === 0 && order.name === "") {
    element("sort-menu").replaceChildren(note("No issue on this board has a field set on GitHub."));
    return;
  }

  // A field in the link that no work carries now is still offered, as chosen.
  const names = order.fields.map((one) => one.name);
  if (!names.includes(order.name)) names.push(order.name);
  const fields = names.map((name) => {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "menu-item filter-option";
    row.setAttribute("role", "radio");
    row.setAttribute("aria-checked", name === order.name ? "true" : "false");
    row.dataset.field = name;
    const box = document.createElement("span");
    box.className = "filter-box";
    box.append(drawIcon(["m5 12 5 5 9-10"], "icon filter-tick"));
    const label = document.createElement("span");
    label.className = "menu-label";
    label.textContent = name;
    row.append(box, label);
    row.addEventListener("click", () => {
      state.sortField = name;
      afterSortChange();
      [...element("sort-menu").querySelectorAll("[data-field]")].find((one) => one.dataset.field === name)?.focus();
    });
    return row;
  });
  const choice = document.createElement("div");
  choice.setAttribute("role", "radiogroup");
  choice.setAttribute("aria-label", "Field");
  choice.append(...fields);

  const parts = [heading("Field"), choice, buildMenuSeparator()];
  if (order.field?.byHand ?? order.values.length > 0) {
    parts.push(
      heading(`Order of ${order.name}`),
      ...order.values.map((value) => {
        const row = document.createElement("div");
        row.className = "sort-value";
        row.dataset.value = value;
        const label = document.createElement("span");
        label.className = "menu-label";
        label.textContent = value;
        row.append(label, buildValueMove(order, value, -1), buildValueMove(order, value, 1));
        return row;
      }),
    );
  } else if (order.field) {
    parts.push(note(state.sortReversed ? "The highest value reads first." : "The lowest value reads first."));
  }

  const foot = document.createElement("div");
  foot.className = "filter-foot";
  const last = document.createElement("span");
  last.textContent = `Work with no ${order.name} goes last`;
  foot.append(last);
  if (readFieldOrder(state.board, order.name).length > 0) {
    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "filter-menu-clear";
    reset.textContent = "Reset";
    explain(reset, "Go back to the order the board starts with");
    reset.addEventListener("click", () => {
      state.board = writeFieldOrder(state.board, order.name, [], new Date().toISOString());
      scheduleSave();
      afterSortChange();
      element("sort-menu").querySelector('[aria-checked="true"]')?.focus();
    });
    foot.append(reset);
  }
  parts.push(foot);
  element("sort-menu").replaceChildren(...parts);
}

/**
 * Ask GitHub for the fields of the issues that pull requests here close and
 * that the board does not hold, then draw again if an answer changed anything.
 *
 * Only the order by a field needs them, so no other order spends the calls. The
 * board is already on screen by then: a slow answer must not hold it back
 * (ADR 0055).
 */
async function askLinkedFields() {
  if (state.sortId !== "field") return;
  const turn = readTurn;
  const now = Date.now();
  const onBoard = new Set(state.items.filter((item) => item.kind === "issue").map((item) => item.key));
  const asked = linkedIssuesToAsk([...state.items, ...state.reviews], state.links, onBoard, state.linkedFields, now);
  // Marked before the answers are in, so a second press does not ask twice.
  for (const { id } of asked) state.linkedFields.set(id, { fields: state.linkedFields.get(id)?.fields ?? [], askedAt: now });
  let changed = false;
  await Promise.all(
    asked.map(async ({ id, from, repository, number }) => {
      const reader = state.tokens.find((entry) => entry.id === state.linkReaders.get(from));
      if (!reader) return;
      const answer = await fetchIssue(reader.token, repository, number);
      // A failed call keeps what the board knew: that card reads last, or where it was.
      if (!answer.ok || !state.linkedFields.has(id)) return;
      const fields = readFieldValues(answer.data?.issue_field_values);
      if (JSON.stringify(fields) === JSON.stringify(state.linkedFields.get(id).fields)) return;
      state.linkedFields.set(id, { fields, askedAt: now });
      changed = true;
    }),
  );
  // A newer read draws the board itself, with these answers in it.
  if (changed && turn === readTurn && state.sortId === "field") renderBoard();
}

/**
 * Put the list on the screen in the chosen order.
 *
 * Called on load, when the order changes, and after a note is written, because
 * "ones you noted first" moves an item the moment the first character lands.
 */
function renderBoard() {
  const place = markPlace();
  const writing = noteBeingWritten();
  paintTheme();
  // Every card is about to be replaced, and a tooltip about an element that no
  // longer exists would sit there pointing at nothing.
  hideTip();
  const hasNote = (key) => readNote(state.board, key).trim() !== "";
  // While the reader looks for one piece of work, the chips step aside: the
  // question is "where is it", and a chip must not hide the answer (ADR 0038).
  const search = readSearch(state.findText, { matchCase: state.findMatchCase, wholeWord: state.findWholeWord });
  // An issue and the pull request that closes it pass together: when either
  // one passes, both are shown in one card (ADR 0054).
  const visible = search ? state.items : filterBoardItems(state.items, state);
  element("board-filters").classList.toggle("filters-set-aside", search !== null);
  element("assignee-group").classList.toggle("filters-set-aside", search !== null);
  element("review-draft-group").classList.toggle("filters-set-aside", search !== null);
  element("review-approval-group").classList.toggle("filters-set-aside", search !== null);
  const ordered = sortWorkItems(visible, state.sortId, hasNote);
  // The stack pass runs on the grouped board, not on the items: a pull request
  // travels inside the card of the issue it closes, so the card is what moves.
  // Only the smart order asks for it; every other order says what it does and
  // must keep doing exactly that (ADR 0016).
  const plain = groupByLinkedIssue(ordered, state.links);
  // The cards the reader pushed down go last, and take anything stacked on top
  // of them along: those cannot merge first, so leaving them up would show work
  // that reads as ready and is not (ADR 0016, ADR 0026). Like the stack pass,
  // only the smart order does this.
  // Then the cards that hold up other work climb, the ones that hold up most
  // first, counted through the chain, so a blocker always reads before the card
  // it blocks (ADR 0050).
  // Then the cards that want their author climb to the top of their column:
  // changes requested first, then a red check, then a conflict. A red check no
  // longer moves a card out of the column it belongs in (ADR 0011), so this is
  // what keeps it from being lost in the middle of one, and in "Needs
  // attention" it puts the reasons in the order they are worked through. Then the
  // blocked cards go below the rest of their column, because nobody can start
  // them. The reader's own marks run last, because their hand beats the rule:
  // the cards they marked "high priority" climb to the top, still in the smart
  // order among themselves (ADR 0044), and then a card they pushed down stays
  // down (ADR 0026).
  const plainItems = plain.map((group) => group.item);
  const smart =
    usesSmartOrder(state.sortId)
      ? sinkLowPriority(
          raiseHighPriority(
            sinkBlocked(
              raiseNeedsAttention(
                raiseBlockingWork(orderStacksForMerging(plain), blockersByKey(plainItems)),
                attentionByKey(plainItems),
              ),
              blockedKeys(plainItems),
            ),
            priorityKeys(plainItems, HIGH),
          ),
          priorityKeys(plainItems, LOW),
        )
      : plain;
  // Last, so no smart pass can break the groups apart again. The smart order
  // holds inside each value, on the board and in the row alike (ADR 0055).
  const byField = fieldOrder();
  const grouped = byField ? groupByField(smart, byField) : smart;

  // The row above the columns. It follows the chosen order, and with no choice
  // made it puts the longest-waiting first (ADR 0013).
  const reviewsNotOnBoard = withoutItems(state.reviews, state.items);
  const queued = sortWorkItems(
    search
      ? reviewsNotOnBoard
      : filterReviewApprovals(
          filterReviewDrafts(filterByPerson(reviewsNotOnBoard, state.assignees, "assignees"), state.reviewDrafts),
          state.reviewApprovals,
          state.readers,
        ),
    reviewSortId(state.sortId),
    hasNote,
  );
  // The row is ordered by the same rules as a column, in the same order: the
  // stacks first, then the cards the reader raised, then the cards the reader
  // pushed down (ADR 0016, ADR 0044, ADR 0026).
  // The row is flat and a column holds groups. Between the two, the row alone
  // raises the reviews the reader already started, so half-done work is
  // finished before new work is opened (ADR 0042).
  const smartRow =
    usesSmartOrder(state.sortId)
      ? sinkLowPriorityItems(
          raiseHighPriorityItems(
            raiseReviewedBeforeItems(orderItemsForMerging(queued), reviewedBeforeKeys(queued)),
            priorityKeys(queued, HIGH),
          ),
          priorityKeys(queued, LOW),
        )
      : queued;
  const waiting = byField ? groupItemsByField(smartRow, byField) : smartRow;
  renderSortField(byField);

  // The light names the stack the card's badge names, so it is worked out list
  // by list, exactly like the badges. Worked out over the whole screen, one
  // pull request that targeted a branch in the other list joined two stacks,
  // and a hover lit every stacked card on the page (ADR 0020, ADR 0027).
  // A pull request that closes two issues sits inside both cards, so it is
  // listed once here, or its stack would count it twice (ADR 0010).
  const onBoard = uniqueByKey(grouped.flatMap((group) => [group.item, ...group.children]));
  state.stackRoots = stackLights([waiting, onBoard]);
  // The badge on a card in a column counts the board, the way the badge in the
  // review row counts the review row: each one is the truth about the list the
  // reader is looking at (ADR 0020).
  state.stackBadges = stackPositions(onBoard);
  state.shownItems = uniqueByKey([...onBoard, ...waiting]);
  // The search hides cards and nothing else. The badges and the counts are
  // worked out over the whole board, so finding one card does not rename the
  // tab or renumber a stack (ADR 0038).
  // A part the reader hid in Settings is not drawn, and nothing in it is found.
  const reviewRowShown = readAreaShown(state.board, REVIEW_ROW_ID);
  const found = reviewRowShown ? searchItems(waiting, search) : [];
  // The row hides only when nothing waits at all. When the assignee filter or
  // the draft switch empties it, the row stays, so the chip that undoes the
  // filter stays too.
  // A search that finds nothing in the row hides the row, because the reader
  // asked to see one card and nothing else.
  showReviewRow(reviewRowShown && reviewsNotOnBoard.length > 0 && (search === null || found.length > 0));
  element("reviews-empty").hidden = waiting.length > 0;
  const stacked = stackPositions(waiting);
  element("reviews-list").style.removeProperty("min-height");
  element("reviews-list").replaceChildren(
    ...found.map((item) =>
      buildWorkItemCard(item, {
        withMenu: false,
        stack: stacked[item.key] ?? null,
        people: "assignees",
        area: REVIEW_ROW_ID,
      }),
    ),
  );

  const overrides = {};
  for (const { item } of grouped) overrides[item.key] = readColumn(state.board, item.key);
  const board = groupIntoColumns(grouped, state.links, overrides);

  // Every number on the page comes from one pass, so the badge on a column, the
  // number beside the title and the name of the browser tab can never disagree
  // (ADR 0030). The work pushed down is read through the same set the fade and
  // the sink use, never a second check of its own (ADR 0026).
  // `colourableAreas` is the one list of the board's parts, so Settings and the
  // counting can never drift apart on what the parts are. A hidden part adds
  // nothing to the tab: a number the reader cannot find on screen explains
  // nothing.
  const keysByArea = {
    [REVIEW_ROW_ID]: waiting.map((item) => item.key),
    ...Object.fromEntries(board.map(({ column, groups }) => [column.id, groups.map((group) => group.item.key)])),
  };
  const shownAreas = colourableAreas().filter((area) => readAreaShown(state.board, area.id));
  const counts = countBoard(
    shownAreas.map((area) => ({ ...area, keys: keysByArea[area.id] ?? [] })),
    priorityKeys([...waiting, ...board.flatMap(({ groups }) => groups.map((group) => group.item))], LOW),
    countingSettings(),
  );
  const countFor = Object.fromEntries(counts.parts.map((part) => [part.id, part]));

  const reviewCount = element("reviews-count");
  reviewCount.classList.remove("skeleton-ghost");
  reviewCount.textContent = String(countFor[REVIEW_ROW_ID]?.count ?? waiting.length);
  const leftOut = describeExcluded(countFor[REVIEW_ROW_ID]?.excluded ?? 0);
  explain(reviewCount, leftOut);

  // How many cards each shown column holds before a search, and how many of
  // them carry labels and fields, which the next wait for GitHub draws: a
  // column of pull requests has no row of fields (ADR 0004).
  state.drawnColumns = Object.fromEntries(
    board
      .filter(({ column }) => readAreaShown(state.board, column.id))
      .flatMap(({ column, groups }) => {
        const items = groups.map((group) => group.item);
        return [
          [`column:${column.id}`, items.length],
          [`labels:${column.id}`, items.filter((item) => item.labels.length > 0 || item.milestone || (item.projects ?? []).length > 0).length],
          [`fields:${column.id}`, items.filter((item) => (item.fields ?? []).length > 0).length],
        ];
      }),
  );
  const shownBoard = board
    .filter(({ column }) => readAreaShown(state.board, column.id))
    .map(({ column, groups }) => ({ column, groups: searchGroups(groups, search) }));
  // How many cards the search left, inside the find box (ADR 0038).
  element("find-count").textContent =
    search === null ? "" : describeMatches(found.length + shownBoard.reduce((sum, { groups }) => sum + groups.length, 0));
  fitColumns(shownBoard.length);
  element("board-columns").replaceChildren(
    ...shownBoard.map((one) => buildColumn(one, countFor[one.column.id], search ? "No match" : undefined)),
  );
  showTotal(counts);
  // The cards are on the page now, so every note can be measured (ADR 0014).
  fitNotes();
  resumeWriting(writing);
  paint(element("reviews"), REVIEW_ROW_ID);
  for (const column of document.querySelectorAll("#board-columns .column")) {
    paint(column, column.dataset.columnId);
  }

  const narrowed = activeFilterCount(state) > 0;

  // An empty list has two very different causes, and the way out of each one is
  // different too: widen the filters, or add a token (ADR 0007, ADR 0009).
  const hiddenByFilters = state.items.length > 0 && visible.length === 0;
  const missed = search !== null && found.length === 0 && shownBoard.every(({ groups }) => groups.length === 0);
  // With every column hidden, the board is blank on purpose, and it says so
  // rather than read as broken.
  const everyColumnHidden = shownBoard.length === 0;
  const owners = [...new Set(state.tokens.flatMap((entry) => entry.owners))];
  // When no token could read GitHub, the failure callouts above say why, and
  // an empty board must not add "nothing is assigned to you" (ADR 0007).
  const failures = failedReads(state.tokens, state.checks);
  const nothingRead = state.tokens.length > 0 && failures.length === state.tokens.length;
  element("board-empty").hidden = (visible.length > 0 && !missed && !everyColumnHidden) || (nothingRead && !missed);
  element("board-empty-reason").textContent = missed
    ? `Nothing on the board matches "${state.findText.trim()}".`
    : everyColumnHidden
      ? "Every column is hidden. Show one in Settings, under \"Look\"."
      : hiddenByFilters
        ? "Nothing here matches the filters you chose."
        : sayEmptyBoard({ tokenCount: state.tokens.length, owners });
  // "Add a token owned by the organisation" is the wrong advice to a reader
  // who already did, and whose token waits for approval (ADR 0041).
  element("board-empty-hint").hidden =
    hiddenByFilters || missed || everyColumnHidden || nothingRead || awaitingApprovalTokens().length > 0;
  const openSettings = element("empty-open-settings");
  // The callout above says what went wrong and offers the way out.
  openSettings.hidden = ((hiddenByFilters || missed) && !everyColumnHidden) || nothingRead;
  openSettings.textContent = everyColumnHidden ? "Show a column in Settings" : "Add a token in Settings";
  openSettings.dataset.section = everyColumnHidden ? "appearance" : "tokens";
  element("clear-filters").hidden = !narrowed || missed;
  element("clear-find").hidden = !missed;
  renderFailures(failures);
  renderApproval();
  returnToPlace(place);
}

/**
 * One callout for each token whose read failed: which token, GitHub's reason,
 * and the way to Settings. It sits above the board, not only on an empty one:
 * with two tokens, the board still shows the first token's work while the
 * second one has expired (ADR 0007).
 */
function renderFailures(failures) {
  const list = element("token-failures");
  list.hidden = failures.length === 0;
  list.replaceChildren(
    ...failures.map(({ entry, index, detail }) => {
      const callout = document.createElement("div");
      callout.className = "callout callout-failure";
      const title = document.createElement("p");
      title.className = "callout-title";
      title.textContent = `The token "${entry.name || suggestedTokenName(entry, index)}" could not read GitHub.`;
      const reason = document.createElement("p");
      // The cards of this token are still there, from its last good read.
      const kept = state.lastAnswers.get(entry.id)?.raw.length > 0;
      reason.textContent = kept ? `${detail} ${keptCardsNote()}` : detail;
      const actions = document.createElement("p");
      const fix = document.createElement("button");
      fix.type = "button";
      fix.className = "button button-primary";
      fix.textContent = "Fix the token in Settings";
      fix.addEventListener("click", () => showView("settings", "tokens"));
      actions.append(fix);
      callout.append(title, reason, actions);
      return callout;
    }),
  );
}

/** The saved tokens that may wait for an organisation's approval, in list order. */
function awaitingApprovalTokens() {
  return state.tokens.flatMap((entry, index) => {
    const found = state.awaitingApproval.get(entry.id);
    return found ? [{ entry, index, organisations: found.organisations }] : [];
  });
}

/**
 * One callout for each token that may wait for an organisation's approval.
 *
 * It sits above the board, and not only on an empty board: a reader with a
 * personal token that finds work would otherwise never learn that the
 * organisation's token finds nothing (ADR 0041).
 */
function renderApproval() {
  const list = element("token-approval");
  const waiting = awaitingApprovalTokens();
  list.hidden = waiting.length === 0;
  // A refresh redraws the board every minute. Rebuilt each time, the callout
  // would wipe a name the reader is typing, so it is rebuilt only on a change.
  const shown = JSON.stringify(
    waiting.map(({ entry, index, organisations }) => [entry.id, entry.name || index, entry.organisation, organisations]),
  );
  if (list.dataset.shown === shown) return;
  list.dataset.shown = shown;
  list.replaceChildren(...waiting.map(buildApprovalCallout));
}

function buildApprovalCallout({ entry, index, organisations }) {
  const callout = document.createElement("div");
  callout.className = "callout callout-approval";
  const said = sayAwaitingApproval({
    tokenName: entry.name || suggestedTokenName(entry, index),
    organisation: organisations.length === 1 ? organisations[0] : "",
  });

  const title = document.createElement("p");
  title.className = "callout-title";
  title.textContent = said.title;
  const detail = document.createElement("p");
  detail.textContent = said.detail;
  const next = document.createElement("p");
  next.textContent = said.next;

  const actions = document.createElement("p");
  actions.className = "approval-actions";
  for (const organisation of organisations) {
    const url = approvalPageUrl(organisation);
    const open = document.createElement("a");
    open.className = "button button-primary";
    open.href = url;
    open.target = "_blank";
    open.rel = "noopener noreferrer";
    open.textContent = organisations.length === 1 ? "Open the approval page" : `Open the approval page of ${organisation}`;
    const copy = document.createElement("button");
    copy.type = "button";
    copy.className = "button button-outline";
    const copyLabel = organisations.length === 1 ? "Copy the link" : `Copy the link for ${organisation}`;
    copy.textContent = copyLabel;
    copy.addEventListener("click", () => copyToClipboard(url, copy, copyLabel, () => setStatus(url, { passing: true })));
    actions.append(open, copy);
  }
  const status = document.createElement("a");
  status.className = "button button-outline";
  status.href = TOKEN_STATUS_URL;
  status.target = "_blank";
  status.rel = "noopener noreferrer";
  status.textContent = "See your tokens on GitHub";
  actions.append(status);

  // The reader knows which organisation the token is for, and GitHub does not
  // say. What they type is kept beside the token, so they type it once.
  const field = document.createElement("div");
  field.className = "field";
  const inputId = `approval-organisation-${entry.id}`;
  const label = document.createElement("label");
  label.className = "field-label";
  label.htmlFor = inputId;
  label.textContent = organisations.length === 0 ? "Organisation the token is for" : "Not this organisation? Type the right one";
  const row = document.createElement("div");
  row.className = "field-row";
  const input = document.createElement("input");
  input.id = inputId;
  input.className = "input";
  input.type = "text";
  input.autocomplete = "off";
  input.spellcheck = false;
  input.placeholder = "organisation-name";
  input.value = entry.organisation;
  const save = document.createElement("button");
  save.type = "button";
  save.className = "button button-outline";
  save.textContent = "Use this organisation";
  const help = document.createElement("p");
  help.className = "field-help";
  help.textContent = "The name in the organisation's address on GitHub: github.com/<name>.";
  const keep = () => {
    const typed = input.value.trim();
    if (typed !== "" && approvalPageUrl(typed) === "") {
      help.textContent = `"${typed}" is not a GitHub name. Use letters, digits and single hyphens.`;
      return;
    }
    state.tokens = updateToken(state.tokens, entry.id, { organisation: typed });
    saveTokens(storage, state.tokens);
    setStatus(organisationSavedStatus(typed), { passing: true });
    const found = state.awaitingApproval.get(entry.id);
    if (found) {
      const publicOrganisations = state.publicOrganisations.get(state.login ?? "") ?? [];
      state.awaitingApproval.set(entry.id, {
        organisations: approvalOrganisations({ saved: typed, publicOrganisations, login: state.login ?? "" }),
      });
    }
    renderApproval();
  };
  save.addEventListener("click", keep);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") keep();
  });
  row.append(input, save);
  field.append(label, row, help);

  callout.append(title, detail, next, actions, field);
  return callout;
}

/**
 * The appearance panel in Settings: the theme, and a colour and a shown switch
 * for each part of the board. Both are written to the reader's own repository, so a choice made
 * on one machine is there on the next (ADR 0024).
 */
/**
 * What each part of the board counts, in Settings.
 *
 * Two answers per part, both as pressed buttons rather than as checkboxes,
 * because every two-state control on this page is a button that says so through
 * `aria-pressed` (ADR 0004). A checkbox here would be the only one in the
 * project.
 */
function renderCounting() {
  const place = markPlace();
  element("counting-areas").replaceChildren(
    ...colourableAreas().map((area) => {
      const row = document.createElement("li");
      row.className = "colour-area counting-area";

      const name = document.createElement("p");
      name.className = "colour-area-name";
      name.textContent = area.label;

      const chips = document.createElement("div");
      chips.className = "chips";
      chips.setAttribute("role", "group");
      chips.setAttribute("aria-label", `What ${area.label} counts`);

      const chosen = readCounting(state.board, area.id);
      const set = (changes) => {
        state.board = writeCounting(state.board, area.id, { ...chosen, ...changes }, new Date().toISOString());
        scheduleSave();
        renderCounting();
        renderBoard();
      };

      chips.append(
        buildChip("In the tab name", chosen.counted, () => set({ counted: !chosen.counted })),
        buildChip('Count "not a priority"', chosen.withLowPriority, () =>
          set({ withLowPriority: !chosen.withLowPriority }),
        ),
      );

      row.append(name, chips);
      return row;
    }),
  );
  returnToPlace(place);
}

/**
 * One line the reader wrote, editable where it is shown.
 *
 * Both boxes save as they are typed, like a note box, and the row is never
 * rebuilt under the cursor: a list that redraws itself on every keystroke
 * throws the reader out of the box they are in (ADR 0031).
 */
function buildCopyActionRow(action, index, actions) {
  const row = document.createElement("li");
  row.className = "copy-action-row";
  row.dataset.copyAction = action.id;
  const icon = document.createElement("button");
  icon.className = "button button-outline icon-only copy-icon-button";
  wireCopyIconButton(icon, action.id, action.icon);

  const save = (changes) => {
    state.board = editCopyAction(state.board, action.id, changes, new Date().toISOString());
    scheduleSave();
  };

  const lines = document.createElement("div");
  lines.className = "copy-action-lines";

  const name = document.createElement("input");
  name.className = "input copy-action-name";
  name.type = "text";
  name.value = action.label;
  name.placeholder = EXAMPLE_ACTIONS[0].label;
  name.setAttribute("aria-label", "Name of this line");
  name.addEventListener("input", () => save({ label: name.value }));

  const template = document.createElement("input");
  template.className = "input";
  template.type = "text";
  template.spellcheck = false;
  template.value = action.template;
  template.placeholder = EXAMPLE_ACTIONS[0].template;
  template.setAttribute("aria-label", "What this line copies");
  template.addEventListener("input", () => save({ template: template.value }));

  lines.append(name, template, buildCopyAreaChips(action));

  const buttons = document.createElement("div");
  buttons.className = "copy-action-buttons";
  buttons.append(
    buildCopyMoveButton(action, -1, index === 0),
    buildCopyMoveButton(action, 1, index === actions.length - 1),
  );
  const drop = document.createElement("button");
  drop.type = "button";
  drop.className = "button button-danger";
  drop.textContent = "Remove";
  drop.addEventListener("click", () => {
    state.board = removeCopyAction(state.board, action.id, new Date().toISOString());
    scheduleSave();
    renderCopyActions();
    setStatus(copyLineRemovedStatus(name.value), { passing: true });
  });
  buttons.append(drop);

  row.append(icon, lines, buttons);
  return row;
}

/**
 * One arrow that moves a line up or down, which is the order the card menu
 * shows the lines in. The press keeps the keyboard on the line it moved, so a
 * line can travel several places with several presses (ADR 0031).
 */
function buildCopyMoveButton(action, step, atEdge) {
  const press = document.createElement("button");
  press.type = "button";
  press.className = `button button-outline icon-only ${step < 0 ? "copy-move-up" : "copy-move-down"}`;
  press.disabled = atEdge;
  press.setAttribute("aria-label", step < 0 ? "Move this line up" : "Move this line down");
  explain(press, step < 0 ? "Move up in the card menu" : "Move down in the card menu");
  press.append(drawIcon(step < 0 ? MOVE_PATHS.up : MOVE_PATHS.down));
  press.addEventListener("click", () => {
    const writes = moveCopyAction(readCopyActions(state.board), action.id, step);
    if (writes.length === 0) return;
    const now = new Date().toISOString();
    const current = new Map(readCopyActions(state.board).map((one) => [one.id, one]));
    for (const { id, position } of writes) {
      state.board = writeCopyAction(state.board, id, { ...current.get(id), position }, now);
    }
    scheduleSave();
    renderCopyActions();
    const row = [...element("copy-actions").children].find((one) => one.dataset.copyAction === action.id);
    const same = row?.querySelector(step < 0 ? ".copy-move-up" : ".copy-move-down");
    const other = row?.querySelector(step < 0 ? ".copy-move-down" : ".copy-move-up");
    (same && !same.disabled ? same : other)?.focus();
  });
  return press;
}

/**
 * Where one line is offered: "Everywhere", or the parts of the board the
 * reader picked. A press on a part adds it or takes it away, and taking the
 * last one away is everywhere again (ADR 0031).
 */
function buildCopyAreaChips(action) {
  const chips = document.createElement("div");
  chips.className = "chips copy-action-areas";
  chips.setAttribute("role", "group");
  chips.setAttribute("aria-label", "Where the card menu offers this line");

  const set = (areas) => {
    state.board = editCopyAction(state.board, action.id, { areas }, new Date().toISOString());
    scheduleSave();
    renderCopyActions();
  };

  const everywhere = buildChip("Everywhere", action.areas.length === 0, () => set([]));
  explain(everywhere, "Offer this line on every card. Pick a part of the board instead to offer it only there.");
  chips.append(everywhere);
  for (const area of colourableAreas()) {
    const picked = action.areas.includes(area.id);
    chips.append(
      buildChip(area.label, picked, () =>
        set(picked ? action.areas.filter((one) => one !== area.id) : [...action.areas, area.id]),
      ),
    );
  }
  return chips;
}

/**
 * The press that opens the icon picker for one line, showing the icon the line
 * has now. `actionId` is null for the new line, which has no id yet (ADR 0031).
 */
function wireCopyIconButton(press, actionId, stored) {
  press.type = "button";
  // The browser opens the picker, as it opens the card menu (ADR 0012).
  press.setAttribute("popovertarget", "icon-picker");
  press.setAttribute("aria-haspopup", "dialog");
  press.setAttribute("aria-expanded", "false");
  press.setAttribute("aria-label", "Icon in the card menu");
  press.replaceChildren(drawCopyIcon(stored));
  explain(press, "The icon this line shows in the card menu. Press to pick another.");
  press.addEventListener("click", () => {
    state.iconPickerFor = { actionId };
    state.iconPickerAnchor = press;
  });
}

/** The icon stored on the line the picker is pointed at. */
function pickerIcon() {
  const actionId = state.iconPickerFor?.actionId ?? null;
  if (actionId === null) return state.newCopyIcon;
  return readCopyActions(state.board).find((action) => action.id === actionId)?.icon ?? "";
}

/**
 * Fill the icon picker for whichever line opened it. One picker serves every
 * line, the way one menu serves every card (ADR 0012).
 */
function fillIconPicker() {
  const now = readCopyIcon(pickerIcon());
  element("icon-picker-choices").replaceChildren(
    ...COPY_ICONS.map((one) => {
      const choice = document.createElement("button");
      choice.type = "button";
      choice.className = "icon-choice";
      choice.setAttribute("aria-label", one.label);
      choice.setAttribute("aria-pressed", now.kind === "icon" && now.id === one.id ? "true" : "false");
      explain(choice, one.label);
      choice.append(drawIcon(one.paths));
      choice.addEventListener("click", () => chooseCopyIcon(one.id));
      return choice;
    }),
  );
  element("icon-picker-emoji").value = now.kind === "emoji" ? now.text : "";
}

/** Give the line the picker is pointed at a new icon, and close the picker. */
function chooseCopyIcon(icon) {
  const actionId = state.iconPickerFor?.actionId ?? null;
  element("icon-picker").hidePopover();
  if (actionId === null) {
    state.newCopyIcon = icon;
    element("new-copy-action-icon").replaceChildren(drawCopyIcon(icon));
    return;
  }
  const action = readCopyActions(state.board).find((one) => one.id === actionId);
  if (!action) return;
  state.board = editCopyAction(state.board, action.id, { icon }, new Date().toISOString());
  scheduleSave();
  renderCopyActions();
}

/** The lines the reader wrote, in Settings. */
function renderCopyActions() {
  const place = markPlace();
  const actions = readCopyActions(state.board);
  // The line a new board starts with is not one the reader wrote, so the
  // examples stay until they write their own (ADR 0031).
  element("copy-actions-empty").hidden = writtenByReader(actions).length > 0;
  element("copy-actions").replaceChildren(...actions.map(buildCopyActionRow));
  returnToPlace(place);
}

/**
 * The examples in the empty boxes, and the list of placeholders under them.
 *
 * Nobody starts with a sentence of their own, so the boxes have to say what one looks like, and
 * both the examples and the placeholders come from `copyActions.js` so the page
 * cannot offer something the board does not fill (ADR 0031).
 */
function renderCopyActionHelp() {
  element("new-copy-action-name").placeholder = EXAMPLE_ACTIONS[0].label;
  element("new-copy-action-template").placeholder = EXAMPLE_ACTIONS[0].template;

  element("copy-action-examples").replaceChildren(
    ...EXAMPLE_ACTIONS.map((one) => {
      const row = document.createElement("li");
      row.className = "example-row";
      const name = document.createElement("span");
      name.className = "example-name";
      name.textContent = one.label;
      const line = document.createElement("code");
      line.className = "example-line";
      line.textContent = one.template;
      row.append(name, line);
      return row;
    }),
  );

  element("copy-placeholders").replaceChildren(
    ...PLACEHOLDERS.map((one) => {
      const row = document.createElement("li");
      row.className = "placeholder-row";
      const token = document.createElement("code");
      token.className = "placeholder-token";
      token.textContent = one.token;
      const says = document.createElement("span");
      says.textContent = one.describe;
      row.append(token, says);
      return row;
    }),
  );
}

function renderAppearance() {
  const place = markPlace();
  renderCounting();
  renderCardParts();
  renderCopyActions();
  const theme = readTheme(state.board);
  element("theme-choices").replaceChildren(
    ...THEMES.map((one) =>
      buildChip(one.label, theme === one.id, () => chooseTheme(one.id)),
    ),
  );

  element("colour-areas").replaceChildren(
    ...colourableAreas().map((area) => {
      const row = document.createElement("li");
      row.className = "colour-area";

      const name = document.createElement("p");
      name.className = "colour-area-name";
      name.textContent = area.label;

      const swatches = document.createElement("div");
      swatches.className = "swatches";
      swatches.setAttribute("role", "group");
      swatches.setAttribute("aria-label", `Colour for ${area.label}`);
      const chosen = readColumnColour(state.board, area.id);

      for (const colour of COLUMN_COLOURS) {
        const swatch = document.createElement("button");
        swatch.type = "button";
        swatch.className = colour.id === DEFAULT_COLOUR ? "swatch swatch-none" : "swatch";
        swatch.setAttribute("aria-pressed", chosen === colour.id ? "true" : "false");
        swatch.setAttribute("aria-label", colour.label);
        explain(swatch, colour.label);
        if (colour.tint !== "") swatch.style.setProperty("--tint", colour.tint);
        swatch.addEventListener("click", () => {
          state.board = writeColumnColour(state.board, area.id, colour.id, new Date().toISOString());
          scheduleSave();
          renderAppearance();
          renderBoard();
        });
        swatches.append(swatch);
      }

      // Whether the part is on the board at all. A button that says so through
      // `aria-pressed`, like every two-state control here (ADR 0004), drawn as
      // a switch because it reads as on and off.
      const shown = readAreaShown(state.board, area.id);
      row.classList.toggle("colour-area-hidden", !shown);
      const visibility = document.createElement("button");
      visibility.type = "button";
      visibility.className = "switch";
      visibility.setAttribute("aria-pressed", shown ? "true" : "false");
      visibility.setAttribute("aria-label", `Show ${area.label} on the board`);
      explain(visibility, shown ? "Shown on the board. Press to hide it." : "Hidden from the board. Press to show it.");
      const thumb = document.createElement("span");
      thumb.className = "switch-thumb";
      visibility.append(thumb);
      visibility.addEventListener("click", () => {
        state.board = writeAreaShown(state.board, area.id, !shown, new Date().toISOString());
        scheduleSave();
        renderAppearance();
        renderBoard();
      });

      const controls = document.createElement("div");
      controls.className = "colour-area-controls";
      controls.append(swatches, visibility);

      row.append(name, controls);
      return row;
    }),
  );
  returnToPlace(place);
}

/**
 * One switch per part of a card, under "How the board looks" (ADR 0047).
 *
 * The same switch as a part of the board, because it answers the same kind of
 * question: is this on screen or not. Every card is drawn again at once.
 */
function renderCardParts() {
  const place = markPlace();
  element("card-parts").replaceChildren(
    ...CARD_PARTS.map((part) => {
      const shown = readCardPartShown(state.board, part.id);
      const row = document.createElement("li");
      row.className = "colour-area card-part";
      row.classList.toggle("colour-area-hidden", !shown);

      const words = document.createElement("div");
      const name = document.createElement("p");
      name.className = "colour-area-name";
      name.textContent = part.label;
      const says = document.createElement("p");
      says.className = "card-part-says";
      says.textContent = `Shows ${part.says}.`;
      words.append(name, says);

      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "switch";
      toggle.setAttribute("aria-pressed", shown ? "true" : "false");
      toggle.setAttribute("aria-label", `Show ${part.label.toLowerCase()} on each card`);
      explain(toggle, shown ? "Shown on every card. Press to hide it." : "Hidden from every card. Press to show it.");
      const thumb = document.createElement("span");
      thumb.className = "switch-thumb";
      toggle.append(thumb);
      toggle.addEventListener("click", () => {
        state.board = writeCardPartShown(state.board, part.id, !shown, new Date().toISOString());
        scheduleSave();
        renderCardParts();
        renderBoard();
      });

      row.append(words, toggle);
      return row;
    }),
  );
  returnToPlace(place);
}

function renderTokenList() {
  const place = markPlace();
  renderAppearance();
  // The checks a reader unfolded stay unfolded: this list is drawn again as
  // each token answers, and on every read.
  const open = new Set([...document.querySelectorAll("details.token-checks[open]")].map((one) => one.dataset.token));
  element("tokens").replaceChildren(...state.tokens.map((entry, index) => buildTokenRow(entry, index)));
  for (const fold of element("tokens").querySelectorAll("details.token-checks")) {
    if (open.has(fold.dataset.token)) fold.open = true;
  }
  returnToPlace(place);
}

/**
 * Say which start-up step the page is on, and fill the bar that far.
 *
 * The browser paints `index.html` before it runs a line of this file, so the
 * reader is already looking at the start-up screen by the time anything here
 * runs. These calls only move it forward (ADR 0036).
 */
function showBootStep(id) {
  const line = element("boot-step");
  const bar = element("boot-bar");
  const fill = element("boot-bar-fill");
  if (!line || !bar || !fill) return;
  const percent = bootStepProgress(id);
  line.textContent = bootStepWords(id);
  fill.style.width = `${percent}%`;
  bar.setAttribute("aria-valuenow", String(percent));
}

/** How long the start-up bar takes to slide, as `.boot-bar-fill` says in `style.css`. */
const BOOT_FILL_MS = 450;

/**
 * The review row's height, which the next wait keeps free: one title on two
 * lines makes every card in the row taller, and a count cannot know that
 * (ADR 0004). A board still behind the start-up screen measures 0, so the last
 * good number stays until it can be read.
 */
function measuredReviewsHeight() {
  if (element("reviews").hidden) return 0;
  return element("reviews-list").offsetHeight || (readLastCounts(storage).reviewsHeight ?? 0);
}

/**
 * Take the start-up screen away, because the screen it was waiting for is ready.
 *
 * One place does this, and it is `showView`: the start-up screen is up until
 * the board knows which screen the reader is on, and every way of knowing that
 * ends in a `showView` call. A second place that hid it would hide it early,
 * and a path that forgot to would leave the reader looking at a bar for good.
 *
 * The bar slides to full first, and the screen goes when the slide ends. The
 * later steps run in one go, so without this the reader sees the bar at its
 * first mark and then no bar at all. `style.css` keeps the next screen hidden
 * until then. The timer is there because a bar that is already full has no
 * slide to end.
 */
function finishBoot() {
  const boot = element("boot");
  const fill = element("boot-bar-fill");
  if (!boot || boot.hidden || boot.dataset.finishing) return;
  boot.dataset.finishing = "true";
  const hideBoot = () => {
    if (boot.hidden) return;
    boot.hidden = true;
    fitNotes();
    // The first read ended behind this screen, where the review row measured
    // nothing, so it is measured now that the board is on the page.
    if (!state.loading && state.lastReadAt) {
      saveLastCounts(storage, { ...readLastCounts(storage), reviewsHeight: measuredReviewsHeight() });
    }
  };
  if (!fill) return hideBoot();
  fill.addEventListener("transitionend", hideBoot, { once: true });
  setTimeout(hideBoot, BOOT_FILL_MS + 100);
  fill.style.width = "100%";
  element("boot-bar").setAttribute("aria-valuenow", "100");
}

/**
 * Show one screen.
 *
 * Which screen is open lives in the address bar (root ADR 0006), so a reload
 * comes back to the same place. Settings needs a token to manage, so before the
 * first connection the welcome screen is the only screen there is. For
 * Settings, one section of it opens too (ADR 0048).
 *
 * @param section the section to open in Settings; left out, Settings opens on
 *   the section the reader was last on, or the one a sub-screen was opened from
 * @param options `prove: false` opens the tokens section without trying every
 *   permission again, for a read that only draws the open screen once more
 */
function showView(view, section, { prove = true } = {}) {
  // The board has decided something, so the start-up screen has nothing left
  // to say.
  finishBoot();
  if (view === "cleanup" && state.tokens.length > 0) askAboutNotes().catch(() => {});
  const cameFrom = parentSection(state.view);
  if (view === "settings") state.section = readSection(section ?? cameFrom ?? state.section);
  const connected = state.tokens.length > 0;
  state.view = connected ? view : DEFAULT_VIEW;
  if (state.view === "settings") showSettingsSection(state.section, { prove });

  // The way back depends on where you are. Adding a token was opened from
  // Settings, so "back" from there means Settings (ADR 0018). The cleanup is
  // opened from Settings too, so it goes back there (ADR 0043), to the section
  // each was opened from (ADR 0048). The board has no way back, only the way
  // into Settings (ADR 0008).
  const back = { settings: "board", "add-token": "settings", cleanup: "settings" }[state.view] ?? null;
  const backLabel = back === "board" ? "Back to the board" : "Back to settings";

  // A token shown in full stays shown only while the reader is looking at it.
  if (state.view !== "settings" && state.revealed.size > 0) {
    state.revealed.clear();
    renderTokenList();
  }
  element("view-toggle").hidden = !connected || back !== null;
  element("view-back").hidden = !connected || back === null;
  element("view-back-label").textContent = backLabel;
  element("theme-switch").hidden = !connected;
  state.viewBackGoesTo = back ?? "board";
  element("setup").hidden = connected;
  element("board").hidden = !connected || state.view !== "board";
  element("find-control").hidden = !connected || state.view !== "board";
  element("sort-control").hidden = !connected || state.view !== "board";
  element("refresh-control").hidden = !connected || state.view !== "board";
  element("settings-view").hidden = state.view !== "settings";
  element("add-token-view").hidden = state.view !== "add-token";
  element("cleanup-view").hidden = state.view !== "cleanup";
  if (state.view === "board") fitNotes();
  rememberUrl();
}

/**
 * Draw one section of Settings, and only that one (ADR 0048).
 *
 * The two dear things run only for the section that shows their answer: the
 * permission checks cost one call per permission per token (ADR 0005), and the
 * cloud storage panel asks its repository again (root ADR 0016). A reader who
 * comes to change a colour spends no call at all.
 */
function showSettingsSection(section, { prove = true } = {}) {
  state.section = readSection(section);
  for (const pane of document.querySelectorAll(".settings-pane")) {
    pane.hidden = pane.dataset.section !== state.section;
  }
  for (const link of document.querySelectorAll("#settings-index a")) {
    if (link.dataset.section === state.section) {
      link.setAttribute("aria-current", "page");
    }
    else link.removeAttribute("aria-current");
  }
  if (state.section === "tokens" && prove) checkEveryToken().catch(() => {});
  if (state.section === "storage") cloudPanel?.refresh();
}

/** Move to another section, from the index or from a search result. */
function openSettingsSection(section, { focus = true } = {}) {
  clearSettingsSearch();
  showSettingsSection(section);
  rememberUrl();
  if (focus) document.querySelector(`.settings-pane[data-section="${state.section}"] .card-title`)?.focus();
}

/**
 * The index of sections: real links, so one can be copied or opened in a new
 * tab, and a plain press stays on the page (ADR 0048).
 */
function buildSettingsIndex() {
  element("settings-index").replaceChildren(
    ...SETTINGS_SECTIONS.map((one) => {
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.className = "settings-index-link";
      link.dataset.section = one.id;
      link.href = `${location.pathname}${buildSearch({ view: "settings", section: one.id })}`;
      link.textContent = one.label;
      explain(link, one.says);
      link.addEventListener("click", (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
        event.preventDefault();
        openSettingsSection(one.id);
      });
      item.append(link);
      return item;
    }),
  );
}

/**
 * The search in Settings. It reads the written list in `settingsSections.js`,
 * so it finds a setting in a section that is not drawn (ADR 0048). While it
 * holds text, the answers stand where the section was.
 */
function renderSettingsSearch() {
  const typed = element("settings-find").value;
  const results = matchSettings(typed);
  const searching = typed.trim() !== "";
  element("settings-results").hidden = !searching;
  for (const pane of document.querySelectorAll(".settings-pane")) {
    pane.hidden = searching || pane.dataset.section !== state.section;
  }
  element("settings-find-status").textContent = !searching
    ? ""
    : results.length === 0
      ? `No setting matches "${typed.trim()}".`
      : results.length === 1
        ? "1 setting matches."
        : `${results.length} settings match.`;
  element("settings-results").replaceChildren(
    ...results.map(({ entry, section }) => {
      const item = document.createElement("li");
      const go = document.createElement("button");
      go.type = "button";
      go.className = "settings-result";
      const name = document.createElement("span");
      name.className = "settings-result-name";
      name.textContent = entry.label;
      const where = document.createElement("span");
      where.className = "settings-result-where";
      where.textContent = section.label;
      go.append(name, where);
      go.addEventListener("click", () => jumpToSetting(entry));
      item.append(go);
      return item;
    }),
  );
}

function clearSettingsSearch() {
  const box = element("settings-find");
  if (box.value === "") return;
  box.value = "";
  renderSettingsSearch();
}

/** Open the section a setting lives in, scroll to its row, and light it briefly. */
function jumpToSetting(entry) {
  openSettingsSection(entry.section, { focus: false });
  const row = document.querySelector(`[data-setting="${entry.id}"]`);
  if (!row) return;
  // A `behavior` given here wins over the reader's own setting, so ask for it.
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  row.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
  row.classList.remove("setting-lit");
  // A reflow between the two, so the light runs again on a second jump.
  void row.offsetWidth;
  row.classList.add("setting-lit");
  row.addEventListener("animationend", () => row.classList.remove("setting-lit"), { once: true });
  const first = row.matches("button, a, input") ? row : row.querySelector("button, a, input, select, textarea");
  first?.focus({ preventScroll: true });
}

/* -------------------------------------------------------------------------- */
/* The suggested cleanup                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Ask every token whether the items the notes are filed under are still open.
 *
 * Only when the reader opens the cleanup or presses "Check again", never on a
 * refresh (ADR 0043). Every token is asked at the same time, and the answers
 * are merged in token-list order, as the board's own read does (ADR 0040).
 */
async function askAboutNotes() {
  if (state.cleanupAsking) return;
  const candidates = cleanupCandidates(state.board);
  state.cleanupAsking = true;
  state.cleanupFailures = [];
  renderCleanup();
  try {
    const answers =
      candidates.length === 0
        ? []
        : await Promise.all(state.tokens.map((entry) => fetchItemStates(entry.token, candidates)));
    state.cleanupFailures = answers.flatMap((answer, index) =>
      answer.ok ? [] : [`${state.tokens[index].name || `Token ${index + 1}`}: ${describeFailure(answer)}`],
    );
    state.cleanupStates = readItemStates(answers.map((answer) => (answer.ok ? answer.data : [])));
  } finally {
    state.cleanupAsking = false;
    renderCleanup();
  }
}

/** One note the cleanup suggests: where it is, what it says, and the two answers. */
function buildCleanupRow(suggestion) {
  const row = document.createElement("li");
  row.className = "cleanup-row";

  const lines = document.createElement("div");
  lines.className = "cleanup-lines";

  const where = document.createElement("p");
  where.className = "cleanup-where";
  const kind = document.createElement("span");
  kind.className = suggestion.kind === "pull-request" ? "badge badge-pull" : "badge badge-issue";
  kind.textContent = suggestion.kind === "pull-request" ? "PR" : "Issue";
  const status = document.createElement("span");
  status.className = suggestion.state === "merged" ? "badge badge-success" : "badge badge-outline";
  status.textContent = suggestion.state === "merged" ? "Merged" : "Closed";
  const place = document.createElement("span");
  place.textContent = `${suggestion.repository} #${suggestion.number}`;
  where.append(kind, status, place);
  if (suggestion.closedAt !== "") {
    const when = document.createElement("span");
    when.textContent = `· ${new Date(suggestion.closedAt).toLocaleDateString()}`;
    where.append(when);
  }

  const title = document.createElement("a");
  title.className = "cleanup-title";
  title.href = suggestion.url;
  title.target = "_blank";
  title.rel = "noopener";
  title.textContent = suggestion.title;

  // Three lines are enough to recognise a note; the whole of it is one hover away.
  const note = document.createElement("p");
  note.className = "cleanup-note";
  note.textContent = suggestion.note;
  explain(note, suggestion.note);

  lines.append(where, title, note);

  const buttons = document.createElement("div");
  buttons.className = "cleanup-buttons";
  const keep = document.createElement("button");
  keep.type = "button";
  keep.className = "button button-outline";
  keep.textContent = "Keep";
  explain(keep, "Keep this note, and stop suggesting it on every device.");
  keep.addEventListener("click", () => {
    state.board = writeNoteSuggested(state.board, suggestion.key, false, new Date().toISOString());
    scheduleSave();
    renderCleanup();
    setStatus(noteKeptStatus(), { passing: true });
  });
  const drop = document.createElement("button");
  drop.type = "button";
  drop.className = "button button-danger";
  drop.textContent = "Delete";
  drop.addEventListener("click", () => {
    state.board = deleteNotes(state.board, [suggestion.key], new Date().toISOString());
    scheduleSave();
    renderCleanup();
    renderBoard();
    setStatus(notesDeletedStatus(1), { passing: true });
  });
  buttons.append(keep, drop);

  row.append(lines, buttons);
  return row;
}

/** A placeholder in the shape of a cleanup row: three lines and two buttons (ADR 0004). */
function buildSkeletonCleanupRow() {
  const row = document.createElement("li");
  row.className = "cleanup-row skeleton-card";
  const lines = document.createElement("div");
  lines.className = "cleanup-lines";
  lines.append(buildSkeletonBar("12rem"), buildSkeletonBar("70%", "skeleton-title"), buildSkeletonBar("90%"));
  const buttons = document.createElement("div");
  buttons.className = "cleanup-buttons";
  buttons.append(buildSkeletonBar("3.5rem", "skeleton-button"), buildSkeletonBar("4rem", "skeleton-button"));
  row.append(lines, buttons);
  return row;
}

/** The cleanup screen, from what GitHub last said and the board as it is now. */
function renderCleanup() {
  const list = element("cleanup-list");
  const deleteAll = element("cleanup-delete-all");
  const unreadable = element("cleanup-unreadable");
  element("cleanup-again").disabled = state.cleanupAsking;

  // Nothing appears out of nothing. While GitHub answers, the screen draws one
  // placeholder per note it asked about, which is the most that can come back
  // (ADR 0004).
  if (state.cleanupAsking || state.cleanupStates === null) {
    const asked = cleanupCandidates(state.board).length;
    element("cleanup-status").textContent =
      asked === 0 ? "" : "Asking GitHub which of your notes are on finished work...";
    list.replaceChildren(...times(asked === 0 ? 0 : skeletonCount(asked), buildSkeletonCleanupRow));
    deleteAll.hidden = true;
    unreadable.hidden = true;
    return;
  }

  const suggestions = cleanupSuggestions(state.board, state.cleanupStates);
  // An item no token can read may be deleted, or may sit behind a token this
  // browser does not hold. The board cannot tell which, so it says so and
  // offers nothing (ADR 0043).
  const said = describeCleanup({
    found: suggestions.length,
    unreadable: unreadableCount(cleanupCandidates(state.board), state.cleanupStates),
    failures: state.cleanupFailures,
    tokenCount: state.tokens.length,
  });
  element("cleanup-status").textContent = said.status;
  list.replaceChildren(...suggestions.map(buildCleanupRow));

  deleteAll.hidden = suggestions.length < 2;
  deleteAll.textContent = `Delete all ${suggestions.length}`;
  unreadable.hidden = said.unreadable === "";
  unreadable.textContent = said.unreadable;
}

/** Ask before "Delete all", because one press empties many notes (ADR 0043). */
function confirmDeleteAll() {
  if (state.cleanupStates === null) return;
  const count = cleanupSuggestions(state.board, state.cleanupStates).length;
  if (count === 0) return;
  element("cleanup-confirm-text").textContent =
    `This deletes ${count} notes on closed and merged work, on every device. ` +
    "Your data repository keeps the old versions in its history, but the board will not show them again.";
  element("cleanup-confirm").showModal();
}

/** Delete every note the cleanup suggests right now. */
function deleteAllSuggested() {
  if (state.cleanupStates === null) return;
  const keys = cleanupSuggestions(state.board, state.cleanupStates).map((one) => one.key);
  if (keys.length === 0) return;
  state.board = deleteNotes(state.board, keys, new Date().toISOString());
  scheduleSave();
  renderCleanup();
  renderBoard();
  setStatus(notesDeletedStatus(keys.length), { passing: true });
}

/** Keep the address bar showing the open screen and the chosen order. */
function rememberUrl() {
  const search = buildSearch(state);
  history.replaceState(null, "", `${location.pathname}${search}${location.hash}`);
}

/* -------------------------------------------------------------------------- */
/* Connecting                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * A one-off message in Settings, or on the add-token screen.
 *
 * The connection checks used to be one list at the bottom of Settings, shared
 * by every token and by messages like this one. They now live folded inside
 * the token they belong to (ADR 0018), so this is only for the answer to
 * something the reader just pressed.
 */
function showNotice(where, text) {
  const line = element(where);
  if (line) line.textContent = text;
}

/**
 * Ask one token what it can reach.
 *
 * Every call says which permission it needed, so a failure names the permission
 * to add rather than repeating GitHub's own wording (ADR 0005).
 *
 * The first four calls go together, because none of them needs another's
 * answer. The relationships need all of them, and the checks need the
 * relationships, so those two wait (ADR 0040). A token that fails the first
 * call has spent three more calls for nothing, which is the price of not
 * waiting on it. A token that found no work of any kind then makes one more
 * call, the approval question (ADR 0041), before the relationships.
 *
 * @param {object} entry the token to ask.
 * @param {(step: string) => void} [onStep] called with a `READ_STEPS` name
 *   after each call ends, for the read bar (ADR 0039).
 * @returns {{entry: object, login: string, raw: array, finishedRaw: array,
 *   rows: array, lost: string[]}} the entry with what it learned, who it signed
 *   in as, the raw items it returned, what to show about it, and the parts that
 *   failed for a passing reason (ADR 0056).
 */
async function inspectToken(entry, onStep = () => {}) {
  const rows = [];
  const [identity, work, reviewCheck, checksCheck, projectsCheck] = CONNECTION_CHECKS;
  let updated = { ...entry, owners: [], itemCount: 0 };
  let links = {};
  let projects = {};
  // The parts of this read that failed for a reason that passes on its own,
  // which `keepLastAnswers` fills in from the read before (ADR 0056).
  const lost = [];
  const lose = (failure, parts) => {
    if (isPassingFailure(failure)) lost.push(...parts);
  };

  // What landed in the days the last column is about. A second question,
  // because the first one asks only for open work and a merged pull request is
  // closed (ADR 0017). A token that cannot answer it costs the board nothing
  // but an empty last column. The range is the reader's, and defaults to today
  // (ADR 0034).
  const { from: since, to: until } = rangeBounds(state.doneRange, new Date());
  const nothing = { raw: [], finishedRaw: [], days: { since, until }, reviews: [], approval: null, lost };
  const stepWhenDone = (step, request) =>
    request.then((answer) => {
      onStep(step);
      return answer;
    });
  const [viewer, answer, closed, waiting] = await Promise.all([
    stepWhenDone("identity", fetchViewer(entry.token)),
    stepWhenDone("open-work", fetchAssignedIssues(entry.token)),
    stepWhenDone("finished-work", fetchFinishedWork(entry.token, since)),
    stepWhenDone("reviews", fetchReviewRequests(entry.token)),
  ]);

  if (!viewer.ok) {
    rows.push({ id: identity.id, label: identity.label, ok: false, detail: describeFailure({ ...viewer, need: identity.need }) });
    lose(viewer, READ_PARTS);
    return { ...nothing, entry: updated, login: "", rows, links, projects };
  }
  const login = viewer.data?.login ?? "";
  rows.push({ id: identity.id, label: identity.label, ok: true, detail: `Signed in as ${login}.` });

  if (!answer.ok) {
    rows.push({ id: work.id, label: work.label, ok: false, detail: describeFailure({ ...answer, need: work.need }) });
    lose(answer, READ_PARTS.filter((part) => part !== "identity"));
    return { ...nothing, entry: updated, login, rows, links, projects };
  }
  const raw = Array.isArray(answer.data) ? answer.data : [];
  const items = normalizeWorkItems(raw);
  const counted = countByKind(items);

  // Where this token found work, which is the suggestion for its name and the
  // one thing about its reach the board can state honestly (ADR 0007).
  const owners = ownersOf(items.map((item) => item.repository));
  updated = { ...updated, owners, itemCount: items.length };

  const finished = closed.ok ? finishedBetween(normalizeWorkItems(closed.data), since, until) : [];
  // Back to the raw rows, so the one merge in `connectAll` still de-duplicates
  // everything two tokens both see. The token's own name and count stay on its
  // open work: what it finished is not a measure of what it reaches (ADR 0007).
  const finishedKeys = new Set(finished.map((one) => one.key));
  const finishedRaw = (Array.isArray(closed.data) ? closed.data : []).filter((one) =>
    finishedKeys.has(one?.node_id),
  );

  // Waiting on you is not assigned to you, so it takes its own question. A
  // token that cannot answer it is not broken: the board simply shows nothing
  // from it (ADR 0013).
  const reviews = waiting.ok ? normalizeWorkItems(waiting.data?.items) : [];
  lose(closed, ["finished"]);
  lose(waiting, ["reviews"]);

  // A token waiting for an organisation's approval finds nothing, exactly like
  // a token with nothing to do. Only a token that found nothing pays for the
  // question (ADR 0041).
  const approval = shouldAskAboutApproval({
    openCount: items.length,
    finishedCount: finished.length,
    reviewCount: reviews.length,
  })
    ? await askAboutApproval(entry, login)
    : null;
  onStep("approval");

  // The relationships of this token's own items, with this token: a node id
  // from one owner is not readable by another owner's token (ADR 0010). The
  // projects of the same items go at the same time, in a query of their own,
  // because their permission is optional and a refusal must cost the
  // projects alone (ADR 0051).
  const keys = [...items, ...finished, ...reviews].map((item) => item.key);
  const [linked, projected] = await Promise.all([
    stepWhenDone("relationships", fetchRelationships(entry.token, keys, login)),
    stepWhenDone("projects", fetchProjects(entry.token, keys)),
  ]);
  lose(linked, ["links"]);
  lose(projected, ["projects"]);
  links = linked.ok ? normalizeRelationships(linked.data) : {};
  const projectAnswer = projected.ok ? readProjectsAnswer(projected.data) : null;
  projects = projectAnswer ? normalizeProjects(projectAnswer.nodes) : {};
  const checked = await readChecks(entry.token, links);
  onStep("checks");
  links = applyCheckSummaries(links, state.checksBySha);
  rows.push({
    id: work.id,
    label: work.label,
    ok: true,
    detail:
      approval !== null
        ? "This token reaches no private repository and found no work. An organisation owner may still need to approve it."
        : items.length === 0
          ? "This token reached no repository with work assigned to you."
          : `${counted.issues} issues and ${counted.pullRequests} pull requests, in ${owners.join(", ")}.`,
  });

  // What the reader has to see about the other two calls this read made. Both
  // are answered by the call itself, never by what the token was granted the
  // day it was made (ADR 0005).
  rows.push({
    id: reviewCheck.id,
    label: reviewCheck.label,
    ok: waiting.ok,
    detail: waiting.ok
      ? `${reviews.length} waiting for your review.`
      : describeFailure({ ...waiting, need: reviewCheck.need }),
  });
  rows.push({
    id: checksCheck.id,
    label: checksCheck.label,
    // Nothing to ask about is not a pass: this token may have reached no pull
    // request with a commit on it at all.
    ok: checked.asked === 0 ? null : checked.failed < checked.asked,
    detail:
      checked.asked === 0
        ? "No pull request to read the checks of, so nothing was asked."
        : checked.failed === 0
          ? `Read the checks on ${checked.asked} ${checked.asked === 1 ? "commit" : "commits"}.`
          : checked.detail,
  });

  rows.push(projectsRow(projectsCheck, projected, projectAnswer, projects));

  return { ...nothing, entry: updated, login, raw, finishedRaw, rows, links, projects, reviews, approval };
}

/**
 * The row that says whether a token read the projects (ADR 0051).
 *
 * The permission is optional, so a token without it is `skipped`: it is not a
 * failure, it does not fold the token open as trouble, and the row says what
 * granting it would add. Only a call that never got an answer is a failure.
 */
function projectsRow(check, answer, read, byId) {
  const base = { id: check.id, label: check.label };
  if (!answer.ok) return { ...base, ok: false, detail: describeFailure({ ...answer, need: check.need }) };
  if (!read.granted) {
    return {
      ...base,
      ok: false,
      skipped: true,
      detail:
        "Optional, and not granted. Give this token the organisation permission Projects: read to see the projects on each card.",
    };
  }
  const named = new Set(Object.values(byId).flatMap((list) => list.map((one) => one.title)));
  return {
    ...base,
    ok: true,
    detail:
      named.size === 0
        ? "None of this token's work is in a project it can read."
        : `Your work is in ${named.size} ${named.size === 1 ? "project" : "projects"}: ${[...named].join(", ")}.`,
  };
}

/**
 * Whether a token that found nothing may wait for an organisation's approval.
 *
 * One call proves it can be so: a pending token reaches no private repository.
 * A second call, once a visit, reads the person's public organisations, unless
 * the reader already typed the organisation for this token (ADR 0041).
 *
 * @returns {{organisations: string[]} | null} null when the token reaches a
 *   private repository, or when the call failed and so proves nothing.
 */
async function askAboutApproval(entry, login) {
  const privateRepository = await fetchPrivateRepository(entry.token);
  if (!readsOnlyPublicData(privateRepository)) return null;
  let publicOrganisations = [];
  if (approvalPageUrl(entry.organisation) === "" && login !== "") {
    if (!state.publicOrganisations.has(login)) {
      const answer = await fetchPublicOrganisations(entry.token, login);
      const names = answer.ok && Array.isArray(answer.data) ? answer.data.map((one) => one?.login) : [];
      state.publicOrganisations.set(login, names);
    }
    publicOrganisations = state.publicOrganisations.get(login);
  }
  return { organisations: approvalOrganisations({ saved: entry.organisation, publicOrganisations, login }) };
}

/**
 * Prove every permission on one token, one call each, and say what failed.
 *
 * Settings runs this, not the board. The ordinary read fills the same rows for
 * free, but it can only report on what it happened to need: a token whose work
 * carries no pull request never tries the checks, so that row would sit
 * unanswered for ever. A permission nobody tries is a permission the reader
 * finds out about the day it matters (ADR 0005).
 *
 * It costs one call per permission, and it runs when a person opens Settings or
 * presses the button there, never on a refresh.
 */
async function checkToken(entry) {
  const [identity, work, reviews, checks, projectsCheck] = CONNECTION_CHECKS;
  const said = (check, answer, detail) => ({
    id: check.id,
    label: check.label,
    ok: answer.ok,
    detail: answer.ok ? detail : describeMissingPermission(answer, permissionFor(check.permission)),
  });

  const who = await fetchViewer(entry.token);
  const rows = [said(identity, who, `Signed in as ${who.data?.login ?? "you"}.`)];

  const [assigned, waiting, repository] = await Promise.all([
    fetchAssignedIssues(entry.token),
    fetchReviewRequests(entry.token),
    fetchFirstRepository(entry.token),
  ]);

  const mine = assigned.ok ? normalizeWorkItems(assigned.data) : [];
  const counted = countByKind(mine);
  rows.push(
    said(
      work,
      assigned,
      mine.length === 0
        ? "This token reached no repository with work assigned to you."
        : `${counted.issues} issues and ${counted.pullRequests} pull requests, in ${ownersOf(mine.map((item) => item.repository)).join(", ")}.`,
    ),
  );
  rows.push(said(reviews, waiting, `${waiting.data?.items?.length ?? 0} waiting for your review.`));

  // The checks need somewhere to be read. Any repository this token reaches
  // answers that, so the row is proved even for a token with no work on it.
  const first = Array.isArray(repository.data) ? repository.data[0]?.full_name : null;
  if (!repository.ok) rows.push(said(checks, repository, ""));
  else if (!first) {
    rows.push({
      id: checks.id,
      label: checks.label,
      ok: false,
      detail: "This token reaches no repository at all, so nothing can be read with it. Check its repository list.",
    });
  } else {
    const runs = await fetchWorkflowRuns(entry.token, first);
    rows.push(said(checks, runs, `Read the workflow runs in ${first}.`));
  }

  // The projects are read through the work, so a token with no work has
  // nothing to ask about. One batch is enough to prove the permission.
  if (mine.length === 0) {
    rows.push({
      id: projectsCheck.id,
      label: projectsCheck.label,
      ok: null,
      detail: "No work to read the projects of, so nothing was asked.",
    });
  } else {
    const projected = await fetchProjects(
      entry.token,
      mine.slice(0, 100).map((item) => item.key),
    );
    const read = projected.ok ? readProjectsAnswer(projected.data) : null;
    rows.push(projectsRow(projectsCheck, projected, read, read ? normalizeProjects(read.nodes) : {}));
  }
  return rows;
}

/**
 * Run those checks for every saved token, and draw the answers as they arrive.
 */
async function checkEveryToken() {
  const button = element("recheck-tokens");
  if (button) button.disabled = true;
  state.checking = true;
  // Every row says "Asking" first, so a reader watching the screen sees the
  // answers land rather than a list that sits still and then jumps.
  for (const entry of state.tokens) {
    state.checks[entry.id] = CONNECTION_CHECKS.map((check) => ({ id: check.id, label: check.label, ok: null, detail: "" }));
  }
  renderTokenList();
  try {
    await Promise.all(
      state.tokens.map(async (entry) => {
        // Awaited first: a read that lands meanwhile replaces `state.checks`,
        // and the answer must go into the new one.
        const rows = await checkToken(entry);
        state.checks[entry.id] = rows;
        renderTokenList();
      }),
    );
  } finally {
    state.checking = false;
    if (button) button.disabled = false;
    renderTokenList();
  }
}

/**
 * Ask GitHub how the checks are going, for every commit this answer names.
 *
 * One call for each commit the board has no final answer for, and none at all
 * for the ones it has: the commit id changes the moment anybody pushes (ADR
 * 0037). A red answer is not final, because a re-run turns it green on the same
 * commit. So the first read costs about one call per pull request, and every
 * refresh after it costs one call per pull request still building or red.
 *
 * The calls go together rather than one after another: they are independent,
 * and a board of twenty pull requests would otherwise take twenty round trips
 * before it drew. A token that cannot answer costs the board nothing but a
 * missing dot, the way a missing review request does (ADR 0013).
 */
async function readChecks(token, links) {
  const wanted = new Map();
  let failed = 0;
  let detail = "";
  for (const one of Object.values(links)) {
    for (const link of [one.self, ...(Array.isArray(one.closedBy) ? one.closedBy : [])]) {
      if (!link?.headSha || link.repository === "") continue;
      if (!needsAsking(state.checksBySha.get(link.headSha))) continue;
      wanted.set(link.headSha, link.repository);
    }
  }

  await Promise.all(
    [...wanted].map(async ([sha, repository]) => {
      const answer = await fetchWorkflowRuns(token, repository, sha);
      if (!answer.ok) {
        failed += 1;
        // The first refusal, in the reader's words. They are all the same
        // refusal when a permission is the cause, which is the usual cause.
        if (detail === "") detail = describeFailure({ ...answer, need: PERMISSIONS.actionsRead });
        return;
      }
      // How many times this commit has been asked about, carried on the answer:
      // a commit nothing runs on is left alone after a few tries, and that
      // count is the only way to know when to stop (`needsAsking`).
      const asks = (state.checksBySha.get(sha)?.asks ?? 0) + 1;
      state.checksBySha.set(sha, { ...readWorkflowRuns(answer.data?.workflow_runs), asks });
    }),
  );

  return { asked: wanted.size, failed, detail };
}

// Which read is the newest. A removed token, a new range or a sign-out starts
// over while a read is still out, and that older read must write nothing.
let readTurn = 0;

/**
 * Ask every saved token, merge what they return, and show the board.
 *
 * A **quiet** read is the one the auto refresh makes. It draws no placeholders
 * and skips the "Reading GitHub..." status line: the board already holds a
 * good answer, and it is replaced in place by another good answer. The
 * placeholder rule is about a list with nothing in it yet, which is not this
 * case (ADR 0004, ADR 0025). The read bar shows on every read (ADR 0039).
 */
async function connectAll({ quiet = false } = {}) {
  if (state.tokens.length === 0) return;
  const turn = ++readTurn;
  state.loading = true;
  state.reading = { done: state.tokens.map(() => []), tokenCount: state.tokens.length };
  // The two things a quiet read does show: the turning button and the read
  // bar. Everything below runs inside a `try`, so a read that fails halfway
  // still gives the button back and takes the bar away.
  renderRefreshBusy();
  try {
    if (!quiet) {
      // The read bar says it too, so a confirmation or a failed save keeps the line.
      if (statusPassing === null && statusOwner !== "save") setStatus("Reading GitHub...", { owner: "read" });
      showView(state.view, undefined, { prove: false });
      renderLoading();
    }
    startReadBar();

    const checks = {};
    const awaitingApproval = new Map();
    const everything = [];
    const waiting = [];
    let links = {};
    let projects = {};
    const linkReaders = new Map();
    const asked = state.tokens;
    const tokenCount = asked.length;
    // The steps each token has finished, in list order, for the bar and the
    // tooltip. The tokens read at the same time, so each one fills its own.
    const done = asked.map(() => []);
    const showStep = () => {
      if (turn !== readTurn) return;
      state.reading = { done, tokenCount };
      showReadProgress(readProgress(stepsDone(done), tokenCount));
      renderRefreshTip();
    };
    // Every token at once: none needs another's answer, and one after another
    // made a reader with three tokens wait three times as long (ADR 0040).
    const results = await Promise.all(
      state.tokens.map(async (entry, index) => {
        const result = await inspectToken(entry, (step) => {
          done[index].push(step);
          showStep();
        });
        // A token that stopped early skips the steps it never took, so the bar
        // does not stall on steps that will never end.
        done[index] = [...READ_STEPS];
        showStep();
        return result;
      }),
    );
    if (turn !== readTurn) return;
    // Merged in the order of the list, never in the order the answers came, so
    // the same two tokens always resolve a shared item the same way.
    const readers = [];
    const lastAnswers = new Map();
    for (const [index, entry] of asked.entries()) {
      // A part that failed for a passing reason keeps the last answer, so a
      // lost connection does not empty a good board (ADR 0056).
      const result = keepLastAnswers(results[index], state.lastAnswers.get(entry.id), entry);
      lastAnswers.set(entry.id, result);
      if (result.login) readers.push(result.login);
      // The first token in the list that answered names the reader, as it did
      // when the tokens read one after another.
      state.login = state.login ?? (result.login || null);
      // Only what the read learned. The rest of the entry is as old as the
      // start of the read, and the reader may have renamed the token since.
      const { owners, itemCount } = result.entry;
      state.tokens = updateToken(state.tokens, entry.id, { owners, itemCount });
      everything.push(...result.raw, ...result.finishedRaw);
      checks[entry.id] = result.rows;
      if (result.approval) awaitingApproval.set(entry.id, result.approval);
      waiting.push(...(result.reviews ?? []));
      links = { ...links, ...(result.links ?? {}) };
      for (const id of Object.keys(result.links ?? {})) linkReaders.set(id, entry.id);
      projects = { ...projects, ...(result.projects ?? {}) };
    }
    state.lastAnswers = lastAnswers;
    state.readers = readers;
    state.checks = keepProvedRows(state.checks, checks);
    state.awaitingApproval = awaitingApproval;
    state.links = links;
    state.linkReaders = linkReaders;
    // Through the same step as the board's own items: a review card needs the
    // branch names to know it is one of a stack (ADR 0020).
    state.reviews = applyProjects(applyPullRequestState(uniqueByKey(waiting), links), projects);

    saveTokens(storage, state.tokens);
    // Merging here, not per token, is what removes an item two tokens both see.
    state.items = applyProjects(applyPullRequestState(normalizeWorkItems(everything), links), projects);

    state.loading = false;
    state.lastAskedAt = Date.now();
    // Whether any token read its work. A read that reached nobody says nothing
    // about when the board last heard from GitHub, or about its shape.
    const heard = failedReads(state.tokens, checks).length < state.tokens.length;
    if (heard) {
      state.lastReadAt = Date.now();
    }
    element("board-columns").removeAttribute("aria-busy");
    showNotice("settings-notice", "");
    renderTokenList();
    renderFilters();
    renderBoard();
    // Never on a quiet read: opening a view asks GitHub about every permission
    // or every note (ADR 0043, ADR 0048).
    if (!quiet) showView(state.view, undefined, { prove: false });
    askLinkedFields().catch(() => {});
    if (heard) saveLastCounts(storage, {
      reviews: withoutItems(state.reviews, state.items).length,
      items: state.items.length,
      repositories: availableRepositories(state.items).length,
      labels: availableLabels(state.items).length,
      milestones: availableMilestones(state.items).length,
      projects: availableProjects(state.items).length,
      fields: availableFieldFilters(state.items).length,
      tokens: state.tokens.length,
      // The shape of the board, so the next wait draws the same shape (ADR 0004).
      ...state.drawnColumns,
      reviewsHeight: measuredReviewsHeight(),
      withLabels: state.items.filter(
        (item) => item.labels.length > 0 || item.milestone || (item.projects ?? []).length > 0,
      ).length,
      withFields: state.items.filter((item) => (item.fields ?? []).length > 0).length,
      menus: filterMenus(state.items, state).map((menu) => menu.label),
      assignees: availableAssignees(withoutItems(state.reviews, state.items)).map((person) => person.name),
    });
    // Only its own "Reading GitHub...". A line that says a save does not get
    // through is still true, and a line about what the reader just did leaves
    // on its own.
    clearStatus("read");
    // Here rather than only at start-up: a token connected after a sign-out has
    // to start the schedule again, and there was none to start before.
    applyAutoRefresh();
  } finally {
    if (turn === readTurn) endReading();
  }
}

/** Give the refresh button back and take the read bar away. */
function endReading() {
  state.loading = false;
  state.reading = null;
  renderRefreshBusy();
  finishReadBar();
}

/* -------------------------------------------------------------------------- */
/* The read bar                                                               */
/* -------------------------------------------------------------------------- */

/** How long the read bar takes to slide and to fade, as `.read-bar` says in `style.css`. */
const READ_BAR_FILL_MS = 450;
const READ_BAR_FADE_MS = 300;
let readBarTimer = 0;

/**
 * Put the read bar on the top edge of the window, nearly empty.
 *
 * Every read shows it, the quiet ones included: the schedule, the refresh
 * button and a tab that comes back into view. The refresh button sits at the
 * top of a page that scrolls away, so on its own it says nothing to a reader
 * halfway down the board (ADR 0039).
 */
function startReadBar() {
  const bar = element("read-bar");
  const fill = element("read-bar-fill");
  if (!bar || !fill) return;
  clearTimeout(readBarTimer);
  delete bar.dataset.done;
  // Straight back to the start, with no slide: a bar that slides backwards
  // reads as work undone.
  fill.style.transition = "none";
  fill.style.width = "0";
  void fill.offsetWidth;
  fill.style.transition = "";
  bar.hidden = false;
  showReadProgress(readProgress(0, state.tokens.length));
}

/** Slide the read bar to `percent`. */
function showReadProgress(percent) {
  const bar = element("read-bar");
  const fill = element("read-bar-fill");
  if (!bar || !fill || bar.hidden) return;
  fill.style.width = `${percent}%`;
  bar.setAttribute("aria-valuenow", String(percent));
}

/**
 * Fill the read bar, then fade it out and hide it.
 *
 * It runs once the board is drawn, or once a read failed: either way the read
 * is over, and a bar left on the screen would say it is not.
 */
function finishReadBar() {
  const bar = element("read-bar");
  if (!bar || bar.hidden) return;
  showReadProgress(100);
  clearTimeout(readBarTimer);
  readBarTimer = setTimeout(() => {
    bar.dataset.done = "true";
    readBarTimer = setTimeout(() => {
      bar.hidden = true;
      delete bar.dataset.done;
    }, READ_BAR_FADE_MS);
  }, READ_BAR_FILL_MS);
}

/* -------------------------------------------------------------------------- */
/* Asking again                                                               */
/* -------------------------------------------------------------------------- */

/**
 * Say on the refresh button whether the board is reading GitHub.
 *
 * Every read turns the icon and holds the button down, whoever started it: the
 * reader's press, the schedule, or a tab that came back into view. A scheduled
 * read draws no placeholders and writes no status line (ADR 0025), so this
 * button and the read bar (ADR 0039) are what the board says while it asks. The same state
 * refuses a press, so a second read never runs beside the one already going
 * (ADR 0029).
 *
 * One function writes this. A press and a schedule that each set the button
 * themselves drift apart, and the one that loses leaves it down for good.
 */
function renderRefreshBusy() {
  const button = element("refresh-now");
  if (!button) return;
  const busy = state.loading || state.refreshResting;
  button.disabled = busy;
  if (busy) button.setAttribute("aria-busy", "true");
  else button.removeAttribute("aria-busy");
  renderRefreshTip();
}

/**
 * Say in the refresh button's tooltip what the board is doing.
 *
 * While a read runs, the words name the step it waits on and, with several
 * tokens, which tokens are still on it (ADR 0040). Otherwise they say how long
 * ago the board last read (ADR 0029). An open tooltip takes the new words at once, so a reader who
 * rests the pointer on the button watches the read move (ADR 0039).
 */
function renderRefreshTip() {
  const button = element("refresh-now");
  if (!button) return;
  let words = describeLastRefresh(state.lastReadAt, Date.now());
  if (state.loading && state.reading) {
    const { done, tokenCount } = state.reading;
    const now = readingNow(done);
    const waiting = now.waiting.map((index) => {
      const entry = state.tokens[index];
      return { index, name: entry ? entry.name || suggestedTokenName(entry, index) : "" };
    });
    words = describeReading({ step: now.step, waiting, tokenCount });
  }
  explain(button, words);
  if (tipFor === button) showTip(button);
  // The same answer in words beside the button, short: the tooltip holds the
  // detail of a read under way (ADR 0029, ADR 0039).
  element("last-read").textContent = state.loading ? "Reading GitHub" : describeLastRefresh(state.lastReadAt, Date.now());
}

/**
 * Whether a refresh right now would interrupt the reader or race a save.
 *
 * A refresh rebuilds every card. A note box being typed into would lose what is
 * in it, and an open menu would vanish under the pointer. A save is worse: it
 * re-reads the board file, merges and writes, so a read landing in the middle
 * of it would replace the document that save is working from (ADR 0002).
 */
function boardIsBusy() {
  if (state.loading || store?.busy) return true;
  if (element("card-menu")?.matches(":popover-open")) return true;
  if (element("sort-menu")?.matches(":popover-open")) return true;
  const focused = document.activeElement;
  return focused instanceof HTMLTextAreaElement || focused instanceof HTMLInputElement;
}

/** Ask GitHub again, but only when the schedule says so and nothing is in the way. */
function tickRefresh() {
  const due = refreshDue({
    choice: state.refreshId,
    lastAt: state.lastAskedAt,
    now: Date.now(),
    hidden: document.visibilityState === "hidden",
    busy: boardIsBusy(),
  });
  if (due) connectAll({ quiet: true }).catch(() => {});
}

/**
 * Start or stop the schedule the reader chose.
 *
 * One timer, always the same length, asking a question that is cheap to answer.
 * Turning the schedule off stops it, so a board set to "Off" runs no timer at
 * all.
 */
function applyAutoRefresh() {
  clearInterval(state.refreshTimer);
  state.refreshTimer = null;
  // "Off", not "the default": those were the same string once, and they are
  // not the same idea (ADR 0025).
  if (state.refreshId === OFF) return;
  // Nothing to ask with, and nothing to ask about.
  if (state.tokens.length === 0) return;
  state.refreshTimer = setInterval(tickRefresh, REFRESH_TICK_MS);
}

/* -------------------------------------------------------------------------- */
/* Saving                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Hand the document to the store. It writes the local mirror at once and the
 * cloud copy a second after the last change, re-reading first so another
 * device's work is merged rather than overwritten (root ADR 0016, ADR 0002).
 */
function scheduleSave() {
  store.write(state.board);
}

/* -------------------------------------------------------------------------- */
/* Start-up                                                                   */
/* -------------------------------------------------------------------------- */

function signOut() {
  // A read still out must not bring back what this takes away.
  readTurn += 1;
  forgetAllTokens(storage);
  // Back to what a fresh browser gets. Nothing starts, because `applyAutoRefresh`
  // runs no timer without a token.
  state.refreshId = DEFAULT_REFRESH;
  state.lastReadAt = null;
  state.lastAskedAt = null;
  state.lastAnswers = new Map();
  applyAutoRefresh();
  element("refresh").value = state.refreshId;
  state.tokens = [];
  state.revealed.clear();
  state.items = [];
  state.reviews = [];
  state.links = {};
  state.linkReaders = new Map();
  state.linkedFields = new Map();
  state.login = null;
  state.readers = [];
  element("token").value = "";
  document.title = tabTitle(0);
  endReading();
  clearStatus("read");
  paintTheme();
  showView(DEFAULT_VIEW);
}

/** `notice` is the line on the screen the box is on: two screens have one. */
function connectPastedToken(field, notice, name = "") {
  showNotice(notice, "");
  const pasted = field.value.trim();
  if (pasted === "") {
    return showNotice(notice, "The token box is empty.");
  }
  // The same box takes a token or a whole backup. Text that was meant to be a
  // backup is never tried as a token: GitHub's answer about a bad credential
  // would hide the real problem, which is a blob that was cut short.
  if (looksLikeBackup(pasted)) return restoreBackup(field, notice, pasted);

  field.value = "";
  const grown = addToken(state.tokens, { id: newId(), token: pasted, name });
  if (grown.length === state.tokens.length) {
    return showNotice(notice, "The board is already using that token.");
  }
  state.tokens = grown;
  saveTokens(storage, state.tokens);
  if (state.view === "add-token") showView("settings");
  connectAll();
}

/** Enter in a box does what the button beside it does. */
function onEnter(box, run) {
  box.addEventListener("keydown", (event) => {
    // Enter also ends a word in a Japanese or Chinese keyboard.
    if (event.key === "Enter" && !event.isComposing) run();
  });
}

/** Put back every token from a pasted backup, skipping the ones already here. */
function restoreBackup(field, notice, pasted) {
  const backup = readTokenBackup(pasted);
  if (!backup.ok) {
    return showNotice(notice, backup.message);
  }

  let grown = state.tokens;
  let added = 0;
  for (const one of backup.tokens) {
    const next = addToken(grown, { id: newId(), token: one.token, name: one.name });
    if (next.length > grown.length) added += 1;
    grown = next;
  }
  field.value = "";

  if (added === 0) {
    const detail = `The board is already using ${backup.tokens.length === 1 ? "that token" : "every token in it"}.`;
    return showNotice(notice, detail);
  }
  state.tokens = grown;
  saveTokens(storage, state.tokens);
  if (state.view === "add-token") showView("settings");
  connectAll();
}

function start() {
  showBootStep("saved");
  renderDeployLine(element("deploy-line"), readStamp(document), "en", say, escapeHtml, PROJECT_PATH);
  fillTokenGuides();

  const asked = readStateFromSearch(location.search);
  state.sortId = asked.sortId;
  state.sortField = asked.sortField;
  state.sortReversed = asked.sortReversed;
  state.view = asked.view;
  state.section = asked.section;
  state.kind = asked.kind;
  state.owners = asked.owners;
  state.repositories = asked.repositories;
  state.labels = asked.labels;
  state.milestones = asked.milestones;
  state.projects = asked.projects;
  state.fields = asked.fields;
  state.blocking = asked.blocking;
  state.assignees = asked.assignees;
  state.reviewers = asked.reviewers;
  state.reviewDrafts = asked.reviewDrafts;
  state.reviewApprovals = asked.reviewApprovals;
  state.doneRange = asked.doneRange;
  renderFilters();
  const sortField = element("sort");
  sortField.replaceChildren(
    ...SORT_OPTIONS.map((option) => {
      const choice = document.createElement("option");
      choice.value = option.id;
      choice.textContent = option.label;
      return choice;
    }),
  );
  sortField.value = state.sortId;
  // The name is short, so resting on the field says what the order does.
  explain(sortField, describeSort(state.sortId));
  sortField.addEventListener("change", () => {
    state.sortId = sortField.value;
    rememberUrl();
    renderBoard();
    askLinkedFields().catch(() => {});
  });
  // Until the board is drawn, the controls show what the link asked for.
  const sortPress = element("sort-field");
  sortPress.append(buildChevronDown());
  sortPress.hidden = state.sortId !== "field";
  element("sort-reverse").hidden = state.sortId !== "field";
  element("sort-reverse").setAttribute("aria-pressed", state.sortReversed ? "true" : "false");
  element("sort-field-name").textContent = state.sortField || "Field";
  element("sort-reverse").addEventListener("click", () => {
    state.sortReversed = !state.sortReversed;
    afterSortChange();
  });
  const sortMenu = element("sort-menu");
  sortMenu.addEventListener("beforetoggle", (event) => {
    if (event.newState === "open") fillSortMenu();
  });
  sortMenu.addEventListener("toggle", (event) => {
    const open = event.newState === "open";
    sortPress.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) placeMenu(sortMenu, sortPress, { fromLeft: true });
  });

  // Every key redraws the board at once, so the other cards go the moment the
  // number is typed. Nothing is saved and nothing asks GitHub (ADR 0038).
  const findField = element("find");
  const clearFind = () => {
    findField.value = "";
    state.findText = "";
    renderBoard();
  };
  findField.addEventListener("input", () => {
    state.findText = findField.value;
    renderBoard();
  });
  findField.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && findField.value !== "") {
      event.preventDefault();
      clearFind();
    }
  });
  // Each press flips one choice and redraws at once, and keeps the focus in
  // the box so the reader can keep typing.
  const findOptions = [
    ["find-match-case", "findMatchCase", "Match case"],
    ["find-whole-word", "findWholeWord", "Match whole word, and the whole number"],
  ];
  for (const [id, key, words] of findOptions) {
    const press = element(id);
    explain(press, words);
    press.addEventListener("mousedown", (event) => event.preventDefault());
    press.addEventListener("click", () => {
      state[key] = !state[key];
      press.setAttribute("aria-pressed", state[key] ? "true" : "false");
      renderBoard();
    });
  }
  // The "×" inside the box empties it and keeps the focus there, so the reader
  // can type the next search at once.
  const findClear = element("find-clear");
  explain(findClear, "Clear the search");
  findClear.addEventListener("mousedown", (event) => event.preventDefault());
  findClear.addEventListener("click", () => {
    clearFind();
    findField.focus();
  });
  element("clear-find").addEventListener("click", () => {
    clearFind();
    findField.focus();
  });
  // "/" reaches the box from anywhere on the board, the way it does on GitHub,
  // unless the reader is already typing somewhere.
  document.addEventListener("keydown", (event) => {
    if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
    if (state.view !== "board" || element("find-control").hidden) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    event.preventDefault();
    findField.focus();
    findField.select();
  });

  // The schedule is not in the address bar, unlike the order. A link is shared,
  // and how often somebody else's browser asks GitHub is not the sharer's to
  // choose (ADR 0025).
  const refreshField = element("refresh");
  refreshField.replaceChildren(
    ...REFRESH_CHOICES.map((choice) => {
      const option = document.createElement("option");
      option.value = choice.id;
      option.textContent = choice.label;
      return option;
    }),
  );
  state.refreshId = readAutoRefresh(storage);
  refreshField.value = state.refreshId;
  refreshField.addEventListener("change", () => {
    state.refreshId = refreshField.value;
    saveAutoRefresh(storage, state.refreshId);
    applyAutoRefresh();
  });

  // A tab that was hidden caught no tick, so it catches up the moment it is
  // looked at again rather than up to a whole interval later.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    tickRefresh();
    renderRefreshTip();
  });
  setInterval(renderRefreshTip, LAST_READ_WORDS_MS);

  const connect = () => connectPastedToken(element("token"), "setup-notice");
  element("connect").addEventListener("click", connect);
  onEnter(element("token"), connect);
  const openAddToken = () => {
    element("another-token").value = "";
    element("another-token-name").value = "";
    showNotice("add-token-notice", "");
    showView("add-token");
    window.scrollTo({ top: 0 });
  };
  element("open-add-token").addEventListener("click", openAddToken);
  element("open-cleanup").addEventListener("click", () => {
    showView("cleanup");
    window.scrollTo({ top: 0 });
  });
  element("cleanup-again").addEventListener("click", () => askAboutNotes().catch(() => {}));
  element("cleanup-delete-all").addEventListener("click", confirmDeleteAll);
  const cleanupConfirm = element("cleanup-confirm");
  element("cleanup-confirm-cancel").addEventListener("click", () => cleanupConfirm.close());
  element("cleanup-confirm-go").addEventListener("click", () => {
    cleanupConfirm.close();
    deleteAllSuggested();
  });
  element("cancel-add-token").addEventListener("click", () => showView("settings"));
  const addAnother = () =>
    connectPastedToken(element("another-token"), "add-token-notice", element("another-token-name").value);
  element("add-token").addEventListener("click", addAnother);
  onEnter(element("another-token"), addAnother);
  onEnter(element("another-token-name"), addAnother);

  const backup = element("copy-backup");
  backup.addEventListener("click", () => {
    if (state.tokens.length === 0) {
      return showNotice("settings-notice", "No token is connected yet.");
    }
    askBeforeShowing(() =>
      copyToClipboard(
        encodeTokenBackup(state.tokens),
        backup,
        "Copy every token as a backup",
        () => showNotice("settings-notice", "This browser refused the clipboard. Copy each token from its own row."),
        backupCopiedStatus(state.tokens.length),
      ),
    );
  });

  const warning = element("token-warning");
  // Escape closes the dialog without the button being pressed, so the thing it
  // was going to do must be dropped here too.
  warning.addEventListener("cancel", () => {
    state.onWarningAccepted = null;
  });
  element("token-warning-cancel").addEventListener("click", () => {
    state.onWarningAccepted = null;
    warning.close();
  });
  element("token-warning-go").addEventListener("click", () => {
    state.warningRead = true;
    warning.close();
    const run = state.onWarningAccepted;
    state.onWarningAccepted = null;
    run?.();
  });
  // One listener for the whole page rather than two on every card: the board is
  // rebuilt on every render, and a card carrying its own listeners has to be
  // given them again each time. `mouseover` bubbles, so moving onto anything
  // that is not a stacked card clears the light by itself.
  const follow = (event) => {
    if (returningToPlace) return;
    const target = event.target instanceof Element ? event.target : null;
    const card = target?.closest(".issue[data-stack]") ?? null;
    lightStack(card?.dataset.stack ?? "");
    // A reference to another item wins over the stack the card it sits in
    // belongs to: the reader is pointing at the reference, not at the card
    // (ADR 0027, ADR 0035).
    const reference = target?.closest("[data-points-at]") ?? null;
    lightItem(reference?.dataset.pointsAt ?? "");
  };
  document.addEventListener("mouseover", follow);
  document.addEventListener("focusin", follow);
  // The pointer can leave through the edge of the window, which fires no
  // `mouseover` on the way out.
  document.documentElement.addEventListener("mouseleave", () => {
    lightStack("");
    lightItem("");
  });

  // Ask now, whatever the schedule says. The button reports when the board last
  // heard anything, and it is read at the moment the reader asks rather than
  // written once: a label that says "just now" for an hour is worse than none
  // (ADR 0029).
  // While a read runs, it says what the read waits on instead (ADR 0039).
  const refreshNow = element("refresh-now");
  refreshNow.addEventListener("pointerenter", renderRefreshTip);
  refreshNow.addEventListener("focus", renderRefreshTip);
  renderRefreshTip();

  refreshNow.addEventListener("click", async () => {
    // Nothing to ask with, or the board is already asking: a second read
    // running beside the first spends the rate limit twice and answers the
    // same question (ADR 0029).
    if (refreshNow.disabled || state.loading || state.tokens.length === 0) return;
    state.refreshResting = true;
    renderRefreshBusy();
    // A press asks about everything again, however fresh (ADR 0055).
    for (const one of state.linkedFields.values()) one.askedAt = 0;
    try {
      // Both, not either: the answer has to be in, and the button has to have
      // been down long enough for the press to have read as one.
      await Promise.all([
        connectAll({ quiet: true }).catch(() => {}),
        new Promise((resume) => setTimeout(resume, MANUAL_REFRESH_REST_MS)),
      ]);
    } finally {
      state.refreshResting = false;
      renderRefreshBusy();
    }
  });

  renderCopyActionHelp();
  element("recheck-tokens").addEventListener("click", () => {
    checkEveryToken().catch(() => {});
  });

  const addCopyLine = () => {
    const name = element("new-copy-action-name");
    const template = element("new-copy-action-template");
    const line = template.value.trim();
    if (line === "") {
      return showNotice("copy-line-notice", "A line needs something to copy. Write it in the second box.");
    }
    showNotice("copy-line-notice", "");
    const now = new Date().toISOString();
    state.board = writeCopyAction(
      state.board,
      newId(),
      { label: name.value, template: line, icon: state.newCopyIcon, createdAt: now },
      now,
    );
    scheduleSave();
    setStatus(copyLineAddedStatus(name.value), { passing: true });
    name.value = "";
    template.value = "";
    state.newCopyIcon = "";
    element("new-copy-action-icon").replaceChildren(drawCopyIcon(""));
    renderCopyActions();
    name.focus();
  };
  element("add-copy-action").addEventListener("click", addCopyLine);
  onEnter(element("new-copy-action-name"), addCopyLine);
  onEnter(element("new-copy-action-template"), addCopyLine);

  element("view-toggle").addEventListener("click", () => showView("settings"));
  element("view-back").addEventListener("click", () => showView(state.viewBackGoesTo ?? "board"));
  buildSettingsIndex();
  element("settings-find").addEventListener("input", renderSettingsSearch);
  element("settings-find").addEventListener("keydown", (event) => {
    if (event.key === "Escape") clearSettingsSearch();
    // Enter takes the reader to the first answer, as a search box would.
    if (event.key === "Enter") {
      const [first] = matchSettings(element("settings-find").value);
      if (first) jumpToSetting(first.entry);
    }
  });
  // Each reason lands on the section that answers it (ADR 0048).
  element("empty-open-settings").addEventListener("click", () =>
    showView("settings", element("empty-open-settings").dataset.section || DEFAULT_SECTION),
  );
  element("clear-filters").addEventListener("click", clearFilters);
  element("clear-board-filters").addEventListener("click", clearFilters);
  const filterMenu = element("filter-menu");
  filterMenu.addEventListener("beforetoggle", (event) => {
    if (event.newState !== "open") return;
    // A menu opens with an empty find box.
    filterFind = "";
    fillFilterMenu();
  });
  filterMenu.addEventListener("toggle", (event) => {
    const open = event.newState === "open";
    state.filterMenuAnchor?.setAttribute("aria-expanded", open ? "true" : "false");
    if (open && state.filterMenuAnchor) placeMenu(filterMenu, state.filterMenuAnchor, { fromLeft: true });
    if (!open) state.filterMenuId = null;
  });

  wireTooltip();

  // The icon picker in Settings. Filled before it is shown, so it has a size
  // to be placed by; placed after, because only then does it have one.
  const picker = element("icon-picker");
  wireCopyIconButton(element("new-copy-action-icon"), null, "");
  picker.addEventListener("beforetoggle", (event) => {
    if (event.newState === "open") fillIconPicker();
  });
  picker.addEventListener("toggle", (event) => {
    const open = event.newState === "open";
    state.iconPickerAnchor?.setAttribute("aria-expanded", open ? "true" : "false");
    // Under the button and running right, over the line's own boxes rather
    // than over the line below.
    if (open) placeMenu(picker, state.iconPickerAnchor, { fromLeft: true });
  });
  // Whatever the keyboard sends: the last emoji in it is the icon, and text
  // with no emoji waits for one.
  element("icon-picker-emoji").addEventListener("input", (event) => {
    const emoji = pickEmoji(event.target.value);
    if (emoji !== "") chooseCopyIcon(emoji);
  });

  const menu = element("card-menu");
  const submenu = element("card-submenu");
  const move = element("menu-move");

  // Tapped or hovered: both open the columns, because a menu that answers only
  // one of those is broken on half the machines that open it. The tap goes
  // through `popovertarget`; the hover has no click to dismiss it, so it can
  // open the popover itself.
  move.setAttribute("popovertarget", "card-submenu");
  // Only opens. A pointer has already opened the list on its way to the press,
  // so a press that toggles shut it again.
  move.setAttribute("popovertargetaction", "show");
  move.prepend(drawIcon(MENU_ICON_PATHS.move));
  fillMenuRow(element("menu-note"), drawIcon(MENU_ICON_PATHS.note), "Add note");
  move.addEventListener("mouseenter", () => {
    if (!submenu.matches(":popover-open")) submenu.showPopover();
  });

  for (const priority of [HIGH, NORMAL, LOW]) {
    const row = element(`menu-priority-${priority}`);
    fillMenuRow(row, drawIcon(PRIORITY_PATHS[priority]), priorityMenuLabel(priority));
    row.addEventListener("click", () => {
      const item = state.menuItem;
      if (!item) return;
      state.board = writePriority(state.board, item.key, priority, new Date().toISOString());
      scheduleSave();
      closeCardMenu();
      renderBoard();
      setStatus(priorityStatus(item, priority), { passing: true });
    });
  }

  element("menu-note").addEventListener("click", () => {
    const item = state.menuItem;
    if (!item) return;
    state.notesOpen.add(item.key);
    closeCardMenu();
    renderBoard();
    // After the board is rebuilt, not before: the box did not exist until now.
    element(`note-${item.key}`)?.focus();
  });

  menu.addEventListener("toggle", (event) => {
    const open = event.newState === "open";
    if (open && state.menuItem) {
      element("menu-note").querySelector(".menu-label").textContent = noteMenuLabel(
        readNote(state.board, state.menuItem.key),
      );
      const column = readColumn(state.board, state.menuItem.key);
      const rows = cardMenuRows(state.menuItem, {
        canMove: state.menuCanMove,
        copyActions: readCopyActions(state.board),
        priority: readPriority(state.board, state.menuItem.key),
        column,
        relationship: readRelationship(state.links, state.menuItem.key),
        area: state.menuArea,
      });
      element("menu-copies").replaceChildren(
        ...rows.copies.map((action) => buildCopyMenuRow(action, state.menuItem)),
      );
      element("menu-note").hidden = !rows.note;
      for (const priority of [HIGH, NORMAL, LOW]) {
        element(`menu-priority-${priority}`).hidden = !rows.priorities.includes(priority);
      }
      move.hidden = !rows.move;
      // A line between groups, and only between groups that are both shown.
      const actions = rows.note || rows.copies.length > 0;
      const ranks = rows.priorities.length > 0;
      element("menu-separator-priority").hidden = !(actions && ranks);
      element("menu-separator-move").hidden = !(rows.move && (actions || ranks));
      const moveDot = move.querySelector(".menu-dot");
      moveDot.hidden = !rows.moved;
      moveDot.toggleAttribute("data-needless", rows.needless);
      explain(move, rows.moved ? movedTip(state.menuItem, column) : "");
    }
    state.menuAnchor?.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) placeMenu(menu, state.menuAnchor);
    else submenu.hidePopover();
  });

  // Filled before it is shown, so it has a size to be placed by; placed after,
  // because only then does it have one.
  submenu.addEventListener("beforetoggle", (event) => {
    if (event.newState === "open") fillMoveMenu();
  });
  submenu.addEventListener("toggle", (event) => {
    const open = event.newState === "open";
    move.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) placeMenu(submenu, move, { beside: true });
  });
  // The board's half of the data. `adoptLegacyStorage` runs first so a reader
  // who set the board up before cloud storage existed carries on with the
  // same token and repository (root ADR 0016). The store reads `board.json`
  // from the root of that repository once, when the new path is missing.
  adoptLegacyStorage(storage);
  store = openStore({
    project: PROJECT,
    file: DOCUMENT_PATH,
    recordMaps: RECORD_MAPS,
    legacyPath: DOCUMENT_PATH,
    storage,
    onChange: (document) => {
      state.board = document;
      paintTheme();
      renderAppearance();
      if (!state.loading) renderBoard();
      // Another device may have deleted or kept a note the cleanup lists.
      if (state.view === "cleanup") renderCleanup();
    },
    onStatus: (sync) => {
      // The panel in Settings carries the badge. The board itself speaks only
      // when a save is not getting through (ADR 0019).
      if (sync.state === "broken") setStatus(sync.detail, { owner: "save" });
      else clearStatus("save");
    },
    onQuestion: askCopyQuestion,
  });
  state.board = store.document;
  paintTheme();
  cloudPanel = mountCloudSettings(element("cloud-settings"), {
    mode: "full",
    heading: null,
    storage,
    pageHref: "../cloud-storage/",
    onConfigured: () => {
      store.reconnect();
      renderTokenList();
    },
  });

  showBootStep("board");
  state.tokens = readTokens(storage);
  showView(state.view);
  applyAutoRefresh();
  if (state.tokens.length > 0) connectAll();
}

// A start that fails must not leave the reader looking at a bar that never
// fills. The page cannot recover from this, so it says so where the step was.
try {
  start();
} catch (failure) {
  element("boot-step").textContent = "The board could not start. Reload the page.";
  element("boot-bar").hidden = true;
  throw failure;
}
