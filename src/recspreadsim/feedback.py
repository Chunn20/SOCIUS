from __future__ import annotations

from recspreadsim.models import ContentItem, MindResponse, UserAction, UserProfile, clamp


class UserStateUpdater:
    """Turns a mind/action response into persistent user-state feedback."""

    def apply(
        self,
        user: UserProfile,
        content: ContentItem,
        response: MindResponse,
        action: UserAction,
    ) -> dict[str, float | str | bool]:
        previous_belief = user.beliefs.get(content.topic, 0.0)
        action_boost = (
            int(action.clicked) * 0.03
            + int(action.liked) * 0.04
            + int(action.commented) * 0.02
            + int(action.shared) * 0.06
            + int(action.followed) * 0.03
            - int(action.negative_feedback) * 0.12
        )
        evidence_weight = content.credibility - content.controversy
        belief_delta = clamp(
            response.attitude_shift * evidence_weight * 0.12 + action_boost,
            -0.25,
            0.25,
        )
        user.beliefs[content.topic] = clamp(previous_belief + belief_delta, -1.0, 1.0)

        trust_delta = clamp(
            (response.credibility - 0.5) * 0.06
            + int(action.followed) * 0.03
            - int(action.negative_feedback) * 0.08,
            -0.12,
            0.12,
        )
        user.trust = clamp(user.trust + trust_delta)

        receptivity_delta = clamp(
            (response.action_intent - 0.5) * 0.04
            + int(action.shared) * 0.02
            - int(action.negative_feedback) * 0.05,
            -0.08,
            0.08,
        )
        user.receptivity = clamp(user.receptivity + receptivity_delta)

        if response.memory_delta > 0.62 and content.id not in user.memory:
            user.memory.append(content.id)
            if len(user.memory) > 20:
                user.memory.pop(0)

        action_intensity = (
            int(action.clicked)
            + int(action.liked)
            + int(action.commented) * 2
            + int(action.shared) * 3
            + int(action.followed) * 2
            - int(action.negative_feedback) * 2
        )
        return {
            "user_id": user.id,
            "segment": user.segment,
            "topic": content.topic,
            "belief_before": previous_belief,
            "belief_after": user.beliefs[content.topic],
            "belief_delta": belief_delta,
            "trust_delta": trust_delta,
            "receptivity_delta": receptivity_delta,
            "memory_delta": response.memory_delta,
            "memory_retained": content.id in user.memory,
            "negative_feedback": action.negative_feedback,
            "action_intensity": float(action_intensity),
        }
