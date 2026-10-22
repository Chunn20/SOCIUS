from __future__ import annotations

import random
from typing import Protocol

from recspreadsim.models import (
    ContentItem,
    ContentStats,
    MindResponse,
    SimulationGoal,
    UserAction,
    UserProfile,
)
from recspreadsim.user_pool import SampledUsers


class UserPoolProvider(Protocol):
    def sample_and_calibrate(
        self,
        goal: SimulationGoal,
        macro_size: int,
        micro_size: int,
        seed: int,
    ) -> SampledUsers:
        ...


class Recommender(Protocol):
    def recommend(
        self,
        user: UserProfile,
        content_pool: list[ContentItem],
        stats: dict[str, ContentStats],
        k: int,
        rng: random.Random,
    ) -> list[ContentItem]:
        ...


class MindModel(Protocol):
    def respond(
        self,
        user: UserProfile,
        content: ContentItem,
        social_signal: float,
        rng: random.Random,
        explain: bool = False,
    ) -> MindResponse | None:
        ...


class UserActionModel(Protocol):
    def decide(
        self,
        response: MindResponse,
        user: UserProfile,
        content: ContentItem,
        rng: random.Random,
    ) -> UserAction:
        ...


class UserStateModel(Protocol):
    def apply(
        self,
        user: UserProfile,
        content: ContentItem,
        response: MindResponse,
        action: UserAction,
    ) -> dict[str, object]:
        ...
