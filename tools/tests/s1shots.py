# Film the S1 cold open into S2 and S3: a screenshot every ~1.8 s, clicking through lines and buttons.
import asyncio, os, pathlib, sys
import sys as _sys; _sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / 'tools')); from serve import game_url
DIST = game_url()  # the game served over local HTTP (JS modules do not run from file://)
TIER = sys.argv[1] if len(sys.argv) > 1 else 'high'
N = int(sys.argv[2]) if len(sys.argv) > 2 else 16
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME_PATH'), args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width':1280,'height':720})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(DIST + f'?tier={TIER}'); await pg.wait_for_timeout(1500)
        await pg.locator('#title button.btn', has_text='Start').first.click()
        for i in range(N):
            await pg.wait_for_timeout(1800)
            await pg.screenshot(path=f'/tmp/s1_{TIER}_{i:02d}.jpg', type='jpeg', quality=70)
            btn = pg.locator("button", has_text="I'll build it")
            if await btn.count() and await btn.first.is_visible():
                await btn.first.click()
        print('screen', await pg.evaluate("() => window.__game && window.__game.ev.data.screen"))
        print('errors', errs[:8])
        await b.close()
asyncio.run(main())
