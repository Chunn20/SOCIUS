import {e,btn,ib,icon} from './ui.mjs'
import {group,metrics,person,frame,code,data,nav} from './core.mjs'
import {done} from './frames.mjs'
import {STAGES} from './work.mjs'
import {FIELD_LABELS,PARADIGMS,DEMO_DIALOGUES,processAssistantTurn,answerContextualQuestion,normalizeProject,auditExperimentDesign} from './projects.mjs'
import {observation,metricRead,evidenceLinks} from './insights.mjs'

// Optional extension seam for future external/local LLM provider (not invoked in local rule mode)
let externalProvider=null
export function setAssistantProvider(fn){externalProvider=typeof fn==='function'?fn:null}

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
 return {
  title:'实验设计核查',
  text:list.length
   ? list.map(a=>'• 第 '+(a.stage+1)+' 步 · '+a.text).join('\n')
   : '当前基础设计检查通过。请再确认实验组与对照组仅改变了计划中的自变量，且保留共同测量时间点。',
  links:[...new Set(list.map(a=>a.stage))].map(i=>['section:'+i,STAGES[i][0]])
 }
}
const prompts=[
 ['从研究构想开始，或直接配置','您可以用自然语言描述想比较的条件（例如点击下方示例），也可以不填写研究假设，直接选择实验类型进入配置。'],
 ['样本在各实验组之间是否可比？','各组默认共享同一批数字人口与初始社交关系。先确认目标人数，再决定对全体还是仅对目标群体施测。'],
 ['只改变一个平台要素，其余保持一致','您可以将「点赞数量可见性」直接设为实验变量，并在「实验条件对照」与「智能体输入检查」中核对模型实际收到的内容。'],
 ['对齐实验流程与干预窗口','确认总互动轮次、干预投放时机与阅读方式。自主浏览更贴近真实平台，强制阅读便于检验信息内容本身的效果。'],
 ['所选指标能否回答研究问题？','可以选用内置量表或上传您自己的量表。除态度量表外，转发、评论与实际浏览行为都会自动记录。'],
 ['运行与导出前的最后核对','确认核心研究设计、模拟机制与高级技术参数的生效值。未采纳的助手建议不会写入最终配置。']
]
function guidance(s){
 if(s.page==='design'){
   const [title,text]=prompts[s.section]||prompts[0]
   return {title,text,links:[]}
 }
 if(running(s)){
   if(s.page==='analysis')return {title:'核对结果与边界',text:'可以按成员重算差异、检查具体指标，或把您的解释保存为批注写入报告。',links:[]}
   const f=frame(s),u=person(f,s.uid)
   const acts=done(f).filter(x=>x.user_id===s.uid)
   return {title:`${u.name} · ${group(s.runs[s.group])}`,text:`第 ${s.t} 轮记录了 ${data(f,'shown',s.uid).length} 次推荐曝光、${data(f,'browse',s.uid).length} 次已浏览和 ${acts.length} 次已执行互动。`,
   links:[['observe:'+code(s.uid),'追踪该成员'],...(s.runs.length>1?[['crossAgent','跨组对照']]:[])]}
 }
 if(s.page==='samples')return {title:'确定研究人群边界',text:'筛选并保存目标样本后，可一键带入实验设计，各实验组将使用同一批成员作为起点。',links:[['go:design','返回实验设计']]}
 return {title:'人智协同研究助手',text:'需要构建新实验时，可先新建设计并用自然语言讨论方案；需要核对已有归档时，可直接进入模拟回放。',links:[['newProject','新建实验设计']]}
}
const name=k=>FIELD_LABELS[k]||k
const show=v=>PARADIGMS.find(x=>x.id===v)?.name||({
 individual:'独立刺激与反应',sequential:'连续信息接触',interaction:'受控社会互动',community:'动态社区演化',
 single:'单一实验情境',single_factor:'单因素多水平',factorial:'多因素交叉设计',custom:'自定义条件组合',
 parallel_twin:'同一数字人口的平行模拟',between:'组间设计',within:'组内设计',mixed:'混合设计',
 show_likes:'点赞数量可见性',intervention_post:'定时信息干预',none:'无外部操纵',
 pool_jiangxi:'公共事件脱敏样本',pool_cfps:'青年人口样本',
 job_likert_22:'就业与工作心态量表',dibao_likert_13:'公共议题主量表',
 true:'开启',false:'关闭',llm:'大模型语义重排',baseline:'多因素加权推荐'
})[v]||String(v??'未设置')

function suggest(s,text){
 const p=s.activeProject,test=structuredClone(p)
 const {questions,designBrief}=processAssistantTurn(text,test,s.samplePools)
 const fields={}
 let roster=false
 for(const k of Object.keys(FIELD_LABELS)){
   if(test[k]===p[k])continue
   if(k==='cohortSource'&&(p.people?.length||p.cohortMeta)){roster=true;continue}
   fields[k]={value:p[k],next:test[k],prov:p.provenance[k]||'system'}
 }
 const n=Object.keys(fields).length
 if(n)p.assistantProposal=fields
 return {
  title:n?`已整理结构化实验建议（${n} 项待确认）`:'未识别到新的参数改动',
  text:(n?'请审阅下方设计要点与参数差异；在您点击采纳前，现有草稿不会被修改。':'您可以描述研究变量、对比条件或模拟轮次（例如点击上方「点赞可见性示例」），或直接提出方法问题。')
   +(roster?' 当前已固定研究名单，请前往「参与人群与样本」手动调整。':'')
   +(questions.length?'\n\n待确认问题：'+questions[0]:''),
  designBrief:designBrief||null,
  links:designBrief?[['section:2','前往平台环境查看对照']]:[]
 }
}
function apply(s,field,toast){
 const p=s.activeProject,proposal=p.assistantProposal||{},test=structuredClone(p),fields={}
 for(const [k,change] of Object.entries(proposal)){
   if(field&&k!==field)continue
   if(p[k]!==change.value||k==='cohortSource'&&(p.people?.length||p.cohortMeta))return toast('方案已手动调整，请重新生成建议')
   fields[k]={...change,source:p.peopleSource,prov:p.provenance[k]||'system'}
   test[k]=change.next
 }
 normalizeProject(test)
 if(Object.keys(FIELD_LABELS).some(k=>k!=='manipulatedVariable'&&test[k]!==(fields[k]?fields[k].next:p[k])))return toast('部分参数存在联动约束，请点击「全部采纳」或手动调整')
 for(const [k,change] of Object.entries(fields)){
   p[k]=change.next;p.provenance[k]='researcher';delete proposal[k]
   if(k==='cohortSource')p.peopleSource=show(change.next)
   if(k==='paradigm'&&change.next==='platform_cue')p.manipulatedVariable='show_likes'
 }
 if(Object.keys(fields).length)p.undoStack.push({fields,at:new Date().toISOString()})
 toast('已采纳 '+Object.keys(fields).length+' 项建议（随时可撤销）')
}
function response(s,text,intent){
 if(s.page==='design'){
   if(intent==='audit'||/自检|检查|缺什么|缺少|核查方案/.test(text))return audit(s)
   const ctxAnswer=answerContextualQuestion(text,s.activeProject)
   if(ctxAnswer)return ctxAnswer
   if(intent==='guide')return guidance(s)
   if(/如何|怎么|为什么|[？?]$/.test(text)&&!/(我想研究|希望比较|对比|对照|隐藏点赞|跑\d+步|\d+名)/.test(text))return guidance(s)
   return suggest(s,text)
 }
 if(running(s)){
   if(intent==='metric')return metricRead(s)
   if(intent==='contrast'||/人数|几人|多少人|参与面|个体差异|换个口径/.test(text)){
     const o=observation(s)
     return o.alternate?{title:'按成员口径核对',text:o.alternate,links:o.links}:o
   }
   if(/对照|比较|结论|差异|发现/.test(text))return observation(s)
   if(intent==='limit'||/反例|局限|因果|为什么|解释/.test(text)){
     const o=observation(s)
     return {title:'局限与边界提醒',text:o.ask+' 请同时核对分母、缺失值比例与活跃成员构成；单次模拟不能直接推断现实因果。',links:o.links}
   }
   const available=Object.keys(metrics).filter(k=>s.historicalMeta?.case_id!=='employment'||!['check','see','sent','ref','claim'].includes(k))
   const match=available.find(k=>metrics[k][0].includes(text)||text.includes(metrics[k][0]))||
    available.find(k=>metrics[k][0].length>=2&&text.includes(metrics[k][0].slice(-2)))
   if(match)return metricRead(s,match)
   if(s.page==='analysis')return {title:'可核对的问题',text:'当前支持本地记录检索与规则比较。可输入“比较两组”“有多少人”或“看看点赞”，也可直接保存您的研究批注。'}
 }
 return guidance(s)
}
const context=s=>nav.find(n=>n[0]===s.page)?.[1]+(s.page==='design'?' · '+STAGES[s.section][0]:running(s)?' · 第 '+s.t+' 轮':'')
function message(o){
 const brief=o.designBrief?`<div class="coachBrief">
  <div><b>候选自变量：</b>${e(o.designBrief.candidateIV)}</div>
  <div><b>实验条件：</b>${e(o.designBrief.arms)}</div>
  <div><b>控制条件：</b>${e(o.designBrief.controlledVars)}</div>
  <div><b>建议观测：</b>${e(o.designBrief.suggestedMeasures)}</div>
  <div><b>待您决定：</b>${e(o.designBrief.openDecisions)}</div>
 </div>`:''
 return `<b>${e(o.title)}</b><p>${e(o.text)}</p>${brief}${o.ask?`<p>${e(o.ask)}</p>`:''}<div class="row wrap">${evidenceLinks(o.links||[])}</div>`
}
function proposals(p){
 const pairs=Object.entries(p.assistantProposal||{})
 return !pairs.length?'':`<div class="proposal"><div class="spread"><b>待研究者确认 · ${pairs.length} 项</b>${btn('dismissAdvice','暂不采纳','x','quiet')}</div>
 ${pairs.map(([k,x])=>`<div class="spread"><div><small>${e(name(k))}</small><br>${e(show(x.value))} → <strong>${e(show(x.next))}</strong></div>${btn('adopt:'+k,'采纳','check','link')}</div>`).join('')}
 ${btn('adopt','全部采纳','check','btn primary')}</div>`
}
const panel=()=>document.getElementById('coach')
export function mounted(s){return s.page!=='brand'&&(s.coachOpen??(s.page==='design'&&s.section!==2&&s.activeProject.collabMode!=='manual'))}
export function mountCoach(s,scroll=false){
 const el=panel(),opened=mounted(s),design=s.page==='design',run=running(s)
 if(s.page!=='brand'&&s.coachOpen!=null)try{sessionStorage.setItem('socius.coach.open',String(opened))}catch{}
 el.hidden=!opened
 document.body.classList.toggle('withCoach',opened)
 if(!opened){el.replaceChildren();return}
 const p=s.activeProject,h=thread(s),t=horizon(s)
 const choices=design
  ? [['audit','检查设计缺陷'],['q_likes_rec','隐藏点赞影响推荐吗？'],['q_ctrl','为何设对照组？'],['q_read','自主与强制阅读区别']]
  : run?[['contrast','按成员核对'],['metric','当前指标'],['limit','查找局限']]:[['guide','使用建议']]
 const history=h.log.filter(m=>m.t<=t)
 const log=el.querySelector('#chatLog'),pos=log?.scrollTop
 const prev=el.querySelector('textarea'),draft=h.draftT>t?'':h.draft
 const same=el.dataset.key===key(s)&&el.dataset.page===s.page
 const changedStep=design&&el.dataset.stage!==String(s.section)
 el.dataset.stage=s.section
 const footer=same&&prev?.value===draft?prev.parentElement:null
 const head=`<div class="coachHead"><div class="spread"><b>${icon('ai')} 研究协同助手</b><div class="row">${design?btn('blueprint','实验蓝图','layers','quiet'):s.page!=='studio'?'':ib('moveCoach','切换停靠侧','right')}${ib('coach','收起助手','x')}</div></div>
 <small>${e(context(s))} · ${externalProvider?'已接入语言模型':'本地规则与配置分析（未调用大模型）'}</small>
 <div class="cut">${e(run?s.name:p.title)}</div></div>`
 const inner=`${head}<div class="scroll" id="chatLog">
 <section class="coachGuide">${message(guidance(s))}</section>
 ${design?`<div class="row wrap coachModes">${['stepwise','full','manual'].map((m,i)=>btn('collabMode:'+m,['逐步建议','完整解析','独立手动'][i],'',p.collabMode===m?'active':'')).join('')}</div>
 <div class="row wrap" style="gap:6px;margin-top:4px">${DEMO_DIALOGUES.map(d=>btn('runDemoDialogue:'+d.id,d.badge+'示例','edit','link')).join('')}</div>`:''}
 ${history.map(m=>`<article><small>${e(m.context)}</small><p class="human">${e(m.q)}</p>${message(m.reply)}${run?btn('writeInsight:'+h.log.indexOf(m),'改写为批注','edit','link'):''}</article>`).join('')}
 ${design?proposals(p):''}
 ${notes(s).map(n=>`<article><div class="spread"><small>研究批注 · ${e(n.context)}</small>${ib('deleteNote:'+n.id,'删除批注','x')}</div><p>${e(n.text)}</p></article>`).join('')}
 </div>
 <div class="coachChoices row wrap">${choices.map(([i,l])=>btn('ask:'+i,l,'','')).join('')}</div>`
 if(footer){while(el.firstChild!==footer)el.firstChild.remove();footer.insertAdjacentHTML('beforebegin',inner)}
 else el.innerHTML=inner+`<footer><textarea id="assistantInput" maxlength="1200" rows="3" aria-label="向协同助手提问或描述实验构想" placeholder="${design?'描述研究构想（如比较显示与隐藏点赞数），或直接提问':'选择上方问题、输入指标或写下批注'}">${e(draft)}</textarea>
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
   if(!d)return
   saveInput(s,d.userPrompt);box.value=d.userPrompt;return box.focus()
 }
 if(a==='adopt'||a==='dismissAdvice'){
   if(a==='adopt')apply(s,v,toast)
   else delete s.activeProject.assistantProposal
   commit();render(true);return mountCoach(s,true)
 }
 const quickMap={
  audit:'检查设计缺陷',
  guide:'当前步骤设计提示',
  q_likes_rec:'隐藏点赞数量后，推荐算法还会使用点赞数吗？',
  q_ctrl:'为什么需要设置对照组？',
  q_read:'自主浏览和强制阅读有什么区别？',
  contrast:'比较组间发现 · 按成员核对',
  limit:'解释有哪些局限？',
  metric:'当前指标如何解读？'
 }
 const text=(a==='ask'?(quickMap[v]||v):box.value).trim()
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
