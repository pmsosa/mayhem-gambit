# Shrink the generated GLBs for the web: re-encode embedded textures as 1024px JPEG. Also makes the card thumbnails.
# Run from the repo folder in any Python image with Pillow:  docker run --rm -v "$PWD:/w" <image> python /w/tools/optimize.py
import json, struct, io, glob, os
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def shrink(src, dst, size=1024, q=86):
    d = open(src, 'rb').read()
    assert d[:4] == b'glTF'
    jl = struct.unpack('<I', d[12:16])[0]; js = json.loads(d[20:20 + jl]); bo = 20 + jl
    bl = struct.unpack('<I', d[bo:bo + 4])[0]; binc = d[bo + 8:bo + 8 + bl]
    views = js['bufferViews']; chunks = [binc[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']] for v in views]
    for im in js.get('images', []):
        if 'bufferView' not in im: continue
        i = im['bufferView']; img = Image.open(io.BytesIO(chunks[i])).convert('RGB')
        if max(img.size) > size: img = img.resize((size, size), Image.LANCZOS)
        out = io.BytesIO(); img.save(out, 'JPEG', quality=q, optimize=True); chunks[i] = out.getvalue(); im['mimeType'] = 'image/jpeg'
    off = 0; nb = b''
    for v, c in zip(views, chunks):
        pad = (-len(nb)) % 4; nb += b'\0' * pad; v['byteOffset'] = len(nb); v['byteLength'] = len(c); nb += c
    nb += b'\0' * ((-len(nb)) % 4); js['buffers'][0]['byteLength'] = len(nb)
    j = json.dumps(js, separators=(',', ':')).encode(); j += b' ' * ((-len(j)) % 4)
    total = 12 + 8 + len(j) + 8 + len(nb)
    open(dst, 'wb').write(b'glTF' + struct.pack('<II', 2, total) + struct.pack('<I', len(j)) + b'JSON' + j + struct.pack('<I', len(nb)) + b'BIN\0' + nb)
    return len(d), total
from PIL import ImageChops
RAW, CON, MOD, THUMB = 'gen/raw2/??.multi.glb', 'gen/concept2', 'models', 'thumb'
os.makedirs(f'{ROOT}/web/assets/{MOD}', exist_ok=True); os.makedirs(f'{ROOT}/web/assets/img/{THUMB}', exist_ok=True)
for f in sorted(glob.glob(f'{ROOT}/{RAW}')):
    n = os.path.basename(f)[:2] + '.glb'; a, b = shrink(f, f'{ROOT}/web/assets/{MOD}/{n}'); print(n, a // 1024, '->', b // 1024, 'KB')
for f in sorted(glob.glob(f'{ROOT}/{CON}/??.png')):
    im = Image.open(f).convert('RGB'); bg = Image.new('RGB', im.size, 'white')
    box = ImageChops.difference(im, bg).convert('L').point(lambda p: 255 if p > 18 else 0).getbbox() or (0, 0, *im.size)
    w, h = box[2] - box[0], box[3] - box[1]; s = max(w, h) + 24; cx, cy = (box[0] + box[2]) // 2, (box[1] + box[3]) // 2
    big = Image.new('RGB', (im.width * 3, im.height * 3), 'white'); big.paste(im, im.size)  # room to crop past the edge
    im = big.crop((cx - s // 2 + im.width, cy - s // 2 + im.height, cx + s // 2 + im.width, cy + s // 2 + im.height)).resize((256, 256), Image.LANCZOS)
    im.save(f'{ROOT}/web/assets/img/{THUMB}/{os.path.basename(f)[:2]}.jpg', quality=84)
