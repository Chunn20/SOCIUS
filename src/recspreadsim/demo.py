from __future__ import annotations

from recspreadsim.models import ContentItem, SimulationConfig, SimulationGoal
from recspreadsim.platform import SimulationRunner


def demo_goal() -> SimulationGoal:
    return SimulationGoal(
        task="content_impact_prediction",
        platform="short_video",
        audience={
            "age_range": [18, 30],
            "regions": ["urban", "overseas"],
            "interests": ["health", "lifestyle", "technology"],
        },
        metrics=["exposure", "click", "share", "credibility", "attitude_shift", "risk"],
        constraints={"surrogate_platform": True},
    )


def demo_content() -> tuple[ContentItem, list[ContentItem]]:
    target = ContentItem(
        id="target_health_sugar",
        title="Young consumers rethink sugar through a healthier daily ritual",
        topic="health",
        quality=0.72,
        novelty=0.66,
        credibility=0.68,
        controversy=0.22,
        seed_exposure=16,
    )
    background = [
        ContentItem("trend_fit_001", "A creator tests five morning fitness routines", "lifestyle", 0.66, 0.52, 0.56, 0.12, 24),
        ContentItem("tech_ai_002", "New AI editing workflow spreads among young creators", "technology", 0.70, 0.58, 0.62, 0.18, 18),
        ContentItem("culture_003", "A street food documentary sparks cultural debate", "culture", 0.62, 0.61, 0.50, 0.45, 22),
        ContentItem("finance_004", "Budgeting advice for first-job graduates", "finance", 0.64, 0.40, 0.64, 0.10, 10),
        ContentItem("travel_005", "Hidden city walks become weekend social currency", "travel", 0.61, 0.55, 0.52, 0.14, 12),
        ContentItem("education_006", "Micro-learning plans for language learners", "education", 0.60, 0.45, 0.60, 0.08, 9),
    ]
    return target, background


def run_demo(config: SimulationConfig | None = None, **runner_kwargs):
    runner = SimulationRunner(config or SimulationConfig(), **runner_kwargs)
    target, background = demo_content()
    return runner.run(demo_goal(), target, background)
