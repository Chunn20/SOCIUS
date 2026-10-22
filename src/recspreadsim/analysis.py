from __future__ import annotations

from collections import defaultdict

from recspreadsim.models import ContentStats, SimulationGoal, UserProfile


class OutcomeAnalyzer:
    def target_metrics(self, stats: ContentStats) -> dict[str, float]:
        return {
            "exposures": float(stats.exposures),
            "clicks": float(stats.clicks),
            "ctr": stats.rate(stats.clicks),
            "like_rate": stats.rate(stats.likes),
            "comment_rate": stats.rate(stats.comments),
            "share_rate": stats.rate(stats.shares),
            "negative_feedback_rate": stats.rate(stats.negative_feedback),
            "engagement": float(stats.engagement),
        }

    def cognitive_summary(self, stats: ContentStats) -> dict[str, float]:
        if stats.unparameterized_responses and stats.unparameterized_responses == stats.exposures:
            return {}
        return {
            "attention": stats.average(stats.attention_sum),
            "credibility": stats.average(stats.credibility_sum),
            "attitude_shift": stats.average(stats.attitude_shift_sum),
            "emotion": stats.average(stats.emotion_sum),
        }

    def segment_metrics(
        self,
        target_content_id: str | set[str] | list[str] | tuple[str, ...],
        segment_events: list[tuple[str, str, bool, bool]],
    ) -> dict[str, dict[str, float]]:
        content_ids = (
            {target_content_id}
            if isinstance(target_content_id, str)
            else set(target_content_id)
        )
        totals: dict[str, dict[str, float]] = defaultdict(lambda: {"exposures": 0.0, "clicks": 0.0, "shares": 0.0})
        for segment, content_id, clicked, shared in segment_events:
            if content_id not in content_ids:
                continue
            totals[segment]["exposures"] += 1.0
            totals[segment]["clicks"] += float(clicked)
            totals[segment]["shares"] += float(shared)

        for values in totals.values():
            exposures = values["exposures"] or 1.0
            values["ctr"] = values["clicks"] / exposures
            values["share_rate"] = values["shares"] / exposures
        return dict(totals)

    def influence_summary(self, events: list[dict[str, object]], top_k: int = 5) -> dict[str, object]:
        segment_totals: dict[str, dict[str, float]] = defaultdict(
            lambda: {"influence_score": 0.0, "exposures": 0.0, "shares": 0.0, "comments": 0.0}
        )
        user_totals: dict[str, dict[str, object]] = {}

        for event in events:
            segment = str(event["segment"])
            user_id = str(event["user_id"])
            score = float(event["influence_score"])
            segment_totals[segment]["influence_score"] += score
            segment_totals[segment]["exposures"] += 1.0
            segment_totals[segment]["shares"] += float(bool(event.get("shared")))
            segment_totals[segment]["comments"] += float(bool(event.get("commented")))

            user_entry = user_totals.setdefault(
                user_id,
                {
                    "user_id": user_id,
                    "segment": segment,
                    "social_ties": float(event.get("social_ties", 0.0)),
                    "influence_score": 0.0,
                    "shares": 0.0,
                    "comments": 0.0,
                    "clicks": 0.0,
                },
            )
            user_entry["influence_score"] = float(user_entry["influence_score"]) + score
            user_entry["shares"] = float(user_entry["shares"]) + float(bool(event.get("shared")))
            user_entry["comments"] = float(user_entry["comments"]) + float(bool(event.get("commented")))
            user_entry["clicks"] = float(user_entry["clicks"]) + float(bool(event.get("clicked")))

        top_users = sorted(
            user_totals.values(),
            key=lambda item: float(item["influence_score"]),
            reverse=True,
        )[:top_k]
        amplifier_segments = sorted(
            (
                {"segment": segment, **values}
                for segment, values in segment_totals.items()
            ),
            key=lambda item: float(item["influence_score"]),
            reverse=True,
        )
        return {
            "total_influence_score": sum(float(item["influence_score"]) for item in user_totals.values()),
            "top_users": top_users,
            "amplifier_segments": amplifier_segments,
        }

    def user_impact_summary(self, events: list[dict[str, object]]) -> dict[str, object]:
        if not events:
            return {
                "exposures": 0.0,
                "average_belief_delta": 0.0,
                "average_trust_delta": 0.0,
                "memory_retention_rate": 0.0,
                "negative_feedback_rate": 0.0,
                "average_action_intensity": 0.0,
                "segment_impacts": [],
            }

        totals = {
            "belief_delta": 0.0,
            "trust_delta": 0.0,
            "memory_retained": 0.0,
            "negative_feedback": 0.0,
            "action_intensity": 0.0,
        }
        segment_totals: dict[str, dict[str, float]] = defaultdict(
            lambda: {
                "exposures": 0.0,
                "belief_delta": 0.0,
                "trust_delta": 0.0,
                "memory_retained": 0.0,
                "negative_feedback": 0.0,
                "action_intensity": 0.0,
            }
        )

        for event in events:
            segment = str(event["segment"])
            totals["belief_delta"] += float(event.get("belief_delta", 0.0))
            totals["trust_delta"] += float(event.get("trust_delta", 0.0))
            totals["memory_retained"] += float(bool(event.get("memory_retained")))
            totals["negative_feedback"] += float(bool(event.get("negative_feedback")))
            totals["action_intensity"] += float(event.get("action_intensity", 0.0))

            segment_totals[segment]["exposures"] += 1.0
            segment_totals[segment]["belief_delta"] += float(event.get("belief_delta", 0.0))
            segment_totals[segment]["trust_delta"] += float(event.get("trust_delta", 0.0))
            segment_totals[segment]["memory_retained"] += float(bool(event.get("memory_retained")))
            segment_totals[segment]["negative_feedback"] += float(bool(event.get("negative_feedback")))
            segment_totals[segment]["action_intensity"] += float(event.get("action_intensity", 0.0))

        exposures = float(len(events))
        segment_impacts = []
        for segment, values in segment_totals.items():
            segment_exposures = values["exposures"] or 1.0
            average_belief_delta = values["belief_delta"] / segment_exposures
            average_trust_delta = values["trust_delta"] / segment_exposures
            memory_rate = values["memory_retained"] / segment_exposures
            negative_rate = values["negative_feedback"] / segment_exposures
            average_action_intensity = values["action_intensity"] / segment_exposures
            impact_score = average_belief_delta + memory_rate * 0.2 + average_action_intensity * 0.05
            segment_impacts.append(
                {
                    "segment": segment,
                    "exposures": values["exposures"],
                    "average_belief_delta": average_belief_delta,
                    "average_trust_delta": average_trust_delta,
                    "memory_retention_rate": memory_rate,
                    "negative_feedback_rate": negative_rate,
                    "average_action_intensity": average_action_intensity,
                    "impact_score": impact_score,
                }
            )

        segment_impacts.sort(key=lambda item: float(item["impact_score"]), reverse=True)
        return {
            "exposures": exposures,
            "average_belief_delta": totals["belief_delta"] / exposures,
            "average_trust_delta": totals["trust_delta"] / exposures,
            "memory_retention_rate": totals["memory_retained"] / exposures,
            "negative_feedback_rate": totals["negative_feedback"] / exposures,
            "average_action_intensity": totals["action_intensity"] / exposures,
            "segment_impacts": segment_impacts,
        }

    def suggestions(
        self,
        goal: SimulationGoal,
        target_metrics: dict[str, float],
        cognitive_summary: dict[str, float],
        users: list[UserProfile],
    ) -> list[str]:
        suggestions: list[str] = []
        if target_metrics["ctr"] < 0.35:
            suggestions.append("increase initial hook strength or improve topic-persona matching")
        if target_metrics["share_rate"] < 0.12:
            suggestions.append("add clearer social value or identity signal to raise sharing motivation")
        if cognitive_summary["credibility"] < 0.50:
            suggestions.append("add stronger evidence, source cues, or platform-native trust signals")
        if target_metrics["negative_feedback_rate"] > 0.18:
            suggestions.append("reduce controversial framing and run micro-agent risk checks before scaling")
        if "risk" in goal.metrics and cognitive_summary["emotion"] < 0.45:
            suggestions.append("test a warmer narrative frame for better emotional resonance")

        segment_counts: dict[str, int] = {}
        for user in users:
            segment_counts[user.segment] = segment_counts.get(user.segment, 0) + 1
        if segment_counts:
            best_segment = max(segment_counts.items(), key=lambda item: item[1])[0]
            suggestions.append(f"start the next strategy comparison with segment '{best_segment}' as a baseline")

        return suggestions or ["current configuration is balanced; compare against a stronger content variant next"]
