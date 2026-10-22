from __future__ import annotations

import argparse
import json
from dataclasses import replace
from pathlib import Path

from recspreadsim.batch import plan_batch_job, run_batch_job
from recspreadsim.campaign import run_task_campaign
from recspreadsim.demo import demo_content, demo_goal, run_demo
from recspreadsim.experiment import (
    load_experiment,
    result_to_dict,
    run_content_comparison,
    run_grid_comparison,
    run_strategy_comparison,
    save_json,
    save_result,
)
from recspreadsim.llm_user import DEFAULT_LLM_BASE_URL, DEFAULT_LLM_MODEL, LLMUserConfig, LLMUserMindModel
from recspreadsim.models import SimulationConfig, SimulationGoal
from recspreadsim.platform import SimulationRunner
from recspreadsim.progress import TerminalProgressReporter
from recspreadsim.reporting import attach_report, render_markdown_report
from recspreadsim.user_pool import load_user_pool
from recspreadsim.validation import (
    aggregate_validation_summaries,
    load_validation_case,
    load_validation_summaries,
    validate_prediction,
)


def _apply_overrides(config: SimulationConfig, args: argparse.Namespace) -> SimulationConfig:
    micro_override = args.llm_user_count if args.llm_user_count is not None else args.micro_size
    total_override = args.total_users if args.total_users is not None else args.macro_size
    if args.abm_user_count is not None and total_override is None:
        total_override = args.abm_user_count + (micro_override if micro_override is not None else config.llm_user_count)
    macro_size = total_override if total_override is not None else config.macro_size
    micro_size = micro_override if micro_override is not None else config.micro_size
    return replace(
        config,
        steps=args.steps if args.steps is not None else config.steps,
        feed_size=args.feed_size if args.feed_size is not None else config.feed_size,
        min_feed_size=args.min_feed_size if args.min_feed_size is not None else config.min_feed_size,
        macro_size=max(0, macro_size),
        micro_size=max(0, min(micro_size, macro_size)),
        seed=args.seed if args.seed is not None else config.seed,
        parallel_workers=(
            args.parallel_workers if args.parallel_workers is not None else config.parallel_workers
        ),
        online_rate_scale=(
            args.online_rate_scale if args.online_rate_scale is not None else config.online_rate_scale
        ),
        min_online_probability=(
            args.min_online_probability
            if args.min_online_probability is not None
            else config.min_online_probability
        ),
        recommender_mode=args.recommender_mode or config.recommender_mode,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Run a recommendation propagation simulation.")
    parser.add_argument("--batch", type=Path, help="Path to a batch simulation job JSON.")
    parser.add_argument("--batch-output-dir", type=Path, help="Override the batch job output directory.")
    parser.add_argument("--batch-report", type=Path, help="Optional path for writing a batch Markdown summary.")
    parser.add_argument("--batch-dry-run", action="store_true", help="Plan a batch job without running simulations.")
    parser.add_argument("--batch-plan-output", type=Path, help="Optional path for writing batch dry-run JSON.")
    parser.add_argument("--validate", type=Path, help="Path to an observed validation case JSON.")
    parser.add_argument("--prediction", type=Path, help="Prediction JSON to validate against an observed case.")
    parser.add_argument("--validation-output", type=Path, help="Optional path for writing validation JSON.")
    parser.add_argument(
        "--validation-suite",
        nargs="+",
        type=Path,
        help="Validation summary files, directories, or batch manifests to aggregate.",
    )
    parser.add_argument("--validation-suite-output", type=Path, help="Optional path for writing validation suite JSON.")
    parser.add_argument("--demo", action="store_true", help="Run the built-in demo scenario.")
    parser.add_argument("--goal", type=Path, help="Path to a JSON goal specification.")
    parser.add_argument("--experiment", type=Path, help="Path to a full JSON experiment specification.")
    parser.add_argument("--user-pool", type=Path, help="Optional JSONL or CSV user pool.")
    parser.add_argument("--compare-strategies", action="store_true", help="Run every strategy variant in an experiment.")
    parser.add_argument("--compare-content", action="store_true", help="Run every content variant in an experiment.")
    parser.add_argument("--compare-grid", action="store_true", help="Run every content x strategy combination.")
    parser.add_argument("--replicates", type=int, help="Run each comparison row across multiple seeds.")
    parser.add_argument("--report", action="store_true", help="Attach a compact optimization report to comparison output.")
    parser.add_argument("--report-top-k", type=int, default=3)
    parser.add_argument("--markdown-report", type=Path, help="Optional path for writing a Markdown comparison report.")
    parser.add_argument("--output", type=Path, help="Optional path for writing the simulation result JSON.")
    parser.add_argument(
        "--print-json",
        action="store_true",
        help="Print full JSON even when the same result is already written to a file.",
    )
    parser.add_argument("--progress", action="store_true", help="Print real-time simulation progress to the terminal.")
    parser.add_argument("--enable-task-campaign", action="store_true", help="Generate and track a mixed task-content campaign.")
    parser.add_argument("--task-content-count", type=int, help="Number of task contents generated by the campaign LLM.")
    parser.add_argument("--oasis-content-count", type=int, help="Number of OASIS background contents mixed into the run.")
    parser.add_argument("--disable-result-analysis", action="store_true", help="Skip the campaign LLM result-analysis call.")
    parser.add_argument("--campaign-llm-base-url")
    parser.add_argument("--campaign-llm-model")
    parser.add_argument("--campaign-llm-api-key-env")
    parser.add_argument("--steps", type=int)
    parser.add_argument("--feed-size", type=int)
    parser.add_argument("--min-feed-size", type=int, help="Minimum viewed items for an online user in one step.")
    parser.add_argument(
        "--recommender-mode",
        choices=("oasis_like", "mixed"),
        help="Recommendation mode: oasis_like post buffers or legacy mixed strategy.",
    )
    parser.add_argument("--parallel-workers", type=int, help="Maximum concurrent user-reaction workers per step.")
    parser.add_argument(
        "--online-rate-scale",
        type=float,
        help="Scale the online probability derived from each user's activity and platform habit.",
    )
    parser.add_argument(
        "--min-online-probability",
        type=float,
        help="Minimum probability that any sampled user is online in a step.",
    )
    parser.add_argument("--macro-size", type=int)
    parser.add_argument("--micro-size", type=int)
    parser.add_argument("--total-users", type=int, help="Alias for the total simulated population size.")
    parser.add_argument("--llm-user-count", type=int, help="Number of selected users modeled with LLM-user cognition.")
    parser.add_argument("--abm-user-count", type=int, help="Number of users modeled only with the ABM layer.")
    parser.add_argument("--seed", type=int)
    parser.add_argument("--enable-mind-distillation", action="store_true")
    parser.add_argument("--distillation-strength", type=float)
    parser.add_argument("--enable-llm-users", action="store_true", help="Use LLM cognition for selected micro users.")
    parser.add_argument("--llm-base-url")
    parser.add_argument("--llm-model")
    parser.add_argument("--llm-api-key-env")
    parser.add_argument("--llm-max-calls", type=int, help="Maximum real LLM API calls allowed per simulation run.")
    args = parser.parse_args()
    _validate_size_args(parser, args)
    progress_reporter = TerminalProgressReporter() if args.progress else None
    if args.batch:
        if args.batch_dry_run:
            plan = plan_batch_job(args.batch, output_dir=args.batch_output_dir, summary_report_path=args.batch_report)
            _progress(progress_reporter, "batch_plan", plan)
            if args.batch_plan_output:
                save_json(plan, args.batch_plan_output)
            _emit_output(plan, args.batch_plan_output, "Batch 计划", args.print_json)
            return
        manifest = run_batch_job(
            args.batch,
            output_dir=args.batch_output_dir,
            summary_report_path=args.batch_report,
            progress_reporter=progress_reporter,
        )
        manifest_path = Path(str(manifest["output_dir"])) / "manifest.json"
        _emit_output(manifest, manifest_path, "Batch 结果", args.print_json)
        return
    if args.validation_suite:
        suite = aggregate_validation_summaries(load_validation_summaries(args.validation_suite))
        if args.validation_suite_output:
            save_json(suite, args.validation_suite_output)
        _emit_output(suite, args.validation_suite_output, "验证汇总", args.print_json)
        return
    if args.validate:
        if not args.prediction:
            parser.error("--validate requires --prediction")
        prediction = json.loads(args.prediction.read_text(encoding="utf-8"))
        validation = validate_prediction(prediction, load_validation_case(args.validate))
        if args.validation_output:
            save_json(validation, args.validation_output)
        _emit_output(validation, args.validation_output, "验证结果", args.print_json)
        return
    compare_modes = [args.compare_strategies, args.compare_content, args.compare_grid]
    if sum(bool(mode) for mode in compare_modes) > 1:
        parser.error("choose only one of --compare-strategies, --compare-content, or --compare-grid")
    user_pool = load_user_pool(args.user_pool) if args.user_pool else None
    mind_model = _build_mind_model(args)

    if args.experiment:
        spec = load_experiment(args.experiment)
        if user_pool is None:
            user_pool = _load_spec_user_pool(spec, args.experiment)
        mind_model = _build_mind_model(args, spec)
        spec = replace(spec, config=_apply_overrides(spec.config, args))
        spec = _apply_campaign_overrides(spec, args)
        if spec.task_campaign_enabled() and any(compare_modes):
            parser.error("task-content campaign is one mixed single-target simulation; comparison modes are not supported")
        if args.enable_mind_distillation or args.distillation_strength is not None:
            mind_distillation = dict(spec.micro_mind_distillation)
            if args.enable_mind_distillation:
                mind_distillation["enabled"] = True
            if args.distillation_strength is not None:
                mind_distillation["strength"] = args.distillation_strength
            spec = replace(spec, micro_mind_distillation=mind_distillation)
        if args.compare_strategies:
            comparison = run_strategy_comparison(
                spec,
                user_pool=user_pool,
                replicates=args.replicates,
                mind_model=mind_model,
                progress_reporter=progress_reporter,
            )
            if args.report or args.markdown_report:
                comparison = attach_report(comparison, top_k=args.report_top_k)
            if args.markdown_report:
                _write_markdown_report(comparison, args.markdown_report)
            if args.output:
                save_json(comparison, args.output)
            _emit_output(comparison, args.output, "策略对比结果", args.print_json)
            return
        if args.compare_content:
            comparison = run_content_comparison(
                spec,
                user_pool=user_pool,
                replicates=args.replicates,
                mind_model=mind_model,
                progress_reporter=progress_reporter,
            )
            if args.report or args.markdown_report:
                comparison = attach_report(comparison, top_k=args.report_top_k)
            if args.markdown_report:
                _write_markdown_report(comparison, args.markdown_report)
            if args.output:
                save_json(comparison, args.output)
            _emit_output(comparison, args.output, "内容对比结果", args.print_json)
            return
        if args.compare_grid:
            comparison = run_grid_comparison(
                spec,
                user_pool=user_pool,
                replicates=args.replicates,
                mind_model=mind_model,
                progress_reporter=progress_reporter,
            )
            if args.report or args.markdown_report:
                comparison = attach_report(comparison, top_k=args.report_top_k)
            if args.markdown_report:
                _write_markdown_report(comparison, args.markdown_report)
            if args.output:
                save_json(comparison, args.output)
            _emit_output(comparison, args.output, "网格对比结果", args.print_json)
            return
        if spec.task_campaign_enabled():
            result = run_task_campaign(
                spec,
                experiment_path=args.experiment,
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
    elif args.demo or not args.goal:
        config = _apply_overrides(SimulationConfig(), args)
        if user_pool:
            target, background = demo_content()
            result = SimulationRunner(
                config,
                user_pool=user_pool,
                mind_model=mind_model,
                progress_reporter=progress_reporter,
            ).run(
                demo_goal(),
                target,
                background,
            )
        else:
            result = run_demo(config, mind_model=mind_model, progress_reporter=progress_reporter)
    else:
        config = _apply_overrides(SimulationConfig(), args)
        goal_data = json.loads(args.goal.read_text(encoding="utf-8"))
        goal = SimulationGoal.from_dict(goal_data)
        target, background = demo_content()
        result = SimulationRunner(
            config,
            user_pool=user_pool,
            mind_model=mind_model,
            progress_reporter=progress_reporter,
        ).run(goal, target, background)

    if args.output:
        save_result(result, args.output)

    _emit_output(result_to_dict(result), args.output, "模拟结果", args.print_json)


def _write_markdown_report(comparison: dict, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(render_markdown_report(comparison), encoding="utf-8")


def _emit_output(
    data: dict,
    output_path: str | Path | None,
    label: str,
    print_json: bool = False,
) -> None:
    if print_json or output_path is None:
        print(json.dumps(data, ensure_ascii=False, indent=2))
        return
    print(f"{label}已保存: {output_path}")
    summary = _compact_summary(data)
    if summary:
        print(f"摘要: {summary}")


def _compact_summary(data: dict) -> str:
    if "target_metrics" in data:
        metrics = data.get("target_metrics", {})
        return (
            f"target={data.get('target_content_id', '-')} | "
            f"exposures={_fmt_number(metrics.get('exposures', 0))} | "
            f"engagement={_fmt_number(metrics.get('engagement', 0))} | "
            f"ctr={_fmt_rate(metrics.get('ctr', 0))} | "
            f"share={_fmt_rate(metrics.get('share_rate', 0))}"
        )
    ranking = data.get("ranking")
    if isinstance(ranking, list):
        candidate_count = len(data.get("variants", data.get("combinations", [])))
        best = ranking[0] if ranking else {}
        return (
            f"candidates={candidate_count} | best={best.get('name', '-')} | "
            f"score={_fmt_number(best.get('score', 0))}"
        )
    if "completed_tasks" in data:
        return (
            f"completed={data.get('completed_tasks', 0)}/{data.get('task_count', 0)} | "
            f"failed={data.get('failed_tasks', 0)} | "
            f"validation_passed={data.get('validation_passed', 0)}"
        )
    if "planned_tasks" in data:
        return (
            f"ready={data.get('ready', False)} | planned={data.get('planned_tasks', 0)}/"
            f"{data.get('task_count', 0)} | llm_calls={data.get('estimated_llm_api_calls', 0)}"
        )
    if "passed" in data:
        return (
            f"passed={data.get('passed', False)} | metrics={data.get('metric_count', 0)} | "
            f"mae={_fmt_number(data.get('mean_absolute_error', 0))}"
        )
    if "case_count" in data:
        return (
            f"cases={data.get('case_count', 0)} | metrics={data.get('metric_count', 0)} | "
            f"missing={data.get('missing_prediction_count', 0)}"
        )
    return ""


def _fmt_number(value) -> str:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return "0"
    if number.is_integer():
        return str(int(number))
    return f"{number:.4f}"


def _fmt_rate(value) -> str:
    try:
        return f"{float(value):.3f}"
    except (TypeError, ValueError):
        return "0.000"


def _progress(progress_reporter, method_name: str, *args) -> None:
    callback = getattr(progress_reporter, method_name, None)
    if callable(callback):
        callback(*args)


def _build_mind_model(args: argparse.Namespace, spec=None) -> LLMUserMindModel | None:
    llm_user = dict(getattr(spec, "llm_user", {}) or {})
    enabled = bool(args.enable_llm_users or llm_user.get("enabled", False))
    if not enabled:
        return None
    config = LLMUserConfig(
        base_url=args.llm_base_url or str(llm_user.get("base_url", DEFAULT_LLM_BASE_URL)),
        model=args.llm_model or str(llm_user.get("model", DEFAULT_LLM_MODEL)),
        api_key_env=args.llm_api_key_env or str(llm_user.get("api_key_env", "RECSPREADSIM_LLM_API_KEY")),
        timeout_seconds=float(llm_user.get("timeout_seconds", 30.0)),
        cache_enabled=bool(llm_user.get("cache_enabled", True)),
        max_calls_per_run=args.llm_max_calls
        if args.llm_max_calls is not None
        else _optional_int(llm_user.get("max_calls_per_run")),
    )
    return LLMUserMindModel.from_config(config)


def _validate_size_args(parser: argparse.ArgumentParser, args: argparse.Namespace) -> None:
    if args.total_users is not None and args.macro_size is not None and args.total_users != args.macro_size:
        parser.error("--total-users and --macro-size describe the same value; provide one value")
    if args.llm_user_count is not None and args.micro_size is not None and args.llm_user_count != args.micro_size:
        parser.error("--llm-user-count and --micro-size describe the same value; provide one value")
    if args.abm_user_count is not None and (args.total_users is not None or args.macro_size is not None):
        parser.error("--abm-user-count can be combined with --llm-user-count, not with total-user overrides")

    total = args.total_users if args.total_users is not None else args.macro_size
    llm_users = args.llm_user_count if args.llm_user_count is not None else args.micro_size
    for name, value in (
        ("--steps", args.steps),
        ("--feed-size", args.feed_size),
        ("--min-feed-size", args.min_feed_size),
        ("--total-users", total),
        ("--llm-user-count", llm_users),
        ("--abm-user-count", args.abm_user_count),
        ("--llm-max-calls", args.llm_max_calls),
        ("--task-content-count", args.task_content_count),
        ("--oasis-content-count", args.oasis_content_count),
    ):
        if value is not None and value < 0:
            parser.error(f"{name} must be non-negative")
    if total is not None and llm_users is not None and llm_users > total:
        parser.error("--llm-user-count cannot exceed --total-users")
    if args.parallel_workers is not None and args.parallel_workers < 1:
        parser.error("--parallel-workers must be at least 1")
    if args.task_content_count is not None and args.task_content_count < 1:
        parser.error("--task-content-count must be at least 1")
    if args.online_rate_scale is not None and args.online_rate_scale < 0.0:
        parser.error("--online-rate-scale must be non-negative")
    if args.min_online_probability is not None and not 0.0 <= args.min_online_probability <= 1.0:
        parser.error("--min-online-probability must be between 0 and 1")
    if (
        args.feed_size is not None
        and args.min_feed_size is not None
        and args.min_feed_size > args.feed_size
    ):
        parser.error("--min-feed-size cannot exceed --feed-size")


def _apply_campaign_overrides(spec, args: argparse.Namespace):
    generation = dict(spec.task_content_generation)
    oasis_pool = dict(spec.oasis_content_pool)
    result_analysis = dict(spec.result_analysis)
    if args.enable_task_campaign or args.task_content_count is not None:
        generation["enabled"] = True
    if args.task_content_count is not None:
        generation["count"] = args.task_content_count
    if args.oasis_content_count is not None:
        oasis_pool["sample_size"] = args.oasis_content_count
    if args.disable_result_analysis:
        result_analysis["enabled"] = False

    llm = dict(generation.get("llm", {}) or {})
    if args.campaign_llm_base_url:
        llm["base_url"] = args.campaign_llm_base_url
    if args.campaign_llm_model:
        llm["model"] = args.campaign_llm_model
    if args.campaign_llm_api_key_env:
        llm["api_key_env"] = args.campaign_llm_api_key_env
    if llm:
        generation["llm"] = llm
    return replace(
        spec,
        task_content_generation=generation,
        oasis_content_pool=oasis_pool,
        result_analysis=result_analysis,
    )


def _optional_int(value) -> int | None:
    if value in (None, ""):
        return None
    return int(value)


def _load_spec_user_pool(spec, experiment_path: Path):
    pool_path = spec.user_pool_path()
    if not pool_path:
        return None
    path = Path(pool_path)
    if not path.is_absolute() and not path.exists():
        path = experiment_path.parent / path
    return load_user_pool(path)
