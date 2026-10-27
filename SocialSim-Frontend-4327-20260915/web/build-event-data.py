#!/usr/bin/env python3
"""Build a local, metadata-only event dataset from the supplied export.

Inputs are never changed. Source identifiers remain in process memory only.
Run with the bundled Python runtime; no third-party packages are required.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path


DEFAULT_SOURCE = Path(__file__).resolve().parent / 'source-input' / 'export'
DEFAULT_OUTPUT = Path(__file__).resolve().parent / 'data' / 'event-study.json'
FILE_ROLES = {
    'posts.csv': '事件帖子，每行一条帖子',
    'comments.csv': '采样评论，每行一条评论',
    'users.csv': '至少有一条已分组事件记录的账号汇总',
    'history_posts.csv': '所选账号的历史帖子与转发',
    'cross_group_users.csv': '同时出现在两个话题分组的候选账号',
    'coverage.json': '导出元数据、采集任务状态与数据限制',
    'timeline.jsonl': '帖子、评论与历史帖的合并视图，不另计记录',
    'annotation_input.jsonl': '所选账号的待标注输入，不另计记录',
}
GROUP_LABELS = {
    'event_discussion': '事件讨论话题',
    'official_response': '官方回应话题',
}


def read_csv(path: Path) -> list[dict]:
    with path.open(encoding='utf-8-sig', newline='') as stream:
        reader = csv.DictReader(stream)
        result = list(reader)
        if any(None in row for row in result):
            raise ValueError(f'{path.name}: unexpected CSV columns')
        return result


def read_jsonl(path: Path) -> list[dict]:
    with path.open(encoding='utf-8-sig') as stream:
        return [json.loads(line) for line in stream if line.strip()]


def boolean(value: str) -> bool:
    if value not in {'True', 'False'}:
        raise ValueError('Expected a source boolean')
    return value == 'True'


def require_unique(rows: list[dict], fields: tuple[str, ...], label: str) -> None:
    keys = [tuple(row[field] for field in fields) for row in rows]
    if len(set(keys)) != len(keys):
        raise ValueError(f'{label}: duplicate source keys require review')


def source_record_key(row: dict) -> tuple[str, str]:
    return row['kind'], row['id']


def summarize(rows: list[dict]) -> dict:
    return {
        'posts': sum(row['kind'] == 'post' for row in rows),
        'comments': sum(row['kind'] == 'comment' for row in rows),
        'records': len(rows),
        'accounts': len({row['user_key'] for row in rows}),
    }


def build(source_dir: Path) -> dict:
    csv_data = {
        name: read_csv(source_dir / name)
        for name in FILE_ROLES if name.endswith('.csv')
    }
    timeline = read_jsonl(source_dir / 'timeline.jsonl')
    annotation = read_jsonl(source_dir / 'annotation_input.jsonl')
    coverage = json.loads((source_dir / 'coverage.json').read_text(encoding='utf-8-sig'))
    posts = csv_data['posts.csv']
    comments = csv_data['comments.csv']
    history = csv_data['history_posts.csv']
    users = csv_data['users.csv']
    cross_users = csv_data['cross_group_users.csv']
    event_rows = posts + comments
    all_rows = event_rows + history
    require_unique(all_rows, ('kind', 'id'), 'CSV records')
    require_unique(timeline, ('kind', 'id'), 'timeline')
    require_unique(users, ('user_key',), 'users')
    require_unique(cross_users, ('user_key',), 'cross-group users')
    require_unique(annotation, ('sample_id',), 'annotation input')
    canonical = {source_record_key(row): row for row in timeline}
    if set(canonical) != {source_record_key(row) for row in all_rows}:
        raise ValueError('Timeline and CSV record identities differ')

    # Validate the metadata used below against both source representations.
    json_fields = {'topic_groups'}
    boolean_fields = {'text_truncated', 'in_analysis_window'}
    metadata_fields = {
        'kind', 'id', 'post_id', 'user_key', 'created_at', 'time_precision',
        'root_comment_id', 'reply_to_comment_id', *json_fields, *boolean_fields,
    }
    for row in all_rows:
        canonical_row = canonical[source_record_key(row)]
        for field in metadata_fields:
            value = row[field]
            if field in json_fields:
                value = json.loads(value)
            elif field in boolean_fields:
                value = boolean(value)
            expected = canonical_row.get(field)
            if value == '' and expected is None:
                value = None
            if value != expected:
                raise ValueError(f'Metadata mismatch in field {field}')
        stamp = datetime.fromisoformat(row['created_at'])
        if stamp.utcoffset() is None:
            raise ValueError('Source timestamps must carry their timezone')
        row['_groups'] = json.loads(row['topic_groups'])
        if not set(row['_groups']).issubset(GROUP_LABELS):
            raise ValueError('Unexpected source topic group')
    if any(not boolean(row['in_analysis_window']) for row in event_rows):
        raise ValueError('Event CSV contains a record outside the analysis window')
    if any(boolean(row['in_analysis_window']) for row in history):
        raise ValueError('History CSV contains an event-window record')

    # Assign local aliases without saving the source-key lookup table.
    account_keys = sorted({row['user_key'] for row in all_rows})
    account_ids = {key: f'A{index:04d}' for index, key in enumerate(account_keys, 1)}
    event_account_keys = {row['user_key'] for row in event_rows}
    if set(account_keys) != event_account_keys:
        raise ValueError('History-only accounts need an explicit first/last event convention')
    record_ids = {}
    source_positions = {}
    for filename, rows, prefix in [
        ('posts.csv', posts, 'P'),
        ('comments.csv', comments, 'C'),
        ('history_posts.csv', history, 'H'),
    ]:
        for index, row in enumerate(sorted(rows, key=lambda r: (r['created_at'], r['id'])), 1):
            record_ids[source_record_key(row)] = f'{prefix}{index:05d}'
        for spreadsheet_row, row in enumerate(rows, 2):
            source_positions[source_record_key(row)] = {'file': filename, 'row': spreadsheet_row}

    selected = {row['user_key'] for row in users if boolean(row['selected'])}
    grouped = {row['user_key'] for row in event_rows if row['_groups']}
    if grouped != {row['user_key'] for row in users}:
        raise ValueError('Users table no longer matches the grouped-event population')
    group_rows = {
        group: [row for row in event_rows if group in row['_groups']]
        for group in GROUP_LABELS
    }
    group_account_sets = {
        group: {row['user_key'] for row in rows} for group, rows in group_rows.items()
    }
    both_groups = set.intersection(*group_account_sets.values())
    if both_groups != {row['user_key'] for row in cross_users}:
        raise ValueError('Cross-group table does not match the supplied topic groups')
    if not selected.issubset(both_groups):
        raise ValueError('Selected accounts are not all cross-group candidates')

    history_accounts = {row['user_key'] for row in history}
    selected_records = [row for row in all_rows if row['user_key'] in selected]
    selected_record_ids = {f"{row['kind']}:{row['id']}" for row in selected_records}
    if selected_record_ids != {row['sample_id'] for row in annotation}:
        raise ValueError('Annotation input is not the selected account timeline')
    completed = sum(row.get('labels') is not None for row in annotation)

    event_by_account = defaultdict(list)
    history_counts = Counter(row['user_key'] for row in history)
    for row in event_rows:
        event_by_account[row['user_key']].append(row)
    accounts = []
    for key in account_keys:
        rows = event_by_account[key]
        accounts.append({
            'id': account_ids[key],
            'groups': [group for group in GROUP_LABELS if key in group_account_sets[group]],
            'selected': key in selected,
            'posts': sum(row['kind'] == 'post' for row in rows),
            'comments': sum(row['kind'] == 'comment' for row in rows),
            'activeDays': len({row['created_at'][:10] for row in rows}),
            'historyPosts': history_counts[key],
            'firstAt': min(row['created_at'] for row in rows),
            'lastAt': max(row['created_at'] for row in rows),
        })

    records = []
    event_post_ids = {row['id'] for row in posts}
    comment_ids = {row['id'] for row in comments}
    for row in sorted(all_rows, key=lambda r: (r['created_at'], r['kind'], r['id'])):
        is_history = not boolean(row['in_analysis_window'])
        is_comment = row['kind'] == 'comment'
        if is_comment and row['post_id'] not in event_post_ids:
            raise ValueError('Comment points to an unknown event post')
        if row['root_comment_id'] and row['root_comment_id'] not in comment_ids:
            raise ValueError('Comment root is absent from the supplied comments')
        records.append({
            'id': record_ids[source_record_key(row)],
            'kind': 'history_post' if is_history else row['kind'],
            'accountId': account_ids[row['user_key']],
            'at': row['created_at'],
            'postId': record_ids[('post', row['post_id'])],
            'rootCommentId': record_ids[('comment', row['root_comment_id'])] if row['root_comment_id'] else None,
            'groups': row['_groups'],
            'history': is_history,
            'truncated': boolean(row['text_truncated']),
            'timePrecision': row['time_precision'],
            'source': source_positions[source_record_key(row)],
        })

    days = sorted({row['created_at'][:10] for row in event_rows})
    daily = []
    for day in days:
        day_rows = [row for row in event_rows if row['created_at'].startswith(day)]
        daily.append({
            'date': day,
            **summarize(day_rows),
            'byGroup': {
                group: summarize([row for row in day_rows if group in row['_groups']])
                for group in GROUP_LABELS
            },
        })
    groups = [
        {'id': group, 'label': label, **summarize(group_rows[group])}
        for group, label in GROUP_LABELS.items()
    ]
    manifest_rows = {name: len(rows) for name, rows in csv_data.items()}
    manifest_rows.update({
        'coverage.json': 1, 'timeline.jsonl': len(timeline),
        'annotation_input.jsonl': len(annotation),
    })
    manifest = [
        {
            'name': name,
            'sha256': hashlib.sha256((source_dir / name).read_bytes()).hexdigest(),
            'rows': manifest_rows[name],
            'role': role,
        }
        for name, role in FILE_ROLES.items()
    ]
    declared_comments = sum(int(row['comments_count']) for row in posts if row['comments_count'])
    threads_with_comments = {row['post_id'] for row in comments}
    observed_range = lambda rows: {
        'start': min(row['created_at'] for row in rows),
        'end': max(row['created_at'] for row in rows),
    }
    notes = [
        '事件计数与账号活跃日期仅覆盖本次采样；时间范围是已观察记录的最早与最晚时间。',
        '账号的帖子、评论、活跃天数和首次末次时间只统计事件窗口；历史帖数单独列出。',
        '两个话题分组可重叠；评论继承父帖的话题标签，分组不代表个人立场或实际阅读。',
        '未分组记录保留空 groups；用户汇总表只覆盖至少有一条已分组事件记录的账号。',
        '根评论关联只表明所属评论线程，直接回复对象字段缺失。',
        '所选账号缺少历史记录不等于此前没有活动；历史文件仅含帖子与转发。',
        '日内零计数表示本次导出未采到相应记录；采样缺口、接口排序与采集限制仍存在。',
        '帖子声明评论数与已采评论数是不同口径，不据此计算全量覆盖率。',
        'source.row 为含表头的 CSV 逻辑行号；带换行的单元格不增加逻辑行号。',
        '本地视图省略原始账号标识、用户名、链接、正文与上下文，仅保留新匿名编号和事件元数据。',
        '年龄未知；未提供心理测量、立场标注、情绪标注或模型预测。',
        f"{sum(boolean(row['text_truncated']) for row in posts)} 条事件帖与 {sum(boolean(row['text_truncated']) for row in history)} 条历史帖标记为截断。",
        f"{sum(not row['comments_count'] for row in posts)} 条事件帖缺少声明评论数；4 条事件帖的年份取自搜索窗口。",
        f"采集任务 {len(coverage['tasks'])} 项，其中 {sum(task.get('done') is False for task in coverage['tasks'])} 项未标记完成。",
    ]
    return {
        'schemaVersion': 1,
        'id': 'concert-benefit-discussion-20260914',
        'title': '演唱会与低保资格争议',
        'topic': '赴港看演唱会与低保资格争议：事件讨论观察',
        'source': {
            'platform': '微博',
            'files': manifest,
            'exportedAt': coverage['exported_at'][:10],
            'limitations': coverage['limitations'],
        },
        'counts': {
            'eventPosts': len(posts), 'comments': len(comments),
            'eventRecords': len(event_rows), 'allAccounts': len(account_keys),
            'groupedAccounts': len(grouped), 'crossGroupAccounts': len(both_groups),
            'selectedAccounts': len(selected),
            'selectedEventRecords': sum(row['user_key'] in selected for row in event_rows),
            'historyPosts': len(history), 'historyAccounts': len(history_accounts),
            'annotationRecords': len(annotation), 'annotatedRecords': completed,
        },
        'timeRange': observed_range(event_rows),
        'historyRange': observed_range(history),
        'groups': groups,
        'daily': daily,
        'accounts': accounts,
        'records': records,
        'annotation': {
            'total': len(annotation), 'completed': completed,
            'selectedAccounts': len(selected),
            'selectedWithHistory': len(selected & history_accounts),
            'selectedWithoutHistory': len(selected - history_accounts),
        },
        'quality': {
            'declaredComments': declared_comments,
            'capturedComments': len(comments),
            'postsWithComments': len(threads_with_comments),
            'postsWithoutComments': len(posts) - len(threads_with_comments),
            'rootThreadLinks': sum(bool(row['root_comment_id']) for row in comments),
            'directReplyLinks': sum(bool(row['reply_to_comment_id']) for row in comments),
            'sourceComplete': False,
            'notes': notes,
        },
    }


def serialized(data: dict) -> bytes:
    return (json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n').encode('utf-8')


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=DEFAULT_SOURCE)
    parser.add_argument('--output', type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()
    payload = serialized(build(args.source))
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_bytes(payload)
    print(json.dumps({'output': str(args.output), 'bytes': len(payload), 'sha256': hashlib.sha256(payload).hexdigest()}))


if __name__ == '__main__':
    main()
