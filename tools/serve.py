"""Serve the repo over local HTTP for the test scripts (JS modules do not run from file://).

    from serve import game_url;  url = game_url()   # http://127.0.0.1:<free port>/index.html

Set GAME_URL to test somewhere else instead (Live Server, GitHub Pages)."""
import functools, http.server, os, pathlib, threading

ROOT = pathlib.Path(__file__).resolve().parents[1]

def game_url():
    if os.environ.get('GAME_URL'):
        return os.environ['GAME_URL']
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{srv.server_address[1]}/index.html'
