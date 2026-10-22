"""Canonical export records, explicit temporal partitions, and paired coding agreement."""
from __future__ import annotations

import hashlib
import json
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path
from statistics import mean

from recspreadsim.individual_data import _read_records

SHANGHAI = timezone(timedelta(hours=8), "Asia/Shanghai")
EVENT_TAGS = (
    '#官方回应赴港看演唱会被取消全家低保#',
    '#官方正核查女生追星全家取消低保#',
    '#官方通报赴港看演唱会全家被取消低保#',
    '#女儿追星全家低保没了#',
    '#去香港看演唱会被取消低保#',
    '#工作人员曾反复劝阻女孩赴港看演唱会#',
)
TAG_PARTITION_NOTE = ("Tag-defined groups: before means no listed tag in this record body, after means at least one listed tag. "
                      "These are not verified chronological stages; untagged event discussion can enter before, including comments on tagged posts. "
                      "Do not claim temporal isolation or event causality in tag mode.")

SOURCE_FILES = ("timeline.jsonl", "posts.csv", "comments.csv", "users.csv",
                "annotation_input.jsonl", "cross_group_users.csv", "coverage.json")
LIMITATIONS = [
    "Ages are unknown; this is not a verified youth cohort. Histories and comments are incomplete.",
    "Real assessments use authored text; simulated post-test uses generated expressions and final natural-language state, not real psychological facts.",
    "Agreement is with LLM coding, not error-free human psychological truth or causal evidence.",
    "Exposure and generic numerical state do not establish agreement or undisclosed sensitive attributes.",
]


def parse_time(value: str) -> datetime:
    result = datetime.fromisoformat(value)
    return result.replace(tzinfo=SHANGHAI) if result.tzinfo is None else result.astimezone(SHANGHAI)


def time_interval(record: dict) -> tuple[datetime, datetime] | None:
    if not record.get("created_at") or record.get("time_precision") not in {"second", "minute"}:
        return None  # A year inferred from a search window is not a verified publication year.
    start = parse_time(record["created_at"])
    if record["time_precision"] == "minute":
        start = start.replace(second=0, microsecond=0)
        return start, start + timedelta(minutes=1) - timedelta(microseconds=1)
    return start, start


def canonicalize(directory: Path) -> tuple[list[dict], list[str], dict]:
    """Timeline is canonical; CSV duplicates are audited, never counted again."""
    files = {name: _read_records(directory / name) for name in SOURCE_FILES if name != "coverage.json"}
    coverage = json.loads((directory / "coverage.json").read_text(encoding="utf-8-sig"))
    canonical = {}
    for row in files["timeline.jsonl"]:
        key = f"{row['kind']}:{row['id']}"
        if row["kind"] not in {"post", "comment"} or not row.get("user_key") or not row.get("id"):
            raise ValueError("Canonical records require kind, id and user_key")
        if key in canonical and row != canonical[key]:
            raise ValueError(f"Conflicting canonical record: {key}")
        canonical[key] = row
    duplicate_counts, differences = {}, Counter()
    for name in ("posts.csv", "comments.csv"):
        duplicate_counts[name] = 0
        for row in files[name]:
            key = f"{row['kind']}:{row['id']}"
            if key not in canonical:
                raise ValueError(f"CSV record absent from canonical timeline: {key}")
            if row["user_key"] != canonical[key]["user_key"]:
                raise ValueError(f"Conflicting author: {key}")
            duplicate_counts[name] += 1
            for field in ("text", "created_at"):
                differences[f"{name}:{field}"] += row.get(field) != canonical[key].get(field)
    records = []
    for key, row in canonical.items():
        # Inline repost chains are quoted material; keep original text in the audit artifact.
        authored, separator, quoted = row["text"].partition("//@")
        item = {field: row.get(field) for field in (
            "id", "kind", "user_key", "created_at", "created_at_raw", "time_precision",
            "text_truncated", "source_type", "url", "post_id", "root_comment_id",
            "reply_to_comment_id", "repost_of", "is_repost",
        )}
        item.update(record_key=key, text=authored, original_text=row["text"],
                    source="timeline.jsonl", embedded_quotes=[q for q in (row.get("repost_context"), separator + quoted if separator else "") if q])
        records.append(item)
    records.sort(key=lambda r: (r.get("created_at") or "", r["record_key"]))
    user_keys = sorted({r["user_key"] for r in records} | {r["user_key"] for r in files["users.csv"]})
    report = {
        "canonical_source": "timeline.jsonl", "canonical_records": len(records),
        "users": len(user_keys), "source_rows": {name: len(rows) for name, rows in files.items()},
        "duplicate_representations": duplicate_counts, "representation_differences": dict(differences),
        "time_precision_counts": dict(Counter(r["time_precision"] for r in records)),
        "truncated_records": sum(bool(r["text_truncated"]) for r in records),
        "publication_range": [min(r["created_at"] for r in records if r["created_at"]), max(r["created_at"] for r in records if r["created_at"])],
        "source_sha256": {name: hashlib.sha256((directory / name).read_bytes()).hexdigest() for name in SOURCE_FILES},
        "coverage_limitations": coverage.get("limitations", []),
        "supplement_policy": "Annotation and cross-group tables audited by row count; no all-window statistics, labels, or unverifiable annotation contexts enter personal inputs.",
    }
    return records, user_keys, report


def partition_records(records: list[dict], user_keys: list[str], event_time: str,
                      observation_start: str, observation_end: str, seed_ids: list[str],
                      *, method: str = "time") -> tuple[dict, dict]:
    if method not in {"time", "tags"}:
        raise ValueError("partition method must be time or tags")
    boundary, start, end = map(parse_time, (event_time, observation_start, observation_end))
    if not start <= boundary <= end:
        raise ValueError("Require observation_start <= event_time <= observation_end")
    people = {key: {"user_key": key, "before": [], "after": [], "unassigned": [], "outside_window": [], "seed_excluded": []} for key in user_keys}
    counts = Counter()
    for record in records:
        interval = time_interval(record)
        if method == "tags":
            matched = [tag for tag in EVENT_TAGS if tag in record.get("original_text", record["text"])]
            record = {**record, "matched_event_tags": matched, "partition_method": "tags"}
            if interval and (interval[1] < start or interval[0] > end):
                group = "outside_window"
            elif interval and (interval[0] < start or interval[1] > end):
                group = "unassigned"
            elif record["kind"] == "post" and record["id"] in seed_ids:
                group = "seed_excluded"
            else:
                group = "after" if matched else "before"
        elif interval is None:
            group = "unassigned"
        else:
            low, high = interval
            if high < start or low > end:
                group = "outside_window"
            elif low < start or high > end or low < boundary <= high:
                group = "unassigned"
            elif high < boundary:
                group = "before"
            else:
                group = "seed_excluded" if record["kind"] == "post" and record["id"] in seed_ids else "after"
        people[record["user_key"]][group].append(record)
        counts[group] += 1
    for person in people.values():
        person["counts"] = {key: len(person[key]) for key in ("before", "after", "unassigned", "outside_window", "seed_excluded")}
    report = {"record_counts": dict(counts), "paired_users": sum(bool(p["before"] and p["after"]) for p in people.values()),
                    "empty_before_users": sum(not p["before"] for p in people.values()), "empty_after_users": sum(not p["after"] for p in people.values())}
    if method == "tags":
        before = [r for p in people.values() for r in p["before"]]
        assigned = [r for p in people.values() for group in ("before", "after") for r in p[group]]
        tagged_posts = {r["id"] for r in records if r["kind"] == "post" and any(t in r.get("original_text", r["text"]) for t in EVENT_TAGS)}
        report.update(partition_method="tags", event_tags=list(EVENT_TAGS), partition_note=TAG_PARTITION_NOTE,
                      tag_match_scope="Exact #tag# in original record body; no inherited parent tags or separate quoted context.",
                      counts_by_kind={group: dict(Counter(r["kind"] for p in people.values() for r in p[group])) for group in ("before", "after", "seed_excluded")},
                      assigned_without_verified_time=sum(time_interval(r) is None for r in assigned),
                      before_at_or_after_event=sum(time_interval(r) is not None and time_interval(r)[0] >= boundary for r in before),
                      before_comments_on_tagged_posts=sum(r["kind"] == "comment" and r.get("post_id") in tagged_posts for r in before))
    return people, report


def select_seeds(records: list[dict], ids: list[str], reasons: list[str], simulation_start: str,
                 event_time: str) -> list[dict]:
    if len(ids) < 2 or len(set(ids)) != len(ids) or len(reasons) != len(ids) or not all(r.strip() for r in reasons):
        raise ValueError("Provide at least two distinct seed post IDs and one non-empty rationale per seed")
    by_id = {r["id"]: r for r in records if r["kind"] == "post"}
    start, boundary = parse_time(simulation_start), parse_time(event_time)
    if start < boundary:
        raise ValueError("simulation_start_time precedes event_time")
    seeds = []
    for seed_id, reason in zip(ids, reasons):
        record = by_id[seed_id]
        interval = time_interval(record)
        if interval is None or interval[1] > start or interval[0] < boundary:
            raise ValueError(f"Seed must have verified publication between event and simulation start: {seed_id}")
        seeds.append({**record, "selection_reason": reason})
    return seeds


def assessment_input(expressions: list[dict]) -> str:
    """Join original authored record bodies in their existing order, without metadata."""
    return "\n\n".join(row.get("original_text", row["text"]) for row in expressions)


def compare_assessments(stages: dict[str, list[dict]], indicators: list[dict]) -> tuple[list[dict], list[dict]]:
    index = {}
    expected = {(i["sheet"], i["cell"]) for i in indicators}
    for stage, records in stages.items():
        index[stage] = {}
        for row in records:
            key = row["person_id"]
            values = {(a["sheet"], a["cell"]): a for a in row["assessments"]}
            if key in index[stage] or len(values) != len(row["assessments"]) or set(values) != expected:
                raise ValueError("Duplicate identity or incompatible assessment indicators")
            index[stage][key] = values
    users = sorted(index["real_before"])
    if any(set(rows) != set(users) for rows in index.values()):
        raise ValueError("Three assessment stages must contain identical user identities")
    details, summaries = [], []
    for indicator in indicators:
        key, scale = (indicator["sheet"], indicator["cell"]), indicator["scale_type"]
        rows = []
        for user in users:
            values = {stage: index[stage][user][key] for stage in ("real_before", "real_after", "simulated_after")}
            before, real, simulated = (values[s] for s in ("real_before", "real_after", "simulated_after"))
            reasons = [f"{stage}:{a['status']}" for stage, a in values.items() if stage != "real_before" and (a["status"] != "assessed" or a["original_code"] is None)]
            if scale == "undefined":
                reasons.append("undefined_scale")
            if scale == "signed" and any(a["score"] is None for a in (real, simulated)):
                reasons.append("missing_numeric_score")
            comparable = not reasons
            baseline_reasons = list(reasons)
            if before["status"] != "assessed" or before["original_code"] is None or (scale == "signed" and before["score"] is None):
                baseline_reasons.append(f"real_before:{before['status']}")
            baseline_comparable = not baseline_reasons
            row = {"user_key": user, "sheet": key[0], "cell": key[1], "section": indicator["section"], "name": indicator["name"], "scale_type": scale,
                   **values, "comparable": comparable, "exclusion_reasons": reasons,
                   "baseline_comparable": baseline_comparable, "baseline_exclusion_reasons": baseline_reasons,
                   "absolute_error": None, "baseline_absolute_error": None, "code_match": None, "baseline_code_match": None,
                   "real_delta": None, "simulated_delta": None, "direction_match": None, "baseline_direction_match": None}
            if comparable and scale == "signed":
                row["absolute_error"] = abs(simulated["score"] - real["score"])
                if baseline_comparable:
                    real_delta, simulated_delta = real["score"] - before["score"], simulated["score"] - before["score"]
                    direction = lambda x: (x > 0) - (x < 0)
                    row.update(baseline_absolute_error=abs(real_delta), real_delta=real_delta,
                               simulated_delta=simulated_delta, direction_match=direction(real_delta) == direction(simulated_delta), baseline_direction_match=real_delta == 0)
            elif comparable and scale in {"categorical", "binary_presence"}:
                row["code_match"] = simulated["original_code"] == real["original_code"]
                if baseline_comparable:
                    row["baseline_code_match"] = before["original_code"] == real["original_code"]
            rows.append(row)
        valid = [r for r in rows if r["comparable"]]
        common = [r for r in valid if r["baseline_comparable"]]
        summary = {"sheet": key[0], "cell": key[1], "section": indicator["section"], "name": indicator["name"], "scale_type": scale,
                   "effective_pairs": len(valid), "missing_pairs": len(rows) - len(valid), "coverage": len(valid) / len(rows) if rows else 0,
                   "baseline_effective_pairs": len(common), "baseline_missing_pairs": len(rows) - len(common),
                   "baseline_coverage": len(common) / len(rows) if rows else 0,
                   "sample_rule": "Main agreement uses measured real/simulated post-tests. Baseline comparison and change use the common three-stage subset."}
        for field, output in (("absolute_error", "mae"), ("baseline_absolute_error", "baseline_mae"), ("code_match", "code_accuracy"), ("baseline_code_match", "baseline_code_accuracy"), ("direction_match", "direction_accuracy"), ("baseline_direction_match", "baseline_direction_accuracy")):
            numeric = [r[field] for r in valid if r[field] is not None]
            summary[output] = mean(numeric) if numeric else None
        summary["simulation_mae_on_baseline_pairs"] = mean(r["absolute_error"] for r in common) if common and scale == "signed" else None
        summary["simulation_code_accuracy_on_baseline_pairs"] = mean(r["code_match"] for r in common) if common and scale in {"categorical", "binary_presence"} else None
        summaries.append(summary)
        details.extend(rows)
    return details, summaries
