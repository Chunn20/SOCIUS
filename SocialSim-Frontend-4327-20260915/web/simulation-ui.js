import { simulate, validateSimulation, DEFAULT_PARAMS, MODEL_VERSION } from './simulation.js';
import { buildSimulationBriefHTML, buildSimulationBriefMarkdown, downloadSimulationBrief, downloadSimulationData, printSimulationBrief } from './simulation-reports.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const escape = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const n = v => typeof v === 'number' && Number.isFinite(v) ? v.toFixed(1) : '—';
const pct = v => typeof v === 'number' && Number.isFinite(v) ? `${v.toFixed(1)}%` : '未提供';
const pp = v => typeof v === 'number' && Number.isFinite(v) ? `${v>0?'+':v<0?'−':''}${Math.abs(v).toFixed(1)}` : '—';
const parameter = v => typeof v === 'number' && Number.isFinite(v) ? String(v) : '—';
const palette = {baseline:'#a94227',ai:'#b77a27',collab:'#3b6e52'};
const shortName = {baseline:'常规服务',ai:'AI 信息支持',collab:'人智协同'};
const CACHE = 'youthmind-model-snapshot-v1';
const questionTitles=['哪个群体变化最大？','何时开始出现分化？','什么因素推动变化？','治理在哪个环节作用？','结果是否稳定？','换参数后还成立吗？'];

export function createSimulationWorkspace(hooks) {
  let snapshot=null, history=[], savedAt='', savedOrigin='已保存快照', error='';
  let frame=24, playing=false, paused=false, timer=null, activeView='home', selected='collab', question=0;
  let resultsMode='simulation',mindsetMode='observed';
  let formPressure=1,formSupport=1;
  const getEvidence=hooks.getEvidence;
  const getTask=hooks.getTask;
  const scheme=id=>snapshot?.scenarios.find(s=>s.id===id);
  const current=()=>scheme(selected) || snapshot?.scenarios[0];
  const point=(s,index=frame)=>s?.series[Math.min(index,s.series.length-1)];
  const best=()=>scheme(snapshot?.comparison.bestScenarioId);
  const phase=()=>playing ? '计算已完成 · 回放中' : paused ? '回放已暂停' : '已保存计算结果';
  function pause(){clearInterval(timer);timer=null;if(playing){playing=false;paused=true;}}
  function store(){
    try {localStorage.setItem(CACHE,JSON.stringify({snapshot,history:history.slice(0,4),savedAt}));savedOrigin='本地已保存';return true;}
    catch {savedOrigin='仅本次会话';hooks.toast('浏览器未允许保存，请下载模拟数据备份');return false;}
  }
  async function load(){
    if(!getEvidence())return;
    try {
      let cached;
      try {cached=JSON.parse(localStorage.getItem(CACHE));}catch{}
      if(cached?.snapshot && validateSimulation(cached.snapshot,getEvidence()).valid){
        snapshot=cached.snapshot;savedAt=cached.savedAt||'';savedOrigin='本地已保存';
        history=(cached.history||[]).filter(item=>validateSimulation(item,getEvidence()).valid).slice(0,4);
      } else {
        let fixture;
        try {const response=await fetch('./data/demo-simulation.json',{cache:'no-store'});if(response.ok)fixture=await response.json();}catch{}
        snapshot=fixture && validateSimulation(fixture,getEvidence()).valid ? fixture : simulate(getEvidence());
        savedAt=new Date().toISOString();savedOrigin=fixture===snapshot ? '已保存预计算' : '本地已计算';store();
      }
      frame=snapshot.params.steps;formPressure=snapshot.params.pressureMultiplier;formSupport=snapshot.params.supportMultiplier;
      error='';
    } catch(caught){error=caught.message;snapshot=null;}
  }
  function context(){return `<div class="s-context"><b>${escape(getEvidence()?.case_label)}</b><span class="sim-badge">模型推算 · 非调查观测</span><span>2025 基线 / ${snapshot?.params.steps ?? 24} 个抽象时间步</span><button class="text-button" data-action="sources">真实基线出处 ↗</button></div>`;}
  function stamp(){return `<div class="sim-save"><span>${escape(savedOrigin)} · ${escape(snapshot?.runId||'')}</span><span>固定种子 ${snapshot?.params.seed ?? '—'}</span><button class="text-button" data-sim-action="assumptions">假设与计算依据 ↗</button></div>`;}
  function missing(view){return hooks.head(view,'基于真实基线，用显式假设开展模型推演。',`<button class="button" data-sim-action="start">开始模拟 →</button>`)+context()+`<div class="s-empty"><h2>${error?'暂未生成模型结果':'正在准备模型结果'}</h2><p>${escape(error||'模型计算与调查观测分开保存，不会改写原始数据。')}</p><button class="button secondary" data-sim-action="start">重新计算</button></div>`;}
  function lineLegend(index=frame, interactive=true){return `<div class="sim-series-legend">${snapshot.scenarios.map(s=>`<${interactive?'button':'div'} ${interactive?`data-sim-select="${s.id}" aria-pressed="${selected===s.id}"`:''} class="sim-line-key" style="--series:${palette[s.id]}"><span><i></i>${escape(shortName[s.id])}</span><b>${pct(point(s,index)?.negativePercent)}</b></${interactive?'button':'div'}>`).join('')}</div>`;}
  function chartHTML(id,index=frame){return `<div class="sim-chart" id="${id}" data-sim-chart data-frame="${index}" aria-label="模拟生活掌控感否定比例的三情景轨迹"></div>`;}
  function modelNote(){return '<p class="s-note">原文未提供逐步过程或干预效果；曲线与差值来自当前假设的计算，不是调查发现。时间步不是年份或天数。</p>';}
  function stepReadout(){const state=point(current());if(!state)return '';return `<div class="sim-mechanism">${[['信息压力',state.exposure],['记忆累积',state.memory],['同伴反馈',state.peerFeedback],['支持强度',state.support]].map(([label,value])=>`<div><span>${label}</span><b>${n(value)}</b></div>`).join('')}</div><p class="s-note">${escape(current().name)} · 模型内部量；以上数值是运算变量，不是问卷得分。</p>`;}
  function frameDescription(){
    const event=[...snapshot.events].reverse().find(e=>e.step<=frame);
    return event ? `<b>T${String(event.step).padStart(2,'0')} · ${escape(event.title)}</b><span>${escape(event.description)}</span>` : '<b>T00 · 共同基线</b><span>三个方案与三个资本分档均从同一否定比例出发；分档共同初值是缺少联合分布时的演示假设。</span>';
  }
  function runButton(){return playing?'暂停回放 Ⅱ':paused?'继续回放 ▷':'开始模拟 →';}
  function renderRun(){
    if(!snapshot)return missing('run');
    return hooks.head('run','真实基线 + 显式假设，观察三个方案的动态差异。',`<button class="button secondary" data-sim-action="parameters">模拟参数</button><button class="button sim-primary" data-sim-action="start">${runButton()}</button>`)+context()+
      `<div class="sim-run-strip"><span><i class="sim-status-dot ${playing?'playing':''}"></i><b id="sim-run-status">${phase()}</b></span><span>压力 ×${parameter(snapshot.params.pressureMultiplier)} / 支持 ×${parameter(snapshot.params.supportMultiplier)}</span><button class="text-button" data-sim-action="explain">为什么原来不能运行？ ↗</button></div>
      <div class="sim-run-layout"><article class="s-card sim-main-plot"><div class="s-card-head"><div><h2>生活掌控感否定比例</h2><p class="s-sub">三情景动态推算 · 比例越低，代表模型中的否定回答越少</p></div><span class="sim-step"><b id="sim-step-label">${String(frame).padStart(2,'0')}</b> / ${snapshot.params.steps}</span></div>${chartHTML('sim-run-chart')}
      <div id="sim-run-legend">${lineLegend()}</div><div class="sim-scrub"><label for="sim-step">回看时间步</label><input id="sim-step" type="range" min="0" max="${snapshot.params.steps}" step="1" value="${frame}" aria-label="回看模拟时间步"><output id="sim-step-output" for="sim-step">T${String(frame).padStart(2,'0')}</output></div></article>
      <aside class="s-card sim-process"><div class="s-card-head"><div><h2>这一刻发生什么</h2><p class="s-sub">已计算过程 · ${escape(shortName[selected])}</p></div></div><div class="sim-event" id="sim-event">${frameDescription()}</div><div id="sim-step-readout">${stepReadout()}</div><div class="sim-observed-anchor"><span>真实基线 / 2025</span><strong>${pct(snapshot.baseline.negativePercent)}</strong><p>生活掌控感否定比例。只用于初始化模型，不代表模拟后测。</p></div></aside></div>${modelNote()}${stamp()}<div class="s-bottom"><p>计算后自动保存；动画只回放计算结果，可暂停或拖动时间步。</p><button class="button" data-go="compare">比较治理方案 →</button></div>`;
  }
  function schemeDetail(){const s=current();return `<span class="s-eyebrow">MODEL SCENARIO / ${escape(s.id.toUpperCase())}</span><h2>${escape(s.name)}</h2><p>第 ${snapshot.params.steps} 步 · 生活掌控感否定比例</p><strong class="sim-hero-value">${pct(s.final.negativePercent)}</strong><div class="s-effect-rows"><div><span>较共同初值</span><b>${pp(s.final.changeFromStartPP)} 个百分点</b></div><div><span>较常规服务减少</span><b>${n(s.final.reductionVsBaselinePP)} 个百分点</b></div><div><span>数据性质</span><b>显式假设下的模型推算</b></div></div>`;}
  function outcomeTable(){return `<div class="s-table-scroll"><table class="s-data-table sim-outcome-table"><thead><tr><th>比较方案</th><th>第 ${snapshot.params.steps} 步</th><th>较常规减少</th></tr></thead><tbody>${snapshot.scenarios.map(s=>`<tr><th scope="row"><i class="sim-table-dot" style="background:${palette[s.id]}"></i>${escape(s.name)}</th><td>${pct(s.final.negativePercent)}</td><td>${n(s.final.reductionVsBaselinePP)} 个百分点</td></tr>`).join('')}</tbody></table></div>`;}
  function renderCompare(){
    if(!snapshot)return missing('compare');
    return hooks.head('compare','在同一组假设下比较方案，把结果与计算依据放在一起。','<button class="button secondary" data-sim-action="parameters">修改参数并重算</button>')+context()+`<div class="s-scenario-layout sim-comparison-layout"><div class="sim-circle-column"><div class="s-circles sim-small-circles" aria-label="选择模拟方案；圆形不表示比例或交集">${snapshot.scenarios.map(s=>`<button class="s-circle" data-sim-scheme="${s.id}" style="--tone:${palette[s.id]}" aria-pressed="${selected===s.id}"><b>${escape(shortName[s.id])}</b><span>模拟方案</span></button>`).join('')}</div><p class="sim-circle-caption">悬停或点击切换方案。圆形不编码效果大小或交集。</p></div><div class="s-scheme-detail" id="sim-scheme-detail" aria-live="polite">${schemeDetail()}</div></div><div class="sim-compare-summary"><div><span class="s-eyebrow">COMPARABLE OUTCOMES</span><h2>同一初值，不同路径</h2><p>共同初值 ${pct(snapshot.baseline.negativePercent)}；其余差异由预设支持机制产生，尚未经过实证校准。</p></div>${outcomeTable()}</div>${stamp()}<div class="s-bottom"><p>排名描述的是模型输出，不是治理方案的真实有效性证明。</p><button class="button" data-go="results">查看结果与解释 →</button></div>`;
  }
  function modeSwitch(view,mode){return `<div class="sim-mode-switch" aria-label="结果类型"><button data-sim-mode="${view}:observed" aria-pressed="${mode==='observed'}">调查观测</button><button data-sim-mode="${view}:simulation" aria-pressed="${mode==='simulation'}">模型推算</button><span>两类结果分别保存、分别解释</span></div>`;}
  function renderMindset(observedRenderer){
    if(mindsetMode==='observed')return observedRenderer().replace('</header>','</header>'+modeSwitch('mindset','observed'));
    if(!snapshot)return missing('mindset');
    return hooks.head('mindset','调查比例不等于动态轨迹；以下展示已保存的模型推算。')+modeSwitch('mindset','simulation')+context()+`<article class="s-card"><div class="s-card-head"><div><h2>群体心态的模拟演化</h2><p class="s-sub">生活掌控感否定比例 · 共同纵轴 · 抽象时间步</p></div><button class="text-button" data-sim-action="table">逐步数据 ↗</button></div>${chartHTML('sim-mindset-chart',snapshot.params.steps)}${lineLegend(snapshot.params.steps,false)}</article>${modelNote()}${groupChanges()}${stamp()}`;
  }
  function groupChanges(){const baseline=scheme('baseline');return `<div class="sim-group-changes">${baseline.groups.map(g=>`<div><span>${escape(g.name)}</span><b>${pp(g.changePP)} <small>个百分点</small></b><p>常规方案：${pct(snapshot.baseline.negativePercent)} → ${pct(g.negativePercent)}</p></div>`).join('')}</div><p class="s-note">分档权重来自公开比例；共同初值与组间敏感度是人为设定，不是实测群体差异。</p>`;}
  function answer(){
    const c=snapshot.comparison, group=scheme('baseline').groups.find(g=>g.id===c.maxChangeGroupId), threshold=n(c.divergenceThresholdPP);
    if(question===0)return `<span class="sim-badge">模型分组结果</span><h3>${escape(group?.name||'分组差异')}的变化最明显</h3><p>在常规方案下比较各分档从共同初值到末步的变化。结果依赖人为设定的敏感系数，不能据此认定真实青年中该群体最敏感。</p>${groupChanges()}`;
    if(question===1)return `<span class="sim-badge">模型时序比较</span><h3>${c.divergenceStep==null?'当前条件下未达到分化阈值':`从 T${String(c.divergenceStep).padStart(2,'0')} 达到设定分化阈值`}</h3><p>分化定义为同一步三个方案最高与最低否定比例相差至少 ${threshold} 个百分点；这不是统计显著性检验。</p>${chartHTML('sim-answer-chart',snapshot.params.steps)}<p class="s-note">T04 为假设压力事件，T08 为假设支持介入，不对应调查年份。</p>`;
    if(question===2)return `<span class="sim-badge">显式计算机制</span><h3>外部压力经记忆与同伴反馈累积</h3><p>这里没有真实内容或聊天记录。模型将事件压力、记忆保留、同伴反馈和支持缓解写成公开规则，再逐步更新否定比例。</p><div class="sim-mechanism-flow"><span>压力输入</span><i>→</i><span>记忆与反馈</span><i>→</i><span>状态更新</span></div><button class="text-button" data-sim-action="assumptions">查看全部公式与参数 ↗</button>`;
    if(question===3)return `<span class="sim-badge">假设作用路径</span><h3>${snapshot.params.supportMultiplier===0 ? '没有额外支持，三方案重合' : '支持介入改变后续状态更新'}</h3><p>${snapshot.params.supportMultiplier===0 ? '支持倍数设为0，没有额外支持效应。' : '当前假设从 T08 开始施加支持，不同方案的支持强度不同。'}${snapshot.comparison.tiedScenarioIds?.length>1 ? '当前三方案输出并列，不能判定唯一最优方案。' : escape(best()?.name||'最低末值方案')+'的末值最低，但这不是已经证实的治理机制。'}</p>${outcomeTable()}<div class="s-boundary">比较时共享初值、压力与随机扰动，支持机制之外的条件保持一致。</div>`;
    if(question===4)return `<span class="sim-badge">重复运算范围</span><h3>${snapshot.robustness.runs} 次种子扰动下的模型波动</h3><p>${escape(snapshot.robustness.note)}</p><div class="s-table-scroll"><table class="s-data-table"><thead><tr><th>方案</th><th>均值</th><th>最小—最大</th></tr></thead><tbody>${snapshot.robustness.scenarios.map(s=>`<tr><th scope="row">${escape(scheme(s.id)?.name)}</th><td>${pct(s.mean)}</td><td>${pct(s.min)}—${pct(s.max)}</td></tr>`).join('')}</tbody></table></div><p class="s-note">这些范围不是置信区间，不能检验真实政策效果；相同种子可精确复现。</p>`;
    return `<span class="sim-badge">参数敏感性</span><h3>结论依赖假设，需要换参数检查</h3><p>点击一个预设组合进行实际重算。支持为 0 时，三个方案应重合，不应继续宣称某个方案更好。</p><div class="sim-sensitivity">${snapshot.sensitivity.map((row,i)=>`<button data-sim-variant="${i}"><span>压力 ×${parameter(row.pressureMultiplier)}</span><span>支持 ×${parameter(row.supportMultiplier)}</span><b>${row.tiedScenarioIds?.length>1 ? '三方案持平' : escape(shortName[row.bestScenarioId]||'末值最低方案')}</b></button>`).join('')}</div>${history.length ? `<p class="s-note">已保存 ${history.length} 个此前参数版本，可查看末值比较。</p><button class="text-button" data-sim-action="history">与此前结果比较 ↗</button>` : ''}`;
  }
  function renderResults(observedRenderer){
    if(resultsMode==='observed')return observedRenderer().replace('</header>','</header>'+modeSwitch('results','observed'));
    if(!snapshot)return missing('results');
    const c=snapshot.comparison,winner=best(),tied=c.finalSpreadPP<0.000001;
    return hooks.head('results','把模型结论、真实依据和不确定性放在同一条阅读路径。','<button class="button secondary" data-sim-action="assumptions">计算依据 ↗</button>')+modeSwitch('results','simulation')+context()+`<section class="s-conclusion"><span class="s-eyebrow">MODEL FINDINGS / 非实证结论</span><h2>${tied?'当前条件下，三个方案的输出相同。':`在当前假设下，${escape(winner?.name||'最低末值方案')}<br>的生活掌控感否定比例最低。`}</h2><p>该结论来自本轮大模型辅助构建的规则模型，由代码计算；不代表郑雯研究测得的干预效果。</p></section><div class="s-findings sim-findings"><button class="s-finding" data-sim-action="table"><small>最低方案末值 · 模型</small><strong>${pct(winner?.final.negativePercent ?? snapshot.scenarios[0].final.negativePercent)}</strong><span>第 ${snapshot.params.steps} 个抽象时间步</span></button><button class="s-finding" data-sim-action="table"><small>较常规服务减少 · 模型</small><strong>${n(winner?.final.reductionVsBaselinePP ?? 0)}<em>个百分点</em></strong><span>只在当前假设下可比</span></button><button class="s-finding" data-sim-question="1"><small>达到分化阈值 · 模型</small><strong>${c.divergenceStep==null?'未达到':`T${String(c.divergenceStep).padStart(2,'0')}`}</strong><span>方案差距 ≥ ${n(c.divergenceThresholdPP)} 个百分点</span></button></div><div class="s-inquiry"><div class="s-questions" aria-label="模拟结果追问">${questionTitles.map((title,i)=>`<button class="s-question" data-sim-question="${i}" aria-pressed="${question===i}">${title}</button>`).join('')}</div><section class="s-answer sim-answer" id="sim-answer" aria-live="polite">${answer()}</section></div><div class="s-export-bar"><div><h3>治理推演简报</h3><p>包含真实基线、模型结论、全部假设与参数附件</p></div><div class="s-actions"><button class="button" data-sim-action="brief">预览简报 ↗</button><button class="button secondary" data-sim-action="download">下载计算数据</button></div></div>${stamp()}`;
  }
  function drawCharts(){
    if(!snapshot)return;
    $$('[data-sim-chart]').forEach(container=>{
      const width=Math.round(container.getBoundingClientRect().width);if(width<40)return;
      const index=Number(container.dataset.frame),height=width<500?240:270,left=38,right=14,top=24,bottom=32;
      const max=Math.max(25,...snapshot.scenarios.flatMap(s=>s.series.map(p=>p.negativePercent))),ceiling=Math.ceil(max/5)*5;
      const x=step=>left+step/snapshot.params.steps*(width-left-right),y=v=>top+(1-v/ceiling)*(height-top-bottom);
      const ticks=[0,ceiling/3,ceiling*2/3,ceiling],xticks=width<420?[0,8,16,24]:[0,4,8,16,24];
      let body=ticks.map(t=>`<path d="M${left} ${y(t)}H${width-right}" stroke="#ded7c9" stroke-width=".7"/><text x="${left-7}" y="${y(t)+4}" text-anchor="end" fill="#777b72" font-size="11">${Math.round(t)}%</text>`).join('');
      body+=xticks.map(t=>`<text x="${x(t)}" y="${height-9}" text-anchor="middle" fill="#777b72" font-size="11">T${String(t).padStart(2,'0')}</text>`).join('');
      body+=snapshot.events.filter(e=>e.step>0&&[4,8].includes(e.step)).map(e=>`<path d="M${x(e.step)} ${top}V${height-bottom}" stroke="#c8bda6" stroke-dasharray="3 4" stroke-width=".8"/><text x="${x(e.step)}" y="14" text-anchor="middle" fill="#777b72" font-size="10">${e.step===4?'压力':'介入'}</text>`).join('');
      body+=`<path d="M${left} ${y(snapshot.baseline.negativePercent)}H${width-right}" stroke="#9c9f94" stroke-dasharray="2 5" stroke-width=".8"/>`;
      snapshot.scenarios.forEach(s=>{const points=s.series.filter(p=>p.step<=index);if(!points.length)return;body+=`<path d="${points.map((p,i)=>`${i?'L':'M'}${x(p.step).toFixed(2)} ${y(p.negativePercent).toFixed(2)}`).join(' ')}" fill="none" stroke="${palette[s.id]}" stroke-width="${s.id===selected?2.4:1.7}" stroke-linejoin="round" stroke-linecap="round"${s.id==='ai'?' stroke-dasharray="5 3"':''}/><circle cx="${x(points.at(-1).step)}" cy="${y(points.at(-1).negativePercent)}" r="3.5" fill="${palette[s.id]}"/>`;});
      container.innerHTML=`<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img"><title>模型推算：生活掌控感否定比例，展示到 T${index}，非真实追踪数据</title>${body}</svg>`;
    });
  }
  function updateFrame(){
    const label=$('#sim-step-label');if(label)label.textContent=String(frame).padStart(2,'0');
    const output=$('#sim-step-output');if(output)output.textContent=`T${String(frame).padStart(2,'0')}`;
    const input=$('#sim-step');if(input)input.value=frame;
    const chart=$('#sim-run-chart');if(chart)chart.dataset.frame=frame;
    const legend=$('#sim-run-legend');if(legend)legend.innerHTML=lineLegend();
    const event=$('#sim-event');if(event)event.innerHTML=frameDescription();
    const readout=$('#sim-step-readout');if(readout)readout.innerHTML=stepReadout();
    const status=$('#sim-run-status');if(status)status.textContent=phase();
    const button=$('#run [data-sim-action="start"]');if(button)button.textContent=runButton();
    drawCharts();
  }
  function beginPlayback(){
    pause();paused=false;
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){frame=snapshot.params.steps;updateFrame();return;}
    playing=true;
    timer=setInterval(()=>{if(activeView!=='run'||document.hidden){pause();updateFrame();return;}frame=Math.min(frame+1,snapshot.params.steps);if(frame===snapshot.params.steps){playing=false;paused=false;clearInterval(timer);timer=null;}updateFrame();},260);
    updateFrame();
  }
  async function calculate(overrides={},replay=true){
    pause();
    try {
      const next=simulate(getEvidence(),{...(snapshot?.params||DEFAULT_PARAMS),...overrides});
      const validation=validateSimulation(next,getEvidence());if(!validation.valid)throw new Error(validation.errors.join('；'));
      if(snapshot && snapshot.runId!==next.runId)history=[snapshot,...history.filter(item=>item.runId!==snapshot.runId)].slice(0,4);
      snapshot=next;savedAt=new Date().toISOString();error='';formPressure=next.params.pressureMultiplier;formSupport=next.params.supportMultiplier;store();
      frame=replay?0:snapshot.params.steps;paused=false;hooks.render();
      if(replay){hooks.navigate('run');beginPlayback();}else drawCharts();
      hooks.toast('已实际计算并保存；同一参数与种子可复现');
    } catch(caught){error=caught.message;hooks.toast(`计算未完成：${error}`);}
  }
  function showAssumptions(){hooks.detail('模型假设与计算依据',`<div class="sim-badge">模型版本 ${escape(MODEL_VERSION)}</div><h3>大模型辅助建模，不是实时大模型接口</h3><p>${escape(snapshot.provenance.llmRole)}。平台运行时没有请求远程大模型；数值由已公开的规则和固定种子实际计算。</p><div class="s-table-scroll"><table class="s-data-table"><thead><tr><th>假设 / 参数</th><th>取值</th><th>依据与边界</th></tr></thead><tbody>${snapshot.assumptions.map(item=>`<tr><th scope="row">${escape(item.name)}</th><td>${escape(typeof item.value==='object'?JSON.stringify(item.value):item.value)}</td><td>${escape(item.reason)}</td></tr>`).join('')}</tbody></table></div><div class="s-boundary">${snapshot.provenance.limitations.map(escape).join('<br>')}</div><p class="s-note">版本：${escape(snapshot.runId)}<br>保存时间：${escape(savedAt||'随项目保存')}</p><button class="button secondary" data-sim-action="download">下载完整模型快照</button>`,true);}
  function showParameters(){hooks.detail('调整模拟参数',`<p>以下是模型假设，不是问卷观测。修改后会实际重新计算三方案，并保留此前的参数结果。</p><form id="sim-parameter-form" class="sim-param-form"><label>信息压力倍数<select name="pressure">${[.8,1,1.2].map(v=>`<option value="${v}"${formPressure===v?' selected':''}>× ${v.toFixed(1)}</option>`).join('')}</select></label><label>支持作用倍数<select name="support">${[0,.75,1,1.25].map(v=>`<option value="${v}"${formSupport===v?' selected':''}>× ${v}${v===0?'（不施加支持）':''}</option>`).join('')}</select></label><label>随机种子<input name="seed" type="number" min="1" max="2147483647" step="1" value="${snapshot.params.seed}" required></label><p class="s-note">${snapshot.params.steps} 个抽象时间步；从 T08 开始施加支持。相同参数与种子产生相同结果。</p><div class="s-actions"><button class="button" type="submit">计算并保存 →</button><button class="button secondary" type="button" data-sim-action="defaults">恢复默认并计算</button></div></form>`);}
  function showTable(){hooks.detail('逐步模拟数据',`<p>以下均为模型推算，不是调查测量。初值引用公开观测 ${pct(snapshot.baseline.negativePercent)}，更新过程由假设生成。</p><button class="text-button" data-sim-action="download">下载完整快照 ↓</button><div class="s-table-scroll"><table class="s-data-table"><thead><tr><th>时间步</th>${snapshot.scenarios.map(s=>`<th>${escape(shortName[s.id])}</th>`).join('')}</tr></thead><tbody>${snapshot.scenarios[0].series.map((p,i)=>`<tr><th scope="row">T${String(p.step).padStart(2,'0')}</th>${snapshot.scenarios.map(s=>`<td>${pct(s.series[i]?.negativePercent)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`,true);}
  function showHistory(){hooks.detail('参数版本的结果比较',`<p>比较已计算且保存的参数版本。它们是同一规则模型的不同假设输入，不是独立真实实验。</p><div class="s-table-scroll"><table class="s-data-table"><thead><tr><th>版本 / 参数</th><th>常规服务</th><th>AI 支持</th><th>人智协同</th></tr></thead><tbody>${[snapshot,...history].map((item,i)=>`<tr><th scope="row">${i===0?'当前':'此前'} · 压力×${parameter(item.params.pressureMultiplier)} / 支持×${parameter(item.params.supportMultiplier)}<small> · 种子 ${item.params.seed}</small></th>${item.scenarios.map(s=>`<td>${pct(s.final.negativePercent)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`,true);}
  async function action(name){
    if(!getTask())return;
    if(name==='start'){if(playing){pause();updateFrame();return;}if(paused&&frame<snapshot.params.steps){beginPlayback();return;}return calculate({},true);}
    if(!snapshot)return;
    if(name==='parameters')return showParameters();
    if(name==='assumptions')return showAssumptions();
    if(name==='explain')return hooks.detail('“待补充过程数据”是什么意思？','<p>原文只公开了两个调查时点的统计，没有每一步的信息接触、互动日志、个体状态更新或干预效果。</p><p>上一版按“只展示真实观测”的要求禁用了模拟。现在已添加独立的规则模型：真实调查用于初始化，缺失过程由明确假设计算，并标为“模型推算”。</p><p>这不意味着补齐了真实实验数据；开始按钮现在会执行模型运算并保存结果。</p>');
    if(name==='defaults'){$('#detail-dialog').close();return calculate(DEFAULT_PARAMS,true);}
    if(name==='download'){downloadSimulationData(snapshot);hooks.toast('已发起模拟快照下载');return;}
    if(name==='table')return showTable();
    if(name==='history')return showHistory();
    if(name==='brief')return hooks.detail('治理推演简报 · 模型结果',`<div class="s-actions" style="margin-bottom:18px"><button class="button" data-sim-action="brief-download">下载简报</button><button class="button secondary" data-sim-action="brief-copy">复制简报</button><button class="button secondary" data-sim-action="brief-print">打印 / 另存 PDF</button></div>${buildSimulationBriefHTML(getEvidence(),getTask(),snapshot)}`,true);
    if(name==='brief-download'){downloadSimulationBrief(getEvidence(),getTask(),snapshot);hooks.toast('已发起推演简报下载');return;}
    if(name==='brief-print'){try{await printSimulationBrief(getEvidence(),getTask(),snapshot);}catch{hooks.toast('可下载或复制简报后打印');}return;}
    if(name==='brief-copy'){const text=buildSimulationBriefMarkdown(getEvidence(),getTask(),snapshot);try{await navigator.clipboard.writeText(text);hooks.toast('推演简报已复制');}catch{hooks.detail('复制推演简报',`<textarea class="sim-copy-area" readonly aria-label="可复制的推演简报">${escape(text)}</textarea>`);}}
  }
  document.addEventListener('click',event=>{
    const actionButton=event.target.closest('[data-sim-action]');if(actionButton){action(actionButton.dataset.simAction);return;}
    const mode=event.target.closest('[data-sim-mode]');if(mode){const [view,next]=mode.dataset.simMode.split(':');if(view==='results')resultsMode=next;else mindsetMode=next;hooks.render();drawCharts();return;}
    const selection=event.target.closest('[data-sim-select],[data-sim-scheme]');if(selection)selectScenario(selection.dataset.simSelect||selection.dataset.simScheme);
    const q=event.target.closest('[data-sim-question]');if(q){question=Number(q.dataset.simQuestion);const answerNode=$('#sim-answer');if(answerNode)answerNode.innerHTML=answer();$$('[data-sim-question]').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.simQuestion)===question));drawCharts();}
    const variant=event.target.closest('[data-sim-variant]');if(variant){const p=snapshot.sensitivity[Number(variant.dataset.simVariant)];if(p)calculate({pressureMultiplier:p.pressureMultiplier,supportMultiplier:p.supportMultiplier},false);}
  });
  function selectScenario(id){if(!scheme(id))return;selected=id;$$('[data-sim-scheme]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.simScheme===selected));const detail=$('#sim-scheme-detail');if(detail)detail.innerHTML=schemeDetail();updateFrame();const sub=$('#run .sim-process .s-sub');if(sub)sub.textContent=`已计算过程 · ${shortName[selected]}`;}
  document.addEventListener('pointerover',event=>{if(event.pointerType==='touch')return;const b=event.target.closest('[data-sim-scheme]');if(b&&b.dataset.simScheme!==selected)selectScenario(b.dataset.simScheme);});
  document.addEventListener('focusin',event=>{const b=event.target.closest('[data-sim-scheme]');if(b)selectScenario(b.dataset.simScheme);});
  document.addEventListener('input',event=>{if(event.target.id==='sim-step'){pause();paused=true;frame=Number(event.target.value);updateFrame();}});
  document.addEventListener('submit',event=>{if(event.target.id!=='sim-parameter-form')return;event.preventDefault();const form=new FormData(event.target);$('#detail-dialog').close();calculate({pressureMultiplier:Number(form.get('pressure')),supportMultiplier:Number(form.get('support')),seed:Number(form.get('seed'))},true);});
  const observer=new ResizeObserver(drawCharts);observer.observe($('.content'));
  document.addEventListener('visibilitychange',()=>{if(document.hidden){pause();updateFrame();}});
  return {load,renderRun,renderCompare,renderMindset,renderResults,drawCharts,onNavigate(view){activeView=view;if(view!=='run')pause();drawCharts();},reset(){pause();frame=snapshot?.params.steps||24;paused=false;},getSnapshot(){return snapshot;}};
}
