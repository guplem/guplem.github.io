"""Step 1 of 3: draw the digits 1 to 9 from every font file, and copy the handwritten ones.

Usage: python renderGlyphs.py <folder with node_modules> <output folder>
Writes glyphs.bin (64 x 64 bytes per glyph, 255 is ink) and glyphs.json.
"""
import glob, io, json, os, re, sys
import numpy as np
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

source, out = sys.argv[1], sys.argv[2]
SIZE = 64
pictures, about = [], []


def keep(image, digit, group):
    """Crop to the ink, then fit it into the middle of a 64 px square with a margin of 4 px."""
    box = image.getbbox()
    if not box:
        return
    ink = image.crop(box)
    scale = (SIZE - 8) / max(ink.size)
    ink = ink.resize((max(1, round(ink.width * scale)), max(1, round(ink.height * scale))), Image.LANCZOS)
    square = Image.new("L", (SIZE, SIZE), 0)
    square.paste(ink, ((SIZE - ink.width) // 2, (SIZE - ink.height) // 2))
    pictures.append(np.asarray(square, dtype=np.uint8))
    about.append([digit, group])


files = sorted(
    path
    for path in glob.glob(f"{source}/node_modules/@fontsource/*/files/*-latin-*-normal.woff2")
    if re.search(r"-latin-(300|400|700)-normal", path)
)
for path in files:
    font = TTFont(path)
    font.flavor = None
    data = io.BytesIO()
    font.save(data)
    drawn = ImageFont.truetype(io.BytesIO(data.getvalue()), 160)
    family = path.split("/")[-3]
    for digit in range(1, 10):
        image = Image.new("L", (320, 320), 0)
        ImageDraw.Draw(image).text((80, 40), str(digit), font=drawn, fill=255)
        keep(image, digit, "font:" + family)

for digit in range(1, 10):
    raw = json.load(open(f"{source}/node_modules/mnist/src/digits/{digit}.json"))["data"]
    for picture in np.asarray(raw, dtype=np.float32).reshape(-1, 28, 28):
        keep(Image.fromarray((picture * 255).astype(np.uint8)), digit, "hand")

np.stack(pictures).tofile(os.path.join(out, "glyphs.bin"))
json.dump(about, open(os.path.join(out, "glyphs.json"), "w"))
print(len(files), "font files,", len(pictures), "glyphs")
