import {helpNote,helpButton} from './field-help.mjs'
import {selectedScale,scalePicker,scalePreview} from './custom-scales.mjs'
import {e,btn,ib,icon,dot,avatar} from './ui.mjs'
import {header,palette,code} from './core.mjs'
import {renderPlatformLab} from './platform-lab.mjs'
import {renderAgentVisionInspector} from './agent-vision.mjs'
import {
 PARADIGMS,DEFAULT_RUNTIME,FIELD_LABELS,
 normalizeProject,getMeasurementSteps,estimateProjectResources,
 auditExperimentDesign,compilePythonConfig,buildResearchProtocolMd,provBadge
} from './projects.mjs'
import {
 SCENARIOS,RESEARCH_PURPOSES,FLOW_STAGE_LIBRARY,ALLOCATION_MODES,CONDITION_MODES,
 getScenarioMeta,scenarioVisualSvg
} from './scenarios.mjs'

export {compilePythonConfig as buildProtocolJson, buildResearchProtocolMd as buildProtocolMd}

export const STAGES=[
 ['研究构想与实验场景','pilot'],
 ['研究对象与样本','person'],
 ['实验环境与互动机制','feed'],
 ['实验条件与流程','flag'],
 ['观察指标与测量','chart'],
 ['方案审阅与运行','check']
]

// Bespoke dark 3D architectural miniature cover artworks for Empirical Case Templates
function jiangxiCoverSvg(){
 const figures=[
  [190,118,'#f28f79'],[228,108,'#f6d479'],[268,122,'#8dabff'],[244,142,'#76d6b8'],
  [162,138,'#b6a1e9'],[305,134,'#ea9ab2'],[136,108,'#f4a973'],[334,104,'#8dabff']
 ]
 return `<svg class="caseCoverSvg" viewBox="0 0 480 206" aria-hidden="true">
  <rect width="480" height="206" fill="#0E0E10"/>
  <g opacity=".35" stroke="#2f3342" stroke-width="1">
   <path d="M40 158 L240 60 L440 158 L240 256 Z" fill="#18181E"/>
   <line x1="110" y1="124" x2="310" y2="222"/><line x1="175" y1="92" x2="375" y2="190"/>
   <line x1="370" y1="124" x2="170" y2="222"/><line x1="305" y1="92" x2="105" y2="190"/>
  </g>
  <ellipse cx="240" cy="122" rx="135" ry="54" fill="none" stroke="#8DABFF" stroke-opacity=".28" stroke-dasharray="4 5"/>
  <ellipse cx="240" cy="122" rx="92" ry="36" fill="none" stroke="#B6A1E9" stroke-opacity=".42"/>
  <ellipse cx="240" cy="128" rx="76" ry="30" fill="#2A2D39" stroke="#52586A"/>
  <ellipse cx="240" cy="122" rx="56" ry="22" fill="#9AA2B4"/>
  <ellipse cx="240" cy="122" rx="56" ry="22" fill="none" stroke="#E6C37A" stroke-width="1.4"/>
  <path d="M236 120 L238 78 L242 78 L244 120 Z" fill="#F0CA7E"/>
  <ellipse cx="240" cy="74" rx="22" ry="8" fill="#D8E7FF" fill-opacity=".28" stroke="#D8E7FF" stroke-opacity=".5"/>
  <path d="M240 90 Q288 64 334 100" fill="none" stroke="#8DABFF" stroke-width="1.3" opacity=".8"/>
  <path d="M240 90 Q188 66 136 104" fill="none" stroke="#B6A1E9" stroke-width="1.3" opacity=".75"/>
  ${figures.map(([x,y,c])=>`<g transform="translate(${x},${y})"><ellipse cx="0" cy="10" rx="5.5" ry="2.2" fill="#000" opacity=".45"/><rect x="-4.2" y="-3" width="8.4" height="12" rx="4.2" fill="${c}"/><circle cx="0" cy="-8" r="4.2" fill="#FFE0C4"/></g>`).join('')}
  <text x="20" y="26" fill="#8DABFF" font-size="10.5" font-family="JetBrains Mono,monospace" letter-spacing="1.5">EMPIRICAL CASE & TEMPLATE · 3-ARM TIMING</text>
 </svg>`
}

function employmentCoverSvg(){
 const quads=[
  [148,90,'#8DABFF','J01 · INFO'],[332,90,'#B6A1E9','J01 · EMO'],
  [148,154,'#8DABFF','J02 · INFO'],[332,154,'#B6A1E9','J02 · EMO']
 ]
 const targets=[
  [128,88,'#f28f79'],[154,98,'#f6d479'],[172,86,'#76d6b8'],
  [312,90,'#ea9ab2'],[338,98,'#8dabff'],[356,86,'#f4a973'],
  [130,152,'#b6a1e9'],[156,160,'#76d6b8'],[172,148,'#f6d479'],
  [312,154,'#f28f79'],[338,160,'#8dabff'],[354,148,'#ea9ab2']
 ]
 return `<svg class="caseCoverSvg" viewBox="0 0 480 206" aria-hidden="true">
  <rect width="480" height="206" fill="#0E0E10"/>
  <line x1="240" y1="38" x2="240" y2="194" stroke="#2D3140" stroke-dasharray="3 4"/>
  <line x1="48" y1="122" x2="432" y2="122" stroke="#2D3140" stroke-dasharray="3 4"/>
  ${quads.map(([cx,cy,col,lbl])=>`<g><polygon points="${cx},${cy-25} ${cx+68},${cy} ${cx},${cy+25} ${cx-68},${cy}" fill="#1E202B" stroke="${col}" stroke-opacity=".42"/><text x="${cx}" y="${cy-30}" text-anchor="middle" fill="#95959F" font-size="9.5" font-family="JetBrains Mono,monospace">${lbl}</text></g>`).join('')}
  <path d="M154 90 Q240 54 338 90" fill="none" stroke="#8DABFF" stroke-width="1.2" opacity=".55"/>
  <path d="M156 152 Q240 118 338 152" fill="none" stroke="#B6A1E9" stroke-width="1.2" opacity=".55"/>
  ${targets.map(([x,y,c])=>`<g transform="translate(${x},${y})"><ellipse cx="0" cy="9" rx="4.8" ry="2" fill="#000" opacity=".45"/><rect x="-3.8" y="-3" width="7.6" height="10.5" rx="3.8" fill="${c}"/><circle cx="0" cy="-7.5" r="3.6" fill="#FFE0C4"/></g>`).join('')}
  <text x="20" y="26" fill="#B6A1E9" font-size="10.5" font-family="JetBrains Mono,monospace" letter-spacing="1.5">EMPIRICAL CASE & TEMPLATE · 2×2 FACTORIAL</text>
 </svg>`
}

// ============================================================================
// 1. RESEARCH WORKSPACE (#home) — Researcher's Projects First, Cases Below
// ============================================================================
function home(s){
 const projects=s.projects||[]
 const savedCohorts=s.savedCohorts||[]
 const cases=s.historicalCases||[]
 const jx=cases.find(c=>c.case_id==='jiangxi')
 const emp=cases.find(c=>c.case_id==='employment')
 const poolTotal=(s.samplePools||[]).reduce((a,p)=>a+(p.people?.length||0),0)||150
 const activeHist=s.runs?.length&&s.runs[0]?.mode==='historical'?s.historicalMeta:null

 return `${header(s)}<main class="scroll grow" id="work"><div class="wbWrap">
  <header class="wbHero spread">
   <div>
    <p class="wbKicker">RESEARCH WORKSPACE</p>
    <h1>研究工作台</h1>
    <p class="wbSub">管理您的社会模拟研究项目、实验草稿与目标人群；支持与设计助手协同构建新方案，或从下方实证案例复制独立研究模板。</p>
   </div>
   <div class="row gap wrap">
    ${btn('intake:people','导入研究数据','upload','btn')}
    ${btn('go:samples','数字人口样本库 ('+poolTotal+')','data','btn')}
    ${btn('newProject','新建社会模拟实验','plus','btn primary')}
   </div>
  </header>

  ${activeHist?`<div class="resumeBanner spread">
   <div class="row gap">
    <span class="source historical">${dot('inherit')}最近打开的历史实验</span>
    <b>${e(activeHist.title)}</b>
    <small>当前停留在 T${s.t} · 可随时返回继续观察或对比</small>
   </div>
   <div class="row">${btn('go:studio','继续模拟观察','studio','btn')}${btn('go:analysis','查看实验分析','chart','quiet')}</div>
  </div>`:''}

  <!-- PRIMARY ZONE: Researcher's Own Projects & Drafts -->
  <section class="wbSection">
   <div class="spread wbSecHead">
    <div class="row gap">
     <h2>我的研究项目与实验草稿</h2>
     ${projects.length?`<span class="pill">${projects.length} 个项目</span>`:''}
    </div>
    <div class="row">
     ${btn('sources','运行记录 / 导入外部目录','folder','quiet')}
     ${projects.length?btn('newProject','新建空白项目','plus','link'):''}
    </div>
   </div>

   ${projects.length?`<div class="projGrid">
    ${projects.map(rawP=>{
     const p=normalizeProject(rawP)
     const scMeta=getScenarioMeta(p.scenario)
     const activeCondN=(p.conditions||[]).filter(c=>c.enabled!==false).length||1
     const audit=auditExperimentDesign(p,s.samplePools)
     const statusLabel=p.status==='previewed'?'已生成本地结构预演':audit.ready?'方案就绪 · 可预演或导出':'草稿完善中'
     const statusCls=p.status==='previewed'?'previewed':audit.ready?'ready':'draft'
     const cohortLabel=p.peopleSource||(p.cohortSource==='pool_jiangxi'?'公共事件脱敏池':'CFPS 青年人口池')
     return `<article class="projCard ${s.activeProjectId===p.id?'activeProj':''}">
      <div class="spread projCardTop">
       <div class="row">
        <span class="gateTag ${p.scenario==='interaction'?'violet':''}">${e(scMeta.name)}</span>
        ${p.templateOrigin?`<span class="tplBadge">源自${p.templateOrigin==='employment'?'青年就业':'江西通报'}模板</span>`:''}
       </div>
       <span class="projStatus ${statusCls}">${dot('inherit')}${statusLabel}</span>
      </div>
      <h3>${e(p.title)}</h3>
      <p class="projTopic">${e(p.researchIdea||p.topic||p.question||'尚未填写具体研究构想，点击「继续设计」选择实验场景或与助手讨论方案。')}</p>
      <div class="projFacts">
       <span><b>人群</b> ${e(cohortLabel.slice(0,18))} · ${p.n_users} 人</span>
       <span><b>条件</b> 共 ${activeCondN} 组</span>
       <span><b>时序</b> ${p.scenario==='individual'?'单次刺激':'T0–T'+p.n_steps}</span>
      </div>
      ${audit.pendingFields.length?`<div class="pendingNotice">${audit.pendingFields.length} 项助手配置建议待研究者确认</div>`:''}
      <div class="spread projCardFoot">
       <small>更新于 ${e((p.updatedAt||p.createdAt||'').slice(0,16).replace('T',' '))}</small>
       <div class="row">
        ${btn('delProject:'+code(p.id),'删除','x','quiet')}
        ${btn('dupProject:'+code(p.id),'复制','layers','quiet')}
        ${btn('previewProject:'+code(p.id),'结构预演','play','btn')}
        ${btn('editProject:'+code(p.id),'继续设计','edit','btn primary')}
       </div>
      </div>
     </article>`
    }).join('')}
   </div>`:`
   <div class="projEmptyCanvas">
    <div class="projEmptyLead">
     <div class="row gap" style="margin-bottom:10px">
      ${avatar(0,42)}${avatar(3,42)}
      <div>
       <span class="eyebrow">HUMAN–AI COLLABORATIVE DESIGN</span>
       <h3>开始您的第一个社会模拟研究项目</h3>
      </div>
     </div>
     <p>您可以通过自然语言向实验设计助手描述研究设想、目标群体与对比条件，逐步协同生成严谨的实验方案；也可以直接选用数字人口样本库中的真实画像，或将下方已发表的实证案例复制为独立草稿进行二次修改。</p>
    </div>
    <div class="projEmptyActions">
     ${btn('newProject','新建空白研究项目（人智协同 / 手动）','ai','btn primary')}
     ${btn('go:samples','前往数字人口样本库组建人群','person','btn')}
     <div class="row" style="justify-content:space-between;padding-top:6px">
      <small>或直接复用下方案例模板：</small>
      <div class="row">${btn('cloneCase:jiangxi','复制江西时机模板','layers','link')}${btn('cloneCase:employment','复制就业 2×2 模板','layers','link')}</div>
     </div>
    </div>
   </div>`}

   ${savedCohorts.length?`<div class="cohortStrip spread">
    <div class="row gap wrap">
     <b>已保存的研究人群（${savedCohorts.length}）：</b>
     ${savedCohorts.slice(0,4).map(c=>`<span class="cohortChip">${e(c.name)} · ${c.members.length} 人 ${btn('newFromCohort:'+code(c.id),'以此新建实验','arrow','link')}</span>`).join('')}
    </div>
    ${btn('go:samples','管理人群','data','quiet')}
   </div>`:''}
  </section>

  <!-- SECONDARY ZONE: Empirical Research Cases & Reusable Templates -->
  <section class="wbSection wbTemplatesSec">
   <div class="spread wbSecHead">
    <div>
     <p class="wbKicker" style="margin-bottom:4px">EMPIRICAL CASES & REUSABLE TEMPLATES</p>
     <h2>实证研究案例与学习模板</h2>
    </div>
    <span class="muted">原始历史模型归档只读保护 · 支持查看完整回放/统计分析，或一键复制配置生成独立草稿</span>
   </div>

   <div class="wbCases">
    <article class="wbCase">
     <button type="button" class="coverBtn" data-do="caseBrief:jiangxi" aria-label="查看江西案例研究背景与配置">${jiangxiCoverSvg()}</button>
     <div class="wbCaseBody">
      <div class="spread wbMeta"><span>干预时机配对 · 3 组</span><small>50 名微博脱敏参与者 · T0–T12</small></div>
      <h3>${e(jx?.title||'江西公共事件 · 官方通报时机实验')}</h3>
      <p>${e(jx?.question||'官方通报在早（T4）、晚（T8）与无通报条件下，如何在共享前缀历史的基础上改变信息接触、来源引用（EVID）与二次转发路径？')}</p>
      <div class="spread wbCaseActions">
       <div class="row wrap">
        <button type="button" class="wbStep" data-do="caseBrief:jiangxi">研究设计</button>
        <button type="button" class="wbStep" data-do="historical:jiangxi">模拟回放</button>
        <button type="button" class="wbStep" data-do="historicalAnalysis:jiangxi">结果分析</button>
       </div>
       ${btn('cloneCase:jiangxi','复制配置为新草稿','layers','btn')}
      </div>
     </div>
    </article>

    <article class="wbCase">
     <button type="button" class="coverBtn" data-do="caseBrief:employment" aria-label="查看青年就业案例研究背景与配置">${employmentCoverSvg()}</button>
     <div class="wbCaseBody">
      <div class="spread wbMeta"><span class="violet">双因素 2×2 实验 · 4 组</span><small>CFPS 衍生 12 目标 + 38 背景青年 · T0–T12</small></div>
      <h3>${e(emp?.title||'青年求职困境与社会支持 · 2×2 因子模拟实验')}</h3>
      <p>${e(emp?.question||'面对不同求职困境归因（技能不足 vs 岗位竞争），在线社区的信息支持与情感支持如何影响求职困境青年的焦虑与自我效能感？')}</p>
      <div class="spread wbCaseActions">
       <div class="row wrap">
        <button type="button" class="wbStep" data-do="caseBrief:employment">研究设计</button>
        <button type="button" class="wbStep" data-do="historical:employment">模拟回放</button>
        <button type="button" class="wbStep" data-do="historicalAnalysis:employment">结果分析</button>
       </div>
       ${btn('cloneCase:employment','复制配置为新草稿','layers','btn')}
      </div>
     </div>
    </article>
   </div>
  </section>
 </div></main>`
}

// ============================================================================
// 2. LIVE VISUAL BLUEPRINT SVGS (Right Pane of #design)
// ============================================================================
function measurementTicksSvg(mSteps,xAt,yBase){
 let lastX=-999,stagger=false
 return mSteps.map(t=>{
  const x=xAt(t)
  if(x-lastX<26)stagger=!stagger
  else stagger=false
  lastX=x
  const y=stagger?yBase+11:yBase
  return `<text x="${x}" y="${y}" text-anchor="middle" fill="#3254D1" font-size="8.5" font-family="JetBrains Mono,monospace">◆T${t}</text>`
 }).join('')
}
function armsBlueprintSvg(proj){
 const T=proj.n_steps||12
 const mSteps=getMeasurementSteps(proj)
 const xAt=t=>68+Math.round(240*(t/Math.max(1,T)))

 if(proj.paradigm==='factorial_2x2'){
  const cells=[
   [proj.factorA_l1||'A1',proj.factorB_l1||'B1',palette[0],22,34],
   [proj.factorA_l1||'A1',proj.factorB_l2||'B2',palette[1],180,34],
   [proj.factorA_l2||'A2',proj.factorB_l1||'B1',palette[2],22,94],
   [proj.factorA_l2||'A2',proj.factorB_l2||'B2',palette[3],180,94]
  ]
  return `<svg class="bpSvg" viewBox="0 0 336 168" aria-label="2×2 实验分组矩阵">
   <text x="12" y="18" fill="#525462" font-size="10.5" font-weight="600">${e(proj.factorA_name||'因素 A')} × ${e(proj.factorB_name||'因素 B')}（共享 N=${proj.n_users} 初始群体）</text>
   ${cells.map(([a,b,col,x,y],i)=>`<g transform="translate(${x},${y})">
    <rect width="144" height="50" rx="4" fill="#FFFFFF" stroke="${col}" stroke-width="1.4"/>
    <rect width="4" height="50" rx="2" fill="${col}"/>
    <text x="12" y="19" fill="${col}" font-size="10" font-weight="600" font-family="JetBrains Mono,monospace">CELL ${i+1}</text>
    <text x="12" y="34" fill="#0E0E10" font-size="10.5">${e(a.slice(0,11))}</text>
    <text x="12" y="45" fill="#767887" font-size="9.5">× ${e(b.slice(0,12))}</text>
   </g>`).join('')}
   <text x="12" y="160" fill="#767887" font-size="10" font-family="JetBrains Mono,monospace">施测节点：${mSteps.map(t=>'T'+t).join(' · ')}</text>
  </svg>`
 }

 if(proj.paradigm==='timing_3arm'){
  const eStep=proj.early_step||4,lStep=proj.late_step||8
  const forkX=xAt(Math.max(0,eStep-1))
  return `<svg class="bpSvg" viewBox="0 0 336 162" aria-label="三组共享前缀时机配对图">
   <text x="12" y="16" fill="#525462" font-size="10.5" font-weight="600">共享初始化与干预前历史（copy_prefix）</text>
   <!-- Shared trunk T0..Te-1 -->
   <line x1="${xAt(0)}" y1="74" x2="${forkX}" y2="74" stroke="#0E0E10" stroke-width="2.6"/>
   <!-- 3 forked arms -->
   <path d="M${forkX} 74 L${forkX+12} 40 L${xAt(T)} 40" fill="none" stroke="${palette[0]}" stroke-width="2" stroke-dasharray="4 3"/>
   <line x1="${forkX}" y1="74" x2="${xAt(T)}" y2="74" stroke="${palette[1]}" stroke-width="2.2"/>
   <path d="M${forkX} 74 L${xAt(Math.max(eStep,lStep-1))} 74 L${xAt(lStep)} 108 L${xAt(T)} 108" fill="none" stroke="${palette[2]}" stroke-width="2.2"/>
   <text x="10" y="43" fill="${palette[0]}" font-size="10" font-weight="600">无干预</text>
   <text x="10" y="77" fill="${palette[1]}" font-size="10" font-weight="600">早 T${eStep}</text>
   <text x="10" y="111" fill="${palette[2]}" font-size="10" font-weight="600">晚 T${lStep}</text>
   <!-- Intervention flags -->
   <circle cx="${xAt(eStep)}" cy="74" r="4.5" fill="${palette[1]}"/>
   <text x="${xAt(eStep)}" y="65" text-anchor="middle" fill="${palette[1]}" font-size="9.5" font-family="JetBrains Mono,monospace">★T${eStep}</text>
   <circle cx="${xAt(lStep)}" cy="108" r="4.5" fill="${palette[2]}"/>
   <text x="${xAt(lStep)}" y="123" text-anchor="middle" fill="${palette[2]}" font-size="9.5" font-family="JetBrains Mono,monospace">★T${lStep}</text>
   <!-- Measurement diamonds -->
   ${measurementTicksSvg(mSteps,xAt,142)}
  </svg>`
 }

 if(proj.paradigm==='platform_cue'){
  return `<svg class="bpSvg" viewBox="0 0 336 140" aria-label="平台线索双组对照时间轴">
   <text x="12" y="16" fill="#525462" font-size="10.5" font-weight="600">共享初始人群与帖子 · 仅操纵点赞可见性</text>
   <text x="10" y="52" fill="${palette[0]}" font-size="10.5" font-weight="600">显示点赞</text>
   <line x1="${xAt(0)}" y1="48" x2="${xAt(T)}" y2="48" stroke="${palette[0]}" stroke-width="2" stroke-dasharray="4 3"/>
   <text x="10" y="88" fill="#3254D1" font-size="10.5" font-weight="600">隐藏点赞</text>
   <line x1="${xAt(0)}" y1="84" x2="${xAt(T)}" y2="84" stroke="#3254D1" stroke-width="2.4"/>
   <circle cx="${xAt(0)}" cy="84" r="4" fill="#3254D1"/>
   <text x="${xAt(Math.round(T/2))}" y="76" text-anchor="middle" fill="#3254D1" font-size="9.5">全程隐藏模型点赞字段</text>
   ${measurementTicksSvg(mSteps,xAt,116)}
  </svg>`
 }

 if(proj.paradigm==='single_factor'){
  const iv=proj.intervention_step||4
  return `<svg class="bpSvg" viewBox="0 0 336 140" aria-label="单因素对照时间轴">
   <text x="12" y="16" fill="#525462" font-size="10.5" font-weight="600">共享 T0 初始人群 · 单变量净效应对照</text>
   <text x="10" y="52" fill="${palette[0]}" font-size="10.5" font-weight="600">对照组</text>
   <line x1="${xAt(0)}" y1="48" x2="${xAt(T)}" y2="48" stroke="${palette[0]}" stroke-width="2" stroke-dasharray="4 3"/>
   <text x="10" y="88" fill="${palette[1]}" font-size="10.5" font-weight="600">干预组</text>
   <line x1="${xAt(0)}" y1="84" x2="${xAt(T)}" y2="84" stroke="${palette[1]}" stroke-width="2.4"/>
   <circle cx="${xAt(iv)}" cy="84" r="5" fill="${palette[1]}"/>
   <text x="${xAt(iv)}" y="74" text-anchor="middle" fill="${palette[1]}" font-size="10" font-family="JetBrains Mono,monospace">★T${iv} 投放</text>
   ${measurementTicksSvg(mSteps,xAt,116)}
  </svg>`
 }

 // Exploratory single arm
 return `<svg class="bpSvg" viewBox="0 0 336 116" aria-label="探索性模拟时间轴">
  <text x="12" y="16" fill="#525462" font-size="10.5" font-weight="600">单组基线自发演化轨迹（无外部刺激注入）</text>
  <text x="10" y="56" fill="#3254D1" font-size="10.5" font-weight="600">基线组</text>
  <line x1="${xAt(0)}" y1="52" x2="${xAt(T)}" y2="52" stroke="#3254D1" stroke-width="2.4"/>
  <circle cx="${xAt(0)}" cy="52" r="4" fill="#0E0E10"/>
  <circle cx="${xAt(T)}" cy="52" r="4" fill="#3254D1"/>
  ${measurementTicksSvg(mSteps,xAt,86)}
 </svg>`
}

function envNetworkBlueprintSvg(proj){
 const n=Math.min(22,Math.max(8,proj.n_users||30))
 const inf=Math.min(4,proj.n_influencers||0)
 const prob=Number(proj.follow_probability)||0.2
 const pts=[]
 for(let i=0;i<n;i++){
  const ang=(2*Math.PI*i)/n - Math.PI/2
  const r=i<inf?17:36+(i%2)*8
  pts.push([91+Math.cos(ang)*r,66+Math.sin(ang)*r,i<inf])
 }
 const edges=[]
 const stepStride=Math.max(1,Math.round(1/Math.max(0.08,prob)))
 for(let i=0;i<n;i++){
  for(let j=i+1;j<n;j++){
   if((i*7+j*3)%stepStride===0||(j<inf&&(i+j)%2===0)){
    edges.push(`<line x1="${pts[i][0].toFixed(1)}" y1="${pts[i][1].toFixed(1)}" x2="${pts[j][0].toFixed(1)}" y2="${pts[j][1].toFixed(1)}" stroke="#CBD2E6" stroke-width="0.9" opacity=".65"/>`)
   }
  }
 }
 const wPop=+proj.popularity_weight||0,wRec=+proj.recency_weight||0,wInt=+proj.interest_weight||0,wSoc=+proj.social_weight||0
 const wSum=Math.max(0.01,wPop+wRec+wInt+wSoc)
 const segs=[
  ['热度',wPop,'#F28F79'],
  ['时效',wRec,'#8DABFF'],
  ['兴趣',wInt,'#76D6B8'],
  ['社交',wSoc,'#B6A1E9']
 ]
 let curX=188
 const bars=segs.map(([lbl,w,col])=>{
  const width=Math.round(132*(w/wSum))
  const rx=curX;curX+=width
  return width>0?`<rect x="${rx}" y="44" width="${width}" height="14" fill="${col}" title="${lbl}: ${w}"/>`:''
 }).join('')

 return `<svg class="bpSvg" viewBox="0 0 336 142" aria-label="网络密度与推荐权重预览">
  <rect x="6" y="6" width="170" height="130" rx="4" fill="#FAFBFD" stroke="#E3E5EC"/>
  ${edges.join('')}
  ${pts.map(([x,y,isLeader])=>`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${isLeader?4.8:3.1}" fill="${isLeader?'#9A6015':'#3254D1'}" opacity="${isLeader?1:.82}"/>`).join('')}
  <text x="14" y="20" fill="#525462" font-size="9.5" font-weight="600">网络密度 p=${proj.follow_probability}</text>
  <rect x="12" y="114" width="158" height="17" rx="3" fill="rgba(250,251,253,.92)"/>
  <text x="16" y="126" fill="#525462" font-size="9">● 成员 ${proj.n_users}　● 领袖 ${proj.n_influencers}</text>

  <text x="188" y="24" fill="#525462" font-size="10" font-weight="600">${proj.recommendation==='llm'?'LLM 语义重排 + 候选筛选':'基线推荐四维权重构成'}</text>
  <text x="188" y="38" fill="#767887" font-size="9.5">每步推送 ${proj.recommendation_count} 条 / 候选 ${proj.candidate_count} 条</text>
  <rect x="188" y="44" width="132" height="14" rx="2" fill="#ECEEF5"/>
  ${bars}
  ${segs.map(([lbl,w,col],i)=>`<g transform="translate(${188+(i%2)*68},${74+Math.floor(i/2)*22})">
   <rect width="8" height="8" rx="2" y="-7" fill="${col}"/>
   <text x="12" y="0" fill="#525462" font-size="9.5">${lbl} ${Math.round(100*w/wSum)}%</text>
  </g>`).join('')}
 </svg>`
}

// ============================================================================
// 3. SIX-STAGE RESEARCH CANVAS (Center Pane of #design)
// ============================================================================
function renderStageContent(s,proj){
 const st=s.section||0
 const scales=s.scalesCatalog||[]

 // STAGE 1: 研究构想与实验场景（自然语言构想 + 四类动态可视化场景 + 自定义实验流程）
 if(st===0){
  const activeSc=getScenarioMeta(proj.scenario)
  const flow=proj.customFlow?.length?proj.customFlow:activeSc.defaultFlow
  const purpose=proj.researchPurpose||''
  return `
  <section class="ideaBand">
   <div class="spread wrap" style="gap:8px;margin-bottom:8px">
    <div>
     <label class="ideaLabel" for="ideaTextarea">一、研究构想（选填 · 支持自然语言直接描述）</label>
    </div>
    <div class="row wrap" style="gap:6px">
     <button type="button" class="btn" data-do="ideaToCoach">${icon('ai')}让协同助手据此推荐场景与条件</button>
     ${btn('intake:posts','导入已有方案','upload','quiet')}
    </div>
   </div>
   <textarea id="ideaTextarea" class="ideaInput" data-proj="researchIdea" rows="2" maxlength="480" placeholder="例如：“我想了解社交媒体上显示点赞数量是否会影响用户对未经证实信息的转发意愿”或“我想比较不同标签对新闻可信度判断的影响”。已有明确设计也可跳过此处，直接选择下方实验场景。">${e(proj.researchIdea||proj.topic||'')}</textarea>

   <div class="ideaMetaRow spread wrap">
    <div class="row wrap" style="gap:6px;align-items:center">
     <span class="ideaMicroLbl">研究目的（选填）：</span>
     ${RESEARCH_PURPOSES.map(rp=>`<button type="button" class="purposeChip ${purpose===rp.id?'on':''}" data-do="setPurpose:${rp.id}" title="${e(rp.hint)}">${e(rp.label)}</button>`).join('')}
    </div>
    <div class="row wrap" style="gap:6px;align-items:center">
     <span class="ideaMicroLbl">快速起点：</span>
     <button type="button" class="link" data-do="quickPreset:news_credibility">新闻可信度</button>
     <button type="button" class="link" data-do="quickPreset:likes_visibility">点赞可见性</button>
     <button type="button" class="link" data-do="cloneCase:employment">青年就业 2×2</button>
     <button type="button" class="link" data-do="cloneCase:jiangxi">江西通报时机</button>
    </div>
   </div>

   <details class="advSettings ideaTheoryDetails" ${(proj.question||proj.hypothesis||proj.theoryBasis)?'open':''}>
    <summary>补充研究问题、理论依据与工作假设（均选填，不阻塞配置）</summary>
    <div class="fields" style="margin-top:10px;grid-template-columns:1fr 1fr">
     <label>研究问题 ${provBadge(proj,'question')}
      <textarea data-proj="question" rows="2" maxlength="360" placeholder="选填：希望回答的核心科学问题…">${e(proj.question)}</textarea>
     </label>
     <label>工作假设与理论依据 ${provBadge(proj,'hypothesis')}
      <textarea data-proj="hypothesis" rows="2" maxlength="360" placeholder="选填：理论预期或参考框架…">${e(proj.hypothesis||proj.theoryBasis||'')}</textarea>
     </label>
    </div>
   </details>
  </section>

  <section class="scenarioStudio">
   <div class="spread wrap" style="gap:8px;margin-bottom:10px">
    <div>
     <div class="fieldLabelRow" style="margin:0"><span>二、选择实验场景</span>${provBadge(proj,'scenario')}</div>
     <small class="muted">决定参与者将在怎样的媒介环境中完成任务；悬停可观察机制示意，后续步骤将据此自动精简无关配置。</small>
    </div>
    <button type="button" class="btn ${proj.useCustomFlow?'primary':''}" data-do="toggleCustomFlow">${icon('layers')}${proj.useCustomFlow?'收起自定义流程编排':'自定义实验流程'}</button>
   </div>

   <div class="scStrip" role="radiogroup" aria-label="四类实验场景模板">
    ${SCENARIOS.map(sc=>{
     const isOn=proj.scenario===sc.id
     return `<button type="button" class="scTile ${isOn?'on':''}" data-do="setScenario:${sc.id}" role="radio" aria-checked="${isOn}">
      <div class="scVisualWrap">${scenarioVisualSvg(sc.id)}</div>
      <div class="scTileBody">
       <div class="spread">
        <span class="scTitleRow"><em class="scCode mono">${sc.code}</em><b>${e(sc.name)}</b></span>
        ${isOn?`<span class="scSelectedDot" aria-label="当前已选">${icon('check')}</span>`:''}
       </div>
       <small class="scEn">${e(sc.en)}</small>
       <p class="scTagline">${e(sc.tagline)}</p>
      </div>
     </button>`
    }).join('')}
   </div>

   <!-- Live Inspector for Selected Scenario + Dynamic Flow Blueprint -->
   <div class="scDetailPanel">
    <div class="scDetailTop spread wrap">
     <div>
      <div class="row wrap" style="gap:8px;align-items:center">
       <b class="scDetailTitle">${e(activeSc.name)}</b>
       <span class="scCapPill ${activeSc.capabilityTier}">${e(activeSc.capabilityLabel)}</span>
      </div>
      <div class="scTypicalRow">
       <span class="ideaMicroLbl">典型研究（点击可填入构想）：</span>
       ${activeSc.typicalStudies.map(stItem=>`<button type="button" class="scStudyBtn" data-do="fillStudyIdea:${encodeURIComponent(stItem)}">${e(stItem)}</button>`).join('')}
      </div>
     </div>
    </div>

    <div class="scModuleMatrix">
     <div class="scModCol">
      <span class="scModHead">本场景默认启用</span>
      <div class="scModList">${activeSc.activeModules.map(m=>`<span class="scModChip on">${icon('check')}${e(m)}</span>`).join('')}</div>
     </div>
     ${activeSc.skippedModules.length?`<div class="scModCol">
      <span class="scModHead">默认折叠 / 跳过（减少无关干扰）</span>
      <div class="scModList">${activeSc.skippedModules.map(m=>`<span class="scModChip off">${e(m)}</span>`).join('')}</div>
     </div>`:`<div class="scModCol">
      <span class="scModHead">完整模拟范围</span>
      <div class="scModList"><span class="scModChip on">保留全部网络、推荐、记忆与演化配置</span></div>
     </div>`}
    </div>

    <!-- Dynamic Experimental Flow Pipeline (supports Custom Flow editing) -->
    <div class="scFlowBox">
     <div class="spread wrap" style="gap:6px;margin-bottom:8px">
      <div class="row" style="gap:8px">
       <b style="font-size:12.5px">实验流程蓝图</b>
       <small class="muted">${proj.useCustomFlow?'自定义编排模式（可自由增删或调整环节顺序，支持配置保存与预览）':'已按所选场景自动生成，点击右上角可自由组合环节'}</small>
      </div>
      ${proj.useCustomFlow?`<button type="button" class="link" data-do="resetFlow">恢复场景默认流程</button>`:''}
     </div>
     <div class="scFlowTrack">
      ${flow.map((node,idx)=>`<div class="scFlowNode">
       <div class="scFlowNodeTop">
        <span class="mono scFlowIdx">${idx+1}</span>
        <b>${e(node.label)}</b>
        ${proj.useCustomFlow?`<span class="scFlowOps">
         ${idx>0?`<button type="button" data-do="flowMove:${idx}:-1" title="前移">←</button>`:''}
         ${idx<flow.length-1?`<button type="button" data-do="flowMove:${idx}:1" title="后移">→</button>`:''}
         ${flow.length>1?`<button type="button" data-do="flowDel:${idx}" title="移除">×</button>`:''}
        </span>`:''}
       </div>
       <small>${e(node.detail||'')}</small>
      </div>${idx<flow.length-1?'<span class="scFlowArrow" aria-hidden="true">→</span>':''}`).join('')}
     </div>
     ${proj.useCustomFlow?`<div class="scFlowAddBar">
      <span class="ideaMicroLbl">添加环节：</span>
      ${FLOW_STAGE_LIBRARY.map(item=>`<button type="button" class="scAddStageBtn" data-do="flowAdd:${item.type}">+ ${e(item.label)}</button>`).join('')}
     </div>`:''}
    </div>
   </div>
  </section>`
 }

 // STAGE 2: 研究对象、样本来源与分组
 if(st===1){
  const savedCohorts=s.savedCohorts||[]
  const cfpsN=(s.samplePools||[]).find(p=>p.id==='cfps_youth')?.people?.length||100
  const jxN=(s.samplePools||[]).find(p=>p.id==='jiangxi_anon')?.people?.length||50
  return `<div class="stageIntro">选择参与模拟的数字人口来源与分组规则。所有对照条件默认采用「共享 T0 初始群体」设计，确保组间差异不混杂抽样误差。</div>

  <div class="fieldLabelRow"><span>数字人口数据基础</span>${provBadge(proj,'cohortSource')}</div>
  <div class="cohortSourceGrid">
   <button type="button" class="srcCard ${proj.cohortSource==='pool_cfps'?'on':''}" data-do="setCohortSrc:pool_cfps">
    <div class="spread"><b>中国青年人口（CFPS 2022 衍生）</b><span class="srcDot">社会调查驱动</span></div>
    <small>共 ${cfpsN} 名结构化青年画像 · 含人口统计与 8 项社会心态基线（保留跳题缺失值）</small>
   </button>
   <button type="button" class="srcCard ${proj.cohortSource==='pool_jiangxi'?'on':''}" data-do="setCohortSrc:pool_jiangxi">
    <div class="spread"><b>公共事件参与者（微博行为脱敏）</b><span class="srcDot behavior">平台行为驱动</span></div>
    <small>共 ${jxN} 名匿名参与者 · 含自然语言历史表达背景与社区角色定位</small>
   </button>
  </div>

  ${proj.cohortMeta?`<div class="cssNote">
   <div class="spread"><b>已绑定自定义研究人群：${e(proj.cohortMeta.name)}</b>${btn('go:samples','返回样本库调整','person','quiet')}</div>
   <small>成员数：${(proj.cohortMeta.memberIds||[]).length} 人 · 数据版本：${e((proj.cohortMeta.dataVersions||[]).join(' / ')||'会话导入')} · 种子：${e(proj.cohortMeta.seed)} · 样本 ID：<code>${e((proj.cohortMeta.memberIds||[]).slice(0,5).join(', '))}…</code></small>
  </div>`:''}

  <div class="importBox spread" style="margin:14px 0">
   <div>
    <b>高级人群定制与自有数据导入</b>
    <small>可在样本库按条件分层抽样后带入，或直接上传研究者脱敏 CSV / JSON 画像文件（8–50 人）。</small>
   </div>
   <div class="row wrap">
    ${savedCohorts.length?`<select id="pickSavedCohort" aria-label="选用已保存人群"><option value="">选用已保存人群（${savedCohorts.length}）…</option>${savedCohorts.map(c=>`<option value="${e(c.id)}" ${proj.savedCohortId===c.id?'selected':''}>${e(c.name)} (${c.members.length}人)</option>`).join('')}</select>`:''}
    ${btn('go:samples','在样本库分层抽样','data','btn')}
    ${btn('intake:people','上传 CSV / JSON','upload','btn')}
   </div>
  </div>

  <div class="fields">
   <label>模拟群体规模（人） ${provBadge(proj,'n_users')}
    <input type="number" data-proj="n_users" min="8" max="${proj.cohortSource==='pool_jiangxi'?50:100}" value="${e(proj.n_users)}">
   </label>
   ${proj.scenario==='individual'?`<label>参与者关系结构
    <input value="独立暴露（成员间不建立社交关系）" disabled>
   </label>`:`<label>初始意见领袖人数 ${provBadge(proj,'n_influencers')}
    <input type="number" data-proj="n_influencers" min="0" max="20" value="${e(proj.n_influencers)}">
   </label>`}
   <label>测评覆盖范围 ${provBadge(proj,'assessment_target_only')}
    <select data-proj="assessment_target_only">
     <option value="false" ${!proj.assessment_target_only?'selected':''}>全员施测</option>
     <option value="true" ${proj.assessment_target_only?'selected':''}>仅目标子群体</option>
    </select>
   </label>
  </div>
  <div class="fields">
   <label>目标最小年龄 ${provBadge(proj,'age_min')}<input type="number" data-proj="age_min" min="14" max="90" value="${e(proj.age_min)}"></label>
   <label>目标最大年龄 ${provBadge(proj,'age_max')}<input type="number" data-proj="age_max" min="15" max="95" value="${e(proj.age_max)}"></label>
   <label>跨实验组分配机制<input value="各组共享初始群体" disabled></label>
  </div>`
 }

 // STAGE 3: 数字平台环境编辑器、实时拟真信息流与 Agent 视野检查器
 if(st===2){
  const html=renderPlatformLab(s,proj)
  if(s.platformSubTab==='vision'){
   return html.replace('__AGENT_VISION_SLOT__',renderAgentVisionInspector(s,proj,{mode:'preview'}))
  }
  return html
 }

 // STAGE 4: 实验条件与流程（完全解耦：条件分组结构 + 任意多因素/多条件矩阵 + 分配方式 + 时间结构）
 if(st===3){
  const sc=getScenarioMeta(proj.scenario)
  const cMode=proj.conditionMode||'single_factor'
  const aMode=proj.allocationMode||'parallel_twin'
  const factors=proj.factors||[]
  const conditions=proj.conditions||[]
  const activeCount=conditions.filter(c=>c.enabled!==false).length
  const temporal=proj.temporal||{exposureType:sc.id==='individual'?'single':'multi_round',hasBaseline:true,hasImmediate:true,hasDelayed:false,repeatedMeasure:true}

  return `<div class="stageIntro">当前场景为「<b>${e(sc.name)}</b>」。在此独立定义实验条件分组、参与者分配方式与时间结构；不再受限于固定 2 组、3 组或 2×2 模板。</div>

  <!-- 1. Condition Structure -->
  <section class="condSection">
   <div class="spread wrap" style="gap:8px;margin-bottom:8px">
    <div class="fieldLabelRow" style="margin:0"><span>一、实验条件与分组结构</span>${provBadge(proj,'conditionMode')}</div>
    <span class="pill">当前启用 <b>${activeCount}</b> / ${conditions.length} 个条件</span>
   </div>
   <div class="condModeStrip">
    ${CONDITION_MODES.map(cm=>`<button type="button" class="condModeBtn ${cMode===cm.id?'on':''}" data-do="setCondMode:${cm.id}">
     <b>${e(cm.label)}</b><small>${e(cm.desc)}</small>
    </button>`).join('')}
   </div>

   ${(cMode==='single_factor'||cMode==='factorial')?`
   <div class="factorBuilder">
    <div class="spread wrap" style="margin-bottom:8px">
     <b style="font-size:13px">${cMode==='factorial'?'定义交叉因素与水平（支持 3×2、2×2×2 等任意组合）':'定义自变量与多水平（支持自由增减水平数）'}</b>
     ${cMode==='factorial'?`<button type="button" class="btn" data-do="addFactor">${icon('plus')}新增因素</button>`:''}
    </div>
    <div class="factorList">
     ${factors.map((fac,fi)=>`<div class="factorCard">
      <div class="spread wrap" style="gap:8px;margin-bottom:8px">
       <label style="flex:1;min-width:180px;margin:0">因素 ${fi+1} 名称
        <input data-fac-name="${fi}" value="${e(fac.name)}" placeholder="例如：推荐方式 / 点赞可见性 / 信息来源">
       </label>
       <div class="row" style="gap:6px;margin-top:16px">
        <button type="button" class="btn" data-do="addLevel:${fi}">+ 添加水平</button>
        ${factors.length>1?`<button type="button" class="quiet" data-do="delFactor:${fi}">删除因素</button>`:''}
       </div>
      </div>
      <div class="levelChips">
       ${(fac.levels||[]).map((lv,li)=>`<div class="levelChip">
        <input data-fac-level="${fi}:${li}" value="${e(lv)}" aria-label="因素 ${fi+1} 水平 ${li+1}">
        ${(fac.levels||[]).length>2?`<button type="button" data-do="delLevel:${fi}:${li}" title="移除该水平">×</button>`:''}
       </div>`).join('')}
      </div>
     </div>`).join('')}
    </div>
   </div>`:''}

   <!-- Generated or Custom Conditions Matrix Table -->
   <div class="condMatrixBox">
    <div class="spread wrap" style="margin-bottom:8px">
     <b style="font-size:13px">实验条件矩阵（可勾选部分条件构成非完全交叉，或直接编辑各组刺激说明）</b>
     <div class="row" style="gap:6px">
      ${cMode==='custom'?`<button type="button" class="btn primary" data-do="addCustomCond">${icon('plus')}新增实验条件</button>`:`<button type="button" class="btn" data-do="addCustomCond">${icon('plus')}追加自定义条件</button>`}
     </div>
    </div>
    <div class="tableScroll">
     <table class="condTable">
      <thead><tr><th style="width:44px">启用</th><th style="width:24%">条件名称</th><th style="width:14%">介入轮次</th><th>该条件刺激 / 操纵说明</th><th style="width:52px">操作</th></tr></thead>
      <tbody>
       ${conditions.map((c,ci)=>`<tr class="${c.enabled===false?'condDisabled':''}">
        <td><input type="checkbox" data-cond-toggle="${ci}" ${c.enabled!==false?'checked':''} aria-label="启用条件 ${e(c.label)}"></td>
        <td><input data-cond-label="${ci}" value="${e(c.label)}" class="condInlineInput"></td>
        <td><input type="number" data-cond-step="${ci}" value="${c.injectStep??''}" min="0" max="${proj.n_steps||24}" placeholder="全程/无" class="condInlineInput mono"></td>
        <td><input data-cond-stim="${ci}" value="${e(c.stimulus||'')}" placeholder="描述该条件的材料、标签或干预安排…" class="condInlineInput"></td>
        <td>${conditions.length>1?`<button type="button" class="quiet" data-do="delCond:${ci}" title="删除条件">删</button>`:'—'}</td>
       </tr>`).join('')}
      </tbody>
     </table>
    </div>
   </div>
  </section>

  <!-- 2. Participant Allocation Mode -->
  <section class="condSection">
   <div class="fieldLabelRow"><span>二、参与者分配与重复方式</span>${provBadge(proj,'allocationMode')}</div>
   <div class="allocGrid">
    ${ALLOCATION_MODES.map(am=>`<button type="button" class="allocCard ${aMode===am.id?'on':''}" data-do="setAllocMode:${am.id}">
     <div class="spread"><b>${e(am.label)}</b><span class="allocTag">${e(am.badge)}</span></div>
     <small>${e(am.desc)}</small>
    </button>`).join('')}
   </div>
  </section>

  <!-- 3. Temporal Structure -->
  <section class="condSection">
   <div class="fieldLabelRow"><span>三、时间结构与接触节奏</span></div>
   <div class="fields guidedRow">
    <label>接触形式
     <select data-temporal="exposureType">
      <option value="single" ${temporal.exposureType==='single'?'selected':''}>单次独立刺激（无多轮演化）</option>
      <option value="multi_round" ${temporal.exposureType!=='single'?'selected':''}>多轮连续接触 / 互动</option>
     </select>
    </label>
    ${temporal.exposureType==='single'?`<label>接触轮次<input value="单次暴露（T0 基线 → 刺激 → 即时测量）" disabled></label>`:`
    <div class="guidedField"><div class="guidedTitle"><label for="totalSteps">模拟互动轮次</label>${helpButton('steps')}${provBadge(proj,'n_steps')}</div>
     <input id="totalSteps" title="取值范围 4–24 轮" type="number" data-proj="n_steps" min="4" max="24" value="${e(proj.n_steps)}">
    </div>`}
    <div class="guidedField"><div class="guidedTitle"><label for="reqReadSel">干预信息阅读方式</label>${helpButton('require_read')}${provBadge(proj,'require_read')}</div>
     <select id="reqReadSel" data-proj="require_read">
      <option value="false" ${!proj.require_read?'selected':''}>允许自主选择是否浏览</option>
      <option value="true" ${proj.require_read?'selected':''}>要求全员阅读（不要求认同）</option>
     </select>
    </div>
   </div>
   ${helpNote('steps')}${helpNote('require_read')}
   <div class="temporalChecks row wrap" style="gap:14px;margin-top:8px">
    <label class="row" style="gap:6px;cursor:pointer;margin:0"><input type="checkbox" data-temporal-chk="hasBaseline" ${temporal.hasBaseline!==false?'checked':''}>基线测量（刺激前）</label>
    <label class="row" style="gap:6px;cursor:pointer;margin:0"><input type="checkbox" data-temporal-chk="hasImmediate" ${temporal.hasImmediate?'checked':''}>即时测量（接触后）</label>
    <label class="row" style="gap:6px;cursor:pointer;margin:0"><input type="checkbox" data-temporal-chk="hasDelayed" ${temporal.hasDelayed?'checked':''}>延迟追踪测量</label>
    <label class="row" style="gap:6px;cursor:pointer;margin:0"><input type="checkbox" data-temporal-chk="repeatedMeasure" ${temporal.repeatedMeasure!==false?'checked':''}>周期重复测量</label>
   </div>
  </section>

  ${proj.paradigm==='platform_cue'?`
  <div class="cssNote" style="margin-top:12px">
   <div class="spread wrap">
    <div>
     <b>点赞数量可见性对照已接入模拟引擎</b>
     <p style="margin:4px 0 0">您可在第 3 步随时对照「显示 vs 隐藏点赞数量」双组界面与智能体实际输入。</p>
    </div>
    <div class="row" style="gap:6px">
     ${btn('jumpCompare','查看双组对照预览','compare','btn')}
     ${btn('jumpVision','检查智能体输入','eye','btn primary')}
    </div>
   </div>
  </div>`:''}

  <details class="advSettings" style="margin-top:12px" ${proj.stimulus_text?.trim()?'open':''}>
   <summary>全局共享初始背景帖与统一干预正文（兼容历史模板快速编辑）</summary>
   <div style="margin-top:10px">
    <label>干预材料 / 官方通报正文（如各组共用同一正文但投放时机不同）
     <textarea data-proj="stimulus_text" rows="3" maxlength="800" placeholder="选填：录入实验干预信息或通报正文…">${e(proj.stimulus_text)}</textarea>
    </label>
    <label>T0 社区初始讨论种子帖（每行一条，与第 3 步信息流同步）
     <textarea data-proj="seed_posts_text" rows="3" maxlength="2000" placeholder="每行输入一条初始帖子正文…">${e(proj.seed_posts_text)}</textarea>
    </label>
   </div>
  </details>`
 }

 // STAGE 5: 观察指标、量表、测评方式与测量时间
 if(st===4){
  const primaryList=scales.filter(x=>x.kind==='primary')
  const suppScale=scales.find(x=>x.id==='jiangxi_supplemental_4')
  const custom=selectedScale(proj)
  const activeScale=custom||scales.find(x=>x.id===proj.primary_scale_id)
  const mSteps=getMeasurementSteps(proj)

  return `<div class="stageIntro">选择一份主量表，按下方的时间点测量成员的态度或行为。量表由独立的评估模型填写，测量结果不会写入成员记忆。</div>

  <div class="fieldLabelRow"><span>主量表 · 单选</span>${provBadge(proj,'primary_scale_id')}</div>
  ${scalePicker(proj,s.savedScales||[],s.rememberUpload)}
  <div class="scaleCards">
   ${(primaryList.length?primaryList:[
    {id:'job_likert_22',title:'青年就业、工作压力与经济心态量表（22 题）',path:'metrics/job_likert_with_demographic.json',summary:'覆盖求职焦虑、996与职场评价、经济预期与社会支持态度。',items:[]},
    {id:'dibao_likert_13',title:'公共议题、社会分配与网络互动主量表（13 题）',path:'metrics/dibao_likert_with_demographic.json',summary:'覆盖社会分配公平感、消费态度及网络暴力倾向。',items:[]}
   ]).map(sc=>`<button type="button" class="srcCard ${proj.primary_scale_id===sc.id?'on':''}" data-do="setScale:${sc.id}">
    <b>${e(sc.title)}</b>
    <p style="margin:4px 0 0;font-size:12.5px;color:var(--dim)">${e(sc.summary)}</p>
   </button>`).join('')}
  </div>

  ${custom?scalePreview(custom):activeScale?.items?.length?`<details class="advSettings" style="margin-top:10px" open>
   <summary>查看当前主量表全部 ${activeScale.items.length} 个测量题项</summary>
   <div class="scaleItemChips">${activeScale.items.map((it,idx)=>`<span><b>${idx+1}.</b> ${e(it.name)}</span>`).join('')}</div>
  </details>`:''}

  <div class="suppBox">
   <label class="row" style="cursor:pointer;margin:0">
    <input type="checkbox" id="chkSupp4" ${proj.use_supplemental_4?'checked':''}>
    <b>叠加「信息核查与来源引用行为编码补充题（4 题）」</b> ${provBadge(proj,'use_supplemental_4')}
   </label>
   <p class="muted" style="font-size:12.5px;margin:6px 0 0">${e(suppScale?.summary||'包含 FACT（事实状态区分度）、WAIT（等待核查倾向）、EVID（来源引用程度）、ATTACK（攻击贬损程度），适用于信息传播与辟谣研究。')}</p>
  </div>

  <div class="fields" style="margin-top:16px">
   ${proj.paradigm==='timing_3arm'?`
   <label style="grid-column:span 2">配对施测日程（根据早/晚干预步自动对齐基线、干预前、当步与等时长步）
    <input value="${mSteps.map(t=>'T'+t).join(' · ')}（共 ${mSteps.length} 次施测）" disabled>
   </label>`:`
   <label>周期施测间隔（每隔几步测量一次） ${provBadge(proj,'eval_interval')}
    <input type="number" data-proj="eval_interval" min="1" max="${proj.n_steps}" value="${e(proj.eval_interval)}">
   </label>
   <div class="measureSchedule">计划测量时间点<output id="measureDates">${mSteps.map(t=>'T'+t).join(' · ')}</output></div>

`}
   <label>缺失值处理
    <input value="证据不足时记为缺失值（null）" disabled>
   </label>
  </div>
  <p class="muted" style="font-size:12.5px">行为观测指标（自动全量采集）：无需额外配表，引擎在每一步自动记录曝光量、实际浏览率、点赞、评论、回复、转发、私信及关注关系变更。</p>`
 }

 // STAGE 6: 方案核对、关键假设与导出运行
 const audit=auditExperimentDesign(proj,s.samplePools)
 const est=estimateProjectResources(proj)
 const rt=s.runtimeConfig||DEFAULT_RUNTIME
 const pyJson=compilePythonConfig(proj,rt)
 const pMeta=PARADIGMS.find(x=>x.id===proj.paradigm)||PARADIGMS[0]
 const showLikesOn=proj.platformEnv?.cues?.show_likes!==false

 return `<div class="stageIntro">在导出或进入预演前，核对本次实验的核心研究设计、模拟机制与高级技术生效值。未采纳的助手建议不会写入最终配置。</div>
  ${selectedScale(proj)?`<div class="reviewScale"><b>自定义主量表 · ${e(selectedScale(proj).title)}（${selectedScale(proj).items.length} 题）</b><br>计划测量于 ${getMeasurementSteps(proj).map(t=>'T'+t).join(' · ')}。导出包将包含量表、研究方案与运行配置。</div>`:''}
 ${Object.keys(proj.assistantProposal||{}).length?`<div class="pendingBanner spread">仍有待确认的助手建议。${btn('showAdvice','前往核对','ai','link')}</div>`:''}
 ${audit.pendingFields.length?`<div class="pendingBanner spread">
  <div>
   <b>尚有 ${audit.pendingFields.length} 项建议待您确认</b>
   <p style="margin:2px 0 0;font-size:12.5px">涉及：${audit.pendingFields.map(k=>FIELD_LABELS[k]||k).join('、')}</p>
  </div>
  <div class="row">${btn('undoAssistant','撤销上次修改','reset','btn')}${btn('confirmAllFields','全部确认','check','btn primary')}</div>
 </div>`:''}

 ${audit.issues.length?`<div class="auditList">
  ${audit.issues.map(iss=>`<div class="auditItem ${iss.level} spread">
   <span><b>${iss.level==='conflict'?'设计冲突':iss.level==='missing'?'待补充':'提醒'}：</b>${e(iss.text)}</span>
   ${btn('section:'+iss.stage,'调整','arrow','link')}
  </div>`).join('')}
 </div>`:`<div class="cssNote"><b>基础检查通过。</b> 请最后核对各实验组是否只改变了计划中的自变量，以及智能体输入是否符合预期。</div>`}

 <h3>一、三层配置摘要（含生效值与支持边界核对）</h3>
 <div class="tableScroll">
  <table>
   <thead><tr><th style="width:18%">配置层级</th><th style="width:26%">设计要素</th><th>当前生效值</th></tr></thead>
   <tbody>
    <tr><td><b>核心研究设计</b></td><td>实验场景与流程</td><td>${e(getScenarioMeta(proj.scenario).name)}（${(proj.customFlow||getScenarioMeta(proj.scenario).defaultFlow).map(x=>e(x.label)).join(' → ')}）</td></tr>
    <tr><td><b>核心研究设计</b></td><td>实验条件与分配</td><td>共 ${(proj.conditions||[]).filter(c=>c.enabled!==false).length} 个启用条件 · ${e((ALLOCATION_MODES.find(a=>a.id===proj.allocationMode)||ALLOCATION_MODES[0]).label)}</td></tr>
    <tr><td><b>核心研究设计</b></td><td>参与样本与时序</td><td>${proj.n_users} 名数字人口 · ${proj.scenario==='individual'?'单次独立刺激':`共 ${proj.n_steps} 轮互动`}（${est.measurementSteps.map(t=>'T'+t).join(' / ')} 施测）</td></tr>
    <tr><td><b>核心研究设计</b></td><td>点赞数量可见性</td><td>${proj.paradigm==='platform_cue'?'对照比较：显示点赞数量 vs 隐藏点赞数量（已接入模拟引擎）':(showLikesOn?'显示点赞数量':'隐藏点赞数量（已接入模拟引擎）')}</td></tr>
    <tr><td><b>模拟机制</b></td><td>推荐、关系与记忆</td><td>${proj.scenario==='individual'?'独立刺激模式（不启用社交网络与推荐算法）':`${proj.recommendation==='llm'?'大模型语义重排':'多因素加权推荐'}（每轮 ${proj.recommendation_count} 条）· 关注密度 ${proj.follow_probability} · 每 ${proj.memory_interval} 轮整理长期记忆`}</td></tr>
    <tr><td><b>高级技术生效值</b></td><td>复现、模型与预算</td><td>随机种子 ${e((proj.harness?.seeds||[proj.seed]).join(', '))} · 温度 ${rt.temperature} · 上限 ${rt.maxTokens} tokens · 预计总调用 ≈ ${est.totalCalls.toLocaleString()} 次</td></tr>
   </tbody>
  </table>
 </div>
 <p class="muted" style="font-size:12px;margin-top:8px">支持边界：${e(getScenarioMeta(proj.scenario).capabilityLabel)}；多条件批量编排与自定义流程支持完整配置保存与协议导出。</p>

 <div class="row wrap gap" style="margin-top:12px">
  ${btn('jumpCompare','查看实验条件对照','compare','btn')}
  ${btn('jumpVision','核对智能体实际输入','eye','btn')}
  ${btn('openRuntime','模型与本地环境设置','design','quiet')}
 </div>

 <details class="advSettings" style="margin-top:16px">
  <summary>高级技术配置与复现参数（随机种子、模型绑定、调用估算与完整 JSON）</summary>
  <div class="fields" style="margin:12px 0">
   <div class="guidedField"><div class="guidedTitle"><label for="seedMain">随机种子</label>${helpButton('seed')}</div>
    <input id="seedMain" type="number" data-proj="seed" min="0" max="999999" value="${e(proj.seed)}">
   </div>
   <label>多种子重复清单（逗号分隔）<input type="text" id="harnessSeeds" value="${e((proj.harness?.seeds||[proj.seed||42]).join(', '))}" placeholder="例如 42, 43, 44"></label>
   <label>保存提示词审计日志<select data-proj="save_prompts"><option value="true" ${proj.save_prompts?'selected':''}>开启</option><option value="false" ${!proj.save_prompts?'selected':''}>关闭</option></select></label>
  </div>
  ${helpNote('seed')}
  <div class="fields" style="margin:0 0 12px">
   <label>本项目模型策略
    <select data-proj="model_override_mode">
     <option value="inherit" ${proj.model_override_mode==='inherit'?'selected':''}>沿用全局模型（${e(rt.unifiedMode?rt.unifiedModel:rt.simulationModel)}）</option>
     <option value="custom" ${proj.model_override_mode==='custom'?'selected':''}>为本项目单独指定模型</option>
    </select>
   </label>
   <label>预算上限（最大调用次数）<input type="number" id="harnessMaxCalls" min="100" max="50000" step="100" value="${e(proj.harness?.max_llm_calls||2000)}"></label>
   <label>本地密钥状态<input value="${s.runtimeStatus?.has_backend_api_key?'后端已配置':'未配置（本地安全模式）'}" disabled></label>
  </div>
  ${proj.model_override_mode==='custom'?`<div class="fields" style="margin:0 0 12px">
   <label>初始化模型<input data-proj="synthesis_model" value="${e(proj.synthesis_model)}"></label>
   <label>模拟决策模型<input data-proj="simulation_model" value="${e(proj.simulation_model)}"></label>
   <label>独立测评模型<input data-proj="assessment_model" value="${e(proj.assessment_model)}"></label>
  </div>`:''}
  <pre style="max-height:220px;overflow:auto">${e(pyJson)}</pre>
 </details>

 <div class="exportActionBox spread">
  <div>
   <b>保存、结构预演与导出运行配置</b>
   <small>本地演示不发起付费大模型调用；可先进入控制室核对分组与时间轴，或导出标准配置文件在授权环境运行。</small>
  </div>
  <div class="row wrap">
   ${btn('exportActiveMd','导出研究方案 (MD)','report','btn')}
   ${btn('exportActiveJson',selectedScale(proj)?'导出配置和量表 (ZIP)':'导出运行配置 (JSON)','download','btn')}
   ${btn('previewActiveProject','保存并进入控制室预演','play','btn primary')}
  </div>
 </div>`
}

// ============================================================================
// 4. COLLABORATIVE EXPERIMENT DESIGNER SHELL (#design)
// ============================================================================
function blueprintPane(s,proj,audit){
 const sc=getScenarioMeta(proj.scenario)
 const est=estimateProjectResources(proj)
 const cohortLabel=proj.cohortMeta?.name||proj.peopleSource||(proj.cohortSource==='pool_jiangxi'?'公共事件参与者（微博脱敏）':'中国青年人口（CFPS 2022 衍生）')
 const activeConds=(proj.conditions||[]).filter(c=>c.enabled!==false)
 const flow=proj.customFlow?.length?proj.customFlow:sc.defaultFlow
 const allocName=(ALLOCATION_MODES.find(a=>a.id===proj.allocationMode)||ALLOCATION_MODES[0]).label

 return `<aside class="blueprintPane scroll" id="draftInfo">
  <div class="spread">
   <small class="muted" style="font-weight:600">动态实验蓝图</small>
   <span class="projStatus ${audit.ready?'ready':'draft'}">${dot('inherit')}${audit.ready?'方案就绪':'待完善 ('+(audit.conflicts.length+audit.missing.length)+')'}</span>
  </div>
  <h3 style="margin:6px 0 2px">${e(proj.title)}</h3>
  <small>${e(sc.name)} · 共 ${activeConds.length} 个条件</small>

  <!-- 5-Stage Dynamic Chain: 研究人群 → 实验环境 → 条件差异 → 互动流程 → 测量结果 -->
  <div class="bpCard bpChainCard">
   <div class="bpChainRow"><span class="bpChainKey">1. 研究人群</span><span class="bpChainVal">${proj.n_users} 人 · ${e(cohortLabel.slice(0,14))}</span></div>
   <div class="bpChainRow"><span class="bpChainKey">2. 实验环境</span><span class="bpChainVal">${e(sc.name)}${sc.id==='individual'?'（无社交网络）':` · 点赞${proj.platformEnv?.cues?.show_likes===false?'隐藏':'显示'}`}</span></div>
   <div class="bpChainRow"><span class="bpChainKey">3. 条件差异</span><span class="bpChainVal">${activeConds.length} 个启用条件 · ${e(allocName.slice(0,10))}</span></div>
   <div class="bpChainRow"><span class="bpChainKey">4. 互动流程</span><span class="bpChainVal">${flow.map(x=>e(x.label)).slice(0,3).join(' → ')}${flow.length>3?'…':''}</span></div>
   <div class="bpChainRow"><span class="bpChainKey">5. 测量结果</span><span class="bpChainVal">${est.measurementSteps.map(t=>'T'+t).join(' / ')}</span></div>
  </div>

  <div class="bpCard">
   <div class="spread"><b>实验条件一览（${activeConds.length}）</b>${btn('section:3','编辑','edit','link')}</div>
   <div class="bpCondPills">
    ${activeConds.slice(0,8).map((c,i)=>`<span class="bpCondChip"><b>${i+1}</b>${e(c.label)}</span>`).join('')}
    ${activeConds.length>8?`<span class="bpCondChip muted">+ 其余 ${activeConds.length-8} 项</span>`:''}
   </div>
  </div>

  ${sc.id!=='individual'?`<div class="bpCard">
   <div class="spread"><b>社会网络与信息流机制</b><small>${proj.recommendation==='llm'?'语义重排':'加权算法'}</small></div>
   ${envNetworkBlueprintSvg(proj)}
  </div>`:`<div class="bpCard">
   <div class="spread"><b>独立暴露机制示意</b><small>无群体互动</small></div>
   ${scenarioVisualSvg('individual')}
  </div>`}

  <div class="bpCard">
   <div class="spread"><b>研究对象与规模估算</b>${btn('section:1','调整','edit','link')}</div>
   <div class="row gap" style="margin-top:8px">
    <div class="row" style="gap:3px">${Array.from({length:Math.min(5,proj.n_users)},(_,i)=>avatar(i,24)).join('')}</div>
    <div class="cut"><b style="font-size:13px">${proj.n_users} 人</b><small style="display:block" class="cut">${e(cohortLabel)}</small></div>
   </div>
   <div class="spread line" style="padding:8px 0 4px;margin-top:6px"><small>年龄区间</small><small><b>${proj.age_min}–${proj.age_max} 岁</b></small></div>
   <div class="spread" style="padding-top:4px"><small>预估总调用规模</small><small class="mono"><b>≈ ${est.totalCalls.toLocaleString()} 次</b></small></div>
  </div>

  ${audit.issues.length?`<div class="bpCard bpIssues">
   <b>待确认与完善提示（${audit.issues.length}）</b>
   ${audit.issues.slice(0,3).map(iss=>`<button type="button" class="bpIssueBtn ${iss.level}" data-do="section:${iss.stage}">
    <span>${iss.level==='conflict'?'⚠':'•'} ${e(iss.text.slice(0,46))}${iss.text.length>46?'…':''}</span>
   </button>`).join('')}
  </div>`:''}

  <div class="stack" style="gap:8px;margin-top:12px">
   ${btn('previewActiveProject','结构预演（进入模拟控制室）','play','btn primary')}
   <div class="row" style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
    ${btn('exportActiveJson','配置 JSON','download','btn')}
    ${btn('exportActiveMd','研究方案 MD','report','btn')}
   </div>
  </div>
 </aside>`
}

function designer(s){
 const proj=normalizeProject(s.activeProject)
 const audit=auditExperimentDesign(proj,s.samplePools)
 const st=s.section||0

 return `${header(s)}
 <div class="collabTopbar spread">
  <div class="row gap">
   ${btn('go:home','研究工作台','back','quiet')}
   <input class="projTitleInput" data-proj="title" value="${e(proj.title)}" maxlength="72" aria-label="研究项目名称">
   <span class="savedHint">已自动保存草稿</span>
  </div>
  <div class="row gap">
   ${proj.undoStack?.length?btn('undoAssistant','撤销助手修改','reset','quiet'):''}
   ${btn('intake:'+(['posts','people','env','event','posts','posts'][st]),'导入研究数据','upload','btn')}
   ${btn('saveProjectToast','保存项目','check','btn')}
  </div>
 </div>

 <div class="collabStudio grow ${st===2?'platformWide':''}">
   <nav class="stageSteps" aria-label="实验设计六步流程">
    <small>设计步骤</small>
    ${STAGES.map(([lbl],idx)=>`<button type="button" class="stagePill ${st===idx?'on':''}" data-do="section:${idx}" ${st===idx?'aria-current="step"':''}>
     <span class="mono">${idx+1}</span>${e(lbl)}
    </button>`).join('')}
    <div class="designTools">${btn('coach','协同助手','ai','quiet')}${btn('blueprint','实验蓝图','layers','quiet')}</div>
   </nav>
  <main class="scroll canvasMain" id="settings">
   <div class="stageBody ${st===2?'wideStage':''}">
    <div class="spread stageTitleRow">
     <h1>${STAGES[st][0]}</h1>
     <small class="muted">第 ${st+1} / ${STAGES.length} 步</small>
    </div>
    ${renderStageContent(s,proj)}
    <div class="spread stageNavFoot">
     ${st>0?btn('section:'+(st-1),'上一步：'+STAGES[st-1][0],'back','btn'):'<span></span>'}
     ${st<STAGES.length-1?btn('section:'+(st+1),'下一步：'+STAGES[st+1][0],'arrow','btn primary'):btn('previewActiveProject','完成审阅并进入控制室预演','play','btn primary')}
    </div>
   </div>
  </main>

  ${blueprintPane(s,proj,audit)}
 </div>`
}

export function work(s,art=false,summaryOnly=false){
 if(summaryOnly){
  const proj=normalizeProject(s.activeProject)
  return blueprintPane(s,proj,auditExperimentDesign(proj,s.samplePools))
 }
 if(s.page==='home')return home(s)
 return designer(s)
}
