import { describe, test, expect } from "bun:test";
import { SENTINEL3_SOURCES, MTG_SOURCE, EUROPE, wfsUrl, timeWindows, parseEumetsatCsv } from "./eumetsat.js";

const S3_CSV = `FID,Lat,Lon,FRP,Confidence,Datetime,time
a.0,36.7551,6.2626,38.5918,0,2026-12-21T21:23:31,2026-12-21T21:13:00
a.1,41.8431,-1.2333,12.1,87.2,2026-12-22T10:58:58,2026-12-22T10:24:00
a.2,broken,-1.2,1,50,2026-12-22T10:58:58,2026-12-22T10:24:00`;
const MTG_CSV = `FID,Lat,Lon,FRP,Confidence,Datetime,time
m.0,38.6612,-4.0441,25.1,94,2026-12-21 11:52:39,2026-12-21T11:50:00`;

describe("wfsUrl", () => {
  const url = new URL(wfsUrl(MTG_SOURCE.layer, Date.parse("2026-12-21T00:00:00Z"), Date.parse("2026-12-21T12:00:00Z")));
  test("asks for one layer as CSV", () => {
    expect(url.hostname).toBe("view.eumetsat.int");
    expect(url.searchParams.get("typeNames")).toBe("mtg_fd:frp");
    expect(url.searchParams.get("outputFormat")).toBe("csv");
  });
  test("names Lat and Lon in the filter, because a BBOX swaps the axes in silence", () => {
    const cql = url.searchParams.get("cql_filter");
    expect(cql).not.toContain("BBOX");
    expect(cql).toContain(`Lat >= ${EUROPE.south} AND Lat <= ${EUROPE.north}`);
    expect(cql).toContain(`Lon >= ${EUROPE.west} AND Lon <= ${EUROPE.east}`);
    expect(cql).toContain("time >= '2026-12-21T00:00:00Z' AND time < '2026-12-21T12:00:00Z'");
  });
});

describe("timeWindows", () => {
  test("cuts a span into windows that touch and do not overlap", () => {
    expect(timeWindows(0, 48, 20)).toEqual([[0, 20], [20, 40], [40, 48]]);
  });
});

describe("parseEumetsatCsv", () => {
  test("reads Sentinel-3 rows by their real detection time, and skips broken ones", () => {
    const rows = parseEumetsatCsv(S3_CSV, SENTINEL3_SOURCES[0].key);
    expect(rows.length).toBe(2);
    expect(rows[1]).toEqual({
      lat: 41.8431, lon: -1.2333, frp: 12.1, confidence: "high",
      time: Date.parse("2026-12-22T10:58:58Z"), scan: Date.parse("2026-12-22T10:24:00Z"), source: "SLSTR_S3A",
    });
    expect(rows[0].confidence).toBe("low");
  });
  test("reads the MTG times, which use a space", () => {
    expect(parseEumetsatCsv(MTG_CSV, "MTG")[0].time).toBe(Date.parse("2026-12-21T11:52:39Z"));
  });
  test("a header with no rows means no fires", () => {
    expect(parseEumetsatCsv(S3_CSV.split("\n")[0], "MTG")).toEqual([]);
  });
  test("throws on an error page, which the server sends with status 200", () => {
    expect(() => parseEumetsatCsv('<?xml version="1.0"?><ows:ExceptionReport/>', "MTG")).toThrow();
    expect(() => parseEumetsatCsv("", "MTG")).toThrow();
  });
});
