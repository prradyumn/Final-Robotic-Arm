# Screenshot the first tutorial coach on S2, S3, S4, S6 and S7.
import asyncio, os, pathlib, sys
import sys as _sys; _sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / 'tools')); from serve import game_url
DIST = game_url()  # the game served over local HTTP (JS modules do not run from file://)
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME_PATH'), args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        for scr in (sys.argv[1:] or ['s2', 's3', 's4', 's6', 's7']):
            pg = await b.new_page(viewport={'width':1280,'height':720})
            errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(DIST + '#' + scr); await pg.wait_for_timeout(1200)
            await pg.locator('#title button.btn', has_text='Resume').first.click()
            ok = True
            for _ in range(40):
                if await pg.locator('.coach-tip').count(): break
                say = pg.locator('#say')
                if await say.is_visible():
                    try: await say.click(timeout=300)
                    except Exception: pass
                await pg.wait_for_timeout(1000)
            else: ok = False
            await pg.wait_for_timeout(900)
            await pg.screenshot(path=f'/tmp/coach_{scr}.jpg', type='jpeg', quality=75)
            print(scr, 'coach shown' if ok else 'NO COACH', errs[:3])
            await pg.close()
        await b.close()
asyncio.run(main())
