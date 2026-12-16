# Film the S4 world entry: screenshots every few seconds, clicking through dialogue.
import asyncio, os, pathlib, sys
import sys as _sys; _sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / 'tools')); from serve import game_url
DIST = game_url()  # the game served over local HTTP (JS modules do not run from file://)
CHROME = os.environ.get('CHROME_PATH')
TIER = sys.argv[1] if len(sys.argv) > 1 else 'high'
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width':1280,'height':720})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: m.type in ('error','warning') and errs.append(m.text[:200]))
        await pg.goto(DIST + f'?tier={TIER}#s4'); await pg.wait_for_timeout(1500)
        await pg.locator('#title button.btn').first.click()
        for i in range(14):
            await pg.wait_for_timeout(1800)
            await pg.screenshot(path=f'/tmp/w_{TIER}_{i:02d}.jpg', type='jpeg', quality=70)
            if i >= 4:
                say = pg.locator('#say')
                if await say.is_visible():
                    try: await say.click(timeout=500)
                    except Exception: pass
        fps = await pg.evaluate("""() => new Promise(r => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else r(n / 2); }; f(); })""")
        print('raf fps', fps)
        print('errors', errs[:10])
        await b.close()
asyncio.run(main())
