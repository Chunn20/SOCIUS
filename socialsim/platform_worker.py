"""One persisted platform task per process; the CLI and model engine are unchanged."""
import asyncio
from pathlib import Path
import sys

from .core import read_json, write_json, write_jsonl


async def execute_job(file):
    file = Path(file)
    job = read_json(file)
    root = Path(job['root'])
    operation = job['operation']
    job['status'] = 'analyzing' if operation == 'analyze' else 'running' if operation == 'resume' else 'initializing'
    write_json(file, job)
    try:
        if job['kind'] == 'jiangxi':
            if operation == 'analyze':
                from .announcement_analysis import analyze_announcements
                analyze_announcements(root)
            else:
                from scripts.prepare_jiangxi_timing import prepare
                from scripts.prepare_jiangxi_profiles import validate_prepared_profiles
                from .announcement_experiment import run_experiment
                config, settings = job['config'], job['settings']
                material = prepare(Path(job['project']) / settings['materials_dir'])
                material['profiles'] = validate_prepared_profiles(Path(config['users_path']).parent)
                await run_experiment(config, settings, root, material, resume=operation == 'resume')
        else:
            from .__main__ import parser, execute
            if operation in {'resume', 'analyze'}:
                args = [operation, '--output-dir', str(root)]
                if operation == 'resume':
                    args += ['--n-steps', str(job['requestedSteps'])]
            else:
                import shutil
                from .questionnaire import load_question_bank
                from .initialization import initialize
                from .simulation import SimulationEngine
                from .controls import prepare_network
                from .analysis import analyze
                from .llm import LLMClient
                inputs = file.parent.parent / 'inputs' / job['id']
                config = dict(job['config'])
                if 'initialObject' in job:
                    pool = Path(job['initialState'])
                    write_json(pool / 'state.json', job['initialObject'])
                    write_json(pool / 'scale.json', read_json(config['scale_path']))
                    write_jsonl(pool / 'users.jsonl', job['initialObject']['users'].values())
                if 'content' in job:
                    write_jsonl(config['content_path'], job['content'])
                root.mkdir(parents=True, exist_ok=False)
                if job.get('initialState'):
                    shutil.copytree(job['initialState'], root / 'initialization')
                    write_json(root / 'initialization/assessment_scale.json', load_question_bank(config['assessment_scale_path']).data)
                write_json(root / 'config.json', config)
                client = LLMClient(config, root)
                try:
                    if not job.get('initialState'):
                        await initialize(config, client, root)
                    prepare_network(root, config)
                    if operation == 'run':
                        await SimulationEngine(config, client, root).run()
                        analyze(root)
                finally:
                    await client.close()
            if operation in {'resume', 'analyze'}:
                await execute(parser().parse_args(args))
        job['status'] = 'initialized' if operation == 'init' else 'completed'
        if operation == 'resume':
            job['config']['n_steps'] = job['requestedSteps']
        job.pop('error', None)
    except Exception as exc:
        job['status'] = 'failed'
        # SDK errors are sanitized by LLMClient; avoid returning provider response bodies.
        job['error'] = str(exc) if isinstance(exc, (ValueError, RuntimeError)) else type(exc).__name__ + '；请检查本地任务日志'
        print('任务失败：' + job['error'], flush=True)
    finally:
        write_json(file, job)


if __name__ == '__main__':
    asyncio.run(execute_job(sys.argv[1]))
