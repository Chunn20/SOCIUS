import {at,done,values,exposures,endpoint,labels} from './frames.mjs'
import {e,btn,ib,icon,source,logo,avatar,dot} from './ui.mjs'
export const groups=['无通报组','早通报组','晚通报组']
export const palette=['#4B6B94','#2E8B78','#C26D32','#7E57B5']
export const light=['#8FB8E8','#6ED6BE','#F2AE72','#C4A3EE']
export const origins={demo:'结构预演草稿',historical:'历史真实实验',remote:'后端记录',imported:'目录导入记录'}
export const nav=[['home','研究工作台','grid'],['samples','数字人口样本库','data'],['design','实验设计','design'],['studio','模拟控制室','studio'],['analysis','实验分析','chart'],['research','研究与验证','book']]
export function group(r){return r.label||groups[['none','early','late'].indexOf(r.groupId)]||r.id}
export const T=t=>'T'+t
export const frame=(s,i=s.group,t=s.t)=>at(s.runs[i],t)
export const max=s=>Math.max(0,...s.runs.map(r=>r.frames.length-1))
export function officialIds(f){
 const ids=new Set()
 if(!f)return ids
 for(const p of Object.values(f.state?.posts||{}))if(p?.announcement_id&&p.author_id)ids.add(p.author_id)
 for(const x of (f.inputs||[])){const m=x?.message;if(m?.source==='announcement'&&m.sender_id)ids.add(m.sender_id)}
 return ids
}
export function isOfficialId(f,id){
 return id==='official'||id==='external_jiangxi_official_source'||officialIds(f).has(id)
}
const positions=new WeakMap()
export function person(f,id){
 const users=f?.state.users||{}
 if(!positions.has(users))positions.set(users,new Map(Object.keys(users).sort().map((id,i)=>[id,i])))
 const idx=positions.get(users).get(id)??-1
 if(idx<0){const off=isOfficialId(f,id);return {idx:-1,name:off?'官方通报发布方':'外部来源',role:'外部',user_id:id,official:off}}
 const u=users[id]
 return {...u,idx,name:u.name||'成员 '+(idx+1),leader:Boolean(u.leader||u.role==='意见领袖')}
}
export function primaryScale(s){
 if(s?.historicalMeta?.case_id==='employment'){
  return {hint:'ANX01',short:'求职焦虑 (ANX01)',low:'1分 低焦虑',high:'5分 高焦虑',title:'ANX01：想到自己目前的求职进展，我会感到紧张或焦虑（1–5分，面向 12 名目标求职青年施测）'}
 }
 if(s?.runs?.[0]?.mode==='demo'&&s?.cfg?.customPreview){
  return {hint:'结构预演',short:'结构预演（不生成量表得分）',low:'—',high:'—',title:'本地结构预演仅用于核对分组、拓扑与时序，不生成模拟量表得分'}
 }
 return {hint:'EVID',short:'来源引用 (EVID)',low:'1分 无来源',high:'5分 明确出处',title:'EVID（来源引用程度）：已执行发言中引用可追溯信息来源的程度（1分=无来源，5分=明确引用可追溯来源并说明边界）'}
}
export function latestScores(run,t,itemHint='EVID'){
 const map=new Map()
 if(!run)return {map,step:null,item:null}
 let lastStep=null,matchedItem=null
 for(const f of run.frames){
   if(f.step>t)break
   const rows=f.assessments||[]
   if(!rows.length)continue
   let picked=rows.filter(a=>String(a.item_name||'').includes(itemHint))
   if(!picked.length){if(run.mode==='historical')continue; picked=rows}
   map.clear()
   const firstItem=picked[0]?.item_name
   if(!firstItem)continue
   matchedItem=firstItem
   lastStep=f.step
   for(const a of picked){
     if(a.item_name!==firstItem)continue
     if(Number.isInteger(a.score)&&a.score>=1&&a.score<=5)map.set(a.user_id,a.score)
   }
 }
 return {map,step:lastStep,item:matchedItem}
}
export function scoreSummary(run,t,itemHint='EVID'){
 const {map,step,item}=latestScores(run,t,itemHint)
 const vals=[...map.values()]
 return {mean:vals.length?vals.reduce((a,b)=>a+b,0)/vals.length:null,n:vals.length,step,item,map}
}
export function scoreColor(v){
 if(v==null)return '#64748b'
 return ['#e07a7a','#e5a96b','#d8d47b','#6dd4b1','#2be4b8'][Math.max(0,Math.min(4,Math.round(v)-1))]
}
export function repostPathCount(f){
 if(!f)return 0
 let n=0
 for(const inp of (f.inputs||[])){
   const m=inp.message||{}
   if(inp.browsed===true&&m.post_id==='jiangxi_official_20260907'&&m.source!=='announcement'&&m.type!=='recommended_content'&&(m.type==='interaction'||m.kind==='repost'||m.event_id))n++
 }
 return n
}
export const face=(f,id,size=30)=>{let u=person(f,id);return u.idx<0?icon('bank'):avatar(u.idx,size)}
export function who(f,id,size=30){
 const u=person(f,id)
 return u.idx<0?e(u.name):`<button class="row who" data-do="user:${code(id)}">${face(f,id,size)}<b>${e(u.name)}</b></button>`
}
export const relation=(f,id)=>f.state.edges.filter(x=>x.includes(id)).map(([a,b])=>a===id?b:a)
export const active=f=>new Set(done(f).map(x=>x.user_id))
export const match=(u,s,A)=> (s.filter==='all'||(s.filter==='active'?A.has(u.user_id):s.filter==='target'?u.is_target:s.filter==='leader'?u.leader:!A.has(u.user_id)))&&(u.name+' '+u.user_id+' '+u.role).toLowerCase().includes(s.q.toLowerCase())
export const rootId=(f,a)=>a.action==='reply'?f.state.comments[a.target_id]?.post_id:a.action==='post'?a.created_id:a.post_id||a.target_id
export const markers=s=>[...new Set(s.runs.flatMap(r=>r.release?[r.release]:[]))]
export const schedule=c=>[...new Set([0,c.early-1,c.early,c.late-1,c.late,c.steps-1,c.steps])].sort((a,b)=>a-b)
export const metrics={
 claim:['停保说法提及','已执行发帖、评论和回复中，含停保、全家被取消或取消与低保相隔至多六个字的发言。含疑问、否定和引用，不代表认同。'],
 ref:['通报回应','评论、回复及转发中，原帖为通报的已执行行为。'],
 check:['核查相关发言','已执行发帖、评论和回复中，含预警、核查、核实、求证、出处或来源之一。按条计，不判断立场。'],
 share:['转发','所有已执行的转发，按次计。'],talk:['评论与回复','所有已执行的评论和回复。'],
 see:['通报已读','已送达并有浏览记录的通报曝光次数。'],shown:['信息曝光','已标记曝光的推荐和通报，按条计。'],
 sent:['通报送达','含送达标记的通报记录，按次计。'],browse:['实际浏览','有浏览标记的曝光次数。'],
 like:['点赞','已执行点赞的次数。'],edges:['关注关系','当前快照中的有向关注边数。']
}
const cache=new WeakMap()
export function data(f,key,id){
 if(!f)return []
 if(!cache.has(f)){
   const a=done(f),ex=exposures(f),sent=f.exposures.filter(x=>x.delivered&&(x.source==='announcement'||x.strategy==='broadcast'))
   cache.set(f,{ref:a.filter(x=>['reply','comment','repost'].includes(x.action)&&f.state.posts[rootId(f,x)]?.announcement_id),
   claim:a.filter(x=>['post','comment','reply'].includes(x.action)&&/停保|全家被取消|低保.{0,6}取消|取消.{0,6}低保/.test(x.text)),
   check:a.filter(x=>['post','comment','reply'].includes(x.action)&&/预警|核查|核实|求证|出处|来源/.test(x.text)),
   share:a.filter(x=>x.action==='repost'),talk:a.filter(x=>['comment','reply'].includes(x.action)),see:sent.filter(x=>x.browsed),shown:ex,sent,browse:ex.filter(x=>x.browsed),like:a.filter(x=>x.action==='like'),
   edges:f.state.edges.map(([user_id,to])=>({user_id,to,step:f.step}))})
 }
 const rows=cache.get(f)[key]
 return id?rows.filter(x=>x.user_id===id):rows
}
export function series(r,t,key,id){
 let sum=0
 return r.frames.filter(f=>f.step<=t).map(f=>{
   const n=data(f,key,id).length
   sum=key==='edges'?n:sum+n
   return {t:f.step,n,sum}
 })
}
export function desc(x,f){
 if(x.to)return '关注 '+person(f,x.to).name
 if(x.action)return (x.status==='executed'?'':'未执行 · ')+(labels[x.action]||x.action)+'　'+(x.text||f.state.posts[x.target_id]?.text||person(f,x.target_id).name)
 if(x.memory)return (x.kind==='short'?'短期':'长期')+'记忆 · '+x.memory
 if(x.item_name)return x.item_name+' · '+(x.score??'缺失')
 return (x.delivered?'收到通报 · ':'')+(x.browsed?'已浏览':'未浏览')+'　'+(x.message?.text||f.state.posts[x.post_id]?.text||x.post_id||'输入')
}
export const code=encodeURIComponent
export const evidence=(i,x)=>'raw:'+i+':'+x.step+':'+code(x.record_id)
export function header(s){
 const hasRuns=Boolean(s.runs?.length)
 const dark=s.page==='studio'&&hasRuns
 const navHtml=`<nav>${nav.map(([k,l,i])=>btn('go:'+k,l,i,s.page===k?'quiet selected':'quiet')).join('')}</nav>`
 return `<header class="mainbar">${logo}${navHtml}<div class="grow"></div>${dark?`${source(s.runs[0].mode)}<span class="runStatus">${dot(s.play?'#78e5c1':'#95959F')} ${s.play?'回放中':'回放暂停'}　<b>T${s.t}</b> / ${max(s)}</span>${btn('sources','切换实验','layers','quiet')}${ib('full','全屏 / 退出','expand')}`:
 `${btn('openRuntime','模型与环境','design','quiet')}${btn('sources','运行记录','layers','quiet')}${ib('help','数据与操作说明','help')}`}${btn("coach","协同助手","ai","quiet coachTrigger",`aria-expanded="${s.coachOpen??(s.page==='design'&&s.activeProject.collabMode!=='manual')}"`)}</header>`
}

export function experimentGate(s,targetPage='studio'){
 const isAnalysis=targetPage==='analysis'
 const actPrefix=isAnalysis?'historicalAnalysis:':'historical:'
 const title=isAnalysis?'选择要分析的实验':'选择要观察的模拟实验'
 const sub=isAnalysis?'请选择一项已完成的历史真实模型实验归档或您创建的运行记录，进入统计对照与证据追溯。':'当前尚未选定活动实验。请选择一项历史真实模型实验归档或本地实验记录进入模拟控制室（系统不会默认载入旧版规则演示数据）。'
 if(s.loadingExp){
  return `<div class="scroll grow gateWrap"><div class="gateBox"><div class="loading">正在从本地只读归档加载实验数据…</div></div></div>`
 }
 const cases=s.historicalCases?.length?s.historicalCases:[
  {case_id:'jiangxi',title:'江西公共事件 · 官方通报时机实验',question:'官方通报在早（T4）、晚（T8）与无通报条件下如何改变讨论演化、来源引用（EVID）与转发传播？',provenance:{model:'deepseek-v4.1-flash',n_users:50,n_steps:12}},
  {case_id:'employment',title:'青年求职困境与社会支持 · 2×2 因子模拟实验',question:'在线社区的信息支持（INFO）与情感支持（EMO）如何影响不同求职困境青年的焦虑与自我效能？',provenance:{model:'deepseek/deepseek-v4.1-flash',n_users:50,n_steps:12}}
 ]
 const userProjects=s.projects||[]
 return `<div class="scroll grow gateWrap"><div class="gateBox">
  <p class="eyebrow">${isAnalysis?'EXPERIMENT ANALYTICS':'SIMULATION STUDIO'}</p>
  <h1>${title}</h1>
  <p class="gateSub">${sub}</p>
  ${s.expError?`<div class="gateError"><b>实验数据加载失败：</b>${e(s.expError)}　${s.pendingCaseId?btn(actPrefix+s.pendingCaseId,'重试加载','reset','btn'):''}</div>`:''}
  <div class="gateSection">
   <div class="spread gateSecHead"><h2>已完成的历史真实模型实验</h2><small>只读脱敏归档 · 真实 LLM 多智能体运行记录</small></div>
   <div class="gateGrid">
    ${cases.map(c=>{
     const p=c.provenance||{},isJx=c.case_id==='jiangxi'
     return `<article class="gateCard">
      <div class="spread"><span class="gateTag ${isJx?'':'violet'}">${isJx?'3 组时机干预配对':'2×2 因子对照（4 组）'}</span><small>${e(p.n_users||50)} 人 · T0–T${e(p.n_steps||12)}</small></div>
      <h3>${e(c.title)}</h3>
      <p>${e(c.question||'')}</p>
      <div class="spread gateFoot"><small class="mono">${e(p.model||'LLM Archive')}</small>${btn(actPrefix+c.case_id,isAnalysis?'进入实验分析':'进入模拟控制室',isAnalysis?'chart':'play','btn primary')}</div>
     </article>`
    }).join('')}
   </div>
  </div>
  <div class="gateSection">
   <div class="spread gateSecHead"><h2>我的研究项目（结构预演）</h2>${btn('newProject','新建社会模拟实验','plus','link')}</div>
   ${userProjects.length?`<div class="gateList">${userProjects.map(p=>`<div class="spread gateRow"><div><b>${e(p.title)}</b><small>　${p.n_users} 人 · T0–T${p.n_steps} · 本地结构预演</small></div><div class="row">${btn('editProject:'+code(p.id),'编辑方案','edit','quiet')}${btn((isAnalysis?'previewProjectAnalysis:':'previewProject:')+code(p.id),isAnalysis?'结构预演分析':'进入结构预演','arrow','btn')}</div></div>`).join('')}</div>`:`<div class="gateEmpty"><span>尚无自定义研究项目。</span>${btn('go:home','返回研究工作台','grid','quiet')}</div>`}
  </div>
 </div></div>`
}
