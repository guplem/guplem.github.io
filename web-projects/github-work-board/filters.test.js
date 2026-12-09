import { describe, expect, test } from "bun:test";
import {
  BLOCKING_FILTERS,
  DEFAULT_KIND,
  DEFAULT_REVIEW_APPROVALS,
  DEFAULT_REVIEW_DRAFTS,
  REVIEW_APPROVAL_FILTERS,
  REVIEW_DRAFT_FILTERS,
  filterReviewApprovals,
  filterReviewDrafts,
  readReviewApprovals,
  readReviewDrafts,
  KIND_FILTERS,
  activeFilterCount,
  availableAssignees,
  boardFilterCount,
  filterMenus,
  availableLabels,
  availableMilestones,
  availableOwners,
  availableProjects,
  availableRepositories,
  availableReviewers,
  blockingStates,
  filterByPerson,
  filterWorkItems,
  filterBoardItems,
  labelFilterTip,
  ownerOf,
  readKind,
  repositoryFilterTip,
  toggleInList,
} from "./filters.js";
import { normalizeRelationships } from "./relationships.js";

const item = (over = {}) => ({
  key: "k",
  kind: "issue",
  number: 1,
  title: "a title",
  repository: "me/alpha",
  labels: [],
  ...over,
});

const ISSUE = item({ key: "i", kind: "issue", repository: "me/alpha", labels: [{ name: "bug", color: "" }] });
const PULL = item({ key: "p", kind: "pull-request", repository: "me/beta", labels: [{ name: "chore", color: "" }] });
const BOTH = item({
  key: "b",
  kind: "issue",
  repository: "me/beta",
  labels: [
    { name: "bug", color: "" },
    { name: "urgent", color: "" },
  ],
});

const keys = (list) => list.map((one) => one.key);

describe("KIND_FILTERS", () => {
  test("every kind has a unique id and a label for the button", () => {
    const ids = KIND_FILTERS.map((one) => one.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const kind of KIND_FILTERS) expect(kind.label.length).toBeGreaterThan(0);
  });

  test("the default shows everything", () => {
    expect(DEFAULT_KIND).toBe("all");
    expect(KIND_FILTERS.map((one) => one.id)).toContain(DEFAULT_KIND);
  });
});

describe("readKind", () => {
  test("keeps a kind the page knows", () => {
    expect(readKind("pull-request")).toBe("pull-request");
  });

  // The kind arrives from the address bar, where anybody can type anything.
  test("falls back to the default for anything else", () => {
    expect(readKind("issues")).toBe(DEFAULT_KIND);
    expect(readKind(null)).toBe(DEFAULT_KIND);
    expect(readKind(7)).toBe(DEFAULT_KIND);
  });
});

describe("filterWorkItems", () => {
  const all = [ISSUE, PULL, BOTH];

  test("with nothing chosen, nothing is hidden", () => {
    expect(keys(filterWorkItems(all, {}))).toEqual(["i", "p", "b"]);
    expect(keys(filterWorkItems(all, { kind: "all", repositories: [], labels: [] }))).toEqual(["i", "p", "b"]);
  });

  test("by kind", () => {
    expect(keys(filterWorkItems(all, { kind: "issue" }))).toEqual(["i", "b"]);
    expect(keys(filterWorkItems(all, { kind: "pull-request" }))).toEqual(["p"]);
  });

  test("by repository, keeping anything in any chosen repository", () => {
    expect(keys(filterWorkItems(all, { repositories: ["me/beta"] }))).toEqual(["p", "b"]);
    expect(keys(filterWorkItems(all, { repositories: ["me/alpha", "me/beta"] }))).toEqual(["i", "p", "b"]);
  });

  // Two labels chosen means "either of these", not "both of these". Somebody
  // narrowing a board wants to widen the net, not empty it.
  test("by label, keeping anything carrying any chosen label", () => {
    expect(keys(filterWorkItems(all, { labels: ["bug"] }))).toEqual(["i", "b"]);
    expect(keys(filterWorkItems(all, { labels: ["bug", "chore"] }))).toEqual(["i", "p", "b"]);
    expect(keys(filterWorkItems(all, { labels: ["urgent"] }))).toEqual(["b"]);
  });

  // Across the kinds of filter it is the other way round: each one narrows.
  test("two kinds of filter together narrow the list", () => {
    expect(keys(filterWorkItems(all, { kind: "issue", repositories: ["me/beta"] }))).toEqual(["b"]);
    expect(keys(filterWorkItems(all, { kind: "issue", labels: ["chore"] }))).toEqual([]);
  });

  test("a chosen repository or label that nothing carries empties the list", () => {
    expect(filterWorkItems(all, { repositories: ["me/gone"] })).toEqual([]);
    expect(filterWorkItems(all, { labels: ["nope"] })).toEqual([]);
  });

  test("does not reorder or change the list it was given", () => {
    const list = [...all];
    filterWorkItems(list, { kind: "issue" });
    expect(keys(list)).toEqual(["i", "p", "b"]);
  });

  test("survives being handed something that is not a list", () => {
    expect(filterWorkItems(null, { kind: "issue" })).toEqual([]);
    expect(filterWorkItems(undefined, {})).toEqual([]);
  });
});

describe("availableRepositories and availableLabels", () => {
  test("offer each one once, in a readable order", () => {
    expect(availableRepositories([PULL, ISSUE, BOTH])).toEqual(["me/alpha", "me/beta"]);
    expect(availableLabels([PULL, ISSUE, BOTH])).toEqual(["bug", "chore", "urgent"]);
  });

  test("ignore an item with nothing to offer", () => {
    expect(availableRepositories([item({ repository: "" })])).toEqual([]);
    expect(availableLabels([item({ labels: [] })])).toEqual([]);
    expect(availableLabels(null)).toEqual([]);
    expect(availableRepositories(null)).toEqual([]);
  });
});

describe("by project", () => {
  const inProjects = (key, repository, ...titles) =>
    item({ key, repository, projects: titles.map((title) => ({ title, url: "" })) });
  const BOARD_A = inProjects("a", "me/alpha", "Iteration board");
  const BOTH = inProjects("b", "me/beta", "Iteration board", "Roadmap");
  const ROADMAP = inProjects("r", "me/alpha", "Roadmap");
  const NONE = inProjects("n", "me/alpha");
  const all = [BOARD_A, BOTH, ROADMAP, NONE];

  // A project is chosen by its name, like a milestone (ADR 0045, ADR 0051).
  test("keeps the work in the chosen project, in every repository", () => {
    expect(keys(filterWorkItems(all, { projects: ["Iteration board"] }))).toEqual(["a", "b"]);
  });

  // Within one kind the chosen values widen (ADR 0009).
  test("two projects means either", () => {
    expect(keys(filterWorkItems(all, { projects: ["Iteration board", "Roadmap"] }))).toEqual(["a", "b", "r"]);
  });

  // Across kinds each one narrows (ADR 0009).
  test("a project and a repository means both", () => {
    expect(keys(filterWorkItems(all, { projects: ["Roadmap"], repositories: ["me/alpha"] }))).toEqual(["r"]);
  });

  // An item the board never asked about carries no `projects` at all.
  test("work with no projects read is kept until a project is chosen", () => {
    const unknown = item({ key: "u" });
    expect(keys(filterWorkItems([unknown], {}))).toEqual(["u"]);
    expect(keys(filterWorkItems([unknown], { projects: ["Roadmap"] }))).toEqual([]);
  });

  test("offers each project once, in a readable order", () => {
    expect(availableProjects(all)).toEqual(["Iteration board", "Roadmap"]);
    expect(availableProjects([NONE])).toEqual([]);
    expect(availableProjects(null)).toEqual([]);
  });

  test("a project chosen counts as a narrowing", () => {
    expect(activeFilterCount({ projects: ["Roadmap"] })).toBe(1);
    expect(boardFilterCount({ projects: ["Roadmap", "Iteration board"] })).toBe(2);
  });
});

describe("by milestone", () => {
  const inMilestone = (key, repository, title) =>
    item({ key, repository, milestone: title === null ? null : { title, url: "", openCount: 1, closedCount: 1 } });
  const SPRINT_A = inMilestone("a", "me/alpha", "Sprint 12");
  const SPRINT_B = inMilestone("b", "me/beta", "Sprint 12");
  const LAUNCH = inMilestone("l", "me/alpha", "Launch");
  const NONE = inMilestone("n", "me/alpha", null);
  const all = [SPRINT_A, SPRINT_B, LAUNCH, NONE];

  // A milestone is chosen by its name, the way a label is. Two repositories
  // that both name a milestone "Sprint 12" are almost always the same sprint
  // (ADR 0045).
  test("keeps the work in the chosen milestone, in every repository", () => {
    expect(keys(filterWorkItems(all, { milestones: ["Sprint 12"] }))).toEqual(["a", "b"]);
  });

  // Within one kind of filter the chosen values widen (ADR 0009).
  test("two milestones means either", () => {
    expect(keys(filterWorkItems(all, { milestones: ["Sprint 12", "Launch"] }))).toEqual(["a", "b", "l"]);
  });

  // Across kinds each one narrows (ADR 0009).
  test("a milestone and a repository means both", () => {
    expect(keys(filterWorkItems(all, { milestones: ["Sprint 12"], repositories: ["me/beta"] }))).toEqual(["b"]);
  });

  // Each field is a kind of its own, so it narrows like a repository does
  // (ADR 0009, ADR 0047).
  test("a field value narrows the list like any other kind", () => {
    const sized = [
      { key: "x", kind: "issue", repository: "me/a", labels: [], fields: [{ name: "Effort", kind: "number", value: 3 }] },
      { key: "y", kind: "issue", repository: "me/b", labels: [], fields: [{ name: "Effort", kind: "number", value: 3 }] },
      { key: "z", kind: "issue", repository: "me/a", labels: [], fields: [] },
    ];
    expect(keys(filterWorkItems(sized, { fields: ["Effort: 3"] }))).toEqual(["x", "y"]);
    expect(keys(filterWorkItems(sized, { fields: ["Effort: 3"], repositories: ["me/b"] }))).toEqual(["y"]);
  });

  test("no milestone chosen keeps everything, work in none included", () => {
    expect(keys(filterWorkItems(all, { milestones: [] }))).toEqual(["a", "b", "l", "n"]);
  });

  test("offers each milestone once, in a readable order", () => {
    expect(availableMilestones(all)).toEqual(["Launch", "Sprint 12"]);
    expect(availableMilestones([NONE])).toEqual([]);
    expect(availableMilestones(null)).toEqual([]);
  });

  // The "clear" button is the way out of an empty list, so a milestone chosen
  // and nothing else must still show it.
  test("a milestone chosen counts as a narrowing", () => {
    expect(activeFilterCount({ milestones: ["Sprint 12"] })).toBe(1);
    expect(activeFilterCount({ milestones: ["Sprint 12", "Launch"], labels: ["bug"] })).toBe(3);
    expect(activeFilterCount({ fields: ["Effort: 3", "Priority: P1"] })).toBe(2);
  });
});

describe("toggleInList", () => {
  test("adds what is missing and removes what is there", () => {
    expect(toggleInList([], "bug")).toEqual(["bug"]);
    expect(toggleInList(["bug"], "bug")).toEqual([]);
    expect(toggleInList(["bug"], "chore")).toEqual(["bug", "chore"]);
  });

  test("leaves the list it was given alone", () => {
    const list = ["bug"];
    toggleInList(list, "chore");
    expect(list).toEqual(["bug"]);
  });
});

describe("activeFilterCount", () => {
  // The "clear" button appears only when there is something to clear, so this
  // number decides whether the reader sees a way out of an empty list.
  test("counts every narrowing in force", () => {
    expect(activeFilterCount({})).toBe(0);
    expect(activeFilterCount({ kind: "all", repositories: [], labels: [] })).toBe(0);
    expect(activeFilterCount({ kind: "issue" })).toBe(1);
    expect(activeFilterCount({ kind: "issue", repositories: ["a"], labels: ["b", "c"] })).toBe(4);
  });
});

describe("by person", () => {
  const withPeople = (key, field, logins) => ({
    key,
    kind: "pull-request",
    [field]: logins.map((login) => ({ login, name: login, avatarUrl: "" })),
  });
  const keys = (list) => list.map((one) => one.key);

  // Two lists, two questions. The review row asks whose work this is, so it
  // narrows by assignee. The board asks who is in the review, so it narrows by
  // reviewer (ADR 0028).
  test("narrows a list to the work one person is on", () => {
    const row = [
      withPeople("a", "assignees", ["ana"]),
      withPeople("b", "assignees", ["leo"]),
      withPeople("c", "assignees", ["ana", "leo"]),
    ];
    expect(keys(filterByPerson(row, ["ana"], "assignees"))).toEqual(["a", "c"]);
  });

  // The rule every filter here follows: within one kind the values widen
  // (ADR 0009). Two people means either of them, never both.
  test("two people means either of them", () => {
    const row = [
      withPeople("a", "reviewers", ["ana"]),
      withPeople("b", "reviewers", ["leo"]),
      withPeople("c", "reviewers", ["sam"]),
    ];
    expect(keys(filterByPerson(row, ["ana", "leo"], "reviewers"))).toEqual(["a", "b"]);
  });

  test("nobody chosen hides nothing", () => {
    const row = [withPeople("a", "assignees", ["ana"]), withPeople("b", "assignees", [])];
    expect(keys(filterByPerson(row, [], "assignees"))).toEqual(["a", "b"]);
  });

  test("work with nobody on it is hidden once somebody is chosen", () => {
    const row = [withPeople("a", "assignees", ["ana"]), withPeople("b", "assignees", [])];
    expect(keys(filterByPerson(row, ["ana"], "assignees"))).toEqual(["a"]);
  });

  test("does not reorder or change the list it was given", () => {
    const row = [withPeople("a", "assignees", ["ana"]), withPeople("b", "assignees", ["ana"])];
    const out = filterByPerson(row, ["ana"], "assignees");
    expect(out).not.toBe(row);
    expect(keys(row)).toEqual(["a", "b"]);
  });

  test("never throws, whatever it is handed", () => {
    expect(filterByPerson(null, ["ana"], "assignees")).toEqual([]);
    expect(filterByPerson([{ key: "a" }], ["ana"], "assignees")).toEqual([]);
  });
});

describe("who a list can be narrowed by", () => {
  const person = (login) => ({ login, name: login, avatarUrl: "" });

  test("every assignee the row mentions, each once, in name order", () => {
    const row = [
      { assignees: [person("leo"), person("ana")] },
      { assignees: [person("ana")] },
      { assignees: [] },
    ];
    expect(availableAssignees(row).map((one) => one.login)).toEqual(["ana", "leo"]);
  });

  test("every reviewer the board mentions, each once", () => {
    const board = [{ reviewers: [person("sam")] }, { reviewers: [person("sam"), person("ana")] }, {}];
    expect(availableReviewers(board).map((one) => one.login)).toEqual(["ana", "sam"]);
  });

  // The chip needs a picture and a name, so the whole person comes back and
  // not only the login.
  test("each one comes back whole, so a face can be drawn", () => {
    const row = [{ assignees: [{ login: "ana", name: "Ana Diaz", avatarUrl: "u" }] }];
    expect(availableAssignees(row)).toEqual([{ login: "ana", name: "Ana Diaz", avatarUrl: "u" }]);
  });

  test("never throws, whatever it is handed", () => {
    expect(availableAssignees(null)).toEqual([]);
    expect(availableReviewers([null, 7, {}])).toEqual([]);
  });
});

describe("activeFilterCount counts the people too", () => {
  // The "clear" button appears only when something is narrowing the list. A
  // reader who narrowed by a face and nothing else still needs the way out.
  test("a person chosen counts as a narrowing", () => {
    expect(activeFilterCount({ assignees: ["ana"] })).toBe(1);
    expect(activeFilterCount({ reviewers: ["ana", "leo"] })).toBe(2);
    expect(activeFilterCount({ assignees: ["ana"], reviewers: ["leo"], labels: ["bug"] })).toBe(3);
  });

  test("nobody chosen narrows nothing", () => {
    expect(activeFilterCount({})).toBe(0);
    expect(activeFilterCount({ assignees: [], reviewers: [] })).toBe(0);
  });
});

// The filters are one bar: a switch for the kind, and one menu per kind of
// filter. A reader with eight repositories and twenty labels gets four buttons,
// not four rows of chips that push the columns down (ADR 0049).
describe("filterMenus: the menus the filter bar offers", () => {
  // Each option says how much of the list carries it, so the reader can see
  // what a choice will leave before making it.
  test("each option counts the work that carries it", () => {
    const repositories = filterMenus([ISSUE, PULL, BOTH], {}).find((menu) => menu.id === "repository");
    expect(repositories.options.map((one) => [one.key, one.matches])).toEqual([
      ["me/alpha", 1],
      ["me/beta", 2],
    ]);
  });

  // Two choices in one menu widen the board (ADR 0009). The menu says so in
  // its own words, under its list.
  test("each menu says that two choices in it match either", () => {
    const menus = filterMenus([ISSUE, PULL, BOTH], {});
    expect(menus.find((menu) => menu.id === "label").hint).toBe("Two labels match either");
    expect(menus.find((menu) => menu.id === "repository").hint).toBe("Two repositories match either");
  });

  const ana = { login: "ana", name: "Ana Ruiz" };
  const bo = { login: "bo", name: "" };

  test("nothing on the board offers nothing", () => {
    expect(filterMenus([], {})).toEqual([]);
    expect(filterMenus(null, null)).toEqual([]);
  });

  // One repository cannot narrow anything, so it is not offered (ADR 0009).
  test("the repository menu needs two repositories", () => {
    expect(filterMenus([ISSUE], {}).map((menu) => menu.id)).not.toContain("repository");
    expect(filterMenus([ISSUE, PULL], {}).map((menu) => menu.id)).toContain("repository");
  });

  // Once the reader chose one, the menu stays, or there would be no way to
  // see or undo the choice.
  test("a menu the reader chose from stays, even with one choice left", () => {
    const menus = filterMenus([ISSUE], { repositories: ["me/alpha"] });
    expect(menus.find((menu) => menu.id === "repository")?.count).toBe(1);
  });

  test("labels are offered from one, each saying whether it is chosen", () => {
    const labels = filterMenus([ISSUE, BOTH], { labels: ["urgent"] }).find((menu) => menu.id === "label");
    expect(labels.label).toBe("Label");
    expect(labels.options).toEqual([
      { key: "bug", text: "bug", chosen: false, matches: 2 },
      { key: "urgent", text: "urgent", chosen: true, matches: 1 },
    ]);
    expect(labels.count).toBe(1);
  });

  // A reviewer is chosen by login and read by name.
  test("reviewers are chosen by login and named by their name", () => {
    const menus = filterMenus([item({ key: "x", reviewers: [ana] }), item({ key: "y", reviewers: [bo] })], {
      reviewers: ["bo"],
    });
    const reviewers = menus.find((menu) => menu.id === "reviewer");
    expect(reviewers.options).toContainEqual({ key: "ana", text: "Ana Ruiz", chosen: false, matches: 1 });
    expect(reviewers.options).toContainEqual({ key: "bo", text: "bo", chosen: true, matches: 1 });
  });

  test("the menus come in one order: repository, reviewer, label, milestone", () => {
    const menus = filterMenus(
      [
        item({ key: "x", repository: "me/a", labels: [{ name: "bug" }], milestone: { title: "v1" }, reviewers: [ana] }),
        item({ key: "y", repository: "me/b", reviewers: [bo] }),
      ],
      {},
    );
    expect(menus.map((menu) => menu.id)).toEqual(["repository", "reviewer", "label", "milestone"]);
  });

  // The project menu comes after the milestone, and is offered from one
  // project, because one project narrows the work outside it (ADR 0051).
  test("a project menu follows the milestone, offered from one project", () => {
    const menus = filterMenus(
      [
        item({ key: "x", milestone: { title: "v1" }, projects: [{ title: "Board", url: "" }] }),
        item({ key: "y", projects: [] }),
      ],
      { projects: ["Board"] },
    );
    expect(menus.map((menu) => menu.id)).toEqual(["milestone", "project"]);
    const projects = menus.find((menu) => menu.id === "project");
    expect(projects.label).toBe("Project");
    expect(projects.options).toEqual([{ key: "Board", text: "Board", chosen: true, matches: 1 }]);
    expect(projects.count).toBe(1);
  });

  // The board's own count leaves the review row's assignees out: they narrow
  // that row, not the board.
  test("the board's own count leaves the review row's assignees out", () => {
    expect(boardFilterCount({ kind: "all", labels: ["bug"], assignees: ["ana"] })).toBe(1);
    expect(boardFilterCount({ kind: "issue", reviewers: ["bo"] })).toBe(2);
    expect(boardFilterCount({ kind: "all" })).toBe(0);
  });
});

// A label or a repository on a card is a filter chip, like a milestone's name
// (ADR 0045, ADR 0049). The tooltip says what a press does.
describe("the words on a card's filter chips", () => {
  test("a label says it shows only the work with that label, and how to undo it", () => {
    expect(labelFilterTip("bug", false)).toBe("Show only the work labelled bug");
    expect(labelFilterTip("bug", true)).toBe("Show everything again, not only bug");
  });

  test("a repository says it shows only the work in that repository, and how to undo it", () => {
    expect(repositoryFilterTip("me/alpha", false)).toBe("Show only the work in me/alpha");
    expect(repositoryFilterTip("me/alpha", true)).toBe("Show everything again, not only me/alpha");
  });
});

// The reader wants to hide the work nobody can start yet. GitHub's "blocked
// by" links say which that is, and the same links say which work holds up
// other work on the board (ADR 0052).
describe("by blocking", () => {
  const FREE = item({ key: "free" });
  const BLOCKED = item({ key: "blocked" });
  const BLOCKER = item({ key: "blocker" });
  const LONE_PULL = item({ key: "pr", kind: "pull-request" });
  const links = {
    blocked: { blockedBy: [{ id: "blocker", state: "open" }, { id: "gone", state: "closed" }] },
    free: { blockedBy: [{ id: "old", state: "closed" }] },
    // A pull request is as blocked as the issue it would close.
    pr: { closes: [{ id: "blocked", state: "open" }] },
  };
  const list = [FREE, BLOCKED, BLOCKER, LONE_PULL];

  test("the ids are permanent, because a link carries them", () => {
    expect(BLOCKING_FILTERS.map((one) => one.id)).toEqual(["not-blocked", "blocked", "blocking"]);
  });

  test("each item is free, blocked, or holds up other work", () => {
    const states = blockingStates(list, links);
    expect([...states.get("free")]).toEqual(["not-blocked"]);
    expect([...states.get("blocked")]).toEqual(["blocked"]);
    expect([...states.get("blocker")]).toEqual(["not-blocked", "blocking"]);
    expect([...states.get("pr")]).toEqual(["blocked"]);
  });

  test("only an open blocker blocks", () => {
    expect(keys(filterWorkItems(list, { blocking: ["blocked"], links }))).toEqual(["blocked", "pr"]);
  });

  test("'not blocked' hides the work nobody can start", () => {
    expect(keys(filterWorkItems(list, { blocking: ["not-blocked"], links }))).toEqual(["free", "blocker"]);
  });

  test("a blocker that is somebody else's work does not count", () => {
    const states = blockingStates([BLOCKED], links);
    expect([...states.get("blocked")]).toEqual(["blocked"]);
    expect(keys(filterWorkItems([FREE], { blocking: ["blocking"], links }))).toEqual([]);
  });

  test("two states widen, and a state and a kind narrow", () => {
    expect(keys(filterWorkItems(list, { blocking: ["blocked", "blocking"], links }))).toEqual([
      "blocked",
      "blocker",
      "pr",
    ]);
    expect(keys(filterWorkItems(list, { blocking: ["blocked"], kind: "issue", links }))).toEqual(["blocked"]);
  });

  test("an unknown state in a link narrows nothing", () => {
    expect(keys(filterWorkItems(list, { blocking: ["nonsense"], links }))).toEqual(keys(list));
    expect(activeFilterCount({ blocking: ["nonsense"] })).toBe(0);
  });

  test("with no relationships read, everything is free", () => {
    expect(keys(filterWorkItems(list, { blocking: ["not-blocked"] }))).toEqual(keys(list));
  });

  test("a chosen state counts as a narrowing", () => {
    expect(activeFilterCount({ blocking: ["not-blocked", "blocking"] })).toBe(2);
    expect(boardFilterCount({ blocking: ["blocked"] })).toBe(1);
  });

  test("the menu lists the states the board holds, with their counts", () => {
    const menu = filterMenus(list, { links, blocking: ["not-blocked"] }).find((one) => one.id === "blocking");
    expect(menu.label).toBe("Blocking");
    expect(menu.count).toBe(1);
    expect(menu.hint).toBe("Two states match either");
    expect(menu.options).toEqual([
      { key: "not-blocked", text: "Not blocked", chosen: true, matches: 2 },
      { key: "blocked", text: "Blocked", chosen: false, matches: 2 },
      { key: "blocking", text: "Blocks other work", chosen: false, matches: 1 },
    ]);
  });

  test("a board where nothing is blocked offers no menu", () => {
    expect(filterMenus([FREE], { links }).map((one) => one.id)).not.toContain("blocking");
  });

  test("a chosen state stays in the menu, even when nothing carries it", () => {
    const menu = filterMenus([FREE], { links, blocking: ["blocked"] }).find((one) => one.id === "blocking");
    expect(menu.options.map((one) => [one.key, one.matches])).toEqual([
      ["not-blocked", 1],
      ["blocked", 0],
    ]);
  });
});

// The review row can leave out the drafts. A draft says "not ready yet", so a
// reader clearing their reviews may want only the work that asks for them now.
describe("the review row can leave out drafts", () => {
  const ready = { key: "a", kind: "pull-request", isDraft: false };
  const draft = { key: "b", kind: "pull-request", isDraft: true };

  test("shows every pull request by default", () => {
    expect(DEFAULT_REVIEW_DRAFTS).toBe("all");
    expect(filterReviewDrafts([ready, draft], DEFAULT_REVIEW_DRAFTS)).toEqual([ready, draft]);
  });

  test("'ready' leaves out the drafts and keeps the order", () => {
    expect(filterReviewDrafts([draft, ready], "ready")).toEqual([ready]);
  });

  // The choice travels in the link, so an id is never renamed.
  test("these are the choices, and an id is never renamed", () => {
    expect(REVIEW_DRAFT_FILTERS.map((one) => one.id)).toEqual(["all", "ready"]);
  });

  test("an unknown choice reads as the default", () => {
    expect(readReviewDrafts("nonsense")).toBe("all");
    expect(readReviewDrafts(undefined)).toBe("all");
    expect(readReviewDrafts("ready")).toBe("ready");
  });

  // The choice narrows the review row, not the board, so the count on the
  // filter bar leaves it out, exactly like the assignee (ADR 0049).
  test("counts as a filter, but not as one of the board's own", () => {
    expect(activeFilterCount({ reviewDrafts: "ready" })).toBe(1);
    expect(boardFilterCount({ reviewDrafts: "ready" })).toBe(0);
  });
});

// The review row can hide what is already approved: by the reader, to see only
// what still waits on their verdict, or by anybody, to start with the reviews
// nobody has cleared yet.
describe("the review row can leave out approved work", () => {
  const fresh = { key: "a", kind: "pull-request", approvedBy: [] };
  const mine = { key: "b", kind: "pull-request", approvedBy: ["GuPlem"] };
  const theirs = { key: "c", kind: "pull-request", approvedBy: ["ana"] };
  const readers = ["guplem"];

  test("shows every pull request by default", () => {
    expect(DEFAULT_REVIEW_APPROVALS).toBe("all");
    expect(filterReviewApprovals([fresh, mine, theirs], DEFAULT_REVIEW_APPROVALS, readers)).toEqual([fresh, mine, theirs]);
  });

  test("'not-mine' leaves out what the reader approved, in any case of the login", () => {
    expect(filterReviewApprovals([mine, theirs, fresh], "not-mine", readers)).toEqual([theirs, fresh]);
  });

  test("'none' leaves out what anybody approved, and keeps the order", () => {
    expect(filterReviewApprovals([theirs, fresh, mine], "none", readers)).toEqual([fresh]);
  });

  // An item the board knows nothing about yet has no approvals to hide it by.
  test("an item with no approval list stays", () => {
    const bare = { key: "d", kind: "pull-request" };
    expect(filterReviewApprovals([bare], "none", readers)).toEqual([bare]);
    expect(filterReviewApprovals(null, "none", readers)).toEqual([]);
  });

  // The choice travels in the link, so an id is never renamed.
  test("these are the choices, and an id is never renamed", () => {
    expect(REVIEW_APPROVAL_FILTERS.map((one) => one.id)).toEqual(["all", "not-mine", "none"]);
  });

  test("an unknown choice reads as the default", () => {
    expect(readReviewApprovals("nonsense")).toBe("all");
    expect(readReviewApprovals(undefined)).toBe("all");
    expect(readReviewApprovals("none")).toBe("none");
  });

  test("counts as a filter, but not as one of the board's own", () => {
    expect(activeFilterCount({ reviewApprovals: "none" })).toBe(1);
    expect(boardFilterCount({ reviewApprovals: "not-mine" })).toBe(0);
  });
});

// An organisation is the owner half of `owner/repository`. A reader with work
// in their own account and in one or more organisations narrows by owner
// before they narrow by repository (ADR 0009).
describe("by organization", () => {
  const ACME = item({ key: "a", repository: "acme/api" });
  const ACME_WEB = item({ key: "w", kind: "pull-request", repository: "acme/web" });
  const all = [ISSUE, PULL, ACME, ACME_WEB];

  test("reads the owner from the repository name", () => {
    expect(ownerOf("acme/api")).toBe("acme");
    expect(ownerOf("")).toBe("");
    expect(ownerOf(undefined)).toBe("");
    expect(ownerOf("no-slash")).toBe("");
  });

  test("keeps the work of any chosen owner, in every one of its repositories", () => {
    expect(keys(filterWorkItems(all, { owners: ["acme"] }))).toEqual(["a", "w"]);
    expect(keys(filterWorkItems(all, { owners: ["acme", "me"] }))).toEqual(["i", "p", "a", "w"]);
  });

  // An owner whose name starts another owner's name is not that owner.
  test("matches the whole owner, not the start of it", () => {
    expect(keys(filterWorkItems([item({ key: "x", repository: "acme-labs/api" }), ACME], { owners: ["acme"] }))).toEqual([
      "a",
    ]);
  });

  test("an owner and a kind means both", () => {
    expect(keys(filterWorkItems(all, { owners: ["acme"], kind: "pull-request" }))).toEqual(["w"]);
  });

  test("lists every owner once, sorted", () => {
    expect(availableOwners(all)).toEqual(["acme", "me"]);
    expect(availableOwners([item({ repository: "" })])).toEqual([]);
  });

  test("counts each chosen owner as one narrowing", () => {
    expect(activeFilterCount({ owners: ["acme", "me"] })).toBe(2);
    expect(boardFilterCount({ owners: ["acme"] })).toBe(1);
  });

  // One owner can never narrow anything, like one repository.
  test("the bar offers the menu only when there are two owners, first in the row", () => {
    expect(filterMenus([ISSUE, PULL], {}).map((menu) => menu.id)).not.toContain("owner");
    const menus = filterMenus(all, {});
    expect(menus[0].id).toBe("owner");
    expect(menus[0].label).toBe("Organization");
    expect(menus[0].options).toEqual([
      { key: "acme", text: "acme", chosen: false, matches: 2 },
      { key: "me", text: "me", chosen: false, matches: 2 },
    ]);
  });

  test("a chosen owner keeps its menu, so the choice can be undone", () => {
    const menu = filterMenus([ISSUE], { owners: ["me"] }).find((one) => one.id === "owner");
    expect(menu.count).toBe(1);
  });
});

describe("filterBoardItems (ADR 0054)", () => {
  const links = normalizeRelationships([
    { __typename: "PullRequest", id: "PR_1", closingIssuesReferences: { nodes: [{ id: "I_1" }] } },
  ]);
  const inProject = [{ title: "Iteration board" }];
  const issue = { key: "I_1", kind: "issue", repository: "acme/app", projects: inProject, labels: [] };
  const pull = { key: "PR_1", kind: "pull-request", repository: "acme/app", projects: [], labels: [{ name: "ux" }] };
  const other = { key: "I_2", kind: "issue", repository: "acme/app", projects: [], labels: [] };
  const items = [issue, pull, other];
  const keys = (list) => list.map((one) => one.key);
  const choices = (over) => ({ kind: "all", links, reviewers: [], ...over });

  test("an issue that passes brings its pull request along", () => {
    expect(keys(filterBoardItems(items, choices({ projects: ["Iteration board"] })))).toEqual(["I_1", "PR_1"]);
  });

  test("a pull request that passes brings its issue along", () => {
    expect(keys(filterBoardItems(items, choices({ labels: ["ux"] })))).toEqual(["I_1", "PR_1"]);
  });

  test("the reviewer filter brings the partner along too", () => {
    const reviewed = { ...pull, reviewers: [{ login: "ana" }] };
    expect(keys(filterBoardItems([issue, reviewed, other], choices({ reviewers: ["ana"] })))).toEqual(["I_1", "PR_1"]);
  });

  // The kind switch says which cards to draw, so it runs after the pairing:
  // "Pull requests" must not bring an issue card back.
  test("the kind switch still decides, after the pairing", () => {
    expect(keys(filterBoardItems(items, choices({ kind: "pull-request", projects: ["Iteration board"] })))).toEqual([
      "PR_1",
    ]);
    expect(keys(filterBoardItems(items, choices({ kind: "issue", labels: ["ux"] })))).toEqual(["I_1"]);
  });

  test("with no filter every item stays", () => {
    expect(keys(filterBoardItems(items, choices()))).toEqual(["I_1", "PR_1", "I_2"]);
  });
});
