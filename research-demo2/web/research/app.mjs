import {btn,ib,e,source,pages,empty,download} from './ui.mjs'
import {at,fixtures,done,checked,labels} from './frames.mjs'
import {studio,person,groupLabel} from './studio.mjs'
import {workspace,workAction,changeField,editField,store,showAssistant} from './work.mjs'
import {createDataAPI,parseRunFiles} from '../socialsim/data.mjs'

const app=document.querySelector('#app'),modal=document.querySelector('#modal'),notice=document.querySelector('#notice'),assistant=document.querySelector('#assistant')
const api=createDataAPI({mode:'remote',baseUrl:'/api/v1'})
let p=store.current(),poll,timer,msgTimer,token=0
const s={page:'',runs:[],group:0,view:'feed',user:'u01',t:4,query:'',tab:'profile',rate:1,personal:false,playing:false,follow:false,collapsed:false,closed:false,local:false}
const current=()=>s.runs[s.group]
const frame=()=>at(current(),s.t)
const max=()=>Math.max(...s.runs.map(r=>r.frames.at(-1)?.step??0))
function toast(text){notice.textContent=text;notice.hidden=false;clearTimeout(msgTimer);msgTimer=setTimeout(()=>notice.hidden=true,3200)}
function stop(){clearTimeout(timer);s.playing=false}
function save(){
 try{store.save(p);s.unsaved=false}
 catch{s.unsaved=true;toast('本机保存失败，请先备份正在编辑的内容')}
 const status=document.getElementById('status')
 if(status)status.textContent=s.unsaved?'尚未保存':'本机保存'
}
// Store a small allowlist only. Raw logs and private config never enter the ledger.
function remember(runs){
 if(!runs.length)return
 const mode=runs[0].mode
 const groups=runs.map((r,i)=>({
   id:r.id,sourceId:r.sourceRunId||r.id,condition:groupLabel(r,i),seed:r.config.seed,
   members:r.config.n_users,steps:r.config.n_steps,plannedRelease:r.release
 }))
 const key=JSON.stringify([mode,groups.map(g=>g.id)])
 const entry={key,mode,groups,time:new Date().toISOString()}
 if(mode==='demo')entry.preset={...p.config}
 p.runHistory=[entry,...(p.runHistory||[]).filter(x=>x.key!==key)]
}
function ledger(){
 const rows=(p.runHistory||[]).map(({mode,groups,time,preset},i)=>{
   const first=groups[0]
   return `<details class="runEntry"><summary>${source(mode)} ${e(first.members)} 人 × ${e(first.steps)} 步 · ${groups.length} 组　<small>${new Date(time).toLocaleDateString('zh-CN')}</small></summary>
   ${groups.map(g=>`<p>${e(g.condition)} · 种子 ${e(g.seed??'未记录')} · ${g.plannedRelease!=null?'计划 t'+g.plannedRelease:'无通报排期记录'}<br><small>${e(g.id)}</small></p>`).join('')}
   <div class="row">${btn('manifest:'+i,'导出配置摘要','download','link')}${preset?btn('resumeDemo:'+i,'恢复此合成配置','back','link'):''}</div></details>`
 })
 return rows.length?'<section><h3>本项目打开过的配置</h3>'+rows.join('')+'</section>':''
}
function load(runs,index=0,t=0){
 remember(runs)
 stop();clearTimeout(poll);token++
 Object.assign(s,{runs,group:index,t,view:'feed',tab:'profile',user:Object.keys(at(runs[index],t)?.state.users||{})[0],follow:false,error:'',query:'',personal:false,thread:'',local:false})
 if(runs[0]?.mode==='remote')refresh(token)
}
function prepare(){
 if(p.example&&!p.attachedRun)load(fixtures(p.config),1,p.config.early)
 else load([])
}
prepare()
async function refresh(id){
 if(!s.runs.some(r=>['queued','running','initializing','analyzing'].includes(r.status))&&!s.error)return
 poll=setTimeout(async()=>{
   if(id!==token)return
   try{
     const runs=await Promise.all(s.runs.map(r=>api.getRun(r.id)))
     if(id!==token)return
     s.runs=runs.map((r,i)=>{
       if(r.frames.length<s.runs[i].frames.length)throw Error('后端快照回退')
       return remoteRun(r)
     })
     s.error=''
     if(s.follow)s.t=max()
     ensureUser()
   }catch{if(id!==token)return;s.error='连接中断，保留最后快照'}
   if(['studio','analysis'].includes(s.page))render(true)
   refresh(id)
 },5000)
}
function remoteRun(r){return r.frames.length?checked(r,'remote'):{...r,mode:'remote',release:null}}
function switchProject(id){
 stop();p=store.select(id);Object.assign(s,{stage:0,method:null,idea:'',item:null,draftConfig:null,kind:0,pending:null,metric:'comment',chat:[],assistant:false,view:'feed',collapsed:false,closed:false});prepare()
}
function go(page){
 if(location.hash==='#'+page)route()
 else location.hash=page
}
function route(){
 notice.hidden=true;stop();modal.close();s.follow=false
 s.page=Object.hasOwn(pages,location.hash.slice(1))?location.hash.slice(1):'brand'
 if(s.page==='brand')s.assistant=false
 render()
}
function render(keep=false,drag=false){
 const offsets=keep?[...app.querySelectorAll('.scroll[id]')].map(n=>[n.id,n.scrollTop]):[]
 const oldFocus=document.activeElement?.id
 if(drag){const template=document.createElement("template");template.innerHTML=studio(s,p);for(const selector of [".scene",".tools",".playkeys",".ticks"]){app.querySelector(selector).replaceWith(template.content.querySelector(selector))}}
 else app.innerHTML=s.page==='studio'&&s.runs.length?studio(s,p):workspace(s,p)
 offsets.forEach(([id,t])=>{const n=document.getElementById(id);if(n)n.scrollTop=t})
 if(keep&&oldFocus)document.getElementById(oldFocus)?.focus({preventScroll:true})
 const writing=document.activeElement?.id==='msg',draft=document.querySelector('#msg')?.value
 assistant.hidden=!s.assistant
 if(s.assistant){showAssistant(assistant,s,p);if(writing&&document.querySelector('#msg')){document.querySelector('#msg').value=draft;document.querySelector('#msg').focus()}}
 const none=document.querySelector('#noMatch')
 if(none)none.hidden=!!app.querySelector('.member:not([hidden])')
}
function open(title,body){
 if(s.playing){stop();render(true)}
 if(s.follow){s.follow=false;render(true)}
 modal.innerHTML=`<header class="spread"><h2>${e(title)}</h2>${ib('close','关闭','x')}</header>${body}`
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
}
function raw(r,x){return `<div class="row wrap">${source(r.mode)}<small>${e(r.id)} · t${x.step??x.created_step??s.t} · ${e(x.record_id||x.post_id||x.comment_id)}</small></div><pre>${e(JSON.stringify(x,null,2))}</pre>`}
function record(id,r=current()){
 const x=r.frames.filter(f=>f.step<=s.t).flatMap(f=>Object.values(f).filter(Array.isArray).flat()).find(a=>a.record_id===id)
 if(!x)return toast('未找到对应记录')
 const f=at(r,x.step)
 const src=x.source_message_id&&f.inputs.find(a=>a.user_id===x.user_id&&a.message.message_id===x.source_message_id)
 const parent=x.action==='reply'&&f.state.comments[x.target_id]
 const pid=parent?.post_id||x.post_id||(['like','repost','comment'].includes(x.action)?x.target_id:x.action==='post'?x.created_id:null)
 open('原始记录',raw(r,x)+(src?'<h3>触发消息</h3>'+raw(r,src):'')+(parent?'<h3>父评论</h3>'+raw(r,{...parent,step:f.step}):'')+(pid&&f.state.posts[pid]?'<h3>原帖 · 当步状态</h3>'+raw(r,{...f.state.posts[pid],step:f.step}):''))
}
function selectUser(id){
 if(!frame()?.state.users[id])return
 s.user=id;s.closed=false;s.tab='profile'
}
function ensureUser(){
 const users=frame()?.state.users
 if(users&&!Object.hasOwn(users,s.user))s.user=Object.keys(users)[0]
}
function seek(t,manual=true){
 if(manual){stop();s.follow=false}
 s.t=Math.max(0,Math.min(t,max()))
 s.thread=''
 ensureUser()
 render()
}
function tick(){
 clearTimeout(timer)
 if(!s.playing)return
 timer=setTimeout(()=>{
   if(s.t+1>=max())stop()
   seek(s.t+1,false)
   tick()
 },2100/s.rate)
}
let remote=[]
async function runsDialog(){
 open('运行记录','<div class="loading">读取本地记录</div>')
 let list=''
 try{
   remote=await api.listRuns()
   list=remote.map((r,i)=>btn('remote:'+i,r.label+' · '+r.status+' · t'+r.completedSteps,'studio')).join('')||empty('后端暂无已保存运行')
 }catch{list=empty('后端暂未连接，可导入兼容目录')}
 if(!modal.open)return
 open('运行记录',`<div class="stack">${ledger()}<h3>本机后端 · 只读打开</h3>${list}
 <label>导入单个运行目录（只读，≤ 80 MiB）<input id="runfiles" type="file" webkitdirectory multiple></label><small>仅读取已授权的脱敏副本。导入与后端快照不写入浏览器持久存储，刷新后需重新打开。</small>
 ${p.example?btn('fixture','返回江西合成示例','back'):btn('example','切换至江西示范项目','folder')}
 ${btn('legacy','原版平台 · 实验提交与管理','up')}</div>`)
}
async function connect(i){
 const target=remote[i],generation=token
 const set=target.experimentId?remote.filter(x=>x.experimentId===target.experimentId).sort((a,b)=>['none','early','late'].indexOf(a.groupId)-['none','early','late'].indexOf(b.groupId)):[target]
 const runs=await Promise.all(set.map(r=>api.getRun(r.id)))
 if(generation!==token||!modal.open)return
 const available=runs.map(remoteRun)
 const index=available.findIndex(r=>r.id===target.id)
 if(index<0||!available[index].frames.length)throw Error('该运行尚无已提交快照，请稍后再打开')
 load(available,index,available[index].frames.at(-1).step)
 p.attachedRun=true;p.runIds=available.map(x=>x.id);save();modal.close();go('studio')
}
async function act(command){
 const [a,...args]=command.split(':'),v=args.join(':'),n=Number(v)
 const f=frame()
 switch(a){
 case 'go':return go(v)
 case 'close':return modal.close()
 case 'legacy':return window.open('index.html','_blank','noopener')
 case 'guide':return open('操作指南','<p>选择帖子或成员检查当步记录。拖动时间条回看历史，旗标表示计划通报步。1×、2×、4× 只调整播放速度。暂停回放不会暂停后台计算。</p><p class="section">合成示例由本地规则生成。后端运行与导入记录可在“运行记录”中打开。研究助手使用预设提示。</p>')
 case 'copilot':s.assistant=!s.assistant;break
 case 'runs':return runsDialog()
 case 'manifest':{
   const {mode,groups,time,preset}=p.runHistory[n]
   return download('qingjing-run.json',JSON.stringify({project:p.id,mode,groups,time,preset},null,2))
 }
 case 'resumeDemo':{
   p.config={...p.runHistory[n].preset};s.draftConfig=null;p.example=true;p.attachedRun=false
   prepare();save();modal.close();return go('studio')
 }
 case 'remote':return connect(n)
 case 'fixture':p.attachedRun=false;save();prepare();modal.close();return go('studio')
 case 'example':switchProject('jiangxi');modal.close();return go('studio')
 case 'user':selectUser(v);render(true);document.querySelector('#inspect')?.scrollTo(0,0);document.querySelector('.member.chosen')?.scrollIntoView({block:'nearest'});return
 case 'inspect':s.closed=!s.closed;break
 case 'collapse':s.collapsed=!s.collapsed;break
 case 'view':s.view=v;s.personal=false;break
 case 'personal':s.personal=v==='mine';s.view='feed';break
 case 'tab':s.tab=v;break
 case 'local':s.local=!s.local;break
 case 'thread':s.thread=s.thread===v?'':v;break
 case 'post':{
   const x=f.state.posts[v];selectUser(x.author_id);s.thread=v;render(true)
   const all=s.runs[s.group].frames.filter(ff=>ff.step<=s.t).flatMap(ff=>done(ff)).filter(r=>r.target_id===v||r.created_id===v||f.state.comments[r.created_id]?.post_id===v)
   return open('帖子与互动证据',raw(current(),{...x,step:s.t})+'<div class="row wrap">'+all.map(r=>btn('record:'+r.record_id,'t'+r.step+' '+person(f,r.user_id).name+' · '+labels[r.action],'up','link')).join('')+'</div>')
 }
 case 'comment':{
   const x=f.state.comments[v];selectUser(x.author_id);s.thread=x.post_id;render(true)
   const event=done(at(current(),x.created_step)||f).find(a=>a.created_id===v)
   return event?record(event.record_id):open('评论',raw(current(),x))
 }
 case 'record':return record(v)
 case 'other':return record(args.slice(1).join(':'),s.runs[Number(args[0])])
 case 'neighbors':return open('社会关系 · t'+s.t,'<div class="row wrap">'+f.state.edges.filter(pair=>pair[v==='in'?1:0]===s.user).map(pair=>{const id=pair[v==='in'?0:1];return btn('jumpUser:'+id,person(f,id).name,'person')}).join('')+'</div>')
 case 'jumpUser':modal.close();selectUser(v);break
 case 'inspectGroup':s.view='feed';s.group=n;ensureUser();s.thread='';break
 case 'cutoff':case 'time':return seek(n)
 case 'step':return seek(s.t+n)
 case 'rate':s.rate=n;tick();break
 case 'follow':stop();s.follow=!s.follow;if(s.follow){s.t=max();s.thread='';ensureUser()}break
 case 'play':if(!max())return toast('只有基线快照');s.follow=false;s.playing=!s.playing;if(s.playing&&s.t===max())s.t=0;ensureUser();tick();break
 default:return workAction(a,v,s,p,ctx)
 }
 render(['thread','collapse','user','inspect','copilot','rate','play'].includes(a))
}
const ctx={save,open,render,toast,go,prepare,switchProject,seek,record,close:()=>modal.close()}
function fail(err){if(modal.open)open('无法完成操作','<p>'+e(err.message)+'</p>');else toast(err.message)}
document.addEventListener('click',event=>{const t=event.target.closest('[data-do]');if(t&&!t.disabled)act(t.dataset.do).catch(fail)})
document.addEventListener('keydown',event=>{if(event.target.matches('g[data-do],circle[data-do]')&&[' ','Enter'].includes(event.key)){event.preventDefault();act(event.target.dataset.do).catch(fail)}})
document.addEventListener('input',event=>{
 const t=event.target
 if(t.id==='timeline'){const drag=t;stop();s.follow=false;s.t=Math.min(max(),+t.value);ensureUser();s.thread='';const bar=t.closest('footer');render(false,true);bar.querySelector('strong').firstChild.textContent='t'+s.t+' ';drag.style.setProperty('--percent',100*s.t/(+t.max||1)+'%')}
 if(t.id==='idea')s.idea=t.value
 if(t.dataset.config){
   s.draftConfig={...p.config,...s.draftConfig,[t.dataset.config]:t.value}
   const c=s.draftConfig
   document.getElementById('presetLabel').textContent='合成预设 · 尚未应用'
   document.getElementById('planned').textContent=c.n+' 人 × '+c.steps+' 步　t'+c.early+' / t'+c.late
 }
 if(t.dataset.field)editField(t,s,p,ctx)
 if(t.id==='find'){
   s.query=t.value
   app.querySelectorAll('[data-search]').forEach(n=>n.hidden=!n.dataset.search.toLowerCase().includes(s.query.toLowerCase()))
   document.querySelector('#noMatch').hidden=!!app.querySelector('.member:not([hidden])')
 }
})
document.addEventListener('change',async event=>{
 const t=event.target
 try{
   if(t.id==='timeline')seek(+t.value)
   else if(t.id==='group'){s.group=+t.value;ensureUser();s.thread='';render()}
   else if(t.id==='runfiles'){
     const project=p
     const catalog=await api.catalog().catch(()=>fetch('socialsim/catalog.json').then(r=>r.json()))
     const run=await parseRunFiles(t.files,catalog)
     if(p!==project||!modal.open)return
     load([checked(run,'imported')]);p.attachedRun=true;p.runIds=[run.sourceRunId];save();modal.close();go('studio')
   }else await changeField(t,s,p,ctx)
 }catch(err){fail(err)}
})
window.addEventListener('hashchange',route)
route()
