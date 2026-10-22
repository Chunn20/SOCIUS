from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


def clamp(value: float, lower: float = 0.0, upper: float = 1.0) -> float:
    return max(lower, min(upper, value))


@dataclass(frozen=True)
class SimulationGoal:
    task: str
    platform: str
    audience: dict[str, Any]
    metrics: list[str]
    constraints: dict[str, Any] = field(default_factory=dict)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "SimulationGoal":
        return cls(
            task=str(data["task"]),
            platform=str(data["platform"]),
            audience=dict(data.get("audience", {})),
            metrics=list(data.get("metrics", [])),
            constraints=dict(data.get("constraints", {})),
        )


@dataclass
class ContentItem:
    id: str
    title: str
    topic: str
    quality: float = 0.6
    novelty: float = 0.5
    credibility: float = 0.6
    controversy: float = 0.2
    seed_exposure: int = 0
    source: str = "experiment"
    is_task_content: bool = False
    metadata: dict[str, Any] = field(default_factory=dict)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ContentItem":
        return cls(
            id=str(data["id"]),
            title=str(data["title"]),
            topic=str(data["topic"]),
            quality=float(data.get("quality", 0.6)),
            novelty=float(data.get("novelty", 0.5)),
            credibility=float(data.get("credibility", 0.6)),
            controversy=float(data.get("controversy", 0.2)),
            seed_exposure=int(data.get("seed_exposure", 0)),
            source=str(data.get("source", "experiment")),
            is_task_content=bool(data.get("is_task_content", False)),
            metadata=dict(data.get("metadata", {})),
        )


@dataclass
class UserProfile:
    id: str
    age: int | None
    region: str
    interests: set[str]
    beliefs: dict[str, float]
    trust: float
    activity: float
    receptivity: float
    platform_habit: float
    social_ties: list[str] = field(default_factory=list)
    memory: list[str] = field(default_factory=list)
    segment: str = "general"
    background: dict[str, Any] = field(default_factory=dict)
    simulation_time: str | None = None
    simulation_errors: list[dict[str, Any]] = field(default_factory=list)
    state_text: str = ""
    pending_experiences: list[dict[str, Any]] = field(default_factory=list)
    state_updates: list[dict[str, Any]] = field(default_factory=list)


@dataclass
class MindResponse:
    attention: float
    comprehension: float
    credibility: float
    emotion: float
    attitude_shift: float
    memory_delta: float
    action_intent: float
    explanation: str = ""


@dataclass
class UserAction:
    clicked: bool
    liked: bool
    commented: bool
    shared: bool
    followed: bool
    negative_feedback: bool
    dwell_time: float
    publications: list[dict[str, str]] = field(default_factory=list)


@dataclass
class ContentStats:
    exposures: int = 0
    clicks: int = 0
    likes: int = 0
    comments: int = 0
    shares: int = 0
    follows: int = 0
    negative_feedback: int = 0
    unparameterized_responses: int = 0
    attention_sum: float = 0.0
    credibility_sum: float = 0.0
    attitude_shift_sum: float = 0.0
    emotion_sum: float = 0.0

    def record(self, response: MindResponse | None, action: UserAction) -> None:
        self.exposures += 1
        self.clicks += int(action.clicked)
        self.likes += int(action.liked)
        self.comments += int(action.commented)
        self.shares += int(action.shared)
        self.follows += int(action.followed)
        self.negative_feedback += int(action.negative_feedback)
        if response is None:
            self.unparameterized_responses += 1
            return
        self.attention_sum += response.attention
        self.credibility_sum += response.credibility
        self.attitude_shift_sum += response.attitude_shift
        self.emotion_sum += response.emotion

    @property
    def engagement(self) -> int:
        return self.clicks + self.likes + self.comments * 2 + self.shares * 3 + self.follows * 2

    def rate(self, count: int) -> float:
        if self.exposures == 0:
            return 0.0
        return count / self.exposures

    def average(self, total: float) -> float:
        count = self.exposures - self.unparameterized_responses
        return total / count if count else 0.0


@dataclass
class SimulationConfig:
    steps: int = 5
    feed_size: int = 5
    min_feed_size: int = 1
    macro_size: int = 300
    micro_size: int = 24
    seed: int = 7
    parallel_workers: int = 4
    online_rate_scale: float = 1.0
    min_online_probability: float = 0.05
    recommender_mode: str = "oasis_like"
    rec_weights: dict[str, float] = field(
        default_factory=lambda: {
            "random": 0.12,
            "popularity": 0.28,
            "social": 0.20,
            "personalized": 0.40,
        }
    )
    oasis_rec_weights: dict[str, float] = field(
        default_factory=lambda: {
            "hot": 0.30,
            "embedding": 0.30,
            "trace": 0.25,
            "social": 0.10,
            "exploration": 0.05,
        }
    )

    def __post_init__(self) -> None:
        self.steps = max(0, int(self.steps))
        self.feed_size = max(0, int(self.feed_size))
        self.min_feed_size = max(0, min(int(self.min_feed_size), self.feed_size))
        self.macro_size = max(0, int(self.macro_size))
        self.micro_size = max(0, min(int(self.micro_size), self.macro_size))
        self.parallel_workers = max(1, int(self.parallel_workers))
        self.online_rate_scale = max(0.0, float(self.online_rate_scale))
        self.min_online_probability = clamp(float(self.min_online_probability))
        self.recommender_mode = str(self.recommender_mode or "oasis_like").strip().lower().replace("-", "_")
        if self.recommender_mode not in {"oasis_like", "mixed"}:
            raise ValueError("recommender_mode must be 'oasis_like' or 'mixed'")

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "SimulationConfig":
        defaults = cls()
        llm_user_count = int(data.get("llm_user_count", data.get("micro_size", defaults.micro_size)))
        total_users = int(data.get("total_users", data.get("macro_size", defaults.macro_size)))
        if "abm_user_count" in data and "total_users" not in data and "macro_size" not in data:
            total_users = int(data["abm_user_count"]) + llm_user_count
        return cls(
            steps=int(data.get("steps", defaults.steps)),
            feed_size=int(data.get("feed_size", defaults.feed_size)),
            min_feed_size=int(data.get("min_feed_size", defaults.min_feed_size)),
            macro_size=max(0, total_users),
            micro_size=max(0, min(llm_user_count, total_users)),
            seed=int(data.get("seed", defaults.seed)),
            parallel_workers=int(data.get("parallel_workers", defaults.parallel_workers)),
            online_rate_scale=float(data.get("online_rate_scale", defaults.online_rate_scale)),
            min_online_probability=float(
                data.get("min_online_probability", defaults.min_online_probability)
            ),
            recommender_mode=str(data.get("recommender_mode", defaults.recommender_mode)),
            rec_weights={key: float(value) for key, value in data.get("rec_weights", defaults.rec_weights).items()},
            oasis_rec_weights={
                key: float(value)
                for key, value in data.get("oasis_rec_weights", defaults.oasis_rec_weights).items()
            },
        )

    @property
    def total_users(self) -> int:
        return self.macro_size

    @property
    def llm_user_count(self) -> int:
        return min(self.micro_size, self.macro_size)

    @property
    def abm_user_count(self) -> int:
        return max(0, self.macro_size - self.llm_user_count)


@dataclass
class SimulationResult:
    goal: SimulationGoal
    target_content_id: str
    target_metrics: dict[str, float]
    cognitive_summary: dict[str, float]
    timeline: list[dict[str, Any]]
    segment_metrics: dict[str, dict[str, float]]
    influence_summary: dict[str, Any]
    user_impact_summary: dict[str, Any]
    optimization_suggestions: list[str]
    user_pool_summary: dict[str, Any] = field(default_factory=dict)
    population_summary: dict[str, Any] = field(default_factory=dict)
    distillation_summary: dict[str, Any] = field(default_factory=dict)
    llm_summary: dict[str, Any] = field(default_factory=dict)
    tracked_content_ids: list[str] = field(default_factory=list)
    tracked_content_summary: dict[str, Any] = field(default_factory=dict)
    content_metrics: dict[str, dict[str, float]] = field(default_factory=dict)
    content_cognitive_summary: dict[str, dict[str, float]] = field(default_factory=dict)
    content_segment_metrics: dict[str, dict[str, dict[str, float]]] = field(default_factory=dict)
    content_influence_summary: dict[str, dict[str, Any]] = field(default_factory=dict)
    content_user_impact_summary: dict[str, dict[str, Any]] = field(default_factory=dict)
    rule_based_suggestions: list[str] = field(default_factory=list)
    task_contents: list[dict[str, Any]] = field(default_factory=list)
    content_pool_summary: dict[str, Any] = field(default_factory=dict)
    llm_result_analysis: dict[str, Any] = field(default_factory=dict)
    campaign_llm_summary: dict[str, Any] = field(default_factory=dict)

    generated_expressions: list[dict[str, Any]] = field(default_factory=list)
    final_user_states: dict[str, Any] = field(default_factory=dict)
    exposure_log: list[dict[str, Any]] = field(default_factory=list)
    final_content_pool: list[dict[str, Any]] = field(default_factory=list)
