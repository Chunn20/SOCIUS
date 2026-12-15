"""Validate reviewed, pre-announcement inputs without touching crawler originals."""
from __future__ import annotations

import hashlib
import json
from datetime import datetime
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from socialsim.core import read_json, read_jsonl, require
from socialsim.content_validation import content_counts
from socialsim.source_files import resolve_source


def sha256(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def parse_time(value):
    date = datetime.fromisoformat(value)
    require(date.tzinfo is not None, '材料时间必须包含时区')
    return date


def prepare(directory):
    directory = Path(directory).resolve()
    review_path = directory / 'review.json'
    require(review_path.is_file(), '缺少内容审查清单 review.json；不能直接把原239条材料用于无通报对照')
    review = read_json(review_path)
    background_path = directory / 'reviewed_background.jsonl'
    announcement_path = directory / 'announcement_source.json'
    require(background_path.is_file() and announcement_path.is_file(), '审查背景内容或通报材料尚未准备完成')
    counts = content_counts(background_path.read_bytes())
    cutoff = parse_time(review['cutoff'])
    background = read_jsonl(background_path)
    require(all(parse_time(r['source_created_at']) < cutoff for r in background), '背景内容包含截止时刻之后材料')
    announcement = read_json(announcement_path)
    require(isinstance(announcement.get('text'), str) and announcement['text'].strip(), '通报正文为空')
    for key in ('source_url', 'official_source_name', 'published_at', 'provenance_note'):
        require(isinstance(announcement.get(key), str) and announcement[key].strip(), '通报缺少来源字段：' + key)
    if announcement.get('published_at_precision') == 'day':
        require(datetime.fromisoformat(announcement['published_at']).date() >= cutoff.date(), '通报日期早于共同背景截止日期')
    else:
        require(parse_time(announcement['published_at']) >= cutoff, '通报时间必须位于共同背景截止时刻之后')
    require(all(r['text'].strip() != announcement['text'].strip() for r in background), '通报正文已混入背景池')
    files = {'reviewed_background.jsonl': sha256(background_path), 'announcement_source.json': sha256(announcement_path)}
    # An explicit review fingerprint prevents an edited corpus from silently reusing its approval.
    expected = review.get('prepared_sha256', {})
    require(expected == files, '审查清单的 prepared_sha256 与实际材料不一致，请重新审查')
    for source in review.get('source_files', []):
        resolved = resolve_source(source['path'], directory)
        require(resolved.is_file() and sha256(resolved) == source['sha256'], '审查源文件已变化：' + source['path'])
    return dict(schema_version=1, counts=counts, cutoff=review['cutoff'], files=files,
                review_sha256=sha256(review_path), background_path=str(background_path),
                announcement_path=str(announcement_path),
                limitation='经事后采集和内容审查构造的共同信息环境，不宣称完整复原通报前微博快照。')


if __name__ == '__main__':
    import argparse
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--materials-dir', default=str(ROOT / 'data/jiangxi_timing'))
    args = p.parse_args()
    print(json.dumps(prepare(args.materials_dir), ensure_ascii=False, indent=2))
