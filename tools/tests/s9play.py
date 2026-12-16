import asyncio
import os, pathlib
import sys as _sys; _sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / 'tools')); from serve import game_url
DIST = game_url()  # the game served over local HTTP (JS modules do not run from file://)
GAME = str(pathlib.Path(__file__).resolve().parents[2])
CHROME = os.environ.get('CHROME_PATH')  # optional; Playwright's own Chromium is used when unset
from playwright.async_api import async_playwright
async def hold(pg, key, ms):
    await pg.keyboard.down(key); await pg.wait_for_timeout(ms); await pg.keyboard.up(key)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width':1280,'height':720})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(DIST + '#s9d'); await pg.wait_for_timeout(1200)
        await pg.locator('#title button.btn').first.click(); await pg.wait_for_timeout(13000)
        await hold(pg, 'w', 1400); await hold(pg, 'ArrowUp', 1200); await hold(pg, 'd', 900)
        rb = await pg.get_by_role('button', name='Retry').bounding_box(); await pg.mouse.click(rb['x']+rb['width']/2, rb['y']+rb['height']/2)
        await pg.wait_for_timeout(600)
        await hold(pg, 'a', 1500)
        await pg.screenshot(path='/tmp/s9_ghost.jpg', type='jpeg', quality=72)
        hb = await pg.locator('#hud button', has_text='Hint').bounding_box()
        for i in range(3):
            await pg.mouse.click(hb['x']+hb['width']/2, hb['y']+hb['height']/2); await pg.wait_for_timeout(1500)
        for k in range(8):
            await pg.wait_for_timeout(700)
            await pg.screenshot(path=f'/tmp/s9_end{k}.jpg', type='jpeg', quality=72)
        await pg.wait_for_timeout(15000)
        print('screen now:', await pg.evaluate("() => (JSON.parse(localStorage.getItem('vajrabahu-arm-v1')||'{}')).screen"))
        print('events:', await pg.evaluate("() => (JSON.parse(localStorage.getItem('vajrabahu-arm-v1')||'{}')).events.slice(-8).map(e => e.type || e.name || JSON.stringify(e).slice(0,40))"))
        print('errors', errs)
        await b.close()
asyncio.run(main())
