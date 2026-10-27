#!/usr/bin/env python3
"""Normalize the two supplied, already-executed persona runs for local replay.

Source archives and observation exports are read only. No supplied code is run.
Raw account identifiers, Windows paths and repeated quoted/pending contexts are
not written to the public payload. Text hashes describe pre-redaction text.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
from collections import Counter
from pathlib import Path
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parent
ARCHIVE_ROOT = ROOT / 'source-input'
DEFAULT_PROFILE = ARCHIVE_ROOT / 'persona_profile.zip'
DEFAULT_CONTROL = ARCHIVE_ROOT / 'persona_control.zip'
DEFAULT_EXPORT = ARCHIVE_ROOT / 'export'
FILES = ('final_states.json', 'generated_expressions.jsonl', 'initial_users.json', 'persona_initialization.json', 'seeds.json')
NUMERIC_FIELDS = ('trust', 'activity', 'receptivity', 'platform_habit')
STIMULUS_SUMMARIES = (
    ('S1', '事件与规则解释', '一则新闻式合成材料，将演唱会消费与家庭救助资格核查联系起来，同时提出程序和处理尺度的争议。材料中的事件、法律表述与处理结果均未由本平台核实。'),
    ('S2', '家庭处境与回应', '一则延续事件的合成材料，加入家庭处境、亲属回应和规则解释。用于测试对家庭后果与个人消费的不同理解，不作为真实新闻证据。'),
    ('S3', '规则、公平与个人故事', '一则合成评论，强调资源分配、规则与善意回报，并讲述作者丧父后接受乡邻帮助的第一人称故事。这个故事属于材料作者，不是数字参与者的真实经历。'),
    ('S4', '两种立场的并置', '一则合成讨论摘要，将公共资源的使用规则与青年兴趣消费、全家承担后果的争议并列呈现，并保留尚待核实的叙述。'),
)
NAME_REPLACEMENTS = {
    '李夙': 'Z', '张惠妹': '歌手 X', '五月天': '乐队 Y',
    '王姨': 'M 阿姨', '王婶': 'N 婶婶', '张伯': 'O 伯伯',
}


def sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def redact(text: str, raw_ids: tuple[str, ...] = ()) -> str:
    for original, replacement in NAME_REPLACEMENTS.items():
        text = text.replace(original, replacement)
    for raw_id in raw_ids:
        text = text.replace(raw_id, '[匿名账号]')
    text = re.sub(r'https?://[^\s，。；）)]+', '[链接已隐藏]', text)
    text = re.sub(r'@[\w\u4e00-\u9fff-]+', '[匿名账号]', text)
    return text


def load_archive(path: Path, run: str) -> tuple[dict, list[dict]]:
    """Read only expected regular members, without extracting the archive."""
    data, manifest = {}, []
    with ZipFile(path) as archive:
        prefix = f'persona_{run}/'
        for filename in FILES:
            member = prefix + filename
            raw = archive.read(member)
            text = raw.decode('utf-8-sig')
            parsed = [json.loads(line) for line in text.splitlines() if line.strip()] if filename.endswith('.jsonl') else json.loads(text)
            data[filename] = parsed
            manifest.append({'run': run, 'file': filename, 'sha256': sha(raw), 'rows': len(parsed)})
    return data, manifest


def source_crosswalk(export_dir: Path, event_study: dict, raw_ids: tuple[str, ...]) -> dict:
    """Use the explicit source user_id -> user_key mapping, never infer a hash."""
    with (export_dir / 'users.csv').open(encoding='utf-8-sig', newline='') as stream:
        users = list(csv.DictReader(stream))
    by_id = {row['user_id']: row for row in users}
    if len(by_id) != len(users):
        raise ValueError('Observation users.csv contains duplicate user_id values')
    with (export_dir / 'timeline.jsonl').open(encoding='utf-8-sig') as stream:
        account_keys = sorted({json.loads(line)['user_key'] for line in stream if line.strip()})
    # Same sorted-key construction as build-event-data.py.
    aliases = {key: f'A{index:04d}' for index, key in enumerate(account_keys, 1)}
    observed_accounts = {row['id']: row for row in event_study['accounts']}
    if set(aliases.values()) != set(observed_accounts):
        raise ValueError('Observation alias universe differs; rebuild/migration must be reviewed')
    source_hashes = {row['name']: row['sha256'] for row in event_study['source']['files']}
    for filename in ('users.csv', 'timeline.jsonl', 'annotation_input.jsonl'):
        if sha((export_dir / filename).read_bytes()) != source_hashes[filename]:
            raise ValueError(f'{filename} does not match the saved observation dataset')
    with (export_dir / 'annotation_input.jsonl').open(encoding='utf-8-sig') as stream:
        annotation_counts = Counter(json.loads(line)['user_key'] for line in stream if line.strip())
    result = {}
    for raw_id in raw_ids:
        row = by_id[raw_id]
        alias = aliases[row['user_key']]
        if row['selected'] != 'True' or not observed_accounts[alias]['selected'] or not annotation_counts[row['user_key']]:
            raise ValueError('Simulation participant is not in the selected observation subset')
        result[raw_id] = {'sourceAccountId': alias, 'sourceAnnotationCount': annotation_counts[row['user_key']]}
    return result


def summarize_expressions(expressions: list[dict]) -> dict:
    distinct = len({row['textHash'] for row in expressions})
    targets = Counter(row['stimulusId'] for row in expressions)
    return {
        'expressionCount': len(expressions),
        'distinctTextCount': distinct,
        'duplicateCount': len(expressions) - distinct,
        'duplicateRate': (len(expressions) - distinct) / len(expressions) if expressions else None,
        'targetCounts': [{'stimulusId': stimulus_id, 'count': targets[stimulus_id]} for stimulus_id, *_ in STIMULUS_SUMMARIES],
    }


def build(profile_path: Path = DEFAULT_PROFILE, control_path: Path = DEFAULT_CONTROL,
          export_dir: Path = DEFAULT_EXPORT,
          event_path: Path = ROOT / 'data' / 'event-study.json') -> dict:
    archives, manifest = {}, []
    for run, path in [('profile', profile_path), ('control', control_path)]:
        archives[run], file_manifest = load_archive(path, run)
        manifest.extend(file_manifest)
    profile, control = archives['profile'], archives['control']
    if profile['seeds.json'] != control['seeds.json']:
        raise ValueError('The comparison requires identical supplied stimulus files')
    initial = {run: {str(row['id']): row for row in data['initial_users.json']} for run, data in archives.items()}
    raw_ids = tuple(sorted(initial['profile']))
    if len(raw_ids) != 12 or set(raw_ids) != set(initial['control']):
        raise ValueError('Both supplied runs must contain the same twelve participants')
    alias = {raw_id: chr(65 + index) for index, raw_id in enumerate(raw_ids)}
    event_study = json.loads(event_path.read_text(encoding='utf-8'))
    crosswalk = source_crosswalk(export_dir, event_study, raw_ids)
    initialization = {
        run: {str(row['user_id']): row for row in data['persona_initialization.json']}
        for run, data in archives.items()
    }
    participants = []
    numeric_unchanged = True
    for raw_id in raw_ids:
        p, c = initial['profile'][raw_id], initial['control'][raw_id]
        p_meta, c_meta = initialization['profile'][raw_id], initialization['control'][raw_id]
        if {key: val for key, val in p.items() if key != 'background'} != {key: val for key, val in c.items() if key != 'background'}:
            raise ValueError('Initial users differ beyond supplied persona background')
        if p['background'].get('persona_profile') != p_meta['profile'] or p_meta['initial_profile'] != p_meta['profile']:
            raise ValueError('Profile initialization metadata does not agree')
        if c['background'] or c_meta['initial_profile']:
            raise ValueError('Control condition unexpectedly includes an initial profile')
        if {key: val for key, val in p_meta.items() if key != 'initial_profile'} != {key: val for key, val in c_meta.items() if key != 'initial_profile'}:
            raise ValueError('The two initialization files do not describe paired profiles')
        if p_meta['valid_indicator_count'] != len(p_meta['valid_indicators']):
            raise ValueError('Indicator count does not agree with supplied codes')
        if p['age'] is not None or p['region'] != 'unknown':
            raise ValueError('New demographic data require an explicit schema review')
        participants.append({
            'id': alias[raw_id], **crosswalk[raw_id], 'age': None, 'region': None,
            'profile': redact(p_meta['profile'], raw_ids),
            'validIndicatorCount': p_meta['valid_indicator_count'],
            'indicators': [{'id': item['indicator_id'], 'code': item['code']} for item in p_meta['valid_indicators']],
        })
    stimuli, stimulus_alias = [], {}
    for seed, (stimulus_id, title, text) in zip(profile['seeds.json'], STIMULUS_SUMMARIES, strict=True):
        if seed['stimulus_source'] != 'synthetic_news_not_verified_reporting':
            raise ValueError('Unexpected source type for a supplied stimulus')
        stimulus_alias['post:' + seed['id']] = stimulus_id
        stimuli.append({'id': stimulus_id, 'title': title, 'text': text, 'sourceType': seed['stimulus_source'],
                        'sourceHash': sha(seed['text'].encode()), 'at': seed['created_at']})
    seed_text_by_parent = {'post:' + seed['id']: seed['text'] for seed in profile['seeds.json']}
    runs = []
    for run in ('profile', 'control'):
        data = archives[run]
        final = data['final_states.json']
        if set(final) != set(raw_ids):
            raise ValueError('Final states do not match the paired participants')
        expressions, normalized_people = [], []
        for line, row in enumerate(data['generated_expressions.jsonl'], 1):
            if str(row['user_key']) not in alias or row['kind'] != 'comment' or row['text_truncated']:
                raise ValueError('Unexpected generated expression identity, kind or truncation')
            if row['parent_id'] not in stimulus_alias or row['quoted_context'] != {'id': row['parent_id'], 'text': seed_text_by_parent[row['parent_id']]}:
                raise ValueError('A generated comment has an unresolved or mismatching parent')
            expressions.append({
                'id': f'{"P" if run == "profile" else "C"}{line:04d}',
                'participantId': alias[str(row['user_key'])], 'round': row['step'] + 1,
                'at': row['simulation_time'], 'kind': 'comment', 'text': redact(row['text'], raw_ids),
                'textHash': sha(row['text'].encode()), 'stimulusId': stimulus_alias[row['parent_id']], 'sourceLine': line,
            })
        for raw_id in raw_ids:
            person, init = final[raw_id], initial[run][raw_id]
            numeric_unchanged = numeric_unchanged and all(person[field] == init[field] == 0.5 for field in NUMERIC_FIELDS)
            updates, previous = [], init['state_text']
            for update in person['state_updates']:
                if update['previous_state'] != previous:
                    raise ValueError('State checkpoint chain is discontinuous')
                updates.append({
                    'round': update['step'], 'at': update['simulation_time'],
                    'previousState': redact(update['previous_state'], raw_ids),
                    'text': redact(update['state_text'], raw_ids),
                    'stimulusIds': [stimulus_alias[value] for value in update['experience_content_ids']],
                })
                previous = update['state_text']
            if person['state_text'] != previous:
                raise ValueError('Final text differs from last available state checkpoint')
            errors = []
            for error in person['simulation_errors']:
                if error['stage'] != 'interaction' or error['step'] != 12 or error['error_type'] != 'BadRequestError' or 'Range of input length should be [1, 129024]' not in error['error']:
                    raise ValueError('Unexpected run failure must be reviewed before display')
                errors.append({'stage': 'interaction', 'step': 12, 'type': 'BadRequestError',
                               'message': '接口返回 400：输入长度不在允许范围 [1, 129024]。原记录未说明长度单位；此后没有新增状态检查点。'})
            normalized_people.append({
                'id': alias[raw_id], 'initialState': redact(init['state_text'], raw_ids),
                'finalState': redact(person['state_text'], raw_ids), 'updates': updates,
                'errors': errors, 'pendingCount': len(person['pending_experiences']),
            })
        counts = summarize_expressions(expressions)
        error_count = sum(len(person['errors']) for person in normalized_people)
        runs.append({
            'id': run, 'label': '有画像' if run == 'profile' else '无画像', 'usesPersona': run == 'profile',
            'status': 'partial' if error_count or any(person['pendingCount'] for person in normalized_people) else 'complete',
            'participants': normalized_people, 'expressions': expressions,
            'summary': {**counts, 'stateCount': sum(len(person['updates']) for person in normalized_people),
                        'maxExpressionRound': max(row['round'] for row in expressions),
                        'maxStateRound': max(update['round'] for person in normalized_people for update in person['updates']),
                        'errorCount': error_count, 'pendingCount': sum(person['pendingCount'] for person in normalized_people)},
        })
    common_max = min(run['summary']['maxExpressionRound'] for run in runs)
    state_rounds = sorted(set.intersection(*[
        set(update['round'] for update in person['updates']) for run in runs for person in run['participants']
    ]))
    comparison_runs = []
    for run in runs:
        common = [row for row in run['expressions'] if row['round'] <= common_max]
        comparison_runs.append({'runId': run['id'], **summarize_expressions(common),
                                'stateCount': sum(update['round'] in state_rounds for person in run['participants'] for update in person['updates'])})
    # The provided data have one expression per person and round. No synthetic
    # fill is used to hide a missing round in the shorter control run.
    for run in runs:
        expected = {(person['id'], step) for person in run['participants'] for step in range(1, run['summary']['maxExpressionRound'] + 1)}
        actual = [(row['participantId'], row['round']) for row in run['expressions']]
        if set(actual) != expected or len(actual) != len(expected):
            raise ValueError('Missing or duplicated expression in the recorded round grid')
    result = {
        'schemaVersion': 1, 'id': 'concert-persona-comparison-20260915',
        'title': '演唱会争议：有画像与无画像对照',
        'source': {
            'files': manifest,
            'archives': [{'run': run, 'file': path.name, 'sha256': sha(path.read_bytes())} for run, path in [('profile', profile_path), ('control', control_path)]],
            'observationStudyId': event_study['id'],
            'linkage': {'matchedParticipants': len(participants), 'selectedObservationAccounts': event_study['counts']['selectedAccounts'],
                        'annotationRecordsForParticipants': sum(item['sourceAnnotationCount'] for item in participants),
                        'method': '通过来源 users.csv 的显式账号映射，接入事件观察的本地匿名账号；未推断哈希规则。'},
            'limitations': [
                '两份文件是已执行的模型输出。本地操作回放已保存记录，不会调用大模型重新运行。',
                '事件观察样本、合成输入材料与模型生成结果分层保存；后两者不是真实人物的心理观测。',
                '控制组在原接口 interaction step 12 报错，保留 11 轮评论和截至第 10 轮的状态；不得将末尾时间戳当作完成证据。',
                '未提供完整模型版本、采样参数、随机种子、运行提示词、个体曝光排序与同伴互动日志，不能作严格因果归因。',
                '两组 seeds.json 是相同的内容材料，不是用于复现随机性的随机种子。',
                '画像编码缺少完整码本；年龄、地区未提供，画像是模型输入描述，不能作为已验证人格量表。',
                '初始文件和画像初始化元数据支持有画像与无画像之别；控制组元数据中的 profile 文字不等于已注入运行提示词。',
            ],
        },
        'participants': participants, 'stimuli': stimuli, 'runs': runs,
        'comparison': {
            'pairedParticipants': len(participants), 'expressionRounds': [1, common_max], 'stateRounds': state_rounds,
            'runs': comparison_runs,
            'textEqualityRule': '以脱敏前完整评论文本的 SHA256 判断字面完全相同，不去空格、不作语义聚类；重复数 = 总条数 − 不同全文数。',
            'targetMeaning': '目标材料分布依据评论 parent_id，只表示回复了哪条材料，不代表完整曝光或推荐分布。',
            'stateWindowMeaning': '两组仅比较共同已有的第 2、4、6、8、10 轮文本检查点。无画像第 11 轮评论后没有对应的新状态。',
        },
        'quality': {
            'numericStateFieldsUnchanged': numeric_unchanged, 'numericFields': list(NUMERIC_FIELDS),
            'notes': [
                'trust、activity、receptivity、platform_habit 在两组全部参与者的初始与末态均为 0.5，不能画成心态改善曲线。',
                'state_text 是模型生成的文本状态，不是问卷后测或临床、心理量表。',
                '生成内容包含画像中没有的第一人称经历，可能将材料作者的故事写入数字参与者身份；所有个人经历均按生成内容展示，不当作真实背景。',
                '多轮评论存在字面重复，重复比例衡量文本复用，不等于立场多样性、真实性或治理效果。',
                '所有评论直接指向四条输入材料，没有评论直接回复另一条生成评论的可核验链接。',
                '输入材料统一时间戳早于部分文中叙述日期，且包含互相不一致的情节；时间轴只表示模型记录时间。',
                '材料卡使用编辑后的中性摘要；状态和评论仅进行姓名、账号与链接脱敏。指标依据脱敏前原文计算。',
            ],
        },
    }
    serialized = json.dumps(result, ensure_ascii=False)
    if any(raw_id in serialized for raw_id in raw_ids) or 'source_file' in serialized or re.search(r'https?://|[A-Z]:\\', serialized):
        raise ValueError('Public payload unexpectedly contains a source identifier, URL or local path')
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--profile', type=Path, default=DEFAULT_PROFILE)
    parser.add_argument('--control', type=Path, default=DEFAULT_CONTROL)
    parser.add_argument('--export-dir', type=Path, default=DEFAULT_EXPORT)
    parser.add_argument('--event-study', type=Path, default=ROOT / 'data' / 'event-study.json')
    parser.add_argument('--output', type=Path, default=ROOT / 'data' / 'persona-study.json')
    args = parser.parse_args()
    study = build(args.profile, args.control, args.export_dir, args.event_study)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(study, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print(json.dumps({'output': args.output.name, 'participants': len(study['participants']),
                      'runs': [{'id': run['id'], 'status': run['status'], **run['summary']} for run in study['runs']],
                      'common': study['comparison']['runs']}, ensure_ascii=False))


if __name__ == '__main__':
    main()
