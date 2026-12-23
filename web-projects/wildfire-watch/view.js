// The map position in the link (`?at=lat,lon,zoom`), so that a shared link
// opens on the same place (root ADR 0006).

const MAX_ZOOM = 18;

export function readView(search) {
  const parts = (new URLSearchParams(search).get("at") ?? "").split(",");
  if (parts.length !== 3 || parts.some((p) => p.trim() === "")) return null;
  const [lat, lon, zoom] = parts.map(Number);
  const valid = Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && zoom >= 0 && zoom <= MAX_ZOOM;
  return valid ? { lat, lon, zoom } : null;
}

/** The query string for a view, with every other parameter kept. */
export function viewSearch(search, { lat, lon, zoom }) {
  const params = new URLSearchParams(search);
  params.set("at", `${lat.toFixed(4)},${lon.toFixed(4)},${zoom}`);
  return `?${params.toString().replaceAll("%2C", ",")}`;
}
