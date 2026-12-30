// Entry point for the web-projects index page.
//
// Reads the same portfolio data the main site reads (data/projects/*.json),
// keeps only the projects hosted locally under web-projects/, and renders a
// simple card grid. The list stays in sync automatically: adding a project
// whose link points into web-projects/ makes it appear here with no edits.

import { selectWebProjects, projectMatchesQuery, hasSearchText, shouldPinSearchToTop, entranceDelayMs } from "./discovery.js";

/**
 * Load the markdown library from its CDN. This is a dynamic import on purpose:
 * a static one would stop this whole file, search included, when the CDN fails.
 * @returns {Promise<{ parse: (markdown: string) => string | Promise<string> }>}
 */
async function loadMarked() {
  const { marked } = await import("https://esm.sh/marked@17.0.5/es2022/marked.bundle.mjs");
  marked.setOptions({ breaks: true });
  return marked;
}

// Relative to this page (web-projects/index.html), "../data/projects/" resolves
// to the data folder at the site root.
const DATA_BASE = "../data/projects/";

/**
 * @param {string} url
 * @returns {Promise<any>}
 */
async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to fetch ${url}: ${response.status}`);
  return response.json();
}

/**
 * Load every portfolio project by reading the manifest, then each project file.
 * @returns {Promise<any[]>}
 */
async function loadAllWorks() {
  const manifest = await fetchJson(`${DATA_BASE}index.json`);
  const files = Array.isArray(manifest.projects) ? manifest.projects : [];
  return Promise.all(files.map((file) => fetchJson(`${DATA_BASE}${file}`)));
}

/**
 * Build one project card element.
 *
 * KEEP IN SYNC with buildWebProjectsIndexHtml() in ../scripts/generateSeoBlocks.js:
 * the static SEO fallback mirrors this markup so render() can adopt it (root
 * ADR 0010). If a change here alters the card TEXT, the fallback is swapped in
 * and the load flicker returns until regenerated. If it alters only the
 * markup/classes (same text), the adopted fallback keeps showing the OLD
 * markup on load and the change silently never appears -- update the generator
 * and run `bun scripts/generateSeoBlocks.js` in the same change.
 * @param {import("./discovery.js").WebProjectCard} project
 * @param {number} index - for the staggered entrance animation
 * @param {Awaited<ReturnType<typeof loadMarked>>} marked
 * @returns {Promise<HTMLElement>}
 */
async function createProjectCard(project, index, marked) {
  const card = document.createElement("article");
  card.className = "project-card";
  card.style.animationDelay = `${entranceDelayMs(index)}ms`;

  if (project.image) {
    const image = document.createElement("img");
    image.className = "project-image";
    // Image paths in the data are relative to the site root; this page sits one
    // level deeper, so prefix with "../".
    image.src = project.image.startsWith("http") ? project.image : `../${project.image}`;
    image.alt = project.imageAlt || `Screenshot of ${project.title}`;
    image.loading = "lazy";
    // The frame clips the hover zoom, so the card itself can leave its hover
    // shadow unclipped (style.css).
    const frame = document.createElement("div");
    frame.className = "project-image-frame";
    frame.appendChild(image);
    card.appendChild(frame);
  }

  const body = document.createElement("div");
  body.className = "project-body";
  card.appendChild(body);

  const title = document.createElement("h3");
  title.className = "project-title";
  const titleLink = document.createElement("a");
  titleLink.className = "project-title-link";
  titleLink.href = project.path; // relative to web-projects/, e.g. "rps-mind-reader/"
  titleLink.textContent = project.title;
  title.appendChild(titleLink);
  body.appendChild(title);

  if (project.date) {
    const date = document.createElement("div");
    date.className = "project-date";
    date.textContent = project.date;
    body.appendChild(date);
  }

  if (project.teaser) {
    const teaser = document.createElement("div");
    teaser.className = "project-teaser";
    teaser.innerHTML = await marked.parse(project.teaser);
    body.appendChild(teaser);
  }

  if (project.skills.length) {
    const skills = document.createElement("div");
    skills.className = "project-skills";
    for (const skill of project.skills) {
      const tag = document.createElement("span");
      tag.className = "project-skill";
      tag.textContent = skill;
      skills.appendChild(tag);
    }
    body.appendChild(skills);
  }

  return card;
}

async function render() {
  const grid = document.getElementById("projectsGrid");
  const status = document.getElementById("status");
  if (!grid || !status) return;

  try {
    const [works, marked] = await Promise.all([loadAllWorks(), loadMarked()]);
    const projects = selectWebProjects(works);

    if (projects.length === 0) {
      status.hidden = false;
      status.textContent = "No web projects found yet.";
      return;
    }

    const fragment = document.createDocumentFragment();
    const cards = await Promise.all(projects.map((project, index) => createProjectCard(project, index, marked)));
    for (const card of cards) fragment.appendChild(card);

    // The static SEO fallback cards (see scripts/generateSeoBlocks.js) mirror
    // the cards built above. When they show the same content, adopt them
    // instead of swapping, so the entrance animation does not replay
    // (flicker). Otherwise replace them -- only once the dynamic cards are
    // ready, so a failed fetch leaves the fallback visible. The comparison
    // strips all whitespace: the generated markup has newlines between
    // elements, DOM-built fragments do not.
    const withoutWhitespace = (text) => (text || "").replace(/\s+/g, "");
    const staticCards = Array.from(grid.children);
    const canAdopt = staticCards.length === projects.length && withoutWhitespace(grid.textContent) === withoutWhitespace(fragment.textContent);
    if (!canAdopt) {
      if (staticCards.length > 0) {
        console.warn("Static SEO fallback cards do not match the dynamic render; swapping (entrance animation replays). Run `bun scripts/generateSeoBlocks.js`, or sync buildWebProjectsIndexHtml() with createProjectCard().");
      }
      grid.innerHTML = "";
      grid.appendChild(fragment);
      // The new cards know nothing of a query typed while the data loaded.
      applySearch();
    }
    status.hidden = true;
  } catch (error) {
    console.error(error);
    // The static cards still show the whole list, so an error line above them
    // would be wrong.
    if (grid.children.length > 0) return;
    status.hidden = false;
    status.textContent = "Could not load the project list. Please try again later.";
  }
}

/**
 * The searchable part of a card, read from the card itself. The search box thus
 * works on the static fallback cards too, before the data arrives or when it
 * never does, and it matches exactly the words that the visitor sees.
 * @param {Element} card
 * @returns {{ title: string, teaser: string, skills: string[] }}
 */
function searchableCard(card) {
  return {
    title: card.querySelector(".project-title")?.textContent ?? "",
    teaser: card.querySelector(".project-teaser")?.textContent ?? "",
    skills: Array.from(card.querySelectorAll(".project-skill"), (tag) => tag.textContent ?? ""),
  };
}

/** Show the cards that match the text in the search box, and hide the rest. */
function applySearch() {
  const input = document.getElementById("search");
  const grid = document.getElementById("projectsGrid");
  const noResults = document.getElementById("noResults");
  if (!input || !grid) return;

  const query = input.value;
  let visibleCount = 0;
  for (const card of grid.children) {
    const matches = projectMatchesQuery(searchableCard(card), query);
    card.hidden = !matches;
    if (matches) visibleCount += 1;
  }
  // An empty grid is a load problem, which the status line reports.
  if (noResults) noResults.hidden = visibleCount > 0 || grid.children.length === 0;
  document.body.classList.toggle("searching", hasSearchText(query));
}

/**
 * Wire the search box to show/hide cards as the user types.
 *
 * The box also pins itself to the top of the screen on the first typed
 * character, so the visitor sees only the box and the filtered results. The
 * "searching" class on <body> gives the page the extra height that this scroll
 * needs when few cards remain (see style.css).
 */
function setupSearch() {
  const input = document.getElementById("search");
  const searchBox = document.querySelector(".search");
  if (!input) return;

  // The box can hold text already: the visitor typed before this script ran,
  // or the browser restored the text on reload.
  let previousQuery = input.value;
  if (hasSearchText(previousQuery)) applySearch();

  input.addEventListener("input", () => {
    // A card that the search hides gets display: none, and showing it again
    // would replay its entrance. The first keystroke ends the entrance for
    // good: search is keyboard input, and it gets no motion.
    document.getElementById("projectsGrid")?.classList.add("entrance-done");
    applySearch();

    // Filter and set the class first, then scroll: the browser can only scroll
    // to the top of the box after the page has its final height.
    const query = input.value;
    if (searchBox && shouldPinSearchToTop(previousQuery, query)) {
      const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      searchBox.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    }
    previousQuery = query;
  });
}

// Wire the search first: the static cards are on the page already, and the
// data can take seconds on a slow connection.
setupSearch();
render();
