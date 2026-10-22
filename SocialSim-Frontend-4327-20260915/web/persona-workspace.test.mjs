import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createPersonaWorkspace,normalizePersonaState,personaReport,buildPersonaBriefMarkdown} from './persona-workspace.js';

const study=JSON.parse(await readFile(new URL('./data/persona-study.json',import.meta.url),'utf8'));
const workspace=source=>createPersonaWorkspace({getEvidence:()=>({personaStudy:source||study}),getTask:()=>({name:'画像条件对照'})});

test('report recomputes common-window counts, not unequal run totals',()=>{
  const before=JSON.stringify(study),report=personaReport(study),[profile,control]=report.runs;
  assert.deepEqual(report.expressionRounds,[1,11]);
  assert.deepEqual(report.stateRounds,[2,4,6,8,10]);
  assert.equal(profile.expressionCount,144);assert.equal(control.expressionCount,132);
  assert.equal(profile.stateCount,72);assert.equal(control.stateCount,60);
  assert.equal(profile.common.expressionCount,132);assert.equal(control.common.expressionCount,132);
  assert.equal(profile.common.uniqueTexts,41);assert.equal(control.common.uniqueTexts,52);
  assert.equal(profile.common.repeatedBeyondFirst,91);assert.equal(control.common.repeatedBeyondFirst,80);
  assert.equal(profile.common.stateCount,60);assert.equal(control.common.stateCount,60);
  assert.deepEqual(profile.common.dominant,{id:'S4',title:study.stimuli[3].title,count:114});
  assert.deepEqual(control.common.dominant,{id:'S3',title:study.stimuli[2].title,count:115});
  assert.equal(control.errorCount,12);assert.equal(control.pendingCount,12);
  assert.equal(control.maxExpressionRound,11);assert.equal(control.maxStateRound,10);
  assert.equal(JSON.stringify(study),before);
});

test('literal duplication uses pre-redaction hashes rather than display text',()=>{
  const changed=structuredClone(study);
  for(const run of changed.runs)for(const row of run.expressions)row.text='匿名化后相同的显示文本';
  assert.deepEqual(personaReport(changed).runs.map(run=>run.common.uniqueTexts),[41,52]);
  changed.runs[0].expressions.filter(row=>row.round<=11).forEach(row=>row.textHash='same-raw-hash');
  assert.equal(personaReport(changed).runs[0].common.uniqueTexts,1);
  assert.equal(personaReport(changed).runs[0].common.repeatedBeyondFirst,131);
});

test('invalid saved filters are normalized but missing control round twelve remains selectable',()=>{
  assert.deepEqual(normalizePersonaState(study,{runId:'nope',participantId:'unknown',round:99,question:99}),{runId:'profile',participantId:'A',round:12,question:5});
  assert.deepEqual(normalizePersonaState(study,{runId:'control',participantId:'L',round:12,question:2}),{runId:'control',participantId:'L',round:12,question:2});
  assert.deepEqual(normalizePersonaState(study,{round:-2,question:-9}),{runId:'profile',participantId:'A',round:1,question:0});
  assert.deepEqual(normalizePersonaState(study,null),{runId:'profile',participantId:'A',round:1,question:0});
});

test('all six pages render independently with no old event/story selectors',()=>{
  const w=workspace();
  for(const view of ['config','agents','run','mindset','compare','results']){
    const html=w.render(view);
    assert.ok(html.includes('data-ps-workspace'));
    assert.ok(!/NaN|undefined/.test(html));
    assert.ok(!/data-ev-|data-action=|data-question=|data-group=/.test(html));
  }
  assert.equal(w.render('unknown'),'');
  assert.ok(createPersonaWorkspace({}).render('run').includes('尚未载入'));
  assert.ok(!/NaN|undefined/.test(JSON.stringify(personaReport({}))));
});

test('agent panel renders only twelve anonymous matched individuals, not invented demographics',()=>{
  const w=workspace(),html=w.render('agents');
  const ids=Array.from(html.matchAll(/data-ps-select-person="([^"]+)"/g),match=>match[1]);
  assert.deepEqual(ids,'ABCDEFGHIJKL'.split(''));
  assert.ok(html.includes('事件观察账户 A6095'));
  assert.ok(html.includes('7 项输入指标'));
  assert.ok(html.includes('不是心理分数'));
  assert.ok(html.includes('年龄 <b>未知</b>'));
  assert.ok(html.includes('职业 <b>未知</b>'));
  assert.ok(html.includes('地区 <b>未知</b>'));
  assert.ok(!/1746175952|1899841744/.test(html));
  w.restoreState({participantId:'L'});assert.ok(w.render('agents').includes('匿名个体 L'));
});

test('replay uses comment step plus one while state checkpoints keep original round numbers',()=>{
  const w=workspace();
  let html=w.render('run');
  assert.ok(html.includes('第 <b data-ps-round-label>1</b> / 12 轮'));
  assert.ok(html.includes('尚未到首个状态检查点'));
  assert.ok(html.includes('轮次不是天数'));
  assert.ok(html.includes('固定结果回放'));
  assert.ok(html.indexOf('data-ps-play')<html.indexOf('ps-process'));
  w.restoreState({runId:'profile',participantId:'A',round:2});html=w.render('run');
  assert.ok(html.includes('本轮新增的状态记录'));
  assert.ok(html.includes('data-ps-state="2"'));
  w.restoreState({runId:'profile',participantId:'A',round:3});html=w.render('run');
  assert.ok(html.includes('最近记录：第 2 轮 · 本轮未更新'));
});

test('control final missingness is an explicit error and never a fabricated result',()=>{
  const w=workspace();w.restoreState({runId:'control',participantId:'A',round:12});
  const run=w.render('run');
  assert.ok(run.includes('第 12 轮出现异常'));
  assert.ok(run.includes('本轮评论缺失'));
  assert.ok(run.includes('最近记录：第 10 轮 · 本轮未更新'));
  assert.ok(run.includes('data-ps-error'));
  const states=w.render('mindset');
  assert.ok(states.includes('第 12 轮状态缺失'));
  assert.ok(states.includes('不能用第 10 轮状态代替本轮结果'));
  assert.ok(states.includes('data-ps-state="12" data-ps-state-run="profile"'));
  assert.ok(!states.includes('data-ps-state="12" data-ps-state-run="control"'));
});

test('checkpoint display is discrete with labelled missingness and no psychological curves',()=>{
  const w=workspace();w.onNavigate('mindset');const html=w.render('mindset');
  assert.equal(w.getState().round,2);
  assert.equal((html.match(/data-ps-checkpoint="/g)||[]).length,12);
  assert.ok(html.includes('横向位置仅表示轮次'));
  assert.ok(html.includes('数值字段没有更新'));
  assert.ok(html.includes('0.5'));
  assert.ok(!/<svg|<canvas|掌控感最高|情绪评分/.test(html));
  assert.ok(html.includes('不会在检查点之间插值')===false); // Both groups have a real record at round two.
});

test('pre-rendering inactive pages never advances replay state; navigation refreshes the newly active view',()=>{
  let renders=0;const w=createPersonaWorkspace({getEvidence:()=>({personaStudy:study}),render:()=>renders++});
  for(const view of ['config','agents','run','mindset','compare','results'])w.render(view);
  assert.equal(w.getState().round,1);
  w.onNavigate('mindset');assert.equal(w.getState().round,2);assert.equal(renders,1);
  w.onNavigate('agents');assert.equal(renders,2);
  w.onNavigate(null);assert.equal(renders,2);
});

test('comparison names its denominators and avoids asserting causal or governance effectiveness',()=>{
  const html=workspace().render('compare');
  assert.ok(html.includes('共同表达轮次'));
  assert.ok(html.includes('不同文本 41'));
  assert.ok(html.includes('不同文本 52'));
  assert.ok(html.includes('首次以外重复 91'));
  assert.ok(html.includes('首次以外重复 80'));
  assert.ok(html.includes('68.9%'));assert.ok(html.includes('60.6%'));
  assert.ok(html.includes('S4 · 86.4%'));assert.ok(html.includes('S3 · 87.1%'));
  assert.ok(html.includes('不是“观点更丰富”'));
  assert.ok(html.includes('尚不能判断哪组更真实'));
  assert.ok(!/治理方案 A 最好|画像提升真实性|高风险比例下降/.test(html));
});

test('research report includes all ten requested sections and traceable source hashes',()=>{
  const text=buildPersonaBriefMarkdown(study,{name:'画像测试'});
  assert.equal((text.match(/^## /gm)||[]).length,10);
  assert.ok(text.includes('| 有画像 | 144 | 72 | 12 | 12 | 0 |'));
  assert.ok(text.includes('| 无画像 | 132 | 60 | 11 | 10 | 12 |'));
  assert.ok(text.includes('| 有画像 | 132 | 41 | 91 | 60 |'));
  assert.ok(text.includes('| 无画像 | 132 | 52 | 80 | 60 |'));
  assert.ok(text.includes(study.source.files[0].sha256));
  assert.ok(text.includes('有画像 / final_states.json'));
  assert.ok(text.includes('无画像 / final_states.json'));
  assert.ok(text.includes('不对应摘要'));
  assert.ok(text.includes('不会调用大模型重新推演'));
  assert.ok(text.includes('不是治理效果实验'));
  assert.ok(text.includes('身份串写'));
  assert.ok(!/1746175952|1899841744|source_file/.test(text));
});

test('all user/source-derived HTML is escaped, including profiles, comments and states',()=>{
  const unsafe=structuredClone(study),attack='<img src=x onerror=bad()>';
  unsafe.participants[0].profile=attack;
  unsafe.stimuli.forEach(row=>{row.title=attack;row.text=attack;});
  unsafe.runs.forEach(run=>{run.expressions.forEach(row=>row.text=attack);run.participants.forEach(p=>p.updates.forEach(row=>row.text=attack));});
  unsafe.source.files[0].file=attack;unsafe.source.limitations.push(attack);
  const w=workspace(unsafe);
  const html=['config','agents','run','mindset','compare','results'].map(view=>w.render(view)).join('');
  assert.ok(html.includes('&lt;img src=x onerror=bad()&gt;'));
  assert.ok(!html.includes(attack));
});

test('replay event lifecycle advances once, stops on navigation/hidden/end and removes listeners',()=>{
  const originalDocument=globalThis.document,originalSet=globalThis.setInterval,originalClear=globalThis.clearInterval;
  const handlers={},timers=new Map();let timerId=0,renders=0,changes=0;
  globalThis.document={hidden:false,addEventListener:(name,fn)=>handlers[name]=fn,removeEventListener:name=>delete handlers[name],querySelectorAll:()=>[]};
  globalThis.setInterval=fn=>{timers.set(++timerId,fn);return timerId;};globalThis.clearInterval=id=>timers.delete(id);
  const target={disabled:false,dataset:{},hasAttribute:key=>key==='data-ps-play'};target.closest=()=>target;
  try{
    const w=createPersonaWorkspace({getEvidence:()=>({personaStudy:study}),render:()=>renders++,onChange:()=>changes++});
    w.onNavigate('run');handlers.click({target});assert.equal(timers.size,1);
    [...timers.values()][0]();assert.equal(w.getState().round,2);
    w.onNavigate('agents');assert.equal(timers.size,0);
    w.onNavigate('run');handlers.click({target});globalThis.document.hidden=true;handlers.visibilitychange();assert.equal(timers.size,0);
    globalThis.document.hidden=false;w.restoreState({round:11,runId:'control'});w.onNavigate('run');handlers.click({target});[...timers.values()][0]();
    assert.equal(w.getState().round,12);assert.equal(timers.size,0);
    handlers.click({target});assert.equal(w.getState().round,1);assert.equal(timers.size,1);
    w.clear();assert.equal(timers.size,0);assert.deepEqual(w.getState(),{runId:'profile',participantId:'A',round:1,question:0});
    w.destroy();assert.equal(Object.keys(handlers).length,0);assert.ok(renders>0&&changes>0);
  }finally{globalThis.document=originalDocument;globalThis.setInterval=originalSet;globalThis.clearInterval=originalClear;}
});

test('delegated controls preserve paired selection and open escaped detailed evidence',()=>{
  const originalDocument=globalThis.document,handlers={};let detail=null;
  globalThis.document={addEventListener:(name,fn)=>handlers[name]=fn,removeEventListener:name=>delete handlers[name],querySelectorAll:()=>[]};
  const tap=(name,value,dataset={})=>{const target={disabled:false,dataset:{...dataset,[name.replace('data-','').replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]:value},hasAttribute:attribute=>attribute===name};target.closest=()=>target;handlers.click({target});};
  try{
    const w=createPersonaWorkspace({getEvidence:()=>({personaStudy:study}),detail:(title,html)=>detail={title,html}});
    tap('data-ps-select-person','F');tap('data-ps-run','control');
    assert.equal(w.getState().participantId,'F');assert.equal(w.getState().runId,'control');
    tap('data-ps-checkpoint','10',{psCheckpointRun:'profile'});assert.equal(w.getState().round,10);assert.equal(w.getState().runId,'profile');
    tap('data-ps-profile','');assert.ok(detail.title.includes('F'));assert.ok(detail.html.includes('不是已验证人格测量'));
    tap('data-ps-stimulus','S1');assert.ok(detail.html.includes('不是已验证新闻'));
    assert.ok(detail.title.includes('合成材料摘要'));
    assert.ok(detail.html.includes('不是实际输入模型的逐字原文'));
    assert.ok(detail.html.includes('对应源文件中的原始刺激全文，不对应本页摘要'));
    assert.ok(!detail.html.includes('查看已脱敏原文'));
    tap('data-ps-question','5');assert.equal(w.getState().question,5);
    assert.ok(w.render('results').includes('需要重新运行，再导入新版本'));
    w.destroy();
  }finally{globalThis.document=originalDocument;}
});

test('mobile CSS keeps 44px controls, stacked evidence, semantic missingness and reduced motion',async()=>{
  const css=await readFile(new URL('./persona-workspace.css',import.meta.url),'utf8');
  assert.ok(css.includes('min-height:44px'));
  assert.ok(css.includes('@media(max-width:760px)'));
  assert.ok(css.includes('.ps-process{grid-template-columns:1fr}'));
  assert.ok(css.includes('.ps-paired{grid-template-columns:1fr;'));
  assert.ok(css.includes('prefers-reduced-motion:reduce'));
  assert.ok(css.includes('border:1.5px dashed var(--warning)'));
});
