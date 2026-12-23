import { describe, test, expect } from "bun:test";
import { readView, viewSearch } from "./view.js";

describe("the map view in the link", () => {
  test("reads back what it wrote, and keeps the other parameters", () => {
    const search = viewSearch("?mode=demo", { lat: 42.12346, lon: -1.5, zoom: 9 });
    expect(search).toBe("?mode=demo&at=42.1235,-1.5000,9");
    expect(readView(search)).toEqual({ lat: 42.1235, lon: -1.5, zoom: 9 });
  });
  test("ignores a missing or broken view", () => {
    for (const s of ["", "?at=", "?at=1,2", "?at=a,b,c", "?at=95,0,5", "?at=40,200,5", "?at=40,2,99", "?at=40,2,"]) expect(readView(s)).toBeNull();
  });
});
