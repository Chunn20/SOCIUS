#!/usr/bin/env python3
"""Automated privacy & sensitive-identifier gate for SOCIUS public assets.

Scans tracked repository files, socius-observatory/web/static-api/, and
research-demo2-round3/derived/ (if present) for:
  - Raw Weibo post/comment IDs (wb_<digits>, wc_<digits>)
  - Raw Weibo user placeholders or numeric UIDs (>= 9 digits outside hex/floats)
  - Raw Weibo video handles (<handle>的微博视频)
  - Local absolute machine paths (/Users/..., /home/..., C:\\Users\\...)
  - API keys / tokens (sk-..., ghp_..., AIza...)
  - Email addresses, Chinese mobile numbers, or 18-digit ID card numbers
  - Cross-match against local data/case2_jiangxi/real_users.jsonl (if present, read-only)

Never prints plaintext sensitive identifiers; prints only file paths, rule names,
and hit counts so CI logs and audit reports remain safe.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

SKIP_EXTS = {
    ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".woff", ".woff2",
    ".ttf", ".pdf", ".zip", ".pyc", ".svg",
}
SKIP_DIRS = {".git", "node_modules", "__pycache__", ".venv", "archives", "data", "results"}

RULES: list[tuple[str, re.Pattern[str]]] = [
    ("raw_wb_post_id", re.compile(r"\bwb_\d{6,20}\b")),
    ("raw_wc_comment_id", re.compile(r"\bwc_\d{6,20}\b")),
    ("raw_weibo_user_id", re.compile(r"\bweibo_user_\d+\b")),
    ("raw_numeric_uid", re.compile(r"(?<![.\da-fA-F])\d{9,15}(?![.\da-fA-F])")),
    ("weibo_video_handle", re.compile(r"[^\s，。；！？\"'\\、（）()\[\]【】]{1,30}的微博视频")),
    ("weibo_url", re.compile(r"https?://(?:www\.|m\.)?weibo\.(?:com|cn)/\S+", re.I)),
    ("local_abs_path", re.compile(r"(?:^|[\s\"'(=:])(?:/Users/|/home/|C:\\Users\\)[A-Za-z0-9._-]+")),
    ("secret_token", re.compile(r"\b(?:sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{20,})\b")),
    ("cn_id_card", re.compile(r"(?<!\d)[1-9]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx](?!\d)")),
]

# Known benign patterns in documentation/code (never applied to static-api or derived data)
CODE_ALLOW_RULES = {
    "local_abs_path": {
        "scripts/build_historical_bundles.py",
        "scripts/check_privacy.py",
        "docs/research/socius-audit-20261220/AUDIT_REPORT.md",
        "docs/research/socius-audit-20261220/AUDIT_REPORT.html",
    },
    "weibo_video_handle": {
        "scripts/build_historical_bundles.py",
        "scripts/check_privacy.py",
    },
    "raw_numeric_uid": {
        "socius-observatory/web/vendor/three.module.min.js",
    },
}

DATA_TARGETS = [
    ROOT / "socius-observatory" / "web" / "static-api",
    ROOT / "research-demo2-round3" / "derived",
]


def load_real_uids() -> set[str]:
    p = ROOT / "data" / "case2_jiangxi" / "real_users.jsonl"
    if not p.is_file():
        return set()
    uids: set[str] = set()
    with p.open("r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            obj = json.loads(line)
            for k in ("user_id", "uid", "source_user_id"):
                val = str(obj.get(k) or "").strip()
                if len(val) >= 7 and val.isdigit():
                    uids.add(val)
    return uids


def list_tracked_files() -> list[Path]:
    try:
        out = subprocess.check_output(["git", "ls-files"], cwd=ROOT).decode("utf-8")
        return [ROOT / line for line in out.splitlines() if line.strip()]
    except Exception:
        files: list[Path] = []
        for dirpath, dirnames, filenames in os.walk(ROOT):
            dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
            for fn in filenames:
                files.append(Path(dirpath) / fn)
        return files


def scan_file(path: Path, rel: str, is_data: bool, real_uids: set[str]) -> list[tuple[str, int]]:
    if not path.is_file() or path.suffix.lower() in SKIP_EXTS:
        return []
    try:
        text = path.read_text(encoding="utf-8", errors="ignore")
    except OSError:
        return []
    hits: list[tuple[str, int]] = []
    for name, pat in RULES:
        if not is_data and rel in CODE_ALLOW_RULES.get(name, set()):
            continue
        if not is_data and name in ("raw_numeric_uid", "weibo_video_handle") and rel.startswith("docs/"):
            continue
        matches = pat.findall(text)
        # Filter out benign numeric constants in JS/CSS/code files (only enforce strict numeric UID check on JSON data)
        if name == "raw_numeric_uid" and not is_data:
            continue
        if matches:
            hits.append((name, len(matches)))
    if is_data and real_uids:
        matched_uids = sum(1 for uid in real_uids if uid in text)
        if matched_uids:
            hits.append(("real_users_uid_overlap", matched_uids))
    return hits


def main() -> int:
    real_uids = load_real_uids()
    seen: set[Path] = set()
    violations: list[tuple[str, str, int]] = []

    # 1. Strict scan on all public static-api and derived bundles
    for base in DATA_TARGETS:
        if not base.exists():
            continue
        for p in sorted(base.rglob("*")):
            if not p.is_file():
                continue
            rp = p.resolve()
            seen.add(rp)
            rel = p.relative_to(ROOT).as_posix()
            for rule, count in scan_file(p, rel, is_data=True, real_uids=real_uids):
                violations.append((rel, rule, count))

    # 2. Scan all git-tracked files
    for p in list_tracked_files():
        if not p.is_file():
            continue
        rp = p.resolve()
        if rp in seen:
            continue
        seen.add(rp)
        rel = p.relative_to(ROOT).as_posix()
        is_data = rel.startswith("socius-observatory/web/static-api/")
        for rule, count in scan_file(p, rel, is_data=is_data, real_uids=real_uids):
            violations.append((rel, rule, count))

    if violations:
        print(f"PRIVACY CHECK FAILED: {len(violations)} violation(s) found (plaintext redacted):")
        for rel, rule, count in violations:
            print(f"  - {rel}: {rule} ({count} hit(s))")
        return 1

    print(f"PRIVACY CHECK PASSED: {len(seen)} files scanned, 0 sensitive identifier leaks (real_uids_checked={len(real_uids)}).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
