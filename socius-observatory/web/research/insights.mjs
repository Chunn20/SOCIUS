import {data,group,metrics,series,person,frame,code} from './core.mjs'
import {at} from './frames.mjs'
import {btn,e,icon} from './ui.mjs'

const signed=x=>(x>0?'+':'')+x.toFixed(2)
const count=(r,end,key,start=0)=>r.frames.filter(f=>f.step>=start&&f.step<=end).reduce((n,f)=>n+data(f,key).length,0)
export function evidenceLinks(links){
 return links.map(([action,label])=>btn(action,label,'up','link')).join('')
}
export function metricRead(s,key=s.metric){
 const uid=s.page==='analysis'&&s.mode==='individual'?s.uid:null
 const rows=s.runs.map((r,i)=>({r,i,n:at(r,s.t)?series(r,s.t,key,uid).at(-1)?.sum:null})).filter(x=>x.n!=null)
 const caption=metrics[key][0]
 return {title:caption+' · '+(uid?person(frame(s),uid).name:'各组汇总'),
 text:(key==='edges'?'当步':'截至 T'+s.t+' 累计')+'，'+rows.map(({r,n})=>group(r)+' '+n).join('，')+'。'+metrics[key][1],
 ask:'数量差异是否集中在少数活跃成员身上？可沿图中数据点回查发言者。',links:rows.map(({r,i})=>['point:'+i+':'+s.t+':'+key+(uid?':uid:'+code(uid):''),group(r)])}
}
function timing(s){
 const [,early,late]=s.runs,t=s.t
 if(t<early.release)return {...metricRead(s,'check'),title:'通报前的讨论基线',ask:'先记录核查发言的基线，等两个干预组都出现通报后再比较。'}
 const a=count(early,t,'check'),b=count(late,t,'check')
 if(t<late.release)return {title:'先区分阅读和回应',text:`早通报组从 T${early.release} 至 T${t} 有 ${count(early,t,'see')} 次通报已读记录，发生 ${count(early,t,'ref')} 次通报回应。晚通报组尚未发布，不能做同等时长比较。`,
 ask:'回应包括评论、回复和转发。同一个人可以多次回应，这两项不能直接相除当作转化率。',links:[['point:1:'+t+':see','通报已读'],['point:1:'+t+':ref','通报回应']]}
 const span=t-late.release,end=early.release+span
 const x=count(early,end,'check',early.release),y=count(late,t,'check',late.release)
 const diff=x-y
 const authors=(r,last)=>new Set(r.frames.filter(f=>f.step>=r.release&&f.step<=last).flatMap(f=>data(f,'check').map(x=>x.user_id))).size
 const order=diff===0?'持平':diff>0?'早组更多':'晚组更多'
 return {title:`同样观察 ${span+1} 步，核查发言${order}${diff?' '+Math.abs(diff)+' 条':''}`,
 alternate:`等长窗口内，早组 ${x} 条核查相关发言来自 ${authors(early,end)} 位成员，晚组 ${y} 条来自 ${authors(late,t)} 位成员。按组内成员 ID 去重。再看高频发言者，判断参与面和发言强度是否同步变化。`,
 text:`截至 T${t}，早、晚两组累计有 ${a} 和 ${b} 条核查相关发言。把起点移到各组发布当步，早组 T${early.release}–T${end} 有 ${x} 条，晚组 T${late.release}–T${t} 有 ${y} 条。`,
 ask:'改变观察窗口后，差距怎样变化？两段讨论处在不同阶段，可再对照同期无通报组。关键词命中不代表认同或事实查证成功。',
 links:[[`window:1:${end}:${early.release}`,'早组 '+x+' 条'],[`window:2:${t}:${late.release}`,'晚组 '+y+' 条'],[`window:0:${end}:${early.release}`,'同期无通报 · 早'],[`window:0:${t}:${late.release}`,'同期无通报 · 晚']]}
}
function anxiety(s){
 const first=s.runs[0].frames[0].assessments?.find(a=>a.item_name?.includes('ANX01'))?.item_name
 const steps=s.runs[0].frames.filter(f=>f.step<=s.t&&f.assessments?.some(a=>a.item_name===first)).map(f=>f.step)
 const end=steps.at(-1)
 if(!first||!end)return {...metricRead(s,'talk'),ask:'还没有可配对的后测，先记录基线。'}
 const scores=(r,t)=>new Map((at(r,t)?.assessments||[]).filter(a=>a.item_name===first&&Number.isInteger(a.score)&&a.score>=1&&a.score<=5).map(a=>[a.user_id,a.score]))
 const rows=s.runs.map(r=>{
   const before=scores(r,0),after=scores(r,end)
   const d=[...after].filter(([id])=>before.has(id)).map(([id,v])=>v-before.get(id))
   return {n:d.length,down:d.filter(x=>x<0).length,v:d.reduce((a,b)=>a+b,0)/d.length}
 })
 if(rows.some(x=>!x.n))return metricRead(s,'talk')
 const [a,b,c,d]=rows.map(x=>x.v),flip=(a-b)*(c-d)<0
 const pattern=a<b&&c<d&&a<0&&c<0?'两个情境下，信息支持组的求职紧张感评分降幅都更大':a<b&&c<d?'两种求职情境下，信息支持组的紧张感评分变化都更低':a>b&&c>d?'两种求职情境下，情感支持组的紧张感评分变化都更低':'两种支持下，紧张感如何变化？'
 return {alternate:`T0 到 T${end}，ANX01 评分下降的配对成员分别为 ${rows.map((x,i)=>group(s.runs[i])+' '+x.down+'/'+x.n+' 人').join('，')}。查看同一个人在基线与后测的回答，留意均值掩盖的个体差异。`,title:flip?'换一个求职情境，两种支持的相对次序反转':pattern,
 text:`比较 T0 到 T${end} 的 ANX01 配对均值。技能不足情境下，信息支持组变化 ${signed(a)} 分、情感支持组变化 ${signed(b)} 分。岗位竞争情境下，两组分别变化 ${signed(c)} 和 ${signed(d)} 分。A–D 组有效配对人数分别为 ${rows.map(x=>x.n).join('、')}。`,
 ask:'负值表示该题评分降低。是多数人小幅下降，还是少数人大幅变化？这是单题描述，不能代替整份量表或推断现实干预效果。',
 links:s.runs.flatMap((r,i)=>[0,end].map(t=>['scaleRows:'+i+':'+t+':'+encodeURIComponent(first),'ABCD'[i]+' · T'+t]))}
}
export function observation(s){
 const id=s.runs[0]?.mode==='historical'&&s.historicalMeta?.case_id
 if(id==='jiangxi'&&s.runs.length===3)return timing(s)
 if(id==='employment'&&s.runs.length===4)return anxiety(s)
 return metricRead(s)
}
export function reading(s){
 const o=observation(s)
 return `<section class="reading"><div class="spread"><small>${icon('ai')} 研究线索　/　T${s.t} · 描述性比较</small>${btn('discuss','与助手讨论','arrow','link')}</div>
 <h2>${e(o.title)}</h2><p>${e(o.text)}</p><p class="angle">${e(o.ask)}</p><div class="row wrap">${evidenceLinks(o.links)}</div></section>`
}

