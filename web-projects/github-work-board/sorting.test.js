import { describe, expect, test } from "bun:test";
import { DEFAULT_SORT_ID, SORT_OPTIONS, describeSort, readSortId, reviewSortId, sortWorkItems, usesSmartOrder } from "./sorting.js";

const item = (over) => ({
  key: "k",
  kind: "issue",
  number: 1,
  title: "a title",
  repository: "me/repo",
  createdAt: "2026-09-01T00:00:00Z",
  updatedAt: "2026-09-01T00:00:00Z",
  ...over,
});

const keys = (list) => list.map((one) => one.key);

describe("SORT_OPTIONS", () => {
  test("every option has a unique id and something to show in the dropdown", () => {
    const ids = SORT_OPTIONS.map((option) => option.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const option of SORT_OPTIONS) {
      expect(option.id).toMatch(/^[a-z-]+$/);
      expect(option.label.length).toBeGreaterThan(0);
    }
  });

  test("the default is one of them", () => {
    expect(SORT_OPTIONS.map((option) => option.id)).toContain(DEFAULT_SORT_ID);
  });
});

describe("describeSort", () => {
  test("the smart order keeps a short name and lists every rule it applies", () => {
    const smart = SORT_OPTIONS.find((option) => option.id === "smart");
    expect(smart.label).toBe("Smart order");
    const says = describeSort("smart");
    for (const rule of [
      "Oldest first",
      "merge order",
      "Changes requested",
      "blocks other work",
      "Blocked",
      "high priority",
      "not a priority",
      "already started",
    ]) {
      expect(says).toContain(rule);
    }
  });

  test("any other order is explained by its own name", () => {
    expect(describeSort("title")).toBe("Title, A to Z");
  });

  test("an unknown order explains nothing", () => {
    expect(describeSort("nope")).toBe("");
  });
});

describe("readSortId", () => {
  test("keeps an order the page knows", () => {
    expect(readSortId("title")).toBe("title");
  });

  // The order arrives from the address bar, where anybody can type anything.
  test("falls back to the default for anything else", () => {
    expect(readSortId("by-vibes")).toBe(DEFAULT_SORT_ID);
    expect(readSortId(null)).toBe(DEFAULT_SORT_ID);
    expect(readSortId(undefined)).toBe(DEFAULT_SORT_ID);
    expect(readSortId(7)).toBe(DEFAULT_SORT_ID);
  });
});

describe("the smart order", () => {
  // It is the one order that is not only a comparison. The comparison part is
  // "oldest first", and `columns.js` then keeps each stack in merge order on
  // top of it. This half is what is testable here.
  test("compares by least recently updated, like the order it is built on", () => {
    const older = { key: "older", updatedAt: "2026-09-01T00:00:00Z" };
    const newer = { key: "newer", updatedAt: "2026-09-20T00:00:00Z" };
    expect(keys(sortWorkItems([newer, older], "smart"))).toEqual(["older", "newer"]);
    expect(keys(sortWorkItems([newer, older], "smart"))).toEqual(keys(sortWorkItems([newer, older], "updated-asc")));
  });

  test("is what the board opens on", () => {
    expect(DEFAULT_SORT_ID).toBe("smart");
  });
});

describe("reviewSortId", () => {
  // The oldest review request is the one to clear, and the board's own default
  // would bury it under everything touched today.
  test("with no choice made, the longest-waiting comes first", () => {
    expect(reviewSortId(DEFAULT_SORT_ID)).toBe("updated-asc");
    expect(reviewSortId(null)).toBe("updated-asc");
    expect(reviewSortId("nonsense")).toBe("updated-asc");
  });

  test("any order the reader chose is the order it uses", () => {
    expect(reviewSortId("title")).toBe("title");
    expect(reviewSortId("created-desc")).toBe("created-desc");
    expect(reviewSortId("updated-asc")).toBe("updated-asc");
  });
});

describe("sortWorkItems", () => {
  const older = item({ key: "older", updatedAt: "2026-09-01T00:00:00Z", createdAt: "2026-01-01T00:00:00Z" });
  const newer = item({ key: "newer", updatedAt: "2026-09-16T00:00:00Z", createdAt: "2026-08-01T00:00:00Z" });

  test("does not reorder the list it was given", () => {
    const list = [older, newer];
    sortWorkItems(list, "updated-desc");
    expect(keys(list)).toEqual(["older", "newer"]);
  });

  test("recently updated puts the newest first, and least recently reverses it", () => {
    expect(keys(sortWorkItems([older, newer], "updated-desc"))).toEqual(["newer", "older"]);
    expect(keys(sortWorkItems([older, newer], "updated-asc"))).toEqual(["older", "newer"]);
  });

  test("newest and oldest read the creation date, not the last touch", () => {
    expect(keys(sortWorkItems([older, newer], "created-desc"))).toEqual(["newer", "older"]);
    expect(keys(sortWorkItems([older, newer], "created-asc"))).toEqual(["older", "newer"]);
  });

  test("by repository groups them, then counts up within a repository", () => {
    const list = [
      item({ key: "b2", repository: "me/beta", number: 2 }),
      item({ key: "a9", repository: "me/alpha", number: 9 }),
      item({ key: "b1", repository: "me/beta", number: 1 }),
      item({ key: "a1", repository: "me/alpha", number: 1 }),
    ];
    expect(keys(sortWorkItems(list, "repository"))).toEqual(["a1", "a9", "b1", "b2"]);
  });

  test("by label uses the first label it carries, and puts anything unlabelled last", () => {
    const list = [
      item({ key: "none", labels: [] }),
      item({ key: "zeta", labels: [{ name: "zeta" }] }),
      item({ key: "alpha", labels: [{ name: "needs-info" }, { name: "Alpha" }] }),
    ];
    expect(keys(sortWorkItems(list, "label"))).toEqual(["alpha", "zeta", "none"]);
  });

  test("by title ignores case, so a lower-case title is not exiled to the end", () => {
    const list = [item({ key: "z", title: "zebra" }), item({ key: "a", title: "Apple" }), item({ key: "m", title: "mango" })];
    expect(keys(sortWorkItems(list, "title"))).toEqual(["a", "m", "z"]);
  });

  test("notes first puts what you wrote about at the top, newest of those first", () => {
    const list = [older, newer, item({ key: "noted", updatedAt: "2026-01-01T00:00:00Z" })];
    expect(keys(sortWorkItems(list, "noted-first", (key) => key === "noted"))).toEqual(["noted", "newer", "older"]);
  });

  // Two items updated in the same second must not swap places between renders,
  // or the list appears to shuffle itself while it is read.
  test("settles a tie the same way every time", () => {
    const same = [item({ key: "b" }), item({ key: "a" }), item({ key: "c" })];
    expect(keys(sortWorkItems(same, "updated-desc"))).toEqual(keys(sortWorkItems([...same].reverse(), "updated-desc")));
  });

  // An item with no date is a broken answer from GitHub, not an old item. It
  // goes last whichever way round the list is sorted.
  test("puts an item with no date last, in both directions", () => {
    const undated = item({ key: "undated", updatedAt: "", createdAt: "" });
    expect(keys(sortWorkItems([undated, newer], "updated-desc")).at(-1)).toBe("undated");
    expect(keys(sortWorkItems([undated, newer], "updated-asc")).at(-1)).toBe("undated");
  });

  test("an order it does not know is the default order, not an empty list", () => {
    expect(keys(sortWorkItems([older, newer], "by-vibes"))).toEqual(
      keys(sortWorkItems([older, newer], DEFAULT_SORT_ID)),
    );
    expect(sortWorkItems([older, newer], "by-vibes")).toHaveLength(2);
  });

  test("survives being handed something that is not a list", () => {
    expect(sortWorkItems(null, "title")).toEqual([]);
    expect(sortWorkItems(undefined, "title")).toEqual([]);
  });
});

// The order by a field is the smart order with groups laid over it (ADR 0055),
// so both have to start from the same comparison and take the same passes.
describe("the order by a field is built on the smart order (ADR 0055)", () => {
  const items = [
    { key: "b", updatedAt: "2026-02-01T00:00:00Z" },
    { key: "a", updatedAt: "2026-01-01T00:00:00Z" },
  ];

  test("both take the smart passes, and no other order does", () => {
    expect(SORT_OPTIONS.map((one) => one.id).filter(usesSmartOrder)).toEqual(["smart", "field"]);
  });

  test("it compares like the smart order, on the board and in the review row", () => {
    expect(sortWorkItems(items, "field")).toEqual(sortWorkItems(items, "smart"));
    expect(reviewSortId("field")).toBe(reviewSortId("smart"));
  });
});
