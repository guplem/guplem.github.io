// Undo and redo over whole snapshots. A snapshot is any value the caller never
// changes in place. Every function returns a new history and leaves its input
// alone, so the page can hold one reference and swap it.

/** How many steps back the history remembers. */
export const HISTORY_LIMIT = 200;

/** @returns {{past: Array, present: any, future: Array}} */
export const createHistory = (present) => ({ past: [], present, future: [] });

export const canUndo = (history) => history.past.length > 0;
export const canRedo = (history) => history.future.length > 0;

/** Add a snapshot. Whatever was undone before it can no longer be redone. */
export function record(history, snapshot) {
  return { past: [...history.past, history.present].slice(-HISTORY_LIMIT), present: snapshot, future: [] };
}

/** One step back, or the same history when there is none. */
export function undo(history) {
  if (!canUndo(history)) return history;
  return {
    past: history.past.slice(0, -1),
    present: history.past.at(-1),
    future: [history.present, ...history.future],
  };
}

/** One step forward again, or the same history when there is none. */
export function redo(history) {
  if (!canRedo(history)) return history;
  return {
    past: [...history.past, history.present],
    present: history.future[0],
    future: history.future.slice(1),
  };
}
