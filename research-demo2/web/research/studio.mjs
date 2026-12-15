import {e,icon,btn,ib,tabs,rail,dot,source,groups,colors,avatar,empty} from './ui.mjs'
import {values,at,done,stats,labels,endpoint,history,exposures,recipients} from './frames.mjs'
export const views=[['feed','社区动态','feed'],['graph','关系网络','network'],['parallel','平行实验','compare']]
export const groupLabel=(r,i)=>groups[['none','early','late'].indexOf(r.groupId)]||r.label||'当前运行'
export const paint=['#458c7c','#7faed6','#ab95d4','#d6ac69','#6e9ea8']
export function person(f,id){
 const users=f.state.users,i=Object.keys(users).indexOf(id),u=users[id]
 return {u,i,name:u?(u.name||'成员 '+String(i+1).padStart(2,'0')):id==='official'?'情况通报':'外部来源'}
}
function who(f,id,size=34){
 const {i,name,u}=person(f,id)
 return u?`<button class="row who" data-do="user:${e(id)}">${avatar(i,size)}<b>${e(name)}</b></button>`:`<b>${e(name)}</b>`
}
export function key(a){return e(a.record_id||'')}
export function graph(f,selection,big=false,local=false){
 const ids=Object.keys(f.state.users),i=ids.indexOf(selection)
 const shown=ids.slice(0,80)
 if(i>=80)shown[79]=selection
 const nodes=new Map(),edges=f.state.edges,activity=done(f).map(a=>[a.user_id,endpoint(f,a),a]).filter(x=>!['follow','unfollow'].includes(x[2].action)&&x[1])
 const near=new Set([selection])
 for(const [a,b] of [...edges,...activity])if(a===selection||b===selection){near.add(a);near.add(b)}
 const w=big?760:300,h=big?500:202
 shown.forEach((id,j)=>{
   const theta=j*2.39996+0.4,r=Math.sqrt(j/Math.max(1,shown.length-1))
   if(local&&!near.has(id))return
   nodes.set(id,[w/2+r*(w*.44)*Math.cos(theta),h/2+r*h*.41*Math.sin(theta)])
 })
 function edge([a,b,act]){
   if(!nodes.has(a)||!nodes.has(b)||a===b)return ''
   const [x,y]=nodes.get(a),[u,v]=nodes.get(b),sel=selection===a||selection===b
   const dist=Math.hypot(x-u,y-v),cut=(big?16:6)/dist
   const col=act?'#d78d37':sel?'#489684':'#c5d4dd'
   return `<path d="M${x} ${y} L${u+(x-u)*cut} ${v+(y-v)*cut}" stroke="${col}" stroke-width="${act||sel?1.65:1}" opacity="${sel?1:act?.68:.58}" ${act?'stroke-dasharray="5 3"':''} ${big?'marker-end="url(#arr)"':''} ${act?'data-do="record:'+key(act)+'"':''}><title>${e(person(f,a).name)} → ${e(person(f,b).name)} · ${act?labels[act.action]:'关注'}</title></path>`
 }
 return `<svg class="network" viewBox="0 0 ${w} ${h}" role="group" aria-label="本步关系图"><defs><marker id="arr" viewBox="0 0 8 8" markerWidth="5" markerHeight="5" refX="8" refY="4" orient="auto"><path d="M0 0L8 4L0 8" fill="#789894"/></marker></defs>
 ${edges.map(edge).join('')}${activity.map(edge).join('')}
 ${[...nodes].map(([id,[x,y]])=>{
 const {name,i}=person(f,id),sel=id===selection,size=big?13:sel?9:5+(i%3)
 return `<g transform="translate(${x} ${y})" data-do="user:${e(id)}" tabindex="0" role="button" aria-label="${e(name)}"><title>${e(name)}</title>${sel?`<circle r="${size+6}" fill="#1c826c22" stroke="#24745d"/>`:''}<circle r="${size}" fill="${sel?'#106451':paint[i%5]}" stroke="white" stroke-width="2"/>${big||sel?`<text y="${size+16}" text-anchor="middle" paint-order="stroke" stroke="white" stroke-width="4" font-size="${big?14:12}" font-weight="600" fill="#294340">${e(name)}</text>`:''}</g>`
 }).join('')}</svg>`
}
function roster(s,f){
 const users=values(f.state.users),a=done(f),active=new Set(a.map(x=>x.user_id))
 return `<aside class="roster">
 <div class="spread"><h3>社会关系</h3>${ib('view:graph','展开关系网络','expand')}</div>
 <div class="mapmini">${graph(f,s.user)}</div>${legend}
 <div class="spread rohead"><h3>模拟成员 <small>${users.length}</small></h3>${ib('collapse','收起成员列表','menu')}</div>
 <label class="search row">${icon('search')}<input id="find" placeholder="搜索姓名或编号" value="${e(s.query)}"></label>
 <div class="scroll members" id="members">${users.map((u,i)=>{
 const {name}=person(f,u.user_id),search=name+' '+u.user_id
 const event=a.find(x=>x.user_id===u.user_id)
 const word=event?labels[event.action]:exposures(f).some(x=>x.user_id===u.user_id&&x.browsed)?'浏览':'未互动'
 return `<button class="row member ${s.user===u.user_id?'chosen':''}" data-do="user:${e(u.user_id)}" data-search="${e(search)}" ${search.toLowerCase().includes(s.query.toLowerCase())?'':'hidden'}>${avatar(i,32)}<span class="grow cut">${e(name)}</span><small class="row">${dot(active.has(u.user_id)?'#469980':'#ccd4db')}${e(word)}</small></button>`
 }).join('')}<div id="noMatch" class="empty" hidden>未找到成员</div></div></aside>`
}
const legend=`<div class="legend row"><i></i>关注关系 <i></i>本步互动</div>`
function thread(s,f,p){
 const notice=!!p.announcement_id,pid=p.post_id
 const cs=values(f.state.comments).filter(x=>x.post_id===pid).sort((a,b)=>b.created_step-a.created_step)
 const expanded=s.thread===pid
 const events=done(f).filter(a=>a.target_id===pid||a.created_id===pid||cs.some(c=>c.comment_id===a.created_id))
 const current=p.created_step===s.t&&s.t>0,sel=p.author_id===s.user
 const counts=notice?recipients(f,pid):null
 function comment(c,level=0){
   const id=c.comment_id
   return `<div class="reply ${c.author_id===s.user?'byme':''}">
    ${who(f,c.author_id,23)}<button data-do="comment:${e(id)}">${e(c.text)}</button> <small>t${c.created_step}</small>
    ${level<8?cs.filter(x=>x.parent_id===id).map(x=>comment(x,level+1)).join(''):''}</div>`
 }
 const roots=cs.filter(x=>!x.parent_id||!f.state.comments[x.parent_id])
 return `<article data-post="${e(pid)}" class="post ${notice?'official':''} ${sel?'byme':''} ${current?'newpost':''}">
 <div class="spread"><div class="row">${notice?`<span class="seal">${icon('bank')}</span><b>官方通报</b>${s.runs[0].mode==='demo'?'<small>模拟文本</small>':''}`:who(f,p.author_id)}
 <small>·　t${p.created_step}</small>${current?'<span class="fresh">本步新增</span>':''}</div>${ib('post:'+pid,'帖子与互动证据','more')}</div>
 <button class="bodytext" data-do="post:${e(pid)}">${e(p.text)}</button>
 ${notice&&current?`<div class="noticeMeta row">${icon('eye')} 送达 ${counts.sent} 人　已读 ${counts.read} 人</div>`:''}
 <div class="actions row">${[['like',p.likes],['comment',p.comment_count??cs.length],['repost',p.reposts]].map(([a,v])=>{
 const inc=events.filter(r=>r.action===a||a==='comment'&&r.action==='reply').length
 return `<button title="${labels[a]}" data-do="${a==='comment'?'thread':'post'}:${e(pid)}">${icon(a)}${e(v||0)}${inc?'<small>+'+inc+'</small>':''}</button>`
 }).join('')}<span class="grow"></span>${cs.length?btn('thread:'+pid,expanded?'收起讨论':'展开讨论','down','link'):''}</div>
 ${roots.length?`<div class="replies">${roots.slice(0,expanded?undefined:2).map(c=>comment(c)).join('')}</div>`:''}</article>`
}
function feed(s,f){
 const newest=new Map()
 for(const p of values(f.state.posts))newest.set(p.post_id,p.created_step)
 for(const c of values(f.state.comments))newest.set(c.post_id,Math.max(newest.get(c.post_id),c.created_step))
 const ps=values(f.state.posts).sort((a,b)=>(b.created_step===s.t&&b.announcement_id?1:0)-(a.created_step===s.t&&a.announcement_id?1:0)||newest.get(b.post_id)-newest.get(a.post_id)||b.created_step-a.created_step)
 const u=f.state.users[s.user]
 const messages=(f.inputs||[]).filter(r=>r.user_id===s.user&&r.message.type!=='system'&&r.message.type!=='dm'&&!f.state.messages?.[r.message.event_id])
 return `<div class="spread feedHead"><h2>${s.personal?e(person(f,s.user).name)+' 的输入':'社区动态'}</h2>${tabs('personal',[['all','全部动态'],['mine','个人接触']],s.personal?'mine':'all')}</div>
 <div class="scroll streams" id="feed">${s.personal&&u?(messages.map(r=>`<article class="post"><div class="spread">${who(f,r.message.sender_id)}<small>${r.message.source==='announcement'?'通报 · ':''}${r.browsed?'已浏览':'未浏览'} · t${s.t}</small></div><button class="bodytext" data-do="record:${key(r)}">${e(r.message.text||'无正文')}</button></article>`).join('')||empty('本步无公开输入记录')):ps.map(p=>thread(s,f,p)).join('')||empty('尚无帖子')}</div>`
}
function actionObject(f,x){
 const post=f.state.posts[x.target_id]
 if(post)return post.announcement_id?'官方通报':post.text.slice(0,22)
 return f.state.users[x.target_id]?person(f,x.target_id).name:x.target_id
}
function inspector(s,f){
 const {u,i,name}=person(f,s.user)
 if(!u)return empty('在左侧选择一位成员')
 const incoming=f.state.edges.filter(x=>x[1]===s.user),out=f.state.edges.filter(x=>x[0]===s.user)
 const ex=exposures(f).filter(x=>x.user_id===s.user),a=f.actions.filter(x=>x.user_id===s.user),run=s.runs[s.group]
 const mem=history(run,s.t,s.user,'memories'),tests=history(run,s.t,s.user,'assessments')
 const rec=(x,text)=>btn('record:'+x.record_id,text,'up','link')
 const actions=a.map(x=>`<button class="event row" data-do="record:${key(x)}">${icon(({reply:'comment',post:'feed',follow:'person',unfollow:'person',dm:'comment'})[x.action]||x.action)}<span class="grow">${e(labels[x.action])}　${e(x.text||actionObject(f,x))}${x.status==='executed'?'':' · 已拒绝'}</span>${icon('up')}</button>`).join('')
 let body=''
 if(s.tab==='profile')body=`<h4>人物画像</h4><p>${e(u.profile||'暂无画像')}</p>
 <div class="spread section"><h4>信息接触</h4>${btn('personal:mine','查看输入','up','link')}</div>
 <div class="miniStats">${[['曝光',ex.length],['浏览',ex.filter(x=>x.browsed).length],['执行',a.filter(x=>x.status==='executed').length]].map(([k,v])=>`<div><b>${v}</b><small>${k}</small></div>`).join('')}</div>
 <h4>本步行动</h4>${actions||'<p>本步没有行动记录</p>'}`
 if(s.tab==='memory')body=['short','long'].map((kind,j)=>{
 const logs=mem.filter(x=>x.kind===kind).reverse()
 return `<h4>${j?'长期记忆':'短期记忆'}</h4>${logs.map(r=>`<section>${rec(r,'t'+r.step+' · 查看记录')}<p>${e(r.memory)}</p>${r.reflection?'<p>'+e(r.reflection)+'</p>':''}</section>`).join('')||empty('截至本步尚无记忆更新')}`
 }).join('')
 if(s.tab==='score')body=`<h4>独立测评 · 截至 t${s.t}</h4><small>${run.mode==='demo'?'规则示例 · 1–5 分':'按题项原始分值显示'} · 缺失不计为零</small>${[...new Set(tests.map(x=>x.item_name))].map(n=>`<section><b>${e(n)}</b><div class="row wrap">${tests.filter(x=>x.item_name===n).map(x=>rec(x,'t'+x.step+' · '+(x.score??'—'))).join('')}</div></section>`).join('')||empty('暂无测评')}`
 if(s.tab==='activity')body=`<h4>历史行动</h4>${history(run,s.t,s.user,'actions').reverse().map(x=>`<section>${rec(x,'t'+x.step+' · '+labels[x.action])}<p>${e(x.status==='executed'?x.text||actionObject(f,x):'未执行 · '+x.reason)}</p></section>`).join('')||empty('暂无记录')}`
 return `<aside class="inspector scroll" id="inspect">
 <div class="spread"><h3>成员检查器</h3>${ib('inspect','收起检查器','x')}</div>
 <div class="identity row gap">${avatar(i,54)}<div class="grow"><h2>${e(name)}</h2><small>${e(u.role)}　·　${e(u.user_id)}</small></div></div>
 <div class="row relations">${btn('neighbors:out','关注 '+out.length,null,'link')}${btn('neighbors:in','粉丝 '+incoming.length,null,'link')}<span class="grow"></span><small>t${s.t} 快照</small></div>
 <div class="inspectTabs">${tabs('tab',[['profile','概览'],['activity','行为'],['memory','记忆'],['score','测评']],s.tab)}</div>
 <div class="inside">${body}</div></aside>`
}
export function timeline(s){
 const events=s.runs.filter(r=>r.release!=null),max=Math.max(...s.runs.map(r=>r.frames.at(-1)?.step??0)),total=Math.max(max,...s.runs.map(r=>Number(r.config.n_steps)||0))
 return `<footer class="timeline row gap">
 <div class="row playkeys">${ib('step:-1','上一步','prev')}${ib('play',s.playing?'暂停回放':'播放回放',s.playing?'pause':'play','play')}${ib('step:1','下一步','next')}</div>
 <strong class="stepnum">t${s.t} <small>/ ${total}</small></strong>
 <div class="track grow"><div class="ruler">${events.map((r,i)=>`<button style="left:${100*r.release/total}%;color:${colors[i+1]}" data-do="time:${r.release}" ${r.release>max?'disabled':''}>${icon('flag')}${e(groupLabel(r,i).replace('组',''))}</button>`).join('')}</div>
 <input aria-label="已提交时间步" type="range" id="timeline" value="${s.t}" min="0" max="${total}" style="--percent:${100*s.t/(total||1)}%">
 <div class="ticks spread">${Array.from({length:total<=24?total+1:11},(_,i)=>{let t=total<=24?i:Math.round(i*total/10);return btn('time:'+t,'t'+t,'',t===s.t?'current':'',t>max?'disabled':'')}).join('')}</div></div>
 ${tabs('rate',[['1','1×'],['2','2×'],['4','4×']],String(s.rate))}
 ${btn('follow',s.follow?'跟随中':'跟随最新','target',s.follow?'btn primary':'btn')}</footer>`
}
function parallel(s){
 return `<div class="parallel scroll">${s.runs.map((r,i)=>{
 const f=at(r,s.t),u=f?.state.users[s.user],k=stats(f)
 return `<section><div class="spread"><h3 class="row">${dot(colors[i])}${e(groupLabel(r,i))}</h3>${ib('inspectGroup:'+i,'进入该组','up')}</div>
 ${!f?empty('该步尚未提交'):`<p>${r.release==null?'未设通报':s.t>=r.release?(values(f.state.posts).some(x=>x.announcement_id&&x.created_step===r.release)?'已于 t'+r.release+' 发布':'未找到计划通报'):'计划 t'+r.release+' 发布'}</p>
 <div class="compareStats">${['活跃人数','评论与回复','点赞','转发'].map((l,j)=>`<div class="spread"><span>${l}</span><b>${[k.active,k.comment,k.like,k.repost][j]}</b></div>`).join('')}</div>
 ${u?`<div class="compareUser">${who(f,s.user)}<small>本步浏览 ${exposures(f).filter(x=>x.user_id===s.user&&x.browsed).length} / 曝光 ${exposures(f).filter(x=>x.user_id===s.user).length}</small><p>${e(u.short_term_memory||'未更新短期记忆')}</p>${f.actions.filter(x=>x.user_id===s.user).map(x=>btn('other:'+i+':'+x.record_id,labels[x.action]+(x.status==='rejected'?' · 拒绝':''),'up','link')).join('')||'<small>本步无行动</small>'}</div>`:empty('未找到该成员')}
 ${f.posts.map(p=>`<p class="excerpt">${e(p.text)}</p>`).join('')}`}</section>`
 }).join('')}</div>`
}
export function studio(s,p){
 const r=s.runs[s.group],f=at(r,s.t),isGraph=s.view==='graph'
 const graphic=f&&isGraph?`<div class="spread feedHead"><h2>社会关系网络</h2>${btn('local',s.local?'显示全部':'一跳邻居','network')}</div><div class="netCanvas">${graph(f,s.user,true,s.local)}</div>${legend}<small class="netnote">箭头指向目标 · 点击虚线查记录 · 颜色用于区分节点${values(f.state.users).length>80?' · 只显示 80 人':''}</small>`:''
 return `<div class="studio">${rail('studio')}<div class="desk">
 <header class="spread top"><div class="row grow">${btn('go:home','研究工作台','back','link')}<span class="slash">/</span><b class="cut">${e(p.title)}</b>${source(r.mode)}</div>
 <div class="row">${btn('runs','运行记录','layers','link')}${ib('copilot','研究助手','ai')}${btn('go:analysis','结果分析','chart','btn primary')}</div></header>
 <div class="spread tools"><div class="row"><select id="group" aria-label="实验条件">${s.runs.map((x,i)=>`<option value="${i}" ${s.group===i?'selected':''}>${e(groupLabel(x,i))}</option>`).join('')}</select><small class="row">${dot(s.playing?'#16816b':'#909da9')}${s.playing?'回放中':'回放已暂停'}</small></div>
 ${tabs('view',s.runs.length===1?views.slice(0,2):views,s.view)}
 <div class="row"><small class="cut" title="暂停回放不会暂停计算">${e(s.error|| (r.mode==='demo'?'预设快照':r.status))} · t${r.frames.at(-1)?.step??'待提交'}</small>${ib('collapse','切换成员面板','menu')}${ib('inspect','切换检查器','person')}</div></div>
 <div class="scene">${!s.collapsed&&f?roster(s,f):''}
 <main class="focus grow">${s.view==='parallel'?parallel(s):!f?empty('本组还没有 t'+s.t+' 快照，请选择已有时间步。'):isGraph?graphic:feed(s,f)}</main>
 ${!s.closed&&f?inspector(s,f):''}</div>${timeline(s)}</div></div>`
}
