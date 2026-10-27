import { buildBriefHTML, buildBriefMarkdown, downloadEvidence, downloadBrief, printBrief } from './reports.js';
import { createStoryWorkspace } from './story-ui.js';
import { createCaseLibrary } from './case-library.js';
import { validateCaseSnapshot, validateEvidencePackage, emptyEvidence } from './case-snapshot.js';
import { buildStoryHTML, buildStoryMarkdown, buildTalkTrack } from './story-report.js';
import { EVENT_MODEL, EVENT_CASE_ID, eventPrompt, buildEventTask, buildEventEvidence, matchesEventPrompt, eventPromptWarnings, validateEventStudy } from './event-case.js';
import { createEventWorkspace, buildEventBriefMarkdown } from './event-workspace.js';
import { PERSONA_MODEL, personaPrompt, buildPersonaTask, buildPersonaEvidence, matchesPersonaPrompt, validatePersonaStudy } from './persona-case.js';
import { createPersonaWorkspace, buildPersonaBriefMarkdown } from './persona-workspace.js';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const h = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = value => typeof value === 'number' && Number.isFinite(value) ? value.toLocaleString('zh-CN', {maximumFractionDigits:1}) : '未提供';
const percent = value => typeof value === 'number' && Number.isFinite(value) ? `${value.toFixed(1)}%` : '未提供';
const signed = value => typeof value === 'number' && Number.isFinite(value) ? `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toFixed(1)}` : '—';
const safeURL = value => /^https:\/\//.test(String(value)) ? h(value) : '#';
const names = {config:'任务配置',agents:'数字青年',run:'模拟运行',mindset:'群体心态',compare:'治理对比',results:'结果中心'};
const STORAGE = 'youthmind-survey-applied-v1';
const anonymousPrompt = text => String(text || '').replaceAll('林晓','A').replaceAll('陈屿','B').replaceAll('许宁','C');
const tones = ['var(--accent)','var(--warning)','var(--positive)'];
const SCENARIOS = [
  {name:'常规信息服务',short:'常规服务',description:'作为待设计的参照服务，记录常规信息发布与现有支持渠道。',need:'需补充实际服务内容、参与者分组与前后测记录。'},
  {name:'AI信息支持',short:'AI信息支持',description:'考察 AI 辅助信息检索、解答与资源匹配能否改善支持的可及性。',need:'需补充 AI 接触日志、内容类型、推荐参数与支持结果。'},
  {name:'人智协同支持',short:'人智协同',description:'考察 AI 信息服务与同伴、教师或专业支持人员的协同方式。',need:'需补充人际转介、持续互动及实际支持获得的观测。'}
];
const EXAMPLE = '以大学生调查2015—2025作为研究背景，建立求职受挫后的信息接触与社会支持情境。群体与基线：60名合成数字青年，关注A、B、C，所有人物和评分明确标为虚构。社会/AI环境：推演14个虚构日，经历岗位缩招、同类消息重复推荐与新岗位机会。互动与治理：比较常规服务、AI信息支持、人智协同，加入同伴反馈与记忆累积；默认第6日介入，每日3个人工名额。数据：真实调查单独保留背景；根据人物接触、理解、行动和实际获得的支持逐日计算，并保存完整日志和结果，提供逐幕讲解。';
let evidence = null;
let task = null;
let draft = null;
let evidenceError = '';
let selectedCapital = 0;
let selectedScheme = 0;
let selectedQuestion = 0;
let currentView = 'home';
let toastTimer;
let library = null;
let loadedEvidence = null;
let currentPrompt = '';
let currentDataDraft = null;
let eventStudyCache = null;
let personaStudyCache = null;
const isEventCase = () => task?.modelId === EVENT_MODEL;
const isPersonaCase = () => task?.modelId === PERSONA_MODEL;
const isEventFamily = () => isEventCase() || isPersonaCase();
async function loadEventStudy() {
  if(eventStudyCache)return eventStudyCache;
  const response=await fetch('./data/event-study.json',{cache:'no-store'});
  if(!response.ok)throw new Error('新事件资料暂未载入，请检查本地服务');
  eventStudyCache=validateEventStudy(await response.json());return eventStudyCache;
}
async function loadPersonaStudy() {
  if(personaStudyCache)return personaStudyCache;
  const response=await fetch('./data/persona-study.json',{cache:'no-store'});
  if(!response.ok)throw new Error('画像对照资料暂未载入，请检查本地服务');
  personaStudyCache=validatePersonaStudy(await response.json(),await loadEventStudy());return personaStudyCache;
}

function captureCase(overrideName) {
  const capturedTask=task?{...task,...(overrideName?{name:overrideName}:{})}:null;
  const story=!isEventFamily()&&simulationUI.hasSnapshot()?simulationUI.getState():null;
  if(story&&overrideName)story.snapshot.title=overrideName;
  const savedArtifacts=!overrideName?library?.getArtifacts():null;
  return structuredClone({schemaVersion:1,task:capturedTask,evidence:evidence||emptyEvidence(),story,
    ui:{view:currentView,selectedCapital,selectedScheme,selectedQuestion,dataDraft:currentDataDraft,overview:$('.overview-node.selected')?.dataset.overview||'population',...(isEventCase()?{eventView:eventUI.getState()}:{}),...(isPersonaCase()?{personaView:personaUI.getState()}:{})},prompt:currentPrompt||task?.rawPrompt||'',
    artifacts:savedArtifacts||(isPersonaCase()?{personaMarkdown:buildPersonaBriefMarkdown(evidence.personaStudy,capturedTask),eventMarkdown:buildEventBriefMarkdown(evidence.eventStudy,capturedTask)}:isEventCase()?{eventMarkdown:buildEventBriefMarkdown(evidence.eventStudy,capturedTask)}:{...(story?{storyHTML:buildStoryHTML(story.snapshot),storyMarkdown:buildStoryMarkdown(story.snapshot),talkTrack:buildTalkTrack(story.snapshot)}:{}),...(capturedTask?{observedHTML:buildBriefHTML(evidence,capturedTask),observedMarkdown:buildBriefMarkdown(evidence,capturedTask)}:{})})});
}
function restoreCase(snapshot,view) {
  validateCaseSnapshot(snapshot);
  // Validate first; then replace every case-owned field as a single workspace switch.
  if(snapshot.story)simulationUI.restoreState(snapshot.story);else simulationUI.clear();
  evidence=structuredClone(snapshot.evidence);task=structuredClone(snapshot.task);draft=null;
  eventUI.clear();if(isEventCase())eventUI.restoreState(snapshot.ui.eventView||{});
  personaUI.clear();if(isPersonaCase())personaUI.restoreState(snapshot.ui.personaView||{});
  currentPrompt=snapshot.prompt;currentDataDraft=snapshot.ui.dataDraft||null;
  selectedCapital=Math.max(0,Math.min(2,snapshot.ui.selectedCapital||0));selectedScheme=Math.max(0,Math.min(2,snapshot.ui.selectedScheme||0));selectedQuestion=Math.max(0,Math.min(5,snapshot.ui.selectedQuestion||0));
  currentView=view||snapshot.ui.view||'config';$('#chat-input').value=currentPrompt;
  overviewSelect($(`[data-overview="${snapshot.ui.overview||'population'}"]`));
  for(const id of ['config-dialog','detail-dialog'])if($('#'+id).open)$('#'+id).close();
}
function downloadText(text,name,type) {const url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=url;a.download=name.replace(/[\\/:*?"<>|]/g,'_');a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function openDataEditor() {
  if(isEventFamily())return showDetail('案例数据与来源',sourcesHTML()+'<p>本案例包含关联记录与来源校验。若更新资料，请建立新数据版本，避免仅替换某个总数而造成明细不一致。</p>',true);
  showDetail('案例数据',`<p>只编辑当前副本。确认应用后，旧推演结果将从副本移除，需要重新运行；固定版本保持不变。</p><div class="s-actions"><button class="button secondary" data-action="choose-evidence-file">导入证据 JSON</button><button class="text-button" data-action="download-evidence">导出当前证据格式 ↓</button><input id="case-evidence-file" type="file" accept=".json,application/json" hidden></div><label class="s-note" for="case-evidence-json">证据包 · case_id、case_label、sources、observations、missing_evidence；缺失值用 null</label><textarea id="case-evidence-json" class="cl-data-editor" spellcheck="false">${h(currentDataDraft||JSON.stringify(evidence,null,2))}</textarea><p id="case-evidence-error" class="cl-error" role="alert"></p><div class="s-actions"><button class="button" data-action="apply-data">校验并应用到副本</button><button class="button secondary" data-close-dialog>暂不应用</button></div>`,true);
}
function applyDataEditor() {
  try{
    const next=validateEvidencePackage(JSON.parse($('#case-evidence-json').value));
    if(next.sources.length===0||next.observations.length===0)throw new Error('请至少提供一条有来源的观测；尚无数据时可以直接保存配置草稿');
    if(!library.beginEdit())return;evidence=structuredClone(next);if(task)task.caseId=next.case_id;
    currentDataDraft=null;simulationUI.clear();library.markDirty();$('#detail-dialog').close();renderAll();show('config');toast('证据已应用到编辑副本，旧推演结果已清除');
  }catch(error){$('#case-evidence-error').textContent=`未应用：${error.message}`;}
}
document.addEventListener('click',event=>{if(event.target.closest('[data-action="choose-evidence-file"]'))$('#case-evidence-file')?.click();});
document.addEventListener('change',async event=>{
  if(event.target.id!=='case-evidence-file')return;
  const file=event.target.files[0];if(!file)return;
  try{if(file.size>2*1024*1024)throw new Error('证据文件请控制在2 MB以内');const text=await file.text();validateEvidencePackage(JSON.parse(text));$('#case-evidence-json').value=text;currentDataDraft=text;library.markDirty();$('#case-evidence-error').textContent='文件已读取，尚未应用。';}catch(error){$('#case-evidence-error').textContent=error.message;}
});
document.addEventListener('input',event=>{if(event.target.id==='case-evidence-json'){currentDataDraft=event.target.value;library.markDirty();}});

function validateEvidence(data) {
  if (!data || !Array.isArray(data.observations) || !Array.isArray(data.sources) || !data.case_id) throw new Error('数据包结构不完整');
  const keys = new Set();
  for (const item of data.observations) {
    if (!item.id || !Number.isInteger(item.year) || (item.value !== null && (typeof item.value !== 'number' || !Number.isFinite(item.value)))) throw new Error('观测字段或数值类型无效');
    if (!['percent','responses','records','accounts'].includes(item.unit)) throw new Error('观测单位尚不支持');
    if (item.value !== null && (item.value < 0 || item.unit === 'percent' && item.value > 100)) throw new Error('观测数值超出允许范围');
    const key = `${item.id}/${item.year}`;
    if (keys.has(key)) throw new Error('存在重复观测');
    keys.add(key);
    if (!data.sources.some(source => source.id === item.source_id)) throw new Error('观测缺少来源');
  }
  for (const change of data.derived_changes || []) {
    const from = data.observations.find(item => item.id === change.id && item.year === change.year_from);
    const to = data.observations.find(item => item.id === change.id && item.year === change.year_to);
    if (from?.value != null && to?.value != null && Math.abs(to.value - from.value - change.value) > 0.00001) throw new Error('差值与原始观测不一致');
  }
  return data;
}
async function loadEvidence() {
  try {
    const response = await fetch('./data/evidence.json', {cache:'no-store'});
    if (!response.ok) throw new Error(`无法读取数据包 (${response.status})`);
    evidence = validateEvidence(await response.json());
    evidenceError = '';
    return evidence;
  } catch (error) {
    evidenceError = error.message;
    return null;
  }
}
const ready = loadEvidence();
const obs = (id, year = 2025) => evidence?.observations.find(item => item.id === id && item.year === year);
const value = (id, year = 2025) => obs(id, year)?.value ?? null;
const difference = id => value(id,2015) !== null && value(id,2025) !== null ? Math.round((value(id,2025) - value(id,2015)) * 10) / 10 : null;
const comparable = prefix => [...new Set(evidence.observations.filter(item => item.id.startsWith(prefix) && item.unit === 'percent' && value(item.id,2015) !== null && value(item.id,2025) !== null).map(item => item.id))];
const label = id => (obs(id)?.label || id || '暂无可比参与指标').replace(/^生活掌控感：/,'');
const strongestParticipation = () => comparable('participation.').sort((a,b)=>Math.abs(difference(b))-Math.abs(difference(a)))[0];
const direction = change => change === null ? '暂无可比数据' : change > 0 ? '上升' : change < 0 ? '下降' : '保持不变';
function controlTotalNote() {
  const values=['positive','middle','negative'].map(key=>value(`life_control.${key}`));
  if(values.some(number=>number===null))return '部分分档未提供；缺失项不参与合计。';
  return `三档合计 ${fmt(values.reduce((a,b)=>a+b,0))}%，保留原文数值，不归一化。`;
}
function activityStrip() {
  const active=value('online_activity.active'),low=value('online_activity.low');
  if(active===null||low===null||Math.abs(active+low-100)>.001)return '<p class="s-note">分布未完整提供；请查看原始数据。</p>';
  return `<div class="s-strip" aria-hidden="true"><span style="width:${active}%;--tone:var(--positive)"></span><span style="width:${low}%;--tone:var(--warning)"></span></div>`;
}
function controlBars() {
  return ['positive','middle','negative'].map((key,i)=>{const item=obs(`life_control.${key}`);return `<div class="s-bar-row"><span>${h(item?.label.split('：')[1] || ['肯定','无所谓','否定'][i])}</span>${item?.value == null ? '<span class="s-note">未提供</span>' : `<div class="s-bar-track" aria-hidden="true"><i style="width:${item.value}%;--tone:${[tones[2],tones[1],tones[0]][i]}"></i></div>`}<b>${percent(item?.value)}</b></div>`;}).join('');
}
function conclusion() {
  const items=comparable('participation.');
  const allUp=items.length>0&&items.every(id=>difference(id)>0);
  return `${allUp ? '已公开的网络与公共参与比例均上升' : items.length ? '网络与公共参与呈现两期分布差异' : '网络与公共参与缺少两期可比观测'}，生活掌控感的肯定比例${direction(difference('life_control.positive'))}。`;
}
function persist() { library?.markDirty(); }
function toast(message) { $('#toast').textContent = message; $('#toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('#toast').hidden = true; },4000); }
function caseContext() { return `<div class="s-context"><b>${h(evidence.case_label)}</b><span>2015 历史参照 / 2025 观测基线</span><span class="s-badge">公开汇总统计</span><button class="text-button" data-action="sources">原始出处 ↗</button></div>`; }
function head(view, subtitle, actions = '') { return `<header class="s-head"><div><span class="s-eyebrow">RESEARCH WORKSPACE / ${String(Object.keys(names).indexOf(view)+2).padStart(2,'0')}</span><h1>${names[view]}</h1><p>${subtitle}</p></div>${actions ? `<div class="s-actions">${actions}</div>` : ''}</header>`; }
const go = (view, text, secondary = false) => `<button class="button${secondary ? ' secondary' : ''}" data-go="${view}">${text}</button>`;
function emptyPage(view) {
  return head(view, '从一个清晰的研究问题开始。') + `<div class="s-empty"><div class="s-empty-mark" aria-hidden="true">${view === 'config' ? '启' : '—'}</div><span class="s-eyebrow">${view === 'config' ? 'NEW RESEARCH' : 'AWAITING CONFIGURATION'}</span><h2>${view === 'config' ? '还没有配置内容' : '尚未建立研究任务'}</h2><p>${view === 'config' ? '描述群体、环境、互动与治理，以及你希望使用的数据。确认配置后，再进入群体观察与研究分析。' : '在任务配置页选择数据并确认应用，这里才会载入相应内容。'}</p>${view === 'config' ? '<button class="button" data-action="open-chat">✧ 自然交互配置</button><div class="s-empty-fields"><span>群体与基线 <small>待填写</small></span><span>社会 / AI 环境 <small>待填写</small></span><span>互动与治理 <small>待填写</small></span><span>数据 <small>待选择</small></span></div>' : go('config','前往任务配置 →')}</div>`;
}
function configGroups() {
  if(task?.modelId==='unconfigured')return ['群体与基线','社会 / AI 环境','互动与治理','数据'].map((title,i)=>({title,summary:['研究对象与起点','事件、内容与推荐条件','互动方式与比较方案',`${evidence.observations.length} 条已接入观测`][i],detail:task.sections?.[i]||'尚未填写',long:i===3?'可导入同结构证据JSON或保存当前配置。接入新题材的动态模型后才能生成对应结果。':'已保留研究描述；当前尚未接入此题材的状态更新模型，不会套用求职案例的结果。'}));
  const params=task?.storyParams||{interventionDay:6,humanSlots:3};
  return [
    {title:'群体与基线',summary:'60名合成人物 · 三位故事主角',detail:`2015 年 ${fmt(value('sample_size',2015))} 份 / 2025 年 ${fmt(value('sample_size',2025))} 份有效问卷作为背景；另建60名虚构数字青年。`,long:'调查统计单独保留。故事人物、关系、资源、初始评分全部为虚构，分档人数只近似参考公开比例；没有还原真实个体或用问卷比例校准评分。'},
    {title:'社会 / AI 环境',summary:'14个虚构日 · 求职受挫与信息接触',detail:'岗位缩招、重复信息、新机会；推荐强度可在运行页修改。',long:'运行页以虚构事件驱动人物接触、理解与行动。每一日保留具体日志，情绪压力即时变化，记忆累积继续影响掌控感。人物与事件不是对真实调查经历的重建。'},
    {title:'互动与治理',summary:'三个故事分支 · 回应受名额约束',detail:task?.scenarios.map(item => item.name).join(' / ') || '可在自然交互窗口描述研究方案。',long:`常规服务、AI信息支持、人智协同共享初始人物和外部条件。根据触达、求助、回答适配性与人工排队产生结果；不固定最优方案。当前第${params.interventionDay}日介入、每日${params.humanSlots}个人工名额，可在运行页重算。`},
    {title:'数据',summary:`${evidence.observations.length} 条公开观测 · ${comparable('').length} 项两期差值`,detail:'郑雯 / 人民论坛 · 公开汇总统计，可追溯到原文。',long:'数据包保存指标标识、年份、数值、单位、来源与口径。观测值与算术差值分开存储，缺失证据单列。后续替换同结构数据文件即可更新图表与简报；新指标或微观数据需对应的适配规则。'}
  ];
}
function renderConfig() {
  if (!task) return emptyPage('config');
  return head('config','用研究语言组织任务，让证据决定展示边界。','<button class="button secondary" data-action="new-task">新建案例</button><button class="button" data-action="open-chat">✧ 自然交互配置</button>') + (task.modelId==='unconfigured'?`<div class="s-context"><b>${h(evidence.case_label)}</b><span>独立案例配置</span><button class="text-button" data-action="edit-data">接入案例数据 ↗</button></div>`:caseContext()) + `<div class="s-task-band"><div><span class="s-eyebrow">CURRENT RESEARCH</span><h2>${h(task.name)}</h2><p>${task.modelId==='unconfigured'?'先保存研究问题与材料，待接入对应模型后开展推演。':'用60名合成人物的14天，观察事件、互动与支持怎样改变一段经历。'}</p></div><span class="s-badge">配置已应用</span></div><div class="s-config-list">${configGroups().map((group,i) => `<button class="s-config-row" data-group="${i}"><i>0${i+1}</i><b>${group.title}</b><span>${h(group.summary)}<small>${h(group.detail)}</small></span><em>↗</em></button>`).join('')}</div><div class="s-bottom"><p>${task.modelId==='unconfigured'?'当前任务未生成数字青年或推演结果。':'调查背景与情境推演分层呈现。<br>故事人物、事件和评分为虚构，过程由程序实际执行。'}</p>${task.modelId==='unconfigured'?'<button class="button" data-lib="save">保存案例配置</button>':go('agents','认识故事人物 →')}</div>`;
}
function pendingCasePage(view) {return head(view,'本案例的配置与材料已独立保留。')+`<div class="s-empty"><div class="s-empty-mark" aria-hidden="true">—</div><span class="s-eyebrow">MODEL NOT CONNECTED</span><h2>等待对应模型接入</h2><p>“${h(task.name)}”尚未接入可运行的推演模型，这里不展示其他案例的人物、过程或结果。</p>${go('config','返回任务配置 →')}</div>`;}
function dataTable(items) {
  return `<div class="s-table-scroll"><table class="s-data-table"><thead><tr><th scope="col">指标</th><th scope="col">年份</th><th scope="col">原始数值</th><th scope="col">来源</th></tr></thead><tbody>${items.map(item => `<tr><td>${h(item.label)}</td><td>${item.year}</td><td>${item.unit === 'percent' ? percent(item.value) : `${fmt(item.value)} 份`}</td><td>${h(item.source_id)}</td></tr>`).join('')}</tbody></table></div>`;
}
function capitalItems() { return ['low','medium','high'].map(key => obs(`online_capital.${key}`)).filter(Boolean); }
function capitalChart() {
  const items = capitalItems();
  const total = items.reduce((sum,item) => sum + (item.value ?? 0),0);
  if (items.length !== 3 || items.some(item => item.value === null) || Math.abs(total-100)>.001) return '<p class="s-note">分布数据不完整或合计不为 100%，仅展示原始数据表。</p>' + dataTable(items);
  let offset=0;
  const rings = items.map((item,i) => {
    const result = `<circle cx="100" cy="100" r="73" fill="none" stroke="${tones[i]}" stroke-width="19" pathLength="100" stroke-dasharray="${item.value} ${100-item.value}" stroke-dashoffset="${-offset}" transform="rotate(-90 100 100)" data-capital="${i}" tabindex="0" role="button" aria-label="${h(item.label)}，${percent(item.value)}"><title>${h(item.label)} ${percent(item.value)}</title></circle>`;
    offset += item.value;
    return result;
  }).join('');
  return `<div class="s-donut-layout"><div class="s-donut"><svg viewBox="0 0 200 200" aria-label="2025 年线上社会资本分布">${rings}</svg><div class="s-donut-center"><b>2025</b><span>线上<br>社会资本</span></div></div><div class="s-legend-list">${items.map((item,i) => `<button class="s-legend-row" data-capital="${i}" aria-pressed="${selectedCapital===i}"><i class="s-swatch" style="--tone:${tones[i]}"></i><span>${h(item.label.split('：')[1])}水平</span><b>${percent(item.value)}</b></button>`).join('')}</div></div><div id="capital-detail" class="s-capital-detail" aria-live="polite">${capitalDetail()}</div>`;
}
function capitalDetail() {
  const item = capitalItems()[selectedCapital];
  if (!item) return '该分档数据未提供。';
  return `<b>${h(item.label)} · ${percent(item.value)}</b><p>这是原文报告的线上社会资本分档。分档阈值未公开，不等同于风险等级或实际获得的社会支持。</p>`;
}
function renderAgents() {
  return head('agents','先看真实群体分布，再判断是否具备个体生成条件。',go('mindset','查看两期比较 →',true)) + caseContext() + `<div class="s-samples">${[2015,2025].map(year => `<div class="s-sample"><span>${year}<br>有效问卷</span><div><b>${fmt(value('sample_size',year))}</b><small>份 · 当期调查总量</small></div></div>`).join('')}</div><div class="s-layout"><article class="s-card"><div class="s-card-head"><div><h2>线上社会资本</h2><p class="s-sub">2025 年 · 原文分档</p></div><button class="text-button" data-table="online_capital.">数据 ↗</button></div>${capitalChart()}</article><div class="s-stack"><article class="s-card"><div class="s-card-head"><div><h2>网络参与程度</h2><p class="s-sub">2025 年 · 表达、讨论与转发</p></div><button class="text-button" data-table="online_activity.">数据 ↗</button></div>${activityStrip()}<div class="s-strip-labels"><span>积极参与 <b>${percent(value('online_activity.active'))}</b></span><span>较少参与 <b>${percent(value('online_activity.low'))}</b></span></div><p class="s-note">指原文所述网络参与，不等于一般上网活跃度。</p></article><article class="s-card"><div class="s-card-head"><div><h2>生活掌控感</h2><p class="s-sub">2025 年 · 三类回答</p></div><button class="text-button" data-table="life_control.">数据 ↗</button></div><div class="s-bars">${controlBars()}</div><p class="s-note">${controlTotalNote()}</p></article></div></div><div class="s-gap-strip"><b>个体研究条件</b><span>人口交叉结构：未提供</span><span>个体档案：未提供</span><span>社会关系网络：未提供</span></div><div class="s-bottom"><p>各问项分母、权重与频数未公开；不以比例乘总问卷数还原人数。</p>${go('run','检查运行条件 →')}</div>`;
}
function dumbbell(ids) {
  if (!ids.length) return '<p class="s-note">没有可匹配的两期观测。</p>';
  const maximum = Math.max(50,...ids.flatMap(id => [value(id,2015),value(id,2025)]));
  const scale = maximum <= 50 ? 50 : 100;
  return `<div class="s-compare-chart"><div class="s-chart-head"><span>指标</span><div class="s-chart-axis"><span>0%</span><span>${scale/2}%</span><span>${scale}%</span></div><span>2015</span><span>2025</span><span>百分点</span></div>${ids.map(id => { const a=value(id,2015), b=value(id,2025); const x1=8+a/scale*184, x2=8+b/scale*184; return `<div class="s-dumbbell-row"><span>${h(label(id))}</span><svg data-plot data-a="${a}" data-b="${b}" data-scale="${scale}" viewBox="0 0 200 36" preserveAspectRatio="none" aria-hidden="true"><path d="M8 18 H192" stroke="#e4ddcf" stroke-width="1" vector-effect="non-scaling-stroke"/><path d="M8 13V23 M100 13V23 M192 13V23" stroke="#d1cab9" vector-effect="non-scaling-stroke"/><path d="M${x1} 18H${x2}" stroke="#bfae95" stroke-width="2" vector-effect="non-scaling-stroke"/><ellipse cx="${x1}" cy="18" rx="3.4" ry="4" fill="var(--ink)"/><ellipse cx="${x2}" cy="18" rx="3.4" ry="4" fill="var(--accent)"/></svg><span class="s-val">${percent(a)}</span><span class="s-val latest">${percent(b)}</span><span class="s-delta">${signed(difference(id))}</span></div>`; }).join('')}</div>`;
}
function renderRun() {
  return head('run','公开统计已接入，动态过程等待真实记录。') + caseContext() + `<div class="s-research-grid"><div><div class="s-pending-hero"><div class="s-pending-symbol" aria-hidden="true">Ⅱ</div><div><span class="s-badge pending">待补充过程数据</span><h2>观测已就位，运行尚未开始</h2><p>两期比例不能还原中间发生了什么。当前不生成模拟进度、个体响应或治理事件。</p></div></div><div class="s-readiness"><div><i>✓</i><b>公开观测</b><small>${evidence.observations.length} 条 · 已载入</small></div><div><i>✓</i><b>两期统计比较</b><small>${comparable('').length} 项 · 可查看</small></div><div class="missing"><i>—</i><b>信息接触与互动时序</b><small>未提供</small></div><div class="missing"><i>—</i><b>个体状态与行为记录</b><small>未提供</small></div></div><div class="s-actions"><button class="button s-disabled" disabled aria-describedby="run-reason">开始模拟</button>${go('mindset','先查看真实观测 →',true)}</div><p class="s-note" id="run-reason">需要可运行的状态更新模型与相应数据；本案例按“仅真实观测”模式展示。</p></div><article class="s-card"><div class="s-card-head"><div><h2>后续接入什么</h2><p class="s-sub">研究流程说明 · 非运行日志</p></div></div><ol class="s-process-list"><li><i>01</i><span>信息触达<small>内容、来源与接触时间</small></span></li><li><i>02</i><span>即时响应<small>认知评价、情绪与行为</small></span></li><li><i>03</i><span>互动与沉淀<small>关系反馈、记忆与重复测量</small></span></li></ol><p class="s-note rule">当前年份是调查时点，不是模拟时间步，也不是同一个体的连续轨迹。</p><button class="text-button" data-action="missing">查看缺失证据清单 ↗</button></article></div>`;
}
function renderMindset() {
  return head('mindset','比较两个观测时点，不将分布差异解释为个体演化。','<div class="s-year-legend"><span><i></i>2015 年</span><span><i></i>2025 年</span></div>') + caseContext() + `<div class="s-stack"><article class="s-card"><div class="s-card-head"><div><h2>生活掌控感</h2><p class="s-sub">三类回答 · 两期比例对照</p></div><span class="s-badge">公开统计</span></div>${dumbbell(comparable('life_control.'))}<div class="s-chart-foot"><p>2025 年${controlTotalNote()}差值 = 2025 年比例 − 2015 年比例。</p><button class="text-button" data-table="life_control.">原始数据 ↗</button></div></article><article class="s-card"><div class="s-card-head"><div><h2>网络与公共参与</h2><p class="s-sub">五项可比指标 · 不互斥、不合计为 100%</p></div><span class="s-badge">算术比较</span></div>${dumbbell(comparable('participation.'))}<div class="s-chart-foot"><p>不同参与方式可重叠。缺少问项分母和权重，不计算显著性或置信区间。</p><button class="text-button" data-table="participation.">原始数据 ↗</button></div></article></div><div class="s-bottom"><p>四维完整量表、交叉群体轨迹与个体追踪：当前均未提供。</p>${go('compare','查看治理研究设计 →')}</div>`;
}
function schemeDetail(index) {
  const scheme = task.scenarios[index];
  if (!scheme) return '<h2>尚未选择研究方案</h2><p>可在自然交互配置中描述需要研究的治理方案。</p>';
  return `<span class="s-eyebrow">RESEARCH DESIGN / 0${index+1}</span><h2>${h(scheme.name)}</h2><p>${h(scheme.description)}</p><p>${h(scheme.need)}</p><div class="s-effect-rows"><div><span>干预后测量</span><b>未提供</b></div><div><span>治理效果</span><b>—</b></div><div><span>方案排名</span><b>暂不可判断</b></div></div>`;
}
function renderCompare() {
  const count = task.scenarios.length;
  return head('compare','保留治理问题与证据缺口，不填写未经观测的效果。') + caseContext() + `<div class="s-scenario-layout"><div><div class="s-circles" aria-label="待研究方案选择；圆形大小与重叠不编码数据">${task.scenarios.map((scheme,i) => `<button class="s-circle" data-scheme="${i}" style="--tone:${tones[i]}" aria-pressed="${selectedScheme===i}">${h(scheme.short || scheme.name)}<span>待研究方案</span></button>`).join('')}${!count ? '<div class="s-empty"><h2>没有治理方案</h2><button class="button" data-action="open-chat">补充研究设计</button></div>' : ''}</div><p class="s-note">悬停、点击或用键盘选择方案。圆形仅作导航，不表示比例、交集或效果大小。</p></div><div class="s-scheme-detail" id="scheme-detail" aria-live="polite">${schemeDetail(selectedScheme)}</div></div><div class="s-common-baseline"><b>2025 共同观测基线</b><span>生活掌控感 · 肯定<em>${percent(value('life_control.positive'))}</em></span><span>生活掌控感 · 否定<em>${percent(value('life_control.negative'))}</em></span><span>线上社会资本 · 低<em>${percent(value('online_capital.low'))}</em></span></div><div class="s-bottom"><p>这是调查观察，不是三个实验组的前测，也不是已实施的对照组。</p>${go('results','进入结果中心 →')}</div>`;
}
const questions = ['哪个群体变化最大？','何时开始出现分化？','什么内容或互动造成变化？','治理在哪个环节起作用？','结果是否稳定？','换参数后结论还成立吗？'];
function resultAnswer(index) {
  const answers = [
    `<span class="s-badge">可描述指标变化</span><h3>${strongestParticipation() ? h(label(strongestParticipation()))+'的变化幅度最大' : '暂没有可比参与指标'}</h3><p>在 ${comparable('participation.').length} 项可比参与指标中比较百分点变化。缺少人口属性与心态指标的联合分布，无法判断哪类青年变化最大。</p>${dumbbell(strongestParticipation() ? [strongestParticipation()] : [])}<div class="s-boundary">低线上社会资本 ${percent(value('online_capital.low'))} 是 2025 年的单变量分布，不是高风险青年比例。</div>`,
    '<span class="s-badge pending">时序证据未提供</span><h3>只能定位到两个调查时点</h3><p>2015 年与 2025 年之间没有逐年公开观测，也没有可配对的个体追踪记录。不能确定分化从哪一年或哪一个时间步开始。</p><div class="s-boundary">需要多期测量、同口径指标和可核对的时间戳。</div>',
    '<span class="s-badge pending">因果证据未提供</span><h3>参与比例不能解释变化的原因</h3><p>当前没有内容曝光、互动顺序、情绪响应与心态测量之间的链接记录，不能将变化归因于 AI 内容、算法推荐或某次同伴互动。</p><div class="s-boundary">需要内容与互动日志，以及能识别因果关系的研究设计。</div>',
    '<span class="s-badge pending">机制待检验</span><h3>信息可及性与人际联结是后续研究问题</h3><p>可围绕信息获取、资源匹配、关系联结与支持获得设计观测。当前尚无干预分组与过程测量，不能判断哪个环节已经产生效果。</p><div class="s-boundary">研究方案不等于经过验证的机制。</div>',
    '<span class="s-badge pending">稳定性暂不可判断</span><h3>公开比例不足以估计统计不确定性</h3><p>目前未提供问项级分母、权重、抽样设计细节或重复实验记录，因此不报告显著性、置信区间和稳定性评分。</p><div class="s-boundary">需要微观数据与抽样说明；若进行模拟，还需多次独立运行记录。</div>',
    '<span class="s-badge pending">真实参数实验未提供</span><h3>模型扫描不能替代实证检验</h3><p>这组公开调查没有参数实验或干预对照。“情境推演”页提供人物过程与参数重算，但这些属于虚构故事，不能视为新的真实统计。</p><div class="s-boundary">请切换至“情境推演”查看已计算结果；确认真实效应仍需实际实验数据。</div>'
  ];
  return answers[index];
}
function renderResults() {
  const participation = comparable('participation.').sort((a,b) => Math.abs(difference(b))-Math.abs(difference(a)));
  const strongest = participation[0];
  return head('results','从可支持的结论出发，逐层查看依据与适用边界。','<button class="button secondary" data-action="sources">查看证据来源 ↗</button>') + caseContext() + `<section class="s-conclusion"><span class="s-eyebrow">OBSERVED FINDINGS / 公开观测结论</span><h2>${conclusion()}</h2><p>2015—2025 两期统计对照。两类指标的分布差异不构成因果关系，也不能据此评价治理效果。</p></section><div class="s-findings"><button class="s-finding" data-table="life_control."><small>生活掌控感 · 肯定</small><strong>${signed(difference('life_control.positive'))}<em>百分点</em></strong><span>${percent(value('life_control.positive',2015))} → ${percent(value('life_control.positive'))}</span></button><button class="s-finding" data-table="participation."><small>${h(label(strongest))}</small><strong>${signed(difference(strongest))}<em>百分点</em></strong><span>${strongest ? '已公开可比参与指标中变化幅度最大' : '缺少完整的两期观测'}</span></button><button class="s-finding" data-table="online_capital."><small>2025 · 低线上社会资本</small><strong>${percent(value('online_capital.low'))}</strong><span>描述分布，不作风险标签</span></button></div><div class="s-inquiry"><div class="s-questions" aria-label="继续追问">${questions.map((q,i) => `<button class="s-question" data-question="${i}" aria-pressed="${selectedQuestion===i}">${q}</button>`).join('')}</div><section class="s-answer" id="result-answer" aria-live="polite">${resultAnswer(selectedQuestion)}</section></div><div class="s-export-bar"><div><h3>治理研究简报</h3><p>十部分 · 主要发现、研究边界、任务参数与证据附件</p></div><div class="s-actions"><button class="button" data-action="brief">预览简报 ↗</button><button class="button secondary" data-action="download-brief">下载简报</button><button class="text-button" data-action="download-evidence">数据附件 ↓</button></div></div>`;
}
const simulationUI = createStoryWorkspace({libraryMode:true,getEvidence:()=>evidence,getTask:()=>task,head,detail:showDetail,toast,render:()=>{renderAll();show(currentView,false);},navigate:view=>show(view),beforeMutation:()=>library?.beforeMutation()??true,getArtifacts:()=>library?.getArtifacts(),onStoryChange:({kind})=>{if(kind==='result'){if(task)task.storyParams=simulationUI.getSnapshot()?.params;library?.markDirty();}else if(kind==='view'&&library?.getStatus().editing&&simulationUI.hasSnapshot())library.markDirty();}});
const eventUI=createEventWorkspace({getEvidence:()=>evidence,getTask:()=>task,detail:showDetail,toast,navigate:view=>show(view),openChat,getPrompt:()=>evidence?.eventStudy?eventPrompt(evidence.eventStudy):'',render:()=>{if(isEventCase()){$('#'+currentView).innerHTML=eventUI.render(currentView);eventUI.resize();}},onChange:()=>{if(library?.getStatus().editing)library.markDirty();}});
const personaUI=createPersonaWorkspace({getEvidence:()=>evidence,getTask:()=>task,detail:showDetail,toast,navigate:view=>show(view),openChat,getPrompt:()=>evidence?.personaStudy?personaPrompt(evidence.personaStudy):'',render:()=>{if(isPersonaCase()&&currentView!=='home'){$('#'+currentView).innerHTML=personaUI.render(currentView);personaUI.resize();}},onChange:()=>{if(library?.getStatus().editing)library.markDirty();}});
const renders = {config:renderConfig,agents:()=>simulationUI.renderAgents(renderAgents),run:()=>simulationUI.renderRun(),mindset:()=>simulationUI.renderMindset(renderMindset),compare:()=>simulationUI.renderCompare(),results:()=>simulationUI.renderResults(renderResults)};
function renderAll() {
  for (const view of Object.keys(names)) $('#'+view).innerHTML = !task ? emptyPage(view) : isPersonaCase()?personaUI.render(view):isEventCase()?eventUI.render(view):task.modelId==='unconfigured' && view!=='config' ? pendingCasePage(view) : renders[view]();
  const eventNames={agents:'参与者画像',run:'事件回放',mindset:'群体表达',compare:'议题比较'};
  const personaNames={agents:'数字青年',run:'推演回放',mindset:'状态轨迹',compare:'画像对照'};
  $$('.nav [data-view]').forEach(button=>{const view=button.dataset.view;if(view!=='home')button.querySelector('span').textContent=isPersonaCase()?(personaNames[view]||names[view]):isEventCase()?(eventNames[view]||names[view]):names[view];});
  document.body.classList.toggle('event-case-active',isEventFamily());
  document.body.classList.toggle('persona-case-active',isPersonaCase());
  let context=$('#event-home-context');if(!context){context=document.createElement('div');context.id='event-home-context';context.className='s-context';$('.home-hero').append(context);}context.hidden=!isEventFamily();context.style.display=isEventFamily()?'':'none';if(isEventFamily())context.innerHTML=`<b>当前案例 · ${h(task.name)}</b><span>${isPersonaCase()?'12 名配对参与者 · 有画像 / 无画像':`${fmt(evidence.eventStudy.counts.eventRecords)} 条事件记录`}</span><button class="text-button" data-go="run">${isPersonaCase()?'查看推演回放':'查看事件回放'} →</button>`;
  $('.home-actions [data-go="agents"]').textContent=isEventCase()?'查看参与者画像':'查看数字青年';
  $('#task-status').innerHTML = `<span class="status-dot"></span> ${task ? isPersonaCase()?'画像对照 · 已导入结果':isEventCase()?'事件观察 · 独立案例':task.modelId==='unconfigured'?'案例配置 · 待接入模型':'调查背景 + 情境推演' : '尚未建立任务'}${task ? `<br><b>${h(task.name)}</b>` : ''}`;
  fitCharts();
}
function fitCharts(){
  if(isEventCase())eventUI.resize();
  if(isPersonaCase())personaUI.resize();
  $$('svg[data-plot]').forEach(svg=>{const width=Math.floor(svg.getBoundingClientRect().width);if(width<20)return;const a=Number(svg.dataset.a),b=Number(svg.dataset.b),scale=Number(svg.dataset.scale),x1=8+a/scale*(width-16),x2=8+b/scale*(width-16);svg.setAttribute('viewBox',`0 0 ${width} 36`);svg.innerHTML=`<path d="M8 18 H${width-8}" stroke="#e4ddcf"/><path d="M8 13V23 M${width/2} 13V23 M${width-8} 13V23" stroke="#d1cab9"/><path d="M${x1} 18H${x2}" stroke="#bfae95" stroke-width="2"/><circle cx="${x1}" cy="18" r="4" fill="var(--ink)"/><circle cx="${x2}" cy="18" r="${a===b?2.5:4}" fill="var(--accent)"/>`;});
}
function show(view, updateHash = true) {
  if (view !== 'home' && !names[view]) view='home';
  currentView=view;
  $$('.view').forEach(item => item.classList.toggle('active',item.id===view));
  $$('.nav button').forEach(button => {button.classList.toggle('active',button.dataset.view===view); if(button.dataset.view===view) button.setAttribute('aria-current','page'); else button.removeAttribute('aria-current');});
  if (updateHash) history.pushState(null,'',`#${view}`);
  window.scrollTo({top:0,behavior:'instant'});
  fitCharts();
  simulationUI.onNavigate(view);
  eventUI.onNavigate(isEventCase()?view:null);
  personaUI.onNavigate(isPersonaCase()?view:null);
}
function dismissCover() { $('#cover').hidden=true; $('#cover').style.display='none'; document.body.classList.remove('cover-open'); }
function resetTask() {
  simulationUI.clear();
  eventUI.clear();
  personaUI.clear();
  task=null;draft=null;currentPrompt='';currentDataDraft=null;evidence=emptyEvidence();selectedCapital=0;selectedScheme=0;selectedQuestion=0;
  $('#chat-input').value='';renderAll();show('config');
}
function showDetail(title, html, wide=false) {
  $('#detail-title').textContent=title;
  $('#detail-body').innerHTML=html;
  $('#detail-dialog').classList.toggle('wide',wide);
  $('#detail-dialog').showModal();
}
function sourcesHTML() {
  if(isPersonaCase())return evidence.sources.map(source=>`<article class="s-source"><span class="s-eyebrow">${h(source.id)} / ${source.id.startsWith('M')?'模型输出':'事件采集背景'}</span><h3>${h(source.title)}</h3><p>${h(source.purpose)}</p><p>${fmt(source.rows)} 条源记录</p><details><summary>文件校验值</summary><code style="word-break:break-all">${h(source.sha256)}</code></details></article>`).join('')+'<p class="s-note">模型输出已去标识展示；合成材料未核实，生成评论与文字状态不代表真实个人经历或心理测量。</p>';
  if(isEventCase())return evidence.sources.map(source=>`<article class="s-source"><span class="s-eyebrow">${h(source.id)} / 本地导出资料</span><h3>${h(source.title)}</h3><p>${h(source.purpose)}</p><p>${fmt(source.rows)} 条源记录</p><details><summary>文件校验值</summary><code style="word-break:break-all">${h(source.sha256)}</code></details></article>`).join('')+'<p class="s-note">前端仅接入匿名元数据与汇总。原始昵称、账号、正文和个人链接未复制到网站。</p>';
  return evidence.sources.map(source => `<article class="s-source"><span class="s-eyebrow">${h(source.id)} / ${source.id==='S1' ? '本案例数值原始出处' : '辅助核验来源'}</span><h3>${h(source.title)}</h3><p>${h(source.author || source.authors?.join('、') || '')}${source.publication ? ` · ${h(source.publication)}` : ''}${source.year ? ` · ${source.year} 年` : ''}${source.issue ? `第 ${source.issue} 期` : ''}</p>${source.purpose ? `<p>${h(source.purpose)}</p>` : '<p>已接入论文公开统计；并非完整原始问卷或微观数据库。</p>'}<a href="${safeURL(source.url)}" target="_blank" rel="noopener noreferrer">打开原文 ↗</a></article>`).join('') + `<p class="s-note">数据整理日期：${h(evidence.compiled_on)}。${h(evidence.data_level)}。</p><button class="button secondary" data-action="download-evidence">下载含来源的证据 JSON</button>`;
}
function openChat() {
  draft=null;
  $('#chat-body').innerHTML='<p class="s-chat-hint">描述你的研究对象、环境条件与数据来源。系统会匹配已接入的案例，整理为四部分配置，由你确认后应用。</p><span class="s-badge">本地案例识别 · 不生成调查数据</span>';
  $('#use-example').textContent=isPersonaCase()?'使用画像对照示例 ↗':!task||isEventCase()?'使用事件观察示例 ↗':'使用大学生调查示例 ↗';
  $('#chat-input').value=anonymousPrompt(currentPrompt||task?.rawPrompt);
  $('#config-dialog').showModal();
  $('#chat-input').focus();
}
async function parseTask(rawPrompt) {
  const text=anonymousPrompt(rawPrompt.trim());
  draft=null;
  if(!text) { $('#chat-input').focus(); toast('请先输入研究描述'); return; }
  await ready;
  if(matchesPersonaPrompt(text,{eventContext:isEventFamily()})){
    try{
      const study=await loadPersonaStudy();draft={...buildPersonaTask(study,text),useBundledPersonaEvidence:true};
      const rows=[['群体与基线','12 名匿名数字参与者 A–L；同一批参与者，有画像 / 无画像配对。'],['社会 / AI 环境','4 份共享合成材料；读取既有模型输出，不现场调用模型。'],['互动与治理','逐轮回放生成评论和文字状态，比较画像条件；不计算治理效果。'],['数据','共同评论窗口为第 1–11 轮，状态对照为第 2、4、6、8、10 轮；无画像组最后阶段有缺失。']];
      $('#chat-body').innerHTML=`<p class="s-chat-prompt">${h(text)}</p><div class="s-draft"><h3>确认画像对照配置</h3><p class="s-note">匹配两份已导入的运行文件。未支持的参数仅保留在研究描述中，不会改写既有结果。当前事件案例可另存新版本，历史快照不变。</p>${rows.map(([label,copy])=>`<div class="s-draft-row"><b>${label}</b><span>${h(copy)}</span></div>`).join('')}<footer><small>合成材料与模拟输出分别标注。</small><button class="button" data-action="apply-draft">应用配置 →</button></footer></div>`;
    }catch(error){toast(error.message);draft=null;}
    return;
  }
  if(matchesEventPrompt(text)){
    try{
      const study=await loadEventStudy();draft={...buildEventTask(study,text),useBundledEventEvidence:true};
      const c=study.counts,warnings=eventPromptWarnings(text);
      const rows=[['群体与基线',`${fmt(c.allAccounts)} 个事件账号；默认观察源文件选定的 ${c.selectedAccounts} 个账号，不推断年龄或心理属性。`],['社会 / AI 环境',`${study.timeRange.start.slice(0,10)}—${study.timeRange.end.slice(0,10)}，真实日期回放；AI与推荐曝光未提供。`],['互动与治理','比较非互斥话题记录与交叉参与；未提供干预效果。'],['数据',`${fmt(c.eventPosts)} 帖子、${fmt(c.comments)} 评论、${fmt(c.historyPosts)} 历史帖子；${fmt(c.annotationRecords)} 条输入尚未标注。`]];
      $('#chat-body').innerHTML=`<p class="s-chat-prompt">${h(text)}</p><div class="s-draft"><h3>确认独立事件案例</h3><p class="s-note">匹配已接入资料，不会重算旧案例，也不会生成不存在的心理过程。${warnings.map(h).join(' ')}</p>${rows.map(([label,copy])=>`<div class="s-draft-row"><b>${label}</b><span>${h(copy)}</span></div>`).join('')}<footer><small>真实记录只读，确认后应用到独立案例副本。</small><button class="button" data-action="apply-draft">应用配置 →</button></footer></div>`;
    }catch(error){toast(error.message);draft=null;}
    return;
  }
  if (!/(大学生[\s\S]{0,20}调查|2015[\s\S]{0,20}2025|青年网络化生存|求职)/i.test(text)) {
    const caseName=text.match(/案例名称[：:]\s*([^；。\n]{1,40})/)?.[1]||text.split(/[；。\n]/)[0].slice(0,40)||'新研究案例';
    const sections=['群体与基线','社会\\s*[/／]?\\s*AI\\s*环境|社会环境','互动与治理','数据'].map(part=>text.match(new RegExp(`(?:${part})[：:]([^；\\n]+)`))?.[1]||'尚未填写');
    draft={caseId:evidence.case_id,name:caseName,rawPrompt:text,modelId:'unconfigured',dataMode:'configuration_only',scenarios:[],sections};
    $('#chat-body').innerHTML=`<p class="s-chat-prompt">${h(text)}</p><div class="s-draft"><h3>独立案例配置</h3><p class="s-note">研究描述可以保存。当前题材尚未接入模型，不会自动加载旧案例的数据或生成结果。</p>${['群体与基线','社会 / AI 环境','互动与治理','数据'].map((name,i)=>`<div class="s-draft-row"><b>${name}</b><span>${h(sections[i])}</span></div>`).join('')}<footer><small>确认后只应用配置，不自动推演。</small><button class="button" data-action="apply-draft">应用配置 →</button></footer></div>`;
    return;
  }
  if(!loadedEvidence) {toast('预置证据包暂不可用，请接入数据后重试');return;}
  const draftEvidence=evidence.case_id==='NEW-CASE'||evidence.eventStudy?loadedEvidence:evidence;
  const storyParams={seed:20260908,recommendation:1,humanSlots:3,interventionDay:6,...task?.storyParams};
  const slots=text.match(/(?:每日|每天)\s*(\d+)\s*个?人工(?:名额)?/)?.[1],dayInput=text.match(/第\s*(\d+)\s*日介入/)?.[1],seed=text.match(/种子[：:\s]*(\d+)/)?.[1];
  if(slots!==undefined&&[0,3,8].includes(Number(slots)))storyParams.humanSlots=Number(slots);
  if(dayInput!==undefined&&[4,6,9].includes(Number(dayInput)))storyParams.interventionDay=Number(dayInput);
  if(seed&&Number(seed)>=1&&Number(seed)<=2147483647)storyParams.seed=Number(seed);
  const scenarios = SCENARIOS; // This case's model comparison is explicitly fixed to three schemes.
  draft={caseId:draftEvidence.case_id,name:isEventFamily()?'求职受挫后的信息接触与社会支持':task?.name||'求职受挫后的信息接触与社会支持',baselineYear:2025,referenceYear:2015,rawPrompt:text,scenarios:scenarios.map(item=>({...item})),modelId:'job-support-story',storyParams,dataMode:'published_and_story',useBundledEvidence:evidence.case_id==='NEW-CASE'||!!evidence.eventStudy};
  const groupPreview=[['群体与基线','60名合成数字青年；调查汇总统计独立作为背景，不还原真实受访者。'],['社会 / AI 环境','14个虚构日：岗位缩招、重复信息与新机会。推荐强度 ×'+storyParams.recommendation+'。'],['互动与治理',scenarios.map(item=>item.name).join(' / ')+'；第'+storyParams.interventionDay+'日介入，每日'+storyParams.humanSlots+'个人工名额。'],['数据',draftEvidence.observations.length+' 条观测；'+draftEvidence.case_label+'。来源：'+(draftEvidence.sources[0]?.title||'待补充')]];
  $('#chat-body').innerHTML=`<p class="s-chat-prompt">${h(text)}</p><div class="s-draft"><h3>请确认这份研究配置</h3><p class="s-note"></p>${groupPreview.map(([name,copy])=>`<div class="s-draft-row"><b>${h(name)}</b><span>${h(copy)}</span></div>`).join('')}<footer><small>确认前不会填入任务及后续页面。</small><button class="button" data-action="apply-draft">应用配置 →</button></footer></div>`;
  $('#chat-body').scrollTop=$('#chat-body').scrollHeight;
  const note=$('#chat-body .s-draft>.s-note');if(note)note.textContent=`匹配现有求职支持模型：60人、14个虚构日、三方案。实际应用：第${storyParams.interventionDay}日介入，每日${storyParams.humanSlots}个人工名额，推荐×${storyParams.recommendation}，种子${storyParams.seed}。未支持的要求仅保留为研究描述。`;
}
async function action(name) {
  if(name==='open-chat') return openChat();
  if(name==='new-task'||name==='confirm-new')return library.newCase();
  if(name==='edit-data')return openDataEditor();
  if(name==='apply-data')return applyDataEditor();
  if(name==='apply-draft' && draft) {
    const candidate=structuredClone(draft), targetPersona=candidate.modelId===PERSONA_MODEL, targetEvent=candidate.modelId===EVENT_MODEL||targetPersona;
    if(library.getStatus().active&&((targetEvent&&!isEventFamily())||(!targetEvent&&isEventFamily()))){if(!await library.newCase())return;}
    let nextEvidence;
    try{nextEvidence=candidate.useBundledPersonaEvidence?buildPersonaEvidence(await loadEventStudy(),await loadPersonaStudy()):candidate.useBundledEventEvidence?buildEventEvidence(await loadEventStudy()):candidate.useBundledEvidence?structuredClone(loadedEvidence):evidence;}catch(error){toast(error.message);return;}
    if(!library.beginEdit())return;
    task=candidate;if(task.modelId==='unconfigured')task.caseId=nextEvidence.case_id;currentPrompt=task.rawPrompt;
    evidence=nextEvidence;
    delete task.useBundledPersonaEvidence;delete task.useBundledEventEvidence;delete task.useBundledEvidence;draft=null;selectedScheme=0;simulationUI.clear();eventUI.clear();personaUI.clear();library.setTitle(task.name);persist();$('#config-dialog').close();renderAll();show('config');toast(targetPersona?'已导入两组记录，可回放并另存新版本':targetEvent?'真实记录已载入独立副本；可回放、查看结果并保存版本':'配置已应用到草稿；请开始推演后另存版本');return;
  }
  if(!task) return;
  if(name==='sources') return showDetail('数据原始出处',sourcesHTML());
  if(name==='missing') return showDetail('还需要哪些证据',`<p>以下内容在本案例公开材料中未提供。补齐后才能开展对应分析。</p><ul>${evidence.missing_evidence.map(item=>`<li style="margin:14px 0;line-height:1.8">${h(item)}</li>`).join('')}</ul>`);
  if(name==='download-evidence') {downloadEvidence(evidence);toast('已发起证据附件下载');return;}
  if(name==='download-brief') {const cached=library?.getArtifacts()?.observedMarkdown;if(cached){downloadText(cached,`${task.name}-调查简报.md`,'text/markdown;charset=utf-8');}else downloadBrief(evidence,task);toast('已发起 Markdown 简报下载');return;}
  if(name==='brief') return showDetail('治理研究简报',`<div class="s-actions" style="margin-bottom:18px"><button class="button" data-action="download-brief">下载 Markdown</button><button class="button secondary" data-action="print">打印 / 另存 PDF</button><button class="text-button" data-action="download-evidence">证据附件 ↓</button></div>${buildBriefHTML(evidence,task)}`,true);
  if(name==='print') { try {await printBrief(evidence,task);} catch {toast('打印暂未打开，请下载简报后打印');} }
}
document.addEventListener('click',event => {
  const close=event.target.closest('[data-close-dialog]');
  if(close) return close.closest('dialog').close();
  const nav=event.target.closest('[data-view],[data-go]');
  if(nav) {const target=nav.dataset.view || nav.dataset.go; if(nav.closest('#home') && target==='config' && task) return action('new-task'); show(target);return;}
  const button=event.target.closest('[data-action]');
  if(button) {action(button.dataset.action);return;}
  const group=event.target.closest('[data-group]');
  if(group && task) { const index=Number(group.dataset.group),info=configGroups()[index];showDetail(info.title,`<h3>${h(info.summary)}</h3><p>${h(info.detail)}</p><p>${h(info.long)}</p><div class="s-actions"><button class="button secondary" data-action="edit-from-detail">修改研究描述</button>${index===3?'<button class="button" data-action="edit-data">编辑 / 导入数据</button>':''}</div>`);return;}
  const table=event.target.closest('[data-table]');
  if(table && task) {showDetail('原始观测数据',dataTable(evidence.observations.filter(item=>item.id.startsWith(table.dataset.table)))+'<p class="s-note">S1：郑雯《青年网络化生存与社会支持系统构建》。比例按原文保留，各问项有效分母未公开。</p><button class="text-button" data-action="sources">查看原始出处 ↗</button>');return;}
  const cap=event.target.closest('[data-capital]');
  if(cap) selectCapital(Number(cap.dataset.capital));
  const scheme=event.target.closest('[data-scheme]');
  if(scheme) selectScheme(Number(scheme.dataset.scheme));
  const question=event.target.closest('[data-question]');
  if(question) {selectedQuestion=Number(question.dataset.question);$$('[data-question]').forEach(item=>item.setAttribute('aria-pressed',item===question));$('#result-answer').innerHTML=resultAnswer(selectedQuestion);fitCharts();}
});
document.addEventListener('click',event=>{if(event.target.closest('[data-action="edit-from-detail"]')){$('#detail-dialog').close();openChat();}});
function selectCapital(index) {selectedCapital=index;$('#capital-detail').innerHTML=capitalDetail();$$('.s-legend-row').forEach(item=>item.setAttribute('aria-pressed',Number(item.dataset.capital)===index));}
function selectScheme(index) {if(!task?.scenarios[index])return;selectedScheme=index;$$('[data-scheme]').forEach(item=>item.setAttribute('aria-pressed',Number(item.dataset.scheme)===index));$('#scheme-detail').innerHTML=schemeDetail(index);}
document.addEventListener('pointerover',event=>{const button=event.target.closest('[data-scheme]');if(button && selectedScheme!==Number(button.dataset.scheme))selectScheme(Number(button.dataset.scheme));});
document.addEventListener('focusin',event=>{const button=event.target.closest('[data-scheme]');if(button)selectScheme(Number(button.dataset.scheme));});
document.addEventListener('keydown',event=>{const cap=event.target.closest('circle[data-capital]');if(cap && ['Enter',' '].includes(event.key)){event.preventDefault();selectCapital(Number(cap.dataset.capital));}});
function invalidateDraft(){if(draft){draft=null;const apply=$('[data-action="apply-draft"]');if(apply){apply.disabled=true;apply.textContent='内容已修改，请重新解析';}}}
$('#use-example').addEventListener('click',async()=>{invalidateDraft();let prompt=EXAMPLE;try{if(isPersonaCase())prompt=personaPrompt(await loadPersonaStudy());else if(!task||isEventCase())prompt=eventPrompt(await loadEventStudy());}catch(error){toast(error.message);return;}$('#chat-input').value=prompt;currentPrompt=prompt;library?.markDirty();$('#chat-input').focus();});
$('#chat-form').addEventListener('submit',async event=>{event.preventDefault();const button=$('#parse-task');button.disabled=true;button.textContent='核对数据…';try {await parseTask($('#chat-input').value);}finally {button.disabled=false;button.textContent='解析任务 →';}});
$('#chat-input').addEventListener('input',()=>{invalidateDraft();currentPrompt=$('#chat-input').value;library?.markDirty();});
$$('dialog').forEach(dialog=>{dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}});dialog.addEventListener('close',()=>{if(dialog.id==='config-dialog')draft=null;});});
$('#cover').addEventListener('click',dismissCover);
$('#cover').addEventListener('keydown',event=>{if(['Enter',' '].includes(event.key)){event.preventDefault();dismissCover();$('.nav button.active').focus();}});
const overviewCopy={population:['群体与基线','以调查统计、人口画像与关系数据建立研究基线，依据数据条件开展群体观察与数字青年研究。'],environment:['信息与社会环境','组织事件、内容、推荐与互动条件。当前案例仅包含参与比例，AI 与推荐参数尚未观测。'],state:['分层状态与时间','区分即时响应、记忆累积与稳定心态。当前可基于显式假设进行模拟；验证真实个体动态仍需个体与时序数据。'],evolution:['互动与反馈','关注人际传播、群体反馈与推荐变化。图形为机制示意，不表示当前案例已有动态测量。'],governance:['治理与结果','连接方案设计、效果比较与证据简报。真实观测与假设推算分别标注，模型结果可复算并追溯参数。']};
function overviewSelect(node){if(!node)return;$$('[data-overview]').forEach(item=>item.classList.toggle('selected',item===node));const [title,copy]=overviewCopy[node.dataset.overview];$('#overview-caption-title').textContent=title;$('#overview-caption-copy').textContent=copy;}
$$('[data-overview]').forEach(node=>{node.addEventListener('click',()=>overviewSelect(node));node.addEventListener('keydown',event=>{if(['Enter',' '].includes(event.key)){event.preventDefault();overviewSelect(node);}});});
// The home artwork illustrates the platform, never a numerical result.
const populationLabel=$('[data-overview="population"] text');
if(populationLabel)populationLabel.textContent='群体';
$('.overview-head>b').textContent='多主体、跨时间尺度研究闭环 · 机制示意';
window.addEventListener('popstate',async()=>{if(!await library?.onPopState())show(location.hash.slice(1)||'home',false);});
const chartResizeObserver=new ResizeObserver(fitCharts);
chartResizeObserver.observe($('.content'));
renderAll();
if(location.hash){dismissCover();show(location.hash.slice(1),false);}
await ready;
loadedEvidence=evidence?structuredClone(evidence):null;
await simulationUI.load();
library=createCaseLibrary({toast,validate:validateCaseSnapshot,suggestTitle:()=>task?.name||currentPrompt.split(/[；。\n]/)[0].slice(0,40)||'新研究案例',capture:captureCase,restore:restoreCase,clear:resetTask,afterRestore:()=>{renderAll();show(currentView,false);},onStatus:state=>{simulationUI.updateContext({title:state.title||task?.name||'',editable:state.editing,saved:!!state.active&&!state.editing});}});
await library.init();
window.addEventListener('qingxinjing:before-logout',event=>{if(library.getStatus().dirty&&!window.confirm('当前案例修改尚未保存。确定退出登录并放弃未保存修改吗？'))event.preventDefault();});
document.documentElement.dataset.caseLibraryReady='true';
