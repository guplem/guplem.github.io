import { describe, expect, test } from "bun:test";
import { createRenderCache, renderKey } from "./renderCache.js";

const fake = () => ({ closed: false, close() { this.closed = true; } });

describe("render cache", () => {
  test("keeps the most recently used bitmaps and closes the oldest", () => {
    const cache = createRenderCache(2);
    const [a, b, c] = [fake(), fake(), fake()];
    cache.set("a", a);
    cache.set("b", b);
    expect(cache.get("a")).toBe(a);
    cache.set("c", c);
    expect(cache.get("b")).toBeNull();
    expect([a.closed, b.closed, c.closed]).toEqual([false, true, false]);
  });
  test("clear closes everything", () => {
    const cache = createRenderCache(2);
    const a = fake();
    cache.set("a", a);
    cache.clear();
    expect(a.closed).toBe(true);
    expect(cache.get("a")).toBeNull();
  });
  test("the key changes with the image and with any option", () => {
    const keys = [renderKey("1", { maxSide: 9 }), renderKey("2", { maxSide: 9 }), renderKey("1", { maxSide: 8 })];
    expect(new Set(keys).size).toBe(3);
  });
});
