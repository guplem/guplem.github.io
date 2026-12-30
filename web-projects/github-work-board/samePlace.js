// Which control, after a redraw, is the one the reader was on.
//
// The board rebuilds its lists whole, so the control that held the keyboard is
// gone, and a new one like it stands somewhere in the same list. `app.js`
// finds the controls of the same shape; this file picks one.

/**
 * @param labels the words on each control of the same shape, in page order
 * @param was `{ label, index }`: the words and the place of the old control
 * @returns the index of the same control, or -1 when it is gone
 */
export function samePlace(labels, was) {
  const list = Array.isArray(labels) ? labels : [];
  if (!was) return -1;
  if (list[was.index] === was.label) return was.index;
  const moved = list.indexOf(was.label);
  if (moved !== -1) return moved;
  // Its words changed with the press ("Show" became "Hide").
  return was.index < list.length ? was.index : -1;
}
