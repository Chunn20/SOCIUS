from __future__ import annotations

import sys
import threading
from datetime import datetime
from pathlib import Path
from typing import Any, TextIO


class TerminalProgressReporter:
    """Plain-text progress reporter that works in Windows cmd terminals."""

    def __init__(self, stream: TextIO | None = None, bar_width: int = 24) -> None:
        self.stream = stream or sys.stderr
        self.bar_width = max(8, int(bar_width))
        self._lock = threading.Lock()

    def simulation_started(
        self,
        goal,
        config,
        target_content,
        background_count: int,
    ) -> None:
        self._write("")
        self._write("=" * 72)
        self._write("模拟开始")
        content_label = (
            "技术锚点"
            if bool(getattr(target_content, "metadata", {}).get("technical_anchor"))
            else "目标内容"
        )
        self._write(
            "任务={task} | 平台={platform} | {content_label}={content} | steps={steps} | feed_size={feed_size}".format(
                task=goal.task,
                platform=goal.platform,
                content_label=content_label,
                content=target_content.id,
                steps=config.steps,
                feed_size=config.feed_size,
            )
        )
        self._write(
            "用户规模 total={total} | LLM-user={llm} | ABM={abm} | 背景内容={background}".format(
                total=config.total_users,
                llm=config.llm_user_count,
                abm=config.abm_user_count,
                background=background_count,
            )
        )
        self._write(
            "execution=parallel_two_phase | recommender={recommender} | workers={workers} | online_scale={online_scale:.2f} | "
            "min_online={min_online:.2f} | viewed_feed={minimum}-{maximum}".format(
                recommender=config.recommender_mode,
                workers=config.parallel_workers,
                online_scale=config.online_rate_scale,
                min_online=config.min_online_probability,
                minimum=config.min_feed_size,
                maximum=config.feed_size,
            )
        )
        self._write("流程: 配置实验 -> 用户池抽样校准 -> 推荐触达 -> 心智/行为/反馈闭环 -> 结果分析")

    def sampling_started(self) -> None:
        self._write("阶段: 用户池抽样与校准")

    def sampling_completed(self, summary: dict[str, Any]) -> None:
        if summary.get("source") == "fixed_case_before_only":
            self._write(f"固定用户池: 用户={summary['count']} | 全部使用 LLM | 不重新抽样身份")
            return
        self._write(
            "用户池: provider={provider} | 可用={available} | 命中={matched} | 抽样={macro} | micro={micro} | fallback={fallback}".format(
                provider=summary.get("provider", "unknown"),
                available=_fmt_int(summary.get("available_users", summary.get("source_record_count", 0))),
                matched=_fmt_int(summary.get("matched_candidates", 0)),
                macro=_fmt_int(summary.get("sampled_macro_users", 0)),
                micro=_fmt_int(summary.get("sampled_micro_users", 0)),
                fallback=summary.get("fallback_used", False),
            )
        )

    def content_pool_loading_started(
        self,
        root: Path,
        sources: list[str],
        sample_size: int,
    ) -> None:
        self._write(
            "阶段: 读取 OASIS 内容池 | root={root} | sources={sources} | sample={sample}".format(
                root=root,
                sources=",".join(sources),
                sample=_fmt_int(sample_size),
            )
        )

    def content_pool_loading_completed(self, summary: dict[str, Any]) -> None:
        self._write(
            "OASIS 内容池完成: available={available} | sampled={sampled} | source_counts={counts}".format(
                available=_fmt_int(summary.get("available_content_count", 0)),
                sampled=_fmt_int(summary.get("sampled_content_count", 0)),
                counts=_fmt_mapping(summary.get("sampled_source_counts", {})),
            )
        )

    def task_content_generation_started(
        self,
        task: str,
        count: int,
        reference_count: int,
    ) -> None:
        self._write(
            f"阶段: LLM 生成任务内容 | task={task} | count={count} | references={reference_count}"
        )

    def task_content_generation_completed(self, contents: list[Any]) -> None:
        self._write(f"任务内容生成完成: count={len(contents)}")
        for item in contents:
            self._write(f"  - {getattr(item, 'id', '-')} | {getattr(item, 'title', '')}")

    def campaign_prepared(
        self,
        task_content_count: int,
        original_content_count: int,
        mixed_content_count: int,
    ) -> None:
        self._write(
            "混合内容池: task_contents={task} | original_contents={original} | total={total}".format(
                task=_fmt_int(task_content_count),
                original=_fmt_int(original_content_count),
                total=_fmt_int(mixed_content_count),
            )
        )

    def tracking_configured(self, tracked_content_ids: list[str], pool_size: int) -> None:
        self._write(
            "传播追踪: tracked={tracked} | content_pool={pool}".format(
                tracked=_fmt_int(len(tracked_content_ids)),
                pool=_fmt_int(pool_size),
            )
        )

    def distillation_started(self, micro_count: int) -> None:
        self._write(f"阶段: micro mind 蒸馏 | micro_users={micro_count}")

    def distillation_completed(self, summary: dict[str, Any]) -> None:
        self._write(
            "蒸馏完成: samples={samples} | segments={segments}".format(
                samples=_fmt_int(summary.get("sample_count", 0)),
                segments=",".join(str(item) for item in summary.get("segments", [])) or "-",
            )
        )

    def state_update_started(self, step, users):
        self._write(f"第 {step} 步结束 | 自然语言心智自我更新开始 | 用户={users}")

    def state_update_completed(self, step, users):
        self._write(f"第 {step} 步结束 | 自我更新完成 | 用户={users}")

    def step_started(self, step: int, total_steps: int, active_users: int, workers: int) -> None:
        self._write(f"模拟步 {step}/{total_steps} 开始 | 在线用户={active_users} | 并发={workers}")

    def user_plan_completed(self, step: int, total_steps: int, completed: int, total: int, user_id: str) -> None:
        self._write(f"模拟步 {step}/{total_steps} | 用户规划 {completed}/{total} {self._bar(completed, total)} | 用户={user_id}")

    def step_completed(self, step: int, total_steps: int, metrics: dict[str, float]) -> None:
        if bool(metrics.get("tracked_is_target", True)):
            observation = "target_exp={exp} | ctr={ctr} | share={share}".format(
                exp=_fmt_int(metrics.get("target_exposures", 0.0)),
                ctr=_fmt_rate(metrics.get("target_ctr", 0.0)),
                share=_fmt_rate(metrics.get("target_share_rate", 0.0)),
            )
        else:
            observation = "focus_exp={exp} | focus_eng={eng} | focus_ctr={ctr} | focus_share={share}".format(
                exp=_fmt_int(metrics.get("tracked_exposures", 0.0)),
                eng=_fmt_int(metrics.get("tracked_engagement", 0.0)),
                ctr=_fmt_rate(metrics.get("tracked_ctr", 0.0)),
                share=_fmt_rate(metrics.get("tracked_share_rate", 0.0)),
            )
        self._write(
            "step {step}/{total} {bar} | active={active} | online={online} | avg_feed={avg_feed} | "
            "workers={workers} | total_exp={total_exp} | total_eng={total_eng} | {observation}".format(
                step=step,
                total=total_steps,
                bar=self._bar(step, total_steps),
                active=_fmt_int(metrics.get("active_users", 0.0)),
                online=_fmt_rate(metrics.get("online_rate", 0.0)),
                avg_feed=_fmt_float(metrics.get("average_feed_size", 0.0)),
                workers=_fmt_int(metrics.get("parallel_workers", 0.0)),
                total_exp=_fmt_int(metrics.get("total_exposures", 0.0)),
                total_eng=_fmt_int(metrics.get("total_engagement", 0.0)),
                observation=observation,
            )
        )

    def simulation_completed(self, result) -> None:
        tracked = result.tracked_content_summary
        focus_group_mode = bool(
            tracked
            and result.tracked_content_ids
            and result.target_content_id not in result.tracked_content_ids
        )
        metrics = tracked.get("metrics", {}) if focus_group_mode else result.target_metrics
        cognitive = (
            tracked.get("cognitive_summary", {})
            if focus_group_mode
            else result.cognitive_summary
        )
        self._write("结果摘要: 重点内容组" if focus_group_mode else "结果摘要")
        self._write(
            "传播: exposures={exp} | engagement={eng} | ctr={ctr} | like={like} | comment={comment} | share={share} | negative={neg}".format(
                exp=_fmt_int(metrics.get("exposures", 0.0)),
                eng=_fmt_int(metrics.get("engagement", 0.0)),
                ctr=_fmt_rate(metrics.get("ctr", 0.0)),
                like=_fmt_rate(metrics.get("like_rate", 0.0)),
                comment=_fmt_rate(metrics.get("comment_rate", 0.0)),
                share=_fmt_rate(metrics.get("share_rate", 0.0)),
                neg=_fmt_rate(metrics.get("negative_feedback_rate", 0.0)),
            )
        )
        if result.llm_summary.get("mind_representation") == "natural_language":
            self._write(f"心智: 自然语言状态 | 自我更新调用={result.llm_summary.get('state_update_calls', 0)}")
        else:
            self._write(
                "心智: attention={attention} | credibility={credibility} | attitude={attitude} | emotion={emotion}".format(
                    attention=_fmt_rate(cognitive.get("attention", 0.0)),
                    credibility=_fmt_rate(cognitive.get("credibility", 0.0)),
                    attitude=_fmt_rate(cognitive.get("attitude_shift", 0.0)),
                    emotion=_fmt_rate(cognitive.get("emotion", 0.0)),
                )
            )
        if result.llm_summary:
            self._write(
                "LLM-user: enabled={enabled} | calls={calls} | successes={successes} | memory_updates={updates}".format(
                    enabled=result.llm_summary.get("enabled", False),
                    calls=_fmt_int(result.llm_summary.get("llm_calls", 0)),
                    successes=_fmt_int(result.llm_summary.get("llm_successes", 0)),
                    updates=_fmt_int(result.llm_summary.get("memory_updates", 0)),
                )
            )
        if tracked and int(tracked.get("content_count", 0)) > 1 and not focus_group_mode:
            tracked_metrics = tracked.get("metrics", {})
            self._write(
                "任务内容组: count={count} | exposures={exp} | engagement={eng} | ctr={ctr} | share={share}".format(
                    count=_fmt_int(tracked.get("content_count", 0)),
                    exp=_fmt_int(tracked_metrics.get("exposures", 0)),
                    eng=_fmt_int(tracked_metrics.get("engagement", 0)),
                    ctr=_fmt_rate(tracked_metrics.get("ctr", 0)),
                    share=_fmt_rate(tracked_metrics.get("share_rate", 0)),
                )
            )
        ranking = tracked.get("ranking", []) if tracked else []
        if ranking and int(tracked.get("content_count", 0)) > 1:
            best = ranking[0]
            self._write(
                "任务内容最佳项: {content_id} | engagement={eng} | share={share}".format(
                    content_id=best.get("content_id", "-"),
                    eng=_fmt_int(best.get("engagement", 0)),
                    share=_fmt_rate(best.get("share_rate", 0)),
                )
            )
        if result.optimization_suggestions:
            self._write("优化建议:")
            for index, suggestion in enumerate(result.optimization_suggestions[:3], start=1):
                self._write(f"  {index}. {suggestion}")
        self._write("=" * 72)

    def result_analysis_started(self, content_count: int) -> None:
        self._write(f"阶段: LLM 结果分析 | task_contents={content_count}")

    def result_analysis_completed(self, analysis: dict[str, Any]) -> None:
        self._write("LLM 结果分析完成")
        if analysis.get("executive_summary"):
            self._write(f"分析摘要: {analysis['executive_summary']}")
        if analysis.get("best_content_id"):
            self._write(f"分析推荐最佳内容: {analysis['best_content_id']}")
        suggestions = analysis.get("suggestions", [])
        if suggestions:
            self._write("LLM 优化建议:")
            for index, suggestion in enumerate(suggestions[:3], start=1):
                self._write(f"  {index}. {suggestion}")

    def campaign_completed(self, result) -> None:
        metrics = result.tracked_content_summary.get("metrics", {})
        self._write(
            "任务传播实验完成: target={target} | focus_contents={count} | exposures={exp} | "
            "engagement={eng} | share={share}".format(
                target=result.goal.task,
                count=_fmt_int(result.tracked_content_summary.get("content_count", 0)),
                exp=_fmt_int(metrics.get("exposures", 0)),
                eng=_fmt_int(metrics.get("engagement", 0)),
                share=_fmt_rate(metrics.get("share_rate", 0)),
            )
        )
        self._write(
            "内容地位: generated=background=同权推荐 | 差异仅为重点观察标记 | 背景相关性筛选=False"
        )
        self._write("=" * 72)

    def comparison_started(self, mode: str, total_items: int, replicates: int) -> None:
        self._write("")
        self._write("=" * 72)
        self._write(f"对比实验开始: mode={mode} | candidates={total_items} | replicates={replicates}")

    def comparison_item_started(self, name: str, index: int, total: int) -> None:
        self._write(f"候选 {index}/{total}: {name} 开始")

    def comparison_item_completed(self, name: str, score: float, score_std: float) -> None:
        self._write(f"候选完成: {name} | score={score:.4f} | score_std={score_std:.4f}")

    def comparison_completed(self, mode: str, ranking: list[dict[str, Any]]) -> None:
        self._write(f"对比实验完成: mode={mode}")
        if ranking:
            best = ranking[0]
            self._write(
                "最佳候选: {name} | score={score}".format(
                    name=best.get("name", "-"),
                    score=_fmt_float(best.get("score", 0.0)),
                )
            )
        self._write("=" * 72)

    def batch_plan(self, plan: dict[str, Any]) -> None:
        self._write("")
        self._write("=" * 72)
        self._write(
            "Batch dry-run: name={name} | ready={ready} | tasks={tasks} | planned={planned} | invalid={invalid}".format(
                name=plan.get("name", "-"),
                ready=plan.get("ready", False),
                tasks=_fmt_int(plan.get("task_count", 0)),
                planned=_fmt_int(plan.get("planned_tasks", 0)),
                invalid=_fmt_int(plan.get("invalid_tasks", 0)),
            )
        )
        self._write(
            "Scale estimate: simulation_runs={runs} | user_interactions={interactions} | llm_api_calls={llm_calls}".format(
                runs=_fmt_int(plan.get("estimated_simulation_runs", 0)),
                interactions=_fmt_int(plan.get("estimated_user_interactions", 0)),
                llm_calls=_fmt_int(plan.get("estimated_llm_api_calls", 0)),
            )
        )
        self._write("=" * 72)

    def batch_started(self, name: str, task_count: int, max_workers: int, output_root: Path) -> None:
        self._write("")
        self._write("=" * 72)
        self._write(
            f"Batch 开始: name={name} | tasks={task_count} | workers={max_workers} | output={output_root}"
        )

    def batch_task_started(self, name: str, mode: str, index: int, total: int) -> None:
        self._write(f"Batch task {index}/{total} 开始: {name} | mode={mode}")

    def batch_task_completed(self, name: str, mode: str, status: str, output_path: str) -> None:
        self._write(f"Batch task 完成: {name} | mode={mode} | status={status} | output={output_path}")

    def batch_task_failed(self, name: str, mode: str, error: str) -> None:
        self._write(f"Batch task 失败: {name} | mode={mode} | error={error}")

    def batch_completed(self, manifest: dict[str, Any]) -> None:
        self._write(
            "Batch 完成: completed={completed}/{total} | failed={failed} | validation_passed={passed}".format(
                completed=_fmt_int(manifest.get("completed_tasks", 0)),
                total=_fmt_int(manifest.get("task_count", 0)),
                failed=_fmt_int(manifest.get("failed_tasks", 0)),
                passed=_fmt_int(manifest.get("validation_passed", 0)),
            )
        )
        if manifest.get("summary_report_path"):
            self._write(f"Batch 报告: {manifest['summary_report_path']}")
        self._write("=" * 72)

    def _bar(self, value: int, total: int) -> str:
        if total <= 0:
            return "[" + "-" * self.bar_width + "]"
        filled = round(self.bar_width * min(value, total) / total)
        return "[" + "#" * filled + "-" * (self.bar_width - filled) + "]"

    def user_failed(self, user_id, error) -> None:
        self._write(f"跳过个体 | 用户={user_id} | 阶段={error['stage']} | 步={error.get('step')} | {error['error_type']}: {error['error']}")

    def _write(self, message: str) -> None:
        with self._lock:
            timestamp = datetime.now().strftime("%H:%M:%S")
            print(f"[{timestamp}] {message}", file=self.stream, flush=True)


def _fmt_int(value: Any) -> str:
    try:
        return str(int(float(value)))
    except (TypeError, ValueError):
        return "0"


def _fmt_rate(value: Any) -> str:
    try:
        return f"{float(value):.3f}"
    except (TypeError, ValueError):
        return "0.000"


def _fmt_float(value: Any) -> str:
    try:
        return f"{float(value):.4f}"
    except (TypeError, ValueError):
        return "0.0000"


def _fmt_mapping(value: Any) -> str:
    if not isinstance(value, dict) or not value:
        return "-"
    return ",".join(f"{key}:{_fmt_int(item)}" for key, item in sorted(value.items()))
