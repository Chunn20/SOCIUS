import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { runStory, validateStory, STORY_VERSION } from './story-engine.js';
import { buildStoryHTML, buildStoryMarkdown, buildTalkTrack } from './story-report.js';

const fixture=runStory();
const source=readFileSync(new URL('./story-ui.js',import.meta.url),'utf8')
  .replace(/^(?:import|export \{)[^\n]*\n/gm,'').replace('export function createStoryWorkspace','function createStoryWorkspace');
const savedState=(overrides={})=>structuredClone({version:STORY_VERSION,snapshot:fixture,selected:'collab',person:'p01',day:0,guide:false,modes:{agents:'story',mindset:'story',results:'story'},previous:[],savedAt:'saved-fixture',metric:'meanControl',question:0,...overrides});

// Narrow DOM/event doubles test ownership and mutation behavior, not visual layout.
function harness(options={}) {
  const listeners=new Map(),timers=new Map(),nodes=new Map(),blobs=[];
  let timerId=0;
  const calls={run:0,validate:0,read:0,write:0,render:0,before:0,changes:[],details:[],toasts:[],downloads:[],copied:[]};
  const node=()=>({innerHTML:'',textContent:'',dataset:{},open:false,close(){this.open=false;},focus(){},setAttribute(){}});
  for(const selector of ['.content','#detail-dialog','#story-answer','#story-start','#story-stage','#story-narration','output[for="story-day"]'])nodes.set(selector,node());
  const document={hidden:false,activeElement:null,
    querySelector:selector=>nodes.get(selector)||null,
    querySelectorAll:()=>[],
    addEventListener(type,handler){if(!listeners.has(type))listeners.set(type,[]);listeners.get(type).push(handler);},
    createElement(){return {click(){calls.downloads.push({name:this.download,url:this.href});}};}
  };
  const task=options.task??{modelId:'job-support-story',storyParams:{}};
  const hooks={libraryMode:options.libraryMode??true,
    head:(view,description,buttons='')=>`<header data-view="${view}">${description}${buttons}</header>`,
    getTask:()=>task,render(){calls.render++;},navigate(view){api.onNavigate(view);},
    detail(...args){calls.details.push(args);},toast(message){calls.toasts.push(message);},
    onStoryChange(change){calls.changes.push(change);},
    async beforeMutation(){calls.before++;return options.beforeMutation?options.beforeMutation():true;},
    getArtifacts:options.getArtifacts
  };
  const context={document,structuredClone,STORY_VERSION,
    STORY_DEFAULTS:fixture.params,
    runStory(params){calls.run++;return runStory(params);},
    validateStory(snapshot){calls.validate++;return validateStory(snapshot);},
    buildStoryHTML,buildStoryMarkdown,buildTalkTrack,
    localStorage:{getItem(){calls.read++;if(options.forbidStorage)throw Error('old storage forbidden');return options.stored??null;},setItem(){calls.write++;if(options.forbidStorage)throw Error('old storage forbidden');}},
    ResizeObserver:class{observe(){}},CSS:{escape:value=>value},
    matchMedia:()=>({matches:!!options.reduced}),
    setInterval(callback){timers.set(++timerId,callback);return timerId;},clearInterval(id){timers.delete(id);},
    setTimeout(){return 1;},clearTimeout(){},
    URL:{createObjectURL(blob){blobs.push(blob);return `blob:test-${blobs.length}`;},revokeObjectURL(){}},Blob,
    FormData:class{constructor(target){this.values=target.formValues;}get(key){return this.values[key];}},
    navigator:{clipboard:{async writeText(text){calls.copied.push(text);}}},window:{print(){}}
  };
  vm.createContext(context);
  vm.runInContext(`${source}\nglobalThis.makeWorkspace=createStoryWorkspace;`,context);
  const api=context.makeWorkspace(hooks);
  const target=(attribute,value)=>({dataset:{[attribute.replace(/^data-/,'').replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]:value},
    closest(selector){return selector.split(',').some(part=>part.trim()===`[${attribute}]`)?this:null;}});
  async function dispatch(type,event={}){for(const listener of listeners.get(type)||[])await listener(event);}
  return {api,calls,timers,blobs,document,task,
    click:(attribute,value)=>dispatch('click',{target:target(attribute,value)}),
    submit:values=>dispatch('submit',{target:{id:'story-parameters',formValues:values},preventDefault(){}}),
    dispatch,tick(){for(const callback of [...timers.values()])callback();}
  };
}

test('library load never reads legacy storage or silently runs a model',async()=>{
  const h=harness({forbidStorage:true,stored:JSON.stringify(savedState())});
  await h.api.load();
  assert.equal(h.api.hasSnapshot(),false);
  assert.equal(h.api.getState().snapshot,null);
  assert.equal(Object.keys(h.api.exportArtifacts()).length,0);
  for(const name of ['renderAgents','renderRun','renderMindset','renderCompare','renderResults'])assert.match(h.api[name](()=>'<header></header>observed'),/当前案例尚未运行/);
  assert.match(h.api.renderRun(),/开始推演/);
  assert.equal(h.calls.run,0);assert.equal(h.calls.validate,0);assert.equal(h.calls.read,0);assert.equal(h.calls.write,0);
});

test('explicit initialization executes once, reports a result change, and uses supplied parameters',()=>{
  const h=harness({forbidStorage:true});
  h.api.initialize({humanSlots:8});
  assert.equal(h.calls.run,1);assert.equal(h.calls.validate,0);
  assert.equal(h.api.getState().snapshot.params.humanSlots,8);
  assert.equal(h.calls.changes.at(-1).kind,'result');
  assert.equal(h.calls.read+h.calls.write,0);
});

test('restoring a snapshot preserves all stored numbers and selections without recomputation',()=>{
  const h=harness({forbidStorage:true});
  const state=savedState({selected:'ai',person:'p06',day:9,guide:true,metric:'meanEmotion',question:4,modes:{agents:'observed',mindset:'story',results:'observed'}});
  h.api.restoreState(state);
  assert.deepEqual(h.api.getState(),state);
  state.snapshot.scenarios[0].frames[0].agents[0].control=-100;
  assert.equal(h.api.getState().snapshot.scenarios[0].frames[0].agents[0].control,fixture.scenarios[0].frames[0].agents[0].control);
  const external=h.api.getState();external.day=1;external.snapshot.population[0].name='changed';
  assert.equal(h.api.getState().day,9);assert.equal(h.api.getState().snapshot.population[0].name,'A');
  const exposed=h.api.getSnapshot();exposed.params.humanSlots=0;
  assert.equal(h.api.getState().snapshot.params.humanSlots,3);
  assert.equal(h.calls.run+h.calls.validate+h.calls.read+h.calls.write,0);
  assert.equal(h.calls.changes.length,0);
});

test('shape validation rejects incomplete/invalid records and never substitutes old or regenerated results',()=>{
  const h=harness();h.api.restoreState(savedState());
  const bad=[
    s=>{s.version='old';},s=>{s.snapshot.version='old';},
    s=>{s.snapshot.scenarios.pop();},s=>{s.snapshot.scenarios[1].id='baseline';},
    s=>{s.snapshot.scenarios[0].frames.pop();},s=>{s.snapshot.scenarios[0].frames[2].day=9;},
    s=>{s.snapshot.scenarios[0].frames[1].agents.pop();},
    s=>{s.snapshot.scenarios[0].frames[1].agents[1].id=s.snapshot.scenarios[0].frames[1].agents[0].id;},
    s=>{s.snapshot.scenarios[0].frames[1].agents[0].control=NaN;},
    s=>{s.snapshot.population[0].resources.verification=Infinity;},
    s=>{s.snapshot.population[0].peers=['missing'];},
    s=>{s.snapshot.scenarios[0].frames[1].agents[0].peer.id='missing';},
    s=>{delete s.snapshot.scenarios[0].frames[1].agents[0].numericFactors;},
    s=>{s.snapshot.population.forEach(p=>p.group='low');},
    s=>{s.selected='unknown';},s=>{s.person='unknown';},s=>{s.day=15;},s=>{s.question=99;},
    s=>{s.snapshot.params.days=30;},s=>{s.previous=[{}];}
  ];
  for(const mutate of bad){const state=savedState();mutate(state);assert.throws(()=>h.api.restoreState(state),/案例快照无效/);}
  assert.deepEqual(h.api.getState().snapshot,fixture);
  assert.equal(h.calls.run+h.calls.validate,0);
});

test('unsafe identifiers are rejected even when all imported references are consistently renamed',()=>{
  const h=harness();h.api.restoreState(savedState());
  for(const unsafe of ['p02" onmouseover="ATTACK()','p61','p0','x02','p02<svg/onload=ATTACK()>']){
    const renamed=JSON.parse(JSON.stringify(savedState()).replaceAll('"p02"',JSON.stringify(unsafe)));
    assert.throws(()=>h.api.restoreState(renamed),/人物编号/);
  }
  assert.equal(h.calls.run+h.calls.validate,0);
  assert.doesNotMatch(h.api.renderAgents(),/ATTACK|onmouseover/);
});

test('saved-log arithmetic rejects forged means, counts, deltas, summaries and findings without rerunning',()=>{
  const h=harness();h.api.restoreState(savedState());
  const corruptions=[
    s=>{s.snapshot.scenarios[0].frames[1].meanControl=999;},
    s=>{s.snapshot.scenarios[0].frames[1].meanControl+=.1;},
    s=>{s.snapshot.scenarios[0].frames[1].meanEmotion+=.1;},
    s=>{s.snapshot.scenarios[0].frames[1].agents[0].control=101;},
    s=>{s.snapshot.scenarios[0].frames[1].agents[0].emotion=-1;},
    s=>{s.snapshot.scenarios[0].frames[1].agents[0].memory=1000;},
    s=>{s.snapshot.scenarios[0].frames[1].agents[0].delta.control+=1;},
    s=>{s.snapshot.scenarios[0].frames[1].agents[0].delta.emotion+=1;},
    s=>{s.snapshot.population[0].initial.control+=1;},
    s=>{s.snapshot.scenarios[0].frames[1].lowControlCount+=1;},
    s=>{s.snapshot.scenarios[0].frames[1].helpCount=61;},
    s=>{s.snapshot.scenarios[0].frames[1].helpCount=.5;},
    s=>{s.snapshot.scenarios[0].frames[1].servedCount+=1;},
    s=>{s.snapshot.scenarios[0].frames[1].waitingCount+=1;},
    s=>{s.snapshot.scenarios[0].frames[1].agents[0].peer.sourceDay=14;},
    s=>{s.snapshot.scenarios[0].summary.totalApplications+=1;},
    s=>{s.snapshot.scenarios[0].summary.meanControl+=1;},
    s=>{s.snapshot.scenarios[2].summary.totalHumanServed+=1;},
    s=>{s.snapshot.findings={};},
    s=>{s.snapshot.findings.rankings[0].meanControl+=1;},
    s=>{s.snapshot.findings.bestScenarioId='baseline';},
    s=>{s.snapshot.findings.firstDivergenceDay=0;},
    s=>{s.snapshot.findings.representativeOutcomes[0].finalByScenario.ai+=1;},
    s=>{s.snapshot.findings.representativeOutcomes[0].id='p02';},
    s=>{s.snapshot.representativeIds[0]='p02';}
  ];
  for(const corrupt of corruptions){const state=savedState();corrupt(state);assert.throws(()=>h.api.restoreState(state),/案例快照无效/);}
  assert.equal(h.calls.run+h.calls.validate,0);assert.deepEqual(h.api.getState().snapshot,fixture);
});

test('arithmetic validation accepts genuine snapshots from changed parameters and preserves them byte for byte',()=>{
  const h=harness();
  for(const params of [{humanSlots:0},{humanSlots:8},{interventionDay:4,recommendation:1.4},{seed:1,interventionDay:9,recommendation:.6},{seed:4294967295,humanSlots:8}]){
    const snapshot=runStory(params),state=savedState({snapshot});
    const before=JSON.stringify(state);
    h.api.restoreState(state);
    assert.equal(JSON.stringify(h.api.getState()),before);
  }
  assert.equal(h.calls.run+h.calls.validate,0);
});

test('saved case start at the beginning or end only replays, without mutation authorization or model calls',async()=>{
  const h=harness({beforeMutation:()=>{throw Error('playback is not a mutation');}});
  h.api.restoreState(savedState());h.api.updateContext({editable:false,saved:true,title:'归档案例'});h.api.onNavigate('run');
  await h.click('data-st-action','start');
  assert.equal(h.timers.size,1);h.tick();assert.equal(h.api.getState().day,1);
  h.api.restoreState(savedState({day:14}));assert.equal(h.timers.size,0);
  await h.click('data-st-action','start');assert.equal(h.api.getState().day,0);
  assert.equal(h.calls.run+h.calls.validate+h.calls.before,0);
  assert.match(h.api.renderRun(),/归档案例/);assert.match(h.api.renderRun(),/本机固定快照/);
});

test('unsupported empty task refuses to run; supported explicit start initializes only once',async()=>{
  const unsupported=harness({task:{modelId:'unconfigured'}});
  assert.doesNotMatch(unsupported.api.renderRun(),/id="story-start"/);
  await unsupported.click('data-st-action','start');assert.equal(unsupported.calls.run,0);
  const supported=harness({task:{modelId:'job-support-story',storyParams:{recommendation:1.4}}});
  await supported.click('data-st-action','start');
  assert.equal(supported.calls.run,1);assert.equal(supported.api.getState().snapshot.params.recommendation,1.4);
  await supported.click('data-st-action','start');assert.equal(supported.calls.run,1);
});

test('parameter submissions, defaults and quick variants await authorization before computing',async()=>{
  let allow=false;
  const h=harness({beforeMutation:()=>allow});h.api.restoreState(savedState());
  await h.submit({seed:20260908,recommendation:1,humanSlots:8,interventionDay:6});
  await h.click('data-st-action','defaults');
  await h.click('data-st-variant','capacity');
  assert.equal(h.calls.before,3);assert.equal(h.calls.run,0);
  assert.deepEqual(h.api.getState().snapshot,fixture);
  allow=true;
  await h.submit({seed:20260908,recommendation:1,humanSlots:8,interventionDay:6});
  assert.equal(h.calls.run,1);assert.equal(h.calls.validate,0);
  assert.equal(h.api.getState().snapshot.params.humanSlots,8);
  assert.equal(h.api.getState().previous.length,1);
  assert.ok(h.calls.changes.some(change=>change.kind==='result'));
});

test('pending authorization cannot resurrect a case after clear or duplicate the same calculation',async()=>{
  let decide;
  const h=harness({beforeMutation:()=>new Promise(resolve=>{decide=resolve;})});
  h.api.restoreState(savedState());
  const pending=h.click('data-st-variant','capacity');
  await h.click('data-st-variant','early');
  assert.equal(h.calls.before,1);assert.equal(h.calls.run,0);
  h.api.clear();decide(true);await pending;
  assert.equal(h.api.hasSnapshot(),false);assert.equal(h.calls.run,0);
});

test('view choices notify without recomputation; observed mode can display supplied data without a snapshot',async()=>{
  const h=harness();h.api.restoreState(savedState());
  await h.click('data-st-person','p06');await h.click('data-st-scheme','ai');
  await h.click('data-st-metric','meanEmotion');await h.click('data-st-question','3');
  const state=h.api.getState();assert.equal(state.person,'p06');assert.equal(state.selected,'ai');assert.equal(state.metric,'meanEmotion');assert.equal(state.question,3);
  assert.equal(h.calls.run,0);assert.equal(h.calls.changes.filter(c=>c.kind==='view').length,4);
  h.api.clear();
  await h.click('data-st-mode','agents:observed');
  assert.match(h.api.renderAgents(()=>'<header></header>已接入的观测'),/已接入的观测/);
  assert.equal(h.api.hasSnapshot(),false);assert.equal(h.calls.run,0);
});

test('clear stops playback and exposes only empty story pages and no export artifacts',async()=>{
  const h=harness();h.api.restoreState(savedState());h.api.onNavigate('run');await h.click('data-st-action','start');
  h.api.clear();assert.equal(h.timers.size,0);assert.equal(h.api.hasSnapshot(),false);
  for(const name of ['renderAgents','renderRun','renderMindset','renderCompare','renderResults'])assert.match(h.api[name](),/当前案例尚未运行/);
  assert.equal(Object.keys(h.api.exportArtifacts()).length,0);assert.equal(h.api.getState().previous.length,0);
  h.document.hidden=true;await h.dispatch('visibilitychange');assert.equal(h.calls.run,0);
});

test('archived text exports are reused while imported HTML never enters the visible preview',async()=>{
  const h=harness({getArtifacts:()=>({storyHTML:'<img src=x onerror="ATTACK()">',storyMarkdown:'封存文字原样保留',talkTrack:[{day:0,title:'封存讲稿',text:'固定讲解文字'}]})});
  h.api.restoreState(savedState());
  await h.click('data-st-action','brief');
  assert.doesNotMatch(h.calls.details.at(-1)[1],/ATTACK/);assert.match(h.calls.details.at(-1)[1],/story-brief/);
  await h.click('data-st-action','brief-copy');assert.equal(h.calls.copied.at(-1),'封存文字原样保留');
  await h.click('data-st-action','brief-download');assert.equal(await h.blobs.at(-1).text(),'封存文字原样保留');
  await h.click('data-st-action','talk');assert.match(h.calls.details.at(-1)[1],/固定讲解文字/);
  const artifacts=h.api.exportArtifacts();assert.equal(artifacts.storyHTML,buildStoryHTML(fixture));assert.equal(artifacts.storyMarkdown,buildStoryMarkdown(fixture));assert.deepEqual(artifacts.talkTrack,buildTalkTrack(fixture));
  assert.equal(h.calls.run+h.calls.validate,0);
});

test('legacy non-library load retains its previous local-storage and initialization behavior',async()=>{
  const h=harness({libraryMode:false});await h.api.load();
  assert.equal(h.calls.read,1);assert.equal(h.calls.run,1);assert.equal(h.calls.write,1);assert.equal(h.api.hasSnapshot(),true);
  const cached=harness({libraryMode:false,stored:JSON.stringify(savedState())});await cached.api.load();
  assert.equal(cached.calls.read,1);assert.equal(cached.calls.validate,1);assert.equal(cached.calls.run,0);assert.equal(cached.calls.write,1);
});
