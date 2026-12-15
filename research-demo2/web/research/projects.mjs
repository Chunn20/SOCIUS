import {defaults,stats,measures} from './frames.mjs'
import {groupLabel} from './studio.mjs'

export const methods=['深度访谈','问卷调查','平台大数据分析','在线实验','多智能体社会模拟']
export const samples=[
 '你最初在哪里看到这条消息？\n通报出现前后，你的判断有哪些变化？\n哪些信息影响了你参与讨论的决定？',
 '你是否阅读过相关通报？\n你是否支持及时通报并认为它一定能减少误解？\n你通常会在转发前核实来源吗？'
]
export function create(title,question=''){
 return {id:crypto.randomUUID(),title,question,questions:question?[question]:[],framework:'',sample:'',platform:'',conditions:'',measure:'',methods:[],sources:'',materials:['',''],pilots:[],runIds:[],dataset:null,results:[],reports:[],notes:'',config:{...defaults},updated:new Date().toISOString()}
}
function starter(){
 const p=create('江西公共事件 · 通报时机研究','通报发布的时间如何影响在线社区的讨论与信息核查行为？')
 Object.assign(p,{example:true,id:'jiangxi',framework:'信息不确定性与社会影响。比较不同信息到达时点下的参与和表达。',sample:'参与线上公共议题讨论的模拟青年',platform:'在线社区 · 公开帖子、评论与转发',conditions:'无通报、早期通报、晚期通报。通报全员送达，自主阅读。',measure:'逐步评论与回复、阅读、活跃人数及信息核查倾向',sources:'江西事件启发的独立合成语料，不含真实用户或通报原文。',materials:[...samples],methods:[methods[0],methods[1],methods[4]]})
 p.questions.push('阅读通报的成员是否更倾向于核查信息来源？','不同通报条件下，社区回复量如何随时间变化？')
 return p
}
const key='qingjing.research.v2'
let state
try{state=JSON.parse(localStorage.getItem(key))}catch{}
if(!state?.projects?.length)state={active:'jiangxi',projects:[starter()]}
// Persistence boundary. Durable project metadata only, no remote frames.
export const store={
 current(){return state.projects.find(x=>x.id===state.active)||state.projects[0]},
 list(){return [...state.projects].sort((a,b)=>b.updated.localeCompare(a.updated))},
 save(p){p.updated=new Date().toISOString();localStorage.setItem(key,JSON.stringify(state))},
 select(id){state.active=id;try{localStorage.setItem(key,JSON.stringify(state))}catch{}return this.current()},
 add(p){state.projects.unshift(p);state.active=p.id;this.save(p)}
}
export function pilot(text,kind){
 const lines=text.split(/\n/).map(x=>x.trim()).filter(Boolean)
 if(!lines.length)throw Error('请先输入材料，每行一题')
 return {kind,time:new Date().toISOString(),text,items:lines.map((line,i)=>{
   const hints=[]
   if(lines.indexOf(line)<i)hints.push('与前文重复，考虑合并')
   if(/一定|当然|显然|难道|是不是应该|肯定/.test(line))hints.push('可能诱导回答，尝试中性措辞')
   if(/并且|以及|同时|并认为|而且/.test(line))hints.push('可能包含两个问题，建议拆开')
   if(line.length>55)hints.push('句子较长，可拆成简短问题')
   if(!kind&&/是否|有没有|吗[?？]?$/.test(line))hints.push('可增加开放追问，例如请描述一次具体经历')
   if(kind&&/通常|经常|最近/.test(line)&&!/[周月天日]/.test(line))hints.push('建议给出明确时间范围')
   return {line,hints}
 })}
}
function csv(text){
 const rows=[];let row=[],field='',quoted=false
 for(let i=0;i<text.length;i++){
   const c=text[i]
   if(c==='"'&&quoted&&text[i+1]==='"'){field+='"';i++}
   else if(c==='"')quoted=!quoted
   else if(!quoted&&(c===','||c==='\n'||c==='\r')){
     row.push(field);field=''
     if(c!==','){if(row.some(x=>x.trim()))rows.push(row);row=[];if(c==='\r'&&text[i+1]==='\n')i++}
   }else field+=c
 }
 if(quoted)throw Error('CSV 存在未闭合的引号')
 row.push(field);if(row.some(x=>x.trim()))rows.push(row)
 return rows
}
export function parseDataset(name,raw){
 const text=raw.replace(/^\uFEFF/,'')
 let headers,rows
 if(/\.json$/i.test(name)){
   const arr=JSON.parse(text)
   if(!Array.isArray(arr)||!arr.every(r=>r&&typeof r==='object'&&!Array.isArray(r)))throw Error('JSON 须为对象数组')
   headers=[...new Set(arr.flatMap(Object.keys))]
   if(arr.length*headers.length>100000)throw Error('数据超出预览上限')
   rows=arr.map(r=>headers.map(h=>Object.hasOwn(r,h)?r[h]:null))
 }else if(/\.csv$/i.test(name)){
   const arr=csv(text);headers=arr.shift()?.map(h=>h.trim());rows=arr
 }else throw Error('请选择 CSV 或 JSON 文件')
 if(!headers?.length||!rows.length||headers.some(h=>!h.trim())||new Set(headers).size!==headers.length)throw Error('需要非空、无重复的列名及至少一行记录')
 if(headers.length>100||headers.length*rows.length>100000||rows.some(r=>r.length!==headers.length))throw Error('请检查行宽一致且不超过 100 列、10 万单元格')
 const summary=headers.map((h,i)=>{
   const col=rows.map(r=>r[i]).filter(x=>x!=null&&String(x).trim()!=='')
   const numeric=col.length&&col.every(x=>['number','string'].includes(typeof x)&&Number.isFinite(Number(x)))
   const ns=numeric?col.map(Number):[]
   return {name:h,valid:col.length,missing:rows.length-col.length,unique:new Set(col.map(x=>JSON.stringify(x))).size,
    mean:numeric?Number((ns.reduce((a,b)=>a+b,0)/ns.length).toFixed(3)):null,
    min:numeric?Math.min(...ns):null,max:numeric?Math.max(...ns):null}
 })
 return {name,headers,n:rows.length,preview:rows.slice(0,20).map(r=>r.map(v=>typeof v==='object'&&v!==null?JSON.stringify(v):v)),summary}
}
export function report(s,p){
 const lines=['# '+p.title,'## 研究问题',p.question||'待确定','## 理论框架',p.framework||'待补充','## 研究设计','方法　'+(p.methods.join('、')||'未选择'),'对象　'+p.sample,'环境　'+p.platform,'计划条件　'+p.conditions,'指标　'+p.measure,'材料来源　'+p.sources]
 for(const [i,material] of p.materials.entries())if(material)lines.push('### '+methods[i]+'材料',material)
 lines.push('## 预测试记录（本地规则检查）',...p.pilots.map(r=>methods[r.kind]+' · '+r.items.length+' 题，'+r.items.reduce((n,x)=>n+x.hints.length,0)+' 条修改建议'))
 if(p.dataset)lines.push('## 导入数据描述统计',p.dataset.name+' · '+p.dataset.n+' 行',...p.dataset.summary.map(x=>'- '+x.name+'　有效 '+x.valid+'，缺失 '+x.missing+(x.mean!=null?'，均值 '+x.mean:'')))
 if(s.runs.length){
   lines.push('## 在线社区模拟','数据来源　'+({demo:'合成演示，使用本地确定性规则，未调用模型，不是实际研究发现。',remote:'本机后端运行记录，模型结果不是真实受访者观测。',imported:'本地导入记录，来源须另行核验。'})[s.runs[0].mode],'展示截止 t'+s.t+'。人数仅统计本步至少执行一次行为的不同成员。')
   for(const [i,r] of s.runs.entries()){
     const f=r.frames.find(x=>x.step===s.t)
     lines.push('### '+groupLabel(r,i)+' · '+r.id,'来源 ID '+(r.sourceRunId||r.id)+' · seed '+(r.config.seed??'未记录')+' · '+r.config.n_users+' 人 · '+r.config.n_steps+' 步 · 通报 '+(r.release!=null?'t'+r.release:'无'))
     if(!f){lines.push('该步未提交');continue}
     lines.push(Object.entries(measures).map(([k,l])=>l+' '+stats(f)[k]).join('，'),'回查路径　'+r.id+' / t'+s.t+' / actions、exposures、state.edges')
   }
 }
 // Only include excerpts from the current sources through the displayed step.
 const ids=s.runs.map(r=>r.id)
 const excerpts=p.results.filter(x=>x.t<=s.t&&x.ids?.length===ids.length&&x.ids.every((id,i)=>id===ids[i]))
 if(excerpts.length)lines.push('## 已保存的分析摘录',...excerpts.map(x=>'- '+x.text))
 if(excerpts.length<p.results.length)lines.push('有 '+(p.results.length-excerpts.length)+' 条其他时点、其他配置或来源未确认的摘录未纳入。')
 lines.push('## 研究者笔记',p.notes||'待补充','## 局限','仅作描述性比较。没有显著性检验，不能由单次模拟推断现实因果效应。')
 return lines.join('\n\n').replaceAll('<','&lt;')
}
