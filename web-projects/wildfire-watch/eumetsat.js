// EUMETSAT fire detections: which layers the feed copies, and how to read them.
// EUMETView publishes them through a WFS (a web service that returns map data
// as rows). It needs no key and no account (ADR 0003).

import { firmsConfidence } from "./firms.js";

const WFS = "https://view.eumetsat.int/geoserver/wfs";

/** The two Sentinel-3 satellites. They join the fires as FIRMS detections do. */
export const SENTINEL3_SOURCES = [
  { key: "SLSTR_S3A", satellite: "Sentinel-3A", sensor: "SLSTR", pixelKm: 1, layer: "copernicus:sentinel3a_slstr_level2_frp" },
  { key: "SLSTR_S3B", satellite: "Sentinel-3B", sensor: "SLSTR", pixelKm: 1, layer: "copernicus:sentinel3b_slstr_level2_frp" },
];

/** Meteosat Third Generation. It scans Europe every 10 minutes and is the cross-check (mtg.js). */
export const MTG_SOURCE = { key: "MTG", satellite: "Meteosat", sensor: "MTG", pixelKm: 1, layer: "mtg_fd:frp" };

/**
 * The area that the FIRMS Europe files cover. The layers are worldwide, and
 * just east of this box the oil fields of Iraq fill them with gas flares.
 */
export const EUROPE = { south: 34, west: -25, north: 72, east: 35 };

const iso = (ms) => new Date(ms).toISOString().replace(".000Z", "Z");

/** The request for the rows of one layer with `from <= scan time < to`. */
export function wfsUrl(layer, from, to) {
  const url = new URL(WFS);
  const p = url.searchParams;
  p.set("service", "WFS");
  p.set("version", "2.0.0");
  p.set("request", "GetFeature");
  p.set("typeNames", layer);
  p.set("outputFormat", "csv");
  p.set("propertyName", "Lat,Lon,FRP,Confidence,Datetime,time");
  // Filter by attribute, not with BBOX: this server reads a BBOX as latitude
  // first, so the usual order returns Africa, with no error.
  p.set("cql_filter", [
    `Lat >= ${EUROPE.south} AND Lat <= ${EUROPE.north}`,
    `Lon >= ${EUROPE.west} AND Lon <= ${EUROPE.east}`,
    `time >= '${iso(from)}' AND time < '${iso(to)}'`,
  ].join(" AND "));
  return url.toString();
}

/** Cut a span into windows of at most `size`, so that no single request is slow. */
export function timeWindows(from, to, size) {
  const out = [];
  for (let t = from; t < to; t += size) out.push([t, Math.min(t + size, to)]);
  return out;
}

/** EUMETSAT writes UTC with no zone, with a "T" or a space in the middle. */
const utc = (text) => Date.parse(`${String(text).trim().replace(" ", "T").replace(/Z$/, "")}Z`);

/**
 * Read one CSV answer. `time` is when the satellite saw the pixel; `scan` is
 * the start of its scan or orbit file, the same for every pixel of one scan.
 * The confidence is a percentage, read with the same bands as MODIS.
 * Throws when the answer is not the expected table: the server sends its error
 * pages with status 200, and an error must not read as "no fires".
 */
export function parseEumetsatCsv(text, sourceKey) {
  const lines = String(text).trim().split(/\r?\n/);
  const head = lines[0].split(",");
  const [iLat, iLon, iFrp, iConf, iSeen, iScan] = ["Lat", "Lon", "FRP", "Confidence", "Datetime", "time"].map((name) => {
    const i = head.indexOf(name);
    if (i < 0) throw new Error("the answer is not a fire table");
    return i;
  });
  const out = [];
  for (const line of lines.slice(1)) {
    const f = line.split(",");
    if (f.length !== head.length || !f[iLat] || !f[iLon]) continue;
    const lat = Number(f[iLat]);
    const lon = Number(f[iLon]);
    const time = utc(f[iSeen]);
    const scan = utc(f[iScan]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Number.isNaN(time) || Number.isNaN(scan)) continue;
    out.push({ lat, lon, frp: Number(f[iFrp]) || 0, confidence: firmsConfidence(f[iConf]), time, scan, source: sourceKey });
  }
  return out;
}
