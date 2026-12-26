import { describe, expect, test } from "bun:test";
import { createHistory } from "./history.js";

describe("history", () => {
  test("undo and redo walk the recorded states", () => {
    const history = createHistory({ n: 1 });
    history.push({ n: 2 });
    expect(history.undo()).toEqual({ n: 1 });
    expect(history.redo()).toEqual({ n: 2 });
    expect(history.redo()).toBeNull();
  });
  test("a new state drops the redo branch, and an equal state is ignored", () => {
    const history = createHistory({ n: 1 });
    history.push({ n: 2 });
    history.undo();
    history.push({ n: 1 });
    expect(history.canRedo()).toBe(true);
    history.push({ n: 3 });
    expect(history.canRedo()).toBe(false);
    expect(history.undo()).toEqual({ n: 1 });
    expect(history.undo()).toBeNull();
  });
});
