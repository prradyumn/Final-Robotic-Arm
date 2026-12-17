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
        await pg.goto(DIST + '#s4'); await pg.wait_for_timeout(1200)
        await pg.locator('#title button.btn').first.click()
        await pg.locator('input[type=range]').first.wait_for(timeout=150000); await pg.wait_for_timeout(1500)
        await pg.screenshot(path='/tmp/s4_a.jpg', type='jpeg', quality=72)
        sl = pg.locator('input[type=range]')
        print('sliders', await sl.count())
        for i in range(5):
            for j in range(10):
                v1 = (-60 + j * 12) if i % 2 == 0 else (60 - j * 12)
                v2 = 0 + j * 8 if i % 2 == 0 else 80 - j * 8
                await sl.nth(0).evaluate('(e, v) => { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); }', v1)
                await sl.nth(1).evaluate('(e, v) => { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); }', v2)
                await pg.wait_for_timeout(80)
            await pg.wait_for_timeout(1100)
        await pg.screenshot(path='/tmp/s4_b.jpg', type='jpeg', quality=72)
        btn = pg.get_by_role('button', name="It can't reach her")
        print('button visible:', await btn.is_visible())
        await btn.click(); await pg.wait_for_timeout(8000)
        print('screen now:', await pg.evaluate("() => (JSON.parse(localStorage.getItem('vajrabahu-arm-v1')||'{}')).screen"))
        print('errors', errs)
        await b.close()
asyncio.run(main())
