# web-projects/github-work-board/AGENTS.md

> **SCOPE:** files under `web-projects/github-work-board/`. Read `web-projects/AGENTS.md` first for the rules that cover every web-project.

## What this is

A personal work board on top of GitHub issues. The page runs with no server: the
reader pastes a fine-grained personal access token, and the browser calls
`api.github.com` directly. Their private half (their notes, columns, colours, which parts of the board and of a card are shown, theme, marked priority,
counting choices, the lines they copy from a card and the notes they keep out of the suggested cleanup, now; tags and a "what's
next" queue later) lives in one JSON file, `board.json`, kept by the shared
cloud storage (`web-projects/cloud-storage/`, root ADR 0016): mirrored in this
browser, and saved to the private repository they own, so the board follows
them across devices.

**This project is held to a higher bar than the rest of the playground, on
purpose.** It handles a real credential and it writes to somebody's repository.
Read "The bar" below before the first change.

## The bar

Work here is fast and mostly done by agents. The failure that costs most is not a
bug: it is a later pass that quietly undoes an earlier decision, keeps every test
green, and is found months later. Four rules answer that, and ADR 0003 explains
the reasoning.

1. **Red first, always.** Write the failing test, watch it fail, then make it
   pass. This is not best effort here (root ADR 0012).
2. **A bug fix starts with the test that reproduces it.** That test is what stops
   the same break from coming back.
3. **`invariants.test.js` guards decisions, not behaviour.** When one of its
   tests fails, read the ADR it names before you touch the test. A decision may
   be changed on purpose and must not be changed by accident.
4. **A decision with a trade-off becomes an ADR** in `adr/`, in the same pull
   request that makes it.

Before any change, run `.claude/skills/change-the-board/SKILL.md` in this folder.
It is the short procedure for all of the above.

## Module map

| File | Pure? | Responsibility |
|---|---|---|
| `boardDocument.js` | Yes | What each record means to the board: one note, column, colour, shown or hidden part of the board or of a card, theme, priority, counting choice, copy action order of a field's values or note kept out of the cleanup at a time, over the shared envelope (`../cloud-storage/envelope.js`) |
| `cleanup.js` | Yes | The suggested cleanup: which notes sit on closed or merged work, from GitHub's answer about each item, and emptying the ones the reader lets go (ADR 0043) |
| `legacyStorage.js` | Yes | The one-time hand-over of the board's old data repository and its writing token to cloud storage (root ADR 0016) |
| `workItems.js` | Yes | GitHub's answer into the items the board shows, issues and pull requests alike, where a piece of work stands (`workState`: open, draft, merged or closed for a pull request; open, completed or not planned for an issue), and the icon GitHub draws for each kind in each state (`WORK_ICONS`, `workIcon`). The icon's shape says a draft, so a card has no "Draft" pill |
| `sorting.js` | Yes | The orders the list can be put in, all of them total (ADR 0006) |
| `fieldSort.js` | Yes | The order by an issue field: the fields on offer, the order of their values, whose fields a pull request reads, the groups laid over the smart order, and which linked issues to ask about (ADR 0055) |
| `appearance.js` | Yes | The colours a column can be painted, light or dark, and how many shown columns share the window (ADR 0024) |
| `refresh.js` | Yes | How often the board asks GitHub again, and when a tick is due (ADR 0025) |
| `doneRange.js` | Yes | Which days the last column is about: the presets, every midnight boundary in the reader's clock, the words in its heading, and the written form a link carries (ADR 0034) |
| `children.js` | Yes | The order the children of an issue read in, the "N of M closed" count beside their pills, and the words on the press that opens the list (ADR 0032) |
| `counting.js` | Yes | What each part of the board counts, the number in the tab, and what a count leaves out (ADR 0030) |
| `copyActions.js` | Yes | The lines the reader copies from a card, the one line a new board starts with, the placeholders they can carry, filling one in, the parts of the board each line is offered in, the order the reader puts them in, and the icon each line wears (ADR 0031, ADR 0046) |
| `people.js` | Yes | Who a card is about, what the board waits on each of them for, and who other than the reader shares the work, for the "+N" mark, with its check when another reviewer approved (`othersApproved`) (ADR 0028, ADR 0053) |
| `priority.js` | Yes | What moves up and down a list and what travels with it: the work the reader pushed down, the work that blocks other work, counted through the chain (ADR 0050), the blocked cards, the cards that want their author, ranked changes requested, then red checks, then conflicts (ADR 0026), the reviews the reader started (ADR 0042), and the work the reader raised, and the icon for each priority (ADR 0044, ADR 0046) |
| `cardMenu.js` | Yes | Which rows the card menu offers for the card that opened it, including the priorities the card is not in, whether it wears the moved-by-hand dot, and whether that move is needless because the rules pick the same column (the dot turns orange), and the icons on its own rows (ADR 0022, ADR 0031, ADR 0044, ADR 0046) |
| `tooltip.js` | Yes | Where a tooltip goes, and how long a pointer rests first (ADR 0033) |
| `titles.js` | Yes | A title split from the change it announces, and the icon for each kind (ADR 0021) |
| `stacks.js` | Yes | Which pull request sits on which, the order a stack merges in for the board and for the review row (ADR 0016), and where each one sits in it (with a letter on a level that branches), with the bottom's name, and which stack each card lights up with (ADR 0020, ADR 0027) |
| `filters.js` | Yes | Narrowing by kind, organization (`ownerOf`, the owner half of `owner/repository`), repository, label, milestone, project, issue field, blocking state (`blockingStates`, ADR 0052) and person, the whole board filter with an issue and its pull request passing together (`filterBoardItems`, ADR 0054), the review row's draft switch (`filterReviewDrafts`) and approval switch (`filterReviewApprovals`, ADR 0053), the menus the filter bar offers (`filterMenus`, with a card count `matches` on each option and a `hint`) and the count of chosen values (ADR 0009, ADR 0028, ADR 0045, ADR 0047, ADR 0049, ADR 0051, ADR 0052) |
| `fields.js` | Yes | The issue fields set on an issue, read from the answer the board already has: their words, which of them a filter offers, and narrowing by them (ADR 0047) |
| `settingsSections.js` | Yes | The sections of Settings with their permanent ids, the section each sub-screen goes back to, and the written list of settings the search finds (ADR 0048) |
| `cardParts.js` | Yes | The parts of a card the reader can hide in Settings, with their permanent ids (ADR 0047) |
| `projects.js` | Yes | The GitHub projects a piece of work is in, by name and link, read from the projects query: a missing permission told apart from a project out of reach (`readProjectsAnswer`), and the words on its pill (ADR 0051) |
| `milestones.js` | Yes | The milestone a piece of work is in, read from the answer the board already has: its share closed and the words on its pill (ADR 0045) |
| `boardSearch.js` | Yes | The find box: part of a number, a pasted GitHub link or words, the match-case and whole-word choices, and which cards stay (ADR 0038) |
| `skeletons.js` | Yes | What to draw while the board waits: how many placeholders, how many cards in each column, which rows a card carries, and which filter menus the bar shows (ADR 0004) |
| `readProgress.js` | Yes | How full the thin bar at the top of the window is, one step per call of each token, counted over every token at once, and which step the read waits on (ADR 0039, ADR 0040) |
| `tokenIdentity.js` | Yes | Masking a token, naming it, saying where it found work (`describeTokenFound`), which check rows link to GitHub's token page (`offersTokenSettings`), which tokens failed to read (`failedReads`), and keeping the check answers that a later read did not ask for (`keepProvedRows`) (ADR 0005, ADR 0007) |
| `approval.js` | Yes | Whether a token that found nothing may wait for an organisation's approval, which organisation, and the page where its owners approve it (ADR 0041) |
| `tokenBackup.js` | Yes | Every token as one text, and reading that text back (ADR 0015) |
| `relationships.js` | Yes | GitHub's own links between items, the children of an issue, which linked pull request an item is read from, nesting a pull request under its issue, and putting back the other half of a pair that a filter dropped (`withLinkedWork`) (ADR 0010, ADR 0028, ADR 0054) |
| `columns.js` | Yes | Which column a piece of work is in, by rule or by the reader's hand, what to call that column away from the board, the two names a moved card's dot says, the rows of the "Put this card in" submenu (`moveOptions`), and the words of an empty column (`emptyColumnText`) (ADR 0011, ADR 0046) |
| `checks.js` | Yes | How the checks on the last commit are going: the workflow runs counted into one verdict, when to ask GitHub again, and the sentence behind the dot (ADR 0037) |
| `attention.js` | Yes | The three reasons a pull request wants its author (conflicts, red checks, changes requested), with the words and the icon each pill draws, and the rank the smart order reads them in (ADR 0011, ADR 0026) |
| `urlState.js` | Yes | The open view, the order and the filters in the address bar, and nothing else (root ADR 0006) |
| `permissions.js` | Yes | The one list of what the board asks GitHub for, and whether a saved token is behind it (ADR 0005) |
| `githubErrors.js` | Yes | A failed call into a sentence that names the missing permission |
| `settings.js` | Yes | The list of tokens and the choices kept only in this browser (refresh schedule, last counts; the retired `filtersOpen` key stays only in `LEGACY_KEYS`, so sign-out clears it), through an injected storage (ADR 0007, ADR 0025, ADR 0049) |
| `messages.js` | Yes | Every sentence the page says, the one HTML escaper, the folded-row summary, how long ago the board read (ADR 0029), how long a review card has been open (`describeOpened`), how long ago a finished card landed (`describeFinished`, ADR 0017), the words behind a card's kind icon (`describeWorkKind`), the find box's match count (`describeMatches`, ADR 0038), what a running read waits on (ADR 0039), whether the notes are syncing (ADR 0019), what the cleanup found (ADR 0043), the confirmations the snackbar gives after an action, and how long a passing line stays there (ADR 0004) |
| `deployStamp.js` | Yes | The "deployed at" line (root ADR 0013) |
| `style.css` | - | The design system: colour roles, one radius, and the five parts every screen is built from (ADR 0004) |
| `gatewayAnswer.js` | Yes | Whether an answer from GitHub is really one: a cut-off body and a GraphQL 200 with no data are failures (ADR 0056) |
| `lastAnswers.js` | Yes | Which failures pass on their own, and what a token's read keeps from its last one when a part fails (ADR 0056) |
| `samePlace.js` | Yes | Which control in a rebuilt list is the one that held the keyboard |
| `gateway.js` | No | The **only** file that calls the network |
| `app.js` | No | The page: listens, calls the modules above, builds elements |
| `invariants.test.js` | - | The decisions that must not be undone by accident (ADR 0003) |

Data flow, reading: `app.js` → `gateway.fetchAssignedIssues` (open work) and `gateway.fetchFinishedWork` (closed inside the chosen range, following its pages, ADR 0017 and ADR 0034) → `workItems.normalizeWorkItems` and `workItems.finishedBetween` → `gateway.fetchRelationships` (which asks a second time about the children it just heard of) and, at the same time, `gateway.fetchProjects` → `projects.readProjectsAnswer` → `projects.applyProjects` (ADR 0051) → `filters.filterBoardItems` (`filters.filterWorkItems` without the kind, `filters.filterByPerson` for reviewers, `relationships.withLinkedWork`, then the kind, ADR 0054) → `sorting.sortWorkItems` → `relationships.groupByLinkedIssue` → `stacks.orderStacksForMerging`, `priority.raiseBlockingWork`, `priority.raiseNeedsAttention`, `priority.sinkBlocked`, `priority.raiseHighPriority` and `priority.sinkLowPriority` (smart order and the order by a field, in that order) → `fieldSort.groupByField` (order by a field only, ADR 0055) → `columns.groupIntoColumns` (also reorders "Done" newest first) → the parts the reader hid are dropped (ADR 0024) → `boardSearch.searchGroups` (only while the find box holds text, and then `filters.filterBoardItems` is skipped, ADR 0038) → elements.
Data flow, the review row: `gateway.fetchReviewRequests` → `workItems.uniqueByKey` → `relationships.applyPullRequestState` → `projects.applyProjects` → `filters.filterByPerson` (assignees) → `filters.filterReviewDrafts` → `filters.filterReviewApprovals` → `sorting.sortWorkItems` with `reviewSortId` → `stacks.orderItemsForMerging` → `priority.raiseReviewedBeforeItems` → `priority.raiseHighPriorityItems` → `priority.sinkLowPriorityItems` (the last four only in the smart order and the order by a field) → `fieldSort.groupItemsByField` (order by a field only) → `stacks.stackPositions` for the badge → `boardSearch.searchItems` (only while the find box holds text; the assignee filter and the draft and approval switches are skipped then) → cards.
Data flow, asking again: a 5 second tick, or a tab coming back into view → `refresh.refreshDue` → `connectAll({ quiet: true })`, which is the same read with no placeholders and no "Reading GitHub..." status line (ADR 0025). The read bar still shows (ADR 0039).
Data flow, the cleanup: opening `?view=cleanup` or pressing "Check again" → `cleanup.cleanupCandidates` → `gateway.fetchItemStates` for every token at once → `cleanup.readItemStates` (token-list order) → `cleanup.cleanupSuggestions` → rows. Delete → `cleanup.deleteNotes`; Keep → `boardDocument.writeNoteSuggested` (ADR 0043).
Data flow, saving: a keystroke, a card moved, a colour, a part of the board or of a card shown or hidden, the theme, a priority mark, a counting choice or a line the reader copies → the matching `boardDocument.write*` → `store.write(state.board)`, which mirrors the document at once and, after a rest, merges and saves it through the shared cloud storage (`../cloud-storage/cloudStore.js`, root ADR 0016).

## Non-obvious conventions and gotchas

- **`gateway.js` sends `cache: "no-cache"`, and removing it breaks the board
  silently.** GitHub answers an authenticated call with `Cache-Control: private,
  max-age=60`. Without that one option the browser answers from its own copy for
  a minute, so the 30 second refresh shows the same answer twice and nothing
  errors. `no-cache` is not `no-store`: the browser still revalidates with the
  `ETag` that it holds, and a `304` costs nothing against the rate limit. So
  this is the cheaper option as well as the correct one (ADR 0025).
- **A harness tab is a hidden tab, so do not measure the refresh timer in one.**
  Chrome throttles a long-lived `setInterval` in a background tab to about once
  a minute, so the 30 second schedule looks like a 60 second one. Worse, an
  override of `document.visibilityState` from the browser tools does **not**
  reach the page: those tools run in an isolated world, and the page keeps
  seeing `hidden`. To force the page's own view, inject a `<script>` element
  with the override as its text, which runs in the page's world. Measure what
  fires, not when.
- **One refresh costs six GitHub calls for each token, and seven when
  something on the board has children**, plus one for a token that found
  nothing (ADR 0041), and one for each 100 open items after the first 100
  (`OPEN_WORK_MAX_PAGES`). The sixth is the projects query (ADR 0051). The tight
  budget is `search` at 30 a minute, not `core` at 5000 an hour. A new call in the connect path
  multiplies by the number of tokens and by the refresh rate. Do that
  arithmetic in `refresh.test.js` before you add one.
- **Every token reads at the same time, and so do a token's first four
  calls.** `connectAll` merges the answers in token-list order, never in
  arrival order, so a shared item resolves the same way on every read. Never
  turn either `Promise.all` back into a loop with an `await`: nothing fails,
  and the board waits one whole read longer for each token.
  `invariants.test.js` pins both (ADR 0040).
- **A new call in `inspectToken` needs an entry in `READ_STEPS`, an
  `onStep("<step>")` call when it ends, and words in `READ_STEP_WORDS` in
  `messages.js`.**
  The read bar and the refresh button's tooltip both follow those steps. Skip
  them and nothing fails: the bar stalls, then jumps, and the tooltip says
  "Reading GitHub" (ADR 0039).
- **`#refresh-now:disabled` keeps `pointer-events: auto`, against the rule for
  every other disabled `.button`.** The tooltip says what a read waits on only
  while the button is down. `invariants.test.js` pins it (ADR 0039).
- **GraphQL is charged by the size of the query, not by the call.** The points
  come from the `first:` numbers, so raising one raises what every refresh
  costs and nothing on the page changes. `closedByPullRequestsReferences(first:
  5)` is measured, not chosen: at twenty it cost 42 points a call and at five it
  costs 12, which is what pays for the second call about the children. Measure
  a change with `rateLimit(dryRun: true)` before you make it, and keep
  `GRAPHQL_POINTS_PER_TOKEN` in `refresh.js` true (ADR 0010, ADR 0025).
- **"Nobody asked" and "nothing to say" read the same, and one of them must not
  become a state.** An item the board never asked GitHub about has no
  relationship record, which is exactly what an item with no pull request looks
  like, so it would read as "To do". The children listed on a card are the case
  that hits this, because the board asks about one batch of them and no more:
  `relationships.knowsAbout` is what tells the two apart (ADR 0010).
- **A refresh must stay skipped, never queued, while a save is in flight.** A
  save re-reads the board file, merges it and writes it back (ADR 0002). A
  refresh that lands in between replaces the document that the save works from,
  and the reader loses the note that they just typed.
- **A card marked "not a priority" sinks with everything stacked on top of
  it**, and that is on purpose (ADR 0026). A pull request that waits on a sunk
  one cannot merge first, so leaving it up would show work that reads as ready
  and is not. Do not "fix" this into a single-card move: it recreates the exact
  failure ADR 0016 exists to prevent.
- **A card marked "high priority" rises with its whole stack, and the
  reader's two marks run last: the raise, then the sink.** Run the sink first
  and a raised top climbs over the base that it waits on. Run either before
  the rules and a red check or a blocked card overrules the reader's hand
  (ADR 0044). `invariants.test.js` pins the order in both lists.
- **Nothing on this page sets `title`, and a new one would give the reader two
  tooltips at once.** The board draws its own (ADR 0033): write one with
  `explain(element, words)` in `app.js`, which sets `data-tip`. The system's
  tooltip cannot be themed, placed or laid out, and it reads the breakdown
  beside the title as a cramped block. `invariants.test.js` fails on any
  `title` written by a module or left in `index.html`.
- **An icon is a list of SVG paths in the module that owns its meaning, drawn
  by `drawIcon` in `app.js`.** The card's corner mark and the menu row for a
  priority both read `PRIORITY_PATHS`, so they cannot drift apart. A copy
  line's icon id is written into `board.json`, so it is as permanent as a
  placeholder; `invariants.test.js` pins the ids (ADR 0046).
- **`.badge` is `inline-flex`, so whitespace between two child elements
  disappears.** A badge built from two spans needs a `gap`, not a space in the
  text (ADR 0027).
- **A draft pull request is "Ongoing", whatever else is true of it.** Changes
  requested, a reviewer asked, an approval, a conflict or a red check on a
  draft do not move it: its author is still working on it. The pills still
  show. The rule reads `isDraft` from the relationship query, so an issue reads
  its pull request's draft too; trim that field and every draft reads as ready
  (ADR 0011). `invariants.test.js` pins it.
- **A red check or a conflict does not move a card out of "Awaiting review".**
  It climbs to the top of its column instead, in the smart order, and the card's
  own "Checks failed" or "Conflicts" pill is what says why (ADR 0011, ADR 0026).
  Only a verdict (approval or changes requested) hands the card back to its
  author.
- **One approval is enough for "Ready to merge", whatever `reviewDecision`
  says.** A repository that wants two approvals keeps the verdict at
  `REVIEW_REQUIRED` after the first, with the second reviewer still asked.
  `approvals` counts each reviewer's latest approval from
  `latestOpinionatedReviews`, and it beats a reviewer still asked. It never
  beats a request for changes that still stands (ADR 0011). A conflict that "restores" the old rule sends the author to fix the
  same branch again and again in a busy repository before anybody reviews it.
- **The smart order ranks the three attention reasons in a different order from
  the pills.** `ATTENTION_RANK` puts changes requested first, then a red check,
  then a conflict; `ATTENTION_REASONS` draws the pills worst first, conflict
  first. The two lists answer different questions, so do not merge them into
  one (ADR 0026).
- **The review row and the columns sort by one rule, and that rule lives in two
  places in `app.js`.** `sorting.js` only compares. The shared passes of the
  smart order run twice: on the grouped board (`orderStacksForMerging`, then
  `raiseHighPriority`, then `sinkLowPriority`) and on the flat review row
  (`orderItemsForMerging`, then `raiseHighPriorityItems`, then
  `sinkLowPriorityItems`), in that order. The row drifted away from the columns
  once already, one pass at a time, and nothing failed either time: the badge
  said "1 of 3" on a card sitting last, and a marked card stayed where it was.
  Add anything to one side and add it to the other (ADR 0016, ADR 0026). The three
  deliberate exceptions are the attention raise and the blocked sink, which the
  board does and the row does not, and the raise of the reviews the reader
  started, which the row does and the board does not (ADR 0042). The row holds
  pull requests alone, and GitHub has no `blockedBy` on a pull request.
  `invariants.test.js` states all three in tests so they never read as an
  oversight.
- **"Who is reviewing this" is never `reviewRequests` alone.** GitHub drops a
  reviewer from that list the moment they submit a review, so a pull request
  held up by one `CHANGES_REQUESTED` review has an empty request list. Read
  `reviewRequests` and `latestOpinionatedReviews` together, which is what
  `people.reviewPeople` does (ADR 0028). The same trap already caught
  `askedToLookAgain` once (ADR 0011).
- **There are two person filters, and they narrow two different lists.**
  `assignee=` narrows the review row by whose work each pull request is.
  `reviewer=` narrows the board by who is in the review. A link can carry both.
  Do not merge them: they answer different questions (ADR 0028).
- **A function that rebuilds a list starts with `markPlace()` and ends with
  `returnToPlace(place)`.** The control with the focus goes away with the old
  list, and without the pair the keyboard falls back to the top of the page.
  `invariants.test.js` names the functions.
- **`requestAnimationFrame` never runs in a hidden tab, so nothing that has to
  measure the page may depend on it.** A board drawn in a background tab would
  keep its measurements from before. The note boxes are sized from `renderBoard`
  for exactly this reason (ADR 0014).
- **A `.button-*` class is a variant and must have a `:hover`**, which
  `invariants.test.js` checks by name. A class that only changes a button's
  shape is not a variant and must not be named like one: the refresh button's
  square shape is `.icon-only`, worn with `.button-outline`, which carries the
  hover (ADR 0029).
- **Every screen in `index.html` starts `hidden`, except the start-up screen.**
  The browser paints that file before it runs a line of the board's code, so
  whatever is visible in it is what a reader sees first. The welcome screen was
  visible, and it flashed at every reader who already had a token. `app.js`
  moves the start-up steps along, and `finishBoot` in `showView` is the one
  place that takes the screen away (ADR 0036). `invariants.test.js` fails on a
  screen that starts visible.
- **`finishBoot` hides the start-up screen about half a second after
  `showView` runs**, once the bar has slid to full. For that moment the next
  screen is unhidden but still off the page, held by the
  `body:has(#boot:not([hidden]))` rule in `style.css`. A new screen or masthead
  control needs a place in that rule, and a new `.page:has(...)` layout rule
  needs the `#boot` guard that the board's width rule carries (ADR 0036).
- **One function says whether the board is reading: `renderRefreshBusy` in
  `app.js`.** The refresh button turns and goes down for every read, the
  scheduled one included, because a scheduled read draws no placeholders and no
  status line (ADR 0025, ADR 0029). Never set `disabled` or `aria-busy` on that
  button anywhere else: the press and the schedule would each write it, and the
  one that loses leaves the button down for good. `invariants.test.js` fails on
  a second writer.
- **`statusCheckRollup` answers null here, and nothing tells you.** It needs the
  Checks permission, and GitHub offers no Checks permission on a fine-grained
  token, which is the only kind this board asks for. The field is not an error,
  it is simply empty, so a feature built on it looks finished and never runs.
  One did, for months. The checks come from the Actions API instead
  (`fetchWorkflowRuns`), and `invariants.test.js` fails if the query asks for the
  rollup again (ADR 0037).
- **One commit can carry cancelled runs that do not count.** A label or an edit
  starts a workflow again on the same commit, and its concurrency rule cancels
  the older run. `readWorkflowRuns` keeps only the newest run of each workflow
  and event, as GitHub's page does. Count every run and a green pull request
  reads "Checks failed" (ADR 0037).
- **A commit whose checks passed is asked about once and kept, keyed by the
  commit id.** The id changes the moment anybody pushes. A red commit is asked
  again on every read, because "Re-run failed jobs" turns it green and keeps
  the id. `needsAsking` holds that rule, and it is what keeps this from being one
  call per pull request on every refresh (ADR 0037).
- **Re-measure `GRAPHQL_POINTS_PER_TOKEN` whenever the query grows a field.** It
  read 26 for a year and measured 36 on 2026-09-23, because fields were added
  and nobody asked GitHub again. `rateLimit(dryRun: true)` answers it from the
  query alone, with no real board and no real data (ADR 0010, ADR 0025).
- **Every number on the page comes from one `countBoard` pass.** The badge on a
  column, the number beside the title and the name of the browser tab are the
  same numbers, so they cannot disagree. Do not count a list again anywhere else
  (ADR 0030).
- **A count that leaves out the work pushed down must say so on the badge.**
  That sentence is what keeps the mark from hiding work, which ADR 0026 forbids.
  Remove it and the rule is broken, not bent.
- **Never judge a token by what it was granted, only by what it just did.** The
  board kept a fingerprint of the permission list beside each token and compared
  it later. Nothing on GitHub writes to this browser, so a reader who widened
  their token was told for ever that it was behind, and a reader who narrowed
  one was told nothing. It is gone: `CONNECTION_CHECKS` has one entry per
  permission, each filled from a call the ordinary read already makes, and
  Settings says green, red or "not checked yet" for each (ADR 0005).
- **A permission with nothing to prove it cannot exist.** A test pairs every
  `REQUIRED_PERMISSIONS` entry with a `CONNECTION_CHECKS` entry, so a new
  permission means a new row in Settings too, and a `without` sentence saying
  what stops working when it is missing.
- **Settings runs every check itself (`checkToken`), and the board's read fills
  the same rows for free.** The read can only report on what it needed, so the
  Settings pass is what makes a row that is never exercised impossible. It costs
  one call per permission and runs only when a person opens Settings or presses
  the button there (ADR 0005).
- **A module that fails to load leaves the page on the start-up screen for
  ever.** Nothing in `app.js` runs, so the `try` around `start()` never sees it.
  The one inline script in `index.html` is the watchdog that says so after ten
  seconds, and it also slides the start-up bar from empty to its first mark.
  Do not delete it as "the page has no inline scripts" (ADR 0036).
- **A fine-grained token belongs to one owner**, your account or one
  organisation, and cannot see the other's repositories whatever permissions it
  carries. The board therefore holds a **list** of tokens, asks every one, and
  merges the answers. Anyone working in an organisation needs at least two
  (ADR 0007).
- **The token guide lives once, as the `<template id="token-guide">` in
  `index.html`**, and `app.js` clones it into every `.token-guide-slot` (the
  welcome screen and the add-token screen). Never copy that markup into a
  second place: a test fails, and the two copies would drift the way the
  permission list once did (ADR 0008).
- **A `<template>` is inert**, so nothing inside it is reachable by
  `getElementById`. Find things inside a clone by class instead, which is why
  the permission list inside the guide carries a class and no id.
- **Never tell the reader "nothing is assigned to you" on its own.** It is a
  confident wrong answer when the truth is that no token reaches the
  organisation their work lives in. `sayEmptyBoard` always says how far the
  board can see.
- **The board file goes through the shared store, never through `gateway.js`.**
  `app.js` opens `openStore` from `../cloud-storage/cloudStore.js` with
  `legacyPath: "board.json"`, and every mutation ends in `scheduleSave()`, which
  is `store.write(state.board)`. The store owns the local mirror, the question
  when two copies meet, the save schedule and the sha dance (root ADR 0016).
  `invariants.test.js` fails on any `/contents/` path in this folder.
- **A note is keyed by the issue's `node_id`, never by `repo#number`.** An issue
  transferred to another repository keeps its node id and changes its number, so
  a note filed under the number would later attach itself to a different issue.
- **`GET /issues` returns pull requests too**, marked only by a `pull_request`
  field. The board keeps both and tags each item with `kind` (ADR 0006).
- **Every sort comparison ends with a fallback to the item's key.** Two items
  updated in the same second must land the same way round every render, or the
  list appears to shuffle itself while somebody is reading it.
- **A stack is read from `headRefName` and `baseRefName`, never from a
  description.** A pull request sits on another when its base branch is that
  one's head branch, in the same repository (ADR 0016). A head branch named like
  the default branch does not count, or a pull request from a fork's `main`
  holds up every other one. `blockedBy` does not
  exist on a `PullRequest` in GraphQL, so it cannot answer this.
- **The smart order is a comparator plus a pass**, and it is the only order
  that is not a plain comparison. "Keep this group together, in this internal
  order" cannot be written as a pairwise comparison, so `app.js` names
  `smart` once, beside the grouping, and `sorting.js` names it again. A new
  order needing the same treatment has to be added in both places (ADR 0016).
- **`usesSmartOrder` guards the smart passes, never `sortId === "smart"`.** The
  order by a field runs the same passes and then groups the result, so a guard
  on the id alone gives it a plain date order inside each value. The grouping
  runs last on both lists; `invariants.test.js` pins that (ADR 0055).
- **The order by a field can split a stack.** Two pull requests of one stack that
  close issues with different values land in different groups. The reader asked
  for the groups, so do not "fix" it: the badge still says the merge order
  (ADR 0055).
- **An issue that a pull request closes is often not on the board.** The review
  row is other people's work. `askLinkedFields` reads those issues one call
  each, only in the order by a field, kept for five minutes (ADR 0055).
- **GitHub sends the option on an issue, never the order of the options.** The
  board starts from the usual words of a scale and saves the reader's order in
  `fieldOrders`, keyed by the field's name (ADR 0055).
- **The stack pass runs on groups, not on items.** A pull request travels
  inside the card of the issue it closes, so the card is what moves. Reorder
  the items and `groupByLinkedIssue` throws the work away.
- **A sort id travels in the address bar, so it is permanent.** Renaming one
  silently breaks every link anybody saved; `invariants.test.js` pins the set.
  The same holds for the view names and the filter kind ids.
- **The find box hides cards and does nothing else.** `renderBoard` applies it
  last, after `countBoard`, so the badges and the tab keep counting the whole
  board. While a search is typed the chips stop narrowing, so a chip cannot hide
  the card the reader looks for. It is the one piece of board state kept out of
  the link, on purpose (ADR 0038).
- **Filters widen within one kind and narrow across kinds** (ADR 0009). Two
  labels means either; a kind plus a repository means both. Getting that
  backwards empties the board on the second click.
- **An issue and its pull request pass the filters together** (ADR 0054).
  The filters run before `groupByLinkedIssue`, so filtering item by item
  dropped the pull request from a card whose issue passed a project filter.
  `filterBoardItems` puts the partner back, one step only, and runs the kind
  switch last. Never call `filterWorkItems` for the board directly.
- **A new filter in the link needs a `state.<name> = asked.<name>;` line in
  `start()`.** Without it the link writes the filter and the page never reads
  it back, so a shared link opens unfiltered. The two person filters were lost
  this way; `invariants.test.js` now fails on a missing line (ADR 0045).
- **The milestone comes free with each item.** The issues and search answers
  carry it, counts included, so the pill costs no call. Never ask the
  milestones endpoint for it (ADR 0045).
- **The projects are a GraphQL query of their own, never a field in the
  relationship query.** `projectItems` needs the optional organisation
  permission "Projects: read". A refusal puts a null where GitHub promised a
  list, and that null takes the whole node with it: inside the relationship
  query it would erase every parent, blocker and pull request on a token
  without the permission. `invariants.test.js` fails when the relationship
  query asks for `projectItems` (ADR 0051).
- **Projects is the one optional permission.** `optional: true` and
  `owner: "organisation"` mark it in `REQUIRED_PERMISSIONS`. A check row for it
  that is not granted carries `skipped: true`: it wears "Optional", stays out of
  `summariseChecks`, and does not fold the token open as trouble. The setup
  guide lists the organisation permissions in their own step, as GitHub's form
  does (ADR 0051).
- **A fine-grained token can never read a project a personal account owns.**
  GitHub lists it among the limits of fine-grained tokens, and no permission
  opens it. Such a project is simply absent from the answer, so the board
  cannot say that it exists (ADR 0051).
- **The issue fields come free with each issue, too.** `GET /issues` sends
  them inline as `issue_field_values`, under the `Issues: read` permission the
  board already has. Never ask GraphQL or the project API for them: project
  fields need a permission every reader would have to add, and a fine-grained
  token cannot read a user's project at all. A pull request has no issue
  fields (ADR 0047).
- **A part of a card is not a part of the board.** `cardParts` and
  `visibility` are two record maps on purpose, so hiding the labels on every
  card can never hide a column with the same id. A new part of a card that the
  reader can hide is one entry in `CARD_PARTS` and one `shows("<id>")` check in
  `buildWorkItemCard`; `invariants.test.js` fails on a part the card never
  asks about (ADR 0047).
- **The `issue` and `pull-request` ids name two things at once**: a work item's
  own `kind`, and a filter in the address bar. Renaming one breaks the filter
  and every card's badge together.
- **A save re-reads the file first and writes with the sha from that read.** The
  sha is GitHub's optimistic-concurrency check. Passing a remembered one is how a
  save silently overwrites another device's work. A 409 means somebody saved in
  between; the cycle runs once more.
- **A cleared note keeps its key.** Deleting the key would read as "this device
  never had it" and the other device's older text would come back (ADR 0002).
  The suggested cleanup deletes the same way, through `cleanup.deleteNotes`.
- **The cleanup suggests a note only when a token saw its work closed.** No
  answer for an item can mean "deleted" or "behind a token in another
  browser", so a note on unreadable work is counted and never offered. While
  any token failed, the board does not count unreadable notes at all
  (ADR 0043). The cleanup asks GitHub only when its view opens, never on a
  refresh; `invariants.test.js` pins that.
- **`migrate` never throws and never drops a map it does not recognise.** An old
  tab that saves must not wipe what a newer build wrote.
- **Nothing reaches the screen through `innerHTML`** except the deploy line,
  which carries its own escaper. Issue titles come from other people, and the
  token is one origin away.
- **This project takes no CDN import**, although root ADR 0005 would allow one. A
  third-party script on a page holding a credential can read that credential
  (ADR 0001).
- **The repository holds the whole of the reader's half, not just notes.**
  `board.json` carries the notes, the cards moved by hand, the colour on each
  column, the theme (ADR 0024) and the notes kept out of the cleanup (ADR 0043). The cloud storage panel calls it the **data
  repository**, because it now holds every adopting project's data, not only
  the board's; say "your half of the board", never "your notes", in anything
  new.
- **A new kind of stored thing is one entry in `RECORD_MAPS` and a read/write
  pair.** That is what ADR 0002 built the document for, and it is why adding
  colours and the theme touched no merge code at all.
- **The dark tokens are written twice**, under
  `@media (prefers-color-scheme: dark) :root:not([data-theme="light"])` and
  under `:root[data-theme="dark"]`. CSS cannot share one block between two
  selectors without repeating it. Keep the copies identical: an explicit
  choice has to win in **both** directions, or picking light on a dark
  machine does nothing (ADR 0024). Four blocks once missed the guard and left
  light-coloured badges on a dark page; `invariants.test.js` now fails when a
  new block forgets it (ADR 0027).
- **`data-colour` is absent only when the answer is "None"**, never merely
  because nobody has touched that part. Most parts open painted with
  `appearance.DEFAULT_COLOURS`; a record always wins, and "None" is a choice
  like any other (ADR 0024).
- **Colour tokens are bare HSL channels (`240 10% 3.9%`), never finished
  colours.** Every hover state is built by taking an alpha at the point of use,
  `hsl(var(--primary) / 0.88)`, which a hex value cannot do. Tidying the tokens
  into hex breaks every hover state at once and the page still loads (ADR 0004).
- **Never let anything appear out of nothing after a pause.** Every list the
  board is about to fill draws placeholders first, in the shape of what is
  coming and in as close to the right number as the page can know. The counts
  come from `readLastCounts`, so the placeholder matches the last visit. This
  holds for any new list or panel added later, not only the ones built so far
  (ADR 0004).
- **`app.js` and `gateway.js` have no unit tests, so nothing loads them.** A
  syntax error in either passes the whole suite and leaves the browser with a
  dead page: the module is refused and every button stops working.
  `invariants.test.js` parses every source file for exactly this reason. It has
  happened once (a duplicate `let`), and it cost a release (ADR 0003).
- **"Waiting on me" is a different question from "assigned to me", and only
  search answers it.** `GET /issues` has no filter for it. Search also answers
  in a different shape: `repository_url` instead of a `repository` object, which
  is why `normalizeWorkItem` reads both (ADR 0013).
- **Every list of work items goes through `applyPullRequestState`.** The
  review row did not, so its cards carried no branch names and could not
  know they were stacked. It comes from a different endpoint in a different
  shape (ADR 0013) and was the only list skipping that step (ADR 0020).
- **`stackPositions` counts only the items it is handed, and each list counts
  itself.** The board works its badges out over the board (`state.stackBadges`)
  and the review row over the row: "1 of 2" is the truth about the row in front
  of the reader, and counting a third they were not asked to review would be a
  badge about somebody else's screen. The light is worked out list by list too
  (`stackLights`), so it always lights the stack the badge names. Do not move it
  back to one pass over the whole screen: one pull request that targets a branch
  in the other list then joins two stacks, and a hover lights every stacked card
  on the page (ADR 0020, ADR 0027).
- **A reference to another item carries `data-points-at`, and a card carries
  `data-key`.** One listener ties them together and lights the card a pill, a
  child's row or a link line names. Both names are set in one file and read in
  another, so a test pins them (ADR 0035).
- **A stack badge goes on the pull request's own card, and the light goes on
  the card the reader points at.** A pull request nested under its issue carries
  the badge there; the issue card around it takes the light, because in a column
  that outer card is the one under the pointer (ADR 0020, ADR 0027).
- **The review row defaults to the oldest first**, while the board defaults to
  the newest. A review waiting three weeks is the one to clear, and newest-first
  buries it. `reviewSortId` holds that one rule.
- **A note box exists only where a note does**, or where the reader asked for
  one from the menu this visit. An empty box on every card is forty invitations
  to write something nobody wanted to write, and it is the tallest thing on a
  card (ADR 0014). Which empty boxes are open is held in memory, never saved.
  A box that is empty when the reader leaves it is removed on `blur`, never on
  the keystroke that emptied it; `invariants.test.js` pins that.
- **The card menu is a `popover`, and it has to be.** `.columns` scrolls
  sideways, so `overflow-x: auto` clips anything positioned inside a card. Only
  the top layer escapes it (ADR 0012).
- **Let `popovertarget` open a popover; never `showPopover()` from a click
  handler.** The same click then reaches the page and the browser
  light-dismisses the menu it just opened. It flashes and closes, and nothing
  errors.
- **A submenu must be nested inside its menu in the DOM.** Two auto popovers
  that are not nested are unrelated, so opening the second closes the first.
- **A word `titles.js` does not know is left in the title, word for word.** The
  prefix is stripped only when the board recognises the type, so "Note: the rate
  limit is 5000 an hour" keeps every word. Never guess a type from a title with
  no colon: "Fix the thing" is a fix and "Fixture loading is slow" is not, and
  nothing in the string tells them apart (ADR 0021).
- **`cardMenu.cardMenuRows` decides which rows the menu offers, and nothing
  else does.** Add note on every card, Move to on a card that sits in a
  column, and one row per line the reader wrote in Settings that this card can
  fill and that is offered in the part of the
  board the card is drawn in (ADR 0031), the priorities it is not in
  (ADR 0044), and whether it wears the moved-by-hand dot (ADR 0046). The first three answers were
  three conditions written into `app.js` one at a time, and the newest of them
  quietly stopped a note being addable anywhere but the columns (ADR 0022).
- **A note is filed under the item's node id, so it belongs to the work and not
  to the place the card is drawn.** A review card and a nested pull request take
  one exactly like a column card does. Do not hide the box by where the card
  sits; that rule existed, in CSS, and it was wrong (ADR 0022).
- **A card knows the part of the board it is drawn in, through the `area`
  option of `buildWorkItemCard`.** A copy line limited to "To do" reads it.
  The review row passes `REVIEW_ROW_ID`, a column passes its id, and a nested
  pull request takes its issue's column. A new place that draws a card with a
  menu must pass one too, or it offers only the lines meant for everywhere
  (ADR 0031).
- **"Copy branch name" is a line, not a fixed menu row.** It is the one line
  a new board starts with (`copyActions.STARTING_ACTIONS`), read in by
  `withStartingActions` and written to `board.json` only once the reader edits
  or removes it. Never add the fixed row back: the branch would show twice.
  The id `branch-name` is permanent, because a removed line is a record under
  it; `invariants.test.js` pins both (ADR 0031).
- **A copy line can be a link, and the board encodes nothing in it.** The
  example that opens a Claude Code cloud session
  (`claude.ai/code/new?q=...&repo={REPO}`) works because `{N}` and `{REPO}`
  need no encoding and the fixed text is encoded by hand. A raw `#` ends the
  query and drops the number. Tested on 2026-10-26: `q` and `repo` work, and
  an `environment` parameter does nothing, so the environment and the
  organisation are whatever claude.ai has selected (ADR 0031).
- **The order of the copy lines is a `position` on each line, never one list
  of ids.** A list is one record, so two devices that each move a line would
  keep only one move. A line never moved sorts by `createdAt`, read as
  milliseconds, on the same scale as a position. Never compare the two as
  strings or as list indexes. `moveCopyAction` writes one line per move
  (ADR 0031).
- **A nested pull request card carries a menu, with no move in it.** It travels
  in its issue's column, so the move would write to the document and change
  nothing on screen. Copying its branch does mean something, which is why it has
  a menu at all (ADR 0021).
- **GitHub never clears `reviewDecision`.** A pull request that had changes
  requested keeps that verdict after the author does the work and asks the same
  reviewer to look again, and GitHub shows both at once: the red "Changes
  requested" badge and "Awaiting requested review from <name>". So the verdict
  alone cannot say whose turn it is. `askedToLookAgain` answers that, from
  `latestOpinionatedReviews` set beside `reviewRequests`, and **every** reviewer
  who asked for changes must be in the request list, not just one (ADR 0011).
- **`REVIEW_REQUIRED` is not a review request.** It is the branch rule saying
  the repository wants a review before a merge, so every open pull request in
  such a repository answers it, including one nobody has looked at. Only
  `reviewRequests.totalCount` says a person was asked. The first version of the
  column rules read it the other way and "Awaiting review" collected every
  fresh pull request (ADR 0011).
- **The board asks GitHub twice: once for open work, once for what closed
  today.** `state=open` is why "Done" was empty for so long: a merged pull
  request is closed, so it never arrived (ADR 0017). Keep the second call
  narrow. Measured on the real account: 13 items close in a day, 43 in three
  days, over 100 in a week, against about 16 open cards.
- **`since` on `/issues` filters on when a thing was last touched, not on
  when it closed.** The answer holds work closed months ago that somebody
  commented on this morning, so `finishedBetween` has to narrow it at both
  ends. Drop that filter and the last column fills with last year's work; drop
  the far end and "Done yesterday" also shows today (ADR 0034).
- **The last column is a range, and only `doneRange.js` says where a day
  starts.** The range travels in the link, so its written forms are permanent,
  exactly like a sort id. Changing it asks GitHub again, because the range is
  the window in the call (ADR 0034).
- **`finishedAt` is the one answer to "did this land?"** A pull request is
  finished when it merged, an issue when it closed, and a pull request closed
  without merging is never finished. REST carries `merged_at` inside
  `pull_request`, so no GraphQL call is needed to tell them apart.
- **The last column is the one the reader's order does not decide.** It
  is a log, not a queue, so it reads newest first; `groupIntoColumns` does
  that one reorder and nothing else (ADR 0017).
- **A column is computed, never maintained.** The rules read what GitHub
  already knows, and the order of the checks in `automaticColumn` is the whole
  decision: merged beats everything, and anything that wants the author beats
  an approval. A pull request closed without merging counts for nothing
  (ADR 0011).
- **An issue with several open pull requests reads the one furthest along.**
  A verdict beats a reviewer asked, which beats nobody asked, which beats a
  draft; GitHub's order breaks a tie. Reading the first open one left an issue
  in "Awaiting review" while its approved, conflicting pull request waited on
  the author. `pullRequestFor` holds the rule for the column and the faces
  alike (ADR 0011, ADR 0028).
- **"Needs attention" keeps the id `needs-changes`.** The column grew from
  reviews alone to everything that waits on the author, and only the label
  changed: the id is written into `board.json` the moment a card is moved by
  hand, so renaming it would strand every card already moved there (ADR 0011).
- **`mergeable: "UNKNOWN"` is not "fine".** GitHub works that field out only
  when somebody asks for it, so the first answer for a quiet pull request says
  nothing. Only `CONFLICTING` is a conflict. In the same way, a pull request
  with no checks has no `statusCheckRollup`, which is not a pass (ADR 0011).
- **`includeClosedPrs` must stay true in the relationship query.** A merged pull
  request is a closed one, so leaving it out hides exactly the work that belongs
  in "Done".
- **`latestOpinionatedReviews` and `requestedReviewer` must stay in the
  relationship query.** Trim either and `askedAgain` is false on every card:
  nothing errors, every test that builds its own answer stays green, and
  answered work sits in "Needs attention" for ever. A test pins both names.
- **A column id is written into `board.json`** the moment a card is moved by
  hand, so it is as permanent as a storage key. The reader's move always beats
  the rule, and "Hand back to the rules" hands it back.
- **`[hidden]` needs the `!important` rule at the top of `style.css`.** The
  browser hides `[hidden]` with a rule of its own, and any author rule setting
  `display` beats it. This page sets `display` on buttons, filter groups and
  callouts, so without that line they ignore `hidden` and sit on screen with
  nothing in them, and nothing errors. A test pins the rule.
- **Never read a relationship out of a description.** `Closes #123` in a
  pull request body is a guess: it misses links made through GitHub's sidebar,
  misses other spellings, and invents links from any sentence with a number in
  it. Ask GraphQL for `parent`, `blockedBy` and `closedByPullRequestsReferences`
  instead. A test fails on `closes #` appearing in any module (ADR 0010).
- **Relationships are fetched with the token that returned those items**, in one
  batched GraphQL call, or two when a child needs asking about, and are never
  saved to `board.json`: they are GitHub's data, not the reader's.
- **Only an open blocker blocks.** A closed one is history, and counting it
  would leave half the board marked "Blocked" for ever.
- **The blocking filter is the one filter that reads `state.links`, not the
  item.** `filterWorkItems` and `filterMenus` take the links in the same
  object as the chosen values, which is why `app.js` hands them `state`
  whole. A pull request takes the blocked state of an issue it closes, or
  "Not blocked" would leave it alone on the board (ADR 0052).
- **GraphQL answers 200 with an `errors` array** when part of a query fails,
  unlike every REST path in `gateway.js`. Keep the nodes that came back.
- **Nothing tells you which owner a token is scoped to.** `GET /user/repos`
  looks like it does and does not: it lists what the **person** is affiliated
  with, as far as the token can see, one page at a time, so two different tokens
  come back with overlapping owners and the same capped count. The reader names
  a token; the board only suggests a name from where it found work, and shows
  the token masked so a row can be matched against GitHub's own list (ADR 0007).
- **A token waiting for an organisation's approval looks exactly like a token
  with nothing to do.** Every call answers 200 with nothing in it, and GitHub
  has no call that says "pending" or names the organisation. The one tell is
  that it reaches no private repository, so `inspectToken` asks that of a token
  that found nothing, and the reader types the organisation when the public
  list is empty. Keep the sentence a "may": a public-only token answers the
  same way (ADR 0041).
- **Settings copies a token and never prints one on request.** GitHub shows a
  token once, so this browser holds the only copy (ADR 0015). `Copy` is the one
  control, and the warning dialog comes first. The token reaches the screen
  only through `revealToken`, which just one caller uses: the way out when the
  browser refused the clipboard, as a `file://` page always does. Do not add a
  button for it; one was built and taken out. Printing a token is no less safe
  than storing it (the same script reads either), but a token on screen is a
  token in a screen share.
- **A backup carries the token and the reader's name for it, nothing else.**
  Owners and counts are facts the board discovered, and they
  are stale the moment they are written down. **Never write a backup into
  `board.json`**: that puts a live credential in a GitHub repository and in
  its history. A test in `invariants.test.js` fails on it.
- **One box takes a token or a backup**, on the welcome screen and on the
  add-token screen. Text starting with `{` is always read as a backup, never
  tried as a token: a blob that was cut short must report itself, not come
  back as GitHub's complaint about a bad credential.
- **There are four views: one way in, and one way back from each.** Board,
  Settings, `add-token` and `cleanup`. The masthead's "Settings" button shows
  on the board only; `#view-back`, the first thing in `<main>`, goes settings
  -> board, and add-token or cleanup -> settings, because that is where each was
  opened from (ADR 0018, ADR 0043). Settings opens on the section the
  sub-screen came from (`parentSection`, ADR 0048).
  A view name travels in the address bar, so it is as permanent as a sort id.
- **Settings is five sections, and the open one is `section=` in the link.**
  A section id is permanent, like a view name. It is a parameter and not a new
  view, so `?view=settings` links still work. Only one pane is drawn; every
  pane starts `hidden` in `index.html` (ADR 0048).
- **The permission checks and the cloud panel refresh run per section.**
  `showSettingsSection` runs `checkEveryToken` for `tokens` only and
  `cloudPanel.refresh` for `storage` only. Moving either back into `showView`
  makes every visit to Settings spend GitHub calls; `invariants.test.js`
  pins the first (ADR 0048).
- **The Settings search reads `SETTINGS_ENTRIES`, never the page.** A new
  setting needs an entry there and a `data-setting="<id>"` on its row in
  `index.html`; `invariants.test.js` fails when the two disagree. The search
  announces only the count, from a status line that is on the page from the
  start (ADR 0048).
- **Five columns fill the window on purpose.** `grid-auto-columns` is the
  window less the gaps, split by `--columns-in-view`, so "Done" is the one that
  scrolls. `app.js` lowers that number through `fitColumns` when the reader
  hides columns. The `max(17rem, ...)` half of it is what keeps a phone usable;
  drop it and a column becomes 80 pixels wide (ADR 0018).
- **The columns do not scroll sideways while the board reads.** On a wide
  screen, `.columns[aria-busy="true"]` sets `overflow-x: hidden`, so no scroll
  bar sits under the placeholders. `connectAll` removes `aria-busy` when the
  real cards land, and the bar comes back. Never leave `aria-busy` set after a
  read, or the reader cannot reach "Done".
- **`.issues` sets `grid-template-columns: minmax(0, 1fr)`, and every pill on a
  card may break.** A grid track with no size grows to the widest thing that
  cannot wrap, so one long label on one card pushed every card in that column
  over the next column. The review row is an `.issues` list that flows
  sideways, so `.issues.reviews-list` resets it to `none`: that one track
  became the row's first column, a sliver that stretched every card in the row
  hundreds of pixels tall. `invariants.test.js` pins all three.
- **The review row's room for a lifted card lives in `.reviews
  .issues.reviews-list`, after `.issues` and `.reviews .issues`.** Both of
  those reset the padding and the top margin. With the room on
  `.reviews-list` alone, they won, and a hovered stacked card lost its top
  border to the row's scroll clip. `invariants.test.js` pins the order.
- **A hidden part is dropped in three places in `app.js`, and each one must
  stay.** `renderLoading` (no placeholder), the areas handed to `countBoard`
  (no share of the tab number), and the columns drawn in `renderBoard`. Miss
  one and nothing fails: a hidden column flashes in while the board reads, or
  the tab counts work the reader cannot see (ADR 0024).
- **A nested pull request card hides its repository behind a hover.** It sits
  inside the card of the issue that already names it. Only the nested card
  does: `buildWorkItemCard(item, { compact: true })` (ADR 0018).
- **Every check row carries the `id` of the `CONNECTION_CHECKS` entry it
  answers**, never matched by its label, which is wording and changes.
  `CONNECTION_CHECKS` here holds only `identity` and `issues`: the notes badge
  is the shared cloud storage's own check now, driven by `cloudMessages.describeSync`
  over the checks the store runs (ADR 0019, root ADR 0016).
- **The connection checks live folded inside the token they are about**, not
  in one list. `summariseChecks` writes the shut line and names a single
  failure rather than counting it. A one-off message goes to a notice line in
  the screen that raised it (`settings-notice`, `add-token-notice`).
- **`renderLoading` must be changed whenever a list in Settings is.** It
  wrote placeholders into the check list after that list was removed, threw,
  and left the board stuck on "Reading GitHub..." with every test green. That
  is three times now that an `app.js` change was caught by opening the page
  and not by the suite.
- **The masthead sits outside `.page`, so it spans the window on every screen,
  and it scrolls with the page.** The page below it stays centred at reading
  width. The back button is the only way back from a screen (ADR 0008). The
  masthead was sticky while settings was about twice the
  height of a window; the token guide moved out (ADR 0018), settings shrank to
  about one screen, and the stickiness went with the reason for it (ADR 0023).
  The add-token screen is the one still longer than a window, and it carries its
  own Cancel at the end of the last step. Measure before adding a second exit or
  putting the stickiness back: board 983, add a token 2110, in a window of 898. Settings was 1067 as one
  screen. It is five sections now, from 899 to 2009 each, and Cloud storage is
  the long one (ADR 0023, ADR 0048).
- **The order lives in the masthead**, beside the way to Settings, and is
  hidden on the screens it does not govern (ADR 0023).
- **A board placeholder is the real part in grey, never a free-standing
  bar.** `buildGhost` in `app.js` builds the same element with the same
  classes, and `.skeleton-ghost` hides its words and paints it grey. Build a
  new board placeholder the same way, and draw for real what the board knows
  before GitHub answers (a column's name and colour, a switch's fixed words).
  The shape comes from `readLastCounts`, which also keeps lists of names (the
  filter menus, the review row's people) and per-column keys
  (`column:<id>`, `labels:<id>`, `fields:<id>`). A new remembered key is
  written in the one `saveLastCounts` call in `connectAll` (ADR 0004).
- **A placeholder mirrors the row it replaces, line for line.** A token row is
  a label, a name box, two lines of facts and its buttons, so its placeholder
  is too (`buildSkeletonTokenRow`). Two bars appended
  to a plain `div` render as one line with no gap, which is what the first
  version did: give the container `.token-lines` (ADR 0004).
- **The board's status line is a snackbar, and only a passing line leaves on
  its own.** `setStatus(text, { passing: true })` is for a line about something
  the reader just did ("Copied ...", "Note removed ...", "Token removed ..."); it goes after
  `snackbarHoldMs`. A new action whose result is not plain at the pointer
  (a copy, a removal, a card that moves out of sight) confirms itself this
  way, with its words in `messages.js`; never repeat a token in the line. The
  snackbar sits outside every view, so it speaks on every screen. Add `action` (`{ passing, action }`) for a line with one press, such as the "Undo" on a removed note. Call it without `passing` for a line that is still true
  (a read under way, a save that does not get through): that one stays until
  the next `setStatus` replaces it. Mark a still-true line as passing and the
  warning vanishes while the fault is still there (ADR 0004). Give that line an
  `owner` (`"read"`, `"save"`) and take it back with `clearStatus(owner)`, never
  with `setStatus("")`: a blind clear wiped "Note removed ... Undo" when the
  save it caused succeeded.
- **A read that another read replaced writes nothing.** `connectAll` takes a
  number from `readTurn` and compares it after the wait. A new range, a removed
  token and a sign-out all start over while a read is out, and the old read can
  end last. Write no answer of the read before that comparison.
- **A quiet read never calls `showView`.** That function proves every permission
  on the tokens section and asks about every note on the cleanup, so each
  scheduled read paid for both (ADR 0025, ADR 0043, ADR 0048).
- **A read writes back only `owners` and `itemCount` of a token.** The rest of
  the entry is as old as the start of the read, so a whole write undid a name
  typed in the meantime.
- **Change a copy line with `editCopyAction`, never with a spread of the line
  that the row was drawn with.** The row stays on the page while the reader
  types, so its copy is one edit behind (ADR 0031).
- **A lane's colour is a wash and a heading shade, never an outline.** The
  heading shade is `color-mix` of the tint with `--foreground`, which is what
  makes one rule work on both themes. Putting an outline back round each lane
  undoes ADR 0024's decision, not just a style (ADR 0024).
- **Build a screen from the five parts** (`.button` and its variants, `.input`,
  `.card`, `.badge`, `.tooltip`), and give any new interactive part a hover, a
  press and a focus-visible state. `invariants.test.js` fails when a
  `.button-*` variant has no `:hover`.
- **A new GitHub call that needs new access means one edit: add an entry to
  `REQUIRED_PERMISSIONS` in `permissions.js`.** The setup guide, the README
  check and the prompt that tells existing readers to widen their token all
  follow from it. Never write a permission into `index.html` or `README.md` by
  hand; `invariants.test.js` fails when you do (ADR 0005).
- **Never write a count of generated items in prose.** The page said "set these
  three" and the generated permission list grew to four on the next change. Say
  "each of these" instead; the list is the count.
- **The setup guide cannot prefill a fine-grained token form.** GitHub supports
  prefilled links for classic tokens only. The guide lists the permissions
  instead, and `githubErrors.js` names the missing one when a call fails.

## Tests

Every module marked "Pure" has a sibling `*.test.js`. `app.js` and `gateway.js`
have none by design: anything in them worth a test belongs in a pure module.

```bash
cd web-projects/github-work-board && bun test
```

A green suite does not prove the page loads: nothing here executes `app.js`.
After a change to `app.js` or `gateway.js`, open the page and read the console
before calling it done.

**The browser pane keeps old modules in its cache, and a hard reload does not
always clear them.** A fresh `app.js` that imports a name from a stale
`messages.js` fails to load, and the page looks broken when the code is not.
Check `performance.getEntriesByType("resource")` for a `transferSize` of 0, and
`fetch` each changed file with `{ cache: "reload" }` before the reload.

## Architecture Decision Records

| ADR | Topic |
|---|---|
| [0001](adr/0001-the-token-lives-in-this-browser.md) | The token lives in this browser, and the page says so |
| [0002](adr/0002-merge-record-by-record-not-file-by-file.md) | Merge record by record, and let the remote side win a tie |
| [0003](adr/0003-tests-that-guard-decisions-not-only-behaviour.md) | Tests that guard decisions, not only behaviour |
| [0004](adr/0004-one-set-of-parts-in-the-shape-shadcn-uses.md) | One set of parts, in the shape shadcn/ui uses |
| [0005](adr/0005-the-permission-list-lives-in-the-code.md) | The permission list lives in the code, and the page asks for a wider token |
| [0006](adr/0006-one-list-of-work-items-and-the-order-lives-in-the-link.md) | One list of work items, and the chosen order lives in the link |
| [0007](adr/0007-one-token-per-owner-and-an-empty-board-explains-itself.md) | One token per owner, and an empty board that explains itself |
| [0008](adr/0008-settings-is-a-view-and-the-token-guide-is-written-once.md) | Settings is a view in the link, and the token guide is written once |
| [0009](adr/0009-filters-widen-within-a-kind-and-narrow-across-kinds.md) | Filters widen within one kind and narrow across kinds |
| [0010](adr/0010-relationships-come-from-githubs-graph.md) | Relationships come from GitHub's graph, batched per token |
| [0011](adr/0011-columns-are-read-from-github-and-overridden-by-hand.md) | Columns are read from GitHub, and overridden by hand |
| [0012](adr/0012-the-card-menu-lives-in-the-top-layer.md) | The card menu lives in the top layer, and one menu serves the board |
| [0013](adr/0013-work-waiting-on-you-is-a-row-above-the-board.md) | Work waiting on you is a row above the board, not a column in it |
| [0014](adr/0014-a-note-box-appears-only-when-there-is-a-note.md) | A note box appears only when there is a note |
| [0015](adr/0015-settings-hands-the-token-back.md) | Settings hands the token back, behind one warning |
| [0016](adr/0016-the-smart-order-puts-a-stack-in-merge-order.md) | The smart order is oldest first, with each stack in merge order |
| [0017](adr/0017-done-is-today-and-the-board-asks-a-second-question.md) | "Done" is today, and it takes a second question |
| [0018](adr/0018-five-columns-two-headings-and-a-screen-for-adding-a-token.md) | Five columns, two headings, and a screen for adding a token |
| [0019](adr/0019-the-notes-say-whether-they-are-getting-through.md) | The notes say whether they are getting through |
| [0020](adr/0020-a-review-card-says-which-stack-it-is-in.md) | A card says which stack it is in, and where |
| [0021](adr/0021-a-title-is-split-and-a-branch-is-one-tap-away.md) | A title is split from the change it announces, and a branch is one tap away |
| [0022](adr/0022-a-note-belongs-to-the-work-not-to-the-card.md) | A note belongs to the work, not to the place the card sits |
| [0023](adr/0023-the-order-goes-to-the-top-and-the-header-scrolls-away.md) | The order goes to the top, and the header scrolls away |
| [0024](adr/0024-how-the-board-looks-is-the-readers-and-travels-with-them.md) | How the board looks is the reader's, and travels with them |
| [0025](adr/0025-the-board-asks-again-on-a-schedule-this-browser-keeps.md) | The board asks again on a schedule this browser keeps |
| [0026](adr/0026-work-the-reader-pushed-down-sinks-and-takes-its-stack-with-it.md) | Work the reader pushed down sinks, and takes what waits on it |
| [0027](adr/0027-a-stack-lights-up-and-its-number-says-what-it-is.md) | A stack lights up, and its number says which pull request it is |
| [0028](adr/0028-a-card-shows-the-people-and-which-people-depends-on-the-list.md) | A card shows the people, and which people depends on the list |
| [0029](adr/0029-a-button-that-asks-now-and-says-when-it-last-did.md) | A button that asks now, and says when it last did |
| [0030](adr/0030-the-tab-carries-the-number-and-the-reader-decides-what-it-counts.md) | The tab carries the number, and the reader decides what it counts |
| [0031](adr/0031-a-line-you-copy-from-a-card-is-written-by-the-reader.md) | A line you copy from a card is written by the reader |
| [0032](adr/0032-the-children-read-by-what-wants-a-person.md) | The children are a row of pills, and the list is one press away |
| [0033](adr/0033-the-board-draws-its-own-tooltip.md) | The board draws its own tooltip |
| [0034](adr/0034-the-last-column-takes-a-range-of-days.md) | The last column takes a range of days, and the range is in the link |
| [0035](adr/0035-a-reference-lights-the-card-it-names.md) | A reference lights the card it names |
| [0036](adr/0036-the-page-starts-on-a-start-up-screen.md) | The page starts on a start-up screen, and every other screen starts hidden |
| [0037](adr/0037-a-dot-says-how-the-checks-are-going.md) | A dot says how the checks are going, read from the Actions API |
| [0038](adr/0038-a-search-hides-cards-and-nothing-else.md) | A search hides cards and nothing else |
| [0039](adr/0039-a-thin-bar-says-how-far-the-read-has-gone.md) | A thin bar says how far the read has gone |
| [0040](adr/0040-the-tokens-and-their-first-calls-are-asked-together.md) | The tokens, and their first calls, are asked together |
| [0041](adr/0041-a-token-that-finds-nothing-may-wait-for-approval.md) | A token that finds nothing may wait for approval, and the board says where to approve it |
| [0042](adr/0042-a-review-you-started-comes-before-a-new-one.md) | A review you started comes before a new one |
| [0043](adr/0043-the-cleanup-suggests-notes-on-finished-work.md) | The cleanup suggests the notes on finished work, and deletes nothing it cannot prove |
| [0044](adr/0044-work-the-reader-raised-climbs-and-wears-a-flame.md) | Work the reader raised climbs with its stack, and wears a flame |
| [0045](adr/0045-a-milestone-is-a-pill-with-a-link-and-a-filter.md) | A milestone is a pill with a link half and a filter half |
| [0046](adr/0046-the-menu-speaks-in-icons-and-a-moved-card-wears-a-dot.md) | The menu speaks in icons, and a card moved by hand wears a dot |
| [0047](adr/0047-issue-fields-come-free-and-the-reader-chooses-what-a-card-shows.md) | Issue fields come free with each issue, and the reader chooses what a card shows |
| [0048](adr/0048-settings-is-split-into-sections-and-the-section-is-in-the-link.md) | Settings is split into sections, the section is in the link, and a search finds any setting |
| [0049](adr/0049-the-filters-are-one-bar-a-kind-switch-and-one-menu-per-filter.md) | The filters are one bar, a kind switch and one menu per filter |
| [0050](adr/0050-a-blocker-reads-before-the-work-it-blocks.md) | A blocker reads before the work it blocks, and the one that holds up most reads first |
| [0051](adr/0051-the-projects-are-a-pill-and-their-permission-is-optional.md) | The projects are a pill and a filter, and their permission is optional |
| [0052](adr/0052-the-blocking-filter-reads-githubs-links.md) | The blocking filter reads GitHub's links, and "Not blocked" hides what nobody can start |
| [0053](adr/0053-approved-work-is-read-from-the-latest-verdicts.md) | Approved work is read from the latest verdicts, and the review row can hide it |
| [0054](adr/0054-an-issue-and-its-pull-request-pass-the-filters-together.md) | An issue and its pull request pass the filters together |
| [0055](adr/0055-the-board-sorts-by-an-issue-field-over-the-smart-order.md) | The board sorts by an issue field, in groups laid over the smart order |
| [0056](adr/0056-a-failed-read-keeps-the-last-good-answer.md) | A failed read keeps the last good answer |

## What is not built yet

Connecting with several tokens, the one list of issues and pull requests,
private notes, sorting, the filters and the settings screen are built.
Still to come, roughly in this order: dragging a card instead of choosing its
column from a dropdown, custom tags, and a "what's next" queue, which the
blocked marking and the columns now make answerable. Every new view state goes in the address bar
beside `view`, `section`, `sort`, `by`, `reversed`, `kind`, `owner`, `repo`, `label`, `milestone`, `project`, `field`, `blocking`, `assignee`, `reviewer`, `reviews` and `approved`, and the tokens never do.
The find box is the one exception, on purpose (ADR 0038).
