from __future__ import annotations

import json
import re
import threading
from dataclasses import asdict, replace
from pathlib import Path
from typing import Any

from recspreadsim.content_pool import OasisContentPool, normalize_content_score
from recspreadsim.llm_user import (
    DEFAULT_LLM_BASE_URL,
    DEFAULT_LLM_MODEL,
    ChatClient,
    LLMUserConfig,
    OpenAICompatibleChatClient,
)
from recspreadsim.models import ContentItem, SimulationResult
from recspreadsim.platform import SimulationRunner


class CampaignLLMService:
    """LLM-backed task-content generation and post-simulation analysis."""

    def __init__(self, client: ChatClient, config: LLMUserConfig) -> None:
        self.client = client
        self.config = config
        self._lock = threading.Lock()
        self._stats = {
            "generation_calls": 0,
            "analysis_calls": 0,
            "failures": 0,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any] | None = None) -> "CampaignLLMService":
        config = _llm_config(data or {})
        return cls(OpenAICompatibleChatClient(config), config)

    def generate_task_contents(
        self,
        goal,
        count: int,
        reference_contents: list[ContentItem],
        defaults: dict[str, Any] | None = None,
    ) -> list[ContentItem]:
        count = max(1, int(count))
        defaults = dict(defaults or {})
        references = [
            {
                "source": item.source,
                "title": item.title,
                "topic": item.topic,
                "quality": item.quality,
                "novelty": item.novelty,
                "credibility": item.credibility,
                "controversy": item.controversy,
                "seed_exposure": item.seed_exposure,
            }
            for item in reference_contents
        ]
        payload = {
            "simulation_task": goal.task,
            "platform": goal.platform,
            "target_audience": goal.audience,
            "metrics": goal.metrics,
            "constraints": goal.constraints,
            "reference_oasis_contents": references,
            "generation_count": count,
            "required_schema": {
                "contents": [
                    {
                        "title": "完整、可直接投放的内容文本",
                        "topic": "简短主题标签",
                        "quality": "0-1",
                        "novelty": "0-1",
                        "credibility": "0-1",
                        "controversy": "0-1",
                        "seed_exposure": "非负整数",
                        "strategy": "该内容采用的传播表达策略",
                    }
                ]
            },
            "rules": [
                f"必须恰好生成 {count} 条内容。",
                "内容必须直接服务模拟任务，并适配目标受众与平台。",
                "内容长度、语气和结构应参考给出的 OASIS 内容，但不同候选应采用不同策略。",
                "返回严格 JSON，不要使用 Markdown 代码块。",
            ],
            "default_scores": defaults,
        }
        messages = [
            {
                "role": "system",
                "content": "你是推荐平台传播实验的内容策略生成器。请生成可直接进入仿真的结构化任务内容。",
            },
            {"role": "user", "content": json.dumps(payload, ensure_ascii=False)},
        ]
        try:
            self._increment("generation_calls")
            data = _parse_json_object(self.client.complete(messages, temperature=0.7))
            return _normalize_generated_contents(data, goal.task, count, defaults)
        except Exception:
            self._increment("failures")
            raise

    def analyze_result(
        self,
        goal,
        task_contents: list[ContentItem],
        result: SimulationResult,
    ) -> dict[str, Any]:
        payload = {
            "simulation_task": goal.task,
            "platform": goal.platform,
            "target_audience": goal.audience,
            "task_contents": [
                {
                    "id": item.id,
                    "title": item.title,
                    "topic": item.topic,
                    "strategy": item.metadata.get("strategy", ""),
                }
                for item in task_contents
            ],
            "focus_content_summary": result.tracked_content_summary,
            "focus_content_metrics": result.content_metrics,
            "focus_content_cognitive_summary": result.content_cognitive_summary,
            "focus_content_segment_metrics": result.content_segment_metrics,
            "focus_content_influence_summary": result.content_influence_summary,
            "focus_content_user_impact_summary": result.content_user_impact_summary,
            "timeline": result.timeline,
            "rule_based_suggestions": result.optimization_suggestions,
            "required_schema": {
                "executive_summary": "中文总体判断",
                "best_content_id": "表现最佳任务内容ID",
                "content_insights": [
                    {
                        "content_id": "任务内容ID",
                        "strengths": ["优势"],
                        "weaknesses": ["不足"],
                    }
                ],
                "audience_insights": ["用户或细分人群洞察"],
                "risks": ["传播风险"],
                "suggestions": ["下一轮可执行优化建议"],
            },
            "rules": [
                "只依据提供的模拟数据进行判断，不要虚构外部结果。",
                "建议必须具体、可执行，并指出应修改的内容或投放策略。",
                "返回严格 JSON，不要使用 Markdown 代码块。",
            ],
        }
        messages = [
            {
                "role": "system",
                "content": "你是推荐平台传播实验分析师。请用中文复盘任务内容的传播、用户反馈和优化方向。",
            },
            {"role": "user", "content": json.dumps(payload, ensure_ascii=False)},
        ]
        try:
            self._increment("analysis_calls")
            data = _parse_json_object(self.client.complete(messages, temperature=0.2))
            ranking = result.tracked_content_summary.get("ranking", [])
            fallback_best = str(ranking[0].get("content_id", "")) if ranking else ""
            return _normalize_result_analysis(
                data,
                allowed_content_ids={item.id for item in task_contents},
                fallback_best_content_id=fallback_best,
            )
        except Exception:
            self._increment("failures")
            raise

    def summary(self) -> dict[str, Any]:
        with self._lock:
            return {
                "enabled": True,
                "model": self.config.model,
                "base_url": self.config.base_url,
                "api_key_env": self.config.api_key_env,
                **self._stats,
            }

    def _increment(self, key: str) -> None:
        with self._lock:
            self._stats[key] += 1


def run_task_campaign(
    spec,
    experiment_path: str | Path,
    user_pool=None,
    mind_model=None,
    progress_reporter=None,
    generation_client: ChatClient | None = None,
    analysis_client: ChatClient | None = None,
) -> SimulationResult:
    generation_spec = dict(spec.task_content_generation)
    count = int(generation_spec.get("count", 1))
    if count < 1:
        raise ValueError("task_content_generation.count must be at least 1")
    oasis_spec = dict(spec.oasis_content_pool)
    oasis_root = _resolve_input_path(
        oasis_spec.get("root", "oasis/data"),
        Path(experiment_path),
    )
    sources = list(oasis_spec.get("sources", ["twitter", "emall", "reddit"]))
    sample_size = max(0, int(oasis_spec.get("sample_size", 50)))
    pool = OasisContentPool(
        root=oasis_root,
        sources=sources,
        max_seed_exposure=int(oasis_spec.get("max_seed_exposure", 100)),
    )

    _progress(progress_reporter, "content_pool_loading_started", oasis_root, sources, sample_size)
    oasis_contents = pool.sample(sample_size, seed=spec.config.seed)
    oasis_summary = pool.summary(oasis_contents)
    if not oasis_contents:
        raise ValueError(f"No OASIS content could be loaded from {oasis_root}")
    _progress(progress_reporter, "content_pool_loading_completed", oasis_summary)

    generation_service = _build_service(generation_spec.get("llm", {}), generation_client)
    reference_count = max(1, int(generation_spec.get("reference_count", min(8, len(oasis_contents)))))
    _progress(progress_reporter, "task_content_generation_started", spec.goal.task, count, reference_count)
    task_contents = generation_service.generate_task_contents(
        goal=spec.goal,
        count=count,
        reference_contents=oasis_contents[:reference_count],
        defaults=generation_spec.get("defaults", {}),
    )
    _progress(progress_reporter, "task_content_generation_completed", task_contents)

    original_contents = _unique_contents([spec.target_content, *spec.background_content, *oasis_contents])
    all_contents = _unique_contents([*task_contents, *original_contents])
    task_ids = [item.id for item in task_contents]
    task_id_set = set(task_ids)
    # The configured content is only a technical anchor for the legacy runner API.
    # Generated and background contents share the same recommender/ranking treatment.
    technical_anchor = replace(
        spec.target_content,
        metadata={**spec.target_content.metadata, "technical_anchor": True},
    )
    background = [item for item in all_contents if item.id != technical_anchor.id]
    _progress(
        progress_reporter,
        "campaign_prepared",
        len(task_contents),
        len(original_contents),
        len(all_contents),
    )

    result = SimulationRunner(
        spec.config,
        user_pool=user_pool,
        mind_model=mind_model,
        mind_distillation_enabled=spec.distillation_enabled(),
        distillation_strength=spec.distillation_strength(),
        progress_reporter=progress_reporter,
    ).run(
        spec.goal,
        technical_anchor,
        background,
        tracked_content_ids=task_id_set,
        distillation_content_ids={item.id for item in all_contents},
    )
    focus_summary = result.tracked_content_summary
    result.target_content_id = f"task_group:{_id_slug(spec.goal.task)}"
    result.target_metrics = dict(focus_summary.get("metrics", {}))
    result.cognitive_summary = dict(focus_summary.get("cognitive_summary", {}))
    result.segment_metrics = dict(focus_summary.get("segment_metrics", {}))
    result.influence_summary = dict(focus_summary.get("influence_summary", {}))
    result.user_impact_summary = dict(focus_summary.get("user_impact_summary", {}))
    result.task_contents = [asdict(item) for item in task_contents]
    result.content_pool_summary = {
        **oasis_summary,
        "simulation_target": spec.goal.task,
        "configured_experiment_content_count": 1 + len(spec.background_content),
        "generated_task_content_count": len(task_contents),
        "background_content_count": len(original_contents),
        "mixed_content_count": len(all_contents),
        "focus_content_ids": task_ids,
        "focus_only_differs_by_observation": True,
        "equal_recommendation_status": True,
        "background_task_relevance_filter_applied": False,
        "technical_anchor_content_id": technical_anchor.id,
    }

    analysis_spec = dict(spec.result_analysis)
    analysis_enabled = bool(analysis_spec.get("enabled", True))
    analysis_service = None
    if analysis_enabled:
        analysis_llm = dict(generation_spec.get("llm", {}))
        analysis_llm.update(analysis_spec.get("llm", {}) or {})
        analysis_service = _build_service(analysis_llm, analysis_client or generation_client)
        _progress(progress_reporter, "result_analysis_started", len(task_contents))
        result.llm_result_analysis = analysis_service.analyze_result(spec.goal, task_contents, result)
        llm_suggestions = [
            str(item)
            for item in result.llm_result_analysis.get("suggestions", [])
            if str(item).strip()
        ]
        result.rule_based_suggestions = list(result.optimization_suggestions)
        result.optimization_suggestions = _unique_strings(
            [*llm_suggestions, *result.rule_based_suggestions]
        )
        _progress(progress_reporter, "result_analysis_completed", result.llm_result_analysis)

    result.campaign_llm_summary = _merge_service_summaries(generation_service, analysis_service)
    _progress(progress_reporter, "campaign_completed", result)
    return result


def _build_service(data: dict[str, Any], client: ChatClient | None) -> CampaignLLMService:
    config = _llm_config(data)
    return CampaignLLMService(client or OpenAICompatibleChatClient(config), config)


def _llm_config(data: dict[str, Any]) -> LLMUserConfig:
    return LLMUserConfig(
        base_url=str(data.get("base_url", DEFAULT_LLM_BASE_URL)),
        model=str(data.get("model", DEFAULT_LLM_MODEL)),
        api_key_env=str(data.get("api_key_env", "RECSPREADSIM_LLM_API_KEY")),
        timeout_seconds=float(data.get("timeout_seconds", 60.0)),
        cache_enabled=False,
        max_calls_per_run=None,
    )


def _normalize_generated_contents(
    data: dict[str, Any],
    task: str,
    count: int,
    defaults: dict[str, Any],
) -> list[ContentItem]:
    raw_contents = data.get("contents")
    if not isinstance(raw_contents, list) or len(raw_contents) < count:
        raise ValueError(f"LLM must return at least {count} generated contents")

    task_slug = _id_slug(task)
    items = []
    for index, raw in enumerate(raw_contents[:count], start=1):
        if not isinstance(raw, dict):
            raise ValueError("Every generated content must be a JSON object")
        title = str(raw.get("title", raw.get("content", ""))).strip()
        if not title:
            raise ValueError("Generated content title cannot be empty")
        strategy = str(raw.get("strategy", "")).strip()
        items.append(
            ContentItem(
                id=f"task_{task_slug}_{index:03d}",
                title=title,
                topic=str(raw.get("topic", defaults.get("topic", "general"))).strip() or "general",
                quality=normalize_content_score(raw.get("quality"), float(defaults.get("quality", 0.7))),
                novelty=normalize_content_score(raw.get("novelty"), float(defaults.get("novelty", 0.65))),
                credibility=normalize_content_score(
                    raw.get("credibility"),
                    float(defaults.get("credibility", 0.68)),
                ),
                controversy=normalize_content_score(
                    raw.get("controversy"),
                    float(defaults.get("controversy", 0.2)),
                ),
                seed_exposure=max(
                    0,
                    _int_or_default(
                        raw.get("seed_exposure"),
                        _int_or_default(defaults.get("seed_exposure"), 8),
                    ),
                ),
                source="generated_task",
                is_task_content=True,
                metadata={
                    "task": task,
                    "generation_index": index,
                    "strategy": strategy,
                },
            )
        )
    return items


def _normalize_result_analysis(
    data: dict[str, Any],
    allowed_content_ids: set[str],
    fallback_best_content_id: str,
) -> dict[str, Any]:
    content_insights = data.get("content_insights", [])
    if not isinstance(content_insights, list):
        content_insights = []
    best_content_id = str(data.get("best_content_id", "")).strip()
    if best_content_id not in allowed_content_ids:
        best_content_id = fallback_best_content_id
    return {
        "executive_summary": str(data.get("executive_summary", "")).strip(),
        "best_content_id": best_content_id,
        "content_insights": content_insights,
        "audience_insights": _string_list(data.get("audience_insights", [])),
        "risks": _string_list(data.get("risks", [])),
        "suggestions": _string_list(data.get("suggestions", [])),
    }


def _merge_service_summaries(
    generation_service: CampaignLLMService,
    analysis_service: CampaignLLMService | None,
) -> dict[str, Any]:
    generation = generation_service.summary()
    analysis = analysis_service.summary() if analysis_service else {}
    return {
        "enabled": True,
        "generation": generation,
        "result_analysis": analysis,
        "total_calls": int(generation.get("generation_calls", 0))
        + int(generation.get("analysis_calls", 0))
        + int(analysis.get("generation_calls", 0))
        + int(analysis.get("analysis_calls", 0)),
        "failures": int(generation.get("failures", 0)) + int(analysis.get("failures", 0)),
    }


def _resolve_input_path(value: str | Path, experiment_path: Path) -> Path:
    path = Path(value)
    if path.is_absolute() or path.exists():
        return path
    experiment_relative = experiment_path.parent / path
    if experiment_relative.exists():
        return experiment_relative
    return path


def _parse_json_object(text: str) -> dict[str, Any]:
    text = text.strip()
    if text.startswith("```"):
        text = text.strip("`")
        text = text.removeprefix("json").strip()
    start = text.find("{")
    end = text.rfind("}")
    if start >= 0 and end >= start:
        text = text[start : end + 1]
    data = json.loads(text)
    if not isinstance(data, dict):
        raise ValueError("LLM response must be a JSON object")
    return data


def _unique_contents(contents: list[ContentItem]) -> list[ContentItem]:
    unique = {}
    for item in contents:
        unique.setdefault(item.id, item)
    return list(unique.values())


def _unique_strings(items: list[str]) -> list[str]:
    unique = []
    seen = set()
    for item in items:
        normalized = str(item).strip()
        if normalized and normalized not in seen:
            seen.add(normalized)
            unique.append(normalized)
    return unique


def _string_list(value: object) -> list[str]:
    if not isinstance(value, list):
        return []
    return [str(item).strip() for item in value if str(item).strip()]


def _id_slug(value: str) -> str:
    slug = re.sub(r"[^\w]+", "_", value, flags=re.UNICODE).strip("_").lower()
    return slug or "content"


def _int_or_default(value: object, default: int) -> int:
    try:
        return int(float(value))
    except (TypeError, ValueError):
        return default


def _progress(progress_reporter, method_name: str, *args) -> None:
    callback = getattr(progress_reporter, method_name, None)
    if callable(callback):
        callback(*args)
