"""Offline, descriptive comparisons for none/early/late announcement experiments.

The scores are model assessments, not observed human outcomes. Users in a shared
network are not independent experimental replicates; this module makes no
significance or real-world causal claims.
"""
import csv
import hashlib
import json
import math
from collections import Counter
from pathlib import Path
from statistics import mean

from .core import read_json, read_jsonl, require, write_json


GROUPS = ('none', 'early', 'late')
MEASURES = {'primary': 'assessments', 'supplemental': 'supplemental_assessments'}
NOTICE = 'LLM模拟内的描述性比较；评分不是真实用户测量，同一网络用户不是独立重复实验。'
CONTROLS = (
    'seed', 'network_seed', 'n_users', 'n_steps', 'temperature', 'base_url',
    'synthesis_model', 'simulation_model', 'assessment_model', 'assessment_steps',
    'max_tokens', 'eval_interval', 'assessment_target_only', 'recommendation',
    'recommendation_count', 'candidate_count', 'popularity_weight', 'recency_weight',
    'interest_weight', 'social_weight', 'memory_interval', 'short_memory_chars',
    'long_memory_chars', 'enable_agent_interaction', 'enable_relation_updates',
)


def _canonical(value):
    if isinstance(value, dict):
        return {k: _canonical(v) for k, v in value.items()
                if k not in {'run_id', 'shared_from_run_id', 'shared_from_step', 'copied_from_run_id'}}
    if isinstance(value, list):
        return [_canonical(v) for v in value]
    return value


def _hash(value):
    return hashlib.sha256(json.dumps(_canonical(value), ensure_ascii=False,
                                    sort_keys=True, allow_nan=False).encode('utf-8')).hexdigest()


def _state_hash(state):
    value = dict(state)
    for key in ('edges', 'friends'):
        if key in value:
            value[key] = sorted(value[key])
    return _hash(value)


def _csv(path, rows, fields):
    with Path(path).open('w', encoding='utf-8-sig', newline='') as stream:
        writer = csv.DictWriter(stream, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)


def _mean(values):
    values = [v for v in values if v is not None]
    return mean(values) if values else None


def _records(run, name):
    rows = []
    for folder in sorted((run / 'snapshots').glob('[0-9]*')):
        if folder.is_dir() and folder.name.isdigit():
            path = folder / (name + '.jsonl')
            if path.exists():
                batch = read_jsonl(path)
                for row in batch:
                    require(row.get('step') == int(folder.name), f'{path}: 记录时间步与快照不一致')
                rows.extend(batch)
    return rows


def _score(index, group, measure, uid, item, step):
    key = (group, measure, uid, item, step)
    if key not in index:
        return None, 'missing_record'
    value = index[key]
    return value, 'null' if value is None else 'valid'


def _delta(before, after):
    return after - before if before is not None and after is not None else None


def analyze_announcements(root):
    """Validate a completed triplet and write reproducible comparison artifacts."""
    root = Path(root)
    out = root / 'comparison'
    out.mkdir(parents=True, exist_ok=True)
    write_json(out / 'summary.json', {'valid': False, 'notice': NOTICE,
                                      'reason': '本次分析尚未通过完整性检查；不要使用旧比较表。'})
    errors, configs, states, snapshots = [], {}, {}, {}
    report = {'valid': False, 'notice': NOTICE, 'errors': errors, 'groups': {}, 'shared_prefix': {}}
    for group in GROUPS:
        run = root / group
        needed = [run / 'config.json', run / 'initialization/state.json', run / 'initialization/scale.json']
        missing = [str(p) for p in needed if not p.exists()]
        if missing:
            errors.append(f'{group}: 缺少文件 {missing}')
            continue
        configs[group] = read_json(needed[0])
        states[group] = read_json(needed[1])
        snapshots[group] = {int(p.name): p for p in (run / 'snapshots').glob('[0-9]*')
                            if p.is_dir() and p.name.isdigit()}
        n_steps = configs[group]['n_steps']
        if set(snapshots[group]) != set(range(n_steps + 1)):
            errors.append(f'{group}: 尚未完整完成 0..{n_steps} 的快照')
        for step, folder in snapshots[group].items():
            if not (folder / 'state.json').exists() or read_json(folder / 'state.json').get('step') != step:
                errors.append(f'{group}: 快照 {step} 的状态缺失或时间步错误')
        if configs[group].get('announcement_condition') != group:
            errors.append(f'{group}: announcement_condition 不匹配')
        report['groups'][group] = {
            'initial_state_sha256': _state_hash(states[group]),
            'completed_step': max(snapshots[group], default=-1), 'requested_steps': n_steps,
            'users': len(states[group]['users']),
            'scale_sha256': _hash(read_json(needed[2])),
            'supplemental_scale_sha256': _hash(read_json(run / 'initialization/supplemental_scale.json'))
            if (run / 'initialization/supplemental_scale.json').exists() else None,
        }
    if len(configs) != 3:
        write_json(out / 'pairing_check.json', report)
        raise ValueError('三组比较缺少输入；参见 comparison/pairing_check.json')
    for key in CONTROLS:
        if any(configs[g].get(key) != configs['none'].get(key) for g in GROUPS):
            errors.append(f'组间共同配置不一致: {key}')
    for key in ('initial_state_sha256', 'scale_sha256', 'supplemental_scale_sha256'):
        if len({report['groups'][g][key] for g in GROUPS}) != 1:
            errors.append(f'组间不一致: {key}')
    if configs['none'].get('announcement_schedule'):
        errors.append('none 组不得安排通报')
    schedule = {}
    for group in ('early', 'late'):
        rows = configs[group].get('announcement_schedule') or []
        if len(rows) != 1:
            errors.append(f'{group}: 应恰有一个通报事件')
            continue
        schedule[group] = rows[0]
        step = rows[0].get('step')
        if type(step) is not int or not 1 <= step <= configs[group]['n_steps']:
            errors.append(f'{group}: 通报时间步非法')
            continue
        matched = []
        for prefix in range(step):
            files = [snapshots[g].get(prefix, root / '__missing__') / 'state.json' for g in ('none', group)]
            if all(p.exists() for p in files):
                equal = _state_hash(read_json(files[0])) == _state_hash(read_json(files[1]))
                matched.append(equal)
                if not equal:
                    errors.append(f'{group}: 第 {prefix} 步干预前状态与 none 不一致')
        report['shared_prefix'][group] = {'through_step': step - 1, 'checked_steps': len(matched),
                                          'identical': len(matched) == step and all(matched)}
    if len(schedule) == 2:
        if _hash({k: v for k, v in schedule['early'].items() if k != 'step'}) != _hash(
                {k: v for k, v in schedule['late'].items() if k != 'step'}):
            errors.append('早期与晚期的通报材料或投放方式不一致')
        if not (type(schedule['early'].get('step')) is int and type(schedule['late'].get('step')) is int
                and schedule['early']['step'] < schedule['late']['step']):
            errors.append('早期通报必须早于晚期通报')
        post_id = schedule['early'].get('post', {}).get('post_id')
        if post_id in states['none'].get('posts', {}):
            errors.append('共同初始内容提前包含计划通报')
        for step, folder in snapshots['none'].items():
            path = folder / 'state.json'
            if path.exists() and post_id in read_json(path).get('posts', {}):
                errors.append(f'none 第 {step} 步存在计划通报帖子')
    write_json(out / 'pairing_check.json', report)
    require(not errors, '三组配对检查失败；参见 comparison/pairing_check.json')

    users = sorted(states['none']['users'])
    uid_set = set(users)
    exposure_logs = {g: _records(root / g, 'exposures') for g in GROUPS}
    delivery = []
    for group in GROUPS:
        broadcasts = [r for r in exposure_logs[group] if r.get('source') == 'announcement'
                      or r.get('strategy') == 'broadcast']
        if group == 'none':
            if broadcasts:
                errors.append('none 组存在广播曝光')
            delivery.append(dict(group=group, announcement_id='', release_step=None,
                                 expected_users=0, delivered_users=0, read_users=0,
                                 delivery_rate=None, read_rate_among_delivered=None))
            continue
        event = schedule[group]
        valid = [r for r in broadcasts if r['step'] == event['step']
                 and r.get('announcement_id') == event['announcement_id']
                 and r.get('post_id') == event['post']['post_id']]
        counts = Counter(r['user_id'] for r in valid)
        if len(valid) != len(broadcasts) or set(counts) != uid_set or any(v != 1 for v in counts.values()):
            errors.append(f'{group}: 通报应在指定步向每人恰好送达一次')
        if any(r.get('exposed') is False or r.get('delivered') is False for r in valid):
            errors.append(f'{group}: 广播曝光日志存在未送达记录')
        read_users = {r['user_id'] for r in valid if r.get('browsed') is True}
        if event.get('require_read') and read_users != uid_set:
            errors.append(f'{group}: 必读模式下存在未读用户')
        delivery.append(dict(group=group, announcement_id=event['announcement_id'], release_step=event['step'],
                             expected_users=len(users), delivered_users=len(counts), read_users=len(read_users),
                             delivery_rate=len(counts) / len(users),
                             read_rate_among_delivered=len(read_users) / len(counts) if counts else None))
    write_json(out / 'pairing_check.json', report)
    require(not errors, '广播记录检查失败；参见 comparison/pairing_check.json')

    index, items, observed_steps = {}, set(), {g: set() for g in GROUPS}
    for group in GROUPS:
        for measure, name in MEASURES.items():
            for r in _records(root / group, name):
                require(r['user_id'] in uid_set, '测评用户不属于共同用户池')
                value = r['score']
                require(value is None or (type(value) in (int, float) and math.isfinite(value)), '测评分数必须有限或 null')
                key = (group, measure, r['user_id'], r['item_name'], r['step'])
                require(key not in index, f'重复测评记录: {key}')
                index[key] = value
                items.add((measure, r['item_name']))
                observed_steps[group].add(r['step'])
    require(index, '三组没有测评记录，不能计算比较')
    baseline_step, final_step = schedule['early']['step'] - 1, configs['none']['n_steps']
    for group in GROUPS:
        require({baseline_step, final_step} <= observed_steps[group], f'{group}: 缺少共同基线或终点评估')
        if group != 'none':
            require(schedule[group]['step'] - 1 in observed_steps[group], f'{group}: 缺少通报前一刻测评')
    changes, delta_index, summaries = [], {}, []
    for group in GROUPS:
        for measure, item in sorted(items):
            group_rows = []
            for uid in users:
                before, bs = _score(index, group, measure, uid, item, baseline_step)
                after, fs = _score(index, group, measure, uid, item, final_step)
                change = _delta(before, after)
                row = dict(group=group, user_id=uid, measure=measure, item_name=item,
                           baseline_step=baseline_step, final_step=final_step, baseline=before, final=after,
                           delta=change, baseline_status=bs, final_status=fs)
                group_rows.append(row)
                delta_index[group, measure, item, uid] = change
            changes.extend(group_rows)
            summaries.append(dict(group=group, measure=measure, item_name=item, n_users=len(users),
                                  n_valid=sum(r['delta'] is not None for r in group_rows),
                                  n_valid_baseline=sum(r['baseline'] is not None for r in group_rows),
                                  n_valid_final=sum(r['final'] is not None for r in group_rows),
                                  mean_baseline=_mean(r['baseline'] for r in group_rows),
                                  mean_final=_mean(r['final'] for r in group_rows),
                                  paired_mean_baseline=_mean(r['baseline'] for r in group_rows if r['delta'] is not None),
                                  paired_mean_final=_mean(r['final'] for r in group_rows if r['delta'] is not None),
                                  mean_change=_mean(r['delta'] for r in group_rows)))
    effects, individual_effects = [], []
    for a, b in (('early', 'none'), ('late', 'none'), ('early', 'late')):
        for measure, item in sorted(items):
            pairs = [_delta(delta_index[b, measure, item, uid], delta_index[a, measure, item, uid]) for uid in users]
            for uid, difference in zip(users, pairs):
                individual_effects.append(dict(comparison=a + '_minus_' + b, user_id=uid,
                                               measure=measure, item_name=item,
                                               baseline_step=baseline_step, final_step=final_step,
                                               delta_a=delta_index[a, measure, item, uid],
                                               delta_b=delta_index[b, measure, item, uid],
                                               delta_difference=difference))
            effects.append(dict(comparison=a + '_minus_' + b, measure=measure, item_name=item,
                                baseline_step=baseline_step, final_step=final_step, n_users=len(users),
                                n_complete_users=sum(v is not None for v in pairs), mean_delta_difference=_mean(pairs)))

    # Match time since release, while retaining each condition's own calendar window.
    elapsed = sorted(set.intersection(*[
        {s - schedule[g]['step'] for s in observed_steps[g] & observed_steps['none'] if s >= schedule[g]['step']}
        for g in ('early', 'late')]))
    elapsed_rows, elapsed_effects, window_index = [], [], {}
    for tau in elapsed:
        for group in ('early', 'late'):
            before_step, after_step = schedule[group]['step'] - 1, schedule[group]['step'] + tau
            for measure, item in sorted(items):
                contrasts = []
                for uid in users:
                    before, bs = _score(index, group, measure, uid, item, before_step)
                    after, fs = _score(index, group, measure, uid, item, after_step)
                    control_before, cbs = _score(index, 'none', measure, uid, item, before_step)
                    control_after, cfs = _score(index, 'none', measure, uid, item, after_step)
                    change, control_change = _delta(before, after), _delta(control_before, control_after)
                    contrast = _delta(control_change, change)
                    window_index[tau, group, measure, item, uid] = contrast
                    contrasts.append(contrast)
                    elapsed_rows.append(dict(group=group, elapsed_steps=tau, user_id=uid, measure=measure,
                                             item_name=item, baseline_step=before_step, final_step=after_step,
                                             baseline=before, final=after, delta=change, control_baseline=control_before,
                                             control_final=control_after, control_delta=control_change,
                                             delta_minus_control=contrast, baseline_status=bs, final_status=fs,
                                             control_baseline_status=cbs, control_final_status=cfs))
                elapsed_effects.append(dict(comparison=group + '_minus_none', elapsed_steps=tau,
                                            measure=measure, item_name=item, n_users=len(users),
                                            n_complete_users=sum(v is not None for v in contrasts),
                                            mean_delta_difference=_mean(contrasts)))
        for measure, item in sorted(items):
            contrasts = [_delta(window_index[tau, 'late', measure, item, uid],
                                window_index[tau, 'early', measure, item, uid]) for uid in users]
            elapsed_effects.append(dict(comparison='early_minus_late_control_adjusted', elapsed_steps=tau,
                                        measure=measure, item_name=item, n_users=len(users),
                                        n_complete_users=sum(v is not None for v in contrasts),
                                        mean_delta_difference=_mean(contrasts)))

    activity = []
    for group in GROUPS:
        actions = _records(root / group, 'actions')
        for step in range(final_step + 1):
            current = [r for r in actions if r['step'] == step]
            executed = [r for r in current if r.get('status') == 'executed']
            exposure = [r for r in exposure_logs[group] if r['step'] == step]
            broadcast = [r for r in exposure if r.get('source') == 'announcement' or r.get('strategy') == 'broadcast']
            row = dict(group=group, step=step, n_users=len(users), total_executed=len(executed),
                       rejected_actions=len(current) - len(executed),
                       active_users=len({r['user_id'] for r in executed}), exposures=len(exposure),
                       browsed=sum(r.get('browsed') is True for r in exposure),
                       announcement_deliveries=len(broadcast),
                       announcement_reads=sum(r.get('browsed') is True for r in broadcast))
            for kind in ('post', 'comment', 'reply', 'like', 'repost', 'dm', 'follow', 'unfollow'):
                row[kind] = sum(r.get('action') == kind for r in executed)
            activity.append(row)
    tables = {'individual_changes': changes, 'group_changes': summaries, 'paired_effects': effects,
              'paired_individual_effects': individual_effects,
              'elapsed_individual_changes': elapsed_rows, 'elapsed_effects': elapsed_effects,
              'activity_by_step': activity, 'announcement_delivery': delivery}
    report['valid'] = True
    write_json(out / 'pairing_check.json', report)
    for name, rows in tables.items():
        # If no common elapsed endpoint exists, keep an explicit empty table.
        fields = list(rows[0]) if rows else ['comparison', 'elapsed_steps', 'measure', 'item_name', 'n_complete_users']
        _csv(out / (name + '.csv'), rows, fields)
    summary = dict(valid=True, notice=NOTICE, seed=configs['none']['seed'], n_users=len(users),
                   completed_steps=final_step, common_baseline_step=baseline_step,
                   release_steps={g: schedule[g]['step'] for g in ('early', 'late')},
                   equal_elapsed_steps=elapsed, announcement_delivery=delivery,
                   item_count=len(items), comparisons=effects,
                   interpretation={'delta': '后测减前测，方向依各题含义解释，不跨题合成总分。',
                                   'missing': 'null或缺少记录不当作0，配对差异仅纳入所需分数完整的用户。',
                                   'elapsed': '同发布后间隔使用各自发布前测，并减去none组相同时窗的变化；两个条件仍处于不同日程。',
                                   'inference': '无显著性检验；多seed应作为网络模拟重复，非把同网络用户视为独立实验。'})
    write_json(out / 'summary.json', summary)
    return summary
