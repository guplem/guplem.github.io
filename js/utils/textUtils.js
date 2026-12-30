import { markdownToBlockHtml } from "./textCore.js";

/** @type {Promise<(markdown: string) => string | Promise<string>> | null} */
let _markdownParser = null;

/**
 * Load the markdown library from its CDN, once. This is a dynamic import on
 * purpose: a static one stops every module that imports this file, the search
 * and the filters included, when the CDN fails. The site's own converter then
 * takes over: it covers the markdown that the data uses.
 * @returns {Promise<(markdown: string) => string | Promise<string>>}
 */
export function loadMarkdownParser() {
  // index.html preloads this exact address; change both together.
  // @ts-ignore
  _markdownParser ??= import("https://esm.sh/marked@17.0.5/es2022/marked.bundle.mjs").then(
    ({ marked }) => {
      marked.setOptions({ breaks: true });
      return (markdown) => marked.parse(markdown);
    },
    (error) => {
      console.error("Could not load the markdown library; using the built-in converter", error);
      return markdownToBlockHtml;
    }
  );
  return _markdownParser;
}

// Pure helpers live in textCore.js (CDN-free so Bun can test them); re-exported
// here so callers keep one import surface.
export {
  capitalizeFirstLetter,
  allToLower,
  turnTextArrayIntoDistinctPragraphs,
  idFromText,
  allToId,
  collectTags,
  workMatchesText,
  workMatchesTagFilters,
  nextTagFilterState,
  nextCardTagFilterState,
} from "./textCore.js";

// Cache to store JSON data for faster subsequent access
const _jsonDataCached = new Map();

/**
 * Fetch JSON data from a URL
 * @param {RequestInfo | URL} url
 * @returns {Promise<any>}
 */
export async function fetchJsonData(url) {
  if (_jsonDataCached.has(url)) {
    return _jsonDataCached.get(url);
  }

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch data from ${url}`);
  }
  const data = await response.json();

  _jsonDataCached.set(url, data);
  return data;
}

// Cache for the assembled works data
/** @type {{ title: string, works: any[] } | null} */
let _worksDataCached = null;

/**
 * Load all works by reading the project manifest and fetching each project file.
 * Returns works data in the shape { title, works }. A project whose file fails
 * is left out, so one bad file cannot stop the grid, the search and the filters.
 * @returns {Promise<{ title: string, works: any[] }>}
 */
export async function fetchAllWorks() {
  if (_worksDataCached) {
    return _worksDataCached;
  }

  const manifest = await fetchJsonData("../data/projects/index.json");
  const projectPromises = manifest.projects.map(
    /** @param {string} filename */ (filename) => fetchJsonData(`../data/projects/${filename}`)
  );
  const results = await Promise.allSettled(projectPromises);
  const works = [];
  for (const [index, result] of results.entries()) {
    if (result.status === "fulfilled") works.push(result.value);
    else console.error(`Left out project ${manifest.projects[index]}: its file did not load`, result.reason);
  }
  if (works.length === 0) {
    throw new Error("No project file could be loaded");
  }

  _worksDataCached = { title: manifest.title, works };
  return _worksDataCached;
}

// Cache to store processed HTML of markdown for faster subsequent access
const _markdownFormattedAsHtmlCache = new Map();

/**
 * Convert markdown to HTML
 * @param {string} markdown
 * @returns {Promise<string>}
 * @param {Map<string,string>} tagsToSubstitute
 */
export async function markdownToHtml(markdown, tagsToSubstitute = new Map()) {
  if (!markdown) {
    throw new Error("Markdown input is empty or undefined");
  }

  const substitutedTagsIdentifier = Array.from(tagsToSubstitute)
    .map(([key, value]) => "Tag_" + key + "_to_" + value)
    .join("-");

  const cacheKey = `${markdown}-${substitutedTagsIdentifier}`;

  if (_markdownFormattedAsHtmlCache.has(cacheKey)) {
    return _markdownFormattedAsHtmlCache.get(cacheKey);
  }

  const parse = await loadMarkdownParser();
  let htmlString = await parse(markdown);

  // Replace tags using native DOMParser (e.g. <p> -> <h1>)
  for (const [tagToReplace, substituteTag] of tagsToSubstitute) {
    const doc = new DOMParser().parseFromString(htmlString, "text/html");
    doc.querySelectorAll(tagToReplace).forEach((el) => {
      const replacement = document.createElement(substituteTag);
      replacement.innerHTML = el.innerHTML;
      el.replaceWith(replacement);
    });
    htmlString = doc.body.innerHTML;
  }

  // Cache the processed HTML
  _markdownFormattedAsHtmlCache.set(cacheKey, htmlString);
  return htmlString;
}
