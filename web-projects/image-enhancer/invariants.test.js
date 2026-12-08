// The promises this project must not break by accident: the key goes to
// OpenRouter only, one file touches the network, one file touches storage,
// and the saved key keeps its name. A normal unit test says "this function
// works"; these say "this decision still holds".

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "bun:test";
import { STORAGE_KEYS } from "./settings.js";

const FOLDER = import.meta.dir;
const sourceFiles = readdirSync(FOLDER).filter((name) => name.endsWith(".js") && !name.endsWith(".test.js"));
const read = (name) => readFileSync(join(FOLDER, name), "utf8");

describe("the key lives in this browser and goes to OpenRouter only", () => {
  test("only openRouterClient.js calls the network", () => {
    const callers = sourceFiles.filter((name) => name !== "openRouterClient.js" && /\bfetch\s*\(/.test(read(name)));
    expect(callers).toEqual([]);
  });

  test("openRouterClient.js talks to openrouter.ai and nowhere else", () => {
    const hosts = [...read("openRouterClient.js").matchAll(/https?:\/\/([a-z0-9.-]+)/g)].map((match) => match[1]);
    // triunitystudios.com is the HTTP-Referer header value, not a host that is called.
    expect([...new Set(hosts)].sort()).toEqual(["openrouter.ai", "triunitystudios.com"]);
    expect(read("openRouterClient.js")).toContain('const API = "https://openrouter.ai"');
  });

  test("only settings.js names localStorage", () => {
    const callers = sourceFiles.filter((name) => name !== "settings.js" && /localStorage/.test(read(name)));
    expect(callers).toEqual([]);
  });

  test("the storage keys are exactly these, because renaming one loses the saved key", () => {
    expect(STORAGE_KEYS).toEqual({ apiKey: "image-enhancer.apiKey", prefs: "image-enhancer.prefs" });
  });

  test("no module writes anything into the address bar", () => {
    for (const name of sourceFiles) expect(read(name)).not.toMatch(/history\.(push|replace)State|URLSearchParams/);
  });

  test("the classic upscale sends nothing: its two files import only the resampler", () => {
    for (const name of ["resample.js", "resampleWorker.js"]) {
      const imports = [...read(name).matchAll(/from\s+["']([^"']+)["']/g)].map((match) => match[1]);
      expect(imports.filter((path) => path !== "./resample.js")).toEqual([]);
    }
  });

  test("the page loads no third-party script, because it holds a key", () => {
    const html = read("index.html");
    const sources = [...html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)].map((match) => match[1]);
    expect(sources.filter((src) => /^(https?:)?\/\//.test(src))).toEqual([]);
    for (const name of sourceFiles) expect(read(name)).not.toMatch(/from\s+["']https?:/);
  });
});
