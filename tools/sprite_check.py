"""Screenshots for the sprite moments: the Mk4 level-up panel (driven directly) and the S13 end screen."""
import asyncio
import os, pathlib
import sys as _sys; _sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / 'tools')); from serve import game_url
DIST = game_url()  # the game served over local HTTP (JS modules do not run from file://)
GAME = str(pathlib.Path(__file__).resolve().parents[1])
CHROME = os.environ.get('CHROME_PATH')  # optional; Playwright's own Chromium is used when unset
from playwright.async_api import async_playwright
URL = DIST + ''
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=ARGS)
        pg = await b.new_page(viewport={'width': 1280, 'height': 720})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL + '#s13'); await pg.wait_for_timeout(1200)
        await pg.locator('#title button.btn').first.click(); await pg.wait_for_timeout(2500)
        await pg.evaluate("""() => { const g = window.__game; g.ui.panels([{ layers: [{ img: g.A.lab, depth: .2 }, { sprite: g.A.sheet_vajra_flex, aspect: .571, height: 560, depth: .9, anim: 'rise', style: 'left:calc(50% - 160px);bottom:12%' }], who: 'Vajrabahu', line: 'It listens now. To you, and to me.', cam: { from: 1.08, to: 1.0 }, ms: 6000 }], { skipFrom: 9 }); }""")
        for t in (1.0, 1.6, 2.2):
            await pg.wait_for_timeout(600)
            await pg.screenshot(path=f'/tmp/sp_panel_{t}.jpg', type='jpeg', quality=70)
        await pg.close()
        pg = await b.new_page(viewport={'width': 1280, 'height': 720})
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL + '#s13'); await pg.wait_for_timeout(1200)
        await pg.locator('#title button.btn').first.click()
        done = pg.get_by_role('button', name='Done', exact=True)
        await done.wait_for(timeout=60000)
        await pg.wait_for_timeout(9000)
        await done.evaluate('b => b.click()')
        await pg.wait_for_timeout(1800)
        await pg.screenshot(path='/tmp/sp_end_a.jpg', type='jpeg', quality=70)
        await pg.wait_for_timeout(500)
        await pg.screenshot(path='/tmp/sp_end_b.jpg', type='jpeg', quality=70)
        print('errors', errs, 'A keys', await pg.evaluate("() => !!(window.__game && window.__game.A)"))
        await b.close()
asyncio.run(main())
