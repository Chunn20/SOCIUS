import {e,btn,ib,icon,source,empty,avatar,download} from './ui.mjs'
import {frame,person,group,evidence,code,desc,data,metrics,rootId,max,nav} from './core.mjs'
import {context,preset,link} from './case.mjs'
import {fixtures,validate,checked,done,at,values,labels} from './frames.mjs'
import {brand,mountBrand,unmountBrand} from './brand.mjs'
import {studio,members} from './studio.mjs'
import {bindCanvas,zoom} from './network.mjs'
import {work,buildProtocolJson,buildProtocolMd} from './work.mjs'
import {samplesPage,computeBuilderResult} from './samples.mjs'
import {analysis,exportRun} from './analytics.mjs'
import {createDataAPI,parseRunFiles} from '../socialsim/data.mjs'
import {parseDataset} from './import.mjs'
const $=sel=>document.querySelector(sel),app=$('#app'),modal=$('dialog')
const api=createDataAPI({mode:'remote',baseUrl:'/api/v1'})
const storage='socius.platform.v2',legacyStorage='qingjing.socialsim.round3.v1'
let timer,note,watch,epoch=0,histToken=0,catalog=[]
const defaultDraft=()=>({...structuredClone(preset),title:'自定义社会模拟实验 1'})
const base={id:'',name:'',runs:[],group:0,t:0,uid:'',page:'brand',tab:'profile',scope:'all',view:'feed',layer:'all',filter:'all',q:'',pins:{},camera:[0,0,1],rate:1,metric:'check',section:0,hidden:[],from:0,mode:'overview',colorMode:'score',scaleItem:'',loadingExp:false,expError:'',pendingCaseId:'',historicalCases:[],historicalMeta:null,samplePools:[],sampleSubView:'overview',sampleFilter:{source:'all',gender:'all',age:'all',q:''},inspectedAgentId:'',selectedCohortIds:[],customImportedPeople:[],savedCohorts:[],draft:defaultDraft(),cfg:defaultDraft(),cohortBuilder:{step:0,minAge:'',maxAge:'',gender:'all',eduQ:'',constraintNote:'',sources:['cfps_youth','jiangxi_anon'],useImported:false,targetN:30,method:'stratified',seed:42,customAttrKey:'',customAttrVal:'',cohortName:'自定义研究人群'}}
const s=structuredClone(base)
let db={current:'',entries:[],positions:{},savedCohorts:[]}
try{
 const raw=localStorage.getItem(storage)||localStorage.getItem(legacyStorage)
 const saved=raw?JSON.parse(raw):null
 if(saved&&typeof saved==='object'){
  const cleanEntries=(saved.entries||[]).filter(x=>x&&x.id&&x.id!=='case'&&x.c)
  const cleanCurrent=saved.current==='case'?'':(saved.current||'')
  const cleanDraft=saved.draft?.title==='江西女孩赴香港看演唱会事件'?{...saved.draft,title:'自定义社会模拟实验 1'}:saved.draft
  db={current:cleanCurrent,entries:cleanEntries,positions:saved.positions||{},savedCohorts:saved.savedCohorts||[],draft:cleanDraft}
 }
}catch{}
s.entries=db.entries
s.savedCohorts=db.savedCohorts||[]
if(db.draft)s.draft=structuredClone(db.draft)
function toast(t){clearTimeout(note);$('#notice').textContent=t;$('#notice').hidden=false;note=setTimeout(()=>$('#notice').hidden=true,3400)}
function save(){
 if(s.id&&(s.id.startsWith('historical:')||!s.temp)){
   db.current=s.id
   db.positions[s.id]=Object.fromEntries(['t','uid','group','tab','view','scope','rate','metric','mode','layer','pins','from','hidden','camera','colorMode','scaleItem'].map(k=>[k,s[k]]))
 }
 db.entries=(s.entries||[]).filter(x=>x&&x.id!=='case')
 db.draft=s.draft
 db.savedCohorts=s.savedCohorts||[]
 try{localStorage.setItem(storage,JSON.stringify(db))}catch{toast('浏览器存储不足，未保存本次更改')}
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
 const defaultMetric=historicalMeta?.case_id==='employment'?'talk':'check'
 const savedPos=(isHist||!temp)?db.positions[entry.id]:null
 const validGroup=savedPos&&Number.isInteger(savedPos.group)&&savedPos.group>=0&&savedPos.group<actualRuns.length?savedPos.group:defaultGroup
 const validUid=savedPos?.uid&&userKeys.includes(savedPos.uid)?savedPos.uid:(userKeys[0]||'u01')
 const cfg=entry.c
 const kept={
   page:s.page,historicalCases:s.historicalCases||[],samplePools:s.samplePools||[],
   savedCohorts:s.savedCohorts||db.savedCohorts||[],selectedCohortIds:s.selectedCohortIds||[],
   customImportedPeople:s.customImportedPeople||[],sampleSubView:s.sampleSubView||'overview',
   sampleFilter:s.sampleFilter||{source:'all',gender:'all',age:'all',q:''},
   inspectedAgentId:s.inspectedAgentId||'',cohortBuilder:s.cohortBuilder,
   draft:structuredClone(s.draft||db.draft||cfg)
 }
 Object.assign(s,structuredClone(base),kept,{
   id:entry.id,name:cfg.title,temp,cfg,runs:actualRuns,historicalMeta,
   t:savedPos?.t??defaultT,group:validGroup,uid:validUid,
   tab:savedPos?.tab||'profile',view:savedPos?.view||'feed',scope:savedPos?.scope||'all',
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
   if(s.page==='samples'||s.page==='home')render(true)
 }catch{}
}
async function openHistorical(caseId,targetPage='studio',opts={}){
 const myToken=++histToken
 const silent=Boolean(opts.silent)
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
 modal.close();stop();s.follow=false
 const page=location.hash.slice(1)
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
 app.innerHTML=s.page==='brand'?brand():s.page==='studio'?studio(s):s.page==='analysis'?analysis(s):s.page==='samples'?samplesPage(s):work(s)
 for(const [id,y] of offsets){const el=document.getElementById(id);if(el)el.scrollTop=y}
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
 const kindLabel=x.action?(labels[x.action]||x.action):x.item_name?'独立量表测评':x.memory?(x.kind==='short'?'短期记忆':'长期记忆'):x.message?(x.message.source==='announcement'?'官方通报广播':x.message.type==='interaction'?'互动转发输入':'信息输入'):x.delivered?'通报曝光':'记录详情'
 const mainText=x.text||x.memory||x.reason||x.message?.text||''
 const inputSource=msg?.message?(msg.message.source==='announcement'?'官方通报广播':msg.message.type==='interaction'?'粉丝转发/互动通知':msg.message.type==='system'?'系统提示':'推荐内容'):''
 open(kindLabel+' · '+group(r)+' / T'+t,`<div class="spread">${source(r.mode)}${goTime(i,t,x.user_id||x.author_id,post?.post_id)}</div>
 <div class="cardBox"><div class="spread"><div class="row gap">${avatar(Math.max(0,actor.idx),40)}<div><b>${e(actor.name)}</b><div class="metaRow"><span>${e(actor.role||'')}</span><span>·</span><span>${e(kindLabel)}</span>${x.status?`<span>· ${x.status==='executed'?'已执行':'未执行（'+e(x.status)+'）'}</span>`:''}${x.browsed!=null?`<span>· ${x.browsed?'已读':'未读'}</span>`:''}</div></div></div><time>T${t}</time></div>
 ${x.item_name?`<div class="metaRow"><b>测评题目：</b>${e(x.item_name)}　<b>评分：</b>${x.score!=null?e(x.score)+' / 5':'缺失（null）'}${x.score_description?' · '+e(x.score_description):''}</div>`:''}
 ${mainText?`<blockquote>${e(mainText)}</blockquote>`:'<p class="muted">（该动作无正文文本，如点赞或纯转发）</p>'}</div>
 ${parentComment?`<div class="cardBox"><b>回应的评论</b>（${e(person(f,parentComment.author_id).name)} · T${parentComment.created_step}）<blockquote>${e(parentComment.text)}</blockquote></div>`:''}
 ${post?`<div class="cardBox"><b>关联原帖</b>（${e(person(f,post.author_id).name)} · T${post.created_step}）<blockquote>${e(post.text)}</blockquote></div>`:''}
 ${msg?.message?`<div class="cardBox"><b>触发本次行为的输入</b>（${e(inputSource)} · 来自 ${e(person(f,msg.message.sender_id).name)} · ${msg.browsed?'已读':'未读'}）<blockquote>${e(msg.message.text||'')}</blockquote></div>`:''}
 <details class="auditJson"><summary>查看原始审计记录（JSON · ${e(id)}）</summary><pre>${e(JSON.stringify(x,null,2))}</pre>${msg?'<h4>对应输入 JSON</h4><pre>'+e(JSON.stringify(msg,null,2))+'</pre>':''}</details>`)
}
function evidenceTable(i,t,k,cumulative,individual){
 const r=s.runs[i],f=at(r,t),id=individual?s.uid:null
 if(t>s.t||!f)return
 const rows=(cumulative&&k!=='edges'?r.frames.slice(0,t+1):[f]).flatMap(z=>data(z,k,id)).reverse()
 open(group(r)+' · '+(cumulative?'截至 ':'')+'T'+t+' · '+metrics[k][0],`<div class="spread">${source(r.mode)}<b>${rows.length} 条</b>${goTime(i,t,id)}</div>
 <p>${e(metrics[k][1])}</p>${rows.map(x=>`<div class="row line">${btn('locate:'+i+':'+x.step+':'+code(x.user_id),person(f,x.user_id).name,'person','link')}
 <button class="grow logrow" data-do="${e(x.record_id?evidence(i,x):'locate:'+i+':'+x.step+':'+code(x.user_id))}"><time>T${x.step}</time><span>${e(desc(x,r.frames[x.step]))}</span>${icon('up')}</button></div>`).join('')||empty('本步没有符合条件的记录')}`)
}
function select(id){
 if(!Object.hasOwn(frame(s)?.state.users||{},id))return
 s.uid=id;s.right=false;s.wide=false;s.tab='profile'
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
 const userEntries=(s.entries||[]).filter(x=>x&&x.id!=='case')
 open('运行记录与实验切换',`<div class="stack">${histHtml?`<h3>历史真实模型实验 · 只读归档</h3>${histHtml}`:''}
 <h3>研究者本地预演草稿</h3>${userEntries.length?userEntries.map(x=>btn('open:'+x.id,x.c.title+' · '+x.c.n+' 人 · T'+x.c.early+' / T'+x.c.late,'studio','btn')).join(''):'<small class="muted">尚无本地预演草稿（可在「实验设计」中配置并预演）。</small>'}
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
   <div class="row gap wrap" style="margin-top:16px">${btn('historical:'+v,'进入模拟观察（控制室）','play','btn primary')}${btn('historicalAnalysis:'+v,'直接查看结果分析','chart','btn')}</div>`)
 }
 case 'exportProtocol':{
   if(v==='json')return download('socius-prereg-protocol.json',buildProtocolJson(s.draft),'application/json;charset=utf-8')
   return download('socius-prereg-protocol.md',buildProtocolMd(s.draft),'text/markdown;charset=utf-8')
 }
 case 'sampleView':s.sampleSubView=v;return render(false)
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
 case 'builderStep':s.cohortBuilder.step=Number(v);return render(false)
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
     s.draft.people=picked.map(u=>({
       user_id:u.user_id,name:u.name,role:u.role||'普通成员',profile:u.profile||'',
       source_id:u.source_id,initial_item_scores:u.initial_item_scores||{},
       demographic:{...(u.demographic||{}),age:Number(String(u.age??'').match(/\d+/)?.[0])||25}
     }))
     s.draft.n=picked.length
     s.draft.leaders=picked.filter(u=>u.leader).length
     s.draft.peopleSource=`${cohort.name}（${picked.length} 人 · ${cohort.methodLabel} · seed=${cohort.seed}）`
     s.draft.cohortMeta={id:cohort.id,name:cohort.name,dataVersions:cohort.dataVersions,samplingRules:cohort.samplingRules,seed:cohort.seed,memberIds:picked.map(x=>x.user_id)}
     s.section=0;save();toast('已保存并带入 '+picked.length+' 名真实智能体到实验设计');return go('design')
   }
   toast('已保存研究人群：'+cohort.name+'（'+members.length+' 人）')
   s.sampleSubView='overview';return render(false)
 }
 case 'useSavedCohort':{
   const cid=decodeURIComponent(v),cohort=(s.savedCohorts||[]).find(c=>c.id===cid)
   if(!cohort)return toast('未找到该人群')
   if(cohort.members.length<8)return toast('实验设计至少需要 8 名样本')
   const picked=cohort.members.slice(0,50)
   s.draft.people=picked.map(u=>({
     user_id:u.user_id,name:u.name,role:u.role||'普通成员',profile:u.profile||'',
     source_id:u.source_id,initial_item_scores:u.initial_item_scores||{},
     demographic:{...(u.demographic||{}),age:Number(String(u.age??'').match(/\d+/)?.[0])||25}
   }))
   s.draft.n=picked.length;s.draft.leaders=picked.filter(u=>u.leader).length
   s.draft.peopleSource=`${cohort.name}（${picked.length} 人 · ${cohort.methodLabel} · seed=${cohort.seed}）`
   s.draft.cohortMeta={id:cohort.id,name:cohort.name,dataVersions:cohort.dataVersions,samplingRules:cohort.samplingRules,seed:cohort.seed,memberIds:picked.map(x=>x.user_id)}
   s.section=0;save();toast('已带入研究人群：'+cohort.name);return go('design')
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
 case 'new':s.draft={...structuredClone(preset),title:'自定义社会模拟实验 '+(s.entries.length+1)};delete s.draft.cohortMeta;delete s.draft.people;delete s.draft.peopleSource;s.section=0;save();return go('design')
 case 'design':if(v){const found=db.entries.find(x=>x.id===v&&x.id!=='case');if(found){load(found);s.draft=structuredClone(s.cfg)}}s.section=0;save();return go('design')
 case 'section':s.section=n;return render(false)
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
 case 'view':s.view=v==='compare'&&s.runs.length<2?'feed':v;s.wide=false;return render(false,'enter')
 case 'tab':s.tab=v;return render(false)
 case 'scope':s.scope=v;s.view='feed';s.wide=false;return render(false)
 case 'user':select(decodeURIComponent(v));render();$('#inspector')?.scrollTo(0,0);$('.member.chosen')?.scrollIntoView({block:'nearest'});return
 case 'neighbors':return open(n?'粉丝':'关注',f.state.edges.filter(x=>x[n]===s.uid).map(x=>btn('neighbor:'+code(x[1-n]),person(f,x[1-n]).name,'person','link')).join('')||empty('无关系'))
 case 'neighbor':modal.close();select(decodeURIComponent(v));break
 case 'thread':s.thread=s.thread===decodeURIComponent(v)?'':decodeURIComponent(v);return render(true,s.thread?'opening':'')
 case 'notice':s.scope='notice';s.view='feed';s.wide=false;return render(false)
 case 'post':return postDialog(decodeURIComponent(v))
 case 'comment':{const x=f.state.comments[decodeURIComponent(v)];return postDialog(x.post_id,x)}
 case 'raw':return raw(n,+t,decodeURIComponent(k))
 case 'evid':case 'point':return evidenceTable(n,+t,k,a==='point',parts[3]==='person')
 case 'locate':s.group=n;s.t=+t;s.from=0;s.pins={};s.scope='all';s.view='feed';s.q='';s.filter='all';select(decodeURIComponent(k));s.tab='activity';s.thread=decodeURIComponent(parts[3]||'');s.jump=s.thread;return go('studio')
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
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-do]');if(b&&!b.disabled)act(b.dataset.do).catch(fail)})
document.addEventListener('keydown',ev=>{
 if(ev.target.matches('svg [data-do]')&&['Enter',' '].includes(ev.key)){ev.preventDefault();act(ev.target.dataset.do).catch(fail)}
 if(ev.code==='Space'&&s.page==='studio'&&!modal.open&&!ev.target.closest('button,select,input,textarea,[data-do]')){ev.preventDefault();act('play')}
})
document.addEventListener('input',ev=>{
 const x=ev.target
 if(x.id==='timeline'){
   app.classList.remove('advance','enter','opening','switching')
   stop();s.follow=false
   const player=$('.player')
   s.t=Math.min(+x.value,max(s));s.from=0;s.pins={};s.thread=''
   const tmp=document.createElement('template');tmp.innerHTML=studio(s)
   for(const sel of ['.mainbar','.tools','.scene','.clock','.ticks','.playkeys'])$(sel).replaceWith(tmp.content.querySelector(sel))
   x.style.setProperty('--progress',100*s.t/x.max+'%');bindCanvas(s);save()
 }
 if(x.id==='search'&&!ev.isComposing){s.q=x.value;s.camera=[0,0,1];render()}
 if(x.id==='sfQ'&&!ev.isComposing){s.sampleFilter.q=x.value;render()}
 if(['cbMinAge','cbMaxAge','cbEduQ','cbNote','cbTargetN','cbSeed','cbAttrKey','cbAttrVal','cbName'].includes(x.id)&&!ev.isComposing){
   const kMap={cbMinAge:'minAge',cbMaxAge:'maxAge',cbEduQ:'eduQ',cbNote:'constraintNote',cbTargetN:'targetN',cbSeed:'seed',cbAttrKey:'customAttrKey',cbAttrVal:'customAttrVal',cbName:'cohortName'}
   s.cohortBuilder[kMap[x.id]]=x.type==='number'&&x.value!==''?+x.value:x.value
   if(x.id!=='cbName'&&x.id!=='cbNote')render(true)
 }
 if(x.dataset.field){
   const key=x.dataset.field;s.draft[key]=x.type==='number'||x.type==='range'?+x.value:x.value;save()
   const el=$('#draftInfo');if(el)el.innerHTML=work(s,false,true)
   if(x.type==='range')$('#'+key+'Value').textContent=x.value
 }
})
document.addEventListener('change',async ev=>{
 const x=ev.target
 try{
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
   if(['layer','filter','metric','uid','from','item','group','colorMode','scaleItem'].includes(x.id)){
     s[x.id]=['from','group'].includes(x.id)?+x.value:x.value
     if(x.id==='group'){s.thread='';return render(false,'switching')}
     return render()
   }
   if(x.dataset.field){
     const key=x.dataset.field
     if(x.tagName==='SELECT'){
       s.draft[key]=x.value==='true'?true:x.value==='false'?false:x.value
       save();return render(false)
     }
     if(x.type==='range'||x.type==='number'||x.dataset.field==='first'){
       const temp=document.createElement('template')
       temp.innerHTML=work(s)
       for(const selector of ['.plan','.ageBars','.populationSize','.faces','.portrait','#targetCount','.seedlist','#draftInfo']){
         const preview=temp.content.querySelector(selector)
         if(preview)$(selector)?.replaceWith(preview)
       }
     }
     return
   }
   if(x.id==='files'){
     const cat=await api.catalog().catch(()=>fetch('socialsim/catalog.json').then(r=>r.json()))
     const run=await parseRunFiles(x.files,cat)
     if(modal.open)connect([checked(run,'imported')])
   }
   if(x.dataset.import&&x.files.length){
     const file=x.files[0],key=x.dataset.import
     if(file.size>1048576)throw Error('上限 1 MiB')
     const d=parseDataset(file.name,await file.text())
     if(d.n>50||key==='people'&&d.n<8)throw Error('成员 8–50 人，帖子 1–50 条')
     const rows=d.preview.map(row=>Object.fromEntries(d.headers.map((h,i)=>[h,String(row[i]??'').trim()])))
     if(key==='people'){
       if(rows.some(r=>!r.name||!Number.isInteger(+r.age)||+r.age<18||+r.age>100)||new Set(rows.map(x=>x.name)).size!==rows.length)throw Error('需提供不重复的化名与 18–100 之间的整数年龄')
       s.draft.people=rows.map(x=>({name:x.name,role:x.role||'成员',profile:x.profile||'未填写',demographic:{age:+x.age}}));s.draft.n=d.n
     }else{
       if(rows.some(x=>!x.text))throw Error('每行需包含 text 正文')
       s.draft.posts=rows.map(x=>x.text)
     }
     s.draft[key+'Source']=file.name;render();toast('已读取 '+d.n+' 行 · 仅影响设计草稿')
   }
 }catch(err){fail(err)}
})
document.addEventListener('pointerover',ev=>{
 const tip=$('#tipChart')
 if(tip)tip.textContent=ev.target.dataset.hint||'点击数据点查看证据'
})
modal.addEventListener('close',()=>{if(!modal.open)modal.replaceChildren()})
window.addEventListener('hashchange',route)
restoreInitialExperiment()
fetchHistoricalCases()
fetchSamplePools()
route()
