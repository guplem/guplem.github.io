import { afterEach, describe, expect, it, spyOn } from "bun:test";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

/**
 * Answer each fetch from a table of file name -> JSON. A missing file gets a 404.
 * @param {Record<string, unknown>} files
 */
function serveFiles(files) {
  globalThis.fetch = /** @type {any} */ (
    async (/** @type {string} */ url) => {
      const name = url.split("/").pop() ?? "";
      return name in files ? Response.json(files[name]) : new Response("", { status: 404 });
    }
  );
}

// Each test imports its own copy (the query string), because the module caches
// the loaded works.
describe("fetchAllWorks", () => {
  it("leaves out only the project whose file fails", async () => {
    const { fetchAllWorks } = await import("./textUtils.js?partial");
    const consoleError = spyOn(console, "error").mockImplementation(() => {});
    serveFiles({ "index.json": { title: "My Work", projects: ["a.json", "broken.json", "b.json"] }, "a.json": { title: "A" }, "b.json": { title: "B" } });
    expect(await fetchAllWorks()).toEqual({ title: "My Work", works: [{ title: "A" }, { title: "B" }] });
    expect(consoleError).toHaveBeenCalledTimes(1);
    consoleError.mockRestore();
  });

  it("fails when no project file loads, so the static cards stay on screen", async () => {
    const { fetchAllWorks } = await import("./textUtils.js?none");
    const consoleError = spyOn(console, "error").mockImplementation(() => {});
    serveFiles({ "index.json": { title: "My Work", projects: ["a.json", "b.json"] } });
    await expect(fetchAllWorks()).rejects.toThrow();
    consoleError.mockRestore();
  });
});

describe("markdownToHtml", () => {
  // Bun cannot import from a URL, so here the library always fails to load,
  // which is what a visitor gets when the CDN is down.
  it("still converts the text when the markdown library cannot load", async () => {
    const { markdownToHtml } = await import("./textUtils.js?noLibrary");
    const consoleError = spyOn(console, "error").mockImplementation(() => {});
    expect(await markdownToHtml("A **bold** word\n\nMore")).toBe("<p>A <strong>bold</strong> word</p>\n<p>More</p>");
    consoleError.mockRestore();
  });
});
