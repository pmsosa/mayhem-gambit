# <runner> ... <playwright image> python /t/steps.py <url> <outdir> <w> <h> '<json steps>'
# steps: [{"wait":ms}, {"js":"..."}, {"shot":"name"}, {"click":[x,y]}]
import sys, json, time
from playwright.sync_api import sync_playwright
url, out, w, h, steps = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), json.loads(sys.argv[5])
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    pg = b.new_page(viewport={"width": w, "height": h})
    pg.on("console", lambda m: print("console:", m.type, m.text[:400]) if m.type in ("error",) and "404" not in m.text else None)
    pg.on("pageerror", lambda e: print("pageerror:", str(e)[:600]))
    pg.goto(url); pg.wait_for_function("window.MG !== undefined", timeout=120000)
    for s in steps:
        if "wait" in s: pg.wait_for_timeout(s["wait"])
        if "js" in s:
            r = pg.evaluate(s["js"])
            if r is not None: print("eval:", json.dumps(r)[:1500])
        if "click" in s: pg.mouse.click(*s["click"])
        if "canvas" in s:
            import base64
            d = pg.evaluate("document.getElementById('stage').toDataURL('image/jpeg', 0.9)")
            open(f"{out}/{s['canvas']}.jpg", "wb").write(base64.b64decode(d.split(",")[1]))
        if "shot" in s: pg.screenshot(path=f"{out}/{s['shot']}.png")
    b.close()
