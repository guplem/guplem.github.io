// Writes the pull request number and date into the pages that show a "deployed
// at" line, inside a `<!-- BEGIN GENERATED:DEPLOY -->` block in the `<head>`
// (root ADR 0010 for the marker convention, root ADR 0013 for the decision).
//
// The deploy workflow (`.github/workflows/deploy.yml`) runs it on the files it
// is about to publish, never on the repository:
//   bun scripts/generateDeployStamp.js --subject "Merge pull request #82 from ..." --date 2026-08-29T12:05:00Z
//
// By hand, for a test:
//   bun scripts/generateDeployStamp.js --pr 82 --date 2026-08-29T12:05:00Z
//   bun scripts/generateDeployStamp.js --clear
//
// `--clear` writes the placeholder back. The committed pages always carry the
// placeholder, and a test fails when one does not: a number committed by a pull
// request sits on the same lines in every page, so two open pull requests
// conflict and neither can merge.
//
// Why the number is written into the page and not fetched at load: a stamp
// inside the file is a property of the file. A browser serving a cached page
// serves that page's own stamp, so the line cannot claim a version the reader is
// not looking at. Root ADR 0013 has the history, including the two bugs the
// fetched version produced.

import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { injectBlock } from "./generateSeoBlocks.js";

const ROOT = join(import.meta.dir, "..");
/** The one folder that holds pages with a deploy line. */
const PAGES_ROOT = join(ROOT, "web-projects");
const BLOCK = "DEPLOY";
const MARKER = `<!-- BEGIN GENERATED:${BLOCK} -->`;

/**
 * The two meta tags, as they are written into the page.
 * @param {number} pr the pull request number
 * @param {string} date an ISO moment
 */
export function buildDeployBlock(pr, date) {
  return `  <meta name="deploy-pull-request" content="${pr}" />\n  <meta name="deploy-date" content="${date}" />`;
}

/**
 * Stamp one document.
 * @throws {Error} when the marker pair is missing, so a deleted marker fails
 *   loudly instead of dropping the line
 */
export function stampDocument(documentHtml, pr, date) {
  return injectBlock(documentHtml, BLOCK, buildDeployBlock(pr, date));
}

/** What a page carries in the repository. The page reads it as "no stamp". */
const PLACEHOLDER = buildDeployBlock(0, "1970-01-01T00:00:00.000Z");

/** Put the placeholder back in one document. */
export function clearDocument(documentHtml) {
  return injectBlock(documentHtml, BLOCK, PLACEHOLDER);
}

/**
 * The pull request that a commit on `main` merged, read from its subject.
 * GitHub writes "Merge pull request #N from ..." for a merge commit, which is
 * what the `merge` job in test.yml makes, and puts "(#N)" at the end of a
 * squash merge. A rebase merge adds no number.
 * @returns {number|null} null when the subject names no pull request
 */
export function pullRequestFromSubject(subject) {
  const match = /^Merge pull request #(\d+) /.exec(subject ?? "") ?? /\(#(\d+)\)$/.exec(subject ?? "");
  return match ? Number(match[1]) : null;
}

/**
 * Check the arguments before anything is written. A bad number or a bad date
 * would otherwise be stamped into every published page.
 * @returns {{mode: "clear"}|{mode: "skip"}|{mode: "stamp", pr: number, date: string}}
 *   "skip" when `--subject` names no pull request: the deploy goes on and the
 *   pages keep the placeholder.
 */
export function parseArguments(argv) {
  if (argv.includes("--clear")) return { mode: "clear" };
  const value = (name) => {
    const index = argv.indexOf(`--${name}`);
    return index === -1 ? null : argv[index + 1];
  };
  const date = value("date");
  if (!date || Number.isNaN(new Date(date).getTime())) throw new Error("Pass --date with an ISO moment.");
  const subject = value("subject");
  if (subject !== null && pullRequestFromSubject(subject) === null) return { mode: "skip" };
  const pr = subject !== null ? pullRequestFromSubject(subject) : Number(value("pr"));
  if (!Number.isInteger(pr) || pr <= 0) throw new Error("Pass --pr with the pull request number, or --subject with a commit subject.");
  return { mode: "stamp", pr, date: new Date(date).toISOString() };
}

/** Every page under web-projects/ that carries the marker. */
export function findStampedPages(root = PAGES_ROOT) {
  const pages = [];
  const walk = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const full = join(directory, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".html") && readFileSync(full, "utf8").includes(MARKER)) pages.push(full);
    }
  };
  walk(root);
  return pages.sort();
}

if (import.meta.main) {
  const parsed = parseArguments(process.argv.slice(2));
  if (parsed.mode === "skip") {
    console.log("The commit subject names no pull request. The pages keep the placeholder.");
    process.exit(0);
  }
  const pages = findStampedPages();
  if (pages.length === 0) {
    console.error(`No page carries the ${MARKER} marker. Nothing to stamp.`);
    process.exit(1);
  }
  for (const page of pages) {
    const before = readFileSync(page, "utf8");
    const after = parsed.mode === "clear" ? clearDocument(before) : stampDocument(before, parsed.pr, parsed.date);
    if (after !== before) writeFileSync(page, after);
  }
  if (parsed.mode === "clear") console.log(`Put the placeholder back in ${pages.length} page(s).`);
  else console.log(`Stamped ${pages.length} page(s) with pull request #${parsed.pr} of ${parsed.date}.`);
}
