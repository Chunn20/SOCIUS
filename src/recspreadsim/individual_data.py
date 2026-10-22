"""Lossless local input adapters for individual expression assessment."""
from __future__ import annotations

import csv
import json
from pathlib import Path
from typing import Any


def serialize_person(information: Any) -> str:
    """Keep a supplied description unchanged, or serialize all structured fields."""
    if isinstance(information, str):
        return information
    return json.dumps(information, ensure_ascii=False, indent=2, allow_nan=False)


def _read_records(path: Path) -> list[dict[str, Any]]:
    with path.open(encoding="utf-8-sig", newline="") as stream:
        if path.suffix.lower() == ".csv":
            records = list(csv.DictReader(stream))
        elif path.suffix.lower() == ".jsonl":
            records = [json.loads(line) for line in stream if line.strip()]
        else:
            payload = json.load(stream)
            records = payload if isinstance(payload, list) else [payload]
    if not all(isinstance(record, dict) for record in records):
        raise ValueError(f"Expected individual objects in {path}")
    return records


def _group_export(files: list[Path]) -> list[dict[str, str]]:
    people: dict[str, dict[str, list[dict[str, Any]]]] = {}
    for path in files:
        for record in _read_records(path):
            person_id = record["user_key"]
            if not isinstance(person_id, str) or not person_id.strip():
                raise ValueError(f"Missing user_key in {path}")
            people.setdefault(person_id, {}).setdefault(path.name, []).append(record)
    return [
        {"person_id": person_id, "description": serialize_person({"sources": sources})}
        for person_id, sources in people.items()
    ]


def _json_files(path: Path) -> list[Path]:
    return sorted(file for file in path.rglob("*.json")
                  if "__MACOSX" not in file.parts and not file.name.startswith("._"))


def load_people(path: str | Path) -> list[dict[str, str]]:
    """Read JSON/JSONL individuals, province arrays, or a complete export directory.

    No text is shortened. Repeated export representations remain source-labelled.
    Files and people have stable input order. Malformed records fail explicitly.
    """
    # ponytail: eager loading holds the full dataset in RAM; use streaming if it outgrows memory.
    path = Path(path)
    if path.is_dir() and (path.name == "wangluoxintai" or (path / "data" / "data").is_dir()):
        path = path / "data" / "data"
        if not path.is_dir():
            raise FileNotFoundError(path)
    weibo_directory = path.is_dir() and path.name == "data" and path.parent.name == "data"
    if path.is_dir() and not weibo_directory and (path / "users.csv").is_file():
        required = ["users.csv", "timeline.jsonl", "posts.csv", "comments.csv"]
        for name in required:
            if not (path / name).is_file():
                raise FileNotFoundError(path / name)
        optional = ["annotation_input.jsonl", "cross_group_users.csv"]
        files = [path / name for name in required + optional if (path / name).is_file()]
        return _group_export(files)
    if path.is_file() and path.name in {
        "users.csv", "timeline.jsonl", "posts.csv", "comments.csv",
        "annotation_input.jsonl", "cross_group_users.csv",
    }:
        return _group_export([path])
    if path.is_file() and path.suffix.lower() == ".txt":
        return [{"person_id": path.stem, "description": path.read_text(encoding="utf-8-sig")}]
    files = _json_files(path) if path.is_dir() else [path]
    if weibo_directory:
        files = [file for file in files if file.parent == path]
    if not files:
        raise ValueError(f"No individual JSON files in {path}")
    people = []
    for file in files:
        if file.suffix.lower() not in {".json", ".jsonl"}:
            raise ValueError(f"Unsupported individual file: {file}")
        for record in _read_records(file):
            if "person_id" in record:
                person_id = record["person_id"]
            elif isinstance(record.get("user"), dict):
                person_id = record["user"]["id"]
            else:
                person_id = record["id"]
            if isinstance(person_id, bool) or not isinstance(person_id, (str, int)) or not str(person_id).strip():
                raise ValueError(f"Invalid person ID in {file}")
            # Only the explicit two-field input envelope is already aggregated.
            information = record["description"] if set(record) == {"person_id", "description"} else record
            if set(record) == {"person_id", "description"} and not isinstance(information, str):
                raise ValueError(f"description must be a string in {file}")
            people.append({"person_id": str(person_id), "description": serialize_person(information)})
    ids = [person["person_id"] for person in people]
    if len(ids) != len(set(ids)):
        raise ValueError("Duplicate person IDs in input; aggregate their records explicitly")
    return people
