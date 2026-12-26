// The outline editor: an SVG over the source picture, with handles and a magnifier.
// Outline points are normalised 0..1. The SVG uses the displayed pixel size.

import { edgeCurve, nearestOnOutline, insertPoint, movePoint, removePoint, cloneOutline } from "./outline.js";
import { placeLoupe } from "./loupe.js";

const NS = "http://www.w3.org/2000/svg";
const LOUPE_SIZE = 240;
const LOUPE_ZOOM = 5; // screen pixels per source pixel
const CORNER_NAMES = ["Top left", "Top right", "Bottom right", "Bottom left"];
const EDGE_NAMES = ["top", "right", "bottom", "left"];

/**
 * @param {object} parts svg, canvas, loupe elements and onChange(outline), onCommit(outline) callbacks
 */
export function createEditor({ svg, canvas, loupe, onChange, onCommit }) {
  let outline = null;
  let bitmap = null;
  let source = { width: 1, height: 1 };
  let shown = { width: 1, height: 1 };
  let drag = null;
  let lastTap = null;
  let focused = null;
  const handles = new Map();

  const make = (tag, attributes, parent) => {
    const element = document.createElementNS(NS, tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    parent.append(element);
    return element;
  };
  const shade = make("path", { class: "shade", "fill-rule": "evenodd" }, svg);
  const lines = make("path", { class: "edge-line" }, svg);
  const hits = [0, 1, 2, 3].map((edge) => make("path", { class: "edge-hit", "data-edge": edge }, svg));
  const handleLayer = make("g", {}, svg);

  const aspect = () => source.width / source.height;
  const screen = (point) => `${(point.x * shown.width).toFixed(1)},${(point.y * shown.height).toFixed(1)}`;
  const pointerPoint = (event) => {
    const box = svg.getBoundingClientRect();
    return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
  };
  const positionOf = (handle) => (handle.kind === "corner" ? outline.corners[handle.corner] : outline.edges[handle.edge][handle.index]);
  const keyOf = (handle) => (handle.kind === "corner" ? `c${handle.corner}` : handle.kind === "point" ? `p${handle.edge}-${handle.index}` : `g${handle.edge}`);
  const commit = () => onCommit(cloneOutline(outline));
  const change = (next) => {
    outline = next;
    draw();
    onChange(cloneOutline(outline));
  };

  function handleList() {
    const list = outline.corners.map((point, corner) => ({ handle: { kind: "corner", corner }, point, label: `${CORNER_NAMES[corner]} corner` }));
    outline.edges.forEach((points, edge) => {
      points.forEach((point, index) => list.push({ handle: { kind: "point", edge, index }, point, label: `Point ${index + 1} on the ${EDGE_NAMES[edge]} edge` }));
      if (!points.length) {
        const curve = edgeCurve(outline, edge, aspect(), 2);
        const a = curve[0];
        const b = curve[curve.length - 1];
        list.push({ handle: { kind: "ghost", edge }, point: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } });
      }
    });
    return list;
  }

  function draw() {
    if (!outline) return;
    const curves = [0, 1, 2, 3].map((edge) => edgeCurve(outline, edge, aspect(), 48).map(screen));
    curves.forEach((curve, edge) => hits[edge].setAttribute("d", `M${curve.join("L")}`));
    lines.setAttribute("d", curves.map((curve) => `M${curve.join("L")}`).join(""));
    const ring = curves.flatMap((curve) => curve.slice(0, -1));
    shade.setAttribute("d", `M0,0H${shown.width}V${shown.height}H0Z M${ring.join("L")}Z`);

    const wanted = new Set();
    for (const { handle, point, label } of handleList()) {
      const key = keyOf(handle);
      wanted.add(key);
      let element = handles.get(key);
      if (!element) {
        element = make("g", { class: `handle ${handle.kind}` }, handleLayer);
        if (handle.kind !== "ghost") {
          element.setAttribute("tabindex", "0");
          element.setAttribute("role", "button");
        }
        make("circle", { class: "hit", r: handle.kind === "ghost" ? 16 : 22 }, element);
        make("circle", { class: "dot", r: handle.kind === "corner" ? 9 : handle.kind === "point" ? 7 : 5 }, element);
        element.handle = handle;
        element.addEventListener("focus", () => {
          focused = element.handle;
          if (!drag && element.matches(":focus-visible")) showLoupe(positionOf(focused));
        });
        element.addEventListener("blur", () => {
          focused = null;
          if (!drag) hideLoupe();
        });
        handles.set(key, element);
      }
      if (label) element.setAttribute("aria-label", `${label}. Arrow keys move it.`);
      element.setAttribute("transform", `translate(${screen(point)})`);
    }
    for (const [key, element] of handles) {
      if (!wanted.has(key)) {
        element.remove();
        handles.delete(key);
      }
    }
  }

  function showLoupe(point, pointer) {
    if (!bitmap) return;
    const ratio = window.devicePixelRatio || 1;
    loupe.hidden = false;
    loupe.width = loupe.height = LOUPE_SIZE * ratio;
    const box = svg.getBoundingClientRect();
    const near = pointer ?? { x: box.left + point.x * box.width, y: box.top + point.y * box.height };
    const spot = placeLoupe(near, LOUPE_SIZE, { width: document.documentElement.clientWidth, height: window.innerHeight });
    loupe.style.left = `${spot.left}px`;
    loupe.style.top = `${spot.top}px`;

    const context = loupe.getContext("2d");
    context.scale(ratio, ratio);
    context.imageSmoothingEnabled = true;
    context.fillStyle = "#222";
    context.fillRect(0, 0, LOUPE_SIZE, LOUPE_SIZE);
    const span = LOUPE_SIZE / LOUPE_ZOOM; // source pixels across the loupe
    const toBitmap = bitmap.width / source.width;
    const left = point.x * source.width - span / 2;
    const top = point.y * source.height - span / 2;
    context.drawImage(bitmap, left * toBitmap, top * toBitmap, span * toBitmap, span * toBitmap, 0, 0, LOUPE_SIZE, LOUPE_SIZE);

    const stroke = (color, width, path) => {
      context.strokeStyle = color;
      context.lineWidth = width;
      context.beginPath();
      path();
      context.stroke();
    };
    const edges = () => {
      for (let edge = 0; edge < 4; edge++) {
        edgeCurve(outline, edge, aspect(), 200).forEach((p, i) => {
          const x = (p.x * source.width - left) * LOUPE_ZOOM;
          const y = (p.y * source.height - top) * LOUPE_ZOOM;
          if (i) context.lineTo(x, y);
          else context.moveTo(x, y);
        });
      }
    };
    // The dashes let the reader see the paper edge under the line.
    context.setLineDash([6, 9]);
    stroke("rgba(0,0,0,.45)", 2.5, edges);
    stroke("#4de1ff", 1.25, edges);
    context.setLineDash([]);
    const c = LOUPE_SIZE / 2;
    const cross = () => {
      for (const [dx, dy] of [[1, 1], [1, -1]]) {
        context.moveTo(c - 13 * dx, c - 13 * dy);
        context.lineTo(c - 3 * dx, c - 3 * dy);
        context.moveTo(c + 3 * dx, c + 3 * dy);
        context.lineTo(c + 13 * dx, c + 13 * dy);
      }
    };
    stroke("#000", 3.5, cross);
    stroke("#fff", 1.5, cross);
    context.fillStyle = "#ff3d71";
    context.fillRect(c - 1, c - 1, 2, 2);
  }

  const hideLoupe = () => (loupe.hidden = true);

  function addPoint(position) {
    const near = nearestOnOutline(outline, position, aspect());
    change(insertPoint(outline, near.edge, near.index, near.point));
    return { kind: "point", edge: near.edge, index: near.index };
  }

  const targetOf = (event) => {
    const element = event.target.closest?.(".handle");
    if (element) return element.handle;
    return event.target.dataset?.edge !== undefined ? { kind: "edge" } : null;
  };

  // Chrome ignores touch-action on shapes inside an SVG. Stop the page scroll here.
  svg.addEventListener("touchstart", (event) => targetOf(event) && event.preventDefault(), { passive: false });

  svg.addEventListener("pointerdown", (event) => {
    if (!outline || drag || event.button !== 0) return;
    const target = targetOf(event);
    if (!target) return;
    event.preventDefault();
    svg.setPointerCapture(event.pointerId);
    const at = pointerPoint(event);
    const onEdge = target.kind === "edge" || target.kind === "ghost";
    // Keep the grab offset, so the point does not jump to the pointer.
    const origin = onEdge ? nearestOnOutline(outline, at, aspect()).point : positionOf(target);
    drag = {
      id: event.pointerId,
      handle: onEdge ? null : target,
      origin,
      offset: { x: origin.x - at.x, y: origin.y - at.y },
      start: { x: event.clientX, y: event.clientY },
      moved: false,
    };
    if (!onEdge) {
      handles.get(keyOf(target))?.focus({ preventScroll: true });
      showLoupe(origin, drag.start);
    }
  });

  svg.addEventListener("pointermove", (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    if (!drag.moved && Math.hypot(event.clientX - drag.start.x, event.clientY - drag.start.y) < 4) return;
    drag.moved = true;
    drag.handle ??= addPoint(drag.origin);
    const at = pointerPoint(event);
    change(movePoint(outline, drag.handle, { x: at.x + drag.offset.x, y: at.y + drag.offset.y }));
    showLoupe(positionOf(drag.handle), { x: event.clientX, y: event.clientY });
  });

  function endDrag(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const done = drag;
    drag = null;
    hideLoupe();
    if (done.moved) {
      lastTap = null;
      commit();
      return;
    }
    if (event.type === "pointercancel") return;
    // Two taps in the same place: add a point on an edge, or remove the point under them.
    const double = lastTap && event.timeStamp - lastTap.time < 400 && Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) < 24;
    lastTap = double ? null : { time: event.timeStamp, x: event.clientX, y: event.clientY };
    if (double) toggle(done.handle, done.origin);
  }
  svg.addEventListener("pointerup", endDrag);
  svg.addEventListener("pointercancel", endDrag);

  function toggle(handle, position) {
    if (!handle) addPoint(position);
    else if (handle.kind === "point") change(removePoint(outline, handle));
    else return;
    commit();
  }

  svg.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    if (!outline || drag) return;
    const target = targetOf(event);
    if (!target) return;
    lastTap = null;
    toggle(target.kind === "point" || target.kind === "corner" ? target : null, pointerPoint(event));
  });

  svg.addEventListener("keydown", (event) => {
    if (!focused || !outline) return;
    if ((event.key === "Delete" || event.key === "Backspace") && focused.kind === "point") {
      event.preventDefault();
      change(removePoint(outline, focused));
      hideLoupe();
      commit();
      return;
    }
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!step) return;
    event.preventDefault();
    const size = event.shiftKey ? 10 : 1;
    const point = positionOf(focused);
    change(movePoint(outline, focused, { x: point.x + (step[0] * size) / source.width, y: point.y + (step[1] * size) / source.height }));
    showLoupe(positionOf(focused));
    commit();
  });

  function layout() {
    if (!bitmap) return;
    const frame = canvas.parentElement.parentElement;
    const maxWidth = frame.clientWidth - 32;
    const maxHeight = Math.max(260, window.innerHeight * 0.62);
    const scale = Math.min(maxWidth / source.width, maxHeight / source.height);
    shown = { width: Math.max(1, Math.round(source.width * scale)), height: Math.max(1, Math.round(source.height * scale)) };
    const ratio = window.devicePixelRatio || 1;
    canvas.width = shown.width * ratio;
    canvas.height = shown.height * ratio;
    canvas.style.width = svg.style.width = `${shown.width}px`;
    canvas.style.height = svg.style.height = `${shown.height}px`;
    svg.setAttribute("viewBox", `0 0 ${shown.width} ${shown.height}`);
    const context = canvas.getContext("2d");
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    draw();
  }

  return {
    /** Show a picture and its outline. `size` is the source size that the engine holds. */
    show(nextBitmap, size, nextOutline) {
      bitmap = nextBitmap;
      source = size;
      outline = cloneOutline(nextOutline);
      drag = null;
      layout();
    },
    set(nextOutline) {
      outline = cloneOutline(nextOutline);
      draw();
    },
    clear() {
      bitmap = outline = drag = null;
      hideLoupe();
    },
    layout,
    isDragging: () => Boolean(drag?.moved),
  };
}
