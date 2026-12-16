"""Paired none/early/late announcement runs, including identical pre-treatment histories."""
from __future__ import annotations

import copy
import hashlib
import json
from pathlib import Path
import shutil

from .core import ScaleLoader, read_json, read_jsonl, require, write_json, write_jsonl
from .jiangxi_runtime import initialize, SimulationEngine
from .progress import progress


def signature(data):
    return hashlib.sha256(json.dumps(data, sort_keys=True, ensure_ascii=False).encode('utf-8')).hexdigest()


def announcement_post(source):
    # This is the authority named in the reproduced document, not the Weibo reposter.
    return dict(post_id='jiangxi_official_20260907', author_id='external_jiangxi_official_source',
                text=source['text'], topic='江西低保事件情况通报', emotion='中性',
                comparison_type='无', support_type='信息支持', author_type='官方通报（据来源转引）',
                source_url=source['source_url'], source_created_at=source['published_at'],
                provenance_note=source['provenance_note'], official_source_name=source['official_source_name'])


def group_config(config, settings, group, source, experiment_id):
    c = copy.deepcopy(config)
    c['announcement_condition'] = group
    c['run_id'] = experiment_id + '_' + group
    c['announcement_schedule'] = []
    if group != 'none':
        c['announcement_schedule'] = [dict(announcement_id='official_20260907',
            step=settings[group + '_step'], post=announcement_post(source),
            delivery='all', require_read=settings.get('require_read', False))]
    return c


def copy_initialization(source, target):
    """Copy only a completed initialization, never overwrite an existing run."""
    source, target = Path(source), Path(target)
    require((source / 'state.json').is_file(), '共享初始化尚未完成')
    if target.exists():
        require(read_json(target / 'state.json') == read_json(source / 'state.json'), '已有初始状态与共享状态不一致')
        return
    staged = target.parent / ('.' + target.name + '.copying')
    # A stopped copy is safe to refresh: every item comes from this named source.
    shutil.copytree(source, staged, dirs_exist_ok=True)
    staged.rename(target)


def copy_prefix(source, target, through, run_id):
    """Clone committed control history, changing log ownership but not simulation state."""
    source, target = Path(source), Path(target)
    target.mkdir(parents=True, exist_ok=True)
    for step in range(through + 1):
        origin, dest = source / f'{step:06d}', target / f'{step:06d}'
        require((origin / 'state.json').is_file(), '对照组共享前缀尚未完成')
        if dest.exists():
            require(read_json(dest / 'state.json') == read_json(origin / 'state.json'), '共享前缀状态不一致')
            continue
        staged = target / f'.copying-{step:06d}'
        staged.mkdir(exist_ok=True)
        for p in origin.iterdir():
            if p.suffix == '.jsonl':
                rows = read_jsonl(p)
                for row in rows:
                    row['shared_from_run_id'] = row.get('run_id')
                    row['run_id'] = run_id
                write_jsonl(staged / p.name, rows)
            elif p.is_file():
                shutil.copyfile(p, staged / p.name)
        staged.rename(dest)
    write_json(target.parent / 'shared_prefix.json', dict(source=str(source.parent.resolve()), through_step=through))


async def run_experiment(config, settings, root, material_manifest, *, resume=False, client_factory=None, plots=True):
    root = Path(root).resolve()
    from .announcements import validate_announcement_config, validate_assessment_steps
    from .announcement_analysis import analyze_announcements
    analyze = None
    if plots:
        from .analysis import analyze
    if client_factory is None:
        from .llm import LLMClient
        client_factory = LLMClient
    require(not root.exists() or resume, '实验目录已存在；恢复请使用相同配置和 --resume')
    experiment_id = root.name
    source = read_json(material_manifest['announcement_path'])
    groups = {g: group_config(config, settings, g, source, experiment_id) for g in ('none', 'early', 'late')}
    for c in groups.values():
        validate_announcement_config(c)
        validate_assessment_steps(c)
    contract = dict(schema_version=1, config=config, settings=settings, materials=material_manifest,
                    experiment_id=experiment_id, source_announcement=source,
                    strategy='none runs first; early and late fork its committed pre-announcement history')
    if root.exists():
        require((root / 'experiment.json').is_file() and read_json(root / 'experiment.json') == contract,
                '恢复配置或材料与原实验不一致；请使用新的实验ID')
    else:
        root.mkdir(parents=True)
        write_json(root / 'experiment.json', contract)
    # Freeze both source materials for inspection; the announcement is not in any agent state yet.
    (root / 'materials').mkdir(exist_ok=True)
    pinned = [('background.jsonl', material_manifest['background_path']), ('announcement_source.json', material_manifest['announcement_path'])]
    if config.get('users_path'):
        pinned.append(('users.jsonl', config['users_path']))
    for filename, src in pinned:
        target = root / 'materials' / filename
        blob = Path(src).read_bytes()
        require(not target.exists() or target.read_bytes() == blob, '已有实验材料发生变化')
        if not target.exists(): target.write_bytes(blob)
    shared = root / 'shared'
    shared.mkdir(exist_ok=True)
    shared_c = copy.deepcopy(groups['none'])
    shared_c['run_id'] = experiment_id + '_shared'
    shared_c['content_path'] = str(root / 'materials/background.jsonl')
    if config.get('users_path'):
        shared_c['users_path'] = str(root / 'materials/users.jsonl')
    if not (shared / 'initialization/state.json').exists():
        progress('生成三组共用的用户、画像、内容与关系网络（仅一次）')
        write_json(shared / 'config.json', shared_c)
        client = client_factory(shared_c, shared)
        try:
            await initialize(shared_c, client, shared)
        finally:
            await client.close()
    initial = read_json(shared / 'initialization/state.json')
    require(initial['step'] == 0 and len(initial['users']) == config['n_users'], '共享初始化规模不一致')
    write_json(shared / 'fingerprints.json', dict(users=signature(initial['users']), network=signature(initial['edges']),
                                                posts=signature(initial['posts']), comments=signature(initial['comments'])))
    for group, c in groups.items():
        out = root / group
        out.mkdir(exist_ok=True)
        path = out / 'config.json'
        require(not path.exists() or read_json(path) == c, '已有组配置发生变化：' + group)
        if not path.exists(): write_json(path, c)
        copy_initialization(shared / 'initialization', out / 'initialization')
        if group != 'none':
            copy_prefix(root / 'none/snapshots', out / 'snapshots', settings[group + '_step'] - 1, c['run_id'])
        client = client_factory(c, out)
        progress(f'开始 {group} 组：{c["n_users"]}人，终点{c["n_steps"]}步')
        try:
            await SimulationEngine(c, client, out).run()
        finally:
            await client.close()
        if plots: analyze(out)
    result = analyze_announcements(root)
    write_json(root / 'completed.json', dict(groups=list(groups), n_users=config['n_users'], n_steps=config['n_steps'],
                                           materials_sha256=signature(material_manifest)))
    return result
