import { describe, expect, test } from "bun:test";
import {
  LINKED_FIELDS_ASKED,
  LINKED_FIELDS_FRESH_MS,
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

const select = (name, value) => ({ name, kind: "select", value, color: "" });
const number = (name, value) => ({ name, kind: "number", value, color: "" });
const date = (name, value) => ({ name, kind: "date", value, color: "" });

describe("the fields the board can be sorted by", () => {
  test("every field set on any work is offered once, in name order", () => {
    const fields = sortableFields([[select("Priority", "Low"), number("Effort", 3)], [], [select("Priority", "High")]]);
    expect(fields.map((one) => one.name)).toEqual(["Effort", "Priority"]);
    expect(fields[1].values).toEqual(["High", "Low"]);
  });

  // GitHub sends the option on the issue and not the order of the options, so
  // the common words have to read in a useful order before anybody sets one.
  test("the usual words of a scale start most urgent first, not by alphabet", () => {
    const [priority] = sortableFields(["Low", "Urgent", "Medium", "High"].map((word) => [select("Priority", word)]));
    expect(priority.values).toEqual(["Urgent", "High", "Medium", "Low"]);
  });

  test("words with no known scale read by alphabet, with numbers in them as numbers", () => {
    const [level] = sortableFields(["P10", "P2", "P1"].map((word) => [select("Level", word)]));
    expect(level.values).toEqual(["P1", "P2", "P10"]);
  });

  test("numbers and dates read by what they are, and are not put in order by hand", () => {
    const fields = sortableFields([
      [number("Effort", 10), date("Target", "2026-10-01")],
      [number("Effort", 2), date("Target", "2026-02-28")],
    ]);
    expect(fields[0]).toEqual({ name: "Effort", byHand: false, values: ["2", "10"] });
    expect(fields[1]).toEqual({ name: "Target", byHand: false, values: ["28 Feb 2026", "1 Oct 2026"] });
  });

  // Two organisations can define one name with two kinds.
  test("a name that is a number here and words there is put in order by hand", () => {
    const [effort] = sortableFields([[number("Effort", 3)], [select("Effort", "High")]]);
    expect(effort.byHand).toBe(true);
    expect([...effort.values].sort()).toEqual(["3", "High"]);
  });

  test("rubbish offers nothing", () => {
    expect(sortableFields(null)).toEqual([]);
    expect(sortableFields([null, [null, {}, select("", "x")]])).toEqual([]);
  });
});

describe("which field is in force", () => {
  const fields = sortableFields([[number("Effort", 1), select("Priority", "Low")]]);

  test("the one asked for, even when no work carries it now", () => {
    expect(chosenField(fields, "Effort")).toBe("Effort");
    expect(chosenField(fields, "Gone")).toBe("Gone");
  });

  test("with none asked for, the priority, then the first there is", () => {
    expect(chosenField(fields, "")).toBe("Priority");
    expect(chosenField(fields.slice(0, 1), "")).toBe("Effort");
    expect(chosenField([], "")).toBe("");
  });
});

describe("the order of the values", () => {
  const priority = { name: "Priority", byHand: true, values: ["Urgent", "High", "Medium", "Low"] };

  test("the reader's own order wins", () => {
    expect(orderValues(priority, ["Low", "Medium", "High", "Urgent"])).toEqual(["Low", "Medium", "High", "Urgent"]);
  });

  // "Urgent" is on no card the day the reader sets the order, and comes back a
  // week later. At the end of the list it would read as the least urgent.
  test("a value the reader never placed goes beside its neighbour, not at the end", () => {
    expect(orderValues(priority, ["High", "Medium", "Low"])).toEqual(["Urgent", "High", "Medium", "Low"]);
  });

  test("a saved value on no card today keeps its place", () => {
    expect(orderValues({ ...priority, values: ["High", "Low"] }, ["Low", "Medium", "High"])).toEqual([
      "Low",
      "Medium",
      "High",
    ]);
  });

  test("numbers ignore a saved order", () => {
    expect(orderValues({ name: "Effort", byHand: false, values: ["2", "10"] }, ["10", "2"])).toEqual(["2", "10"]);
  });

  test("a value moves one place, and stops at the edges", () => {
    expect(moveValue(["a", "b", "c"], "c", -1)).toEqual(["a", "c", "b"]);
    expect(moveValue(["a", "b", "c"], "a", 1)).toEqual(["b", "a", "c"]);
    expect(moveValue(["a", "b"], "a", -1)).toEqual(["a", "b"]);
    expect(moveValue(["a", "b"], "z", 1)).toEqual(["a", "b"]);
  });
});

describe("whose fields a card reads", () => {
  const links = { PR_1: { closes: [{ id: "I_1" }, { id: "I_2" }] } };
  const byId = new Map([
    ["I_1", [select("Priority", "Low")]],
    ["I_2", [select("Priority", "High")]],
  ]);

  test("an issue reads its own", () => {
    const fields = [select("Priority", "High")];
    expect(fieldsBehind({ key: "I_9", kind: "issue", fields }, links, byId)).toEqual(fields);
  });

  // GitHub puts no issue field on a pull request (ADR 0047).
  test("a pull request reads those of the issues it closes", () => {
    const fields = fieldsBehind({ key: "PR_1", kind: "pull-request", fields: [] }, links, byId);
    expect(fields.map((one) => one.value)).toEqual(["Low", "High"]);
  });

  test("a pull request that closes nothing has none", () => {
    expect(fieldsBehind({ key: "PR_2", kind: "pull-request", fields: [] }, links, byId)).toEqual([]);
  });
});

describe("the groups", () => {
  const group = (key, ...values) => ({
    item: { key, kind: "issue", fields: values.map((one) => select("Priority", one)) },
    children: [],
  });
  const fieldsOf = (item) => item.fields;
  const keys = (groups) => groups.map((one) => one.item.key);

  test("one value after another, and the order handed in holds inside each", () => {
    const list = [group("a", "Low"), group("b", "High"), group("c", "Low"), group("d", "High")];
    expect(keys(groupByField(list, { name: "Priority", values: ["High", "Low"], fieldsOf }))).toEqual([
      "b",
      "d",
      "a",
      "c",
    ]);
    expect(keys(list)).toEqual(["a", "b", "c", "d"]);
  });

  test("work without the field goes last, whichever way round the values are", () => {
    const list = [group("none"), group("low", "Low"), group("high", "High")];
    const at = (values) => keys(groupByField(list, { name: "Priority", values, fieldsOf }));
    expect(at(["High", "Low"])).toEqual(["high", "low", "none"]);
    expect(at(["Low", "High"])).toEqual(["low", "high", "none"]);
  });

  test("work with two values sits in the group that reads first", () => {
    const list = [group("low", "Low"), group("both", "Low", "High")];
    expect(keys(groupByField(list, { name: "Priority", values: ["High", "Low"], fieldsOf }))).toEqual(["both", "low"]);
  });

  test("with no field to sort by, nothing moves", () => {
    const list = [group("a", "Low"), group("b", "High")];
    expect(keys(groupByField(list, { name: "", values: [], fieldsOf }))).toEqual(["a", "b"]);
  });

  test("a flat row follows the same rule", () => {
    const items = [group("a", "Low"), group("b", "High")].map((one) => one.item);
    const sorted = groupItemsByField(items, { name: "Priority", values: ["High", "Low"], fieldsOf });
    expect(sorted.map((one) => one.key)).toEqual(["b", "a"]);
  });
});

describe("the linked issues the board has to ask about", () => {
  const pull = (key) => ({ key, kind: "pull-request" });
  const link = (id, number) => ({ id, number, url: `https://github.com/acme/app/issues/${number}` });
  const now = 1_000_000_000;

  test("only an issue the board does not hold, once, with where it lives", () => {
    const links = { PR_1: { closes: [link("I_1", 1), link("I_2", 2)] }, PR_2: { closes: [link("I_2", 2)] } };
    const asked = linkedIssuesToAsk([pull("PR_1"), pull("PR_2")], links, new Set(["I_1"]), new Map(), now);
    expect(asked).toEqual([{ id: "I_2", from: "PR_1", repository: "acme/app", number: 2 }]);
  });

  test("a fresh answer is not asked for again, and an old one is", () => {
    const links = { PR_1: { closes: [link("I_1", 1)] } };
    const at = (askedAt) =>
      linkedIssuesToAsk([pull("PR_1")], links, new Set(), new Map([["I_1", { fields: [], askedAt }]]), now).length;
    expect(at(now - 1000)).toBe(0);
    expect(at(now - LINKED_FIELDS_FRESH_MS)).toBe(1);
  });

  test("a link that names no repository is skipped, and one pass has a limit", () => {
    const many = Array.from({ length: LINKED_FIELDS_ASKED + 5 }, (_, index) => link(`I_${index}`, index + 1));
    const links = { PR_1: { closes: [{ id: "I_x", number: 1, url: "" }, ...many] } };
    const asked = linkedIssuesToAsk([pull("PR_1")], links, new Set(), new Map(), now);
    expect(asked).toHaveLength(LINKED_FIELDS_ASKED);
    expect(asked[0].id).toBe("I_0");
  });

  // One call for each issue, so the worst hour has to leave the reader most of
  // the 5000 calls the ordinary read needs (ADR 0025).
  test("an hour of asking stays a small share of the budget", () => {
    expect((LINKED_FIELDS_ASKED * 3_600_000) / LINKED_FIELDS_FRESH_MS).toBeLessThanOrEqual(1000);
  });
});

describe("the words on the order", () => {
  test("they name the values in order, and where the rest goes", () => {
    const words = describeFieldOrder("Priority", ["High", "Low"]);
    expect(words).toContain("High, Low");
    expect(words).toContain("smart order");
    expect(words).toContain("no Priority");
  });

  test("a long list is cut short", () => {
    const words = describeFieldOrder("Effort", Array.from({ length: 30 }, (_, index) => String(index)));
    expect(words).toContain("and 22 more");
  });

  test("with no field on any work, they say so", () => {
    expect(describeFieldOrder("", [])).toContain("No work on this board has a field");
  });
});
