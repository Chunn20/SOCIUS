#!/usr/bin/env python3
"""Portable launcher for the unchanged local preview server (standard library only)."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import subprocess
import sys

parser = argparse.ArgumentParser(description='Start the Qingjing SocialSim frontend preview.')
parser.add_argument('--port', type=int, default=4340)
args = parser.parse_args()
if not 1 <= args.port <= 65535:
    parser.error('Port must be between 1 and 65535.')
root = Path(__file__).resolve().parent
print(f'Open http://127.0.0.1:{args.port}/ in your browser. Keep this window open.', flush=True)
try:
    integrated = root.parent / 'scripts/serve_platform.py'
    if integrated.is_file() and os.name != 'nt':
        candidates = [Path(sys.executable), root.parent / '.venv/bin/python', Path.home() / 'miniconda3/bin/python3', Path.home() / 'anaconda3/bin/python3']
        check = "import sys,importlib.util;sys.exit(0 if sys.version_info >= (3,10) and all(importlib.util.find_spec(m) for m in ('openai','pandas','matplotlib')) else 1)"
        python = next((str(p) for p in candidates if p.is_file() and subprocess.run([str(p), '-c', check], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0), None)
        if python is None:
            raise SystemExit('未找到已安装项目依赖的Python 3.10+环境。请激活项目环境，安装requirements.txt后重试。')
        result = subprocess.run([python, '-B', str(integrated), '--port', str(args.port)])
        sys.exit(result.returncode)
    elif os.name == 'nt':
        # The existing version-library server uses POSIX dir_fd operations.
        # Static preview still serves all pages and the two bundled cases.
        class StaticHandler(SimpleHTTPRequestHandler):
            extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.mjs': 'text/javascript', '.js': 'text/javascript'}
            def end_headers(self):
                self.send_header('Cache-Control', 'no-store')
                super().end_headers()
        print('Windows: static frontend preview. Historical case-library writes require the backend service.', flush=True)
        with ThreadingHTTPServer(('127.0.0.1', args.port), partial(StaticHandler, directory=str(root / 'web'))) as server:
            server.serve_forever()
    else:
        result = subprocess.run([sys.executable, '-B', str(root / 'web/server.py'), '--port', str(args.port)])
        sys.exit(result.returncode)
except KeyboardInterrupt:
    pass
