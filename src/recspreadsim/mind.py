from __future__ import annotations

import random

from recspreadsim.models import ContentItem, MindResponse, UserAction, UserProfile, clamp


class CognitiveResponseModel:
    """Lightweight bridge for EvalAgent-style mind signals."""

    def respond(
        self,
        user: UserProfile,
        content: ContentItem,
        social_signal: float,
        rng: random.Random,
        explain: bool = False,
    ) -> MindResponse:
        affinity = 1.0 if content.topic in user.interests else 0.25
        prior = user.beliefs.get(content.topic, 0.0)
        attention = clamp(0.24 * user.activity + 0.28 * affinity + 0.22 * content.novelty + 0.16 * social_signal)
        comprehension = clamp(0.30 + 0.38 * content.quality + 0.18 * affinity + 0.10 * user.receptivity)
        credibility = clamp(0.18 + 0.42 * content.credibility + 0.25 * user.trust - 0.28 * content.controversy)
        emotion = clamp(0.25 + 0.25 * content.novelty + 0.25 * affinity + 0.15 * prior - 0.18 * content.controversy)
        attitude_shift = clamp((credibility - 0.45) * 0.35 + (emotion - 0.45) * 0.25 + user.receptivity * 0.20)
        memory_delta = clamp(attention * 0.35 + comprehension * 0.30 + emotion * 0.20 + rng.random() * 0.10)
        action_intent = clamp(attention * 0.25 + credibility * 0.20 + emotion * 0.20 + user.platform_habit * 0.18 + social_signal * 0.12)

        explanation = ""
        if explain:
            explanation = self._explain(user, content, attention, credibility, action_intent)

        if memory_delta > 0.58:
            user.memory.append(content.id)
            if len(user.memory) > 20:
                user.memory.pop(0)

        return MindResponse(
            attention=attention,
            comprehension=comprehension,
            credibility=credibility,
            emotion=emotion,
            attitude_shift=attitude_shift,
            memory_delta=memory_delta,
            action_intent=action_intent,
            explanation=explanation,
        )

    @staticmethod
    def _explain(
        user: UserProfile,
        content: ContentItem,
        attention: float,
        credibility: float,
        action_intent: float,
    ) -> str:
        if content.topic in user.interests and credibility >= 0.55:
            return "interest match and enough credibility produce a positive response"
        if content.controversy > 0.55 and credibility < 0.45:
            return "controversy and low trust suppress acceptance"
        if attention < 0.35:
            return "weak attention makes downstream action unlikely"
        if action_intent > 0.65:
            return "strong attention and platform habit make sharing or liking plausible"
        return "mixed signals produce a moderate response"


class ActionModel:
    def decide(self, response: MindResponse, user: UserProfile, content: ContentItem, rng: random.Random) -> UserAction:
        click_probability = clamp(response.action_intent)
        like_probability = clamp(response.action_intent * 0.55 + response.emotion * 0.20)
        comment_probability = clamp(response.attention * content.controversy * 0.28 + response.action_intent * 0.18)
        share_probability = clamp(response.credibility * response.emotion * user.receptivity * 0.45)
        follow_probability = clamp(response.attitude_shift * content.quality * 0.30)
        negative_probability = clamp(content.controversy * (1.0 - response.credibility) * 0.50)

        clicked = rng.random() < click_probability
        liked = clicked and rng.random() < like_probability
        commented = clicked and rng.random() < comment_probability
        shared = clicked and rng.random() < share_probability
        followed = clicked and rng.random() < follow_probability
        negative_feedback = rng.random() < negative_probability
        dwell_time = 1.0 + response.attention * 20.0 + response.comprehension * 12.0

        return UserAction(
            clicked=clicked,
            liked=liked,
            commented=commented,
            shared=shared,
            followed=followed,
            negative_feedback=negative_feedback,
            dwell_time=dwell_time,
        )
