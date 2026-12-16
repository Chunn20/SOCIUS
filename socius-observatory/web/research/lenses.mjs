import {btn,ib,icon,avatar,e,empty,tabs} from './ui.mjs'
import {labels,done} from './frames.mjs'
import {person,who,frame,group,code,evidence,primaryScale,desc} from './core.mjs'
import {ledger,routes,trace} from './observations.mjs'

const link=(i,x,text)=>btn(evidence(i,x),text,'up','link')
const matches=(r,t,id)=>ledger(r,t).filter(z=>z.x.user_id===id)
const title=(f,p)=>p.announcement_id?'官方通报':f.state.users[p.author_id]?person(f,p.author_id).name:'外部内容'
export const pathButton=p=>btn('path:'+code(p),'追踪传播','network','link')
export function material(r,p){
 return r.mechanism?.materials?.includes(p.post_id)?'干预材料':p.created_step?'社区发布':'初始材料'
}
export function sample(s){
 if(!s.historicalMeta)return
 return s.samplePools.find(p=>p.linked_case===s.historicalMeta.case_id)?.people.find(u=>u.user_id===s.uid)
}
export function inbox(s,f){
 const i=s.group,r=s.runs[i],all=matches(r,s.t,s.uid)
 const current=all.filter(z=>s.inbox==='all'||(s.inbox==='read'?z.x.browsed:s.inbox==='rec'?z.kind==='rec':z.kind!=='rec'))
 const user=person(f,s.uid)
 return `<div class="followBar spread"><div class="row">${avatar(user.idx,28)}<b>跟随 ${e(user.name)}</b><small>T${s.t} · 已读 ${all.filter(z=>z.x.browsed).length} / ${all.length} 条输入</small></div>
 ${tabs('inbox',[['all','全部'],['rec','推荐'],['social','通知与干预'],['read','已读']],s.inbox)}</div>
 ${current.map(({m,x,origin,exposure,actions,channel,kind})=>{
 const p=f.state.posts[m.post_id],sender=person(f,m.sender_id)
 return `<article class="mail ${x.browsed?'read':''} ${kind}" data-channel="${kind}">
 <div class="spread"><div class="row gap">${sender.idx<0?`<span class="stamp">${icon(kind==='broadcast'?'sound':'feed')}</span><strong>${kind==='broadcast'?'通报发布方':'外部内容池'}</strong>`:who(f,m.sender_id,32)}
 <span class="routeTag">${channel} ${kind==='rec'&&m.rank?'· #'+m.rank:''}</span>
 <small>${e(m.relation&&m.relation!=='无'?m.relation:'')}</small></div><small>${x.browsed?'已读':'未读'} · T${x.step}</small></div>
 <button class="copy" data-do="${e(evidence(i,x))}">${e(m.text||'查看输入')}</button>
 ${p&&m.comment_id?`<button class="quote" data-do="post:${code(m.post_id)}">原帖　${e(p.text.slice(0,90))}</button>`:''}
 <div class="row wrap inputs">${kind==='rec'&&r.mechanism?btn('basis:'+code(x.record_id),'推荐依据','layers','link'):''}${link(i,x,'输入记录')}${exposure?link(i,exposure,exposure.exposed?'已曝光':'未曝光'):''}${origin?link(i,origin,'T'+origin.step+' 来源动作'):''}${p?pathButton(m.post_id):''}</div>
 ${actions.length?`<div class="outcome"><small>关联动作</small>${actions.map(a=>link(i,a,(labels[a.action]||a.action)+(a.status==='executed'?'':' · 未执行'))).join('')}</div>`:''}
 </article>`
 }).join('')||empty('本步没有符合条件的输入')}
 <p class="note">按输入队列顺序展示，排除系统提示。已读来自浏览标记。关联动作按同一人的触发消息 ID 匹配。</p>`
}
export function environment(s){
 const i=s.group,r=s.runs[i],f=frame(s),m=r.mechanism,c=r.config,z=ledger(r,s.t)
 const numbers=id=>{
   const rows=z.filter(a=>a.x.user_id===id)
   return [rows.filter(a=>a.kind==='rec').length,rows.filter(a=>a.m.source==='following').length,rows.filter(a=>a.material||a.kind==='broadcast').length,rows.filter(a=>a.kind==='repost').length,rows.filter(a=>a.x.browsed).length,done(f).filter(a=>a.user_id===id).length]
 }
 const keys=['popularity','recency','interest','social']
 const u=Object.keys(f.state.users).sort((a,b)=>Number(b===s.uid)-Number(a===s.uid))
 return `<div class="mechanism"><b>${e(group(r))}　·　T${s.t}　/　${e(c.recommendation||'未记录')} </b>
 <p>${m?`每步最多 ${m.candidate_count} 条候选，选取 ${c.recommendation_count} 条推荐。排除本人及已推荐内容。${r.release?'通报单独广播，不占推荐名额。':m.materials.length?'干预帖只对具备情境状态的主体开放推荐。':''}`:'该记录没有可核实的排序配置。'}</p>
 ${m?`<div class="coeff">${['热度','时效','兴趣','关注'].map((k,j)=>`<div>${k} × ${e(m[keys[j]+'_weight']??'—')}<small>${['互动总量对数','随帖龄递减','画像与短期记忆词项匹配','是否关注作者'][j]}</small></div>`).join('')}</div>
 <p>权重取自该组归档配置。引擎先推荐、再决策和更新记忆。日志保留实际顺位，未保存候选全集与逐帖得分，无法解释单条推荐的权重贡献。</p>`:''}
 <h3>成员当步信息环境</h3><small>关注来源和干预可能与推荐重叠。已读含互动输入，剔除系统提示。点击成员跟随。</small>
 <div class="matrixScroll"><table><thead><tr>${['成员','推荐','关注来源','干预输入','转发输入','已读','执行'].map(h=>'<th>'+h+'</th>').join('')}</tr></thead>
 <tbody>${u.map(id=>`<tr class="${id===s.uid?'selected':''}"><td>${btn('observe:'+code(id),person(f,id).name,'target','link')}</td>${numbers(id).map(n=>'<td>'+n+'</td>').join('')}</tr>`).join('')}</tbody></table></div></div>`
}

export function cascade(s){
 const i=s.group,r=s.runs[i],t=s.t,f=frame(s),posts=routes(r,t)
 const p=s.pathId?f.state.posts[s.pathId]:posts[0]
 const options=posts.map(x=>`<option value="${e(x.post_id)}" ${p===x?'selected':''}>${e((x.announcement_id?'通报':material(r,x))+' · '+x.text.slice(0,38))}</option>`).join('')
 const bar=`<div class="pathTop spread"><b>帖子传播</b><select id="pathId" aria-label="追踪帖子">${!p?'<option value="">请选当步可见帖子</option>':''}${options}</select>${btn('path:','自动选帖','reset','quiet')}</div>`
 if(!p)return bar+empty('当前条件与时间步下没有这条帖子。')
 const {paths,actions}=trace(r,t,p.post_id)
 const events=paths.filter(z=>z.origin),direct=paths.filter(z=>!z.origin)
 const senders=[...new Map(events.map(z=>[z.origin.event_id,z.origin])).values()]
 const selected=senders.find(x=>x.event_id===s.eventId)||senders.find(x=>x.action==='repost')||senders[0]
 const selectedRows=selected?events.filter(z=>z.origin===selected):[]
 const reads=a=>a.filter(z=>z.x.browsed).length
 const tiles=[['推荐与广播',direct.filter(z=>['broadcast','rec'].includes(z.kind)).length],['转发输入',events.filter(z=>z.kind==='repost').length],['评论与回复输入',events.filter(z=>z.kind!=='repost').length],['原帖关联动作',actions.length]]
 const lines=senders.map(x=>({x,rows:events.filter(z=>z.origin===x)}))
 const max=Math.max(1,...lines.map(z=>z.rows.length))
 return bar+`<div class="scroll pathBody" id="cascade">
 <div class="pathSource"><div class="row">${icon('feed')}<b>${e(title(f,p))}</b><small>发布 T${p.created_step}　/　累计至 T${t}</small>${btn('post:'+code(p.post_id),'原帖记录','up','link')}</div>
 <p>${e(p.text)}</p></div>
 <div class="routeStats">${tiles.map(([k,n])=>`<div>${k}<b>${n}</b></div>`).join('')}</div>
 <div class="pathNav spread">${tabs('paths',[['event','互动接力'],['initial','直接输入'],['actions','全部行动']],s.paths)}
 <small>按记录计次 · 截至 T${t}</small></div>
 ${s.paths==='actions'?actions.map(a=>`<div class="line row">${who(f,a.user_id,24)}${link(i,a,'T'+a.step+' '+labels[a.action])}<span class="cut grow">${e(a.text)}</span></div>`).join('')||empty('暂无已执行行动'):
 s.paths==='initial'?direct.map(z=>`<div class="line row">${who(f,z.x.user_id,24)}<small>${z.channel} ${z.m.rank?'#'+z.m.rank:''}</small>${link(i,z.x,'T'+z.x.step+(z.x.browsed?' 已读':' 未读'))}${z.exposure?link(i,z.exposure,'曝光记录'):''}${z.success.map(a=>link(i,a,labels[a.action])).join('')}</div>`).join('')||empty('没有直接输入'):
 !selected?empty('尚未匹配后续收件记录。可查看直接输入和已执行行动。'):
 `<div class="river"><section><h4>发起行动　/　下步输入数</h4>
 ${lines.map(({x,rows})=>`<button class="branch ${x===selected?'chosen':''}" data-do="branch:${code(x.event_id)}"><span class="spread"><small>T${x.step}</small>${e(person(f,x.user_id).name)} <small>${e(labels[x.action])}</small><b>${rows.length}</b></span><i style="width:${rows.length/max*100}%"></i></button>`).join('')}</section>
 <section><div class="spread">${who(f,selected.user_id,27)}${link(i,selected,'T'+selected.step+' '+labels[selected.action])}</div>
 <p>${reads(selectedRows)} / ${selectedRows.length} 条已读　·　${selectedRows.reduce((a,z)=>a+z.success.length,0)} 次关联执行</p>
 <div class="branches">${selectedRows.map(z=>`<div class="leaf ${z.x.browsed?'lit':''}"><div class="row wrap">${who(f,z.x.user_id,24)}${link(i,z.x,'T'+z.x.step+(z.x.browsed?' 已读':' 未读'))}${z.success.map(a=>link(i,a,labels[a.action])).join('')}
 ${z.success.filter(a=>senders.includes(a)).map(a=>btn('branch:'+code(a.event_id),'下一跳','arrow','link')).join('')}</div></div>`).join('')}</div></section></div>`}
 <p class="note">路径仅连接同组相邻步的发送动作与已记录输入。后续行动须匹配触发消息。共读、关注和时间相邻均不足以推断传播。</p></div>`
}
export function sideBySide(s,r,i,t,u){
 const id=s.uid,f=r.frames[t],all=matches(r,t,id),ps=primaryScale(s)
 const records=k=>r.frames.slice(0,t+1).flatMap(z=>z[k].filter(x=>x.user_id===id))
 const memories=records('memories'),scores=records('assessments').filter(x=>x.item_name.includes(ps.hint))
 const m=r.mechanism
 function note(x,name){
   return x?`<details><summary>${e(name)} · T${x.step}</summary><p>${e(x.memory)}</p>${link(i,x,'核对记录')}</details>`:`<small>${name} · 暂无</small>`
 }
 if(s.parallel==='env')return `<div class="parallelDetail"><h3>${e(r.label)}</h3>${[['推荐策略',r.config.recommendation],['每步推荐上限',r.config.recommendation_count],['候选上限',m?.candidate_count],['初始关注',r.frames[0].state.edges.length],['当前关注',f.state.edges.length],['当步变更',f.relations.length],['干预帖子池',m?.materials.length],['通报日程',r.release?'T'+r.release:'无'],['反思周期',m?.memory_interval],['热度 / 时效 / 兴趣 / 关注',m?['popularity','recency','interest','social'].map(k=>m[k+'_weight']).join(' / '):null]].map(([k,v])=>`<div class="spread line"><small>${k}</small>${e(v??'未记录')}</div>`).join('')}<p>当步推荐 ${ledger(r,t).filter(z=>z.kind==='rec').length} 条，互动输入 ${ledger(r,t).filter(z=>z.origin).length} 条。</p></div>`
 const a=f.actions.filter(x=>x.user_id===id)
 return `<div class="parallelDetail">${who(f,id,28)}
 <h4>输入 · 已读 ${all.filter(z=>z.x.browsed).length} / ${all.length}</h4>
 ${all.map(z=>`<button class="slice" data-do="${e(evidence(i,z.x))}"><small>${z.channel} ${z.x.browsed?'· 已读':'· 未读'}</small><span>${e(z.m.text)}</span></button>`).join('')||'—'}
 <h4>行动 · ${a.length}</h4>${a.map(x=>link(i,x,labels[x.action]+(x.status==='executed'?'':' · 未执行'))).join(' ')||'—'}
 <h4>最近记忆</h4>${note(memories.findLast(x=>x.kind==='short'),'短期')}${note(memories.findLast(x=>x.kind==='long'),'长期')}
 <h4>${ps.short}</h4>${scores.map(x=>link(i,x,'T'+x.step+' · '+(x.score??'缺失'))).join(' ')||'<small>无施测记录</small>'}
 </div>`
}
export function trail(s){
 const r=s.runs[s.group],id=s.uid,steps=r.frames.slice(0,s.t+1).reverse()
 return `<div class="trail">${steps.map(f=>{
 const rows=matches(r,f.step,id),a=f.actions.filter(x=>x.user_id===id)
 const memories=f.memories.filter(x=>x.user_id===id)
 const tests=f.assessments.filter(x=>x.user_id===id)
 const primary=tests.find(x=>x.item_name.includes(primaryScale(s).hint))
 return `<section><div class="spread">${btn('time:'+f.step,'T'+f.step,'target','link')}<small>已读 ${rows.filter(z=>z.x.browsed).length} / ${rows.length} 输入 · ${a.filter(x=>x.status==='executed').length} 次执行</small></div>
 ${rows.map(z=>`<button class="slice" data-do="${e(evidence(s.group,z.x))}"><small>${z.channel} ${z.x.browsed?'已读':'未读'}</small><span>${e(z.m.text)}</span></button>`).join('')}
 <div class="row wrap">${a.map(x=>link(s.group,x,(labels[x.action]||x.action)+(x.status==='executed'?'':' · 未执行'))).join('')}</div>
 ${memories.map(x=>`<button class="slice" data-do="${e(evidence(s.group,x))}"><small>${x.kind==='short'?'短期记忆':'长期记忆'}</small><span>${e(x.memory)}</span></button>`).join('')}
 ${primary?link(s.group,primary,primaryScale(s).hint+' · '+(primary.score??'缺失')):tests.length?link(s.group,tests[0],'当步测评'):''}
 </section>`}).join('')}</div>`
}

// Ranking takes place before the current step's actions. Display observed
// inputs to the mechanism and subsequent totals, never a reconstructed rank.
export function contextPanel(s,id){
 const i=s.group,r=s.runs[i],f=frame(s)
 const z=ledger(r,s.t).find(z=>z.x.record_id===id&&z.kind==='rec')
 if(!z)return empty('当前步没有该推荐记录')
 const {x,m,exposure,actions}=z
 const prev=r.frames[s.t-1],before=prev?.state.posts[m.post_id],after=f.state.posts[m.post_id]
 const memory=step=>r.frames[step]?.memories.find(a=>a.kind==='short'&&a.user_id===x.user_id)
 const a=memory(s.t-1),b=memory(s.t)
 const row=(k,name)=>`<tr><td>${name}</td><td>${e(before?.[k]??'—')}</td><td>${e(after?.[k]??'—')}</td></tr>`
 return `<div class="basis"><div class="spread"><b>${e(person(f,x.user_id).name)} · T${s.t} · ${z.channel}</b><small>${e(m.strategy)}　顺位 ${e(m.rank??'未记录')}</small></div>
 <p>${e(m.text)}</p>
 <h3>推荐前的环境</h3>
 <p>${before?'帖龄 '+(s.t-before.created_step)+' 步':'前一步未见此帖'}　·　与发送者关系　${e(m.relation??'未记录')}　·　话题　${e(before?.topic||'未记录')}</p>
 ${a?`<details><summary>查看推荐前短期记忆 · T${a.step}</summary><p>${e(a.memory)}</p>${link(i,a,'记忆记录')}</details>`:'<small>前一步没有短期记忆更新日志</small>'}
 <p>引擎用画像与短期记忆中的词项匹配正文和话题。归档未保存具体匹配词、分项得分或排序理由。</p>
 <h3>输入与行动</h3><div class="row wrap">${link(i,x,x.browsed?'已读':'未读')}${exposure?link(i,exposure,exposure.exposed?'已曝光':'未曝光'):''}
 ${actions.map(a=>link(i,a,labels[a.action]+(a.status==='executed'?'':' · 未执行'))).join('')||'<small>无关联动作</small>'}</div>
 <h3>全社区帖子状态</h3>
 <table><thead><tr><th>记录</th><th>推荐前 T${s.t-1}</th><th>结步 T${s.t}</th></tr></thead><tbody>${row('likes','点赞')}${row('comment_count','评论与回复')}${row('reposts','转发')}</tbody></table>
 <small>显示累计状态。差异来自全社区，不归因于单个成员。</small>
 ${b?`<details><summary>查看当步短期记忆 · T${b.step}</summary><p>${e(b.memory)}</p>${link(i,b,'记忆记录')}</details>`:''}</div>`
}
