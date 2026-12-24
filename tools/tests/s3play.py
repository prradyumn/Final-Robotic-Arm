import asyncio
import os, pathlib
import sys as _sys; _sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / 'tools')); from serve import game_url
DIST = game_url()  # the game served over local HTTP (JS modules do not run from file://)
GAME = str(pathlib.Path(__file__).resolve().parents[2])
CHROME = os.environ.get('CHROME_PATH')  # optional; Playwright's own Chromium is used when unset
OUT = os.environ.get('SHOTS', '/tmp')
from playwright.async_api import async_playwright
TOP = """(sel) => { const out = {}; document.querySelectorAll(sel).forEach((e,i) => { const r = e.getBoundingClientRect(); if (!r.width) return; const t = document.elementFromPoint(r.x + r.width/2, r.y + r.height/2); out[(e.getAttribute('aria-label')||e.id||e.className)+'#'+i] = t === e || e.contains(t); }); return out; }"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width':1280,'height':720})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(DIST + '#s3'); await pg.wait_for_timeout(1200)
        await pg.locator('#title button.btn').first.click()
        # Page 1: your own arm. One lit joint at a time under the scan.
        await pg.locator('.twin-ctl .chip.next').first.wait_for(timeout=150000)
        await pg.wait_for_timeout(2500); await pg.screenshot(path=f'{OUT}/s3_a_human.jpg', type='jpeg', quality=70)
        for i in range(4):
            await pg.locator('.twin-ctl .chip.next').first.click(); await pg.wait_for_timeout(400)
            await pg.wait_for_function(f"document.querySelectorAll('.twin-ctl .chip.done').length >= {i + 1}", timeout=150000)
            if i == 0: await pg.screenshot(path=f'{OUT}/s3_b_dof.jpg', type='jpeg', quality=70)
            if i == 3: await pg.screenshot(path=f'{OUT}/s3_c_shoulder.jpg', type='jpeg', quality=70)
        nxt = pg.get_by_role('button', name='Now the robot'); await nxt.wait_for(timeout=150000); await pg.wait_for_timeout(600); await nxt.click()
        # Page 2: the robot copies it. The total box only appears after every joint has moved.
        await pg.locator('.hot[aria-label="shoulder joint"]').wait_for(timeout=150000)
        await pg.wait_for_function("(document.querySelector('#goal .gt')||{}).textContent === 'Count the joints'", timeout=150000)
        await pg.wait_for_timeout(1500); await pg.screenshot(path=f'{OUT}/s3_d_robot.jpg', type='jpeg', quality=70)
        print('total box before taps:', await pg.locator('input.num').count(), '· done rings before taps (want 0):', await pg.locator('.hot.done').count())
        for n, k in enumerate(['base','shoulder','elbow','gripper']):
            for _ in range(6):   # a tap while the last joint is still moving is ignored, so retry
                bb = await pg.locator(f'.hot[aria-label="{k} joint"]').bounding_box(); await pg.mouse.click(bb['x']+bb['width']/2, bb['y']+bb['height']/2)
                try: await pg.wait_for_function(f"document.querySelectorAll('.hot.done').length >= {n + 1}", timeout=6000); break
                except Exception: pass
            await pg.wait_for_timeout(2500)
        print('done rings:', await pg.locator('.hot.done').count(), 'total box:', await pg.locator('input.num').count())
        await pg.wait_for_timeout(800); await pg.screenshot(path=f'{OUT}/s3_e_total.jpg', type='jpeg', quality=70)
        await pg.fill('input.num', '4'); await pg.get_by_role('button', name='Check').click()
        # The compare: model arm and your arm side by side, one lit joint at a time moves both (Draft 13).
        await pg.locator('.twin-ctl .chip.next').first.wait_for(timeout=150000); await pg.wait_for_timeout(3500)
        await pg.screenshot(path=f'{OUT}/s3_f_compare.jpg', type='jpeg', quality=70)
        for i in range(3):
            await pg.locator('.twin-ctl .chip.next').first.click(); await pg.wait_for_timeout(400)
            await pg.wait_for_function(f"document.querySelectorAll('.twin-ctl .chip.done').length >= {i + 1}", timeout=150000)
            if i == 0: await pg.screenshot(path=f'{OUT}/s3_g_shoulders.jpg', type='jpeg', quality=70)
        got = pg.locator('.twin-ctl button', has_text='Next'); await got.wait_for(timeout=150000)
        await pg.wait_for_timeout(1500); await pg.screenshot(path=f'{OUT}/s3_h_total.jpg', type='jpeg', quality=70)
        await got.click()
        await pg.wait_for_timeout(9000)
        print('screen now:', await pg.evaluate("() => (JSON.parse(localStorage.getItem('vajrabahu-arm-v1')||'{}')).screen"))
        await pg.screenshot(path=f'{OUT}/s4after.jpg', type='jpeg', quality=70)
        # canvas reachable in S4?
        print('canvas on top at centre:', await pg.evaluate("() => { const t = document.elementFromPoint(640, 420); return t && (t.tagName + ' ' + (t.parentElement && t.parentElement.id)); }"))
        print('errors', errs)
        await b.close()
asyncio.run(main())
