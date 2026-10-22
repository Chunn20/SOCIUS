#!/usr/bin/env python3
"""Verify the portable 4327 delivery; HTTP tests use a temporary copy and loopback."""
from pathlib import Path
import argparse
import hashlib
import importlib.util
import json
import shutil
import sys
import tempfile
import threading
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent
MANIFEST = ROOT / 'manifest.json'
CASE_ID = 'case_09fbdf3da05e4adda2c9d07f3c2a6617'
VERSION_ID = 'ver_14862ae0e7844a109599efaa3321ba72'

def file_entries():
    entries = []
    for path in sorted(ROOT.rglob('*')):
        if path.is_symlink():
            raise ValueError(f'交付包不应包含符号链接：{path.relative_to(ROOT)}')
        if not path.is_file() or path == MANIFEST:
            continue
        relative = path.relative_to(ROOT)
        if '__pycache__' in relative.parts or path.name == '.DS_Store' or path.suffix in ('.pyc', '.log'):
            continue
        content = path.read_bytes()
        entries.append({'path':relative.as_posix(),'bytes':len(content),'sha256':hashlib.sha256(content).hexdigest()})
    return entries

def module_for(path):
    spec = importlib.util.spec_from_file_location('socialsim_delivery_server', path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

def verify_files():
    expected = json.loads(MANIFEST.read_text(encoding='utf-8'))
    actual = file_entries()
    if expected.get('files') != actual:
        old = {item['path']:item for item in expected.get('files', [])}
        new = {item['path']:item for item in actual}
        changes = [name for name in sorted(old.keys() | new.keys()) if old.get(name) != new.get(name)]
        raise ValueError('文件与初始交付清单不同：' + '、'.join(changes[:12]))
    server = module_for(ROOT / 'web/server.py')
    index = json.loads((ROOT / 'web/case-library/index.json').read_text())
    total = 0
    for case in index['cases']:
        for version in case['versionIds']:
            saved = json.loads((ROOT / 'web/case-library/cases' / case['caseId'] / (version + '.json')).read_text())
            server.validate_version(saved)
            total += 1
    if len(index['cases']) != 2 or total != 3:
        raise ValueError('本交付版应包含两个案例、三个固定版本')
    if index['active'] != {'caseId':CASE_ID,'versionId':VERSION_ID}:
        raise ValueError('初始选择应为用户指定的第二案例V2')
    return {'files':len(actual),'bytes':sum(item['bytes'] for item in actual),'cases':2,'versions':total}

def verify_http():
    with tempfile.TemporaryDirectory(prefix='socialsim-delivery-test-') as folder:
        app = Path(folder) / 'web'
        shutil.copytree(ROOT / 'web', app)
        server_module = module_for(app / 'server.py')
        server = server_module.PreviewServer(app, port=0)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        origin = f'http://127.0.0.1:{server.server_port}'
        count = 0
        try:
            paths = ['/', '/api/cases', f'/api/cases/{CASE_ID}/versions/{VERSION_ID}']
            paths += ['/' + path.relative_to(app).as_posix() for path in sorted(app.rglob('*'))
                      if path.is_file() and (path.suffix in ('.html','.js','.css','.svg') or path.parent == app / 'data')]
            for path in paths:
                with urlopen(origin + path, timeout=15) as response:
                    if response.status != 200 or not response.read():
                        raise ValueError(f'资源读取失败：{path}')
                count += 1
            with urlopen(origin + '/api/cases', timeout=15) as response:
                listing = json.load(response)
            if listing['active'] != {'caseId':CASE_ID,'versionId':VERSION_ID}:
                raise ValueError('HTTP启动后案例选择异常')
            return {'origin':origin,'resources':count,'caseApi':'passed'}
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=5)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--http', action='store_true')
    parser.add_argument('--write-manifest', action='store_true', help='发布制作时生成校验清单，收件人通常不需要')
    args = parser.parse_args()
    if args.write_manifest:
        payload = {'format':'socialsim-frontend-delivery','version':'4327-persona-V2','date':'2026-09-15','files':file_entries()}
        MANIFEST.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    result = verify_files()
    if args.http:
        result['http'] = verify_http()
    print(json.dumps({'status':'passed',**result},ensure_ascii=False,indent=2))

if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        print(f'校验未通过：{error}', file=sys.stderr)
        sys.exit(1)
