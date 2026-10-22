import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { validatePersonaStudy, buildPersonaTask, buildPersonaEvidence, matchesPersonaPrompt, personaPrompt } from './persona-case.js';
import { validateCaseSnapshot } from './case-snapshot.js';
const read = file => JSON.parse(fs.readFileSync(new URL(file,import.meta.url),'utf8'));
const study = read('data/persona-study.json'), observed = read('data/event-study.json');
const snapshot = () => ({schemaVersion:1,task:buildPersonaTask(study),evidence:buildPersonaEvidence(observed,study),story:null,ui:{view:'run',selectedCapital:0,selectedScheme:0,selectedQuestion:0,personaView:{runId:'profile',participantId:'A',round:1,question:0}},prompt:'有画像与无画像对照',artifacts:{}});
test('paired run snapshot validates and round-trips without changing records',()=>{
  const before=JSON.stringify(study);validatePersonaStudy(study,observed);const s=snapshot();assert.deepEqual(validateCaseSnapshot(JSON.parse(JSON.stringify(s))),s);assert.equal(JSON.stringify(study),before);
});
for(const [name,change] of [
  ['participant raw identity',s=>s.participants[0].id='1746175952'],
  ['invented age',s=>s.participants[0].age=22],
  ['invented score',s=>s.quality.numericStateFieldsUnchanged=false],
  ['forged completion',s=>s.runs[1].status='complete'],
  ['missing common round',s=>s.runs[1].expressions.pop()],
  ['forged aggregate',s=>s.runs[0].summary.stateCount=73],
  ['broken previous state',s=>s.runs[0].participants[0].updates[1].previousState='invented'],
  ['invalid stimulus',s=>s.runs[0].expressions[0].stimulusId='S9'],
  ['unlabelled synthetic news',s=>s.stimuli[0].sourceType='real_news'],
  ['unequal common window',s=>s.comparison.expressionRounds=[1,12]]
])test(`reject ${name}`,()=>{const bad=structuredClone(study);change(bad);assert.throws(()=>validatePersonaStudy(bad,observed));});
test('snapshot never routes persona outputs into another case model',()=>{
  const s=snapshot();s.task.modelId='event-observation';assert.throws(()=>validateCaseSnapshot(s));
  const x=snapshot();x.ui.personaView.round=13;assert.throws(()=>validateCaseSnapshot(x));
});
test('natural configuration identifies the imported runs, not generic events',()=>{
  assert.equal(matchesPersonaPrompt('使用 persona_profile 与 persona_control'),true);
  assert.equal(matchesPersonaPrompt('比较有画像和无画像'),false);
  assert.equal(matchesPersonaPrompt('比较有画像和无画像',{eventContext:true}),true);
  assert.equal(matchesPersonaPrompt('当前案例增加一个有画像与无画像的对照',{eventContext:true}),true);
  assert.equal(matchesPersonaPrompt('演唱会争议，比较有画像和无画像'),true);
  assert.equal(matchesPersonaPrompt(personaPrompt(study)),true);
  assert.equal(matchesPersonaPrompt('载入 persona_profile.zip 和 persona_control.zip'),true);
  assert.equal(matchesPersonaPrompt('观察演唱会事件'),false);
});
for(const prompt of [
  '不要使用 persona，我要创建全新的求职案例',
  '新案例：校园环保，使用 persona 画像构造虚拟青年',
  '新案例：校园环保，比较有画像和无画像',
  '新案例：校园环保，使用 persona_profile.zip 和 persona_control.zip',
  '比较有画像和无画像的求职案例',
  '比较运动习惯人群的有画像与无画像',
  '不需要有画像和无画像对照，只观察演唱会事件',
  '不用 persona_profile.zip 和 persona_control.zip',
  '换个案例，比较有画像和无画像',
  '载入 otherpersona_profiledata 和 otherpersona_controldata'
])test(`unrelated or negated configuration is not substituted: ${prompt}`,()=>{
  assert.equal(matchesPersonaPrompt(prompt),false);
  assert.equal(matchesPersonaPrompt(prompt,{eventContext:true}),false);
});
for(const [name,change] of [
  ['same source account for different people',s=>s.participants[1].sourceAccountId=s.participants[0].sourceAccountId],
  ['source linkage person count',s=>s.source.linkage.matchedParticipants=50],
  ['source linkage annotation count',s=>s.source.linkage.annotationRecordsForParticipants=710],
  ['source linkage selection count',s=>s.source.linkage.selectedObservationAccounts=51],
  ['source per-person counts with unchanged total',s=>{s.participants[0].sourceAnnotationCount++;s.participants[1].sourceAnnotationCount--;}],
  ['source observation identity',s=>s.source.observationStudyId='other-observation'],
  ['source input row count',s=>s.source.files[0].rows=999],
  ['source input duplicate manifest',s=>s.source.files[1]=structuredClone(s.source.files[0])],
  ['source archive duplicate run',s=>s.source.archives[1].run='profile'],
  ['source archive path',s=>s.source.archives[0].file='/private/source/persona_profile.zip'],
  ['summary distinct text count',s=>s.runs[0].summary.distinctTextCount=999],
  ['summary duplicate count',s=>s.runs[0].summary.duplicateCount=999],
  ['summary duplicate rate',s=>s.runs[0].summary.duplicateRate=0.99],
  ['summary target count',s=>s.runs[0].summary.targetCounts[0].count=99],
  ['summary target duplication',s=>s.runs[0].summary.targetCounts[1].stimulusId='S1'],
  ['summary pending count',s=>s.runs[1].summary.pendingCount=0],
  ['comparison participant count',s=>s.comparison.pairedParticipants=11],
  ['comparison distinct count',s=>s.comparison.runs[0].distinctTextCount=999],
  ['comparison duplicate count',s=>s.comparison.runs[0].duplicateCount=999],
  ['comparison duplicate rate',s=>s.comparison.runs[0].duplicateRate=0],
  ['comparison target count',s=>s.comparison.runs[0].targetCounts[3].count=126],
  ['comparison state count',s=>s.comparison.runs[0].stateCount=72],
  ['comparison run duplication',s=>s.comparison.runs[1].runId='profile'],
  ['quality numeric field substitution',s=>s.quality.numericFields[0]='happiness'],
  ['quality note not text',s=>s.quality.notes[0]={private:'value'}],
  ['source line duplication',s=>s.runs[0].expressions[1].sourceLine=1],
  ['source line beyond imported file',s=>s.runs[0].expressions[1].sourceLine=9999]
])test(`reject mismatched derived data: ${name}`,()=>{const bad=structuredClone(study);change(bad);assert.throws(()=>validatePersonaStudy(bad,observed));});
const locations = [
  ['root',s=>s],['source',s=>s.source],['source manifest',s=>s.source.files[0]],
  ['source archive',s=>s.source.archives[0]],['linkage',s=>s.source.linkage],
  ['participant',s=>s.participants[0]],['indicator',s=>s.participants[0].indicators[0]],
  ['stimulus',s=>s.stimuli[0]],['run',s=>s.runs[0]],['expression',s=>s.runs[0].expressions[0]],
  ['run participant',s=>s.runs[0].participants[0]],['state',s=>s.runs[0].participants[0].updates[0]],
  ['error',s=>s.runs[1].participants[0].errors[0]],['summary',s=>s.runs[0].summary],
  ['summary target',s=>s.runs[0].summary.targetCounts[0]],['comparison',s=>s.comparison],
  ['comparison run',s=>s.comparison.runs[0]],['comparison target',s=>s.comparison.runs[0].targetCounts[0]],
  ['quality',s=>s.quality]
];
for(const [name,locate] of locations)test(`reject unknown fields before JSON export: ${name}`,()=>{
  const bad=structuredClone(study);locate(bad).rawAccountId='TEST_PRIVATE_ACCOUNT_ID';
  assert.throws(()=>validatePersonaStudy(bad,observed),/未知字段/);
});
test('a maximum round does not prove the full completed expression grid',()=>{
  const bad=structuredClone(study),run=bad.runs[0];
  run.expressions=run.expressions.filter(e=>e.round!==12||e.participantId==='A');
  const distinct=new Set(run.expressions.map(e=>e.textHash)).size;
  run.summary.expressionCount=run.expressions.length;run.summary.distinctTextCount=distinct;
  run.summary.duplicateCount=run.expressions.length-distinct;
  run.summary.duplicateRate=run.summary.duplicateCount/run.expressions.length;
  for(const t of run.summary.targetCounts)t.count=run.expressions.filter(e=>e.stimulusId===t.stimulusId).length;
  bad.source.files.find(f=>f.run==='profile'&&f.file==='generated_expressions.jsonl').rows=run.expressions.length;
  assert.equal(run.summary.maxExpressionRound,12);
  assert.equal(run.status,'complete');
  assert.throws(()=>validatePersonaStudy(bad,observed),/不完整的运行/);
});
