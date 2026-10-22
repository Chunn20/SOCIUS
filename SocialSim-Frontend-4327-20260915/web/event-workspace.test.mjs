import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createEventWorkspace, normalizeEventState, eventReport, buildEventBriefMarkdown, dailyCountSVG} from './event-workspace.js';

const study=JSON.parse(await readFile(new URL('./data/event-study.json',import.meta.url),'utf8'));

test('summary recomputes descriptions and keeps record, account and annotation denominators distinct',()=>{
  const before=JSON.stringify(study),report=eventReport(study,{name:'核查事件观察'});
  const peak=study.daily.reduce((best,row)=>row.records>best.records?row:best);
  assert.ok(report.findings[0].text.includes(peak.date));
  assert.ok(report.findings[0].text.includes(new Intl.NumberFormat('zh-CN').format(peak.posts)));
  assert.equal(report.counts.ungroupedAccounts,1182);
  assert.equal(report.comparison.accountOverlap,148);
  assert.equal(report.comparison.recordsDifference,3779);
  assert.equal(report.comparison.accountsDifference,2993);
  assert.equal(report.annotation.completed,0);
  assert.equal(report.annotation.total,1682);
  assert.ok(report.findings[1].boundary.includes('评论沿用父帖'));
  assert.ok(report.findings[2].boundary.includes('年龄未知'));
  assert.ok(!Object.hasOwn(report,'records'));
  assert.ok(!Object.hasOwn(report,'accounts'));
  assert.equal(JSON.stringify(study),before);
});

test('changed daily input changes the computed peak, and zero annotations remain uncompleted',()=>{
  const changed={...study,daily:[{date:'2026-09-03',posts:2,comments:1,records:3,accounts:3},{date:'2026-09-04',posts:4,comments:8,records:12,accounts:10}]};
  assert.ok(eventReport(changed).findings[0].text.includes('2026-09-04'));
  assert.ok(eventReport(changed).findings[2].value.startsWith('0 /'));
  const empty=eventReport({});
  assert.equal(empty.findings[0].value,'尚无日计数');
  assert.ok(!/NaN|undefined/.test(JSON.stringify(empty)));
});

test('saved observation filters are validated against current data and clamped',()=>{
  const id=study.accounts.find(account=>account.selected).id;
  assert.deepEqual(normalizeEventState(study,{dayIndex:900,accountId:'no-such-account',groupId:'bogus',question:99}),{dayIndex:9,accountId:null,groupId:'all',question:3});
  assert.deepEqual(normalizeEventState(study,{dayIndex:-5,accountId:id,groupId:'event_discussion',question:1}),{dayIndex:0,accountId:id,groupId:'event_discussion',question:1});
  assert.deepEqual(normalizeEventState(study,null),{dayIndex:0,accountId:null,groupId:'all',question:0});
  assert.deepEqual(normalizeEventState({}, {dayIndex:8,accountId:id}),{dayIndex:0,accountId:null,groupId:'all',question:0});
});

test('selected accounts are 50 unique anonymous controls and histories stay outside event replay',()=>{
  const workspace=createEventWorkspace({getEvidence:()=>({eventStudy:study})});
  const profile=workspace.render('agents');
  const ids=Array.from(profile.matchAll(/data-ev-account="([^"]+)"/g),match=>match[1]);
  assert.equal(ids.length,50);assert.equal(new Set(ids).size,50);
  assert.ok(ids.every(id=>/^A\d+$/.test(id)));
  assert.ok(profile.includes('6,791'));assert.ok(profile.includes('5,609'));
  assert.ok(profile.includes('年龄、职业、收入未提供'));
  const run=workspace.render('run');
  assert.ok(run.includes('2026-09-03'));assert.ok(run.includes('开始回放'));
  assert.ok(run.includes('max="9"'));
  assert.ok(!run.includes('发布历史帖'));
  assert.ok(run.includes('匿名帖 T'));
  assert.ok(!/data-action=|data-question=|data-group=/.test(profile+run));
  workspace.restoreState({dayIndex:9,question:2});
  assert.ok(workspace.render('run').includes('2026-09-12'));
  assert.ok(workspace.render('results').includes('尚不能给出情绪或立场结论'));
  workspace.clear();assert.equal(workspace.getState().dayIndex,0);
});

test('charts retain zero-based counts, date labels and text alternatives at mobile width',()=>{
  const svg=dailyCountSVG(study.daily,300,0,'test-daily');
  assert.ok(svg.includes('viewBox="0 0 300 226"'));
  assert.ok(svg.includes('横轴日期，纵轴条数，从零起'));
  assert.ok(svg.includes('9/3'));assert.ok(svg.includes('9/12'));
  assert.ok(svg.includes('原帖1条，评论5条'));
  assert.ok(!/NaN|undefined|height="-/.test(svg));
  assert.ok(!/NaN|undefined/.test(dailyCountSVG([],300)));
});

test('Markdown is a source-traceable descriptive brief with no raw record payload',()=>{
  const brief=buildEventBriefMarkdown(study,{name:'事件观察'});
  assert.ok(brief.includes('1,632'));assert.ok(brief.includes('7,229'));assert.ok(brief.includes('8,861'));
  assert.ok(brief.includes('2026-09-03 至 2026-09-12'));
  assert.ok(brief.includes('0 / 1,682'));
  assert.ok(brief.includes('61,028'));
  assert.ok(brief.includes('不能据此当作精确采集率'));
  assert.ok(brief.includes(study.source.files[0].sha256));
  assert.ok(!/最优方案|掌控感评分|60名合成|14个虚构日/.test(brief));
  assert.ok(!brief.includes('"accountId"'));
});

test('source and task text are escaped in all HTML surfaces',()=>{
  const unsafe={...study,title:'<img src=x onerror=bad()>',topic:'<script>bad()</script>'};
  const workspace=createEventWorkspace({getEvidence:()=>({eventStudy:unsafe}),getTask:()=>({rawPrompt:'<iframe>bad</iframe>'})});
  const html=workspace.render('config');
  assert.ok(html.includes('&lt;img'));assert.ok(html.includes('&lt;script&gt;'));assert.ok(html.includes('&lt;iframe&gt;'));
  assert.ok(!/<script>|<img src=x|<iframe>/.test(html));
});

test('replay advances once per interval, stops on navigation, hidden document, and the last real date',()=>{
  const originalDocument=globalThis.document, originalSet=globalThis.setInterval,originalClear=globalThis.clearInterval;
  const handlers={},timers=new Map();let timerId=0,renderCount=0;
  const document={hidden:false,addEventListener:(name,fn)=>handlers[name]=fn,removeEventListener:name=>delete handlers[name],querySelectorAll:()=>[]};
  globalThis.document=document;
  globalThis.setInterval=fn=>{timers.set(++timerId,fn);return timerId;};
  globalThis.clearInterval=id=>timers.delete(id);
  const target={disabled:false,dataset:{},hasAttribute:key=>key==='data-ev-play'};target.closest=()=>target;
  try {
    const workspace=createEventWorkspace({getEvidence:()=>({eventStudy:study}),render:()=>renderCount++});
    workspace.onNavigate('run');handlers.click({target});assert.equal(timers.size,1);
    [...timers.values()][0]();assert.equal(workspace.getState().dayIndex,1);
    workspace.onNavigate('agents');assert.equal(timers.size,0);
    workspace.onNavigate('run');handlers.click({target});document.hidden=true;handlers.visibilitychange();assert.equal(timers.size,0);
    document.hidden=false;workspace.restoreState({dayIndex:8});workspace.onNavigate('run');handlers.click({target});[...timers.values()][0]();
    assert.equal(workspace.getState().dayIndex,9);assert.equal(timers.size,0);
    handlers.click({target});assert.equal(workspace.getState().dayIndex,0);assert.equal(timers.size,1);
    workspace.clear();assert.equal(timers.size,0);workspace.destroy();assert.equal(Object.keys(handlers).length,0);
    assert.ok(renderCount>0);
  } finally {
    globalThis.document=originalDocument;globalThis.setInterval=originalSet;globalThis.clearInterval=originalClear;
  }
});
