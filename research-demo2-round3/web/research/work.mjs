import {e,btn,ib,icon,dot,avatar,empty,download} from './ui.mjs'
import {header,frame,person,group,palette,schedule,metrics,code} from './core.mjs'
import {validate,fixtures,values,done} from './frames.mjs'
import {title,question,context,preset,methods} from './case.mjs'

// Bespoke dark 3D architectural miniature cover artworks echoing the SOCIUS homepage diorama
function jiangxiCoverSvg(){
 const figures=[
   [190,118,'#f28f79'],[228,108,'#f6d479'],[268,122,'#8dabff'],[244,142,'#76d6b8'],
   [162,138,'#b6a1e9'],[305,134,'#ea9ab2'],[136,108,'#f4a973'],[334,104,'#8dabff']
 ]
 return `<svg class="caseCoverSvg" viewBox="0 0 480 220" aria-hidden="true">
  <rect width="480" height="220" fill="#0E0E10"/>
  <g opacity=".35" stroke="#2f3342" stroke-width="1">
   <path d="M40 165 L240 65 L440 165 L240 265 Z" fill="#18181E"/>
   <line x1="110" y1="130" x2="310" y2="230"/><line x1="175" y1="98" x2="375" y2="198"/>
   <line x1="370" y1="130" x2="170" y2="230"/><line x1="305" y1="98" x2="105" y2="198"/>
  </g>
  <!-- Broadcast timing ripples -->
  <ellipse cx="240" cy="128" rx="135" ry="56" fill="none" stroke="#8DABFF" stroke-opacity=".28" stroke-dasharray="4 5"/>
  <ellipse cx="240" cy="128" rx="92" ry="38" fill="none" stroke="#B6A1E9" stroke-opacity=".42"/>
  <!-- Architectural civic plaza plinth -->
  <ellipse cx="240" cy="134" rx="76" ry="31" fill="#2A2D39" stroke="#52586A"/>
  <ellipse cx="240" cy="128" rx="56" ry="23" fill="#9AA2B4"/>
  <ellipse cx="240" cy="128" rx="56" ry="23" fill="none" stroke="#E6C37A" stroke-width="1.4"/>
  <!-- Minimalist central beacon -->
  <path d="M236 126 L238 82 L242 82 L244 126 Z" fill="#F0CA7E"/>
  <ellipse cx="240" cy="78" rx="22" ry="8" fill="#D8E7FF" fill-opacity=".28" stroke="#D8E7FF" stroke-opacity=".5"/>
  <!-- Curved propagation arcs -->
  <path d="M240 94 Q288 68 334 104" fill="none" stroke="#8DABFF" stroke-width="1.3" opacity=".8"/>
  <path d="M240 94 Q188 70 136 108" fill="none" stroke="#B6A1E9" stroke-width="1.3" opacity=".75"/>
  <!-- Pastel capsule miniature agents -->
  ${figures.map(([x,y,c])=>`<g transform="translate(${x},${y})">
   <ellipse cx="0" cy="10" rx="5.5" ry="2.2" fill="#000" opacity=".45"/>
   <rect x="-4.2" y="-3" width="8.4" height="12" rx="4.2" fill="${c}"/>
   <circle cx="0" cy="-8" r="4.2" fill="#FFE0C4"/>
  </g>`).join('')}
  <text x="20" y="28" fill="#8DABFF" font-size="10.5" font-family="JetBrains Mono,monospace" letter-spacing="1.6">TIMING INTERVENTION · 3 ARMS</text>
 </svg>`
}

function employmentCoverSvg(){
 const quads=[
   [148,96,'#8DABFF','J01 · INFO'],[332,96,'#B6A1E9','J01 · EMO'],
   [148,162,'#8DABFF','J02 · INFO'],[332,162,'#B6A1E9','J02 · EMO']
 ]
 const targets=[
   [128,94,'#f28f79'],[154,104,'#f6d479'],[172,92,'#76d6b8'],
   [312,96,'#ea9ab2'],[338,104,'#8dabff'],[356,92,'#f4a973'],
   [130,160,'#b6a1e9'],[156,168,'#76d6b8'],[172,156,'#f6d479'],
   [312,162,'#f28f79'],[338,168,'#8dabff'],[354,156,'#ea9ab2']
 ]
 return `<svg class="caseCoverSvg" viewBox="0 0 480 220" aria-hidden="true">
  <rect width="480" height="220" fill="#0E0E10"/>
  <!-- 2x2 architectural quadrant matrix -->
  <line x1="240" y1="42" x2="240" y2="202" stroke="#2D3140" stroke-dasharray="3 4"/>
  <line x1="48" y1="128" x2="432" y2="128" stroke="#2D3140" stroke-dasharray="3 4"/>
  ${quads.map(([cx,cy,col,lbl])=>`<g>
   <polygon points="${cx},${cy-26} ${cx+68},${cy} ${cx},${cy+26} ${cx-68},${cy}" fill="#1E202B" stroke="${col}" stroke-opacity=".42"/>
   <text x="${cx}" y="${cy-31}" text-anchor="middle" fill="#95959F" font-size="9.5" font-family="JetBrains Mono,monospace">${lbl}</text>
  </g>`).join('')}
  <!-- Cross-cohort interaction arcs -->
  <path d="M154 96 Q240 58 338 96" fill="none" stroke="#8DABFF" stroke-width="1.2" opacity=".55"/>
  <path d="M156 160 Q240 124 338 160" fill="none" stroke="#B6A1E9" stroke-width="1.2" opacity=".55"/>
  ${targets.map(([x,y,c])=>`<g transform="translate(${x},${y})">
   <ellipse cx="0" cy="9" rx="4.8" ry="2" fill="#000" opacity=".45"/>
   <rect x="-3.8" y="-3" width="7.6" height="10.5" rx="3.8" fill="${c}"/>
   <circle cx="0" cy="-7.5" r="3.6" fill="#FFE0C4"/>
  </g>`).join('')}
  <text x="20" y="28" fill="#B6A1E9" font-size="10.5" font-family="JetBrains Mono,monospace" letter-spacing="1.6">FACTORIAL 2×2 · 4 ARMS</text>
 </svg>`
}

function home(s){
 const cases=s.historicalCases||[]
 const jx=cases.find(c=>c.case_id==='jiangxi')
 const emp=cases.find(c=>c.case_id==='employment')
 const customEntries=s.entries.filter(x=>x.id!=='case')
 const poolTotal=(s.samplePools||[]).reduce((a,p)=>a+(p.people?.length||0),0)

 return `${header(s)}<main class="scroll grow" id="work"><div class="paper wbWrap">
 <header class="wbHero spread">
  <div>
   <p class="wbKicker">RESEARCH WORKBENCH</p>
   <h1>实验工作台</h1>
   <p class="wbSub">探索已归档的多智能体社会模拟案例，或从人口样本与实验条件出发构建新的社会计算实验。</p>
  </div>
  <div class="row gap">
   ${btn('sources','导入外部归档','upload','btn')}
   ${btn('new','创建自定义实验','plus','btn primary')}
  </div>
 </header>

 <section class="wbSection">
  <div class="spread wbSecHead">
   <h2>已有研究案例</h2>
   <span class="muted">按「研究背景 → 实验配置 → 模拟观察 → 结果分析」连续体验，或直接进入回放与分析</span>
  </div>
  <div class="wbCases">
   <article class="wbCase">
    <button type="button" class="coverBtn" data-do="caseBrief:jiangxi" aria-label="查看江西案例研究背景与配置">${jiangxiCoverSvg()}</button>
    <div class="wbCaseBody">
     <div class="spread wbMeta"><span>时机干预 · 3 组配对</span><small>50 名参与者 · 12 步</small></div>
     <h3>${e(jx?.title||'江西低保女孩赴港观演事件 · 官方通报时机实验')}</h3>
     <p>${e(jx?.question||'官方通报发布时机（早通报、晚通报与无通报）如何影响公众的信息接触、来源引用、转发传播与讨论互动？')}</p>
     <div class="wbPath">
      <button type="button" class="wbStep primary" data-do="caseBrief:jiangxi">研究背景与配置</button>
      <span class="wbArrow">→</span>
      <button type="button" class="wbStep" data-do="historical:jiangxi">模拟观察</button>
      <span class="wbArrow">→</span>
      <button type="button" class="wbStep" data-do="historicalAnalysis:jiangxi">结果分析</button>
     </div>
    </div>
   </article>

   <article class="wbCase">
    <button type="button" class="coverBtn" data-do="caseBrief:employment" aria-label="查看青年就业案例研究背景与配置">${employmentCoverSvg()}</button>
    <div class="wbCaseBody">
     <div class="spread wbMeta"><span class="violet">2×2 因子对照 · 4 组</span><small>12 名目标青年 + 38 名背景青年 · 12 步</small></div>
     <h3>${e(emp?.title||'青年求职困境与社会支持 · 2×2 因子模拟实验')}</h3>
     <p>${e(emp?.question||'面对不同求职困境（技能不足 vs 岗位竞争），信息支持与情感支持如何影响求职困境青年与背景青年的互动及焦虑/效能感变化？')}</p>
     <div class="wbPath">
      <button type="button" class="wbStep primary" data-do="caseBrief:employment">研究背景与配置</button>
      <span class="wbArrow">→</span>
      <button type="button" class="wbStep" data-do="historical:employment">模拟观察</button>
      <span class="wbArrow">→</span>
      <button type="button" class="wbStep" data-do="historicalAnalysis:employment">结果分析</button>
     </div>
    </div>
   </article>
  </div>
 </section>

 <section class="wbSection wbLower">
  <div class="wbProjects">
   <div class="spread wbSecHead">
    <h2>我的实验项目与草稿</h2>
    ${btn('new','新建实验','plus','link')}
   </div>
   ${customEntries.length?`<table><thead><tr><th>项目名称</th><th>实验范式</th><th>人数</th><th>状态</th><th>操作</th></tr></thead><tbody>
   ${customEntries.map(x=>`<tr><td><b>${e(x.c.title)}</b></td><td>${x.c.paradigm==='factorial_2x2'?'2×2 因子对照':'时机配对实验'}</td><td>${x.c.n} 人</td><td><span class="statusTag">本地草稿 · 可预演</span></td><td><div class="row">${btn('design:'+x.id,'继续配置','design','link')}${btn('open:'+x.id,'本地预演','arrow','link')}</div></td></tr>`).join('')}
   </tbody></table>`:`<div class="wbEmpty">
    <p>尚未创建自定义实验项目。</p>
    <small>你可以先从统一人口样本库抽取受试者，或直接进入配置流程设计新的社会模拟实验。</small>
    <div class="row gap">${btn('new','创建自定义实验','plus','btn primary')}${btn('go:samples','浏览人口样本库','data','btn')}</div>
   </div>`}
  </div>

  <aside class="wbPoolCard">
   <p class="wbKicker">DIGITAL POPULATION LIBRARY</p>
   <h3>数字人口样本库</h3>
   <p>整合社会调查数据驱动（CFPS 2022 中国青年）与平台行为数据驱动（微博脱敏参与者）两条真实人口构建来源，支持统一浏览、检查与研究人群构建。</p>
   <div class="spread wbPoolFoot">
    <small>当前已构建 ${poolTotal||150} 名真实画像 · 2 种构建方法</small>
    ${btn('go:samples','进入样本库','arrow','link')}
   </div>
  </aside>
 </section>
 </div></main>`
}

// Streamlined 5-Step Computational Social Science Custom Experiment Workflow
const categories=[
 ['① 人口样本配置','person'],
 ['② 社会环境构建','network'],
 ['③ 实验条件设置','flag'],
 ['④ 测评指标设置','chart'],
 ['⑤ 配置预检','check']
]

const field=(c,k,l,min,max,step=1)=>`<label>${l}<input type="number" data-field="${k}" min="${min}" max="${max}" step="${step}" value="${e(c[k])}" ${k==='n'&&c.people?'disabled':''}></label>`

function ensureCssDefaults(c){
 c.paradigm??='timing_3arm'
 c.rq??='官方通报发布时机（早通报 vs 晚通报 vs 无通报）如何影响在线社区中的信息核实、来源引用与转发扩散？'
 c.h1??='H1（时机效应）：早通报组在干预后及等时长校正窗口内，成员来源引用程度（EVID）高于无通报组与晚通报组。'
 c.samplingStrategy??='stratified'
 c.networkModel??='er_social'
 c.followProb??=0.2
 c.deliveryMode??='extra_broadcast'
 c.requireRead??=false
 c.recommendation??='baseline'
 c.candidateCount??=30
 c.recCount??=1
 c.socialWeight??=1.0
 c.memoryInterval??=3
 c.scaleId??='jiangxi_13_4'
 c.nullPolicy??='strict_null'
 c.allowSilence??=true
 return c
}

function material(c,key,cols){
 return `<div class="importBox"><div class="spread"><b>${e(c[key+'Source']||'默认内置材料池')}</b><div class="row">${key==='people'?btn('go:samples','从样本库抽样','data','quiet'):''}${c[key]?btn('removeFile:'+key,'恢复默认','reset','link'):''}<label class="btn">${icon('upload')} 上传 CSV/JSON<input hidden type="file" accept=".csv,.json" data-import="${key}"></label></div></div>
 <small>支持脱敏 CSV 或 JSON 对象数组 · ${cols} · ≤ 1 MiB。</small></div>`
}

function plan(c){
 return `<div class="plan">${[null,c.early,c.late].map((t,i)=>`<div class="row gap"><b>${methods[i]}</b><div class="grow path" style="--g:${palette[i]}">${t?`<span style="left:${100*t/c.steps}%">${icon('flag')} T${t}</span>`:'<small>无干预对照</small>'}</div></div>`).join('')}<div class="spread axis"><span>T0 共享初始化</span><span>T0–T${c.early-1} 共享前缀</span><span>T${c.steps} 终点</span></div></div>`
}

let cached,key
function preview(c){
 const id=JSON.stringify([c.n,c.steps,c.early,c.late,c.seed,c.reach,c.degree,c.leaders,c.notice,c.first,c.title,c.people?.length,c.posts?.length])
 if(key!==id){cached=fixtures(validate(c),'preview')[0].frames[0];key=id}
 return cached
}

function estimateCalls(c){
 const n=c.n||50,st=c.steps||12,arms=c.paradigm==='factorial_2x2'?4:3
 const sched=schedule(c)
 const decisions=n*st*arms
 const memories=n*st*arms + n*Math.floor(st/(c.memoryInterval||3))*arms
 const assessments=n*sched.length*arms
 return {arms,sched,decisions,memories,assessments,total:decisions+memories+assessments}
}

export function buildProtocolJson(c){
 ensureCssDefaults(c)
 const est=estimateCalls(c)
 return JSON.stringify({
   protocol_version:'socius-prereg-1.0',
   title:c.title,
   paradigm:c.paradigm,
   research_question:c.rq,
   hypothesis_h1:c.h1,
   sampling:{strategy:c.samplingStrategy,n_users:c.n,leaders:c.leaders,source:c.peopleSource||'default',cohort_provenance:c.cohortMeta||null},
   environment:{network_model:c.networkModel,follow_probability:c.followProb,degree:c.degree,recommendation:c.recommendation,candidate_count:c.candidateCount,recommendation_count:c.recCount,social_weight:c.socialWeight,memory_interval:c.memoryInterval,allow_silence:c.allowSilence},
   conditions:{arms:est.arms,n_steps:c.steps,early_step:c.early,late_step:c.late,delivery_mode:c.deliveryMode,reach_pct:c.reach,require_read:c.requireRead},
   measurement:{scale_id:c.scaleId,null_policy:c.nullPolicy,assessment_steps:est.sched},
   reproducibility:{seed:c.seed,shared_initialization:true,shared_prefix_before_treatment:true,estimated_llm_calls:est}
 },null,2)
}

export function buildProtocolMd(c){
 ensureCssDefaults(c)
 const est=estimateCalls(c)
 return `# SOCIUS 实验预注册配置：${c.title}\n\n## 1. 人口样本配置\n- 抽样策略：${c.samplingStrategy}（N=${c.n}，意见领袖 ${c.leaders} 人，来源：${c.peopleSource||'默认材料池'}）${c.cohortMeta?`\n- 关联研究人群：${c.cohortMeta.name}（ID: ${c.cohortMeta.id}，数据版本: ${(c.cohortMeta.dataVersions||[]).join(', ')||'未标注'}，随机种子: ${c.cohortMeta.seed}，成员数: ${(c.cohortMeta.memberIds||[]).length}）`:''}\n\n## 2. 社会环境构建\n- 网络模型：${c.networkModel}（follow_probability=${c.followProb}，参考关注度=${c.degree}）\n- 推荐机制：${c.recommendation}（candidate_count=${c.candidateCount}，recommendation_count=${c.recCount}，social_weight=${c.socialWeight}）\n- 记忆与边界：memory_interval=${c.memoryInterval}，allow_silence=${c.allowSilence}\n\n## 3. 实验条件设置\n- 实验范式：${c.paradigm}（${est.arms} 组，T0–T${c.steps}，早干预 T${c.early} / 晚干预 T${c.late}）\n- 研究问题：${c.rq}\n- 核心假设：${c.h1}\n- 投放方式：${c.deliveryMode}（触达 ${c.reach}%，require_read=${c.requireRead}）\n\n## 4. 测评指标设置\n- 量表组合：${c.scaleId}（空值策略：${c.nullPolicy}）\n- 施测步：${est.sched.map(x=>'T'+x).join(', ')}\n\n## 5. 配置预检与规模估算\n- 随机种子：${c.seed}\n- 预估调用：决策 ${est.decisions} + 记忆 ${est.memories} + 测评 ${est.assessments} = ${est.total} 次\n`
}

function details(s){
 const c=ensureCssDefaults(s.draft)
 let f
 try{f=preview(c)}catch{}

 // Step 1: 人口样本配置
 if(s.section===0){
  const users=values(f?.state.users),u=f&&person(f,f.state.users[s.previewId]?s.previewId:'u01')
  return `<label>实验项目名称<input data-field="title" value="${e(c.title)}" maxlength="64"></label>
  <div class="fields">
   <label>抽样策略<select data-field="samplingStrategy">${[['stratified','分层配额抽样（性别×年龄×角色）'],['simple_random','简单随机抽样'],['target_bg','定向目标组 + 背景人群混合']].map(([k,l])=>`<option value="${k}" ${c.samplingStrategy===k?'selected':''}>${l}</option>`).join('')}</select></label>
   ${field(c,'n','样本量 N · 8–50',8,50)}
   ${field(c,'leaders','意见领袖人数',0,50)}
  </div>
  ${c.cohortMeta?`<div class="cssNote">
   <div class="spread"><b>已载入数字人口研究人群：${e(c.cohortMeta.name)}</b>${btn('go:samples','返回样本库调整','person','quiet')}</div>
   <p style="margin:6px 0 0;font-size:12.5px;color:#475569">样本数：<b>${(c.cohortMeta.memberIds||[]).length}</b> 人 · 数据版本：${e((c.cohortMeta.dataVersions||[]).join(' / ')||'会话导入')} · 随机种子：${e(c.cohortMeta.seed)} · ID 预览：<code>${e((c.cohortMeta.memberIds||[]).slice(0,6).join(', '))}${(c.cohortMeta.memberIds||[]).length>6?' …':''}</code></p>
  </div>`:`<div class="spread" style="margin:6px 0 12px"><span class="muted" style="font-size:13px">可从数字人口样本库筛选真实 CFPS / 微博脱敏个体并携带构建溯源进入实验</span>${btn('go:samples','从数字人口样本库构建人群','person','btn')}</div>`}
  ${material(c,'people','8–50 行，name（化名）、age（18–100），选填 role、profile')}
  ${f?`<h3>当前样本框年龄结构</h3><div class="ageBars">${[[18,24],[25,29],[30,34],[35,100]].map(([a,b])=>{const n=users.filter(x=>x.demographic.age>=a&&x.demographic.age<=b).length;return `<div class="row"><small>${a}${b===100?'+':'–'+b} 岁</small><div class="grow"><i style="width:${n*100/c.n}%"></i></div>${n} 人</div>`}).join('')}</div>
  <h3 class="populationSize">成员画像抽检 <small>${c.n} 人 · 点击头像核对</small></h3>
  <div class="faces">${users.map((x,i)=>`<button title="${e(x.name)}" data-do="previewPerson:${x.user_id}" class="${x===f.state.users[u.user_id]?'currentFace':''}">${avatar(i,28)}</button>`).join('')}</div>
  <div class="row gap portrait">${avatar(u.idx,52)}<div><b>${e(u.name)}　${e(u.role)}　${u.demographic.age} 岁　${u.leader?'意见领袖':''}</b><p>${e(u.profile)}</p></div></div>`:empty('预览需要有效配置，请检查参数范围。')}`
 }

 // Step 2: 社会环境构建
 if(s.section===1){
  return `<p class="muted">配置社交网络生成规则、推荐排序算法与智能体认知边界，所有参数与后端 Python 引擎字段一一对应。</p>
  <div class="fields">
   <label>社交网络拓扑<select data-field="networkModel">${[['er_social','概率随机关注 + 互关抽取（引擎默认）'],['ba_hub','意见领袖优先连接'],['homophily','同质性属性聚类']].map(([k,l])=>`<option value="${k}" ${c.networkModel===k?'selected':''}>${l}</option>`).join('')}</select></label>
   ${field(c,'followProb','初始关注概率 follow_probability',0.05,0.8,0.05)}
   ${field(c,'degree','预演平均关注度',1,5)}
  </div>
  <div class="fields">
   <label>推荐排序策略<select data-field="recommendation">${[['baseline','基线多因素加权（热度+新近+画像+关注）'],['llm','LLM 语义重排（候选集内模型排序）']].map(([k,l])=>`<option value="${k}" ${c.recommendation===k?'selected':''}>${l}</option>`).join('')}</select></label>
   ${field(c,'candidateCount','候选池上限 candidate_count',5,100)}
   ${field(c,'recCount','每步推荐数 recommendation_count',1,6)}
  </div>
  <div class="fields">
   ${field(c,'socialWeight','关注权重 social_weight',0,3,0.1)}
   ${field(c,'memoryInterval','长期反思间隔 memory_interval',1,12)}
   <label>认知边界控制<select data-field="allowSilence">${[['true','允许不浏览与静默（贴近真实有限注意）'],['false','强制每步输出行动']].map(([k,l])=>`<option value="${k}" ${String(c.allowSilence)===k?'selected':''}>${l}</option>`).join('')}</select></label>
  </div>
  <label>T0 初始议题首帖<textarea data-field="first" rows="3" maxlength="450">${e(c.first)}</textarea></label>
  ${material(c,'posts','1–50 行，text（初始背景帖正文）')}`
 }

 // Step 3: 实验条件设置
 if(s.section===2){
  return `<label>实验范式<select data-field="paradigm">${[['timing_3arm','时机干预三组配对（无 / 早 / 晚）'],['factorial_2x2','2×2 因子对照（情境 × 支持类型）'],['multi_arm','多臂信息框架对比']].map(([k,l])=>`<option value="${k}" ${c.paradigm===k?'selected':''}>${l}</option>`).join('')}</select></label>
  <label>核心研究问题（RQ）<textarea data-field="rq" rows="2" maxlength="300">${e(c.rq)}</textarea></label>
  <label>主要研究假设（H1）<textarea data-field="h1" rows="2" maxlength="300">${e(c.h1)}</textarea></label>
  <div class="fields">${field(c,'steps','总实验步数 n_steps',4,24)}${field(c,'early','早干预步 early_step',2,23)}${field(c,'late','晚干预步 late_step',3,24)}</div>
  ${f?plan(c):empty('需满足 2 ≤ 早干预 < 晚干预 ≤ 总步数')}
  <div class="fields">
   <label>干预投放机制<select data-field="deliveryMode">${[['extra_broadcast','额外广播（不替代普通推荐，引擎真实机制）'],['replace_rec','替代当步推荐位'],['targeted_cohort','定向分群投放']].map(([k,l])=>`<option value="${k}" ${c.deliveryMode===k?'selected':''}>${l}</option>`).join('')}</select></label>
   <label>强制阅读开关<select data-field="requireRead">${[['false','不强制阅读（require_read=false）'],['true','强制标记已读（require_read=true）']].map(([k,l])=>`<option value="${k}" ${String(c.requireRead)===k?'selected':''}>${l}</option>`).join('')}</select></label>
   <label>目标触达比例 <b id="reachValue">${c.reach}</b>%<input type="range" data-field="reach" min="1" max="100" value="${c.reach}"></label>
  </div>
  <p id="targetCount" class="muted">向上取整共触达 ${Math.ceil(c.n*c.reach/100)} 人；干预文本与 T0 背景帖池严格隔离，不提前泄露。</p>
  <label>干预材料 / 官方通报文本<textarea data-field="notice" maxlength="600" rows="4">${e(c.notice)}</textarea></label>`
 }

 // Step 4: 测评指标设置
 if(s.section===3){
  const sched=schedule(c)
  return `<div class="fields">
   <label>量表组合<select data-field="scaleId">${[['jiangxi_13_4','江西社会心态主量表 (13 题) + 行为编码补充题 (4 题)'],['employment_14_4','青年就业心态过程量表 (14 题) + 基线价值观 (4 题)'],['custom_obs','自定义观察维度']].map(([k,l])=>`<option value="${k}" ${c.scaleId===k?'selected':''}>${l}</option>`).join('')}</select></label>
   <label>缺失值处理策略<select data-field="nullPolicy">${[['strict_null','严格允许 null（证据不足不打分、不插补）'],['force_score','强制 1–5 评分（不推荐）']].map(([k,l])=>`<option value="${k}" ${c.nullPolicy===k?'selected':''}>${l}</option>`).join('')}</select></label>
  </div>
  <h3>行为编码补充题（独立 Assessment 角色施测）</h3>
  <div class="rulesStrip" style="grid-template-columns:repeat(2,minmax(0,1fr))">
   <div class="ruleCard"><b>FACT · 事实状态区分度</b><p>对网传说法、核查进展与最终处置的区分清晰度（1–5 分，不足则 null）。</p></div>
   <div class="ruleCard"><b>WAIT · 等待核查倾向</b><p>在信息不足时等待核查后再作判断的倾向（无相关表达则 null）。</p></div>
   <div class="ruleCard"><b>EVID · 来源引用程度</b><p>发言中主动引用可追溯信息来源的程度（1=无来源，5=明确引用并说明边界）。</p></div>
   <div class="ruleCard"><b>ATTACK · 攻击贬损程度</b><p>发言中侮辱贬损或骚扰动员程度（正常质疑不计入攻击）。</p></div>
  </div>
  <h3>自动对齐的配对施测时间点</h3>
  <p><b>${sched.map(x=>'T'+x).join('　·　')}</b>（共 ${sched.length} 个观测点：覆盖 T0 基线、干预前/当步、等时长校正步与终点）</p>`
 }

 // Step 5: 配置预检与运行状态
 const est=estimateCalls(c)
 const commonElapsed=[0,Math.max(1,c.late-c.early-1),c.steps-c.late].filter((v,i,a)=>v>=0&&a.indexOf(v)===i)
 return `<div class="cssNote">
  <b>后端运行能力状态说明</b><br/>
  • <b>当前可用</b>：完整离线参数校验、预注册配置导出（JSON / Markdown）、以及基于本地规则的交互流程预演。<br/>
  • <b>尚未开放</b>：当前本地科研预览端口（4343）为只读安全模式，<b>真实付费 LLM 批量模拟提交功能尚未开放</b>；导出 JSON 配置后可在授权后端环境通过 CLI 或引擎运行。
 </div>
 <h3>实际生效参数核验</h3>
 <table><thead><tr><th>配置模块</th><th>实际生效参数</th></tr></thead><tbody>
  <tr><td>人口与抽样</td><td>N=${c.n}（领袖 ${c.leaders}），抽样策略=${e(c.samplingStrategy)}，来源=${e(c.peopleSource||'默认材料池')}</td></tr>
  <tr><td>社会与推荐</td><td>网络=${e(c.networkModel)} (p=${c.followProb})，推荐=${e(c.recommendation)} (top=${c.recCount}, cand=${c.candidateCount}, w=${c.socialWeight})</td></tr>
  <tr><td>实验条件</td><td>范式=${e(c.paradigm)} (${est.arms} 组)，步数=T0–T${c.steps}，时点=T${c.early}/T${c.late}，投放=${e(c.deliveryMode)} (${c.reach}%)</td></tr>
  <tr><td>测评与复现</td><td>量表=${e(c.scaleId)} (${e(c.nullPolicy)})，施测=${est.sched.map(x=>'T'+x).join('/')}，seed=${c.seed}，等时长=${commonElapsed.map(x=>'+'+x).join('/')}</td></tr>
 </tbody></table>
 <h3>离线计算规模估算（零模型调用）</h3>
 <table><thead><tr><th>阶段</th><th>预估调用次数</th></tr></thead><tbody>
  <tr><td>行为决策（Agent Policy）</td><td><b>${est.decisions.toLocaleString()}</b></td></tr>
  <tr><td>短期记忆与长期反思</td><td><b>${est.memories.toLocaleString()}</b></td></tr>
  <tr><td>独立量表测评</td><td><b>${est.assessments.toLocaleString()}</b></td></tr>
  <tr><td><b>总计估算</b></td><td><b>${est.total.toLocaleString()} 次</b></td></tr>
 </tbody></table>
 <div class="fields">${field(c,'seed','全局随机种子 seed',0,99999)}</div>
 <div class="row gap wrap" style="margin-top:14px">${btn('exportProtocol:md','导出预注册文档 (MD)','report','btn primary')}${btn('exportProtocol:json','导出引擎配置 (JSON)','download','btn')}<button type="button" class="btn" disabled title="当前本地预览端口为只读模式，真实 LLM 批量运行尚未开放">提交真实模型运行（未开放）</button></div>`
}

function summary(s){
 const c=ensureCssDefaults(s.draft)
 let error=''
 try{validate(c)}catch(err){error=err.message}
 const est=estimateCalls(c)
 const dirty=s.temp||JSON.stringify(c)!==JSON.stringify(s.cfg)
 return `<div class="eyebrow">生效参数摘要</div><h2>${e(c.title)}</h2>
 ${[['样本规模',c.n+' 人（领袖 '+c.leaders+'）'],['网络与推荐',c.recommendation==='llm'?'LLM 重排':'基线加权 · top '+c.recCount],['干预时点','T'+c.early+' / T'+c.late+'（共 '+c.steps+' 步）'],['投放机制',c.deliveryMode==='extra_broadcast'?'额外广播':'推荐注入'],['施测日程',est.sched.length+' 个观测点'],['预估规模','≈ '+est.total.toLocaleString()+' 次调用'],['随机种子',c.seed],['模型运行','只读环境 · 尚未开放']].map(([l,x])=>`<div class="spread line"><span>${l}</span><b>${e(x)}</b></div>`).join('')}
 <p>${error?e(error):'参数已通过结构校验。可导出标准配置，或保存草稿进行本地交互预演。'}</p>
 ${btn('exportProtocol:md','导出配置文档 (MD)','report','btn primary',error?'disabled':'')}
 ${btn(dirty?'run':'go:studio',dirty?'保存草稿并本地预演':'查看本地预演','play','btn',error?'disabled':'')}
 ${dirty?btn('resetDraft','重置草稿','reset','quiet'):''}`
}

export function work(s,art=false,summaryOnly=false){
 if(summaryOnly)return summary(s)
 if(s.page==='home')return home(s)
 return `${header(s)}<div class="designer grow"><aside><h2>自定义实验</h2>${categories.map(([k,i],j)=>btn('section:'+j,k,i,s.section===j?'quiet picked':'quiet')).join('')}<small>5 步社会计算配置流程</small></aside>
 <main class="scroll" id="settings"><h1>${categories[s.section][0]}</h1>${details(s)}
 <div class="spread" style="margin-top:24px">${s.section?btn('section:'+(s.section-1),'上一步','back'):'<span></span>'}${s.section<categories.length-1?btn('section:'+(s.section+1),'下一步','arrow'):''}</div></main>
 <aside id="draftInfo" class="scroll">${summary(s)}</aside></div>`
}
