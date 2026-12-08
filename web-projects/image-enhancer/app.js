// The page: wires the DOM to the pure modules. This is the only file that
// touches the DOM. Logic worth testing lives in the other modules.
//
// The flow: the reader drops a photo, picks what to do and which model, and
// presses the main button, which names the task. `openRouterClient.js` sends the photo to OpenRouter's Images
// API. The answer shows in a before/after slider, and the Download card
// resizes it to a paper size at a DPI (`printSize.js`) and writes that DPI into
// the file (`dpiMetadata.js`).
//
// Images live in memory only, for this session: they are megabytes each, so
// they are never stored (root ADR 0007). The key and the choices are stored
// through `settings.js`.

import { readStamp, renderDeployLine } from "./deployStamp.js";
import { escapeHtml, say } from "./deployText.js";
import { withDpi } from "./dpiMetadata.js";
import { applyMask, maskFits, transparentShare } from "./cutout.js";
import { explainFailure } from "./errors.js";
import { dataUrlToBytes, downloadName, extensionFor } from "./files.js";
import { buildImageRequest, readImageResponse, uploadScale } from "./imageRequest.js";
import {
  FALLBACK_CATALOGUE,
  bestQuality,
  bestResolution,
  nearestAspectRatio,
  readImageCatalogue,
  resolutionValue,
  supportsTransparency,
} from "./models.js";
import { BENCHMARK, costFor, editScore, recommend } from "./modelGuide.js";
import { checkKey, enhanceImage, listImageModels, modelPricing } from "./openRouterClient.js";
import { estimateCost, readEndpointPricing } from "./pricing.js";
import { classicPlan } from "./resample.js";
import { PRESETS, buildPrompt, presetById } from "./presets.js";
import { PAPER_SIZES, exportPlan, printDimensions, stretchVerdict } from "./printSize.js";
import {
  DPI_CHOICES,
  browserStorage,
  forgetApiKey,
  readApiKey,
  readPrefs,
  saveApiKey,
  savePrefs,
} from "./settings.js";

const element = (id) => document.getElementById(id);

const storage = browserStorage();
const state = {
  apiKey: readApiKey(storage),
  prefs: readPrefs(storage),
  catalogue: FALLBACK_CATALOGUE,
  catalogueLive: false,
  source: null, // { name, src, width, height, sendSrc }
  results: [], // { id, src, width, height, model, preset, costUsd, elapsedMs, source }
  current: -1,
  view: "before",
  running: null,
  timer: null,
  prices: new Map(), // model id -> price rows from OpenRouter; [] when they could not be read
  picks: [], // the model guide's ranking for the current task and priority
};

// ---------- Small helpers ----------

const formatCm = (cm) => (cm >= 100 ? cm.toFixed(0) : cm.toFixed(1)).replace(/\.0$/, "");
const formatPixels = (width, height) => `${width.toLocaleString("en")} × ${height.toLocaleString("en")} px`;
const formatPrint = (width, height, dpi) => {
  const size = printDimensions(width, height, dpi);
  return `${formatCm(size.widthCm)} × ${formatCm(size.heightCm)} cm`;
};
const formatSeconds = (ms) => `${Math.max(1, Math.round(ms / 1000))} s`;

/** "Google: Nano Banana Pro (Gemini 3 Pro Image)" -> provider "Google", name "Nano Banana Pro". */
function splitName(model) {
  const [provider, ...rest] = model.name.split(": ");
  const name = rest.length ? rest.join(": ") : model.name;
  return { provider: rest.length ? provider : model.id.split("/")[0], name: name.replace(/\s*\(.*\)$/, "") };
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (/^https?:/.test(src)) img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("decode"));
    img.src = src;
  });
}

function readAsDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

let toastTimer = null;
function toast(text) {
  const box = element("toast");
  box.textContent = text;
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    box.hidden = true;
  }, 3200);
}

function showError(text) {
  const box = element("error");
  box.textContent = text ?? "";
  box.hidden = !text;
}

function persist() {
  savePrefs(storage, state.prefs);
}

const currentResult = () => state.results[state.current] ?? null;
/** Removing a background needs a model that returns transparency, so that task keeps its own model choice. */
const cutoutTask = () => state.prefs.preset === "cutout";
const modelField = () => (cutoutTask() ? "cutoutModel" : "model");
/** Whether this task's model still follows the guide's top pick. */
const autoField = () => (cutoutTask() ? "autoCutoutModel" : "autoModel");
/** The classic upscale runs here, in the browser, with no model. */
const classicTask = () => Boolean(presetById(state.prefs.preset).local);
/** What the model guide ranks for: "upscale", "edit" or "cutout". */
const guideTask = () => presetById(state.prefs.preset).guideTask ?? "edit";
const currentModel = () => {
  // Until the reader picks a model, the model is the guide's top pick.
  if (state.prefs[autoField()] && state.picks.length > 0) return state.picks[0].model;
  const id = state.prefs[modelField()];
  return (
    state.catalogue.find((model) => model.id === id) ?? {
      id,
      name: id,
      description: "",
      resolutions: [],
      aspectRatios: [],
      qualities: [],
      backgrounds: cutoutTask() ? ["transparent"] : [],
      outputFormats: [],
    }
  );
};

// ---------- Prices and the model guide ----------

/** Megapixels of the photo as it is sent (after the upload shrink). */
function sentMegapixels() {
  if (!state.source) return 1;
  const scale = uploadScale(state.source.width, state.source.height);
  return (state.source.width * scale * state.source.height * scale) / 1_000_000;
}

/** What one run with this model costs: OpenRouter's price, else the benchmark's. */
function costOf(model) {
  const rows = state.prices.get(model.id);
  const estimate = rows
    ? estimateCost(model.id, rows, {
        resolution: bestResolution(model),
        quality: bestQuality(model),
        // A model with no resolution option answers near the photo's own size.
        outputMegapixels: (model.resolutions ?? []).length ? null : Math.min(4, sentMegapixels()),
        inputMegapixels: sentMegapixels(),
      })
    : null;
  return costFor(model.id, estimate);
}

function formatCost(cost) {
  if (cost.usd === null) return "price not listed";
  const digits = cost.usd < 0.1 ? 3 : 2;
  return `${cost.approximate ? "≈ " : ""}$${cost.usd.toFixed(digits)}`;
}

const formatMonth = (yearMonth) => {
  if (!yearMonth) return "";
  const [year, month] = yearMonth.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en", { month: "short", year: "numeric", timeZone: "UTC" });
};

/** Rank the catalogue again for the current task, priority, photo and prices. */
function refreshPicks() {
  const costs = {};
  for (const model of state.catalogue) costs[model.id] = costOf(model);
  state.picks = recommend(state.catalogue, { task: guideTask(), priority: state.prefs.priority, costs });
}

/** Reads every model's prices, six at a time. They need no key. */
async function loadPrices() {
  const queue = state.catalogue.map((model) => model.id).filter((id) => !state.prices.has(id));
  const worker = async () => {
    while (queue.length > 0) {
      const id = queue.shift();
      const answer = await modelPricing(id);
      state.prices.set(id, answer.ok ? readEndpointPricing(answer.data) : []);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  refreshPicks();
  renderModels();
  updateEnhanceState();
  if (element("guide-dialog").open) renderGuide();
}

// ---------- The key ----------

function renderKeyPill() {
  const pill = element("key-button");
  pill.dataset.state = state.apiKey ? "ready" : "missing";
  element("key-label").textContent = state.apiKey ? "OpenRouter key ready" : "Add OpenRouter key";
}

function openKeyDialog(lead) {
  const dialog = element("key-dialog");
  element("key-input").value = state.apiKey;
  element("key-lead").textContent =
    lead ?? "OpenRouter gives one key for hundreds of AI models. You pay OpenRouter directly for what you use.";
  element("key-status").textContent = "";
  element("key-forget").hidden = !state.apiKey;
  dialog.showModal();
  element("key-input").focus();
}

async function saveKeyFromDialog(event) {
  event.preventDefault();
  const key = element("key-input").value.trim();
  const status = element("key-status");
  if (!key) {
    status.dataset.tone = "bad";
    status.textContent = "Paste your key first.";
    return;
  }
  status.dataset.tone = "";
  status.textContent = "Checking the key with OpenRouter…";
  element("key-save").disabled = true;
  const result = await checkKey(key);
  element("key-save").disabled = false;
  if (!result.ok && result.status !== 0) {
    status.dataset.tone = "bad";
    status.textContent = explainFailure(result);
    return;
  }
  state.apiKey = key;
  if (element("key-remember").checked) saveApiKey(storage, key);
  else forgetApiKey(storage);
  renderKeyPill();
  updateEnhanceState();
  if (result.ok) {
    const info = result.data?.data ?? {};
    const used = Number(info.usage);
    const limit = Number(info.limit);
    const spend = Number.isFinite(used) ? ` $${used.toFixed(2)} used` : "";
    const cap = Number.isFinite(limit) && limit > 0 ? ` of a $${limit.toFixed(2)} limit` : "";
    status.dataset.tone = "good";
    status.textContent = `The key works.${spend}${cap}`;
    setTimeout(() => element("key-dialog").close(), 700);
  } else {
    status.dataset.tone = "";
    status.textContent = "Saved, but OpenRouter could not be reached to check it.";
  }
}

// ---------- Presets and models ----------

function renderPresets() {
  const box = element("presets");
  box.replaceChildren(
    ...PRESETS.map((preset) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "option";
      button.setAttribute("role", "radio");
      button.dataset.preset = preset.id;
      button.innerHTML = `<span class="option-title"></span><span class="option-sub"></span>`;
      button.querySelector(".option-title").textContent = preset.label;
      button.querySelector(".option-sub").textContent = preset.summary;
      button.addEventListener("click", () => choosePreset(preset.id));
      return button;
    }),
  );
  syncPresets();
}

function syncPresets() {
  for (const button of element("presets").children) {
    const checked = button.dataset.preset === state.prefs.preset;
    button.setAttribute("aria-checked", String(checked));
    button.tabIndex = checked ? 0 : -1;
  }
  const custom = state.prefs.preset === "custom";
  element("instructions-label").innerHTML = custom
    ? "Your instruction"
    : 'Extra instructions <span class="optional">optional</span>';
  element("instructions").placeholder = custom
    ? "For example: make it look like golden hour, remove the person on the left"
    : cutoutTask()
      ? "For example: keep only the person on the left, keep the dog's leash"
      : "For example: warmer tones, keep the background soft";
  // The cut-out always sends its own rules, so the switch would do nothing there.
  element("faithful-toggle").hidden = cutoutTask() || classicTask();
  // The classic upscale reads no words.
  element("instructions-label").hidden = classicTask();
  element("instructions").hidden = classicTask();
}

function choosePreset(id) {
  const preset = presetById(id);
  state.prefs.preset = preset.id;
  // The print preset opens the print export; the others leave the reader's choice alone.
  if (preset.exportMode === "fit" && state.prefs.exportMode === "original") state.prefs.exportMode = "fit";
  persist();
  syncPresets();
  refreshPicks();
  renderModels();
  renderExport();
  updateEnhanceState();
  if (preset.id === "custom") element("instructions").focus();
}

/** One line of facts for a model: its editing score, its price and its release month. */
function modelStats(model) {
  const score = editScore(model.id);
  const parts = [score ? `Score ${score.elo}` : "Not scored yet", formatCost(costOf(model))];
  if (score) parts.push(formatMonth(score.released));
  return parts.join(" · ");
}

function modelCard(model, pick) {
  const { provider, name } = splitName(model);
  const button = document.createElement("button");
  button.type = "button";
  button.className = "option";
  button.setAttribute("role", "radio");
  button.dataset.model = model.id;
  const best = bestResolution(model);
  button.innerHTML = `
    <span class="option-provider"></span>
    <span class="option-row"><span class="option-title"></span><span class="badge" hidden></span></span>
    <span class="option-sub"></span>
    <span class="option-stats"></span>`;
  button.querySelector(".option-provider").textContent = provider;
  button.querySelector(".option-title").textContent = name;
  button.querySelector(".option-sub").textContent = pick ? pick.reason : "Your choice";
  button.querySelector(".option-stats").textContent = modelStats(model);
  if (best) {
    const badge = button.querySelector(".badge");
    badge.hidden = false;
    badge.textContent = best;
  }
  button.addEventListener("click", () => chooseModel(model.id));
  return button;
}

const TASK_NOTES = {
  upscale: "Upscaling suggests only models that return 4K.",
  edit: "Ranked by blind-vote editing scores and OpenRouter prices.",
  cutout: "Only models that return a real transparent background.",
};

function renderModels() {
  const classic = classicTask();
  element("model-card").hidden = classic;
  element("classic-card").hidden = !classic;
  if (classic) {
    renderClassic();
    return;
  }
  for (const button of element("priority").children) {
    button.setAttribute("aria-pressed", String(button.dataset.priority === state.prefs.priority));
  }
  element("guide-task").textContent = state.prefs[autoField()]
    ? TASK_NOTES[guideTask()]
    : "You picked a model. Press a priority to let the guide choose again.";
  const cards = state.picks.map((pick) => modelCard(pick.model, pick));
  if (!state.picks.some((pick) => pick.model.id === currentModel().id)) {
    cards.unshift(modelCard(currentModel(), null));
  }
  element("models").replaceChildren(...cards);
  syncModels();
  renderModelSelect();
}

function syncModels() {
  for (const button of element("models").children) {
    const checked = button.dataset.model === currentModel().id;
    button.setAttribute("aria-checked", String(checked));
    button.tabIndex = checked ? 0 : -1;
  }
  element("model-select").value = currentModel().id;
}

function renderModelSelect() {
  const query = element("model-search").value.trim().toLowerCase();
  const select = element("model-select");
  const groups = new Map();
  const usable = cutoutTask() ? state.catalogue.filter(supportsTransparency) : state.catalogue;
  for (const model of usable) {
    const haystack = `${model.name} ${model.id}`.toLowerCase();
    if (query && !haystack.includes(query)) continue;
    const { provider, name } = splitName(model);
    if (!groups.has(provider)) groups.set(provider, []);
    const option = document.createElement("option");
    option.value = model.id;
    const best = bestResolution(model);
    option.textContent = best ? `${name} · up to ${best}` : name;
    groups.get(provider).push(option);
  }
  const children = [];
  for (const [provider, options] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) {
    const group = document.createElement("optgroup");
    group.label = provider;
    group.append(...options);
    children.push(group);
  }
  select.replaceChildren(...children);
  select.value = currentModel().id;
  const count = usable.length;
  element("catalogue-note").textContent = !state.catalogueLive
    ? "Showing a short built-in list: the live list from OpenRouter could not be loaded."
    : cutoutTask()
      ? `${count} models on OpenRouter can return a transparent background.`
      : `${count} models on OpenRouter take a photo as input. A badge shows the largest size a model returns.`;
}

function choosePriority(id) {
  state.prefs.priority = id;
  // Choosing a priority hands the choice of model back to the guide.
  state.prefs[autoField()] = true;
  persist();
  refreshPicks();
  renderModels();
  updateEnhanceState();
  if (element("guide-dialog").open) renderGuide();
}

function chooseModel(id) {
  state.prefs[modelField()] = id;
  state.prefs[autoField()] = false;
  persist();
  renderModels();
  updateEnhanceState();
}

async function loadCatalogue() {
  const result = await listImageModels();
  if (result.ok) {
    state.catalogue = readImageCatalogue(result.data);
    state.catalogueLive = state.catalogue !== FALLBACK_CATALOGUE;
  }
  refreshPicks();
  renderModels();
  updateEnhanceState();
  loadPrices();
}

// ---------- The photo ----------

async function loadFile(file) {
  if (!file) return;
  if (file.type && !file.type.startsWith("image/")) {
    toast("That file is not an image.");
    return;
  }
  const url = URL.createObjectURL(file);
  let img;
  try {
    img = await loadImage(url);
  } catch {
    URL.revokeObjectURL(url);
    toast("This browser cannot open that image. Try a JPEG, PNG or WebP.");
    return;
  }
  const width = img.naturalWidth;
  const height = img.naturalHeight;
  const scale = uploadScale(width, height);
  let sendSrc;
  const plainType = /^image\/(jpeg|png|webp)$/.test(file.type);
  if (scale === 1 && plainType && file.size < 15 * 1024 * 1024) {
    sendSrc = await readAsDataUrl(file);
  } else {
    // Too large for the models, or a type they may not read: send a resized JPEG or PNG.
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    context.imageSmoothingQuality = "high";
    context.drawImage(img, 0, 0, canvas.width, canvas.height);
    sendSrc = file.type === "image/png" ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.95);
  }
  setSource({ name: file.name || "photo", src: url, width, height, sendSrc });
}

function setSource(source) {
  state.source = source;
  state.view = "before";
  state.current = -1;
  showError("");
  element("dropzone").hidden = true;
  element("viewer").hidden = false;
  refreshPicks();
  renderModels();
  renderViewer();
  updateEnhanceState();
}

async function reuseResult() {
  const result = currentResult();
  if (!result) return;
  const img = await loadImage(result.src);
  const scale = uploadScale(img.naturalWidth, img.naturalHeight);
  let sendSrc = result.src;
  if (scale < 1 || !result.src.startsWith("data:")) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const context = canvas.getContext("2d");
    context.imageSmoothingQuality = "high";
    context.drawImage(img, 0, 0, canvas.width, canvas.height);
    sendSrc = canvas.toDataURL("image/jpeg", 0.95);
  }
  const base = state.source?.name ?? "photo";
  setSource({ name: base, src: result.src, width: result.width, height: result.height, sendSrc });
  toast("The result is now the photo to enhance.");
}

// ---------- The viewer ----------

function setView(view) {
  state.view = view;
  renderViewer();
}

function renderViewer() {
  const compare = element("compare");
  const result = currentResult();
  const before = result ? result.source : state.source;
  if (!before) return;
  if (!result && state.view !== "before") state.view = "before";

  element("before-img").src = before.src;
  if (result) element("after-img").src = result.src;
  compare.dataset.view = state.view;
  compare.classList.toggle("has-result", Boolean(result));
  const shape = result && state.view !== "before" ? result : before;
  compare.style.setProperty("--ratio", String(shape.width / shape.height));

  element("quick-download").hidden = !result;
  for (const button of document.querySelectorAll(".viewer-toolbar [data-view]")) {
    button.setAttribute("aria-pressed", String(button.dataset.view === state.view));
    button.disabled = !result && button.dataset.view !== "before";
  }
  renderFacts();
  renderHistory();
  renderExport();
}

function renderFacts() {
  const facts = element("facts");
  const result = currentResult();
  const source = result ? result.source : state.source;
  const dpi = state.prefs.dpi;
  const rows = [["Original", `${formatPixels(source.width, source.height)} · ${formatPrint(source.width, source.height, dpi)} at ${dpi} DPI`]];
  if (result) {
    const factor = result.width / source.width;
    rows.push(["Result", `${formatPixels(result.width, result.height)} (${factor.toFixed(1)}×) · ${formatPrint(result.width, result.height, dpi)} at ${dpi} DPI`]);
    const { name } = splitName(result.model);
    const extra = [name, formatSeconds(result.elapsedMs)];
    if (result.preset === "classic") extra.push("free, in this browser");
    else if (result.costUsd !== null) extra.push(`$${result.costUsd.toFixed(3)}`);
    rows.push(["Made with", extra.join(" · ")]);
    if (result.cutout === "photo") rows.push(["Cut-out", "your original pixels, inside the model's outline"]);
    if (result.cutout === "model") rows.push(["Cut-out", "drawn by the model, which changed the subject a little"]);
  }
  facts.replaceChildren(
    ...rows.map(([label, value]) => {
      const row = document.createElement("div");
      const dt = document.createElement("dt");
      const dd = document.createElement("dd");
      dt.textContent = label;
      dd.textContent = value;
      row.append(dt, dd);
      return row;
    }),
  );
}

function renderHistory() {
  const box = element("history");
  box.hidden = state.results.length < 2;
  if (box.hidden) return;
  element("history-row").replaceChildren(
    ...state.results.map((result, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "history-item";
      button.setAttribute("aria-pressed", String(index === state.current));
      const img = document.createElement("img");
      img.src = result.src;
      img.alt = "";
      const label = document.createElement("span");
      label.textContent = `${presetById(result.preset).label} · ${splitName(result.model).name}`;
      button.append(img, label);
      button.addEventListener("click", () => {
        state.current = index;
        if (state.view === "before") state.view = "compare";
        renderViewer();
      });
      return button;
    }),
  );
}

function setupCompareSlider() {
  const range = element("compare-range");
  const compare = element("compare");
  const apply = () => compare.style.setProperty("--pos", `${range.value}%`);
  range.addEventListener("input", apply);
  apply();
}

// ---------- Enhance ----------

function updateEnhanceState() {
  const button = element("enhance-button");
  const note = element("enhance-note");
  const model = currentModel();
  const best = bestResolution(model);
  if (state.running) return;
  button.disabled = !state.source;
  element("enhance-label").textContent = enhanceLabel(false);
  if (!state.source) note.textContent = "Add a photo to start.";
  else if (classicTask()) note.textContent = "Runs in this browser. Free, and the photo stays here.";
  else if (!state.apiKey) note.textContent = "You will be asked for your OpenRouter key first.";
  else {
    const cost = costOf(model);
    const price = cost.usd === null ? "" : ` · ${formatCost(cost)} a run`;
    note.textContent = `${splitName(model).name}${best ? ` at ${best}` : ""}${price}. Uses your OpenRouter credit.`;
  }
}

function enhanceLabel(working) {
  const preset = presetById(state.prefs.preset);
  if (working) return preset.working;
  return currentResult() ? `${preset.action} again` : preset.action;
}

function setWorking(on, modelName = "") {
  element("working").hidden = !on;
  element("enhance-button").disabled = on || !state.source;
  element("enhance-label").textContent = enhanceLabel(on);
  clearInterval(state.timer);
  if (on) {
    const started = performance.now();
    const local = classicTask();
    element("working-title").textContent = local ? "Upscaling in this browser" : `${presetById(state.prefs.preset).working.replace("…", "")} with ${modelName}`;
    const tick = () => {
      const seconds = Math.round((performance.now() - started) / 1000);
      element("working-sub").textContent = local
        ? `${seconds} s · a large picture takes a few seconds`
        : `${seconds} s · large images can take a minute or two`;
    };
    tick();
    state.timer = setInterval(tick, 1000);
  }
}

async function runEnhance() {
  if (!state.source || state.running) return;
  showError("");
  if (classicTask()) {
    await runClassic();
    return;
  }
  if (!state.apiKey) {
    openKeyDialog("Add your OpenRouter key to edit the photo with AI. It stays in this browser.");
    return;
  }
  const prompt = buildPrompt({
    presetId: state.prefs.preset,
    extra: element("instructions").value,
    faithful: element("faithful").checked,
  });
  if (!prompt) {
    showError("Write what the model should do with the photo.");
    element("instructions").focus();
    return;
  }
  const model = currentModel();
  const source = state.source;
  const body = buildImageRequest({
    model: model.id,
    prompt,
    imageDataUrl: source.sendSrc,
    resolution: bestResolution(model),
    aspectRatio: nearestAspectRatio(model, source.width, source.height),
    quality: bestQuality(model),
    background: cutoutTask() ? "transparent" : null,
    outputFormat: cutoutTask() && (model.outputFormats ?? []).includes("png") ? "png" : null,
  });
  const controller = new AbortController();
  state.running = controller;
  setWorking(true, splitName(model).name);
  const answer = await enhanceImage({ apiKey: state.apiKey, body, signal: controller.signal });
  state.running = null;
  setWorking(false);

  if (!answer.ok) {
    showError(explainFailure(answer));
    if (answer.status === 401) openKeyDialog("OpenRouter refused the saved key. Paste a working one.");
    updateEnhanceState();
    return;
  }
  const read = readImageResponse(answer.data);
  if (!read.ok) {
    showError(read.message);
    updateEnhanceState();
    return;
  }
  let img;
  try {
    img = await loadImage(read.src);
  } catch {
    showError("The model sent an image this browser cannot open. Try another model.");
    updateEnhanceState();
    return;
  }
  let finished = { src: read.src, width: img.naturalWidth, height: img.naturalHeight, cutout: null };
  if (cutoutTask()) {
    finished = await finishCutout(img, read.src, source);
    // A transparent picture needs PNG: JPEG has no transparency.
    state.prefs.format = "png";
    persist();
  }
  state.results.push({
    id: state.results.length + 1,
    src: finished.src,
    width: finished.width,
    height: finished.height,
    cutout: finished.cutout,
    model,
    preset: state.prefs.preset,
    costUsd: read.costUsd,
    elapsedMs: answer.elapsedMs ?? 0,
    source,
  });
  state.current = state.results.length - 1;
  state.view = "compare";
  element("compare-range").value = "50";
  element("compare").style.setProperty("--pos", "50%");
  renderViewer();
  updateEnhanceState();
}

// ---------- Classic upscale ----------

/** The model a classic result names, so the facts and history read like the others. */
const CLASSIC_MODEL = {
  id: "classic/lanczos",
  name: "Classic: Lanczos upscale",
  description: "",
  resolutions: [],
  aspectRatios: [],
  qualities: [],
  backgrounds: [],
  outputFormats: [],
};

function renderClassic() {
  for (const button of document.querySelectorAll("[data-factor]")) {
    button.setAttribute("aria-pressed", String(Number(button.dataset.factor) === state.prefs.classicFactor));
  }
  for (const button of document.querySelectorAll("[data-sharpen]")) {
    button.setAttribute("aria-pressed", String(button.dataset.sharpen === state.prefs.classicSharpen));
  }
  const box = element("classic-summary");
  const source = state.source;
  if (!source) {
    box.textContent = "Add a photo to see the size it will have.";
    return;
  }
  const plan = classicPlan(source.width, source.height, state.prefs.classicFactor);
  const dpi = state.prefs.dpi;
  box.innerHTML = "<strong></strong><span></span>";
  box.querySelector("strong").textContent = formatPixels(plan.width, plan.height);
  box.querySelector("span").textContent = plan.capped
    ? `${plan.factor}×, the largest this page makes (36 megapixels) · ${formatPrint(plan.width, plan.height, dpi)} at ${dpi} DPI`
    : `${formatPrint(plan.width, plan.height, dpi)} at ${dpi} DPI`;
}

function setupClassicControls() {
  for (const button of document.querySelectorAll("[data-factor]")) {
    button.addEventListener("click", () => {
      state.prefs.classicFactor = Number(button.dataset.factor);
      persist();
      renderClassic();
    });
  }
  for (const button of document.querySelectorAll("[data-sharpen]")) {
    button.addEventListener("click", () => {
      state.prefs.classicSharpen = button.dataset.sharpen;
      persist();
      renderClassic();
    });
  }
}

/** Sends the photo's pixels to the worker and waits for the upscaled ones. */
function upscaleInWorker(pixels, width, height, signal) {
  return new Promise((resolve) => {
    const worker = new Worker(new URL("./resampleWorker.js", import.meta.url), { type: "module" });
    const finish = (answer) => {
      worker.terminate();
      resolve(answer);
    };
    signal.addEventListener("abort", () => finish({ ok: false, message: "cancelled" }));
    worker.onmessage = (event) => finish(event.data);
    worker.onerror = () => finish({ ok: false, message: "The upscale stopped. The picture may be too large for this browser." });
    const buffer = pixels.buffer;
    worker.postMessage(
      { buffer, width, height, factor: state.prefs.classicFactor, sharpen: state.prefs.classicSharpen },
      [buffer],
    );
  });
}

async function runClassic() {
  const source = state.source;
  const controller = new AbortController();
  state.running = controller;
  setWorking(true);
  const started = performance.now();
  // Let the busy card paint before the pixels are read.
  await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
  let answer;
  let opaque = true;
  try {
    const img = await loadImage(source.src);
    const width = img.naturalWidth;
    const height = img.naturalHeight;
    const pixels = pixelsAt(img, width, height);
    for (let index = 3; index < pixels.length; index += 4) {
      if (pixels[index] < 255) {
        opaque = false;
        break;
      }
    }
    answer = await upscaleInWorker(pixels, width, height, controller.signal);
  } catch {
    answer = { ok: false, message: "This browser could not read the photo's pixels." };
  }
  state.running = null;
  setWorking(false);
  if (!answer.ok) {
    if (answer.message !== "cancelled") showError(answer.message);
    updateEnhanceState();
    return;
  }
  const canvas = document.createElement("canvas");
  canvas.width = answer.width;
  canvas.height = answer.height;
  canvas.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(answer.buffer), answer.width, answer.height), 0, 0);
  // A photo stays JPEG at a high quality; a picture with transparency stays PNG.
  const src = opaque ? canvas.toDataURL("image/jpeg", 0.95) : canvas.toDataURL("image/png");
  if (src.length < 100) {
    showError("This browser cannot hold a picture this large. Try a smaller factor.");
    updateEnhanceState();
    return;
  }
  if (!opaque) {
    state.prefs.format = "png";
    persist();
  }
  state.results.push({
    id: state.results.length + 1,
    src,
    width: answer.width,
    height: answer.height,
    cutout: null,
    model: CLASSIC_MODEL,
    preset: "classic",
    costUsd: 0,
    elapsedMs: Math.round(performance.now() - started),
    source,
  });
  state.current = state.results.length - 1;
  state.view = "compare";
  element("compare-range").value = "50";
  element("compare").style.setProperty("--pos", "50%");
  renderViewer();
  updateEnhanceState();
}

// ---------- The model guide dialog ----------

const guide = { sort: "rank", descending: false };

function guideRows() {
  const task = guideTask();
  const query = element("guide-search").value.trim().toLowerCase();
  const pickRank = new Map(state.picks.map((pick, index) => [pick.model.id, index + 1]));
  const handPicked = new Set(state.picks.filter((pick) => pick.handPicked).map((pick) => pick.model.id));
  const rows = state.catalogue
    .filter((model) => task !== "cutout" || supportsTransparency(model))
    .filter((model) => !query || `${model.name} ${model.id}`.toLowerCase().includes(query))
    .map((model) => {
      const score = editScore(model.id);
      const cost = costOf(model);
      return {
        model,
        score: score?.elo ?? null,
        released: score?.released ?? null,
        cost,
        size: resolutionValue(bestResolution(model) ?? ""),
        pick: pickRank.get(model.id) ?? null,
        handPicked: handPicked.has(model.id),
      };
    });
  const value = {
    rank: (row) => row.pick ?? 100 + (2000 - (row.score ?? 0)) / 10000,
    name: (row) => row.model.name,
    score: (row) => -(row.score ?? -1),
    price: (row) => row.cost.usd ?? Infinity,
    size: (row) => -row.size,
    date: (row) => -(row.released ? Number(row.released.replace("-", "")) : 0),
  }[guide.sort];
  rows.sort((a, b) => {
    const x = value(a);
    const y = value(b);
    const order = typeof x === "string" ? x.localeCompare(y) : x - y;
    return guide.descending ? -order : order;
  });
  return rows;
}

function renderGuide() {
  const task = guideTask();
  const label = presetById(state.prefs.preset).label;
  element("guide-lead").textContent = `For “${label}”. ${TASK_NOTES[task]} The suggested models are marked; the one in use is highlighted.`;
  for (const button of element("guide-priority").children) {
    button.setAttribute("aria-pressed", String(button.dataset.priority === state.prefs.priority));
  }
  for (const button of document.querySelectorAll(".guide-table [data-sort]")) {
    button.setAttribute("aria-sort", button.dataset.sort === guide.sort ? (guide.descending ? "descending" : "ascending") : "none");
  }
  const current = currentModel().id;
  const fourK = task === "upscale";
  element("guide-body").replaceChildren(
    ...guideRows().map((row) => {
      const tr = document.createElement("tr");
      if (row.model.id === current) tr.className = "current";
      const { provider, name } = splitName(row.model);
      tr.innerHTML = `
        <td><span class="guide-name"></span><span class="guide-provider"></span></td>
        <td class="num"></td>
        <td class="num"></td>
        <td></td>
        <td></td>
        <td><button type="button" class="button ghost small">Use</button></td>`;
      const cells = tr.children;
      cells[0].querySelector(".guide-name").textContent = name;
      cells[0].querySelector(".guide-provider").textContent = row.pick
        ? `${provider} · suggested #${row.pick}${row.handPicked ? ", tried by hand" : ""}`
        : provider;
      cells[1].textContent = row.score === null ? "–" : String(row.score);
      cells[2].textContent = row.cost.usd === null ? "–" : `${formatCost(row.cost)}${row.cost.source === "benchmark" ? " †" : ""}`;
      const size = bestResolution(row.model);
      cells[3].textContent = size ?? "model's own";
      if (fourK && row.size < 4) cells[3].classList.add("muted");
      cells[4].textContent = row.released ? formatMonth(row.released) : (row.model.created ?? "–").slice(0, 7);
      const use = cells[5].querySelector("button");
      use.disabled = row.model.id === current;
      use.textContent = row.model.id === current ? "In use" : "Use";
      use.addEventListener("click", () => {
        chooseModel(row.model.id);
        renderGuide();
      });
      return tr;
    }),
  );
  element("guide-source").innerHTML = "";
  const source = element("guide-source");
  const link = document.createElement("a");
  link.href = BENCHMARK.url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = BENCHMARK.name;
  source.append(
    "Editing score: Elo from blind votes between two edits of the same photo, on the ",
    link,
    ` (${BENCHMARK.version}, read on ${BENCHMARK.readOn}). 100 points apart means the higher model wins about 64% of the votes. ` +
      "It measures photo editing in general, so treat it as a ranking, not a promise. “–” means it has not measured the model. " +
      "A model marked “tried by hand” has no score yet, but gave an excellent result in a real test, so it is suggested for that task. " +
      "Price: one run at the size this page asks for, from OpenRouter's price list. ≈ marks an estimate. " +
      "† is the benchmark's own price for one image at the model's default size, shown where OpenRouter prices the model per token; a larger image costs more. " +
      "Released: the month the benchmark lists, or else the day OpenRouter added the model.",
  );
}

function setupGuide() {
  const dialog = element("guide-dialog");
  element("compare-models-button").addEventListener("click", () => {
    renderGuide();
    dialog.showModal();
  });
  element("guide-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  element("guide-search").addEventListener("input", renderGuide);
  for (const button of document.querySelectorAll(".guide-table [data-sort]")) {
    button.addEventListener("click", () => {
      if (guide.sort === button.dataset.sort) guide.descending = !guide.descending;
      else {
        guide.sort = button.dataset.sort;
        guide.descending = false;
      }
      renderGuide();
    });
  }
  for (const box of [element("priority"), element("guide-priority")]) {
    for (const button of box.children) button.addEventListener("click", () => choosePriority(button.dataset.priority));
  }
}

// ---------- Background removal ----------

/** The pixels of an image drawn at a size, as an RGBA array. */
function pixelsAt(img, width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.imageSmoothingQuality = "high";
  context.drawImage(img, 0, 0, width, height);
  return context.getImageData(0, 0, width, height).data;
}

/**
 * Turn the model's answer into the cut-out to keep. When the model's subject
 * lines up with the photo, keep the photo's own pixels at full size and take
 * only the transparency from the model (see `cutout.js`).
 */
async function finishCutout(aiImg, aiSrc, source) {
  const asIs = { src: aiSrc, width: aiImg.naturalWidth, height: aiImg.naturalHeight, cutout: "model" };
  const width = 160;
  const height = Math.max(1, Math.round(width * (source.height / source.width)));
  if (transparentShare(pixelsAt(aiImg, width, height)) < 0.005) {
    showError("The model returned no transparent background. Try another model from the list.");
    return { ...asIs, cutout: null };
  }
  const sameShape = Math.abs(Math.log((aiImg.naturalWidth / aiImg.naturalHeight) / (source.width / source.height))) < 0.02;
  let original;
  try {
    original = await loadImage(source.src);
  } catch {
    return asIs;
  }
  if (!sameShape || !maskFits(pixelsAt(original, width, height), pixelsAt(aiImg, width, height)).fits) return asIs;

  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  const context = canvas.getContext("2d");
  const photo = pixelsAt(original, source.width, source.height);
  const mask = pixelsAt(aiImg, source.width, source.height);
  context.putImageData(new ImageData(applyMask(photo, mask), source.width, source.height), 0, 0);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) return asIs;
  return { src: await readAsDataUrl(blob), width: source.width, height: source.height, cutout: "photo" };
}

// ---------- Export ----------

function selectedPaper() {
  if (state.prefs.paper === "custom") {
    return { id: "custom", widthCm: state.prefs.customWidthCm, heightCm: state.prefs.customHeightCm };
  }
  return PAPER_SIZES.find((paper) => paper.id === state.prefs.paper) ?? PAPER_SIZES[0];
}

function currentPlan() {
  const result = currentResult();
  if (!result) return null;
  return exportPlan({
    sourceWidth: result.width,
    sourceHeight: result.height,
    mode: state.prefs.exportMode,
    paper: selectedPaper(),
    dpi: state.prefs.dpi,
  });
}

function setupExportControls() {
  const paperSelect = element("paper-select");
  paperSelect.replaceChildren(
    ...PAPER_SIZES.map((paper) => new Option(paper.label, paper.id)),
    new Option("Custom size…", "custom"),
  );
  const dpiSelect = element("dpi-select");
  dpiSelect.replaceChildren(...DPI_CHOICES.map((dpi) => new Option(String(dpi), String(dpi))));
  if (!DPI_CHOICES.includes(state.prefs.dpi)) dpiSelect.append(new Option(String(state.prefs.dpi), String(state.prefs.dpi)));

  paperSelect.addEventListener("change", () => {
    state.prefs.paper = paperSelect.value;
    persist();
    renderExport();
  });
  dpiSelect.addEventListener("change", () => {
    state.prefs.dpi = Number(dpiSelect.value);
    persist();
    renderFacts();
    renderExport();
  });
  for (const [id, field] of [["custom-width", "customWidthCm"], ["custom-height", "customHeightCm"]]) {
    element(id).addEventListener("input", (event) => {
      const value = Number(event.target.value);
      if (value > 0 && value <= 500) {
        state.prefs[field] = value;
        persist();
        renderExport();
      }
    });
  }
  element("fill-page").addEventListener("change", (event) => {
    state.prefs.exportMode = event.target.checked ? "fill" : "fit";
    persist();
    renderExport();
  });
  for (const button of document.querySelectorAll("[data-size]")) {
    button.addEventListener("click", () => {
      state.prefs.exportMode = button.dataset.size === "original" ? "original" : element("fill-page").checked ? "fill" : "fit";
      persist();
      renderExport();
    });
  }
  for (const button of document.querySelectorAll("[data-format]")) {
    button.addEventListener("click", () => {
      state.prefs.format = button.dataset.format;
      persist();
      renderExport();
    });
  }
}

function renderExport() {
  const card = element("export-card");
  const result = currentResult();
  card.hidden = !result;
  if (!result) return;
  const print = state.prefs.exportMode !== "original";
  for (const button of document.querySelectorAll("[data-size]")) {
    button.setAttribute("aria-pressed", String((button.dataset.size === "print") === print));
  }
  for (const button of document.querySelectorAll("[data-format]")) {
    button.setAttribute("aria-pressed", String(button.dataset.format === state.prefs.format));
  }
  element("print-options").hidden = !print;
  element("paper-select").value = state.prefs.paper;
  element("dpi-select").value = String(state.prefs.dpi);
  element("custom-paper").hidden = state.prefs.paper !== "custom";
  element("custom-width").value = String(state.prefs.customWidthCm);
  element("custom-height").value = String(state.prefs.customHeightCm);
  element("fill-page").checked = state.prefs.exportMode === "fill";

  const plan = currentPlan();
  const summary = element("export-summary");
  const strong = document.createElement("strong");
  strong.textContent = formatPixels(plan.width, plan.height);
  const line = document.createElement("div");
  line.textContent = `Prints at ${formatPrint(plan.width, plan.height, plan.dpi)} at ${plan.dpi} DPI${plan.crop ? ", edges cropped" : ""}. The DPI is written into the file.`;
  const children = [strong, line];
  if (result.cutout && state.prefs.format === "jpeg") {
    const warn = document.createElement("div");
    warn.className = "verdict";
    warn.dataset.verdict = "soft";
    warn.textContent = "JPEG has no transparency: the background becomes white. Pick PNG to keep it transparent.";
    children.push(warn);
  }
  if (print) {
    const verdict = stretchVerdict(plan.scale);
    const note = document.createElement("div");
    note.className = "verdict";
    note.dataset.verdict = verdict;
    note.textContent =
      verdict === "good"
        ? "✓ Sharp: the result has enough pixels for this size."
        : verdict === "ok"
          ? `✓ Stretched ${plan.scale.toFixed(1)}×: still crisp at arm's length.`
          : `Stretched ${plan.scale.toFixed(1)}×: may look soft up close. Pick a smaller paper or a lower DPI.`;
    children.push(note);
  }
  summary.replaceChildren(...children);
  // The classic upscale's size line shows the print size at the DPI chosen here.
  if (classicTask()) renderClassic();
}

/** Draw the result at the planned size, halving in steps when it shrinks a lot. */
function renderToCanvas(img, plan, background = null) {
  const crop = plan.crop ?? { x: 0, y: 0, width: img.naturalWidth, height: img.naturalHeight };
  let canvas = document.createElement("canvas");
  canvas.width = crop.width;
  canvas.height = crop.height;
  canvas.getContext("2d").drawImage(img, crop.x, crop.y, crop.width, crop.height, 0, 0, crop.width, crop.height);
  while (canvas.width / 2 > plan.width && canvas.height / 2 > plan.height) {
    const half = document.createElement("canvas");
    half.width = Math.round(canvas.width / 2);
    half.height = Math.round(canvas.height / 2);
    const context = half.getContext("2d");
    context.imageSmoothingQuality = "high";
    context.drawImage(canvas, 0, 0, half.width, half.height);
    canvas = half;
  }
  const out = document.createElement("canvas");
  out.width = plan.width;
  out.height = plan.height;
  const context = out.getContext("2d");
  if (background) {
    context.fillStyle = background;
    context.fillRect(0, 0, plan.width, plan.height);
  }
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(canvas, 0, 0, plan.width, plan.height);
  return out;
}

/** Hand bytes to the browser as a saved file. */
function saveBytes(bytes, type, name) {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/**
 * The one-click download: the model's own file, byte for byte, with only the
 * DPI label added. Nothing is resized or re-encoded.
 */
async function downloadFullQuality() {
  const result = currentResult();
  if (!result) return;
  const name = (extension) => downloadName({ sourceName: result.source.name, preset: result.preset, extension });
  const decoded = dataUrlToBytes(result.src);
  if (decoded) {
    saveBytes(withDpi(decoded.bytes, decoded.mimeType, state.prefs.dpi), decoded.mimeType, name(extensionFor(decoded.mimeType)));
  } else {
    // A result that came as a link: draw it once, losslessly, as PNG.
    const img = await loadImage(result.src);
    const canvas = renderToCanvas(img, { width: img.naturalWidth, height: img.naturalHeight, crop: null });
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) return showError("This browser could not save the image.");
    saveBytes(withDpi(new Uint8Array(await blob.arrayBuffer()), "image/png", state.prefs.dpi), "image/png", name("png"));
  }
  toast(`Saved at full quality: ${formatPixels(result.width, result.height)}.`);
}

async function download() {
  const result = currentResult();
  if (!result) return;
  const button = element("download-button");
  button.disabled = true;
  button.textContent = "Preparing…";
  try {
    const plan = currentPlan();
    const img = await loadImage(result.src);
    const type = state.prefs.format === "png" ? "image/png" : "image/jpeg";
    // JPEG has no transparency: a cut-out saved as JPEG gets a white background.
    const canvas = renderToCanvas(img, plan, type === "image/jpeg" ? "#ffffff" : null);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, 0.95));
    if (!blob) throw new Error("too large");
    const bytes = withDpi(new Uint8Array(await blob.arrayBuffer()), type, plan.dpi);
    const print = state.prefs.exportMode !== "original";
    const extension = state.prefs.format === "png" ? "png" : "jpg";
    saveBytes(bytes, type, downloadName({
      sourceName: result.source.name,
      preset: result.preset,
      extension,
      paper: print ? state.prefs.paper : null,
      dpi: print ? plan.dpi : null,
    }));
  } catch {
    showError("This browser could not build an image that large. Pick a smaller paper or a lower DPI.");
  } finally {
    button.disabled = false;
    button.textContent = "Download with these options";
  }
}

// ---------- Full-size viewer ----------

const light = { side: "after", zoom: "fit" };

function openLightbox(side) {
  if (!state.source) return;
  light.side = currentResult() ? (side ?? (state.view === "before" ? "before" : "after")) : "before";
  light.zoom = "fit";
  element("lightbox").showModal();
  renderLightbox();
}

/** Draw the viewer. Before and after share the result's size, so a spot stays put when you switch. */
function renderLightbox(keepScroll = false) {
  const result = currentResult();
  const source = result ? result.source : state.source;
  const shown = light.side === "after" && result ? result : source;
  const reference = result ?? source;
  const stage = element("lightbox-stage");
  const img = element("lightbox-img");
  const centre = keepScroll
    ? { x: (stage.scrollLeft + stage.clientWidth / 2) / Math.max(1, stage.scrollWidth), y: (stage.scrollTop + stage.clientHeight / 2) / Math.max(1, stage.scrollHeight) }
    : null;

  img.src = shown.src;
  img.alt = shown === result ? "The enhanced photo at full size" : "Your original photo at full size";
  stage.dataset.zoom = light.zoom;
  if (light.zoom === "actual") {
    const ratio = window.devicePixelRatio || 1;
    img.style.width = `${reference.width / ratio}px`;
    img.style.height = `${reference.height / ratio}px`;
  } else {
    img.style.width = "";
    img.style.height = "";
  }
  if (centre) {
    stage.scrollLeft = centre.x * stage.scrollWidth - stage.clientWidth / 2;
    stage.scrollTop = centre.y * stage.scrollHeight - stage.clientHeight / 2;
  }

  for (const button of document.querySelectorAll("[data-light]")) {
    button.setAttribute("aria-pressed", String(button.dataset.light === (shown === result ? "after" : "before")));
    button.disabled = button.dataset.light === "after" && !result;
  }
  for (const button of document.querySelectorAll("[data-zoom]")) {
    if (button === stage) continue;
    button.setAttribute("aria-pressed", String(button.dataset.zoom === light.zoom));
  }
  element("lightbox-download").hidden = !result;
  const stretched = light.zoom === "actual" && result && shown === source ? ", stretched to the result's size" : "";
  element("lightbox-info").textContent = `${shown === result ? "After" : "Before"} · ${formatPixels(shown.width, shown.height)}${stretched}`;
}

/** Zoom to 1:1 pixels, keeping the point that was clicked under the pointer. */
function zoomInAt(clientX, clientY) {
  const stage = element("lightbox-stage");
  const img = element("lightbox-img");
  const box = img.getBoundingClientRect();
  const reference = currentResult() ?? state.source;
  // The picture sits inside the <img> box with object-fit: contain.
  const scale = Math.min(box.width / reference.width, box.height / reference.height);
  const drawnWidth = reference.width * scale;
  const drawnHeight = reference.height * scale;
  const left = box.left + (box.width - drawnWidth) / 2;
  const top = box.top + (box.height - drawnHeight) / 2;
  const fx = Math.min(1, Math.max(0, (clientX - left) / drawnWidth));
  const fy = Math.min(1, Math.max(0, (clientY - top) / drawnHeight));
  const stageBox = stage.getBoundingClientRect();
  light.zoom = "actual";
  renderLightbox();
  stage.scrollLeft = fx * img.offsetWidth - (clientX - stageBox.left);
  stage.scrollTop = fy * img.offsetHeight - (clientY - stageBox.top);
}

function setupLightbox() {
  const dialog = element("lightbox");
  const stage = element("lightbox-stage");
  element("fullsize-button").addEventListener("click", () => openLightbox());
  element("compare").addEventListener("dblclick", () => openLightbox());
  element("lightbox-close").addEventListener("click", () => dialog.close());
  element("lightbox-download").addEventListener("click", downloadFullQuality);
  for (const button of document.querySelectorAll("[data-light]")) {
    button.addEventListener("click", () => {
      light.side = button.dataset.light;
      renderLightbox(true);
    });
  }
  for (const button of document.querySelectorAll(".lightbox-bar [data-zoom]")) {
    button.addEventListener("click", () => {
      light.zoom = button.dataset.zoom;
      renderLightbox(true);
    });
  }

  // Click to zoom in or out; drag with a mouse to move. Touch scrolls natively.
  let drag = null;
  stage.addEventListener("pointerdown", (event) => {
    drag = { x: event.clientX, y: event.clientY, left: stage.scrollLeft, top: stage.scrollTop, moved: false, mouse: event.pointerType === "mouse" };
    if (drag.mouse && light.zoom === "actual") {
      stage.setPointerCapture(event.pointerId);
      stage.classList.add("panning");
    }
  });
  stage.addEventListener("pointermove", (event) => {
    if (!drag) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 5) drag.moved = true;
    if (drag.mouse && light.zoom === "actual") {
      stage.scrollLeft = drag.left - dx;
      stage.scrollTop = drag.top - dy;
    }
  });
  const end = (event) => {
    if (!drag) return;
    const wasClick = !drag.moved && event.type === "pointerup";
    drag = null;
    stage.classList.remove("panning");
    if (!wasClick) return;
    if (light.zoom === "fit") zoomInAt(event.clientX, event.clientY);
    else {
      light.zoom = "fit";
      renderLightbox();
    }
  };
  stage.addEventListener("pointerup", end);
  stage.addEventListener("pointercancel", end);

  dialog.addEventListener("keydown", (event) => {
    if (event.key === "b" || event.key === "B") {
      if (!currentResult()) return;
      light.side = light.side === "after" ? "before" : "after";
      renderLightbox(true);
    }
  });
}

// ---------- Wiring ----------

function setupDropAndPaste() {
  const stage = element("stage");
  const input = element("file-input");
  element("choose-button").addEventListener("click", () => input.click());
  element("replace-button").addEventListener("click", () => input.click());
  input.addEventListener("change", () => {
    loadFile(input.files?.[0]);
    input.value = "";
  });
  let depth = 0;
  const target = () => (element("dropzone").hidden ? stage : element("dropzone"));
  stage.addEventListener("dragenter", (event) => {
    event.preventDefault();
    depth += 1;
    target().classList.add("dragging");
  });
  stage.addEventListener("dragover", (event) => event.preventDefault());
  stage.addEventListener("dragleave", () => {
    depth = Math.max(0, depth - 1);
    if (depth === 0) target().classList.remove("dragging");
  });
  stage.addEventListener("drop", (event) => {
    event.preventDefault();
    depth = 0;
    target().classList.remove("dragging");
    loadFile(event.dataTransfer?.files?.[0]);
  });
  document.addEventListener("paste", (event) => {
    if (event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement) return;
    const file = [...(event.clipboardData?.files ?? [])].find((item) => item.type.startsWith("image/"));
    if (file) {
      event.preventDefault();
      loadFile(file);
    }
  });
}

function setupKeyDialog() {
  element("key-button").addEventListener("click", () => openKeyDialog());
  element("key-form").addEventListener("submit", saveKeyFromDialog);
  element("key-cancel").addEventListener("click", () => element("key-dialog").close());
  element("key-show").addEventListener("click", (event) => {
    const input = element("key-input");
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    event.currentTarget.textContent = show ? "Hide" : "Show";
    event.currentTarget.setAttribute("aria-pressed", String(show));
  });
  element("key-forget").addEventListener("click", () => {
    forgetApiKey(storage);
    state.apiKey = "";
    element("key-input").value = "";
    element("key-forget").hidden = true;
    element("key-status").dataset.tone = "";
    element("key-status").textContent = "The key is gone from this browser.";
    renderKeyPill();
    updateEnhanceState();
  });
}

function setupRadioKeys(container) {
  container.addEventListener("keydown", (event) => {
    const keys = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
    if (!(event.key in keys)) return;
    const items = [...container.querySelectorAll('[role="radio"]')];
    const index = items.indexOf(document.activeElement);
    if (index < 0) return;
    event.preventDefault();
    const next = items[(index + keys[event.key] + items.length) % items.length];
    next.click();
    container.querySelector(`[role="radio"][data-${next.dataset.preset ? "preset" : "model"}="${CSS.escape(next.dataset.preset ?? next.dataset.model)}"]`)?.focus();
  });
}

function start() {
  renderKeyPill();
  refreshPicks();
  renderPresets();
  renderModels();
  setupExportControls();
  setupCompareSlider();
  setupDropAndPaste();
  setupKeyDialog();
  setupLightbox();
  setupClassicControls();
  setupGuide();
  setupRadioKeys(element("presets"));
  setupRadioKeys(element("models"));

  element("faithful").checked = state.prefs.faithful;
  element("faithful").addEventListener("change", (event) => {
    state.prefs.faithful = event.target.checked;
    persist();
  });
  element("model-search").addEventListener("input", renderModelSelect);
  element("model-select").addEventListener("change", (event) => chooseModel(event.target.value));
  for (const button of document.querySelectorAll(".viewer-toolbar [data-view]")) {
    button.addEventListener("click", () => setView(button.dataset.view));
  }
  element("enhance-button").addEventListener("click", runEnhance);
  element("cancel-button").addEventListener("click", () => state.running?.abort());
  element("download-button").addEventListener("click", download);
  element("quick-download").addEventListener("click", downloadFullQuality);
  element("reuse-button").addEventListener("click", reuseResult);
  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") runEnhance();
    const typing = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement;
    if (!typing && !document.querySelector("dialog[open]") && (event.key === "f" || event.key === "F") && !event.metaKey && !event.ctrlKey) openLightbox();
  });

  renderDeployLine(element("deploy-line"), readStamp(document), "en", say, escapeHtml, "web-projects/image-enhancer");
  updateEnhanceState();
  loadCatalogue();
}

start();
