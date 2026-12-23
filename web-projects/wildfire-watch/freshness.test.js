import { describe, test, expect } from "bun:test";
import { formatAge, nextScanMinutes, freshnessLine, realFreshnessLine } from "./freshness.js";

describe("formatAge", () => {
  test("says under a minute for fresh data", () => {
    expect(formatAge(20_000)).toBe("<1 min");
  });
  test("counts minutes, then hours and minutes", () => {
    expect(formatAge(6 * 60_000)).toBe("6 min");
    expect(formatAge(220 * 60_000)).toBe("3h 40m");
  });
});

describe("nextScanMinutes", () => {
  test("counts down to the next ten-minute scan", () => {
    expect(nextScanMinutes(6 * 60_000, 10)).toBe(4);
  });
  test("never says zero; an overdue scan reads as one minute", () => {
    expect(nextScanMinutes(12 * 60_000, 10)).toBe(1);
  });
});

describe("freshnessLine", () => {
  test("gives each source its own staleness", () => {
    const now = Date.parse("2026-09-25T09:20:00Z");
    const line = freshnessLine(now, {
      deepfire: now - 30_000,
      mtg: now - 6 * 60_000,
      weather: now - 6 * 60_000,
      elmfire: Date.parse("2026-09-25T08:40:00Z"),
    }, "UTC");
    expect(line).toEqual([
      "Deepfire: updated <1 min ago",
      "MTG: next scan in 4m",
      "WeatherNext: updated 6 min ago",
      "ELMFIRE: model run 08:40",
    ]);
  });
});

describe("realFreshnessLine", () => {
  const now = Date.parse("2026-09-25T14:00:00Z");
  const H = 3_600_000;
  const at = {
    newest: { VIIRS_SNPP: now - 5 * H, MODIS: now - 2 * H, SLSTR_S3A: now - 4 * H, SLSTR_S3B: now - 9 * H, MTG: now - 25 * 60_000 },
    feedBuilt: now - 14 * 60_000, weather: now - 30_000, fwiDay: "2026-09-25",
  };
  test("gives each satellite family its newest fire, then the copy, weather and danger", () => {
    expect(realFreshnessLine(now, at)).toEqual([
      "Newest detection: NASA FIRMS 2h 0m ago, Sentinel-3 4h 0m ago, Meteosat 25 min ago",
      "Copy refreshed 14 min ago",
      "Open-Meteo: updated <1 min ago",
      "EFFIS fire danger: forecast for 2026-09-25",
    ]);
  });
  test("says so when a family has no detection, or the weather has not loaded", () => {
    const line = realFreshnessLine(now, { ...at, newest: { MODIS: now }, weather: null });
    expect(line[0]).toBe("Newest detection: NASA FIRMS <1 min ago, Sentinel-3 none, Meteosat none");
    expect(line[2]).toBe("Open-Meteo: not loaded yet");
  });
  test("says the fire data is not loaded before the feed arrives", () => {
    expect(realFreshnessLine(now, { newest: {}, feedBuilt: null, weather: null, fwiDay: "2026-09-25" })[0]).toBe("Satellite data: not loaded");
  });
});
