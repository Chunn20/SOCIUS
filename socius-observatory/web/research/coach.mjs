import {e,btn,ib,icon} from './ui.mjs'
import {group,metrics,person,frame,code,data,nav} from './core.mjs'
import {done} from './frames.mjs'
import {STAGES} from './work.mjs'
import {FIELD_LABELS,PARADIGMS,DEMO_DIALOGUES,processAssistantTurn,normalizeProject,auditExperimentDesign} from './projects.mjs'
import {observation,metricRead,evidenceLinks} from './insights.mjs'

// Local threads isolate each project / archive and respect the replay horizon.
const running=s=>['studio','analysis'].includes(s.page)&&s.runs.length&&!s.loadingExp&&!s.expError
const horizon=s=>running(s)?s.t:0
const key=s=>'socius.coach.v1.'+(running(s)?'run.'+s.id:'project.'+s.activeProject.id)
const threads=new Map()
function thread(s){
 const k=key(s)
 if(!threads.has(k)){
   let v
   try{v=JSON.parse(localStorage.getItem(k))}catch{}
   threads.set(k,v||{log:[],notes:[],draft:''})
 }
 return threads.get(k)
}
function persist(s){
 try{localStorage.setItem(key(s),JSON.stringify(thread(s)))}catch{document.querySelector('#notice').hidden=false;document.querySelector('#notice').textContent='本地存储不可用，讨论仅在本页保留'}
}
export const notes=s=>thread(s).notes.filter(n=>n.t<=horizon(s))
export function saveInput(s,text){
 Object.assign(thread(s),{draft:text,draftT:horizon(s)})
 persist(s)
}
function audit(s){
 const list=auditExperimentDesign(s.activeProject,s.samplePools).issues
 return {title:'方案自检',text:list.length?list.map(a=>'第 '+(a.stage+1)+' 步 · '+a.text).join('\n'):'基础配置检查通过。再确认组间只改变计划中的条件，并保留共同的测量时间点。',links:[...new Set(list.map(a=>a.stage))].map(i=>['section:'+i,STAGES[i][0]])}
}
const prompts=[
 ['什么变化能回答研究问题？','先写明研究对象、改变的条件和可观察的行为。若比较通报时机，可用等长窗口中的核查发言数，避免把观察时长误当作效应。'],
 ['样本在组间可比吗？','各组保留同一批成员和相同初始关系。先核对目标成员数，再决定是比较所有人还是只看目标人群。'],
 ['怎样分离平台规则的影响？','先固定初始帖子、社交关系和每步推送数，再只改变一种排序权重。记录实际浏览，避免用推荐量代替阅读量。'],
 ['如何设置公平的干预窗口？','保留无干预组，并对齐各组从发布起算的观察步数。核对材料正文、推送对象和强制阅读设置。'],
 ['测量能捕捉到变化吗？','尽量保留干预前基线与共同后测。先选主指标，明确缺失记分规则，再用行为记录检查个体分数的变化。'],
 ['预演前还有什么待确认？','检查材料、样本、量表与测量时间。结构预演只验证流程，不能用来报告实验结果。']
]
function guidance(s){
 if(s.page==='design'){
   const [title,text]=prompts[s.section]
   return {title,text,links:[]}
 }
 if(running(s)){
   if(s.page==='analysis')return {title:'一起检验解释',text:'我可以按成员重算差异、检查当前指标，或帮你找出解释的局限。只有你确认的批注会写入报告。',links:[]}
   const f=frame(s),u=person(f,s.uid)
   const acts=done(f).filter(x=>x.user_id===s.uid)
   return {title:`${u.name} · ${group(s.runs[s.group])}`,text:`T${s.t} 记录了 ${data(f,'shown',s.uid).length} 次曝光、${data(f,'browse',s.uid).length} 次浏览和 ${acts.length} 次已执行动作。沿输入记录核对内容，再看后续行为。先后出现不等于因果。`,
   links:[['observe:'+code(s.uid),'追踪该成员'],...(s.runs.length>1?[['crossAgent','跨组对照']]:[])]}
 }
 if(s.page==='samples')return {title:'先定义抽样边界',text:'核对年龄、来源和筛选条件。研究设计中的人数与固定名单是否一致？',links:[['go:design','查看当前设计']]}
 return {title:'从问题开始，还是先看证据？',text:'有研究问题时可以新建设计。想核对已有结果时，先选历史实验，再随回放查看成员的实际记录。',links:[['newProject','新建设计'],['sources','打开运行记录']]}
}
const name=k=>FIELD_LABELS[k]||k
const show=v=>PARADIGMS.find(x=>x.id===v)?.name||({pool_jiangxi:'公共事件样本',pool_cfps:'青年样本',job_likert_22:'就业量表',dibao_likert_13:'公共议题量表',true:'开启',false:'关闭',llm:'语义重排',baseline:'基线推荐'})[v]||String(v??'未设置')
function suggest(s,text){
 const p=s.activeProject,test=structuredClone(p)
 const {questions}=processAssistantTurn(text,test,s.samplePools)
 // Include dependent fields changed by normalization. Never detach an existing roster.
 const fields={}
 let roster=false
 for(const k of Object.keys(FIELD_LABELS)){
   if(test[k]===p[k])continue
   if(k==='cohortSource'&&(p.people?.length||p.cohortMeta)){roster=true;continue}
   fields[k]={value:p[k],next:test[k],prov:p.provenance[k]||'system'}
 }
 const n=Object.keys(fields).length
 if(n)p.assistantProposal=fields
 return {title:n?'已整理 '+n+' 项参数建议':'未生成新改动',
 text:(n?'请核对下方差异。采纳前不会修改草稿。':'没有识别到可变更的参数。可写“运行 16 步，每 2 步测量”。')+(roster?' 已绑定名单，请到研究对象页手动更换样本。':'')+(questions.length?'\n'+questions[0]:'')}
}
function apply(s,field,toast){
 const p=s.activeProject,proposal=p.assistantProposal||{},test=structuredClone(p),fields={}
 for(const [k,change] of Object.entries(proposal)){
   if(field&&k!==field)continue
   if(p[k]!==change.value||k==='cohortSource'&&(p.people?.length||p.cohortMeta))return toast('方案已编辑，请重新生成建议')
   fields[k]={...change,source:p.peopleSource,prov:p.provenance[k]||'system'}
   test[k]=change.next
 }
 normalizeProject(test)
 if(Object.keys(FIELD_LABELS).some(k=>test[k]!== (fields[k]?fields[k].next:p[k])))return toast('这些参数相互约束，请合并采纳或重新调整')
 for(const [k,change] of Object.entries(fields)){
   p[k]=change.next;p.provenance[k]='researcher';delete proposal[k]
   if(k==='cohortSource')p.peopleSource=show(change.next)
 }
 if(Object.keys(fields).length)p.undoStack.push({fields,at:new Date().toISOString()})
 toast('已采纳 '+Object.keys(fields).length+' 项，可撤销')
}
function response(s,text,intent){
 if(s.page==='design'){
   if(intent==='audit'||/自检|检查|缺什么|缺少/.test(text))return audit(s)
   if(intent==='guide'||/如何|怎么|为什么|[？?]/.test(text))return guidance(s)
   return suggest(s,text)
 }
 if(running(s)){
   if(intent==='metric')return metricRead(s)
   if(intent==='contrast'||/人数|几人|多少人|参与面|个体差异|换个口径/.test(text)){
     const o=observation(s)
     return o.alternate?{title:'换个口径 · 按成员核对',text:o.alternate,links:o.links}:o
   }
   if(/对照|比较|结论|差异|发现/.test(text))return observation(s)
   if(intent==='limit'||/反例|局限|因果|为什么|解释/.test(text)){
     const o=observation(s)
     return {title:'换个角度检查',text:o.ask+' 再检查分母、样本缺失和活跃成员构成。单次模拟不能证明现实因果关系。',links:o.links}
   }
   const available=Object.keys(metrics).filter(k=>s.historicalMeta?.case_id!=='employment'||!['check','see','sent','ref','claim'].includes(k))
   const match=available.find(k=>metrics[k][0].includes(text)||text.includes(metrics[k][0]))||
    available.find(k=>metrics[k][0].length>=2&&text.includes(metrics[k][0].slice(-2)))
   if(match)return metricRead(s,match)
   if(s.page==='analysis')return {title:'可核对的问题',text:'当前仅支持本地记录检索与规则比较。可以输入“比较两组”“有多少人”或“看看点赞”，也可以将自己的解释直接保存为批注。'}
 }
 return guidance(s)
}
const context=s=>nav.find(n=>n[0]===s.page)?.[1]+(s.page==='design'?' · '+STAGES[s.section][0]:running(s)?' · T'+s.t:'')
function message(o){
 return `<b>${e(o.title)}</b><p>${e(o.text)}</p>${o.ask?`<p>${e(o.ask)}</p>`:''}<div class="row wrap">${evidenceLinks(o.links||[])}</div>`
}
function proposals(p){
 const pairs=Object.entries(p.assistantProposal||{})
 return !pairs.length?'':`<div class="proposal"><div class="spread"><b>待确认 · ${pairs.length}</b>${btn('dismissAdvice','忽略','x','quiet')}</div>
 ${pairs.map(([k,x])=>`<div class="spread"><div><small>${e(name(k))}</small><br>${e(show(x.value))} → <strong>${e(show(x.next))}</strong></div>${btn('adopt:'+k,'采纳','check','link')}</div>`).join('')}
 ${btn('adopt','全部采纳','check','btn primary')}</div>`
}
const panel=()=>document.getElementById('coach')
export function mounted(s){return s.page!=='brand'&&(s.coachOpen??(s.page==='design'&&s.activeProject.collabMode!=='manual'))}
export function mountCoach(s,scroll=false){
 const el=panel(),opened=mounted(s),design=s.page==='design',run=running(s)
 if(s.page!=='brand'&&s.coachOpen!=null)try{sessionStorage.setItem('socius.coach.open',String(opened))}catch{}
 el.hidden=!opened
 document.body.classList.toggle('withCoach',opened)
 if(!opened){el.replaceChildren();return}
 const p=s.activeProject,h=thread(s),t=horizon(s)
 const choices=design?[['audit','检查方案'],['guide','设计提示']]:run?[['contrast','按成员核对'],['metric','当前指标'],['limit','找局限']]:[['guide','下一步建议']]
 const history=h.log.filter(m=>m.t<=t)
 const log=el.querySelector('#chatLog'),pos=log?.scrollTop
 const prev=el.querySelector('textarea'),draft=h.draftT>t?'':h.draft
 const same=el.dataset.key===key(s)&&el.dataset.page===s.page
 const changedStep=design&&el.dataset.stage!==String(s.section)
 el.dataset.stage=s.section
 const footer=same&&prev?.value===draft?prev.parentElement:null
 const head=`<div class="coachHead"><div class="spread"><b>${icon('ai')} 人智协同助手</b><div class="row">${design?btn('blueprint','实验蓝图','layers','quiet'):s.page!=='studio'?'':ib('moveCoach','切换停靠侧','right')}${ib('coach','收起助手','x')}</div></div>
 <small>${e(context(s))}　/　本地规则 · 未接入模型</small>
 <div class="cut">${e(run?s.name:p.title)}</div></div>`
 const inner=`${head}<div class="scroll" id="chatLog">
 <section class="coachGuide">${message(guidance(s))}</section>
 ${design?`<div class="row wrap coachModes">${['stepwise','full','manual'].map((m,i)=>btn('collabMode:'+m,['逐步建议','完整解析','手动编辑'][i],'',p.collabMode===m?'active':'')).join('')}</div>
 <div class="row wrap">${DEMO_DIALOGUES.map((d,i)=>btn('runDemoDialogue:'+d.id,['就业示例','通报示例'][i],'edit','link')).join('')}</div>`:''}
 ${history.map(m=>`<article><small>${e(m.context)}</small><p class="human">${e(m.q)}</p>${message(m.reply)}${run?btn('writeInsight:'+h.log.indexOf(m),'改写为批注','edit','link'):''}</article>`).join('')}
 ${design?proposals(p):''}
 ${notes(s).map(n=>`<article><div class="spread"><small>我的批注 · ${e(n.context)}</small>${ib('deleteNote:'+n.id,'删除批注','x')}</div><p>${e(n.text)}</p></article>`).join('')}
 </div>
 <div class="coachChoices row wrap">${choices.map(([i,l])=>btn('ask:'+i,l,'','')).join('')}</div>`
 // Reconcile around the composer so ticking the player never interrupts Chinese IME.
 if(footer){while(el.firstChild!==footer)el.firstChild.remove();footer.insertAdjacentHTML('beforebegin',inner)}
 else el.innerHTML=inner+`<footer><textarea id="assistantInput" maxlength="1200" rows="3" aria-label="给协同助手的消息" placeholder="${design?'描述参数，或输入“检查方案”':'选择上方问题、输入指标或写下批注'}">${e(draft)}</textarea>
 <div class="spread">${btn('makeNote',run?'批注到报告':'保存批注','edit','quiet')}${btn('sendAssistant','发送','arrow','btn primary','title="⌘ / Ctrl + Enter"')}</div></footer>`
 el.dataset.key=key(s);el.dataset.page=s.page
 el.classList.toggle('leftDock',s.page==='studio'&&!!s.leftDock)
 const player=s.page==='studio'&&document.querySelector('.player')
 el.style.top=design?'110px':player?(58+document.querySelector('.tools').offsetHeight)+'px':'58px'
 el.style.bottom=(player?.offsetHeight||0)+'px'
 const box=el.querySelector('#chatLog')
 box.scrollTop=scroll?box.scrollHeight:same&&!changedStep?pos||0:0
}
export function coachAction(s,a,v,{toast,render,commit}){
 const design=s.page==='design',h=thread(s),box=panel().querySelector('textarea')
 if(a==='showAdvice'){s.coachOpen=true;render(true);return mountCoach(s,true)}
 if(['coach','blueprint','discuss'].includes(a)){
   s.coachOpen=a==='discuss'||a==='coach'&&!mounted(s)
   if(a==='discuss'){s.leftDock=false;render(true);v='contrast';a='ask'}
   else return render(true)
 }
 if(a==='moveCoach'){s.leftDock=!s.leftDock;return mountCoach(s)}
 if(a==='writeInsight'){
   const m=h.log[Number(v)]
   if(!m||m.t>horizon(s))return
   if(box.value&&!confirm('用这条观察替换输入框中的文字？'))return
   box.value=m.context+' · '+m.reply.text
   saveInput(s,box.value);box.focus();box.selectionStart=box.selectionEnd=box.value.length
   return
 }
 if(a==='runDemoDialogue'){
   const d=DEMO_DIALOGUES.find(x=>x.id===v)
   if(box.value&&!confirm('用示例替换输入框中的文字？'))return
   saveInput(s,d.userPrompt);box.value=d.userPrompt;return box.focus()
 }
 if(a==='adopt'||a==='dismissAdvice'){
   if(a==='adopt')apply(s,v,toast)
   else delete s.activeProject.assistantProposal
   commit();render(true);return mountCoach(s,true)
 }
 const text=(a==='ask'?({audit:'检查方案',guide:'下一步建议',contrast:'比较组间发现 · 按成员核对',limit:'解释有哪些局限？',metric:'当前指标如何解读？'})[v]:box.value).trim()
 if(a==='deleteNote')h.notes=h.notes.filter(x=>x.id!==Number(v))
 else if(!text)return toast('请先输入问题或批注')
 else if(a==='makeNote')h.notes.push({text,context:context(s),id:Date.now(),t:horizon(s)})
 else{
   h.log.push({q:text,context:context(s),reply:response(s,text,a==='ask'?v:''),t:horizon(s)})
   if(design)commit()
 }
 if(a==='makeNote'||a==='sendAssistant'){h.draft='';h.draftT=0;box.value=''}
 persist(s);mountCoach(s,true)
}

