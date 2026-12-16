import asyncio
import os, pathlib
import sys as _sys; _sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / 'tools')); from serve import game_url
DIST = game_url()  # the game served over local HTTP (JS modules do not run from file://)
GAME = str(pathlib.Path(__file__).resolve().parents[2])
CHROME = os.environ.get('CHROME_PATH')  # optional; Playwright's own Chromium is used when unset
from playwright.async_api import async_playwright
TOP = """(sel) => { const out = {}; document.querySelectorAll(sel).forEach((e,i) => { const r = e.getBoundingClientRect(); if (!r.width) return; const t = document.elementFromPoint(r.x + r.width/2, r.y + r.height/2); out[(e.getAttribute('aria-label')||e.id||e.className)+'#'+i] = t === e || e.contains(t); }); return out; }"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width':1280,'height':720})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(DIST + '#s3'); await pg.wait_for_timeout(1200)
        await pg.locator('#title button.btn').first.click(); await pg.wait_for_timeout(14000)
        for k in ['shoulder','elbow','gripper']:
            bb = await pg.locator(f'.hot[aria-label="{k} joint"]').bounding_box(); await pg.mouse.click(bb['x']+bb['width']/2, bb['y']+bb['height']/2); await pg.wait_for_timeout(4500)
        print('done rings:', await pg.locator('.hot.done').count())
        await pg.fill('input.num', '4'); await pg.get_by_role('button', name='Check').click()
        # The human-arm comparison: tap the four joints under the scan, then go on.
        chips = pg.locator('.lens-chips .chip')
        await chips.first.wait_for(timeout=30000)
        for i in range(4):
            await pg.locator('.lens-chips .chip:not(.done)').first.click(); await pg.wait_for_timeout(500)
            await pg.wait_for_function(f"document.querySelectorAll('.lens-chips .chip.done').length >= {i + 1}", timeout=30000)
            if i == 0: await pg.screenshot(path='/tmp/s3_twin.jpg', type='jpeg', quality=70)
        got = pg.get_by_role('button', name='Got it'); await got.wait_for(timeout=30000); await got.click()
        await pg.wait_for_timeout(9000)
        print('screen now:', await pg.evaluate("() => (JSON.parse(localStorage.getItem('vajrabahu-arm-v1')||'{}')).screen"))
        await pg.screenshot(path='/tmp/s4after.jpg', type='jpeg', quality=70)
        # canvas reachable in S4?
        print('canvas on top at centre:', await pg.evaluate("() => { const t = document.elementFromPoint(640, 420); return t && (t.tagName + ' ' + (t.parentElement && t.parentElement.id)); }"))
        print('errors', errs)
        await b.close()
asyncio.run(main())
