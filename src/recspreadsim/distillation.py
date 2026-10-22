from __future__ import annotations

import copy
import random
from dataclasses import dataclass

from recspreadsim.interfaces import MindModel
from recspreadsim.models import ContentItem, MindResponse, UserProfile, clamp


SIGNALS = ["attention", "credibility", "emotion", "attitude_shift", "action_intent"]


@dataclass(frozen=True)
class MindDistillationReport:
    strength: float
    sample_count: int
    adjustments: dict[str, dict[str, dict[str, float]]]

    def to_summary(self) -> dict[str, object]:
        return {
            "strength": self.strength,
            "sample_count": self.sample_count,
            "segments": sorted(self.adjustments.keys()),
            "adjustments": self.adjustments,
        }


class MicroMindDistiller:
    """Distill representative micro-agent responses into lightweight segment adjustments."""

    def distill(
        self,
        micro_users: list[UserProfile],
        contents: list[ContentItem],
        mind_model: MindModel,
        rng: random.Random,
        strength: float = 0.35,
    ) -> MindDistillationReport:
        strength = clamp(strength)
        grouped: dict[tuple[str, str], list[MindResponse]] = {}
        all_responses: list[MindResponse] = []

        for user in micro_users:
            for content in contents:
                response = mind_model.respond(
                    copy.deepcopy(user),
                    content,
                    social_signal=0.0,
                    rng=rng,
                    explain=True,
                )
                grouped.setdefault((user.segment, content.topic), []).append(response)
                all_responses.append(response)

        global_mean = self._mean_response(all_responses)
        adjustments: dict[str, dict[str, dict[str, float]]] = {}
        for (segment, topic), responses in grouped.items():
            segment_mean = self._mean_response(responses)
            signal_bias = {
                signal: clamp((segment_mean[signal] - global_mean[signal]) * strength, -0.18, 0.18)
                for signal in SIGNALS
            }
            signal_bias["sample_count"] = float(len(responses))
            adjustments.setdefault(segment, {})[topic] = signal_bias

        return MindDistillationReport(
            strength=strength,
            sample_count=len(all_responses),
            adjustments=adjustments,
        )

    @staticmethod
    def wrap(base_model: MindModel, report: MindDistillationReport) -> "DistilledMindModel":
        return DistilledMindModel(base_model=base_model, report=report)

    @staticmethod
    def _mean_response(responses: list[MindResponse]) -> dict[str, float]:
        if not responses:
            return {signal: 0.0 for signal in SIGNALS}
        return {
            signal: sum(float(getattr(response, signal)) for response in responses) / len(responses)
            for signal in SIGNALS
        }


class DistilledMindModel:
    def __init__(self, base_model: MindModel, report: MindDistillationReport) -> None:
        self.base_model = base_model
        self.report = report

    def respond(
        self,
        user: UserProfile,
        content: ContentItem,
        social_signal: float,
        rng: random.Random,
        explain: bool = False,
    ) -> MindResponse:
        response = self.base_model.respond(user, content, social_signal, rng, explain=explain)
        adjustment = self._lookup(user.segment, content.topic)
        if not adjustment:
            return response

        explanation = response.explanation
        if explain:
            explanation = (explanation + "; " if explanation else "") + "micro mind distillation applied"

        return MindResponse(
            attention=clamp(response.attention + adjustment.get("attention", 0.0)),
            comprehension=response.comprehension,
            credibility=clamp(response.credibility + adjustment.get("credibility", 0.0)),
            emotion=clamp(response.emotion + adjustment.get("emotion", 0.0)),
            attitude_shift=clamp(response.attitude_shift + adjustment.get("attitude_shift", 0.0)),
            memory_delta=response.memory_delta,
            action_intent=clamp(response.action_intent + adjustment.get("action_intent", 0.0)),
            explanation=explanation,
        )

    def _lookup(self, segment: str, topic: str) -> dict[str, float]:
        return self.report.adjustments.get(segment, {}).get(topic, {})
