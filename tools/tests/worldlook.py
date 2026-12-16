# World look-dev: load the district, place the cast, render fixed camera views with given grade values.
import asyncio, os, pathlib, sys, json
import sys as _sys; _sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / 'tools')); from serve import game_url
DIST = game_url()  # the game served over local HTTP (JS modules do not run from file://)
CHROME = os.environ.get('CHROME_PATH')
TIER = os.environ.get('TIER', 'high')
grades = json.loads(sys.argv[1]) if len(sys.argv) > 1 else [[1.6, 1.45]]
VIEWS = {
  'crane':  {'pos': [-70, 70, 360], 'look': [30, -20, -60], 'fov': 34},
  'anaya':  {'pos': [15, -38, 50], 'look': [100, -52, -140], 'fov': 30},
  'meera':  {'pos': [40, 5, 270], 'look': [-110, -12, 18], 'fov': 34},
  'play':   {'pos': [-30, 26, 60], 'look': [6, 6, 0], 'fov': 30},
}
VIEWS.update(json.loads(os.environ.get('EXTRA', '{}')))
views = os.environ.get('VIEWS', 'crane,anaya,meera,play').split(',')
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width':1280,'height':720})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(DIST + f'?tier={TIER}'); await pg.wait_for_timeout(1500)
        await pg.evaluate("""async () => { const g = window.__game; document.querySelector('#title')?.remove(); window.__gsap.killTweensOf(g.stage.camera.position);
          await g.enterWorld('mandi'); g.bench.visible = true; g.rig.root.visible = true; g.rig.setMode('mk1'); g.rig.set({ base: 0, shoulder: 30, elbow: 0, grip: 0 });
          g.person('anaya_scared', { pos: [100, -90, -140], height: 92, aspect: 0.56, tint: 0xffd6a8, rim: 0x86c2ff });
          g.person('meera_idle', { pos: [-125, -90, 18], height: 168, aspect: 0.42, tint: 0xffe0c0, rim: 0x86c2ff });
          g.person('vajra_34', { cols: 1, rows: 1, frames: 1, pos: [-45, -90, -330], height: 182, aspect: 0.36, tint: 0x8a8fb0, rim: 0xff6a4a }); }""")
        await pg.evaluate(f"() => window.__game.world.setThreat({os.environ.get('THREAT','21')})")
        for gi, (gain, curve) in enumerate(grades):
            await pg.evaluate(f"() => {{ const w = window.__game.world; w.uGain.value = {gain}; w.uCurve.value = {curve}; }}")
            for v in views:
                await pg.evaluate(f"() => window.__game.stage.cut({json.dumps(VIEWS[v])})")
                await pg.wait_for_timeout(2500)
                await pg.screenshot(path=f'/tmp/look_{gi}_{v}.jpg', type='jpeg', quality=75)
        print('errors', errs[:5])
        await b.close()
asyncio.run(main())
