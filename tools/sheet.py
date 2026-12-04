import sys, glob
from PIL import Image
files = sorted(glob.glob(sys.argv[1])); n = len(files); cols = 6; s = 300
sheet = Image.new("RGB", (cols * s, ((n + cols - 1) // cols) * s), "white")
for i, f in enumerate(files): sheet.paste(Image.open(f).convert("RGB").resize((s, s)), ((i % cols) * s, (i // cols) * s))
sheet.save(sys.argv[2], quality=85)
