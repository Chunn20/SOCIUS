import {e,btn,ib,icon,avatar,empty,source,tabs,dot} from './ui.mjs'
import {at,values,endpoint,done,exposures,labels,history,recipients} from './frames.mjs'
import {group,header,frame,max,light,face,who,match,person,active,data,rootId,code,desc,evidence,schedule,scoreSummary,scoreColor,repostPathCount,primaryScale,experimentGate} from './core.mjs'
import {network,graph,scoreLegend} from './network.mjs'
import {trail,inbox,cascade,pathButton,material,sample,sideBySide} from './lenses.mjs'
import {forwards,ledger} from './observations.mjs'
const views=[['feed','社区动态','feed'],['graph','社会网络','network'],['paths','传播追踪','pulse'],['compare','平行实验','compare']]
export function members(s,f){
 const A=active(f)
 const list=values(f.state.users).map(u=>person(f,u.user_id)).filter(u=>match(u,s,A))
 return list.map(u=>{
  const id=u.user_id,a=done(f).find(x=>x.user_id===id)
  const word=a?labels[a.action]:f.inputs.some(x=>x.user_id===id&&x.browsed&&x.message?.type!=='system')?'浏览':'静默'
  return `<button class="member row ${id===s.uid?'chosen':''}" data-do="user:${code(id)}">${avatar(u.idx,31)}<span class="grow cut">${e(u.name)} ${u.leader?'<i title="意见领袖" class="leader"></i>':''}</span><small>${dot(A.has(id)?'#67cfab':'#546070')} ${e(word)}</small></button>`
 }).join('')||empty('没有匹配的成员')
}
function roster(s,f){
 return `<aside class="roster column">${s.view!=='graph'?`<div class="spread"><b>关系概览</b>${ib('view:graph','展开社会网络','expand')}</div><div class="miniNet">${network(s,'mini')}</div><div class="spread note"><small>${f.state.edges.length} 条关注</small><small>${active(f).size} 人本步活跃</small></div>`:''}
 <div class="spread"><h3>成员 <small>${values(f.state.users).length}</small></h3>
 <select id="filter" aria-label="人群筛选">${[['all','全部成员'],['active','本步活跃'],['silent','无行动'],...(s.historicalMeta?.case_id==='employment'?[['target','目标青年']]:[]),['leader','意见领袖']].map(([k,l])=>`<option value="${k}" ${s.filter===k?'selected':''}>${l}</option>`).join('')}</select></div>
 <label class="lookup row">${icon('search')}<input id="search" value="${e(s.q)}" placeholder="搜索姓名、角色或 ID"></label>
 <div class="scroll grow" id="members">${members(s,f)}</div></aside>`
}
function post(s,f,p){
 const pid=p.post_id,official=p.announcement_id,newest=p.created_step===s.t
 const cs=values(f.state.comments).filter(x=>x.post_id===pid),actions=done(f).filter(a=>rootId(f,a)===pid)
 const count=recipients(f,pid),open=s.thread===pid
 const by=id=>id===s.uid?'mine':''
 function comment(x,depth=0){
    return `<div class="reply ${by(x.author_id)} ${x.created_step===s.t?'fresh':''}">${who(f,x.author_id,23)}
    <button data-do="comment:${code(x.comment_id)}">${e(x.text)}</button> <time>T${x.created_step}</time>
    ${depth<8?cs.filter(y=>y.parent_id===x.comment_id).map(y=>comment(y,depth+1)).join(''):''}</div>`
 }
 const roots=cs.filter(c=>!c.parent_id||!f.state.comments[c.parent_id]).sort((a,b)=>b.created_step-a.created_step)
 const newActions=actions.filter(a=>['comment','reply','like','repost'].includes(a.action))
 return `<article class="post ${official?'official':''} ${newest?'newpost':''} ${by(p.author_id)}" data-post="${e(pid)}">
 <div class="row gap author">${official?`<span class="seal">${icon('sound')}</span><div><b>${s.runs[0].mode==='demo'?'模拟通报':'官方通报'}</b><small>${s.runs[0].mode==='demo'?'合成实验 · 干预材料':s.runs[0].mode==='historical'&&(s.historicalMeta?.case_id==='jiangxi')?'赣州经开区社会事务管理局 · 历史真实归档':'历史真实归档 · 广播输入'}</small></div>`:`${who(f,p.author_id,38)}<small>${e(person(f,p.author_id).role)} · ${material(s.runs[s.group],p)}</small>`}
 <span class="grow"></span>${newest&&s.t?'<span class="new">本步发布</span>':''}<time>T${p.created_step}</time>${ib('post:'+code(pid),'核对帖子与互动','more')}</div>
 <button class="copy" data-do="post:${code(pid)}">${e(p.text)}</button>
 ${official&&newest?`<button class="delivery" data-do="evid:${s.group}:${s.t}:sent">${icon('eye')} 送达 ${count.sent} 人　已读 ${count.read} 人　${icon('up')}</button>`:''}
 <div class="row social">${[['like',p.likes],['comment',p.comment_count??cs.length],['repost',p.reposts]].map(([k,v])=>{
   const n=newActions.filter(a=>a.action===k||k==='comment'&&a.action==='reply').length
   return `<button title="${e(labels[k])}" data-do="${k==='comment'?'thread':'post'}:${code(pid)}">${icon(k)} ${e(v??0)} ${n?'<em>+'+n+'</em>':''}</button>`
 }).join('')}<span class="grow"></span>${pathButton(pid)}${roots.length?btn('thread:'+code(pid),open?'收起讨论':'查看讨论','down','quiet'):''}</div>
 ${roots.length?`<div class="thread ${open?'extended':''}">${roots.slice(0,open?undefined:2).map(x=>comment(x)).join('')}</div>`:''}</article>`
}
function evolutionStrip(s,f){
 const r=s.runs[s.group],prev=s.t>0?at(r,s.t-1):null
 const acts=done(f),prevActs=prev?done(prev):[]
 const deltaAct=prev?acts.length-prevActs.length:acts.length
 const actTag=prev?(deltaAct>0?'+'+deltaAct:String(deltaAct)):'基线'
 const activeN=active(f).size,totalN=Object.keys(f.state.users).length
 const ps=primaryScale(s)
 const sc=scoreSummary(r,s.t,ps.hint),prevSc=s.t>0?scoreSummary(r,s.t-1,ps.hint):null
 const scDelta=sc.mean!=null&&prevSc?.mean!=null&&sc.step===s.t?sc.mean-prevSc.mean:null
 const rp=forwards(r,s.t).length
 const annNow=f.posts.find(p=>p.announcement_id)
 const sampleComment=acts.find(a=>a.action==='comment'||a.action==='reply')
 const highlight=annNow?(s.runs[0]?.mode==='demo'&&s.cfg?.customPreview?`实验刺激材料于 T${s.t} 投放（结构预演）`:`官方通报于 T${s.t} 发布并广播送达`):rp?`本步新增 ${rp} 人次转发路径二次浏览`:sampleComment?`${person(f,sampleComment.user_id).name}：${sampleComment.text.slice(0,42)}${sampleComment.text.length>42?'…':''}`:s.t===0?`初始化基线 · ${s.runs.length} 组`:'本步社区持续互动演化'
 return `<div class="evoStrip row gap"><div class="evoKpi"><small>本步执行动作</small><b>${acts.length} <em class="${deltaAct>0?'up':deltaAct<0?'down':''}">${actTag}</em></b></div>
 <div class="evoKpi"><small>本步活跃成员</small><b>${activeN} <small>/ ${totalN}</small></b></div>
 <div class="evoKpi" title="${e(ps.title)}"><small>${sc.item?e(ps.hint)+' · T'+sc.step+' 均分 (n='+sc.n+')':'无测评'}</small><b>${sc.mean!=null?`<span class="swatch" style="background:${scoreColor(sc.mean)}"></span>${sc.mean.toFixed(2)}`:'—'}${scDelta!=null?` <em class="${scDelta>0?'up':scDelta<0?'down':''}">${scDelta>0?'+':''}${scDelta.toFixed(2)}</em>`:''}</b></div>
 <div class="evoKpi"><small>转发二次浏览</small><b>${rp}</b></div>
 <div class="evoNote grow cut" title="${e(highlight)}"><small>T${s.t} 演化焦点</small><span>${e(highlight)}</span></div></div>`
}
function feed(s,f){
 const all=values(f.state.posts)
 const recent=new Map(all.map(p=>[p.post_id,p.created_step]))
 for(const x of values(f.state.comments))recent.set(x.post_id,Math.max(recent.get(x.post_id),x.created_step))
 const order=p=>p.announcement_id&&p.created_step===s.t?1e6:recent.get(p.post_id)*1000+p.created_step
 const posts=all.sort((p,q)=>order(q)-order(p))
 
 const stepActs=done(f)
 const hasAnnouncements=s.runs.some(r=>r.release!=null||r.frames.some(fr=>values(fr.state.posts).some(p=>p.announcement_id)))
 const scopeTabs=hasAnnouncements?[['all','全部帖子'],['delta','本步行动'],['mine','跟随个体'],['notice','通报']]:[['all','全部帖子'],['delta','本步行动'],['mine','跟随个体']]
 const activeScope=!hasAnnouncements&&s.scope==='notice'?'all':s.scope
 return `${evolutionStrip(s,f)}<div class="spread subhead"><div class="row"><h2>社区动态</h2>${(s.runs[0].mode==='historical'&&s.historicalMeta?.case_id==='jiangxi')?btn('claims','说法核对','book','link'):''}</div>
 ${tabs('scope',scopeTabs,activeScope)}</div>
 <div class="scroll grow feed" id="feed">${activeScope==='delta'?stepActs.map(a=>{
   const pid=rootId(f,a),p=f.state.posts[pid],actLabel=labels[a.action]||a.action
   return `<article class="post fresh"><div class="spread">${who(f,a.user_id,30)}<span class="pill">${e(actLabel)}</span><span class="grow"></span><time>T${a.step}</time></div>
   ${a.text?`<button class="copy" data-do="${e(evidence(s.group,a))}">${e(a.text)}</button>`:''}
   ${p?`<div class="deltaTarget"><small>对象帖：${e(p.text.slice(0,68))}${p.text.length>68?'…':''}</small>${btn(evidence(s.group,a),'查看详情','up','link')}</div>`:''}</article>`
 }).join('')||empty('T'+s.t+' 暂无新增执行行动'):activeScope==='mine'?inbox(s,f):
 posts.filter(p=>activeScope==='all'||p.announcement_id).map(p=>post(s,f,p)).join('')||empty('截至当前步没有通报记录')}</div>`
}
export function inspect(s,f){
 const id=s.uid,u=person(f,id),run=s.runs[s.group],base=person(run.frames[0],id),pool=sample(s)
 if(u.idx<0)return empty('本组暂无该成员')
 const rel=f.state.edges,rows=k=>history(run,s.t,id,k)
 const cards=[],shown=data(f,'shown',id).length,browse=data(f,'browse',id).length
 function list(records){
   return records.map(x=>`<button class="logrow" data-do="${e(evidence(s.group,x))}"><time>T${x.step}</time><span>${e(desc(x,at(run,x.step)))}</span>${icon('up')}</button>`).join('')||empty('截至本步暂无记录')
 }
 if(s.tab==='profile'){
   cards.push(`<div class="spread"><h4>初始画像 · T0</h4>${pool?btn('pool','样本库','up','link'):''}</div>${pool?`<small>${e(pool.name)} · ${e(pool.user_id)}</small>`:''}<p class="profileText">${e(base.profile||'无描述')}</p>
   <div class="row wrap">${Object.entries(base.demographic||{}).map(([k,v])=>`<small>${k==='age'?'年龄':e(k)}　${v==null||v===''?'—':e(v)}</small>`).join('')}${u.leader?'<small>意见领袖</small>':''}</div>
   <h4 class="spread">本步接触与行为</h4>
   <div class="readouts">${[['曝光',shown],['曝光已读',browse],['执行',done(f).filter(a=>a.user_id===id).length]].map(([l,n])=>`<div><strong>${n}</strong> ${l}</div>`).join('')}</div>
   <h4>最近活动</h4>`)
 }
 if(s.tab==='trail')cards.push(trail(s))
 else if(['profile','activity'].includes(s.tab)){
   const logs=[...rows('actions'),...rows('exposures'),...rows('inputs').filter(x=>!['recommended_content','system'].includes(x.message.type))].sort((a,b)=>b.step-a.step)
   cards.push(list(s.tab==='profile'?logs.slice(0,5):logs))
 }else if(s.tab==='memory'){
   for(const [k,label] of [['short','短期记忆'],['long','长期记忆']])cards.push('<h4>'+label+'</h4>'+list(rows('memories').filter(x=>x.kind===k).reverse()))
 }else cards.push('<h4>独立测评 · 1–5 分</h4><small>缺失记为横线，不作插补</small>'+list(rows('assessments').reverse()))
 return `<aside class="inspector scroll" id="inspector"><div class="spread"><b>个体检查器</b>${ib('right','收起检查器','x')}</div>
 <div class="identity row gap">${avatar(u.idx,54)}<div><h2>${e(u.name)}</h2><small>${u.is_target?'目标青年':e(u.role)}　·　${e(id)}</small></div></div>
 <div class="row" style="gap:6px;margin-top:8px">${btn('scope:mine','跟随信息流','eye','quiet trackBtn')}${btn('openHistoricalVision','Agent 视野检查器','layers','btn')}</div><div class="spread rels">${[0,1].map(i=>btn('neighbors:'+i,(i?'粉丝 ':'关注 ')+rel.filter(x=>x[i]===id).length,null,'quiet')).join('')}${s.runs.length>1?btn('crossAgent','跨组查看','compare','link'):''}</div>
 ${tabs('tab',[['profile','概览'],['trail','轨迹'],['activity','活动'],['memory','记忆'],['scores','测评']],s.tab)}${cards.join('')}</aside>`
}
function compare(s){
 const isEmp=s.historicalMeta?.case_id==='employment'
 const isJx=s.runs[0]?.mode==='historical'&&s.historicalMeta?.case_id==='jiangxi'
 const ps=primaryScale(s)
 const referenceTime=s.pins[0]??s.t,ref=frame(s,0,referenceTime)
 const bins=isJx?[['talk','评论与回复'],['share','转发'],['check','核查相关发言'],['see','通报已读']]:[['talk','评论与回复'],['share','转发'],['browse','实际浏览'],['like','点赞']]
 const cm=s.colorMode??(s.runs[0]?.mode==='historical'?'score':'group')
 return `<div class="compareBar spread"><div class="row gap">${tabs('parallel',[['macro','群体网络'],['actor','同一成员'],['env','环境条件']],s.parallel)}<small>${s.parallel==='actor'?e(person(frame(s),s.uid).name):'图钉固定单列'}</small></div>
 <div class="row gap">${s.parallel==='macro'?`<small>成员间当步互动 · 同坐标</small><select id="colorMode" aria-label="节点着色方式">${[['score','按 '+ps.short+' 染色'],['group','按成员辨识色']].map(([v,n])=>`<option value="${v}" ${cm===v?'selected':''}>${e(n)}</option>`).join('')}</select>`:btn('canvas',s.wide?'恢复面板':'展开对照','expand','quiet')}</div></div>
 <div class="compare scroll grow" id="comparisons" style="--cols:${s.runs.length}">${s.runs.map((r,i)=>{
   const pinned=s.pins[i]!=null,t=s.pins[i]??s.t,f=frame(s,i,t),u=f&&person(f,s.uid)
   const sc=scoreSummary(r,t,ps.hint),refSc=scoreSummary(s.runs[0],referenceTime,ps.hint)
   const actN=f?done(f).length:0,refActN=ref?done(ref).length:0,actD=t===referenceTime?actN-refActN:null
   const scD=sc.mean!=null&&refSc.mean!=null&&t===referenceTime?sc.mean-refSc.mean:null
   return `<section style="--group:${light[i%light.length]}"><div class="spread"><b>${e(group(r))}</b><time>T${t}</time><div class="row">${ib('hold:'+i,pinned?'同步到主时间轴':'暂停本列','pin',pinned?'chosen':'')}${ib('solo:'+i,'展开本组','expand')}</div></div>
   <small>${pinned?'已固定 · ':''}${isEmp?'2×2 因子实验组':s.cfg?.customPreview?(r.release==null?'无干预对照':`干预投放 T${r.release}`):r.release==null?'不设通报':(f&&values(f.state.posts).some(p=>p.announcement_id)?'已发布通报':'计划发布')+' T'+r.release}</small>
   ${!f?empty('本步尚未提交'):s.parallel!=='macro'&&u.idx>=0?sideBySide(s,r,i,t,u):`<div class="syncNet">${network(s,'sync',{groupIdx:i,tOverride:t,colorMode:cm})}</div>
   <div class="syncStats spread"><div><small>当步执行</small><b>${actN}</b><em>${i===0?'参照':actD==null?'':actD>0?'+'+actD:actD}</em></div>
   <div title="${e(ps.title)}"><small>${e(ps.hint)} · T${sc.step??'—'} (${sc.n})</small><b>${sc.mean!=null?sc.mean.toFixed(2):'—'}</b><em>${i===0?'参照':scD==null?'':(scD>0?'+':'')+scD.toFixed(2)}</em></div>
   <div><small>转发二次浏览</small><b>${forwards(r,t).length}</b></div></div>
   <small>组内互动 ${done(f).filter(a=>['like','comment','reply','repost','dm'].includes(a.action)&&f.state.users[endpoint(f,a)]).length}　转发输入 ${ledger(r,t).filter(z=>z.kind==='repost').length}</small><div class="bins">${bins.map(([k,l])=>{
    const n=data(f,k).length,d=ref&&t===referenceTime?n-data(ref,k).length:null
    return `<button class="spread" data-do="evid:${i}:${t}:${k}"><span class="grow">${l}</span><b>${n}</b><small>${i===0?'参照':d==null?'—':d>0?'+'+d:d}</small></button>`
   }).join('')}</div>${u.idx>=0?`${who(f,s.uid,32)}<p>${e(u.short_term_memory||'本步无记忆更新')}</p>
   ${f.actions.filter(a=>a.user_id===s.uid).map(x=>btn(evidence(i,x),labels[x.action]+(x.status==='executed'?'':' · 拒绝'),'up','link')).join('')||'<small>本步无行动</small>'}`:empty('成员缺失')}
   <h4>当步发布</h4>${f.posts.map(x=>`<p>${x.announcement_id?(r.mode==='demo'?'<b>模拟通报 · </b>':'<b>官方通报 · </b>'):''}${e(x.text)}</p>`).join('')}`}</section>`
 }).join('')}</div>`
}
export function timeline(s){
 const r=s.runs[s.group],end=max(s),total=Math.max(1,end,...s.runs.map(r=>+r.config?.n_steps||0))
 const heights=r.frames.slice(0,s.t+1).map(f=>done(f).length),hi=Math.max(1,...heights)
 const planned=(r.mode==='demo'&&!s.cfg?.customPreview)?schedule(s.cfg):r.frames.filter(f=>f.assessments?.length).map(f=>f.step)
 const stride=Math.ceil(total/14),ticks=new Set([0,total,...s.runs.map(x=>x.release).filter(t=>t>0&&t<=total),...planned])
 for(let t=0;t<total;t+=stride)ticks.add(t)
 return `<footer class="player row gap"><div class="row playkeys">${ib('replay','从头回放','reset')}${ib('step:-1','上一步','prev')}${ib('play',s.play?'暂停回放':'播放回放',s.play?'pause':'play','play')}${ib('step:1','下一步','next')}</div>
 <b class="clock">T${s.t} <small>/ ${total}</small></b>
 <div class="ruler grow"><div class="ticks ${total>16?'dense':''}">${[...ticks].sort((a,b)=>a-b).map(t=>{
   const i=s.runs.findIndex(x=>x.release===t),test=planned.includes(t)||t<=s.t&&r.frames[t]?.assessments.length
   const dense=total>16
   const show=!dense||t===0||t===total||t%stride===0&&total-t>=stride
   const tip=t<=s.t&&heights[t]!=null?'T'+t+' · '+heights[t]+' 次执行':'T'+t
   return `<button data-do="time:${t}" style="left:${t*100/total}%;color:${i>=0?light[i]:t===s.t?'#aff9df':'#a4b1bb'}" title="${tip}${i>=0?' · '+e(group(s.runs[i])):''}${test?' · 测评':''}" ${t>end?'disabled':''}>${i>=0?`<b>${icon("flag")} ${total>16?"":e(group(s.runs[i]).replace('组',''))}</b>`:''}<i style="height:${20*(heights[t]||0)/hi}px"></i><span>${test&&!dense?'◆ ':''}${show?'T'+t:''}</span>${dense&&test?'<em>◆</em>':''}</button>`
 }).join('')}</div><input type="range" id="timeline" min="0" max="${total}" value="${s.t}" aria-label="回放时间步" style="--progress:${100*s.t/total}%"></div>
 <div class="row speed">${[.5,1,2,4].map(n=>btn('rate:'+n,n+'×',null,n===s.rate?'quiet on':'quiet')).join('')}</div>${btn(r.mode==='historical'?'time:'+end:'follow',r.mode==='historical'?'最后快照':s.follow?'跟随中':'跟随最新','target',s.follow?'btn primary':'btn')}</footer>`
}
export function studio(s){
 if(!s.runs?.length||s.loadingExp||s.expError)return `${header(s)}${experimentGate(s,'studio')}`
 const f=frame(s),r=s.runs[s.group]
 return `${header(s)}<div class="tools"><div class="row">${ib('left','成员面板','menu')}<select id="group" aria-label="实验组">${s.runs.map((x,i)=>`<option value="${i}" ${i===s.group?'selected':''}>${e(group(x))}</option>`).join('')}</select>${ib('go:home','返回工作台','grid')}</div>
 ${tabs('view',s.runs.length>1?views:views.slice(0,3),s.view)}
 <div class="row"><small>${s.error||(r.mode==='historical'?'历史回放':r.mode==='remote'?'后台 '+e(r.status):'本地回放')} · ◆ 测评</small>${btn('environment','信息环境','design','quiet')}${ib('help','说明','help')}${ib('right','检查器','right')}</div></div>
 <div class="scene ${s.view==='compare'?'multi':''}">${!s.left&&!s.wide&&f?roster(s,f):''}
 <main class="focus grow column ${s.view}View">${s.view==='compare'?compare(s):!f?empty('尚未提交该步快照'):s.view==='paths'?cascade(s):s.view==='feed'?feed(s,f):evolutionStrip(s,f)+graph(s)}</main>
 ${!s.right&&!s.wide&&f&&s.view!=='compare'?inspect(s,f):''}</div>${timeline(s)}`
}
