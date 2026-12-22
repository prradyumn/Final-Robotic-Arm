"""Draft 12 play-through: S5 → S9 as reworked after the 26-item review.
Usage: python3 tools/tests/d12play.py [s5 s6 s7 s8 s9 ...]   (screenshots in /tmp/d12_*.jpg)
Each screen starts fresh from its hash. Waits are long because voiced lines run in real time."""
import asyncio, os, pathlib, sys
import sys as _sys; _sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / 'tools')); from serve import game_url
DIST = game_url()
CHROME = os.environ.get('CHROME_PATH')
OUT = os.environ.get('SHOTS', '/tmp')
from playwright.async_api import async_playwright
SET = '(e, v) => { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); }'
T = 180000
CUR = [None]

async def start(b, sid):
    pg = await b.new_page(viewport={'width': 1280, 'height': 720}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
    await pg.goto(f'{DIST}#{sid}'); await pg.wait_for_timeout(1200)
    await pg.locator('#title button.btn').first.click(); CUR[0] = pg; return pg, errs
async def click(pg, loc, t=T):
    await loc.wait_for(timeout=t); await pg.wait_for_timeout(300)
    bb = await loc.bounding_box(); await pg.mouse.click(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2)
async def shot(pg, name):
    await pg.screenshot(path=f'{OUT}/d12_{name}.jpg', type='jpeg', quality=72)
async def btn(pg, name):
    return pg.get_by_role('button', name=name, exact=False)
async def say(pg):
    return (await pg.locator('#say').inner_text()).replace('\n', ' ')[:110]

async def s5(b):
    pg, e = await start(b, 's5')
    await click(pg, pg.locator('.reply-panel .reply', has_text='The arm failed, not you.'))
    weak = pg.get_by_role('button', name='Its motor is too weak to lift the beam')
    await click(pg, weak); await click(pg, pg.get_by_role('button', name='Check', exact=True))
    await pg.wait_for_timeout(2500); await shot(pg, 's5_weak')
    await click(pg, pg.get_by_role('button', name='It moves too slowly to get there in time'))
    await click(pg, pg.get_by_role('button', name='Check', exact=True)); await pg.wait_for_timeout(1200); await shot(pg, 's5_slow')
    await click(pg, pg.get_by_role('button', name='Its tip is always 20 cm from the shoulder'))
    await click(pg, pg.get_by_role('button', name='Check', exact=True)); await pg.wait_for_timeout(1500); await shot(pg, 's5_why')
    await click(pg, pg.get_by_role('button', name='A longer beam')); await pg.wait_for_timeout(1500); await shot(pg, 's5_long')
    await click(pg, pg.get_by_role('button', name='A bend in the middle')); await pg.wait_for_timeout(2500); await shot(pg, 's5_bend')
    print('s5', e); await pg.close()

async def s6(b):
    pg, e = await start(b, 's6')
    # Draft 13: Mk1 and your arm side by side; one button bends both
    await click(pg, pg.locator('.twin-ctl button', has_text='Bend both')); await pg.wait_for_timeout(3000); await shot(pg, 's6_twin')
    await click(pg, pg.locator('.twin-ctl button', has_text='Give it an elbow')); await pg.wait_for_timeout(9000); await shot(pg, 's6_wheeze')
    await pg.wait_for_timeout(9000); await shot(pg, 's6_zone')
    await pg.get_by_role('button', name='Test reach').wait_for(timeout=T); await pg.wait_for_timeout(800); await shot(pg, 's6_task')
    print('s6', e, await say(pg)); await pg.close()

async def s7(b):
    pg, e = await start(b, 's7')
    await click(pg, pg.locator('.twin-door button', has_text='Now the arms')); await pg.wait_for_timeout(600)
    await click(pg, pg.locator('.twin-ctl .chip', has_text='Tucked in')); await pg.wait_for_timeout(2500); await shot(pg, 's7_twin')
    await click(pg, pg.locator('.twin-ctl button', has_text='Now the beam'))
    await click(pg, pg.get_by_role('button', name='Hold it closer')); await pg.wait_for_timeout(600)
    await click(pg, pg.get_by_role('button', name='⬇ Down')); await click(pg, pg.get_by_role('button', name='Yes, it lifts'))
    await pg.wait_for_timeout(3000); await shot(pg, 's7_16')
    spot = pg.get_by_role('button', name='Hang the load 24 cm out, on a longer arm'); await spot.wait_for(timeout=T); await shot(pg, 's7_spots')
    await click(pg, spot); await pg.wait_for_timeout(1800); await shot(pg, 's7_24')
    await click(pg, pg.get_by_role('button', name='Hang the load 14 cm from the shoulder')); await pg.wait_for_timeout(2200); await shot(pg, 's7_14')
    await click(pg, pg.get_by_role('button', name='The load was closer to the shoulder')); await pg.wait_for_timeout(2500); await shot(pg, 's7_end')
    print('s7', e, await say(pg)); await pg.close()

async def s8(b):
    pg, e = await start(b, 's8')
    sl = pg.locator('input[type=range]').first; await sl.wait_for(timeout=T); await pg.wait_for_timeout(1500); await shot(pg, 's8_face')
    await sl.evaluate(SET, 60); await pg.wait_for_timeout(1200)
    await sl.evaluate(SET, 0); await pg.wait_for_timeout(2500); await shot(pg, 's8_faced')
    close = pg.get_by_role('button', name='Close the hand'); await close.wait_for(timeout=T)
    sl = pg.locator('input[type=range]').first
    for n, (v, tag) in enumerate([(15, 'loose'), (90, 'tight'), (45, 'safe')]):   # each result lands in the too loose | holds | too tight strip
        await sl.evaluate(SET, v); await pg.wait_for_timeout(400); await click(pg, close)
        await pg.wait_for_function(f"document.querySelectorAll('.grip-cell.got').length >= {n + 1}", timeout=T)   # the hand has closed and the result is in
        await pg.wait_for_timeout(1200); await shot(pg, f's8_{tag}')
    await pg.wait_for_timeout(4000); print('s8', e, await say(pg)); await pg.close()

async def s9(b):
    pg, e = await start(b, 's9')
    await click(pg, pg.locator('.twin-ctl button', has_text='Send a signal'))
    await click(pg, pg.locator('.twin-ctl button', has_text='robot’s parts'))
    await pg.locator('.part-card').first.wait_for(timeout=T); await pg.wait_for_timeout(4000); await shot(pg, 's9_parts')
    for t in ['Joystick', 'Nano', 'Servo']:
        await click(pg, pg.locator('.choice:not(.pic)', has_text=t))
    await pg.wait_for_timeout(400); await shot(pg, 's9_order')
    await click(pg, pg.get_by_role('button', name='Send a signal'))
    await click(pg, pg.locator('.choice.pic', has_text='Joystick')); await pg.wait_for_timeout(600); await shot(pg, 's9_check_wrong')
    await click(pg, pg.locator('.choice.pic', has_text='Nano'))
    await pg.locator('#wtxt').wait_for(timeout=T); await pg.wait_for_timeout(3000); await shot(pg, 's9_board')
    await pg.wait_for_function("() => /shoulder/.test(document.querySelector('#wtxt')?.textContent || '')", timeout=T)
    await pg.wait_for_timeout(2500)
    async def tap(cx, cy):
        await pg.evaluate("([x, y]) => { const c = [...document.querySelectorAll('svg circle')].find((c) => c.getAttribute('cx') == x && c.getAttribute('cy') == y && c.getAttribute('r') !== '6'); c.dispatchEvent(new MouseEvent('click', { bubbles: true })); }", [cx, cy])
        await pg.wait_for_timeout(250)
    await tap(132, 122); await tap(488, 122); await pg.wait_for_timeout(500); await shot(pg, 's9_wire_wrong')
    await tap(132, 122); await tap(312, 122); await tap(488, 122); await tap(664, 122)
    await pg.wait_for_function("() => /own/.test(document.querySelector('#wtxt')?.textContent || '')", timeout=T); await pg.wait_for_timeout(2500)
    for y in (172, 222):
        await tap(132, y); await tap(312, y); await tap(488, y); await tap(664, y); await pg.wait_for_timeout(2500)
    await shot(pg, 's9_wired')
    await click(pg, pg.locator('.choice.pic', has_text='A wire, from a D pin'))
    await pg.locator('.map-arrow').first.wait_for(timeout=T); await pg.wait_for_timeout(1500); await shot(pg, 's9_map')
    # drag the first arrow, tap-tap the rest
    a = await pg.locator('.map-arrow[data-ax="L-X"]').bounding_box(); t = await pg.locator('.jt[data-j="base"]').bounding_box()
    await pg.mouse.move(a['x'] + 20, a['y'] + 15); await pg.mouse.down(); await pg.mouse.move(t['x'] + 20, t['y'] + 15, steps=12); await pg.mouse.up()
    for ax, j in [('L-Y', 'shoulder'), ('R-X', 'elbow'), ('R-Y', 'gripper')]:
        await click(pg, pg.locator(f'.map-arrow[data-ax="{ax}"]')); await click(pg, pg.locator(f'.jt[data-j="{j}"]'))
    await pg.wait_for_timeout(800); await shot(pg, 's9_mapped')
    await pg.locator('#practice').wait_for(timeout=T); await pg.wait_for_timeout(1500)   # let the map card fade out
    await click(pg, pg.locator('#practice')); await pg.locator('#practice').wait_for(state='detached', timeout=8000); await pg.wait_for_timeout(2500); await shot(pg, 's9_run')
    await pg.keyboard.down('d'); await pg.wait_for_timeout(900); await pg.keyboard.up('d'); await pg.wait_for_timeout(300); await shot(pg, 's9_drive')
    hb = pg.locator('#hud button', has_text='Hint')
    for i in range(3):
        await click(pg, hb); await pg.wait_for_timeout(1500)
    await pg.wait_for_timeout(9000); await shot(pg, 's9_done')
    print('s9', e, await say(pg)); await pg.close()

async def main():
    want = sys.argv[1:] or ['s5', 's6', 's7', 's8', 's9']
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        for k in want:
            try: await globals()[k](b)
            except Exception as ex:
                print(k, 'FAILED', str(ex).splitlines()[0])
                if CUR[0]:
                    try: await shot(CUR[0], f'{k}_FAIL'); print('  say:', await say(CUR[0]), '| goal:', (await CUR[0].locator('#goal').inner_text()).replace('\n', ' '))
                    except Exception: pass
                    await CUR[0].close(); CUR[0] = None   # a dead page keeps rendering in software GL and starves the next one
        await b.close()
asyncio.run(main())
