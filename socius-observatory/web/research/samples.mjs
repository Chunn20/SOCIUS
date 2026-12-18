import {e,btn,icon,empty} from './ui.mjs'
import {helpNote,helpButton} from './field-help.mjs'
import {header,code} from './core.mjs'

const SURVEY_COLORS=['#8DABFF','#76D6B8','#A5B8FF','#87CBB9']
const BEHAVIOR_COLORS=['#F28B74','#F6D479','#B6A1E9','#EA9AB2','#F4A973']

// Unified SOCIUS capsule figurine (no hair, no face, articulated limbs) matching the 3D homepage
export function capsuleSvg(color='#8DABFF',size=30){
 return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" aria-hidden="true" class="capFig">
  <ellipse cx="18" cy="33" rx="7" ry="2" fill="currentColor" opacity=".18"/>
  <rect x="13.2" y="23" width="3.6" height="8.5" rx="1.8" fill="#3B4254"/>
  <rect x="19.2" y="23" width="3.6" height="8.5" rx="1.8" fill="#3B4254"/>
  <rect x="7.8" y="13.5" width="3.2" height="9.2" rx="1.6" fill="${color}" opacity=".9"/>
  <rect x="25.0" y="13.5" width="3.2" height="9.2" rx="1.6" fill="${color}" opacity=".9"/>
  <rect x="11.8" y="12" width="12.4" height="13.5" rx="6.2" fill="${color}"/>
  <circle cx="18" cy="7.5" r="4.4" fill="#FFE0C4"/>
 </svg>`
}

export function agentColor(u,idx=0){
 const pal=u?.method_type==='behavior'?BEHAVIOR_COLORS:SURVEY_COLORS
 return pal[Math.abs(idx)%pal.length]
}

export function allRealPeople(s){
 const out=[]
 for(const p of (s.samplePools||[])){
   for(const u of (p.people||[]))out.push(u)
 }
 for(const u of (s.customImportedPeople||[]))out.push(u)
 return out
}

export function officialRealPeople(s){
 const out=[]
 for(const p of (s.samplePools||[])){
   for(const u of (p.people||[]))out.push(u)
 }
 return out
}

function numAge(a){
 if(typeof a==='number'&&Number.isFinite(a))return a
 const m=String(a??'').match(/\d+/)
 return m?+m[0]:null
}

function lcg(seed){
 let x=(Number(seed)>>>0)||1
 return ()=>{x=(Math.imul(1664525,x)+1013904223)>>>0;return x/4294967296}
}

function shuffleWithSeed(arr,seed){
 const copy=[...arr],rand=lcg(seed)
 for(let i=copy.length-1;i>0;i--){
   const j=Math.floor(rand()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]]
 }
 return copy
}

export function filteredBrowsePeople(s){
 const all=officialRealPeople(s)
 const f=s.sampleFilter||{source:'all',gender:'all',age:'all',q:''}
 const q=(f.q||'').trim().toLowerCase()
 return all.filter(u=>{
   if(f.source&&f.source!=='all'&&u.source_id!==f.source)return false
   if(f.gender&&f.gender!=='all'&&u.gender!==f.gender)return false
   if(f.age&&f.age!=='all'){
     const a=numAge(u.age)
     if(f.age==='unknown')return a==null
     if(a==null)return false
     if(f.age==='18-24'&&(a<18||a>24))return false
     if(f.age==='25-29'&&(a<25||a>29))return false
     if(f.age==='30-34'&&(a<30||a>34))return false
     if(f.age==='35+'&&a<35)return false
   }
   if(q){
     const hay=(u.user_id+' '+u.name+' '+(u.role||'')+' '+(u.education||'')+' '+(u.employment||'')+' '+(u.profile||'')+' '+(u.source_name||'')).toLowerCase()
     if(!hay.includes(q))return false
   }
   return true
 })
}

// Compute real deterministic sample for the 5-step Research Cohort Builder
export function computeBuilderResult(s){
 const b=s.cohortBuilder||{
   step:0,minAge:'',maxAge:'',gender:'all',eduQ:'',constraintNote:'',
   sources:['cfps_youth','jiangxi_anon'],useImported:false,
   targetN:30,method:'stratified',seed:42,customAttrKey:'',customAttrVal:'',cohortName:'自定义研究人群'
 }
 const manualIds=new Set(s.selectedCohortIds||[])
 let basePool=[]
 for(const p of (s.samplePools||[])){
   if((b.sources||[]).includes(p.id))basePool.push(...(p.people||[]))
 }
 if(b.useImported&&(s.customImportedPeople||[]).length){
   basePool.push(...s.customImportedPeople)
 }

 const minA=b.minAge!==''&&b.minAge!=null?Number(b.minAge):null
 const maxA=b.maxAge!==''&&b.maxAge!=null?Number(b.maxAge):null
 const eq=(b.eduQ||'').trim().toLowerCase()

 const eligible=basePool.filter(u=>{
   if(b.gender&&b.gender!=='all'&&u.gender!==b.gender)return false
   const a=numAge(u.age)
   if(minA!=null&&(a==null||a<minA))return false
   if(maxA!=null&&(a==null||a>maxA))return false
   if(eq){
     const hay=((u.education||'')+' '+(u.employment||'')+' '+(u.role||'')+' '+(u.urban||'')+' '+(u.profile||'')).toLowerCase()
     if(!hay.includes(eq))return false
   }
   return true
 })

 const targetN=Math.max(1,Math.min(500,Number(b.targetN)||30))
 let sampled=[]
 if(b.method==='manual'){
   const all=allRealPeople(s)
   sampled=all.filter(u=>manualIds.has(u.user_id))
 }else if(b.method==='stratified'){
   // Stratified by source_id x gender (preserving real proportions without fabricating)
   const strata=new Map()
   for(const u of eligible){
     const k=(u.source_id||'custom')+'|'+(u.gender||'未知')
     if(!strata.has(k))strata.set(k,[])
     strata.get(k).push(u)
   }
   const keys=[...strata.keys()].sort()
   const shuffled=new Map(keys.map(k=>[k,shuffleWithSeed(strata.get(k),Number(b.seed)||42)]))
   const want=Math.min(targetN,eligible.length)
   // Proportional allocation with remainder round-robin
   const quotas=new Map()
   let assigned=0
   for(const k of keys){
     const q=Math.floor(want*strata.get(k).length/Math.max(1,eligible.length))
     quotas.set(k,q);assigned+=q
   }
   let rem=want-assigned,ki=0
   while(rem>0&&keys.length){
     const k=keys[ki%keys.length]
     if(quotas.get(k)<shuffled.get(k).length){quotas.set(k,quotas.get(k)+1);rem--}
     ki++;if(ki>keys.length*10)break
   }
   for(const k of keys)sampled.push(...shuffled.get(k).slice(0,quotas.get(k)))
 }else{
   sampled=shuffleWithSeed(eligible,Number(b.seed)||42).slice(0,targetN)
 }

 const unmet=[]
 if(b.method==='manual'){
   if(!sampled.length)unmet.push('尚未在画像浏览器中手动勾选任何智能体；可前往画像列表点击「加入人群」，或切换为随机/分层抽样。')
 }else{
   if(!basePool.length)unmet.push('未选择任何人口数据基础。')
   else if(eligible.length<targetN){
     unmet.push(`当前符合筛选条件的真实样本仅 ${eligible.length} 人，少于目标样本量 ${targetN} 人。系统严格保留真实数据，不会编造虚拟画像或静默放宽筛选条件。`)
   }
 }

 const completeness={
   age:sampled.filter(u=>numAge(u.age)!=null).length,
   gender:sampled.filter(u=>u.gender&&u.gender!=='未知').length,
   education:sampled.filter(u=>u.education&&u.education!=='未知').length,
   profile:sampled.filter(u=>u.profile&&u.profile.trim().length>0).length,
   scores:sampled.filter(u=>Object.values(u.initial_item_scores||{}).some(v=>v!=null)).length
 }
 const sourceBreakdown={}
 for(const u of sampled){
   const k=u.source_name||u.source_id||'导入数据'
   sourceBreakdown[k]=(sourceBreakdown[k]||0)+1
 }
 return {b,baseCount:basePool.length,eligibleCount:eligible.length,targetN,sampled,unmet,completeness,sourceBreakdown}
}

// Dark Overview Dynamic Crowd Visualization (reusing SOCIUS capsule figurines + future expansion silhouette)
function crowdOverviewSvg(s){
 const pools=s.samplePools||[]
 const surveyPool=pools.find(p=>p.id==='cfps_youth')
 const behavPool=pools.find(p=>p.id==='jiangxi_anon')
 const nSurvey=surveyPool?.people?.length||0
 const nBehav=behavPool?.people?.length||0
 const figs=[]
 // Render representative real figurines (24 survey + 14 behavior) + 12 faint planned expansion silhouettes
 for(let i=0;i<Math.min(24,nSurvey);i++){
   const col=i%6,row=Math.floor(i/6)
   const x=52+col*42+(row%2)*14,y=58+row*38
   const c=SURVEY_COLORS[i%SURVEY_COLORS.length]
   figs.push(`<g transform="translate(${x},${y})"><ellipse cx="0" cy="14" rx="5" ry="1.8" fill="#000" opacity=".45"/><rect x="-3.4" y="5" width="2.4" height="7" rx="1.2" fill="#3B4254"/><rect x="1.0" y="5" width="2.4" height="7" rx="1.2" fill="#3B4254"/><rect x="-7.2" y="-3" width="2.2" height="7" rx="1.1" fill="${c}" opacity=".9"/><rect x="5.0" y="-3" width="2.2" height="7" rx="1.1" fill="${c}" opacity=".9"/><rect x="-4.5" y="-4" width="9" height="10.5" rx="4.5" fill="${c}"/><circle cx="0" cy="-8.2" r="3.4" fill="#FFE0C4"/></g>`)
 }
 for(let i=0;i<Math.min(14,nBehav);i++){
   const col=i%4,row=Math.floor(i/4)
   const x=326+col*42+(row%2)*12,y=62+row*38
   const c=BEHAVIOR_COLORS[i%BEHAVIOR_COLORS.length]
   figs.push(`<g transform="translate(${x},${y})"><ellipse cx="0" cy="14" rx="5" ry="1.8" fill="#000" opacity=".45"/><rect x="-3.4" y="5" width="2.4" height="7" rx="1.2" fill="#3B4254"/><rect x="1.0" y="5" width="2.4" height="7" rx="1.2" fill="#3B4254"/><rect x="-7.2" y="-3" width="2.2" height="7" rx="1.1" fill="${c}" opacity=".9"/><rect x="5.0" y="-3" width="2.2" height="7" rx="1.1" fill="${c}" opacity=".9"/><rect x="-4.5" y="-4" width="9" height="10.5" rx="4.5" fill="${c}"/><circle cx="0" cy="-8.2" r="3.4" fill="#FFE0C4"/></g>`)
 }
 // Semi-transparent future expansion silhouettes (explicitly marked as planned, NOT counted)
 const planned=[]
 for(let i=0;i<8;i++){
   const x=516+(i%2)*40+(Math.floor(i/2)%2)*10,y=66+Math.floor(i/2)*38
   planned.push(`<g transform="translate(${x},${y})" opacity=".36" stroke="#95959F" stroke-width="1" fill="none" stroke-dasharray="2 2"><rect x="-4.5" y="-4" width="9" height="10.5" rx="4.5"/><circle cx="0" cy="-8.2" r="3.4"/></g>`)
 }
 return `<svg class="crowdSvg" viewBox="0 0 628 226" aria-label="SOCIUS 数字人口群体构成示意">
  <rect width="628" height="226" fill="#0E0E10"/>
  <line x1="296" y1="26" x2="296" y2="206" stroke="#252630"/>
  <line x1="490" y1="26" x2="490" y2="206" stroke="#252630" stroke-dasharray="3 4"/>
  <text x="42" y="28" fill="#8DABFF" font-size="10.5" font-family="JetBrains Mono,monospace">SURVEY · CFPS 2022 (${nSurvey})</text>
  <text x="314" y="28" fill="#F28B74" font-size="10.5" font-family="JetBrains Mono,monospace">BEHAVIOR · WEIBO (${nBehav})</text>
  <text x="504" y="28" fill="#8A8A98" font-size="9.5" font-family="JetBrains Mono,monospace">PLANNED</text>
  ${figs.join('')}
  ${planned.join('')}
  <text x="504" y="212" fill="#8A8A98" font-size="9.5">未来扩展规划（未计入）</text>
 </svg>`
}

function overviewView(s){
 const pools=s.samplePools||[]
 const totalReal=pools.reduce((a,p)=>a+(p.people?.length||0),0)
 const methodCount=pools.length
 const surveyPool=pools.find(p=>p.id==='cfps_youth')
 const behavPool=pools.find(p=>p.id==='jiangxi_anon')
 const saved=s.savedCohorts||[]

 return `<section class="popHero">
  <div class="popHeroInner">
   <div class="popHeroCopy">
    <p class="popKicker">DIGITAL POPULATION LIBRARY</p>
    <h1>数字人口样本库</h1>
    <p class="popLead">面向社会科学研究的共用数字人口基础设施。每一份画像均保留明确的数据来源、构建逻辑与原始缺失边界。</p>
    <div class="popRealStats">
     <div><b>${totalReal}</b><small>当前真实已构建画像</small></div>
     <div><b>${methodCount}</b><small>已实践人口构建方法</small></div>
     <div><b>${saved.length}</b><small>已保存研究人群</small></div>
    </div>
    <div class="row gap wrap">
     ${btn('sampleView:builder','构建研究人群','plus','ctaLight')}
     ${btn('sampleView:browse','浏览全部个体画像','search','ctaDark')}
    </div>
   </div>
   <div class="popHeroViz">${crowdOverviewSvg(s)}</div>
  </div>
 </section>

 <div class="popBody">
  <section class="popSec">
   <div class="spread popSecHead">
    <h2>已实践的人口构建方法</h2>
    <span class="muted">点击任一方法实例，检视样本分布、完整画像与构建依据</span>
   </div>
   <div class="methodGrid">
    <article class="methodPanel">
     <div class="spread"><span class="methodTag survey">01 · Survey-based Persona Modeling</span><b>${surveyPool?.people?.length||0} 名画像</b></div>
     <h3>社会调查数据驱动</h3>
     <p class="methodSub">实例：中国青年人口（CFPS 2022 衍生）</p>
     <dl class="methodMeta">
      <div><dt>数据来源</dt><dd>${e(surveyPool?.source_summary||'中国家庭追踪调查（CFPS 2022）统计分布')}</dd></div>
      <div><dt>构建逻辑</dt><dd>${e(surveyPool?.modeling_logic||'依据边缘分布与跳题逻辑衍生合成，保留缺失项（null），不对应现实个体。')}</dd></div>
      <div><dt>画像结构</dt><dd>${e(surveyPool?.schema_summary||'人口统计 + 8 项初始社会心态分值及释义 + 情境状态。')}</dd></div>
      <div><dt>研究应用</dt><dd>${btn('historical:employment',surveyPool?.linked_case_label||'青年求职困境与社会支持 · 2×2 因子模拟实验','arrow','link')}</dd></div>
     </dl>
     <div class="methodFoot">${btn('sampleBrowse:cfps_youth','查看数据集与个体画像','arrow','btn primary')}</div>
    </article>

    <article class="methodPanel">
     <div class="spread"><span class="methodTag behavior">02 · Behavior-based Persona Modeling</span><b>${behavPool?.people?.length||0} 名画像</b></div>
     <h3>平台行为数据驱动</h3>
     <p class="methodSub">实例：公共事件参与者（微博行为脱敏）</p>
     <dl class="methodMeta">
      <div><dt>数据来源</dt><dd>${e(behavPool?.source_summary||'脱敏微博用户历史表达与行为轨迹')}</dd></div>
      <div><dt>构建逻辑</dt><dd>${e(behavPool?.modeling_logic||'归纳历史表达风格、关注议题与角色定位，经证据边界审阅与全量匿名映射。')}</dd></div>
      <div><dt>画像结构</dt><dd>${e(behavPool?.schema_summary||'脱敏人口特征 + 自然语言背景画像 + 社区角色 + 13 项主量表空初值。')}</dd></div>
      <div><dt>研究应用</dt><dd>${btn('historical:jiangxi',behavPool?.linked_case_label||'江西公共事件 · 官方通报时机实验','arrow','link')}</dd></div>
     </dl>
     <div class="methodFoot">${btn('sampleBrowse:jiangxi_anon','查看数据集与个体画像','arrow','btn primary')}</div>
    </article>
   </div>
  </section>

  <section class="popSec">
   <div class="spread popSecHead">
    <h2>共用数字人口池 · 长期建设方向</h2>
    <span class="muted">建设规划（不计入现有已构建人口数量）</span>
   </div>
   <div class="infraList">
    <div><b>多源数据接入</b><p>持续扩展全国社会调查、脱敏平台轨迹与开源结构化人口规范（如 MatrAIx 适配评估中）。</p></div>
    <div><b>标准化可扩展规范</b><p>允许不同来源保留差异化属性结构与合法缺失值，不强行补全未知字段。</p></div>
    <div><b>筛选与分层抽样</b><p>支持按人口学与研究约束进行确定性随机或分层抽样，透明提示未满足条件。</p></div>
    <div><b>跨项目人群复用</b><p>保存为带版本与抽样规则的研究人群，直接传递至实验设计模块。</p></div>
    <div><b>全链路来源追溯</b><p>每名智能体均绑定数据版本、构建依据与关联历史实验，确保科研可审计。</p></div>
   </div>
  </section>

  ${saved.length?`<section class="popSec">
   <div class="spread popSecHead"><h2>已保存的研究人群</h2>${btn('sampleView:builder','构建新人群','plus','link')}</div>
   <table><thead><tr><th>人群名称</th><th>样本量</th><th>抽样方式</th><th>来源构成</th><th>创建时间</th><th>操作</th></tr></thead><tbody>
   ${saved.map(c=>`<tr><td><b>${e(c.name)}</b></td><td>${c.members.length} 人</td><td>${e(c.methodLabel)}（seed=${e(c.seed)}）</td><td>${e(Object.entries(c.sourceBreakdown||{}).map(([k,v])=>k+' '+v).join(' / '))}</td><td><small>${e(c.createdAt.slice(0,16).replace('T',' '))}</small></td><td><div class="row">${btn('useSavedCohort:'+code(c.id),'带入实验设计','design','link')}${btn('delSavedCohort:'+code(c.id),'删除','x','link')}</div></td></tr>`).join('')}
   </tbody></table>
  </section>`:''}
 </div>`
}

function distributionSvg(list){
 const ages=list.map(u=>numAge(u.age))
 const buckets=[
   ['18–24',ages.filter(a=>a!=null&&a>=18&&a<=24).length],
   ['25–29',ages.filter(a=>a!=null&&a>=25&&a<=29).length],
   ['30–34',ages.filter(a=>a!=null&&a>=30&&a<=34).length],
   ['35+',ages.filter(a=>a!=null&&a>=35).length],
   ['未知',ages.filter(a=>a==null).length]
 ]
 const maxB=Math.max(1,...buckets.map(x=>x[1]))
 const gCounts=[
   ['女',list.filter(u=>u.gender==='女').length,'#B6A1E9'],
   ['男',list.filter(u=>u.gender==='男').length,'#8DABFF'],
   ['未知',list.filter(u=>u.gender!=='女'&&u.gender!=='男').length,'#95959F']
 ]
 return `<svg class="distSvg" viewBox="0 0 720 132" aria-label="当前筛选样本真实分布">
  <text x="0" y="15" fill="#5A5A66" font-size="11" font-weight="600">年龄分布（真实统计 · n=${list.length}）</text>
  ${buckets.map(([lbl,cnt],i)=>{
    const x=i*84,h=Math.round(50*cnt/maxB)
    return `<rect x="${x}" y="${100-h}" width="44" height="${Math.max(2,h)}" fill="${lbl==='未知'?'#C7CAD4':'#3A5CCC'}" opacity=".88"/>
    <text x="${x+22}" y="${93-h}" text-anchor="middle" fill="#0E0E10" font-size="11" font-family="JetBrains Mono,monospace">${cnt}</text>
    <text x="${x+22}" y="118" text-anchor="middle" fill="#767684" font-size="11">${lbl}</text>`
  }).join('')}
  <text x="456" y="15" fill="#5A5A66" font-size="11" font-weight="600">性别构成</text>
  ${gCounts.map(([lbl,cnt,col],i)=>{
    const y=36+i*26,w=Math.round(180*cnt/Math.max(1,list.length))
    return `<text x="456" y="${y+11}" fill="#5A5A66" font-size="11">${lbl}</text>
    <rect x="494" y="${y+2}" width="180" height="10" fill="#ECEEF3"/>
    <rect x="494" y="${y+2}" width="${w}" height="10" fill="${col}"/>
    <text x="682" y="${y+11}" fill="#0E0E10" font-size="11" font-family="JetBrains Mono,monospace">${cnt}</text>`
  }).join('')}
 </svg>`
}

function agentInspector(s,u,idx){
 if(!u)return `<aside class="agentInspector emptyIns"><p class="muted">点击左侧任意智能体查看完整画像、测评基线与构建依据。</p></aside>`
 const selected=new Set(s.selectedCohortIds||[]).has(u.user_id)
 const col=agentColor(u,idx)
 const demoEntries=Object.entries(u.demographic||{})
 const scoreEntries=Object.entries(u.initial_item_scores||{})
 const scDesc=u.initial_item_descriptions||{}
 return `<aside class="agentInspector">
  <div class="insHead">
   <div class="row gap">${capsuleSvg(col,48)}<div class="grow cut"><h3>${e(u.name)}</h3><small>${e(u.user_id)} · ${e(u.method_label)}</small></div></div>
   <div class="row gap wrap" style="margin-top:14px">
    ${btn('toggleCohort:'+code(u.user_id),selected?'已加入当前研究人群（点击移出）':'加入自定义研究人群',selected?'check':'plus',selected?'btn':'btn primary')}
    ${u.linked_case?btn('historical:'+u.linked_case,'查看关联历史实验','play','link'):''}
   </div>
  </div>

  <div class="insSec">
   <h4>人口统计属性</h4>
   <div class="kvGrid">
    <div><small>角色</small><b>${e(u.role||'未知')}</b></div>
    ${demoEntries.length?demoEntries.map(([k,v])=>`<div><small>${e(k)}</small><b>${v==null||v===''?'<span class="nullVal">未知 (null)</span>':e(v)}</b></div>`).join(''):'<div><small>属性</small><span class="nullVal">未提供结构化人口字段</span></div>'}
   </div>
  </div>

  <div class="insSec">
   <h4>背景描述与行为特征</h4>
   ${u.profile?`<p class="insBio">${e(u.profile)}</p>`:'<p class="nullVal">该数据来源仅提供结构化统计指标与情境参数，未预设自然语言背景描述（系统不自动编造）。</p>'}
   ${u.scenario_state?`<details class="insDetails"><summary>查看情境状态参数</summary><pre>${e(JSON.stringify(u.scenario_state,null,2))}</pre></details>`:''}
  </div>

  <div class="insSec">
   <h4>初始测评基线（保留原始缺失值）</h4>
   ${scoreEntries.length?`<div class="scoreTable">${scoreEntries.map(([k,v])=>`<div class="spread scoreRow"><span title="${e(scDesc[k]||'')}">${e(k)}</span><b>${v==null?'<span class="nullVal">缺失 (null)</span>':e(v)+(scDesc[k]?' · <small>'+e(String(scDesc[k]).slice(0,18))+'</small>':'')}</b></div>`).join('')}</div>`:'<p class="nullVal">该来源未包含预设初始测评条目。</p>'}
  </div>

  <div class="insSec">
   <h4>构建依据与来源追溯</h4>
   <p class="insProv"><b>数据集：</b>${e(u.source_name||u.source_id)}</p>
   <p class="insProv">${e(u.provenance_note||'—')}</p>
  </div>
 </aside>`
}

function browseView(s){
 const pools=s.samplePools||[]
 const list=filteredBrowsePeople(s)
 const f=s.sampleFilter||{source:'all',gender:'all',age:'all',q:''}
 const selSet=new Set(s.selectedCohortIds||[])
 const picked=list.find(u=>u.user_id===s.inspectedAgentId)||list[0]||null
 const pickedIdx=picked?list.indexOf(picked):0
 const activePoolMeta=pools.find(p=>p.id===f.source)

 return `<div class="popBody browseWrap">
  <div class="spread browseTop">
   <div class="row gap">${btn('sampleView:overview','返回样本库概览','back','quiet')}<h2>${e(activePoolMeta?activePoolMeta.name:'全部数字人口画像')}</h2><small class="muted">${list.length} / ${officialRealPeople(s).length} 人</small></div>
   <div class="row gap">
    <span class="muted">已手动勾选 <b>${selSet.size}</b> 人</span>
    ${btn('sampleView:builder','前往构建研究人群','plus','btn primary')}
   </div>
  </div>

  ${activePoolMeta?`<div class="poolContextBar spread">
   <div><b>${e(activePoolMeta.method_label)}（${e(activePoolMeta.method_en)}）</b><p>${e(activePoolMeta.modeling_logic)}</p></div>
   <div class="row gap"><small>数据版本：<code>${e(activePoolMeta.data_version)}</code></small>${btn('historical:'+activePoolMeta.linked_case,'进入关联实验回放','play','link')}</div>
  </div>`:''}

  <div class="browseControls">
   <div class="row wrap gap">
    <div class="sourceSwitch">
     <button type="button" class="${(f.source||'all')==='all'?'on':''}" data-do="sampleSrc:all">全部 (${officialRealPeople(s).length})</button>
     ${pools.map(p=>`<button type="button" class="${f.source===p.id?'on':''}" data-do="sampleSrc:${e(p.id)}">${e(p.id==='cfps_youth'?'CFPS 青年':'公共事件参与者')} (${p.people.length})</button>`).join('')}
    </div>
    <select id="sfGender" aria-label="性别筛选">${[['all','全部性别'],['女','女'],['男','男']].map(([k,l])=>`<option value="${k}" ${f.gender===k?'selected':''}>${l}</option>`).join('')}</select>
    <select id="sfAge" aria-label="年龄筛选">${[['all','全部年龄'],['18-24','18–24 岁'],['25-29','25–29 岁'],['30-34','30–34 岁'],['35+','35+ 岁'],['unknown','年龄未知']].map(([k,l])=>`<option value="${k}" ${f.age===k?'selected':''}>${l}</option>`).join('')}</select>
    <input id="sfQ" class="grow" value="${e(f.q||'')}" placeholder="检索编号、角色、学历、职业或背景关键词…">
   </div>
   <div class="distBox">${distributionSvg(list)}</div>
  </div>

  <div class="browseSplit">
   <div class="agentList scroll">
    ${list.map((u,idx)=>{
      const isAct=picked?.user_id===u.user_id,inC=selSet.has(u.user_id),col=agentColor(u,idx)
      return `<div class="agentRow ${isAct?'active':''}" data-do="inspectAgent:${code(u.user_id)}">
       ${capsuleSvg(col,30)}
       <div class="grow cut">
        <div class="row"><b class="cut">${e(u.name)}</b><small class="mono">${e(u.user_id)}</small><span class="srcDot ${u.method_type}">${e(u.method_label)}</span></div>
        <small class="cut">${[u.gender||'性别未知',u.age!=null?u.age+'岁':'年龄未知',u.education,u.role].filter(Boolean).join(' · ')}</small>
       </div>
       <button type="button" class="pickMini ${inC?'on':''}" data-do="toggleCohort:${code(u.user_id)}" title="${inC?'移出自定义人群':'加入自定义人群'}">${inC?'已选':'+ 选入'}</button>
      </div>`
    }).join('')||empty('当前筛选条件下没有匹配的真实画像')}
   </div>
   ${agentInspector(s,picked,pickedIdx)}
  </div>
 </div>`
}

const BUILDER_STEPS=['① 定义目标人群','② 选择数据基础','③ 配置研究样本','④ 审阅与确认','⑤ 保存与使用']

function builderView(s){
 const res=computeBuilderResult(s)
 const b=res.b,st=b.step||0
 const pools=s.samplePools||[]
 const selCount=(s.selectedCohortIds||[]).length

 let body=''
 if(st===0){
  body=`<h3>第一步 · 定义目标人群</h3>
  <p class="muted">设定目标受试者的人口学范围与研究约束；留空表示不限制。未知属性不会被自动编造补齐。</p>
  <div class="fields">
   <label>最小年龄（选填）<input id="cbMinAge" type="number" min="15" max="90" value="${e(b.minAge??'')}" placeholder="如 18"></label>
   <label>最大年龄（选填）<input id="cbMaxAge" type="number" min="15" max="90" value="${e(b.maxAge??'')}" placeholder="如 35"></label>
   <label>性别约束<select id="cbGender">${[['all','不限性别'],['女','仅女性'],['男','仅男性']].map(([k,l])=>`<option value="${k}" ${b.gender===k?'selected':''}>${l}</option>`).join('')}</select></label>
  </div>
  <label>学历、职业或社会经济特征关键词（选填）<input id="cbEduQ" value="${e(b.eduQ||'')}" placeholder="如：本科、求职、城镇、意见领袖…"></label>
  <label>研究特定属性与约束备注（记录于人群元数据）<textarea id="cbNote" rows="2" placeholder="如：聚焦 18–29 岁关注公共议题或求职中的青年群体">${e(b.constraintNote||'')}</textarea></label>`
 }else if(st===1){
  body=`<h3>第二步 · 选择人口数据基础</h3>
  <p class="muted">选择要纳入抽样的 SOCIUS 现有真实人口数据集，或导入研究者自有结构化数据。</p>
  <div class="srcChecklist">
   ${pools.map(p=>{
     const checked=(b.sources||[]).includes(p.id)
     return `<label class="srcOpt ${checked?'on':''}"><input type="checkbox" data-cb-src="${e(p.id)}" ${checked?'checked':''}><div><b>${e(p.name)}（${p.people.length} 人）</b><small>${e(p.method_label)} · 版本 ${e(p.data_version)}</small></div></label>`
   }).join('')}
  </div>
  <div class="importPanel">
   <div class="spread"><b>导入研究者自有结构化/行为数据（CSV / JSON）</b><label class="btn">${icon('upload')} 选择文件<input hidden type="file" id="cbImportFile" accept=".csv,.json"></label></div>
   <small>当前已导入：${(s.customImportedPeople||[]).length} 条记录。每行建议包含 name/user_id、age、gender、role、profile（缺失字段保留为 null）。</small>
  </div>
  <div class="matraixNote">
   <b>基于开源建模方法构建新画像（MatrAIx 适配评估中）</b>
   <p>SOCIUS 正在对 <code>MatrAIx-Persona-8B</code> 的属性约束规范与一致性检验组件进行离线源码调研与格式适配。当前界面不提供未经验证的假生成器，待离线验证通过后以适配层形式接入。</p>
  </div>`
 }else if(st===2){
  body=`<h3>第三步 · 配置研究样本</h3>
  <div class="sampleInputs">
   <label>目标样本量（人）<input id="cbTargetN" type="number" min="4" max="150" value="${e(b.targetN)}"></label>
   <label>抽样方式<select id="cbMethod">${[['stratified','分层抽样（按数据来源 × 性别比例）'],['random','确定性随机抽样'],['manual',`使用画像浏览器手动精选（当前已选 ${selCount} 人）`]].map(([k,l])=>`<option value="${k}" ${b.method===k?'selected':''}>${l}</option>`).join('')}</select></label>
   <div class="guidedField"><div class="guidedTitle"><label for="cbSeed">随机种子</label>${helpButton('seed')}</div>
    <input id="cbSeed" type="number" min="1" max="99999" value="${e(b.seed)}" ${b.method==='manual'?'disabled':''}></div>
  </div>
  ${helpNote('seed')}
  <div class="sampleInputs sampleAttrs">
   <label>自定义研究属性名（选填）<input id="cbAttrKey" value="${e(b.customAttrKey||'')}" placeholder="如 study_cohort"></label>
   <label>自定义研究属性值（选填）<input id="cbAttrVal" value="${e(b.customAttrVal||'')}" placeholder="如 baseline_2026"></label>
  </div>
  <p class="sampleCount">基础池 ${res.baseCount} 人，符合条件 <b>${res.eligibleCount}</b> 人，当前可抽取 <b>${res.sampled.length}</b> 人。</p>`
 }else if(st===3){
  const n=Math.max(1,res.sampled.length)
  const pct=x=>Math.round(x*100/n)+'%'
  body=`<h3>第四步 · 审阅与确认</h3>
  ${res.unmet.length?`<div class="unmetBox">${res.unmet.map(m=>`<p>⚠ ${e(m)}</p>`).join('')}</div>`:''}
  <div class="reviewGrid">
   <div><b>实际抽样规模</b><span>${res.sampled.length} / 目标 ${res.targetN} 人</span></div>
   <div><b>来源构成</b><span>${e(Object.entries(res.sourceBreakdown).map(([k,v])=>`${k}: ${v}人`).join(' · ')||'无')}</span></div>
   <div><b>字段完整度</b><span>年龄 ${pct(res.completeness.age)} · 性别 ${pct(res.completeness.gender)} · 学历 ${pct(res.completeness.education)} · 背景 ${pct(res.completeness.profile)} · 初测 ${pct(res.completeness.scores)}</span></div>
  </div>
  <div class="distBox">${distributionSvg(res.sampled)}</div>
  <h4>抽样个体预览（点击可在画像检查器中核对）</h4>
  <div class="sampledMini">${res.sampled.slice(0,30).map((u,i)=>`<button type="button" class="miniChip" data-do="inspectFromBuilder:${code(u.user_id)}">${capsuleSvg(agentColor(u,i),20)}<span>${e(u.user_id)} · ${e(u.name)}</span></button>`).join('')||empty('暂无抽样个体')}</div>`
 }else{
  body=`<h3>第五步 · 保存与使用</h3>
  <p class="muted">将当前确认的 ${res.sampled.length} 名真实智能体保存为可复用研究人群（完整记录样本 ID、数据版本、抽样规则与种子），并直接带入「实验设计」。</p>
  <label>研究人群名称<input id="cbName" value="${e(b.cohortName||'自定义研究人群')}" maxlength="60"></label>
  <div class="row gap wrap" style="margin-top:18px">
   ${btn('saveCohortOnly','保存为可复用研究人群','check','btn',res.sampled.length<1?'disabled':'')}
   ${btn('saveAndApplyCohort','保存并带入实验设计','design','btn primary',res.sampled.length<8?'disabled':'')}
  </div>
  ${res.sampled.length<8?'<small class="muted" style="display:block;margin-top:8px">注：带入当前实验设计模块至少需要 8 名样本（若需保存更小样本仅用于人群管理，可点击左侧「保存为可复用研究人群」）。</small>':''}`
 }

 return `<div class="popBody builderWrap">
  <div class="spread browseTop">
   <div class="row gap">${btn('sampleView:overview','返回样本库','back','quiet')}<h2>构建研究人群</h2></div>
   <small class="muted">基础池 ${res.baseCount} 人 · 符合筛选 ${res.eligibleCount} 人 · 当前抽样 <b>${res.sampled.length}</b> 人</small>
  </div>
  <div class="stepBar">${BUILDER_STEPS.map((lbl,i)=>`<button type="button" class="${i===st?'on':i<st?'done':''}" data-do="builderStep:${i}">${lbl}</button>`).join('')}</div>
  <div class="builderGrid">
   <section class="builderMain">${body}
    <div class="spread" style="margin-top:26px;padding-top:18px;border-top:1px solid var(--line)">
     ${st>0?btn('builderStep:'+(st-1),'上一步','back','btn'):'<span></span>'}
     ${st<4?btn('builderStep:'+(st+1),'下一步','arrow','btn primary'):''}
    </div>
   </section>
   <aside class="builderLive">
    <p class="wbKicker">LIVE COHORT FEEDBACK</p>
    <h4>实时样本构成</h4>
    <div class="spread line"><span>基础数据池</span><b>${res.baseCount} 人</b></div>
    <div class="spread line"><span>符合条件</span><b>${res.eligibleCount} 人</b></div>
    <div class="spread line"><span>实际抽得</span><b>${res.sampled.length} 人</b></div>
    <div class="spread line"><span>抽样方式</span><b>${b.method==='stratified'?'分层抽样':b.method==='manual'?'手动精选':'随机抽样'}</b></div>
    <div class="spread line"><span>随机种子</span><b>${e(b.seed)}</b></div>
    ${Object.entries(res.sourceBreakdown).map(([k,v])=>`<div class="spread line"><small>${e(k)}</small><b>${v}</b></div>`).join('')}
    ${res.unmet.length?'<p class="unmetInline">存在未满足条件，请在第 4 步审阅。</p>':''}
   </aside>
  </div>
 </div>`
}

export function samplesPage(s){
 const sub=s.sampleSubView||'overview'
 return `${header(s)}<main class="scroll grow" id="samplesPage">${sub==='browse'?browseView(s):sub==='builder'?builderView(s):overviewView(s)}</main>`
}
