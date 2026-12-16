"""Open the built game in headless Chrome (software WebGL), jump to screens, take screenshots, report errors."""
import sys, asyncio, os, pathlib
import sys as _sys; _sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / 'tools')); from serve import game_url
DIST = game_url()  # the game served over local HTTP (JS modules do not run from file://)
CHROME = os.environ.get('CHROME_PATH')  # optional; Playwright's own Chromium is used when unset
from playwright.async_api import async_playwright

SHOTS = sys.argv[1:] or ['title', 's1', 's3', 's4']
URL = DIST

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'])
        for spec in SHOTS:
            sid, _, wait = spec.partition('@')
            wait = float(wait or 6)
            pg = await b.new_page(viewport={'width': 1280, 'height': 720})
            errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
            await pg.goto(URL + ('' if sid == 'title' else '#' + sid))
            await pg.wait_for_timeout(1200)
            if sid != 'title':
                btn = pg.locator('#title button.btn').first
                await btn.click()
            await pg.wait_for_timeout(int(wait * 1000))
            await pg.screenshot(path=f'/tmp/shot_{sid}_{int(wait)}.jpg', type='jpeg', quality=70)
            print(sid, 'errors:', errs[:5])
            await pg.close()
        await b.close()

asyncio.run(main())
