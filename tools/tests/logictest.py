import asyncio
import os, pathlib
import sys as _sys; _sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / 'tools')); from serve import game_url
DIST = game_url()  # the game served over local HTTP (JS modules do not run from file://)
GAME = str(pathlib.Path(__file__).resolve().parents[2])
CHROME = os.environ.get('CHROME_PATH')  # optional; Playwright's own Chromium is used when unset
from playwright.async_api import async_playwright
async def start(b, sid):
    pg = await b.new_page(viewport={'width':1280,'height':720}); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(f'{DIST}#{sid}'); await pg.wait_for_timeout(1200)
    await pg.locator('#title button.btn').first.click(); return pg, errs
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg, e6 = await start(b, 's6'); g = pg.locator('.grab'); await g.wait_for(timeout=60000); await pg.wait_for_timeout(1500)
        bb = await g.bounding_box(); x0, y0 = bb['x']+bb['width']/2, bb['y']+bb['height']/2
        await pg.screenshot(path='/tmp/s6_drag0.jpg', type='jpeg', quality=75)
        await pg.mouse.move(x0, y0); await pg.mouse.down()
        for k in range(1, 13): await pg.mouse.move(x0 - k*14, y0 + k*11); await pg.wait_for_timeout(60)
        await pg.mouse.up(); await pg.wait_for_timeout(900)
        print('s6 elbow lever now:', await pg.locator('#tray .slider .v').first.inner_text(), '| handle:', await g.inner_text(), '| goal:', await pg.locator('#goal .gk').inner_text(), e6)
        await pg.screenshot(path='/tmp/s6_drag1.jpg', type='jpeg', quality=75); await pg.close()
        pg, e7 = await start(b, 's7'); lk = pg.get_by_role('button', name='Lock prediction'); await lk.wait_for(timeout=60000)
        await pg.fill('input.num', '19.2'); bx = await lk.bounding_box(); await pg.mouse.click(bx['x']+bx['width']/2, bx['y']+bx['height']/2); await pg.wait_for_timeout(1200)
        await pg.screenshot(path='/tmp/s7_spots.jpg', type='jpeg', quality=75)
        sp = pg.locator('.spot', has_text='14'); sb = await sp.bounding_box(); await pg.mouse.click(sb['x']+sb['width']/2, sb['y']+sb['height']/2); await pg.wait_for_timeout(900)
        lb = await pg.get_by_role('button', name='Lift').bounding_box(); await pg.mouse.click(lb['x']+lb['width']/2, lb['y']+lb['height']/2)
        await pg.wait_for_timeout(4000)
        print('s7 tray now:', (await pg.locator('#tray').inner_text())[:90].replace('\n',' '), e7)
        await pg.screenshot(path='/tmp/s7_after.jpg', type='jpeg', quality=75)
        await b.close()
asyncio.run(main())
