// Undo and redo for one image. It stores plain JSON states.

export function createHistory(initial, limit = 100) {
  const states = [JSON.stringify(initial)];
  let at = 0;
  const read = () => JSON.parse(states[at]);
  return {
    push(state) {
      const text = JSON.stringify(state);
      if (text === states[at]) return;
      states.splice(at + 1, Infinity, text);
      if (states.length > limit) states.shift();
      at = states.length - 1;
    },
    undo: () => (at > 0 ? (at--, read()) : null),
    redo: () => (at < states.length - 1 ? (at++, read()) : null),
    canUndo: () => at > 0,
    canRedo: () => at < states.length - 1,
  };
}
