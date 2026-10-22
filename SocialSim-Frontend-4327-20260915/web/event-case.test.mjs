import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  EVENT_MODEL, EVENT_CASE_ID, EVENT_STUDY_ID, validateEventStudy,
  buildEventTask, buildEventEvidence, eventPrompt, eventPromptWarnings,
  matchesEventPrompt,
} from './event-case.js';
import { validateCaseSnapshot, validateEvidencePackage } from './case-snapshot.js';

// Only the anonymized local dataset and the preserved fictional case are read.
// These tests never reopen the original social-media export or invoke runStory.
const study = JSON.parse(readFileSync(new URL('./data/event-study.json', import.meta.url), 'utf8'));
const bundled = JSON.parse(readFileSync(new URL('./bundled-case.json', import.meta.url), 'utf8'));
const clone = value => structuredClone(value);
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const eventSnapshot = () => {
  const data = clone(study), prompt = eventPrompt(data);
  return {
    schemaVersion: 1, task: buildEventTask(data, prompt),
    evidence: buildEventEvidence(data), story: null, prompt,
    ui: {
      view: 'home', selectedCapital: 0, selectedScheme: 0,
      selectedQuestion: 0, dataDraft: null, overview: 'population',
      eventView: { dayIndex: 0, question: 0, accountId: null, groupId: 'all' },
    },
    artifacts: {},
  };
};
const recordIndex = data => new Map(data.records.map(record => [record.id, record]));

test('actual anonymized study validates without mutation and uses observed populations', () => {
  const candidate = clone(study), before = digest(candidate);
  assert.equal(validateEventStudy(candidate), candidate);
  assert.equal(digest(candidate), before);
  assert.equal(candidate.id, EVENT_STUDY_ID);
  assert.deepEqual(candidate.counts, {
    eventPosts: 1632, comments: 7229, eventRecords: 8861,
    allAccounts: 6791, groupedAccounts: 5609, crossGroupAccounts: 148,
    selectedAccounts: 50, selectedEventRecords: 280,
    historyPosts: 1402, historyAccounts: 28,
    annotationRecords: 1682, annotatedRecords: 0,
  });
  assert.equal(candidate.records.length, 10263);
  assert.equal(candidate.daily.length, 10);
  assert.equal(candidate.annotation.selectedWithHistory, 28);
  assert.equal(candidate.annotation.selectedWithoutHistory, 22);
  assert.equal(candidate.quality.sourceComplete, false);
});

test('supplied topics overlap and comments retain parent-thread context', () => {
  const records = recordIndex(study), events = study.records.filter(r => !r.history);
  assert.deepEqual(study.groups.map(g => g.id), ['event_discussion', 'official_response']);
  assert.equal(events.filter(r => r.groups.length > 1).length, 105);
  assert.equal(events.filter(r => !r.groups.length).length, 1829);
  assert.equal(study.accounts.filter(a => a.groups.length > 1).length, 148);
  assert.equal(study.accounts.filter(a => a.groups.length).length, 5609);
  for (const group of study.groups) {
    const rows = events.filter(r => r.groups.includes(group.id));
    assert.equal(group.records, rows.length);
    assert.equal(group.accounts, new Set(rows.map(r => r.accountId)).size);
  }
  for (const comment of events.filter(r => r.kind === 'comment')) {
    const post = records.get(comment.postId);
    assert.equal(post.kind, 'post');
    assert.deepEqual(comment.groups, post.groups);
    assert.ok(comment.at >= post.at);
    if (comment.rootCommentId) {
      const root = records.get(comment.rootCommentId);
      assert.equal(root.kind, 'comment');
      assert.equal(root.postId, comment.postId);
      assert.ok(comment.at >= root.at);
    }
  }
});

test('event evidence and task save with null story and default observation position', () => {
  const snapshot = eventSnapshot(), before = digest(snapshot);
  assert.equal(snapshot.task.modelId, EVENT_MODEL);
  assert.equal(snapshot.task.caseId, EVENT_CASE_ID);
  assert.equal(snapshot.task.dataMode, 'observed_events');
  assert.deepEqual(snapshot.task.scenarios, []);
  assert.equal(snapshot.story, null);
  assert.equal(validateEvidencePackage(snapshot.evidence), snapshot.evidence);
  assert.equal(validateCaseSnapshot(snapshot), snapshot);
  assert.equal(digest(snapshot), before);
  assert.deepEqual(snapshot.evidence.derived_changes, []);
  assert.equal(snapshot.evidence.sources.length, 8);
  assert.deepEqual(snapshot.evidence.observations.map(row => [row.id, row.value]), [
    ['event_posts', 1632], ['comments', 7229], ['event_accounts', 6791],
    ['selected_accounts', 50], ['history_posts', 1402], ['annotation_records', 1682],
  ]);
});

test('omitted optional event view remains omitted rather than generating a result', () => {
  const snapshot = eventSnapshot();
  delete snapshot.ui.eventView;
  const before = digest(snapshot);
  assert.doesNotThrow(() => validateCaseSnapshot(snapshot));
  assert.equal(digest(snapshot), before);
  assert.equal(snapshot.story, null);
  assert.equal(snapshot.ui.eventView, undefined);
});

test('case-version JSON round trip preserves nulls, all event metadata, and display state', () => {
  const snapshot = eventSnapshot();
  snapshot.ui.eventView = {
    dayIndex: 9, question: 5,
    accountId: study.accounts.find(a => a.selected).id,
    groupId: 'official_response',
  };
  snapshot.artifacts = { eventMarkdown: '本地观察说明，标注尚未完成。' };
  const version = {
    format: 'youthmind-case-version', schemaVersion: 1,
    caseId: 'case-local-regression', versionId: 'ver-local-regression',
    versionNumber: 1, baseVersionId: null, createdAt: '2026-09-14T12:00:00Z',
    title: snapshot.task.name, description: '测试用内存版本',
    checksum: digest(snapshot), snapshot,
  };
  const reloaded = JSON.parse(JSON.stringify(version));
  assert.equal(validateCaseSnapshot(reloaded.snapshot), reloaded.snapshot);
  assert.deepEqual(reloaded, version);
  assert.equal(digest(reloaded.snapshot), version.checksum);
  assert.equal(reloaded.snapshot.story, null);
  assert.equal(reloaded.snapshot.evidence.eventStudy.records[0].rootCommentId, null);
});

test('requests for psychology, causal effects, or fourteen days cannot alter observed data', () => {
  const prompt = '案例名称：新的观察标题。要求1000名青年模拟14天心理评分，预测治理效果与因果。';
  const before = digest(study), task = buildEventTask(study, prompt);
  assert.equal(task.name, '新的观察标题');
  assert.equal(task.modelId, EVENT_MODEL);
  assert.equal(task.dataMode, 'observed_events');
  assert.deepEqual(task.scenarios, []);
  assert.equal(task.storyParams, undefined);
  assert.equal(task.results, undefined);
  assert.equal(digest(study), before);
  assert.equal(study.daily.length, 10);
  assert.equal(study.counts.allAccounts, 6791);
  const warnings = eventPromptWarnings(prompt).join('\n');
  assert.match(warnings, /不会自动生成/);
  assert.match(warnings, /不会改写真实记录/);
  const snapshot = eventSnapshot();
  snapshot.task = task;
  snapshot.prompt = prompt;
  assert.doesNotThrow(() => validateCaseSnapshot(snapshot));
  assert.equal(snapshot.story, null);
});

test('event keyword detection does not classify an unrelated job-support prompt', () => {
  assert.equal(matchesEventPrompt('赴港演唱会事件讨论资料'), true);
  assert.equal(matchesEventPrompt('分析 export 目录'), true);
  assert.equal(matchesEventPrompt('求职受挫后的信息接触与社会支持'), false);
});

test('packaged observed records and accounts expose only the approved metadata fields', () => {
  const recordFields = ['id','kind','accountId','at','postId','rootCommentId','groups','history','truncated','timePrecision','source'].sort();
  const accountFields = ['id','groups','selected','posts','comments','activeDays','historyPosts','firstAt','lastAt'].sort();
  for (const r of study.records) {
    assert.deepEqual(Object.keys(r).sort(), recordFields);
    assert.match(r.id, /^[PCH]\d{5}$/);
    assert.match(r.accountId, /^A\d{4}$/);
    assert.deepEqual(Object.keys(r.source).sort(), ['file','row']);
    assert.ok(r.source.row >= 2);
  }
  for (const a of study.accounts) {
    assert.deepEqual(Object.keys(a).sort(), accountFields);
    assert.match(a.id, /^A\d{4}$/);
  }
  assert.doesNotMatch(JSON.stringify(study), /https?:\/\/|\/Users\/|"(?:user_id|user_key|screen_name|text|text_html|raw_path|url)"\s*:/);
});

for (const [name, mutate] of [
  ['old story attached to event task', s => { s.story = clone(bundled.snapshot.story); }],
  ['old model pointed at event evidence', s => { s.task.modelId = 'job-support-story'; }],
  ['event task pointed at old evidence', s => { s.evidence = clone(bundled.snapshot.evidence); }],
  ['unobserved event scenarios', s => { s.task.scenarios = [{name:'假定干预'}]; }],
  ['invalid observation day', s => { s.ui.eventView.dayIndex = 10; }],
  ['unknown anonymous selected account', s => { s.ui.eventView.accountId = 'A999999'; }],
  ['unknown topic group', s => { s.ui.eventView.groupId = 'invented-stance'; }],
  ['out-of-range observation question', s => { s.ui.eventView.question = 6; }],
]) {
  test(`${name} is rejected without altering the candidate`, () => {
    const candidate = eventSnapshot();
    mutate(candidate);
    const before = digest(candidate);
    assert.throws(() => validateCaseSnapshot(candidate));
    assert.equal(digest(candidate), before);
  });
}

test('preserved sixty-person story remains valid and unchanged alongside the event adapter', () => {
  const saved = clone(bundled.snapshot), before = digest(saved);
  assert.doesNotThrow(() => validateCaseSnapshot(saved));
  assert.equal(digest(saved), before);
  assert.equal(saved.story.snapshot.population.length, 60);
  assert.equal(digest(saved.story.snapshot), '395fe11461d82d955ef79333c0a1a5d0043dbc9ebc861374707bbe073246066a');
  assert.equal(saved.evidence.eventStudy, undefined);
});

// Import boundaries must reject these changes even when packaged source data
// passed the Python build checks. JSON imports can bypass that build step.
for (const [name, mutate] of [
  ['wrong event schema version', s => { s.schemaVersion = 99; }],
  ['duplicate record alias', s => { s.records[1].id = s.records[0].id; }],
  ['unknown record account', s => { s.records[0].accountId = 'A999999'; }],
  ['history counted as current event', s => { s.records[0].history = false; }],
  ['invented completed annotations', s => { s.annotation.completed = 1; s.counts.annotatedRecords = 1; }],
  ['non-local record identifier', s => { s.records[0].id = 'source-private-id'; }],
  ['raw post text injected into metadata', s => { s.records[0].text = 'PRIVATE_TEXT_SENTINEL'; }],
  ['raw author name injected into metadata', s => { s.accounts[0].screen_name = 'PRIVATE_NAME_SENTINEL'; }],
  ['personal URL injected into provenance', s => { s.records[0].source.url = 'https://example.invalid/private-author'; }],
  ['nested author name hidden in time precision', s => { s.records[0].timePrecision = {screen_name:'PRIVATE_NAME_SENTINEL'}; }],
  ['nested source identity hidden in truncation flag', s => { s.records[0].truncated = {user_id:'PRIVATE_ID_SENTINEL'}; }],
  ['invented individual emotion score', s => { s.accounts[0].emotion = 75; }],
  ['comment parent points to another comment', s => { const rows=s.records.filter(r=>r.kind==='comment'); rows[0].postId=rows[1].id; }],
  ['root comment points to a post', s => { s.records.find(r=>r.rootCommentId).rootCommentId=s.records.find(r=>r.kind==='post').id; }],
  ['root comment points across post threads', s => { const r=s.records.find(r=>r.rootCommentId);r.rootCommentId=s.records.find(other=>other.kind==='comment'&&other.postId!==r.postId).id; }],
  ['account post summary disagrees with records', s => { s.accounts[0].posts++; }],
  ['topic record summary disagrees with records', s => { s.groups[0].records++; }],
  ['duplicate topic metadata entry', s => { s.groups.push(clone(s.groups[0])); }],
  ['grouped account headline disagrees with records', s => { s.counts.groupedAccounts++; }],
  ['daily unique accounts disagree with records', s => { s.daily[0].accounts++; }],
  ['daily topic accounts disagree with records', s => { s.daily[0].byGroup.event_discussion.accounts++; }],
  ['annotation total disagrees with selected records', s => { s.annotation.total++; }],
]) {
  test(`import rejects ${name}`, () => {
    const candidate = clone(study);
    mutate(candidate);
    const before = digest(candidate);
    assert.throws(() => validateEventStudy(candidate));
    assert.equal(digest(candidate), before);
  });
}

test('event evidence observation cannot contradict its embedded event study', () => {
  const candidate = eventSnapshot();
  candidate.evidence.observations.find(row => row.id === 'event_posts').value++;
  assert.throws(() => validateCaseSnapshot(candidate));
});
