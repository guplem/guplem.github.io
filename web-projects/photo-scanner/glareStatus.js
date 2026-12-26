// Says in one line why glare reduction is on or off, and what it does to the picture.

const percent = (share) => (share < 0.01 ? "less than 1%" : `about ${Math.round(share * 100)}%`);

const OFF = {
  skipped: () => "Off, because you chose not to reduce glare at the start. Press “Detect glare” to look for it.",
  none: () => "Off, because no clear glare was found. If you can see some, turn it on and raise Sensitivity.",
  maybe: (share) => `Off, because it is not certain. A pale area (${percent(share)} of the picture) may be soft glare, or only a light object. Turn it on to compare.`,
  document: () => "Off, because the picture is mostly white or pale grey, like a page, and glare does not stand out there. Turn it on if you can see a reflection.",
  wide: () => "Off, because the bright areas are too large to tell glare from the picture. Turn it on to try.",
  manual: () => "Off, because you turned it off.",
};

/**
 * @param {boolean} enabled
 * @param {{reason: string, share?: number}} status why the switch is where it is
 * @param {number|null} changed share of the picture that the reduction changes, null while unknown
 */
export function glareMessage(enabled, status, changed) {
  if (!enabled) return (OFF[status.reason] ?? OFF.manual)(status.share ?? 0);
  const why = { found: "On, because glare was found.", copied: "On, with the settings of another image." }[status.reason] ?? "On.";
  if (changed === null) return why;
  if (changed < 0.001) return `${why} But nothing changes at these settings. Raise Sensitivity.`;
  return `${why} It changes ${percent(changed)} of the picture.`;
}

/** Share of pixels that differ between two RGBA pictures of the same size. */
export function changedShare(a, b, tolerance = 6) {
  let changed = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (Math.abs(a[i] - b[i]) > tolerance || Math.abs(a[i + 1] - b[i + 1]) > tolerance || Math.abs(a[i + 2] - b[i + 2]) > tolerance) changed += 1;
  }
  return changed / (a.length / 4);
}
