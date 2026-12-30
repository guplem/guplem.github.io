import { describe, expect, test } from "bun:test";
import { defaultColour } from "./appearance.js";
import {
  DOCUMENT_PATH,
  RECORD_MAPS,
  readFieldOrder,
  writeFieldOrder,
  SCHEMA_VERSION,
  emptyDocument,
  migrate,
  parseDocument,
  hasNoteText,
  readNote,
  readNoteSuggested,
  writeNoteSuggested,
  serializeDocument,
  writeNote,
  readColumnColour,
  writeColumnColour,
  readAreaShown,
  readCardPartShown,
  writeCardPartShown,
  writeAreaShown,
  readCopyActions,
  readCounting,
  readPriority,
  readTheme,
  removeCopyAction,
  editCopyAction,
  writeCopyAction,
  writeCounting,
  writePriority,
  writeTheme,
} from "./boardDocument.js";

const NOW = "2026-09-17T10:00:00.000Z";
const LATER = "2026-09-17T11:00:00.000Z";
const ISSUE = "I_kwDOAbCdEf4AbCdE"; // a GitHub node id, the permanent key

describe("emptyDocument", () => {
  test("carries the schema version and one empty map per record kind", () => {
    const doc = emptyDocument(NOW);
    expect(doc.schemaVersion).toBe(SCHEMA_VERSION);
    expect(doc.updatedAt).toBe(NOW);
    for (const map of RECORD_MAPS) expect(doc[map]).toEqual({});
  });
});

describe("migrate", () => {
  // A document that throws is a document the reader cannot recover from. Every
  // branch here has to end in a usable document.
  test("never throws, whatever it is handed", () => {
    for (const junk of [null, undefined, 0, "", "text", [], true, { notes: "nope" }]) {
      const doc = migrate(junk, NOW);
      expect(doc.schemaVersion).toBe(SCHEMA_VERSION);
      for (const map of RECORD_MAPS) expect(typeof doc[map]).toBe("object");
    }
  });

  test("keeps records a newer build wrote, so an old tab cannot delete them", () => {
    const fromTheFuture = {
      schemaVersion: SCHEMA_VERSION + 5,
      updatedAt: NOW,
      notes: { [ISSUE]: { body: "kept", updatedAt: NOW } },
      colours: { [ISSUE]: { value: "red", updatedAt: NOW } },
    };
    const doc = migrate(fromTheFuture, LATER);
    expect(readNote(doc, ISSUE)).toBe("kept");
    expect(doc.colours).toEqual(fromTheFuture.colours);
  });

  test("drops a single malformed record without losing its neighbours", () => {
    const doc = migrate(
      { schemaVersion: 1, updatedAt: NOW, notes: { good: { body: "yes", updatedAt: NOW }, bad: 7 } },
      NOW,
    );
    expect(readNote(doc, "good")).toBe("yes");
    expect(doc.notes.bad).toBeUndefined();
  });
});

// A box left with only spaces in it holds nothing a reader wrote. The board
// treats it as no note: it draws no box for it, and an emptied box goes away
// when the reader leaves it (ADR 0014).
describe("hasNoteText", () => {
  test("a note with words in it is a note", () => {
    expect(hasNoteText("look at the rate limit")).toBe(true);
    expect(hasNoteText("  x  ")).toBe(true);
  });

  test("nothing, or only spaces and line breaks, is no note", () => {
    expect(hasNoteText("")).toBe(false);
    expect(hasNoteText("   ")).toBe(false);
    expect(hasNoteText(" \n\t ")).toBe(false);
    expect(hasNoteText(null)).toBe(false);
    expect(hasNoteText(7)).toBe(false);
  });
});

describe("writeNote", () => {
  test("returns a new document and leaves the old one untouched", () => {
    const before = emptyDocument(NOW);
    const after = writeNote(before, ISSUE, "look at the API limits", LATER);
    expect(readNote(before, ISSUE)).toBe("");
    expect(readNote(after, ISSUE)).toBe("look at the API limits");
    expect(after.notes[ISSUE].updatedAt).toBe(LATER);
    expect(after.updatedAt).toBe(LATER);
  });

  // Additive only: a cleared note keeps its key and its timestamp, so the merge
  // can tell "I deleted this just now" from "the other device never had it".
  test("keeps a tombstone when a note is cleared", () => {
    const doc = writeNote(writeNote(emptyDocument(NOW), ISSUE, "draft", NOW), ISSUE, "", LATER);
    expect(Object.keys(doc.notes)).toContain(ISSUE);
    expect(readNote(doc, ISSUE)).toBe("");
    expect(doc.notes[ISSUE].updatedAt).toBe(LATER);
  });

  test("reads a note nobody wrote as an empty string", () => {
    expect(readNote(emptyDocument(NOW), "never-seen")).toBe("");
    expect(readNote(null, ISSUE)).toBe("");
  });
});

describe("serializeDocument and parseDocument", () => {
  test("round-trip through the text GitHub stores", () => {
    const doc = writeNote(emptyDocument(NOW), ISSUE, "cafe con leche", LATER);
    expect(parseDocument(serializeDocument(doc), NOW)).toEqual(doc);
  });

  test("a file a human broke still opens as an empty document", () => {
    const doc = parseDocument("{ not json", NOW);
    expect(doc.schemaVersion).toBe(SCHEMA_VERSION);
    expect(doc.notes).toEqual({});
  });

  test("the stored text ends with a newline, so GitHub shows no 'no newline' marker", () => {
    expect(serializeDocument(emptyDocument(NOW)).endsWith("\n")).toBe(true);
  });
});

describe("the document path", () => {
  test("is a fixed file name at the repository root", () => {
    expect(DOCUMENT_PATH).toBe("board.json");
  });
});

describe("the colour on a column", () => {
  const now = "2026-09-21T10:00:00.000Z";

  // The review row is painted like a column and is not one, so its id sits in
  // the same map beside them (ADR 0024).
  test("round-trips, for a column and for the review row", () => {
    let doc = writeColumnColour(emptyDocument(now), "todo", "blue", now);
    doc = writeColumnColour(doc, "reviews", "amber", now);
    expect(readColumnColour(doc, "todo")).toBe("blue");
    expect(readColumnColour(doc, "reviews")).toBe("amber");
  });

  // A part nobody has painted wears the colour the board ships for it, and a
  // record with nothing readable in it is not a choice anybody made (ADR 0024).
  test("anything never painted wears the colour the board ships", () => {
    expect(readColumnColour(emptyDocument(now), "todo")).toBe(defaultColour("todo"));
    expect(readColumnColour(null, "todo")).toBe(defaultColour("todo"));
    expect(readColumnColour({ colours: { todo: {} } }, "todo")).toBe(defaultColour("todo"));
    expect(readColumnColour(emptyDocument(now), "awaiting-review")).toBe("default");
  });

  // A colour a newer build knows and this one does not must not paint a column
  // with nothing. It reads as the default and is left in the file untouched.
  test("a colour this build does not know reads as the default", () => {
    const doc = writeColumnColour(emptyDocument(now), "todo", "chartreuse", now);
    expect(readColumnColour(doc, "todo")).toBe("default");
  });

  // Back to no colour keeps the record, like a cleared note and a card moved
  // back to automatic: the other device has to tell "cleared just now" from
  // "never set" (ADR 0002).
  test("clearing a colour keeps the record", () => {
    let doc = writeColumnColour(emptyDocument(now), "todo", "blue", now);
    doc = writeColumnColour(doc, "todo", "default", "2026-09-21T11:00:00.000Z");
    expect(readColumnColour(doc, "todo")).toBe("default");
    expect(doc.colours.todo.updatedAt).toBe("2026-09-21T11:00:00.000Z");
  });

  test("the document handed in is never changed", () => {
    const before = emptyDocument(now);
    writeColumnColour(before, "todo", "rose", now);
    expect(readColumnColour(before, "todo")).toBe(defaultColour("todo"));
  });
});

describe("whether a part of the board is shown", () => {
  const now = "2026-10-06T10:00:00.000Z";

  // Every part is on screen until the reader hides it. A record with nothing
  // readable in it is not a choice anybody made.
  test("every part is shown until the reader hides it", () => {
    expect(readAreaShown(emptyDocument(now), "todo")).toBe(true);
    expect(readAreaShown(emptyDocument(now), "reviews")).toBe(true);
    expect(readAreaShown(null, "done")).toBe(true);
    expect(readAreaShown({ visibility: { todo: {} } }, "todo")).toBe(true);
    expect(readAreaShown({ visibility: { todo: { shown: "no" } } }, "todo")).toBe(true);
  });

  test("round-trips, for a column and for the review row", () => {
    let doc = writeAreaShown(emptyDocument(now), "done", false, now);
    doc = writeAreaShown(doc, "reviews", false, now);
    expect(readAreaShown(doc, "done")).toBe(false);
    expect(readAreaShown(doc, "reviews")).toBe(false);
    expect(readAreaShown(doc, "todo")).toBe(true);
  });

  // Showing a part again keeps the record, like a cleared colour: the other
  // device has to tell "shown again just now" from "never hidden" (ADR 0002).
  test("showing a part again keeps the record", () => {
    let doc = writeAreaShown(emptyDocument(now), "done", false, now);
    doc = writeAreaShown(doc, "done", true, "2026-10-06T11:00:00.000Z");
    expect(readAreaShown(doc, "done")).toBe(true);
    expect(doc.visibility.done.updatedAt).toBe("2026-10-06T11:00:00.000Z");
  });

  test("the document handed in is never changed", () => {
    const before = emptyDocument(now);
    writeAreaShown(before, "done", false, now);
    expect(readAreaShown(before, "done")).toBe(true);
  });
});

describe("the theme", () => {
  const now = "2026-09-21T10:00:00.000Z";

  test("round-trips", () => {
    expect(readTheme(writeTheme(emptyDocument(now), "dark", now))).toBe("dark");
    expect(readTheme(writeTheme(emptyDocument(now), "light", now))).toBe("light");
  });

  test("nothing chosen follows the machine", () => {
    expect(readTheme(emptyDocument(now))).toBe("auto");
    expect(readTheme(null)).toBe("auto");
    expect(readTheme({ appearance: { theme: { updatedAt: now } } })).toBe("auto");
  });

  test("a theme this build does not know follows the machine", () => {
    expect(readTheme(writeTheme(emptyDocument(now), "solarized", now))).toBe("auto");
  });

  test("the document handed in is never changed", () => {
    const before = emptyDocument(now);
    writeTheme(before, "dark", now);
    expect(readTheme(before)).toBe("auto");
  });
});

describe("a card pushed down", () => {
  const now = "2026-09-21T10:00:00.000Z";

  test("round-trips", () => {
    expect(readPriority(writePriority(emptyDocument(now), "I_1", "low", now), "I_1")).toBe("low");
    expect(readPriority(writePriority(emptyDocument(now), "I_1", "high", now), "I_1")).toBe("high");
  });

  test("nothing marked is the ordinary priority", () => {
    expect(readPriority(emptyDocument(now), "I_1")).toBe("normal");
    expect(readPriority(null, "I_1")).toBe("normal");
    expect(readPriority({ priorities: { I_1: { updatedAt: now } } }, "I_1")).toBe("normal");
  });

  test("a priority this build does not know is the ordinary one", () => {
    expect(readPriority(writePriority(emptyDocument(now), "I_1", "urgent", now), "I_1")).toBe("normal");
  });

  // The mark belongs to the work, so it is filed under the item's node id and
  // never under the column or the row the card happens to sit in (ADR 0022).
  test("one card's mark says nothing about another's", () => {
    const document = writePriority(emptyDocument(now), "I_1", "low", now);
    expect(readPriority(document, "I_2")).toBe("normal");
  });

  // A record is only ever added, never removed: a key that disappears reads as
  // "this device never saw it", and the older remote value comes back (ADR 0002).
  test("taking the mark off keeps the record", () => {
    const marked = writePriority(emptyDocument(now), "I_1", "low", now);
    const later = "2026-09-21T11:00:00.000Z";
    const cleared = writePriority(marked, "I_1", "normal", later);
    expect(readPriority(cleared, "I_1")).toBe("normal");
    expect(cleared.priorities.I_1.updatedAt).toBe(later);
  });

  test("the document handed in is never changed", () => {
    const before = emptyDocument(now);
    writePriority(before, "I_1", "low", now);
    expect(readPriority(before, "I_1")).toBe("normal");
  });
});

describe("what each part of the board counts", () => {
  const now = "2026-09-22T10:00:00.000Z";

  test("round-trips both answers", () => {
    const document = writeCounting(emptyDocument(now), "ongoing", { counted: false, withLowPriority: false }, now);
    expect(readCounting(document, "ongoing")).toEqual({ counted: false, withLowPriority: false });
  });

  // Nothing chosen is the default, which counts the four areas where work is
  // moving and leaves nothing out of a badge (ADR 0030).
  test("nothing chosen is the default for that area", () => {
    expect(readCounting(emptyDocument(now), "ongoing")).toEqual({ counted: true, withLowPriority: true });
    expect(readCounting(emptyDocument(now), "todo")).toEqual({ counted: false, withLowPriority: true });
    expect(readCounting(null, "reviews")).toEqual({ counted: true, withLowPriority: true });
  });

  // Half a record is what a newer build writing one more answer would leave
  // behind. The half that is there is kept, and the rest is the default.
  test("half a record keeps what it says and defaults the rest", () => {
    const document = { counting: { todo: { counted: true, updatedAt: now } } };
    expect(readCounting(document, "todo")).toEqual({ counted: true, withLowPriority: true });
  });

  test("anything that is not an answer is the default", () => {
    const document = { counting: { todo: { counted: "yes", withLowPriority: 7, updatedAt: now } } };
    expect(readCounting(document, "todo")).toEqual({ counted: false, withLowPriority: true });
  });

  test("one area's choice says nothing about another's", () => {
    const document = writeCounting(emptyDocument(now), "ongoing", { counted: false, withLowPriority: false }, now);
    expect(readCounting(document, "reviews")).toEqual({ counted: true, withLowPriority: true });
  });

  test("the document handed in is never changed", () => {
    const before = emptyDocument(now);
    writeCounting(before, "ongoing", { counted: false, withLowPriority: false }, now);
    expect(readCounting(before, "ongoing").counted).toBe(true);
  });
});

describe("the lines the reader copies from a card (ADR 0031)", () => {
  const now = "2026-09-22T10:00:00.000Z";
  const later = "2026-09-22T11:00:00.000Z";
  // The lines the reader wrote, without the one a new board starts with.
  const readOwn = (document) => readCopyActions(document).filter((one) => one.id !== "branch-name");

  test("round-trips one action", () => {
    const document = writeCopyAction(
      emptyDocument(now),
      "a1",
      { label: "Implement", template: "/implement-issue #{N}", createdAt: now },
      now,
    );
    expect(readOwn(document)).toEqual([
      { id: "a1", label: "Implement", template: "/implement-issue #{N}", icon: "", areas: [], position: null, createdAt: now },
    ]);
  });

  // "Copy branch name" was a fixed menu row (ADR 0021). It is a line the board
  // starts with now, read in and never written until the reader changes it.
  test("a new board reads one line, the branch, and the file holds none", () => {
    const document = emptyDocument(now);
    expect(readCopyActions(document).map((one) => one.template)).toEqual(["{BRANCH}"]);
    expect(document.copyActions).toEqual({});
  });

  test("the starting line, once removed, is not read again", () => {
    const document = removeCopyAction(emptyDocument(now), "branch-name", later);
    expect(readCopyActions(document)).toEqual([]);
  });

  // The edit keeps the starting line's place: the menu row does not jump below
  // the reader's own lines the first time they rename it.
  test("the starting line, once edited, keeps its place above the reader's lines", () => {
    const own = writeCopyAction(emptyDocument(now), "a1", { label: "Ask", template: "{URL}", createdAt: now }, now);
    const [branch] = readCopyActions(own);
    const edited = writeCopyAction(own, branch.id, { ...branch, label: "Branch" }, later);
    expect(readCopyActions(edited).map((one) => one.label)).toEqual(["Branch", "Ask"]);
  });

  // The row in Settings stays on the page while the reader types, so it holds
  // the line as it was drawn. An edit written over that old copy put the old
  // name back the moment the reader typed in the other box.
  test("an edit changes what it names and keeps every earlier edit", () => {
    const one = writeCopyAction(emptyDocument(now), "a1", { label: "Ask", template: "{URL}", areas: ["todo"], createdAt: now }, now);
    const renamed = editCopyAction(one, "a1", { label: "Ask again" }, later);
    const both = editCopyAction(renamed, "a1", { template: "#{N}" }, later);
    expect(both.copyActions.a1).toMatchObject({ label: "Ask again", template: "#{N}", areas: ["todo"], createdAt: now });
    expect(one.copyActions.a1.label).toBe("Ask");
  });

  test("an edit of the starting line keeps the words it did not name", () => {
    const edited = editCopyAction(emptyDocument(now), "branch-name", { label: "Branch" }, later);
    expect(edited.copyActions["branch-name"]).toMatchObject({ label: "Branch", template: "{BRANCH}" });
  });

  // A reader who clears the second box to retype it has a line with nothing to
  // copy for a moment, and its name must survive that moment.
  test("an edit of a line whose text was just cleared keeps its name", () => {
    const one = writeCopyAction(emptyDocument(now), "a1", { label: "Ask", template: "{URL}" }, now);
    const cleared = editCopyAction(one, "a1", { template: "" }, later);
    expect(editCopyAction(cleared, "a1", { template: "{N}" }, later).copyActions.a1).toMatchObject({ label: "Ask", template: "{N}" });
  });

  test("round-trips the parts of the board the reader picked for a line", () => {
    const document = writeCopyAction(emptyDocument(now), "a1", { label: "Ask", template: "{URL}", areas: ["todo"] }, now);
    expect(readOwn(document)[0].areas).toEqual(["todo"]);
  });

  // Like the icon: Add, an edit of the text and Remove do not name the parts,
  // and they must not quietly widen a line back to everywhere.
  test("a write that does not name the parts keeps the ones already there", () => {
    const one = writeCopyAction(emptyDocument(now), "a1", { label: "Ask", template: "{URL}", areas: ["todo"] }, now);
    const edited = writeCopyAction(one, "a1", { label: "Ask again", template: "{URL}" }, later);
    expect(edited.copyActions.a1.areas).toEqual(["todo"]);
    expect(removeCopyAction(one, "a1", later).copyActions.a1.areas).toEqual(["todo"]);
    expect(writeCopyAction(one, "a1", { label: "Ask", template: "{URL}", areas: [] }, later).copyActions.a1.areas).toEqual([]);
  });

  // The reader's order. Like the icon, only a write that names a position
  // changes it, so an edit of the text does not send a moved line back.
  test("round-trips the position the reader moved a line to, and an edit keeps it", () => {
    const one = writeCopyAction(emptyDocument(now), "a1", { label: "Ask", template: "{URL}", position: 5 }, now);
    expect(readOwn(one)[0].position).toBe(5);
    const edited = writeCopyAction(one, "a1", { label: "Ask again", template: "{URL}" }, later);
    expect(edited.copyActions.a1.position).toBe(5);
    expect(removeCopyAction(one, "a1", later).copyActions.a1.position).toBe(5);
  });

  test("a line never moved stores no position", () => {
    const one = writeCopyAction(emptyDocument(now), "a1", { label: "Ask", template: "{URL}" }, now);
    expect(Object.hasOwn(one.copyActions.a1, "position")).toBe(false);
  });

  test("round-trips the icon the reader picked", () => {
    const document = writeCopyAction(emptyDocument(now), "a1", { label: "Ask", template: "{URL}", icon: "eye" }, now);
    expect(readOwn(document)[0].icon).toBe("eye");
  });

  // The Add button and the remove write a line without naming its icon. The
  // icon is the reader's choice, so only a write that names one changes it.
  test("a write that does not name the icon keeps the one already there", () => {
    const one = writeCopyAction(emptyDocument(now), "a1", { label: "Ask", template: "{URL}", icon: "🚀" }, now);
    const edited = writeCopyAction(one, "a1", { label: "Ask again", template: "{URL}" }, later);
    expect(edited.copyActions.a1.icon).toBe("🚀");
    expect(removeCopyAction(one, "a1", later).copyActions.a1.icon).toBe("🚀");
  });

  test("an empty icon takes the icon off", () => {
    const one = writeCopyAction(emptyDocument(now), "a1", { label: "Ask", template: "{URL}", icon: "eye" }, now);
    expect(writeCopyAction(one, "a1", { label: "Ask", template: "{URL}", icon: "" }, later).copyActions.a1.icon).toBe("");
  });

  // The board ships one line and no more: "Copy branch name", which was a
  // fixed menu row before the reader could write lines (ADR 0021, ADR 0031).
  test("a new board starts with the branch line and nothing else", () => {
    expect(readCopyActions(emptyDocument(now)).map((one) => one.id)).toEqual(["branch-name"]);
    expect(readCopyActions(null).map((one) => one.id)).toEqual(["branch-name"]);
  });

  // A removed action keeps its key with an empty template, the same way a
  // cleared note keeps its key. Dropping the key would let the other device
  // bring the action back on the next merge (ADR 0002).
  test("a removed action keeps its key, so the other device hears about it", () => {
    const one = writeCopyAction(emptyDocument(now), "a1", { label: "Implement", template: "#{N}" }, now);
    const gone = removeCopyAction(one, "a1", later);
    expect(readOwn(gone)).toEqual([]);
    expect(gone.copyActions.a1.template).toBe("");
    expect(gone.copyActions.a1.updatedAt).toBe(later);
  });

  test("a removed action keeps the name it was made under, so the merge can read it", () => {
    const one = writeCopyAction(emptyDocument(now), "a1", { label: "Implement", template: "#{N}", createdAt: now }, now);
    expect(removeCopyAction(one, "a1", later).copyActions.a1.createdAt).toBe(now);
  });

  test("writing one action says nothing about another", () => {
    const one = writeCopyAction(emptyDocument(now), "a1", { label: "One", template: "#{N}" }, now);
    const two = writeCopyAction(one, "a2", { label: "Two", template: "{URL}" }, later);
    expect(readOwn(two).map((action) => action.label)).toEqual(["One", "Two"]);
  });

  test("the document handed in is never changed", () => {
    const before = emptyDocument(now);
    writeCopyAction(before, "a1", { label: "One", template: "#{N}" }, now);
    expect(readOwn(before)).toEqual([]);
  });
});

describe("the colour a part of the board opens with (ADR 0024)", () => {
  const now = "2026-09-22T10:00:00.000Z";

  test("a part nobody has painted wears the colour the board ships", () => {
    expect(readColumnColour(emptyDocument(now), "ongoing")).toBe("blue");
    expect(readColumnColour(null, "reviews")).toBe("violet");
    expect(readColumnColour(emptyDocument(now), "done")).toBe("default");
  });

  // The reader's hand wins over what the board ships, and "None" is a choice
  // like any other: a column they cleared stays cleared.
  test("a colour the reader chose wins, and so does the None they chose", () => {
    const painted = writeColumnColour(emptyDocument(now), "ongoing", "rose", now);
    expect(readColumnColour(painted, "ongoing")).toBe("rose");
    const cleared = writeColumnColour(emptyDocument(now), "ongoing", "default", now);
    expect(readColumnColour(cleared, "ongoing")).toBe("default");
  });
});

describe("a note the reader keeps out of the cleanup (ADR 0043)", () => {
  // Every note is a candidate until the reader says otherwise.
  test("a note nobody answered for is suggested", () => {
    expect(readNoteSuggested(emptyDocument(NOW), ISSUE)).toBe(true);
  });

  test("the reader can keep one, and change their mind later", () => {
    const kept = writeNoteSuggested(emptyDocument(NOW), ISSUE, false, NOW);
    expect(readNoteSuggested(kept, ISSUE)).toBe(false);
    expect(readNoteSuggested(writeNoteSuggested(kept, ISSUE, true, LATER), ISSUE)).toBe(true);
  });

  // The answer travels with the board, so another device does not suggest the
  // same note again.
  test("is saved in its own map, filed under the item's node id", () => {
    expect(RECORD_MAPS).toContain("cleanup");
    const kept = writeNoteSuggested(emptyDocument(NOW), ISSUE, false, NOW);
    expect(kept.cleanup[ISSUE]).toEqual({ suggested: false, updatedAt: NOW });
  });

  test("an unreadable record reads as suggested", () => {
    const odd = { ...emptyDocument(NOW), cleanup: { [ISSUE]: { suggested: "no", updatedAt: NOW } } };
    expect(readNoteSuggested(odd, ISSUE)).toBe(true);
  });
});

describe("whether a part of every card is shown", () => {
  const now = "2026-10-10T10:00:00.000Z";

  // Every part of a card is on it until the reader hides it, so a board that
  // has never been to Settings looks exactly as it did before (ADR 0047).
  test("every part is shown until the reader hides it", () => {
    expect(readCardPartShown(emptyDocument(now), "labels")).toBe(true);
    expect(readCardPartShown(null, "fields")).toBe(true);
    expect(readCardPartShown({ cardParts: { labels: {} } }, "labels")).toBe(true);
    expect(readCardPartShown({ cardParts: { labels: { shown: "no" } } }, "labels")).toBe(true);
  });

  test("round-trips, one part at a time", () => {
    let doc = writeCardPartShown(emptyDocument(now), "milestone", false, now);
    doc = writeCardPartShown(doc, "fields", false, now);
    expect(readCardPartShown(doc, "milestone")).toBe(false);
    expect(readCardPartShown(doc, "fields")).toBe(false);
    expect(readCardPartShown(doc, "labels")).toBe(true);
  });

  // Showing a part again keeps the record, like a part of the board shown
  // again: the other device has to tell "shown again" from "never hidden".
  test("showing a part again keeps the record", () => {
    let doc = writeCardPartShown(emptyDocument(now), "labels", false, now);
    doc = writeCardPartShown(doc, "labels", true, "2026-10-10T11:00:00.000Z");
    expect(readCardPartShown(doc, "labels")).toBe(true);
    expect(doc.cardParts.labels.updatedAt).toBe("2026-10-10T11:00:00.000Z");
  });

  // A card part is not a part of the board: hiding the labels must not hide a
  // column that happens to share an id, or the other way round.
  test("is kept apart from the parts of the board", () => {
    const doc = writeCardPartShown(emptyDocument(now), "labels", false, now);
    expect(readAreaShown(doc, "labels")).toBe(true);
  });

  test("the document handed in is never changed", () => {
    const before = emptyDocument(now);
    writeCardPartShown(before, "labels", false, now);
    expect(readCardPartShown(before, "labels")).toBe(true);
  });
});

describe("the order of a field's values (ADR 0055)", () => {
  const now = "2026-12-30T10:00:00.000Z";

  test("it is kept for each field by its name, and the document handed in is not changed", () => {
    const before = emptyDocument(now);
    const doc = writeFieldOrder(before, "Priority", ["High", "Low"], now);
    expect(readFieldOrder(doc, "Priority")).toEqual(["High", "Low"]);
    expect(readFieldOrder(doc, "Impact")).toEqual([]);
    expect(readFieldOrder(before, "Priority")).toEqual([]);
    expect(RECORD_MAPS).toContain("fieldOrders");
  });

  // Like a cleared note: the other device has to tell "reset just now" from
  // "never set" (ADR 0002).
  test("a reset keeps the record, empty", () => {
    const doc = writeFieldOrder(writeFieldOrder(null, "Priority", ["Low"], now), "Priority", [], now);
    expect(readFieldOrder(doc, "Priority")).toEqual([]);
    expect(doc.fieldOrders.Priority.updatedAt).toBe(now);
  });

  test("an unreadable record reads as none", () => {
    expect(readFieldOrder({ fieldOrders: { Priority: { values: "High" } } }, "Priority")).toEqual([]);
    expect(readFieldOrder({ fieldOrders: { Priority: { values: ["High", 3, ""] } } }, "Priority")).toEqual(["High"]);
    expect(readFieldOrder(null, "Priority")).toEqual([]);
  });
});
