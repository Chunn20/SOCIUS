from __future__ import annotations

import math
import random
import re
from dataclasses import dataclass

from recspreadsim.models import ContentItem, ContentStats, UserProfile, clamp


DEFAULT_OASIS_LIKE_WEIGHTS = {
    "hot": 0.30,
    "embedding": 0.30,
    "trace": 0.25,
    "social": 0.10,
    "exploration": 0.05,
}


class MixedStrategyRecommender:
    """Recall/ranking surrogate with RandRec, PopRec, SocialRec, and DeepRec-style signals."""

    def __init__(self, weights: dict[str, float]) -> None:
        total = sum(weights.values()) or 1.0
        self.weights = {name: value / total for name, value in weights.items()}

    def recommend(
        self,
        user: UserProfile,
        content_pool: list[ContentItem],
        stats: dict[str, ContentStats],
        k: int,
        rng: random.Random,
    ) -> list[ContentItem]:
        scored = []
        max_engagement = max((item_stats.engagement for item_stats in stats.values()), default=1) or 1
        for content in content_pool:
            content_stats = stats.setdefault(content.id, ContentStats())
            random_score = rng.random()
            popularity_score = clamp((content_stats.engagement + content.seed_exposure) / (max_engagement + 10))
            social_score = clamp(content_stats.shares / max(1, content_stats.exposures))
            personalized_score = self._interest_affinity(user, content) * 0.7 + content.quality * 0.3

            score = (
                self.weights.get("random", 0.0) * random_score
                + self.weights.get("popularity", 0.0) * popularity_score
                + self.weights.get("social", 0.0) * social_score
                + self.weights.get("personalized", 0.0) * personalized_score
            )
            scored.append((score, content))

        scored.sort(key=lambda pair: pair[0], reverse=True)
        return [content for _, content in scored[:k]]

    @staticmethod
    def _interest_affinity(user: UserProfile, content: ContentItem) -> float:
        direct = 1.0 if content.topic in user.interests else 0.25
        belief = user.beliefs.get(content.topic, 0.0)
        return clamp(direct * 0.75 + (belief + 0.5) * 0.25)


@dataclass(frozen=True)
class OasisLikeScore:
    total: float
    reddit_hot: float
    embedding_similarity: float
    trace_feedback: float
    social_feedback: float
    exploration: float


class OasisLikeRecommender:
    """OASIS-inspired per-user post buffer recommender.

    This keeps the local Recommender protocol while mirroring OASIS ideas:
    post_id buffers, Reddit-like hot ranking, user/content similarity, and
    trace feedback from previous interactions.
    """

    def __init__(self, weights: dict[str, float] | None = None) -> None:
        raw_weights = {**DEFAULT_OASIS_LIKE_WEIGHTS, **(weights or {})}
        total = sum(max(0.0, value) for value in raw_weights.values()) or 1.0
        self.weights = {name: max(0.0, value) / total for name, value in raw_weights.items()}
        self.last_buffers: dict[str, list[str]] = {}
        self.last_scores: dict[str, dict[str, OasisLikeScore]] = {}

    def recommend(
        self,
        user: UserProfile,
        content_pool: list[ContentItem],
        stats: dict[str, ContentStats],
        k: int,
        rng: random.Random,
    ) -> list[ContentItem]:
        if k <= 0:
            self.last_buffers[user.id] = []
            self.last_scores[user.id] = {}
            return []

        scored = []
        score_details: dict[str, OasisLikeScore] = {}
        for content in content_pool:
            content_stats = stats.setdefault(content.id, ContentStats())
            detail = self._score(user, content, content_stats, rng)
            scored.append((detail.total, content.id, content))
            score_details[content.id] = detail

        scored.sort(key=lambda item: (item[0], item[1]), reverse=True)
        selected = [content for _, _, content in scored[:k]]
        self.last_buffers[user.id] = [content.id for content in selected]
        self.last_scores[user.id] = score_details
        return selected

    def _score(
        self,
        user: UserProfile,
        content: ContentItem,
        content_stats: ContentStats,
        rng: random.Random,
    ) -> OasisLikeScore:
        hot = self._reddit_hot_score(content, content_stats)
        embedding = self._embedding_similarity(user, content)
        trace = self._trace_feedback(user, content, content_stats)
        social = self._social_feedback(user, content_stats)
        exploration = rng.random()
        total = (
            self.weights.get("hot", 0.0) * hot
            + self.weights.get("embedding", 0.0) * embedding
            + self.weights.get("trace", 0.0) * trace
            + self.weights.get("social", 0.0) * social
            + self.weights.get("exploration", 0.0) * exploration
        )
        return OasisLikeScore(
            total=clamp(total),
            reddit_hot=hot,
            embedding_similarity=embedding,
            trace_feedback=trace,
            social_feedback=social,
            exploration=exploration,
        )

    @staticmethod
    def _reddit_hot_score(content: ContentItem, stats: ContentStats) -> float:
        positive = (
            stats.clicks
            + stats.likes
            + stats.comments * 2
            + stats.shares * 3
            + stats.follows * 2
            + content.seed_exposure
        )
        negative = stats.negative_feedback * 2
        net_score = positive - negative
        order = math.log10(max(abs(net_score), 1))
        sign = 1 if net_score > 0 else -1 if net_score < 0 else 0
        reddit_like = sign * order
        exposure_prior = content.seed_exposure / max(1.0, content.seed_exposure + 50.0)
        engagement_prior = stats.engagement / max(1.0, stats.engagement + 20.0)
        normalized_hot = (math.tanh(reddit_like) + 1.0) / 2.0
        return clamp(normalized_hot * 0.50 + exposure_prior * 0.25 + engagement_prior * 0.25)

    @staticmethod
    def _embedding_similarity(user: UserProfile, content: ContentItem) -> float:
        user_text = " ".join(
            [
                user.segment,
                " ".join(sorted(user.interests)),
                " ".join(
                    topic
                    for topic, value in sorted(user.beliefs.items())
                    if value >= 0.0
                ),
                " ".join(str(item) for item in user.memory[-10:]),
            ]
        )
        content_text = " ".join(
            [
                content.title,
                content.topic,
                str(content.metadata.get("topic_name", "")),
                str(content.metadata.get("product_name", "")),
            ]
        )
        return _token_cosine(_tokens(user_text), _tokens(content_text))

    @staticmethod
    def _trace_feedback(user: UserProfile, content: ContentItem, stats: ContentStats) -> float:
        ctr = stats.rate(stats.clicks)
        share_rate = stats.rate(stats.shares)
        like_rate = stats.rate(stats.likes)
        negative_rate = stats.rate(stats.negative_feedback)
        seen_penalty = 0.28 if content.id in user.memory else 0.0
        return clamp(
            0.45
            + ctr * 0.25
            + share_rate * 0.22
            + like_rate * 0.15
            - negative_rate * 0.35
            - seen_penalty
        )

    @staticmethod
    def _social_feedback(user: UserProfile, stats: ContentStats) -> float:
        share_rate = stats.rate(stats.shares)
        comment_rate = stats.rate(stats.comments)
        tie_boost = min(len(user.social_ties), 100) / 100.0
        return clamp(share_rate * 0.55 + comment_rate * 0.25 + tie_boost * 0.20)


def _tokens(text: str) -> dict[str, int]:
    counts: dict[str, int] = {}
    for token in re.findall(r"[\w\u4e00-\u9fff]+", text.lower()):
        counts[token] = counts.get(token, 0) + 1
    return counts


def _token_cosine(left: dict[str, int], right: dict[str, int]) -> float:
    if not left or not right:
        return 0.0
    dot = sum(left[token] * right.get(token, 0) for token in left)
    left_norm = math.sqrt(sum(value * value for value in left.values()))
    right_norm = math.sqrt(sum(value * value for value in right.values()))
    if left_norm == 0.0 or right_norm == 0.0:
        return 0.0
    return clamp(dot / (left_norm * right_norm))
