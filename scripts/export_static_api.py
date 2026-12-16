"""Export the read-only /api/v1 responses to static JSON for pure-static hosting (Vercel).

The source bundles (research-demo2-round3/derived/*_historical.json) and the local
sample profiles stay out of Git. This script freezes the anonymized responses the
frontend needs into socius-observatory/web/static-api/, which is committed and
mapped to /api/v1/* by vercel.json rewrites.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / 'socius-observatory'))

import serve  # noqa: E402
from socialsim.platform import RunService  # noqa: E402

OUT = ROOT / 'socius-observatory' / 'web' / 'static-api'


def write(rel: str, payload) -> None:
    target = OUT / rel
    target.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(payload, ensure_ascii=False, separators=(',', ':'))
    target.write_text(text, encoding='utf-8')
    print(f'{rel}: {target.stat().st_size / 1024:.1f} KiB')


def main() -> None:
    store = serve.HistoricalArchiveStore(serve.DERIVED)
    write('historical/cases.json', store.list_cases())
    for case_id, _title, _question in serve.CASE_SPECS:
        bundle = store._bundle(case_id)
        if not bundle:
            continue
        write(f'historical/{case_id}/summary.json', store.summary(case_id))
        write(f'historical/{case_id}/comparison.json', store.comparison(case_id))
        for run in bundle.get('runs') or []:
            group_id = run.get('groupId') or run.get('id')
            if group_id:
                write(f'historical/{case_id}/run/{group_id}.json', store.run_group(case_id, group_id))
    write('samples.json', store.sample_pools(ROOT))
    write('scales.json', serve.load_scales_catalog(ROOT))
    runtime = serve.inspect_runtime_status(ROOT)
    runtime.update(
        live_llm_execution_enabled=False,
        python_engine_available=False,
        has_backend_api_key=False,
        api_key_source='none',
    )
    write('runtime/status.json', runtime)
    service = RunService(ROOT, ROOT / 'socius-observatory' / 'web')
    write('catalog.json', service.catalog())


if __name__ == '__main__':
    main()
