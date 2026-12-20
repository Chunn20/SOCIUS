import {template,parseScale,availableScales,selectCustom,selectedScale,assessmentBank} from './custom-scales.mjs'
import {toggleHelp} from './field-help.mjs'
import {saveBlob,zip} from './zip.mjs'
import {e,btn,ib,icon,source,empty,avatar,download} from './ui.mjs'
import {frame,person,group,evidence,code,desc,data,metrics,rootId,max,nav} from './core.mjs'
import {context,preset,link} from './case.mjs'
import {fixtures,validate,checked,done,at,values,labels} from './frames.mjs'
import {brand,mountBrand,unmountBrand} from './brand.mjs'
import {studio,members} from './studio.mjs'
import {bindCanvas,zoom} from './network.mjs'
import {mountCoach,saveInput,coachAction} from './coach.mjs'
import {work} from './work.mjs'
import {
 DEFAULT_RUNTIME,ALL_PLATFORM_ACTIONS,createBlankProject,normalizeProject,syncProjectFromPlatformEnv,
 cloneCaseAsProject,migrateLegacyEntry,toStudioPreviewConfig,
 scaleBundle,compileCliEngineConfig,compilePythonConfig,buildResearchProtocolMd,renderRuntimeModal
} from './projects.mjs'
import {
 FLOW_STAGE_LIBRARY,getScenarioMeta,defaultFlowForScenario,generateFactorialConditions
} from './scenarios.mjs'
import {samplesPage,computeBuilderResult} from './samples.mjs'
import {analysis,exportRun} from './analytics.mjs'
import {researchPage} from './research-page.mjs'
import {getCandidateAgentsForProject,buildHistoricalVisionData,renderAgentVisionInspector} from './agent-vision.mjs'
import {HUMAN_BENCHMARK_TEMPLATE,parseBenchmarkFile} from './validity.mjs'
import {createDataAPI,parseRunFiles} from '../socialsim/data.mjs'
import {intake} from './intake.mjs'
import {parseDataset} from './import.mjs'
const $=sel=>document.querySelector(sel),app=$('#app'),modal=$('dialog')
const api=createDataAPI({mode:'remote',baseUrl:'/api/v1'})
import {environment,sample,contextPanel} from './lenses.mjs'
import {endpoint} from './frames.mjs'
import {ledger} from './observations.mjs'
const storage='socius.platform.v2',legacyStorage='qingjing.socialsim.round3.v1'
let timer,note,watch,epoch=0,histToken=0,catalog=[]
const historicalCache=new Map()
const defaultDraft=()=>({...structuredClone(preset),title:'自定义社会模拟实验 1'})
const base={paths:'event',pathId:'',eventId:'',inbox:'all',parallel:'macro',id:'',name:'',runs:[],group:0,t:0,uid:'',page:'brand',tab:'profile',scope:'all',view:'feed',layer:'all',filter:'all',q:'',pins:{},camera:[0,0,1],rate:1,metric:'check',section:0,hidden:[],from:0,mode:'overview',colorMode:'score',scaleItem:'',loadingExp:false,expError:'',pendingCaseId:'',historicalCases:[],historicalMeta:null,samplePools:[],scalesCatalog:[],runtimeStatus:null,runtimeConfig:structuredClone(DEFAULT_RUNTIME),projects:[],activeProjectId:'',activeProject:createBlankProject(1),assistantDraft:'',sampleSubView:'overview',sampleFilter:{source:'all',gender:'all',age:'all',q:''},inspectedAgentId:'',selectedCohortIds:[],customImportedPeople:[],savedCohorts:[],platformSubTab:'feed',feedPerspective:'participant',selectedStimulusId:'',platformPreviewStep:null,visionAgentId:'',visionRepMode:'structured_json',visionBackendCache:null,externalBenchmark:null,draft:defaultDraft(),cfg:defaultDraft(),cohortBuilder:{step:0,minAge:'',maxAge:'',gender:'all',eduQ:'',constraintNote:'',sources:['cfps_youth','jiangxi_anon'],useImported:false,targetN:30,method:'stratified',seed:42,customAttrKey:'',customAttrVal:'',cohortName:'自定义研究人群'}}
const s=structuredClone(base)
try{const saved=sessionStorage.getItem('socius.coach.open');if(saved!==null)s.coachOpen=saved==='true'}catch{}
let db={current:'',entries:[],projects:[],activeProjectId:'',runtimeConfig:structuredClone(DEFAULT_RUNTIME),positions:{},savedCohorts:[]}
try{
 const raw=localStorage.getItem(storage)||localStorage.getItem(legacyStorage)
 const saved=raw?JSON.parse(raw):null
 if(saved&&typeof saved==='object'){
  const cleanEntries=(saved.entries||[]).filter(x=>x&&x.id&&x.id!=='case'&&x.c)
  const cleanCurrent=saved.current==='case'?'':(saved.current||'')
  const migratedProjects=Array.isArray(saved.projects)
   ? saved.projects.map(p=>normalizeProject(p))
   : cleanEntries.map((ent,idx)=>migrateLegacyEntry(ent,idx+1))
  db={
   current:cleanCurrent,
   entries:cleanEntries,
   projects:migratedProjects,
   activeProjectId:saved.activeProjectId||(migratedProjects[0]?.id||''),
   runtimeConfig:{...structuredClone(DEFAULT_RUNTIME),...(saved.runtimeConfig||{})},
   positions:saved.positions||{},
   savedCohorts:saved.savedCohorts||[],
   savedScales:Array.isArray(saved.savedScales)?saved.savedScales:[]
  }
 }
}catch{}
s.entries=db.entries
s.projects=db.projects||[]
s.activeProjectId=db.activeProjectId||''
s.activeProject=s.projects.find(p=>p.id===s.activeProjectId)||createBlankProject((s.projects.length||0)+1)
s.runtimeConfig=structuredClone(db.runtimeConfig||DEFAULT_RUNTIME)
s.savedCohorts=db.savedCohorts||[]
s.savedScales=db.savedScales||[]
function syncActiveProject(){
 if(!s.activeProject)return
 s.activeProject.updatedAt=new Date().toISOString()
 s.activeProjectId=s.activeProject.id
 const idx=(s.projects||[]).findIndex(p=>p.id===s.activeProject.id)
 if(idx>=0)s.projects[idx]=s.activeProject
 else s.projects=[s.activeProject,...(s.projects||[])]
}
function toast(t){clearTimeout(note);$('#notice').textContent=t;$('#notice').hidden=false;note=setTimeout(()=>$('#notice').hidden=true,3400)}
function clearToast(){clearTimeout(note);const n=$('#notice');if(n)n.hidden=true}
function save(){
 if(s.id&&(s.id.startsWith('historical:')||s.id.startsWith('project:')||!s.temp)){
   db.current=s.id
   db.positions[s.id]=Object.fromEntries(['t','uid','group','tab','view','scope','rate','metric','mode','layer','pins','from','hidden','camera','colorMode','scaleItem','paths','pathId','eventId','inbox','parallel'].map(k=>[k,s[k]]))
 }
 db.entries=(s.entries||[]).filter(x=>x&&x.id!=='case')
 db.projects=s.projects||[]
 db.activeProjectId=s.activeProjectId||''
 db.runtimeConfig=s.runtimeConfig||DEFAULT_RUNTIME
 db.savedCohorts=s.savedCohorts||[]
 db.savedScales=s.savedScales||[]
 try{localStorage.setItem(storage,JSON.stringify(db));return true}catch{toast('浏览器存储不足，未保存本次更改')}
}
function stop(){s.play=false;clearTimeout(timer)}
function load(entry,runs=null,historicalMeta=null){
 stop();clearTimeout(watch);epoch++
 const isHist=Boolean(historicalMeta)
 const temp=Boolean(runs)&&!isHist
 const actualRuns=runs||fixtures(entry.c,entry.id)
 const userKeys=Object.keys(actualRuns[0]?.frames[0]?.state?.users||{})
 const defaultGroup=historicalMeta?.case_id==='jiangxi'?1:0
 const defaultT=historicalMeta?.case_id==='jiangxi'?4:historicalMeta?.case_id==='employment'?3:(runs?Math.max(0,actualRuns[0].frames.length-1):entry.c?.early||4)
 const defaultMetric=(historicalMeta?.case_id==='employment'||entry.c?.customPreview)?'talk':'check'
 const savedPos=(isHist||!temp)?db.positions[entry.id]:null
 const validGroup=savedPos&&Number.isInteger(savedPos.group)&&savedPos.group>=0&&savedPos.group<actualRuns.length?savedPos.group:defaultGroup
 const validUid=savedPos?.uid&&userKeys.includes(savedPos.uid)?savedPos.uid:(userKeys.find(id=>actualRuns[0].frames[0].state.users[id].is_target)||userKeys[0]||'u01')
 const cfg=entry.c
 const kept={
   page:s.page,coachOpen:s.coachOpen,leftDock:s.leftDock,historicalCases:s.historicalCases||[],samplePools:s.samplePools||[],
   scalesCatalog:s.scalesCatalog||[],runtimeStatus:s.runtimeStatus,runtimeConfig:s.runtimeConfig||DEFAULT_RUNTIME,
   projects:s.projects||[],activeProjectId:s.activeProjectId||'',activeProject:s.activeProject,assistantDraft:s.assistantDraft||'',
   savedCohorts:s.savedCohorts||db.savedCohorts||[],selectedCohortIds:s.selectedCohortIds||[],
   customImportedPeople:s.customImportedPeople||[],sampleSubView:s.sampleSubView||'overview',
   sampleFilter:s.sampleFilter||{source:'all',gender:'all',age:'all',q:''},
   inspectedAgentId:s.inspectedAgentId||'',cohortBuilder:s.cohortBuilder,
   platformSubTab:s.platformSubTab||'feed',feedPerspective:s.feedPerspective||'participant',selectedStimulusId:s.selectedStimulusId||'',
   platformPreviewStep:s.platformPreviewStep,visionAgentId:s.visionAgentId||'',
   visionRepMode:s.visionRepMode||'structured_json',visionBackendCache:s.visionBackendCache,
   externalBenchmark:s.externalBenchmark,
   draft:structuredClone(s.draft||cfg)
 }
 Object.assign(s,structuredClone(base),kept,{
   id:entry.id,name:cfg.title,temp,cfg,runs:actualRuns,historicalMeta,
   t:savedPos?.t??defaultT,group:validGroup,uid:validUid,
   paths:savedPos?.paths||'event',pathId:savedPos?.pathId||'',eventId:savedPos?.eventId||'',inbox:savedPos?.inbox||'all',parallel:savedPos?.parallel||'macro',tab:savedPos?.tab||'profile',view:savedPos?.view||'feed',scope:savedPos?.scope||'all',
   rate:savedPos?.rate||1,metric:savedPos?.metric||defaultMetric,mode:savedPos?.mode||'overview',
   layer:savedPos?.layer||'all',colorMode:savedPos?.colorMode||(isHist?'score':'group'),
   scaleItem:savedPos?.scaleItem||'',
   pins:{},from:0,hidden:[],camera:[0,0,1],
   loadingExp:false,expError:'',pendingCaseId:'',error:'',left:false,right:false,wide:false,local:false,follow:false,thread:''
 })
 s.entries=db.entries;s.positions=db.positions;s.t=Math.max(0,Math.min(s.t,max(s)));s.previewId=userKeys[0]||'u01'
 if(actualRuns?.[0]?.mode==='remote')poll(epoch)
}
async function fetchHistoricalCases(){
 try{
   const res=await fetch('/api/v1/historical/cases')
   if(!res.ok)return
   const data=await res.json()
   s.historicalCases=data.cases||[]
   if(['home','studio','analysis'].includes(s.page))render(true)
 }catch{}
}
async function fetchSamplePools(){
 try{
   const res=await fetch('/api/v1/samples')
   if(!res.ok)return
   const data=await res.json()
   s.samplePools=data.pools||[]
   if(['samples','home','design','studio'].includes(s.page))render(true)
 }catch{}
}
async function fetchScalesCatalog(){
 try{
   const res=await fetch('/api/v1/scales')
   if(!res.ok)return
   const data=await res.json()
   s.scalesCatalog=data.scales||[]
   if(s.page==='design')render(true)
 }catch{}
}
let visionReqToken=0
async function fetchVisionPreview(){
 const proj=normalizeProject(s.activeProject)
 const env=proj.platformEnv
 const agents=getCandidateAgentsForProject(s,proj)
 const uid=agents.some(a=>a.user_id===s.visionAgentId)?s.visionAgentId:(agents[0]?.user_id||'')
 const agent=agents.find(a=>a.user_id===uid)||agents[0]
 if(!agent)return
 const defaultStep=(proj.paradigm==='timing_3arm'?proj.early_step:proj.intervention_step)||4
 const step=Math.max(1,Math.min(proj.n_steps||12,Number(s.platformPreviewStep??defaultStep)))
 const cacheKey=`${proj.id}:${uid}:${step}:${JSON.stringify(env)}:${proj.recommendation_count}:${proj.popularity_weight}:${proj.recency_weight}:${proj.interest_weight}`
 if(s.visionBackendCache?.key===cacheKey)return
 const myTok=++visionReqToken
 try{
   const res=await fetch('/api/v1/preview/agent-input',{
     method:'POST',
     headers:{'Content-Type':'application/json'},
     body:JSON.stringify({project:proj,platformEnv:env,agent,step})
   })
   if(!res.ok)return
   const data=await res.json()
   if(myTok!==visionReqToken)return
   s.visionBackendCache={key:cacheKey,data}
   if(s.page==='design'&&s.section===2&&s.platformSubTab==='vision')render(true)
 }catch{}
}
function refreshLiveFeedInPlace(){
 const tmp=document.createElement('template')
 tmp.innerHTML=work(s)
 for(const sel of ['.sfViewport','.plAlignCard','.plAlignDetails .alignList','.plTopBanner','.stimPills']){
   const cur=app.querySelector(sel),nxt=tmp.content.querySelector(sel)
   if(cur&&nxt)cur.replaceWith(nxt)
 }
}
async function fetchRuntimeStatus(){
 try{
   const res=await fetch('/api/v1/runtime/status')
   if(!res.ok)return
   s.runtimeStatus=await res.json()
 }catch{}
}
async function openHistorical(caseId,targetPage='studio',opts={}){
 const myToken=++histToken
 const silent=Boolean(opts.silent)
 const cached=historicalCache.get(caseId)
 if(cached){
   const hadSavedPos=Boolean(db.positions['historical:'+caseId])
   load({id:'historical:'+caseId,c:{...preset,title:cached.summary.title||caseId}},cached.valid,cached.summary)
   if(targetPage==='analysis'&&!hadSavedPos)s.t=max(s)
   save()
   if(!silent){
     if(modal.open)modal.close()
     if(targetPage)go(targetPage)
   }else render(false)
   return
 }
 s.loadingExp=true;s.expError='';s.pendingCaseId=caseId
 if(!silent)open('载入历史真实实验','<div class="loading">正在从本地只读归档加载脱敏回放数据…</div>')
 else if(['studio','analysis'].includes(s.page))render(false)
 try{
   const sRes=await fetch('/api/v1/historical/'+encodeURIComponent(caseId)+'/summary')
   if(!sRes.ok)throw Error('无法读取历史归档摘要（HTTP '+sRes.status+'）')
   const summary=await sRes.json()
   const groups=summary.groups||[]
   if(!groups.length)throw Error('该历史归档不包含实验组数据')
   const rawRuns=await Promise.all(groups.map(async g=>{
     const rRes=await fetch('/api/v1/historical/'+encodeURIComponent(caseId)+'/run/'+encodeURIComponent(g.groupId))
     if(!rRes.ok)throw Error('无法读取实验组 '+g.groupId+'（HTTP '+rRes.status+'）')
     return rRes.json()
   }))
   if(myToken!==histToken)return
   if(!silent&&!modal.open){s.loadingExp=false;return}
   const valid=rawRuns.map(r=>checked(r,'historical'))
   historicalCache.set(caseId,{summary,valid})
   const hadSavedPos=Boolean(db.positions['historical:'+caseId])
   load({id:'historical:'+caseId,c:{...preset,title:summary.title||caseId}},valid,summary)
   if(targetPage==='analysis'&&!hadSavedPos)s.t=max(s)
   save()
   if(!silent){
     modal.close()
     if(targetPage)go(targetPage)
     toast('已载入历史真实实验归档 · '+(summary.provenance?.model||''))
   }else{
     render(false)
   }
 }catch(err){
   if(myToken!==histToken)return
   s.loadingExp=false;s.expError=err.message||'加载失败';s.runs=[];s.id=''
   if(!silent&&modal.open)modal.close()
   if(targetPage&&!silent)go(targetPage);else render(false)
   fail(err)
 }
}
function restoreInitialExperiment(){
 if(db.current?.startsWith('historical:')){
   const cid=db.current.slice(11)
   if(cid)openHistorical(cid,null,{silent:true})
 }else if(db.current?.startsWith('project:')){
   const pid=db.current.slice(8)
   const proj=(s.projects||[]).find(p=>p.id===pid)
   if(proj){
     try{
       const c=validate(toStudioPreviewConfig(proj,s.samplePools))
       load({id:'project:'+proj.id,c})
     }catch{}
   }
 }else if(db.current){
   const found=db.entries.find(x=>x.id===db.current&&x.id!=='case')
   if(found)load(found)
 }
}
function open(title,html){
 if(s.play||s.follow){stop();s.follow=false;render(true)}
 modal.innerHTML=`<header class="spread"><h2>${e(title)}</h2>${ib('close','关闭','x')}</header>${html}`
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
}
function go(page){
 if(location.hash==='#'+page)route()
 else location.hash=page
}
function route(){
 clearToast();modal.close();stop();s.follow=false
 const [page,step]=location.hash.slice(1).split('/')
 if(page==='design'&&/^[1-6]$/.test(step))s.section=Number(step)-1
 if(page==='samples'&&/^[1-5]$/.test(step)){s.sampleSubView='builder';s.cohortBuilder.step=Number(step)-1}
 if(compact.matches&&['design','samples'].includes(page))s.coachOpen=false
 s.page=nav.some(x=>x[0]===page)?page:'brand'
 render(false,'enter')
}
function render(keep=true,anim=''){
 const offsets=keep?Array.from(app.querySelectorAll('.scroll[id]'),n=>[n.id,n.scrollTop]):[]
 const focus=document.activeElement,caret=focus.id==='search'?focus.selectionStart:null
 const top=app.querySelector('#feed')
 const anchor=keep&&top?.scrollTop>10?[...top.querySelectorAll('article')].find(x=>x.getBoundingClientRect().bottom>top.getBoundingClientRect().top):null
 const pos=anchor?.getBoundingClientRect().top
 app.className=(s.page==='brand'?'brandPage':(s.page==='studio'&&s.runs?.length&&!s.loadingExp&&!s.expError)?'dark':'day')+' '+anim
 app.innerHTML=s.page==='brand'?brand():s.page==='research'?researchPage(s):s.page==='studio'?studio(s):s.page==='analysis'?analysis(s):s.page==='samples'?samplesPage(s):work(s)
 if(s.page==='design'&&s.section===2&&s.coachOpen==null)s.coachOpen=false
 if(s.page==='design'&&s.section!==2&&s.coachOpen==null&&s.activeProject.collabMode!=='manual')s.coachOpen=true
 mountCoach(s)
 if(s.page==='design'&&s.section===2&&s.platformSubTab==='vision')fetchVisionPreview()
 for(const [id,y] of offsets){const el=document.getElementById(id);if(el)el.scrollTop=y}
 if(s.page==='design'&&matchMedia('(max-width:700px)').matches){
   app.querySelector('.stagePill.on')?.scrollIntoView({inline:'center',block:'nearest'})
 }
 if(!keep&&s.page==='studio')app.querySelector('.member.chosen')?.scrollIntoView({block:'nearest'})
 if(anchor?.dataset.post&&s.play){
   const match=[...app.querySelectorAll('[data-post]')].find(x=>x.dataset.post===anchor.dataset.post)
   if(match)$('#feed').scrollTop+=match.getBoundingClientRect().top-pos
 }
 if(caret!=null&&$('#search')){$('#search').focus();$('#search').setSelectionRange(caret,caret)}
 if(s.jump&&s.page==='studio'){
   const article=[...app.querySelectorAll('[data-post]')].find(x=>x.dataset.post===s.jump)
   article?.classList.add('traced')
   article?.scrollIntoView({block:'start'})
   s.jump=''
 }
 if(s.page==='brand')mountBrand();else unmountBrand()
 bindCanvas(s)
 save()
}
function seek(t,manual=true){
 if(manual){stop();s.follow=false}
 const old=s.t
 s.t=Math.max(0,Math.min(t,max(s)))
 s.thread='';s.from=Math.min(s.from,Math.max(s.t-1,0))
 for(const [i,pin] of Object.entries(s.pins))if(pin>s.t)delete s.pins[i]
 if(s.t===max(s))stop()
 render(!manual,s.t>old?'advance':'')
}
function tick(){
 clearTimeout(timer)
 if(!s.play)return
 timer=setTimeout(()=>{seek(s.t+1,false);tick()},2500/s.rate)
}
const goTime=(i,t,id,post)=>btn('locate:'+i+':'+t+':'+code(id||s.uid)+(post?':'+code(post):''),'查看 T'+t+' 快照','target','btn primary')
function raw(i,t,id){
 const r=s.runs[i],f=at(r,t)
 if(!f||t>s.t)return
 const x=['actions','inputs','memories','assessments','exposures','relations','posts','comments'].flatMap(k=>f[k]||[]).find(a=>a.record_id===id)
 if(!x)return toast('无可追溯的记录')
 const msg=f.inputs.find(y=>y.user_id===x.user_id&&y.message.message_id===(x.source_message_id||x.message_id))
 const pid=rootId(f,x)||x.message?.post_id,post=f.state.posts[pid]
 const parentComment=x.action==='reply'?f.state.comments[x.target_id]:null
 const actor=person(f,x.user_id||x.author_id)
 const entry=ledger(r,t).find(z=>z.x===x||z.exposure===x||z.actions.includes(x))
 const kindLabel=x.action?(labels[x.action]||x.action):x.item_name?'独立量表测评':x.memory?(x.kind==='short'?'短期记忆':'长期记忆'):x.message?(entry?.channel||'信息输入'):x.delivered?'通报曝光':'记录详情'
 const mainText=x.text||x.memory||x.reason||x.message?.text||''
 const inputSource=msg?.message?(msg.message.source==='announcement'?'官方通报广播':msg.message.type==='interaction'?(entry?.channel||'互动通知'):msg.message.type==='system'?'系统提示':'推荐内容'):''
 open(kindLabel+' · '+group(r)+' / T'+t,`<div class="spread">${source(r.mode)}${goTime(i,t,x.user_id||x.author_id,post?.post_id)}</div>
 <div class="cardBox"><div class="spread"><div class="row gap">${avatar(Math.max(0,actor.idx),40)}<div><b>${e(actor.name)}</b><div class="metaRow"><span>${e(actor.role||'')}</span><span>·</span><span>${e(kindLabel)}</span>${x.status?`<span>· ${x.status==='executed'?'已执行':'未执行（'+e(x.status)+'）'}</span>`:''}${x.browsed!=null?`<span>· ${x.browsed?'已读':'未读'}</span>`:''}</div></div></div><time>T${t}</time></div>
 ${x.item_name?`<div class="metaRow"><b>测评题目：</b>${e(x.item_name)}　<b>评分：</b>${x.score!=null?e(x.score)+' / 5':'缺失（null）'}${x.score_description?' · '+e(x.score_description):''}</div>`:''}
 ${mainText?`<blockquote>${e(mainText)}</blockquote>`:'<p class="muted">（该动作无正文文本，如点赞或纯转发）</p>'}</div>
 ${parentComment?`<div class="cardBox"><b>回应的评论</b>（${e(person(f,parentComment.author_id).name)} · T${parentComment.created_step}）<blockquote>${e(parentComment.text)}</blockquote></div>`:''}
 ${post?`<div class="cardBox"><b>关联原帖</b>（${e(person(f,post.author_id).name)} · T${post.created_step}）<blockquote>${e(post.text)}</blockquote></div>`:''}
 ${msg?.message?`<div class="cardBox"><b>对应消息</b>（${e(inputSource)} · 来自 ${e(person(f,msg.message.sender_id).name)} · ${msg.browsed?'已读':'未读'}）<blockquote>${e(msg.message.text||'')}</blockquote></div>`:''}
 ${entry?`<div class="cardBox"><b>${e(entry.channel)} ${entry.kind==='rec'?'· 顺位 '+e(entry.m.rank??'未记录'):''}</b>　${entry.origin?btn(evidence(i,entry.origin),'发送动作 T'+entry.origin.step,'up','link'):''} ${entry.exposure&&entry.exposure!==x?btn(evidence(i,entry.exposure),'曝光记录','up','link'):''} ${entry.x!==x?btn(evidence(i,entry.x),'输入记录','up','link'):''} ${entry.actions.filter(a=>a!==x).map(a=>btn(evidence(i,a),labels[a.action]+(a.status==='executed'?'':' · 未执行'),'up','link')).join(' ')}</div>`:''}
 <details class="auditJson"><summary>查看原始审计记录（JSON · ${e(id)}）</summary><pre>${e(JSON.stringify(x,null,2))}</pre>${msg?'<h4>对应输入 JSON</h4><pre>'+e(JSON.stringify(msg,null,2))+'</pre>':''}</details>`)
}
function evidenceTable(i,t,k,cumulative,individual,start=0){
 const r=s.runs[i],f=at(r,t),id=typeof individual==='string'?individual:individual?s.uid:null
 if(t>s.t||!f)return
 const rows=(cumulative&&k!=='edges'?r.frames.slice(start,t+1):[f]).flatMap(z=>data(z,k,id)).reverse()
 open(group(r)+' · '+(start?'T'+start+'–':cumulative?'截至 ':'')+'T'+t+' · '+metrics[k][0],`<div class="spread">${source(r.mode)}<b>${rows.length} 条</b>${goTime(i,t,id)}</div>
 <p>${e(metrics[k][1])}</p>${rows.map(x=>`<div class="row line">${btn('locate:'+i+':'+x.step+':'+code(x.user_id),person(f,x.user_id).name,'person','link')}
 <button class="grow logrow" data-do="${e(x.record_id?evidence(i,x):'locate:'+i+':'+x.step+':'+code(x.user_id))}"><time>T${x.step}</time><span>${e(desc(x,r.frames[x.step]))}</span>${icon('up')}</button></div>`).join('')||empty('本步没有符合条件的记录')}`)
}
function select(id){
 if(!Object.hasOwn(frame(s)?.state.users||{},id))return
 s.uid=id;s.right=false;s.wide=false;s.tab=s.scope==='mine'&&s.view==='feed'?'trail':'profile'
 if(s.view==='graph')s.camera=[0,0,1]
}
function postDialog(id,comment){
 const f=frame(s),p=f.state.posts[id]
 if(!p)return
 select(comment?.author_id||p.author_id);s.thread=id;render()
 const r=s.runs[s.group]
 const events=r.frames.slice(0,s.t+1).flatMap(z=>done(z).filter(a=>rootId(z,a)===id)).reverse()
 const action=comment&&events.find(a=>a.created_id===comment.comment_id)
 if(action)return raw(s.group,action.step,action.record_id)
 open('帖子与互动记录 · T'+s.t,`<div class="spread">${source(r.mode)}<small>${e(group(r))} · ${e(id)} · T${p.created_step}</small></div><p>${e(p.text)}</p>${comment?'<p>'+e(comment.text)+'</p>':''}
 ${events.map(x=>btn(evidence(s.group,x),'T'+x.step+'　'+person(f,x.user_id).name+' · '+labels[x.action],'up','link')).join('')}<details><summary>当步原始状态</summary><pre>${e(JSON.stringify(p,null,2))}</pre></details>`)
}
async function sources(){
 open('运行记录','<div class="loading">正在读取本地服务</div>')
 let status=''
 try{catalog=await api.listRuns()}catch{catalog=[];status='本地后端不可用'}
 if(!s.historicalCases?.length)await fetchHistoricalCases()
 if(!modal.open)return
 const histHtml=(s.historicalCases||[]).map(c=>btn('historical:'+c.case_id,c.title+' · '+(c.provenance?.model||'')+' · '+c.provenance?.n_users+' 人 · '+c.provenance?.n_steps+' 步','play','btn primary')).join('')
 const userProjects=s.projects||[]
 open('运行记录与实验切换',`<div class="stack">${histHtml?`<h3>历史真实模型实验 · 只读归档</h3>${histHtml}`:''}
 <h3>我的研究项目（本地结构预演）</h3>${userProjects.length?userProjects.map(p=>btn('previewProject:'+code(p.id),p.title+' · '+p.n_users+' 人 · T0–T'+p.n_steps,'studio','btn')).join(''):'<small class="muted">尚无本地研究项目（可在「研究工作台」或「实验设计」中新建）。</small>'}
 <h3>后端运行 · 只读</h3>${catalog.map((r,i)=>btn('remote:'+i,r.label+' · '+r.status,'layers','btn')).join('')||`<small class="muted">${e(status||'当前无已提交的后台运行')}</small>`}
 ${s.runs?.length?`<div class="spread" style="padding-top:8px;border-top:1px solid var(--line)"><small>当前活动实验：<b>${e(s.name)}</b></small>${btn('clearExp','退出当前实验','x','quiet')}</div>`:''}
 <label>导入单次运行目录<input type="file" id="files" webkitdirectory multiple></label><small>仅使用已授权的脱敏材料，最大 80 MiB，含连续的 T0 基线与日志。</small></div>`)
}
function connect(runs){
 const r=runs[0]
 if(!r.frames.length)throw Error('尚无已提交基线')
 load({id:r.id,c:{...preset,title:r.label||r.id}},runs)
 modal.close();go('studio')
}
async function remote(i){
 const target=catalog[i],list=target.experimentId?catalog.filter(x=>x.experimentId===target.experimentId).sort((a,b)=>['none','early','late'].indexOf(a.groupId)-['none','early','late'].indexOf(b.groupId)):[target]
 const items=await Promise.all(list.map(x=>api.getRun(x.id)))
 if(!modal.open)return
 const valid=items.map(x=>x.frames.length?checked(x,'remote'):{...x,mode:'remote'})
 if(!valid[0].frames.length)throw Error('参照组尚无基线，请稍后重试')
 connect(valid)
}
function poll(token){
 if(!s.runs.some(r=>['queued','initializing','running','analyzing'].includes(r.status)))return
 watch=setTimeout(async()=>{
   if(epoch!==token)return
   try{
     const items=await Promise.all(s.runs.map(r=>api.getRun(r.id)))
     if(epoch!==token)return
     s.runs=items.map((x,i)=>{
       if(x.frames.length<s.runs[i].frames.length)throw Error()
       return x.frames.length?checked(x,'remote'):{...x,mode:'remote'}
     })
     s.error=''
     if(s.follow)s.t=max(s)
   }catch{if(epoch!==token)return;s.error='连接中断，保留快照'}
   if(['studio','analysis'].includes(s.page))render()
   poll(token)
 },5000)
}
let runtimeDraft
function showRuntime(){
 open('模型与运行环境',renderRuntimeModal({...s,runtimeConfig:runtimeDraft}))
}
function captureRuntime(){
 for(const [id,k] of Object.entries({BaseUrl:'baseUrl',Concurrency:'concurrency',Temp:'temperature',MaxTokens:'maxTokens',Timeout:'timeout',UnifiedModel:'unifiedModel',SynModel:'synthesisModel',SimModel:'simulationModel',AssModel:'assessmentModel',AstModel:'assistantModel'})){
   const x=$('#rt'+id)
   if(x)runtimeDraft[k]=x.value.trim()
 }
}
function commitScale(change){
 const proj=s.activeProject
 const prev={id:proj.primary_scale_id,local:[...(proj.customScales||[])],origin:proj.provenance.primary_scale_id,saved:s.savedScales}
 change(proj)
 syncActiveProject()
 if(save())return true
 proj.primary_scale_id=prev.id
 proj.customScales=prev.local
 proj.provenance.primary_scale_id=prev.origin
 s.savedScales=db.savedScales=prev.saved
 render(true)
 return false
}
async function uploadScale(input){
 const file=input.files[0],project=s.activeProject,remember=s.rememberUpload
 input.value=''
 if(!file)return
 try{
   if(file.size>524288)throw Error('文件超过 512 KB，请只保留题目和选项。')
   const parsed=parseScale(file.name,await file.text())
   if(project!==s.activeProject||s.page!=='design'||s.section!==4)return
   const signature=sc=>JSON.stringify([sc.title,sc.items])
   const existing=availableScales(project,s.savedScales).find(sc=>signature(sc)===signature(parsed))
   const sc=existing||parsed
   if(!commitScale(proj=>{
     selectCustom(proj,sc)
     if(remember&&!s.savedScales.some(x=>x.id===sc.id))s.savedScales=[sc,...s.savedScales]
   }))return
   s.rememberUpload=false
   render(true)
   toast('已选用「'+sc.title+'」，共 '+sc.items.length+' 题')
 }catch(error){
   const msg=$('#scaleError')
   if(msg){msg.hidden=false;msg.textContent=error.message}
   else toast(error.message)
 }
}

async function act(cmd){
 const [a,...parts]=cmd.split(':'),[v,t,k]=parts,n=Number(v),f=frame(s)
 switch(a){
 case 'go':if(v==='design'&&s.page==='studio'&&!s.temp){s.draft=structuredClone(s.cfg);s.section=0}return go(v)
 case 'close':return modal.close()
 case 'help':{
   const hm=s.runs[0]?.mode==='historical'?s.historicalMeta:null
   if(hm){
     const p=hm.provenance||{}
     return open('历史实验归档与数据边界',`<h3>${e(hm.title)}</h3><p>${e(hm.question||'')}</p>
     <p><b>实验溯源</b>：模型 <code>${e(p.model||'')}</code> · 种子 <code>${e(p.seed)}</code> · ${e(p.n_users)} 人 · ${e(p.n_steps)} 步 · 测评步 ${e((p.assessment_steps||[]).map(x=>'T'+x).join(' / '))}</p>
     ${p.materials_sha256?`<p><b>材料 SHA-256</b>：<code>${e(p.materials_sha256)}</code></p>`:''}
     <h3>数据边界与脱敏说明</h3><p>${e(p.boundary_note||'')}</p>
     <p>网络关注边在本次历史运行中保持静态稳定（无关注/取关增删），图中箭头表示关注关系、当步互动与信息输入送达方向。所有原始用户 ID、来源元数据、URL 与本机路径均已剥离。</p>`)
   }
   return open('案例与数据边界',`<h3>江西女孩赴香港看演唱会事件</h3><p>${context}</p><a href="${link}" target="_blank" rel="noopener noreferrer">查看通报转引 · 澎湃新闻 ↗</a>
 <h3>如何观察</h3><p>内置案例与新配置均生成独立合成记录。时间步为实验顺序，不能换算为现实时间。回放暂停不影响后台计算。跟随模式在有运行中的后端任务时每 5 秒拉取快照。</p>
 <p>网络位置与颜色用于辨认成员，金色菱形标出初始意见领袖。实线表示关注或行为，蓝虚线表示输入送达方向。图中不推断转发因果。历史快照只显示截至该步的状态，时间条上方为本组执行量，旗标与菱形为干预和测评节点。</p>`)
 }
 case 'historical':return openHistorical(v,'studio')
 case 'historicalAnalysis':return openHistorical(v,'analysis')
 case 'caseBrief':{
   const c=(s.historicalCases||[]).find(x=>x.case_id===v)
   if(!c)return openHistorical(v,'studio')
   const p=c.provenance||{},jxV=c.verification,empV=c.validation
   const isJx=v==='jiangxi'
   const bgText=isJx?'围绕“江西低保女孩赴港观演”引发的网络讨论与停保传言，本实验构建 50 名脱敏参与者社区，在共享 T0 初始化与干预前历史的前提下，对比无通报、早通报（T4）与晚通报（T8）三种官方回应时机对群体信息接触、来源引用（EVID）与转发传播的演化影响。':'基于 CFPS 2022 青年人口统计分布衍生合成 50 名青年社区（12 名处于求职困境的目标青年 + 38 名背景青年），采用 2×2 因子对照设计（J01 技能不足 / J02 岗位竞争 × INFO 信息支持 / EMO 情感支持），观察在线社区支持对求职焦虑、自我效能感与互动网络的影响。'
   const techRows=isJx?[
     ['实验范式','时机干预三组配对（无通报 / 早通报 T4 / 晚通报 T8）'],
     ['驱动模型与种子',`${p.model||'deepseek-v4.1-flash'} · seed=${p.seed??42}`],
     ['样本与步数',`${p.n_users||50} 名脱敏参与者 · T0–T${p.n_steps||12}（13 快照）`],
     ['成功执行动作',`无 ${jxV?.groups?.none?.executed_actions||876} / 早 ${jxV?.groups?.early?.executed_actions||970} / 晚 ${jxV?.groups?.late?.executed_actions||901}`],
     ['量表与测评',`主量表 13 题 + 补充行为编码 4 题 · 共 ${jxV?.total_assessments||17850} 条（有效 ${jxV?.valid_assessments||8672}）`],
     ['材料指纹 SHA-256',p.materials_sha256||'—']
   ]:[
     ['实验范式','2×2 因子对照（A_J01_INFO / B_J01_EMO / C_J02_INFO / D_J02_EMO）'],
     ['驱动模型与种子',`${p.model||'deepseek/deepseek-v4.1-flash'} · seed=${p.seed??101}`],
     ['分层样本与步数',`50 人（12 名目标求职青年 + 38 名背景青年）· T0–T${p.n_steps||12}`],
     ['累计执行动作',`${(empV?.executed_actions||11185).toLocaleString()} 次（含 ${empV?.direct_interactions||149} 次直接互动、${empV?.forwarded_reads||95} 次转发浏览）`],
     ['过程测评记录',`12 名目标青年 × 5 个测评步（T0/3/6/9/12）· 共 ${empV?.assessment_rows||3552} 条（缺失 ${empV?.missing_scores??4}）`],
     ['数据来源边界','CFPS 2022 统计衍生合成，不对应任何真实调查个体']
   ]
   return open('案例研究背景与配置 · '+c.title,`<div class="spread">${source('historical')}<small>只读历史归档 · 零模型 API 调用</small></div>
   <h3>1. 研究背景与核心问题</h3><p>${e(bgText)}</p><p><b>核心研究问题：</b>${e(c.question)}</p>
   <h3>2. 实际生效配置与归档参数</h3><table><tbody>${techRows.map(([k,val])=>`<tr><th>${e(k)}</th><td>${e(val)}</td></tr>`).join('')}</tbody></table>
   <p class="muted">${e(p.boundary_note||'')}</p>
   <div class="row gap wrap" style="margin-top:16px">${btn('historical:'+v,'进入模拟观察（控制室）','play','btn primary')}${btn('historicalAnalysis:'+v,'直接查看结果分析','chart','btn')}${btn('cloneCase:'+v,'复制配置为新研究草稿','layers','btn')}</div>`)
 }
 case 'intake':return intake(s,v,open,(p,patch,stage)=>{
   if(p!==s.activeProject)return toast('项目已切换，请重新导入')
   const backup=structuredClone(p)
   Object.assign(p,patch)
   for(const key of Object.keys(patch))p.provenance[key]='researcher'
   normalizeProject(p);syncActiveProject()
   if(!save()){Object.assign(p,backup);for(const key of Object.keys(patch))if(!Object.hasOwn(backup,key))delete p[key];return}
   s.section=stage;modal.close();go('design');toast('已写入当前研究草稿，请核对配置')
 })
 case 'openRuntime':
   runtimeDraft=structuredClone(s.runtimeConfig)
   showRuntime()
   return act('rtTest')
 case 'rtProvider':
   captureRuntime()
   if(runtimeDraft.providerType!==v)runtimeDraft.baseUrl=decodeURIComponent(t)
   runtimeDraft.providerType=v
   return showRuntime()
 case 'rtTest':{
   const target=$('#runtimeState')
   target.textContent='正在读取本地环境…'
   s.runtimeStatus=null
   await fetchRuntimeStatus()
   const tmp=document.createElement('template')
   tmp.innerHTML=renderRuntimeModal(s)
   target.textContent=tmp.content.querySelector('#runtimeState').textContent
   return
 }
 case 'rtSave':{
   captureRuntime()
   for(const x of modal.querySelectorAll('.rtModal input:not([type=checkbox])')){
     x.required=true
     if(!x.value.trim()||!x.reportValidity())return x.focus()
   }
   try{
     const u=new URL(runtimeDraft.baseUrl)
     if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.search||u.hash)throw Error()
   }catch{return $('#runtimeError').textContent='请填写不含凭据和查询参数的 HTTP(S) 地址'}
   for(const k of ['temperature','maxTokens','timeout','concurrency'])runtimeDraft[k]=Number(runtimeDraft[k])
   s.runtimeConfig=runtimeDraft
   save();modal.close();toast('配置已保存在当前浏览器');return render(true)
 }
 case 'newProject':case 'new':{
   const proj=createBlankProject((s.projects?.length||0)+1)
   s.projects=[proj,...(s.projects||[])]
   s.activeProject=proj;s.activeProjectId=proj.id;s.section=0;s.assistantDraft=''
   save();modal.close();return go('design')
 }
 case 'cloneCase':{
   const proj=cloneCaseAsProject(v,s.samplePools,(s.projects?.length||0)+1)
   s.projects=[proj,...(s.projects||[])]
   s.activeProject=proj;s.activeProjectId=proj.id;s.section=0;s.assistantDraft=''
   save();modal.close();toast('已从实证案例复制独立研究草稿：'+proj.title)
   return go('design')
 }
 case 'newFromCohort':{
   const cid=decodeURIComponent(v),cohort=(s.savedCohorts||[]).find(c=>c.id===cid)
   if(!cohort)return toast('未找到该人群')
   const picked=cohort.members.slice(0,50)
   const proj=createBlankProject((s.projects?.length||0)+1,{
     title:`基于「${cohort.name}」的模拟研究`,
     cohortSource:'saved_cohort',
     savedCohortId:cohort.id,
     n_users:Math.max(8,picked.length),
     n_influencers:picked.filter(u=>u.leader).length,
     peopleSource:`${cohort.name}（${picked.length} 人 · ${cohort.methodLabel} · seed=${cohort.seed}）`,
     cohortMeta:{id:cohort.id,name:cohort.name,dataVersions:cohort.dataVersions,samplingRules:cohort.samplingRules,seed:cohort.seed,memberIds:picked.map(x=>x.user_id)},
     people:picked.map(u=>({
       user_id:u.user_id,name:u.name,role:u.role||'普通成员',profile:u.profile||'',
       source_id:u.source_id,initial_item_scores:u.initial_item_scores||{},
       demographic:{...(u.demographic||{}),age:Number(String(u.age??'').match(/\d+/)?.[0])||25}
     }))
   })
   s.projects=[proj,...(s.projects||[])]
   s.activeProject=proj;s.activeProjectId=proj.id;s.section=0
   save();toast('已创建绑定该研究人群的新实验项目');return go('design')
 }
 case 'editProject':{
   const pid=decodeURIComponent(v),proj=(s.projects||[]).find(p=>p.id===pid)
   if(!proj)return toast('未找到该项目')
   s.activeProject=normalizeProject(proj);s.activeProjectId=proj.id
   save();modal.close();return go('design')
 }
 case 'dupProject':{
   const pid=decodeURIComponent(v),orig=(s.projects||[]).find(p=>p.id===pid)
   if(!orig)return toast('未找到该项目')
   const copy=normalizeProject({
     ...structuredClone(orig),
     id:'proj_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,5),
     title:orig.title+' (副本)',
     status:'draft',
     createdAt:new Date().toISOString(),
     updatedAt:new Date().toISOString()
   })
   s.projects=[copy,...(s.projects||[])]
   save();toast('已复制研究项目：'+copy.title);return render(false)
 }
 case 'delProject':{
   const pid=decodeURIComponent(v)
   s.projects=(s.projects||[]).filter(p=>p.id!==pid)
   if(s.activeProjectId===pid){
     s.activeProject=s.projects[0]||createBlankProject(1)
     s.activeProjectId=s.projects[0]?.id||''
   }
   if(s.id==='project:'+pid){s.runs=[];s.id='';db.current=''}
   save();toast('已删除研究项目');return render(false)
 }
 case 'previewProject':case 'previewProjectAnalysis':case 'previewActiveProject':{
   const proj=a==='previewActiveProject'?s.activeProject:(s.projects||[]).find(p=>p.id===decodeURIComponent(v))
   if(!proj)return toast('未找到该项目')
   s.activeProject=normalizeProject(proj)
   s.activeProject.status='previewed'
   syncActiveProject()
   const c=validate(toStudioPreviewConfig(s.activeProject,s.samplePools))
   load({id:'project:'+s.activeProject.id,c})
   s.t=c.early
   save();modal.close()
   toast('已进入本地结构预演（用于核对分组、拓扑与时序，非真实 LLM 运行结果）')
   return go(a==='previewProjectAnalysis'?'analysis':'studio')
 }
 case 'collabMode':{
   s.activeProject.collabMode=v;s.coachOpen=v!=='manual'
   syncActiveProject();save();return render(false)
 }
 case 'setParadigm':{
   s.activeProject.paradigm=v
   s.activeProject.provenance.paradigm='researcher'
   normalizeProject(s.activeProject);syncActiveProject();save();return render(false)
 }
 case 'setScenario':{
   const proj=normalizeProject(s.activeProject)
   const sc=getScenarioMeta(v)
   proj.scenario=sc.id
   proj.provenance.scenario='researcher'
   if(!proj.useCustomFlow)proj.customFlow=defaultFlowForScenario(sc.id)
   Object.assign(proj,sc.defaults)
   proj.temporal=proj.temporal||{}
   proj.temporal.exposureType=sc.id==='individual'?'single':'multi_round'
   if(sc.id==='individual'){proj.platformEnv.allowed_actions=[]}
   else if(!(proj.platformEnv.allowed_actions||[]).length){proj.platformEnv.allowed_actions=[...ALL_PLATFORM_ACTIONS]}
   syncActiveProject();save();return render(true)
 }
 case 'setPurpose':{
   const proj=normalizeProject(s.activeProject)
   proj.researchPurpose=proj.researchPurpose===v?'':v
   syncActiveProject();save();return render(true)
 }
 case 'fillStudyIdea':{
   const proj=normalizeProject(s.activeProject)
   const idea=decodeURIComponent(v)
   proj.researchIdea=`围绕「${idea}」设计可控数字媒介实验，比较不同实验条件下的参与者反应与结果差异。`
   proj.topic=idea
   syncActiveProject();save();toast('已填入研究构想示例，可继续编辑或由助手细化');return render(true)
 }
 case 'ideaToCoach':{
   const proj=normalizeProject(s.activeProject)
   const txt=(proj.researchIdea||proj.topic||'').trim()
   s.coachOpen=true;render(true)
   if(txt){
     coachAction(s,'ask',txt,{toast,render,commit:()=>{syncActiveProject();save()}})
   }else{
     toast('请先在上方输入研究构想，或直接在助手中点击示范对话')
   }
   return
 }
 case 'quickPreset':{
   const proj=normalizeProject(s.activeProject)
   if(v==='news_credibility'){
     proj.title='新闻事实核查标签与可信度判断实验'
     proj.researchIdea='比较无标签、事实核查提示与 AI 生成标注对读者新闻可信度判断与分享意愿的影响（独立刺激，无需社交网络）。'
     proj.topic='新闻可信度判断与信息标签效应'
     proj.researchPurpose='test_mechanism'
     proj.scenario='individual'
     proj.useCustomFlow=false
     proj.customFlow=defaultFlowForScenario('individual')
     proj.paradigm='single_factor'
     proj.conditionMode='single_factor'
     proj.allocationMode='parallel_twin'
     proj.factors=[{id:'fac_lbl',name:'信息核查与来源标签',levels:['无标签对照','附事实核查提示','附 AI 辅助生成标注']}]
     proj.conditions=generateFactorialConditions(proj.factors,[])
     proj.temporal={exposureType:'single',hasBaseline:true,hasImmediate:true,hasDelayed:false,repeatedMeasure:false}
     Object.assign(proj,getScenarioMeta('individual').defaults)
     toast('已套用「独立刺激 · 新闻可信度判断」起点模板')
   }else if(v==='likes_visibility'){
     proj.title='点赞数量可见性与信息转发意愿实验'
     proj.researchIdea='在受控社交媒体信息流中，比较显示点赞数量与隐藏点赞数量对用户转发未经证实信息意愿的影响。'
     proj.topic='点赞数量可见性与社会线索影响'
     proj.researchPurpose='compare_intervention'
     proj.scenario='sequential'
     proj.useCustomFlow=false
     proj.customFlow=defaultFlowForScenario('sequential')
     proj.paradigm='platform_cue'
     proj.manipulatedVariable='show_likes'
     proj.conditionMode='single_factor'
     proj.allocationMode='parallel_twin'
     proj.factors=[{id:'fac_likes',name:'点赞数量可见性',levels:['显示点赞数量','隐藏点赞数量']}]
     proj.conditions=[
       {id:'cond_1',label:'显示点赞数量',factorValues:{'点赞数量可见性':'显示点赞数量'},enabled:true,stimulus:'界面与模型输入均展示点赞数量',injectStep:null,overrides:{show_likes:true}},
       {id:'cond_2',label:'隐藏点赞数量',factorValues:{'点赞数量可见性':'隐藏点赞数量'},enabled:true,stimulus:'界面与模型输入均隐藏点赞数量（内部推荐排序保持一致）',injectStep:null,overrides:{show_likes:false}}
     ]
     proj.temporal={exposureType:'multi_round',hasBaseline:true,hasImmediate:true,hasDelayed:false,repeatedMeasure:true}
     Object.assign(proj,getScenarioMeta('sequential').defaults)
     toast('已套用「连续信息接触 · 点赞数量可见性」起点模板')
   }
   normalizeProject(proj);syncActiveProject();save();return render(true)
 }
 case 'toggleCustomFlow':{
   const proj=normalizeProject(s.activeProject)
   proj.useCustomFlow=!proj.useCustomFlow
   if(!proj.customFlow?.length)proj.customFlow=defaultFlowForScenario(proj.scenario)
   syncActiveProject();save();return render(true)
 }
 case 'flowAdd':{
   const proj=normalizeProject(s.activeProject)
   const tpl=FLOW_STAGE_LIBRARY.find(x=>x.type===v)
   if(!tpl)return
   proj.useCustomFlow=true
   proj.customFlow=proj.customFlow||defaultFlowForScenario(proj.scenario)
   proj.customFlow.push({id:'f_'+Date.now().toString(36),...tpl})
   syncActiveProject();save();return render(true)
 }
 case 'flowDel':{
   const proj=normalizeProject(s.activeProject)
   const idx=Number(v)
   if(proj.customFlow?.length>1&&idx>=0&&idx<proj.customFlow.length){
     proj.customFlow.splice(idx,1)
     syncActiveProject();save();return render(true)
   }
   return
 }
 case 'flowMove':{
   const [iStr,dStr]=v.split(':')
   const idx=Number(iStr),dir=Number(dStr)
   const proj=normalizeProject(s.activeProject)
   const target=idx+dir
   if(proj.customFlow&&target>=0&&target<proj.customFlow.length){
     const [item]=proj.customFlow.splice(idx,1)
     proj.customFlow.splice(target,0,item)
     syncActiveProject();save();return render(true)
   }
   return
 }
 case 'resetFlow':{
   const proj=normalizeProject(s.activeProject)
   proj.customFlow=defaultFlowForScenario(proj.scenario)
   syncActiveProject();save();toast('已恢复当前场景默认流程');return render(true)
 }
 case 'setCondMode':{
   const proj=normalizeProject(s.activeProject)
   proj.conditionMode=v
   proj.provenance.conditionMode='researcher'
   if(v==='single'){
     proj.factors=[]
     proj.conditions=[{id:'cond_1',label:'单一实验情境',factorValues:{},enabled:true,stimulus:'',injectStep:null,overrides:{}}]
   }else if(v==='single_factor'){
     if(!proj.factors?.length)proj.factors=[{id:'fac_1',name:'核心自变量',levels:['对照组','实验组']}]
     else proj.factors=[proj.factors[0]]
     proj.conditions=generateFactorialConditions(proj.factors,proj.conditions)
   }else if(v==='factorial'){
     if(!proj.factors?.length)proj.factors=[{id:'fac_1',name:'因素 A',levels:['水平 A1','水平 A2']},{id:'fac_2',name:'因素 B',levels:['水平 B1','水平 B2']}]
     else if(proj.factors.length===1)proj.factors.push({id:'fac_2',name:'因素 B',levels:['水平 B1','水平 B2']})
     proj.conditions=generateFactorialConditions(proj.factors,proj.conditions)
   }
   syncActiveProject();save();return render(true)
 }
 case 'addFactor':{
   const proj=normalizeProject(s.activeProject)
   proj.factors=proj.factors||[]
   if(proj.factors.length>=4)return toast('单次交叉建议不超过 4 个因素')
   const n=proj.factors.length+1
   proj.factors.push({id:'fac_'+Date.now().toString(36),name:`因素 ${String.fromCharCode(64+n)}`,levels:['水平 1','水平 2']})
   proj.conditions=generateFactorialConditions(proj.factors,proj.conditions)
   syncActiveProject();save();return render(true)
 }
 case 'delFactor':{
   const proj=normalizeProject(s.activeProject)
   const fi=Number(v)
   if(proj.factors?.length>1){
     proj.factors.splice(fi,1)
     proj.conditions=generateFactorialConditions(proj.factors,proj.conditions)
     syncActiveProject();save();return render(true)
   }
   return
 }
 case 'addLevel':{
   const proj=normalizeProject(s.activeProject)
   const fi=Number(v)
   if(proj.factors?.[fi]){
     const k=proj.factors[fi].levels.length+1
     proj.factors[fi].levels.push(`水平 ${k}`)
     proj.conditions=generateFactorialConditions(proj.factors,proj.conditions)
     syncActiveProject();save();return render(true)
   }
   return
 }
 case 'delLevel':{
   const [fiS,liS]=v.split(':')
   const fi=Number(fiS),li=Number(liS)
   const proj=normalizeProject(s.activeProject)
   if(proj.factors?.[fi]?.levels?.length>2){
     proj.factors[fi].levels.splice(li,1)
     proj.conditions=generateFactorialConditions(proj.factors,proj.conditions)
     syncActiveProject();save();return render(true)
   }
   return
 }
 case 'addCustomCond':{
   const proj=normalizeProject(s.activeProject)
   proj.conditions=proj.conditions||[]
   const k=proj.conditions.length+1
   proj.conditions.push({id:'cond_'+Date.now().toString(36)+'_'+k,label:`自定义条件 ${k}`,factorValues:{},enabled:true,stimulus:'',injectStep:null,overrides:{}})
   syncActiveProject();save();return render(true)
 }
 case 'delCond':{
   const proj=normalizeProject(s.activeProject)
   const ci=Number(v)
   if(proj.conditions?.length>1){
     proj.conditions.splice(ci,1)
     syncActiveProject();save();return render(true)
   }
   return
 }
 case 'setAllocMode':{
   const proj=normalizeProject(s.activeProject)
   proj.allocationMode=v
   proj.provenance.allocationMode='researcher'
   syncActiveProject();save();return render(true)
 }
 case 'setCohortSrc':{
   s.activeProject.cohortSource=v
   s.activeProject.provenance.cohortSource='researcher'
   delete s.activeProject.cohortMeta;delete s.activeProject.people
   s.activeProject.peopleSource=v==='pool_jiangxi'?'公共事件参与者（微博行为脱敏）':'中国青年人口（CFPS 2022 衍生）'
   if(v==='pool_jiangxi'&&s.activeProject.n_users>50)s.activeProject.n_users=50
   syncActiveProject();save();return render(false)
 }
 case 'pickScale':return $('#scaleFile').click()
 case 'scaleTemplate':return download('量表模板.csv',template,'text/csv;charset=utf-8')
 case 'downloadScale':return download('assessment-scale.json',JSON.stringify(assessmentBank(selectedScale(s.activeProject)),null,2),'application/json;charset=utf-8')
 case 'setScale':{
   const sc=availableScales(s.activeProject,s.savedScales).find(x=>x.id===v)
   if(sc){if(commitScale(p=>selectCustom(p,sc)))render(true);return}
   s.activeProject.primary_scale_id=v
   s.activeProject.provenance.primary_scale_id='researcher'
   syncActiveProject();save();return render(true)
 }
 case 'showAdvice':case 'writeInsight':case 'coach':case 'blueprint':case 'discuss':case 'ask':case 'adopt':case 'dismissAdvice':
 case 'sendAssistant':case 'makeNote':case 'deleteNote':case 'runDemoDialogue':case 'moveCoach':
   return coachAction(s,a,v,{toast,render,commit:()=>{syncActiveProject();save()}})
 case 'confirmField':{
   s.activeProject.provenance[v]='researcher'
   syncActiveProject();save();return render(true)
 }
 case 'revertField':{
   if(Object.hasOwn(s.activeProject.previousValues||{},v)){
     s.activeProject[v]=s.activeProject.previousValues[v]
   }
   s.activeProject.provenance[v]='researcher'
   normalizeProject(s.activeProject);syncActiveProject();save();return render(true)
 }
 case 'confirmAllFields':{
   for(const [k,val] of Object.entries(s.activeProject.provenance||{})){
     if(val==='assistant_pending')s.activeProject.provenance[k]='researcher'
   }
   syncActiveProject();save();toast('已将全部助手建议确认为正式研究方案');return render(true)
 }
 case 'undoAssistant':{
   const last=s.activeProject.undoStack?.at(-1)
   if(!last)return toast('没有可撤销的助手修改')
   if(Object.entries(last.fields||{}).some(([k,x])=>'next' in x&&s.activeProject[k]!==x.next))return toast('采纳后已有手动修改，保留当前方案')
   const restored=structuredClone(s.activeProject)
   for(const [key,info] of Object.entries(last.fields))restored[key]=info.value
   const normalized=normalizeProject(structuredClone(restored))
   if(Object.keys(restored).some(k=>typeof restored[k]==='number'&&normalized[k]!==restored[k]))return toast('现有参数与撤销冲突，已保留手动修改')
   s.activeProject.undoStack.pop()
   for(const [k,info] of Object.entries(last.fields||{})){
     if(k==='cohortSource'&&info.source)s.activeProject.peopleSource=info.source
     s.activeProject[k]=info.value
     s.activeProject.provenance[k]=info.prov
   }
   s.activeProject.chatLog.push({role:'assistant',kind:'info',text:'已按您的要求撤销上一轮自动配置修改，恢复为先前参数。'})
   normalizeProject(s.activeProject);syncActiveProject();save();toast('已撤销上次助手修改')
   render(true);const log=$('#chatLog');if(log)log.scrollTop=log.scrollHeight
   return
 }
 case 'saveProjectToast':{
   syncActiveProject();save();toast('已保存研究项目：'+s.activeProject.title);return render(true)
 }
 case 'exportActiveJson':case 'exportProtocol':{
   if(a==='exportProtocol'&&v==='md')return download((s.activeProject.id||'socius')+'-protocol.md',buildResearchProtocolMd(s.activeProject,s.runtimeConfig),'text/markdown;charset=utf-8')
   syncActiveProject();save()
   if(selectedScale(s.activeProject))return saveBlob(s.activeProject.id+'-scale.zip',zip(scaleBundle(s.activeProject,s.runtimeConfig)))
   return download((s.activeProject.id||'socius')+'-engine-config.json',compileCliEngineConfig(s.activeProject,s.runtimeConfig),'application/json;charset=utf-8')
 }
 case 'exportActiveMd':{
   syncActiveProject();save()
   return download((s.activeProject.id||'socius')+'-protocol.md',buildResearchProtocolMd(s.activeProject,s.runtimeConfig),'text/markdown;charset=utf-8')
 }
 case 'sampleView':s.sampleSubView=v;history.replaceState(null,'','#samples');return render(false)
 case 'sampleBrowse':s.sampleSubView='browse';s.sampleFilter={source:v,gender:'all',age:'all',q:''};s.inspectedAgentId='';return render(false)
 case 'sampleSrc':s.sampleFilter.source=v;s.inspectedAgentId='';return render(false)
 case 'inspectAgent':s.inspectedAgentId=decodeURIComponent(v);return render(true)
 case 'inspectFromBuilder':s.sampleSubView='browse';s.sampleFilter={source:'all',gender:'all',age:'all',q:''};s.inspectedAgentId=decodeURIComponent(v);return render(false)
 case 'toggleCohort':{
   const id=decodeURIComponent(v)
   const set=new Set(s.selectedCohortIds||[])
   if(set.has(id)){set.delete(id);toast('已移出自定义人群')}
   else{set.add(id);toast('已加入自定义人群（共 '+set.size+' 人）')}
   s.selectedCohortIds=[...set]
   return render(true)
 }
 case 'builderStep':s.cohortBuilder.step=Number(v);history.replaceState(null,'','#samples/'+(Number(v)+1));return render(false)
 case 'saveCohortOnly':case 'saveAndApplyCohort':{
   const res=computeBuilderResult(s),b=res.b
   if(!res.sampled.length)return toast('当前抽样结果为空，请先调整筛选条件')
   const apply=a==='saveAndApplyCohort'
   if(apply&&res.sampled.length<8)return toast('带入实验设计至少需要 8 名样本')
   const members=res.sampled.map(u=>{
     const extra=b.customAttrKey?{[b.customAttrKey]:b.customAttrVal}:{}
     return {...u,custom_attributes:extra}
   })
   const cohort={
     id:'cohort_'+Date.now().toString(36),
     name:(b.cohortName||'自定义研究人群').trim()||'自定义研究人群',
     createdAt:new Date().toISOString(),
     method:b.method,
     methodLabel:b.method==='stratified'?'分层抽样':b.method==='manual'?'手动精选':'随机抽样',
     seed:b.seed,
     dataVersions:(s.samplePools||[]).filter(p=>(b.sources||[]).includes(p.id)).map(p=>p.data_version),
     samplingRules:{minAge:b.minAge,maxAge:b.maxAge,gender:b.gender,eduQ:b.eduQ,constraintNote:b.constraintNote,targetN:b.targetN},
     sourceBreakdown:res.sourceBreakdown,
     memberIds:members.map(u=>u.user_id),
     members
   }
   s.savedCohorts=[cohort,...(s.savedCohorts||[])]
   save()
   if(apply){
     const picked=members.slice(0,50)
     const p=normalizeProject(s.activeProject||createBlankProject((s.projects?.length||0)+1))
     p.cohortSource='saved_cohort'
     p.savedCohortId=cohort.id
     p.people=picked.map(u=>({
       user_id:u.user_id,name:u.name,role:u.role||'普通成员',profile:u.profile||'',
       source_id:u.source_id,initial_item_scores:u.initial_item_scores||{},
       demographic:{...(u.demographic||{}),age:Number(String(u.age??'').match(/\d+/)?.[0])||25}
     }))
     p.n_users=picked.length
     p.n_influencers=picked.filter(u=>u.leader).length
     p.peopleSource=`${cohort.name}（${picked.length} 人 · ${cohort.methodLabel} · seed=${cohort.seed}）`
     p.cohortMeta={id:cohort.id,name:cohort.name,dataVersions:cohort.dataVersions,samplingRules:cohort.samplingRules,seed:cohort.seed,memberIds:picked.map(x=>x.user_id)}
     p.provenance.cohortSource='researcher';p.provenance.n_users='researcher'
     s.activeProject=p;syncActiveProject()
     s.section=1;save();toast('已保存并带入 '+picked.length+' 名真实智能体到当前研究项目');return go('design')
   }
   toast('已保存研究人群：'+cohort.name+'（'+members.length+' 人）')
   s.sampleSubView='overview';return render(false)
 }
 case 'useSavedCohort':{
   const cid=decodeURIComponent(v),cohort=(s.savedCohorts||[]).find(c=>c.id===cid)
   if(!cohort)return toast('未找到该人群')
   if(cohort.members.length<8)return toast('实验设计至少需要 8 名样本')
   const picked=cohort.members.slice(0,50)
   const p=normalizeProject(s.activeProject||createBlankProject((s.projects?.length||0)+1))
   p.cohortSource='saved_cohort'
   p.savedCohortId=cohort.id
   p.people=picked.map(u=>({
     user_id:u.user_id,name:u.name,role:u.role||'普通成员',profile:u.profile||'',
     source_id:u.source_id,initial_item_scores:u.initial_item_scores||{},
     demographic:{...(u.demographic||{}),age:Number(String(u.age??'').match(/\d+/)?.[0])||25}
   }))
   p.n_users=picked.length;p.n_influencers=picked.filter(u=>u.leader).length
   p.peopleSource=`${cohort.name}（${picked.length} 人 · ${cohort.methodLabel} · seed=${cohort.seed}）`
   p.cohortMeta={id:cohort.id,name:cohort.name,dataVersions:cohort.dataVersions,samplingRules:cohort.samplingRules,seed:cohort.seed,memberIds:picked.map(x=>x.user_id)}
   p.provenance.cohortSource='researcher';p.provenance.n_users='researcher'
   s.activeProject=p;syncActiveProject()
   s.section=1;save();toast('已带入研究人群：'+cohort.name);return go('design')
 }
 case 'delSavedCohort':{
   const cid=decodeURIComponent(v)
   s.savedCohorts=(s.savedCohorts||[]).filter(c=>c.id!==cid)
   save();toast('已删除保存的研究人群');return render(false)
 }
 case 'claims':{
   const r=s.runs[s.group],announcement=values(f.state.posts).find(p=>p.announcement_id)
   const initPosts=values(r.frames[0].state.posts),seedPost=r.frames[0].state.posts.p0||initPosts[0]
   return open('说法核对 · '+group(r)+' / T'+s.t,`<div class="spread">${source(r.mode)}<small>仅统计截至当前步的${r.mode==='historical'?'历史归档记录':'合成记录'}</small></div>
    ${seedPost?`<h3>T0 · 初始背景帖</h3><p>${e(seedPost.text)}</p>${btn('post:'+code(seedPost.post_id),'查看初始帖','up','link')}`:''}
    <h3>${announcement?'T'+announcement.created_step+(r.mode==='historical'?' · 官方通报':' · 模拟通报'):'通报输入'}</h3><p>${announcement?e(announcement.text):'截至本步，该组尚无通报进入社区。'}</p>
    ${announcement?btn('post:'+code(announcement.post_id),'核对通报与讨论','up','link'):''}
    <h3>从说法回到发言</h3>
    ${['claim','check','ref'].map(k=>btn('point:'+s.group+':'+s.t+':'+k,metrics[k][0]+'　'+r.frames.slice(0,s.t+1).reduce((a,z)=>a+data(z,k).length,0)+' 条','up','link')).join('')}
    <p>关键词可能重叠。求证、否认和引用都可能提及停保，不能据此判断成员立场或家庭待遇。</p>`)
 }
 case 'sources':return sources()
 case 'remote':return remote(n)
 case 'clearExp':{
   stop();histToken++;s.runs=[];s.id='';s.name='';s.historicalMeta=null;s.expError='';s.loadingExp=false
   db.current='';save();modal.close();return render(false)
 }
 case 'open':case 'openAnalysis':{
   const found=db.entries.find(x=>x.id===v&&x.id!=='case')
   if(!found)return toast('未找到该实验草稿')
   load(found);save();modal.close();return go(a==='openAnalysis'?'analysis':'studio')
 }
 case 'design':if(v){const p=(s.projects||[]).find(x=>x.id===v);if(p){s.activeProject=normalizeProject(p);s.activeProjectId=p.id}}s.section=0;save();return go('design')
 case 'section':s.section=n;if(n===2&&s.coachOpen)s.coachOpen=false;history.replaceState(null,'','#design/'+(n+1));return render(false)
 case 'jumpVision':{
   s.section=2;s.platformSubTab='vision';s.coachOpen=false
   history.replaceState(null,'','#design/3')
   render(false);fetchVisionPreview();return
 }
 case 'jumpCompare':{
   s.section=2;s.platformSubTab='compare';s.coachOpen=false
   history.replaceState(null,'','#design/3')
   return render(false)
 }
 case 'plPerspective':{
   s.feedPerspective=v
   return render(true)
 }
 case 'plSetVar':{
   const proj=normalizeProject(s.activeProject)
   proj.manipulatedVariable=v
   if(v==='show_likes'){
     proj.paradigm='platform_cue'
     proj.provenance.paradigm='researcher'
     toast('已将「点赞数量可见性」设为实验变量（对照组显示 vs 实验组隐藏）')
   }else{
     proj.paradigm='single_factor'
     toast('已切换为信息干预对照')
   }
   s.visionBackendCache=null
   normalizeProject(proj);syncActiveProject();save()
   return render(true)
 }
 case 'plSubTab':{
   s.platformSubTab=v
   if(v==='vision')s.visionBackendCache=null
   render(false)
   if(v==='vision')fetchVisionPreview()
   return
 }
 case 'plSelectStim':{
   s.selectedStimulusId=decodeURIComponent(v)
   return render(true)
 }
 case 'plAddStimulus':{
   const proj=normalizeProject(s.activeProject)
   const list=proj.platformEnv.stimuli||[]
   const isInt=v==='intervention'
   const newId=`stim_${String(list.length+1).padStart(2,'0')}_${Math.random().toString(36).slice(2,5)}`
   const stepDef=isInt?(proj.paradigm==='timing_3arm'?proj.early_step:proj.intervention_step)||4:0
   list.push({
     post_id:newId,
     author_id:isInt?'official_notice':`author_${list.length+1}`,
     author_name:isInt?'官方信息发布方':`社区讨论者 ${list.length+1}`,
     author_role:isInt?'官方机构':'普通用户',
     verified_badge:isInt,
     text:isInt?'【新增干预材料】请在此录入向实验组投放的官方通报、辟谣或平台提示正文。':'请在此录入新的社交媒体刺激帖子正文，右侧信息流将实时同步。',
     topic:proj.topic||'公共讨论',
     likes:isInt?50:15,reposts:isInt?20:4,comment_count:0,
     created_step:stepDef,modality:'text',image_caption:'',
     fact_check_label:isInt?`干预投放 · T${stepDef}`:'',
     is_intervention:isInt,inject_step:stepDef,comments:[]
   })
   proj.platformEnv.stimuli=list
   s.selectedStimulusId=newId
   s.visionBackendCache=null
   syncProjectFromPlatformEnv(proj);syncActiveProject();save()
   toast(isInt?'已新增一条干预刺激帖':'已新增一条背景讨论帖')
   return render(true)
 }
 case 'plDelStim':{
   const proj=normalizeProject(s.activeProject),sid=decodeURIComponent(v)
   proj.platformEnv.stimuli=(proj.platformEnv.stimuli||[]).filter(p=>p.post_id!==sid)
   s.selectedStimulusId=proj.platformEnv.stimuli[0]?.post_id||''
   s.visionBackendCache=null
   syncProjectFromPlatformEnv(proj);syncActiveProject();save()
   return render(true)
 }
 case 'plAddComment':{
   const proj=normalizeProject(s.activeProject),sid=decodeURIComponent(v)
   const target=(proj.platformEnv.stimuli||[]).find(p=>p.post_id===sid)
   if(!target)return
   target.comments=target.comments||[]
   target.comments.push({comment_id:'c_'+Date.now().toString(36),author_name:`评论者 ${target.comments.length+1}`,author_role:'普通用户',text:'请补充这条预设评论的正文内容。'})
   target.comment_count=Math.max(Number(target.comment_count||0),target.comments.length)
   s.visionBackendCache=null
   syncProjectFromPlatformEnv(proj);syncActiveProject();save()
   return render(true)
 }
 case 'plDelComment':{
   const proj=normalizeProject(s.activeProject),sid=decodeURIComponent(v),ci=Number(t)
   const target=(proj.platformEnv.stimuli||[]).find(p=>p.post_id===sid)
   if(!target)return
   target.comments=(target.comments||[]).filter((_,i)=>i!==ci)
   s.visionBackendCache=null
   syncProjectFromPlatformEnv(proj);syncActiveProject();save()
   return render(true)
 }
 case 'plToggleAction':{
   const proj=normalizeProject(s.activeProject)
   const cur=new Set(proj.platformEnv.allowed_actions||[])
   if(cur.has(v))cur.delete(v);else cur.add(v)
   proj.platformEnv.allowed_actions=ALL_PLATFORM_ACTIONS.filter(a=>cur.has(a))
   s.visionBackendCache=null
   syncProjectFromPlatformEnv(proj);syncActiveProject();save()
   return render(true)
 }
 case 'plRankMode':{
   const proj=normalizeProject(s.activeProject)
   proj.platformEnv.ranking_mode=v
   s.visionBackendCache=null
   syncProjectFromPlatformEnv(proj);syncActiveProject();save()
   return render(true)
 }
 case 'plRefreshVision':{
   s.visionBackendCache=null
   render(true);fetchVisionPreview();return
 }
 case 'visionMode':{
   s.visionRepMode=v
   if(modal.open&&modal.querySelector('.avRoot[data-vision-mode="historical"]')){
     const hdata=buildHistoricalVisionData(s.runs[s.group],frame(s),s.uid)
     return open('Agent 视野检查器 · 历史真实输入核对',renderAgentVisionInspector(s,null,{mode:'historical',historicalData:hdata}))
   }
   return render(true)
 }
 case 'openHistoricalVision':{
   if(!s.runs?.length)return
   const hdata=buildHistoricalVisionData(s.runs[s.group],frame(s),s.uid)
   if(!hdata)return toast('当前步未找到该智能体快照')
   return open('Agent 视野检查器 · 历史真实输入核对',renderAgentVisionInspector(s,null,{mode:'historical',historicalData:hdata}))
 }
 case 'valDownloadTpl':return download('socius-human-benchmark-template.csv',HUMAN_BENCHMARK_TEMPLATE,'text/csv;charset=utf-8')
 case 'valPickFile':return $('#valBenchmarkFile')?.click()
 case 'valClearBench':{
   s.externalBenchmark=null
   toast('已清除外部实证基线')
   return render(true)
 }
 case 'resetDraft':s.draft=structuredClone(s.temp?preset:s.cfg);break
 case 'removeFile':delete s.draft[v];delete s.draft[v+'Source'];if(v==='people')delete s.draft.cohortMeta;break
 case 'run':{
   const c=validate(structuredClone(s.draft))
   const entry={id:crypto.randomUUID(),c,created:new Date().toISOString()}
   s.entries.unshift(entry);db.draft=structuredClone(c);load(entry);s.t=c.early;save();return go('studio')
 }
 case 'previewPerson':s.previewId=v;break
 case 'full':if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();return
 case 'left':case 'right':s.wide=false;s[a]=!s[a];break
 case 'canvas':s.wide=!s.wide;break
 case 'inbox':case 'parallel':case 'paths':s[a]=v;return render(false,'switching')
 case 'path':s.view='paths';s.pathId=decodeURIComponent(v);s.eventId='';s.paths='event';return render(false,'enter')
 case 'branch':s.eventId=decodeURIComponent(v);return render(true,'switching')
 case 'layerToggle':{
   const layers=new Set(s.layer==='all'?['base','change','act','delivery']:s.layer.split('+'))
   if(layers.has(v))layers.delete(v)
   else{if(v==='read')layers.delete('delivery');if(v==='delivery')layers.delete('read');layers.add(v)}
   if(layers.size)s.layer=[...layers].join('+')
   break
 }
 case 'arc':{
   const from=decodeURIComponent(t),to=decodeURIComponent(k)
   const same=(actual,id)=>id==='@pool'?actual&&!f.state.users[actual]&&!Object.values(f.state.posts).some(p=>p.announcement_id&&p.author_id===actual):actual===id
   const rows=v==='act'?done(f).filter(a=>a.user_id===from&&['like','comment','reply','repost','dm'].includes(a.action)&&same(endpoint(f,a),to)):ledger(s.runs[s.group],s.t).filter(z=>z.x.user_id===to&&same(z.m.sender_id,from)&&(!s.layer.includes('read')||z.x.browsed)).map(z=>z.x)
   return open('T'+s.t+' · '+(v==='act'?'互动':'输入')+' · '+rows.length+' 条',rows.map(x=>`<button class="logrow" data-do="${e(evidence(s.group,x))}">${e(desc(x,f))}</button>`).join(''))
 }
 case 'scaleRows':{
   if(+t>s.t)return
   const snap=frame(s,n,+t),item=decodeURIComponent(k)
   const rows=snap.assessments.filter(x=>x.item_name===item)
   return open(group(s.runs[n])+' · T'+t+' 测评记录',`<p>${e(item)}</p>${rows.map(x=>`<div class="spread line">${btn('locate:'+n+':'+t+':'+code(x.user_id),person(snap,x.user_id).name,'target','link')}${btn(evidence(n,x),x.score==null?'缺失':x.score+' 分','up','link')}</div>`).join('')}`)
 }
 case 'basis':return open('推荐依据与反馈',contextPanel(s,decodeURIComponent(v)))
 case 'environment':return open('信息环境 · 推荐与接触',environment(s))
 case 'observe':modal.close();select(decodeURIComponent(v));s.tab='trail';s.view='feed';s.scope='mine';s.inbox='all';s.q='';s.filter='all';return render(false)
 case 'pool':{const u=sample(s);if(!u)return;s.sampleSubView='browse';s.sampleFilter={source:u.source_id,gender:'all',age:'all',q:u.user_id};s.inspectedAgentId=s.uid;return go('samples')}
 case 'syncUser':s.group=n;s.eventId='';if(s.pins[n]!=null){s.t=s.pins[n];s.pins={};s.from=0;stop()}select(decodeURIComponent(t));s.parallel='actor';return render(false)
 case 'crossAgent':s.parallel='actor';s.view='compare';s.wide=false;return render(false,'enter')
 case 'view':s.view=v==='compare'&&s.runs.length<2?'feed':v;s.wide=false;return render(false,'enter')
 case 'tab':s.tab=v;return render(false)
 case 'scope':s.scope=v;s.view='feed';s.wide=false;if(v==='mine'){s.inbox='all';s.tab='trail';s.right=false}return render(false)
 case 'user':select(decodeURIComponent(v));if(s.view==='compare')s.parallel='actor';render(s.scope!=='mine'&&s.view!=='compare');$('#inspector')?.scrollTo(0,0);$('.member.chosen')?.scrollIntoView({block:'nearest'});return
 case 'neighbors':return open(n?'粉丝':'关注',f.state.edges.filter(x=>x[n]===s.uid).map(x=>btn('neighbor:'+code(x[1-n]),person(f,x[1-n]).name,'person','link')).join('')||empty('无关系'))
 case 'neighbor':modal.close();select(decodeURIComponent(v));break
 case 'thread':s.thread=s.thread===decodeURIComponent(v)?'':decodeURIComponent(v);return render(true,s.thread?'opening':'')
 case 'notice':s.scope='notice';s.view='feed';s.wide=false;return render(false)
 case 'post':return postDialog(decodeURIComponent(v))
 case 'comment':{const x=f.state.comments[decodeURIComponent(v)];return postDialog(x.post_id,x)}
 case 'raw':return raw(n,+t,decodeURIComponent(k))
 case 'window':return evidenceTable(n,+t,'check',true,false,+k)
 case 'evid':case 'point':return evidenceTable(n,+t,k,a==='point',parts[3]==='uid'?decodeURIComponent(parts[4]):parts[3]==='person')
 case 'locate':s.group=n;s.t=+t;s.from=0;s.pins={};s.scope='all';s.view='feed';s.q='';s.filter='all';select(decodeURIComponent(k));s.tab='activity';s.eventId='';s.thread=decodeURIComponent(parts[3]||'');s.jump=s.thread;return go('studio')
 case 'local':s.local=!s.local;s.camera=[0,0,1];break
 case 'reset':s.camera=[0,0,1];s.local=false;s.layer='all';s.q='';s.filter='all';break
 case 'zoom':zoom(s,n);break
 case 'hold':if(s.pins[n]==null)s.pins[n]=s.t;else delete s.pins[n];break
 case 'solo':s.group=n;s.view='feed';s.wide=true;s.scope='all';return seek(s.pins[n]??s.t)
 case 'replay':s.pins={};s.from=0;s.t=0;s.play=false;s.thread=''
 case 'play':s.follow=false;s.play=!s.play;if(s.play&&s.t>=max(s)){s.t=0;s.from=0;s.pins={};s.thread=''}tick();break
 case 'step':return seek(s.t+n)
 case 'time':return seek(n)
 case 'rate':s.rate=n;tick();break
 case 'follow':stop();s.follow=!s.follow;if(s.follow){s.t=max(s);s.pins={};s.thread=''}break
 case 'checkClaim':s.metric='claim';s.hidden=[];s.from=0;return render(false)
 case 'mode':s.mode=v;return render(false)
 case 'legend':if(s.hidden.includes(n))s.hidden=s.hidden.filter(i=>i!==n);else if(s.hidden.length<s.runs.length-1)s.hidden.push(n);break
 case 'range':s.from=n;break
 case 'download':return exportRun(s,v)
 default:return
 }
 render()
}
function fail(err){if(modal.open)open('未完成操作','<p>'+e(err.message)+'</p>');else toast(err.message)}
document.addEventListener('click',ev=>{const button=ev.target.closest('[data-help]');if(button)toggleHelp(button)})
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-do]');if(b&&!b.disabled)act(b.dataset.do).catch(fail)})
document.addEventListener('keydown',ev=>{
 if(!modal.open&&!ev.isComposing){
   if(ev.key==='Escape'&&!$('#coach').hidden){ev.preventDefault();return act('coach')}
   if(ev.target.id==='assistantInput'&&ev.key==='Enter'&&(ev.metaKey||ev.ctrlKey)){ev.preventDefault();return act('sendAssistant')}
 }
 if(ev.target.matches('svg [data-do]')&&['Enter',' '].includes(ev.key)){ev.preventDefault();act(ev.target.dataset.do).catch(fail)}
 if(ev.code==='Space'&&s.page==='studio'&&!modal.open&&!ev.target.closest('button,select,input,textarea,[data-do]')){ev.preventDefault();act('play')}
})
document.addEventListener('input',ev=>{
 const x=ev.target
 if(x.id==='timeline'){
   app.classList.remove('advance','enter','opening','switching')
   stop();s.follow=false
   const player=$('.player')
   app.classList.remove('advance','switching','enter');s.t=Math.min(+x.value,max(s));s.from=0;s.pins={};s.thread=''
   const tmp=document.createElement('template');tmp.innerHTML=studio(s)
   for(const sel of ['.mainbar','.tools','.scene','.clock','.ticks','.playkeys'])$(sel).replaceWith(tmp.content.querySelector(sel))
   mountCoach(s);x.style.setProperty('--progress',100*s.t/x.max+'%');bindCanvas(s);save()
 }
 if(x.id==='search'&&!ev.isComposing){s.q=x.value;s.camera=[0,0,1];render()}
 if(x.id==='sfQ'&&!ev.isComposing){s.sampleFilter.q=x.value;render()}
 if(['cbMinAge','cbMaxAge','cbEduQ','cbNote','cbTargetN','cbSeed','cbAttrKey','cbAttrVal','cbName'].includes(x.id)&&!ev.isComposing){
   const kMap={cbMinAge:'minAge',cbMaxAge:'maxAge',cbEduQ:'eduQ',cbNote:'constraintNote',cbTargetN:'targetN',cbSeed:'seed',cbAttrKey:'customAttrKey',cbAttrVal:'customAttrVal',cbName:'cohortName'}
   s.cohortBuilder[kMap[x.id]]=x.type==='number'&&x.value!==''?+x.value:x.value
   if(x.id!=='cbName'&&x.id!=='cbNote'){
     // Leave the active field mounted so the caret survives multi-digit edits.
     const tmp=document.createElement('template')
     tmp.innerHTML=samplesPage(s)
     for(const selector of ['.builderWrap .browseTop small','.builderLive','.sampleCount','.unmetInline']){
       const current=app.querySelector(selector),next=tmp.content.querySelector(selector)
       if(current&&next)current.replaceWith(next)
     }
   }
 }
 if(x.id==='assistantInput'){saveInput(s,x.value);return}
 if(x.dataset.stim&&!ev.isComposing&&x.tagName!=='SELECT'){
   const proj=normalizeProject(s.activeProject)
   const target=(proj.platformEnv.stimuli||[]).find(p=>p.post_id===x.dataset.stimId)
   if(target){
     const field=x.dataset.stim
     target[field]=x.type==='number'?(x.value===''?0:Math.max(0,+x.value)):x.value
     s.visionBackendCache=null
     syncProjectFromPlatformEnv(proj);syncActiveProject();save()
     refreshLiveFeedInPlace()
   }
   return
 }
 if(x.dataset.cmtField&&!ev.isComposing){
   const proj=normalizeProject(s.activeProject)
   const target=(proj.platformEnv.stimuli||[]).find(p=>p.post_id===x.dataset.stimId)
   const ci=Number(x.dataset.cmtIdx)
   if(target?.comments?.[ci]){
     target.comments[ci][x.dataset.cmtField]=x.value
     s.visionBackendCache=null
     syncProjectFromPlatformEnv(proj);syncActiveProject();save()
     refreshLiveFeedInPlace()
   }
   return
 }
 if(x.id==='harnessMaxCalls'&&!ev.isComposing){
   const proj=normalizeProject(s.activeProject)
   proj.harness.max_llm_calls=Math.max(100,+x.value||2000)
   syncActiveProject();save();return
 }
 if(x.id==='harnessSeeds'&&!ev.isComposing){
   const proj=normalizeProject(s.activeProject)
   const parsed=x.value.split(/[,，\s]+/).map(n=>Number(n)).filter(n=>Number.isInteger(n)&&n>=0)
   if(parsed.length)proj.harness.seeds=parsed
   syncActiveProject();save();return
 }
 if(x.dataset.intCfg&&!ev.isComposing){
   const proj=normalizeProject(s.activeProject)
   proj.interactionConfig=proj.interactionConfig||{}
   proj.interactionConfig[x.dataset.intCfg]=x.type==='number'?Math.max(1,+x.value||2):x.value
   syncActiveProject();save();return
 }
 if(x.dataset.facName!=null&&!ev.isComposing){
   const proj=normalizeProject(s.activeProject)
   const fi=Number(x.dataset.facName)
   if(proj.factors?.[fi]){
     proj.factors[fi].name=x.value
     syncActiveProject();save()
   }
   return
 }
 if(x.dataset.facLevel!=null&&!ev.isComposing){
   const proj=normalizeProject(s.activeProject)
   const [fi,li]=x.dataset.facLevel.split(':').map(Number)
   if(proj.factors?.[fi]?.levels){
     proj.factors[fi].levels[li]=x.value
     syncActiveProject();save()
   }
   return
 }
 if(x.dataset.condLabel!=null&&!ev.isComposing){
   const proj=normalizeProject(s.activeProject)
   const ci=Number(x.dataset.condLabel)
   if(proj.conditions?.[ci]){proj.conditions[ci].label=x.value;syncActiveProject();save()}
   return
 }
 if(x.dataset.condStep!=null&&!ev.isComposing){
   const proj=normalizeProject(s.activeProject)
   const ci=Number(x.dataset.condStep)
   if(proj.conditions?.[ci]){proj.conditions[ci].injectStep=x.value===''?null:Math.max(0,+x.value);syncActiveProject();save()}
   return
 }
 if(x.dataset.condStim!=null&&!ev.isComposing){
   const proj=normalizeProject(s.activeProject)
   const ci=Number(x.dataset.condStim)
   if(proj.conditions?.[ci]){proj.conditions[ci].stimulus=x.value;syncActiveProject();save()}
   return
 }
 if(x.dataset.proj&&!ev.isComposing&&x.tagName!=='SELECT'){
   const key=x.dataset.proj
   const val=(x.type==='number'||x.type==='range')?(x.value===''?'':+x.value):x.value
   s.activeProject[key]=val
   if(key==='researchIdea'&&!s.activeProject.topic)s.activeProject.topic=String(val).slice(0,80)
   s.activeProject.provenance[key]='researcher'
   s.visionBackendCache=null
   syncActiveProject();save()
   if(s.page==='design'&&s.section===2){
     refreshLiveFeedInPlace()
     if(x.type==='range'){const b=x.closest('label')?.querySelector('span b');if(b)b.textContent=x.value}
     return
   }
   const bp=$('#draftInfo');if(bp){
     const tmp=document.createElement('template');tmp.innerHTML=work(s,false,true)
     bp.replaceWith(tmp.content.firstElementChild)
   }
   if(key==='title'&&$('#coach .cut'))$('#coach .cut').textContent=x.value
   if(x.type==='range'){const b=x.closest('label')?.querySelector('span b');if(b)b.textContent=x.value}
 }
})
document.addEventListener('change',async ev=>{
 const x=ev.target
 try{
   if(x.id==='valBenchmarkFile'&&x.files.length){
     const file=x.files[0]
     if(file.size>2097152)throw Error('基准文件上限 2 MiB')
     s.externalBenchmark=parseBenchmarkFile(file.name,await file.text())
     toast('已载入外部实证基线：'+file.name+'（'+s.externalBenchmark.rows.length+' 行）')
     return render(true)
   }
   if(x.dataset.facName!=null||x.dataset.facLevel!=null){
     const proj=normalizeProject(s.activeProject)
     proj.conditions=generateFactorialConditions(proj.factors,proj.conditions)
     syncActiveProject();save();return render(true)
   }
   if(x.dataset.condToggle!=null){
     const proj=normalizeProject(s.activeProject)
     const ci=Number(x.dataset.condToggle)
     if(proj.conditions?.[ci]){
       proj.conditions[ci].enabled=x.checked
       syncActiveProject();save();return render(true)
     }
   }
   if(x.dataset.temporal){
     const proj=normalizeProject(s.activeProject)
     proj.temporal=proj.temporal||{}
     proj.temporal[x.dataset.temporal]=x.value
     syncActiveProject();save();return render(true)
   }
   if(x.dataset.temporalChk){
     const proj=normalizeProject(s.activeProject)
     proj.temporal=proj.temporal||{}
     proj.temporal[x.dataset.temporalChk]=x.checked
     syncActiveProject();save();return render(true)
   }
   if(x.dataset.cue){
     const proj=normalizeProject(s.activeProject)
     proj.platformEnv.cues[x.dataset.cue]=x.checked
     s.visionBackendCache=null
     syncActiveProject();save()
     return render(true)
   }
   if(x.dataset.stimChk){
     const proj=normalizeProject(s.activeProject)
     const target=(proj.platformEnv.stimuli||[]).find(p=>p.post_id===x.dataset.stimId)
     if(target){
       target[x.dataset.stimChk]=x.checked
       s.visionBackendCache=null
       syncProjectFromPlatformEnv(proj);syncActiveProject();save()
       return render(true)
     }
   }
   if(x.dataset.stim&&x.tagName==='SELECT'){
     const proj=normalizeProject(s.activeProject)
     const target=(proj.platformEnv.stimuli||[]).find(p=>p.post_id===x.dataset.stimId)
     if(target){
       const field=x.dataset.stim
       target[field]=field==='is_intervention'?(x.value==='true'):x.value
       if(field==='is_intervention'&&target.is_intervention&&!target.inject_step){
         target.inject_step=proj.intervention_step||4
       }
       s.visionBackendCache=null
       syncProjectFromPlatformEnv(proj);syncActiveProject();save()
       return render(true)
     }
   }
   if(x.id==='plPreviewStep'){
     s.platformPreviewStep=+x.value
     s.visionBackendCache=null
     render(true)
     if(s.platformSubTab==='vision')fetchVisionPreview()
     return
   }
   if(x.id==='visionAgentSelect'){
     s.visionAgentId=x.value
     s.visionBackendCache=null
     render(true);fetchVisionPreview();return
   }
   if(x.id==='scaleFile')return uploadScale(x)
   if(x.id==='rememberUpload'){s.rememberUpload=x.checked;return}
   if(x.dataset.rememberScale){
     const sc=availableScales(s.activeProject,s.savedScales).find(sc=>sc.id===x.dataset.rememberScale)
     if(!sc)return
     if(commitScale(()=>{
       const rest=s.savedScales.filter(y=>y.id!==sc.id)
       s.savedScales=x.checked?[sc,...rest]:rest
     })){
       toast(x.checked?'已记住，其他项目可直接选用':'已从常用量表中移除，已使用的项目保留副本')
       render(true)
     }
     return
   }
   if(x.id==='timeline'||x.id==='cutoff')return seek(+x.value)
   if(['sfGender','sfAge'].includes(x.id)){
     s.sampleFilter[x.id==='sfGender'?'gender':'age']=x.value
     return render(false)
   }
   if(['cbGender','cbMethod'].includes(x.id)){
     s.cohortBuilder[x.id==='cbGender'?'gender':'method']=x.value
     return render(false)
   }
   if(x.dataset.cbSrc){
     const sid=x.dataset.cbSrc,cur=new Set(s.cohortBuilder.sources||[])
     if(x.checked)cur.add(sid);else cur.delete(sid)
     s.cohortBuilder.sources=[...cur]
     return render(false)
   }
   if(x.id==='cbImportFile'&&x.files.length){
     const file=x.files[0]
     if(file.size>2097152)throw Error('文件上限 2 MiB')
     const d=parseDataset(file.name,await file.text())
     const rows=d.preview.map(row=>Object.fromEntries(d.headers.map((h,i)=>[h,String(row[i]??'').trim()])))
     s.customImportedPeople=rows.map((r,i)=>({
       user_id:r.user_id||`IMP-${String(i+1).padStart(3,'0')}`,
       name:r.name||r.user_id||`导入样本 ${i+1}`,
       source_id:'custom_import',source_name:`导入文件（${file.name}）`,
       method_type:'survey',method_label:'研究者导入',
       gender:r.gender||r['性别']||null,age:r.age||r['年龄']||null,
       education:r.education||r['受教育程度']||null,employment:r.employment||null,
       role:r.role||'普通成员',leader:false,demographic:r,profile:r.profile||'',
       initial_item_scores:{},initial_item_descriptions:{},
       provenance_note:`由研究者于本次会话导入自 ${file.name}（保留原始缺失值）。`
     }))
     s.cohortBuilder.useImported=true
     toast('已导入 '+s.customImportedPeople.length+' 条研究者自有样本')
     return render(false)
   }
   if(x.id==='pathId'){s.pathId=x.value;s.eventId='';s.paths='event';return render(false)}
   if(['layer','filter','metric','uid','from','item','group','colorMode','scaleItem'].includes(x.id)){
     s[x.id]=['from','group'].includes(x.id)?+x.value:x.value
     if(x.id==='group'){s.eventId='';s.thread='';return render(false,'switching')}
     return render()
   }
   if(x.id==='chkSupp4'){
     s.activeProject.use_supplemental_4=x.checked
     s.activeProject.provenance.use_supplemental_4='researcher'
     syncActiveProject();save();return render(true)
   }
   if(x.id==='rtUnified'){
     captureRuntime();runtimeDraft.unifiedMode=x.checked
     return showRuntime()
   }
   if(x.id==='pickSavedCohort'&&x.value){
     return act('useSavedCohort:'+encodeURIComponent(x.value))
   }
   if(x.dataset.proj){
     if(x.tagName!=='SELECT'&&!['number','range'].includes(x.type))return
     const key=x.dataset.proj
     if(x.tagName==='SELECT'){
       s.activeProject[key]=x.value==='true'?true:x.value==='false'?false:x.value
     }else if(x.type==='number'||x.type==='range'){
       s.activeProject[key]=+x.value
     }
     s.activeProject.provenance[key]='researcher'
     normalizeProject(s.activeProject);syncActiveProject();save()
     if(x.type==='number'){
       // Keep the button under the pointer mounted while a numeric input loses focus.
       const tmp=document.createElement('template');tmp.innerHTML=work(s)
       for(const field of app.querySelectorAll('input[type="number"][data-proj]')){
         const next=tmp.content.querySelector('input[data-proj="'+field.dataset.proj+'"]')
         if(next){field.value=next.value;field.max=next.max;field.min=next.min}
       }
       const dates=$('#measureDates'),nextDates=tmp.content.querySelector('#measureDates')
       if(dates&&nextDates)dates.textContent=nextDates.textContent
       const bp=$('#draftInfo'),nextBp=tmp.content.querySelector('#draftInfo')
       if(bp&&nextBp)bp.replaceWith(nextBp)
       return
     }
     return render(true)
   }
   if(x.id==='files'){
     const cat=await api.catalog().catch(()=>fetch('socialsim/catalog.json').then(r=>r.json()))
     const run=await parseRunFiles(x.files,cat)
     if(modal.open)connect([checked(run,'imported')])
   }
 }catch(err){fail(err)}
})
document.addEventListener('pointerover',ev=>{
 const tip=$('#tipChart')
 if(tip)tip.textContent=ev.target.dataset.hint||'点击数据点查看证据'
})
modal.addEventListener('close',()=>{if(!modal.open)modal.replaceChildren()})
const compact=matchMedia('(max-width:1023px)')
compact.addEventListener('change',ev=>{
 if(ev.matches&&['design','samples'].includes(s.page)&&s.coachOpen){s.coachOpen=false;render(true)}
})
window.addEventListener('hashchange',route)
restoreInitialExperiment()
fetchHistoricalCases()
fetchSamplePools()
fetchScalesCatalog()
fetchRuntimeStatus()
route()
