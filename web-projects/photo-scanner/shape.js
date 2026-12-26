// The final shape of a scan: which formats exist, and how a picture that does not match one is cut or stretched.

/** ratio is long side / short side. `portrait` formats start upright, whatever the picture is. */
export const FORMATS = [
  { id: "original", group: "", name: "Original", label: "Original (shape of your border)", ratio: null },
  { id: "10x15", group: "Photo prints", name: "10 × 15 cm", label: "10 × 15, 20 × 30 cm (3:2)", ratio: 3 / 2 },
  { id: "13x18", group: "Photo prints", name: "13 × 18 cm", label: "13 × 18 cm", ratio: 18 / 13 },
  { id: "15x20", group: "Photo prints", name: "15 × 20 cm", label: "15 × 20 cm (4:3)", ratio: 4 / 3 },
  { id: "20x25", group: "Photo prints", name: "20 × 25 cm", label: "20 × 25 cm (5:4)", ratio: 5 / 4 },
  { id: "id-es", group: "ID photos", name: "26 × 32 mm", label: "Spanish ID card, 26 × 32 mm", ratio: 32 / 26, portrait: true },
  { id: "id-eu", group: "ID photos", name: "35 × 45 mm", label: "Passport and visa, 35 × 45 mm", ratio: 45 / 35, portrait: true },
  { id: "id-us", group: "ID photos", name: "2 × 2 in", label: "US passport, 2 × 2 in", ratio: 1 },
  { id: "a4", group: "Paper and cards", name: "A4", label: "A3, A4, A5", ratio: 297 / 210 },
  { id: "letter", group: "Paper and cards", name: "US Letter", label: "US Letter", ratio: 11 / 8.5 },
  { id: "card", group: "Paper and cards", name: "A bank or ID card", label: "Bank or ID card, 86 × 54 mm", ratio: 85.6 / 53.98 },
  { id: "16:9", group: "Screens and social", name: "16:9", label: "16:9 (TV, video, stories)", ratio: 16 / 9 },
  { id: "16:10", group: "Screens and social", name: "16:10", label: "16:10 (laptop)", ratio: 16 / 10 },
  { id: "21:9", group: "Screens and social", name: "21:9", label: "21:9 (ultrawide)", ratio: 21 / 9 },
  { id: "4:5", group: "Screens and social", name: "4:5", label: "4:5 (social post)", ratio: 5 / 4, portrait: true },
  { id: "1:1", group: "Screens and social", name: "A square", label: "1:1 (square)", ratio: 1 },
];

export const DEFAULT_SHAPE = Object.freeze({ shape: "original", swap: false, fit: "auto", position: 50 });

/** Up to this difference a stretch is hard to see, and it keeps the whole picture. */
const INVISIBLE_STRETCH = 0.06;

/**
 * Works in the final picture, after the rotation.
 * @param {{shape: string, swap: boolean, fit: "auto"|"crop"|"stretch", position: number}} choice
 * @param {{width: number, height: number}} natural size of the flattened border before the rotation
 * @returns aspect for the engine (before the rotation), crop as shares of the final picture, and a message
 */
export function planShape(choice, natural, rotation) {
  const format = FORMATS.find((entry) => entry.id === choice.shape) ?? FORMATS[0];
  const turned = rotation % 180 !== 0;
  const from = turned ? natural.height / natural.width : natural.width / natural.height;
  if (!format.ratio) {
    return { mode: "original", aspect: "auto", crop: null, landscape: from >= 1, square: false, message: "The result keeps the shape inside your border." };
  }
  const square = format.ratio === 1;
  const landscape = (format.portrait ? false : from >= 1) !== choice.swap;
  const to = landscape ? format.ratio : 1 / format.ratio;
  const difference = Math.max(from / to, to / from) - 1;
  const base = { aspect: "auto", crop: null, landscape, square };
  if (difference < 0.005) return { ...base, mode: "same", message: `Your border already has the shape of ${format.name}.` };

  const mode = choice.fit === "auto" ? (difference <= INVISIBLE_STRETCH ? "stretch" : "crop") : choice.fit;
  if (mode === "stretch") {
    const more = Math.max(1, Math.round(difference * 100));
    return {
      ...base,
      mode,
      aspect: turned ? 1 / to : to,
      message: `${format.name} does not match your border. The whole picture stays, but it is stretched ${more}% ${to > from ? "wider" : "taller"}. Your border does not change.`,
    };
  }
  const wide = from > to; // too wide: cut the sides
  const keep = wide ? to / from : from / to;
  const start = ((1 - keep) * choice.position) / 100;
  const crop = wide ? { x: start, y: 0, width: keep, height: 1 } : { x: 0, y: start, width: 1, height: keep };
  const lost = Math.max(1, Math.round((1 - keep) * 100));
  return {
    ...base,
    mode,
    crop,
    axis: wide ? "x" : "y",
    message: `${format.name} does not match your border, so ${lost}% is cut from ${wide ? "the sides" : "the top and bottom"}. Your border does not change.`,
  };
}

/** The largest box with the shape of the picture that fits inside the room. */
export function fitBox(width, height, room) {
  const scale = Math.min(room.width / width, room.height / height);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
