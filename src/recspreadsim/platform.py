from __future__ import annotations

import copy
import hashlib
import random
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import asdict, dataclass, fields

from recspreadsim.analysis import OutcomeAnalyzer
from recspreadsim.distillation import MicroMindDistiller
from recspreadsim.feedback import UserStateUpdater
from recspreadsim.interfaces import MindModel, Recommender, UserActionModel, UserPoolProvider, UserStateModel
from recspreadsim.mind import ActionModel, CognitiveResponseModel
from recspreadsim.models import (
    ContentItem,
    ContentStats,
    MindResponse,
    SimulationConfig,
    SimulationGoal,
    SimulationResult,
    UserAction,
    UserProfile,
    clamp,
)
from recspreadsim.recommender import MixedStrategyRecommender, OasisLikeRecommender
from recspreadsim.user_pool import SyntheticUserPool


@dataclass(frozen=True)
class PlannedInteraction:
    content: ContentItem
    response: MindResponse | None
    action: UserAction
    impact_event: dict[str, object] | None
    segment: str
    influence_event: dict[str, object] | None


@dataclass(frozen=True)
class UserStepPlan:
    user_id: str
    interactions: tuple[PlannedInteraction, ...]
    final_user: UserProfile


class SimulationRunner:
    def __init__(
        self,
        config: SimulationConfig | None = None,
        user_pool: UserPoolProvider | None = None,
        recommender: Recommender | None = None,
        mind_model: MindModel | None = None,
        action_model: UserActionModel | None = None,
        state_updater: UserStateModel | None = None,
        analyzer: OutcomeAnalyzer | None = None,
        mind_distillation_enabled: bool = False,
        distillation_strength: float = 0.35,
        mind_distiller: MicroMindDistiller | None = None,
        progress_reporter=None,
    ) -> None:
        self.config = config or SimulationConfig()
        self.user_pool = user_pool or SyntheticUserPool(seed=self.config.seed)
        self.recommender = recommender or self._build_recommender()
        self.mind_model = mind_model or CognitiveResponseModel()
        self.action_model = action_model or ActionModel()
        self.state_updater = state_updater or UserStateUpdater()
        self.analyzer = analyzer or OutcomeAnalyzer()
        self.mind_distillation_enabled = mind_distillation_enabled
        self.distillation_strength = distillation_strength
        self.mind_distiller = mind_distiller or MicroMindDistiller()
        self.progress_reporter = progress_reporter

    def run(
        self,
        goal: SimulationGoal,
        target_content: ContentItem,
        background_content: list[ContentItem],
        tracked_content_ids: set[str] | list[str] | tuple[str, ...] | None = None,
        distillation_content_ids: set[str] | list[str] | tuple[str, ...] | None = None,
        *,
        step_times: list[str] | None = None,
        record_individuals: bool = False,
    ) -> SimulationResult:
        if step_times is not None and len(step_times) != self.config.steps:
            raise ValueError("One timestamp is required per simulation step")
        self._reset_llm_usage()
        self._progress(
            "simulation_started",
            goal,
            self.config,
            target_content,
            len(background_content),
        )
        self._progress("sampling_started")
        sampled = self.user_pool.sample_and_calibrate(
            goal=goal,
            macro_size=self.config.macro_size,
            micro_size=self.config.micro_size,
            seed=self.config.seed,
        )
        self._progress("sampling_completed", sampled.summary)
        content_pool = [target_content, *background_content]
        requested_tracked_ids = (
            set(tracked_content_ids)
            if tracked_content_ids is not None
            else {target_content.id}
        )
        tracked_ids = [
            content.id for content in content_pool if content.id in requested_tracked_ids
        ]
        tracked_id_set = set(tracked_ids)
        observed_id_set = set(tracked_id_set)
        observed_id_set.add(target_content.id)
        requested_distillation_ids = set(distillation_content_ids or tracked_ids)
        distillation_contents = [
            content for content in content_pool if content.id in requested_distillation_ids
        ]
        self._progress("tracking_configured", tracked_ids, len(content_pool))
        stats = {content.id: ContentStats() for content in content_pool}
        timeline: list[dict[str, object]] = []
        segment_events: list[tuple[str, str, bool, bool]] = []
        influence_events_by_content: dict[str, list[dict[str, object]]] = {
            content_id: [] for content_id in observed_id_set
        }
        user_impact_events_by_content: dict[str, list[dict[str, object]]] = {
            content_id: [] for content_id in observed_id_set
        }
        micro_ids = {user.id for user in sampled.micro_users}
        effective_mind_model = self.mind_model
        distillation_summary = {}
        if self.mind_distillation_enabled and sampled.micro_users:
            self._progress("distillation_started", len(sampled.micro_users))
            distill_rng = random.Random(self.config.seed + 100_003)
            report = self.mind_distiller.distill(
                micro_users=sampled.micro_users,
                contents=distillation_contents,
                mind_model=self.mind_model,
                rng=distill_rng,
                strength=self.distillation_strength,
            )
            effective_mind_model = self.mind_distiller.wrap(self.mind_model, report)
            distillation_summary = report.to_summary()
            self._progress("distillation_completed", distillation_summary)

        generated_expressions = []
        exposure_log = []
        for step in range(self.config.steps):
            # Plan against one frozen platform snapshot, then commit in stable user order.
            frozen_stats = copy.deepcopy(stats)
            visible_comments = {c.id: [x["id"] for x in c.metadata.get("comments", [])] for c in content_pool} if record_individuals else {}
            for user in sampled.macro_users:
                user.simulation_time = step_times[step] if step_times else None
            active_users = [
                user for user in sampled.macro_users if not user.simulation_errors and self._is_online(user, step)
            ]
            worker_count = min(self.config.parallel_workers, len(active_users))
            self._progress("step_started", step + 1, self.config.steps, len(active_users), worker_count)
            plans = self._plan_user_interactions(
                active_users=active_users,
                content_pool=content_pool,
                frozen_stats=frozen_stats,
                micro_ids=micro_ids,
                observed_content_ids=observed_id_set,
                effective_mind_model=effective_mind_model,
                step=step,
                worker_count=worker_count,
            )
            step_exposures = 0
            step_engagement = 0
            for user, plan in zip(active_users, plans):
                for interaction in plan.interactions:
                    content = interaction.content
                    response = interaction.response
                    action = interaction.action
                    if record_individuals:
                        exposure_log.append({"user_key": user.id, "step": step,
                                             "simulation_time": user.simulation_time,
                                             "content_id": content.id,
                                             "visible_comment_ids": visible_comments[content.id],
                                             "response": asdict(response) if response is not None else None, "action": asdict(action)})
                    for publication in action.publications:
                        kind, text = publication["kind"], publication["text"]
                        if kind not in {"post", "comment", "repost"} or not isinstance(text, str) or not text.strip():
                            raise ValueError("Publication requires kind and actual non-empty text")
                        expression = {"id": f"sim:{step}:{len(generated_expressions)}",
                                      "user_key": user.id, "step": step,
                                      "simulation_time": user.simulation_time, "kind": kind,
                                      "text": text, "text_truncated": False,
                                      "parent_id": content.id if kind != "post" else None,
                                      "quoted_context": {"id": content.id, "text": content.title} if kind != "post" else None}
                        generated_expressions.append(expression)
                        if kind == "comment":
                            content.metadata.setdefault("comments", []).append(expression)
                        else:
                            new_content = ContentItem(id=expression["id"], title=text,
                                                      topic=content.topic, source="simulated_user",
                                                      metadata={"expression": expression})
                            content_pool.append(new_content)
                            stats[new_content.id] = ContentStats()
                    content_stats = stats[content.id]
                    content_stats.record(response, action)
                    impact_event = interaction.impact_event
                    segment_events.append((interaction.segment, content.id, action.clicked, action.shared))
                    if content.id in observed_id_set:
                        if interaction.influence_event is not None:
                            influence_events_by_content[content.id].append(interaction.influence_event)
                        if impact_event is not None:
                            user_impact_events_by_content[content.id].append(impact_event)
                    step_exposures += 1
                    step_engagement += int(action.clicked) + int(action.shared) * 3 + int(action.liked)
                self._commit_user_state(user, plan.final_user)

            update_states = getattr(effective_mind_model, "update_states", None)
            if callable(update_states):
                update_states([u for u in sampled.macro_users if u.id in micro_ids and not u.simulation_errors], step + 1,
                              self.config.parallel_workers, progress=self._progress)
            target_stats = stats[target_content.id]
            tracked_stats = self._combined_stats(stats, tracked_ids)
            active_count = len(active_users)
            sampled_count = len(sampled.macro_users)
            timeline.append(
                {
                    "step": float(step),
                    "total_exposures": float(step_exposures),
                    "total_engagement": float(step_engagement),
                    "active_users": float(active_count),
                    "offline_users": float(max(0, sampled_count - active_count)),
                    "online_rate": active_count / max(1, sampled_count),
                    "average_feed_size": step_exposures / max(1, active_count),
                    "parallel_workers": float(worker_count),
                    "target_exposures": float(target_stats.exposures),
                    "target_ctr": target_stats.rate(target_stats.clicks),
                    "target_share_rate": target_stats.rate(target_stats.shares),
                    "tracked_exposures": float(tracked_stats.exposures),
                    "tracked_engagement": float(tracked_stats.engagement),
                    "tracked_ctr": tracked_stats.rate(tracked_stats.clicks),
                    "tracked_share_rate": tracked_stats.rate(tracked_stats.shares),
                    "tracked_is_target": tracked_ids == [target_content.id],
                }
            )
            self._progress("step_completed", step + 1, self.config.steps, timeline[-1])

        target_stats = stats[target_content.id]
        target_metrics = self.analyzer.target_metrics(target_stats)
        cognitive_summary = self.analyzer.cognitive_summary(target_stats)
        segment_metrics = self.analyzer.segment_metrics(target_content.id, segment_events)
        influence_summary = self.analyzer.influence_summary(
            influence_events_by_content[target_content.id]
        )
        user_impact_summary = self.analyzer.user_impact_summary(
            user_impact_events_by_content[target_content.id]
        )
        content_metrics = {
            content_id: self.analyzer.target_metrics(stats[content_id])
            for content_id in tracked_ids
        }
        content_cognitive_summary = {
            content_id: self.analyzer.cognitive_summary(stats[content_id])
            for content_id in tracked_ids
        }
        content_segment_metrics = {
            content_id: self.analyzer.segment_metrics(content_id, segment_events)
            for content_id in tracked_ids
        }
        content_influence_summary = {
            content_id: self.analyzer.influence_summary(influence_events_by_content[content_id])
            for content_id in tracked_ids
        }
        content_user_impact_summary = {
            content_id: self.analyzer.user_impact_summary(user_impact_events_by_content[content_id])
            for content_id in tracked_ids
        }
        tracked_stats = self._combined_stats(stats, tracked_ids)
        tracked_metrics = self.analyzer.target_metrics(tracked_stats)
        tracked_cognitive = self.analyzer.cognitive_summary(tracked_stats)
        tracked_influence_events = [
            event
            for content_id in tracked_ids
            for event in influence_events_by_content[content_id]
        ]
        tracked_user_impact_events = [
            event
            for content_id in tracked_ids
            for event in user_impact_events_by_content[content_id]
        ]
        content_by_id = {content.id: content for content in content_pool}
        ranking = sorted(
            (
                {
                    "content_id": content_id,
                    "title": content_by_id[content_id].title,
                    "source": content_by_id[content_id].source,
                    "engagement": content_metrics[content_id]["engagement"],
                    "exposures": content_metrics[content_id]["exposures"],
                    "ctr": content_metrics[content_id]["ctr"],
                    "share_rate": content_metrics[content_id]["share_rate"],
                    "negative_feedback_rate": content_metrics[content_id]["negative_feedback_rate"],
                }
                for content_id in tracked_ids
            ),
            key=lambda item: (
                float(item["engagement"]),
                float(item["share_rate"]),
                float(item["exposures"]),
            ),
            reverse=True,
        )
        tracked_content_summary = {
            "content_count": len(tracked_ids),
            "metrics": tracked_metrics,
            "cognitive_summary": tracked_cognitive,
            "segment_metrics": self.analyzer.segment_metrics(tracked_id_set, segment_events),
            "influence_summary": self.analyzer.influence_summary(tracked_influence_events),
            "user_impact_summary": self.analyzer.user_impact_summary(tracked_user_impact_events),
            "ranking": ranking,
        }
        suggestions = [] if goal.constraints.get("observational_only") else self.analyzer.suggestions(
            goal,
            tracked_metrics,
            tracked_cognitive,
            sampled.macro_users,
        )
        llm_summary = self._llm_summary()
        population_summary = self._population_summary(sampled, llm_summary, timeline)
        if llm_summary.get("mind_representation") == "natural_language" and len(micro_ids) == len(sampled.macro_users):
            cognitive_summary, user_impact_summary = {}, {}
            content_cognitive_summary = {key: {} for key in tracked_ids}
            content_user_impact_summary = {key: {} for key in tracked_ids}
            tracked_content_summary["cognitive_summary"] = {}
            tracked_content_summary["user_impact_summary"] = {}

        result = SimulationResult(
            goal=goal,
            target_content_id=target_content.id,
            target_metrics=target_metrics,
            cognitive_summary=cognitive_summary,
            timeline=timeline,
            segment_metrics=segment_metrics,
            influence_summary=influence_summary,
            user_impact_summary=user_impact_summary,
            optimization_suggestions=suggestions,
            user_pool_summary=sampled.summary,
            population_summary=population_summary,
            distillation_summary=distillation_summary,
            llm_summary=llm_summary,
            tracked_content_ids=tracked_ids,
            tracked_content_summary=tracked_content_summary,
            content_metrics=content_metrics,
            content_cognitive_summary=content_cognitive_summary,
            content_segment_metrics=content_segment_metrics,
            content_influence_summary=content_influence_summary,
            content_user_impact_summary=content_user_impact_summary,
            rule_based_suggestions=list(suggestions),
            generated_expressions=generated_expressions,
            final_user_states={u.id: {**asdict(u), "interests": sorted(u.interests)} for u in sampled.macro_users} if record_individuals else {},
            exposure_log=exposure_log,
            final_content_pool=[asdict(c) for c in content_pool] if record_individuals else [],
        )
        self._progress("simulation_completed", result)
        return result

    @staticmethod
    def _influence_event(user, action, content_id: str) -> dict[str, object]:
        social_ties = len(user.social_ties)
        reach_weight = 1.0 + min(social_ties, 100) / 10.0
        action_weight = (
            int(action.clicked) * 0.5
            + int(action.liked) * 1.0
            + int(action.commented) * 2.0
            + int(action.shared) * 4.0
            + int(action.followed) * 1.5
            - int(action.negative_feedback) * 2.0
        )
        return {
            "user_id": user.id,
            "content_id": content_id,
            "segment": user.segment,
            "social_ties": float(social_ties),
            "clicked": action.clicked,
            "liked": action.liked,
            "commented": action.commented,
            "shared": action.shared,
            "followed": action.followed,
            "negative_feedback": action.negative_feedback,
            "influence_score": max(0.0, action_weight * reach_weight),
        }

    def _llm_summary(self) -> dict[str, object]:
        summary_fn = getattr(self.mind_model, "usage_summary", None)
        if callable(summary_fn):
            summary = summary_fn()
            return summary if isinstance(summary, dict) else {}
        return {}

    def _reset_llm_usage(self) -> None:
        reset_fn = getattr(self.mind_model, "reset_usage", None)
        if callable(reset_fn):
            reset_fn()

    def _population_summary(
        self,
        sampled,
        llm_summary: dict[str, object],
        timeline: list[dict[str, object]],
    ) -> dict[str, object]:
        sampled_total = len(sampled.macro_users)
        selected_micro = len(sampled.micro_users)
        llm_enabled = bool(llm_summary.get("enabled"))
        active_llm_users = int(llm_summary.get("agent_count", 0)) if llm_enabled else 0
        active_user_steps = sum(float(item.get("active_users", 0.0)) for item in timeline)
        total_user_steps = sampled_total * len(timeline)
        return {
            "requested_total_users": self.config.total_users,
            "requested_llm_user_count": self.config.llm_user_count,
            "requested_abm_user_count": self.config.abm_user_count,
            "sampled_total_users": sampled_total,
            "selected_micro_users": selected_micro,
            "active_llm_users": active_llm_users,
            "active_abm_users": max(0, sampled_total - active_llm_users),
            "execution_mode": "parallel_two_phase",
            "recommender_mode": self.config.recommender_mode,
            "parallel_workers": self.config.parallel_workers,
            "online_rate_scale": self.config.online_rate_scale,
            "min_online_probability": self.config.min_online_probability,
            "min_feed_size": self.config.min_feed_size,
            "active_user_steps": active_user_steps,
            "average_online_rate": active_user_steps / max(1, total_user_steps),
        }

    def _plan_user_interactions(
        self,
        active_users: list[UserProfile],
        content_pool: list[ContentItem],
        frozen_stats: dict[str, ContentStats],
        micro_ids: set[str],
        observed_content_ids: set[str],
        effective_mind_model,
        step: int,
        worker_count: int,
    ) -> list[UserStepPlan]:
        if worker_count <= 1:
            plans = []
            for user in active_users:
                plans.append(self._plan_user_step_safely(
                    user,
                    content_pool,
                    frozen_stats,
                    micro_ids,
                    observed_content_ids,
                    effective_mind_model,
                    step,
                ))
                self._progress("user_plan_completed", step + 1, self.config.steps, len(plans), len(active_users), user.id)
            return plans

        plans: dict[int, UserStepPlan] = {}
        with ThreadPoolExecutor(max_workers=worker_count) as executor:
            futures = {
                executor.submit(
                    self._plan_user_step_safely,
                    user,
                    content_pool,
                    frozen_stats,
                    micro_ids,
                    observed_content_ids,
                    effective_mind_model,
                    step,
                ): index
                for index, user in enumerate(active_users)
            }
            for future in as_completed(futures):
                plans[futures[future]] = future.result()
                self._progress("user_plan_completed", step + 1, self.config.steps, len(plans), len(active_users), plans[futures[future]].user_id)
        return [plans[index] for index in range(len(active_users))]

    def _plan_user_step_safely(self, user, content_pool, frozen_stats, micro_ids,
                               observed_content_ids, effective_mind_model, step):
        try:
            return self._plan_user_step(user, content_pool, frozen_stats, micro_ids,
                                        observed_content_ids, effective_mind_model, step)
        except Exception as error:
            # Discard this user's uncommitted step; retain their earlier committed history.
            final_user = copy.deepcopy(user)
            record = {"stage": "interaction", "step": step + 1,
                      "error_type": type(error).__name__, "error": str(error)}
            final_user.simulation_errors.append(record)
            self._progress("user_failed", user.id, record)
            return UserStepPlan(user.id, (), final_user)

    def _plan_user_step(
        self,
        user: UserProfile,
        content_pool: list[ContentItem],
        frozen_stats: dict[str, ContentStats],
        micro_ids: set[str],
        observed_content_ids: set[str],
        effective_mind_model,
        step: int,
    ) -> UserStepPlan:
        local_user = copy.deepcopy(user)
        rng = self._rng_for(step, user.id, "interaction")
        feed_size = self._feed_size_for_user(local_user, rng)
        local_stats = copy.deepcopy(frozen_stats)
        feed = (
            self.recommender.recommend(local_user, content_pool, local_stats, feed_size, rng)
            if feed_size > 0
            else []
        )
        interactions = []
        for content in feed:
            content_stats = frozen_stats[content.id]
            social_signal = content_stats.shares / max(1, content_stats.exposures)
            explain = self._should_explain_or_agentic_simulate(
                user_id=local_user.id,
                micro_ids=micro_ids,
                content_id=content.id,
                tracked_content_ids=observed_content_ids,
            )
            response = effective_mind_model.respond(
                local_user,
                content,
                social_signal,
                rng,
                explain=explain,
            )
            action = self._decide_action(effective_mind_model, local_user, content, response, rng)
            for publication in action.publications:
                if publication["kind"] not in {"post", "comment", "repost"} or not isinstance(publication["text"], str) or not publication["text"].strip():
                    raise ValueError("Publication requires kind and actual non-empty text")
            impact_event = self.state_updater.apply(local_user, content, response, action) if response is not None else None
            influence_event = (
                self._influence_event(local_user, action, content.id)
                if content.id in observed_content_ids
                else None
            )
            interactions.append(
                PlannedInteraction(
                    content=content,
                    response=response,
                    action=action,
                    impact_event=impact_event,
                    segment=local_user.segment,
                    influence_event=influence_event,
                )
            )
        return UserStepPlan(
            user_id=user.id,
            interactions=tuple(interactions),
            final_user=local_user,
        )

    @staticmethod
    def _commit_user_state(user: UserProfile, final_user: UserProfile) -> None:
        for user_field in fields(UserProfile):
            setattr(user, user_field.name, copy.deepcopy(getattr(final_user, user_field.name)))

    def _is_online(self, user: UserProfile, step: int) -> bool:
        base_probability = clamp(user.activity * 0.65 + user.platform_habit * 0.35)
        probability = clamp(
            max(self.config.min_online_probability, base_probability * self.config.online_rate_scale)
        )
        return self._rng_for(step, user.id, "online").random() < probability

    def _feed_size_for_user(self, user: UserProfile, rng: random.Random) -> int:
        maximum = self.config.feed_size
        minimum = self.config.min_feed_size
        if maximum <= minimum:
            return maximum
        reading_depth = clamp(user.platform_habit * 0.55 + user.receptivity * 0.45)
        expected = minimum + reading_depth * (maximum - minimum)
        count = int(expected)
        if rng.random() < expected - count:
            count += 1
        return max(minimum, min(maximum, count))

    def _rng_for(self, step: int, user_id: str, purpose: str) -> random.Random:
        payload = f"{self.config.seed}:{step}:{user_id}:{purpose}".encode("utf-8")
        seed = int.from_bytes(hashlib.sha256(payload).digest()[:8], "big")
        return random.Random(seed)

    def _should_explain_or_agentic_simulate(
        self,
        user_id: str,
        micro_ids: set[str],
        content_id: str,
        tracked_content_ids: set[str],
    ) -> bool:
        if user_id not in micro_ids:
            return False
        if bool(getattr(self.mind_model, "agentic", False)):
            return True
        return content_id in tracked_content_ids

    @staticmethod
    def _combined_stats(
        stats: dict[str, ContentStats],
        content_ids: list[str],
    ) -> ContentStats:
        combined = ContentStats()
        for content_id in content_ids:
            item = stats[content_id]
            for stat_field in fields(ContentStats):
                setattr(
                    combined,
                    stat_field.name,
                    getattr(combined, stat_field.name) + getattr(item, stat_field.name),
                )
        return combined

    def _decide_action(self, effective_mind_model, user, content, response, rng: random.Random):
        for model in (effective_mind_model, self.mind_model):
            decide_action = getattr(model, "decide_action", None)
            if not callable(decide_action):
                continue
            action = decide_action(user, content, response, rng)
            if action is not None:
                return action
        return self.action_model.decide(response, user, content, rng)

    def _progress(self, method_name: str, *args) -> None:
        callback = getattr(self.progress_reporter, method_name, None)
        if callable(callback):
            callback(*args)

    def _build_recommender(self):
        if self.config.recommender_mode == "mixed":
            return MixedStrategyRecommender(self.config.rec_weights)
        return OasisLikeRecommender(self.config.oasis_rec_weights)
