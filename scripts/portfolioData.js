// Shared disk readers for the generator scripts (run with Bun, never in the
// browser). They read the same JSON the site fetches at runtime, using the
// manifest-driven approach of data/projects.test.js, so generators and site
// always agree on the data source.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readWebp } from "../web-projects/whatsapp-sticker-creator/webp/container.js";

/**
 * Read and parse the site info file (data/info.json).
 * @param {string} repoRoot absolute path to the repository root
 * @returns {any} the parsed info object
 */
export function loadInfo(repoRoot) {
  return JSON.parse(readFileSync(join(repoRoot, "data", "info.json"), "utf8"));
}

/**
 * Load every portfolio project, in manifest order (data/projects/index.json).
 * @param {string} repoRoot absolute path to the repository root
 * @returns {any[]} the parsed project objects
 */
export function loadWorks(repoRoot) {
  const projectsDir = join(repoRoot, "data", "projects");
  const manifest = JSON.parse(readFileSync(join(projectsDir, "index.json"), "utf8"));
  return manifest.projects.map((file) => JSON.parse(readFileSync(join(projectsDir, file), "utf8")));
}

/**
 * Read the title of the works section (data/projects/index.json).
 * @param {string} repoRoot absolute path to the repository root
 * @returns {string}
 */
export function loadWorksTitle(repoRoot) {
  return JSON.parse(readFileSync(join(repoRoot, "data", "projects", "index.json"), "utf8")).title;
}

/**
 * Read the pixel size of a WebP or GIF file. Throws for any other format.
 * @param {Uint8Array} bytes the whole file
 * @returns {{ width: number, height: number }}
 */
export function readImageSize(bytes) {
  if (String.fromCharCode(...bytes.subarray(0, 4)) === "GIF8") {
    return { width: bytes[6] | (bytes[7] << 8), height: bytes[8] | (bytes[9] << 8) };
  }
  const { width, height } = readWebp(bytes);
  return { width, height };
}

/**
 * Read the size of every project image, keyed by the path in the project file.
 * @param {string} repoRoot absolute path to the repository root
 * @param {any[]} works the parsed portfolio projects
 * @returns {Map<string, { width: number, height: number }>}
 */
export function loadImageSizes(repoRoot, works) {
  const paths = works.map((work) => work.image).filter(Boolean);
  return new Map(paths.map((path) => [path, readImageSize(readFileSync(join(repoRoot, path)))]));
}
