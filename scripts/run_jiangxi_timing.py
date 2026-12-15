"""Run or resume paired Jiangxi announcement timing experiments."""
from __future__ import annotations

import argparse
import asyncio
from datetime import datetime
import os
from pathlib import Path
import sys
import uuid

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from socialsim.__main__ import load_env
from socialsim.jiangxi_runtime import validate
from socialsim.core import ScaleLoader, read_json, require, validate_run_id
from scripts.prepare_jiangxi_timing import prepare


def load_config(preset, seed=None):
    settings = read_json(ROOT / 'configs/jiangxi_timing' / (preset + '.json'))
    if seed is not None: settings['seed'] = seed
    c = read_json(ROOT / 'configs/default.json')
    c.update(read_json(ROOT / settings['base_config']))
    c.update({k: settings[k] for k in ('n_users', 'n_steps', 'assessment_steps', 'seed', 'supplemental_scale_path')})
    for key in ('concurrency', 'max_tokens', 'recommendation_count'):
        if key in settings:
            c[key] = settings[key]
    require(1 < settings['early_step'] < settings['late_step'] <= c['n_steps'], '广播步骤须满足1 < early < late <= n_steps')
    require(type(settings['require_read']) is bool, 'require_read须为布尔值')
    for step in (0, settings['early_step'] - 1, settings['early_step'], settings['late_step'] - 1, settings['late_step'], c['n_steps']):
        require(step in c['assessment_steps'], '测评时间需包含共同基线、两次发布前后和终点')
    c.update(content_path=str((ROOT / settings['materials_dir'] / 'reviewed_background.jsonl').resolve()),
             users_path=None, profiles_path=None, announcement_schedule=[], network_seed=c['seed'],
             generate_influencer_posts=False, assessment_target_only=False,
             plot_items=['对数据监控的态度', '网络暴力倾向', 'FACT', 'WAIT', 'EVID', 'ATTACK'])
    if settings.get('user_source') == 'observed':
        c.update(users_path=str((ROOT / settings['users_path']).resolve()), user_import_mode='preserve_profile',
                 n_influencers=0, scale_path=settings['observed_scale_path'], plot_users=[])
    c['assessment_model'] = c.get('assessment_model') or c['simulation_model']
    # This isolated case uses its dibao scale plus four observation items.
    c.pop('assessment_scale_path', None)
    c.pop('run_id', None)
    for key in ('scale_path', 'supplemental_scale_path'):
        c[key] = str((ROOT / c[key]).resolve())
        ScaleLoader.load(c[key])
    validate(c)
    return c, settings


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('preset', choices=['smoke', 'full'])
    p.add_argument('--run-id', help='每轮实验标识；恢复时必须填写相同ID')
    p.add_argument('--resume', action='store_true', help='从已提交快照继续；不改变实验配置')
    p.add_argument('--seed', type=int, help='另一轮重复模拟使用的新seed')
    p.add_argument('--check', action='store_true', help='离线验证数据与配置，不调用模型')
    args = p.parse_args(argv)
    try:
        os.chdir(ROOT)
        c, settings = load_config(args.preset, args.seed)
        manifest = prepare(ROOT / settings['materials_dir'])
        if c.get('users_path'):
            from scripts.prepare_jiangxi_profiles import validate_prepared_profiles
            manifest['profiles'] = validate_prepared_profiles(Path(c['users_path']).parent)
        require(not args.resume or args.run_id, '--resume必须提供原--run-id')
        run_id = args.run_id or ('timing_' + datetime.now().strftime('%Y%m%d_%H%M%S') + '_' + uuid.uuid4().hex[:6])
        validate_run_id(run_id)
        result = ROOT / settings['results_dir'] / run_id
        require(not args.resume or result.is_dir(), '找不到待恢复实验')
        require(args.resume or not result.exists(), '实验ID已存在，请使用--resume或新ID')
        print(f"用户来源：{settings.get('user_source', 'generated')}；三组：none / early第{settings['early_step']}步 / late第{settings['late_step']}步；"
              f"每组{c['n_users']}人，{c['n_steps']}步；背景{manifest['counts']['posts']}帖、{manifest['counts']['comments']}评论。", flush=True)
        print('广播全员送达，自主阅读。' if not settings['require_read'] else '广播全员必读。', flush=True)
        if args.check:
            print('离线验证通过；未调用模型、未创建实验结果。', flush=True)
            return 0
        load_env()
        require(bool(os.environ.get('OPENAI_API_KEY', '').strip()), '请在本机.env配置OPENAI_API_KEY')
        from socialsim.announcement_experiment import run_experiment
        print('实验目录：' + str(result), flush=True)
        asyncio.run(run_experiment(c, settings, result, manifest, resume=args.resume))
        print('三组完成，比较结果：' + str(result / 'comparison'), flush=True)
        return 0
    except (OSError, ValueError, KeyError, TypeError, RuntimeError) as exc:
        print('实验停止：' + str(exc), file=sys.stderr)
        return 2


if __name__ == '__main__':
    raise SystemExit(main())
