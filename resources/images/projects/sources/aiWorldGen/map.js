// The real generated map (map.webp), read back as pixels.

const picture = new Image();
picture.src = "map.webp";
await picture.decode();
const source = document.createElement("canvas");
source.width = source.height = 768;
const reader = source.getContext("2d", { willReadFrequently: true });
reader.drawImage(picture, 0, 0);
const pixels = reader.getImageData(0, 0, 768, 768).data;

/** The color of one art pixel: the picture draws each one as 4 by 4 pixels. */
function at(x, y) {
  const k = ((y * 4 + 2) * 768 + x * 4 + 2) * 4;
  return [pixels[k], pixels[k + 1], pixels[k + 2]];
}

/**
 * Draw one 12 by 12 tile of the map. The two dark ground tiles become lighter,
 * because a portfolio card is too small to show their real color.
 */
export function drawTile(context, tileX, tileY, left, top, size) {
  context.fillStyle = "#0b0b0e";
  context.fillRect(left, top, size, size);
  const unit = size / 12;
  for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) {
    const color = at(tileX * 12 + x, tileY * 12 + y);
    const brightest = Math.max(...color);
    if (brightest < 24) continue;
    context.fillStyle = `rgb(${color.map((v) => (brightest < 60 ? v * 1.9 : v))})`;
    context.fillRect(left + x * unit, top + y * unit, unit, unit);
  }
}
