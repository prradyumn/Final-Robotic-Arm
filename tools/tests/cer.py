import asyncio, sys
import os, pathlib
import sys as _sys; _sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / 'tools')); from serve import game_url
DIST = game_url()  # the game served over local HTTP (JS modules do not run from file://)
GAME = str(pathlib.Path(__file__).resolve().parents[2])
CHROME = os.environ.get('CHROME_PATH')  # optional; Playwright's own Chromium is used when unset
from playwright.async_api import async_playwright
scr, part = sys.argv[1], sys.argv[2]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width':1280,'height':720})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type=='error' and errs.append(m.text))
        await pg.goto(f'{DIST}#{scr}'); await pg.wait_for_timeout(1200)
        await pg.locator('#title button.btn').first.click(); await pg.wait_for_timeout(9000)
        await pg.evaluate(f"() => {{ window.__c = window.__game.ceremony('{part}'); }}")
        for i, t in enumerate([450, 350, 300, 250, 400, 700]):
            await pg.wait_for_timeout(t)
            await pg.screenshot(path=f'/tmp/cer_{i}.jpg', type='jpeg', quality=70)
        await pg.wait_for_timeout(2500)
        print('errors', errs)
        await b.close()
asyncio.run(main())
