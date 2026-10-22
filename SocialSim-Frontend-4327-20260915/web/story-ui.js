import { STORY_VERSION, STORY_DEFAULTS, runStory, validateStory } from './story-engine.js';
import { buildStoryHTML, buildStoryMarkdown, buildTalkTrack } from './story-report.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = v => Number.isFinite(v) ? v.toFixed(1) : '—';
const delta = v => Number.isFinite(v) ? `${v > 0 ? '+' : ''}${v.toFixed(1)}` : '—';
const colors = {baseline:'#a94227',ai:'#b77a27',collab:'#3b6e52',low:'#a94227',medium:'#b77a27',high:'#3b6e52'};
const shorts = {baseline:'常规服务',ai:'AI 信息支持',collab:'人智协同'};
const STORAGE = 'youthmind-story-workspace-v1';
const questions = ['谁的变化最明显？','什么时候开始分化？','什么经历改变了他？','干预具体作用在哪里？','换个条件会怎样？','结果能说明什么？'];
const cloneState = value => structuredClone(value);

// Structure and saved-log arithmetic only: never replay the model while loading.
// This checks consistency, not the empirical validity or authenticity of a case.
function assertSavedState(state) {
  const fail = message => { throw new TypeError(`案例快照无效：${message}`); };
  const object = value => value && typeof value === 'object' && !Array.isArray(value);
  const numeric = (value, keys, label) => {
    if(!object(value) || keys.some(key => !Number.isFinite(value[key])))fail(label);
  };
  const text = (value, keys, label) => {
    if(!object(value) || keys.some(key => typeof value[key] !== 'string'))fail(label);
  };
  const bounded=(value,min,max,label)=>{if(!Number.isFinite(value)||value<min||value>max)fail(label);};
  const count=(value,max,label)=>{if(!Number.isInteger(value)||value<0||value>max)fail(label);};
  const same=(actual,expected,label)=>{if(!Number.isFinite(actual)||!Number.isFinite(expected)||Math.abs(actual-expected)>1e-5)fail(label);};
  const safePersonId=id=>typeof id==='string'&&/^p(?:0[1-9]|[1-5][0-9]|60)$/.test(id);
  const scenarioIds=['baseline','ai','collab'];
  const supportKinds=['none','self','ai','ai-misleading','human','waiting'];
  const visit = (value, seen = new WeakSet()) => {
    if(typeof value === 'number' && !Number.isFinite(value))fail('存在非有限数值');
    if(typeof value === 'function' || typeof value === 'symbol' || typeof value === 'bigint')fail('存在不可保存字段');
    if(value && typeof value === 'object') {
      if(seen.has(value))fail('存在循环引用');
      if(Object.keys(value).some(key=>['__proto__','prototype','constructor'].includes(key)))fail('存在不安全字段');
      seen.add(value);Object.values(value).forEach(item=>visit(item,seen));seen.delete(value);
    }
  };
  if(!object(state) || state.version !== STORY_VERSION)fail('工作区版本不匹配');
  visit(state);
  const data=state.snapshot;
  if(!object(data) || data.version !== STORY_VERSION)fail('模型版本不匹配');
  text(data,['runId','title'],'缺少运行标识或标题');
  numeric(data.params,Object.keys(STORY_DEFAULTS),'参数不完整');
  const p=data.params;
  if(p.days!==14 || p.populationSize!==60 || p.lowControlThreshold!==40 || !Number.isInteger(p.seed) || p.seed<0 || p.seed>0xffffffff || ![.6,1,1.4].includes(p.recommendation) || ![0,3,8].includes(p.humanSlots) || ![4,6,9].includes(p.interventionDay))fail('参数不属于当前模型');
  if(!Array.isArray(data.population) || data.population.length!==p.populationSize)fail('人物不完整');
  const ids=new Set(data.population.map(person=>person?.id));
  if(ids.size!==p.populationSize || [...ids].some(id=>!safePersonId(id)))fail('人物编号重复、缺失或不安全');
  const people=new Map(data.population.map(person=>[person.id,person]));
  data.population.forEach(person=>{
    text(person,['id','name','group','groupLabel','role'],'人物属性不完整');
    if(!['low','medium','high'].includes(person.group))fail('人物分组无效');
    numeric(person.initial,['control','emotion','memory'],'人物初始状态不完整');
    numeric(person.resources,['digitalAccess','verification','financialBuffer','socialSupport','helpSeeking'],'人物资源不完整');
    ['control','emotion','memory'].forEach(key=>bounded(person.initial[key],0,100,'初始评分超出范围'));
    ['digitalAccess','verification','financialBuffer','socialSupport','helpSeeking'].forEach(key=>bounded(person.resources[key],0,1,'人物资源超出范围'));
    if(!Array.isArray(person.peers) || !person.peers.length || new Set(person.peers).size!==person.peers.length || person.peers.some(id=>!safePersonId(id)||!ids.has(id)||id===person.id))fail('同伴编号无效');
  });
  if(['low','medium','high'].some(group=>!data.population.some(person=>person.group===group)))fail('缺少人物分组');
  if(!Array.isArray(data.representativeIds) || data.representativeIds.length!==3 || data.representativeIds.some((id,index)=>id!==['p01','p06','p38'][index]||!ids.has(id)))fail('代表人物与模型不一致');
  if(!Array.isArray(data.scenarios) || data.scenarios.length!==3 || ['baseline','ai','collab'].some(id=>data.scenarios.filter(s=>s?.id===id).length!==1))fail('三个方案不完整');
  data.scenarios.forEach(scenario=>{
    text(scenario,['id','name'],'方案属性不完整');
    if(!Array.isArray(scenario.frames) || scenario.frames.length!==p.days+1)fail('逐日帧不完整');
    let priorAgents=null;
    const servedIds=new Set();
    scenario.frames.forEach((frame,index)=>{
      if(frame?.day!==index || !Array.isArray(frame.agents) || frame.agents.length!==ids.size || new Set(frame.agents.map(a=>a?.id)).size!==ids.size)fail('逐日人物记录不完整');
      numeric(frame,['meanControl','meanEmotion','lowControlCount','helpCount','servedCount','humanServedCount','aiServedCount','waitingCount'],'群体数值不完整');
      ['meanControl','meanEmotion'].forEach(key=>bounded(frame[key],0,100,'群体均值超出范围'));
      ['lowControlCount','helpCount','servedCount','humanServedCount','aiServedCount','waitingCount'].forEach(key=>count(frame[key],p.populationSize,'群体人数超出范围'));
      frame.agents.forEach(agent=>{
        if(!ids.has(agent?.id))fail('日志人物无法匹配');
        text(agent,['action','appraisal'],'人物行动不完整');
        numeric(agent,['control','emotion','memory','applications','waitingDays'],'人物状态不完整');
        numeric(agent.delta,['control','emotion'],'人物差值不完整');
        ['control','emotion','memory'].forEach(key=>bounded(agent[key],0,100,'人物评分超出范围'));
        count(agent.applications,index,'投递次数超出范围');count(agent.waitingDays,index,'等待天数超出范围');
        const before=priorAgents?.get(agent.id)||people.get(agent.id).initial;
        ['control','emotion'].forEach(key=>same(agent.delta[key],agent[key]-before[key],'人物差值与前帧不一致'));
        if(index===0){['control','emotion','memory'].forEach(key=>same(agent[key],before[key],'第0帧与人物初始状态不一致'));}
        text(agent.exposure,['title','channel'],'接触记录不完整');
        numeric(agent.exposure,['valence'],'接触数值不完整');
        bounded(agent.exposure.valence,-1,1,'接触方向超出范围');
        text(agent.support,['kind','text'],'支持记录不完整');
        numeric(agent.support,['effect'],'支持数值不完整');
        if(!supportKinds.includes(agent.support.kind))fail('支持类型无效');
        if(['human','ai','ai-misleading'].includes(agent.support.kind))servedIds.add(agent.id);
        text(agent.peer,['id','name','text'],'同伴记录不完整');
        if(!safePersonId(agent.peer.id)||!ids.has(agent.peer.id)||!people.get(agent.id).peers.includes(agent.peer.id)||agent.peer.name!==people.get(agent.peer.id).name)fail('同伴日志无法匹配');
        numeric(agent.peer,['impact','sourceDay'],'同伴数值不完整');
        if(agent.peer.sourceDay!==Math.max(0,index-1))fail('同伴反馈日期无效');
        numeric(agent.numericFactors,['exposureEmotion','memoryDrag','supportEmotion'],'计算因素不完整');
        numeric(agent.numericFactors?.control,['pressure','memory','support','action','feedback','boundary','rounding'],'状态因素不完整');
        same(Object.values(agent.numericFactors.control).reduce((sum,value)=>sum+value,0),agent.delta.control,'计算因素与状态变化不一致');
      });
      same(frame.meanControl,frame.agents.reduce((sum,a)=>sum+a.control,0)/ids.size,'平均掌控感与人物记录不一致');
      same(frame.meanEmotion,frame.agents.reduce((sum,a)=>sum+a.emotion,0)/ids.size,'平均情绪压力与人物记录不一致');
      same(frame.lowControlCount,frame.agents.filter(a=>a.control<p.lowControlThreshold).length,'低掌控人数与阈值不一致');
      same(frame.servedCount,frame.agents.filter(a=>['human','ai','ai-misleading'].includes(a.support.kind)).length,'回应人次与日志不一致');
      same(frame.humanServedCount,frame.agents.filter(a=>a.support.kind==='human').length,'人工人次与日志不一致');
      same(frame.aiServedCount,frame.agents.filter(a=>['ai','ai-misleading'].includes(a.support.kind)).length,'AI人次与日志不一致');
      same(frame.waitingCount,frame.agents.filter(a=>a.support.kind==='waiting').length,'等待人数与日志不一致');
      if(frame.humanServedCount>(scenario.id==='collab'?p.humanSlots:0))fail('人工回应超过方案容量');
      priorAgents=new Map(frame.agents.map(a=>[a.id,a]));
    });
    const summary=scenario.summary,last=scenario.frames.at(-1),first=scenario.frames[0],sum=key=>scenario.frames.reduce((total,frame)=>total+frame[key],0);
    numeric(summary,['meanControl','meanEmotion','lowControlCount','totalServed','uniqueServed','totalHumanServed','totalAIResponses','totalMisleadingResponses','totalHelp','finalWaitingCount','changeControl','totalApplications'],'方案摘要不完整');
    same(summary.meanControl,last.meanControl,'摘要掌控感与末帧不一致');same(summary.meanEmotion,last.meanEmotion,'摘要压力与末帧不一致');
    same(summary.lowControlCount,last.lowControlCount,'摘要低掌控人数不一致');same(summary.finalWaitingCount,last.waitingCount,'摘要等待人数不一致');
    same(summary.changeControl,last.meanControl-first.meanControl,'摘要变化与首末帧不一致');
    same(summary.totalServed,sum('servedCount'),'累计回应不一致');same(summary.totalHumanServed,sum('humanServedCount'),'累计人工回应不一致');
    same(summary.totalAIResponses,sum('aiServedCount'),'累计AI回应不一致');same(summary.totalHelp,sum('helpCount'),'累计求助不一致');
    same(summary.uniqueServed,servedIds.size,'获回应去重人数不一致');
    same(summary.totalMisleadingResponses,scenario.frames.reduce((n,frame)=>n+frame.agents.filter(a=>a.support.kind==='ai-misleading').length,0),'错误建议次数不一致');
    same(summary.totalApplications,last.agents.reduce((n,a)=>n+a.applications,0),'累计投递次数不一致');
  });
  if(!Array.isArray(data.events) || !data.events.length || !object(data.provenance) || !object(data.findings))fail('情境或来源记录不完整');
  data.events.forEach(event=>{text(event,['title','content','channel','kind'],'事件记录不完整');if(!Number.isInteger(event.day)||event.day<0||event.day>p.days)fail('事件日期无效');});
  const provenance=data.provenance;
  text(provenance,['kind','method','realDataUsage'],'来源说明不完整');
  if(provenance.kind!=='simulated'||provenance.fictional!==true||provenance.runtimeLLM!==false)fail('模型数据类型声明不一致');
  text(provenance.scales,['control','emotion','memory','lowControl'],'指标口径不完整');
  if(['mechanics','limitations'].some(key=>!Array.isArray(provenance[key])||provenance[key].some(value=>typeof value!=='string')))fail('机制与边界说明无效');
  const findings=data.findings,byScenario=new Map(data.scenarios.map(s=>[s.id,s]));
  text(findings,['bestScenarioId','rankingMetric','maxAbsoluteChangePersonId','changePersonBasis','interpretation'],'结果说明不完整');
  if(!Array.isArray(findings.rankings)||findings.rankings.length!==3||scenarioIds.some(id=>findings.rankings.filter(row=>row?.id===id).length!==1))fail('方案排名不完整');
  findings.rankings.forEach((row,index)=>{
    text(row,['id','name'],'排名字段无效');
    numeric(row,['meanControl','lowControlCount','totalHumanServed','finalWaitingCount'],'排名数值不完整');
    const saved=byScenario.get(row.id).summary;
    ['meanControl','lowControlCount','totalHumanServed','finalWaitingCount'].forEach(key=>same(row[key],saved[key],'排名与保存结果不一致'));
    if(row.name!==byScenario.get(row.id).name||(index>0&&findings.rankings[index-1].meanControl+1e-5<row.meanControl))fail('排名顺序或名称不一致');
  });
  if(findings.bestScenarioId!==findings.rankings[0].id)fail('最高方案与排名不一致');
  const expectedTies=findings.rankings.filter(row=>Math.abs(row.meanControl-findings.rankings[0].meanControl)<1e-6).map(row=>row.id);
  if(!Array.isArray(findings.tiedScenarioIds)||findings.tiedScenarioIds.length!==expectedTies.length||new Set(findings.tiedScenarioIds).size!==expectedTies.length||findings.tiedScenarioIds.some(id=>!expectedTies.includes(id)))fail('并列方案记录不一致');
  if(findings.divergenceThreshold!==1)fail('方案分化阈值无效');
  const divergence=byScenario.get('baseline').frames.find(frame=>Math.max(...data.scenarios.map(s=>s.frames[frame.day].meanControl))-Math.min(...data.scenarios.map(s=>s.frames[frame.day].meanControl))>=findings.divergenceThreshold)?.day??null;
  if(findings.firstDivergenceDay!==divergence)fail('方案分化日期与群体记录不一致');
  if(!safePersonId(findings.maxAbsoluteChangePersonId)||!ids.has(findings.maxAbsoluteChangePersonId))fail('变化最大人物编号无效');
  const baselineEnd=byScenario.get('baseline').frames.at(-1).agents;
  const absoluteChange=agent=>Math.abs(agent.control-people.get(agent.id).initial.control);
  same(absoluteChange(baselineEnd.find(a=>a.id===findings.maxAbsoluteChangePersonId)),Math.max(...baselineEnd.map(absoluteChange)),'变化最大人物与记录不一致');
  if(!Array.isArray(findings.representativeOutcomes)||findings.representativeOutcomes.length!==3||data.representativeIds.some(id=>findings.representativeOutcomes.filter(row=>row?.id===id).length!==1))fail('代表人物结果不完整');
  findings.representativeOutcomes.forEach(row=>{
    text(row,['id','name'],'代表人物结果字段无效');
    if(!safePersonId(row.id)||!ids.has(row.id)||row.name!==people.get(row.id).name)fail('代表人物结果引用不一致');
    same(row.initialControl,people.get(row.id).initial.control,'代表人物初始值不一致');
    numeric(row.finalByScenario,scenarioIds,'代表人物分方案结果不完整');
    scenarioIds.forEach(id=>same(row.finalByScenario[id],byScenario.get(id).frames.at(-1).agents.find(a=>a.id===row.id).control,'代表人物结果与末帧不一致'));
  });
  if(!data.scenarios.some(s=>s.id===state.selected) || !ids.has(state.person) || !Number.isInteger(state.day) || state.day<0 || state.day>p.days)fail('观看位置无效');
  if(typeof state.guide!=='boolean' || !object(state.modes) || ['agents','mindset','results'].some(view=>!['story','observed'].includes(state.modes[view])))fail('内容模式无效');
  if(!['meanControl','meanEmotion'].includes(state.metric ?? 'meanControl') || !Number.isInteger(state.question ?? 0) || (state.question??0)<0 || (state.question??0)>=questions.length)fail('追问或指标无效');
  if(typeof state.savedAt!=='string' || !Array.isArray(state.previous) || state.previous.length>2)fail('保存信息无效');
  state.previous.forEach(row=>{
    if(row?.version!==STORY_VERSION || typeof row.runId!=='string')fail('历史版本无效');
    numeric(row.params,Object.keys(STORY_DEFAULTS),'历史参数不完整');
    if(!Array.isArray(row.results)||row.results.length!==3||['baseline','ai','collab'].some(id=>row.results.filter(r=>r.id===id).length!==1))fail('历史摘要不完整');
    row.results.forEach(result=>{numeric(result,['meanControl','meanEmotion'],'历史数值不完整');['meanControl','meanEmotion'].forEach(key=>bounded(result[key],0,100,'历史均值超出范围'));});
  });
  return state;
}
export { assertSavedState as validateSavedStoryState };

export function createStoryWorkspace(hooks) {
  let snapshot, selected = 'collab', person = 'p01', day = 0, guide = false, playing = false, timer;
  let activeView = 'home', question = 0, metric = 'meanControl', saved = false, savedAt = '', previous = [];
  let contextOptions={title:'',editable:true,saved:false}, revision=0, calculating=false;
  const modes = {agents:'story',mindset:'story',results:'story'};
  const scene = (id = selected) => snapshot.scenarios.find(s => s.id === id);
  const frame = (id = selected, d = day) => scene(id).frames.find(f => f.day === d);
  const profile = (id = person) => snapshot.population.find(p => p.id === id);
  const personFrame = (id = person, scenario = selected, d = day) => frame(scenario,d).agents.find(p => p.id === id);
  const last = id => scene(id).frames.at(-1);
  const maxDay = () => scene().frames.at(-1).day;
  const chapters = () => artifacts().talkTrack.map(t=>t.day);
  const chapterTitles = {0:'认识人物',2:'遭遇受挫',4:'压力累积',6:'回应与等待',9:'机会反馈',14:'回看结局'};
  const chapterTitle = d => d === snapshot.params.interventionDay ? '支持介入' : chapterTitles[d] || '继续观察';
  const currentEvent = () => [...snapshot.events].filter(e => e.day <= day).at(-1);
  const summary = () => snapshot.scenarios.map(s => ({...s,final:s.frames.at(-1)})).sort((a,b) => b.final.meanControl-a.final.meanControl);

  function persist(kind='view') {
    if(hooks.libraryMode){hooks.onStoryChange?.({kind});return;}
    if (!snapshot) return;
    try {
      localStorage.setItem(STORAGE,JSON.stringify({version:STORY_VERSION,snapshot,selected,person,day,guide,modes,previous,savedAt}));
      saved = true;
    } catch { saved = false; }
  }
  async function load() {
    if(hooks.libraryMode)return;
    try {
      const state = JSON.parse(localStorage.getItem(STORAGE));
      // Names-only migration: retain the user's inputs and selected day, never trust old result text.
      if(state?.version==='job-support-story-1.1.1' && state.snapshot?.version===state.version) {
        state.snapshot=runStory(state.snapshot.params);
        state.version=STORY_VERSION;
        state.previous=(Array.isArray(state.previous)?state.previous:[]).slice(0,2).flatMap(old=>{
          try {const next=runStory(old.params);return [{version:STORY_VERSION,runId:next.runId,params:next.params,results:next.scenarios.map(s=>({id:s.id,name:s.name,...s.frames.at(-1),agents:undefined}))}];}
          catch{return [];}
        });
      }
      if (state?.version === STORY_VERSION && validateStory(state.snapshot).valid) {
        snapshot = state.snapshot;
        if(snapshot.scenarios.some(s=>s.id===state.selected))selected=state.selected;
        if(snapshot.population.some(p=>p.id===state.person))person=state.person;
        if(Number.isInteger(state.day)&&state.day>=0&&state.day<=maxDay())day=state.day;
        guide=state.guide===true;
        for(const key of Object.keys(modes))if(['story','observed'].includes(state.modes?.[key]))modes[key]=state.modes[key];
        previous=Array.isArray(state.previous)?state.previous.filter(s=>s.version===STORY_VERSION).slice(0,2):[];
        savedAt=state.savedAt||'';
      }
    } catch { /* Invalid or unavailable cache is rebuilt from the deterministic engine. */ }
    if(!snapshot){snapshot=runStory();savedAt=new Date().toISOString();}
    persist();
  }
  function context() {
    return `<div class="st-context"><b>${esc(contextOptions.title||snapshot.title)}</b><span class="st-fiction">虚构情境 · 程序推演</span><span>60 名合成人物 / 14 个虚构日</span><button class="text-button" data-st-action="method">设定与边界 ↗</button></div>`;
  }
  function stamp() {
    const status=hooks.libraryMode ? contextOptions.editable ? (contextOptions.saved?'编辑草稿 · 已保存':'编辑草稿 · 未保存') : '本机固定快照' : saved?'已保存完整过程':'仅本次会话 · 本地存储不可用';
    return `<footer class="st-stamp"><span>${status} · ${esc(snapshot.runId)}</span><button class="text-button" data-st-action="json">过程数据 ↓</button></footer>`;
  }
  const supportedTask = () => hooks.getTask?.()?.modelId==='job-support-story';
  function emptyState(view) {
    const canStart=hooks.libraryMode && supportedTask();
    return hooks.head(view,'先确认任务配置，再查看这一轮的完整过程。',view==='run'&&canStart?'<button class="button" id="story-start" data-st-action="start">开始推演 →</button>':'')+(canStart&&Object.hasOwn(modes,view)?modeSwitch(view):'')+`<section class="s-empty"><h2>当前案例尚未运行</h2><p>${canStart?'配置已经就位，开始推演后生成本次人物与过程。':'请在任务配置页确认当前可运行的案例；未配置模型的主题不会生成替代结果。'}</p><button class="button secondary" data-go="${canStart?'run':'config'}">${canStart?'前往模拟运行':'前往任务配置'} →</button></section>`;
  }
  function getState() {
    return cloneState({version:STORY_VERSION,snapshot:snapshot??null,selected,person,day,guide,modes,previous,savedAt,metric,question});
  }
  function restoreState(state) {
    stop();revision++;
    assertSavedState(state);
    const next=cloneState(state);
    snapshot=next.snapshot;selected=next.selected;person=next.person;day=next.day;guide=next.guide;
    for(const view of ['agents','mindset','results'])modes[view]=next.modes[view];previous=next.previous;savedAt=next.savedAt;metric=next.metric??'meanControl';question=next.question??0;
    saved=true;
    return getState();
  }
  function clear() {
    stop();revision++;snapshot=undefined;selected='collab';person='p01';day=0;guide=false;previous=[];savedAt='';saved=false;metric='meanControl';question=0;
    Object.assign(modes,{agents:'story',mindset:'story',results:'story'});
    contextOptions={title:'',editable:true,saved:false};
  }
  function initialize(params={}) {
    stop();
    const next=runStory(params);
    const currentContext={...contextOptions};
    clear();contextOptions={...currentContext,editable:true,saved:false};snapshot=next;savedAt=new Date().toISOString();persist('result');
    return getState();
  }
  function updateContext(options={}) {
    if(typeof options.title==='string')contextOptions.title=options.title;
    if(typeof options.editable==='boolean')contextOptions.editable=options.editable;
    if(typeof options.saved==='boolean')contextOptions.saved=options.saved;
  }
  function exportArtifacts() {
    return snapshot ? {storyHTML:buildStoryHTML(snapshot),storyMarkdown:buildStoryMarkdown(snapshot),talkTrack:buildTalkTrack(snapshot)} : {};
  }
  function artifacts() {
    if(!snapshot)return {};
    const stored=hooks.getArtifacts?.();
    return {
      // Stored HTML is an inert archive, not executable display content.
      get storyHTML(){return buildStoryHTML(snapshot);},
      get storyMarkdown(){return typeof stored?.storyMarkdown==='string'?stored.storyMarkdown:buildStoryMarkdown(snapshot);},
      get talkTrack(){return Array.isArray(stored?.talkTrack)&&stored.talkTrack.length>0&&stored.talkTrack.every(t=>Number.isInteger(t?.day)&&t.day>=0&&t.day<=snapshot.params.days&&typeof t.title==='string'&&typeof t.text==='string')?cloneState(stored.talkTrack):buildTalkTrack(snapshot);}
    };
  }
  function modeSwitch(view) {
    return `<div class="st-modes" role="group" aria-label="内容类型"><button data-st-mode="${view}:story" aria-pressed="${modes[view]==='story'}">情境推演</button><button data-st-mode="${view}:observed" aria-pressed="${modes[view]==='observed'}">调查背景</button><span>调查提供背景，故事不是调查个体的重建。</span></div>`;
  }
  function withObserved(view, render) {
    return render().replace('</header>','</header>'+modeSwitch(view));
  }
  function scenarioSwitch() {
    return `<div class="st-schemes" role="group" aria-label="选择推演方案">${snapshot.scenarios.map(s=>`<button data-st-scheme="${esc(s.id)}" style="--tone:${colors[s.id]}" aria-pressed="${selected===s.id}"><i aria-hidden="true"></i>${shorts[s.id]}</button>`).join('')}</div>`;
  }
  function peopleSwitch() {
    const ids=snapshot.representativeIds.includes(person)?snapshot.representativeIds:[...snapshot.representativeIds,person];
    return `<div class="st-people" role="group" aria-label="跟随数字青年">${ids.map(id=>{const p=profile(id);return `<button data-st-person="${esc(id)}" aria-pressed="${person===id}"><span class="st-avatar" aria-hidden="true" style="--tone:${colors[p.group]}">${esc(p.name)}</span><span><b>青年 ${esc(p.name)}</b><small>${esc(p.groupLabel)}</small></span></button>`;}).join('')}</div>`;
  }
  function chartHTML(key, upto=14, chartMetric=metric, individual=false) {
    return `<div class="st-chart" data-st-chart="${key}" data-day="${upto}" data-metric="${chartMetric}" data-person="${esc(individual?person:'')}"></div>`;
  }
  function chartLegend(upto=14, individual=false, key=metric) {
    return `<div class="st-chart-legend">${snapshot.scenarios.map(s=>{const f=frame(s.id,upto),v=individual?f.agents.find(p=>p.id===person)?.[key==='meanEmotion'?'emotion':'control']:f[key];return `<span><i style="--tone:${colors[s.id]};${s.id==='ai'?'border-top-style:dashed':''}" aria-hidden="true"></i>${shorts[s.id]}<b>${Number.isFinite(v)?v.toFixed(2):'—'}</b></span>`;}).join('')}</div>`;
  }
  function phaseNote() {
    const initial=day===0,pre=day<snapshot.params.interventionDay;
    return `<div class="st-phase-note"><span><b>${initial?'共同起点 · 非最终结果':day===maxDay()?'第14日 · 最终结果':`第${day}日 · 过程值`}</b>${pre?`同一人群、相同经历；第${snapshot.params.interventionDay}日起才采用不同措施。`:'分支已采用不同措施；同一人物不一定立即产生差异。'}</span><button class="text-button" data-st-action="score-help">为什么分数相同？</button>${day<maxDay()?'<button class="text-button" data-st-day="14">查看最终结果 →</button>':''}</div>`;
  }
  function renderAgents(observed) {
    if(modes.agents==='observed'&&typeof observed==='function')return withObserved('agents',observed);
    if(!snapshot)return emptyState('agents');
    const p=profile();
    return hooks.head('agents','先认识人物，再看同一件事怎样影响不同的人。','<button class="button" data-go="run">进入故事推演 →</button>')+modeSwitch('agents')+context()+
      `<div class="st-population-layout"><section class="st-population"><div class="st-section-head"><div><span class="s-eyebrow">SYNTHETIC POPULATION</span><h2>一群青年，不同的起点</h2></div><b class="st-big-number">60<small>人</small></b></div><p class="s-sub">每个点是一名合成人物。选择任意人物，查看其背景与关系。</p><div class="st-dot-grid" aria-label="60名合成数字青年">${snapshot.population.map(p=>`<button data-st-person="${esc(p.id)}" aria-label="${esc(p.name)}，${esc(p.groupLabel)}，合成人物" aria-pressed="${person===p.id}" style="--tone:${colors[p.group]}"><i aria-hidden="true"></i></button>`).join('')}</div><div class="st-pop-key">${['low','medium','high'].map(g=>{const list=snapshot.population.filter(p=>p.group===g);return `<span><i style="--tone:${colors[g]}"></i>${esc(list[0]?.groupLabel)}<b>${list.length} 人</b></span>`;}).join('')}</div><p class="s-note">分档人数仅近似参照公开比例。编号、属性、关系和初始评分全部为情境设定，不代表真实受访者。</p></section><section class="st-profile"><span class="s-eyebrow">FOLLOW A PERSON / 合成人物</span><div class="st-profile-name"><span class="st-avatar large" aria-hidden="true" style="--tone:${colors[p.group]}">${esc(p.name)}</span><div><h2>青年 ${esc(p.name)}</h2><p>${esc(p.role)}</p></div></div><p>${esc(`信息触达${p.resources.digitalAccess<.45?'较有限':p.resources.digitalAccess>.65?'较充足':'中等'}，同伴支持${p.resources.socialSupport<.45?'较有限':p.resources.socialSupport>.65?'较充足':'中等'}。这些资源水平为人物设定，不是对现实群体的判断。`)}</p><div class="st-two-metrics"><div><span>初始掌控感</span><b>${num(p.initial.control)}</b></div><div><span>初始情绪压力</span><b>${num(p.initial.emotion)}</b></div></div><p class="s-note">0—100 模型内评分，非问卷得分。掌控感越高越强，情绪压力越高越大。</p><div class="st-peer-list"><span>固定同伴关系 · 虚构</span><div>${p.peers.map(id=>`<button data-st-person="${esc(id)}">${esc(profile(id)?.name||id)} ↗</button>`).join('')}</div></div><button class="button" data-st-action="follow">跟随${esc(p.name)}的14天 →</button></section></div><div class="st-representatives"><span>三位讲解人物</span>${peopleSwitch()}</div>`+stamp();
  }
  function stageHTML() {
    const p=profile(), a=personFrame(), before=day?personFrame(person,selected,day-1):a, event=currentEvent();
    return `<div class="st-stage-title"><div><span class="s-eyebrow">DAY ${String(day).padStart(2,'0')} / 虚构日</span><h2>${esc(day===0?'故事还未发生，每个人已有自己的起点':event?.title||'日常接触与互动')}</h2></div><span class="st-day-number" aria-hidden="true">${String(day).padStart(2,'0')}</span></div><div class="st-process-scene"><article class="st-source-column"><span class="st-step-label">01 · 接触了什么</span><div class="st-content-source"><small>${esc(a.exposure?.channel||'初始环境')}</small><h3>${esc(a.exposure?.title||'尚未接触本轮事件')}</h3><p><span class="st-background-label">本日情境背景</span>${esc(event?.content||'建立合成群体与固定同伴关系。')}</p></div><div class="st-peer-message"><span>来自同伴的反馈</span><b>${esc(a.peer?.name||'暂无当日互动')}</b><p>${esc(a.peer?.text||'从下一天起，昨日的同伴状态进入本日更新。')}</p></div></article><article class="st-person-column"><span class="st-step-label">02 · 如何理解与行动</span><div class="st-person-inline"><span class="st-avatar" aria-hidden="true" style="--tone:${colors[p.group]}">${esc(p.name)}</span><b>青年 ${esc(p.name)}</b><small>合成人物</small></div><p class="st-appraisal">${esc(a.appraisal)}</p><div class="st-action-line"><span>当前行动</span><b>${esc(a.action)}</b></div><p class="st-support-line"><span>支持接触</span>${esc(a.support?.text||'尚未获得额外支持')}</p><button class="text-button" data-st-action="person-log">查看当日完整记录 ↗</button></article><article class="st-state-column"><span class="st-step-label">03 · 留下了什么变化</span><div class="st-state-value"><span>掌控感 <small>慢变化</small></span><b>${num(a.control)}<em>${delta(a.control-before.control)}</em></b><div class="st-meter"><i style="width:${a.control}%;background:var(--positive)"></i></div></div><div class="st-state-value"><span>情绪压力 <small>即时响应</small></span><b>${num(a.emotion)}<em>${delta(a.emotion-before.emotion)}</em></b><div class="st-meter"><i style="width:${a.emotion}%;background:var(--accent)"></i></div></div><div class="st-memory"><span>压力记忆</span><b>${num(a.memory)}</b><small>累积量跨日进入下一步更新</small></div></article></div>`;
  }
  function narrationHTML() {
    if(!guide)return '';
    const a=personFrame(), p=profile(), f=frame(), before=day?personFrame(person,selected,day-1):a;
    let text=day===0?`先认识${p.name}：这是一名${p.role}，初始掌控感${num(a.control)}分、情绪压力${num(a.emotion)}分。人物与分数为虚构，接下来由程序按事件、接触和互动逐日计算；不是把同一段动画换三个名字。`:`第${day}日，跟随${shorts[selected]}分支中的${p.name}。接触“${a.exposure?.title}”后，记录中的理解是“${a.appraisal}”，随后${a.action}。掌控感较昨日${delta(a.control-before.control)}分，情绪压力${delta(a.emotion-before.emotion)}分；两种状态并不以同一速度变化。`;
    if(day>=4&&day<snapshot.params.interventionDay)text+=` 同伴${a.peer?.name}的前日状态也进入反馈，压力记忆累积到${num(a.memory)}，留到下一日继续影响。`;
    if(day>=snapshot.params.interventionDay&&day<14)text+=` 本日支持记录为“${a.support?.text}”。该分支当天人工回应${f.humanServedCount||0}人，日末等待${f.waitingCount||0}人；求助、等待与获得帮助是不同环节。`;
    if(day===14){const ranked=summary();text=`故事结束时，${p.name}在${shorts[selected]}分支的掌控感是${num(a.control)}分，压力是${num(a.emotion)}分。把60人的状态汇总后，${shorts[ranked[0].id]}的平均掌控感为${num(ranked[0].final.meanControl)}分，是当前最高值。这里可以返回第${snapshot.params.interventionDay}日查看支持如何到达，也可以改变人工名额重新计算；这只是本轮虚构情境的结果。`;}
    const steps=chapters(),position=steps.filter(d=>d<=day).length;
    return `<section class="st-narration"><span class="s-eyebrow">当前镜头讲解 · ${position} / ${steps.length} 幕 · ${esc(p.name)} / ${shorts[selected]}</span><p>${esc(text)}</p><div class="s-actions"><button class="button secondary" data-st-action="prev-chapter" ${day===0?'disabled':''}>上一幕</button><button class="button" data-st-action="next-chapter" ${day===maxDay()?'disabled':''}>下一幕 →</button><button class="text-button" data-st-action="talk">完整讲解稿 ↗</button></div></section>`;
  }
  function runBody() {
    return `<div class="st-run-toolbar">${scenarioSwitch()}<div class="st-run-status" role="status">${playing?'已完成计算 · 正在回放':day===0?'起点已准备 · 可开始或逐幕查看':`${hooks.libraryMode&&contextOptions.editable&&!contextOptions.saved?'当前草稿过程':'已保存过程'} · 停在第 ${day} 个虚构日`}</div></div>${peopleSwitch()}<div class="st-chapters" aria-label="故事关键节点">${chapters().map(d=>`<button data-st-day="${d}" aria-pressed="${day===d}"><small>DAY ${String(d).padStart(2,'0')}</small><span>${chapterTitle(d)}</span></button>`).join('')}</div><section class="st-stage" id="story-stage">${stageHTML()}</section><div class="st-scrub"><button data-st-action="prev" class="button secondary" aria-label="前一天" ${day===0?'disabled':''}>←</button><label for="story-day">回看过程</label><input id="story-day" type="range" min="0" max="14" step="1" value="${day}" aria-label="回看虚构日"><output for="story-day">第 ${day} / 14 日</output><button data-st-action="next" class="button secondary" aria-label="后一天" ${day===14?'disabled':''}>→</button></div><div id="story-narration">${narrationHTML()}</div><div class="st-run-bottom"><section class="st-run-chart"><div class="st-section-head"><h3>个人经历怎样汇成群体变化</h3><button class="text-button" data-go="mindset">展开群体轨迹 ↗</button></div><p class="s-sub">第 ${day} 日 · ${day===0?'初始平均值':day===14?'最终平均值':'当前过程值'} · 60 人平均掌控感 · 0—100 内部评分</p>${chartHTML('run',day,'meanControl')}${chartLegend(day,false,'meanControl')}<div id="story-phase">${phaseNote()}</div></section><aside class="st-process-note"><span class="s-eyebrow">PROCESS, NOT ANIMATION</span><h3>今天的结果，进入明天的世界</h3><p>接触改变情绪与记忆；人物作出行动，同伴的前日状态进入反馈，随后继续更新。</p><button class="text-button" data-st-action="all-logs">查看逐日证据 ↗</button></aside></div><p class="s-note">人物、事件、解释性语句与评分均为虚构；展示的是程序实际计算的过程，不是现实预测或真实聊天记录。</p>`;
  }
  function renderRun() {
    if(!snapshot)return emptyState('run');
    return hooks.head('run','跟随一个人，看见一段经历如何改变群体。',`<button class="button secondary" data-st-action="parameters">情境参数</button><button class="button secondary" data-st-action="guide" aria-pressed="${guide}">${guide?'退出讲解':'逐幕讲解'}</button><button class="button" id="story-start" data-st-action="start">${playing?'暂停回放':day>0&&day<14?'继续回放 →':'开始模拟 →'}</button>`)+context()+`<div id="story-run-body">${runBody()}</div>`+stamp();
  }
  function groupRows() {
    return `<div class="st-group-rows">${['low','medium','high'].map(group=>{
      const ids=snapshot.population.filter(p=>p.group===group).map(p=>p.id);
      const a=last(selected).agents.filter(p=>ids.includes(p.id)), initial=frame(selected,0).agents.filter(p=>ids.includes(p.id));
      const mean=list=>list.reduce((sum,p)=>sum+p.control,0)/list.length;
      return `<div><b>${esc(profile(ids[0]).groupLabel)}</b><span>${ids.length} 名合成人物</span><strong>${num(mean(a))}</strong><small>较初始 ${delta(mean(a)-mean(initial))} 分</small></div>`;
    }).join('')}</div>`;
  }
  function renderMindset(observed) {
    if(modes.mindset==='observed'&&typeof observed==='function')return withObserved('mindset',observed);
    if(!snapshot)return emptyState('mindset');
    return hooks.head('mindset','从个人故事切换到群体，区分即时压力与累积变化。')+modeSwitch('mindset')+context()+`<div class="st-metric-switch" role="group" aria-label="选择模型指标"><button data-st-metric="meanControl" aria-pressed="${metric==='meanControl'}">掌控感 · 越高越强</button><button data-st-metric="meanEmotion" aria-pressed="${metric==='meanEmotion'}">情绪压力 · 越高越大</button></div><section class="st-main-chart"><div class="st-section-head"><h2>同一群人，三种可能的轨迹</h2><button class="text-button" data-st-action="table">完整数值 ↗</button></div><p class="s-sub">60 人平均${metric==='meanControl'?'掌控感':'情绪压力'} · 0—100 模型内评分 · 不是调查百分比</p>${chartHTML('mindset')}${chartLegend()}</section><div class="st-section-head st-below"><h3>第14日 · 不同群体的掌控感</h3>${scenarioSwitch()}</div>${groupRows()}<div class="st-bottom-note"><span>观察到的分化来自此模型里的资源、接触和互动设定，不是现实青年类型的实证结论。</span><button class="button" data-go="compare">进入治理比较 →</button></div>`+stamp();
  }
  function outcomesTable() {
    return `<div class="s-table-scroll"><table class="s-data-table"><thead><tr><th>方案</th><th>平均掌控感</th><th>平均情绪压力</th><th>掌控感＜40</th><th>人工服务人次</th></tr></thead><tbody>${snapshot.scenarios.map(s=>{const f=s.frames.at(-1);return `<tr><th scope="row">${esc(s.name)}</th><td>${num(f.meanControl)} 分</td><td>${num(f.meanEmotion)} 分</td><td>${f.lowControlCount} / 60 人</td><td>${s.frames.reduce((sum,f)=>sum+(f.humanServedCount||0),0)}</td></tr>`;}).join('')}</tbody></table></div><p class="s-note">评分与阈值均为模型内设定；低于40分不代表现实高风险。人工人次可包含同一人的多次服务。</p>`;
  }
  function compareDetail() {
    const f=last(selected),b=last('baseline'),s=scene(),a=personFrame(person,selected,14);
    return `<span class="s-eyebrow">${esc(s.name)} / 同一初始人群</span><h2>${selected==='baseline'?'保持现有服务':selected==='ai'?'扩大信息支持的触达':'把部分求助接到人工服务'}</h2><p>${selected==='baseline'?'作为参照，保留日常信息接触、同伴互动与人物自己的应对。':selected==='ai'?'按人物触达与使用行为提供信息解释。回答可能适配，也可能失配，不预设每个人都受益。':`由 AI 分流，将高需求者转入每日 ${snapshot.params.humanSlots} 个名额的人工队列。排队者不会同时得到 AI 建议；等待与实际回应共同影响轨迹。`}</p><div class="st-compare-score"><b>${num(f.meanControl)}</b><span>第14日平均掌控感<small>较常规 ${delta(f.meanControl-b.meanControl)} 分</small></span></div><div class="st-compare-person"><b>${esc(profile().name)}在这个方案下</b><p>掌控感 ${num(a.control)} · 情绪压力 ${num(a.emotion)}</p><span>${esc(a.action)}</span></div><button class="button secondary" data-st-action="replay-intervention">回到干预发生的那一天 ↗</button>`;
  }
  function renderCompare() {
    if(!snapshot)return emptyState('compare');
    return hooks.head('compare','比较同一故事的三个分支，追问措施改变了哪一步。','<button class="button secondary" data-st-action="parameters">改变情境条件</button>')+context()+`<div class="st-compare-layout"><section><div class="st-circles" role="group" aria-label="治理方案"><button data-st-circle="baseline" style="--tone:${colors.baseline}" aria-pressed="${selected==='baseline'}"><b>常规服务</b><small>参照分支</small></button><button data-st-circle="ai" style="--tone:${colors.ai}" aria-pressed="${selected==='ai'}"><b>AI 信息支持</b><small>解释与匹配</small></button><button data-st-circle="collab" style="--tone:${colors.collab}" aria-pressed="${selected==='collab'}"><b>人智协同</b><small>转介与回应</small></button></div><p class="s-note st-circle-note">三个圆用于切换方案；面积与重叠不代表效果或人数。</p>${peopleSwitch()}</section><section class="st-compare-detail" id="story-compare-detail">${compareDetail()}</section></div><div class="st-section-head st-below"><h3>把结果放在同一张表中</h3><span class="s-note">共同人群、事件与外部随机条件</span></div>${outcomesTable()}<div class="st-bottom-note"><span>不把“人智协同最好”写成固定答案；调整名额或介入时间后重新计算。</span><button class="button" data-go="results">查看故事结论 →</button></div>`+stamp();
  }
  function divergenceDay() {
    return scene('baseline').frames.find(f=>Math.max(...snapshot.scenarios.map(s=>s.frames[f.day].meanControl))-Math.min(...snapshot.scenarios.map(s=>s.frames[f.day].meanControl))>=1)?.day;
  }
  function selectedEvidence() {
    const a=personFrame(),p=profile();
    return `<div class="st-evidence-line"><span>DAY ${day} · ${esc(shorts[selected])} · ${esc(p.name)}</span><h3>${esc(a.action)}</h3><p>${esc(a.exposure?.title)} → ${esc(a.appraisal)}</p><p>${esc(a.support?.text)}</p><strong>掌控感 ${num(a.control)} / 情绪压力 ${num(a.emotion)}</strong><button class="text-button" data-st-action="person-log">展开这一天的计算记录 ↗</button></div>`;
  }
  function answerHTML() {
    if(question===0){const initial=frame(selected,0).agents;const ranked=[...last(selected).agents].sort((a,b)=>Math.abs(b.control-initial.find(p=>p.id===b.id).control)-Math.abs(a.control-initial.find(p=>p.id===a.id).control));const a=ranked[0],p=profile(a.id);return `<span class="s-eyebrow">INDIVIDUAL DIFFERENCE</span><h3>${esc(p.name)}的掌控感变化幅度最大</h3><p>在${esc(shorts[selected])}分支，${num(p.initial.control)} → ${num(a.control)} 分。这里比较的是合成人物，不给真实青年贴风险标签。</p><button class="button secondary" data-st-follow="${esc(p.id)}">跟随这个人物 ↗</button>${groupRows()}`;}
    if(question===1){const d=divergenceDay();return `<span class="s-eyebrow">WHEN PATHS DIVERGE</span><h3>${d===undefined?'尚未达到1分差异':`第 ${d} 个虚构日开始出现明显分支`}</h3><p>此处把方案间平均掌控感相差至少 1 分作为演示阈值，不是统计显著性。干预设在第 ${snapshot.params.interventionDay} 日。</p>${chartHTML('answer')}<button class="text-button" data-st-jump="${d??snapshot.params.interventionDay}">回到这一日，查看人物经历 ↗</button>`;}
    if(question===2)return `<span class="s-eyebrow">TRACE AN EXPERIENCE</span><h3>不是一句结论，而是一段可回看的经历</h3>${peopleSwitch()}${selectedEvidence()}<button class="text-button" data-st-action="all-logs">查看${esc(profile().name)}的全部14天 ↗</button>`;
    if(question===3){const s=scene('collab');const served=s.frames.reduce((sum,f)=>sum+(f.humanServedCount||0),0);const waiting=Math.max(...s.frames.map(f=>f.waitingCount||0));return `<span class="s-eyebrow">INTERVENTION IN PROCESS</span><h3>从“能接触信息”到“实际获得回应”</h3><p>AI 分支根据触达、求助与回答适配性提供支持。协同分支另有人工名额与排队，不直接给每个人加同一个改善值。</p><div class="st-two-metrics"><div><span>累计人工服务人次</span><b>${served}</b></div><div><span>单日最多等待人数</span><b>${waiting}</b></div></div><button class="text-button" data-st-action="replay-intervention">回看首次介入 →</button>`;}
    if(question===4)return `<span class="s-eyebrow">CHANGE THE CONDITIONS</span><h3>把一个条件改掉，重新走一遍故事</h3><p>保持同一组人物和外部随机条件，改变推荐强度、人工名额或介入日。结果会由程序重新计算，并保留此前的结果摘要。</p><div class="st-variants"><button data-st-variant="capacity"><b>人工名额归零</b><span>没有人工回应时会怎样？</span></button><button data-st-variant="early"><b>第4日提前介入</b><span>打断压力累积能否改变轨迹？</span></button><button data-st-variant="recommend"><b>增强重复推荐</b><span>更多同类内容会带来什么？</span></button></div><button class="text-button" data-st-action="history">查看参数版本比较 ↗</button>`;
    return `<span class="s-eyebrow">WHAT THIS STORY CAN SAY</span><h3>能说明过程，不替代现实验证</h3><p>这个案例演示信息接触、认知评价、同伴反馈、记忆和支持如何连接。换参数后结论可能改变；相同输入重复运行一致，只说明程序可复现，不证明模型真实。</p><p>人物、对话式摘要、事件和评分均为虚构。郑雯研究的公开统计单独保留在“调查背景”，没有被当作真实个体轨迹或治理实验。</p><button class="text-button" data-st-action="method">查看模型设定与数据边界 ↗</button>`;
  }
  function renderResults(observed) {
    if(modes.results==='observed'&&typeof observed==='function')return withObserved('results',observed);
    if(!snapshot)return emptyState('results');
    const sorted=summary(),winner=sorted[0],base=last('baseline'),gap=winner.final.meanControl-base.meanControl,tied=sorted.filter(s=>Math.abs(s.final.meanControl-winner.final.meanControl)<.001).length>1;
    return hooks.head('results','先讲清这个故事发生了什么，再追问过程与边界。','<button class="button secondary" data-st-action="talk">讲解稿 ↗</button>')+modeSwitch('results')+context()+`<section class="st-result-hero"><span class="s-eyebrow">STORY FINDINGS / 仅适用于本轮情境</span><h2>${tied?'同一个故事，在当前条件下出现并列结果。':`在这一轮虚构情境中，${esc(shorts[winner.id])}的群体平均掌控感最高。`}</h2><p>结论来自 60 人逐日状态的汇总，而不是预先填写的方案排名。接下来，可以回到一个人、一个事件和一次支持回应。</p></section><div class="st-result-facts"><div><span>最高平均掌控感</span><b>${num(winner.final.meanControl)}<small>分</small></b></div><div><span>较常规分支</span><b>${delta(gap)}<small>分</small></b></div><div><span>方案差距首次达到1分</span><b>${divergenceDay()===undefined?'未达到':`第${divergenceDay()}日`}</b></div></div><div class="st-result-scheme">${scenarioSwitch()}<span>下方人物与群体分析跟随所选分支</span></div><div class="s-inquiry"><div class="s-questions" aria-label="追问故事结果">${questions.map((q,i)=>`<button class="s-question" data-st-question="${i}" aria-pressed="${question===i}">${q}</button>`).join('')}</div><section class="s-answer st-answer" id="story-answer">${answerHTML()}</section></div><div class="s-export-bar"><div><h3>把过程与结论带走</h3><p>十部分推演简报 · 六幕讲解 · 完整人物与事件日志</p></div><div class="s-actions"><button class="button" data-st-action="brief">预览推演简报 ↗</button><button class="button secondary" data-st-action="json">下载过程数据</button></div></div>`+stamp();
  }
  function drawCharts() {
    if(!snapshot)return;
    $$('[data-st-chart]').forEach(container=>{
      const width=Math.floor(container.getBoundingClientRect().width);if(width<50)return;
      const compact=container.dataset.stChart==='run',height=compact?160:width<450?220:270,left=32,right=14,top=20,bottom=28;
      const field=container.dataset.metric||'meanControl',id=container.dataset.person,upto=Number(container.dataset.day);
      const x=d=>left+d/14*(width-left-right),y=v=>top+(1-v/100)*(height-top-bottom);
      let body=[0,25,50,75,100].map(v=>`<path d="M${left} ${y(v)}H${width-right}" stroke="#d9d2c5" stroke-width=".7"/><text x="${left-7}" y="${y(v)+4}" text-anchor="end" font-size="11" fill="#72756c">${v}</text>`).join('');
      body+=(width<450?[0,7,14]:[0,2,6,10,14]).map(d=>`<text x="${x(d)}" y="${height-5}" text-anchor="middle" font-size="11" fill="#72756c">${d}日</text>`).join('');
      body+=`<path d="M${x(snapshot.params.interventionDay)} ${top}V${height-bottom}" stroke="#8b8d81" stroke-width=".8" stroke-dasharray="3 4"/><text x="${x(snapshot.params.interventionDay)}" y="12" text-anchor="middle" fill="#72756c" font-size="10">介入</text>`;
      snapshot.scenarios.forEach(s=>{
        const values=s.frames.filter(f=>f.day<=upto).map(f=>({day:f.day,value:id?f.agents.find(a=>a.id===id)[field==='meanEmotion'?'emotion':'control']:f[field]}));
        body+=`<path d="${values.map((p,i)=>`${i?'L':'M'}${x(p.day).toFixed(2)} ${y(p.value).toFixed(2)}`).join(' ')}" fill="none" stroke="${colors[s.id]}" stroke-width="${s.id===selected?2.6:1.7}" stroke-linejoin="round" stroke-linecap="round"${s.id==='ai'?' stroke-dasharray="5 3"':''}/><circle cx="${x(values.at(-1).day)}" cy="${y(values.at(-1).value)}" r="3" fill="${colors[s.id]}"/>`;
      });
      container.innerHTML=`<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img"><title>${id?esc(profile(id).name):'60名合成人物平均'}${field==='meanEmotion'?'情绪压力':'掌控感'}，0至100模型内评分，展示至第${upto}个虚构日</title>${body}</svg>`;
    });
  }
  function stop() { playing=false;clearInterval(timer);timer=null; }
  function refresh() {
    const focused=document.activeElement;
    const key=['data-st-person','data-st-scheme','data-st-circle','data-st-day','data-st-action','data-st-mode','data-st-metric'].find(k=>focused?.hasAttribute(k));
    const selector=key?`#${activeView} [${key}="${CSS.escape(focused.getAttribute(key))}"]`:null;
    hooks.render();
    if(selector)$(selector)?.focus({preventScroll:true});
    drawCharts();
  }
  function updateRun() {
    if(!snapshot)return;
    const focused=document.activeElement;
    const key=['data-st-day','data-st-action'].find(k=>focused?.hasAttribute(k));
    const focusSelector=key?`#run [${key}="${CSS.escape(focused.getAttribute(key))}"]`:null;
    const node=$('#story-run-body');
    if(node&&activeView==='run')node.innerHTML=runBody();
    const start=$('#story-start');if(start)start.textContent=playing?'暂停回放':day>0&&day<14?'继续回放 →':'开始模拟 →';
    drawCharts();
    if(focusSelector)$(focusSelector)?.focus({preventScroll:true});
  }
  function chooseDay(next) { stop();day=Math.min(maxDay(),Math.max(0,next));persist();updateRun(); }
  function play() {
    stop();
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){day=maxDay();persist();updateRun();return;}
    playing=true;
    timer=setInterval(()=>{if(activeView!=='run'||document.hidden){stop();persist();return;}day=Math.min(day+1,maxDay());if(day===maxDay())stop();persist();updateRun();},1500);
    updateRun();
  }
  async function calculate(overrides={},autoplay=false) {
    if(calculating||!snapshot)return false;
    calculating=true;
    const currentRevision=revision;
    try {
      if(hooks.beforeMutation && await hooks.beforeMutation()!==true)return false;
      if(!snapshot||revision!==currentRevision)return false;
      stop();
      const next=runStory({...snapshot.params,...overrides});
      if(hooks.libraryMode)assertSavedState({...getState(),snapshot:next});
      else if(!validateStory(next).valid)throw new Error('新结果未通过一致性校验');
      if(next.runId!==snapshot.runId){previous=[{version:STORY_VERSION,runId:snapshot.runId,params:snapshot.params,results:snapshot.scenarios.map(s=>({id:s.id,name:s.name,...s.frames.at(-1),agents:undefined}))},...previous.filter(s=>s.runId!==snapshot.runId)].slice(0,2);}
      snapshot=next;day=0;if(autoplay)guide=false;savedAt=new Date().toISOString();if(hooks.libraryMode)contextOptions.saved=false;persist('result');refresh();hooks.navigate('run');
      if(autoplay&&!guide)play();
      hooks.toast(hooks.libraryMode?'情境已重新计算到编辑草稿，请保存案例以保留本轮结果':'情境已重新计算，人物经历与结果已保存');
      return true;
    } catch(error){hooks.toast(`未完成计算：${error.message}`);return false;}
    finally {calculating=false;}
  }
  function download(content,name,type='text/plain;charset=utf-8') {
    const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function showParameters() {
    hooks.detail('修改情境条件',`<p>改变过程条件，不直接填写治理效果。相同种子保留相同初始人物和外部随机条件。</p><form id="story-parameters" class="st-parameter-form"><label>同类内容推荐强度<select name="recommendation">${[.6,1,1.4].map(v=>`<option value="${v}"${v===snapshot.params.recommendation?' selected':''}>${v===.6?'较弱':v===1?'常规':'较强'} · ×${v}</option>`).join('')}</select></label><label>协同方案 · 每日人工名额<select name="humanSlots">${[0,3,8].map(v=>`<option value="${v}"${v===snapshot.params.humanSlots?' selected':''}>${v} 个</option>`).join('')}</select></label><label>支持开始日<select name="interventionDay">${[4,6,9].map(v=>`<option value="${v}"${v===snapshot.params.interventionDay?' selected':''}>第 ${v} 个虚构日</option>`).join('')}</select></label><label>固定随机种子<input type="number" name="seed" min="1" max="2147483647" step="1" required value="${snapshot.params.seed}"></label><p class="s-note">本案例固定60人、14个虚构日；这些参数是故事设定，不是实测值。</p><div class="s-actions"><button class="button" type="submit">${hooks.libraryMode?'重新推演到草稿':'重新推演并保存'} →</button><button class="button secondary" type="button" data-st-action="defaults">恢复默认</button></div></form>`);
  }
  function showPersonLog() {
    const a=personFrame();
    hooks.detail(`${profile().name} · 第${day}日的过程记录`,`<span class="st-fiction">程序生成日志 · 非真实聊天</span>${selectedEvidence().replace(/<button[\s\S]*?<\/button>/,'')}<h3>进入下一日的状态</h3><p>掌控感 ${num(a.control)}；情绪压力 ${num(a.emotion)}；记忆 ${num(a.memory)}。</p><details><summary>查看完整结构化记录（含计算因素）</summary><pre class="st-json">${esc(JSON.stringify(a,null,2))}</pre></details>`,true);
  }
  function showAllLogs() {
    hooks.detail(`${profile().name} · 14天的故事证据`,`<p>${esc(shorts[selected])}分支。点击日期返回故事现场。记录来自此轮计算，不是真实访谈或对话。</p><div class="st-log-list">${scene().frames.map(f=>{const a=f.agents.find(p=>p.id===person);return `<article><button data-st-jump="${f.day}">第 ${f.day} 日 ↗</button><div><b>${esc(a.action)}</b><p>${esc(a.exposure?.title)} · ${esc(a.appraisal)}</p><small>${esc(a.support?.text)}<br>掌控感 ${num(a.control)} / 压力 ${num(a.emotion)}</small></div></article>`;}).join('')}</div>`,true);
  }
  function showMethod() {
    hooks.detail('情境设定与推演边界',`<span class="st-fiction">虚构世界，真实执行的计算过程</span><h3>不是把一段剧本配上曲线</h3><p>程序逐日读取事件和内容，结合人物属性、昨日状态及同伴反馈，形成理解、行动、支持接触和下一日状态。人物日志与群体图表来自同一次运算。</p><h3>哪些是真实的，哪些是虚构的？</h3><p>调查背景为已载入的公开统计。60名人物、14天事件、关系、解释性语句和所有状态评分均为虚构；分档人数只近似参考调查比例，未由真实微观数据校准。</p><p>大模型辅助编写规则与叙事情境，平台没有实时调用远程大模型。模板语句表达计算分支，不是从真人收集的原话。</p><h3>当前参数</h3><p>推荐 ×${snapshot.params.recommendation}；人工 ${snapshot.params.humanSlots} 名额/日；第${snapshot.params.interventionDay}日介入；种子 ${snapshot.params.seed}。</p><p>掌控感、情绪压力为0—100内部评分；压力记忆是内部累积量。低于40分只是演示筛选条件，不是实际风险诊断。固定种子可复现不等于现实有效。</p><details><summary>模型来源与假设对象</summary><pre class="st-json">${esc(JSON.stringify(snapshot.provenance,null,2))}</pre></details><p class="s-note">版本 ${esc(STORY_VERSION)} / ${esc(snapshot.runId)}</p><button class="text-button" data-action="sources">查看真实调查出处 ↗</button>`,true);
  }
  function showTalk() {
    hooks.detail('六幕讲解稿 · 人智协同主线',`<p class="s-note">前五幕沿人智协同分支，依次跟随A、B和C；末幕比较三个方案。点击章节会同步切换到对应人物与方案。数值来自当前保存结果。</p>${artifacts().talkTrack.map(t=>`<article class="st-talk-section"><button class="text-button" data-st-jump="${t.day}" data-st-talk-person="${t.day===4?'p06':t.day===6?'p38':'p01'}">第${t.day}日 · ${esc(t.title)} ↗</button><p>${esc(t.text)}</p></article>`).join('')}<button class="button secondary" data-st-action="talk-download">下载讲解稿 ↓</button>`,true);
  }
  function showHistory() {
    const current={runId:snapshot.runId,params:snapshot.params,results:snapshot.scenarios.map(s=>({id:s.id,...s.frames.at(-1)}))};
    hooks.detail('不同条件下的故事结局',`<p>保留当前与最近两轮不同参数的结果摘要，完整逐日日志只在当前快照中。对比指标：第14日平均掌控感，0—100模型内评分。</p><div class="s-table-scroll"><table class="s-data-table"><thead><tr><th>参数版本</th><th>常规</th><th>AI</th><th>协同</th></tr></thead><tbody>${[current,...previous].map((r,i)=>`<tr><th>${i===0?'当前':'此前'} · ${esc(r.runId)}<small><br>推荐×${r.params.recommendation} / 人工${r.params.humanSlots} / 第${r.params.interventionDay}日 / 种子${r.params.seed}</small></th>${['baseline','ai','collab'].map(id=>`<td>${num(r.results.find(s=>s.id===id)?.meanControl)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`,true);
  }
  async function action(name) {
    if(!hooks.getTask())return;
    if(!snapshot){
      if(name==='start'&&hooks.libraryMode&&supportedTask()){
        try{initialize(hooks.getTask().storyParams||{});refresh();hooks.navigate('run');play();}
        catch(error){hooks.toast(`未完成计算：${error.message}`);}
      }
      return;
    }
    if(name==='score-help')return hooks.detail('为什么有时看到相同分数？',`<h3>先分清比较的是什么</h3><p><b>同一时点的三个方案：</b>采用同一批人物和外部条件，默认第${snapshot.params.interventionDay}日才开始采取不同措施。之前曲线重合是为了公平比较，不是三组独立人群。</p><p><b>不同合成人物：</b>A、B、C的初始状态不同，人物经历和最终状态也分别计算。</p><p><b>重复创建任务：</b>当前自然交互只匹配一个固定故事；仅改描述文字，不会自动改变人物与规则。相同参数和随机种子会复现相同结果。可在“情境参数”中修改推荐强度、介入日、人工名额或种子。</p><p><b>显示精度：</b>一位小数可能把微小差异显示成一样，曲线旁数值现保留两位小数；仅用于核对模型计算，不代表实测精度。</p><div class="s-actions"><button class="button" data-st-jump="14">查看最终结果 →</button><button class="button secondary" data-st-action="parameters">查看实际参数</button></div>`);
    if(name==='start'){if(playing){stop();persist();updateRun();return;}if(hooks.libraryMode){guide=false;if(day===maxDay())day=0;persist();play();return;}if(day>0&&day<14){play();return;}return calculate({},true);}
    if(name==='guide'){stop();guide=!guide;if(guide)day=0;persist();refresh();return;}
    if(name==='prev'||name==='next')return chooseDay(day+(name==='next'?1:-1));
    if(name==='prev-chapter'||name==='next-chapter'){const steps=chapters();return chooseDay(name==='next-chapter'?steps.find(d=>d>day)??14:[...steps].reverse().find(d=>d<day)??0);}
    if(name==='parameters'){if($('#detail-dialog').open)$('#detail-dialog').close();return showParameters();}
    if(name==='defaults'){$('#detail-dialog').close();return calculate(STORY_DEFAULTS,false);}
    if(name==='method')return showMethod();
    if(name==='person-log')return showPersonLog();
    if(name==='all-logs')return showAllLogs();
    if(name==='follow'){day=0;guide=true;persist();refresh();hooks.navigate('run');return;}
    if(name==='replay-intervention'){chooseDay(snapshot.params.interventionDay);guide=true;persist();refresh();hooks.navigate('run');return;}
    if(name==='table')return hooks.detail('逐日群体数值',`<p>${metric==='meanEmotion'?'情绪压力':'掌控感'}平均值 · 0—100内部评分，非调查百分比。</p><div class="s-table-scroll"><table class="s-data-table"><thead><tr><th>虚构日</th>${snapshot.scenarios.map(s=>`<th>${shorts[s.id]}</th>`).join('')}</tr></thead><tbody>${scene('baseline').frames.map(f=>`<tr><th>第${f.day}日</th>${snapshot.scenarios.map(s=>`<td>${num(s.frames[f.day][metric])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`,true);
    if(name==='history')return showHistory();
    if(name==='talk')return showTalk();
    if(name==='talk-download'){download(artifacts().talkTrack.map(t=>`第${t.day}日｜${t.title}\n${t.text}`).join('\n\n'),`情境推演讲解稿-${snapshot.runId}.txt`);return;}
    if(name==='brief')return hooks.detail('治理推演简报 · 故事情境',`<div class="s-actions"><button class="button" data-st-action="brief-download">下载简报</button><button class="button secondary" data-st-action="brief-copy">复制简报</button><button class="button secondary" data-st-action="print">打印 / 另存 PDF</button></div>${artifacts().storyHTML}`,true);
    if(name==='brief-download'){download(artifacts().storyMarkdown,`情境推演简报-${snapshot.runId}.md`,'text/markdown;charset=utf-8');return;}
    if(name==='brief-copy'){try{await navigator.clipboard.writeText(artifacts().storyMarkdown);hooks.toast('推演简报已复制');}catch{hooks.detail('复制简报',`<textarea class="st-copy" readonly>${esc(artifacts().storyMarkdown)}</textarea>`);}return;}
    if(name==='print'){window.print();return;}
    if(name==='json'){download(JSON.stringify(snapshot,null,2),`情境推演完整过程-${snapshot.runId}.json`,'application/json');hooks.toast('已发起完整过程下载');}
  }
  function selectScenario(id) {
    if(!snapshot||!snapshot.scenarios.some(s=>s.id===id))return;
    selected=id;persist();
    if(activeView==='compare'){
      $('#story-compare-detail').innerHTML=compareDetail();$$('[data-st-circle]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.stCircle===id));
    }else refresh();
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-st-action]');if(button)return action(button.dataset.stAction);
    if(!hooks.getTask())return;
    const mode=event.target.closest('[data-st-mode]');if(mode){const [view,next]=mode.dataset.stMode.split(':');if(Object.hasOwn(modes,view)&&['story','observed'].includes(next)){modes[view]=next;persist();refresh();}return;}
    if(!snapshot)return;
    const p=event.target.closest('[data-st-person]');if(p){person=p.dataset.stPerson;persist();refresh();return;}
    const scheme=event.target.closest('[data-st-scheme],[data-st-circle]');if(scheme){selectScenario(scheme.dataset.stScheme||scheme.dataset.stCircle);return;}
    const d=event.target.closest('[data-st-day]');if(d){chooseDay(Number(d.dataset.stDay));return;}
    const q=event.target.closest('[data-st-question]');if(q){question=Number(q.dataset.stQuestion);persist();$('#story-answer').innerHTML=answerHTML();$$('[data-st-question]').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.stQuestion)===question));drawCharts();return;}
    const m=event.target.closest('[data-st-metric]');if(m){metric=m.dataset.stMetric;persist();refresh();return;}
    const jump=event.target.closest('[data-st-jump],[data-st-follow]');if(jump){stop();if(jump.dataset.stFollow)person=jump.dataset.stFollow;if(jump.dataset.stTalkPerson){person=jump.dataset.stTalkPerson;selected='collab';}day=jump.dataset.stJump?Number(jump.dataset.stJump):0;guide=true;$('#detail-dialog').close();persist();refresh();hooks.navigate('run');return;}
    const v=event.target.closest('[data-st-variant]');if(v){const params={capacity:{humanSlots:0},early:{interventionDay:4},recommend:{recommendation:1.4}}[v.dataset.stVariant];if(params)return calculate(params,false);}
  });
  document.addEventListener('input',event=>{if(snapshot&&event.target.id==='story-day'){const next=Number(event.target.value);if(!Number.isInteger(next)||next<0||next>maxDay())return;stop();day=next;persist();$('#story-stage').innerHTML=stageHTML();$('#story-narration').innerHTML=narrationHTML();const out=$('output[for="story-day"]');out.textContent=`第 ${day} / 14 日`;const c=$('[data-st-chart="run"]');if(c)c.dataset.day=day;const legend=$('.st-run-chart .st-chart-legend');if(legend)legend.outerHTML=chartLegend(day,false,'meanControl');const note=$('#story-phase');if(note)note.innerHTML=phaseNote();const caption=$('.st-run-chart>.s-sub');if(caption)caption.textContent=`第 ${day} 日 · ${day===0?'初始平均值':day===14?'最终平均值':'当前过程值'} · 60 人平均掌控感 · 0—100 内部评分`;drawCharts();}});
  document.addEventListener('change',event=>{if(snapshot&&event.target.id==='story-day'){updateRun();$('#story-day')?.focus({preventScroll:true});}});
  document.addEventListener('submit',event=>{if(event.target.id!=='story-parameters')return;event.preventDefault();if(!snapshot)return;const data=new FormData(event.target);$('#detail-dialog').close();return calculate(Object.fromEntries(['seed','recommendation','humanSlots','interventionDay'].map(key=>[key,Number(data.get(key))])),false);});
  document.addEventListener('pointerover',event=>{const b=event.target.closest('[data-st-circle]');if(b&&event.pointerType!=='touch'&&b.dataset.stCircle!==selected)selectScenario(b.dataset.stCircle);});
  document.addEventListener('focusin',event=>{const b=event.target.closest('[data-st-circle]');if(b&&b.dataset.stCircle!==selected)selectScenario(b.dataset.stCircle);});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();persist();updateRun();}});
  const resize=new ResizeObserver(drawCharts);if($('.content'))resize.observe($('.content'));
  return {load,renderAgents,renderRun,renderMindset,renderCompare,renderResults,drawCharts,getState,restoreState,clear,initialize,updateContext,exportArtifacts,hasSnapshot(){return !!snapshot;},onNavigate(view){const changed=activeView!==view;activeView=view;if(view!=='run')stop();if(hooks.libraryMode&&changed)persist();drawCharts();},reset(){stop();day=0;person='p01';selected='collab';guide=false;persist();},getSnapshot(){return hooks.libraryMode ? cloneState(snapshot??null) : snapshot;}};
}
