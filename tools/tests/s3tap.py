import asyncio
import os, pathlib
import sys as _sys; _sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / 'tools')); from serve import game_url
DIST = game_url()  # the game served over local HTTP (JS modules do not run from file://)
GAME = str(pathlib.Path(__file__).resolve().parents[2])
CHROME = os.environ.get('CHROME_PATH')  # optional; Playwright's own Chromium is used when unset
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width':1280,'height':720})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(DIST + '#s3'); await pg.wait_for_timeout(1200)
        await pg.locator('#title button.btn').first.click(); await pg.wait_for_timeout(14000)
        info = await pg.evaluate("""() => [...document.querySelectorAll('.hot')].map(h => { const r = h.getBoundingClientRect(); const cx = r.x + r.width/2, cy = r.y + r.height/2; const top = document.elementFromPoint(cx, cy); return { label: h.getAttribute('aria-label'), done: h.classList.contains('done'), x: Math.round(cx), y: Math.round(cy), top: top ? (top.id || top.className || top.tagName) + ' <' + top.tagName + '>' : null, isSelf: top === h }; })""")
        for i in info: print(i)
        await pg.screenshot(path='/tmp/s3tap.jpg', type='jpeg', quality=75)
        print(errs)
        await b.close()
asyncio.run(main())
