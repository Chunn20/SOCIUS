"""Thin, local-only adapter for the existing Qingxinjing preview server."""
from __future__ import annotations

import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import threading
import uuid

CASE_ID = "weibo-hk-concert"
TITLE = "低保女生赴香港看演唱会"
STAGES = ("real_before", "simulated_after", "real_after")
REQUIRED = ("config.json", "cohort.json", "seeds.json", "simulation.json",
            "real_before.json", "simulated_after.json", "real_after.json", "summary.json", "comparison.jsonl")
CONFIG_FIELDS = ("sections", "steps", "feed_size", "state_update_interval", "limit", "seed",
                 "partition_method", "simulation_start_time", "observation_end",
                 "concurrency", "assessment_concurrency", "max_sim_calls")
RUN_ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9_-]{0,79}\Z")


class ResearchError(Exception):
    def __init__(self, status, message):
        self.status, self.message = status, message


def safe_path(root, *parts):
    root = Path(root).resolve()
    path = root.joinpath(*parts)
    if not path.is_relative_to(root):
        raise ResearchError(400, "路径越界")
    current = root
    for part in path.relative_to(root).parts:
        current /= part
        if current.exists() or current.is_symlink():
            info = current.lstat()
            if stat.S_ISLNK(info.st_mode) or getattr(info, "st_file_attributes", 0) & 0x400:
                raise ResearchError(400, "拒绝链接或重解析路径")
    if not path.resolve().is_relative_to(root):
        raise ResearchError(400, "路径越界")
    return path


def read_artifact(directory, name):
    path = safe_path(directory, name)
    if not path.is_file():
        return None
    try:
        with path.open(encoding="utf-8-sig") as stream:
            return [json.loads(line) for line in stream if line.strip()] if name.endswith(".jsonl") else json.load(stream)
    except (ValueError, OSError):
        # A running process may be midway through an artifact write.
        return None


def public_error(row):
    return {key: row[key] for key in ("stage", "step", "error_type", "status") if key in row}


def public_assessment(row):
    return {**{key: row.get(key) for key in ("person_id", "model", "status", "error_type")},
            "assessments": [{key: item.get(key) for key in
                ("sheet", "cell", "section", "name", "status", "original_code", "score", "label", "evidence", "source_record_ids")}
                for item in row.get("assessments", [])]}


class ResearchBackend:
    def __init__(self, workspace, reference=None):
        self.workspace = Path(workspace).resolve()
        self.root = self.workspace / "recspreadsim"
        self.runs = self.root / "runs"
        self.config_path = self.root / "examples" / "weibo_event_case.json"
        self.reference = Path(reference or os.environ["RECSPREADSIM_REFERENCE"]).resolve() if reference or os.environ.get("RECSPREADSIM_REFERENCE") else None
        self.lock = threading.Lock()
        self.processes = {}
        self.progress = {}

    def directory(self, run_id):
        if not isinstance(run_id, str) or not RUN_ID.fullmatch(run_id):
            raise ResearchError(400, "无效 run_id")
        directory = safe_path(self.runs, run_id)
        config = read_artifact(directory, "config.json")
        request = read_artifact(directory, "research_request.json")
        if not (run_id in self.processes or (request or {}).get("caseId") == CASE_ID or
                isinstance(config, dict) and config.get("seed_post_ids") == self.defaults().get("seed_post_ids")):
            raise ResearchError(404, "该运行不属于此案例")
        return directory

    def artifact(self, directory, name):
        link = read_artifact(directory, "reference_link.json")
        if link is None:
            return read_artifact(directory, name)  # Explicit legacy run, never used to initialize a new run.
        from recspreadsim.weibo_event_case import reference_for_run, load_reference
        reference = Path(link["path"]).resolve()
        if not reference.is_relative_to((self.root / "references").resolve()):
            raise ResearchError(400, "Reference must be within recspreadsim/references")
        reference, _ = reference_for_run(directory)
        if name in {"real_before.json", "real_after.json", "cohort.json", "seeds.json"}:
            if not (reference / name).is_file():
                return None
            load_reference(reference, (name,))
            return read_artifact(reference, name)
        outputs = read_artifact(directory, "stage_outputs.json") or {}
        stage = "assessment" if name == "simulated_after.json" else "comparison" if name in {"comparison.jsonl", "summary.json"} else None
        if stage:
            if stage not in outputs:
                return None
            return read_artifact(safe_path(directory, outputs[stage]), name)
        return read_artifact(directory, name)

    def defaults(self):
        return json.loads(self.config_path.read_text(encoding="utf-8-sig"))

    def descriptor(self):
        defaults = self.defaults()
        runs = []
        for path in sorted(self.runs.iterdir()) if self.runs.exists() else []:
            if not path.is_dir() or not RUN_ID.fullmatch(path.name):
                continue
            try:
                runs.append(self.status(path.name))
            except ResearchError:
                continue
        return {"caseId": CASE_ID, "title": TITLE, "source": "recspreadsim",
                "modelId": "recspreadsim-weibo-event", "ageVerified": False,
                "configuration": {key: defaults.get(key) for key in CONFIG_FIELDS},
                "runs": runs, "unavailable": ["逐步量表轨迹", "社会关系网络", "治理方案对照"],
                "referenceId": self.reference.name if self.reference else None,
                "referenceStatus": "prepared" if self.reference and (self.reference / "reference.json").is_file() else "not_prepared",
                "frontendBinding": "pending_approval"}

    def status(self, run_id):
        directory = self.directory(run_id)
        raw = read_artifact(directory, "status.json") or {}
        available = [name for name in REQUIRED if self.artifact(directory, name) is not None]
        with self.lock:
            process = self.processes.get(run_id)
            progress = self.progress.get(run_id)
        running = process is not None and process.poll() is None
        state = raw.get("status")
        if running:
            state = "running"
        elif state in {"completed", "completed_with_errors"}:
            state = ("succeeded" if state == "completed" else "partial_failure") if len(available) == len(REQUIRED) else "incomplete"
        elif state != "failed":
            state = "failed" if process is not None and process.returncode else "incomplete"
        return {"caseId": CASE_ID, "runId": run_id, "status": state,
                "backendStatus": raw.get("status"), "errorType": raw.get("error_type"),
                "progress": progress, "available": available,
                "missing": [name for name in REQUIRED if name not in available],
                "stages": read_artifact(directory, "stages.json"),
                "durationSeconds": raw.get("duration_seconds"),
                "failedAssessments": raw.get("failed_assessments"),
                "partialAssessments": raw.get("partial_assessments"),
                "failedSimulationUsers": raw.get("failed_simulation_users")}

    def result(self, run_id):
        directory = self.directory(run_id)
        load = lambda name: self.artifact(directory, name)
        config = load("config.json") or {}
        simulation = load("simulation.json")
        states = load("final_states.json") or (simulation or {}).get("final_user_states", {})
        initial = load("initial_users.json")
        stages = {}
        for stage in STAGES:
            rows = load(stage + ".json")
            complete = rows is not None
            if rows is None:
                rows = read_artifact(directory, stage + ".jsonl") if not (directory / "reference_link.json").exists() else None
            stages[stage] = {"source": "llm_measurement", "complete": complete,
                             "rows": [public_assessment(row) for row in rows] if rows is not None else None}
        tag_mode = config.get("partition_method") == "tags"
        return {**self.status(run_id), "title": TITLE, "source": "recspreadsim", "ageVerified": False,
                "configuration": {key: config.get(key) for key in CONFIG_FIELDS},
                "stageLabels": {"real_before": "无事件 tag 组测评" if tag_mode else "真实前测",
                                "real_after": "含事件 tag 组测评" if tag_mode else "真实后测",
                                "simulated_after": "模拟表达及最终心智测评"},
                "cohort": load("cohort.json"),
                "population": [{"userKey": row["id"], "initialState": row.get("state_text") or None,
                                "stateText": states.get(row["id"], {}).get("state_text") or None,
                                "stateUpdates": states.get(row["id"], {}).get("state_updates", []),
                                "errors": [public_error(e) for e in states.get(row["id"], {}).get("simulation_errors", [])]}
                               for row in initial] if initial is not None else None,
                "seeds": {"source": "observed", "rows": load("seeds.json")},
                "expressions": {"source": "simulated", "rows": load("generated_expressions.jsonl")},
                "timeline": simulation.get("timeline") if simulation else None,
                "assessments": stages, "comparison": load("comparison.jsonl"),
                "summary": load("summary.json"),
                "unavailable": ["逐步量表轨迹", "社会关系网络", "治理方案对照"]}

    def start(self, body):
        # The current UI has no compatible numeric controls; use reviewed server config.
        if not isinstance(body, dict) or body:
            raise ResearchError(400, "当前入口只接受空对象；实验参数由服务端案例配置提供")
        if self.reference is None or not (self.reference / "reference.json").is_file():
            raise ResearchError(409, "Reference not prepared; explicitly run --stage prepare-reference and set RECSPREADSIM_REFERENCE")
        if not self.reference.is_relative_to((self.root / "references").resolve()):
            raise ResearchError(400, "Reference must be within recspreadsim/references")
        from recspreadsim.weibo_event_case import load_reference, compatible_reference
        load_reference(self.reference, ("config.json", "real_before.json", "real_before_inputs.json", "seeds.json"))
        compatible_reference(self.reference)
        if not os.environ.get("OPENAI_API_KEY"):
            raise ResearchError(503, "服务端尚未设置 OPENAI_API_KEY")
        with self.lock:
            if any(p.poll() is None for p in self.processes.values()):
                raise ResearchError(409, "已有研究任务运行中")
            run_id = "qingxinjing_" + uuid.uuid4().hex
            directory = safe_path(self.runs, run_id)
            directory.mkdir(parents=True)
            # The runner requires an empty directory; ownership is held in memory until exit.
            env = os.environ.copy()
            env["PYTHONPATH"] = str(self.root / "src") + os.pathsep + env.get("PYTHONPATH", "")
            command = [sys.executable, "-X", "utf8", "-B", "-m", "recspreadsim.weibo_event_case",
                       "--config", str(self.config_path), "--data-dir", str(self.root / "dataset" / "export"),
                       "--metrics", str(self.root / "dataset" / "metric.json"),
                       "--stage", "run", "--reference", str(self.reference), "--run-label", run_id, "--output", str(directory)]
            try:
                process = subprocess.Popen(command, cwd=self.workspace, env=env, stdout=subprocess.PIPE,
                                           stderr=subprocess.STDOUT, text=True, encoding="utf-8",
                                           creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
            except OSError:
                raise ResearchError(503, "无法启动研究进程")
            self.processes[run_id] = process
            self.progress[run_id] = {"message": "任务启动", "stage": "starting"}
        threading.Thread(target=self._watch, args=(run_id, directory, process), daemon=True).start()
        return {"caseId": CASE_ID, "runId": run_id, "status": "running"}

    def _watch(self, run_id, directory, process):
        # Expose only known progress counters, never raw prompts, provider errors or credentials.
        for line in process.stdout:
            match = re.search(r"(真实前组测评|模拟后测评|真实后组测评) (\d+)/(\d+)", line)
            message = None
            if match:
                message = {"stage": match[1], "completed": int(match[2]), "total": int(match[3])}
            elif "Step " in line or "步 " in line or "自我更新" in line:
                message = {"stage": "simulation", "message": "模拟运行中"}
            if message:
                with self.lock:
                    self.progress[run_id] = message
        process.wait()
        process.stdout.close()
        (directory / "research_request.json").write_text(json.dumps({"caseId": CASE_ID, "runId": run_id}), encoding="utf-8")
        with self.lock:
            self.progress[run_id] = {"stage": "finished", "exitCode": process.returncode}
