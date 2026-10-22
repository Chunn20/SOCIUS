from __future__ import annotations

import json
import os
import re
from concurrent.futures import ThreadPoolExecutor, as_completed
from copy import deepcopy
from dataclasses import replace
from datetime import datetime, timezone
from itertools import product
from pathlib import Path
from typing import Any

from recspreadsim.campaign import run_task_campaign
from recspreadsim.experiment import (
    ExperimentSpec,
    load_experiment,
    result_to_dict,
    run_content_comparison,
    run_grid_comparison,
    run_strategy_comparison,
    save_json,
    score_result,
)
from recspreadsim.llm_user import DEFAULT_LLM_BASE_URL, DEFAULT_LLM_MODEL, LLMUserConfig, LLMUserMindModel
from recspreadsim.models import SimulationConfig
from recspreadsim.platform import SimulationRunner
from recspreadsim.reporting import attach_report, render_batch_markdown_report, render_markdown_report
from recspreadsim.user_pool import load_user_pool
from recspreadsim.validation import (
    aggregate_validation_summaries,
    extract_validation_summaries,
    load_validation_case,
    validate_prediction,
)


TaskResult = dict[str, Any]
SUPPORTED_MODES = {"single", "compare_strategies", "compare_content", "compare_grid"}
DEFAULT_INTERACTION_WARNING_THRESHOLD = 1_000_000
DEFAULT_LLM_CALL_WARNING_THRESHOLD = 100


def load_batch_job(path: str | Path) -> dict[str, Any]:
    return json.loads(Path(path).read_text(encoding="utf-8"))


def plan_batch_job(
    job_path: str | Path,
    output_dir: str | Path | None = None,
    summary_report_path: str | Path | None = None,
) -> dict[str, Any]:
    job_path = Path(job_path)
    job = load_batch_job(job_path)
    base_dir = job_path.parent
    output_root = _batch_output_root(job, base_dir, output_dir)
    tasks = _expanded_tasks(job)
    task_plans = [_plan_task(task, index, base_dir, output_root) for index, task in enumerate(tasks, start=1)]
    planned_tasks = [task for task in task_plans if task.get("status") == "planned"]
    invalid_tasks = [task for task in task_plans if task.get("status") == "invalid"]
    preflight_errors = sum(len(task.get("preflight_errors", [])) for task in task_plans)
    preflight_warnings = sum(len(task.get("preflight_warnings", [])) for task in task_plans)
    report_path = _summary_report_path(job, output_root, summary_report_path)
    return {
        "name": str(job.get("name", job_path.stem)),
        "job_path": str(job_path),
        "output_dir": str(output_root),
        "summary_report_path": str(report_path) if report_path else "",
        "max_workers": _max_workers(job, len(tasks)),
        "continue_on_error": bool(job.get("continue_on_error", True)),
        "task_count": len(task_plans),
        "planned_tasks": len(planned_tasks),
        "invalid_tasks": len(invalid_tasks),
        "preflight_errors": preflight_errors,
        "preflight_warnings": preflight_warnings,
        "ready": not invalid_tasks and preflight_errors == 0,
        "estimated_simulation_runs": sum(int(task.get("simulation_runs", 0)) for task in planned_tasks),
        "estimated_user_interactions": sum(
            int(task.get("user_interactions_upper_bound", 0)) for task in planned_tasks
        ),
        "estimated_llm_api_calls": sum(int(task.get("llm_api_calls_upper_bound", 0)) for task in planned_tasks),
        "llm_api_required": any(bool(task.get("llm_enabled")) for task in planned_tasks),
        "tasks": task_plans,
    }


def run_batch_job(
    job_path: str | Path,
    output_dir: str | Path | None = None,
    summary_report_path: str | Path | None = None,
    progress_reporter=None,
) -> dict[str, Any]:
    job_path = Path(job_path)
    job = load_batch_job(job_path)
    base_dir = job_path.parent
    output_root = _batch_output_root(job, base_dir, output_dir)
    output_root.mkdir(parents=True, exist_ok=True)

    tasks = _expanded_tasks(job)
    max_workers = _max_workers(job, len(tasks))
    continue_on_error = bool(job.get("continue_on_error", True))
    started_at = _utc_now()
    _progress(
        progress_reporter,
        "batch_started",
        str(job.get("name", job_path.stem)),
        len(tasks),
        max_workers,
        output_root,
    )
    task_summaries = _run_tasks(
        tasks=tasks,
        base_dir=base_dir,
        output_root=output_root,
        max_workers=max_workers,
        continue_on_error=continue_on_error,
        progress_reporter=progress_reporter,
    )
    validation_summaries = extract_validation_summaries({"tasks": task_summaries})
    validation_suite = aggregate_validation_summaries(validation_summaries)

    manifest = {
        "name": str(job.get("name", job_path.stem)),
        "job_path": str(job_path),
        "output_dir": str(output_root),
        "max_workers": max_workers,
        "continue_on_error": continue_on_error,
        "started_at": started_at,
        "completed_at": _utc_now(),
        "task_count": len(task_summaries),
        "completed_tasks": sum(1 for task in task_summaries if task.get("status") == "completed"),
        "failed_tasks": sum(1 for task in task_summaries if task.get("status") == "failed"),
        "validation_tasks": sum(1 for task in task_summaries if task.get("validation")),
        "validation_passed": sum(
            1 for task in task_summaries if isinstance(task.get("validation"), dict) and task["validation"].get("passed")
        ),
        "validation_failed": sum(
            1
            for task in task_summaries
            if isinstance(task.get("validation"), dict)
            and task["validation"]
            and not task["validation"].get("passed")
        ),
        "validation_suite": validation_suite,
        "validation_suite_path": "",
        "tasks": task_summaries,
    }
    if validation_suite.get("case_count", 0):
        suite_path = output_root / "validation_suite.json"
        save_json(validation_suite, suite_path)
        manifest["validation_suite_path"] = str(suite_path)
    report_path = _summary_report_path(job, output_root, summary_report_path)
    if report_path:
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(render_batch_markdown_report(manifest), encoding="utf-8")
        manifest["summary_report_path"] = str(report_path)
    save_json(manifest, output_root / "manifest.json")
    _progress(progress_reporter, "batch_completed", manifest)
    return manifest


def _run_tasks(
    tasks: list[dict[str, Any]],
    base_dir: Path,
    output_root: Path,
    max_workers: int,
    continue_on_error: bool,
    progress_reporter=None,
) -> list[TaskResult]:
    if max_workers <= 1:
        return [
            _run_task_guarded(task, index, len(tasks), base_dir, output_root, continue_on_error, progress_reporter)
            for index, task in enumerate(tasks, start=1)
        ]

    results: dict[int, TaskResult] = {}
    with ThreadPoolExecutor(max_workers=max_workers) as executor:
        future_by_index = {
            executor.submit(
                _run_task_guarded,
                task,
                index,
                len(tasks),
                base_dir,
                output_root,
                continue_on_error,
                progress_reporter,
            ): index
            for index, task in enumerate(tasks, start=1)
        }
        for future in as_completed(future_by_index):
            index = future_by_index[future]
            results[index] = future.result()
    return [results[index] for index in sorted(results)]


def _run_task_guarded(
    task: dict[str, Any],
    index: int,
    total_tasks: int,
    base_dir: Path,
    output_root: Path,
    continue_on_error: bool,
    progress_reporter=None,
) -> TaskResult:
    name = str(task.get("name") or f"task_{index:03d}")
    mode = str(task.get("mode", "single"))
    _progress(progress_reporter, "batch_task_started", name, mode, index, total_tasks)
    try:
        result = _run_task(task, index, base_dir, output_root, progress_reporter=progress_reporter)
        _progress(
            progress_reporter,
            "batch_task_completed",
            result.get("name", name),
            result.get("mode", mode),
            result.get("status", ""),
            result.get("output_path", ""),
        )
        return result
    except Exception as exc:
        if not continue_on_error:
            raise
        _progress(progress_reporter, "batch_task_failed", name, mode, str(exc))
        return {
            "name": name,
            "mode": mode,
            "status": "failed",
            "started_at": "",
            "completed_at": _utc_now(),
            "error_type": exc.__class__.__name__,
            "error": str(exc),
            "output_path": "",
            "markdown_path": "",
            "validation": {},
        }


def _run_task(
    task: dict[str, Any],
    index: int,
    base_dir: Path,
    output_root: Path,
    progress_reporter=None,
) -> TaskResult:
    name = str(task.get("name") or f"task_{index:03d}")
    mode = str(task.get("mode", "single"))
    started_at = _utc_now()
    experiment_path = _resolve_path(task["experiment"], base_dir)
    spec = load_experiment(experiment_path)
    config = _config_with_overrides(spec.config, task.get("overrides", {}))
    spec = _apply_task_feature_overrides(replace(spec, config=config), task)
    user_pool = _load_task_user_pool(task, spec, experiment_path, base_dir)
    mind_model = _build_task_mind_model(spec, task)

    if spec.task_campaign_enabled() and mode != "single":
        raise ValueError("task-content campaign is one mixed single-target simulation and requires mode=single")
    if mode == "single":
        output = _run_single(
            spec,
            experiment_path,
            user_pool,
            mind_model,
            progress_reporter=progress_reporter,
        )
    elif mode == "compare_strategies":
        output = run_strategy_comparison(
            spec,
            user_pool=user_pool,
            replicates=task.get("replicates"),
            mind_model=mind_model,
            progress_reporter=progress_reporter,
        )
    elif mode == "compare_content":
        output = run_content_comparison(
            spec,
            user_pool=user_pool,
            replicates=task.get("replicates"),
            mind_model=mind_model,
            progress_reporter=progress_reporter,
        )
    elif mode == "compare_grid":
        output = run_grid_comparison(
            spec,
            user_pool=user_pool,
            replicates=task.get("replicates"),
            mind_model=mind_model,
            progress_reporter=progress_reporter,
        )
    else:
        raise ValueError(f"Unsupported batch task mode: {mode}")

    if task.get("report") and mode != "single":
        output = attach_report(output, top_k=int(task.get("report_top_k", 3)))

    output_path = output_root / f"{_slug(name)}.json"
    save_json(output, output_path)

    markdown_path = None
    if task.get("markdown_report") and mode != "single":
        markdown_path = output_root / f"{_slug(name)}.md"
        markdown_path.write_text(render_markdown_report(output), encoding="utf-8")

    validation_summary = _validate_task_output(task, output, base_dir, output_root, name)
    return {
        "name": name,
        "mode": mode,
        "status": "completed",
        "started_at": started_at,
        "completed_at": _utc_now(),
        "experiment": str(experiment_path),
        "output_path": str(output_path),
        "markdown_path": str(markdown_path) if markdown_path else "",
        "validation": validation_summary,
    }


def _run_single(
    spec: ExperimentSpec,
    experiment_path: Path,
    user_pool,
    mind_model,
    progress_reporter=None,
) -> dict[str, Any]:
    if spec.task_campaign_enabled():
        result = run_task_campaign(
            spec,
            experiment_path=experiment_path,
            user_pool=user_pool,
            mind_model=mind_model,
            progress_reporter=progress_reporter,
        )
    else:
        result = SimulationRunner(
            spec.config,
            user_pool=user_pool,
            mind_model=mind_model,
            mind_distillation_enabled=spec.distillation_enabled(),
            distillation_strength=spec.distillation_strength(),
            progress_reporter=progress_reporter,
        ).run(spec.goal, spec.target_content, spec.background_content)
    data = result_to_dict(result)
    data["score"] = score_result(result, spec.score_weights())
    data["scoring_weights"] = spec.score_weights()
    return data


def _plan_task(task: dict[str, Any], index: int, base_dir: Path, output_root: Path) -> dict[str, Any]:
    name = str(task.get("name") or f"task_{index:03d}")
    mode = str(task.get("mode", "single"))
    output_path = output_root / f"{_slug(name)}.json"
    markdown_path = output_root / f"{_slug(name)}.md" if task.get("markdown_report") and mode != "single" else None
    if mode not in SUPPORTED_MODES:
        return {
            "name": name,
            "mode": mode,
            "status": "invalid",
            "error": f"Unsupported batch task mode: {mode}",
            "preflight_status": "error",
            "preflight_errors": [f"Unsupported batch task mode: {mode}"],
            "preflight_warnings": [],
            "output_path": str(output_path),
            "markdown_path": str(markdown_path) if markdown_path else "",
        }

    try:
        experiment_path = _resolve_path(task["experiment"], base_dir)
        spec = load_experiment(experiment_path)
        config = _config_with_overrides(spec.config, task.get("overrides", {}))
        spec = _apply_task_feature_overrides(replace(spec, config=config), task)
    except Exception as exc:
        return {
            "name": name,
            "mode": mode,
            "status": "invalid",
            "error": str(exc),
            "preflight_status": "error",
            "preflight_errors": [str(exc)],
            "preflight_warnings": [],
            "output_path": str(output_path),
            "markdown_path": str(markdown_path) if markdown_path else "",
        }
    if spec.task_campaign_enabled() and mode != "single":
        error = "task-content campaign is one mixed single-target simulation and requires mode=single"
        return {
            "name": name,
            "mode": mode,
            "status": "invalid",
            "error": error,
            "preflight_status": "error",
            "preflight_errors": [error],
            "preflight_warnings": [],
            "output_path": str(output_path),
            "markdown_path": str(markdown_path) if markdown_path else "",
        }

    replicates = max(1, int(task.get("replicates", spec.replicates)))
    strategy_count = len(spec.variants_or_default())
    content_count = len(spec.content_variants_or_default())
    simulation_runs = _simulation_run_count(mode, replicates, strategy_count, content_count)
    llm_user = dict(spec.llm_user)
    llm_user.update(task.get("llm_user", {}) or {})
    llm_user_enabled = bool(llm_user.get("enabled", False))
    max_calls_per_run = _optional_int(llm_user.get("max_calls_per_run"))
    llm_eligible_per_run = config.steps * config.llm_user_count * config.feed_size
    llm_user_call_upper = 0
    if llm_user_enabled:
        llm_user_call_upper = simulation_runs * min(
            llm_eligible_per_run,
            max_calls_per_run if max_calls_per_run is not None else llm_eligible_per_run,
        )
    campaign_enabled = bool(spec.task_campaign_enabled() and mode == "single")
    result_analysis_enabled = bool(spec.result_analysis.get("enabled", True))
    campaign_call_upper = int(campaign_enabled) + int(campaign_enabled and result_analysis_enabled)
    llm_call_upper = llm_user_call_upper + campaign_call_upper
    llm_api_key_envs = []
    if llm_user_enabled:
        llm_api_key_envs.append(str(llm_user.get("api_key_env", "RECSPREADSIM_LLM_API_KEY")))
    if campaign_enabled:
        generation_llm = dict(spec.task_content_generation.get("llm", {}) or {})
        llm_api_key_envs.append(
            str(generation_llm.get("api_key_env", "RECSPREADSIM_LLM_API_KEY"))
        )
        if result_analysis_enabled:
            analysis_llm = dict(generation_llm)
            analysis_llm.update(spec.result_analysis.get("llm", {}) or {})
            llm_api_key_envs.append(
                str(analysis_llm.get("api_key_env", "RECSPREADSIM_LLM_API_KEY"))
            )
    llm_api_key_envs = list(dict.fromkeys(llm_api_key_envs))
    llm_enabled = bool(llm_api_key_envs)
    user_interactions = simulation_runs * config.steps * config.total_users * config.feed_size
    preflight = _preflight_task(
        task=task,
        spec=spec,
        config=config,
        base_dir=base_dir,
        experiment_path=experiment_path,
        user_interactions=user_interactions,
        llm_enabled=llm_enabled,
        llm_api_key_envs=llm_api_key_envs,
        llm_call_upper=llm_call_upper,
        campaign_enabled=campaign_enabled,
    )
    return {
        "name": name,
        "mode": mode,
        "status": "planned",
        "preflight_status": preflight["status"],
        "preflight_errors": preflight["errors"],
        "preflight_warnings": preflight["warnings"],
        "experiment": str(experiment_path),
        "user_pool_path": preflight.get("user_pool_path", ""),
        "output_path": str(output_path),
        "markdown_path": str(markdown_path) if markdown_path else "",
        "validation_attached": bool(task.get("validation_case") or isinstance(task.get("validation"), dict)),
        "replicates": replicates,
        "strategy_variants": strategy_count,
        "content_variants": content_count,
        "simulation_runs": simulation_runs,
        "steps": config.steps,
        "feed_size": config.feed_size,
        "min_feed_size": config.min_feed_size,
        "recommender_mode": config.recommender_mode,
        "parallel_workers": config.parallel_workers,
        "online_rate_scale": config.online_rate_scale,
        "min_online_probability": config.min_online_probability,
        "total_users": config.total_users,
        "llm_user_count": config.llm_user_count,
        "abm_user_count": config.abm_user_count,
        "user_interactions_upper_bound": user_interactions,
        "llm_enabled": llm_enabled,
        "llm_user_enabled": llm_user_enabled,
        "llm_eligible_upper_bound": (
            simulation_runs * llm_eligible_per_run if llm_user_enabled else 0
        ),
        "llm_max_calls_per_run": max_calls_per_run if llm_user_enabled else None,
        "llm_api_calls_upper_bound": llm_call_upper,
        "task_campaign_enabled": campaign_enabled,
        "campaign_llm_api_calls_upper_bound": campaign_call_upper,
        "generated_task_content_count": (
            int(spec.task_content_generation.get("count", 1)) if campaign_enabled else 0
        ),
        "oasis_content_count": (
            int(spec.oasis_content_pool.get("sample_size", 50)) if campaign_enabled else 0
        ),
        "result_analysis_enabled": bool(campaign_enabled and result_analysis_enabled),
    }


def _preflight_task(
    task: dict[str, Any],
    spec: ExperimentSpec,
    config: SimulationConfig,
    base_dir: Path,
    experiment_path: Path,
    user_interactions: int,
    llm_enabled: bool,
    llm_api_key_envs: list[str],
    llm_call_upper: int,
    campaign_enabled: bool,
) -> dict[str, Any]:
    errors = []
    warnings = []
    user_pool_path = _plan_user_pool_path(task, spec, base_dir, experiment_path)
    if user_pool_path:
        if not user_pool_path.exists():
            errors.append(f"user pool path does not exist: {user_pool_path}")
    else:
        warnings.append("no user pool configured; SyntheticUserPool fallback will be used")

    validation_case = task.get("validation_case")
    if validation_case:
        validation_path = _resolve_path(validation_case, base_dir)
        if not validation_path.exists():
            errors.append(f"validation case path does not exist: {validation_path}")

    if config.total_users == 0:
        errors.append("total_users resolves to 0")
    if config.llm_user_count > config.total_users:
        errors.append("llm_user_count exceeds total_users")

    interaction_threshold = int(task.get("max_user_interactions_warning", DEFAULT_INTERACTION_WARNING_THRESHOLD))
    if user_interactions > interaction_threshold:
        warnings.append(
            f"user interaction upper bound {user_interactions} exceeds warning threshold {interaction_threshold}"
        )

    if llm_enabled:
        for api_key_env in llm_api_key_envs:
            if not os.environ.get(api_key_env):
                errors.append(f"LLM is enabled but environment variable {api_key_env} is not set")
        llm_threshold = int(task.get("max_llm_api_calls_warning", DEFAULT_LLM_CALL_WARNING_THRESHOLD))
        if llm_call_upper > llm_threshold:
            warnings.append(f"LLM API call upper bound {llm_call_upper} exceeds warning threshold {llm_threshold}")

    if campaign_enabled:
        oasis_path = _plan_oasis_content_path(spec, base_dir, experiment_path)
        if not oasis_path.exists():
            errors.append(f"OASIS content root does not exist: {oasis_path}")
        if int(spec.task_content_generation.get("count", 1)) < 1:
            errors.append("task_content_generation.count must be at least 1")
        if int(spec.oasis_content_pool.get("sample_size", 50)) < 1:
            errors.append("oasis_content_pool.sample_size must be at least 1")

    status = "error" if errors else "warning" if warnings else "ok"
    return {
        "status": status,
        "errors": errors,
        "warnings": warnings,
        "user_pool_path": str(user_pool_path) if user_pool_path else "",
    }


def _plan_user_pool_path(
    task: dict[str, Any],
    spec: ExperimentSpec,
    base_dir: Path,
    experiment_path: Path,
) -> Path | None:
    pool_spec = task.get("user_pool")
    if isinstance(pool_spec, dict):
        pool_path = pool_spec.get("path", "")
    elif pool_spec:
        pool_path = str(pool_spec)
    else:
        pool_path = spec.user_pool_path()
    if not pool_path:
        return None

    path = _resolve_existing_path(pool_path, base_dir)
    if not path.exists():
        path = _resolve_existing_path(pool_path, experiment_path.parent)
    return path


def _expanded_tasks(job: dict[str, Any]) -> list[dict[str, Any]]:
    defaults = dict(job.get("defaults", {}) or {})
    expanded = []
    for task in job.get("tasks", []):
        merged = _merge_task(defaults, task)
        expanded.extend(_expand_task_matrix(merged))
    return expanded


def _merge_task(defaults: dict[str, Any], task: dict[str, Any]) -> dict[str, Any]:
    merged = deepcopy(defaults)
    for key, value in task.items():
        if isinstance(value, dict) and isinstance(merged.get(key), dict):
            nested = deepcopy(merged[key])
            nested.update(value)
            merged[key] = nested
        else:
            merged[key] = deepcopy(value)
    return merged


def _expand_task_matrix(task: dict[str, Any]) -> list[dict[str, Any]]:
    matrix = task.get("matrix")
    if not isinstance(matrix, dict) or not matrix:
        task = dict(task)
        task.pop("matrix", None)
        return [task]

    keys = list(matrix)
    value_lists = [matrix[key] if isinstance(matrix[key], list) else [matrix[key]] for key in keys]
    expanded = []
    base_name = str(task.get("name") or "matrix_task")
    for values in product(*value_lists):
        item = deepcopy(task)
        item.pop("matrix", None)
        suffix_parts = []
        for key, value in zip(keys, values):
            _set_dotted(item, key, value)
            suffix_parts.append(f"{key.split('.')[-1]}-{value}")
        item["name"] = f"{base_name}__{'__'.join(_slug(str(part)) for part in suffix_parts)}"
        expanded.append(item)
    return expanded


def _set_dotted(data: dict[str, Any], dotted_key: str, value: Any) -> None:
    current = data
    parts = dotted_key.split(".")
    for part in parts[:-1]:
        if not isinstance(current.get(part), dict):
            current[part] = {}
        current = current[part]
    current[parts[-1]] = value


def _validate_task_output(
    task: dict[str, Any],
    output: dict[str, Any],
    base_dir: Path,
    output_root: Path,
    task_name: str,
) -> dict[str, Any]:
    validation_case = None
    if task.get("validation_case"):
        validation_case = load_validation_case(_resolve_path(task["validation_case"], base_dir))
    elif isinstance(task.get("validation"), dict):
        validation_case = task["validation"]
    if validation_case is None:
        return {}

    summary = validate_prediction(output, validation_case)
    validation_path = output_root / f"{_slug(task_name)}.validation.json"
    summary["output_path"] = str(validation_path)
    save_json(summary, validation_path)
    return summary


def _simulation_run_count(mode: str, replicates: int, strategy_count: int, content_count: int) -> int:
    if mode == "single":
        return 1
    if mode == "compare_strategies":
        return strategy_count * replicates
    if mode == "compare_content":
        return content_count * replicates
    if mode == "compare_grid":
        return strategy_count * content_count * replicates
    return 0


def _config_with_overrides(config: SimulationConfig, overrides: dict[str, Any]) -> SimulationConfig:
    data = {
        "steps": config.steps,
        "feed_size": config.feed_size,
        "min_feed_size": config.min_feed_size,
        "macro_size": config.macro_size,
        "micro_size": config.micro_size,
        "seed": config.seed,
        "parallel_workers": config.parallel_workers,
        "online_rate_scale": config.online_rate_scale,
        "min_online_probability": config.min_online_probability,
        "recommender_mode": config.recommender_mode,
        "rec_weights": config.rec_weights,
        "oasis_rec_weights": config.oasis_rec_weights,
    }
    data.update(overrides or {})
    return SimulationConfig.from_dict(data)


def _apply_task_feature_overrides(spec: ExperimentSpec, task: dict[str, Any]) -> ExperimentSpec:
    return replace(
        spec,
        oasis_content_pool=_merge_mapping(spec.oasis_content_pool, task.get("oasis_content_pool")),
        task_content_generation=_merge_mapping(
            spec.task_content_generation,
            task.get("task_content_generation"),
        ),
        result_analysis=_merge_mapping(spec.result_analysis, task.get("result_analysis")),
    )


def _merge_mapping(base: dict[str, Any], override: object) -> dict[str, Any]:
    merged = deepcopy(base)
    if not isinstance(override, dict):
        return merged
    for key, value in override.items():
        if isinstance(value, dict) and isinstance(merged.get(key), dict):
            nested = dict(merged[key])
            nested.update(value)
            merged[key] = nested
        else:
            merged[key] = deepcopy(value)
    return merged


def _load_task_user_pool(task: dict[str, Any], spec: ExperimentSpec, experiment_path: Path, base_dir: Path):
    pool_spec = task.get("user_pool")
    if isinstance(pool_spec, dict):
        pool_path = pool_spec.get("path", "")
    elif pool_spec:
        pool_path = str(pool_spec)
    else:
        pool_path = spec.user_pool_path()
    if not pool_path:
        return None

    path = _resolve_existing_path(pool_path, base_dir)
    if not path.exists():
        path = _resolve_existing_path(pool_path, experiment_path.parent)
    return load_user_pool(path)


def _plan_oasis_content_path(
    spec: ExperimentSpec,
    base_dir: Path,
    experiment_path: Path,
) -> Path:
    value = spec.oasis_content_pool.get("root", "oasis/data")
    path = _resolve_existing_path(value, base_dir)
    if path.exists():
        return path
    return _resolve_existing_path(value, experiment_path.parent)


def _build_task_mind_model(spec: ExperimentSpec, task: dict[str, Any]) -> LLMUserMindModel | None:
    llm_user = dict(spec.llm_user)
    llm_user.update(task.get("llm_user", {}) or {})
    if not bool(llm_user.get("enabled", False)):
        return None
    config = LLMUserConfig(
        base_url=str(llm_user.get("base_url", DEFAULT_LLM_BASE_URL)),
        model=str(llm_user.get("model", DEFAULT_LLM_MODEL)),
        api_key_env=str(llm_user.get("api_key_env", "RECSPREADSIM_LLM_API_KEY")),
        timeout_seconds=float(llm_user.get("timeout_seconds", 30.0)),
        cache_enabled=bool(llm_user.get("cache_enabled", True)),
        max_calls_per_run=_optional_int(llm_user.get("max_calls_per_run")),
    )
    return LLMUserMindModel.from_config(config)


def _resolve_output_dir(path: str | Path, base_dir: Path) -> Path:
    path = Path(path)
    return path if path.is_absolute() else base_dir / path


def _resolve_path(path: str | Path, base_dir: Path) -> Path:
    path = Path(path)
    return path if path.is_absolute() else base_dir / path


def _resolve_existing_path(path: str | Path, base_dir: Path) -> Path:
    path = Path(path)
    if path.is_absolute() or path.exists():
        return path
    return base_dir / path


def _batch_output_root(job: dict[str, Any], base_dir: Path, output_dir: str | Path | None) -> Path:
    if output_dir is not None:
        return Path(output_dir).resolve()
    return _resolve_output_dir(job.get("output_dir") or "recspreadsim/runs/batch", base_dir).resolve()


def _summary_report_path(
    job: dict[str, Any],
    output_root: Path,
    summary_report_path: str | Path | None,
) -> Path | None:
    if summary_report_path is not None:
        return Path(summary_report_path).resolve()
    value = job.get("summary_report", False)
    if value is True:
        return output_root / "summary.md"
    if isinstance(value, str) and value:
        path = Path(value)
        return path if path.is_absolute() else output_root / path
    return None


def _optional_int(value) -> int | None:
    if value in (None, ""):
        return None
    return int(value)


def _max_workers(job: dict[str, Any], task_count: int) -> int:
    if task_count <= 1:
        return 1
    return max(1, min(task_count, int(job.get("max_workers", 1))))


def _slug(value: str) -> str:
    slug = re.sub(r"[^A-Za-z0-9_.-]+", "_", value).strip("._")
    return slug or "task"


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _progress(progress_reporter, method_name: str, *args) -> None:
    callback = getattr(progress_reporter, method_name, None)
    if callable(callback):
        callback(*args)
