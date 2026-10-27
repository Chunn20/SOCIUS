"""Standard-library backend tests. All fixtures and writes use temporary folders."""

import copy
from concurrent.futures import ThreadPoolExecutor
import http.client
import json
import os
from pathlib import Path
import tempfile
import threading
import unittest

from server import APIError, CaseLibrary, MAX_BODY, PreviewServer, canonical_bytes, checksum


def sample_snapshot(complete=True):
    story = None
    if complete:
        story = {
            "version": "test-story-1", "snapshot": {
                "version": "test-story-1", "runId": "TEST-中文",
                "population": [{"id": "p01", "name": "A"}],
                "scenarios": [{"id": "baseline", "frames": [
                    {"day": 0, "meanControl": 61.234567, "agents": [{"id": "p01", "control": 61.234567}]}
                ]}],
            }, "selected": "baseline", "person": "p01", "day": 0,
            "guide": False, "modes": {"agents": "story"}, "previous": [],
            "savedAt": "2026-09-10T12:00:00Z", "metric": "meanControl", "question": 2,
        }
    return {
        "schemaVersion": 1, "task": {"name": "原样存储，不能重算"},
        "evidence": {"observations": [{"value": None, "label": "缺失不是零"}]},
        "story": story, "ui": {"view": "results", "modes": {}},
        "prompt": "中文描述 <script>仅作数据，不能执行</script>",
        "artifacts": {"brief": "# 中文简报\n\n原始文字"},
    }


class LibraryTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="youthmind-server-test-")
        self.root = Path(self.temp.name)
        self.library = CaseLibrary(self.root, bootstrap=False)

    def tearDown(self):
        self.temp.cleanup()

    def save(self, **kwargs):
        return self.library.create({"title": "青年研究", "description": "保存说明", "snapshot": sample_snapshot(), **kwargs})

    def test_restart_preserves_full_snapshot_and_active(self):
        first = self.save()
        second = self.save(caseId=first["caseId"], baseVersionId=first["versionId"])
        self.library.activate({"caseId": second["caseId"], "versionId": second["versionId"]})
        restarted = CaseLibrary(self.root, bootstrap=False)
        self.assertEqual(restarted.get(second["caseId"], second["versionId"]), second)
        self.assertEqual(restarted.get(first["caseId"], first["versionId"])["snapshot"], sample_snapshot())
        self.assertEqual(restarted.list_cases()["active"]["versionId"], second["versionId"])

    def test_version_is_immutable_and_branches_keep_parent(self):
        first = self.save()
        original = (self.root / "case-library" / "cases" / first["caseId"] / (first["versionId"] + ".json")).read_bytes()
        second = self.save(caseId=first["caseId"], title="第二版")
        third = self.save(caseId=first["caseId"], baseVersionId=first["versionId"], title="从第一版分叉")
        self.assertEqual(third["versionNumber"], 3)
        self.assertEqual(third["baseVersionId"], first["versionId"])
        self.assertEqual(second["baseVersionId"], first["versionId"])
        self.assertEqual(self.library.list_cases()["active"]["versionId"], first["versionId"])
        self.assertEqual((self.root / "case-library" / "cases" / first["caseId"] / (first["versionId"] + ".json")).read_bytes(), original)
        first["snapshot"]["prompt"] = "外部改写返回对象"
        self.assertEqual(self.library.get(first["caseId"], first["versionId"])["snapshot"], sample_snapshot())

    def test_import_export_roundtrip_is_idempotent_and_does_not_activate(self):
        first = self.save()
        self.save(caseId=first["caseId"], title="第二版")
        exported = self.library.export(first["caseId"])
        with tempfile.TemporaryDirectory(prefix="youthmind-import-test-") as other_root:
            target = CaseLibrary(other_root, bootstrap=False)
            result = target.import_library(exported)
            self.assertFalse(result["imported"][0]["conflict"])
            self.assertEqual(len(result["imported"][0]["addedVersionIds"]), 2)
            self.assertEqual(target.export(first["caseId"]), exported)
            self.assertIsNone(target.list_cases()["active"])
            repeated = target.import_library(exported)
            self.assertEqual(repeated["imported"][0]["addedVersionIds"], [])
            self.assertEqual(len(target.list_cases()["cases"]), 1)
            self.assertEqual(CaseLibrary(other_root, bootstrap=False).export(first["caseId"]), exported)

    def test_conflicting_import_forks_whole_case_and_preserves_lineage(self):
        first = self.save()
        self.save(caseId=first["caseId"], title="第二版")
        original = self.library.export(first["caseId"])
        modified = copy.deepcopy(original)
        modified["cases"][0]["versions"][0]["snapshot"]["prompt"] = "不同来源的同ID版本"
        modified["cases"][0]["versions"][0]["checksum"] = checksum(modified["cases"][0]["versions"][0])
        result = self.library.import_library(modified)["imported"][0]
        self.assertTrue(result["conflict"])
        self.assertNotEqual(result["caseId"], first["caseId"])
        forked = self.library.export(result["caseId"])["cases"][0]["versions"]
        self.assertEqual(len(forked), 2)
        self.assertEqual(forked[1]["baseVersionId"], forked[0]["versionId"])
        self.assertEqual(forked[0]["snapshot"], modified["cases"][0]["versions"][0]["snapshot"])
        self.assertEqual(self.library.export(first["caseId"]), original)
        self.assertEqual(self.library.list_cases()["active"]["caseId"], first["caseId"])
        repeated = CaseLibrary(self.root, bootstrap=False).import_library(modified)["imported"][0]
        self.assertEqual(repeated["caseId"], result["caseId"])
        self.assertEqual(repeated["addedVersionIds"], [])
        self.assertTrue(repeated["reused"])

    def test_interrupted_import_can_reuse_identical_unreferenced_version(self):
        first = self.save()
        exported = self.library.export(first["caseId"])
        with tempfile.TemporaryDirectory(prefix="youthmind-retry-import-") as other_root:
            target = CaseLibrary(other_root, bootstrap=False)
            target._atomic(target._version_path(first["caseId"], first["versionId"]), first)
            self.assertEqual(target.list_cases()["cases"], [])
            result = target.import_library(exported)
            self.assertEqual(result["imported"][0]["addedVersionIds"], [first["versionId"]])
            self.assertEqual(CaseLibrary(other_root, bootstrap=False).export(first["caseId"]), exported)

    def test_whole_import_validates_before_any_write(self):
        first = self.save()
        exported = self.library.export(first["caseId"])
        bad = copy.deepcopy(exported["cases"][0])
        bad["caseId"] = "case_bad"
        bad["versions"][0]["caseId"] = "case_bad"
        bad["versions"][0]["checksum"] = "0" * 64
        with tempfile.TemporaryDirectory(prefix="youthmind-bad-import-") as other_root:
            target = CaseLibrary(other_root, bootstrap=False)
            with self.assertRaises(APIError):
                target.import_library({**exported, "cases": [exported["cases"][0], bad]})
            self.assertEqual(target.list_cases(), {"cases": [], "active": None})
            self.assertEqual(list((Path(other_root) / "case-library" / "cases").iterdir()), [])

    def test_invalid_structure_ids_parent_and_checksum_rejected(self):
        for snapshot in [None, {}, {**sample_snapshot(), "schemaVersion": True}, {**sample_snapshot(), "task": []}]:
            with self.assertRaises(APIError):
                self.save(snapshot=snapshot)
        with self.assertRaises(APIError):
            self.save(caseId="../escape")
        first = self.save()
        with self.assertRaises(APIError):
            self.save(caseId=first["caseId"], baseVersionId="not_present")
        bad = self.library.export(first["caseId"])
        bad["cases"][0]["versions"][0]["title"] = "篡改标题未更新校验和"
        with self.assertRaises(APIError):
            self.library.import_library(bad)
        self.assertEqual(len(self.library.list_cases()["cases"][0]["versions"]), 1)

    def test_status_and_concurrent_saves_have_distinct_versions(self):
        draft = self.save(snapshot=sample_snapshot(False))
        self.assertEqual(self.library.list_cases()["cases"][0]["versions"][0]["status"], "draft")
        with ThreadPoolExecutor(max_workers=4) as executor:
            saved = list(executor.map(lambda _: self.save(caseId=draft["caseId"]), range(4)))
        self.assertEqual(sorted(version["versionNumber"] for version in saved), [2, 3, 4, 5])
        self.assertEqual(len({version["versionId"] for version in saved}), 4)
        self.assertTrue(all(item["status"] == "complete" for item in self.library.list_cases()["cases"][0]["versions"][1:]))

    def test_bootstrap_only_when_empty_and_storage_symlinks_refused(self):
        bundled = {"title": "内置案例", "description": "只写入一次", "snapshot": sample_snapshot()}
        (self.root / "bundled-case.json").write_bytes(canonical_bytes(bundled))
        initial = CaseLibrary(self.root)
        self.assertEqual(len(initial.list_cases()["cases"]), 1)
        self.assertEqual(CaseLibrary(self.root).list_cases(), initial.list_cases())
        with tempfile.TemporaryDirectory(prefix="youthmind-link-") as linked_root:
            (Path(linked_root) / "case-library").symlink_to(self.root / "case-library", target_is_directory=True)
            with self.assertRaises(APIError):
                CaseLibrary(linked_root, bootstrap=False)
        with tempfile.TemporaryDirectory(prefix="youthmind-bundle-link-") as linked_root:
            (Path(linked_root) / "bundled-case.json").symlink_to(self.root / "bundled-case.json")
            with self.assertRaises(APIError):
                CaseLibrary(linked_root)

    def test_event_bootstrap_adds_once_preserves_old_bytes_and_respects_active_selection(self):
        fixture_root = Path(__file__).resolve().parent
        old_fixture_bytes = (fixture_root / "bundled-case.json").read_bytes()
        event_fixture_bytes = (fixture_root / "data" / "event-case.json").read_bytes()
        old_fixture = json.loads(old_fixture_bytes)
        event_fixture = json.loads(event_fixture_bytes)
        self.assertEqual(len(old_fixture["snapshot"]["story"]["snapshot"]["population"]), 60)
        self.assertEqual(event_fixture["snapshot"]["evidence"]["case_id"], "WEIBO-CONCERT-20260914")
        self.assertIsNone(event_fixture["snapshot"]["story"])

        # Bootstrap the preserved case before the new event fixture is available.
        (self.root / "bundled-case.json").write_bytes(old_fixture_bytes)
        initial = CaseLibrary(self.root)
        first_listing = initial.list_cases()
        self.assertEqual(len(first_listing["cases"]), 1)
        old_active = copy.deepcopy(first_listing["active"])
        old_version = initial.get(old_active["caseId"], old_active["versionId"])
        self.assertEqual(old_version["snapshot"], old_fixture["snapshot"])
        old_snapshot_bytes = canonical_bytes(old_version["snapshot"])
        old_version_path = self.root / "case-library" / "cases" / old_active["caseId"] / (old_active["versionId"] + ".json")
        old_version_bytes = old_version_path.read_bytes()

        # All installation and index writes below stay inside this test's temp root.
        (self.root / "data").mkdir()
        (self.root / "data" / "event-case.json").write_bytes(event_fixture_bytes)
        installed = CaseLibrary(self.root)
        installed_listing = installed.list_cases()
        self.assertEqual(len(installed_listing["cases"]), 2)
        event_active = copy.deepcopy(installed_listing["active"])
        self.assertNotEqual(event_active["caseId"], old_active["caseId"])
        self.assertEqual(installed.get(event_active["caseId"], event_active["versionId"])["snapshot"], event_fixture["snapshot"])
        self.assertEqual(old_version_path.read_bytes(), old_version_bytes)
        self.assertEqual(canonical_bytes(installed.get(old_active["caseId"], old_active["versionId"])["snapshot"]), old_snapshot_bytes)
        stored_versions = {path: path.read_bytes() for path in (self.root / "case-library" / "cases").glob("*/*.json")}
        self.assertEqual(len(stored_versions), 2)

        for _ in range(3):
            restarted = CaseLibrary(self.root)
            self.assertEqual(restarted.list_cases(), installed_listing)
            self.assertEqual({path: path.read_bytes() for path in (self.root / "case-library" / "cases").glob("*/*.json")}, stored_versions)

        # A later explicit selection of the old case must survive startup.
        restarted.activate(old_active)
        switched_listing = restarted.list_cases()
        for _ in range(2):
            reopened = CaseLibrary(self.root)
            self.assertEqual(reopened.list_cases(), switched_listing)
            self.assertEqual(reopened.list_cases()["active"], old_active)
            self.assertEqual(len(reopened.list_cases()["cases"]), 2)
            self.assertEqual(canonical_bytes(reopened.get(old_active["caseId"], old_active["versionId"])["snapshot"]), old_snapshot_bytes)
            self.assertEqual({path: path.read_bytes() for path in (self.root / "case-library" / "cases").glob("*/*.json")}, stored_versions)

        self.assertEqual((fixture_root / "bundled-case.json").read_bytes(), old_fixture_bytes)
        self.assertEqual((fixture_root / "data" / "event-case.json").read_bytes(), event_fixture_bytes)


class HTTPTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory(prefix="youthmind-http-test-")
        cls.root = Path(cls.temp.name)
        (cls.root / "index.html").write_text("<!doctype html><title>青年案例库</title>", encoding="utf-8")
        (cls.root / "data").mkdir()
        (cls.root / "data" / "evidence.json").write_text('{"value":18.7}', encoding="utf-8")
        (cls.root / "server.py").write_text("DO NOT EXPOSE", encoding="utf-8")
        (cls.root / "bundled-case.json").write_text("{}", encoding="utf-8")
        cls.server = PreviewServer(cls.root, port=0, bootstrap=False)
        cls.port = cls.server.server_address[1]
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join(timeout=3)
        cls.temp.cleanup()

    def request(self, method, path, value=None, headers=None, raw=None):
        connection = http.client.HTTPConnection("127.0.0.1", self.port, timeout=3)
        all_headers = {"Content-Type": "application/json"}
        all_headers.update(headers or {})
        body = raw if raw is not None else canonical_bytes(value) if value is not None else None
        connection.request(method, path, body=body, headers=all_headers)
        response = connection.getresponse()
        result = (response.status, dict(response.getheaders()), response.read())
        connection.close()
        return result

    def test_static_and_api_contract(self):
        status, headers, body = self.request("GET", "/")
        self.assertEqual(status, 200)
        self.assertIn("青年案例库", body.decode())
        self.assertEqual(headers["X-Content-Type-Options"], "nosniff")
        status, _, raw = self.request("POST", "/api/cases", {"title": "HTTP案例", "snapshot": sample_snapshot()})
        self.assertEqual(status, 201)
        version = json.loads(raw)
        cid, vid = version["caseId"], version["versionId"]
        status, _, raw = self.request("GET", f"/api/cases/{cid}/versions/{vid}")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(raw), version)
        status, _, raw = self.request("PUT", "/api/active", {"caseId": cid, "versionId": vid})
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(raw)["active"]["versionId"], vid)
        status, _, raw = self.request("GET", f"/api/export/{cid}")
        self.assertEqual(status, 200)
        exported = json.loads(raw)
        status, _, raw = self.request("POST", "/api/import", exported)
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(raw)["imported"][0]["addedVersionIds"], [])

    def test_invalid_host_origin_and_preflight_denied(self):
        for headers in [
            {"Host": "attacker.example"}, {"Host": "127.0.0.1.evil:" + str(self.port)},
            {"Origin": "https://attacker.example"}, {"Origin": "null"},
            {"Origin": "http://127.0.0.1:1"}, {"Sec-Fetch-Site": "cross-site"},
        ]:
            status, response_headers, _ = self.request("GET", "/api/cases", headers=headers)
            self.assertEqual(status, 403)
            self.assertNotIn("Access-Control-Allow-Origin", response_headers)
        status, _, _ = self.request("GET", "/api/cases", headers={"Origin": f"http://127.0.0.1:{self.port}"})
        self.assertEqual(status, 200)
        status, _, _ = self.request("OPTIONS", "/api/import", headers={"Origin": "https://attacker.example"})
        self.assertEqual(status, 403)

    def test_invalid_json_duplicate_fields_nonfinite_and_body_limit(self):
        for raw in [b"{broken", b'{"title":"x","title":"y"}', b'{"x":NaN}', b'{"x":Infinity}', b"[" * 65 + b"0" + b"]" * 65]:
            self.assertEqual(self.request("POST", "/api/cases", raw=raw)[0], 400)
        self.assertEqual(self.request("POST", "/api/cases", {}, headers={"Content-Type": "text/plain"})[0], 415)
        # No giant allocation is needed: oversized Content-Length is rejected before reading.
        status, _, _ = self.request("POST", "/api/cases", raw=b"", headers={"Content-Length": str(MAX_BODY + 1)})
        self.assertEqual(status, 413)
        self.assertEqual(self.request("POST", "/api/import", {"format": "other"})[0], 400)

    def test_traversal_directory_listing_and_storage_files_blocked(self):
        for path in ["/../index.html", "/%2e%2e/index.html", "/data/%2e%2e/index.html", "/data%5cevidence.json", "/%00.html", "/data", "/data/", "/case-library/index.json", "/case%2dlibrary/index.json", "/cases/private.json", "/server.py", "/bundled-case.json", "/.hidden.json"]:
            with self.subTest(path=path):
                self.assertIn(self.request("GET", path)[0], [400, 404])
        self.assertEqual(self.request("GET", "/data/evidence.json")[0], 200)
        self.assertEqual(self.request("PUT", "/data/evidence.json", {})[0], 405)

    def test_symlink_files_and_parent_directories_are_not_followed(self):
        with tempfile.TemporaryDirectory(prefix="youthmind-private-") as outside:
            private = Path(outside)
            (private / "secret.json").write_text('{"secret":true}', encoding="utf-8")
            file_link = self.root / "alias.json"
            dir_link = self.root / "alias-dir"
            file_link.symlink_to(private / "secret.json")
            dir_link.symlink_to(private, target_is_directory=True)
            try:
                self.assertEqual(self.request("GET", "/alias.json")[0], 404)
                self.assertEqual(self.request("GET", "/alias-dir/secret.json")[0], 404)
            finally:
                file_link.unlink()
                dir_link.unlink()


if __name__ == "__main__":
    unittest.main(verbosity=2)
