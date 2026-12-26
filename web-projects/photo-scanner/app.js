// Page glue: the queue, the automatic pass, the review carousel and the downloads.

import { createRenderCache, renderKey } from "./renderCache.js";
import { createEngine } from "./engine.js";
import { cloneOutline, fullOutline, isUsable } from "./outline.js";
import { outputSize } from "./warp.js";
import { createEditor } from "./editor.js";
import { createHistory } from "./history.js";
import { DEFAULT_SHAPE, FORMATS, fitBox, planShape } from "./shape.js";
import { changedShare, glareMessage } from "./glareStatus.js";
import { NO_GLARE, insetOutline, outputName, stepCandidate, uniqueNames } from "./batch.js";
import { buildZip } from "./zip.js";
import { readStamp, renderDeployLine } from "./deployStamp.js";
import { escapeHtml, say } from "./deployText.js";

const $ = (id) => document.getElementById(id);
const PREVIEW_DRAG = 700;
const PREVIEW_REST = 1400;

const engine = createEngine();
/** @type {any[]} */
let items = [];
let current = 0;
let choices = { borders: true, glare: true };
let started = false;
let pumping = false;
let comparing = false;
let view = null; // { id, bitmap } of the picture in the editor
let nextId = 1;

const item = () => items[current];
const ready = () => item()?.status === "ready";

const editor = createEditor({
  svg: $("overlay"),
  canvas: $("source"),
  loupe: $("loupe"),
  onChange(outline) {
    item().outline = outline;
    requestRender();
  },
  onCommit() {
    record();
    refreshControls();
    requestRender();
  },
});

// ---------- Intake ----------

const decode = (file) => createImageBitmap(file, { imageOrientation: "from-image" });

async function thumbnailOf(file) {
  const bitmap = await decode(file);
  const scale = Math.min(1, 240 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.8);
}

let adding = Promise.resolve();

/** Decode files one at a time, so a large batch does not fill the memory. */
function addFiles(files) {
  const list = [...files];
  if (!list.length) return;
  $("problems").hidden = true;
  adding = adding.then(async () => {
    const bad = [];
    for (const file of list) {
      try {
        items.push({ id: `photo-${nextId++}`, file, name: file.name || "pasted", thumb: await thumbnailOf(file), status: "queued" });
        renderLists();
      } catch {
        bad.push(file.name || "pasted file");
      }
    }
    if (bad.length) problem(`Could not read ${bad.join(", ")}. The browser cannot open this format (HEIC is a common one). Save it as JPEG and add it again.`);
    if (started) pump();
  });
}

function problem(text) {
  $("problems").textContent = text;
  $("problems").hidden = false;
}

function renderLists() {
  $("queue").replaceChildren(
    ...(started ? [] : items).map((entry) => {
      const li = document.createElement("li");
      const image = Object.assign(document.createElement("img"), { src: entry.thumb, alt: entry.name });
      const remove = Object.assign(document.createElement("button"), { type: "button", textContent: "✕", ariaLabel: `Remove ${entry.name}` });
      remove.onclick = () => {
        items = items.filter((other) => other !== entry);
        renderLists();
      };
      li.append(image, remove);
      return li;
    }),
  );
  $("process").hidden = started || !items.length;
  $("process").textContent = items.length > 1 ? `Process ${items.length} images` : "Process image";

  if (!started) return;
  const marks = { queued: "…", working: "⟳", ready: "✓", error: "!" };
  $("strip").replaceChildren(
    ...items.map((entry, index) => {
      const li = document.createElement("li");
      const button = Object.assign(document.createElement("button"), { type: "button", title: `${entry.name} (${entry.status})` });
      button.setAttribute("aria-current", String(index === current));
      button.append(
        Object.assign(document.createElement("img"), { src: entry.thumb, alt: entry.name }),
        Object.assign(document.createElement("span"), { textContent: marks[entry.status] }),
      );
      button.onclick = () => go(index);
      li.append(button);
      return li;
    }),
  );
  const many = items.length > 1;
  $("stepper").hidden = $("strip").hidden = $("download-all").hidden = $("glare-all").hidden = !many;
  $("counter").textContent = `${current + 1} / ${items.length}`;
  $("previous").disabled = current === 0;
  $("next").disabled = current === items.length - 1;
  const done = items.filter((entry) => entry.status === "ready" || entry.status === "error").length;
  $("progress").textContent = done < items.length ? `Processing ${done + 1} of ${items.length}…` : "";
}

// ---------- Automatic pass ----------

/** One image at a time. The review opens when the first one is ready. */
async function pump() {
  if (pumping) return;
  pumping = true;
  let entry;
  while ((entry = items.find((candidate) => candidate.status === "queued"))) {
    entry.status = "working";
    renderLists();
    try {
      await prepare(entry);
      entry.status = "ready";
    } catch (error) {
      console.error(error);
      entry.status = "error";
    }
    if (!items.includes(entry)) engine.forget(entry.id);
    else if (entry === item()) await showCurrent();
    renderLists();
  }
  pumping = false;
}

async function prepare(entry) {
  entry.size = await engine.load(entry.id, await decode(entry.file));
  const found = choices.borders ? await engine.detect(entry.id) : { candidates: [], best: -1 };
  entry.candidates = found.candidates;
  entry.candidate = found.best;
  entry.note = choices.borders && found.best < 0 ? "No clear border found. Drag the corners." : "";
  entry.outline = cloneOutline(found.candidates[found.best] ?? insetOutline(0.05));
  entry.rotation = 0;
  Object.assign(entry, DEFAULT_SHAPE);
  if (entry.forcedGlare) setGlare(entry, entry.forcedGlare, { reason: "copied" });
  else if (choices.glare) await detectGlare(entry);
  else setGlare(entry, NO_GLARE, { reason: "skipped" });
  entry.history = createHistory(snapshot(entry));
}

function setGlare(entry, glare, status) {
  entry.glare = { ...glare };
  entry.glareStatus = status;
}

async function detectGlare(entry) {
  const { glare, reason, share } = await engine.suggestGlare(entry.id, entry.outline);
  setGlare(entry, glare, { reason, share });
}

// ---------- Review ----------

const snapshot = (entry) => ({ outline: entry.outline, rotation: entry.rotation, shape: entry.shape, swap: entry.swap, fit: entry.fit, position: entry.position });
const record = () => item().history.push(snapshot(item()));

let showing = 0;
async function showCurrent() {
  const ticket = ++showing;
  const entry = item();
  if (!entry) return;
  const isReady = entry.status === "ready";
  $("editor").hidden = !isReady;
  $("waiting").hidden = isReady;
  $("waiting").textContent = entry.status === "error" ? `${entry.name} could not be processed. Try a smaller JPEG.` : `Working on ${entry.name}…`;
  if (view?.id !== entry.id || !isReady) {
    view?.bitmap.close();
    view = null;
    editor.clear();
    $("result").width = $("result").height = 0;
  }
  refreshControls();
  if (!isReady) return;
  if (!view) {
    const bitmap = await decode(entry.file);
    // The reader may have moved on during the decode.
    if (ticket !== showing || view) return bitmap.close();
    view = { id: entry.id, bitmap };
  }
  editor.show(view.bitmap, entry.size, entry.outline);
  requestRender();
}

function go(index) {
  if (index < 0 || index >= items.length || index === current) return;
  current = index;
  comparing = false;
  renderLists();
  $("strip").children[current]?.scrollIntoView({ block: "nearest", inline: "nearest" });
  showCurrent();
}

function refreshControls() {
  const entry = item();
  const on = ready();
  for (const control of $("review").querySelectorAll(".pane-bar button, .pane-bar select, .controls input, .controls button, #compare")) control.disabled = !on;
  $("download-all").disabled = !items.some((other) => other.status === "ready");
  $("note").hidden = !(on && entry.note);
  if (!on) return;
  $("note").textContent = entry.note;
  const count = entry.candidates.length;
  $("border-larger").hidden = $("border-smaller").hidden = count < 2;
  $("border-larger").disabled = entry.candidate === 0;
  $("border-smaller").disabled = entry.candidate === count - 1;
  $("undo").disabled = !entry.history.canUndo();
  $("redo").disabled = !entry.history.canRedo();
  $("shape").value = entry.shape;
  refreshShape();
  $("glare-on").checked = entry.glare.enabled;
  for (const key of ["strength", "sensitivity", "softness"]) {
    $(key).value = entry.glare[key];
    $(key).disabled = !entry.glare.enabled;
  }
  $("compare").hidden = !entry.glare.enabled;
  showGlareMessage(null);
}

function refreshShape() {
  const plan = planOf(item());
  $("shape-message").textContent = plan.message;
  $("swap").hidden = plan.mode === "original" || plan.square;
  $("swap").textContent = plan.landscape ? "Make it portrait" : "Make it landscape";
  $("fit-row").hidden = plan.mode !== "crop" && plan.mode !== "stretch";
  $("fit").value = plan.mode;
  $("position-row").hidden = plan.mode !== "crop";
  $("position").value = item().position;
  $("position-start").textContent = plan.axis === "y" ? "Keep the top" : "Keep the left";
  $("position-end").textContent = plan.axis === "y" ? "bottom" : "right";
}

function showGlareMessage(changed) {
  $("glare-message").textContent = glareMessage(item().glare.enabled, item().glareStatus, changed);
}

/** Apply a change from a button to the current image, then record it. */
function edit(changes) {
  if (!ready()) return;
  Object.assign(item(), changes);
  editor.set(item().outline);
  record();
  refreshControls();
  requestRender();
}

function travel(direction) {
  if (!ready()) return;
  const state = item().history[direction]();
  if (!state) return;
  Object.assign(item(), state);
  editor.set(state.outline);
  refreshControls();
  requestRender();
}

// ---------- Preview ----------

function renderOptions(entry, maxSide, glare = entry.glare) {
  const { aspect, crop } = planOf(entry);
  return { outline: entry.outline, aspect, crop, rotation: entry.rotation, glare, maxSide };
}

/** The shape follows the border, so work it out again each time. */
function planOf(entry) {
  return planShape(entry, outputSize(entry.outline, entry.size.width, entry.size.height, "auto", null), entry.rotation);
}

function layoutResult() {
  const canvas = $("result");
  if (!canvas.width) return;
  const room = { width: canvas.parentElement.clientWidth - 32, height: Math.max(260, window.innerHeight * 0.62) };
  const box = fitBox(canvas.width, canvas.height, room);
  canvas.style.width = `${box.width}px`;
  canvas.style.height = `${box.height}px`;
}

/** Compares small copies of the two previews, to tell the reader how much the glare settings change. */
function measureChange(plain, reduced) {
  const [a, b] = [plain, reduced].map((bitmap) => {
    const box = fitBox(bitmap.width, bitmap.height, { width: 300, height: 300 });
    const context = new OffscreenCanvas(box.width, box.height).getContext("2d");
    context.drawImage(bitmap, 0, 0, box.width, box.height);
    return context.getImageData(0, 0, box.width, box.height).data;
  });
  return changedShare(a, b);
}

const cache = createRenderCache(8);
let rendering = false;
let stale = false;

/** One render at a time. A newer request replaces the waiting one. */
async function requestRender() {
  stale = true;
  if (rendering) return;
  rendering = true;
  while (stale) {
    stale = false;
    const entry = item();
    if (entry?.status !== "ready") break;
    if (!isUsable(entry.outline)) {
      $("note").textContent = "The corners cross each other. Move them apart.";
      $("note").hidden = false;
      continue;
    }
    $("note").textContent = entry.note;
    $("note").hidden = !entry.note;
    const dragging = editor.isDragging();
    try {
      const options = renderOptions(entry, dragging ? PREVIEW_DRAG : PREVIEW_REST, comparing ? NO_GLARE : entry.glare);
      const key = renderKey(entry.id, options);
      let bitmap = cache.get(key);
      if (!bitmap) {
        $("rendering").hidden = dragging;
        bitmap = await engine.render(entry.id, options);
        if (!dragging) cache.set(key, bitmap);
      }
      if (entry === item()) {
        const canvas = $("result");
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        layoutResult();
        refreshShape();
        canvas.getContext("2d").drawImage(bitmap, 0, 0);
      }
      if (dragging) bitmap.close();
      $("rendering").hidden = true;
      // Prepare the "without glare" view now, so that the hold button shows it at once.
      if (!stale && !dragging && entry.glare.enabled) {
        const plain = renderOptions(entry, PREVIEW_REST, NO_GLARE);
        const plainKey = renderKey(entry.id, plain);
        if (!cache.get(plainKey)) cache.set(plainKey, await engine.render(entry.id, plain));
        const reduced = cache.get(renderKey(entry.id, renderOptions(entry, PREVIEW_REST)));
        if (reduced && entry === item()) showGlareMessage(measureChange(cache.get(plainKey), reduced));
      }
    } catch (error) {
      console.error(error);
    }
  }
  $("rendering").hidden = true;
  rendering = false;
}

// ---------- Download ----------

async function encode(entry, format) {
  const bitmap = await engine.render(entry.id, renderOptions(entry, null));
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d").drawImage(bitmap, 0, 0);
  bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, `image/${format}`, 0.92));
  canvas.width = canvas.height = 0;
  if (!blob) throw new Error("The picture is too large to save.");
  return blob;
}

function save(blob, name) {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

async function downloading(task) {
  const buttons = [$("download"), $("download-all"), $("start-over")];
  buttons.forEach((button) => (button.disabled = true));
  try {
    await task();
    $("download-progress").textContent = "";
  } catch (error) {
    console.error(error);
    $("download-progress").textContent = "The download failed. Try JPEG, or one image at a time.";
  }
  buttons.forEach((button) => (button.disabled = false));
  refreshControls();
}

$("download").onclick = () =>
  downloading(async () => {
    const entry = item();
    const format = $("format").value;
    $("download-progress").textContent = "Preparing full quality…";
    save(await encode(entry, format), outputName(entry.name, format));
  });

$("download-all").onclick = () =>
  downloading(async () => {
    const format = $("format").value;
    const list = items.filter((entry) => entry.status === "ready" && isUsable(entry.outline));
    const names = uniqueNames(list.map((entry) => outputName(entry.name, format)));
    const files = [];
    for (const [index, entry] of list.entries()) {
      $("download-progress").textContent = `Preparing ${index + 1} of ${list.length}…`;
      files.push({ name: names[index], bytes: new Uint8Array(await (await encode(entry, format)).arrayBuffer()) });
    }
    save(new Blob([buildZip(files)], { type: "application/zip" }), "scans.zip");
    const skipped = items.length - list.length;
    if (skipped) problem(`${skipped} image${skipped > 1 ? "s are" : " is"} not in the ZIP: not ready yet, or the corners cross.`);
  });

// ---------- Events ----------

for (const button of document.querySelectorAll("[data-source]")) {
  button.onclick = () => {
    $("sources").close();
    $(button.dataset.source).click();
  };
}
$("add-more").onclick = () => {
  if (matchMedia("(pointer: coarse)").matches) $("sources").showModal();
  else $("file-input").click();
};
$("file-input").onchange = $("camera-input").onchange = $("any-input").onchange = (event) => {
  addFiles(event.target.files);
  event.target.value = "";
};
addEventListener("dragover", (event) => {
  event.preventDefault();
  document.body.classList.add("dragging");
});
addEventListener("dragleave", (event) => {
  if (!event.relatedTarget) document.body.classList.remove("dragging");
});
addEventListener("drop", (event) => {
  event.preventDefault();
  document.body.classList.remove("dragging");
  addFiles(event.dataTransfer.files);
});
addEventListener("paste", (event) => addFiles(event.clipboardData.files));

$("process").onclick = () => $("options").showModal();
$("options").onclose = async () => {
  const answer = $("options").returnValue;
  $("options").returnValue = "";
  if (answer !== "start") return;
  choices = { borders: $("auto-borders").checked, glare: $("auto-glare").checked };
  await adding;
  started = true;
  current = 0;
  $("intake").hidden = true;
  $("review").hidden = false;
  $("top-actions").hidden = false;
  renderLists();
  showCurrent();
  pump();
};

$("start-over").onclick = () => {
  for (const entry of items) engine.forget(entry.id);
  items = [];
  started = false;
  current = 0;
  showing++;
  view?.bitmap.close();
  view = null;
  cache.clear();
  editor.clear();
  $("intake").hidden = false;
  $("review").hidden = $("top-actions").hidden = $("problems").hidden = true;
  renderLists();
};

$("previous").onclick = () => go(current - 1);
$("next").onclick = () => go(current + 1);

function chooseBorder(step) {
  const entry = item();
  const index = stepCandidate(entry.candidate, step, entry.candidates.length);
  edit({ candidate: index, outline: cloneOutline(entry.candidates[index]), note: "" });
}
$("border-larger").onclick = () => chooseBorder(-1);
$("border-smaller").onclick = () => chooseBorder(1);
$("detect").onclick = async () => {
  const entry = item();
  const found = await engine.detect(entry.id);
  if (entry !== item()) return;
  entry.candidates = found.candidates;
  entry.candidate = found.best;
  const outline = found.candidates[found.best];
  if (outline) return edit({ outline: cloneOutline(outline), note: "" });
  entry.note = "No clear border found. Drag the corners.";
  refreshControls();
};
$("whole").onclick = () => edit({ outline: fullOutline(), note: "" });
$("undo").onclick = () => travel("undo");
$("redo").onclick = () => travel("redo");
for (const group of new Set(FORMATS.map((format) => format.group))) {
  const options = FORMATS.filter((format) => format.group === group).map((format) => new Option(format.label, format.id));
  if (!group) $("shape").append(...options);
  else {
    const holder = Object.assign(document.createElement("optgroup"), { label: group });
    holder.append(...options);
    $("shape").append(holder);
  }
}
$("shape").onchange = () => edit({ ...DEFAULT_SHAPE, shape: $("shape").value });
$("fit").onchange = () => edit({ fit: $("fit").value });
$("position").oninput = () => {
  item().position = Number($("position").value);
  requestRender();
};
$("position").onchange = () => edit({ position: Number($("position").value) });
$("swap").onclick = () => edit({ swap: !item().swap });
$("rotate-left").onclick = () => edit({ rotation: (item().rotation + 270) % 360 });
$("rotate-right").onclick = () => edit({ rotation: (item().rotation + 90) % 360 });

$("glare-on").onchange = () => {
  item().glare.enabled = $("glare-on").checked;
  item().glareStatus = { reason: "manual" };
  refreshControls();
  requestRender();
};
for (const key of ["strength", "sensitivity", "softness"]) {
  $(key).oninput = () => {
    item().glare[key] = Number($(key).value);
    requestRender();
  };
}
$("glare-auto").onclick = async () => {
  const entry = item();
  await detectGlare(entry);
  if (entry !== item()) return;
  refreshControls();
  requestRender();
};
$("glare-all").onclick = () => {
  const glare = item().glare;
  for (const entry of items) {
    entry.forcedGlare = { ...glare };
    if (entry.glare && entry !== item()) setGlare(entry, glare, { reason: glare.enabled ? "copied" : "manual" });
  }
  $("download-progress").textContent = "Glare settings copied to all images.";
};

function setComparing(value) {
  if (comparing === value || (value && !item()?.glare?.enabled)) return;
  comparing = value;
  requestRender();
}
for (const target of [$("compare"), $("result")]) {
  target.addEventListener("pointerdown", () => setComparing(true));
  for (const type of ["pointerup", "pointerleave", "pointercancel"]) target.addEventListener(type, () => setComparing(false));
  target.addEventListener("contextmenu", (event) => event.preventDefault());
}
$("compare").addEventListener("keydown", (event) => {
  if (event.key === " " || event.key === "Enter") setComparing(true);
});
$("compare").addEventListener("keyup", () => setComparing(false));

addEventListener("keydown", (event) => {
  if (!started || $("options").open || $("sources").open || event.defaultPrevented) return;
  const inControl = event.target.closest?.("input, select, textarea, .handle");
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
    event.preventDefault();
    travel(event.shiftKey ? "redo" : "undo");
  } else if (!inControl && !event.altKey && !event.ctrlKey && !event.metaKey) {
    if (event.key === "ArrowLeft") go(current - 1);
    if (event.key === "ArrowRight") go(current + 1);
  }
});

let width = innerWidth;
addEventListener("resize", () => {
  // A phone resizes the height while it scrolls. Only a width change moves the layout.
  if (innerWidth === width) return;
  width = innerWidth;
  editor.layout();
  layoutResult();
});

renderDeployLine($("deploy-line"), readStamp(document), "en", say, escapeHtml, "web-projects/photo-scanner");
