"""Local Demo 2.0 host. Share the original RunService and retain legacy routes."""
import argparse
import os
import sys
from pathlib import Path
from http.server import ThreadingHTTPServer

DEMO = Path(__file__).resolve().parent
ROOT = DEMO.parent
WEB = DEMO / 'web'
sys.path[:0] = [str(ROOT), str(WEB)]
from socialsim.platform import RunService
from server import PreviewHandler, CaseLibrary


class ResearchHandler(PreviewHandler):
    def _static(self, parts):
        return super()._static(parts or ['research.html'])


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=4341)
    args = parser.parse_args()
    os.chdir(ROOT)
    with ThreadingHTTPServer(('127.0.0.1', args.port), ResearchHandler) as server:
        server.root = WEB
        server.engine = RunService(ROOT, WEB)
        server.library = CaseLibrary(WEB, bootstrap=False)
        print(f'QINGJING Research http://127.0.0.1:{server.server_port}/', flush=True)
        server.serve_forever()


if __name__ == '__main__':
    main()
