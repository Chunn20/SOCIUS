"""Offline preflight validation and deterministic Mock Python engine runner.

Implements EASE-aligned modular interfaces (Environment, Agents, Simulation Engine,
Evaluation) on top of the real `socialsim` Python engine with zero external LLM API calls.
"""

from __future__ import annotations

import asyncio
import copy
import csv
import hashlib
import json
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any

from .announcement_experiment import run_experiment
from .announcements import validate_announcement_config, validate_assessment_steps
from .core import ScaleLoader, read_json, read_jsonl, require, write_json, write_jsonl

DEFAULT_MOCK_MODEL = "offline-mock-engine"


class MockLLMClient:
    """Deterministic offline stand-in for socialsim.llm.LLMClient (0 external calls)."""

    def __init__(self, config: dict[str, Any], output: Path | str):
        self.config = copy.deepcopy(config)
        self.config["simulation_model"] = DEFAULT_MOCK_MODEL
        self.config["assessment_model"] = DEFAULT_MOCK_MODEL
        self.config["synthesis_model"] = DEFAULT_MOCK_MODEL
        self.output = Path(output)
        self.calls: list[dict[str, Any]] = []

    def _seed_int(self, key: str) -> int:
        seed = int(self.config.get("seed", 42))
        h = hashlib.sha256(f"{seed}:{key}".encode("utf-8")).hexdigest()
        return int(h[:8], 16)

    async def ask(self, role: str, task: str, payload: dict[str, Any], validate=lambda x: x, label: str = ""):
        self.calls.append({"role": role, "label": label})
        n = self._seed_int(label + ":" + str(len(self.calls)))

        if label.startswith("decision:"):
            queue = payload.get("queue") or []
            uid = (payload.get("user") or {}).get("user_id", "")
            browsed = []
            actions = []
            for idx, m in enumerate(queue):
                mid = m["message_id"]
                if m.get("type") == "system" or m.get("require_read") is True or m.get("source") == "announcement":
                    browsed.append(mid)
                elif (n + idx) % 5 != 0:
                    browsed.append(mid)
            browsed_set = set(browsed)
            for m in queue:
                if m["message_id"] not in browsed_set:
                    continue
                if m.get("type") == "system":
                    continue
                pid = m.get("post_id")
                cid = m.get("comment_id")
                if m.get("source") == "announcement" and pid:
                    if n % 3 == 0:
                        actions.append({"action": "repost", "target_id": pid, "source_message_id": m["message_id"], "text": ""})
                    if n % 2 == 0:
                        actions.append({"action": "comment", "target_id": pid, "source_message_id": m["message_id"], "text": "Mock测试：已阅读通报并核对来源信息。"})
                    break
                elif cid and n % 4 == 0:
                    actions.append({"action": "reply", "target_id": cid, "source_message_id": m["message_id"], "text": "Mock测试：回复讨论，建议等待核查结果。"})
                    break
                elif pid:
                    if n % 3 == 0:
                        actions.append({"action": "like", "target_id": pid, "source_message_id": m["message_id"], "text": ""})
                    elif n % 3 == 1:
                        actions.append({"action": "comment", "target_id": pid, "source_message_id": m["message_id"], "text": "Mock测试：关注事件进展，核实官方出处。"})
                    elif n % 7 == 0:
                        actions.append({"action": "repost", "target_id": pid, "source_message_id": m["message_id"], "text": ""})
                    break
            return validate({"browsed": browsed, "actions": actions})

        if label.startswith("assess:"):
            items = payload.get("items") or []
            own = payload.get("own_actions") or []
            scores = {}
            reasons = {}
            for idx, it in enumerate(items):
                key = it.get("item_id") or it["name"]
                opts = sorted(int(k) for k in (it.get("score") or {"1": "", "2": "", "3": "", "4": "", "5": ""}).keys())
                if not own and (n + idx) % 4 == 0:
                    scores[key] = None
                    reasons[key] = "Mock：缺乏观察证据"
                else:
                    scores[key] = opts[(n + idx + len(own)) % len(opts)]
                    reasons[key] = "Mock：依据行为与记忆"
            return validate({"scores": scores, "reasons": reasons})

        if "post_ids" in task:
            cands = payload.get("candidates") or []
            ids = [c["post_id"] for c in reversed(cands)]
            return validate({"post_ids": ids})

        if "reflection" in task:
            return validate({
                "reflection": "Mock反思：持续关注信息核查与多方来源。",
                "memory": "Mock长期记忆：倾向先核实来源再参与互动。",
            })

        if '"memory"' in task:
            return validate({"memory": "Mock短期记忆：已浏览本步内容并记录互动。"})

        if label == "content_encoding" or "五个编码字段" in task:
            return validate({
                "text": (payload or {}).get("text", "Mock测试帖子"),
                "topic": "公共讨论",
                "emotion": "中性",
                "comparison_type": "无",
                "support_type": "信息支持",
                "author_type": "普通用户",
            })

        if '"profile"' in task:
            return validate({"profile": "Mock合成用户画像：关注公共议题与信息出处，理性参与社区讨论。"})

        return validate({})

    async def close(self):
        return None


def _compute_assessment_steps(n_steps: int, early_step: int, late_step: int) -> list[int]:
    steps = sorted({0, early_step - 1, early_step, late_step - 1, late_step, n_steps - 1, n_steps})
    return [s for s in steps if 0 <= s <= n_steps]


def preflight_experiment(project_root: Path, payload: dict[str, Any]) -> dict[str, Any]:
    """Validate custom experiment parameters and return exact effective config (zero LLM calls)."""
    project_root = Path(project_root).resolve()
    from scripts.run_jiangxi_timing import load_config

    preset = payload.get("preset", "full")
    if preset not in ("smoke", "full"):
        preset = "full"
    seed = payload.get("seed")
    config, settings = load_config(preset, int(seed) if seed is not None else None)

    accepted: dict[str, Any] = {}
    rejected: dict[str, str] = {}

    allowed_config_keys = {
        "n_users", "n_steps", "seed", "recommendation", "recommendation_count",
        "candidate_count", "follow_probability", "social_weight", "memory_interval",
        "n_influencers", "n_friend_pairs",
    }
    allowed_setting_keys = {"early_step", "late_step", "require_read"}
    allowed_meta_keys = {
        "preset", "title", "scale_id", "custom_scale", "custom_profiles",
        "custom_posts", "custom_notice", "case_id",
    }

    for k, v in payload.items():
        if v is None:
            continue
        if k in allowed_config_keys:
            config[k] = v
            accepted[k] = v
        elif k in allowed_setting_keys:
            settings[k] = v
            accepted[k] = v
        elif k in allowed_meta_keys:
            accepted[k] = f"({len(v)} items)" if isinstance(v, list) else v
        else:
            rejected[k] = "未知或不支持的参数，未被静默忽略"

    # Validate timing & step constraints
    n_steps = int(config["n_steps"])
    early_step = int(settings["early_step"])
    late_step = int(settings["late_step"])
    n_users = int(config["n_users"])

    errors: list[str] = []
    if not (2 <= n_users <= 50):
        errors.append("n_users 须在 2–50 之间")
    if not (4 <= n_steps <= 24):
        errors.append("n_steps 须在 4–24 之间")
    if not (2 <= early_step < late_step <= n_steps):
        errors.append(f"干预时点须满足 2 ≤ early_step({early_step}) < late_step({late_step}) ≤ n_steps({n_steps})")
    if config.get("recommendation") not in ("baseline", "llm"):
        errors.append("recommendation 须为 baseline 或 llm")
    if not (1 <= int(config.get("recommendation_count", 1)) <= 10):
        errors.append("recommendation_count 须在 1–10 之间")

    # Sync seed and assessment steps
    config["network_seed"] = int(config["seed"])
    assessment_steps = _compute_assessment_steps(n_steps, early_step, late_step)
    config["assessment_steps"] = assessment_steps

    # Handle scale override
    scale_id = payload.get("scale_id") or "jiangxi"
    if payload.get("custom_scale"):
        cs = payload["custom_scale"]
        if not isinstance(cs, dict) or not cs.get("items"):
            errors.append("custom_scale 须包含非空 items 列表")
    elif scale_id in ("job", "dibao"):
        config["scale_path"] = str(project_root / "metrics" / f"{scale_id}_likert_with_demographic.json")
        config["assessment_scale_path"] = config["scale_path"]
        config["supplemental_scale_path"] = None
    elif scale_id != "jiangxi":
        errors.append(f"未知量表 scale_id={scale_id}")

    # Handle custom profiles
    custom_profiles = payload.get("custom_profiles")
    if custom_profiles is not None:
        if not isinstance(custom_profiles, list) or len(custom_profiles) < 2:
            errors.append("custom_profiles 须为至少包含 2 人的数组")
        else:
            config["n_users"] = len(custom_profiles)
            n_users = len(custom_profiles)

    # Handle custom posts
    custom_posts = payload.get("custom_posts")
    if custom_posts is not None:
        if not isinstance(custom_posts, list) or len(custom_posts) < 1:
            errors.append("custom_posts 须为至少包含 1 条帖子的数组")

    # Estimate calls (3 groups with shared prefix)
    sim_steps_total = n_steps + (n_steps - early_step + 1) + (n_steps - late_step + 1)
    est_calls = sim_steps_total * n_users * 2 + len(assessment_steps) * n_users * 3

    return {
        "valid": len(errors) == 0 and len(rejected) == 0,
        "errors": errors,
        "rejected_fields": rejected,
        "accepted_overrides": accepted,
        "mode": "mock_python_engine",
        "effective_config": {
            "n_users": n_users,
            "n_steps": n_steps,
            "seed": int(config["seed"]),
            "recommendation": config["recommendation"],
            "recommendation_count": int(config["recommendation_count"]),
            "candidate_count": int(config.get("candidate_count", 30)),
            "follow_probability": float(config.get("follow_probability", 0.2)),
            "social_weight": float(config.get("social_weight", 1.0)),
            "memory_interval": int(config.get("memory_interval", 3)),
            "scale_id": scale_id,
            "assessment_steps": assessment_steps,
            "has_custom_profiles": bool(custom_profiles),
            "has_custom_posts": bool(custom_posts),
            "has_custom_notice": bool(payload.get("custom_notice")),
        },
        "effective_settings": {
            "early_step": early_step,
            "late_step": late_step,
            "require_read": bool(settings.get("require_read", False)),
        },
        "estimated_llm_calls": est_calls,
    }


def _read_csv_list(path: Path) -> list[dict[str, Any]]:
    if not path.exists():
        return []
    with path.open("r", encoding="utf-8-sig", newline="") as f:
        return [{k.lstrip("\ufeff"): v for k, v in row.items()} for row in csv.DictReader(f)]


def run_mock_experiment(project_root: Path, payload: dict[str, Any], out_base: Path) -> dict[str, Any]:
    """Execute the REAL Python socialsim engine offline with MockLLMClient and return frontend bundle."""
    project_root = Path(project_root).resolve()
    check = preflight_experiment(project_root, payload)
    if not check["valid"]:
        raise ValueError("参数预检未通过：" + "；".join(check["errors"] + [f"{k}:{v}" for k, v in check["rejected_fields"].items()]))

    from scripts.run_jiangxi_timing import load_config
    preset = payload.get("preset", "full")
    if preset not in ("smoke", "full"):
        preset = "full"
    config, settings = load_config(preset, int(check["effective_config"]["seed"]))

    # Apply all verified overrides to real Python config/settings
    eff = check["effective_config"]
    eff_s = check["effective_settings"]
    config["n_users"] = eff["n_users"]
    config["n_steps"] = eff["n_steps"]
    config["seed"] = eff["seed"]
    config["network_seed"] = eff["seed"]
    config["recommendation"] = eff["recommendation"]
    config["recommendation_count"] = eff["recommendation_count"]
    config["candidate_count"] = eff["candidate_count"]
    config["follow_probability"] = eff["follow_probability"]
    config["social_weight"] = eff["social_weight"]
    config["memory_interval"] = eff["memory_interval"]
    config["assessment_steps"] = eff["assessment_steps"]
    config["simulation_model"] = DEFAULT_MOCK_MODEL
    config["assessment_model"] = DEFAULT_MOCK_MODEL
    config["synthesis_model"] = DEFAULT_MOCK_MODEL

    settings["early_step"] = eff_s["early_step"]
    settings["late_step"] = eff_s["late_step"]
    settings["require_read"] = eff_s["require_read"]

    run_id = "mock_" + datetime.now().strftime("%Y%m%d_%H%M%S_") + uuid.uuid4().hex[:6]
    run_root = Path(out_base).resolve() / run_id
    prep_dir = run_root.parent / (".prep_" + run_id)
    prep_dir.mkdir(parents=True, exist_ok=True)

    # Scale resolution
    scale_id = eff["scale_id"]
    if payload.get("custom_scale"):
        scale_path = prep_dir / "custom_scale.json"
        write_json(scale_path, payload["custom_scale"])
        config["scale_path"] = str(scale_path)
        config["assessment_scale_path"] = str(scale_path)
        config["supplemental_scale_path"] = None
    elif scale_id in ("job", "dibao"):
        sp = str(project_root / "metrics" / f"{scale_id}_likert_with_demographic.json")
        config["scale_path"] = sp
        config["assessment_scale_path"] = sp
        config["supplemental_scale_path"] = None

    scale_obj = ScaleLoader.load(config["scale_path"])
    scale_items = [i["name"] for i in scale_obj.data["items"]]
    demo_fields = scale_obj.data.get("demographic") or {}

    # Prepare materials (never mutating original project data/)
    orig_bg = project_root / "data" / "jiangxi_timing" / "reviewed_background.jsonl"
    orig_ann = project_root / "data" / "jiangxi_timing" / "announcement_source.json"
    orig_users = project_root / "data" / "jiangxi_timing" / "real_users.jsonl"

    if payload.get("custom_posts"):
        bg_path = prep_dir / "custom_background.jsonl"
        rows = []
        for idx, item in enumerate(payload["custom_posts"]):
            txt = item["text"] if isinstance(item, dict) else str(item)
            rows.append({
                "kind": "post",
                "post_id": f"custom_post_{idx + 1:03d}",
                "author_id": f"external_custom_{idx + 1:03d}",
                "text": txt,
                "topic": "自定义实验讨论",
                "emotion": "中性",
                "comparison_type": "无",
                "support_type": "信息支持",
                "author_type": "外部内容",
            })
        write_jsonl(bg_path, rows)
    else:
        bg_path = orig_bg

    if payload.get("custom_notice"):
        ann_data = read_json(orig_ann) if orig_ann.exists() else {
            "official_source_name": "自定义通报发布方",
            "source_url": "mock://local",
            "published_at": "2026-12-16",
            "provenance_note": "自定义离线Mock测试通报",
        }
        ann_data["text"] = str(payload["custom_notice"])
        ann_path = prep_dir / "custom_announcement.json"
        write_json(ann_path, ann_data)
    else:
        ann_path = orig_ann

    if payload.get("custom_profiles"):
        users_path = prep_dir / "custom_users.jsonl"
        urows = []
        for idx, p in enumerate(payload["custom_profiles"]):
            demo = {}
            for dk, dv in demo_fields.items():
                if dk == "年龄":
                    demo[dk] = int(p.get("age", (p.get("demographic") or {}).get("年龄", 25)))
                elif isinstance(dv, list) and dv:
                    demo[dk] = (p.get("demographic") or {}).get(dk, dv[0])
                else:
                    demo[dk] = (p.get("demographic") or {}).get(dk)
            urows.append({
                "user_id": p.get("user_id") or f"custom_u{idx + 1:02d}",
                "name": p.get("name") or f"自定义成员 {idx + 1:02d}",
                "role": p.get("role") if p.get("role") in ("普通青年", "意见领袖") else "普通青年",
                "profile": p.get("profile") or f"自定义测试画像成员 {idx + 1:02d}，关注公共讨论与信息核实。",
                "demographic": demo,
                "initial_item_scores": {it: None for it in scale_items},
            })
        write_jsonl(users_path, urows)
        config["users_path"] = str(users_path)
        config["user_import_mode"] = "preserve_profile"
    elif scale_id != "jiangxi" or payload.get("custom_scale"):
        # Adapt users to match custom scale items cleanly with nullable initial scores
        users_path = prep_dir / "adapted_users.jsonl"
        base_users = read_jsonl(orig_users)[:eff["n_users"]]
        urows = []
        for idx, u in enumerate(base_users):
            demo = {}
            for dk, dv in demo_fields.items():
                if dk in (u.get("demographic") or {}):
                    demo[dk] = u["demographic"][dk]
                elif dk == "年龄":
                    demo[dk] = 24 + (idx % 12)
                elif isinstance(dv, list) and dv:
                    demo[dk] = dv[0]
                else:
                    demo[dk] = None
            urows.append({
                "user_id": f"mock_u{idx + 1:02d}",
                "role": u.get("role") if u.get("role") in ("普通青年", "意见领袖") else "普通青年",
                "profile": u.get("profile") or "离线Mock测试画像成员。",
                "demographic": demo,
                "initial_item_scores": {it: None for it in scale_items},
            })
        write_jsonl(users_path, urows)
        config["users_path"] = str(users_path)
        config["user_import_mode"] = "preserve_profile"
    else:
        # Use anonymized copy of prepared users so no raw weibo_user_ IDs appear in mock output
        users_path = prep_dir / "mock_users.jsonl"
        base_users = read_jsonl(orig_users)
        urows = []
        for idx, u in enumerate(base_users):
            urows.append({
                "user_id": f"mock_u{idx + 1:02d}",
                "role": u.get("role") or "普通青年",
                "profile": u.get("profile") or "离线Mock测试画像成员。",
                "demographic": u.get("demographic") or {},
                "initial_item_scores": {it: None for it in scale_items},
            })
        write_jsonl(users_path, urows)
        config["users_path"] = str(users_path)
        config["user_import_mode"] = "preserve_profile"

    config["content_path"] = str(bg_path)
    manifest = {
        "background_path": str(bg_path),
        "announcement_path": str(ann_path),
        "users_path": str(config["users_path"]),
        "mode": "offline_mock",
    }

    # Execute the REAL Python simulation engine!
    asyncio.run(
        run_experiment(
            config,
            settings,
            run_root,
            manifest,
            resume=False,
            client_factory=MockLLMClient,
            plots=False,
        )
    )

    # Convert real Python snapshots into frontend-ready bundle
    group_specs = [("none", "无通报组", None), ("early", "早通报组", eff_s["early_step"]), ("late", "晚通报组", eff_s["late_step"])]
    runs = []
    for g_id, g_label, rel in group_specs:
        gd = run_root / g_id
        snaps = sorted([d for d in (gd / "snapshots").iterdir() if d.is_dir()], key=lambda d: int(d.name))
        frames = []
        for sdir in snaps:
            step = int(sdir.name)
            st = read_json(sdir / "state.json")
            # Normalize display names on users
            for idx, (uid, u) in enumerate(st["users"].items()):
                u.setdefault("name", f"测试成员 {idx + 1:02d}")
                u["leader"] = u.get("role") == "意见领袖"
            f: dict[str, Any] = {"step": step, "state": st}
            for tbl in ("posts", "comments", "actions", "exposures", "inputs", "memories", "relations", "messages"):
                rows = read_jsonl(sdir / f"{tbl}.jsonl")
                for i, r in enumerate(rows):
                    r.setdefault("step", step)
                    r.setdefault("record_id", f"{step}:{tbl}:{i}")
                f[tbl] = rows
            main_a = read_jsonl(sdir / "assessments.jsonl")
            supp_a = read_jsonl(sdir / "supplemental_assessments.jsonl")
            combined_a = []
            for i, r in enumerate(main_a):
                r.setdefault("step", step)
                r["measure"] = "main"
                r.setdefault("record_id", f"{step}:assess_main:{i}")
                combined_a.append(r)
            for i, r in enumerate(supp_a):
                r.setdefault("step", step)
                r["measure"] = "supplemental"
                r.setdefault("record_id", f"{step}:assess_supp:{i}")
                combined_a.append(r)
            f["assessments"] = combined_a
            frames.append(f)

        g_cfg = read_json(gd / "config.json")
        runs.append({
            "id": f"{run_id}_{g_id}",
            "experimentId": run_id,
            "groupId": g_id,
            "label": g_label,
            "mode": "mock",
            "status": "completed",
            "release": rel,
            "model": DEFAULT_MOCK_MODEL,
            "config": {
                "n_users": g_cfg["n_users"],
                "n_steps": g_cfg["n_steps"],
                "seed": g_cfg["seed"],
                "recommendation": g_cfg["recommendation"],
                "recommendation_count": g_cfg["recommendation_count"],
                "announcement_schedule": g_cfg.get("announcement_schedule", []),
                "model": DEFAULT_MOCK_MODEL,
            },
            "frames": frames,
        })

    comp_dir = run_root / "comparison"
    table_names = [
        "individual_changes", "group_changes", "paired_effects", "paired_individual_effects",
        "elapsed_individual_changes", "elapsed_effects", "activity_by_step", "announcement_delivery",
    ]
    tables = {name: _read_csv_list(comp_dir / f"{name}.csv") for name in table_names}
    pairing_check = read_json(comp_dir / "pairing_check.json") if (comp_dir / "pairing_check.json").exists() else {}
    comp_summary = read_json(comp_dir / "summary.json") if (comp_dir / "summary.json").exists() else {}

    return {
        "schema_version": 2,
        "case_id": "custom_mock",
        "mode": "mock",
        "mode_label": "Python 引擎离线测试 (Mock)",
        "title": payload.get("title") or f"自定义离线测试 · {eff['n_users']}人 · T{eff_s['early_step']}/T{eff_s['late_step']}",
        "question": "基于真实 Python socialsim 模拟引擎与离线 Mock 客户端执行的参数化自定义实验（0 外部模型调用）。",
        "provenance": {
            "experiment_id": run_id,
            "model": DEFAULT_MOCK_MODEL,
            "seed": eff["seed"],
            "n_users": eff["n_users"],
            "n_steps": eff["n_steps"],
            "groups": ["none", "early", "late"],
            "assessment_steps": eff["assessment_steps"],
            "effective_config": eff,
            "effective_settings": eff_s,
            "boundary_note": "本结果由真实 Python socialsim 模拟引擎配合离线 Mock 客户端生成，仅用于参数生效验证与离线测试，不代表真实大模型输出。",
        },
        "comparison": {
            "pairing_check": pairing_check,
            "summary": comp_summary,
            "tables": tables,
        },
        "runs": runs,
    }
