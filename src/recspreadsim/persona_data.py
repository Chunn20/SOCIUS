"""Deterministic Persona adapter; category codes are never scale scores."""
from dataclasses import asdict
from pathlib import Path

from recspreadsim.models import UserProfile
from recspreadsim.weibo_event_case import (
    FixedCaseUsers, read_json, write_json, write_jsonl, digest, new_output,
    simulate, stage_result, measure,
    simulated_assessment_input, SIMULATED_PROMPT, assessment_spec, link_stage,
)

# Rule order, including all twelve indicators (the heading's eleven is a typo).
MEANINGS = {
    "C1": {1: "对通过借贷、分期或信用等超出当前支付能力的超前消费持正面态度", 2: "对通过借贷、分期或信用等超出当前支付能力的超前消费持负面态度"},
    "C2": {1: "认可价格更低且功能相近的低配平替产品", 2: "排斥低配平替产品，倾向原版、正品或高配置产品"},
    "C3": {1: "接受为产品附加价值支付溢价", 2: "反对为产品附加价值支付溢价"},
    "C4": {1: "对高价商品或服务持正面态度", 2: "对高价商品或服务持负面态度"},
    "C5": {1: "愿意为兴趣爱好付费", 2: "愿意为兴趣爱好付费，但会首先考虑预算", 3: "不会为兴趣爱好付费"},
    "C6": {1: "打折促销、划算或较高性价比会增加其消费意向", 2: "不会因打折促销、划算或较高性价比产生消费意向"},
    "I1": {1: "赞同成年后长期依赖父母或家庭经济支持", 2: "反对成年后长期依赖父母或家庭经济支持"},
    "I2": {1: "赞同提早经济独立", 2: "反对过早追求经济独立，认为某阶段继续依靠家庭支持更合理"},
    "I3": {1: "对不同群体间社会资源、收入或福利等分配情况满意", 2: "对不同群体间社会资源、收入或福利等分配情况不满意"},
    "T1": {1: "相信努力能够改善处境或获得回报", 2: "认为努力没有意义、难以改变结果或不会获得相应回报"},
    "T2": {1: "相信自己有能力完成任务、解决困难或改变处境", 2: "认为自己没有能力完成任务或改变处境"},
    "T3": {1: "将努力、勤劳或自食其力视为具有道德正当性的品质", 2: "反对把努力上升为道德义务，不因缺少持续奋斗而评价人的道德"},
}


def profile(indicators):
    valid = [{"indicator_id": key, "code": item["code"]}
             for key, meanings in MEANINGS.items()
             for item in [indicators.get(key, {})]
             if item.get("status") == "determined" and type(item.get("code")) is int
             and item["code"] in meanings]
    text = "该用户" + "；".join(MEANINGS[v["indicator_id"]][v["code"]] for v in valid) + "。" if valid else ""
    return valid, text


def select_personas(persona_dir, k, limit=None):
    if k not in range(1, 13):
        raise ValueError("Explicit --min-valid-indicators must be 1..12")
    if limit is not None and limit < 1:
        raise ValueError("limit must be positive")
    rows, seen = [], set()
    for source in sorted(Path(persona_dir).glob("*.json")):
        data = read_json(source)
        uid = data["user_id"]
        if not isinstance(uid, str) or not uid or uid in seen:
            raise ValueError(f"Missing/duplicate stable user_id: {source}")
        seen.add(uid)
        valid, text = profile(data["indicators"])
        rows.append({"user_id": uid, "valid_indicator_count": len(valid), "valid_indicators": valid,
                     "profile": text, "source_file": str(source.resolve()), "source_sha256": digest(source),
                     "excluded_reason": "below_min_valid_indicators" if len(valid) < k else None})
    if not rows:
        raise ValueError("No Persona JSON files")
    retained = [r for r in rows if not r["excluded_reason"]]
    selected = retained[:limit] if limit else retained
    report = {"total": len(rows), "retained": len(retained), "excluded": len(rows)-len(retained),
              "selected_after_limit": len(selected), "k": k,
              "retained_by_k": {str(n): sum(r["valid_indicator_count"] >= n for r in rows) for n in range(1,13)}, "users": rows}
    return selected, report


def prepare_personas(args):
    selected, report = select_personas(args.persona_dir, args.min_valid_indicators, args.limit)
    output = new_output(args.output, (args.persona_dir,))
    write_json(output / "selection.json", {"format": "persona-selection-v1", "k": args.min_valid_indicators, "users": selected})
    write_json(output / "filter_report.json", report)
    print({key: value for key, value in report.items() if key != "users"})


def persona_users(rows, use_profile):
    pool = FixedCaseUsers({}, [])
    pool.users = [UserProfile(id=r["user_id"], age=None, region="unknown", interests=set(), beliefs={},
                  trust=0.5, activity=0.5, receptivity=0.5, platform_habit=0.5, segment="age_unknown",
                  background={"persona_profile": r["profile"]} if use_profile else {}) for r in rows]
    return pool



DEFAULT_NEWS = Path(__file__).resolve().parents[2] / "examples" / "persona_event_news.json"


def persona_seeds(path, simulation_time):
    """Synthetic news is available at simulation start, not claimed real publication time."""
    rows = read_json(path)
    if not isinstance(rows, list) or not rows:
        raise ValueError("Seed file must contain a nonempty list")
    seen, seeds = set(), []
    for row in rows:
        key, text = row["id"], row["text"]
        if not isinstance(key, str) or not key or key in seen or not isinstance(text, str) or not text.strip():
            raise ValueError("Seeds require unique string IDs and nonempty text")
        seen.add(key)
        seeds.append({"id": key, "record_key": "synthetic:" + key, "text": text,
                      "user_key": "synthetic_news_source", "created_at": simulation_time,
                      "stimulus_source": "synthetic_news_not_verified_reporting", "embedded_quotes": []})
    return seeds


def simulate_personas(args):
    selection = read_json(args.persona_selection)
    rows = selection["users"]
    if selection.get("format") != "persona-selection-v1" or not rows:
        raise ValueError("Prepare a nonempty Persona selection first")
    if args.min_valid_indicators is not None and args.min_valid_indicators != selection["k"]:
        raise ValueError("k differs from saved selection; explicitly prepare a new selection")
    if args.limit is not None:
        raise ValueError("Apply --limit during prepare-personas, not per experimental group")
    if selection["k"] not in range(1,13):
        raise ValueError("Invalid selection threshold")
    for row in rows:
        source = read_json(row["source_file"])
        valid, text = profile(source["indicators"])
        if (digest(row["source_file"]) != row["source_sha256"] or source["user_id"] != row["user_id"]
            or valid != row["valid_indicators"] or text != row["profile"]
            or len(valid) != row["valid_indicator_count"] or len(valid) < selection["k"]):
            raise ValueError("Persona selection/source changed; explicitly prepare a new selection")
    ids = [r["user_id"] for r in rows]
    if len(set(ids)) != len(ids):
        raise ValueError("Duplicate selected identities")
    if min(args.steps, args.feed_size, args.concurrency, args.max_sim_calls, args.state_update_interval) < 1:
        raise ValueError("Simulation settings must be positive")
    seed_file = Path(args.seed_file) if getattr(args, "seed_file", None) else DEFAULT_NEWS
    seeds = persona_seeds(seed_file, args.simulation_start_time)
    args.output = new_output(args.output, (args.persona_selection.parent, args.persona_dir, seed_file))
    run = args.output
    config = {k: str(v) if isinstance(v, Path) else v for k,v in vars(args).items()}
    config.update(k=selection["k"], selection_sha256=digest(args.persona_selection),
                  seed_file=str(seed_file.resolve()), seed_sha256=digest(seed_file),
                  seed_source="synthetic_news", seed_post_ids=[s["id"] for s in seeds],
                  seed_reasons=["Generated simulation stimuli, not observed news"] * len(seeds))
    write_json(run / "config.json", config)
    write_json(run / "seeds.json", seeds)
    write_json(run / "persona_initialization.json", [{**r, "initial_profile": r["profile"] if args.use_profile else ""} for r in rows])
    stage_result(run, "simulation", "running")
    try:
        result = simulate({}, [], seeds, args, user_pool=persona_users(rows, args.use_profile))
        write_json(run / "simulation.json", asdict(result))
        write_jsonl(run / "generated_expressions.jsonl", result.generated_expressions)
        write_json(run / "final_states.json", result.final_user_states)
        errors = {uid: state["simulation_errors"] for uid,state in result.final_user_states.items() if state["simulation_errors"]}
        write_json(run / "simulation_errors.json", errors)
        counts = {key: result.llm_summary[key] for key in ("llm_calls", "interaction_exposures", "force_publish_satisfied", "interaction_failures")}
        counts["committed_exposures"] = len(result.exposure_log)
        counts["generated_expressions"] = len(result.generated_expressions)
        write_json(run / "simulation_users.json", {
            "format": "persona-simulation-v1", "run_id": run.name,
            "group": "profile" if args.use_profile else "no_profile", "use_profile": args.use_profile,
            "force_publish": args.force_publish, "k": selection["k"], "seed": args.seed,
            "model": args.simulation_model, "simulation_config": read_json(run / "simulation_config.json"),
            "counts": counts, "users": [{"user_id": r["user_id"], "valid_indicator_count": r["valid_indicator_count"],
                "initial_profile": r["profile"] if args.use_profile else "",
                "final_state": {"state_text": result.final_user_states[r["user_id"]]["state_text"],
                                "simulation_time": result.final_user_states[r["user_id"]]["simulation_time"]},
                "expressions": [e for e in result.generated_expressions if e["user_key"] == r["user_id"]],
                "status": "failed" if r["user_id"] in errors else "completed", "errors": errors.get(r["user_id"], [])} for r in rows]})
        stage_result(run, "simulation", "completed_with_errors" if errors else "simulation_completed", **counts)
    except Exception as error:
        stage_result(run, "simulation", "failed", error_type=type(error).__name__)
        raise


def assess_personas(args):
    run = args.run_dir.resolve()
    summary = read_json(run / "simulation_users.json")
    if summary.get("format") != "persona-simulation-v1":
        raise ValueError("Unknown simulation summary format")
    if not args.sections:
        raise ValueError("Explicit --sections required: old scale definitions are separate from Persona categories; no category-score comparison")
    if args.output.resolve() == run or not args.output.resolve().is_relative_to(run):
        raise ValueError("Assessment output must be a new subdirectory of the run")
    args.output = new_output(args.output)
    records = {r["user_id"]: r["expressions"] for r in summary["users"]}
    if len(records) != len(summary["users"]):
        raise ValueError("Duplicate summary identities")
    inputs = {r["user_id"]: simulated_assessment_input(r["user_id"], r["expressions"], r["final_state"]) for r in summary["users"]}
    skipped = {r["user_id"]: "Simulation failed; incomplete final state" for r in summary["users"] if r["status"] == "failed"}
    write_json(args.output / "assessment_spec.json", assessment_spec())
    write_json(args.output / "metrics.json", read_json(args.metrics))
    args.metrics = args.output / "metrics.json"
    stage_result(run, "assessment", "running")
    try:
        measure(records, args, "simulated_after", skipped, inputs=inputs, system_prompt=SIMULATED_PROMPT)
        write_json(args.output / "assessment_source.json", {"summary_sha256": digest(run / "simulation_users.json"),
            "run_id": run.name, "sections": args.sections, "note": "Independent scale assessment; no Persona category comparison or real-after data"})
        link_stage(run, "assessment", args.output)
        stage_result(run, "assessment", "assessment_completed")
    except Exception as error:
        stage_result(run, "assessment", "failed", error_type=type(error).__name__)
        raise
