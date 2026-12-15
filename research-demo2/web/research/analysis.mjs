import {e,btn,source,colors,dot,tabs,empty} from './ui.mjs'
import {measures,at,stats,done,labels,exposures} from './frames.mjs'
import {groupLabel,person} from './studio.mjs'
export function rowsFor(f,metric){
 if(metric==='edges')return f.state.edges.map(([from_user,to_user])=>({from_user,to_user,step:f.step}))
 if(metric==='exposed'||metric==='read')return exposures(f).filter(x=>metric==='exposed'||x.browsed)
 return done(f).filter(x=>metric==='active'||(metric==='comment'?['comment','reply'].includes(x.action):metric===x.action))
}
export function evidence(s,i){
 const r=s.runs[i],f=at(r,s.t),metric=s.metric||'comment'
 const rows=rowsFor(f,metric)
 return `<p>${e(groupLabel(r,i))} · t${s.t} · ${measures[metric]} ${stats(f)[metric]}</p>
 <small>${metric==='active'?'按成员去重，以下列出全部已执行行为。':'点击记录查看原始证据。'}</small>
 ${rows.map(x=>`<div class="spread line auditrow">${btn('trace:'+i+':'+(x.user_id||x.from_user),person(f,x.user_id||x.from_user).name,'person','link')}<span>${e(x.to_user?'→ '+person(f,x.to_user).name:x.action?labels[x.action]:x.browsed?'已浏览':'未浏览')}</span>${x.record_id?btn('other:'+i+':'+x.record_id,x.record_id,'up','link'):'<small>state.edges</small>'}</div>`).join('')||empty('没有符合条件的记录')}`
}
function trend(s){
 const metric=s.metric||'comment',runs=s.runs,top=Math.max(1,...runs.flatMap(r=>r.frames.filter(f=>f.step<=s.t).map(f=>stats(f)[metric])))
 const limit=Math.ceil(top/4)*4,total=Math.max(1,s.t)
 const x=t=>44+620*t/total,y=v=>210-173*v/limit
 return `<svg id="trend" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 696 250" aria-label="${measures[metric]}，点击数据点检查记录" style="font:12px sans-serif" fill="#657280">
 ${Array.from({length:5},(_,j)=>`<path d="M44 ${y(j*limit/4)}H664" stroke="#e0e6ea"/><text x="28" text-anchor="end" y="${y(j*limit/4)+4}">${j*limit/4}</text>`).join('')}
 ${runs.map((r,i)=>r.release&&r.release<=s.t?`<path d="M${x(r.release)} 30 V210" stroke="${colors[i]}" stroke-dasharray="4 4"/><text x="${x(r.release)}" y="21" fill="${colors[i]}" text-anchor="middle">${e(groupLabel(r,i))}</text>`:'').join('')}
 ${runs.map((r,i)=>{
 const pts=r.frames.filter(f=>f.step<=s.t).map(f=>[x(f.step),y(stats(f)[metric]),f])
 return `<polyline points="${pts.map(([a,b])=>[a,b].join(',')).join(' ')}" fill="none" stroke="${colors[i]}" stroke-width="2.4" stroke-linejoin="round" stroke-dasharray="${i===1?'8 4':i===2?'3 3':'none'}"/>${pts.map(([a,b,f])=>`<circle cx="${a}" cy="${b}" r="4" fill="white" stroke="${colors[i]}" stroke-width="2" tabindex="0" role="button" data-do="point:${i}:${f.step}"><title>${e(groupLabel(r,i))} t${f.step} · ${stats(f)[metric]}</title></circle>`).join('')}`
 }).join('')}
 ${Array.from({length:s.t+1},(_,t)=>t%Math.ceil(total/12)===0||t===s.t?`<text x="${x(t)}" text-anchor="middle" y="234">t${t}</text>`:'').join('')}</svg>`
}
export function analysis(s){
 if(!s.runs.length)return noRun
 const m=s.metric||'comment',base=stats(at(s.runs[0],s.t))?.[m]
 const max=Math.max(...s.runs.map(r=>r.frames.length))-1
 const peak=Math.max(1,...s.runs.map(r=>stats(at(r,s.t))?.[m]??0))
 const frames=s.runs.map(r=>at(r,s.t))
 const items=[...new Set(frames.flatMap(f=>(f?.assessments||[]).map(x=>x.item_name)))]
 const it=items.includes(s.item)?s.item:items[0]
 return `<div class="spread wrap gap"><div class="row">${source(s.runs[0].mode)}<h1>实验对照</h1></div><div class="row">${btn('go:studio','返回控制室','studio')}${btn('saveResult','保存分析摘录','plus','btn primary')}</div></div>
 <div class="row wrap times section"><b>观察截止</b>${btn('cutoff:'+Math.max(0,s.t-1),'','prev')}<input type="range" min="0" max="${max}" value="${s.t}" aria-label="分析时间步" id="cutoff"><b>t${s.t}</b>${btn('cutoff:'+Math.min(max,s.t+1),'','next')}${btn('cutoff:'+max,'最新快照',null,'link')}</div>
 <div class="plotGrid section"><section class="panel"><div class="spread"><h3>行为与关系趋势</h3><select aria-label="分析指标" id="metric">${Object.entries(measures).map(([k,l])=>`<option value="${k}" ${k===m?'selected':''}>${l}</option>`).join('')}</select></div>${trend(s)}<div class="spread wrap"><div class="row wrap">${s.runs.map((r,i)=>`<small class="row">${dot(colors[i])}${e(groupLabel(r,i))}</small>`).join('')}</div>${btn('svg','导出 SVG','download','link')}</div></section>
 <section class="panel comparePlot"><h3>${measures[m]} · t${s.t}</h3><small>相对首组的当步差值</small>
 ${s.runs.map((r,i)=>{
 const v=stats(frames[i])?.[m],d=v-base
 return `<button class="bar" data-do="point:${i}:${s.t}" ${v==null?'disabled':''}><span class="spread"><span>${e(groupLabel(r,i))}</span><strong>${v??'—'}　<small>${!i?'参照':Number.isFinite(d)?(d>0?'+':'')+d:'缺失'}</small></strong></span><i style="width:${100*(v||0)/peak}%;background:${colors[i]}"></i></button>`
 }).join('')}<small>点击柱条可回查本步记录。差值仅用于描述，不代表干预效应。</small></section></div>
 <section class="section"><div class="spread"><h2>时间步明细</h2>${btn('evidenceCSV','导出 CSV','download','link')}</div><div class="scroll"><table><thead><tr><th>实验条件</th><th>活跃人数</th><th>评论与回复</th><th>曝光</th><th>浏览</th><th>通报送达 / 已读</th><th>关注边</th><th>证据</th></tr></thead><tbody>
 ${s.runs.map((r,i)=>{const k=stats(frames[i]);return `<tr><td>${dot(colors[i])}　${e(groupLabel(r,i))}</td>${k?`<td>${k.active}</td><td>${k.comment}</td><td>${k.exposed}</td><td>${k.read}</td><td>${k.delivered?k.delivered+' / '+k.noticeRead:'—'}</td><td>${k.edges}</td><td>${btn('point:'+i+':'+s.t,'记录','up','link')}</td>`:'<td colspan="7">尚无快照</td>'}</tr>`}).join('')}</tbody></table></div>
 <small>活跃按执行行为的成员去重。曝光与浏览计次，含广播。无通报或本步未送达显示横线。独立测评按题项展示。</small></section>
 <section class="section"><div class="spread"><h2>测评分布</h2>${items.length?`<select id="item" aria-label="测评题项" style="max-width:60%">${items.map(n=>`<option ${n===it?'selected':''}>${e(n)}</option>`).join('')}</select>`:''}</div>
 ${it?`<div class="row gap distributions">${frames.map((f,i)=>{
 const scores=(f?.assessments||[]).filter(x=>x.item_name===it&&x.score!=null)
 return `<div class="grow"><h4>${e(groupLabel(s.runs[i],i))}　<small>有效 n = ${scores.length}</small></h4>${[1,2,3,4,5].map(v=>{let n=scores.filter(x=>x.score===v).length;return `<div class="row"><small>${v} 分</small><i style="background:${colors[i]};width:${n*72/(scores.length||1)}%"></i>${n}</div>`}).join('')}</div>`
 }).join('')}</div>`:empty('本步无测评记录，未对缺失值插补。')}</section>
 <div class="section spread"><small>当前为逐步描述统计。江西专用配对结果可在旧版查看。</small>${btn('go:report','整理研究报告','report','btn primary')}</div>`
}
export const noRun=`<div class="empty"><h2>打开一份模拟记录</h2><p>这个项目尚未加载运行快照。江西案例为独立的合成材料，不采用项目问题生成行为。</p><div class="row section" style="justify-content:center">${btn('runs','打开后端运行或导入目录','folder','btn primary')}${btn('attach','为当前项目加载江西合成案例','studio')}</div></div>`
