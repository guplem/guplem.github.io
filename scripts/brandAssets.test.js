// Guard test for the Triunity Studios brand files: the vector masters stay in
// the repo, and every page outside web-projects/ points its tab icon at a file
// that exists (web-projects/ has its own test in webProjectIcons.test.js).

import { describe, it, expect } from "bun:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";

const repoRoot = join(import.meta.dir, "..");

const MASTERS = ["logo", "logo-white", "symbol", "symbol-white", "icon"];

describe("the vector masters of the logo", () => {
  for (const name of MASTERS) {
    it(`triunity-studios-${name}.svg is a self-contained vector`, () => {
      const svg = readFileSync(join(repoRoot, "resources/brand", `triunity-studios-${name}.svg`), "utf8");
      expect(svg).toMatch(/^<svg [^>]*viewBox="/);
      // Outlines only: no font to install, no bitmap inside.
      expect(svg).not.toMatch(/<text|<image|href=/);
    });
  }
});

describe("the tab icon of each page exists", () => {
  const rootPages = readdirSync(repoRoot).filter((file) => file.endsWith(".html"));
  const blogPages = readdirSync(join(repoRoot, "blog"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => `blog/${entry.name}/index.html`);
  const pages = [...rootPages, "blog/index.html", ...blogPages].filter((page) => existsSync(join(repoRoot, page)));

  for (const page of pages) {
    const iconLink = readFileSync(join(repoRoot, page), "utf8")
      .match(/<link[^>]*>/g)
      ?.find((tag) => /rel="[^"]*\bicon\b[^"]*"/.test(tag));
    if (!iconLink) continue;
    it(page, () => {
      const href = iconLink.match(/href="([^"]+)"/)[1];
      const file = href.startsWith("/") ? join(repoRoot, href) : join(repoRoot, dirname(page), href);
      expect(existsSync(file)).toBe(true);
    });
  }
});
