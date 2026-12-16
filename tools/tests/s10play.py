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
        await pg.goto(DIST + '#s10'); await pg.wait_for_timeout(1200)
        await pg.locator('#title button.btn').first.click()
        ch = pg.locator('.decide .choice'); await ch.first.wait_for(timeout=60000); await pg.wait_for_timeout(800)
        await pg.screenshot(path='/tmp/s10_a.jpg', type='jpeg', quality=72)
        bb = await ch.nth(1).bounding_box(); await pg.mouse.click(bb['x']+bb['width']/2, bb['y']+bb['height']/2)
        await pg.wait_for_timeout(2300)
        for k in range(3):
            await pg.wait_for_timeout(200); await pg.screenshot(path=f'/tmp/s10_b{k}.jpg', type='jpeg', quality=72)
        await pg.wait_for_timeout(1500)
        await pg.screenshot(path='/tmp/s10_c.jpg', type='jpeg', quality=72)
        print('errors', errs)
        await b.close()
asyncio.run(main())
