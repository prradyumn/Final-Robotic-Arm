import asyncio
import os, pathlib
import sys as _sys; _sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / 'tools')); from serve import game_url
DIST = game_url()  # the game served over local HTTP (JS modules do not run from file://)
GAME = str(pathlib.Path(__file__).resolve().parents[2])
CHROME = os.environ.get('CHROME_PATH')  # optional; Playwright's own Chromium is used when unset
from playwright.async_api import async_playwright
SET = '(e, v) => { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); }'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width':1280,'height':720})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(DIST + '#s8'); await pg.wait_for_timeout(1200)
        await pg.locator('#title button.btn').first.click()
        setb = pg.get_by_role('button', name='Set angle'); await setb.wait_for(timeout=150000)
        sl = pg.locator('input[type=range]')
        await pg.wait_for_timeout(1500)
        bb = await setb.bounding_box(); print('setbox', bb)
        print('on top:', await pg.evaluate('([x,y]) => { const t = document.elementFromPoint(x,y); return t && (t.tagName + "." + t.className + " #" + t.id + " < " + (t.parentElement && (t.parentElement.className || t.parentElement.id))); }', [bb['x']+bb['width']/2, bb['y']+bb['height']/2]))
        await pg.screenshot(path='/tmp/s8_pre.jpg', type='jpeg', quality=72)
        await sl.evaluate(SET, 1.0); bx = await setb.bounding_box(); await pg.mouse.click(bx['x']+bx['width']/2, bx['y']+bx['height']/2)   # base 0°, then dialogue until the grip test shows
        await pg.locator('svg[aria-label="Grip test with a mango"]').wait_for(state='visible', timeout=120000); await pg.wait_for_timeout(1500)
        for i, v in enumerate([1.3, 1.2, 1.25]):
            await sl.evaluate(SET, v); bx = await setb.bounding_box(); await pg.mouse.click(bx['x']+bx['width']/2, bx['y']+bx['height']/2)
            for k, t in enumerate([850, 250, 300]):
                await pg.wait_for_timeout(t)
                try: await pg.locator('svg[aria-label="Grip test with a mango"]').screenshot(path=f'/tmp/s8_{i}_{k}.png', timeout=4000)
                except Exception as e: print('no grip shot', i, k, str(e).split(chr(10))[0][:60], '| task:', await pg.evaluate("() => (document.querySelector('#tray')||{}).innerText || ''"))
            await pg.wait_for_timeout(2600)
        await pg.wait_for_timeout(4000)
        print('screen now:', await pg.evaluate("() => (JSON.parse(localStorage.getItem('vajrabahu-arm-v1')||'{}')).screen"))
        print('errors', errs)
        await b.close()
asyncio.run(main())
