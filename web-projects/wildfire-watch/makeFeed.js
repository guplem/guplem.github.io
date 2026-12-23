// Build the fire feed. The `wildfire-feed` GitHub Action runs this on a
// schedule and publishes the result to the `wildfire-feed` branch (ADR 0002).
//
//   bun web-projects/wildfire-watch/makeFeed.js --geonames cities1000.txt --out out/fires.json
//
// It fetches the four keyless NASA FIRMS files and the EUMETSAT layers (Sentinel-3
// and MTG), keeps the GeoNames towns near the detections, and writes one JSON
// file. It exits with an error, and writes nothing, when every FIRMS file fails:
// an almost empty feed would read as "no fires". A failed EUMETSAT layer only
// marks its own source as failed, and the page says so.

import { FIRMS_SOURCES, parseFirmsCsv } from "./firms.js";
import { SENTINEL3_SOURCES, MTG_SOURCE, wfsUrl, timeWindows, parseEumetsatCsv } from "./eumetsat.js";
import { summariseScans } from "./mtg.js";
import { buildFeed, parseGeonames } from "./feed.js";

const H = 3_600_000;
const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const out = arg("out") ?? "fires.json";
const geonamesPath = arg("geonames");
const now = Date.now();
const sourcesMeta = [];

/** Fetch text. EUMETView drops a connection now and then, so try twice. */
async function getText(url, tries = 2) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } catch (error) {
    if (tries <= 1) throw error;
    return getText(url, tries - 1);
  }
}

/** Run one source, and record in the feed whether it worked. */
async function read(source, load) {
  try {
    const rows = await load();
    sourcesMeta.push({ key: source.key, ok: true, count: rows.length });
    return rows;
  } catch (error) {
    sourcesMeta.push({ key: source.key, ok: false, error: String(error.message ?? error) });
    return [];
  }
}

/** One EUMETSAT layer over the past 48 hours, one window at a time to stay polite. */
async function readEumetsat(source, windowHours) {
  const rows = [];
  for (const [from, to] of timeWindows(now - 48 * H, now, windowHours * H)) {
    rows.push(...parseEumetsatCsv(await getText(wfsUrl(source.layer, from, to)), source.key));
  }
  return rows;
}

const detections = [];
for (const source of FIRMS_SOURCES) {
  detections.push(...await read(source, async () => parseFirmsCsv(await getText(source.url), source.key)));
}
if (!sourcesMeta.some((s) => s.ok)) {
  console.error("Every FIRMS file failed; keeping the previous feed.", sourcesMeta);
  process.exit(1);
}
for (const source of SENTINEL3_SOURCES) detections.push(...await read(source, () => readEumetsat(source, 48)));
const mtgCells = summariseScans(await read(MTG_SOURCE, () => readEumetsat(MTG_SOURCE, 12)));

const places = geonamesPath ? parseGeonames(await Bun.file(geonamesPath).text()) : [];
const feed = buildFeed({ detections, mtgCells, places, generatedAt: now, sourcesMeta });
await Bun.write(out, JSON.stringify(feed));
console.log(`Wrote ${out}: ${feed.detections.length} detections, ${feed.mtg.length} MTG cells, ${feed.places.length} places.`, sourcesMeta);
