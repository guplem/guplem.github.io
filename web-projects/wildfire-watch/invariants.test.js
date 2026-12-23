// Decisions that are cheap to break and expensive to notice. The page and the
// scheduled job live in different files, so nothing else checks they agree.
import { describe, test, expect } from "bun:test";
import { FEED_URL } from "./feed.js";
import { FIRMS_SOURCES } from "./firms.js";
import { SENTINEL3_SOURCES, MTG_SOURCE, wfsUrl } from "./eumetsat.js";

const workflow = await Bun.file(new URL("../../.github/workflows/wildfire-feed.yml", import.meta.url)).text();

describe("the feed job and the page agree", () => {
  test("the job publishes to the branch and file the page reads", () => {
    const [, branch, file] = FEED_URL.match(/guplem\.github\.io\/([^/]+)\/(.+)$/);
    expect(workflow).toContain(`git push -f "https://x-access-token:\${{ github.token }}@github.com/\${{ github.repository }}.git" ${branch}`);
    expect(workflow).toContain(`--out out/${file}`);
  });
  test("the job runs the script in this folder", () => {
    expect(workflow).toContain("bun web-projects/wildfire-watch/makeFeed.js");
  });
  test("the job runs on a schedule, so the fire data keeps moving", () => {
    expect(workflow).toMatch(/schedule:\s*\n\s*- cron:/);
  });
  test("every FIRMS file is a keyless public file, so no secret is needed", () => {
    for (const s of FIRMS_SOURCES) expect(s.url).not.toMatch(/MAP_KEY|api\//i);
  });
  test("the EUMETSAT requests carry no key either", () => {
    for (const s of [...SENTINEL3_SOURCES, MTG_SOURCE]) expect(wfsUrl(s.layer, 0, 1)).not.toMatch(/key|token|secret/i);
  });
  test("a change to any module the job loads starts the job", async () => {
    const seen = new Set();
    const visit = async (file) => {
      if (seen.has(file)) return;
      seen.add(file);
      const text = await Bun.file(new URL(file, import.meta.url)).text();
      for (const [, next] of text.matchAll(/from "(\.\/[^"]+)"/g)) await visit(next);
    };
    await visit("./makeFeed.js");
    for (const file of seen) expect(workflow).toContain(`"web-projects/wildfire-watch/${file.slice(2)}"`);
  });
});
