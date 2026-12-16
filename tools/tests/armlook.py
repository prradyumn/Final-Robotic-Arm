# Arm look-dev in the night world: Mk1..Mk4 on the cart bench, hero (wonder) view and task (measure) view.
import asyncio, os, pathlib
import sys as _sys; _sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / 'tools')); from serve import game_url
DIST = game_url()  # the game served over local HTTP (JS modules do not run from file://)
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME_PATH'), args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width':1280,'height':720})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(DIST + '?tier=' + os.environ.get('TIER', 'high')); await pg.wait_for_timeout(1500)
        await pg.evaluate("""async () => { const g = window.__game; document.querySelector('#title')?.remove(); window.__gsap.killTweensOf(g.stage.camera.position);
          await g.lab(); g.ui.showHud(false); }""")
        for mode, look, ang in [('mk1', 1, "{ base: 0, shoulder: 30, elbow: 0, grip: 0 }"), ('mk2', 2, "{ base: 0, shoulder: 40, elbow: -50, grip: 0 }"), ('mk4', 4, "{ base: -20, shoulder: 45, elbow: -55, grip: 10 }")]:
            await pg.evaluate(f"() => {{ const g = window.__game; g.rig.setMode('{mode}', 10); g.rig.setLook && g.rig.setLook({look}); g.rig.set({ang}); g.stage.cut({{ pos: [-26, 24, 62], look: [6, 7, 0], fov: 30 }}); }}")
            await pg.wait_for_timeout(2200)
            await pg.screenshot(path=f'/tmp/arm_{mode}_w.jpg', type='jpeg', quality=80)
            await pg.evaluate("() => window.__game.measure({ cx: 9.5, cy: 11, span: 34 }, 0.01)")
            await pg.wait_for_timeout(2200)
            await pg.screenshot(path=f'/tmp/arm_{mode}_m.jpg', type='jpeg', quality=80)
        print('errors', errs[:5])
        await b.close()
asyncio.run(main())
