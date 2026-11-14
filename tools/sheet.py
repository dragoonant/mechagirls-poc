"""Contact sheet: python -I tools/sheet.py out.png img1 img2 ... (labels are the file stems)."""
import sys
from PIL import Image, ImageDraw
out, files = sys.argv[1], sys.argv[2:]
cell = 512
cols = min(4, len(files)); rows = (len(files) + cols - 1) // cols
sheet = Image.new("RGB", (cols * cell, rows * (cell + 24)), (60, 64, 72))
d = ImageDraw.Draw(sheet)
for i, f in enumerate(files):
    im = Image.open(f).convert("RGB"); im.thumbnail((cell, cell))
    x, y = (i % cols) * cell, (i // cols) * (cell + 24)
    sheet.paste(im, (x + (cell - im.width) // 2, y + 24))
    d.text((x + 6, y + 5), f"{i + 1}: {f.split('/')[-1].split(chr(92))[-1]}", fill=(255, 255, 255))
sheet.save(out); print(out, sheet.size)
