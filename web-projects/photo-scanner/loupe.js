// Where the magnifier goes: near the pointer, inside the screen, never under the finger.

export function placeLoupe(point, size, viewport, gap = 56, margin = 8) {
  const clamp = (value, max) => Math.min(Math.max(value, margin), max - size - margin);
  const above = point.y - gap - size;
  if (above >= margin) return { left: clamp(point.x - size / 2, viewport.width), top: above };
  // No room above: go to the side that has more space.
  const toLeft = point.x > viewport.width / 2;
  const side = toLeft ? point.x - gap - size : point.x + gap;
  const left = clamp(side, viewport.width);
  const fits = toLeft ? left + size < point.x : left > point.x;
  if (fits) return { left, top: clamp(point.y - size / 2, viewport.height) };
  return { left: clamp(point.x - size / 2, viewport.width), top: clamp(point.y + gap, viewport.height) };
}
