"""筛选 SocioVerse 经济样本，并按原地域文件分别保存。"""

from __future__ import annotations

import argparse
import json
import statistics
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Iterable, Sequence


ALIASES = {
    "gender": {
        "a": "a", "male": "a", "男": "a",
        "b": "b", "female": "b", "女": "b",
    },
    "age": {
        "a": "a", "underage": "a", "0_18": "a", "未成年": "a",
        "b": "b", "young": "b", "young_adult": "b", "19_35": "b", "青年": "b",
        "c": "c", "middle_age_and_elder": "c", "36+": "c", "中老年": "c",
    },
    "education": {
        "a": "a", "high_school_and_below": "a", "高中及以下": "a",
        "b": "b", "undergraduate_and_above": "b", "本科及以上": "b",
    },
    "consumption": {
        "a": "a", "low": "a", "低": "a",
        "b": "b", "medium": "b", "中": "b",
        "c": "c", "high": "c", "高": "c",
    },
}

CATEGORY_FIELDS = {
    "gender": "GENDER",
    "age": "AGE",
    "education": "Education",
    "consumption": "Level of Consumption",
}


@dataclass
class FilterCriteria:
    gender: str | Iterable[str] | None = None
    age: str | Iterable[str] | None = None
    education: str | Iterable[str] | None = None
    consumption: str | Iterable[str] | None = None
    min_influence: float | None = None
    max_influence: float | None = None
    min_income: float | None = None
    max_income: float | None = None
    min_spending: float | None = None
    max_spending: float | None = None
    min_text_length: int | None = None
    max_text_length: int | None = None
    income_aggregation: str = "mean"
    spending_aggregation: str = "mean"

    def __post_init__(self) -> None:
        for name in CATEGORY_FIELDS:
            setattr(self, name, _normalize_values(name, getattr(self, name)))


@dataclass
class FilterSummary:
    scanned: int
    matched: int
    source_files: int
    output_path: str


def _normalize_values(name: str, values: str | Iterable[str] | None) -> tuple[str, ...]:
    if values is None:
        return ()
    if isinstance(values, str):
        values = [values]
    result = []
    for value in values:
        key = value.strip().lower().replace("-", "_").replace(" ", "_")
        result.append(ALIASES[name][key])
    return tuple(dict.fromkeys(result))


def _in_range(value: float, lower: float | None, upper: float | None) -> bool:
    return (lower is None or value >= lower) and (upper is None or value <= upper)


def _array_in_range(
    values: list[float],
    lower: float | None,
    upper: float | None,
    aggregation: str,
) -> bool:
    if aggregation == "any":
        return any(_in_range(value, lower, upper) for value in values)
    if aggregation == "all":
        return all(_in_range(value, lower, upper) for value in values)
    functions = {
        "mean": statistics.fmean,
        "median": statistics.median,
        "min": min,
        "max": max,
    }
    return _in_range(functions[aggregation](values), lower, upper)


def matches_criteria(record: dict[str, Any], criteria: FilterCriteria) -> bool:
    demographic = record["demographic_label"]

    for name, json_key in CATEGORY_FIELDS.items():
        selected = getattr(criteria, name)
        if selected and demographic[json_key] not in selected:
            return False

    if not _in_range(record["influence"], criteria.min_influence, criteria.max_influence):
        return False
    if not _array_in_range(
        demographic["income"],
        criteria.min_income,
        criteria.max_income,
        criteria.income_aggregation,
    ):
        return False
    if not _array_in_range(
        demographic["spending"],
        criteria.min_spending,
        criteria.max_spending,
        criteria.spending_aggregation,
    ):
        return False

    text_length = len(record["clean_extracted_texts"])
    return _in_range(text_length, criteria.min_text_length, criteria.max_text_length)


def filter_records(
    records: Iterable[dict[str, Any]], criteria: FilterCriteria
) -> list[dict[str, Any]]:
    return [record for record in records if matches_criteria(record, criteria)]


def filter_path(
    input_path: str | Path,
    output_path: str | Path,
    criteria: FilterCriteria,
) -> FilterSummary:
    source = Path(input_path)
    output = Path(output_path)
    files = [source] if source.is_file() else sorted(source.glob("*.json"))
    output.mkdir(parents=True, exist_ok=True)

    scanned = 0
    matched = 0
    for file_path in files:
        with file_path.open("r", encoding="utf-8-sig") as handle:
            records = json.load(handle)
        filtered = filter_records(records, criteria)
        scanned += len(records)
        matched += len(filtered)
        with (output / file_path.name).open("w", encoding="utf-8") as handle:
            json.dump(filtered, handle, ensure_ascii=False, indent=4)

    return FilterSummary(scanned, matched, len(files), str(output))


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="筛选 SocioVerse 经济样本并按地域文件保存")
    parser.add_argument("--input", type=Path, default=Path("SocioVerse/sample_pool_eco"))
    parser.add_argument("--output", type=Path, required=True, help="输出目录")
    parser.add_argument("--gender", nargs="+")
    parser.add_argument("--age", nargs="+")
    parser.add_argument("--education", nargs="+")
    parser.add_argument("--consumption", nargs="+")
    parser.add_argument("--min-influence", type=float)
    parser.add_argument("--max-influence", type=float)
    parser.add_argument("--min-income", type=float)
    parser.add_argument("--max-income", type=float)
    parser.add_argument("--min-spending", type=float)
    parser.add_argument("--max-spending", type=float)
    parser.add_argument("--min-text-length", "--min-clean-extracted-texts-len", type=int)
    parser.add_argument("--max-text-length", "--max-clean-extracted-texts-len", type=int)
    parser.add_argument(
        "--income-aggregation",
        choices=("mean", "median", "min", "max", "any", "all"),
        default="mean",
    )
    parser.add_argument(
        "--spending-aggregation",
        choices=("mean", "median", "min", "max", "any", "all"),
        default="mean",
    )
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    criteria = FilterCriteria(
        gender=args.gender,
        age=args.age,
        education=args.education,
        consumption=args.consumption,
        min_influence=args.min_influence,
        max_influence=args.max_influence,
        min_income=args.min_income,
        max_income=args.max_income,
        min_spending=args.min_spending,
        max_spending=args.max_spending,
        min_text_length=args.min_text_length,
        max_text_length=args.max_text_length,
        income_aggregation=args.income_aggregation,
        spending_aggregation=args.spending_aggregation,
    )
    summary = filter_path(args.input, args.output, criteria)
    print(
        f"筛选完成：扫描 {summary.scanned} 条，命中 {summary.matched} 条，"
        f"按 {summary.source_files} 个地域文件保存至 {summary.output_path}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
