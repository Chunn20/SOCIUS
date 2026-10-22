from __future__ import annotations

import csv
import json
import random
from copy import deepcopy
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from recspreadsim.models import SimulationGoal, UserProfile, clamp


TOPICS = [
    "health",
    "lifestyle",
    "technology",
    "culture",
    "finance",
    "sports",
    "education",
    "travel",
    "policy",
    "entertainment",
]

REGIONS = ["urban", "suburban", "rural", "overseas"]

TOPIC_KEYWORDS = {
    "health": ["health", "fitness", "medical", "diet", "健康", "运动", "健身", "饮食", "医疗"],
    "lifestyle": ["lifestyle", "coffee", "food", "routine", "生活", "咖啡", "美食", "日常", "消费"],
    "technology": ["technology", "ai", "chatgpt", "software", "科技", "数码", "软件", "苹果", "电脑"],
    "culture": ["culture", "music", "movie", "book", "文化", "音乐", "电影", "阅读"],
    "finance": ["finance", "income", "economy", "market", "经济", "收入", "消费", "市场", "金融"],
    "sports": ["sports", "running", "basketball", "运动", "跑步", "篮球", "足球"],
    "education": ["education", "school", "course", "学习", "教育", "课程", "大学"],
    "travel": ["travel", "hotel", "tour", "旅行", "旅游", "酒店", "景区"],
    "policy": ["policy", "election", "party", "politics", "政策", "选举", "政党", "政治"],
    "entertainment": ["entertainment", "game", "idol", "娱乐", "游戏", "明星"],
}


@dataclass
class SampledUsers:
    macro_users: list[UserProfile]
    micro_users: list[UserProfile]
    segments: dict[str, list[str]]
    summary: dict[str, Any] = field(default_factory=dict)


def parse_user_record(record: dict[str, Any]) -> UserProfile:
    interests = _parse_string_list(record.get("interests", []))
    beliefs = record.get("beliefs", {})
    if isinstance(beliefs, str):
        beliefs = json.loads(beliefs) if beliefs else {}
    return UserProfile(
        id=str(record["id"]),
        age=int(record["age"]),
        region=str(record["region"]),
        interests=set(interests),
        beliefs={str(topic): float(value) for topic, value in dict(beliefs).items()},
        trust=float(record.get("trust", 0.5)),
        activity=float(record.get("activity", 0.5)),
        receptivity=float(record.get("receptivity", 0.5)),
        platform_habit=float(record.get("platform_habit", 0.5)),
        social_ties=_parse_string_list(record.get("social_ties", [])),
        memory=_parse_string_list(record.get("memory", [])),
        segment=str(record.get("segment") or segment_for(int(record["age"]), set(interests))),
    )


def parse_socioverse_record(record: dict[str, Any], source: str = "socioverse") -> tuple[UserProfile, float]:
    demographics = record.get("demographic_label") if isinstance(record.get("demographic_label"), dict) else {}
    text = str(record.get("clean_extracted_texts", ""))
    interests = _infer_interests(text, record, demographics)
    age = _age_from_label(_field(record, demographics, "AGE"), default=30)
    influence = _safe_float(record.get("influence", record.get("overlap_score", 0.0)), default=0.0)
    similarity = _safe_float(record.get("similarity", record.get("overlap_score", 0.0)), default=0.0)
    education = str(_field(record, demographics, "Education", ""))
    consumption = str(_field(record, demographics, "Level of Consumption", ""))
    income = str(_field(record, demographics, "INCOME", ""))

    user = UserProfile(
        id=str(record.get("id", record.get("user_id", f"{source}_{record.get('data_number', 'unknown')}"))),
        age=age,
        region=_region_from_socioverse(record, demographics),
        interests=interests,
        beliefs={topic: _belief_prior(topic, record, similarity) for topic in interests},
        trust=clamp(0.44 + _education_bonus(education) + min(influence, 50.0) / 500.0),
        activity=clamp(
            0.28
            + min(influence, 80.0) / 100.0
            + int(_safe_float(record.get("is_influence_user", 0.0))) * 0.08
        ),
        receptivity=clamp(0.42 + similarity * 0.35 + _consumption_bonus(consumption, income)),
        platform_habit=clamp(0.58 if "clean_extracted_texts" in record else 0.45),
        memory=_parse_string_list(text[:240]),
        segment=str(record.get("segment") or segment_for(age, interests)),
    )
    return user, influence


def segment_for(age: int, interests: set[str]) -> str:
    if age <= 30 and {"health", "lifestyle"} & interests:
        return "young_lifestyle"
    if "technology" in interests:
        return "tech_oriented"
    if "policy" in interests or "culture" in interests:
        return "public_discourse"
    return "general"


def matches_audience(user: UserProfile, goal: SimulationGoal) -> bool:
    audience = goal.audience
    age_range = audience.get("age_range")
    if age_range and (user.age is None or not (int(age_range[0]) <= user.age <= int(age_range[1]))):
        return False

    regions = set(audience.get("regions", []))
    if regions and user.region not in regions:
        return False

    interests = set(audience.get("interests", []))
    if interests and not (user.interests & interests):
        return False

    return True


def calibrate_for_platform(user: UserProfile, platform: str) -> None:
    platform = platform.lower()
    if "video" in platform or "tiktok" in platform or "douyin" in platform:
        user.platform_habit = clamp(user.platform_habit + 0.12)
        user.activity = clamp(user.activity + 0.08)
    elif "news" in platform:
        user.trust = clamp(user.trust + 0.05)
    elif "social" in platform:
        user.receptivity = clamp(user.receptivity + 0.06)


def sample_and_calibrate_users(
    users: list[UserProfile],
    goal: SimulationGoal,
    macro_size: int,
    micro_size: int,
    seed: int,
    pool_metadata: dict[str, Any] | None = None,
) -> SampledUsers:
    rng = random.Random(seed)
    matched_candidates = [deepcopy(user) for user in users if matches_audience(user, goal)]
    candidates = matched_candidates
    fallback_used = False
    if not candidates:
        candidates = [deepcopy(user) for user in users]
        fallback_used = True

    macro_users = rng.sample(candidates, min(macro_size, len(candidates)))
    for user in macro_users:
        calibrate_for_platform(user, goal.platform)

    micro_candidates = sorted(
        macro_users,
        key=lambda user: (user.activity + user.receptivity + user.trust),
        reverse=True,
    )
    stride = max(1, len(micro_candidates) // max(1, micro_size))
    micro_users = micro_candidates[::stride][:micro_size]

    segments: dict[str, list[str]] = {}
    for user in macro_users:
        segments.setdefault(user.segment, []).append(user.id)

    summary = _sampling_summary(
        pool_metadata=pool_metadata or {},
        goal=goal,
        users=users,
        matched_candidates=matched_candidates,
        fallback_used=fallback_used,
        macro_size=macro_size,
        micro_size=micro_size,
        macro_users=macro_users,
        micro_users=micro_users,
        segments=segments,
    )
    return SampledUsers(macro_users=macro_users, micro_users=micro_users, segments=segments, summary=summary)


def _sampling_summary(
    pool_metadata: dict[str, Any],
    goal: SimulationGoal,
    users: list[UserProfile],
    matched_candidates: list[UserProfile],
    fallback_used: bool,
    macro_size: int,
    micro_size: int,
    macro_users: list[UserProfile],
    micro_users: list[UserProfile],
    segments: dict[str, list[str]],
) -> dict[str, Any]:
    segment_counts = {segment: len(ids) for segment, ids in sorted(segments.items())}
    summary = {
        "provider": pool_metadata.get("provider", "unknown"),
        "available_users": len(users),
        "matched_candidates": len(matched_candidates),
        "fallback_used": fallback_used,
        "requested_macro_size": macro_size,
        "requested_micro_size": micro_size,
        "sampled_macro_users": len(macro_users),
        "sampled_micro_users": len(micro_users),
        "calibration_platform": goal.platform,
        "audience_filters": dict(goal.audience),
        "segment_counts": segment_counts,
        "micro_user_ids_preview": [user.id for user in micro_users[:10]],
    }
    summary.update(pool_metadata)
    return summary


def _parse_string_list(value: Any) -> list[str]:
    if value is None:
        return []
    if isinstance(value, list):
        return [str(item).strip() for item in value if str(item).strip()]
    if isinstance(value, set):
        return [str(item).strip() for item in value if str(item).strip()]
    return [item.strip() for item in str(value).split(",") if item.strip()]


def _field(record: dict[str, Any], demographics: dict[str, Any], name: str, default: Any = None) -> Any:
    return record.get(name, demographics.get(name, default))


def _safe_float(value: Any, default: float = 0.0) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def _age_from_label(value: Any, default: int = 30) -> int:
    text = str(value or "").lower()
    if text in {"a", "underage"} or "0-18" in text or "underage" in text:
        return 17
    if text in {"b", "young adult"} or "19-35" in text or "young" in text:
        return 27
    if text in {"c", "middle age and elder"} or "36" in text or "middle" in text or "elder" in text:
        return 48
    return default


def _region_from_socioverse(record: dict[str, Any], demographics: dict[str, Any]) -> str:
    area = str(_field(record, demographics, "AREA", "")).lower()
    if "suburb" in area:
        return "suburban"
    if "rural" in area:
        return "rural"
    if "urban" in area or "city" in area:
        return "urban"
    location = str(record.get("ip_location", ""))
    if location.lower() in {"us", "usa", "united states", "美国"}:
        return "overseas"
    return "urban"


def _infer_interests(text: str, record: dict[str, Any], demographics: dict[str, Any]) -> set[str]:
    lowered = text.lower()
    interests = {
        topic
        for topic, keywords in TOPIC_KEYWORDS.items()
        if any(keyword.lower() in lowered for keyword in keywords)
    }
    if _field(record, demographics, "PARTY") or _field(record, demographics, "IDEOLOGY"):
        interests.add("policy")
    if _field(record, demographics, "EMPLOYMENT") or _field(record, demographics, "INCOME"):
        interests.add("finance")
    if _field(record, demographics, "Education"):
        interests.add("education")
    return interests or {"lifestyle"}


def _belief_prior(topic: str, record: dict[str, Any], similarity: float) -> float:
    if topic == "policy" and record.get("IDEOLOGY"):
        ideology = str(record["IDEOLOGY"]).lower()
        if "liberal" in ideology:
            return 0.25
        if "conservative" in ideology:
            return 0.10
    return clamp(0.12 + similarity * 0.65, -1.0, 1.0)


def _education_bonus(value: str) -> float:
    text = value.lower()
    if value == "b" or "undergraduate" in text or "college" in text:
        return 0.08
    return 0.0


def _consumption_bonus(consumption: str, income: str) -> float:
    text = f"{consumption} {income}".lower()
    if "high" in text or consumption == "c":
        return 0.10
    if "middle" in text or consumption == "b":
        return 0.05
    return 0.0


class SyntheticUserPool:
    """Small stand-in for a SocioVerse-style population prior."""

    def __init__(self, size: int = 5_000, seed: int = 7) -> None:
        self.rng = random.Random(seed)
        self.users = self._generate(size)

    def _generate(self, size: int) -> list[UserProfile]:
        users: list[UserProfile] = []
        for index in range(size):
            interests = set(self.rng.sample(TOPICS, self.rng.randint(2, 4)))
            age = self.rng.randint(16, 65)
            region = self.rng.choice(REGIONS)
            segment = segment_for(age, interests)
            users.append(
                UserProfile(
                    id=f"user_{index:05d}",
                    age=age,
                    region=region,
                    interests=interests,
                    beliefs={
                        topic: self.rng.uniform(-0.4, 0.8)
                        for topic in sorted(interests)
                    },
                    trust=self.rng.uniform(0.25, 0.9),
                    activity=self.rng.betavariate(2.0, 4.0),
                    receptivity=self.rng.uniform(0.2, 0.95),
                    platform_habit=self.rng.uniform(0.2, 0.9),
                    segment=segment,
                )
            )
        self._attach_social_ties(users)
        return users

    def _attach_social_ties(self, users: list[UserProfile]) -> None:
        user_ids = [user.id for user in users]
        for user in users:
            tie_count = self.rng.randint(3, 12)
            user.social_ties = self.rng.sample(user_ids, tie_count)

    def sample_and_calibrate(
        self,
        goal: SimulationGoal,
        macro_size: int,
        micro_size: int,
        seed: int,
    ) -> SampledUsers:
        metadata = {
            "provider": "synthetic",
            "source_record_count": len(self.users),
        }
        return sample_and_calibrate_users(self.users, goal, macro_size, micro_size, seed, pool_metadata=metadata)


class FileUserPool:
    """User pool provider backed by JSONL or CSV records."""

    def __init__(self, users: list[UserProfile], metadata: dict[str, Any] | None = None) -> None:
        if not users:
            raise ValueError("FileUserPool requires at least one user")
        self.users = users
        self.metadata = metadata or {"provider": "file", "source_record_count": len(users)}

    @classmethod
    def from_path(cls, path: str | Path) -> "FileUserPool":
        path = Path(path)
        suffix = path.suffix.lower()
        if suffix == ".jsonl":
            users = cls._load_jsonl(path)
            return cls(users, _file_metadata(path, "jsonl", users))
        if suffix == ".csv":
            users = cls._load_csv(path)
            return cls(users, _file_metadata(path, "csv", users))
        raise ValueError(f"Unsupported user pool format: {path.suffix}")

    @staticmethod
    def _load_jsonl(path: Path) -> list[UserProfile]:
        users = []
        for line in path.read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            users.append(parse_user_record(json.loads(line)))
        return users

    @staticmethod
    def _load_csv(path: Path) -> list[UserProfile]:
        with path.open("r", encoding="utf-8", newline="") as handle:
            return [parse_user_record(row) for row in csv.DictReader(handle)]

    def sample_and_calibrate(
        self,
        goal: SimulationGoal,
        macro_size: int,
        micro_size: int,
        seed: int,
    ) -> SampledUsers:
        return sample_and_calibrate_users(
            self.users,
            goal,
            macro_size,
            micro_size,
            seed,
            pool_metadata=self.metadata,
        )


class SocioVerseUserPool:
    """Adapter for SocioVerse sample pool JSON directories and files."""

    def __init__(self, users: list[UserProfile], metadata: dict[str, Any] | None = None) -> None:
        if not users:
            raise ValueError("SocioVerseUserPool requires at least one user")
        self.users = users
        self.metadata = metadata or {"provider": "socioverse", "source_record_count": len(users)}

    @classmethod
    def from_path(cls, path: str | Path) -> "SocioVerseUserPool":
        path = Path(path)
        files = sorted(path.glob("*.json")) if path.is_dir() else [path]
        users: list[UserProfile] = []
        influences: list[float] = []
        source_records: list[dict[str, Any]] = []
        for file_path in files:
            records = cls._load_records(file_path)
            source_records.extend(records)
            for record in records:
                user, influence = parse_socioverse_record(record, source=file_path.stem)
                users.append(user)
                influences.append(influence)
        _attach_influence_ties(users, influences)
        return cls(users, _socioverse_metadata(path, files, source_records))

    @staticmethod
    def _load_records(path: Path) -> list[dict[str, Any]]:
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, list):
            return [dict(item) for item in data if isinstance(item, dict)]
        if isinstance(data, dict):
            for key in ("users", "data", "records"):
                if isinstance(data.get(key), list):
                    return [dict(item) for item in data[key] if isinstance(item, dict)]
            return [data]
        raise ValueError(f"Unsupported SocioVerse JSON structure: {path}")

    def sample_and_calibrate(
        self,
        goal: SimulationGoal,
        macro_size: int,
        micro_size: int,
        seed: int,
    ) -> SampledUsers:
        return sample_and_calibrate_users(
            self.users,
            goal,
            macro_size,
            micro_size,
            seed,
            pool_metadata=self.metadata,
        )


def load_user_pool(path: str | Path) -> FileUserPool | SocioVerseUserPool:
    path = Path(path)
    suffix = path.suffix.lower()
    if path.is_dir() or suffix == ".json":
        return SocioVerseUserPool.from_path(path)
    return FileUserPool.from_path(path)


def _file_metadata(path: Path, file_format: str, users: list[UserProfile]) -> dict[str, Any]:
    return {
        "provider": "file",
        "source_path": str(path),
        "source_format": file_format,
        "source_record_count": len(users),
    }


def _socioverse_metadata(path: Path, files: list[Path], records: list[dict[str, Any]]) -> dict[str, Any]:
    field_counts: Counter[str] = Counter()
    demographic_counts: Counter[str] = Counter()
    for record in records:
        field_counts.update(str(key) for key in record)
        demographics = record.get("demographic_label")
        if isinstance(demographics, dict):
            demographic_counts.update(str(key) for key in demographics)

    top_level_fields = sorted(field_counts)
    demographic_fields = sorted(demographic_counts)
    return {
        "provider": "socioverse",
        "source_path": str(path),
        "source_file_count": len(files),
        "source_files_preview": [str(file_path) for file_path in files[:10]],
        "source_record_count": len(records),
        "detected_schema": _detect_socioverse_schema(top_level_fields, demographic_fields),
        "top_level_fields": top_level_fields,
        "demographic_fields": demographic_fields,
    }


def _detect_socioverse_schema(top_level_fields: list[str], demographic_fields: list[str]) -> str:
    fields = set(top_level_fields)
    demographics = set(demographic_fields)
    if {"clean_extracted_texts", "ip_location", "influence"} & fields and "demographic_label" in fields:
        return "socioverse_rednote_style"
    if {"overlap_score", "PARTY", "IDEOLOGY"} & fields or {"PARTY", "IDEOLOGY", "RACE"} & demographics:
        return "socioverse_x_election_style"
    return "socioverse_generic_json"


def _attach_influence_ties(users: list[UserProfile], influences: list[float]) -> None:
    if len(users) < 2:
        return
    rng = random.Random(97)
    user_ids = [user.id for user in users]
    for user, influence in zip(users, influences):
        tie_count = min(len(users) - 1, max(1, int(round(2 + min(influence, 80.0) / 4.0))))
        candidates = [user_id for user_id in user_ids if user_id != user.id]
        user.social_ties = rng.sample(candidates, tie_count)
