// Meteosat Third Generation (MTG) as a cross-check. It scans Europe every 10
// minutes, so one fire gives hundreds of rows. The feed keeps one cell per
// place with its first and last scan. The page then asks two questions: did MTG
// see this fire too, and what did only MTG see?

import { clusterDetections } from "./cluster.js";
import { distanceKm } from "./geo.js";

/** A cell is about one MTG pixel over Europe. */
const CELL_LAT = 0.02;
const CELL_LON = 0.03;
/** MTG looks at Europe from a slant, so its pixel can sit a pixel or two away from the fire. */
export const MATCH_KM = 3;
const RANK = { low: 0, medium: 1, high: 2 };

/** @param detections MTG rows from `parseEumetsatCsv` */
export function summariseScans(detections) {
  const groups = new Map();
  for (const d of detections) {
    const key = `${Math.floor(d.lat / CELL_LAT)}:${Math.floor(d.lon / CELL_LON)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(d);
  }
  return [...groups.values()].map((rows) => {
    const scans = new Set(rows.map((d) => d.scan));
    const last = Math.max(...scans);
    const mean = (pick) => rows.reduce((sum, d) => sum + pick(d), 0) / rows.length;
    return {
      lat: mean((d) => d.lat),
      lon: mean((d) => d.lon),
      scans: scans.size,
      first: Math.min(...scans),
      last,
      confidence: rows.reduce((best, d) => (RANK[d.confidence] > RANK[best] ? d.confidence : best), "low"),
      frp: rows.filter((d) => d.scan === last).reduce((sum, d) => sum + d.frp, 0),
    };
  });
}

/** A lookup from a point to the items within MATCH_KM of it. */
function nearIndex(items) {
  const size = MATCH_KM / 111;
  const buckets = new Map();
  for (const item of items) {
    const key = `${Math.floor(item.lat / size)}:${Math.floor(item.lon / size)}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(item);
  }
  return (point) => {
    const row = Math.floor(point.lat / size);
    // A degree of longitude gets shorter toward the poles, so look wider there.
    const reach = size / Math.max(0.1, Math.cos((point.lat * Math.PI) / 180));
    const out = [];
    for (let a = row - 1; a <= row + 1; a++) {
      for (let b = Math.floor((point.lon - reach) / size); b <= Math.floor((point.lon + reach) / size); b++) {
        for (const item of buckets.get(`${a}:${b}`) ?? []) if (distanceKm(point, item) <= MATCH_KM) out.push(item);
      }
    }
    return out;
  };
}

/** A function that says when MTG saw a fire, as `{ first, last }`, or null. */
export function mtgIndex(cells) {
  const near = nearIndex(cells);
  return (fire) => {
    const hits = fire.detections.flatMap(near);
    if (!hits.length) return null;
    return { first: Math.min(...hits.map((c) => c.first)), last: Math.max(...hits.map((c) => c.last)) };
  };
}

/**
 * The places that MTG saw and no other satellite did. One scan alone is mostly
 * a false alarm (ADR 0003 has the numbers), so a spot needs two.
 */
export function mtgOnlySpots(cells, fires) {
  const nearFire = nearIndex(fires.flatMap((f) => f.detections));
  const left = cells.filter((c) => !nearFire(c).length);
  return clusterDetections(left.map((c) => ({ ...c, time: c.last, source: "MTG" })), MATCH_KM)
    .map((group) => ({
      lat: group.lat,
      lon: group.lon,
      confidence: group.confidence,
      scans: Math.max(...group.detections.map((c) => c.scans)),
      first: Math.min(...group.detections.map((c) => c.first)),
      last: group.lastSeen,
      frp: group.frp,
    }))
    .filter((spot) => spot.last > spot.first);
}
