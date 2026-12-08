# Squint test: how alike are the piece silhouettes?  squint.py <sheet.png> [cols rows]
# The sheet is a grid of dark shapes on white (columns = piece types, rows = variants). Each shape is cropped,
# placed bottom-centre on a common canvas at its true relative size, and compared pairwise (overlap / union).
# 1.0 = identical outline, lower = easier to tell apart. Only pairs of DIFFERENT types matter.
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('L'); cols = int(sys.argv[2]) if len(sys.argv) > 2 else 6; rows = int(sys.argv[3]) if len(sys.argv) > 3 else 3
W, H = im.size; cw, ch = W // cols, H // rows; N = 96
names = 'PNBRQK'
def shape(c, r):
    cell = im.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch)).point(lambda p: 255 if p < 128 else 0)
    box = cell.getbbox(); return cell.crop(box) if box else None
shapes = {(c, r): shape(c, r) for c in range(cols) for r in range(rows)}
scale = N / max(s.height for s in shapes.values() if s)
def canvas(s):
    s = s.resize((max(1, round(s.width * scale)), max(1, round(s.height * scale))))
    cv = Image.new('L', (N * 2, N)); cv.paste(s, (N - s.width // 2, N - s.height)); return set(i for i, p in enumerate(cv.tobytes()) if p)
px = {k: canvas(s) for k, s in shapes.items() if s}
def iou(a, b): return len(a & b) / len(a | b)
worst = []
for a in px:
    for b in px:
        if a < b and a[0] != b[0]: worst.append((iou(px[a], px[b]), f'{names[a[0]]}{a[1]}', f'{names[b[0]]}{b[1]}'))
worst.sort(reverse=True)
tp = {}
for v, a, b in worst: tp.setdefault(tuple(sorted((a[0], b[0]))), []).append(v)
print('mean overlap between different types: %.2f' % (sum(v for v, _, _ in worst) / len(worst)))
print('pairs above 0.60 (easily confused): %d of %d' % (sum(1 for v, _, _ in worst if v > 0.6), len(worst)))
print('most alike type pairs:', ', '.join('%s-%s %.2f' % (k[0], k[1], sum(v) / len(v)) for k, v in sorted(tp.items(), key=lambda kv: -sum(kv[1]) / len(kv[1]))[:6]))
print('worst single pairs:', ', '.join('%s~%s %.2f' % (a, b, v) for v, a, b in worst[:6]))
