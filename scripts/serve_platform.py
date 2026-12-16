"""Serve the existing frontend and SocialSim API on the same local origin."""
import argparse
import importlib.util
import os
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from socialsim.platform import RunService


def main():
    parser = argparse.ArgumentParser(description='SOCIUS 本地前后端服务（仅监听 127.0.0.1；推荐使用 research-demo2-round3/serve.py）')
    parser.add_argument('--port', type=int, default=4340)
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error('端口须为1至65535')
    web = ROOT / 'research-demo2-round3/web'
    spec = importlib.util.spec_from_file_location('socius_preview', web / 'server.py')
    preview = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(preview)
    os.chdir(ROOT)
    service = RunService(ROOT, web)
    with preview.PreviewServer(web, args.port, bootstrap=False, engine=service) as server:
        print(f'SOCIUS 后端平台：http://127.0.0.1:{args.port}/', flush=True)
        print('任务与结果保存在 results/；API密钥仅从服务端环境或项目.env读取。', flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    main()
