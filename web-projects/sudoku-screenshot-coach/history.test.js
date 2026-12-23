import { describe, test, expect } from "bun:test";
import { HISTORY_LIMIT, canRedo, canUndo, createHistory, record, redo, undo } from "./history.js";

describe("history", () => {
  test("starts with nothing to undo or redo", () => {
    const history = createHistory("a");
    expect(history.present).toBe("a");
    expect(canUndo(history)).toBe(false);
    expect(canRedo(history)).toBe(false);
    expect(undo(history)).toBe(history);
    expect(redo(history)).toBe(history);
  });

  test("walks back and forward through the recorded snapshots", () => {
    const history = record(record(createHistory("a"), "b"), "c");
    const back = undo(history);
    expect(back.present).toBe("b");
    expect(undo(back).present).toBe("a");
    expect(redo(back).present).toBe("c");
  });

  test("a new change after an undo drops the snapshots ahead of it", () => {
    const history = record(undo(record(createHistory("a"), "b")), "c");
    expect(canRedo(history)).toBe(false);
    expect(undo(history).present).toBe("a");
  });

  test("never changes the history it is given", () => {
    const history = record(createHistory("a"), "b");
    record(history, "c");
    undo(history);
    expect(history).toEqual({ past: ["a"], present: "b", future: [] });
  });

  test("forgets the oldest snapshot past the limit", () => {
    let history = createHistory(0);
    for (let n = 1; n <= HISTORY_LIMIT + 5; n += 1) history = record(history, n);
    expect(history.past.length).toBe(HISTORY_LIMIT);
    expect(history.past[0]).toBe(5);
  });
});
