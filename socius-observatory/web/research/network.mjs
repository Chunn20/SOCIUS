import {e,btn,ib,icon,tabs} from './ui.mjs'
import {done,endpoint,at} from './frames.mjs'
import {frame,relation,person,match,active,code,evidence,officialIds,isOfficialId,latestScores,scoreColor,primaryScale} from './core.mjs'
import {ledger} from './observations.mjs'
const palette=['#7ee0c1','#93bafa','#c5a0ed','#ecc481','#83d6e8']
// Coordinates depend only on baseline membership. The layout is not geographic.
function layout(i,n){
 const k=Math.min(n,5),l=i%k,j=Math.floor(i/k)
 const phi=2*Math.PI*l/k-.29
 const x=444+246*Math.cos(phi),y=300+155*Math.sin(phi)
 const a=j*2.39996+l*.71,r=j?42*Math.sqrt(j):0
 return [x+Math.cos(a)*r*1.08,y+Math.sin(a)*r*.86]
}
export function network(s,kind='big',opts={}){
 const gi=opts.groupIdx??s.group,tUse=opts.tOverride??s.t
 const run=s.runs[gi],f=at(run,tUse),big=kind==='big',hero=kind==='hero',sync=kind==='sync',mini=!big&&!sync
 if(!f)return ''
 const ids=Object.keys(f.state.users).sort(),A=active(f),near=new Set([s.uid,...(!big||s.layer==='all'||s.layer.includes('base')?relation(f,s.uid):[])])
 const acts=done(f).filter(a=>['like','comment','repost','reply','dm'].includes(a.action))
 const actCounts=new Map()
 for(const x of done(f))actCounts.set(x.user_id,(actCounts.get(x.user_id)||0)+1)
 const offSet=officialIds(f),hasNotice=offSet.size>0||Object.values(f.state.posts).some(p=>p.announcement_id)
 const points=new Map(),layer=big?s.layer:sync?'act':'all'
 const layers=new Set(layer==='all'?['base','change','act','delivery']:layer.split('+'))
 const external='@pool',externalId=id=>id&&!f.state.users[id]&&!offSet.has(id)
 const inputs=ledger(run,tUse)
 const mapped=id=>externalId(id)?external:id
 const target=a=>mapped(a.action==='dm'?a.target_id:endpoint(f,a))
 if(layers.has('delivery')||layers.has('read'))for(const z of inputs){
   if(!layers.has('delivery')&&!z.x.browsed)continue
   if(z.x.user_id===s.uid)near.add(mapped(z.m.sender_id))
   if(z.m.sender_id===s.uid)near.add(z.x.user_id)
 }
 const colorMode=opts.colorMode??s.colorMode??(run?.mode==='historical'?'score':'group')
 const ps=primaryScale(s)
 const scoreInfo=colorMode==='score'?latestScores(run,tUse,ps.hint):{map:new Map(),item:null}
 if(layers.has('act'))for(const x of acts){
   const b=target(x)
   if(x.user_id===s.uid)near.add(b)
   if(b===s.uid)near.add(x.user_id)
 }
 ids.forEach((id,i)=>{
   if(big&&((s.local&&!near.has(id))||!match(person(f,id),s,A)))return
   points.set(id,layout(i,ids.length))
 })
 if(hasNotice&&(!big||!s.q)){
   if(offSet.size)offSet.forEach(oid=>{if(!points.has(oid))points.set(oid,[445,302])})
   else points.set('official',[445,302])
 }
 if(big&&!s.q&&(!s.local||near.has(external))&&((layers.has('act')&&acts.some(a=>target(a)===external))||inputs.some(z=>externalId(z.m.sender_id)&&(layers.has('delivery')||layers.has('read')&&z.x.browsed))))points.set(external,[446,hasNotice?160:300])
 const selected=points.has(s.uid)&&!hero,initial=run.frames[0].state.edges
 const initialSet=new Set(initial.map(x=>JSON.stringify(x)))
 const lines=[],edges=new Set()
 function edge(a,b,type,cmd='',tip=''){
   if(a===b||!points.has(a)||!points.has(b))return
   const [x,y]=points.get(a),[u,v]=points.get(b),sel=selected&&(a===s.uid||b===s.uid)
   const d=Math.hypot(u-x,v-y)||1,curve=type==='base'||type==='new'?.05:type==='delivery'?-.085:.16
   const cut=(offSet.has(b)?20:big?13:sync?10:8)/d
   const path=`M${x},${y} Q${(x+u)/2+(v-y)*curve},${(y+v)/2-(u-x)*curve} ${u+(x-u)*cut},${v+(y-v)*cut}`
   const key=a+'|'+b+'|'+type
   if(edges.has(key))return
   edges.add(key)
   lines.push(`<path class="arc ${type} ${sel?'related':''}" d="${path}" ${(big||sync)&&type!=='base'?'marker-end="url(#tip-'+kind+'-'+gi+')"':''} ${cmd&&big?'data-do="'+e(cmd)+'"':''}><title>${e(person(f,a).name+' → '+person(f,b).name+' · '+tip)}</title></path>`)
 }
 if(layers.has('base'))for(const pair of f.state.edges){
   edge(...pair,initialSet.has(JSON.stringify(pair))?'base':'new','','关注')
 }
 if(layers.has('change')){
   for(const x of done(f).filter(a=>['follow','unfollow'].includes(a.action))){
     edge(x.user_id,x.target_id,x.action==='follow'?'added':'lost',evidence(gi,x),x.action==='follow'?'新增关注':'取消关注')
   }
 }
 if(layers.has('act'))for(const a of acts)edge(a.user_id,target(a),'interaction','arc:act:'+code(a.user_id)+':'+code(target(a)),'当步互动')
 if(layers.has('delivery')||layers.has('read')){
   for(const {x,m} of inputs){
    if(!layers.has('delivery')&&!x.browsed)continue
    const a=mapped(m.sender_id)
    edge(a,x.user_id,'delivery','arc:input:'+code(a)+':'+code(x.user_id),layers.has('delivery')?'信息输入':'已读输入')
   }
 }
 const nodes=[...points].map(([id,[x,y]],j)=>{
    if(id===external)return `<g class="node sourcePool" transform="translate(${x} ${y})" data-tip="外部内容合并展示 · 非成员" data-do="environment"><rect x="-19" y="-19" width="38" height="38" rx="10" fill="#9cb6ff"/><path d="M-10 -7H10M-10 0H10M-10 7H5" stroke="#19223c" stroke-width="3"/><text text-anchor="middle" y="38">外部内容池</text></g>`
    const u=person(f,id),sel=selected&&id===s.uid,off=offSet.has(id),hot=A.has(id),cnt=actCounts.get(id)||0
    const sc=scoreInfo.map.get(id)
    const r=off?(sync?17:18):sel?(sync?12:14):u.leader?(sync?10:12):hot?Math.min(13,(sync?8.5:9)+cnt*.9):(sync?6:6.7)
    const color=off?'#ffd292':colorMode==='score'?scoreColor(sc):palette[u.idx%5]
    const scTip=colorMode==='score'?' · '+(sc!=null?ps.short+' T'+scoreInfo.step+' '+sc+'/5':'未测'):''
    const tip=off?'官方通报发布方':u.name+' · '+u.role+' · '+(hot?'本步 '+cnt+' 次行动':'无执行行为')+scTip
    const label=big&&(sel||off||u.leader||(!s.local&&near.has(id)&&points.size<18))||(sync&&(sel||off))
    return `<g class="node ${sel?'picked':''} ${selected&&!near.has(id)&&!off&&!sync?'distant':''} ${hot?'active':''}" transform="translate(${x} ${y})" style="--node:${color};--delay:${j%15*22}ms" data-tip="${e(tip)}" data-do="${off?(sync?'solo:'+gi:'notice'):sync?'syncUser:'+gi+':'+code(id):'user:'+code(id)}" tabindex="0" role="button" aria-label="${e(tip)}">
     <circle r="${r+(hot?8:6)}" class="halo"/><circle class="core" r="${r}"/>
     ${off?' <path stroke="#603d1c" stroke-width="2" fill="none" d="M-9 -2H-4L7 -8V8L-4 3H-9Z M-4 3L-2 9"/>':''}
     ${label?`<text y="${r+21}" text-anchor="middle">${e(u.name)}</text>`:''}</g>`
 }).join('')
 const v=big?s.camera:[0,0,1]
 return `<svg class="web ${kind}" viewBox="0 0 900 600" aria-label="T${tUse} 社会网络" role="group">
 <defs><marker id="tip-${kind}-${gi}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L8 4L0 8" fill="#a8cecf"/></marker></defs>
 <g class="moving" transform="translate(${v[0]} ${v[1]}) scale(${v[2]})">${lines.join('')}${nodes}</g></svg>`
}
export function scoreLegend(s){
 const ps=primaryScale(s)
 return `<div class="scoreLegend row" title="${e(ps.title)}"><small>${e(ps.short)}</small>${[[1,'#e07a7a',ps.low],[2,'#e5a96b','2分'],[3,'#d8d47b','3分'],[4,'#6dd4b1','4分'],[5,'#2be4b8',ps.high],[null,'#64748b','未测']].map(([,c,l])=>`<span><i style="background:${c}"></i>${e(l)}</span>`).join('')}</div>`
}
export function graph(s){
 const cm=s.colorMode??(s.runs[s.group]?.mode==='historical'?'score':'group')
 const ps=primaryScale(s)
 const layers=s.layer==='all'?['base','act','delivery','change']:s.layer.split('+')
 return `<div class="graphTools spread"><div class="row"><strong>社会网络</strong><select id="layer" aria-label="关系类型">${[...(s.layer.includes('+')||s.layer==='read'?[ [s.layer,'自定图层'] ]:[]),['all','全部关系'],['act','仅看当步动态流'],['delivery','通报与信息输入'],['base','存量关注'],['change','关注变更']].map(([v,n])=>`<option value="${v}" ${s.layer===v?'selected':''}>${n}</option>`).join('')}</select>
 <select id="colorMode" aria-label="节点着色方式">${[['score','按 '+ps.short+' 染色'],['group','按成员辨识色']].map(([v,n])=>`<option value="${v}" ${cm===v?'selected':''}>${e(n)}</option>`).join('')}</select></div>
 <div class="row">${btn('local',s.local?'显示全部':'一跳邻居','target','quiet')}${ib('zoom:-1','缩小','minus')}${ib('zoom:1','放大','plus')}${ib('reset','恢复全局','reset')}${ib('canvas','展开或还原画布','expand')}</div></div>
 <div class="layerBar row wrap"><small>叠加图层</small>${[['base','关注'],['act','互动'],['delivery','输入'],['read','仅已读输入'],['change','关注变更']].map(([k,l])=>btn('layerToggle:'+k,l,null,layers.includes(k)?'quiet chosen':'quiet')).join('')}<small>${cm==='score'?'最近施测 T'+(latestScores(s.runs[s.group],s.t,ps.hint).step??'—'):''}</small></div>
 <div class="canvas">${network(s)}<div id="hint" hidden></div></div>
 <div class="mapKey">${['初始关注（淡化）','新增关注','取消关注','当步互动流','通报送达/输入'].map((n,i)=>`<span><i class="k${i}"></i>${n}</span>`).join('')}${cm==='score'?scoreLegend(s):''}</div>
 <div class="netfoot">滚轮缩放 · 拖拽平移 · 点击节点或连线查可读详情　/　同向同类事件合并。外部来源汇聚显示，距离不表示社会距离。</div>`
}
export function bindCanvas(s){
 const svg=document.querySelector('.web.big')
 if(!svg)return
 const el=svg.querySelector('.moving'),tip=document.querySelector('#hint')
 const point=ev=>new DOMPoint(ev.clientX,ev.clientY).matrixTransform(svg.getScreenCTM().inverse())
 function apply(){let [x,y,k]=s.camera;el.setAttribute('transform',`translate(${x} ${y}) scale(${k})`)}
 svg.onwheel=ev=>{ev.preventDefault();const {x,y}=point(ev);zoom(s,ev.deltaY<0?1:-1,x,y);apply()}
 let drag
 svg.onpointerdown=ev=>{
   if(ev.target.closest('[data-do]'))return
   svg.setPointerCapture(ev.pointerId);drag=point(ev)
 }
 svg.onpointermove=ev=>{
   if(drag){let p=point(ev);s.camera[0]+=p.x-drag.x;s.camera[1]+=p.y-drag.y;drag=p;apply();return}
   const node=ev.target.closest('[data-tip]')
   tip.hidden=!node
   if(node){
     const rect=svg.getBoundingClientRect()
     tip.textContent=node.dataset.tip;tip.style.left=Math.min(rect.width-tip.offsetWidth-5,ev.clientX-rect.left+10)+'px'
     tip.style.top=Math.max(0,ev.clientY-rect.top-42)+'px'
   }
 }
 svg.onpointerleave=()=>tip.hidden=true
 svg.onlostpointercapture=()=>drag=null
}
export function zoom(s,sign,x=450,y=300){
 let [u,v,k]=s.camera,scale=Math.min(3.6,Math.max(.55,k*1.25**sign))
 s.camera=[x+(u-x)*scale/k,y+(v-y)*scale/k,scale]
}
