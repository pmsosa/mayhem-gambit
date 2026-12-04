# <runner> ... <playwright image> python /t/shot.py <url> <out.png> [wait_ms] [w] [h] [js-to-eval-before-shot]
import sys, json
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
wait = int(sys.argv[3]) if len(sys.argv) > 3 else 3000
w = int(sys.argv[4]) if len(sys.argv) > 4 else 1280
h = int(sys.argv[5]) if len(sys.argv) > 5 else 800
js = sys.argv[6] if len(sys.argv) > 6 else None
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    pg = b.new_page(viewport={"width": w, "height": h})
    pg.on("console", lambda m: print("console:", m.type, m.text[:300]) if m.type in ("error", "warning") else None)
    pg.on("pageerror", lambda e: print("pageerror:", str(e)[:500]))
    pg.goto(url); pg.wait_for_timeout(wait)
    if js: print("eval:", json.dumps(pg.evaluate(js))[:3000])
    pg.screenshot(path=out); b.close()
