#!/usr/bin/env python3
"""Offline MatrAIx-Persona-8B -> SOCIUS / socialsim adapter.

Translates MatrAIx persona records (either decoded attribute dicts from
`generate_dev_personas.py` YAML/JSON or 4-bit nibble-packed rows paired with
`persona_codes.schema.json` from `MatrAIx_Persona_1M`) into the `socialsim`
`users.jsonl` schema without modifying CFPS or Jiangxi schemas.

License separation:
- Adapter logic & MatrAIx codebase (`MatrAIx-ai/MatrAIx-Persona-8B`): MIT.
- Public 1M dataset (`MatrAIx2026/MatrAIx_Persona_1M`): `matraix-research-only`
  (non-commercial research restriction). Every adapted record carries explicit
  `source_metadata.license_boundary` so code and dataset provenance stay separate.

No paid LLM APIs are called, and missing/unknown attributes are preserved as
`None` (null) rather than fabricated.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple


GENDER_MAP = {
    "male": "男",
    "man": "男",
    "female": "女",
    "woman": "女",
    "non_binary": "非二元",
    "other": "其他",
}

URBAN_MAP = {
    "urban": "城镇",
    "suburban": "城郊",
    "rural": "乡村",
}


def decode_nibble_row(
    attributes_bytes: bytes,
    null_bitmap: bytes,
    schema_columns: List[Dict[str, Any]],
) -> Dict[str, Optional[str]]:
    """Decode MatrAIx 4-bit low-nibble-first packed attributes + null_bitmap."""
    decoded: Dict[str, Optional[str]] = {}
    for idx, col in enumerate(schema_columns):
        name = col["name"]
        byte_idx = idx // 8
        bit_idx = idx % 8
        is_null = bool(
            byte_idx < len(null_bitmap) and (null_bitmap[byte_idx] & (1 << bit_idx))
        )
        if is_null:
            decoded[name] = None
            continue
        pack_idx = idx // 2
        if pack_idx >= len(attributes_bytes):
            decoded[name] = None
            continue
        byte_val = attributes_bytes[pack_idx]
        code = (byte_val & 0x0F) if (idx % 2 == 0) else ((byte_val >> 4) & 0x0F)
        values = col.get("values") or []
        decoded[name] = values[code] if 0 <= code < len(values) else None
    return decoded


def check_persona_consistency(attrs: Dict[str, Optional[str]]) -> List[str]:
    """Lightweight logical consistency checker inspired by persona_consistency.py.

    Returns explicit human-readable violation logs without mutating attributes.
    """
    violations: List[str] = []
    age_bracket = attrs.get("age_bracket") or ""
    seniority = attrs.get("career_seniority") or ""
    education = attrs.get("education_level") or ""
    life_stage = attrs.get("life_stage") or ""

    if age_bracket in {"18-24", "under_18"} and seniority in {"executive", "c_suite", "senior_director"}:
        violations.append(f"age_seniority_conflict: age_bracket={age_bracket} vs career_seniority={seniority}")
    if age_bracket == "under_18" and education in {"doctorate", "phd", "masters"}:
        violations.append(f"age_education_conflict: age_bracket={age_bracket} vs education_level={education}")
    if age_bracket in {"18-24", "25-34"} and life_stage == "retired":
        violations.append(f"age_lifestage_conflict: age_bracket={age_bracket} vs life_stage={life_stage}")
    return violations


def adapt_matraix_record(
    record: Dict[str, Any],
    index: int = 1,
    license_boundary: str = "mit-code-synthetic",
) -> Tuple[Dict[str, Any], List[str]]:
    """Convert one decoded MatrAIx persona dict into a socialsim users.jsonl record."""
    attrs: Dict[str, Optional[str]] = record.get("attributes") or record
    violations = check_persona_consistency(attrs)

    raw_id = record.get("source_record_id") or record.get("persona_id") or f"MX-{index:04d}"
    user_id = f"MX-{raw_id}" if not str(raw_id).startswith("MX-") else str(raw_id)

    gender_raw = attrs.get("gender") or attrs.get("gender_identity")
    urban_raw = attrs.get("urbanicity")
    age_bracket = attrs.get("age_bracket")
    edu_raw = attrs.get("education_level")
    emp_raw = attrs.get("employment_status")
    region_raw = attrs.get("region")
    occ_raw = attrs.get("occupation_domain")

    demographic = {
        "性别": GENDER_MAP.get(str(gender_raw).lower(), gender_raw) if gender_raw else None,
        "年龄": None,  # MatrAIx uses categorical age_bracket; never fabricate exact integer age
        "年龄组": age_bracket,
        "受教育程度": edu_raw,
        "就业状态": emp_raw,
        "城乡属性": URBAN_MAP.get(str(urban_raw).lower(), urban_raw) if urban_raw else None,
        "地区": region_raw,
        "职业领域": occ_raw,
    }

    descriptions = record.get("descriptions")
    if isinstance(descriptions, list) and descriptions:
        profile = " ".join(str(x).strip() for x in descriptions if str(x).strip())
    elif isinstance(descriptions, str) and descriptions.strip():
        profile = descriptions.strip()
    else:
        # Synthetic skeleton has no free-text narrative; keep factual summary of known attributes only
        known_parts = [f"{k}={v}" for k, v in attrs.items() if v is not None][:8]
        profile = "MatrAIx 结构化属性骨架（无自然语言叙事）：" + "；".join(known_parts) if known_parts else ""

    populated = sum(1 for v in attrs.values() if v is not None)
    socialsim_user = {
        "user_id": user_id,
        "name": f"MatrAIx样本_{index:03d}",
        "role": "普通用户",
        "leader": False,
        "demographic": demographic,
        "profile": profile,
        "scenario_state": None,
        "initial_item_scores": {},
        "initial_item_descriptions": {},
        "source_metadata": {
            "adapter": "socius-matraix-adapter-v0.1",
            "upstream_repo": "MatrAIx-ai/MatrAIx-Persona-8B",
            "upstream_source": record.get("source") or "synthetic",
            "source_record_id": raw_id,
            "license_boundary": license_boundary,
            "populated_attribute_count": populated,
            "consistency_violations": violations,
            "raw_attributes_preserved": {k: v for k, v in attrs.items() if v is not None},
        },
    }
    return socialsim_user, violations


def run_self_test() -> int:
    mini_schema = [
        {"name": "age_bracket", "values": ["18-24", "25-34", "35-44", "45-54"]},
        {"name": "gender", "values": ["female", "male", "non_binary"]},
        {"name": "urbanicity", "values": ["urban", "suburban", "rural"]},
        {"name": "education_level", "values": ["high_school", "bachelors", "masters", "doctorate"]},
        {"name": "employment_status", "values": ["employed", "student", "unemployed"]},
        {"name": "career_seniority", "values": ["entry", "mid", "senior", "executive"]},
    ]
    # Pack 6 attributes into 3 bytes (low nibble = even idx, high nibble = odd idx):
    # idx0=1 (25-34), idx1=0 (female) -> 0x01
    # idx2=0 (urban), idx3=1 (bachelors) -> 0x10
    # idx4=0 (employed), idx5=NULL (bit 5 set in null_bitmap) -> 0x00
    packed = bytes([0x01, 0x10, 0x00])
    null_bm = bytes([1 << 5])
    decoded = decode_nibble_row(packed, null_bm, mini_schema)
    assert decoded["age_bracket"] == "25-34", decoded
    assert decoded["gender"] == "female", decoded
    assert decoded["urbanicity"] == "urban", decoded
    assert decoded["education_level"] == "bachelors", decoded
    assert decoded["employment_status"] == "employed", decoded
    assert decoded["career_seniority"] is None, decoded

    valid_user, v_ok = adapt_matraix_record(
        {"source": "synthetic", "source_record_id": "dev-0001", "attributes": decoded},
        index=1,
        license_boundary="mit-code-synthetic",
    )
    assert v_ok == [], v_ok
    assert valid_user["demographic"]["性别"] == "女"
    assert valid_user["demographic"]["年龄"] is None  # never fabricated
    assert valid_user["demographic"]["年龄组"] == "25-34"
    assert valid_user["source_metadata"]["license_boundary"] == "mit-code-synthetic"

    # Contradictory record check
    bad_attrs = {
        "age_bracket": "18-24",
        "gender": "male",
        "career_seniority": "executive",
        "life_stage": "retired",
    }
    _, v_bad = adapt_matraix_record(
        {"source": "synthetic", "source_record_id": "bad-0002", "attributes": bad_attrs},
        index=2,
    )
    assert len(v_bad) == 2, v_bad

    print(
        "MATRAIX_ADAPTER_SELF_TEST_OK",
        json.dumps(
            {
                "decoded_valid_user_id": valid_user["user_id"],
                "preserved_null_age": valid_user["demographic"]["年龄"] is None,
                "consistency_violations_caught": len(v_bad),
            },
            ensure_ascii=False,
        ),
    )
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Offline MatrAIx -> SOCIUS persona adapter")
    parser.add_argument("--self-test", action="store_true", help="Run offline unit verification")
    parser.add_argument("--input", type=Path, help="Input JSONL of decoded MatrAIx records")
    parser.add_argument("--output", type=Path, help="Output socialsim users.jsonl")
    parser.add_argument(
        "--license-boundary",
        default="mit-code-synthetic",
        choices=["mit-code-synthetic", "matraix-research-only"],
        help="Explicit license provenance tag",
    )
    args = parser.parse_args()

    if args.self_test:
        return run_self_test()
    if not args.input or not args.output:
        parser.error("Provide --self-test or both --input and --output")

    adapted = []
    violation_count = 0
    with args.input.open("r", encoding="utf-8") as fin:
        for i, line in enumerate(fin, start=1):
            line = line.strip()
            if not line:
                continue
            rec = json.loads(line)
            user, violations = adapt_matraix_record(rec, index=i, license_boundary=args.license_boundary)
            violation_count += len(violations)
            adapted.append(user)

    args.output.parent.mkdir(parents=True, exist_ok=True)
    with args.output.open("w", encoding="utf-8") as fout:
        for user in adapted:
            fout.write(json.dumps(user, ensure_ascii=False) + "\n")
    print(f"Adapted {len(adapted)} records -> {args.output} (consistency violations flagged: {violation_count})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
