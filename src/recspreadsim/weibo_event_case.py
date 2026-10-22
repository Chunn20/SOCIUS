"""Run the exported Weibo event case without using post-event evidence for initialization."""
from __future__ import annotations

import argparse
import asyncio
import copy
import csv
import hashlib
import json
import time
from dataclasses import asdict
from pathlib import Path

from recspreadsim.individual_assessment import BASE_URL, MODEL, SYSTEM_PROMPT, DEFAULT_METRICS, assess_people, load_metrics
from recspreadsim.llm_user import LLMUserConfig, LLMUserMindModel
from recspreadsim.models import ContentItem, SimulationConfig, SimulationGoal, UserProfile
from recspreadsim.platform import SimulationRunner
from recspreadsim.progress import TerminalProgressReporter
from recspreadsim.user_pool import SampledUsers
from recspreadsim.weibo_event_data import (LIMITATIONS, TAG_PARTITION_NOTE, assessment_input, canonicalize, compare_assessments,
                                         parse_time, partition_records, select_seeds)

ASSUMPTIONS = {"trust": 0.5, "activity": 0.5, "receptivity": 0.5, "platform_habit": 0.5,
               "interests": [], "beliefs": {}, "social_ties": [], "age": None, "region": "unknown",
               "interpretation": "Experimental initial parameters, not observed traits. Generic event-topic belief is not any metric score or stance on the event."}


def write_json(path: Path, data) -> None:
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + "\n", encoding="utf-8")


def write_jsonl(path: Path, rows) -> None:
    with path.open("w", encoding="utf-8", newline="") as stream:
        for row in rows:
            stream.write(json.dumps(row, ensure_ascii=False, allow_nan=False) + "\n")


class FixedCaseUsers:
    """Preserve input identities and put every case user on the existing micro/LLM path."""
    def __init__(self, inputs: dict, before_results: list[dict]):
        self.users = []
        for result in before_results:
            key = result["person_id"]
            self.users.append(UserProfile(id=key, age=None, region="unknown", interests=set(), beliefs={},
                                          trust=0.5, activity=0.5, receptivity=0.5, platform_habit=0.5,
                                          segment="age_unknown",
                                          simulation_errors=[{"stage": "real_before", "error_type": result.get("error_type", "AssessmentError"), "error": result["error"]}] if result.get("status") == "failed" else [],
                                          background={"real_before_input": inputs[key],
                                          "real_before_assessment": result["assessments"], "experimental_assumptions": ASSUMPTIONS}))

    def sample_and_calibrate(self, goal, macro_size, micro_size, seed):
        if macro_size != len(self.users) or micro_size != len(self.users):
            raise ValueError("All fixed case users must be simulated by the LLM")
        users = copy.deepcopy(self.users)
        return SampledUsers(users, users, {"age_unknown": [u.id for u in users]},
                            {"source": "fixed_case_before_only", "count": len(users), "age_verified": False})


def simulation_inputs(seeds: list[dict]) -> list[ContentItem]:
    return [ContentItem(id=f"post:{s['id']}", title=s["text"], topic="event_response", source=s.get("stimulus_source", "export_seed"),
                        metadata={"source_record": s["record_key"], "created_at": s["created_at"],
                                  "author": s["user_key"], "quoted_context": s.get("embedded_quotes", [])}) for s in seeds]


def simulate(inputs: dict, before_results: list[dict], seeds: list[dict], args, *, user_pool=None):
    users = user_pool if user_pool is not None else FixedCaseUsers(inputs, before_results)
    contents = simulation_inputs(seeds)
    config = SimulationConfig(steps=args.steps, feed_size=args.feed_size, min_feed_size=args.feed_size,
                              macro_size=len(users.users), micro_size=len(users.users), seed=args.seed,
                              parallel_workers=args.concurrency, min_online_probability=args.min_online_probability)
    llm_config = LLMUserConfig(api_key_env="OPENAI_API_KEY", timeout_seconds=120, cache_enabled=False,
                               strict=True, temperature=1.0, max_calls_per_run=args.max_sim_calls,
                               force_publish=getattr(args, "force_publish", False),
                               state_update_interval=getattr(args, "state_update_interval", 2),
                               model=getattr(args, "simulation_model", LLMUserConfig().model))
    mind = LLMUserMindModel.from_config(llm_config)
    start, end = parse_time(args.simulation_start_time), parse_time(args.observation_end)
    # Each step spans [start + i*dt, start + (i+1)*dt); publications use its right endpoint.
    step_times = [(start + (end - start) * ((i + 1) / args.steps)).isoformat() for i in range(args.steps)]
    write_json(args.output / "initial_users.json", [{**asdict(u), "interests": sorted(u.interests)} for u in users.users])
    write_json(args.output / "simulation_config.json", {"platform": asdict(config), "llm": asdict(llm_config),
                "initial_content_ids": [c.id for c in contents], "step_times": step_times,
                "step_time_rule": "right endpoint of equal real-time intervals; new content visible starting next step",
                "start_delay_seconds": (start - parse_time(args.event_time)).total_seconds(),
                "content_parameters": "ContentItem numeric defaults are uniform experimental priors; observed final popularity is never loaded."})
    try:
        return SimulationRunner(config, user_pool=users, mind_model=mind, progress_reporter=TerminalProgressReporter()).run(
            SimulationGoal("Observe Weibo event diffusion and expression changes", "weibo", {}, [], {"observational_only": True}),
            contents[0], contents[1:], tracked_content_ids=[c.id for c in contents],
            step_times=step_times, record_individuals=True)
    finally:
        write_json(args.output / "simulation_requests.json", mind.usage_summary())
        mind.client.client.close()


def measure(records_by_user: dict[str, list[dict]], args, stage: str, skipped=None, *, inputs=None, system_prompt=SYSTEM_PROMPT) -> list[dict]:
    inputs = inputs if inputs is not None else {key: assessment_input(rows) for key, rows in records_by_user.items()}
    for suffix in (".json", ".jsonl", "_requests.jsonl"):
        if (args.output / (stage + suffix)).exists():
            raise ValueError("Assessment output exists; choose a new stage output directory")
    progress = TerminalProgressReporter()
    label = {"real_before": "真实前组测评", "simulated_after": "模拟后测评", "real_after": "真实后组测评"}[stage]
    started = time.perf_counter()
    progress._write(f"{label}开始 | 用户={len(inputs)} | 模型={MODEL} | 并发={args.assessment_concurrency}")
    write_json(args.output / f"{stage}_inputs.json", inputs)
    def save_result(row):
        source = records_by_user[row["person_id"]]
        for item in row["assessments"]:
            item["source_record_ids"] = [r.get("record_key") or r["id"] for r in source
                                         if any(quote and quote in r.get("original_text", r["text"]) for quote in item["evidence"])]
            item["input_reference"] = f"{stage}_inputs.json:{row['person_id']}"
        with (args.output / f"{stage}.jsonl").open("a", encoding="utf-8") as stream:
            stream.write(json.dumps(row, ensure_ascii=False, allow_nan=False) + "\n")
        if row.get("status") == "failed":
            progress._write(f"跳过个体 | 阶段={stage} | 用户={row['person_id']} | {row['error_type']}: {row['error']}")
    def save_request(request):
        with (args.output / f"{stage}_requests.jsonl").open("a", encoding="utf-8") as stream:
            stream.write(json.dumps(request, ensure_ascii=False, allow_nan=False) + "\n")
    rows = asyncio.run(assess_people(
        [{"person_id": key, "description": value, "skip_error": (skipped or {}).get(key, "")} for key, value in inputs.items()],
        args.sections, metrics_path=args.metrics, concurrency=args.assessment_concurrency,
        on_result=save_result, on_request=save_request, system_prompt=system_prompt,
        on_progress=lambda done, total, user_id: progress._write(
            f"{label} {done}/{len(inputs)} | 用户={user_id} | 已用时={time.perf_counter() - started:.1f}s")))
    write_json(args.output / f"{stage}.json", rows)
    progress._write(f"{label}完成 | 结果={args.output / (stage + '.json')} | 耗时={time.perf_counter() - started:.1f}s")
    return rows



SIMULATED_INPUT_VERSION = "simulated_expression_and_state_v1"
SIMULATED_PROMPT = SYSTEM_PROMPT + """
补充输入说明：当 person_description 为模拟产物 JSON 时，authored_expressions 是模拟用户本人
生成的帖子、评论或转发附言；quoted_context 是他人内容，只用于理解上下文。
final_state.state_text 是该模拟用户最终内部心智，可用于测量其模拟态度，即使没有公开发言。
这不是对真人心理事实的观测。不要将引用当作本人观点；不推断输入中没有的态度。
仍严格使用同一指标定义和 original_code 评分规则，不能将内部状态中的数字当作量表答案。
"""


def read_json(path):
    with Path(path).open(encoding="utf-8-sig") as stream:
        return json.load(stream)


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def new_output(path, protected=()):
    path = Path(path).resolve()
    for source in protected:
        source = Path(source).resolve()
        if path == source or path in source.parents or source in path.parents:
            raise ValueError("Output must be separate from source data/reference")
    if path.exists() and any(path.iterdir()):
        raise ValueError(f"Use a new empty output directory: {path}")
    path.mkdir(parents=True, exist_ok=True)
    return path


def assessment_spec():
    return {"model": MODEL, "base_url": BASE_URL, "temperature": 0,
            "system_prompt": SYSTEM_PROMPT, "simulation_system_prompt": SIMULATED_PROMPT,
            "real_input_format": "original_text_joined_by_blank_line",
            "simulation_input_format": SIMULATED_INPUT_VERSION, "score_mapping_version": 1}


def load_reference(path, files=()):
    path = Path(path).resolve()
    if not (path / "reference.json").is_file():
        raise ValueError(f"Reference is not prepared: {path}. Run --stage prepare-reference --output {path}")
    manifest = read_json(path / "reference.json")
    if manifest.get("format") != "weibo-reference-v1" or manifest["reference_id"] != path.name:
        raise ValueError("Invalid reference identity")
    for name in files:
        if name not in manifest["files"] or digest(path / name) != manifest["files"][name]:
            raise ValueError(f"Reference artifact changed: {name}; prepare a new reference")
    return manifest


def compatible_reference(path):
    load_reference(path, ("assessment_spec.json", "metrics.json", "config.json"))
    if read_json(Path(path) / "assessment_spec.json") != assessment_spec():
        raise ValueError("Incompatible assessment specification; explicitly prepare a new reference")


def reference_for_run(run):
    link = read_json(Path(run) / "reference_link.json")
    reference = Path(link["path"]).resolve()
    if digest(reference / "reference.json") != link["manifest_sha256"]:
        raise ValueError("Run reference manifest changed")
    manifest = load_reference(reference)
    if manifest["reference_id"] != link["reference_id"]:
        raise ValueError("Run/reference identity mismatch")
    return reference, manifest


def has_measurement_errors(rows):
    return any(row.get("status") in {"failed", "partial"} or
               any(a["status"] in {"assessment_failed", "missing_output"} for a in row["assessments"])
               for row in rows)


def seal_reference(directory, config, imported_from=None):
    rows = [read_json(directory / (stage + ".json")) for stage in ("real_before", "real_after")]
    _, indicators, _ = load_metrics(directory / "metrics.json", config["sections"])
    compare_assessments({"real_before": rows[0], "real_after": rows[1], "simulated_after": rows[1]}, indicators)
    users = read_json(directory / "cohort.json")["user_keys"]
    if set(users) != {r["person_id"] for r in rows[0]} or len(users) != len(rows[0]):
        raise ValueError("Reference cohort/measurement identities differ")
    status = "partial" if any(has_measurement_errors(r) for r in rows) else "complete"
    names = ("config.json", "cohort.json", "seeds.json", "history.json", "real_before_inputs.json",
             "real_after_inputs.json", "real_before.json", "real_after.json", "metrics.json", "assessment_spec.json")
    write_json(directory / "reference.json", {
        "format": "weibo-reference-v1", "reference_id": directory.name, "status": status,
        "imported_from": imported_from, "user_keys": users,
        "files": {name: digest(directory / name) for name in names},
        "measurement_calls": {stage: sum(1 for _ in (directory / (stage + "_requests.jsonl")).open(encoding="utf-8"))
                              if (directory / (stage + "_requests.jsonl")).exists() else None
                              for stage in ("real_before", "real_after")}})
    write_json(directory / "status.json", {"status": status, "stage": "prepare-reference"})


def simulated_assessment_input(user_key, expressions, state):
    return json.dumps({"input_format": SIMULATED_INPUT_VERSION, "user_key": user_key,
        "source": "simulation_only_not_real_person_psychology",
        "simulation_time": state.get("simulation_time"),
        "authored_expressions": [{"id": row.get("id"), "simulation_time": row.get("simulation_time"),
            "kind": row["kind"], "text": row["text"], "parent_id": row.get("parent_id"),
            "quoted_context": row.get("quoted_context")} for row in expressions],
        "final_state": {"state_text": state.get("state_text") or None}},
        ensure_ascii=False, allow_nan=False)


def stage_result(run, stage, status, **extra):
    path = Path(run) / "stages.json"
    stages = read_json(path) if path.exists() else {}
    stages[stage] = {"status": status, **extra}
    write_json(path, stages)
    write_json(Path(run) / "status.json", {"status": status, "stage": stage, **extra})


def link_stage(run, name, output):
    path = Path(run) / "stage_outputs.json"
    links = read_json(path) if path.exists() else {}
    if name == "assessment" and links.get(name) != str(Path(output).resolve().relative_to(Path(run).resolve())):
        links.pop("comparison", None)
        status_path = Path(run) / "stages.json"
        if status_path.exists():
            statuses = read_json(status_path)
            statuses["comparison"] = {"status": "not_started", "reason": "assessment_changed"}
            write_json(status_path, statuses)
    links[name] = str(Path(output).resolve().relative_to(Path(run).resolve()))
    write_json(path, links)


def prepare_reference(args):
    if args.import_run:
        return import_reference(args)
    args.output = new_output(args.output, (args.data_dir, args.metrics))
    directory = args.output
    config = {key: str(value) if isinstance(value, Path) else value for key, value in vars(args).items()}
    config.update(assessment_model=MODEL, assessment_base_url=BASE_URL, assessment_temperature=0,
                  assessment_prompt_sha256=hashlib.sha256(SYSTEM_PROMPT.encode()).hexdigest(),
                  metric_sha256=digest(args.metrics), assessment_input_format="original_text_joined_by_blank_line",
                  limitations=[*LIMITATIONS, "Simulation post-test uses generated expressions and final natural-language state."])
    write_json(directory / "config.json", config)
    try:
        records, users, report = canonicalize(args.data_dir)
        if not all((args.event_time, args.event_time_source, args.observation_start, args.observation_end)):
            raise ValueError("Provide event boundary and observation window")
        people, partition_report = partition_records(records, users, args.event_time, args.observation_start,
            args.observation_end, args.seed_post_ids or [], method=args.partition_method)
        report.update(partition_report)
        write_json(directory / "data_report.json", report)
        if not args.simulation_start_time or not parse_time(args.event_time) <= parse_time(args.simulation_start_time) < parse_time(args.observation_end):
            raise ValueError("Invalid simulation window")
        seeds = select_seeds(records, args.seed_post_ids or [], args.seed_reasons or [],
                             args.simulation_start_time, args.event_time)
        chosen = sorted(set(args.user_keys)) if args.user_keys else [k for k,p in people.items() if p["before"] and p["after"]]
        if set(chosen) - set(people):
            raise ValueError("Unknown user keys")
        if args.limit is not None:
            if args.limit < 1:
                raise ValueError("limit must be positive")
            chosen = chosen[:args.limit]
        if not chosen:
            raise ValueError("No paired users")
        write_json(directory / "cohort.json", {"user_keys": chosen, "partition_method": args.partition_method,
            "selection_rule": "explicit users" if args.user_keys else "paired expressions excluding seeds",
            "selected_paired_users": sum(bool(people[k]["before"] and people[k]["after"]) for k in chosen)})
        write_json(directory / "seeds.json", seeds)
        before = {key: people[key]["before"] for key in chosen}
        after = {key: people[key]["after"] for key in chosen}
        write_json(directory / "history.json", before)
        write_json(directory / "metrics.json", read_json(args.metrics))
        write_json(directory / "assessment_spec.json", assessment_spec())
        args.metrics = directory / "metrics.json"
        measure(before, args, "real_before")
        # Real-after never receives simulation skip lists or any simulation artifact.
        measure(after, args, "real_after")
        seal_reference(directory, config)
    except Exception as error:
        write_json(directory / "status.json", {"status": "failed", "stage": "prepare-reference", "error_type": type(error).__name__})
        raise


def import_reference(args):
    source = args.import_run.resolve()
    config = read_json(source / "config.json")
    if (config.get("metric_sha256") != digest(args.metrics) or config.get("assessment_model") != MODEL or
        config.get("assessment_base_url") != BASE_URL or config.get("assessment_temperature") != 0 or
        config.get("assessment_prompt_sha256") != hashlib.sha256(SYSTEM_PROMPT.encode()).hexdigest() or
        config.get("assessment_input_format") != "original_text_joined_by_blank_line"):
        raise ValueError("Cannot verify legacy metrics/assessment specification")
    cohort = read_json(source / "cohort.json")
    with (source / "before_after.jsonl").open(encoding="utf-8") as stream:
        people = {r["user_key"]: r for r in map(json.loads, stream)}
    before = {key: people[key]["before"] for key in cohort["user_keys"]}
    for stage, field in (("real_before", "before"), ("real_after", "after")):
        inputs = {key: assessment_input(people[key][field]) for key in cohort["user_keys"]}
        if read_json(source / (stage + "_inputs.json")) != inputs:
            raise ValueError("Legacy input strings do not match source records")
        rows = read_json(source / (stage + ".json"))
        if any(row.get("model") != MODEL for row in rows):
            raise ValueError("Legacy measurement model differs")
    directory = new_output(args.output, (source, args.metrics))
    for name in ("config.json", "cohort.json", "seeds.json", "real_before_inputs.json", "real_after_inputs.json", "real_before.json", "real_after.json"):
        write_json(directory / name, read_json(source / name))
    write_json(directory / "history.json", before)
    write_json(directory / "metrics.json", read_json(args.metrics))
    write_json(directory / "assessment_spec.json", assessment_spec())
    write_json(directory / "import_source.json", {"path": str(source), "status": read_json(source / "status.json"),
        "note": "Original failed/missing/skipped measurements retained; no new real measurement calls.",
        "files": {name: digest(source / name) for name in ("config.json", "real_before.json", "real_after.json")}})
    seal_reference(directory, config, str(source))


def simulate_stage(args):
    if getattr(args, "persona_selection", None):
        from recspreadsim.persona_data import simulate_personas
        return simulate_personas(args)
    reference = args.reference.resolve()
    manifest = load_reference(reference, ("config.json", "cohort.json", "history.json", "real_before_inputs.json", "real_before.json", "seeds.json"))
    config = read_json(reference / "config.json")
    args.output = new_output(args.output, (reference,))
    run = args.output
    for key in ("event_time", "simulation_start_time", "observation_end", "sections", "partition_method", "seed_post_ids"):
        setattr(args, key, config[key])
    if min(args.steps, args.feed_size, args.concurrency, args.max_sim_calls, args.state_update_interval) < 1:
        raise ValueError("Simulation steps, feed, concurrency, interval and budget must be positive")
    write_json(run / "reference_link.json", {"reference_id": manifest["reference_id"], "path": str(reference),
                                            "manifest_sha256": digest(reference / "reference.json")})
    write_json(run / "config.json", {k: str(v) if isinstance(v,Path) else v for k,v in vars(args).items()})
    stage_result(run, "simulation", "running")
    try:
        before = read_json(reference / "real_before.json")
        order = {r["person_id"]: r for r in before}
        before = [order[k] for k in manifest["user_keys"]]
        result = simulate(read_json(reference / "real_before_inputs.json"), before, read_json(reference / "seeds.json"), args)
        write_json(run / "simulation.json", asdict(result))
        write_jsonl(run / "generated_expressions.jsonl", result.generated_expressions)
        write_json(run / "final_states.json", result.final_user_states)
        errors = {key: state["simulation_errors"] for key,state in result.final_user_states.items() if state["simulation_errors"]}
        write_json(run / "simulation_errors.json", errors)
        stage_result(run, "simulation", "simulation_completed", failed_simulation_users=len(errors),
                     real_before_calls=0, real_after_calls=0, simulation_calls=result.llm_summary["llm_calls"])
    except Exception as error:
        stage_result(run, "simulation", "failed", error_type=type(error).__name__)
        raise


def assess_simulation(args):
    run = args.run_dir.resolve()
    if (run / "simulation_users.json").exists():
        from recspreadsim.persona_data import assess_personas
        return assess_personas(args)
    reference, manifest = reference_for_run(run)
    compatible_reference(reference)
    config = read_json(reference / "config.json")
    states = read_json(run / "final_states.json")
    with (run / "generated_expressions.jsonl").open(encoding="utf-8") as stream:
        expressions = [json.loads(line) for line in stream if line.strip()]
    if set(states) != set(manifest["user_keys"]) or any(r["user_key"] not in states for r in expressions):
        raise ValueError("Simulation identities do not match reference")
    if args.output.resolve() == run or not args.output.resolve().is_relative_to(run):
        raise ValueError("Assessment output must be a new subdirectory of the run")
    args.output = new_output(args.output, (reference,))
    args.metrics, args.sections = reference / "metrics.json", config["sections"]
    records = {key: [r for r in expressions if r["user_key"] == key] for key in manifest["user_keys"]}
    inputs = {key: simulated_assessment_input(key, records[key], states[key]) for key in records}
    skipped = {key: "Simulation failed; incomplete final state" for key in records if states[key].get("simulation_errors")}
    stage_result(run, "assessment", "running")
    try:
        rows = measure(records, args, "simulated_after", skipped, inputs=inputs, system_prompt=SIMULATED_PROMPT)
        write_json(args.output / "assessment_source.json", {
            "reference_sha256": digest(reference / "reference.json"), "run_id": run.name,
            "files": {name: digest(run / name) for name in ("final_states.json", "generated_expressions.jsonl")},
            "assessment_spec_sha256": digest(reference / "assessment_spec.json"),
            "result_sha256": digest(args.output / "simulated_after.json")})
        link_stage(run, "assessment", args.output)
        stage_result(run, "assessment", "assessment_completed", partial=has_measurement_errors(rows),
                     real_before_calls=0, real_after_calls=0)
    except Exception as error:
        stage_result(run, "assessment", "failed", error_type=type(error).__name__)
        raise


def compare_stage(args):
    run = args.run_dir.resolve()
    reference, manifest = reference_for_run(run)
    load_reference(reference, ("real_before.json", "real_after.json", "metrics.json", "config.json", "assessment_spec.json"))
    assessed = args.assessment_dir.resolve()
    source = read_json(assessed / "assessment_source.json")
    if source["run_id"] != run.name or source["reference_sha256"] != digest(reference / "reference.json"):
        raise ValueError("Assessment belongs to a different run/reference")
    if source["assessment_spec_sha256"] != digest(reference / "assessment_spec.json"):
        raise ValueError("Assessment specification does not match reference")
    if source["result_sha256"] != digest(assessed / "simulated_after.json"):
        raise ValueError("Assessment result changed")
    if any(digest(run / name) != value for name,value in source["files"].items()):
        raise ValueError("Simulation changed since assessment")
    if args.output.resolve() == run or not args.output.resolve().is_relative_to(run):
        raise ValueError("Comparison output must be a new subdirectory of the run")
    output = new_output(args.output, (reference,))
    stage_result(run, "comparison", "running")
    try:
        config = read_json(reference / "config.json")
        _, indicators, _ = load_metrics(reference / "metrics.json", config["sections"])
        stages = {stage: read_json(reference / (stage + ".json")) for stage in ("real_before", "real_after")}
        stages["simulated_after"] = read_json(assessed / "simulated_after.json")
        details, summary = compare_assessments(stages, indicators)
        write_jsonl(output / "comparison.jsonl", details)
        write_json(output / "summary.json", {"indicators": summary, "reference_id": manifest["reference_id"],
            "partition_method": config["partition_method"], "limitations": [LIMITATIONS[1] if item.startswith("All three assessments use authored record text only") else item for item in config.get("limitations", [])],
            "simulated_input": SIMULATED_INPUT_VERSION})
        with (output / "summary.csv").open("w",encoding="utf-8-sig",newline="") as stream:
            writer=csv.DictWriter(stream,fieldnames=list(summary[0]));writer.writeheader();writer.writerows(summary)
        write_json(output / "comparison_source.json", {"reference_sha256": source["reference_sha256"],
                   "assessment": str(assessed), "assessment_sha256": source["result_sha256"], "llm_calls": 0})
        link_stage(run, "assessment", assessed)
        link_stage(run, "comparison", output)
        stage_result(run, "comparison", "completed_with_errors" if any(has_measurement_errors(r) for r in stages.values()) else "completed",
                     llm_calls=0)
    except Exception as error:
        stage_result(run, "comparison", "failed", error_type=type(error).__name__)
        raise


def run_case(args):
    if not getattr(args, "reference", None):
        raise ValueError("An explicit reference is required. First use --stage prepare-reference --output references/<id>")
    compatible_reference(args.reference)
    simulate_stage(args)
    run = args.output
    args.run_dir, args.output = run, run / "assessment"
    assess_simulation(args)
    args.assessment_dir, args.output = args.output, run / "comparison"
    compare_stage(args)

def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", type=Path)
    parser.add_argument("--stage", choices=("prepare-personas", "prepare-reference", "simulate", "assess-simulation", "compare", "run"), default="run")
    parser.add_argument("--persona-dir", type=Path, default=Path("recspreadsim/dataset/personas/users"))
    parser.add_argument("--persona-selection", type=Path)
    parser.add_argument("--seed-file", type=Path, help="Persona synthetic seed list; defaults to examples/persona_event_news.json")
    parser.add_argument("--min-valid-indicators", type=int, choices=range(1, 13))
    parser.add_argument("--use-profile", action=argparse.BooleanOptionalAction, default=True)
    parser.add_argument("--force-publish", action=argparse.BooleanOptionalAction, default=False)
    parser.add_argument("--reference", type=Path)
    parser.add_argument("--import-run", type=Path)
    parser.add_argument("--run-dir", type=Path)
    parser.add_argument("--assessment-dir", type=Path)
    parser.add_argument("--simulation-model", default=LLMUserConfig().model)
    parser.add_argument("--data-dir", type=Path, default=Path("recspreadsim/dataset/export"))
    parser.add_argument("--metrics", type=Path, default=DEFAULT_METRICS)
    for name in ("event-time", "event-time-source", "observation-start", "observation-end", "simulation-start-time"):
        parser.add_argument("--" + name)
    parser.add_argument("--seed-post-ids", nargs="+")
    parser.add_argument("--seed-reasons", nargs="+")
    parser.add_argument("--sections", nargs="+")
    parser.add_argument("--user-keys", nargs="+")
    parser.add_argument("--limit", type=int)
    for name, default in (("steps", 3), ("feed-size", 2), ("seed", 7), ("concurrency", 4), ("assessment-concurrency", 4), ("max-sim-calls", 100), ("state-update-interval", 2)):
        parser.add_argument("--" + name, type=int, default=default)
    parser.add_argument("--min-online-probability", type=float, default=0.05)
    parser.add_argument("--run-label", default="small_smoke")
    parser.add_argument("--partition-method", choices=("time", "tags"), default="time",
                        help="tags: no listed tag in record body -> before; any listed tag -> after")

    parser.add_argument("--output", type=Path)
    initial, _ = parser.parse_known_args()
    if initial.config:
        defaults = json.loads(initial.config.read_text(encoding="utf-8-sig"))
        unknown = set(defaults) - {action.dest for action in parser._actions}
        if unknown:
            parser.error(f"Unknown config fields: {sorted(unknown)}")
        parser.set_defaults(**defaults)
    args = parser.parse_args()
    if args.output is None:
        parser.error("--output is required")
    for key in ("data_dir", "metrics", "output"):
        setattr(args, key, Path(getattr(args, key)))
    if args.stage in {"simulate", "run"} and args.reference is None and not (args.stage == "simulate" and args.persona_selection):
        parser.error("--reference required; first use --stage prepare-reference --output references/<id>")
    if args.stage in {"assess-simulation", "compare"} and args.run_dir is None:
        parser.error("--run-dir required")
    if args.stage == "compare" and args.assessment_dir is None:
        parser.error("--assessment-dir required")
    from recspreadsim.persona_data import prepare_personas
    {"prepare-personas": prepare_personas, "prepare-reference": prepare_reference, "simulate": simulate_stage,
     "assess-simulation": assess_simulation, "compare": compare_stage, "run": run_case}[args.stage](args)
    print(f"Case artifacts: {args.output}")


if __name__ == "__main__":
    main()
