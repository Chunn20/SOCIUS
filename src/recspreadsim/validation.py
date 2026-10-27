from __future__ import annotations

import json
from pathlib import Path
from statistics import mean
from typing import Any


DEFAULT_TOLERANCE = 0.10


def load_validation_case(path: str | Path) -> dict[str, Any]:
    return json.loads(Path(path).read_text(encoding="utf-8"))


def load_validation_summaries(paths: list[str | Path]) -> list[dict[str, Any]]:
    summaries = []
    for value in paths:
        path = Path(value)
        if path.is_dir():
            manifest_path = path / "manifest.json"
            if manifest_path.exists():
                payload = json.loads(manifest_path.read_text(encoding="utf-8"))
                summaries.extend(extract_validation_summaries(payload, source=str(manifest_path)))
                continue
            for item in sorted(path.glob("*.validation.json")):
                payload = json.loads(item.read_text(encoding="utf-8"))
                summaries.extend(extract_validation_summaries(payload, source=str(item)))
            continue
        payload = json.loads(path.read_text(encoding="utf-8"))
        summaries.extend(extract_validation_summaries(payload, source=str(path)))
    return summaries


def extract_validation_summaries(payload: Any, source: str = "") -> list[dict[str, Any]]:
    if isinstance(payload, list):
        summaries = []
        for item in payload:
            summaries.extend(extract_validation_summaries(item, source=source))
        return summaries
    if not isinstance(payload, dict):
        return []

    tasks = payload.get("tasks")
    if isinstance(tasks, list):
        summaries = []
        for task in tasks:
            if not isinstance(task, dict):
                continue
            validation = task.get("validation", {})
            if isinstance(validation, dict) and validation:
                summary = dict(validation)
                summary.setdefault("task", str(task.get("name", "")))
                if source:
                    summary.setdefault("validation_source", source)
                summaries.append(summary)
        return summaries

    validation = payload.get("validation")
    if isinstance(validation, dict) and validation:
        summary = dict(validation)
        summary.setdefault("task", str(payload.get("name", payload.get("task", ""))))
        if source:
            summary.setdefault("validation_source", source)
        return [summary]

    if isinstance(payload.get("comparisons"), list) and ("case_id" in payload or "passed" in payload):
        summary = dict(payload)
        if source:
            summary.setdefault("validation_source", source)
        return [summary]

    return []


def validate_prediction(
    prediction: dict[str, Any],
    validation_case: dict[str, Any],
    default_tolerance: float = DEFAULT_TOLERANCE,
) -> dict[str, Any]:
    observed = validation_case.get("observed", validation_case.get("observed_metrics", {}))
    if not isinstance(observed, dict) or not observed:
        raise ValueError("validation case requires a non-empty observed or observed_metrics object")

    payload = select_prediction_payload(prediction)
    predicted_metrics = _flatten_numeric(payload)
    observed_metrics = _flatten_numeric(observed)
    tolerances = _flatten_tolerances(validation_case.get("tolerances", {}))
    requested_metrics = validation_case.get("metrics")
    if requested_metrics:
        observed_metrics = {
            metric: value
            for metric, value in observed_metrics.items()
            if metric in set(str(item) for item in requested_metrics)
        }

    comparisons = []
    missing_predictions = []
    for metric, observed_value in sorted(observed_metrics.items()):
        if metric not in predicted_metrics:
            missing_predictions.append(metric)
            continue
        predicted_value = predicted_metrics[metric]
        error = predicted_value - observed_value
        abs_error = abs(error)
        tolerance = tolerances.get(metric, default_tolerance)
        comparisons.append(
            {
                "metric": metric,
                "predicted": predicted_value,
                "observed": observed_value,
                "error": error,
                "absolute_error": abs_error,
                "tolerance": tolerance,
                "within_tolerance": abs_error <= tolerance,
            }
        )

    absolute_errors = [item["absolute_error"] for item in comparisons]
    passed = bool(comparisons) and not missing_predictions and all(item["within_tolerance"] for item in comparisons)
    return {
        "case_id": str(validation_case.get("case_id", "validation_case")),
        "description": str(validation_case.get("description", "")),
        "prediction_source": str(validation_case.get("prediction_source", "")),
        "metric_count": len(comparisons),
        "missing_predictions": missing_predictions,
        "mean_absolute_error": mean(absolute_errors) if absolute_errors else None,
        "max_absolute_error": max(absolute_errors) if absolute_errors else None,
        "passed": passed,
        "comparisons": comparisons,
    }


def aggregate_validation_summaries(summaries: list[dict[str, Any]]) -> dict[str, Any]:
    cases = [summary for summary in summaries if isinstance(summary, dict) and summary]
    metric_rows: dict[str, list[dict[str, Any]]] = {}
    missing_predictions = []
    case_summaries = []
    all_errors = []
    all_absolute_errors = []

    for index, summary in enumerate(cases, start=1):
        task = str(summary.get("task", ""))
        case_id = str(summary.get("case_id", f"validation_case_{index}"))
        case_summaries.append(
            {
                "case_id": case_id,
                "task": task,
                "passed": bool(summary.get("passed", False)),
                "metric_count": int(summary.get("metric_count", 0) or 0),
                "mean_absolute_error": summary.get("mean_absolute_error"),
                "max_absolute_error": summary.get("max_absolute_error"),
            }
        )
        for metric in summary.get("missing_predictions", []) or []:
            missing_predictions.append(
                {
                    "case_id": case_id,
                    "task": task,
                    "metric": str(metric),
                }
            )
        for comparison in summary.get("comparisons", []) or []:
            if not isinstance(comparison, dict):
                continue
            metric = str(comparison.get("metric", ""))
            if not metric:
                continue
            error = _to_float(comparison.get("error"))
            absolute_error = _to_float(comparison.get("absolute_error"))
            if absolute_error is None and error is not None:
                absolute_error = abs(error)
            if error is None or absolute_error is None:
                continue
            row = {
                "case_id": case_id,
                "task": task,
                "metric": metric,
                "predicted": _to_float(comparison.get("predicted")),
                "observed": _to_float(comparison.get("observed")),
                "error": error,
                "absolute_error": absolute_error,
                "tolerance": _to_float(comparison.get("tolerance")),
                "within_tolerance": bool(comparison.get("within_tolerance", False)),
            }
            metric_rows.setdefault(metric, []).append(row)
            all_errors.append(error)
            all_absolute_errors.append(absolute_error)

    metrics = []
    passed_metric_count = 0
    for metric, rows in sorted(metric_rows.items()):
        errors = [row["error"] for row in rows]
        absolute_errors = [row["absolute_error"] for row in rows]
        passed_count = sum(1 for row in rows if row["within_tolerance"])
        passed_metric_count += passed_count
        worst = max(rows, key=lambda row: row["absolute_error"])
        mean_error = mean(errors)
        metrics.append(
            {
                "metric": metric,
                "count": len(rows),
                "passed_count": passed_count,
                "failed_count": len(rows) - passed_count,
                "pass_rate": _safe_rate(passed_count, len(rows)),
                "mean_error": mean_error,
                "mean_absolute_error": mean(absolute_errors),
                "max_absolute_error": max(absolute_errors),
                "calibration_direction": _calibration_direction(mean_error),
                "worst_case_id": worst["case_id"],
                "worst_task": worst["task"],
                "worst_absolute_error": worst["absolute_error"],
                "worst_error": worst["error"],
            }
        )

    metrics.sort(key=lambda item: (item["pass_rate"], -item["max_absolute_error"], item["metric"]))
    focus = [
        {
            "metric": item["metric"],
            "pass_rate": item["pass_rate"],
            "mean_absolute_error": item["mean_absolute_error"],
            "calibration_direction": item["calibration_direction"],
            "worst_case_id": item["worst_case_id"],
            "worst_task": item["worst_task"],
        }
        for item in metrics
        if item["failed_count"] > 0
    ][:3]
    calibration_hints = _build_calibration_hints(metrics, missing_predictions)

    passed_cases = sum(1 for summary in cases if summary.get("passed"))
    metric_count = len(all_absolute_errors)
    return {
        "case_count": len(cases),
        "passed_cases": passed_cases,
        "failed_cases": len(cases) - passed_cases,
        "case_pass_rate": _safe_rate(passed_cases, len(cases)),
        "metric_count": metric_count,
        "passed_metric_count": passed_metric_count,
        "failed_metric_count": metric_count - passed_metric_count,
        "metric_pass_rate": _safe_rate(passed_metric_count, metric_count),
        "missing_prediction_count": len(missing_predictions),
        "missing_predictions": missing_predictions,
        "mean_error": mean(all_errors) if all_errors else None,
        "mean_absolute_error": mean(all_absolute_errors) if all_absolute_errors else None,
        "max_absolute_error": max(all_absolute_errors) if all_absolute_errors else None,
        "metrics": metrics,
        "cases": case_summaries,
        "calibration_focus": focus,
        "calibration_hints": calibration_hints,
    }


def select_prediction_payload(prediction: dict[str, Any]) -> dict[str, Any]:
    if "target_metrics" in prediction:
        return prediction

    report = prediction.get("report")
    if isinstance(report, dict) and isinstance(report.get("best"), dict):
        return report["best"]

    ranking = prediction.get("ranking")
    rows = prediction.get("combinations") or prediction.get("variants")
    if isinstance(ranking, list) and ranking and isinstance(rows, list):
        best_name = ranking[0].get("name") if isinstance(ranking[0], dict) else None
        for row in rows:
            if isinstance(row, dict) and row.get("name") == best_name:
                return row.get("result", row)

    raise ValueError("prediction does not look like a simulation result or comparison output")


def _flatten_numeric(data: dict[str, Any], prefix: str = "") -> dict[str, float]:
    flattened = {}
    for key, value in data.items():
        name = f"{prefix}.{key}" if prefix else str(key)
        if isinstance(value, bool):
            continue
        if isinstance(value, (int, float)):
            flattened[name] = float(value)
        elif isinstance(value, dict):
            flattened.update(_flatten_numeric(value, name))
    return flattened


def _flatten_tolerances(data: dict[str, Any]) -> dict[str, float]:
    flattened = _flatten_numeric(data)
    return {metric: max(0.0, value) for metric, value in flattened.items()}


def _to_float(value: Any) -> float | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return float(value)
    return None


def _safe_rate(numerator: Any, denominator: Any) -> float:
    denominator = float(denominator or 0.0)
    if denominator <= 0.0:
        return 0.0
    return float(numerator or 0.0) / denominator


def _calibration_direction(mean_error: float) -> str:
    if mean_error > 0.01:
        return "prediction is too high"
    if mean_error < -0.01:
        return "prediction is too low"
    return "mixed or near calibrated"


def _build_calibration_hints(
    metrics: list[dict[str, Any]],
    missing_predictions: list[dict[str, str]],
) -> list[dict[str, Any]]:
    hints = []
    ranked_metrics = sorted(metrics, key=lambda item: (item["pass_rate"], -item["mean_absolute_error"], item["metric"]))
    for item in ranked_metrics:
        if item["failed_count"] <= 0:
            continue
        profile = _metric_calibration_profile(item["metric"])
        direction = item["calibration_direction"]
        adjustment = _adjustment_direction(direction)
        hints.append(
            {
                "metric": item["metric"],
                "priority": _hint_priority(item),
                "subsystem": profile["subsystem"],
                "parameter_family": profile["parameter_family"],
                "calibration_direction": direction,
                "suggested_adjustment": adjustment,
                "evidence": {
                    "pass_rate": item["pass_rate"],
                    "mean_error": item["mean_error"],
                    "mean_absolute_error": item["mean_absolute_error"],
                    "max_absolute_error": item["max_absolute_error"],
                    "worst_case_id": item["worst_case_id"],
                    "worst_task": item["worst_task"],
                },
                "suggested_actions": _suggested_actions(profile, adjustment, item["metric"]),
            }
        )

    missing_metrics = sorted({item["metric"] for item in missing_predictions})
    for metric in missing_metrics:
        profile = _metric_calibration_profile(metric)
        affected_cases = [
            {"case_id": item["case_id"], "task": item["task"]}
            for item in missing_predictions
            if item["metric"] == metric
        ]
        hints.append(
            {
                "metric": metric,
                "priority": "high",
                "subsystem": profile["subsystem"],
                "parameter_family": profile["parameter_family"],
                "calibration_direction": "missing prediction",
                "suggested_adjustment": "add metric output or mapping",
                "evidence": {
                    "missing_prediction_count": len(affected_cases),
                    "affected_cases": affected_cases,
                },
                "suggested_actions": [
                    f"map `{metric}` from simulation outputs before using this case for pass/fail gating",
                    "verify observed-case metric names match flattened simulation result keys",
                ],
            }
        )
    return hints[:10]


def _metric_calibration_profile(metric: str) -> dict[str, str]:
    name = metric.lower()
    if any(token in name for token in ("ctr", "click", "like", "comment", "engagement", "dwell")):
        return {
            "subsystem": "behavior_model",
            "parameter_family": "action propensity and engagement thresholds",
        }
    if any(token in name for token in ("share", "amplifier", "social")):
        return {
            "subsystem": "recommender_feedback",
            "parameter_family": "social amplification and share propensity",
        }
    if any(token in name for token in ("exposure", "impression", "reach")):
        return {
            "subsystem": "recommender",
            "parameter_family": "exposure allocation and recommendation weights",
        }
    if any(token in name for token in ("negative", "risk", "complaint", "unfollow")):
        return {
            "subsystem": "risk_model",
            "parameter_family": "negative feedback and controversy sensitivity",
        }
    if any(token in name for token in ("credibility", "emotion", "attention", "comprehension", "attitude")):
        return {
            "subsystem": "mind_model",
            "parameter_family": "cognitive response weights or LLM-user prompt calibration",
        }
    if any(token in name for token in ("belief", "trust", "memory", "retention")):
        return {
            "subsystem": "user_state_model",
            "parameter_family": "belief, trust, and memory update rates",
        }
    return {
        "subsystem": "validation_mapping",
        "parameter_family": "metric mapping or platform calibration",
    }


def _adjustment_direction(calibration_direction: str) -> str:
    if calibration_direction == "prediction is too high":
        return "decrease simulated value"
    if calibration_direction == "prediction is too low":
        return "increase simulated value"
    return "inspect variance and metric mapping"


def _hint_priority(metric: dict[str, Any]) -> str:
    if metric["pass_rate"] == 0.0 or metric["max_absolute_error"] >= 0.20:
        return "high"
    if metric["pass_rate"] < 0.75 or metric["max_absolute_error"] >= 0.10:
        return "medium"
    return "low"


def _suggested_actions(profile: dict[str, str], adjustment: str, metric: str) -> list[str]:
    subsystem = profile["subsystem"]
    actions = [f"{adjustment} for `{metric}` in {subsystem} calibration"]
    if subsystem == "recommender":
        actions.append("compare observed exposure distribution with rec_weights and feed_size assumptions")
    elif subsystem == "recommender_feedback":
        actions.append("check social amplification weights, seed-user selection, and share propensity")
    elif subsystem == "behavior_model":
        actions.append("recalibrate click, like, comment, or dwell thresholds against platform observations")
    elif subsystem == "risk_model":
        actions.append("revisit controversy sensitivity and negative feedback thresholds")
    elif subsystem == "mind_model":
        actions.append("review LLM-user prompts, cognitive priors, and micro-mind distillation strength")
    elif subsystem == "user_state_model":
        actions.append("check belief, trust, and memory update rates by audience segment")
    else:
        actions.append("confirm predicted and observed metrics use the same unit, window, and naming scheme")
    return actions
