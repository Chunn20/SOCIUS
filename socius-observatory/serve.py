"""Local third-round preview. The legacy research engine is an optional read-only source."""
import argparse
import errno
from http.client import HTTPConnection, HTTPException
from http.server import ThreadingHTTPServer
import json
from pathlib import Path
import subprocess
import sys
import threading

DEMO = Path(__file__).resolve().parent
WEB = DEMO / 'web'
DERIVED = DEMO.parent / 'research-demo2-round3' / 'derived'
STATIC_API = WEB / 'static-api'
sys.path.insert(0, str(WEB))
from server import PreviewHandler, CaseLibrary

CASE_SPECS = (
    ('jiangxi', '江西低保女孩赴港观演事件 · 官方通报时机实验', '官方通报发布时机（早通报、晚通报与无通报）如何影响公众的信息接触、来源引用、转发传播与讨论互动？'),
    ('employment', '青年求职困境与社会支持 · 2×2 因子模拟实验', '面对不同求职困境（技能不足 vs 岗位竞争），信息支持与情感支持如何影响求职困境青年与背景青年的互动及焦虑/效能感变化？'),
)
CASE_SPEC_MAP = {cid: (title, q) for cid, title, q in CASE_SPECS}
SUMMARY_TABLES = ('group_changes', 'paired_effects', 'elapsed_effects', 'activity_by_step', 'announcement_delivery')


class HistoricalArchiveStore:
    """Read-only, lazy-cached accessor for anonymized derived historical replay bundles."""

    def __init__(self, derived_dir: Path):
        self.dir = derived_dir
        self._lock = threading.Lock()
        self._bundles = {}

    def _manifest(self, case_id: str):
        p = self.dir / f'{case_id}_manifest.json'
        if not p.is_file():
            return None
        return json.loads(p.read_text(encoding='utf-8'))

    def _bundle(self, case_id: str):
        with self._lock:
            if case_id in self._bundles:
                return self._bundles[case_id]
        p = self.dir / f'{case_id}_historical.json'
        if not p.is_file():
            return None
        data = json.loads(p.read_text(encoding='utf-8'))
        # Only numerical engine settings and known material keys cross this boundary.
        for run in data.get('runs', []):
            gid = run.get('groupId')
            if case_id == 'jiangxi' and gid in ('none', 'early', 'late'):
                folder = 'case2_jiangxi/timing_full_20261105_01/' + gid
            elif case_id == 'employment' and gid in ('A_J01_INFO', 'B_J01_EMO', 'C_J02_INFO', 'D_J02_EMO'):
                folder = f'case1_employment/cfps_2x2/full/s101/{gid}/{gid}'
            else:
                continue
            path = DEMO.parent / 'archives' / folder / 'config.json'
            if not path.is_file():
                continue
            cfg = json.loads(path.read_text(encoding='utf-8'))
            if any(cfg.get(k) != run['config'].get(k) for k in ('seed','n_users','n_steps','recommendation','recommendation_count')):
                continue
            keys = ('popularity_weight','recency_weight','interest_weight','social_weight',
                    'candidate_count','memory_interval','enable_relation_updates')
            info = {k:cfg[k] for k in keys if isinstance(cfg.get(k), (int, float))}
            known = run['frames'][0]['state']['posts']
            info['materials'] = [pid for pid in cfg.get('intervention_post_ids', []) if pid in known]
            run['mechanism'] = info
        with self._lock:
            self._bundles[case_id] = data
        return data

    def list_cases(self):
        cases = []
        for case_id, title, question in CASE_SPECS:
            m = self._manifest(case_id)
            if not m:
                continue
            cases.append({
                'case_id': case_id,
                'title': title,
                'question': question,
                'mode': 'historical',
                'mode_label': '历史真实模型实验回放',
                'completeness_grade': m.get('completeness_grade', 'A'),
                'output_bytes': m.get('output_bytes', 0),
                'provenance': m.get('provenance', {}),
                'verification': m.get('verification'),
                'validation': m.get('validation'),
                'anonymization': m.get('anonymization'),
            })
        return {'cases': cases}

    def summary(self, case_id: str):
        b = self._bundle(case_id)
        if not b:
            return None
        comp = b.get('comparison')
        compact_comp = None
        if isinstance(comp, dict):
            tables = comp.get('tables') or {}
            compact_comp = {
                'pairing_check': comp.get('pairing_check'),
                'summary': comp.get('summary'),
                'calculations': comp.get('calculations'),
                'tables': {k: tables[k] for k in SUMMARY_TABLES if k in tables},
            }
        groups = [
            {
                'id': r.get('id'),
                'experimentId': r.get('experimentId'),
                'groupId': r.get('groupId'),
                'label': r.get('label'),
                'release': r.get('release'),
                'dilemma': r.get('dilemma'),
                'support': r.get('support'),
                'model': r.get('model'),
                'config': r.get('config'),
                'frame_count': len(r.get('frames') or []),
            }
            for r in (b.get('runs') or [])
        ]
        spec_title, spec_q = CASE_SPEC_MAP.get(case_id, (b.get('title', ''), b.get('question', '')))
        return {
            'schema_version': b.get('schema_version', 2),
            'case_id': b.get('case_id', case_id),
            'mode': 'historical',
            'mode_label': b.get('mode_label', '历史真实模型实验回放'),
            'title': spec_title or b.get('title', ''),
            'question': spec_q or b.get('question', ''),
            'provenance': b.get('provenance', {}),
            'scales': b.get('scales'),
            'verification': b.get('verification'),
            'validation': b.get('validation'),
            'analysis_summary': b.get('analysis_summary'),
            'comparison': compact_comp,
            'groups': groups,
        }

    def run_group(self, case_id: str, group_id: str):
        b = self._bundle(case_id)
        if not b:
            return None
        for r in (b.get('runs') or []):
            if r.get('groupId') == group_id or r.get('id') == group_id:
                return r
        return None

    def comparison(self, case_id: str):
        b = self._bundle(case_id)
        if not b:
            return None
        return {
            'case_id': case_id,
            'provenance': b.get('provenance', {}),
            'verification': b.get('verification'),
            'validation': b.get('validation'),
            'comparison': b.get('comparison'),
            'analysis_summary': b.get('analysis_summary'),
        }


    def sample_pools(self, project_root: Path):
        pools = []
        cfps_path = project_root / 'data' / 'case1_employment' / 'factorial' / 'full' / 'agents_J01.jsonl'
        if cfps_path.is_file():
            people = []
            with cfps_path.open('r', encoding='utf-8-sig') as f:
                for idx, line in enumerate(f):
                    line = line.strip()
                    if not line:
                        continue
                    r = json.loads(line)
                    d = r.get('demographic') or {}
                    sc = r.get('initial_item_scores') or {}
                    sc_desc = r.get('initial_item_descriptions') or {}
                    scenario = r.get('scenario_state') or {}
                    meta = r.get('source_metadata') or {}
                    people.append({
                        'user_id': r.get('user_id', f'SYN-{idx+1:04d}'),
                        'name': f"中国青年样本 {idx+1:03d}",
                        'source_id': 'cfps_youth',
                        'source_name': 'CFPS 2022 衍生中国青年人口',
                        'method_type': 'survey',
                        'method_label': '社会调查数据驱动',
                        'gender': d.get('性别'),
                        'age': d.get('年龄'),
                        'education': d.get('受教育程度') or d.get('最高学历'),
                        'employment': d.get('就业状态') or d.get('当前状态'),
                        'urban': d.get('城乡属性') or d.get('居住地类型'),
                        'role': '普通青年',
                        'leader': False,
                        'demographic': d,
                        'profile': scenario.get('prompt') or scenario.get('summary') or '',
                        'scenario_state': scenario if scenario else None,
                        'initial_item_scores': sc,
                        'initial_item_descriptions': sc_desc,
                        'provenance_note': '基于 CFPS 2022 青年人口统计边缘分布与跳题逻辑衍生合成；保留缺失项（如无工作者工作满意度为 null），不对应任何现实调查个体。',
                        'metadata_summary': {k: v for k, v in meta.items() if k in ('age_range', 'sampling_mode', 'income_rank_na', 'job_sat_na')},
                        'linked_case': 'employment',
                    })
            pools.append({
                'id': 'cfps_youth',
                'method_type': 'survey',
                'method_label': '社会调查数据驱动',
                'method_en': 'Survey-based Persona Modeling',
                'name': '中国青年人口（CFPS 2022 衍生）',
                'data_version': 'cfps2022-factorial-full-v1',
                'source_summary': '中国家庭追踪调查（CFPS 2022）统计分布',
                'modeling_logic': '依据全国代表性社会调查的人口边缘分布、跳题规则与 8 项社会心态基线衍生合成结构化青年画像，保留原始跳题缺失值（null）。',
                'schema_summary': '人口统计（性别、年龄、学历、城乡、就业状态）+ 8 项初始社会心态分值及释义 + 情境状态。',
                'linked_case': 'employment',
                'linked_case_label': '青年求职困境与社会支持 · 2×2 因子模拟实验',
                'people': people,
            })
        jx = self._bundle('jiangxi')
        if jx and jx.get('runs'):
            users = jx['runs'][0]['frames'][0]['state'].get('users') or {}
            people = []
            for uid, u in users.items():
                d = u.get('demographic') or {}
                people.append({
                    'user_id': uid,
                    'name': u.get('name', uid),
                    'source_id': 'jiangxi_anon',
                    'source_name': '公共事件参与者（微博行为脱敏）',
                    'method_type': 'behavior',
                    'method_label': '平台行为数据驱动',
                    'gender': d.get('性别'),
                    'age': d.get('年龄') if d.get('年龄') is not None else d.get('年龄组'),
                    'education': d.get('受教育程度'),
                    'employment': d.get('就业状态'),
                    'urban': d.get('城乡属性') or d.get('居住地类型'),
                    'role': u.get('role') or '普通用户',
                    'leader': bool(u.get('leader') or u.get('role') == '意见领袖'),
                    'demographic': d,
                    'profile': u.get('profile') or '',
                    'scenario_state': None,
                    'initial_item_scores': u.get('initial_item_scores') or {},
                    'initial_item_descriptions': {},
                    'provenance_note': '基于微博历史公开发言与行为特征归纳并经人工证据边界审阅与全量匿名映射（jx_01..jx_50）；原始账号、URL 与来源元数据已剥离，初始量表初值保留为 null。',
                    'metadata_summary': {'anonymized': True, 'id_pattern': 'jx_01..jx_50'},
                    'linked_case': 'jiangxi',
                })
            pools.append({
                'id': 'jiangxi_anon',
                'method_type': 'behavior',
                'method_label': '平台行为数据驱动',
                'method_en': 'Behavior-based Persona Modeling',
                'name': '公共事件参与者（微博行为脱敏）',
                'data_version': 'jiangxi-timing-20261105-anon-v1',
                'source_summary': '脱敏微博用户历史表达与行为轨迹',
                'modeling_logic': '从公共事件关联用户的历史表达中提炼语言风格、关注议题与角色定位，经年龄核验、证据边界审阅及全量匿名化后入库。',
                'schema_summary': '脱敏人口特征 + 完整自然语言背景画像 + 社区角色 + 13 项主量表空初值槽位（T0 独立施测）。',
                'linked_case': 'jiangxi',
                'linked_case_label': '江西公共事件 · 官方通报时机实验',
                'people': people,
            })
        return {
            'total_personas': sum(len(p['people']) for p in pools),
            'method_count': len(pools),
            'pools': pools,
        }


def load_scales_catalog(project_root: Path):
    specs = [
        (
            'job_likert_22',
            'metrics/job_likert_with_demographic.json',
            '青年就业、工作压力与经济心态量表（22 题）',
            '覆盖青年求职焦虑、职场环境评价、经济预期与社会支持相关态度测量。',
            'primary',
        ),
        (
            'dibao_likert_13',
            'metrics/dibao_likert_with_demographic.json',
            '公共议题、社会分配与网络互动主量表（13 题）',
            '覆盖社会分配公平感、消费观念、草根群体态度及网络暴力/动员倾向测量。',
            'primary',
        ),
        (
            'jiangxi_supplemental_4',
            'metrics/jiangxi_announcement.json',
            '信息核查与来源引用行为编码补充题（4 题）',
            '基于已执行发言与实际接触证据评估 FACT（事实区分）、WAIT（等待核查）、EVID（来源引用）与 ATTACK（攻击贬损），证据不足严格返回 null。',
            'supplemental',
        ),
    ]
    scales = []
    for sid, rel_path, title, summary, kind in specs:
        fp = project_root / rel_path
        if not fp.is_file():
            continue
        try:
            raw = json.loads(fp.read_text(encoding='utf-8'))
        except (OSError, json.JSONDecodeError):
            continue
        items = [
            {
                'name': it.get('name', ''),
                'item_id': it.get('item_id'),
                'nullable': bool(it.get('nullable', True)),
                'options_count': len(it.get('score') or {}),
            }
            for it in (raw.get('items') or [])
        ]
        scales.append({
            'id': sid,
            'kind': kind,
            'path': rel_path,
            'title': title,
            'summary': summary,
            'item_count': len(items),
            'demographic_fields': list((raw.get('demographic') or {}).keys()),
            'items': items,
        })
    return {'scales': scales}


def inspect_runtime_status(project_root: Path):
    import os
    key_source = 'none'
    if os.environ.get('OPENAI_API_KEY', '').strip():
        key_source = 'env'
    else:
        dotenv = project_root / '.env'
        if dotenv.is_file():
            try:
                for line in dotenv.read_text(encoding='utf-8').splitlines():
                    s = line.strip()
                    if s and not s.startswith('#') and '=' in s:
                        k, v = s.split('=', 1)
                        if k.strip() == 'OPENAI_API_KEY' and v.strip().strip('"\''):
                            key_source = 'dotenv'
                            break
            except OSError:
                pass
    defaults = {}
    cfg_file = project_root / 'configs/default.json'
    if cfg_file.is_file():
        try:
            d = json.loads(cfg_file.read_text(encoding='utf-8'))
            defaults = {
                'base_url': d.get('base_url', ''),
                'synthesis_model': d.get('synthesis_model', ''),
                'simulation_model': d.get('simulation_model', ''),
                'assessment_model': d.get('assessment_model'),
                'temperature': d.get('temperature', 0.7),
                'concurrency': d.get('concurrency', 3),
            }
        except (OSError, json.JSONDecodeError):
            pass
    return {
        'read_only_preview': True,
        'live_llm_execution_enabled': False,
        'python_engine_available': (project_root / 'socialsim/simulation.py').is_file(),
        'has_backend_api_key': key_source != 'none',
        'api_key_source': key_source,
        'engine_defaults': defaults,
        'engine_roles': [
            {'role': 'assistant', 'config_key': 'assistant_model', 'engine_support': 'planned_extension', 'note': '平台实验设计协同助手（当前本地模式采用离线结构化解析，不发起外部 API 请求）'},
            {'role': 'synthesis', 'config_key': 'synthesis_model', 'engine_support': 'native', 'note': '初始化合成与初始议题材料生成'},
            {'role': 'simulation', 'config_key': 'simulation_model', 'engine_support': 'native', 'note': 'Agent 行为决策、LLM 推荐重排与短期/长期记忆反思（当前引擎共用 simulation_model）'},
            {'role': 'assessment', 'config_key': 'assessment_model', 'engine_support': 'native', 'note': '独立心理与行为量表施测（留空时可跟随模拟模型或独立指定）'},
        ],
    }


class StaticApiArchiveStore:
    """Fallback read-only accessor backed by committed web/static-api/*.json for fresh clones."""

    def __init__(self, static_dir: Path):
        self.dir = static_dir

    def _read_json(self, *parts: str):
        p = self.dir.joinpath(*parts)
        if not p.is_file():
            return None
        try:
            return json.loads(p.read_text(encoding='utf-8'))
        except (OSError, json.JSONDecodeError):
            return None

    def list_cases(self):
        return self._read_json('historical', 'cases.json') or {'cases': []}

    def summary(self, case_id: str):
        return self._read_json('historical', case_id, 'summary.json')

    def comparison(self, case_id: str):
        return self._read_json('historical', case_id, 'comparison.json')

    def run_group(self, case_id: str, group_id: str):
        return self._read_json('historical', case_id, 'run', f'{group_id}.json')

    def sample_pools(self, _project_root: Path):
        return self._read_json('samples.json') or {'total_personas': 0, 'method_count': 0, 'pools': []}


class ResearchHandler(PreviewHandler):
    def _static(self, parts):
        return super()._static(parts or ['research.html'])

    def _dispatch(self):
        if self.command in {'GET', 'HEAD'}:
            parts = self._path()
            root = getattr(self.server, 'project_root', DEMO.parent)
            if parts == ['api', 'v1', 'scales']:
                data = load_scales_catalog(root)
                if not data.get('scales') and (STATIC_API / 'scales.json').is_file():
                    data = json.loads((STATIC_API / 'scales.json').read_text(encoding='utf-8'))
                return self._json(200, data)
            if parts == ['api', 'v1', 'runtime', 'status']:
                return self._json(200, inspect_runtime_status(root))
            if parts == ['api', 'v1', 'samples']:
                store = getattr(self.server, 'historical', None)
                data = store.sample_pools(root) if store is not None else {'pools': []}
                if not data.get('pools') and (STATIC_API / 'samples.json').is_file():
                    data = json.loads((STATIC_API / 'samples.json').read_text(encoding='utf-8'))
                return self._json(200, data)
            if parts[:3] == ['api', 'v1', 'historical']:
                store = getattr(self.server, 'historical', None)
                if store is None:
                    return self._json(404, {'error': {'code': 'historical_unavailable', 'message': '未找到历史归档数据目录。'}})
                tail = parts[3:]
                if tail == ['cases']:
                    return self._json(200, store.list_cases())
                if len(tail) == 2 and tail[1] == 'summary':
                    data = store.summary(tail[0])
                    if data is None:
                        return self._json(404, {'error': {'code': 'not_found', 'message': '未找到指定历史案例。'}})
                    return self._json(200, data)
                if len(tail) == 2 and tail[1] == 'comparison':
                    data = store.comparison(tail[0])
                    if data is None:
                        return self._json(404, {'error': {'code': 'not_found', 'message': '未找到指定历史案例对照数据。'}})
                    return self._json(200, data)
                if len(tail) == 3 and tail[1] == 'run':
                    data = store.run_group(tail[0], tail[2])
                    if data is None:
                        return self._json(404, {'error': {'code': 'not_found', 'message': '未找到指定实验组回放数据。'}})
                    return self._json(200, data)
                return self._json(404, {'error': {'code': 'not_found', 'message': '历史归档接口不存在。'}})
        return super()._dispatch()

    def _readonly(self):
        self._json(405, {'error': {'code': 'read_only_demo', 'message': '本 Demo 只提供本地研究和只读回放。'}})

    def _post_dispatch(self):
        parts = self._path()
        if parts == ['api', 'v1', 'preview', 'agent-input']:
            root = getattr(self.server, 'project_root', DEMO.parent)
            try:
                length = int(self.headers.get('Content-Length') or '0')
            except ValueError:
                return self._json(400, {'error': {'code': 'bad_request', 'message': '无效的请求长度。'}})
            if length <= 0 or length > 524288:
                return self._json(400, {'error': {'code': 'bad_request', 'message': '预览请求体需在 1B–512KB 之间。'}})
            try:
                body = json.loads(self.rfile.read(length).decode('utf-8'))
            except (OSError, UnicodeDecodeError, json.JSONDecodeError):
                return self._json(400, {'error': {'code': 'bad_json', 'message': '请求体不是合法 JSON。'}})
            if not isinstance(body, dict):
                return self._json(400, {'error': {'code': 'bad_json', 'message': '请求体须为 JSON 对象。'}})
            if str(root) not in sys.path:
                sys.path.insert(0, str(root))
            try:
                from socialsim.contracts import compile_agent_input_preview
                result = compile_agent_input_preview(body)
                return self._json(200, result)
            except Exception as exc:
                return self._json(500, {'error': {'code': 'preview_failed', 'message': f'输入预览编译失败: {type(exc).__name__}'}})
        return self._readonly()

    do_GET = _dispatch
    do_HEAD = _dispatch
    do_POST = _post_dispatch
    do_PUT = do_DELETE = do_PATCH = _readonly


def matching_preview(port):
    """Reuse only the same local preview. Never follow another service's redirects."""
    conn = HTTPConnection('127.0.0.1', port, timeout=2)
    try:
        for url, relative in [('/', 'research.html'), ('/research/app.mjs', 'research/app.mjs')]:
            expected = (WEB / relative).read_bytes()
            conn.request('GET', url)
            response = conn.getresponse()
            if response.status != 200 or response.read(len(expected) + 1) != expected:
                return False
            conn.close()
        return True
    except (OSError, HTTPException):
        return False
    finally:
        conn.close()


def open_preview(url):
    try:
        subprocess.run(['/usr/bin/open', url], check=True)
    except (OSError, subprocess.CalledProcessError):
        print(f'未能自动打开浏览器，请手动访问 {url}', flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=4344)
    parser.add_argument('--open-browser', action='store_true', help='在 macOS 默认浏览器打开本地预览')
    parser.add_argument('--project-root', type=Path, default=DEMO.parent)
    args = parser.parse_args()
    root = args.project_root.resolve()
    engine = None
    if (root / 'socialsim/platform.py').is_file():
        sys.path.insert(0, str(root))
        from socialsim.platform import RunService
        engine = RunService(root, WEB)
    if not 1 <= args.port <= 65535:
        parser.error('端口须在 1 到 65535 之间')
    url = f'http://127.0.0.1:{args.port}/'
    try:
        server = ThreadingHTTPServer(('127.0.0.1', args.port), ResearchHandler)
    except OSError as error:
        if error.errno != errno.EADDRINUSE:
            raise
        if args.open_browser and matching_preview(args.port):
            print(f'SOCIUS 已在运行，复用 {url}。停止服务请回到首次启动的终端按 Control+C。')
            open_preview(url)
            return
        parser.error(f'端口 {args.port} 已占用，请检查已有服务或用 --port 指定其他端口。')
    with server:
        server.root = WEB
        server.project_root = root
        server.engine = engine
        server.library = CaseLibrary(WEB, bootstrap=False)
        if DERIVED.is_dir() and any(DERIVED.glob('*_historical.json')):
            server.historical = HistoricalArchiveStore(DERIVED)
        elif STATIC_API.is_dir():
            server.historical = StaticApiArchiveStore(STATIC_API)
        else:
            server.historical = None
        print(f'SOCIUS Platform  {url}\n请保留此终端，按 Control+C 停止服务。', flush=True)
        if args.open_browser:
            open_preview(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print('\nSOCIUS 本地服务已停止。')


if __name__ == '__main__':
    main()
