from __future__ import annotations

import csv
import json
import random
import re
from collections import Counter
from pathlib import Path
from typing import Any

from recspreadsim.models import ContentItem, clamp


DEFAULT_OASIS_SOURCES = ("twitter", "emall", "reddit")


class OasisContentPool:
    """Read-only adapter over the structured content shipped with OASIS."""

    def __init__(
        self,
        root: str | Path,
        sources: list[str] | tuple[str, ...] | None = None,
        max_seed_exposure: int = 100,
    ) -> None:
        self.root = Path(root)
        self.sources = tuple(sources or DEFAULT_OASIS_SOURCES)
        self.max_seed_exposure = max(0, int(max_seed_exposure))
        self._items: list[ContentItem] | None = None
        self._source_counts: dict[str, int] = {}

    def load(self) -> list[ContentItem]:
        if self._items is not None:
            return list(self._items)

        items = []
        if "twitter" in self.sources:
            items.extend(self._load_twitter())
        if "emall" in self.sources:
            items.extend(self._load_emall())
        if "reddit" in self.sources:
            items.extend(self._load_reddit())

        deduplicated = {}
        for item in items:
            deduplicated.setdefault(item.id, item)
        self._items = list(deduplicated.values())
        self._source_counts = dict(Counter(item.source for item in self._items))
        return list(self._items)

    def sample(self, count: int, seed: int) -> list[ContentItem]:
        count = max(0, int(count))
        if count == 0:
            return []
        items = self.load()
        if count >= len(items):
            return list(items)

        rng = random.Random(seed)
        buckets: dict[str, dict[str, list[ContentItem]]] = {}
        for item in items:
            buckets.setdefault(item.source, {}).setdefault(item.topic, []).append(item)
        for source_buckets in buckets.values():
            for candidates in source_buckets.values():
                rng.shuffle(candidates)

        configured_source_order = [
            f"oasis_{source}" for source in self.sources if f"oasis_{source}" in buckets
        ]
        source_order = configured_source_order + sorted(set(buckets) - set(configured_source_order))
        topic_order = {}
        for source, source_buckets in buckets.items():
            topics = list(source_buckets)
            rng.shuffle(topics)
            topic_order[source] = topics

        # Rotate over sources, and rotate over topics within each source.
        sampled = []
        while len(sampled) < count and source_order:
            next_sources = []
            for source in source_order:
                topics = topic_order[source]
                if not topics or len(sampled) >= count:
                    continue
                topic = topics.pop(0)
                candidates = buckets[source][topic]
                sampled.append(candidates.pop())
                if candidates:
                    topics.append(topic)
                if topics:
                    next_sources.append(source)
            source_order = next_sources

        rng.shuffle(sampled)
        return sampled

    def summary(self, sampled: list[ContentItem]) -> dict[str, Any]:
        self.load()
        sampled_counts = Counter(item.source for item in sampled)
        return {
            "provider": "oasis",
            "root": str(self.root),
            "configured_sources": list(self.sources),
            "available_content_count": len(self._items or []),
            "available_source_counts": self._source_counts,
            "sampled_content_count": len(sampled),
            "sampled_source_counts": dict(sampled_counts),
            "sampled_topic_counts": dict(Counter(item.topic for item in sampled)),
            "sampling_strategy": "source_and_topic_round_robin_without_task_filtering",
            "read_only": True,
        }

    def _load_twitter(self) -> list[ContentItem]:
        path = self.root / "twitter_dataset" / "all_topics.csv"
        if not path.exists():
            return []
        items = []
        with path.open("r", encoding="utf-8-sig", newline="") as handle:
            for index, row in enumerate(csv.DictReader(handle)):
                text = _clean_text(row.get("source_tweet"))
                if not text:
                    continue
                label = _truthy(row.get("label"))
                num_users = _int_or_default(row.get("num_users"), 0)
                topic_category = _clean_text(row.get("topic_category")) or "general"
                source_id = _clean_text(row.get("id")) or str(index)
                items.append(
                    ContentItem(
                        id=f"oasis_twitter_{source_id}",
                        title=text,
                        topic=_topic_slug(topic_category),
                        quality=0.68 if label else 0.54,
                        novelty=0.62,
                        credibility=0.76 if label else 0.34,
                        controversy=0.22 if label else 0.58,
                        seed_exposure=min(self.max_seed_exposure, max(0, num_users)),
                        source="oasis_twitter",
                        metadata={
                            "oasis_path": str(path),
                            "source_id": source_id,
                            "label": label,
                            "num_users": num_users,
                            "max_depth": _int_or_default(row.get("max_depth"), 0),
                            "topic_category": topic_category,
                            "topic_name": _clean_text(row.get("topic_name")),
                            "start_time": _clean_text(row.get("start_time")),
                        },
                    )
                )
        return items

    def _load_emall(self) -> list[ContentItem]:
        path = self.root / "emall" / "product.json"
        if not path.exists():
            return []
        data = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(data, list):
            return []
        items = []
        for index, record in enumerate(data):
            if not isinstance(record, dict):
                continue
            raw_text = str(record.get("content", ""))
            text = _clean_text(raw_text)
            if not text:
                continue
            product_name = _extract_product_name(raw_text) or f"product_{index + 1}"
            items.append(
                ContentItem(
                    id=f"oasis_emall_{_id_slug(product_name)}_{index + 1}",
                    title=text,
                    topic="lifestyle",
                    quality=0.72,
                    novelty=0.60,
                    credibility=0.58,
                    controversy=0.10,
                    seed_exposure=0,
                    source="oasis_emall",
                    metadata={
                        "oasis_path": str(path),
                        "product_name": product_name,
                    },
                )
            )
        return items

    def _load_reddit(self) -> list[ContentItem]:
        path = self.root / "reddit" / "counterfactual_36.json"
        if not path.exists():
            return []
        data = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(data, list):
            return []
        items = []
        for index, record in enumerate(data):
            if not isinstance(record, dict):
                continue
            post = record.get("RS", {})
            comment = record.get("RC_1", {})
            if not isinstance(post, dict):
                post = {}
            if not isinstance(comment, dict):
                comment = {}
            title = _clean_text(post.get("title"))
            body = _clean_text(post.get("selftext"))
            text = body if not title or title.lower() == "none" else f"{title}\n{body}".strip()
            if not text:
                continue
            group = _clean_text(comment.get("group")) or "unknown"
            items.append(
                ContentItem(
                    id=f"oasis_reddit_{index + 1}",
                    title=text,
                    topic="general",
                    quality=0.56,
                    novelty=0.66,
                    credibility=0.36 if group != "control" else 0.55,
                    controversy=0.52 if group != "control" else 0.32,
                    seed_exposure=0,
                    source="oasis_reddit",
                    metadata={
                        "oasis_path": str(path),
                        "group": group,
                        "comment": _clean_text(comment.get("body")),
                    },
                )
            )
        return items


def _clean_text(value: object) -> str:
    if value is None:
        return ""
    return " ".join(str(value).replace("\x00", " ").split())


def _extract_product_name(text: str) -> str:
    match = re.search(r"product name:\s*([^\n]+)", text, flags=re.IGNORECASE)
    return _clean_text(match.group(1)) if match else ""


def _topic_slug(value: str) -> str:
    normalized = re.sub(r"[^a-z0-9]+", "_", value.lower()).strip("_")
    return normalized or "general"


def _id_slug(value: str) -> str:
    normalized = re.sub(r"[^A-Za-z0-9]+", "_", value).strip("_").lower()
    return normalized or "content"


def _truthy(value: object) -> bool:
    return str(value).strip().lower() in {"true", "1", "yes", "y"}


def _int_or_default(value: object, default: int) -> int:
    try:
        return int(float(value))
    except (TypeError, ValueError):
        return default


def normalize_content_score(value: object, default: float) -> float:
    try:
        return clamp(float(value))
    except (TypeError, ValueError):
        return default
