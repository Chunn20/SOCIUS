"""Local platform API over committed SocialSim files and isolated worker processes."""
from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timezone
import copy
import hashlib
import importlib.util
import json
import math
import os
from pathlib import Path
import re
import statistics
import subprocess
import sys
import threading
import uuid
from urllib.parse import urlsplit

from .core import read_json, read_jsonl, write_json, write_jsonl, ScaleLoader, SocialGraph

ACTIONS = ('like', 'comment', 'repost', 'post', 'reply', 'dm', 'follow', 'unfollow')
TABLES = ('actions', 'exposures', 'posts', 'comments', 'messages', 'relations', 'memories', 'assessments', 'inputs')
ACTIVE = {'queued', 'initializing', 'running', 'analyzing'}
GROUPS = ('none', 'early', 'late')
CSV_FIELDS = dict(
    individual_scores=['run_id', 'user_id', 'step', 'item_name', 'score', 'score_description', 'reason', 'model', 'record_id', 'baseline_score', 'delta_from_baseline', 'initial_item_score', 'final_delta_from_baseline'],
    aggregate_by_item=['step', 'item_name', 'valid_count', 'coverage', 'mean_score', 'std_score', 'mean_delta', 'std_delta', 'paired_count'] + [field for i in range(1, 6) for field in ('count_' + str(i), 'proportion_' + str(i))],
    summary_overall=['run_id', 'n_users', 'completed_steps', 'requested_steps', 'recommendation_exposures', 'recommendation_browsed', 'all_messages_browsed', 'assessment_rows', 'valid_assessments', 'assessment_coverage', 'total_interactions', 'rejected_actions', 'follow_changes', *ACTIONS, 'average_interactions_per_user'],
    activity_by_step=['step', *ACTIONS, 'exposures', 'browsed', 'average_interactions_per_user'])


class PlatformError(ValueError):
    def __init__(self, message, status=400, code='invalid_request'):
        super().__init__(message)
        self.status, self.code, self.message = status, code, message


def require(condition, message, status=400):
    if not condition:
        raise PlatformError(message, status)


def now():
    return datetime.now(timezone.utc).isoformat()


def rows(path):
    return read_jsonl(path) if path.is_file() else []


def values(data):
    return list(data.values()) if isinstance(data, dict) else list(data or [])


def metrics(run):
    """Statistics from committed records; nulls and baseline-only items stay distinct."""
    measured = run['assessments']
    n = sum(bool(u.get('scenario_state')) for u in run['users']) if run['config'].get('assessment_target_only') else len(run['users'])
    baseline = {(r['user_id'], r['item_name']): r['score'] for r in measured if r['step'] == 0}
    last = max((r['step'] for r in measured), default=None)
    final = {(r['user_id'], r['item_name']): r['score'] for r in measured if r['step'] == last}
    baseline_only = {i['name'] for i in run['scale']['items'] if i.get('timepoints') == ['T0']}
    individual, grouped = [], defaultdict(list)
    for record in measured:
        r = dict(record)
        key = r['user_id'], r['item_name']
        before, after = baseline.get(key), final.get(key)
        paired = before is not None and r['score'] is not None and r['item_name'] not in baseline_only
        r.update(baseline_score=before, delta_from_baseline=r['score'] - before if paired else None,
                 final_delta_from_baseline=after - before if before is not None and after is not None and r['item_name'] not in baseline_only else None)
        individual.append(r)
        grouped[r['step'], r['item_name']].append(r)
    mean = lambda xs: statistics.mean(xs) if xs else None
    sd = lambda xs: statistics.stdev(xs) if len(xs) > 1 else None
    aggregate = []
    for (step, item), group in sorted(grouped.items()):
        scores = [r['score'] for r in group if r['score'] is not None]
        delta = [r['delta_from_baseline'] for r in group if r['delta_from_baseline'] is not None]
        row = dict(step=step, item_name=item, valid_count=len(scores), coverage=len(scores) / n if n else 0,
                   mean_score=mean(scores), std_score=sd(scores), mean_delta=mean(delta), std_delta=sd(delta), paired_count=len(delta))
        for score in range(1, 6):
            row['count_' + str(score)] = scores.count(score)
            row['proportion_' + str(score)] = scores.count(score) / len(scores) if scores else None
        aggregate.append(row)
    logs = {key: [row for frame in run['frames'] for row in frame[key]] for key in TABLES}
    actions = [r for r in logs['actions'] if r.get('status') == 'executed']
    valid_count = sum(r['score'] is not None for r in measured)
    summary = dict(run_id=run['id'], n_users=len(run['users']), n_assessment_targets=n,
                   completed_steps=run['completedSteps'], requested_steps=run['config']['n_steps'],
                   recommendation_exposures=len(logs['exposures']), recommendation_browsed=sum(bool(r.get('browsed')) for r in logs['exposures']),
                   all_messages_browsed=sum(bool(r.get('browsed')) for r in logs['inputs']), assessment_rows=len(measured),
                   valid_assessments=valid_count, assessment_coverage=valid_count / len(measured) if measured else None,
                   total_interactions=len(actions), rejected_actions=len(logs['actions']) - len(actions), follow_changes=len(logs['relations']),
                   average_interactions_per_user=len(actions) / len(run['users']) if run['users'] else 0,
                   **{key: sum(r.get('action') == key for r in actions) for key in ACTIONS})
    activity = []
    for frame in run['frames']:
        if frame['step'] == 0:
            continue
        executed = [r for r in frame['actions'] if r.get('status') == 'executed']
        activity.append(dict(step=frame['step'], exposures=len(frame['exposures']), browsed=sum(bool(r.get('browsed')) for r in frame['exposures']),
                             average_interactions_per_user=len(executed) / len(run['users']) if run['users'] else 0,
                             **{key: sum(r.get('action') == key for r in executed) for key in ACTIONS}))
    return dict(individual_scores=individual, aggregate_by_item=aggregate, summary_overall=[summary], activity_by_step=activity)


class RunService:
    def __init__(self, project, frontend, results=None):
        self.project, self.frontend = Path(project).resolve(), Path(frontend).resolve()
        self.results = Path(results or self.project / 'results').resolve()
        self.store = self.results / '.platform'
        self.lock = threading.RLock()
        self.cache = {}

    def environment(self):
        env = dict(os.environ)
        path = self.project / '.env'
        if path.is_file():
            for line in path.read_text().splitlines():
                if line.strip() and not line.lstrip().startswith('#') and '=' in line:
                    key, value = line.split('=', 1)
                    if key.strip() == 'OPENAI_API_KEY':
                        env.setdefault('OPENAI_API_KEY', value.strip().strip('\"\''))
        return env

    def clean(self, value):
        key = self.environment().get('OPENAI_API_KEY', '')
        def scrub(item):
            if isinstance(item, dict):
                return {k: scrub(v) for k, v in item.items() if k.lower() not in {'api_key', 'openai_api_key', 'authorization', 'password', 'cookie', 'access_token'}}
            if isinstance(item, list):
                return [scrub(v) for v in item]
            if isinstance(item, str) and key:
                return item.replace(key, '[REDACTED]')
            if isinstance(item, float) and not math.isfinite(item):
                return None
            return item
        return scrub(value)

    def catalog(self):
        catalog = read_json(self.frontend / 'socialsim/catalog.json')
        defaults = read_json(self.project / 'configs/default.json')
        catalog['defaults'].update({k: v for k, v in defaults.items() if k in catalog['defaults']})
        from .questionnaire import load_question_bank
        for sid, filename in (('job', 'job_likert_with_demographic.json'), ('dibao', 'dibao_likert_with_demographic.json')):
            scale = read_json(self.project / 'metrics' / filename)
            question = load_question_bank(self.project / ('metrics/job_likert_with_demographic.json' if sid == 'job' else 'metrics/' + filename)).data
            catalog['scales'][sid].update(items=question['items'], demographic=scale['demographic'], metadata=question.get('metadata', {}))
        catalog.update(actions=list(ACTIONS), actionLabels=dict(zip(ACTIONS, ('点赞', '评论', '转发', '发帖', '回复', '私信', '关注', '取关'))),
                       logTables=list(TABLES), mode='remote', capabilities=dict(liveModel=True, naturalLanguageParser=False, pause=False, stop=False, jiangxi=True))
        # Keep the exact export columns consumed by the existing frontend.
        catalog['csvFields'] = copy.deepcopy(CSV_FIELDS)
        return self.clean(catalog)

    def job_files(self):
        return sorted(self.store.glob('jobs/*.json')) if self.store.is_dir() else []

    def job_status(self, job, file):
        if job['status'] not in ACTIVE:
            return job['status']
        pidfile = file.with_suffix('.pid')
        try:
            os.kill(int(pidfile.read_text()), 0)
            return job['status']
        except (OSError, ValueError):
            return 'interrupted'

    def records(self):
        result, owned = {}, set()
        for file in self.job_files():
            job = read_json(file)
            job['status'] = self.job_status(job, file)
            root = Path(job['root'])
            require(root.resolve().is_relative_to(self.results), '运行目录越界')
            if job['kind'] == 'jiangxi':
                for group in GROUPS:
                    path = root / group
                    owned.add(path)
                    result[job['id'] + '__' + group] = (path, job, group)
            else:
                owned.add(root)
                result[job['id']] = (root, job, None)
        if self.results.is_dir():
            for init in sorted(self.results.rglob('initialization/state.json')):
                root = init.parent.parent
                if root in owned or root.name == 'shared' or '.platform' in root.relative_to(self.results).parts:
                    continue
                if not (root / 'config.json').is_file() or not root.resolve().is_relative_to(self.results):
                    continue
                key = 'saved_' + hashlib.sha256(str(root.relative_to(self.results)).encode()).hexdigest()[:16]
                result[key] = (root, None, None)
        return result

    def find(self, key):
        record = self.records().get(key)
        require(record is not None, '未找到运行记录', 404)
        return record

    def view(self, key):
        root, job, group = self.find(key)
        config = read_json(root / 'config.json') if (root / 'config.json').is_file() else copy.deepcopy(job['config'])
        init = root / 'initialization'
        folders = [p for p in sorted((root / 'snapshots').glob('[0-9]*')) if re.fullmatch(r'\d{6}', p.name) and (p / 'state.json').is_file()]
        # CLI pool reuse copies several files before publishing t0. Hide that partial copy.
        ready = bool(folders) or not job or job['status'] not in ACTIVE
        initial = read_json(init / 'state.json') if ready and (init / 'state.json').is_file() else dict(users={}, posts={}, comments={}, edges=[], friends=[])
        job_log = self.store / 'jobs' / (job['id'] + '.log') if job else None
        log_stamp = job_log.stat().st_mtime_ns if job_log and job_log.is_file() else 0
        revision = (tuple((str(p), (p / 'state.json').stat().st_mtime_ns) for p in folders),
                    (root / 'config.json').stat().st_mtime_ns if (root / 'config.json').exists() else 0,
                    (init / 'state.json').stat().st_mtime_ns if (init / 'state.json').exists() else 0,
                    json.dumps(job, sort_keys=True) if job else '', log_stamp)
        if self.cache.get(key, (None,))[0] == revision:
            return self.cache[key][1]
        scale_path = init / ('assessment_scale.json' if (init / 'assessment_scale.json').is_file() else 'scale.json')
        scale = read_json(scale_path) if ready and scale_path.is_file() else self.catalog()['scales'].get(job.get('scaleId', 'job'), self.catalog()['scales']['dibao'])
        scale = copy.deepcopy(scale)
        if ready and (init / 'scale.json').is_file():
            scale['demographic'] = read_json(init / 'scale.json').get('demographic', {})
        if ready and (init / 'supplemental_scale.json').is_file():
            scale['items'] += read_json(init / 'supplemental_scale.json')['items']
        frames = []
        for folder in folders:
            frame = dict(step=int(folder.name), state=read_json(folder / 'state.json'), **{t: rows(folder / (t + '.jsonl')) for t in TABLES})
            frame['primary_assessments'] = frame['assessments']
            frame['supplemental_assessments'] = rows(folder / 'supplemental_assessments.jsonl')
            frame['assessments'] = frame['assessments'] + frame['supplemental_assessments']
            frames.append(frame)
        state = frames[-1]['state'] if frames else initial
        completed = frames[-1]['step'] if frames else 0
        status = job['status'] if job else ('completed' if frames and completed >= config['n_steps'] else 'partial' if frames else 'initialized')
        if not job and not (init / 'assessment_scale.json').is_file():
            can_resume = False
        else:
            can_resume = not group and bool(frames)
        case_can_resume = bool(group) and (root.parent / 'shared/initialization/state.json').is_file()
        case_id = 'jiangxi' if group or config.get('announcement_condition') else (job.get('scaleId', 'job') if job else 'job' if {i['name'] for i in scale['items']} == {i['name'] for i in self.catalog()['scales']['job']['items']} else 'dibao')
        scale.setdefault('id', case_id)
        scale.setdefault('name', {'job': '就业议题通用量表', 'dibao': '消费、社会分配与网络互动', 'jiangxi': '江西案例 · 13＋4项测评'}[case_id])
        result = dict(id=key, label=(job.get('label') if job else config.get('run_id', root.name)) + ((' · ' + dict(none='无通报', early='早期通报', late='晚期通报')[group]) if group else ''),
                      mode='remote', caseId=case_id, groupId=group, scaleId='jiangxi' if case_id == 'jiangxi' else case_id,
                      scale=scale, config=config, status=status, completedSteps=completed, initialState=initial,
                      users=values(state.get('users')), posts=values(state.get('posts')), comments=values(state.get('comments')),
                      edges=state.get('edges', []), friends=state.get('friends', []), frames=frames,
                      assessments=[r for frame in frames for r in frame['assessments']],
                      lastAssessmentStep=max((f['step'] for f in frames if f['assessments']), default=None),
                      poolId=hashlib.sha256(json.dumps({k: initial.get(k) for k in ('users', 'posts', 'comments', 'edges', 'friends')}, ensure_ascii=False, sort_keys=True).encode()).hexdigest() if initial.get('users') else None,
                      createdAt=job['createdAt'] if job else datetime.fromtimestamp((root / 'config.json').stat().st_mtime, timezone.utc).isoformat(),
                      provenance='本地 SocialSim 引擎记录；仅展示已原子提交的快照，模型评分不是真实受访者观测。',
                      sourceRunId=config.get('run_id', root.name), revision=str(revision), error=job.get('error') if job else None,
                      capabilities=dict(resume=(can_resume or case_can_resume) and status not in ACTIVE, analyze=bool(frames) and status not in ACTIVE, extend=not group and can_resume, pause=False, stop=False))
        result['metrics'] = metrics(result)
        if job_log and job_log.is_file():
            with job_log.open('rb') as stream:
                stream.seek(max(0, job_log.stat().st_size - 8192))
                result['progress'] = stream.read().decode('utf-8', errors='replace').splitlines()[-12:]
        result['llmCalls'] = []
        if (root / 'llm_calls.jsonl').is_file():
            for line in (root / 'llm_calls.jsonl').read_text().splitlines():
                try:
                    call = json.loads(line)
                except ValueError:
                    continue  # The active worker may be appending its last audit row.
                result['llmCalls'].append({k: v for k, v in call.items() if k not in {'messages', 'response'}})
        if group:
            result['experimentId'] = job['id']
            result['comparisonUrl'] = '/api/v1/runs/' + key + '/comparison'
        result = self.clean(result)
        self.cache[key] = revision, result
        return result

    def validate_config(self, config):
        from .__main__ import validate
        validate(config)
        require(type(config['seed']) is int and type(config['age_min']) is int and type(config['age_max']) is int, '种子与年龄必须为整数')
        require(config['n_influencers'] <= config['n_users'], '意见领袖人数不能超过总人数')
        require(type(config['temperature']) in (int, float) and 0 <= config['temperature'] <= 2, '温度须为0至2')
        for key in ('base_url', 'synthesis_model', 'simulation_model'):
            require(isinstance(config[key], str) and config[key].strip(), key + '不能为空')
        require(urlsplit(config['base_url']).scheme in {'http', 'https'} and bool(urlsplit(config['base_url']).hostname), '模型地址须为有效http(s)地址')
        for key in ('plot_items', 'plot_users'):
            require(isinstance(config[key], list) and all(isinstance(x, str) for x in config[key]), key + '须为字符串数组')
        require(type(config['save_prompts']) is bool, 'save_prompts须为布尔值')
        require(isinstance(config['content_fields'], dict) and all(isinstance(v, str) for v in config['content_fields'].values()), '内容列名映射无效')

    def create(self, body):
        require(isinstance(body, dict), '请求须为JSON对象')
        require(bool(self.environment().get('OPENAI_API_KEY', '').strip()), '请先在项目 .env 配置 OPENAI_API_KEY；密钥仅由后端读取')
        missing = [m for m in ('openai', 'pandas', 'matplotlib') if importlib.util.find_spec(m) is None]
        require(not missing, '当前Python环境缺少依赖：' + ', '.join(missing))
        with self.lock:
            require(not any(read_json(f)['status'] in ACTIVE and self.job_status(read_json(f), f) in ACTIVE for f in self.job_files()), '已有任务正在运行，请等待完成后再提交', 409)
            ident = body.get('runId') or 'platform_' + datetime.now().strftime('%Y%m%d_%H%M%S_') + uuid.uuid4().hex[:6]
            require(isinstance(ident, str) and re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_-]{0,63}', ident), '运行ID须为1至64位字母、数字、下划线或短横线')
            require(ident not in {'jiangxi_none', 'jiangxi_early', 'jiangxi_late'}, '此ID保留给原江西归档，请使用新的运行ID')
            operation = body.get('operation', 'run')
            require(operation in {'init', 'run'}, 'operation须为init或run')
            output = body.get('outputDir') or 'platform'
            require(isinstance(output, str) and not Path(output).is_absolute() and '..' not in Path(output).parts, '输出目录须为results内的相对路径')
            parts = Path(output).parts
            if parts and parts[0] == 'results':
                parts = parts[1:]
            parent = self.results.joinpath(*parts)
            require(parent.resolve().is_relative_to(self.results) and '.platform' not in parts, '输出目录越界')
            root = parent / ident
            require(not root.exists() and not (self.store / 'jobs' / (ident + '.json')).exists() and ident not in self.records(), '运行ID或目录已存在，禁止覆盖', 409)
            defaults = read_json(self.project / 'configs/default.json')
            override = body.get('config', {})
            require(isinstance(override, dict) and set(override) <= set(self.catalog()['defaults']), '配置含未知字段；文件路径与密钥由后端管理')
            config = {**defaults, **override}
            kind = 'jiangxi' if body.get('caseId') == 'jiangxi' else 'generic'
            inputs = self.store / 'inputs' / ident
            job = dict(id=ident, kind=kind, root=str(root), project=str(self.project), status='queued', operation=operation,
                       createdAt=now(), label=body.get('label') or ident, config=config, scaleId=body.get('scaleId', 'job'))
            require(isinstance(job['label'], str) and 0 < len(job['label']) <= 200, '任务名称须为1至200字')
            if kind == 'jiangxi':
                require(not any(ident + '__' + group in self.records() for group in GROUPS), '三组运行ID与已有记录冲突', 409)
                require(operation == 'run', '江西案例通过共享材料一次运行三组')
                from scripts.run_jiangxi_timing import load_config
                preset = body.get('preset', 'smoke')
                require(preset in {'smoke', 'full'}, '江西预设须为smoke或full')
                c, settings = load_config(preset, override.get('seed'))
                allowed = ('base_url', 'synthesis_model', 'simulation_model', 'assessment_model', 'temperature', 'max_tokens',
                           'concurrency', 'timeout', 'retries', 'save_prompts', 'n_users', 'n_steps',
                           'recommendation', 'recommendation_count', 'candidate_count', 'follow_probability',
                           'social_weight', 'memory_interval')
                c.update({k: config[k] for k in allowed if k in override or k in ('base_url', 'synthesis_model', 'simulation_model')})
                c['assessment_model'] = override.get('assessment_model') or c['simulation_model']
                req_settings = body.get('settings') or {}
                if 'early_step' in req_settings:
                    settings['early_step'] = int(req_settings['early_step'])
                if 'late_step' in req_settings:
                    settings['late_step'] = int(req_settings['late_step'])
                c['assessment_steps'] = sorted({0, settings['early_step'] - 1, settings['early_step'],
                                                settings['late_step'] - 1, settings['late_step'],
                                                c['n_steps'] - 1, c['n_steps']})
                sid = body.get('scaleId') or 'jiangxi'
                if sid in {'job', 'dibao'}:
                    sp = str(self.project / 'metrics' / (sid + '_likert_with_demographic.json'))
                    c['scale_path'] = sp
                    c['assessment_scale_path'] = sp
                    c['supplemental_scale_path'] = None
                job.update(config=c, settings=settings, scaleId=sid, preset=preset)
            else:
                sid = job['scaleId']
                require(sid in {'job', 'dibao'}, '未知量表')
                config.update(scale_path=str(self.project / 'metrics' / (sid + '_likert_with_demographic.json')),
                              assessment_scale_path=str(self.project / ('metrics/job_likert_with_demographic.json' if sid == 'job' else 'metrics/dibao_likert_with_demographic.json')),
                              run_id=ident, users_path=None, profiles_path=None, factorial_condition=None, intervention_posts_path=None)
                initial = body.get('initialState')
                require(not (initial and body.get('content')), '复用初始池时不能同时替换内容')
                if isinstance(initial, str):
                    source, _, _ = self.find(initial)
                    source_config = read_json(source / 'config.json')
                    source = source / 'initialization'
                    require((source / 'state.json').is_file(), '初始池尚未生成')
                    require((source / 'assessment_scale.json').is_file() and
                            read_json(source / 'assessment_scale.json')['items'] == read_json(config['assessment_scale_path'])['items'], '复用初始池的测评题库不一致')
                    config['scale_path'] = str(source / 'scale.json')
                    for name in ('assessment_target_only', 'intervention_post_ids', 'factorial_condition'):
                        if name in source_config:
                            config[name] = source_config[name]
                    job['initialState'] = str(source)
                    state = read_json(source / 'state.json')
                elif initial is not None:
                    require(isinstance(initial, dict) and isinstance(initial.get('users'), dict) and bool(initial['users']), '初始状态须包含非空users对象')
                    state = copy.deepcopy(initial)
                    scale = ScaleLoader.load(config['scale_path'])
                    for uid, user in state['users'].items():
                        scale.user(user)
                        require(user.get('user_id') == uid and isinstance(user.get('profile'), str) and user['profile'].strip(), '初始用户ID或画像无效')
                        require(user.get('role') in {'普通青年', '意见领袖'}, '用户角色无效')
                        require(all(k in user for k in ('short_term_memory', 'long_term_memory', 'history', 'recommended_post_ids')), '初始用户状态不完整')
                    SocialGraph(state['users'], state.get('edges', []))
                    require(state.get('step', 0) == 0 and not state.get('posts') and not state.get('comments'), '对象初始池须为t0且无帖子/评论；带内容的初始池请引用已有运行ID')
                    state.update(step=0, posts={}, comments={}, edges=state.get('edges', []), friends=SocialGraph(state['users'], state.get('edges', [])).friend_pairs(), pending={}, messages={})
                    job['initialObject'] = state
                    job['initialState'] = str(inputs / 'pool')
                if initial is not None:
                    config.update(n_users=len(state['users']), n_influencers=sum(u['role'] == '意见领袖' for u in state['users'].values()), initial_state=job['initialState'])
                    if config['plot_users'] == ['user_0001'] and 'user_0001' not in state['users']:
                        targets = [u for u in state['users'].values() if not config.get('assessment_target_only') or u.get('scenario_state')]
                        config['plot_users'] = [targets[0]['user_id']] if targets else []
                if body.get('content') is not None:
                    content = body['content']
                    content = content.get('rows') if isinstance(content, dict) else content
                    require(isinstance(content, list) and bool(content) and all(isinstance(r, dict) for r in content), '内容须为非空记录数组')
                    canonical = [{config['content_fields'].get(k, k): v for k, v in r.items()} for r in content]
                    require(all(isinstance(r.get('text'), str) and r['text'].strip() for r in canonical), '内容正文须为非空字符串')
                    job['content'] = content
                    config['content_path'] = str(inputs / 'content.jsonl')
                config['assessment_model'] = config.get('assessment_model') or config['simulation_model']
                config['scale_sha256'] = ScaleLoader.load(config['scale_path']).fingerprint
                self.validate_config(config)
            file = self.store / 'jobs' / (ident + '.json')
            write_json(file, job)
            self.launch(file)
            return self.view(ident + '__none' if kind == 'jiangxi' else ident)

    def launch(self, file):
        env = self.environment()
        env.setdefault('MPLCONFIGDIR', str(self.store / 'matplotlib'))
        log = file.with_suffix('.log')
        with log.open('ab') as stream:
            process = subprocess.Popen([sys.executable, '-u', '-m', 'socialsim.platform_worker', str(file)], cwd=self.project,
                                       env=env, stdin=subprocess.DEVNULL, stdout=stream, stderr=stream, start_new_session=True)
        file.with_suffix('.pid').write_text(str(process.pid))

    def operate(self, key, operation, body):
        with self.lock:
            root, job, group = self.find(key)
            view = self.view(key)
            require(view['status'] not in ACTIVE, '任务仍在运行', 409)
            require(view['capabilities'][operation], '此运行不支持该操作')
            if job is None:
                ident = 'managed_' + uuid.uuid4().hex[:12]
                job = dict(id=ident, kind='generic', root=str(root), project=str(self.project), config=view['config'],
                           scaleId=view['scaleId'], label=view['label'], createdAt=view['createdAt'])
                # Use the existing stable discovery ID when adopting a CLI run.
                job['id'] = key
            total = body.get('n_steps', job['config']['n_steps'])
            require(type(total) is int and total >= job['config']['n_steps'], '新的总步数不能缩短实验')
            require(not group or total == job['config']['n_steps'], '江西三组恢复须保持原步数；改变参数请新建实验')
            require(not any(self.job_status(read_json(f), f) in ACTIVE for f in self.job_files()), '已有任务正在运行', 409)
            if operation == 'resume':
                require(bool(self.environment().get('OPENAI_API_KEY')), '请先配置服务端API密钥')
            job.update(status='queued', operation=operation, requestedSteps=total, error=None)
            file = self.store / 'jobs' / (job['id'] + '.json')
            write_json(file, job)
            self.launch(file)
            return self.view(key)

    def dispatch(self, method, parts, body=None):
        if method in {'GET', 'HEAD'}:
            if parts == ['health']:
                return 200, dict(status='ok', engine_version='socialsim-local-1', modelConfigured=bool(self.environment().get('OPENAI_API_KEY')), capabilities=self.catalog()['capabilities'])
            if parts == ['catalog']:
                return 200, self.catalog()
            if parts == ['runs']:
                # The selectors and comparison use full statistics, not every frame's state.
                return 200, [{**self.view(key), 'frames': [], 'llmCalls': []} for key in self.records()]
            if len(parts) == 2 and parts[0] == 'runs':
                return 200, self.view(parts[1])
            if len(parts) == 3 and parts[0] == 'runs' and parts[2] == 'comparison':
                _, job, group = self.find(parts[1])
                require(group and job, '此运行没有江西三组比较')
                root = Path(job['root']) / 'comparison'
                report = read_json(root / 'summary.json') if (root / 'summary.json').is_file() else dict(valid=False, reason='三组尚未完成')
                import csv
                tables = {}
                if report.get('valid'):
                    for path in root.glob('*.csv'):
                        with path.open(encoding='utf-8-sig') as stream:
                            tables[path.stem] = list(csv.DictReader(stream))
                return 200, dict(summary=report, tables=tables, pairing=read_json(root / 'pairing_check.json') if (root / 'pairing_check.json').is_file() else None)
            if parts[:2] == ['jiangxi', 'archive']:
                rel = Path(*parts[2:])
                base = self.frontend / 'cases/jiangxi'
                path = base / rel
                require(path.resolve().is_relative_to(base.resolve()) and path.suffix == '.json' and path.is_file(), '案例资源不存在', 404)
                return 200, read_json(path)
        if method == 'POST':
            if parts == ['runs']:
                return 202, self.create(body)
            if len(parts) == 3 and parts[0] == 'runs' and parts[2] in {'resume', 'analyze'}:
                require(isinstance(body, dict), '请求须为JSON对象')
                return 202, self.operate(parts[1], parts[2], body)
        raise PlatformError('接口不存在或不支持此方法', 404, 'not_found')
