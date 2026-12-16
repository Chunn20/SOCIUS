import {e,btn,ib,icon,dot,avatar} from './ui.mjs'
import {header,palette,code} from './core.mjs'
import {
 PARADIGMS,DEFAULT_RUNTIME,DEMO_DIALOGUES,FIELD_LABELS,
 normalizeProject,getMeasurementSteps,estimateProjectResources,
 auditExperimentDesign,compilePythonConfig,buildResearchProtocolMd,provBadge
} from './projects.mjs'

export {compilePythonConfig as buildProtocolJson, buildResearchProtocolMd as buildProtocolMd}

const STAGES=[
 ['研究目的与类型','pilot'],
 ['研究对象与分组','person'],
 ['社会环境与机制','network'],
 ['实验条件与材料','flag'],
 ['观察指标与量表','chart'],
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
    ${btn('openRuntime','模型与运行环境','design','btn')}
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
     const pMeta=PARADIGMS.find(x=>x.id===p.paradigm)||PARADIGMS[1]
     const audit=auditExperimentDesign(p,s.samplePools)
     const statusLabel=p.status==='previewed'?'已生成本地结构预演':audit.ready?'方案就绪 · 可预演或导出':'草稿完善中'
     const statusCls=p.status==='previewed'?'previewed':audit.ready?'ready':'draft'
     const cohortLabel=p.peopleSource||(p.cohortSource==='pool_jiangxi'?'公共事件脱敏池':'CFPS 青年人口池')
     return `<article class="projCard ${s.activeProjectId===p.id?'activeProj':''}">
      <div class="spread projCardTop">
       <div class="row">
        <span class="gateTag ${p.paradigm==='factorial_2x2'?'violet':''}">${e(pMeta.name)}</span>
        ${p.templateOrigin?`<span class="tplBadge">源自${p.templateOrigin==='employment'?'青年就业':'江西通报'}模板</span>`:''}
       </div>
       <span class="projStatus ${statusCls}">${dot('inherit')}${statusLabel}</span>
      </div>
      <h3>${e(p.title)}</h3>
      <p class="projTopic">${e(p.topic||p.question||'尚未填写具体研究议题，点击「继续设计」与协同助手一起完善实验方案。')}</p>
      <div class="projFacts">
       <span><b>人群</b> ${e(cohortLabel.slice(0,18))} · ${p.n_users} 人</span>
       <span><b>分组</b> ${e(pMeta.armsLabel)}</span>
       <span><b>时序</b> T0–T${p.n_steps}</span>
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
  return `<svg class="bpSvg" viewBox="0 0 336 154" aria-label="三组共享前缀时机配对图">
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
   ${mSteps.map(t=>`<text x="${xAt(t)}" y="144" text-anchor="middle" fill="#3254D1" font-size="9" font-family="JetBrains Mono,monospace">◆T${t}</text>`).join('')}
  </svg>`
 }

 if(proj.paradigm==='single_factor'){
  const iv=proj.intervention_step||4
  return `<svg class="bpSvg" viewBox="0 0 336 132" aria-label="单因素对照时间轴">
   <text x="12" y="16" fill="#525462" font-size="10.5" font-weight="600">共享 T0 初始人群 · 单变量净效应对照</text>
   <text x="10" y="52" fill="${palette[0]}" font-size="10.5" font-weight="600">对照组</text>
   <line x1="${xAt(0)}" y1="48" x2="${xAt(T)}" y2="48" stroke="${palette[0]}" stroke-width="2" stroke-dasharray="4 3"/>
   <text x="10" y="88" fill="${palette[1]}" font-size="10.5" font-weight="600">干预组</text>
   <line x1="${xAt(0)}" y1="84" x2="${xAt(T)}" y2="84" stroke="${palette[1]}" stroke-width="2.4"/>
   <circle cx="${xAt(iv)}" cy="84" r="5" fill="${palette[1]}"/>
   <text x="${xAt(iv)}" y="74" text-anchor="middle" fill="${palette[1]}" font-size="10" font-family="JetBrains Mono,monospace">★T${iv} 投放</text>
   ${mSteps.map(t=>`<text x="${xAt(t)}" y="118" text-anchor="middle" fill="#3254D1" font-size="9" font-family="JetBrains Mono,monospace">◆T${t}</text>`).join('')}
  </svg>`
 }

 // Exploratory single arm
 return `<svg class="bpSvg" viewBox="0 0 336 108" aria-label="探索性模拟时间轴">
  <text x="12" y="16" fill="#525462" font-size="10.5" font-weight="600">单组基线自发演化轨迹（无外部刺激注入）</text>
  <text x="10" y="56" fill="#3254D1" font-size="10.5" font-weight="600">基线组</text>
  <line x1="${xAt(0)}" y1="52" x2="${xAt(T)}" y2="52" stroke="#3254D1" stroke-width="2.4"/>
  <circle cx="${xAt(0)}" cy="52" r="4" fill="#0E0E10"/>
  <circle cx="${xAt(T)}" cy="52" r="4" fill="#3254D1"/>
  ${mSteps.map(t=>`<text x="${xAt(t)}" y="88" text-anchor="middle" fill="#3254D1" font-size="9" font-family="JetBrains Mono,monospace">◆T${t}</text>`).join('')}
 </svg>`
}

function envNetworkBlueprintSvg(proj){
 const n=Math.min(22,Math.max(8,proj.n_users||30))
 const inf=Math.min(4,proj.n_influencers||0)
 const prob=Number(proj.follow_probability)||0.2
 const pts=[]
 for(let i=0;i<n;i++){
  const ang=(2*Math.PI*i)/n - Math.PI/2
  const r=i<inf?22:50+(i%2)*11
  pts.push([92+Math.cos(ang)*r,66+Math.sin(ang)*r,i<inf])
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

 return `<svg class="bpSvg" viewBox="0 0 336 134" aria-label="网络密度与推荐权重预览">
  <rect x="6" y="6" width="170" height="122" rx="4" fill="#FAFBFD" stroke="#E3E5EC"/>
  ${edges.join('')}
  ${pts.map(([x,y,isLeader])=>`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${isLeader?5.2:3.4}" fill="${isLeader?'#9A6015':'#3254D1'}" opacity="${isLeader?1:.82}"/>`).join('')}
  <text x="14" y="20" fill="#525462" font-size="9.5" font-weight="600">网络密度 p=${proj.follow_probability}</text>
  <text x="14" y="121" fill="#767887" font-size="9">● 成员 ${proj.n_users}　● 领袖 ${proj.n_influencers}</text>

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

 // STAGE 1: 研究目的与设计类型
 if(st===0){
  return `<div class="stageIntro">从研究问题或现象出发选定实验设计类型。如果您已有现成方案可直接录入；若处于探索早期，研究问题与假设均可留空。</div>
  <label>核心研究议题 / 讨论场域（必填 · 用于引擎话题语境与兴趣匹配） ${provBadge(proj,'topic')}
   <input data-proj="topic" value="${e(proj.topic)}" maxlength="120" placeholder="例如：青年求职压力与同辈信息支持、公共卫生辟谣信息介入时机…">
  </label>

  <div class="fieldLabelRow"><span>实验设计范式（决定实验组结构与后端运行器）</span>${provBadge(proj,'paradigm')}</div>
  <div class="paradigmGrid">
   ${PARADIGMS.map(pm=>`<button type="button" class="paradigmCard ${proj.paradigm===pm.id?'on':''}" data-do="setParadigm:${pm.id}">
    <div class="spread"><b>${e(pm.name)}</b><span class="mono">${e(pm.armsLabel)}</span></div>
    <p>${e(pm.desc)}</p>
    <small class="mono">引擎映射：${e(pm.engineEntry)}</small>
   </button>`).join('')}
  </div>

  <label>研究问题 Research Question（选填 · 不强制由 AI 生成） ${provBadge(proj,'question')}
   <textarea data-proj="question" rows="2" maxlength="360" placeholder="选填：记录您希望解答的核心研究问题…">${e(proj.question)}</textarea>
  </label>
  <label>工作假设 Working Hypothesis（选填 · 探索性研究可留空） ${provBadge(proj,'hypothesis')}
   <textarea data-proj="hypothesis" rows="2" maxlength="360" placeholder="选填：记录您的理论预期或待检验假设…">${e(proj.hypothesis)}</textarea>
  </label>`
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
    <small>共 ${cfpsN} 名结构化青年画像 · 含人口统计与 8 项社会心态基线（保留跳题 null）</small>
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
    <label class="btn">${icon('upload')} 上传 CSV/JSON<input hidden type="file" accept=".csv,.json" data-import="people"></label>
   </div>
  </div>

  <div class="fields">
   <label>模拟群体规模（人） ${provBadge(proj,'n_users')}
    <input type="number" data-proj="n_users" min="8" max="${proj.cohortSource==='pool_jiangxi'?50:100}" value="${e(proj.n_users)}">
   </label>
   <label>初始意见领袖人数 ${provBadge(proj,'n_influencers')}
    <input type="number" data-proj="n_influencers" min="0" max="20" value="${e(proj.n_influencers)}">
   </label>
   <label>测评覆盖范围 ${provBadge(proj,'assessment_target_only')}
    <select data-proj="assessment_target_only">
     <option value="false" ${!proj.assessment_target_only?'selected':''}>全员施测（所有智能体）</option>
     <option value="true" ${proj.assessment_target_only?'selected':''}>仅目标子群体施测（如困境目标青年）</option>
    </select>
   </label>
  </div>
  <div class="fields">
   <label>目标最小年龄 ${provBadge(proj,'age_min')}<input type="number" data-proj="age_min" min="14" max="90" value="${e(proj.age_min)}"></label>
   <label>目标最大年龄 ${provBadge(proj,'age_max')}<input type="number" data-proj="age_max" min="15" max="95" value="${e(proj.age_max)}"></label>
   <label>跨实验组分配机制<input value="共享初始群体平行对照（零抽样偏差）" disabled></label>
  </div>`
 }

 // STAGE 3: 数字社会环境、平台机制与智能体行为规则
 if(st===2){
  return `<div class="stageIntro">配置数字社区的关注关系密度、信息流推荐机制与智能体认知反思规则。所有选项均直接对应 Python 模拟引擎的真实运行机制。</div>

  <h3>1. 社交网络结构</h3>
  <div class="fields">
   <label>初始关注连接密度（0.05–0.80） ${provBadge(proj,'follow_probability')}
    <input type="number" data-proj="follow_probability" min="0.05" max="0.8" step="0.05" value="${e(proj.follow_probability)}">
   </label>
   <label>初始互关好友对数 ${provBadge(proj,'n_friend_pairs')}
    <input type="number" data-proj="n_friend_pairs" min="0" max="30" value="${e(proj.n_friend_pairs)}">
   </label>
   <label>运行中动态关注/取关 ${provBadge(proj,'enable_relation_updates')}
    <select data-proj="enable_relation_updates">
     <option value="true" ${proj.enable_relation_updates?'selected':''}>允许智能体自主新增关注或取关</option>
     <option value="false" ${!proj.enable_relation_updates?'selected':''}>锁定静态初始网络拓扑</option>
    </select>
   </label>
  </div>

  <h3>2. 平台信息流与推荐排序机制</h3>
  <div class="fields">
   <label style="grid-column:span 2">推荐排序机制 ${provBadge(proj,'recommendation')}
    <select data-proj="recommendation">
     <option value="baseline" ${proj.recommendation==='baseline'?'selected':''}>多因素加权算法推荐（按热度、时效、兴趣匹配、社交关系综合打分）</option>
     <option value="llm" ${proj.recommendation==='llm'?'selected':''}>大模型语义重排（在候选集中结合个体画像与记忆做上下文排序）</option>
    </select>
   </label>
   <label>每步推送帖子数（条/人） ${provBadge(proj,'recommendation_count')}
    <input type="number" data-proj="recommendation_count" min="1" max="8" value="${e(proj.recommendation_count)}">
   </label>
  </div>

  <div class="weightPanel">
   <div class="spread"><small><b>信息流打分四维权重调节</b>（实时反映在右侧蓝图比例条）</small><small class="muted">数值越大代表该因素在信息流曝光中占比越高</small></div>
   <div class="weightSliders">
    <label><span>互动热度权重 <b>${proj.popularity_weight}</b> ${provBadge(proj,'popularity_weight')}</span><input type="range" data-proj="popularity_weight" min="0" max="3" step="0.2" value="${e(proj.popularity_weight)}"></label>
    <label><span>发布时效权重 <b>${proj.recency_weight}</b> ${provBadge(proj,'recency_weight')}</span><input type="range" data-proj="recency_weight" min="0" max="3" step="0.2" value="${e(proj.recency_weight)}"></label>
    <label><span>画像兴趣匹配 <b>${proj.interest_weight}</b> ${provBadge(proj,'interest_weight')}</span><input type="range" data-proj="interest_weight" min="0" max="3" step="0.2" value="${e(proj.interest_weight)}"></label>
    <label><span>社交关注优先 <b>${proj.social_weight}</b> ${provBadge(proj,'social_weight')}</span><input type="range" data-proj="social_weight" min="0" max="3" step="0.2" value="${e(proj.social_weight)}"></label>
   </div>
  </div>

  <h3>3. 智能体行为与记忆反思规则</h3>
  <div class="fields">
   <label style="grid-column:span 2">社区互动权限
    <select data-proj="enable_agent_interaction">
     <option value="true" ${proj.enable_agent_interaction?'selected':''}>开放完整社交行为（点赞、评论、回复、转发、原创发帖、私信、关注）</option>
     <option value="false" ${!proj.enable_agent_interaction?'selected':''}>仅浏览与记忆更新（关闭公开互动）</option>
    </select>
   </label>
   <label>长期记忆反思周期（步） ${provBadge(proj,'memory_interval')}
    <input type="number" data-proj="memory_interval" min="1" max="12" value="${e(proj.memory_interval)}">
   </label>
  </div>
  <p class="muted" style="font-size:12.5px">认知真实性保障：引擎原生支持「有限注意与自主静默」——智能体在每步可自主跳过不感兴趣的推荐内容，未浏览的正文不会进入其后续互动或记忆。</p>

  <details class="advSettings">
   <summary>高级工程参数（候选池规模与记忆字数上限）</summary>
   <div class="fields" style="margin-top:12px">
    <label>推荐候选池上限（<code>candidate_count</code>）<input type="number" data-proj="candidate_count" min="10" max="100" value="${e(proj.candidate_count)}"></label>
    <label>短期记忆字数上限（<code>short_memory_chars</code>）<input type="number" data-proj="short_memory_chars" min="300" max="3000" step="100" value="${e(proj.short_memory_chars)}"></label>
    <label>长期记忆字数上限（<code>long_memory_chars</code>）<input type="number" data-proj="long_memory_chars" min="500" max="4000" step="100" value="${e(proj.long_memory_chars)}"></label>
   </div>
  </details>`
 }

 // STAGE 4: 实验因素、条件、刺激材料及干预时序 (Strictly adapted to Paradigm!)
 if(st===3){
  return `<div class="stageIntro">根据您在第 ① 步选定的「<b>${e((PARADIGMS.find(x=>x.id===proj.paradigm)||PARADIGMS[1]).name)}</b>」，设置模拟时长、初始社区讨论帖以及各实验条件的具体刺激材料。</div>

  <div class="fields">
   <label>模拟总时间步数（T0 – Tn） ${provBadge(proj,'n_steps')}
    <input type="number" data-proj="n_steps" min="4" max="24" value="${e(proj.n_steps)}">
   </label>
   ${proj.paradigm==='single_factor'?`
   <label>干预投放时间步（T_k） ${provBadge(proj,'intervention_step')}
    <input type="number" data-proj="intervention_step" min="1" max="${proj.n_steps}" value="${e(proj.intervention_step)}">
   </label>
   <label>刺激阅读方式 ${provBadge(proj,'require_read')}
    <select data-proj="require_read">
     <option value="false" ${!proj.require_read?'selected':''}>全员送达但由智能体自主决定是否阅读</option>
     <option value="true" ${proj.require_read?'selected':''}>强制阅读（模拟必达通知）</option>
    </select>
   </label>`:proj.paradigm==='timing_3arm'?`
   <label>早干预组投放步（T_early） ${provBadge(proj,'early_step')}
    <input type="number" data-proj="early_step" min="1" max="${proj.n_steps-1}" value="${e(proj.early_step)}">
   </label>
   <label>晚干预组投放步（T_late） ${provBadge(proj,'late_step')}
    <input type="number" data-proj="late_step" min="2" max="${proj.n_steps}" value="${e(proj.late_step)}">
   </label>`:proj.paradigm==='factorial_2x2'?`
   <label>每组定向注入干预帖数<input type="number" data-proj="intervention_post_count" min="1" max="20" value="${e(proj.intervention_post_count)}"></label>
   <label>条件分配结构<input value="2 × 2 正交四组（见下方矩阵）" disabled></label>`:`
   <label style="grid-column:span 2">外部干预设置<input value="探索性模拟不注入外部实验干预，仅由初始种子帖启动社区自发互动" disabled></label>`}
  </div>

  ${proj.paradigm==='timing_3arm'?`
  <label>阅读强制开关（<code>require_read</code>）
   <select data-proj="require_read">
    <option value="false" ${!proj.require_read?'selected':''}>全员广播送达，但由智能体自主决定是否点开阅读（推荐 · 贴近真实平台生态）</option>
    <option value="true" ${proj.require_read?'selected':''}>送达并强制标记已读（require_read=true）</option>
   </select>
  </label>
  <label>待投放的干预材料 / 正式通报文本（与 T0 初始帖严格隔离，仅在 T${proj.early_step} 或 T${proj.late_step} 进入对应实验组）
   <textarea data-proj="stimulus_text" rows="4" maxlength="800" placeholder="请录入实验干预信息或通报正文…">${e(proj.stimulus_text)}</textarea>
  </label>`:''}

  ${proj.paradigm==='single_factor'?`
  <label>实验组刺激 / 干预材料正文（对照组不投放此材料，实验组在 T${proj.intervention_step} 投放）
   <textarea data-proj="stimulus_text" rows="4" maxlength="800" placeholder="请录入向实验组投放的信息刺激正文…">${e(proj.stimulus_text)}</textarea>
  </label>`:''}

  ${proj.paradigm==='factorial_2x2'?`
  <div class="factorialEditor">
   <h3>2×2 实验因素与四组刺激材料定义</h3>
   <div class="fields">
    <label>因素 A 名称<input data-proj="factorA_name" value="${e(proj.factorA_name)}"></label>
    <label>因素 A · 水平 1<input data-proj="factorA_l1" value="${e(proj.factorA_l1)}"></label>
    <label>因素 A · 水平 2<input data-proj="factorA_l2" value="${e(proj.factorA_l2)}"></label>
   </div>
   <div class="fields">
    <label>因素 B 名称<input data-proj="factorB_name" value="${e(proj.factorB_name)}"></label>
    <label>因素 B · 水平 1<input data-proj="factorB_l1" value="${e(proj.factorB_l1)}"></label>
    <label>因素 B · 水平 2<input data-proj="factorB_l2" value="${e(proj.factorB_l2)}"></label>
   </div>
   <div class="cellGrid">
    <label><b>实验组 1（${e(proj.factorA_l1)} × ${e(proj.factorB_l1)}）</b><textarea data-proj="cell_A1B1" rows="2" placeholder="描述或录入该条件下的情境与刺激材料…">${e(proj.cell_A1B1)}</textarea></label>
    <label><b>实验组 2（${e(proj.factorA_l1)} × ${e(proj.factorB_l2)}）</b><textarea data-proj="cell_A1B2" rows="2" placeholder="描述或录入该条件下的情境与刺激材料…">${e(proj.cell_A1B2)}</textarea></label>
    <label><b>实验组 3（${e(proj.factorA_l2)} × ${e(proj.factorB_l1)}）</b><textarea data-proj="cell_A2B1" rows="2" placeholder="描述或录入该条件下的情境与刺激材料…">${e(proj.cell_A2B1)}</textarea></label>
    <label><b>实验组 4（${e(proj.factorA_l2)} × ${e(proj.factorB_l2)}）</b><textarea data-proj="cell_A2B2" rows="2" placeholder="描述或录入该条件下的情境与刺激材料…">${e(proj.cell_A2B2)}</textarea></label>
   </div>
  </div>`:''}

  <label>T0 社区初始讨论种子帖（每行一条帖子，作为各实验组共享的初始社区信息池）
   <textarea data-proj="seed_posts_text" rows="4" maxlength="2000" placeholder="每行输入一条初始社区背景帖正文（建议 2–5 条）…">${e(proj.seed_posts_text)}</textarea>
  </label>`
 }

 // STAGE 5: 观察指标、量表、测评方式与测量时间
 if(st===4){
  const primaryList=scales.filter(x=>x.kind==='primary')
  const suppScale=scales.find(x=>x.id==='jiangxi_supplemental_4')
  const activeScale=scales.find(x=>x.id===proj.primary_scale_id)
  const mSteps=getMeasurementSteps(proj)

  return `<div class="stageIntro">选择与研究目的相匹配的心理态度量表及行为编码指标。引擎通过独立的 Assessment 角色按时间表施测，不污染智能体自身对话记忆。</div>

  <div class="fieldLabelRow"><span>主测量量表（对应引擎 <code>assessment_scale_path</code>）</span>${provBadge(proj,'primary_scale_id')}</div>
  <div class="scaleCards">
   ${(primaryList.length?primaryList:[
    {id:'job_likert_22',title:'青年就业、工作压力与经济心态量表（22 题）',path:'metrics/job_likert_with_demographic.json',summary:'覆盖求职焦虑、996与职场评价、经济预期与社会支持态度。',items:[]},
    {id:'dibao_likert_13',title:'公共议题、社会分配与网络互动主量表（13 题）',path:'metrics/dibao_likert_with_demographic.json',summary:'覆盖社会分配公平感、消费态度及网络暴力倾向。',items:[]}
   ]).map(sc=>`<button type="button" class="srcCard ${proj.primary_scale_id===sc.id?'on':''}" data-do="setScale:${sc.id}">
    <div class="spread"><b>${e(sc.title)}</b><code style="font-size:11px">${e(sc.path)}</code></div>
    <p style="margin:4px 0 0;font-size:12.5px;color:var(--dim)">${e(sc.summary)}</p>
   </button>`).join('')}
  </div>

  ${activeScale?.items?.length?`<details class="advSettings" style="margin-top:10px" open>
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
   <label>实际生效测量时间点
    <input value="${mSteps.map(t=>'T'+t).join(' · ')}" disabled>
   </label>`}
   <label>缺失值科学处理原则
    <input value="证据不足严格返回 null（不强行赋中立分）" disabled>
   </label>
  </div>
  <p class="muted" style="font-size:12.5px">行为观测指标（自动全量采集）：无需额外配表，引擎在每一步自动记录曝光量、实际浏览率、点赞、评论、回复、转发、私信及关注关系变更。</p>`
 }

 // STAGE 6: 实验审阅、资源估算与运行配置
 const audit=auditExperimentDesign(proj,s.samplePools)
 const est=estimateProjectResources(proj)
 const rt=s.runtimeConfig||DEFAULT_RUNTIME
 const pyJson=compilePythonConfig(proj,rt)

 return `<div class="stageIntro">审阅实验完整性、确认设计助手提议、核对模块模型分配与资源消耗估算，并导出可直接供 Python 引擎执行的标准配置。</div>

 ${audit.pendingFields.length?`<div class="pendingBanner spread">
  <div>
   <b>尚有 ${audit.pendingFields.length} 项「助手建议」待您确认为正式研究决策</b>
   <p style="margin:2px 0 0;font-size:12.5px">涉及字段：${audit.pendingFields.map(k=>FIELD_LABELS[k]||k).join('、')}</p>
  </div>
  <div class="row">${btn('undoAssistant','撤销上次助手修改','reset','btn')}${btn('confirmAllFields','全部确认为研究者方案','check','btn primary')}</div>
 </div>`:''}

 ${audit.issues.length?`<div class="auditList">
  ${audit.issues.map(iss=>`<div class="auditItem ${iss.level} spread">
   <span><b>${iss.level==='conflict'?'设计冲突':iss.level==='missing'?'待补充项':'一致性提示'}：</b>${e(iss.text)}</span>
   ${btn('section:'+iss.stage,'前往第 '+(iss.stage+1)+' 步调整','arrow','link')}
  </div>`).join('')}
 </div>`:`<div class="cssNote"><b>方案一致性审阅通过</b>：研究议题、人口样本、环境机制、实验刺激与测量量表均已完整匹配，未发现参数冲突。</div>`}

 <div class="spread" style="margin-top:20px">
  <h3>1. 模型与运行环境绑定</h3>
  ${btn('openRuntime','全局模型与环境设置','design','link')}
 </div>
 <div class="fields">
  <label>本项目模型策略
   <select data-proj="model_override_mode">
    <option value="inherit" ${proj.model_override_mode==='inherit'?'selected':''}>继承平台全局模型环境（${e(rt.unifiedMode?rt.unifiedModel:rt.simulationModel)}）</option>
    <option value="custom" ${proj.model_override_mode==='custom'?'selected':''}>为本实验单独指定各模块模型</option>
   </select>
  </label>
  <label>推理服务地址（base_url）<input value="${e(rt.baseUrl)}" disabled></label>
  <label>后端密钥状态<input value="${s.runtimeStatus?.has_backend_api_key?'已配置 ('+s.runtimeStatus.api_key_source+')':'未配置 · 本地只读安全模式'}" disabled></label>
 </div>
 ${proj.model_override_mode==='custom'?`<div class="fields">
  <label>初始化合成（<code>synthesis_model</code>）<input data-proj="synthesis_model" value="${e(proj.synthesis_model)}"></label>
  <label>行为决策与记忆（<code>simulation_model</code>）<input data-proj="simulation_model" value="${e(proj.simulation_model)}"></label>
  <label>独立量表施测（<code>assessment_model</code>）<input data-proj="assessment_model" value="${e(proj.assessment_model)}"></label>
 </div>`:''}

 <h3>2. 计算资源与模型调用估算（离线预估 · 零 API 消耗）</h3>
 <table><thead><tr><th>模拟环节</th><th>对应引擎组件</th><th>预估调用次数</th></tr></thead><tbody>
  <tr><td>Agent 浏览与行为决策</td><td><code>AgentPolicy.decide</code>（${est.arms} 组${proj.paradigm==='timing_3arm'?' · 含共享前缀复用':''}）</td><td><b>${est.decisions.toLocaleString()}</b></td></tr>
  ${est.llmRecs?`<tr><td>大模型推荐语义重排</td><td><code>Recommender.recommend (llm)</code></td><td><b>${est.llmRecs.toLocaleString()}</b></td></tr>`:''}
  <tr><td>短期记忆更新与周期反思</td><td><code>MemoryManager.update</code>（每 ${proj.memory_interval} 步长期反思）</td><td><b>${est.memories.toLocaleString()}</b></td></tr>
  <tr><td>独立心理与行为量表施测</td><td><code>Assessment.evaluate</code>（${est.targetN} 人 × ${est.measurementSteps.length} 观测点）</td><td><b>${est.assessments.toLocaleString()}</b></td></tr>
  <tr><td><b>总计预估调用</b></td><td>并发上限 <code>concurrency=${rt.concurrency}</code></td><td><b>约 ${est.totalCalls.toLocaleString()} 次</b></td></tr>
 </tbody></table>

 <details class="advSettings" style="margin-top:16px">
  <summary>实验复现控制与 Python 模拟引擎 1:1 生效配置（JSON）</summary>
  <div class="fields" style="margin:12px 0">
   <label>主随机种子（<code>seed</code>）<input type="number" data-proj="seed" min="0" max="999999" value="${e(proj.seed)}"></label>
   <label>网络生成种子（<code>network_seed</code>）<input type="number" data-proj="network_seed" min="0" max="999999" value="${e(proj.network_seed)}"></label>
   <label>保存完整提示词审计日志<select data-proj="save_prompts"><option value="true" ${proj.save_prompts?'selected':''}>开启（save_prompts=true）</option><option value="false" ${!proj.save_prompts?'selected':''}>关闭</option></select></label>
  </div>
  <pre style="max-height:240px;overflow:auto">${e(pyJson)}</pre>
 </details>

 <div class="exportActionBox spread">
  <div>
   <b>保存、结构预演与正式引擎导出</b>
   <small>本地预览端口不直接发起付费大模型批量调用；您可先在控制室进行零成本「结构预演」核对网络拓扑与时间轴，或导出标准 JSON 在授权环境执行正式模拟。</small>
  </div>
  <div class="row wrap">
   ${btn('exportActiveMd','导出研究方案 (MD)','report','btn')}
   ${btn('exportActiveJson','导出引擎配置 (JSON)','download','btn')}
   ${btn('previewActiveProject','保存并进入控制室结构预演','play','btn primary')}
  </div>
 </div>`
}

// ============================================================================
// 4. COLLABORATIVE EXPERIMENT DESIGNER SHELL (#design)
// ============================================================================
function assistantPane(s,proj,audit){
 return `<aside class="assistantPane column">
  <div class="astHeader">
   <div class="spread">
    <div class="row">${icon('ai')}<b>人智协同设计助手</b></div>
    <span class="astModeBadge" title="当前未连接付费云端 API，采用本地透明语义提取与设计校验规则">本地结构解析 · 零 API</span>
   </div>
   <p>用自然语言描述研究想法或已有方案，助手将提取结构化草稿并检查设计冲突，所有建议均由您最终确认。</p>
  </div>

  ${audit.pendingFields.length?`<div class="astPendingBar spread">
   <span><b>${audit.pendingFields.length}</b> 项建议待确认</span>
   <div class="row">${btn('confirmAllFields','全部确认','check','link')}${proj.undoStack?.length?btn('undoAssistant','撤销','reset','link'):''}</div>
  </div>`:''}

  <div class="scroll grow astChat" id="chatLog">
   ${(proj.chatLog||[]).map(m=>`<div class="chatMsg ${m.role} ${m.kind||''}">
    <div class="chatRole">${m.role==='user'?(m.kind==='demo'?'研究者（示范输入）':'研究者'):(m.kind==='demo'?'协同助手 · 示范对话':'协同助手')}</div>
    <div class="chatBubble">${e(m.text)}</div>
   </div>`).join('')}
  </div>

  <div class="astDemos">
   <small>体验人智协同流程（明确标记为示范对话，不调用外部模型）：</small>
   <div class="demoChips">
    ${DEMO_DIALOGUES.map(d=>`<button type="button" class="demoChip" data-do="runDemoDialogue:${d.id}" title="${e(d.explanation)}"><span>${e(d.badge)}</span> ${e(d.title)}</button>`).join('')}
   </div>
  </div>

  <div class="astComposer">
   <textarea id="assistantInput" rows="3" placeholder="描述您的研究议题、目标人群、实验条件或测量计划（例如：用 40 名青年样本做 12 步单因素对照，第 4 步投放就业政策解读帖）…">${e(s.assistantDraft||'')}</textarea>
   <div class="spread" style="margin-top:8px">
    <small>${proj.collabMode==='stepwise'?'逐步协同：每次仅提议核心项并追问':'完整解析：一次性提取所有已提及参数'}</small>
    ${btn('sendAssistant','解析并更新方案','arrow','btn primary')}
   </div>
  </div>
 </aside>`
}

function blueprintPane(s,proj,audit){
 const pMeta=PARADIGMS.find(x=>x.id===proj.paradigm)||PARADIGMS[1]
 const est=estimateProjectResources(proj)
 const cohortLabel=proj.cohortMeta?.name||proj.peopleSource||(proj.cohortSource==='pool_jiangxi'?'公共事件参与者（微博脱敏）':'中国青年人口（CFPS 2022 衍生）')

 return `<aside class="blueprintPane scroll" id="draftInfo">
  <div class="spread">
   <span class="eyebrow">LIVE EXPERIMENT BLUEPRINT</span>
   <span class="projStatus ${audit.ready?'ready':'draft'}">${dot('inherit')}${audit.ready?'方案就绪':'待完善 ('+(audit.conflicts.length+audit.missing.length)+')'}</span>
  </div>
  <h3 style="margin:6px 0 2px">${e(proj.title)}</h3>
  <small>${e(pMeta.name)} · ${e(pMeta.armsLabel)}</small>

  <div class="bpCard">
   <div class="spread"><b>实验分组与测量时序</b><small class="mono">T0–T${proj.n_steps}</small></div>
   ${armsBlueprintSvg(proj)}
  </div>

  <div class="bpCard">
   <div class="spread"><b>社会网络与信息流机制</b><small>${proj.recommendation==='llm'?'LLM 重排':'加权算法'}</small></div>
   ${envNetworkBlueprintSvg(proj)}
  </div>

  <div class="bpCard">
   <div class="spread"><b>研究对象构成</b>${btn('section:1','调整','edit','link')}</div>
   <div class="row gap" style="margin-top:8px">
    <div class="row" style="gap:3px">${Array.from({length:Math.min(5,proj.n_users)},(_,i)=>avatar(i,24)).join('')}</div>
    <div class="cut"><b style="font-size:13px">${proj.n_users} 人</b><small style="display:block" class="cut">${e(cohortLabel)}</small></div>
   </div>
   <div class="spread line" style="padding:8px 0 4px;margin-top:6px"><small>年龄区间 / 意见领袖</small><small><b>${proj.age_min}–${proj.age_max} 岁 · ${proj.n_influencers} 名领袖</b></small></div>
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
    ${btn('exportActiveJson','引擎 JSON','download','btn')}
    ${btn('exportActiveMd','研究方案 MD','report','btn')}
   </div>
  </div>
 </aside>`
}

function designer(s){
 const proj=normalizeProject(s.activeProject)
 const audit=auditExperimentDesign(proj,s.samplePools)
 const showAst=proj.collabMode!=='manual'
 const st=s.section||0

 return `${header(s)}
 <div class="collabTopbar spread">
  <div class="row gap">
   ${btn('go:home','研究工作台','back','quiet')}
   <input class="projTitleInput" data-proj="title" value="${e(proj.title)}" maxlength="72" aria-label="研究项目名称">
   <span class="savedHint">已自动保存草稿</span>
  </div>
  <div class="row gap">
   <div class="tabs" role="group" aria-label="人智协同模式">
    ${[
     ['stepwise','逐步协同探索'],
     ['full','完整方案解析'],
     ['manual','纯手动编辑']
    ].map(([m,lbl])=>`<button type="button" class="${proj.collabMode===m?'on':''}" data-do="collabMode:${m}">${lbl}</button>`).join('')}
   </div>
   ${proj.undoStack?.length?btn('undoAssistant','撤销助手修改','reset','quiet'):''}
   ${btn('saveProjectToast','保存项目','check','btn')}
  </div>
 </div>

 <div class="collabStudio grow ${showAst?'threeCol':'twoCol'}">
  ${showAst?assistantPane(s,proj,audit):''}

  <main class="scroll canvasMain" id="settings">
   <nav class="stageSteps" aria-label="实验设计六步流程">
    ${STAGES.map(([lbl,ic],idx)=>`<button type="button" class="stagePill ${st===idx?'on':''}" data-do="section:${idx}">
     <span class="mono">${idx+1}</span>${e(lbl)}
    </button>`).join('')}
   </nav>

   <div class="stageBody">
    <div class="spread stageTitleRow">
     <h1>${st+1}. ${STAGES[st][0]}</h1>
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
