# Lohdaitya's S1 entry, frame by frame: #lohentry?step, GSAP's clock paused and stepped by hand,
# a screenshot at each beat, then one contact sheet. Deterministic: no real time passes between frames.
#   python tools/tests/lohentry.py [high|low]      → /tmp/lohentry_XX.jpg + /tmp/lohentry_sheet.jpg
import asyncio, base64, os, pathlib, sys
import sys as _sys; _sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / 'tools')); from serve import game_url
DIST = game_url()  # the game served over local HTTP (JS modules do not run from file://)
TIER = sys.argv[1] if len(sys.argv) > 1 else 'high'
TIMES = [0.3, 1.0, 1.8, 2.45, 2.55, 2.7, 3.0, 4.0, 4.8, 6.0]
from playwright.async_api import async_playwright

STEP = """(t) => { const g = window.__game, s = g.stage;
  gsap.updateRoot(window.__t0 + t); g.world.tick(window.__t0 + t);
  s.last = 0; s.invalidate(); s.tick();
  return { entry_s: +window.__lohTl.time().toFixed(3) }; }"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME_PATH'), args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width': 1280, 'height': 720})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
        await pg.goto(DIST + f'?tier={TIER}&step#lohentry')
        await pg.wait_for_function('window.__lohReady === true', timeout=120000)
        # Pause GSAP's clock for good: new tweens normally wake a sleeping ticker, which would let real time leak in.
        await pg.evaluate("() => { window.gsap = window.__gsap; gsap.ticker.sleep(); gsap.ticker.wake = () => {}; window.__t0 = window.__lohGo(); }")
        await pg.wait_for_function('!!window.__lohTl')
        shots = []
        for i, t in enumerate(TIMES):
            info = await pg.evaluate(STEP, t)
            path = f'/tmp/lohentry_{i:02d}.jpg'
            await pg.screenshot(path=path, type='jpeg', quality=75)
            shots.append((t, path)); print(f'{t:5.2f}s', info)
        # let the timeline run out, then check the hand-back state
        await pg.evaluate(STEP, 12)
        await pg.evaluate("() => new Promise((r) => { const w = () => window.__lohDone ? r() : setTimeout(w, 30); w(); })")
        done = await pg.evaluate("() => { const g = window.__game; return { skipped: window.__lohDone.skipped, fog: g.stage.scene.fog.density, ts: gsap.globalTimeline.timeScale() }; }")
        print('end', done)
        # contact sheet: the frames in a grid, laid out by the browser (no image library needed)
        cells = ''.join(f'<figure><img src="data:image/jpeg;base64,{base64.b64encode(open(pth, "rb").read()).decode()}"><figcaption>{t:.2f} s</figcaption></figure>' for t, pth in shots)
        sheet = await b.new_page(viewport={'width': 1600, 'height': 900})
        await sheet.set_content(f'<style>body{{margin:0;background:#111;display:grid;grid-template-columns:repeat(4,1fr);gap:4px;padding:4px}}figure{{margin:0;position:relative}}img{{width:100%;display:block}}figcaption{{position:absolute;left:6px;top:4px;color:#ffc83d;font:600 15px sans-serif;text-shadow:0 1px 2px #000}}</style>{cells}')
        await sheet.screenshot(path='/tmp/lohentry_sheet.jpg', type='jpeg', quality=80, full_page=True)
        print('sheet /tmp/lohentry_sheet.jpg')
        # Skip in the middle of the impact: everything must settle (flash gone, effects gone, fog back, standing).
        pg2 = await b.new_page(viewport={'width': 1280, 'height': 720})
        pg2.on('pageerror', lambda e: errs.append('skip: ' + str(e)))
        await pg2.goto(DIST + f'?tier={TIER}&step#lohentry')
        await pg2.wait_for_function('window.__lohReady === true', timeout=120000)
        await pg2.evaluate("() => { window.gsap = window.__gsap; gsap.ticker.sleep(); gsap.ticker.wake = () => {}; window.__t0 = window.__lohGo(); }")
        await pg2.wait_for_function('!!window.__lohTl')
        await pg2.evaluate(STEP, 2.6)
        await pg2.evaluate("() => window.__lohSkip()")
        await pg2.evaluate("() => new Promise((r) => { const w = () => window.__lohDone ? r() : setTimeout(w, 30); w(); })")
        await pg2.evaluate(STEP, 2.7)
        skip = await pg2.evaluate("""() => { const g = window.__game; return { skipped: window.__lohDone.skipped, fog: g.stage.scene.fog.density,
          flash: [...document.querySelectorAll('#overlay div')].some((d) => d.style.background && d.style.mixBlendMode === 'screen'),
          fxLeft: g.world.group.children.length }; }""")
        await pg2.screenshot(path='/tmp/lohentry_skip.jpg', type='jpeg', quality=75)
        print('skip', skip)
        print('errors', errs[:8])
        await b.close()

asyncio.run(main())
