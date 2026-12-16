import asyncio, base64, subprocess, sys, time
import os, pathlib
import sys as _sys; _sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / 'tools')); from serve import game_url
DIST = game_url()  # the game served over local HTTP (JS modules do not run from file://)
GAME = str(pathlib.Path(__file__).resolve().parents[2])
CHROME = os.environ.get('CHROME_PATH')  # optional; Playwright's own Chromium is used when unset
from playwright.async_api import async_playwright
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765', '--bind', '127.0.0.1'], cwd=GAME, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg = await b.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
        await pg.goto('http://127.0.0.1:8765/tools/lookdev/index.html')
        await pg.wait_for_function('window.__done === true', timeout=180000)
        d = await pg.evaluate('window.__sheet')
        open('/tmp/arm_sheet.jpg', 'wb').write(base64.b64decode(d.split(',')[1]))
        print('errors', errs)
        await b.close()
try: asyncio.run(main())
finally: srv.terminate()
