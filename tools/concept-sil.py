# Turn concept art into a silhouette grid at true relative size, for squint.py.  concept-sil.py <dir> <out.png> hP hN hB hR hQ hK
import sys
from PIL import Image, ImageChops
d, out = sys.argv[1], sys.argv[2]; hs = [float(x) for x in sys.argv[3:9]]; CW, CH, PX = 250, 250, 170  # PX = pixels per board tile
sheet = Image.new('L', (CW * 6, CH * 3), 255)
for c, t in enumerate('pnbrqk'):
    for v in range(3):
        im = Image.open(f'{d}/{t}{v}.png').convert('RGB')
        m = ImageChops.difference(im, Image.new('RGB', im.size, 'white')).convert('L').point(lambda p: 255 if p > 22 else 0)
        m = m.crop(m.getbbox()); k = min(hs[c] * PX / m.height, 0.98 * PX / m.width)
        m = m.resize((max(1, round(m.width * k)), max(1, round(m.height * k))))
        sheet.paste(0, (c * CW + (CW - m.width) // 2, v * CH + CH - 12 - m.height), m)
sheet.save(out)
