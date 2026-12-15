"""Validate the prepared Jiangxi runtime profiles and their exact source files."""
import hashlib
from pathlib import Path
from socialsim.core import ScaleLoader, read_json, read_jsonl, require
from socialsim.source_files import resolve_source
ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'data/jiangxi_timing'
def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()

def validate_prepared_profiles(directory=OUTPUT):
    directory = Path(directory)
    manifest = read_json(directory / 'profiles_manifest.json')
    for path, expected in manifest.get('sources', {}).items():
        source = resolve_source(path, directory)
        require(source.is_file() and digest(source) == expected, '画像来源文件与清单不一致：' + path)
    require(digest(directory / 'real_users.jsonl') == manifest['real_users_sha256'], '画像文件与清单不一致')
    rows = read_jsonl(directory / 'real_users.jsonl')
    require(len(rows) == manifest['users'] and len({u['user_id'] for u in rows}) == len(rows), '用户数或ID无效')
    scale = ScaleLoader.load(ROOT / 'metrics/dibao_observed_users.json')
    for user in rows:
        scale.user(user)
        require(user.get('profile_method') == 'assistant_reviewed_narrative' and user.get('profile'), '画像方法或正文无效')
    return manifest

