#!/bin/zsh
cd "$(dirname "$0")" || exit 1
python3 -B - <<'PY'
import json
import socket
import subprocess
import sys
import urllib.request

port = 4340
url = f'http://127.0.0.1:{port}/'
with socket.socket() as probe:
    occupied = probe.connect_ex(('127.0.0.1', port)) == 0
if occupied:
    try:
        from pathlib import Path
        check_path = 'api/v1/health' if Path('../scripts/serve_platform.py').is_file() else 'cases/jiangxi/validation.json'
        with urllib.request.urlopen(url + check_path, timeout=5) as response:
            json.load(response)
        subprocess.run(['open', url], check=False)
        print('预览已在运行：' + url)
    except Exception:
        print('4340 端口已被其他服务占用，请先检查该服务，或手动选择其他端口。')
        sys.exit(1)
else:
    print('预览地址：' + url + '\n请保持此窗口打开。按 Control+C 可停止预览。', flush=True)
    subprocess.run([sys.executable, '-B', 'start-preview.py', '--port', str(port)], check=False)
PY
