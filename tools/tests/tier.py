import asyncio, sys
import os, pathlib
import sys as _sys; _sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / 'tools')); from serve import game_url
DIST = game_url()  # the game served over local HTTP (JS modules do not run from file://)
GAME = str(pathlib.Path(__file__).resolve().parents[2])
CHROME = os.environ.get('CHROME_PATH')  # optional; Playwright's own Chromium is used when unset
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        for sid, wait in [('s3', 15000), ('s4', 14000), ('s9d', 15000)]:
            pg = await b.new_page(viewport={'width':1280,'height':720}); errs=[]
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(f'{DIST}?tier=high#{sid}'); await pg.wait_for_timeout(1500)
            await pg.locator('#title button.btn').first.click(); await pg.wait_for_timeout(wait)
            await pg.screenshot(path=f'/tmp/hi_{sid}.jpg', type='jpeg', quality=75)
            print(sid, errs); await pg.close()
        await b.close()
asyncio.run(main())
