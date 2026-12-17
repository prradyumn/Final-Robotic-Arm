import asyncio
import os, pathlib
import sys as _sys; _sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / 'tools')); from serve import game_url
DIST = game_url()  # the game served over local HTTP (JS modules do not run from file://)
GAME = str(pathlib.Path(__file__).resolve().parents[2])
CHROME = os.environ.get('CHROME_PATH')  # optional; Playwright's own Chromium is used when unset
from playwright.async_api import async_playwright
SET = '(e, v) => { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); }'
async def start(b, sid):
    pg = await b.new_page(viewport={'width':1280,'height':720}); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(f'{DIST}#{sid}'); await pg.wait_for_timeout(1200)
    await pg.locator('#title button.btn').first.click(); return pg, errs
async def click(pg, loc):
    bb = await loc.bounding_box(); await pg.mouse.click(bb['x']+bb['width']/2, bb['y']+bb['height']/2)
async def go(pg, name, shot=None):
    # the human-arm page that opens S6, S7 and S9: wait for its button, film it, go on
    btn = pg.get_by_role('button', name=name); await btn.wait_for(timeout=90000); await pg.wait_for_timeout(600)
    if shot: await pg.screenshot(path=shot, type='jpeg', quality=72)
    await click(pg, btn); await pg.wait_for_timeout(900)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        # S6: slide elbow to 8 → sweet spot
        pg, e6 = await start(b, 's6'); await go(pg, 'Now the robot', '/tmp/s6_human.jpg'); await pg.get_by_role('button', name='Test reach').wait_for(timeout=150000); await pg.wait_for_timeout(800)
        await pg.locator('input[type=range]').nth(0).evaluate(SET, 8); await pg.wait_for_timeout(700)
        await pg.screenshot(path='/tmp/s6_sweet.jpg', type='jpeg', quality=72); print('s6', e6); await pg.close()
        # S7: predict, then 24 cm → overload
        pg, e7 = await start(b, 's7')
        chips = pg.locator('.lens-chips .chip'); await chips.nth(1).wait_for(timeout=90000); await pg.wait_for_timeout(1500)
        for i in range(2):
            await click(pg, chips.nth(i)); await pg.wait_for_timeout(1600)
        await go(pg, 'Now the beam', '/tmp/s7_human.jpg'); lk = pg.get_by_role('button', name='Lock prediction'); await lk.wait_for(timeout=150000)
        await pg.screenshot(path='/tmp/s7_layout.jpg', type='jpeg', quality=72)
        await pg.fill('input.num', '19.2'); await click(pg, lk); await pg.wait_for_timeout(800)
        await click(pg, pg.get_by_role('button', name='Extend the arm and hang the load at 24 cm')); await click(pg, pg.get_by_role('button', name='Lift'))
        await pg.wait_for_timeout(1250); await pg.screenshot(path='/tmp/s7_over.jpg', type='jpeg', quality=72)
        await pg.wait_for_timeout(5000)
        await click(pg, pg.get_by_role('button', name='Hang the load 14 cm from the shoulder')); await click(pg, pg.get_by_role('button', name='Lift'))
        await pg.wait_for_timeout(1800); await pg.screenshot(path='/tmp/s7_lift.jpg', type='jpeg', quality=72)
        print('s7', e7); await pg.close()
        # S4: swing towards Anaya → record line
        pg, e4 = await start(b, 's4'); await pg.locator('input[type=range]').nth(0).wait_for(timeout=150000); await pg.wait_for_timeout(9000)
        sl = pg.locator('input[type=range]')
        for v in [20, 10, 0, -5, -10, -14, -17, -19]:
            await sl.nth(1).evaluate(SET, v); await pg.wait_for_timeout(120)
        await pg.wait_for_timeout(1200); await pg.screenshot(path='/tmp/s4_rec.jpg', type='jpeg', quality=72)
        print('s4', e4, await pg.locator('#say').inner_text()); await pg.close()
        # S9 (normal route): the signal chain in you comes first
        pg, e9 = await start(b, 's9'); await go(pg, 'Now the robot', '/tmp/s9_human.jpg'); await pg.wait_for_timeout(6000)
        await pg.screenshot(path='/tmp/s9_after.jpg', type='jpeg', quality=72); print('s9', e9, await pg.locator('#say').inner_text()); await pg.close()
        await b.close()
asyncio.run(main())
