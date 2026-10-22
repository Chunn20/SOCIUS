from __future__ import annotations

import json
from dataclasses import asdict, dataclass, field, replace
from pathlib import Path
from statistics import mean, pstdev
from typing import Any

from recspreadsim.calibration import PlatformCalibrator, normalize_weights
from recspreadsim.interfaces import MindModel, UserPoolProvider
from recspreadsim.models import ContentItem, SimulationConfig, SimulationGoal, SimulationResult
from recspreadsim.platform import SimulationRunner


@dataclass(frozen=True)
class StrategyVariant:
    name: str
    rec_weights: dict[str, float] | None = None
    seed_offset: int = 0
    use_calibrated_weights: bool = False

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "StrategyVariant":
        rec_weights = data.get("rec_weights")
        return cls(
            name=str(data["name"]),
            rec_weights={key: float(value) for key, value in rec_weights.items()} if rec_weights else None,
            seed_offset=int(data.get("seed_offset", 0)),
            use_calibrated_weights=bool(data.get("use_calibrated_weights", False)),
        )


@dataclass(frozen=True)
class ContentVariant:
    name: str
    content: ContentItem
    seed_offset: int = 0

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ContentVariant":
        content_data = data.get("content", data)
        content = ContentItem.from_dict(content_data)
        return cls(
            name=str(data.get("name", content.id)),
            content=content,
            seed_offset=int(data.get("seed_offset", 0)),
        )


@dataclass(frozen=True)
class ExperimentSpec:
    goal: SimulationGoal
    target_content: ContentItem
    background_content: list[ContentItem]
    config: SimulationConfig
    platform_observations: dict[str, float] = field(default_factory=dict)
    strategy_variants: list[StrategyVariant] = field(default_factory=list)
    content_variants: list[ContentVariant] = field(default_factory=list)
    micro_mind_distillation: dict[str, Any] = field(default_factory=dict)
    llm_user: dict[str, Any] = field(default_factory=dict)
    scoring_weights: dict[str, float] = field(default_factory=dict)
    user_pool: dict[str, Any] = field(default_factory=dict)
    oasis_content_pool: dict[str, Any] = field(default_factory=dict)
    task_content_generation: dict[str, Any] = field(default_factory=dict)
    result_analysis: dict[str, Any] = field(default_factory=dict)
    replicates: int = 1

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ExperimentSpec":
        return cls(
            goal=SimulationGoal.from_dict(data["goal"]),
            target_content=ContentItem.from_dict(data["target_content"]),
            background_content=[ContentItem.from_dict(item) for item in data.get("background_content", [])],
            config=SimulationConfig.from_dict(data.get("config", {})),
            platform_observations={
                key: float(value) for key, value in data.get("platform_observations", {}).items()
            },
            strategy_variants=[
                StrategyVariant.from_dict(item) for item in data.get("strategy_variants", [])
            ],
            content_variants=[
                ContentVariant.from_dict(item) for item in data.get("content_variants", [])
            ],
            micro_mind_distillation=dict(data.get("micro_mind_distillation", {})),
            llm_user=dict(data.get("llm_user", {})),
            scoring_weights={key: float(value) for key, value in data.get("scoring_weights", {}).items()},
            user_pool=dict(data.get("user_pool", {})),
            oasis_content_pool=dict(data.get("oasis_content_pool", {})),
            task_content_generation=dict(data.get("task_content_generation", {})),
            result_analysis=dict(data.get("result_analysis", {})),
            replicates=max(1, int(data.get("replicates", 1))),
        )

    def variants_or_default(self) -> list[StrategyVariant]:
        if self.strategy_variants:
            return self.strategy_variants
        return [StrategyVariant(name="baseline")]

    def content_variants_or_default(self) -> list[ContentVariant]:
        if self.content_variants:
            return self.content_variants
        return [ContentVariant(name="baseline", content=self.target_content)]

    def config_for_variant(self, variant: StrategyVariant) -> SimulationConfig:
        rec_weights = self.config.rec_weights
        if variant.use_calibrated_weights:
            rec_weights = PlatformCalibrator().estimate_rec_weights(
                platform=self.goal.platform,
                observations=self.platform_observations,
                baseline=rec_weights,
            )
        if variant.rec_weights:
            rec_weights = normalize_weights({**rec_weights, **variant.rec_weights})

        return replace(
            self.config,
            seed=self.config.seed + variant.seed_offset,
            rec_weights=rec_weights,
        )

    def distillation_enabled(self) -> bool:
        return bool(self.micro_mind_distillation.get("enabled", False))

    def distillation_strength(self) -> float:
        return float(self.micro_mind_distillation.get("strength", 0.35))

    def llm_user_enabled(self) -> bool:
        return bool(self.llm_user.get("enabled", False))

    def score_weights(self) -> dict[str, float]:
        if self.scoring_weights:
            return self.scoring_weights
        return {
            "engagement": 1.0,
            "share_rate": 100.0,
            "credibility": 10.0,
            "negative_feedback_rate": -100.0,
        }

    def user_pool_path(self) -> str:
        return str(self.user_pool.get("path", ""))

    def task_campaign_enabled(self) -> bool:
        return bool(self.task_content_generation.get("enabled", False))


def load_experiment(path: Path) -> ExperimentSpec:
    data = json.loads(path.read_text(encoding="utf-8"))
    return ExperimentSpec.from_dict(data)


def result_to_dict(result: SimulationResult) -> dict[str, Any]:
    return asdict(result)


def save_result(result: SimulationResult, path: Path) -> None:
    save_json(result_to_dict(result), path)


def save_json(data: dict[str, Any], path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


def run_strategy_comparison(
    spec: ExperimentSpec,
    user_pool: UserPoolProvider | None = None,
    replicates: int | None = None,
    mind_model: MindModel | None = None,
    progress_reporter=None,
) -> dict[str, Any]:
    variants = []
    scoring_weights = spec.score_weights()
    replicate_count = _replicate_count(spec, replicates)
    strategy_variants = spec.variants_or_default()
    _progress(progress_reporter, "comparison_started", "strategy", len(strategy_variants), replicate_count)
    for index, variant in enumerate(strategy_variants, start=1):
        _progress(progress_reporter, "comparison_item_started", variant.name, index, len(strategy_variants))
        config = spec.config_for_variant(variant)
        run_data = _run_replicated(
            spec=spec,
            base_config=config,
            target_content=spec.target_content,
            user_pool=user_pool,
            scoring_weights=scoring_weights,
            replicates=replicate_count,
            mind_model=mind_model,
            progress_reporter=progress_reporter,
        )
        _progress(progress_reporter, "comparison_item_completed", variant.name, run_data["score"], run_data["score_std"])
        variants.append(
            {
                "name": variant.name,
                "recommender_mode": config.recommender_mode,
                "rec_weights": config.rec_weights,
                "oasis_rec_weights": config.oasis_rec_weights,
                "seed": config.seed,
                **run_data,
            }
        )

    ranking = sorted(
        ({"name": item["name"], "score": item["score"], "score_std": item["score_std"]} for item in variants),
        key=lambda item: item["score"],
        reverse=True,
    )
    _progress(progress_reporter, "comparison_completed", "strategy", ranking)
    return {
        "goal": asdict(spec.goal),
        "target_content_id": spec.target_content.id,
        "scoring_weights": scoring_weights,
        "replicates": replicate_count,
        "variants": variants,
        "ranking": ranking,
    }


def run_content_comparison(
    spec: ExperimentSpec,
    user_pool: UserPoolProvider | None = None,
    replicates: int | None = None,
    mind_model: MindModel | None = None,
    progress_reporter=None,
) -> dict[str, Any]:
    variants = []
    scoring_weights = spec.score_weights()
    replicate_count = _replicate_count(spec, replicates)
    content_variants = spec.content_variants_or_default()
    _progress(progress_reporter, "comparison_started", "content", len(content_variants), replicate_count)
    for index, variant in enumerate(content_variants, start=1):
        _progress(progress_reporter, "comparison_item_started", variant.name, index, len(content_variants))
        config = replace(
            spec.config,
            seed=spec.config.seed + variant.seed_offset,
        )
        run_data = _run_replicated(
            spec=spec,
            base_config=config,
            target_content=variant.content,
            user_pool=user_pool,
            scoring_weights=scoring_weights,
            replicates=replicate_count,
            mind_model=mind_model,
            progress_reporter=progress_reporter,
        )
        _progress(progress_reporter, "comparison_item_completed", variant.name, run_data["score"], run_data["score_std"])
        variants.append(
            {
                "name": variant.name,
                "content_id": variant.content.id,
                "title": variant.content.title,
                "seed": config.seed,
                **run_data,
            }
        )

    ranking = sorted(
        (
            {
                "name": item["name"],
                "content_id": item["content_id"],
                "score": item["score"],
                "score_std": item["score_std"],
            }
            for item in variants
        ),
        key=lambda item: item["score"],
        reverse=True,
    )
    _progress(progress_reporter, "comparison_completed", "content", ranking)
    return {
        "goal": asdict(spec.goal),
        "scoring_weights": scoring_weights,
        "replicates": replicate_count,
        "variants": variants,
        "ranking": ranking,
    }


def run_grid_comparison(
    spec: ExperimentSpec,
    user_pool: UserPoolProvider | None = None,
    replicates: int | None = None,
    mind_model: MindModel | None = None,
    progress_reporter=None,
) -> dict[str, Any]:
    combinations = []
    scoring_weights = spec.score_weights()
    replicate_count = _replicate_count(spec, replicates)
    content_variants = spec.content_variants_or_default()
    strategy_variants = spec.variants_or_default()
    total_combinations = len(content_variants) * len(strategy_variants)
    _progress(progress_reporter, "comparison_started", "grid", total_combinations, replicate_count)
    combination_index = 0
    for content_variant in content_variants:
        for strategy_variant in strategy_variants:
            combination_index += 1
            combination_name = f"{content_variant.name}__{strategy_variant.name}"
            _progress(progress_reporter, "comparison_item_started", combination_name, combination_index, total_combinations)
            strategy_config = spec.config_for_variant(strategy_variant)
            config = replace(
                strategy_config,
                seed=strategy_config.seed + content_variant.seed_offset,
            )
            run_data = _run_replicated(
                spec=spec,
                base_config=config,
                target_content=content_variant.content,
                user_pool=user_pool,
                scoring_weights=scoring_weights,
                replicates=replicate_count,
                mind_model=mind_model,
                progress_reporter=progress_reporter,
            )
            _progress(progress_reporter, "comparison_item_completed", combination_name, run_data["score"], run_data["score_std"])
            combinations.append(
                {
                    "name": combination_name,
                    "content_variant": content_variant.name,
                    "content_id": content_variant.content.id,
                    "strategy_variant": strategy_variant.name,
                    "recommender_mode": config.recommender_mode,
                    "rec_weights": config.rec_weights,
                    "oasis_rec_weights": config.oasis_rec_weights,
                    "seed": config.seed,
                    **run_data,
                }
            )

    ranking = sorted(
        (
            {
                "name": item["name"],
                "content_variant": item["content_variant"],
                "strategy_variant": item["strategy_variant"],
                "score": item["score"],
                "score_std": item["score_std"],
            }
            for item in combinations
        ),
        key=lambda item: item["score"],
        reverse=True,
    )
    _progress(progress_reporter, "comparison_completed", "grid", ranking)
    return {
        "goal": asdict(spec.goal),
        "scoring_weights": scoring_weights,
        "replicates": replicate_count,
        "combinations": combinations,
        "ranking": ranking,
    }


def score_result(result: SimulationResult, weights: dict[str, float]) -> float:
    metrics = result.target_metrics
    cognitive = result.cognitive_summary
    score = 0.0
    for name, weight in weights.items():
        value = metrics.get(name, cognitive.get(name, 0.0))
        score += value * weight
    return score


def _replicate_count(spec: ExperimentSpec, override: int | None) -> int:
    if override is not None:
        return max(1, int(override))
    return max(1, spec.replicates)


def _run_replicated(
    spec: ExperimentSpec,
    base_config: SimulationConfig,
    target_content: ContentItem,
    user_pool: UserPoolProvider | None,
    scoring_weights: dict[str, float],
    replicates: int,
    mind_model: MindModel | None,
    progress_reporter=None,
) -> dict[str, Any]:
    runs = []
    for index in range(replicates):
        config = _config_with_seed(base_config, base_config.seed + index)
        result = SimulationRunner(
            config,
            user_pool=user_pool,
            mind_model=mind_model,
            mind_distillation_enabled=spec.distillation_enabled(),
            distillation_strength=spec.distillation_strength(),
            progress_reporter=progress_reporter,
        ).run(spec.goal, target_content, spec.background_content)
        runs.append(
            {
                "seed": config.seed,
                "score": score_result(result, scoring_weights),
                "result": result,
            }
        )

    scores = [float(run["score"]) for run in runs]
    summary = {
        "replicates": replicates,
        "seeds": [int(run["seed"]) for run in runs],
        "score_mean": mean(scores),
        "score_std": pstdev(scores) if len(scores) > 1 else 0.0,
        **_metric_summary("target_metrics", [run["result"].target_metrics for run in runs]),
        **_metric_summary("cognitive_summary", [run["result"].cognitive_summary for run in runs]),
        **_metric_summary("user_impact_summary", [run["result"].user_impact_summary for run in runs]),
        **_metric_summary("influence_summary", [run["result"].influence_summary for run in runs]),
    }
    run_data = {
        "replicates": replicates,
        "score": summary["score_mean"],
        "score_std": summary["score_std"],
        "result": result_to_dict(runs[0]["result"]),
    }
    if replicates > 1:
        run_data["replicate_summary"] = summary
    return run_data


def _progress(progress_reporter, method_name: str, *args) -> None:
    callback = getattr(progress_reporter, method_name, None)
    if callable(callback):
        callback(*args)


def _config_with_seed(config: SimulationConfig, seed: int) -> SimulationConfig:
    return replace(config, seed=seed)


def _metric_summary(prefix: str, metric_dicts: list[dict[str, Any]]) -> dict[str, dict[str, float]]:
    keys = sorted(
        {
            key
            for metrics in metric_dicts
            for key, value in metrics.items()
            if isinstance(value, (int, float))
        }
    )
    means = {}
    stds = {}
    for key in keys:
        values = [float(metrics.get(key, 0.0)) for metrics in metric_dicts]
        means[key] = mean(values)
        stds[key] = pstdev(values) if len(values) > 1 else 0.0
    return {
        f"{prefix}_mean": means,
        f"{prefix}_std": stds,
    }
