"""Resolve archived provenance paths without rewriting signed manifests."""
from pathlib import Path

from .core import read_json, require


def resolve_source(path, directory):
    directory = Path(directory).resolve()
    mapping_file = directory / 'source_path_map.json'
    if mapping_file.is_file():
        mapping = read_json(mapping_file)
        require(mapping.get('schema_version') == 1, '来源路径映射版本无效')
        relative = mapping['files'].get(str(path))
        if relative is not None:
            candidate = (directory / relative).resolve()
            require(candidate.is_relative_to(directory), '来源映射不能越出数据目录')
            require(candidate.is_file(), '缺少仓内来源副本：' + relative)
            return candidate
    candidate = Path(path)
    return candidate if candidate.is_absolute() else directory / candidate
