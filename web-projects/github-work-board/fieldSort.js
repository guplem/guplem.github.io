// The board sorted by an issue field: the priority, the effort, or whatever the
// organisation defined (ADR 0055).
//
// The order is a grouping laid over the smart order, never an order of its own.
// The smart order runs first, whole. Then every card moves to the group of its
// value, and the smart order holds inside each group. Work without the field
// goes last, and stays last when the reader turns the order round.
//
// **A pull request has no issue fields** (ADR 0047), so it reads those of the
// issues it closes. One of those can be somebody else's issue, which the board
// never read. `linkedIssuesToAsk` names those, and only this order asks for them.
//
// GitHub sends the option that is set on an issue, and not the order the
// organisation put the options in. So the board starts from a sensible order
// and the reader moves the values by hand.

import { fieldText } from "./fields.js";
import { readRelationship } from "./relationships.js";

/** How long the fields of a linked issue are kept before the board asks again. */
export const LINKED_FIELDS_FRESH_MS = 5 * 60 * 1000;

/** How many linked issues one pass asks about. Each one is a call (ADR 0025). */
export const LINKED_FIELDS_ASKED = 50;

/** How many values the tooltip names before it only counts the rest. */
const VALUES_NAMED = 8;

// The words organisations use for a scale, most urgent first. By alphabet,
// "High, Low, Medium, Urgent" would be the first thing every reader has to fix.
const SCALE = new Map(
  [
    ["urgent", "critical", "blocker", "highest"],
    ["high", "major"],
    ["medium", "moderate", "normal"],
    ["low", "minor"],
    ["lowest", "trivial"],
  ].flatMap((words, rank) => words.map((word) => [word, rank])),
);

function scaleRank(text) {
  // Only the letters, so an option written "🔥 High" is still "high".
  const word = text.replace(/[^\p{L}\s]/gu, "").trim().toLowerCase();
  return SCALE.get(word) ?? SCALE.size;
}

const byWords = (a, b) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });

function byDefault(a, b) {
  if (a.kind === "number" && b.kind === "number") return a.value - b.value;
  // A date is kept as "2026-10-01", so its text order is its real order.
  if (a.kind === "date" && b.kind === "date") return a.value < b.value ? -1 : a.value > b.value ? 1 : 0;
  return scaleRank(a.text) - scaleRank(b.text) || byWords(a.text, b.text);
}

/**
 * Every field the board can be sorted by, in name order.
 *
 * `byHand` says whether the reader may put the values in order: words have no
 * order of their own, and a number or a date does.
 *
 * @param lists one list of fields per piece of work
 * @returns `[{ name, byHand, values }]`, the values as words, in their first order
 */
export function sortableFields(lists) {
  const byName = new Map();
  for (const fields of Array.isArray(lists) ? lists : []) {
    for (const field of Array.isArray(fields) ? fields : []) {
      const text = fieldText(field);
      if (text === "" || typeof field.name !== "string" || field.name === "") continue;
      const values = byName.get(field.name) ?? new Map();
      if (!values.has(text)) values.set(text, { text, kind: field.kind, value: field.value });
      byName.set(field.name, values);
    }
  }
  return [...byName.entries()]
    .sort(([a], [b]) => byWords(a, b))
    .map(([name, values]) => {
      const all = [...values.values()];
      const kind = all[0].kind;
      const measured = (kind === "number" || kind === "date") && all.every((one) => one.kind === kind);
      return { name, byHand: !measured, values: all.sort(byDefault).map((one) => one.text) };
    });
}

/**
 * The field in force: the one asked for, or a first choice.
 *
 * A field that no work carries right now is still the one asked for. Falling
 * back to another one would sort a saved link by something nobody chose.
 */
export function chosenField(fields, asked) {
  if (typeof asked === "string" && asked !== "") return asked;
  const list = Array.isArray(fields) ? fields : [];
  return (list.find((one) => one.name.toLowerCase() === "priority") ?? list[0])?.name ?? "";
}

/**
 * The values of one field in the reader's order.
 *
 * A saved value on no card today keeps its place, for the day it comes back. A
 * value the reader never placed goes right before the one it precedes in the
 * first order, so a new "Urgent" lands above "High" and not at the end.
 *
 * @param field one entry of `sortableFields`, or null for a field on no card
 * @param saved the order saved in the board file, empty when none was
 */
export function orderValues(field, saved) {
  const values = field?.values ?? [];
  if (field && !field.byHand) return [...values];
  const ordered = [...new Set(Array.isArray(saved) ? saved : [])];
  // From the end, so the value that follows each one already has its place.
  for (let index = values.length - 1; index >= 0; index -= 1) {
    if (ordered.includes(values[index])) continue;
    const next = ordered.indexOf(values[index + 1]);
    ordered.splice(next === -1 ? ordered.length : next, 0, values[index]);
  }
  return ordered;
}

/** The same values with one moved by `step` places. At an edge nothing moves. */
export function moveValue(values, value, step) {
  const list = [...values];
  const from = list.indexOf(value);
  const to = from + step;
  if (from === -1 || to < 0 || to >= list.length) return list;
  list.splice(from, 1);
  list.splice(to, 0, value);
  return list;
}

/**
 * The fields a piece of work is sorted by: its own for an issue, and those of
 * the issues it closes for a pull request.
 *
 * @param links the relationships, keyed by node id (ADR 0010)
 * @param fieldsById a Map from an issue's node id to its fields
 */
export function fieldsBehind(item, links, fieldsById) {
  if (item?.kind !== "pull-request") return Array.isArray(item?.fields) ? item.fields : [];
  return readRelationship(links, item.key).closes.flatMap((issue) => fieldsById.get(issue.id) ?? []);
}

/**
 * The same groups, gathered by the value of one field.
 *
 * The order handed in holds inside each value, and work without the field goes
 * last. Work that carries two values sits with the one that reads first.
 *
 * @param groups `{item, children}` pairs, already in the smart order
 * @param options.name the field, or "" to leave the list as it is
 * @param options.values the values in the order they read
 * @param options.fieldsOf the fields one item is sorted by
 * @returns a new array holding exactly the same groups
 */
export function groupByField(groups, { name, values, fieldsOf }) {
  const list = Array.isArray(groups) ? [...groups] : [];
  if (name === "") return list;
  const rankOf = new Map(values.map((value, index) => [value, index]));
  const placeOf = new Map(
    list.map((group) => [
      group,
      Math.min(
        values.length,
        ...fieldsOf(group.item)
          .filter((field) => field.name === name)
          .map((field) => rankOf.get(fieldText(field)) ?? values.length),
      ),
    ]),
  );
  // `sort` is stable, which is what keeps the smart order inside each value.
  return list.sort((one, two) => placeOf.get(one) - placeOf.get(two));
}

/** The same rule for the flat review row. */
export function groupItemsByField(items, options) {
  return groupByField(
    (Array.isArray(items) ? items : []).map((item) => ({ item, children: [] })),
    options,
  ).map((group) => group.item);
}

/**
 * The issues that the pull requests on screen close and the board never read,
 * and whose fields it does not know or has not asked about for a while.
 *
 * @param items the board's work and the review row's
 * @param onBoard the keys the board already holds, with their fields
 * @param known a Map from node id to `{ fields, askedAt }`
 * @returns `[{ id, from, repository, number }]`; `from` is the pull request
 *   that names it, because the token that read that one can read this one
 */
export function linkedIssuesToAsk(items, links, onBoard, known, now) {
  const wanted = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    if (item?.kind !== "pull-request") continue;
    for (const issue of readRelationship(links, item.key).closes) {
      if (wanted.has(issue.id) || onBoard.has(issue.id)) continue;
      const last = known.get(issue.id);
      if (last && now - last.askedAt < LINKED_FIELDS_FRESH_MS) continue;
      // The link carries no repository, and its address names it.
      const repository = /^https:\/\/github\.com\/([^/]+\/[^/]+)\/issues\/\d+/.exec(issue.url ?? "")?.[1];
      if (!repository) continue;
      wanted.set(issue.id, { id: issue.id, from: item.key, repository, number: issue.number });
    }
  }
  return [...wanted.values()].slice(0, LINKED_FIELDS_ASKED);
}

/** What the order does, for its tooltip. */
export function describeFieldOrder(name, values) {
  if (name === "") return "No work on this board has a field, so it reads in the smart order.";
  const more = values.length - VALUES_NAMED;
  const named = values.slice(0, VALUES_NAMED).join(", ") + (more > 0 ? `, and ${more} more` : "");
  return [
    `By ${name}, in each column${named === "" ? "." : `: ${named}.`}`,
    "• Inside each value, the cards read in the smart order.",
    "• A pull request reads the fields of the issue it closes.",
    `• Work with no ${name} goes last.`,
  ].join("\n");
}
