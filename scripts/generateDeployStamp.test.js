// Tests for the deploy stamp generator.
//
// The generator is what keeps the footer honest. The deploy workflow runs it on
// the files it publishes, so the committed pages must keep the placeholder: a
// number committed by one pull request conflicts with every other open one
// (root ADR 0013). Both are tested here against real committed pages, so a
// renamed or deleted marker fails the suite and not the deploy.

import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseStamp } from "../web-projects/sudoku-screenshot-coach/deployStamp.js";
import {
  buildDeployBlock,
  clearDocument,
  findStampedPages,
  parseArguments,
  pullRequestFromSubject,
  stampDocument,
} from "./generateDeployStamp.js";

const ROOT = join(import.meta.dir, "..");
const PAGE = join(ROOT, "web-projects/sudoku-screenshot-coach/index.html");

describe("parseArguments", () => {
  test("reads the number and normalises the date", () => {
    const parsed = parseArguments(["--pr", "82", "--date", "2026-08-29T12:05:00Z"]);
    expect(parsed).toEqual({ mode: "stamp", pr: 82, date: "2026-08-29T12:05:00.000Z" });
  });

  test("reads the number from the subject of a merge commit", () => {
    const parsed = parseArguments(["--subject", "Merge pull request #82 from guplem/some-branch", "--date", "2026-08-29T14:05:00+02:00"]);
    expect(parsed).toEqual({ mode: "stamp", pr: 82, date: "2026-08-29T12:05:00.000Z" });
  });

  // The deploy must still publish a commit that names no pull request. The page
  // then shows its honest fallback line.
  test("stamps nothing when the subject names no pull request", () => {
    expect(parseArguments(["--subject", "Update the fire feed", "--date", "2026-08-29T12:05:00Z"])).toEqual({ mode: "skip" });
  });

  test("notices --clear, which needs no other argument", () => {
    expect(parseArguments(["--clear"])).toEqual({ mode: "clear" });
  });

  // A bad value would otherwise be stamped into every published page.
  test("refuses a number or a date it cannot use", () => {
    for (const argv of [
      [],
      ["--pr", "0", "--date", "2026-08-29T12:05:00Z"],
      ["--pr", "-3", "--date", "2026-08-29T12:05:00Z"],
      ["--pr", "abc", "--date", "2026-08-29T12:05:00Z"],
      ["--pr", "82"],
      ["--pr", "82", "--date", "not a date"],
      ["--subject", "Merge pull request #82 from guplem/some-branch"],
      ["--subject", "Merge pull request #82 from guplem/some-branch", "--date", "not a date"],
    ]) {
      expect(() => parseArguments(argv)).toThrow();
    }
  });
});

describe("pullRequestFromSubject", () => {
  test("reads a merge commit", () => {
    expect(pullRequestFromSubject("Merge pull request #463 from guplem/claude/busy-newton-wgr3gj")).toBe(463);
  });

  test("reads a squash merge, which ends with the number", () => {
    expect(pullRequestFromSubject("feat: add the range of days (#412)")).toBe(412);
  });

  // A squash title can quote an issue. The number GitHub adds is the last one.
  test("takes the number at the end of a squash subject, not one in the middle", () => {
    expect(pullRequestFromSubject("fix: close the gap of (#12) for good (#431)")).toBe(431);
  });

  // GitHub quotes the old subject in a revert. The pull request that shipped is
  // the revert, not the one it undoes.
  test("reads the revert, not the pull request that it reverts", () => {
    expect(pullRequestFromSubject('Revert "Merge pull request #82 from guplem/some-branch" (#90)')).toBe(90);
  });

  test("answers null for a commit that names no pull request", () => {
    for (const subject of ["Update the fire feed", "fix #12 in the footer", "", undefined]) {
      expect(pullRequestFromSubject(subject)).toBeNull();
    }
  });
});

describe("stampDocument", () => {
  const html = readFileSync(PAGE, "utf8");

  test("writes both meta tags between the markers", () => {
    const stamped = stampDocument(html, 82, "2026-08-29T12:05:00.000Z");
    expect(stamped).toContain('<meta name="deploy-pull-request" content="82" />');
    expect(stamped).toContain('<meta name="deploy-date" content="2026-08-29T12:05:00.000Z" />');
    expect(stamped).toContain("<!-- BEGIN GENERATED:DEPLOY -->");
    expect(stamped).toContain("<!-- END GENERATED:DEPLOY -->");
  });

  test("running it twice changes nothing the second time", () => {
    const once = stampDocument(html, 82, "2026-08-29T12:05:00.000Z");
    expect(stampDocument(once, 82, "2026-08-29T12:05:00.000Z")).toBe(once);
  });

  test("replaces an older stamp instead of adding a second one", () => {
    const once = stampDocument(html, 82, "2026-08-29T12:05:00.000Z");
    const twice = stampDocument(once, 83, "2026-08-30T09:00:00.000Z");
    expect(twice.match(/name="deploy-pull-request"/g)).toHaveLength(1);
    expect(twice).toContain('content="83"');
    expect(twice).not.toContain('content="82"');
  });

  test("touches nothing outside the block", () => {
    const stamped = stampDocument(html, 82, "2026-08-29T12:05:00.000Z");
    const outside = (text) => text.replace(/<!-- BEGIN GENERATED:DEPLOY -->[\s\S]*?<!-- END GENERATED:DEPLOY -->/, "");
    expect(outside(stamped)).toBe(outside(html));
  });

  test("fails loudly when the markers are gone", () => {
    expect(() => stampDocument("<html><head></head></html>", 82, "2026-08-29T12:05:00.000Z")).toThrow();
  });

  test("the tags it writes are the ones the page knows how to read", () => {
    // The generator and `deployStamp.js` agree on the two names, or the footer
    // silently falls back to "published from the main branch" on every page.
    const block = buildDeployBlock(82, "2026-08-29T12:05:00.000Z");
    const value = (name) => block.match(new RegExp(`name="${name}" content="([^"]*)"`))?.[1] ?? null;
    expect(parseStamp(value("deploy-pull-request"), value("deploy-date"))).toEqual({
      pr: 82,
      date: "2026-08-29T12:05:00.000Z",
    });
  });
});

describe("findStampedPages", () => {
  test("finds the pages that carry the marker", () => {
    const pages = findStampedPages();
    expect(pages.length).toBeGreaterThan(0);
    expect(pages).toContain(PAGE);
    for (const page of pages) expect(readFileSync(page, "utf8")).toContain("<!-- BEGIN GENERATED:DEPLOY -->");
  });
});

describe("clearDocument", () => {
  const html = readFileSync(PAGE, "utf8");

  test("writes a block that the page reads as no stamp", () => {
    const cleared = clearDocument(stampDocument(html, 82, "2026-08-29T12:05:00.000Z"));
    const value = (name) => cleared.match(new RegExp(`name="${name}" content="([^"]*)"`))?.[1] ?? null;
    expect(parseStamp(value("deploy-pull-request"), value("deploy-date"))).toBeNull();
    expect(cleared).not.toContain('content="82"');
  });
});

describe("the committed pages", () => {
  // Only the deploy workflow writes a number, and it writes it into the files
  // it publishes, never into the repository. A number committed by a pull
  // request sits on the same lines in every page, so two open pull requests
  // conflict and neither can merge (issue #258).
  test("all carry the placeholder, never a pull request number", () => {
    const stamped = findStampedPages().filter((page) => {
      const html = readFileSync(page, "utf8");
      return clearDocument(html) !== html;
    });
    expect(stamped.map((page) => page.replace(`${ROOT}/`, ""))).toEqual([]);
  });
});
