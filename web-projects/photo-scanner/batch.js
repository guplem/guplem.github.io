// Pure rules of the batch: file names, border stepping, output shape and the fallback outline.

export const SHAPES = { auto: null, a4: 297 / 210, letter: 11 / 8.5, "3:2": 3 / 2, "13x18": 18 / 13, "4:3": 4 / 3, "1:1": 1 };
export const NO_GLARE = Object.freeze({ enabled: false, strength: 80, sensitivity: 50, softness: 40 });

export function baseName(fileName) {
  return fileName.replace(/\.[^./\\]*$/, "").replace(/[/\\]/g, "-") || "photo";
}

export function outputName(fileName, format) {
  return `${baseName(fileName)}-scan.${format === "png" ? "png" : "jpg"}`;
}

/** Give each name a number when it is taken. Unzip tools often ignore letter case. */
export function uniqueNames(names) {
  const taken = new Set();
  return names.map((name) => {
    const dot = name.lastIndexOf(".");
    let candidate = name;
    for (let n = 2; taken.has(candidate.toLowerCase()); n++) candidate = `${name.slice(0, dot)}-${n}${name.slice(dot)}`;
    taken.add(candidate.toLowerCase());
    return candidate;
  });
}

export function stepCandidate(index, step, count) {
  return Math.min(count - 1, Math.max(0, index + step));
}

/** The output width/height for a shape. A named shape follows the orientation of the automatic size. */
export function resolveAspect(shape, swap, autoSize) {
  const ratio = SHAPES[shape];
  if (!ratio) return "auto";
  const landscape = autoSize.width >= autoSize.height !== swap;
  return landscape ? ratio : 1 / ratio;
}

export function insetOutline(inset) {
  const low = inset;
  const high = 1 - inset;
  return {
    corners: [{ x: low, y: low }, { x: high, y: low }, { x: high, y: high }, { x: low, y: high }],
    edges: [[], [], [], []],
  };
}
