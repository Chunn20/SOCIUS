import argparse
import asyncio
import json
import os
import shutil
import uuid
from datetime import datetime, timezone
from pathlib import Path

from .core import ScaleLoader, read_json, require, write_json, read_jsonl, validate_run_id

DEFAULTS = Path(__file__).resolve().parent.parent / 'configs/default.json'


def load_env():
    path = Path('.env')
    if path.exists():
        for line in path.read_text().splitlines():
            if line.strip() and not line.lstrip().startswith('#') and '=' in line:
                key, value = line.split('=', 1)
                if key.strip() == 'OPENAI_API_KEY':
                    os.environ.setdefault('OPENAI_API_KEY', value.strip().strip('\"\''))


def parser():
    p = argparse.ArgumentParser(description='LLM 青年网络社会心态实验')
    p.add_argument('command', choices=['init', 'run', 'resume', 'analyze'])
    p.add_argument('--config')
    p.add_argument('--scale-path')
    p.add_argument('--assessment-scale-path')
    p.add_argument('--content-path')
    p.add_argument('--users-path', help='结构化用户JSONL，运行初始化时生成Profile')
    p.add_argument('--output-dir', default='results', help='init/run 的父目录；resume/analyze 的具体 run 目录')
    p.add_argument('--initial-state', help='init 结果的 run 目录或 initialization 目录')
    p.add_argument('--run-id')
    for name in ('n-users', 'n-influencers', 'n-friend-pairs', 'n-steps', 'memory-interval', 'eval-interval', 'seed', 'n-posts', 'age-min', 'age-max', 'profile-chars', 'short-memory-chars', 'long-memory-chars', 'recommendation-count', 'candidate-count', 'max-tokens', 'concurrency', 'retries', 'network-seed'):
        p.add_argument('--' + name, type=int)
    p.add_argument('--temperature', type=float)
    p.add_argument('--timeout', type=float)
    p.add_argument('--follow-probability', type=float)
    for name in ('popularity-weight', 'recency-weight', 'interest-weight', 'social-weight'):
        p.add_argument('--' + name, type=float)
    for name in ('synthesis-model', 'simulation-model', 'assessment-model', 'base-url', 'topic'):
        p.add_argument('--' + name)
    p.add_argument('--enable-agent-interaction', action=argparse.BooleanOptionalAction, default=None)
    p.add_argument('--enable-relation-updates', action=argparse.BooleanOptionalAction, default=None)
    p.add_argument('--show-likes', action=argparse.BooleanOptionalAction, default=None)
    p.add_argument('--network-initialization', choices=['original','randomized'])
    p.add_argument('--recommendation', choices=['baseline', 'llm'])
    p.add_argument('--save-prompts', action=argparse.BooleanOptionalAction, default=None)
    p.add_argument('--plot-users', nargs='+')
    p.add_argument('--plot-items', nargs='+')
    return p


def validate(c):
    from .questionnaire import load_question_bank
    load_question_bank(c.get('assessment_scale_path'))
    for key in ('n_users', 'memory_interval', 'eval_interval', 'concurrency', 'max_tokens', 'short_memory_chars', 'long_memory_chars', 'candidate_count'):
        require(type(c[key]) is int and c[key] > 0, f'{key} 必须为正整数')
    for key in ('n_steps', 'n_posts', 'recommendation_count', 'retries'):
        require(type(c[key]) is int and c[key] >= 0, f'{key} 必须为非负整数')
    require(type(c.get('n_influencers', 2)) is int and (c.get('n_influencers', 2) > 0 or (c.get('initial_state') and c.get('n_influencers') == 0)), 'n_influencers 必须为正整数')
    require(type(c.get('n_friend_pairs', 0)) is int and c.get('n_friend_pairs', 0) >= 0, 'n_friend_pairs 必须为非负整数')
    require(c.get('network_initialization','original') in {'original','randomized'}, 'network_initialization 非法')
    for key in ('enable_agent_interaction','enable_relation_updates','show_likes'):
        require(type(c.get(key,True)) is bool, key+' 必须为布尔值')
    require(c['recommendation'] in {'baseline', 'llm'}, '推荐策略非法')
    require(0 <= c['follow_probability'] <= 1 and c['age_min'] <= c['age_max'], '关注概率或年龄范围非法')
    require(c['profile_chars'] >= 40 and c['timeout'] > 0, '长度或超时非法')


async def execute(args):
    if args.command == 'analyze':
        from .analysis import analyze
        analyze(args.output_dir, args.plot_users, args.plot_items)
        return
    require(not (args.initial_state and args.users_path), '--initial-state 与 --users-path 不能同时使用')
    defaults = read_json(DEFAULTS)
    if args.command == 'resume':
        root = Path(args.output_dir)
        config = read_json(root / 'config.json')
        config.pop('batch_size', None)  # 旧实验恢复时移除废弃字段。
        # 已开始的实验只允许扩展步数，保持模型、随机种子和测量方法不变。
        supplied = {k: v for k, v in vars(args).items() if v is not None and k not in {'command', 'output_dir', 'n_steps'}}
        require(not supplied, 'resume 只允许 --output-dir 与 --n-steps；改变策略请用 run --initial-state')
        if args.n_steps is not None:
            require(args.n_steps >= config['n_steps'], '恢复不能缩短实验')
            config['n_steps'] = args.n_steps
    else:
        config = defaults
        if args.config:
            overrides = read_json(args.config)
            require(set(overrides) <= set(defaults) | {'scale_path', 'content_path', 'run_id', 'show_likes'}, '配置含未知字段')
            config.update(overrides)
        for key, value in vars(args).items():
            if value is not None and key in set(defaults) | {'scale_path', 'content_path', 'run_id', 'show_likes'}:
                config[key] = value
        run_id = config.get('run_id')
        if run_id is None:
            run_id = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ') + '_' + uuid.uuid4().hex[:8]
        validate_run_id(run_id)
        root = Path(args.output_dir) / run_id
        require(not root.exists(), '实验目录已存在，禁止覆盖')
        root.mkdir(parents=True)
        config['run_id']=run_id
    if not config.get('assessment_model'):
        config['assessment_model'] = config['simulation_model']
    validate(config)
    if args.command != 'resume':
        if args.initial_state:
            source = Path(args.initial_state)
            if (source / 'initialization').is_dir():
                source = source / 'initialization'
            saved_scale = ScaleLoader.load(source / 'scale.json')
            if config.get('scale_path'):
                require(ScaleLoader.load(config['scale_path']).fingerprint == saved_scale.fingerprint, '输入量表与用户池不一致')
            shutil.copytree(source, root / 'initialization')
            from .questionnaire import load_question_bank
            write_json(root/'initialization/assessment_scale.json',load_question_bank(config['assessment_scale_path']).data)
            state = read_json(source / 'state.json')
            for uid, user in state['users'].items():
                saved_scale.user(user)
                require(user['user_id'] == uid and isinstance(user['profile'], str) and user['profile'].strip(), '用户池画像或 ID 无效')
            config['n_influencers'] = sum(u.get('role') == '意见领袖' for u in state['users'].values())
            config['n_users'] = len(state['users'])
            require(config['n_users'] > 0, '用户池不能为空')
            config['initial_state'] = str(source.resolve())
            config['scale_sha256'] = saved_scale.fingerprint
        else:
            require(config.get('scale_path'), 'init/run 需要 --scale-path 或 --initial-state')
            config['scale_sha256'] = ScaleLoader.load(config['scale_path']).fingerprint
            if config.get('users_path'):
                from .initialization import sample_users
                rows = sample_users(read_jsonl(config['users_path']),config['n_users'],config['seed'])
                require(rows, '用户文件为空')
                scale = ScaleLoader.load(config['scale_path'])
                for user in rows: scale.user(user)
                if config['plot_users'] == ['user_0001'] and not any(u['user_id']=='user_0001' for u in rows):
                    config['plot_users'] = [rows[0]['user_id']]
    write_json(root / 'config.json', config)
    load_env()
    from .llm import LLMClient
    from .initialization import initialize
    from .simulation import SimulationEngine
    llm = LLMClient(config, root)
    try:
        if args.command != 'resume' and not args.initial_state:
            await initialize(config, llm, root)
        if args.command != 'resume':
            from .controls import prepare_network
            prepare_network(root, config)
        if args.command != 'init':
            await SimulationEngine(config, llm, root).run()
            from .analysis import analyze
            analyze(root)
    finally:
        await llm.close()
    print(f'Run directory: {root}', flush=True)


def main():
    args = parser().parse_args()
    try:
        asyncio.run(execute(args))
    except (ValueError, RuntimeError, OSError) as exc:
        raise SystemExit(str(exc)) from None


if __name__ == '__main__':
    main()
