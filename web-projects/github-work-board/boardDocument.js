// The board document: everything this page knows that GitHub does not.
//
// It holds one file, `board.json`, in the reader's cloud storage (root ADR 0016):
// the notes, the cards moved by hand, the work pushed down the list, the colour
// on each column, which parts of the board and of each card are shown or hidden, whether the board is light or dark, and
// the notes the reader keeps out of the suggested cleanup. Everything here is the reader's; nothing is GitHub's. Two rules keep it safe to
// change, and ADR 0002 explains why both are worth the cost:
//
// 1. Records are only ever added. A note the reader cleared keeps its key and
//    its timestamp, so the merge can tell "deleted just now" from "never seen".
// 2. A build never deletes what it does not understand. An older tab that saves
//    must not wipe a map a newer build wrote, so `migrate` copies unknown maps
//    through untouched.
//
// Every record, in every map, carries `updatedAt`. That is what the shared
// merge uses to put two devices together, so a record without it is dropped as
// unreadable. The shape itself, the merge and the file are the shared cloud
// storage's (`../cloud-storage/envelope.js`); this file knows only what each
// record means to the board.

import { defineDocument } from "../cloud-storage/envelope.js";
import { defaultColour, knownColour, knownTheme } from "./appearance.js";
import { knownPriority } from "./priority.js";
import { defaultCounting } from "./counting.js";
import { orderCopyActions, withStartingActions } from "./copyActions.js";

/** The project's folder in the cloud storage, and the file inside it. */
export const PROJECT = "github-work-board";
export const DOCUMENT_PATH = "board.json";

/** The record maps this build knows about. Adding one here is the whole change. */
export const RECORD_MAPS = [
  "notes",
  "columns",
  "colours",
  "visibility",
  "appearance",
  "priorities",
  "counting",
  "copyActions",
  "cleanup",
  "cardParts",
  "fieldOrders",
];

const shape = defineDocument(RECORD_MAPS);

export { SCHEMA_VERSION } from "../cloud-storage/envelope.js";

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/** A document with nothing in it yet. */
export function emptyDocument(now) {
  return shape.empty(now);
}

/**
 * Anything at all into a usable document. This never throws: a document that
 * throws is one the reader cannot recover from, and their notes are inside it.
 */
export function migrate(value, now) {
  return shape.migrate(value, now);
}

/** The note filed against one issue, or an empty string when there is none. */
export function readNote(document, issueKey) {
  const record = isPlainObject(document) && isPlainObject(document.notes) ? document.notes[issueKey] : null;
  return isPlainObject(record) && typeof record.body === "string" ? record.body : "";
}

/**
 * Whether a note holds anything the reader wrote. Spaces and line breaks alone
 * are no note: the board draws no box for them, and an emptied box goes away
 * when the reader leaves it (ADR 0014).
 */
export function hasNoteText(body) {
  return typeof body === "string" && body.trim() !== "";
}

/**
 * The same document with one note written. The document handed in is never
 * changed, so a caller can always fall back to what it already had.
 */
export function writeNote(document, issueKey, body, now) {
  const base = migrate(document, now);
  return {
    ...base,
    updatedAt: now,
    notes: { ...base.notes, [issueKey]: { body: String(body ?? ""), updatedAt: now } },
  };
}

/**
 * Whether the suggested cleanup may offer this note for deletion (ADR 0043).
 *
 * **Every note is suggested until the reader keeps it.** A record means the
 * reader chose, and a record with no readable answer is not a choice.
 */
export function readNoteSuggested(document, issueKey) {
  const record = isPlainObject(document) && isPlainObject(document.cleanup) ? document.cleanup[issueKey] : null;
  return isPlainObject(record) && typeof record.suggested === "boolean" ? record.suggested : true;
}

/**
 * The same document with one note kept out of the cleanup, or let back in.
 * The document handed in is not changed.
 */
export function writeNoteSuggested(document, issueKey, suggested, now) {
  const base = migrate(document, now);
  return {
    ...base,
    updatedAt: now,
    cleanup: { ...base.cleanup, [issueKey]: { suggested: suggested === true, updatedAt: now } },
  };
}

/**
 * The column this item was moved to by hand, or an empty string when its column
 * is left to the rules (ADR 0011).
 */
export function readColumn(document, itemKey) {
  const record = isPlainObject(document) && isPlainObject(document.columns) ? document.columns[itemKey] : null;
  return isPlainObject(record) && typeof record.columnId === "string" ? record.columnId : "";
}

/**
 * The same document with one card moved. The document handed in is not changed.
 *
 * Moving a card back to automatic keeps the record, with an empty column, the
 * same way a cleared note keeps its key: the other device has to be able to
 * tell "moved back just now" from "never moved" (ADR 0002).
 */
export function writeColumn(document, itemKey, columnId, now) {
  const base = migrate(document, now);
  return {
    ...base,
    updatedAt: now,
    columns: { ...base.columns, [itemKey]: { columnId: String(columnId ?? ""), updatedAt: now } },
  };
}

/**
 * The colour painted on one column, or on the review row.
 *
 * **A part nobody has painted wears the colour the board ships** for it
 * (ADR 0024). A record means the reader chose, and their choice wins whatever
 * it is: "None" is a choice like any other, and a column they cleared stays
 * cleared.
 *
 * A colour a newer build knows and this one does not reads as "None". It is
 * left in the file untouched, because a build never deletes what it does not
 * understand (ADR 0002).
 */
export function readColumnColour(document, areaId) {
  const record = isPlainObject(document) && isPlainObject(document.colours) ? document.colours[areaId] : null;
  if (!isPlainObject(record) || typeof record.colourId !== "string") return defaultColour(areaId);
  return knownColour(record.colourId);
}

/**
 * The same document with one area painted. The document handed in is not changed.
 *
 * Choosing "None" again keeps the record, the same way a cleared note keeps its
 * key: the other device has to tell "cleared just now" from "never set".
 */
export function writeColumnColour(document, areaId, colourId, now) {
  const base = migrate(document, now);
  return {
    ...base,
    updatedAt: now,
    colours: { ...base.colours, [areaId]: { colourId: String(colourId ?? ""), updatedAt: now } },
  };
}

/**
 * Whether one column, or the review row, is on the board.
 *
 * **Every part is shown until the reader hides it.** A record means the
 * reader chose, and a record with no readable answer is not a choice.
 */
export function readAreaShown(document, areaId) {
  const record = isPlainObject(document) && isPlainObject(document.visibility) ? document.visibility[areaId] : null;
  return isPlainObject(record) && typeof record.shown === "boolean" ? record.shown : true;
}

/**
 * The same document with one area shown or hidden. The document handed in is
 * not changed.
 *
 * Showing an area again keeps the record, the same way a cleared colour does:
 * the other device has to tell "shown again just now" from "never hidden".
 */
export function writeAreaShown(document, areaId, shown, now) {
  const base = migrate(document, now);
  return {
    ...base,
    updatedAt: now,
    visibility: { ...base.visibility, [areaId]: { shown: shown === true, updatedAt: now } },
  };
}

/**
 * Whether one part of every card is drawn: the labels, the milestone, the
 * fields and the rest of `cardParts.CARD_PARTS` (ADR 0047).
 *
 * **Every part is shown until the reader hides it**, so a board that has never
 * been to Settings looks the way it always did. It is its own map, not a key
 * in `visibility`: a part of a card and a part of the board are two different
 * things, and one must never hide the other by sharing an id.
 */
export function readCardPartShown(document, partId) {
  const record = isPlainObject(document) && isPlainObject(document.cardParts) ? document.cardParts[partId] : null;
  return isPlainObject(record) && typeof record.shown === "boolean" ? record.shown : true;
}

/**
 * The same document with one part of every card shown or hidden. The document
 * handed in is not changed, and showing a part again keeps the record.
 */
export function writeCardPartShown(document, partId, shown, now) {
  const base = migrate(document, now);
  return {
    ...base,
    updatedAt: now,
    cardParts: { ...base.cardParts, [partId]: { shown: shown === true, updatedAt: now } },
  };
}

/**
 * The order the reader put one field's values in, or an empty list when they
 * never did (ADR 0055). Keyed by the field's name, which is how a filter names
 * a field too (ADR 0047).
 */
export function readFieldOrder(document, fieldName) {
  const record = isPlainObject(document) && isPlainObject(document.fieldOrders) ? document.fieldOrders[fieldName] : null;
  const values = isPlainObject(record) && Array.isArray(record.values) ? record.values : [];
  return values.filter((value) => typeof value === "string" && value !== "");
}

/**
 * The same document with one field's values put in order. The document handed
 * in is not changed, and an empty list goes back to the first order while it
 * keeps the record.
 */
export function writeFieldOrder(document, fieldName, values, now) {
  const base = migrate(document, now);
  return {
    ...base,
    updatedAt: now,
    fieldOrders: { ...base.fieldOrders, [fieldName]: { values: [...values], updatedAt: now } },
  };
}

/** Light, dark, or the machine's own setting when nothing was chosen. */
export function readTheme(document) {
  const record = isPlainObject(document) && isPlainObject(document.appearance) ? document.appearance.theme : null;
  return knownTheme(isPlainObject(record) ? record.theme : null);
}

/** The same document with the theme chosen. The document handed in is not changed. */
export function writeTheme(document, theme, now) {
  const base = migrate(document, now);
  return {
    ...base,
    updatedAt: now,
    appearance: { ...base.appearance, theme: { theme: String(theme ?? ""), updatedAt: now } },
  };
}

/**
 * Whether the reader pushed this card down the list.
 *
 * The mark belongs to the work, so it is filed under the item's node id and
 * follows the card wherever it is drawn (ADR 0022, ADR 0026).
 */
export function readPriority(document, issueKey) {
  const record = isPlainObject(document) && isPlainObject(document.priorities) ? document.priorities[issueKey] : null;
  return knownPriority(isPlainObject(record) ? record.priority : null);
}

/** The same document with one card marked. The document handed in is not changed. */
export function writePriority(document, issueKey, priority, now) {
  const base = migrate(document, now);
  return {
    ...base,
    updatedAt: now,
    priorities: { ...base.priorities, [issueKey]: { priority: String(priority ?? ""), updatedAt: now } },
  };
}

/**
 * What one part of the board counts: whether it adds to the number in the tab,
 * and whether its own count holds the work the reader pushed down (ADR 0030).
 *
 * Each answer falls back on its own, so a record written by a build that knew
 * only one of them still says what it knows.
 */
export function readCounting(document, areaId) {
  const record = isPlainObject(document) && isPlainObject(document.counting) ? document.counting[areaId] : null;
  const fallback = defaultCounting(areaId);
  if (!isPlainObject(record)) return fallback;
  return {
    counted: typeof record.counted === "boolean" ? record.counted : fallback.counted,
    withLowPriority: typeof record.withLowPriority === "boolean" ? record.withLowPriority : fallback.withLowPriority,
  };
}

/** The same document with one part of the board answering differently. */
export function writeCounting(document, areaId, { counted, withLowPriority }, now) {
  const base = migrate(document, now);
  return {
    ...base,
    updatedAt: now,
    counting: {
      ...base.counting,
      [areaId]: { counted: counted === true, withLowPriority: withLowPriority === true, updatedAt: now },
    },
  };
}

/**
 * The lines the reader copies from a card, in the order the reader picked
 * (ADR 0031).
 *
 * One record per action, so two devices that each add one keep both. An action
 * the reader removed keeps its key with an empty template, and `copyActions.js`
 * is what leaves it out of the list. The line a new board starts with is read
 * in here, and is in the file only once the reader changes it.
 */
export function readCopyActions(document) {
  return orderCopyActions(withStartingActions(isPlainObject(document) ? document.copyActions : null));
}

/**
 * The same document with one action written. The document handed in is not
 * changed.
 *
 * `createdAt` is what the order reads for a line never moved, so an edit keeps
 * the one the action was made under and only a new action sets it.
 */
export function writeCopyAction(document, id, { label, template, icon, areas, position, createdAt }, now) {
  const base = migrate(document, now);
  const before = isPlainObject(base.copyActions[id]) ? base.copyActions[id] : {};
  // Where the reader moved the line. Like the icon, only a write that names a
  // position changes it, and a line never moved stores none.
  const place = Number.isFinite(position) ? position : Number.isFinite(before.position) ? before.position : null;
  return {
    ...base,
    updatedAt: now,
    copyActions: {
      ...base.copyActions,
      [id]: {
        label: String(label ?? ""),
        template: String(template ?? ""),
        // Only a write that names the icon changes it: Add and Remove do not.
        icon: String(icon ?? before.icon ?? ""),
        // The parts of the board the line is offered in, and none is
        // everywhere. Like the icon, only a write that names them changes them.
        areas: Array.isArray(areas) ? areas.map(String) : Array.isArray(before.areas) ? before.areas : [],
        ...(place === null ? {} : { position: place }),
        createdAt: String(createdAt ?? before.createdAt ?? now),
        updatedAt: now,
      },
    },
  };
}

/**
 * The same document with some words of one action changed.
 *
 * The changes go over the record as it is stored now, never over a copy the
 * caller read earlier: a row in Settings stays on the page while the reader
 * types in it, so its copy is one edit behind. The raw record is read, not
 * `readCopyActions`, which leaves out a line whose text was just cleared.
 */
export function editCopyAction(document, id, changes, now) {
  const base = migrate(document, now);
  const stored = withStartingActions(base.copyActions)[id];
  return writeCopyAction(base, id, { ...(isPlainObject(stored) ? stored : {}), ...changes }, now);
}

/**
 * The same document with one action removed.
 *
 * The record stays, with nothing left to copy. A deleted key would come back
 * from the other device on the next merge (ADR 0002).
 */
export function removeCopyAction(document, id, now) {
  const base = migrate(document, now);
  const before = isPlainObject(base.copyActions[id]) ? base.copyActions[id] : {};
  return writeCopyAction(base, id, { label: before.label ?? "", template: "", createdAt: before.createdAt }, now);
}

/** The exact text stored in the repository. Two spaces and a final newline, so a human can read the diff. */
export function serializeDocument(document) {
  return shape.serialize(document);
}

/** The text back into a document. A file somebody broke by hand opens as an empty one. */
export function parseDocument(text, now) {
  return shape.parse(text, now);
}
