#!/usr/bin/env python3
"""Build anonymized, read-only historical replay bundles for QINGJING SocialSim.

Reads strictly read-only from:
  - archives/case2_jiangxi/timing_full_20261105_01/   (Jiangxi announcement timing 3-group experiment)
  - archives/case1_employment/cfps_2x2/full/s101/     (CFPS 2022 derived 2x2 youth employment experiment)
  - data/case1_employment/                            (CFPS 2022 derived population & intervention materials)

Writes derived, anonymized replay bundles to:
  - research-demo2-round3/derived/jiangxi_historical.json
  - research-demo2-round3/derived/jiangxi_manifest.json
  - research-demo2-round3/derived/employment_historical.json
  - research-demo2-round3/derived/employment_manifest.json

Original research files are NEVER modified.
"""

from __future__ import annotations

import csv
import hashlib
import json
import re
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "research-demo2-round3" / "derived"

URL_RE = re.compile(r"(?:https?://\S+|www\.[^\s\"',}]+)")
ABS_PATH_RE = re.compile(r"(?:/Users/|/home/|/opt/|C:\\Users\\)[^\s\"',}]+")
WEIBO_ID_RE = re.compile(r"weibo_user_\d+")
WB_POST_RE = re.compile(r"wb_\d{6,20}")
WC_COMMENT_RE = re.compile(r"wc_\d{6,20}")
RAW_UID_RE = re.compile(r"(?<![.\da-fA-F])\d{9,15}(?![.\da-fA-F])")
WEIBO_VIDEO_RE = re.compile(r"[^\s，。；！？\"'\\、（）()\[\]【】]{1,30}的微博视频")
EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
ANON_SALT = "socius-v0.1-anon-map"


def stable_anon_order(values: set[str], namespace: str) -> list[str]:
    """Deterministic, non-directly-reversible ordering via salted SHA-256."""
    return sorted(
        values,
        key=lambda v: hashlib.sha256(f"{ANON_SALT}:{namespace}:{v}".encode("utf-8")).hexdigest(),
    )


def read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8-sig"))


def read_jsonl(path: Path) -> list[dict[str, Any]]:
    if not path.exists():
        return []
    rows = []
    with path.open("r", encoding="utf-8-sig") as f:
        for line in f:
            line = line.strip()
            if line:
                rows.append(json.loads(line))
    return rows


def read_csv(path: Path) -> list[dict[str, Any]]:
    if not path.exists():
        return []
    with path.open("r", encoding="utf-8-sig", newline="") as f:
        return [dict(row) for row in csv.DictReader(f)]


def scrub_text(
    text: Any,
    id_map: dict[str, str] | None = None,
    handle_tokens: list[str] | None = None,
) -> str:
    if text is None:
        return ""
    s = str(text)
    s = URL_RE.sub("[链接已脱敏]", s)
    s = ABS_PATH_RE.sub("[路径已脱敏]", s)
    s = EMAIL_RE.sub("[邮箱已脱敏]", s)
    s = WEIBO_VIDEO_RE.sub("[视频来源已脱敏]", s)
    if handle_tokens:
        for token in handle_tokens:
            if token and token in s:
                s = s.replace(token, "[外部账号]")
    if id_map:
        s = WEIBO_ID_RE.sub(lambda m: id_map.get(m.group(0), "agent_ext"), s)
        s = WB_POST_RE.sub(lambda m: id_map.get(m.group(0), "jx_post_ext"), s)
        s = WC_COMMENT_RE.sub(lambda m: id_map.get(m.group(0), "jx_cmt_ext"), s)
        s = RAW_UID_RE.sub(lambda m: id_map.get(m.group(0), m.group(0)), s)
    return s


def map_id(raw: Any, id_map: dict[str, str]) -> Any:
    if not isinstance(raw, str):
        return raw
    if raw in id_map:
        return id_map[raw]
    out = raw
    if WEIBO_ID_RE.search(out):
        out = WEIBO_ID_RE.sub(lambda m: id_map.get(m.group(0), "agent_ext"), out)
    if WB_POST_RE.search(out):
        out = WB_POST_RE.sub(lambda m: id_map.get(m.group(0), "jx_post_ext"), out)
    if WC_COMMENT_RE.search(out):
        out = WC_COMMENT_RE.sub(lambda m: id_map.get(m.group(0), "jx_cmt_ext"), out)
    if RAW_UID_RE.search(out):
        out = RAW_UID_RE.sub(lambda m: id_map.get(m.group(0), m.group(0)), out)
    return out


def clean_user_jiangxi(
    u: dict[str, Any],
    id_map: dict[str, str],
    idx_map: dict[str, int],
    handle_tokens: list[str] | None = None,
) -> dict[str, Any]:
    raw_id = u["user_id"]
    anon_id = id_map[raw_id]
    idx = idx_map[raw_id]
    demo_raw = u.get("demographic") or {}
    # Keep only safe demographic fields (strip any raw location/handle/source fields)
    safe_demo = {}
    for k, v in demo_raw.items():
        if k in ("性别", "年龄", "受教育程度", "就业状态", "居住地类型", "婚姻状况", "年龄组", "城乡属性"):
            safe_demo[k] = v
    role = u.get("role") or "普通用户"
    return {
        "user_id": anon_id,
        "name": f"参与者 {idx + 1:02d}",
        "role": role,
        "leader": role == "意见领袖",
        "demographic": safe_demo,
        "profile": scrub_text(u.get("profile") or "", id_map, handle_tokens),
        "short_term_memory": scrub_text(u.get("short_term_memory") or "", id_map, handle_tokens),
        "long_term_memory": scrub_text(u.get("long_term_memory") or "", id_map, handle_tokens),
        "initial_item_scores": u.get("initial_item_scores") or {},
    }


def clean_post(
    p: dict[str, Any],
    id_map: dict[str, str],
    handle_tokens: list[str] | None = None,
) -> dict[str, Any]:
    raw_author = p.get("author_id", "")
    author = map_id(raw_author, id_map)
    out = {
        "post_id": map_id(p.get("post_id", ""), id_map),
        "author_id": author,
        "text": scrub_text(p.get("text", ""), id_map, handle_tokens),
        "created_step": p.get("created_step", 0),
        "likes": p.get("likes", 0),
        "comment_count": p.get("comment_count", 0),
        "reposts": p.get("reposts", 0),
        "liked_by": [map_id(x, id_map) for x in (p.get("liked_by") or [])],
        "reposted_by": [map_id(x, id_map) for x in (p.get("reposted_by") or [])],
    }
    for k in ("announcement_id", "source", "topic", "emotion", "support_type", "author_type", "comparison_type", "intervention_group"):
        if k in p and p[k] is not None:
            out[k] = p[k]
    return out


def clean_comment(
    c: dict[str, Any],
    id_map: dict[str, str],
    handle_tokens: list[str] | None = None,
) -> dict[str, Any]:
    return {
        "comment_id": map_id(c.get("comment_id", ""), id_map),
        "post_id": map_id(c.get("post_id", ""), id_map),
        "parent_id": map_id(c.get("parent_id"), id_map),
        "author_id": map_id(c.get("author_id", ""), id_map),
        "text": scrub_text(c.get("text", ""), id_map, handle_tokens),
        "created_step": c.get("created_step", 0),
    }


def clean_row(
    row: dict[str, Any],
    id_map: dict[str, str],
    table: str,
    step: int,
    idx: int,
    handle_tokens: list[str] | None = None,
) -> dict[str, Any]:
    r = {}
    id_fields = (
        "user_id", "target_id", "author_id", "sender_id", "receiver_id",
        "from_user", "to_user", "post_id", "comment_id", "parent_id",
        "created_id", "message_id", "source_message_id", "event_id",
    )
    for k, v in row.items():
        if k in id_fields:
            r[k] = map_id(v, id_map)
        elif k in ("text", "memory", "reason", "reflection"):
            r[k] = scrub_text(v, id_map, handle_tokens)
        elif k == "message" and isinstance(v, dict):
            msg = {}
            for mk, mv in v.items():
                if mk in ("post", "comments"):
                    continue  # trim redundant embedded full post/comments to keep bundle fast & clean
                elif mk in id_fields:
                    msg[mk] = map_id(mv, id_map)
                elif mk in ("text",):
                    msg[mk] = scrub_text(mv, id_map, handle_tokens)
                else:
                    msg[mk] = map_id(mv, id_map) if isinstance(mv, str) else mv
            r[k] = msg
        elif k in ("input", "observed", "actions") and table == "memories":
            continue  # trim verbose nested memory prompt context to keep JSON compact
        elif isinstance(v, str):
            r[k] = scrub_text(v, id_map, handle_tokens)
        else:
            r[k] = v
    r["step"] = r.get("step", step)
    if not r.get("record_id"):
        r["record_id"] = f"{step}:{table}:{idx}"
    else:
        r["record_id"] = map_id(r["record_id"], id_map)
    return r


def clean_csv_rows(
    rows: list[dict[str, Any]],
    id_map: dict[str, str],
    handle_tokens: list[str] | None = None,
) -> list[dict[str, Any]]:
    out = []
    for row in rows:
        clean = {}
        for k, v in row.items():
            ck = k.lstrip("\ufeff")
            if ck in ("user_id", "author_id", "sender_id", "post_id", "comment_id", "target_id"):
                clean[ck] = map_id(v, id_map)
            elif isinstance(v, str):
                clean[ck] = scrub_text(v, id_map, handle_tokens)
            else:
                clean[ck] = v
        out.append(clean)
    return out


def build_jiangxi() -> dict[str, Any]:
    base = ROOT / "archives" / "case2_jiangxi" / "timing_full_20261105_01"
    exp_meta = read_json(base / "experiment.json")
    completed = read_json(base / "completed.json")
    pairing_check = read_json(base / "comparison" / "pairing_check.json")
    comp_summary = read_json(base / "comparison" / "summary.json")
    calc_json = read_json(base / "comparison" / "behavior_analysis" / "calculations.json")

    # Build deterministic stable anonymization map from shared initialization & all archive entities
    init_state = read_json(base / "none" / "initialization" / "state.json")
    raw_user_ids = sorted(init_state["users"].keys())
    id_map: dict[str, str] = {}
    idx_map = {uid: i for i, uid in enumerate(raw_user_ids)}
    for i, uid in enumerate(raw_user_ids):
        anon = f"jx_{i + 1:02d}"
        id_map[uid] = anon
        # Also map the bare numeric suffix (e.g., if LLM memory dropped the "weibo_user_" prefix)
        m_num = re.search(r"(\d{7,15})$", uid)
        if m_num:
            id_map[m_num.group(1)] = anon

    ext_author_ids: set[str] = set()
    raw_post_ids: set[str] = set()
    raw_comment_ids: set[str] = set()
    video_handles: set[str] = set()

    for g_id in ("none", "early", "late"):
        snaps_dir = base / g_id / "snapshots"
        for snap_dir in sorted([d for d in snaps_dir.iterdir() if d.is_dir()], key=lambda d: int(d.name)):
            st = read_json(snap_dir / "state.json")
            for pid, p in (st.get("posts") or {}).items():
                if WB_POST_RE.fullmatch(pid):
                    raw_post_ids.add(pid)
                aid = str(p.get("author_id") or "")
                if aid and aid not in id_map and aid != "external_jiangxi_official_source" and RAW_UID_RE.fullmatch(aid):
                    ext_author_ids.add(aid)
                for m in re.findall(r"([^\s，。；！？\"'\\、（）()\[\]【】]{2,30})的微博视频", str(p.get("text") or "")):
                    video_handles.add(m)
            for cid, c in (st.get("comments") or {}).items():
                if WC_COMMENT_RE.fullmatch(cid):
                    raw_comment_ids.add(cid)
                aid = str(c.get("author_id") or "")
                if aid and aid not in id_map and RAW_UID_RE.fullmatch(aid):
                    ext_author_ids.add(aid)
            # Scan user memories/profiles for any other bare numeric UIDs referenced by LLM text
            for u in (st.get("users") or {}).values():
                for field in ("profile", "short_term_memory", "long_term_memory"):
                    for num in RAW_UID_RE.findall(str(u.get(field) or "")):
                        if num not in id_map:
                            ext_author_ids.add(num)
            for mrow in read_jsonl(snap_dir / "memories.jsonl"):
                for field in ("memory", "reflection"):
                    for num in RAW_UID_RE.findall(str(mrow.get(field) or "")):
                        if num not in id_map:
                            ext_author_ids.add(num)

    for i, aid in enumerate(stable_anon_order(ext_author_ids, "ext_author")):
        id_map[aid] = f"jx_ext_{i + 1:02d}"
    for i, pid in enumerate(stable_anon_order(raw_post_ids, "post_id")):
        id_map[pid] = f"jx_post_{i + 1:02d}"
    for i, cid in enumerate(stable_anon_order(raw_comment_ids, "comment_id")):
        id_map[cid] = f"jx_cmt_{i + 1:02d}"
    handle_tokens = sorted(video_handles, key=len, reverse=True)

    # Detect actual model from simulation assessments
    first_assess = read_jsonl(base / "none" / "simulation" / "assessments.jsonl")[0]
    actual_model = first_assess.get("model") or "deepseek-v4.1-flash"

    main_scale = read_json(base / "none" / "initialization" / "scale.json")
    supp_scale = read_json(base / "none" / "initialization" / "supplemental_scale.json")

    groups_meta = [
        ("none", "无通报组", None),
        ("early", "早通报组", 4),
        ("late", "晚通报组", 8),
    ]

    runs = []
    verification = {"groups": {}, "total_assessments": 0, "valid_assessments": 0}
    evid_by_group = {g: defaultdict(dict) for g, _, _ in groups_meta}

    for g_id, g_label, release_step in groups_meta:
        gd = base / g_id
        cfg = read_json(gd / "config.json")
        # Load deferred assessments from simulation/ so all 7 assessment steps are complete
        sim_main_a = read_jsonl(gd / "simulation" / "assessments.jsonl")
        sim_supp_a = read_jsonl(gd / "simulation" / "supplemental_assessments.jsonl")
        assess_by_step: dict[int, list[dict[str, Any]]] = defaultdict(list)
        for row in sim_main_a:
            row_copy = dict(row)
            row_copy["measure"] = "main"
            assess_by_step[int(row_copy["step"])].append(row_copy)
        for row in sim_supp_a:
            row_copy = dict(row)
            row_copy["measure"] = "supplemental"
            assess_by_step[int(row_copy["step"])].append(row_copy)
            if "EVID" in str(row_copy.get("item_name", "")) and row_copy.get("score") is not None:
                evid_by_group[g_id][int(row_copy["step"])][id_map[row_copy["user_id"]]] = float(row_copy["score"])

        verification["total_assessments"] += len(sim_main_a) + len(sim_supp_a)
        verification["valid_assessments"] += sum(1 for r in (sim_main_a + sim_supp_a) if r.get("score") is not None)

        snaps = sorted([d for d in (gd / "snapshots").iterdir() if d.is_dir()], key=lambda d: int(d.name))
        frames = []
        executed_total = 0
        executed_by_step = Counter()
        ann_repost_views = 0

        for snap_dir in snaps:
            step = int(snap_dir.name)
            st = read_json(snap_dir / "state.json")
            users_clean = {
                id_map[uid]: clean_user_jiangxi(u, id_map, idx_map, handle_tokens)
                for uid, u in st["users"].items()
            }
            posts_clean = {map_id(pid, id_map): clean_post(p, id_map, handle_tokens) for pid, p in st["posts"].items()}
            comments_clean = {map_id(cid, id_map): clean_comment(c, id_map, handle_tokens) for cid, c in st["comments"].items()}
            edges_clean = [[id_map[a], id_map[b]] for a, b in st.get("edges", []) if a in id_map and b in id_map]
            friends_clean = [[id_map[a], id_map[b]] for a, b in st.get("friends", []) if a in id_map and b in id_map]

            frame: dict[str, Any] = {
                "step": step,
                "state": {
                    "step": step,
                    "users": users_clean,
                    "posts": posts_clean,
                    "comments": comments_clean,
                    "edges": edges_clean,
                    "friends": friends_clean,
                },
            }
            for tbl in ("posts", "comments", "actions", "exposures", "inputs", "memories", "relations", "messages"):
                raw_rows = read_jsonl(snap_dir / f"{tbl}.jsonl")
                if tbl == "posts":
                    frame[tbl] = [clean_post(x, id_map, handle_tokens) | {"step": step, "record_id": f"{step}:posts:{i}"} for i, x in enumerate(raw_rows)]
                elif tbl == "comments":
                    frame[tbl] = [clean_comment(x, id_map, handle_tokens) | {"step": step, "record_id": f"{step}:comments:{i}"} for i, x in enumerate(raw_rows)]
                else:
                    frame[tbl] = [clean_row(x, id_map, tbl, step, i, handle_tokens) for i, x in enumerate(raw_rows)]

            # Use merged deferred assessments (main + supplemental) for this step
            frame["assessments"] = [
                clean_row(x, id_map, f"assess_{x.get('measure', 'main')}", step, i, handle_tokens)
                for i, x in enumerate(assess_by_step.get(step, []))
            ]

            for a in frame["actions"]:
                if a.get("status") == "executed":
                    executed_total += 1
                    executed_by_step[step] += 1
            for inp in frame["inputs"]:
                msg = inp.get("message") or {}
                if inp.get("browsed") is True and msg.get("post_id") == "jiangxi_official_20260907" and (msg.get("type") == "interaction" or msg.get("kind") == "repost" or msg.get("event_id")):
                    if msg.get("source") != "announcement" and msg.get("type") != "recommended_content":
                        ann_repost_views += 1

            frames.append(frame)

        verification["groups"][g_id] = {
            "executed_actions": executed_total,
            "T4_actions": executed_by_step.get(4, 0),
            "T8_actions": executed_by_step.get(8, 0),
            "edges": len(frames[-1]["state"]["edges"]),
            "friends": len(frames[-1]["state"]["friends"]),
            "repost_path_browsed": ann_repost_views,
        }

        safe_cfg = {
            "n_users": cfg.get("n_users", 50),
            "n_steps": cfg.get("n_steps", 12),
            "seed": cfg.get("seed", 42),
            "recommendation": cfg.get("recommendation", "baseline"),
            "recommendation_count": cfg.get("recommendation_count", 1),
            "candidate_count": cfg.get("candidate_count", 30),
            "follow_probability": cfg.get("follow_probability", 0.2),
            "social_weight": cfg.get("social_weight", 1.0),
            "memory_interval": cfg.get("memory_interval", 3),
            "model": actual_model,
            "announcement_schedule": [{"step": release_step, "announcement_id": "jiangxi_official_20260907"}] if release_step is not None else [],
        }

        runs.append({
            "id": f"timing_full_20261105_01_{g_id}",
            "experimentId": "timing_full_20261105_01",
            "groupId": g_id,
            "label": g_label,
            "mode": "historical",
            "status": "completed",
            "release": release_step,
            "model": actual_model,
            "config": safe_cfg,
            "frames": frames,
        })

    # Compute common 38 EVID agents
    common_evid = (
        set(evid_by_group["none"][3])
        & set(evid_by_group["none"][12])
        & set(evid_by_group["early"][12])
        & set(evid_by_group["late"][12])
    )
    verification["common_evid_n"] = len(common_evid)
    verification["evid_t3_mean"] = round(sum(evid_by_group["none"][3][u] for u in common_evid) / len(common_evid), 3) if common_evid else None
    verification["evid_t12_means"] = {
        g: round(sum(evid_by_group[g][12][u] for u in common_evid) / len(common_evid), 3)
        for g, _, _ in groups_meta
    } if common_evid else {}

    # Load all 8 comparison tables (anonymized)
    comp_dir = base / "comparison"
    table_names = [
        "individual_changes",
        "group_changes",
        "paired_effects",
        "paired_individual_effects",
        "elapsed_individual_changes",
        "elapsed_effects",
        "activity_by_step",
        "announcement_delivery",
    ]
    tables = {name: clean_csv_rows(read_csv(comp_dir / f"{name}.csv"), id_map, handle_tokens) for name in table_names}

    # Scrub pairing_check & summary of any local paths
    clean_pairing = json.loads(scrub_text(json.dumps(pairing_check, ensure_ascii=False), id_map, handle_tokens))
    clean_summary = json.loads(scrub_text(json.dumps(comp_summary, ensure_ascii=False), id_map, handle_tokens))

    bundle = {
        "schema_version": 2,
        "case_id": "jiangxi",
        "mode": "historical",
        "mode_label": "历史模型实验回放",
        "title": "江西低保女孩赴港观演事件 · 官方通报时机实验",
        "question": "在多智能体社区讨论中，官方通报在 T4（早通报）或 T8（晚通报）发布，如何影响信息接触、来源引用（EVID）、转发传播与群体互动？",
        "provenance": {
            "experiment_id": exp_meta.get("experiment_id", "timing_full_20261105_01"),
            "model": actual_model,
            "seed": 42,
            "n_users": 50,
            "n_steps": 12,
            "groups": ["none", "early", "late"],
            "assessment_steps": [0, 3, 4, 7, 8, 11, 12],
            "materials_sha256": completed.get("materials_sha256"),
            "anonymized": True,
            "boundary_note": "本回放来自已完成的历史大模型多智能体模拟实验（deepseek-v4.1-flash，seed=42），已对原始用户ID与来源元数据脱敏；模拟结果反映模型在实验条件下的演化，不代表现实中的真实人类行为。",
        },
        "scales": {
            "main": [it["name"] for it in main_scale.get("items", [])],
            "supplemental": [it["name"] for it in supp_scale.get("items", [])],
        },
        "verification": verification,
        "comparison": {
            "pairing_check": clean_pairing,
            "summary": clean_summary,
            "calculations": calc_json,
            "tables": tables,
        },
        "runs": runs,
    }

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / "jiangxi_historical.json"
    # Final recursive scrub over serialized JSON to guarantee zero raw UIDs, wb_/wc_ IDs, video handles, URLs, or local paths leak
    raw_json = json.dumps(bundle, ensure_ascii=False)
    raw_json = WEIBO_ID_RE.sub(lambda m: id_map.get(m.group(0), "agent_ext"), raw_json)
    raw_json = WB_POST_RE.sub(lambda m: id_map.get(m.group(0), "jx_post_ext"), raw_json)
    raw_json = WC_COMMENT_RE.sub(lambda m: id_map.get(m.group(0), "jx_cmt_ext"), raw_json)
    raw_json = RAW_UID_RE.sub(lambda m: id_map.get(m.group(0), "jx_ext_anon"), raw_json)
    raw_json = WEIBO_VIDEO_RE.sub("[视频来源已脱敏]", raw_json)
    for token in handle_tokens:
        if token and token in raw_json:
            raw_json = raw_json.replace(token, "[外部账号]")
    raw_json = ABS_PATH_RE.sub("[路径已脱敏]", raw_json)
    out_path.write_text(raw_json, encoding="utf-8")

    manifest = {
        "case_id": "jiangxi",
        "source_dir": "archives/case2_jiangxi/timing_full_20261105_01",
        "completeness_grade": "A",
        "output_file": "research-demo2-round3/derived/jiangxi_historical.json",
        "output_bytes": out_path.stat().st_size,
        "provenance": bundle["provenance"],
        "verification": verification,
        "anonymization": {
            "users_mapped": len(raw_user_ids),
            "external_authors_mapped": len(ext_author_ids),
            "posts_mapped": len(raw_post_ids),
            "comments_mapped": len(raw_comment_ids),
            "video_handles_scrubbed": len(handle_tokens),
            "id_pattern": "jx_01..jx_50 / jx_ext_01.. / jx_post_01.. / jx_cmt_01..",
            "mapping_method": "salted_sha256_order_index",
            "stripped_fields": ["source_user_id", "source_metadata", "evidence", "reviewed_post_ids", "excluded_edited_post_ids", "raw_author_id", "raw_external_uids", "raw_post_comment_ids", "weibo_video_handles", "llm_calls.jsonl", "absolute_paths", "urls"],
        },
    }
    (OUT_DIR / "jiangxi_manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    return manifest


def build_employment() -> dict[str, Any]:
    base = ROOT / "archives" / "case1_employment" / "cfps_2x2" / "full" / "s101"
    analysis_summary = read_json(base / "analysis_report" / "analysis_summary.json")
    validation = read_json(base / "analysis_report" / "validation.json")

    # Identify exact 12 target user IDs from analysis_report/data/user_metrics.csv (cohort == '困境用户')
    user_metrics_rows = read_csv(base / "analysis_report" / "data" / "user_metrics.csv")
    target_ids = {
        row["user_id"]
        for row in user_metrics_rows
        if row.get("user_id") and str(row.get("cohort", "")).strip() in ("困境用户", "target")
    }

    group_specs = [
        ("A_J01_INFO", "A 技能不足·信息支持", "J01", "INFO"),
        ("B_J01_EMO", "B 技能不足·情感支持", "J01", "EMO"),
        ("C_J02_INFO", "C 岗位竞争·信息支持", "J02", "INFO"),
        ("D_J02_EMO", "D 岗位竞争·情感支持", "J02", "EMO"),
    ]

    actual_model = "deepseek/deepseek-v4.1-flash"
    runs = []

    for g_id, g_label, dilemma, support in group_specs:
        gd = base / g_id / g_id
        cfg = read_json(gd / "config.json")
        sim_a = read_jsonl(gd / "simulation" / "assessments.jsonl")
        assess_by_step: dict[int, list[dict[str, Any]]] = defaultdict(list)
        for row in sim_a:
            assess_by_step[int(row["step"])].append(row)

        snaps = sorted([d for d in (gd / "snapshots").iterdir() if d.is_dir()], key=lambda d: int(d.name))
        init_st = read_json(gd / "snapshots" / "000000" / "state.json")
        sorted_uids = sorted(init_st["users"].keys())
        idx_map = {uid: i for i, uid in enumerate(sorted_uids)}

        frames = []
        for snap_dir in snaps:
            step = int(snap_dir.name)
            st = read_json(snap_dir / "state.json")
            users_clean = {}
            for uid, u in st["users"].items():
                is_target = uid in target_ids or bool((u.get("scenario_state") or {}).get("is_target"))
                role = u.get("role") or "普通青年"
                idx = idx_map.get(uid, 0)
                users_clean[uid] = {
                    "user_id": uid,
                    "name": f"{'求职青年' if is_target else '背景青年'} {idx + 1:02d}",
                    "role": f"{role}·求职困境" if is_target else role,
                    "leader": role == "意见领袖",
                    "is_target": is_target,
                    "dilemma": dilemma if is_target else "background",
                    "demographic": u.get("demographic") or {},
                    "profile": scrub_text(u.get("profile") or ""),
                    "short_term_memory": scrub_text(u.get("short_term_memory") or ""),
                    "long_term_memory": scrub_text(u.get("long_term_memory") or ""),
                    "initial_item_scores": u.get("initial_item_scores") or {},
                }
            posts_clean = {pid: clean_post(p, {}) for pid, p in st["posts"].items()}
            comments_clean = {cid: clean_comment(c, {}) for cid, c in st["comments"].items()}
            edges_clean = st.get("edges", [])
            friends_clean = st.get("friends", [])

            frame: dict[str, Any] = {
                "step": step,
                "state": {
                    "step": step,
                    "users": users_clean,
                    "posts": posts_clean,
                    "comments": comments_clean,
                    "edges": edges_clean,
                    "friends": friends_clean,
                },
            }
            for tbl in ("posts", "comments", "actions", "exposures", "inputs", "memories", "relations", "messages"):
                raw_rows = read_jsonl(snap_dir / f"{tbl}.jsonl")
                if tbl == "posts":
                    frame[tbl] = [clean_post(x, {}) | {"step": step, "record_id": f"{step}:posts:{i}"} for i, x in enumerate(raw_rows)]
                elif tbl == "comments":
                    frame[tbl] = [clean_comment(x, {}) | {"step": step, "record_id": f"{step}:comments:{i}"} for i, x in enumerate(raw_rows)]
                else:
                    frame[tbl] = [clean_row(x, {}, tbl, step, i) for i, x in enumerate(raw_rows)]

            frame["assessments"] = [
                clean_row(x, {}, "assess_main", step, i)
                for i, x in enumerate(assess_by_step.get(step, []))
            ]
            frames.append(frame)

        runs.append({
            "id": f"cfps_2x2_s101_{g_id}",
            "experimentId": "cfps_2x2_full_s101",
            "groupId": g_id,
            "label": g_label,
            "dilemma": dilemma,
            "support": support,
            "mode": "historical",
            "status": "completed",
            "release": None,
            "model": actual_model,
            "config": {
                "n_users": cfg.get("n_users", 50),
                "n_steps": cfg.get("n_steps", 12),
                "seed": cfg.get("seed", 101),
                "recommendation": cfg.get("recommendation", "baseline"),
                "recommendation_count": cfg.get("recommendation_count", 3),
                "model": actual_model,
                "dilemma": dilemma,
                "support": support,
            },
            "frames": frames,
        })

    clean_summary = json.loads(scrub_text(json.dumps(analysis_summary, ensure_ascii=False)))

    bundle = {
        "schema_version": 2,
        "case_id": "employment",
        "mode": "historical",
        "mode_label": "历史模型实验回放",
        "title": "青年求职困境与社会支持 · 2×2 因子模拟实验",
        "question": "面对不同求职困境（J01 技能不足 vs J02 岗位竞争），信息支持（INFO）与情感支持（EMO）如何影响求职困境青年（12人）与背景青年（38人）的互动及焦虑/效能感变化？",
        "provenance": {
            "experiment_id": "cfps_2x2_full_s101",
            "model": actual_model,
            "seed": 101,
            "n_users": 50,
            "n_targets": 12,
            "n_background": 38,
            "n_steps": 12,
            "groups": [g[0] for g in group_specs],
            "assessment_steps": [0, 3, 6, 9, 12],
            "anonymized": True,
            "boundary_note": "本案例人群基于 CFPS 2022 聚合统计衍生合成（不对应任何真实 CFPS 调查个体），回放记录来自历史大模型模拟实验（deepseek/deepseek-v4.1-flash，seed=101）。",
        },
        "validation": validation,
        "analysis_summary": clean_summary,
        "runs": runs,
    }

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / "employment_historical.json"
    out_path.write_text(json.dumps(bundle, ensure_ascii=False), encoding="utf-8")

    manifest = {
        "case_id": "employment",
        "source_dir": "archives/case1_employment/cfps_2x2/full/s101",
        "completeness_grade": "A",
        "output_file": "research-demo2-round3/derived/employment_historical.json",
        "output_bytes": out_path.stat().st_size,
        "provenance": bundle["provenance"],
        "validation": validation,
    }
    (OUT_DIR / "employment_manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    return manifest


def main() -> None:
    print("Building Jiangxi historical replay bundle...")
    m2 = build_jiangxi()
    print(f"  -> {m2['output_file']} ({m2['output_bytes'] / (1024*1024):.2f} MiB)")
    print("  -> verification:", json.dumps(m2["verification"], ensure_ascii=False))

    print("Building Employment (CFPS 2x2) historical replay bundle...")
    m1 = build_employment()
    print(f"  -> {m1['output_file']} ({m1['output_bytes'] / (1024*1024):.2f} MiB)")
    print("  -> validation:", json.dumps(m1["validation"], ensure_ascii=False))


if __name__ == "__main__":
    main()
