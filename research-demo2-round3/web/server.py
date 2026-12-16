#!/usr/bin/env python3
"""Loopback-only static preview and immutable, local case-version library.

No third-party packages. Run: python3 server.py --port 4325
All stored JSON is untrusted and is validated before entering the library.
"""

from __future__ import annotations

import argparse
import copy
from datetime import datetime, timezone
import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
import os
from pathlib import Path
import re
import stat
import threading
from urllib.parse import unquote, urlsplit
import uuid


MAX_BODY = 20 * 1024 * 1024
ID_PATTERN = re.compile(r"[A-Za-z0-9][A-Za-z0-9_-]{0,79}\Z")
NOFOLLOW = getattr(os, "O_NOFOLLOW", 0)
DIRECTORY = getattr(os, "O_DIRECTORY", 0)
VERSION_FIELDS = {
    "format", "schemaVersion", "caseId", "versionId", "versionNumber", "title",
    "description", "createdAt", "baseVersionId", "snapshot", "checksum",
}
SNAPSHOT_FIELDS = {
    "schemaVersion", "task", "evidence", "story", "ui", "prompt", "artifacts",
}
STORY_FIELDS = {
    "version", "snapshot", "selected", "person", "day", "guide", "modes",
    "previous", "savedAt", "metric", "question",
}


class APIError(Exception):
    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message


def fail(message: str, code: str = "invalid_data", status: int = 400):
    raise APIError(status, code, message)


def canonical_bytes(value) -> bytes:
    try:
        return json.dumps(value, ensure_ascii=False, sort_keys=True,
                          separators=(",", ":"), allow_nan=False).encode("utf-8")
    except (ValueError, TypeError, RecursionError, UnicodeError):
        fail("JSON含无效值、过深结构或无效文字编码。")


def parse_json(raw: bytes):
    def unique_pairs(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                fail("JSON对象含重复字段。")
            result[key] = value
        return result

    def bad_constant(_):
        fail("JSON不允许NaN或Infinity。")

    try:
        value = json.loads(raw.decode("utf-8"), object_pairs_hook=unique_pairs,
                           parse_constant=bad_constant)
    except (ValueError, RecursionError, UnicodeError):
        fail("请求不是有效的UTF-8 JSON。")
    # Protect every later deepcopy/hash/serialization from adversarial nesting.
    pending = [(value, 0)]
    while pending:
        item, depth = pending.pop()
        if depth > 64:
            fail("JSON嵌套超过64层。")
        if isinstance(item, dict):
            pending.extend((child, depth + 1) for child in item.values())
        elif isinstance(item, list):
            pending.extend((child, depth + 1) for child in item)
    canonical_bytes(value)
    return value


def identifier(value, label="标识"):
    if not isinstance(value, str) or not ID_PATTERN.fullmatch(value):
        fail(f"{label}须为1至80位英文数字、下划线或连字符，并以英文数字开头。")
    return value


def text_field(value, label, limit, nonempty=False):
    if not isinstance(value, str) or len(value) > limit or (nonempty and not value.strip()):
        fail(f"{label}须为有效文本，长度不超过{limit}字。")
    return value


def is_integer(value):
    return isinstance(value, int) and not isinstance(value, bool)


def validate_snapshot(snapshot):
    if not isinstance(snapshot, dict) or set(snapshot) != SNAPSHOT_FIELDS:
        fail("快照结构不完整或包含未知顶层字段。")
    if not is_integer(snapshot["schemaVersion"]) or snapshot["schemaVersion"] != 1:
        fail("不支持此快照版本。")
    if snapshot["task"] is not None and not isinstance(snapshot["task"], dict):
        fail("task须为对象或null。")
    for key in ("evidence", "ui", "artifacts"):
        if not isinstance(snapshot[key], dict):
            fail(f"{key}须为对象。")
    text_field(snapshot["prompt"], "研究描述", MAX_BODY)
    story = snapshot["story"]
    if story is not None:
        if not isinstance(story, dict) or set(story) != STORY_FIELDS:
            fail("story结构不完整或包含未知字段。")
        text_field(story["version"], "故事版本", 200, True)
        if not isinstance(story["snapshot"], dict):
            fail("故事运行快照须为对象。")
        for key in ("selected", "person", "savedAt", "metric"):
            text_field(story[key], key, 1000)
        for key in ("day", "question"):
            if not is_integer(story[key]) or not 0 <= story[key] <= 1_000_000:
                fail(f"{key}须为有效的非负整数。")
        if not isinstance(story["guide"], bool) or not isinstance(story["modes"], dict):
            fail("故事的guide或modes类型无效。")
        if not isinstance(story["previous"], list):
            fail("故事历史摘要须为数组。")
    if len(canonical_bytes(snapshot)) > MAX_BODY:
        fail("快照超过20 MiB。", "too_large", 413)
    return snapshot


def checksum(version):
    content = {key: value for key, value in version.items() if key != "checksum"}
    return hashlib.sha256(canonical_bytes(content)).hexdigest()


def validate_version(version):
    if not isinstance(version, dict) or set(version) != VERSION_FIELDS:
        fail("案例版本字段不完整或包含未知字段。")
    if version["format"] != "youthmind-case-version" or type(version["schemaVersion"]) is not int or version["schemaVersion"] != 1:
        fail("不支持此案例版本格式。")
    identifier(version["caseId"], "案例标识")
    identifier(version["versionId"], "版本标识")
    if not is_integer(version["versionNumber"]) or not 1 <= version["versionNumber"] <= 1_000_000_000:
        fail("版本号须为正整数。")
    text_field(version["title"], "标题", 200, True)
    text_field(version["description"], "说明", 200_000)
    date = text_field(version["createdAt"], "保存时间", 100, True)
    try:
        parsed = datetime.fromisoformat(date.replace("Z", "+00:00"))
        if parsed.tzinfo is None:
            raise ValueError()
    except ValueError:
        fail("保存时间须为带时区的ISO时间。")
    if version["baseVersionId"] is not None:
        identifier(version["baseVersionId"], "父版本标识")
        if version["baseVersionId"] == version["versionId"]:
            fail("版本不能以自身为父版本。")
    validate_snapshot(version["snapshot"])
    if not isinstance(version["checksum"], str) or not re.fullmatch(r"[0-9a-f]{64}", version["checksum"]):
        fail("案例校验和格式无效。")
    if version["checksum"] != checksum(version):
        fail("案例校验和不匹配，文件可能已被修改。", "checksum_mismatch")
    return version


def status_of(version):
    task = version["snapshot"].get("task")
    if isinstance(task, dict) and task.get("modelId") == "event-persona-replay" and isinstance(version["snapshot"]["evidence"].get("personaStudy"), dict):
        return "recorded_partial" if any(run.get("status") != "complete" for run in version["snapshot"]["evidence"]["personaStudy"].get("runs", [])) else "recorded"
    if isinstance(task, dict) and task.get("modelId") == "event-observation" and isinstance(version["snapshot"]["evidence"].get("eventStudy"), dict):
        return "observed"
    story = version["snapshot"]["story"]
    scenarios = story["snapshot"].get("scenarios") if story else None
    complete = isinstance(scenarios, list) and bool(scenarios) and all(
        isinstance(item, dict) and isinstance(item.get("frames"), list) and bool(item["frames"])
        for item in scenarios
    )
    return "complete" if complete else "draft"


class CaseLibrary:
    """The mutable index references immutable versions; the lock serializes commits."""

    def __init__(self, root, bootstrap=True):
        self.root = Path(root).absolute()
        if self.root.is_symlink() or not self.root.is_dir():
            fail("服务根目录无效。", "unsafe_path", 500)
        self.directory = self.root / "case-library"
        self.lock = threading.RLock()
        self._directory(self.directory)
        self._directory(self.directory / "cases")
        self.index_path = self.directory / "index.json"
        self.versions = {}
        if os.path.lexists(self.index_path):
            self.index = self._read(self.index_path)
            self._load_index()
        else:
            self.index = {"format": "youthmind-case-index", "schemaVersion": 1, "cases": [], "active": None, "imports": {}}
            self._atomic(self.index_path, self.index, replace=False)
        if bootstrap and not self.index["cases"]:
            bundled = self.root / "bundled-case.json"
            if os.path.lexists(bundled):
                self.create(self._read(bundled))
        if bootstrap:
            event_case = self.root / "data" / "event-case.json"
            already_added = any(
                version["snapshot"]["evidence"].get("case_id") == "WEIBO-CONCERT-20260914"
                for versions in self.versions.values() for version in versions.values()
            )
            if not already_added and os.path.lexists(event_case):
                payload = self._read(event_case)
                if payload.get("snapshot", {}).get("evidence", {}).get("case_id") != "WEIBO-CONCERT-20260914":
                    fail("新事件案例的标识与内置资料不符。", "invalid_event_case", 500)
                added = self.create(payload)
                self.activate({"caseId": added["caseId"], "versionId": added["versionId"]})
            self._bootstrap_persona_version()

    def _bootstrap_persona_version(self):
        """Append the approved imported-run revision once; never rewrite archived versions."""
        source = self.root / "data" / "persona-case.json"
        if not os.path.lexists(source):
            return
        payload = self._read(source)
        evidence = payload.get("snapshot", {}).get("evidence", {})
        study = evidence.get("personaStudy", {})
        task = payload.get("snapshot", {}).get("task") or {}
        if evidence.get("case_id") != "WEIBO-CONCERT-20260914" or study.get("id") != "concert-persona-comparison-20260915" or not isinstance(task, dict) or task.get("modelId") != "event-persona-replay":
            fail("画像对照内置版本与预期案例不符。", "invalid_persona_case", 500)
        digest = hashlib.sha256(canonical_bytes(study)).hexdigest()
        observed_versions = []
        for versions in self.versions.values():
            for version in versions.values():
                previous = version["snapshot"]["evidence"]
                if previous.get("case_id") != "WEIBO-CONCERT-20260914":
                    continue
                if previous.get("personaStudy") is not None and hashlib.sha256(canonical_bytes(previous["personaStudy"])).hexdigest() == digest:
                    return
                previous_task = version["snapshot"].get("task") or {}
                if isinstance(previous_task, dict) and previous_task.get("modelId") == "event-observation":
                    observed_versions.append(version)
        # Ambiguous duplicated cases must be resolved explicitly, not silently chosen.
        case_ids = {v["caseId"] for v in observed_versions}
        if len(case_ids) != 1:
            return
        parent = max(observed_versions, key=lambda v: v["versionNumber"])
        added = self.create({**payload, "caseId": parent["caseId"], "baseVersionId": parent["versionId"]})
        self.activate({"caseId": added["caseId"], "versionId": added["versionId"]})

    def _directory(self, path):
        try:
            relative = path.relative_to(self.root)
        except ValueError:
            fail("禁止访问库外路径。", "unsafe_path", 500)
        current = self.root
        for part in relative.parts:
            current /= part
            try:
                current.mkdir(mode=0o700)
            except FileExistsError:
                pass
            info = current.lstat()
            if not stat.S_ISDIR(info.st_mode):
                fail("数据路径含符号链接或非目录。", "unsafe_path", 500)

    def _check_parents(self, path):
        try:
            relative = path.relative_to(self.root)
        except ValueError:
            fail("禁止访问库外路径。", "unsafe_path", 500)
        current = self.root
        for part in relative.parts[:-1]:
            current /= part
            if not stat.S_ISDIR(current.lstat().st_mode):
                fail("数据路径含符号链接。", "unsafe_path", 500)

    def _read(self, path):
        self._check_parents(path)
        try:
            fd = os.open(path, os.O_RDONLY | NOFOLLOW)
        except OSError:
            fail("无法安全读取本地数据文件。", "unsafe_path", 500)
        with os.fdopen(fd, "rb") as handle:
            info = os.fstat(handle.fileno())
            if not stat.S_ISREG(info.st_mode) or info.st_size > MAX_BODY:
                fail("本地数据文件类型或大小无效。", "invalid_storage", 500)
            return parse_json(handle.read(MAX_BODY + 1))

    def _atomic(self, path, value, replace=False):
        self._directory(path.parent)
        self._check_parents(path)
        if os.path.lexists(path) and path.is_symlink():
            fail("数据目标不能是符号链接。", "unsafe_path", 500)
        raw = canonical_bytes(value)
        if len(raw) > MAX_BODY:
            fail("待保存数据超过20 MiB。", "too_large", 413)
        temporary = path.parent / (".pending-" + uuid.uuid4().hex)
        fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL | NOFOLLOW, 0o600)
        try:
            with os.fdopen(fd, "wb") as handle:
                handle.write(raw)
                handle.flush()
                os.fsync(handle.fileno())
            if replace:
                os.replace(temporary, path)
            else:
                # link atomically fails if a historical version already exists.
                os.link(temporary, path, follow_symlinks=False)
                temporary.unlink()
            parent_fd = os.open(path.parent, os.O_RDONLY | DIRECTORY | NOFOLLOW)
            try:
                os.fsync(parent_fd)
            finally:
                os.close(parent_fd)
        finally:
            if os.path.lexists(temporary):
                temporary.unlink()

    def _version_path(self, case_id, version_id):
        return self.directory / "cases" / identifier(case_id) / (identifier(version_id) + ".json")

    def _load_index(self):
        index = self.index
        if not isinstance(index, dict) or index.get("format") != "youthmind-case-index" or type(index.get("schemaVersion")) is not int or index["schemaVersion"] != 1 or not isinstance(index.get("cases"), list):
            fail("案例库索引无效，请保留文件并恢复备份。", "invalid_storage", 500)
        if "active" not in index or not isinstance(index.setdefault("imports", {}), dict):
            fail("案例库选择或导入索引无效。", "invalid_storage", 500)
        seen = set()
        for case in index["cases"]:
            if not isinstance(case, dict) or set(case) != {"caseId", "title", "versionIds"}:
                fail("案例库索引字段无效。", "invalid_storage", 500)
            cid = identifier(case["caseId"])
            if cid in seen:
                fail("案例库存在重复案例。", "invalid_storage", 500)
            seen.add(cid)
            text_field(case["title"], "案例标题", 200, True)
            if not isinstance(case["versionIds"], list) or not case["versionIds"]:
                fail("案例未包含有效版本。", "invalid_storage", 500)
            versions = {}
            numbers = set()
            for vid in case["versionIds"]:
                identifier(vid)
                version = validate_version(self._read(self._version_path(cid, vid)))
                if vid in versions or version["caseId"] != cid or version["versionId"] != vid or version["versionNumber"] in numbers:
                    fail("案例版本索引不一致。", "invalid_storage", 500)
                versions[vid] = version
                numbers.add(version["versionNumber"])
            self._validate_lineage(versions)
            self.versions[cid] = versions
        active = index.get("active")
        if active is not None:
            self._active_target(active)

    @staticmethod
    def _validate_lineage(versions):
        for version in versions.values():
            parent = version["baseVersionId"]
            if parent is not None and (parent not in versions or versions[parent]["versionNumber"] >= version["versionNumber"]):
                fail("父版本缺失或版本链顺序无效。")

    def _case(self, case_id):
        identifier(case_id, "案例标识")
        case = next((item for item in self.index["cases"] if item["caseId"] == case_id), None)
        if case is None:
            fail("案例不存在。", "not_found", 404)
        return case

    def _active_target(self, target):
        if not isinstance(target, dict) or set(target) != {"caseId", "versionId"}:
            fail("当前版本选择须包含caseId及versionId。")
        identifier(target["caseId"])
        identifier(target["versionId"])
        if target["versionId"] not in self.versions.get(target["caseId"], {}):
            fail("所选案例版本不存在。", "not_found", 404)

    def _commit(self, new_index, additions):
        if len(canonical_bytes(new_index)) > MAX_BODY:
            fail("案例库索引超过容量限制，请另行归档。", "too_large", 413)
        for version in additions:
            destination = self._version_path(version["caseId"], version["versionId"])
            if os.path.lexists(destination):
                # An interrupted import may have installed an unreferenced immutable file.
                # A retry may reuse exactly that file, but may never overwrite it.
                if self._read(destination) != version:
                    fail("同名历史文件已经存在且内容不同。", "immutable_conflict", 409)
            else:
                self._atomic(destination, version)
        # If interrupted before this atomic rename, unreferenced new files are ignored.
        self._atomic(self.index_path, new_index, replace=True)
        self.index = new_index
        for version in additions:
            self.versions.setdefault(version["caseId"], {})[version["versionId"]] = version

    def list_cases(self):
        with self.lock:
            cases = []
            for case in self.index["cases"]:
                versions = sorted(self.versions[case["caseId"]].values(), key=lambda item: item["versionNumber"])
                cases.append({"caseId": case["caseId"], "title": case["title"], "versions": [
                    {key: version[key] for key in ("versionId", "versionNumber", "title", "createdAt")} | {"status": status_of(version), "description": version["description"][:160]}
                    for version in versions
                ]})
            return copy.deepcopy({"cases": cases, "active": self.index["active"]})

    def get(self, case_id, version_id):
        with self.lock:
            self._case(case_id)
            identifier(version_id, "版本标识")
            version = self.versions[case_id].get(version_id)
            if version is None:
                fail("版本不存在。", "not_found", 404)
            return copy.deepcopy(version)

    def create(self, body):
        if not isinstance(body, dict) or not {"title", "snapshot"}.issubset(body) or set(body) - {"caseId", "title", "description", "baseVersionId", "snapshot"}:
            fail("保存请求须包含title和snapshot。")
        title = text_field(body["title"], "标题", 200, True)
        description = text_field(body.get("description", ""), "说明", 200_000)
        validate_snapshot(body["snapshot"])
        with self.lock:
            cid = body.get("caseId")
            if cid is None:
                cid = "case_" + uuid.uuid4().hex
                if body.get("baseVersionId") is not None:
                    fail("新案例不能引用另一案例的父版本。")
                number, parent = 1, None
            else:
                self._case(cid)
                existing = self.versions[cid]
                number = max(version["versionNumber"] for version in existing.values()) + 1
                parent = body.get("baseVersionId")
                if parent is not None:
                    identifier(parent, "父版本标识")
                    if parent not in existing:
                        fail("父版本不存在于当前案例。", "invalid_base", 409)
                else:
                    parent = max(existing.values(), key=lambda version: version["versionNumber"])["versionId"]
            vid = "ver_" + uuid.uuid4().hex
            version = {
                "format": "youthmind-case-version", "schemaVersion": 1,
                "caseId": cid, "versionId": vid, "versionNumber": number,
                "title": title, "description": description,
                "createdAt": datetime.now(timezone.utc).isoformat(timespec="microseconds").replace("+00:00", "Z"),
                "baseVersionId": parent, "snapshot": copy.deepcopy(body["snapshot"]),
            }
            version["checksum"] = checksum(version)
            new_index = copy.deepcopy(self.index)
            case = next((item for item in new_index["cases"] if item["caseId"] == cid), None)
            if case is None:
                case = {"caseId": cid, "title": title, "versionIds": []}
                new_index["cases"].append(case)
            case["title"] = title
            case["versionIds"].append(vid)
            if new_index["active"] is None:
                new_index["active"] = {"caseId": cid, "versionId": vid}
            self._commit(new_index, [version])
            return copy.deepcopy(version)

    def activate(self, target):
        with self.lock:
            self._active_target(target)
            new_index = copy.deepcopy(self.index)
            new_index["active"] = copy.deepcopy(target)
            self._commit(new_index, [])
            return {"active": copy.deepcopy(target)}

    def export(self, case_id):
        with self.lock:
            case = self._case(case_id)
            versions = sorted(self.versions[case_id].values(), key=lambda item: item["versionNumber"])
            return copy.deepcopy({"format": "youthmind-case-library", "schemaVersion": 1, "cases": [
                {"caseId": case_id, "title": case["title"], "versions": versions}
            ]})

    def import_library(self, body):
        if not isinstance(body, dict) or set(body) != {"format", "schemaVersion", "cases"} or body["format"] != "youthmind-case-library" or type(body["schemaVersion"]) is not int or body["schemaVersion"] != 1 or not isinstance(body["cases"], list):
            fail("导入文件不是有效的青境 SocialSim案例库。")
        if len(canonical_bytes(body)) > MAX_BODY:
            fail("导入文件超过20 MiB。", "too_large", 413)
        checked = []
        seen_cases = set()
        for case in body["cases"]:
            if not isinstance(case, dict) or set(case) != {"caseId", "title", "versions"}:
                fail("导入案例结构无效。")
            cid = identifier(case["caseId"], "案例标识")
            if cid in seen_cases:
                fail("导入文件包含重复案例标识。")
            seen_cases.add(cid)
            text_field(case["title"], "案例标题", 200, True)
            if not isinstance(case["versions"], list) or not case["versions"]:
                fail("每个案例须至少包含一个版本。")
            versions, numbers = {}, set()
            for candidate in case["versions"]:
                version = validate_version(candidate)
                if version["caseId"] != cid or version["versionId"] in versions or version["versionNumber"] in numbers:
                    fail("导入案例版本标识或版本号重复、不一致。")
                versions[version["versionId"]] = version
                numbers.add(version["versionNumber"])
            self._validate_lineage(versions)
            checked.append((case, versions))
        with self.lock:
            new_index = copy.deepcopy(self.index)
            additions, imported = [], []
            for case, incoming in checked:
                source_id = case["caseId"]
                ordered_source = {**case, "versions": sorted(incoming.values(), key=lambda item: item["versionNumber"])}
                source_checksum = hashlib.sha256(canonical_bytes(ordered_source)).hexdigest()
                receipt = self.index.get("imports", {}).get(source_checksum)
                if receipt:
                    target_id, mapping = receipt.get("caseId"), receipt.get("mapping")
                    if not isinstance(mapping, dict) or set(mapping) != set(incoming):
                        fail("导入映射损坏，请保留库文件并检查。", "invalid_storage", 500)
                    for old in incoming.values():
                        candidate = copy.deepcopy(old)
                        candidate["caseId"] = target_id
                        candidate["versionId"] = mapping[old["versionId"]]
                        candidate["baseVersionId"] = mapping[old["baseVersionId"]] if old["baseVersionId"] else None
                        candidate["checksum"] = checksum(candidate)
                        stored = self.versions.get(target_id, {}).get(candidate["versionId"])
                        if stored != candidate:
                            fail("导入映射与已存版本不一致。", "invalid_storage", 500)
                    imported.append({"sourceCaseId": source_id, "caseId": target_id,
                                     "versionIds": list(mapping.values()), "addedVersionIds": [],
                                     "conflict": True, "reused": True})
                    continue
                existing = self.versions.get(source_id, {})
                by_number = {version["versionNumber"]: version for version in existing.values()}
                conflict = any(
                    vid in existing and existing[vid]["checksum"] != version["checksum"] or
                    version["versionNumber"] in by_number and by_number[version["versionNumber"]]["checksum"] != version["checksum"]
                    for vid, version in incoming.items()
                )
                target_id = "case_" + uuid.uuid4().hex if conflict else source_id
                mapping = {vid: "ver_" + uuid.uuid4().hex if conflict else vid for vid in incoming}
                if conflict:
                    new_index.setdefault("imports", {})[source_checksum] = {"caseId": target_id, "mapping": mapping}
                target = next((item for item in new_index["cases"] if item["caseId"] == target_id), None)
                if target is None:
                    target = {"caseId": target_id, "title": case["title"], "versionIds": []}
                    new_index["cases"].append(target)
                added = []
                for old in sorted(incoming.values(), key=lambda item: item["versionNumber"]):
                    vid = mapping[old["versionId"]]
                    if not conflict and vid in existing:
                        continue
                    version = copy.deepcopy(old)
                    if conflict:
                        version["caseId"] = target_id
                        version["versionId"] = vid
                        version["baseVersionId"] = mapping[old["baseVersionId"]] if old["baseVersionId"] else None
                        version["checksum"] = checksum(version)
                    additions.append(version)
                    target["versionIds"].append(vid)
                    added.append(vid)
                imported.append({"sourceCaseId": source_id, "caseId": target_id,
                                 "versionIds": [mapping[vid] for vid in incoming],
                                 "addedVersionIds": added, "conflict": conflict})
            if additions:
                self._commit(new_index, additions)
            return {"imported": imported, "caseCount": len(imported)}


class PreviewServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def __init__(self, root, port=4325, bootstrap=True, engine=None):
        self.root = Path(root).absolute()
        self.engine = engine
        self.library = CaseLibrary(self.root, bootstrap=bootstrap)
        super().__init__(("127.0.0.1", port), PreviewHandler)


class PreviewHandler(BaseHTTPRequestHandler):
    server_version = "YouthMindLocal/1.0"
    protocol_version = "HTTP/1.0"

    def setup(self):
        super().setup()
        self.connection.settimeout(20)

    def log_message(self, fmt, *args):
        # Avoid printing attacker-controlled URLs or research content to the terminal.
        pass

    def _headers(self, status, content_type, length):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(length))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Content-Security-Policy", "frame-ancestors 'none'; base-uri 'self'")
        self.end_headers()

    def _json(self, status, value):
        raw = canonical_bytes(value)
        self._headers(status, "application/json; charset=utf-8", len(raw))
        if self.command != "HEAD":
            self.wfile.write(raw)

    def _security(self):
        port = self.server.server_address[1]
        hosts = {f"127.0.0.1:{port}", f"localhost:{port}"}
        if port == 80:
            hosts |= {"127.0.0.1", "localhost"}
        received = self.headers.get_all("Host", [])
        if len(received) != 1 or received[0].lower() not in hosts:
            fail("只允许通过本机预览地址访问。", "invalid_host", 403)
        origins = self.headers.get_all("Origin", [])
        allowed_origins = {"http://" + host for host in hosts}
        if origins and (len(origins) != 1 or origins[0] not in allowed_origins):
            fail("不允许跨来源访问本地案例库。", "invalid_origin", 403)
        if self.headers.get("Sec-Fetch-Site", "").lower() == "cross-site":
            fail("不允许跨站请求。", "cross_site", 403)

    def _path(self):
        parsed = urlsplit(self.path)
        if parsed.scheme or parsed.netloc or parsed.fragment:
            fail("请求路径无效。", "invalid_path")
        if re.search(r"%(?![0-9A-Fa-f]{2})", parsed.path):
            fail("路径编码无效。", "invalid_path")
        try:
            decoded = unquote(parsed.path, encoding="utf-8", errors="strict")
        except UnicodeError:
            fail("路径编码无效。", "invalid_path")
        if not decoded.startswith("/") or "\\" in decoded or any(ord(char) < 32 for char in decoded):
            fail("请求路径无效。", "invalid_path")
        parts = decoded[1:].split("/") if decoded != "/" else []
        if any(part in {"", ".", ".."} for part in parts):
            fail("禁止访问此路径。", "invalid_path")
        return parts

    def _body(self):
        if self.headers.get("Transfer-Encoding"):
            fail("不支持分块请求体。", "invalid_body")
        lengths = self.headers.get_all("Content-Length", [])
        if len(lengths) != 1 or not re.fullmatch(r"[0-9]+", lengths[0]):
            fail("须提供有效的Content-Length。", "length_required", 411)
        length = int(lengths[0])
        if length > MAX_BODY:
            fail("请求超过20 MiB。", "too_large", 413)
        if self.headers.get_content_type() != "application/json":
            fail("请求须使用application/json。", "content_type", 415)
        raw = self.rfile.read(length)
        if len(raw) != length:
            fail("请求体不完整。", "invalid_body")
        return parse_json(raw)

    def _static(self, parts):
        if not parts:
            parts = ["index.html"]
        blocked = {"case-library", "bundled-case.json", "server.py", "server_test.py"}
        if any(part.startswith(".") or part.lower() in blocked for part in parts):
            fail("资源不存在。", "not_found", 404)
        suffix = Path(parts[-1]).suffix.lower()
        allowed = {".html", ".css", ".js", ".mjs", ".json", ".svg", ".png", ".jpg", ".jpeg", ".webp", ".gif", ".ico", ".woff", ".woff2", ".ttf", ".txt", ".md", ".pdf", ".csv", ".jsonl", ".zip"}
        if suffix not in allowed:
            fail("资源不存在。", "not_found", 404)
        fd = None
        try:
            fd = os.open(self.server.root, os.O_RDONLY | DIRECTORY | NOFOLLOW)
            for part in parts[:-1]:
                next_fd = os.open(part, os.O_RDONLY | DIRECTORY | NOFOLLOW, dir_fd=fd)
                os.close(fd)
                fd = next_fd
            resource = os.open(parts[-1], os.O_RDONLY | NOFOLLOW, dir_fd=fd)
            with os.fdopen(resource, "rb") as handle:
                info = os.fstat(handle.fileno())
                if not stat.S_ISREG(info.st_mode):
                    fail("资源不存在。", "not_found", 404)
                content_type = mimetypes.guess_type(parts[-1])[0] or "application/octet-stream"
                if suffix in {".js", ".mjs"}:
                    content_type = "text/javascript"
                if suffix in {".html", ".css", ".js", ".mjs", ".json", ".txt", ".md", ".svg"}:
                    content_type += "; charset=utf-8"
                if info.st_size == 0:
                    content = handle.read()
                    self._headers(200, content_type, len(content))
                    if self.command != "HEAD": self.wfile.write(content)
                else:
                    self._headers(200, content_type, info.st_size)
                    if self.command != "HEAD":
                        while chunk := handle.read(64 * 1024):
                            self.wfile.write(chunk)
        except (FileNotFoundError, NotADirectoryError, PermissionError, OSError):
            fail("资源不存在或不可安全读取。", "not_found", 404)
        finally:
            if fd is not None:
                os.close(fd)

    def _dispatch(self):
        try:
            self._security()
            parts = self._path()
            method = self.command
            if not parts or parts[0] != "api":
                if method not in {"GET", "HEAD"}:
                    fail("不支持此方法。", "method_not_allowed", 405)
                return self._static(parts)
            if parts[:2] == ['api', 'v1'] and self.server.engine is not None:
                try:
                    status, value = self.server.engine.dispatch(method, parts[2:], self._body() if method == 'POST' else None)
                    return self._json(status, value)
                except ValueError as error:
                    fail(str(error), getattr(error, 'code', 'invalid_request'), getattr(error, 'status', 400))
            lib = self.server.library
            if method in {"GET", "HEAD"} and parts == ["api", "cases"]:
                return self._json(200, lib.list_cases())
            if method == "POST" and parts == ["api", "cases"]:
                return self._json(201, lib.create(self._body()))
            if method in {"GET", "HEAD"} and len(parts) == 5 and parts[:2] == ["api", "cases"] and parts[3] == "versions":
                return self._json(200, lib.get(parts[2], parts[4]))
            if method == "PUT" and parts == ["api", "active"]:
                return self._json(200, lib.activate(self._body()))
            if method in {"GET", "HEAD"} and len(parts) == 3 and parts[:2] == ["api", "export"]:
                return self._json(200, lib.export(parts[2]))
            if method == "POST" and parts == ["api", "import"]:
                return self._json(200, lib.import_library(self._body()))
            fail("接口不存在或不支持此方法。", "not_found", 404)
        except APIError as error:
            self._json(error.status, {"error": {"code": error.code, "message": error.message}})
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            self.close_connection = True
        except Exception:
            self._json(500, {"error": {"code": "storage_error", "message": "本地保存未完成，请保留当前页面并检查案例库文件。"}})

    do_GET = _dispatch
    do_HEAD = _dispatch
    do_POST = _dispatch
    do_PUT = _dispatch
    do_OPTIONS = _dispatch
    do_DELETE = _dispatch


def main():
    parser = argparse.ArgumentParser(description="青境 SocialSim本地案例库预览，仅监听127.0.0.1")
    parser.add_argument("--port", type=int, default=4327)
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("端口须为1至65535")
    server = PreviewServer(Path(__file__).parent, args.port)
    print(f"青境 SocialSim案例库：http://127.0.0.1:{args.port}/", flush=True)
    print("案例版本保存在本目录case-library；关闭此终端会停止网页服务。", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
