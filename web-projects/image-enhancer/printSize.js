// Print-size arithmetic: how big a picture prints, and how many pixels the
// downloaded file needs for a chosen paper at a chosen DPI.
//
// DPI (dots per inch) is pixels per printed inch. A print shop asks for 300 DPI,
// so an A4 page (21 x 29.7 cm) needs 2480 x 3508 pixels. No AI model returns
// that many pixels for every paper, so the page resizes the AI's answer to the
// exact count here, and `dpiMetadata.js` writes the DPI into the file.
//
// Pure: numbers in, numbers out.

export const CM_PER_INCH = 2.54;

/** The papers on offer, in centimetres, written portrait (width <= height). */
export const PAPER_SIZES = [
  { id: "10x15", label: "10 x 15 cm (4 x 6 in)", widthCm: 10.16, heightCm: 15.24 },
  { id: "13x18", label: "13 x 18 cm (5 x 7 in)", widthCm: 12.7, heightCm: 17.78 },
  { id: "a5", label: "A5 (14.8 x 21 cm)", widthCm: 14.8, heightCm: 21 },
  { id: "8x10", label: "8 x 10 in (20.3 x 25.4 cm)", widthCm: 20.32, heightCm: 25.4 },
  { id: "a4", label: "A4 (21 x 29.7 cm)", widthCm: 21, heightCm: 29.7 },
  { id: "letter", label: "US Letter (8.5 x 11 in)", widthCm: 21.59, heightCm: 27.94 },
  { id: "a3", label: "A3 (29.7 x 42 cm)", widthCm: 29.7, heightCm: 42 },
  { id: "30x40", label: "30 x 40 cm", widthCm: 30, heightCm: 40 },
  { id: "50x70", label: "50 x 70 cm (poster)", widthCm: 50, heightCm: 70 },
];

/** The printed size of a picture at a DPI, in inches and centimetres. */
export function printDimensions(widthPx, heightPx, dpi) {
  if (!(dpi > 0)) return { widthIn: 0, heightIn: 0, widthCm: 0, heightCm: 0 };
  const widthIn = widthPx / dpi;
  const heightIn = heightPx / dpi;
  return { widthIn, heightIn, widthCm: widthIn * CM_PER_INCH, heightCm: heightIn * CM_PER_INCH };
}

const pixelsFor = (cm, dpi) => Math.round((cm / CM_PER_INCH) * dpi);

/**
 * The pixel size of the file to download.
 *
 * - `original`: the AI's pixels, unchanged; only the DPI is recorded.
 * - `fit`: the whole picture, as large as fits on the paper.
 * - `fill`: exactly the paper's pixels; the source is cropped from its centre.
 *
 * The paper turns to match the picture: a landscape photo prints landscape.
 * @returns {{width:number, height:number, crop:null|{x:number,y:number,width:number,height:number}, scale:number, dpi:number}}
 */
export function exportPlan({ sourceWidth, sourceHeight, mode, paper, dpi }) {
  const original = { width: sourceWidth, height: sourceHeight, crop: null, scale: 1, dpi };
  if (mode === "original" || !paper || !(paper.widthCm > 0) || !(paper.heightCm > 0) || !(dpi > 0)) return original;

  const shortCm = Math.min(paper.widthCm, paper.heightCm);
  const longCm = Math.max(paper.widthCm, paper.heightCm);
  const landscape = sourceWidth > sourceHeight;
  const square = sourceWidth === sourceHeight;
  // A square picture keeps the paper as written; otherwise the long side follows the picture.
  const pageWidth = pixelsFor(square ? paper.widthCm : landscape ? longCm : shortCm, dpi);
  const pageHeight = pixelsFor(square ? paper.heightCm : landscape ? shortCm : longCm, dpi);

  if (mode === "fill") {
    const pageRatio = pageWidth / pageHeight;
    const sourceRatio = sourceWidth / sourceHeight;
    let cropWidth = sourceWidth;
    let cropHeight = sourceHeight;
    if (sourceRatio > pageRatio) cropWidth = Math.round(sourceHeight * pageRatio);
    else cropHeight = Math.round(sourceWidth / pageRatio);
    const crop = {
      x: Math.round((sourceWidth - cropWidth) / 2),
      y: Math.round((sourceHeight - cropHeight) / 2),
      width: cropWidth,
      height: cropHeight,
    };
    return { width: pageWidth, height: pageHeight, crop, scale: pageWidth / cropWidth, dpi };
  }

  const scale = Math.min(pageWidth / sourceWidth, pageHeight / sourceHeight);
  return {
    width: Math.round(sourceWidth * scale),
    height: Math.round(sourceHeight * scale),
    crop: null,
    scale,
    dpi,
  };
}

/**
 * Whether stretching the AI's pixels by `scale` will show in print.
 * Up to 1.5x a resize stays crisp to the eye at arm's length; past it, soft.
 */
export function stretchVerdict(scale) {
  if (scale <= 1) return "good";
  if (scale <= 1.5) return "ok";
  return "soft";
}
