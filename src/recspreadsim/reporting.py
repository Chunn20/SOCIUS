from __future__ import annotations

from typing import Any

from recspreadsim.validation import aggregate_validation_summaries


def build_comparison_report(comparison: dict[str, Any], top_k: int = 3) -> dict[str, Any]:
    rows = comparison.get("combinations") or comparison.get("variants") or []
    ranking = comparison.get("ranking", [])
    if not rows or not ranking:
        return {
            "summary": "No comparison rows are available.",
            "top": [],
            "risk_flags": [],
            "next_actions": ["run at least one simulation comparison before generating a report"],
        }

    row_by_name = {row["name"]: row for row in rows}
    top_ranked = ranking[:top_k]
    top_rows = [row_by_name[item["name"]] for item in top_ranked if item["name"] in row_by_name]
    best = top_rows[0]
    best_result = best["result"]
    replicate_summary = best.get("replicate_summary", {})
    best_metrics = replicate_summary.get("target_metrics_mean", best_result["target_metrics"])
    best_cognition = replicate_summary.get("cognitive_summary_mean", best_result["cognitive_summary"])
    best_impact = replicate_summary.get("user_impact_summary_mean", best_result.get("user_impact_summary", {}))

    risk_flags = _risk_flags(best_metrics, best_cognition)
    risk_flags.extend(_impact_risk_flags(best_impact))
    next_actions = list(best_result.get("optimization_suggestions", []))
    influence = best_result.get("influence_summary", {})
    amplifier_segments = influence.get("amplifier_segments", []) if isinstance(influence, dict) else []
    if amplifier_segments:
        segment = amplifier_segments[0].get("segment", "top amplifier segment")
        next_actions.append(f"prioritize seed users from segment '{segment}' in the next launch plan")
    impact = best_result.get("user_impact_summary", {})
    segment_impacts = impact.get("segment_impacts", []) if isinstance(impact, dict) else []
    if segment_impacts:
        segment = segment_impacts[0].get("segment", "top impact segment")
        next_actions.append(f"monitor belief and memory movement in segment '{segment}' during rollout")
    if not risk_flags:
        next_actions.append("validate the top-ranked option with a larger user pool or stronger platform calibration")

    return {
        "summary": _summary(best, best_metrics, best_cognition),
        "best": _compact_row(best),
        "top": [_compact_row(row) for row in top_rows],
        "risk_flags": risk_flags,
        "next_actions": next_actions,
        "scoring_weights": comparison.get("scoring_weights", {}),
    }


def attach_report(comparison: dict[str, Any], top_k: int = 3) -> dict[str, Any]:
    enriched = dict(comparison)
    enriched["report"] = build_comparison_report(comparison, top_k=top_k)
    return enriched


def render_markdown_report(comparison: dict[str, Any], title: str = "Propagation Simulation Report") -> str:
    report = comparison.get("report") or build_comparison_report(comparison)
    best = report.get("best", {})
    lines = [
        f"# {title}",
        "",
        "## Summary",
        "",
        str(report.get("summary", "No summary available.")),
        "",
    ]

    if best:
        lines.extend(
            [
                "## Best Option",
                "",
                f"- Name: `{best.get('name', 'unknown')}`",
                f"- Score: {_fmt(best.get('score', 0.0))}",
                f"- Score Std: {_fmt(best.get('score_std', 0.0))}",
            ]
        )
        if "content_variant" in best:
            lines.append(f"- Content Variant: `{best['content_variant']}`")
        if "strategy_variant" in best:
            lines.append(f"- Strategy Variant: `{best['strategy_variant']}`")
        metrics = best.get("target_metrics", {})
        cognition = best.get("cognitive_summary", {})
        impact = best.get("user_impact_summary", {})
        population = best.get("population_summary", {})
        user_pool = best.get("user_pool_summary", {})
        lines.extend(
            [
                f"- CTR: {_fmt(metrics.get('ctr', 0.0))}",
                f"- Share Rate: {_fmt(metrics.get('share_rate', 0.0))}",
                f"- Engagement: {_fmt(metrics.get('engagement', 0.0))}",
                f"- Credibility: {_fmt(cognition.get('credibility', 0.0))}",
                f"- Belief Delta: {_fmt(impact.get('average_belief_delta', 0.0))}",
                f"- Memory Retention: {_fmt(impact.get('memory_retention_rate', 0.0))}",
                f"- Sampled Users: {_fmt(population.get('sampled_total_users', 0.0))}",
                f"- Active LLM Users: {_fmt(population.get('active_llm_users', 0.0))}",
                f"- Active ABM Users: {_fmt(population.get('active_abm_users', 0.0))}",
                f"- Execution Mode: `{population.get('execution_mode', 'unknown')}`",
                f"- Recommender Mode: `{population.get('recommender_mode', 'unknown')}`",
                f"- Parallel Workers: {_fmt(population.get('parallel_workers', 0.0))}",
                f"- Average Online Rate: {_fmt(population.get('average_online_rate', 0.0))}",
                f"- User Pool: `{user_pool.get('provider', 'unknown')}`",
                f"- Matched Candidates: {_fmt(user_pool.get('matched_candidates', 0.0))}",
                "",
            ]
        )

    top_rows = report.get("top", [])
    if top_rows:
        lines.extend(
            [
                "## Top Options",
                "",
                "| Rank | Name | Score | Score Std | CTR | Share | Credibility |",
                "|---:|---|---:|---:|---:|---:|---:|",
            ]
        )
        for index, row in enumerate(top_rows, start=1):
            metrics = row.get("target_metrics", {})
            cognition = row.get("cognitive_summary", {})
            lines.append(
                "| "
                + " | ".join(
                    [
                        str(index),
                        f"`{row.get('name', 'unknown')}`",
                        _fmt(row.get("score", 0.0)),
                        _fmt(row.get("score_std", 0.0)),
                        _fmt(metrics.get("ctr", 0.0)),
                        _fmt(metrics.get("share_rate", 0.0)),
                        _fmt(cognition.get("credibility", 0.0)),
                    ]
                )
                + " |"
            )
        lines.append("")

    amplifier_segments = _best_list(best, "influence_summary", "amplifier_segments")
    if amplifier_segments:
        lines.extend(
            [
                "## Amplifier Segments",
                "",
                "| Segment | Influence | Exposures | Shares | Comments |",
                "|---|---:|---:|---:|---:|",
            ]
        )
        for segment in amplifier_segments[:5]:
            lines.append(
                "| "
                + " | ".join(
                    [
                        str(segment.get("segment", "unknown")),
                        _fmt(segment.get("influence_score", 0.0)),
                        _fmt(segment.get("exposures", 0.0)),
                        _fmt(segment.get("shares", 0.0)),
                        _fmt(segment.get("comments", 0.0)),
                    ]
                )
                + " |"
            )
        lines.append("")

    segment_impacts = _best_list(best, "user_impact_summary", "segment_impacts")
    if segment_impacts:
        lines.extend(
            [
                "## User Impact Segments",
                "",
                "| Segment | Belief Delta | Trust Delta | Memory Retention | Impact Score |",
                "|---|---:|---:|---:|---:|",
            ]
        )
        for segment in segment_impacts[:5]:
            lines.append(
                "| "
                + " | ".join(
                    [
                        str(segment.get("segment", "unknown")),
                        _fmt(segment.get("average_belief_delta", 0.0)),
                        _fmt(segment.get("average_trust_delta", 0.0)),
                        _fmt(segment.get("memory_retention_rate", 0.0)),
                        _fmt(segment.get("impact_score", 0.0)),
                    ]
                )
                + " |"
            )
        lines.append("")

    llm_summary = best.get("llm_summary", {})
    if isinstance(llm_summary, dict) and llm_summary.get("enabled"):
        max_calls = llm_summary.get("max_calls_per_run")
        lines.extend(
            [
                "## LLM-user Audit",
                "",
                f"- Model: `{llm_summary.get('model', 'unknown')}`",
                f"- Max API Calls: {_fmt(max_calls) if max_calls is not None else 'unlimited'}",
                f"- Eligible Responses: {_fmt(llm_summary.get('llm_eligible', 0.0))}",
                f"- API Calls: {_fmt(llm_summary.get('llm_calls', 0.0))}",
                f"- Budget Skips: {_fmt(llm_summary.get('llm_budget_skips', 0.0))}",
                f"- Cache Hits: {_fmt(llm_summary.get('llm_cache_hits', 0.0))}",
                f"- Successes: {_fmt(llm_summary.get('llm_successes', 0.0))}",
                f"- Fallbacks: {_fmt(llm_summary.get('fallbacks', 0.0))}",
                "",
            ]
        )

    risk_flags = report.get("risk_flags", [])
    if risk_flags:
        lines.extend(["## Risk Flags", ""])
        lines.extend(f"- {flag}" for flag in risk_flags)
        lines.append("")

    next_actions = report.get("next_actions", [])
    if next_actions:
        lines.extend(["## Next Actions", ""])
        lines.extend(f"- {action}" for action in next_actions)
        lines.append("")

    weights = report.get("scoring_weights", {})
    if weights:
        lines.extend(["## Scoring Weights", ""])
        lines.extend(f"- `{key}`: {_fmt(value)}" for key, value in weights.items())
        lines.append("")

    return "\n".join(lines).rstrip() + "\n"


def build_batch_report(manifest: dict[str, Any]) -> dict[str, Any]:
    tasks = manifest.get("tasks", [])
    failed = [task for task in tasks if task.get("status") == "failed"]
    validation_summaries = []
    for task in tasks:
        validation = task.get("validation", {})
        if isinstance(validation, dict) and validation:
            summary = dict(validation)
            summary["task"] = task.get("name", "unknown")
            validation_summaries.append(summary)
    validations = [
        {
            "task": task.get("name", "unknown"),
            "passed": task.get("validation", {}).get("passed"),
            "mean_absolute_error": task.get("validation", {}).get("mean_absolute_error"),
            "max_absolute_error": task.get("validation", {}).get("max_absolute_error"),
            "case_id": task.get("validation", {}).get("case_id", ""),
            "output_path": task.get("validation", {}).get("output_path", ""),
        }
        for task in tasks
        if isinstance(task.get("validation"), dict) and task.get("validation")
    ]
    validation_suite = manifest.get("validation_suite")
    if not isinstance(validation_suite, dict):
        validation_suite = aggregate_validation_summaries(validation_summaries)
    validation_pass_rate = _safe_rate(manifest.get("validation_passed", 0), manifest.get("validation_tasks", 0))
    completion_rate = _safe_rate(manifest.get("completed_tasks", 0), manifest.get("task_count", 0))
    return {
        "summary": (
            f"{manifest.get('name', 'batch job')} completed {manifest.get('completed_tasks', 0)} "
            f"of {manifest.get('task_count', 0)} tasks with {manifest.get('failed_tasks', 0)} failures."
        ),
        "completion_rate": completion_rate,
        "validation_pass_rate": validation_pass_rate,
        "failed_tasks": [
            {
                "name": task.get("name", "unknown"),
                "mode": task.get("mode", "unknown"),
                "error_type": task.get("error_type", ""),
                "error": task.get("error", ""),
            }
            for task in failed
        ],
        "validations": validations,
        "validation_suite": validation_suite,
        "next_actions": _batch_next_actions(manifest, failed, validations, validation_suite),
    }


def render_batch_markdown_report(manifest: dict[str, Any], title: str = "Batch Simulation Report") -> str:
    report = build_batch_report(manifest)
    lines = [
        f"# {title}",
        "",
        "## Summary",
        "",
        str(report["summary"]),
        "",
        f"- Completion Rate: {_fmt(report['completion_rate'])}",
        f"- Validation Pass Rate: {_fmt(report['validation_pass_rate'])}",
        f"- Output Dir: `{manifest.get('output_dir', '')}`",
        "",
        "## Task Status",
        "",
        "| Task | Mode | Status | Output |",
        "|---|---|---|---|",
    ]
    for task in manifest.get("tasks", []):
        output_path = task.get("output_path") or task.get("markdown_path") or ""
        lines.append(
            "| "
            + " | ".join(
                [
                    str(task.get("name", "unknown")),
                    str(task.get("mode", "unknown")),
                    str(task.get("status", "unknown")),
                    f"`{output_path}`" if output_path else "",
                ]
            )
            + " |"
        )
    lines.append("")

    if report["validations"]:
        lines.extend(
            [
                "## Validation",
                "",
                "| Task | Case | Passed | MAE | Max Error |",
                "|---|---|---:|---:|---:|",
            ]
        )
        for item in report["validations"]:
            lines.append(
                "| "
                + " | ".join(
                    [
                        str(item.get("task", "unknown")),
                        str(item.get("case_id", "")),
                        str(item.get("passed", "")),
                        _fmt(item.get("mean_absolute_error", "")),
                        _fmt(item.get("max_absolute_error", "")),
                    ]
                )
                + " |"
            )
        lines.append("")

    suite = report.get("validation_suite", {})
    metric_rows = suite.get("metrics", []) if isinstance(suite, dict) else []
    if metric_rows:
        lines.extend(
            [
                "## Validation Metrics",
                "",
                f"- Case Pass Rate: {_fmt(suite.get('case_pass_rate', 0.0))}",
                f"- Metric Pass Rate: {_fmt(suite.get('metric_pass_rate', 0.0))}",
                f"- Missing Predictions: {_fmt(suite.get('missing_prediction_count', 0.0))}",
                "",
                "| Metric | Cases | Pass Rate | MAE | Mean Error | Max Error | Direction | Worst Case |",
                "|---|---:|---:|---:|---:|---:|---|---|",
            ]
        )
        for item in metric_rows[:10]:
            lines.append(
                "| "
                + " | ".join(
                    [
                        str(item.get("metric", "")),
                        _fmt(item.get("count", 0.0)),
                        _fmt(item.get("pass_rate", 0.0)),
                        _fmt(item.get("mean_absolute_error", "")),
                        _fmt(item.get("mean_error", "")),
                        _fmt(item.get("max_absolute_error", "")),
                        str(item.get("calibration_direction", "")),
                        str(item.get("worst_case_id", "")),
                    ]
                )
                + " |"
            )
        lines.append("")

    calibration_hints = suite.get("calibration_hints", []) if isinstance(suite, dict) else []
    if calibration_hints:
        lines.extend(
            [
                "## Calibration Hints",
                "",
                "| Priority | Metric | Subsystem | Adjustment | Evidence |",
                "|---|---|---|---|---|",
            ]
        )
        for hint in calibration_hints[:8]:
            evidence = hint.get("evidence", {}) if isinstance(hint.get("evidence"), dict) else {}
            worst_case = evidence.get("worst_case_id") or evidence.get("missing_prediction_count", "")
            lines.append(
                "| "
                + " | ".join(
                    [
                        str(hint.get("priority", "")),
                        str(hint.get("metric", "")),
                        str(hint.get("subsystem", "")),
                        str(hint.get("suggested_adjustment", "")),
                        str(worst_case),
                    ]
                )
                + " |"
            )
        lines.append("")

    if report["failed_tasks"]:
        lines.extend(["## Failed Tasks", ""])
        for task in report["failed_tasks"]:
            lines.append(
                f"- `{task.get('name', 'unknown')}` ({task.get('mode', 'unknown')}): "
                f"{task.get('error_type', '')} {task.get('error', '')}".strip()
            )
        lines.append("")

    if report["next_actions"]:
        lines.extend(["## Next Actions", ""])
        lines.extend(f"- {action}" for action in report["next_actions"])
        lines.append("")

    return "\n".join(lines).rstrip() + "\n"


def _summary(row: dict[str, Any], metrics: dict[str, float], cognition: dict[str, float]) -> str:
    label = row.get("name", "best option")
    ctr = metrics.get("ctr", 0.0)
    share_rate = metrics.get("share_rate", 0.0)
    credibility = cognition.get("credibility", 0.0)
    risk = metrics.get("negative_feedback_rate", 0.0)
    score_std = row.get("score_std", 0.0)
    stability = f" with score std {score_std:.3f}" if row.get("replicates", 1) > 1 else ""
    return (
        f"{label} ranks highest with CTR {ctr:.3f}, share rate {share_rate:.3f}, "
        f"credibility {credibility:.3f}, and negative feedback {risk:.3f}{stability}."
    )


def _compact_row(row: dict[str, Any]) -> dict[str, Any]:
    result = row["result"]
    replicate_summary = row.get("replicate_summary", {})
    impact_summary = result.get("user_impact_summary", {})
    if replicate_summary.get("user_impact_summary_mean") and isinstance(impact_summary, dict):
        impact_summary = {**impact_summary, **replicate_summary["user_impact_summary_mean"]}
    compact = {
        "name": row["name"],
        "score": row["score"],
        "score_std": row.get("score_std", 0.0),
        "target_metrics": replicate_summary.get("target_metrics_mean", result["target_metrics"]),
        "cognitive_summary": replicate_summary.get("cognitive_summary_mean", result["cognitive_summary"]),
        "influence_summary": result.get("influence_summary", {}),
        "user_impact_summary": impact_summary,
        "user_pool_summary": result.get("user_pool_summary", {}),
        "population_summary": result.get("population_summary", {}),
        "llm_summary": result.get("llm_summary", {}),
    }
    if replicate_summary:
        compact["replicates"] = row.get("replicates", 1)
        compact["replicate_summary"] = replicate_summary
    for key in ("content_variant", "content_id", "strategy_variant", "rec_weights"):
        if key in row:
            compact[key] = row[key]
    return compact


def _risk_flags(metrics: dict[str, float], cognition: dict[str, float]) -> list[str]:
    flags = []
    if metrics.get("negative_feedback_rate", 0.0) >= 0.15:
        flags.append("negative feedback risk is high")
    if cognition.get("credibility", 1.0) < 0.50:
        flags.append("credibility is weak")
    if metrics.get("share_rate", 0.0) < 0.05:
        flags.append("sharing motivation may be weak")
    if cognition.get("emotion", 1.0) < 0.45:
        flags.append("emotional resonance may be weak")
    return flags


def _impact_risk_flags(impact: dict[str, Any]) -> list[str]:
    flags = []
    if impact.get("average_trust_delta", 0.0) < -0.02:
        flags.append("user trust may decline after exposure")
    if impact.get("negative_feedback_rate", 0.0) >= 0.15:
        flags.append("user impact includes elevated negative feedback")
    return flags


def _fmt(value: Any) -> str:
    if isinstance(value, (int, float)):
        return f"{float(value):.3f}"
    return str(value)


def _safe_rate(numerator: Any, denominator: Any) -> float:
    denominator = float(denominator or 0.0)
    if denominator <= 0.0:
        return 0.0
    return float(numerator or 0.0) / denominator


def _batch_next_actions(
    manifest: dict[str, Any],
    failed: list[dict[str, Any]],
    validations: list[dict[str, Any]],
    validation_suite: dict[str, Any],
) -> list[str]:
    actions = []
    if failed:
        actions.append("inspect failed task errors before trusting aggregate conclusions")
    if not validations:
        actions.append("attach observed case metrics to at least one task for real-case validation")
    elif manifest.get("validation_failed", 0):
        actions.append("review validation misses and recalibrate platform weights or user pool filters")
    focus = validation_suite.get("calibration_focus", []) if isinstance(validation_suite, dict) else []
    for item in focus[:2]:
        metric = item.get("metric", "metric")
        direction = item.get("calibration_direction", "needs recalibration")
        actions.append(f"recalibrate `{metric}` because {direction} across observed cases")
    hints = validation_suite.get("calibration_hints", []) if isinstance(validation_suite, dict) else []
    for hint in hints[:2]:
        subsystem = hint.get("subsystem", "simulation subsystem")
        metric = hint.get("metric", "metric")
        adjustment = hint.get("suggested_adjustment", "inspect calibration")
        actions.append(f"{adjustment} for `{metric}` in {subsystem}")
    if manifest.get("completed_tasks", 0) > 1:
        actions.append("compare top-scoring task outputs before selecting a launch strategy")
    if not actions:
        actions.append("promote this batch template to a larger population and replicate sweep")
    return actions


def _best_list(row: dict[str, Any], section: str, key: str) -> list[dict[str, Any]]:
    value = row.get(section, {})
    if not isinstance(value, dict):
        return []
    items = value.get(key, [])
    return items if isinstance(items, list) else []
