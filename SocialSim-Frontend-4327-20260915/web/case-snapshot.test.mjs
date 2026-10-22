import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { validateCaseSnapshot, validateEvidencePackage, emptyEvidence } from './case-snapshot.js';

// This suite reads the already packaged result. It never calls runStory or
// rebuilds bundled-case.json, so it can detect accidental restoration changes.
const bundled = JSON.parse(readFileSync(new URL('./bundled-case.json', import.meta.url), 'utf8'));
const fixture = () => structuredClone(bundled.snapshot);
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const empty = () => ({ schemaVersion: 1, task: null, evidence: emptyEvidence(), story: null,
  ui: { view: 'config', selectedCapital: 0, selectedScheme: 0, selectedQuestion: 0, dataDraft: null }, prompt: '', artifacts: {} });

test('packaged complete fixture validates without altering its metadata, evidence, logs, or reports', () => {
  const snapshot = fixture(), before = digest(snapshot);
  assert.equal(validateCaseSnapshot(snapshot), snapshot);
  assert.equal(digest(snapshot), before);
  assert.equal(snapshot.evidence.observations.length, 23);
  assert.equal(snapshot.evidence.derived_changes.length, 8);
  assert.equal(snapshot.story.snapshot.population.length, 60);
  assert.equal(snapshot.story.snapshot.scenarios.reduce((sum, scenario) => sum + scenario.frames.reduce((count, frame) => count + frame.agents.length, 0), 0), 2700);
  assert.deepEqual(snapshot.story.snapshot.scenarios.map(s => s.frames.at(-1).meanControl), [53.6376, 55.176933, 53.939]);
  assert.equal(digest(snapshot.story.snapshot), '395fe11461d82d955ef79333c0a1a5d0043dbc9ebc861374707bbe073246066a');
  assert.ok(snapshot.artifacts.observedMarkdown && snapshot.artifacts.storyMarkdown && snapshot.artifacts.talkTrack.length);
});

test('null-task empty case is valid and contains no borrowed results or source records', () => {
  const snapshot = empty();
  assert.equal(validateCaseSnapshot(snapshot), snapshot);
  assert.equal(snapshot.story, null);
  assert.deepEqual(snapshot.evidence.observations, []);
  assert.deepEqual(snapshot.evidence.sources, []);
  assert.deepEqual(snapshot.artifacts, {});
  const second = emptyEvidence();
  snapshot.evidence.observations.push({ id: 'local edit' });
  assert.deepEqual(second.observations, []);
});

test('configured new research can be saved without a compatible model or invented process', () => {
  const snapshot = empty();
  snapshot.task = { caseId: snapshot.evidence.case_id, name: '新的研究问题', rawPrompt: '群体与基线：待确认', scenarios: [], modelId: 'unconfigured', sections: ['待确认'] };
  snapshot.prompt = snapshot.task.rawPrompt;
  assert.doesNotThrow(() => validateCaseSnapshot(snapshot));
  assert.equal(snapshot.story, null);
  snapshot.story = fixture().story;
  assert.throws(() => validateCaseSnapshot(snapshot), /未适配|模型/);
});

test('supported but not-yet-run case preserves parameters without producing a snapshot', () => {
  const snapshot = fixture();
  snapshot.story = null;
  snapshot.artifacts = { observedMarkdown: snapshot.artifacts.observedMarkdown };
  assert.doesNotThrow(() => validateCaseSnapshot(snapshot));
  assert.equal(snapshot.story, null);
  assert.equal(snapshot.task.storyParams.humanSlots, 3);
});

test('validation and JSON round-trip preserve both null and zero observations and arbitrary archived text', () => {
  const snapshot = empty();
  snapshot.evidence.sources = [{ id: 'source-1', title: '原始出处', url: 'https://example.org/source' }];
  snapshot.evidence.observations = [
    { id: 'rate', label: '比例', year: 2024, value: 0, unit: 'percent', source_id: 'source-1' },
    { id: 'rate', label: '比例', year: 2025, value: null, unit: 'percent', source_id: 'source-1' },
  ];
  snapshot.artifacts = { note: '保留原始文本，不运行 <script> 或修改内容。' };
  const reloaded = JSON.parse(JSON.stringify(snapshot));
  assert.doesNotThrow(() => validateCaseSnapshot(reloaded));
  assert.deepEqual(reloaded, snapshot);
  assert.equal(reloaded.evidence.observations[0].value, 0);
  assert.equal(reloaded.evidence.observations[1].value, null);
});

test('unsupported historical model versions fail without being relabelled or recomputed', () => {
  const snapshot = fixture();
  snapshot.story.version = snapshot.story.snapshot.version = 'job-support-story-1.1.1';
  const before = digest(snapshot);
  assert.throws(() => validateCaseSnapshot(snapshot), /版本/);
  assert.equal(digest(snapshot), before);
});

for (const [name, mutate] of [
  ['unknown schema', s => { s.schemaVersion = 999; }],
  ['missing task', s => { delete s.task; }],
  ['missing evidence', s => { delete s.evidence; }],
  ['unknown route', s => { s.ui.view = 'other'; }],
  ['nonstring prompt', s => { s.prompt = {}; }],
  ['mismatched task/evidence ID', s => { s.task.caseId = 'not-this-evidence'; }],
  ['missing source reference', s => { s.evidence.observations[0].source_id = 'unknown'; }],
  ['duplicate observation', s => { s.evidence.observations.push({ ...s.evidence.observations[0] }); }],
  ['duplicate source', s => { s.evidence.sources.push({ ...s.evidence.sources[0] }); }],
  ['percent outside domain', s => { s.evidence.observations.find(o => o.unit === 'percent').value = 101; }],
  ['nonfinite evidence value', s => { s.evidence.observations[0].value = NaN; }],
  ['unsupported unit', s => { s.evidence.observations[0].unit = 'made-up'; }],
  ['inconsistent derived difference', s => { s.evidence.derived_changes[0].value = 999; }],
  ['missing scenario', s => { s.story.snapshot.scenarios.pop(); }],
  ['missing person frame', s => { s.story.snapshot.scenarios[0].frames[1].agents.pop(); }],
  ['unknown selected person', s => { s.story.person = 'unknown'; }],
  ['invalid selected day', s => { s.story.day = 15; }],
]) {
  test(`${name} is rejected without mutating the candidate`, () => {
    const candidate = fixture(); mutate(candidate);
    const before = digest(candidate);
    assert.throws(() => validateCaseSnapshot(candidate));
    assert.equal(digest(candidate), before);
  });
}

for (const url of ['javascript:ATTACK()', 'data:text/html,<script>ATTACK()</script>', '//untrusted.example/file']) {
  test(`unsafe source URL is rejected: ${url.split(':')[0]}`, () => {
    const evidence = fixture().evidence; evidence.sources[0].url = url;
    assert.throws(() => validateEvidencePackage(evidence), /链接/);
  });
}

test('JSON prototype keys, excessive nesting, and cycles cannot enter the case library', () => {
  for (const key of ['__proto__', 'prototype', 'constructor']) {
    const snapshot = empty();
    snapshot.artifacts = JSON.parse(`{"${key}":{"polluted":true}}`);
    assert.throws(() => validateCaseSnapshot(snapshot), /不安全/);
  }
  const deep = empty(); let current = deep.artifacts;
  for (let i = 0; i < 50; i++) current = current.child = {};
  assert.throws(() => validateCaseSnapshot(deep), /深|循环/);
  const cycle = empty(); cycle.artifacts.loop = cycle;
  assert.throws(() => validateCaseSnapshot(cycle));
  assert.equal({}.polluted, undefined);
});

test('HTML-event injection through a saved person identifier is rejected', () => {
  const snapshot = fixture(), attack = 'p02" onmouseover="ATTACK()';
  const replace = value => {
    for (const key of Object.keys(value)) {
      if (value[key] === 'p02') value[key] = attack;
      else if (value[key] && typeof value[key] === 'object') replace(value[key]);
    }
  };
  replace(snapshot.story);
  assert.throws(() => validateCaseSnapshot(snapshot), /编号|标识|不安全|格式/);
});

test('a derived change cannot reference missing observations', () => {
  const snapshot = fixture();
  snapshot.evidence.derived_changes = [{ id: 'not-present', year_from: 2015, year_to: 2025, value: 99 }];
  assert.throws(() => validateCaseSnapshot(snapshot), /差值|观测|引用/);
});

test('declared applied parameters must match the saved result parameters', () => {
  const snapshot = fixture();
  snapshot.task.storyParams.humanSlots = 8;
  assert.throws(() => validateCaseSnapshot(snapshot), /参数|配置|结果/);
});

test('saved numeric summaries cannot disagree with person logs', () => {
  const snapshot = fixture();
  snapshot.story.snapshot.scenarios[0].frames[1].meanControl = 99;
  assert.throws(() => validateCaseSnapshot(snapshot), /均|数值|日志|一致|汇总/);
});

test('invalid public-observation view selections are rejected before restoring the workspace', () => {
  const snapshot = fixture();
  snapshot.ui.selectedQuestion = {};
  assert.throws(() => validateCaseSnapshot(snapshot), /视图|选择|追问|状态/);
});

// Small controller boundary double: it exercises async response ordering and
// modal state but makes no claim about visual layout, actual disk durability,
// browser history implementation, or the Python service's own contracts.
function libraryHarness(options = {}) {
  const nodes = new Map(), docListeners = new Map();
  const node = () => ({ innerHTML: '', textContent: '', value: '', open: false, disabled: false,
    addEventListener(type, fn) { (this.listeners ||= new Map()).set(type, fn); },
    setAttribute() {}, append() {}, prepend() {}, focus() {}, showModal() { this.open = true; }, close() { this.open = false; }, click() {} });
  const get = selector => { if (!nodes.has(selector)) nodes.set(selector, node()); return nodes.get(selector); };
  let url = new URL('http://localhost:4325/'), current = fixture();
  const calls = { restores: [], requests: [], toasts: [], status: [], clear: 0 };
  const versions = Object.fromEntries(['A', 'B'].map((id, index) => [id, { caseId: `case-${id}`, versionId: `version-${id}`, versionNumber: index + 1, title: `案例${id}`, description: '', snapshot: fixture() }]));
  const list = () => ({ cases: Object.values(versions).map(v => ({ caseId: v.caseId, title: v.title, versions: [{ ...v, snapshot: undefined, createdAt: '2026-09-10T12:00:00Z', status: 'complete' }] })), active: { caseId: versions.A.caseId, versionId: versions.A.versionId } });
  const location = { get href() { return url.href; }, get hash() { return url.hash; } };
  const context = {
    document: { body: node(), createElement: node, querySelector: get, addEventListener(type, fn) { (docListeners.get(type) || (docListeners.set(type, []), docListeners.get(type))).push(fn); } },
    window: { addEventListener() {} }, location, URL, Blob, structuredClone,
    history: { pushState(_a, _b, next) { url = new URL(next, url); }, replaceState(_a, _b, next) { url = new URL(next, url); } },
    setTimeout() {},
    async fetch(path, settings) {
      const request = { path, method: settings.method, body: settings.body ? JSON.parse(settings.body) : undefined };
      calls.requests.push(request);
      const override = await options.respond?.(request, versions);
      const result = override ?? (path === '/api/cases' ? list() : path === '/api/active' ? {} : Object.values(versions).find(v => path.endsWith(v.versionId)));
      if (result instanceof Error) return { ok: false, status: 503, async json() { return { error: { message: result.message } }; } };
      return { ok: true, status: 200, async json() { return result; } };
    },
  };
  const source = readFileSync(new URL('./case-library.js', import.meta.url), 'utf8').replace(/export (async )?function/g, '$1function');
  vm.runInNewContext(`${source}\nglobalThis.makeLibrary=createCaseLibrary;`, context);
  const api = context.makeLibrary({ validate: validateCaseSnapshot, capture: () => structuredClone(current),
    restore(snapshot) { current = snapshot; calls.restores.push(digest(snapshot)); },
    clear() { current = empty(); calls.clear++; }, suggestTitle: () => '测试案例', toast: message => calls.toasts.push(message), onStatus: status => calls.status.push({ ...status }) });
  const click = async (attribute, value, extra = {}) => {
    const target = { dataset: { [attribute]: value, ...extra }, closest(selector) {
      const expected = attribute === 'libVersion' ? '[data-lib-version]' : '[data-lib]';
      return selector === expected ? this : null;
    } };
    for (const handler of docListeners.get('click') || []) await handler({ target });
  };
  return { api, calls, versions, nodes, get, current: () => current, url: () => url,
    setUrl(next) { url = new URL(next, url); },
    openVersion: id => click('libVersion', versions[id].versionId, { libCase: versions[id].caseId }),
    click: action => click('lib', action),
    async submit() { get('#cl-save-form').listeners.get('submit')({ preventDefault() {} }); await new Promise(setImmediate); },
  };
}

test('controller opens a validated fixed snapshot with stable case/version URL', async () => {
  const h = libraryHarness(); await h.api.init();
  assert.equal(h.api.getStatus().active.versionId, 'version-A');
  assert.equal(h.api.getStatus().dirty, false);
  assert.equal(h.current().story.snapshot.runId, bundled.snapshot.story.snapshot.runId);
  assert.equal(h.url().searchParams.get('version'), 'version-A');
  assert.equal(h.calls.requests.filter(r => r.method === 'POST').length, 0);
});

test('failed snapshot POST keeps the editing draft and never claims it was saved', async () => {
  const h = libraryHarness({ respond: request => request.method === 'POST' ? new Error('disk full') : undefined });
  await h.api.init(); h.api.markDirty();
  const save = h.api.save(); await h.submit();
  assert.equal(h.api.getStatus().dirty, true);
  assert.equal(h.api.getStatus().editing, true);
  assert.match(h.get('#cl-save-error').textContent, /disk full/);
  assert.equal(h.calls.toasts.some(text => text.includes('已保存到本机')), false);
  await h.click('cancel-save'); assert.equal(await save, false);
});

test('case switching is serialized and a second selection works after the pending load completes', async () => {
  let releaseA, delay = false, waiting;
  const ready = new Promise(resolve => { waiting = resolve; });
  const h = libraryHarness({ respond: (request, versions) => {
    if (delay && request.path.endsWith('version-A')) { waiting(); return new Promise(resolve => { releaseA = () => resolve(versions.A); }); }
  } });
  await h.api.init(); delay = true;
  const first = h.openVersion('A'); await ready;
  await h.openVersion('B');
  assert.equal(h.calls.requests.filter(request => request.path.endsWith('version-B')).length, 0);
  assert.equal(h.api.getStatus().active.versionId, 'version-A');
  releaseA(); await first;
  await h.openVersion('B');
  assert.equal(h.api.getStatus().active.versionId, 'version-B');
  assert.equal(h.url().searchParams.get('version'), 'version-B');
});

test('a malformed case cannot replace the active workspace or its URL', async () => {
  const h = libraryHarness({ respond: (request, versions) => {
    if (request.path.endsWith('version-B')) { const bad = structuredClone(versions.B); bad.snapshot.task.caseId = 'wrong-evidence'; return bad; }
  } });
  await h.api.init(); const before = digest(h.current()), url = h.url().href;
  await h.openVersion('B');
  assert.equal(digest(h.current()), before);
  assert.equal(h.url().href, url);
  assert.equal(h.api.getStatus().active.versionId, 'version-A');
  assert.equal(h.calls.requests.filter(r => r.path === '/api/active').length, 1);
  assert.match(h.calls.toasts.at(-1), /未切换/);
});

test('successful durable save is not reported as failed when list refresh alone fails', async () => {
  let committed = false;
  const h = libraryHarness({ respond: (request, versions) => {
    if (request.method === 'POST') { committed = true; return { ...versions.A, versionId: 'saved-version', versionNumber: 2, snapshot: request.body.snapshot }; }
    if (committed && request.path === '/api/cases') return new Error('list refresh unavailable');
  } });
  await h.api.init(); h.api.markDirty();
  const save = h.api.save(); await h.submit();
  assert.equal(await save, true);
  assert.equal(h.api.getStatus().active.versionId, 'saved-version');
  assert.equal(h.api.getStatus().editing, false);
  assert.equal(h.api.getStatus().dirty, false);
  assert.equal(h.get('#cl-save-error').textContent, '');
  assert.match(h.calls.toasts.at(-1), /已保存到本机/);
});

test('retry after active-pointer failure uses the already committed version, not a duplicate POST', async () => {
  let committed = false, failActive = true;
  const h = libraryHarness({ respond: (request, versions) => {
    if (request.method === 'POST') { committed = true; return { ...versions.A, versionId: 'saved-version', versionNumber: 2, snapshot: request.body.snapshot }; }
    if (committed && request.path === '/api/active' && failActive) { failActive = false; return new Error('active pointer failed'); }
  } });
  await h.api.init(); h.api.markDirty();
  const save = h.api.save(); await h.submit();
  assert.match(h.get('#cl-save-error').textContent, /文件已保存|版本.*保存/);
  assert.equal(h.api.getStatus().dirty, true);
  assert.equal(h.calls.toasts.some(text => text.includes('已保存到本机')), false);
  await h.submit(); assert.equal(await save, true);
  assert.equal(h.calls.requests.filter(r => r.method === 'POST').length, 1);
  assert.equal(h.api.getStatus().active.versionId, 'saved-version');
});

test('Escape cancels a pending install, so a later changed draft creates its own save', async () => {
  let posts = 0, failActive = true;
  const h = libraryHarness({ respond: (request, versions) => {
    if (request.method === 'POST') { posts++; return { ...versions.A, versionId: `saved-${posts}`, versionNumber: posts + 1, snapshot: request.body.snapshot }; }
    if (posts && request.path === '/api/active' && failActive) { failActive = false; return new Error('active pointer failed'); }
  } });
  await h.api.init(); h.api.markDirty();
  const first = h.api.save(); await h.submit();
  h.get('#cl-save').listeners.get('cancel')({ preventDefault() {} });
  assert.equal(await first, false);
  h.current().prompt = '取消之后继续修改的草稿'; h.api.markDirty();
  const next = h.api.save(); await h.submit();
  assert.equal(await next, true);
  assert.equal(posts, 2);
  assert.equal(h.current().prompt, '取消之后继续修改的草稿');
});

test('history entry without a saved-case ID restores the empty workspace', async () => {
  const h = libraryHarness(); await h.api.init();
  h.setUrl('/#config');
  assert.equal(await h.api.onPopState(), true);
  assert.equal(h.api.getStatus().active, null);
  assert.equal(h.current().task, null);
  assert.equal(h.current().story, null);
  assert.deepEqual(h.current().evidence.observations, []);
});
