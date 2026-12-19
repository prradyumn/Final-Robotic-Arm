# Runs a game test with the blur auditor injected into every page.
#   python3 tools/tests/bluraudit.py tools/tests/<test>.py [args...]   (BLUR_OUT = folder for issue screenshots, default /tmp/blur)
import asyncio, os, pathlib, runpy, sys, json
import playwright.async_api._generated as G
HERE = pathlib.Path(__file__).parent
AUDIT = (HERE / 'bluraudit.js').read_text()
OUT = pathlib.Path(os.environ.get('BLUR_OUT', '/tmp/blur')); OUT.mkdir(parents=True, exist_ok=True)
N = [0]; STEM = pathlib.Path(sys.argv[1]).stem
orig = G.Browser.new_page
async def new_page(self, *a, **kw):
    p = await orig(self, *a, **kw)
    await p.add_init_script(AUDIT)
    def on_console(m):
        if m.text.startswith('BLURAUDIT '):
            print(m.text, flush=True); asyncio.ensure_future(shot(None, m.text[10:90]))
    p.on('console', on_console)
    async def shot(src, what):
        N[0] += 1
        if N[0] > 60: return
        name = OUT / f'{STEM}_{N[0]:02d}.jpg'
        print(f'BLURSHOT {name.name} {what}', flush=True)
        try: await p.screenshot(path=str(name), type='jpeg', quality=60)
        except Exception as e: print('shot failed', e)
    return p
G.Browser.new_page = new_page
test = sys.argv[1]; sys.argv = sys.argv[1:]
runpy.run_path(test, run_name='__main__')
