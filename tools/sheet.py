# Ordered contact sheet: sheet2.py <dir> <out.jpg> <cell px> id id ...  (6 per row)
import sys
from PIL import Image
d, out, s = sys.argv[1], sys.argv[2], int(sys.argv[3]); ids = sys.argv[4:]; cols = 6
sh = Image.new("RGB", (cols * s, ((len(ids) + cols - 1) // cols) * s), "white")
for i, n in enumerate(ids): sh.paste(Image.open(f"{d}/{n}.png").convert("RGB").resize((s, s), Image.LANCZOS), ((i % cols) * s, (i // cols) * s))
sh.save(out, quality=86)
