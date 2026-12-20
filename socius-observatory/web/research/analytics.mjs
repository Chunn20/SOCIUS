import {btn,e,icon,dot,tabs,empty,source,download,avatar} from './ui.mjs'
import {reading,observation} from './insights.mjs'
import {notes} from './coach.mjs'
import {forwards} from './observations.mjs'
import {group,frame,header,person,metrics,series,palette,origins,max,data,who,evidence,desc,repostPathCount,experimentGate} from './core.mjs'
import {values,at,history,done} from './frames.mjs'
import {question,link} from './case.mjs'
import {csv} from '../socialsim/ui.mjs'
import {zip,saveBlob,svgToPng} from './zip.mjs'
import {renderValidityPanel} from './validity.mjs'

const chartFont="font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei','Noto Sans CJK SC',sans-serif;font-size:14px"
const shorten=(label,n)=>Array.from(label).length>n?Array.from(label).slice(0,n-1).join('')+'…':label
// Raw item names remain keys for archived records. Only display labels are localized.
const scaleLabel=item=>item.replaceAll('则null','则记为缺失')
const scaleTitle=item=>scaleLabel(item).split('（')[0]
const modes=[['overview','实验概览'],['time','时间演化'],['compare','条件比较'],['individual','个体轨迹'],['validity','效度检验（可选）']]
const delta=v=>v>0?'+'+v:String(v)
const label=s=>metrics[s.metric][0]
const unit=s=>s.metric==='edges'?'当步关注边数':'累计次数'
const seriesFor=(s,r)=>series(r,s.t,s.metric,s.mode==='individual'?s.uid:null)
const sum=(s,r)=>at(r,s.t)?seriesFor(s,r).at(-1).sum:null
const point=(s,i,t)=>'point:'+i+':'+t+':'+s.metric+(s.mode==='individual'?':person':'')
const tick=t=>'T'+t
function plot(s){
 const shown=s.runs.map((r,i)=>({r,i,seq:seriesFor(s,r).filter(p=>p.t>=s.from)})).filter(x=>!s.hidden.includes(x.i))
 const sample=shown.flatMap(x=>x.seq),top=Math.max(1,...sample.map(p=>p.sum))
 const inc=Math.max(1,Math.ceil(top/4)),limit=inc*4
 const multiRowLegend=shown.length>3
 const legendH=multiRowLegend?24:0
 const x=t=>60+675*(t-s.from)/Math.max(1,s.t-s.from),y=v=>286+legendH-188*v/limit
 const anchor=r=>{
   const near=shown.find(b=>b.r!==r&&b.r.release!=null&&b.r.release>=s.from&&b.r.release<=s.t&&Math.abs(x(b.r.release)-x(r.release))<70)
   return !near?'middle':r.release<near.r.release?'end':'start'
 }
 const title=label(s)+' · '+unit(s)+(s.mode==='individual'?' / '+person(frame(s),s.uid).name.slice(0,14):'')
 const svgH=360+legendH
 return `<svg id="trend" xmlns="http://www.w3.org/2000/svg" width="800" height="${svgH}" viewBox="0 0 800 ${svgH}" style="${chartFont}" fill="#546672" aria-label="${e(title)}">
 <rect width="800" height="${svgH}" fill="white"/><text x="24" y="32" fill="#18242d" font-size="17" font-weight="600">${e(title)}</text>
 <text x="766" y="30" text-anchor="end" font-size="13">${origins[s.runs[0].mode]}　/　T${s.from} – T${s.t}</text>
 ${shown.map(({r,i},j)=>{
   const lx=multiRowLegend?(26+(j%2)*370):(26+j*240)
   const ly=multiRowLegend?(54+Math.floor(j/2)*22):58
   return `<g transform="translate(${lx},${ly})"><path stroke="${palette[i]}" d="M0 0h27" stroke-width="3"/><text x="36" y="4" font-size="13">${e(shorten(group(r),multiRowLegend?18:14))}　${sum(s,r)??'—'}</text></g>`
 }).join('')}
 ${Array.from({length:5},(_,j)=>`<path d="M60 ${y(j*inc)}H735" stroke="#e0e6eb"/><text x="45" y="${y(j*inc)+4}" text-anchor="end">${j*inc}</text>`).join('')}
 <rect x="${x(s.t)-9}" y="${98+legendH}" width="18" height="188" fill="#e9eff3" opacity=".8"/>
 ${shown.map(({r,i})=>r.release!=null&&r.release>=s.from&&r.release<=s.t?`<path d="M${x(r.release)} ${95+legendH}V${286+legendH}" stroke="${palette[i]}" stroke-dasharray="4 5"/><text x="${x(r.release)}" y="${88+legendH}" text-anchor="${anchor(r)}" fill="${palette[i]}">T${r.release} 发布</text>`:'').join('')}
 ${shown.map(({i,seq,r})=>`<polyline fill="none" stroke="${palette[i]}" stroke-dasharray="${['none','10 4','3 4','6 3 2 3'][i%4]}" stroke-width="2.6" stroke-linejoin="round" points="${seq.map(p=>x(p.t)+','+y(p.sum)).join(' ')}"/>
 ${seq.map(p=>`<circle class="point" tabindex="0" role="button" data-do="${point(s,i,p.t)}" cx="${x(p.t)}" cy="${y(p.sum)}" r="${p.t===s.t?5:4}" stroke-width="2.2" fill="white" stroke="${palette[i]}" data-hint="${e(group(r))} · T${p.t}　${unit(s)} ${p.sum}　当步 ${p.n}"><title>${e(group(r))} · T${p.t} · ${p.sum}</title></circle>`).join('')}`).join('')}
 ${Array.from({length:s.t-s.from+1},(_,j)=>j+s.from).filter(t=>t===s.t||(t-s.from)%Math.ceil((s.t-s.from+1)/15)===0).map(t=>`<text x="${x(t)}" y="${310+legendH}" text-anchor="middle">T${t}</text>`).join('')}
 <text x="60" y="${342+legendH}" font-size="13">${e(s.name.slice(0,32))}　 ·　${s.mode==='individual'?e(s.uid):'组内汇总'}　 ·　描述性比较</text></svg>`
}
function compare(s){
 const base=sum(s,s.runs[0]),high=Math.max(1,...s.runs.map(r=>sum(s,r)||0))
 return `<div class="breakdown"><h3>${label(s)} · T${s.t}</h3><small>${unit(s)}　/　相对首组</small>
 ${s.runs.map((r,i)=>{
   const n=sum(s,r)
   return `<button class="bar" data-do="${point(s,i,s.t)}" ${n==null?'disabled':''}><div class="spread"><span>${e(group(r))}</span><b>${n??'—'}　<small>${i&&base!=null&&n!=null?delta(n-base):i?'—':'参照'}</small></b></div><div><i style="background:${palette[i]};width:${100*n/high}%"></i></div></button>`
 }).join('')}
 <p>${metrics[s.metric][1]}</p><small>点击柱条核对原始记录。</small></div>`
}
function finding(s){
 if(s.runs[0]?.mode!=='historical'||s.historicalMeta?.case_id!=='jiangxi'||s.runs.length!==3)return ''
 const counts=k=>s.runs.map(r=>series(r,s.t,k).at(-1).sum).join(' / ')
 return '截至 T'+s.t+'，无、早、晚通报组三组提及停保说法的发言分别为 '+counts('claim')+' 条，核查相关发言为 '+counts('check')+' 条。关键词可能重叠，提及不代表认同。'
}
function overview(s){
 const r=s.runs[0],n=Object.keys(r.frames[0].state.users).length,hm=r.mode==='historical'?s.historicalMeta:null
 if(hm){
   const p=hm.provenance||{}
   return `<div class="study row gap">${icon('book')}<div class="grow"><b>${e(hm.question||s.name)}</b><p>历史真实模型实验归档（${e(p.model||'')}，seed=${e(p.seed)}）· 每组 ${n} 人 · ${s.runs.length} 组配对 · 当前观察至 T${s.t}　/　${e(p.boundary_note||'')}</p></div>
   ${btn('help','溯源与边界','up','link')}</div>`
 }
 const headline=r.mode==='demo'?(s.cfg?.customPreview?(s.cfg.topic||s.name):question):s.name
 return `<div class="study row gap">${icon('book')}<div class="grow"><b>${e(headline)}</b><p>每组 ${n} 名初始成员 · ${s.runs.length} 组 · 观察至 T${s.t}　/　${s.cfg?.customPreview?'本地结构预演占位记录（仅核对拓扑与分组时序，非真实 LLM 模拟结果）。':'单次运行的描述比较，成员之间存在互动，不推断现实因果。'}</p></div>
 ${btn('help','来源与局限','up','link')}</div>`
}
function historicalComparison(s){
 if(s.t<max(s))return ''
 const hm=s.runs[0]?.mode==='historical'?s.historicalMeta:null
 if(!hm)return ''
 const readLabel=k=>e(({early_minus_none:'早通报 − 无通报',late_minus_none:'晚通报 − 无通报',early_minus_late_control_adjusted:'早 − 晚（同期对照校正）',none:'无通报组',early:'早通报组',late:'晚通报组',ANX:'求职焦虑 · ANX',EFF:'自我效能 · EFF',INFO:'信息支持 · INFO',EMO:'情感支持 · EMO'})[k]||k)
 const fmt=x=>Number.isNaN(x)||x==null||x===''?'—':typeof x==='number'?x.toFixed(3):String(x)
 if(hm.case_id==='employment'){
   const as=hm.analysis_summary||{},val=hm.validation||{}
   const effects=as.effects||[],changes=as.changes||[],support=as.support||[],net=as.network||[]
   return `<div class="spread section"><h2>青年就业 2×2 因子对照分析（全周期 T0–T12）</h2><small>来源：analysis_report/ · 累计动作 ${(val.executed_actions||11185).toLocaleString()} · 测评 ${val.assessment_rows||3552} 条（缺失 ${val.missing_scores??4}）</small></div>
   ${effects.length?`<h3>2×2 因子描述效应（情感支持 − 信息支持）</h3>
   <div class="tableScroll"><table><thead><tr><th>评估维度</th><th>完整样本</th><th>J01 技能不足（EMO−INFO）</th><th>J02 岗位竞争（EMO−INFO）</th><th>2×2 交互项</th></tr></thead><tbody>
   ${effects.map(r=>`<tr><td><b>${readLabel(r.dimension)}</b></td><td>${e(r.n_complete)}</td><td>${fmt(Number(r.emo_minus_info_J01))}</td><td>${fmt(Number(r.emo_minus_info_J02))}</td><td><b>${fmt(Number(r.interaction))}</b></td></tr>`).join('')}
   </tbody></table></div>`:''}
   ${support.length?`<h3>四组支持触达与直接互动网络</h3>
   <div class="tableScroll"><table><thead><tr><th>实验组</th><th>推荐总量</th><th>干预帖阅读</th><th>目标读者</th><th>直接互动事件</th><th>直接互动边</th></tr></thead><tbody>
   ${support.map((r,i)=>{const nm=net[i]||{};return `<tr><td>${dot(palette[i%palette.length])}　<b>${readLabel(r.group)}</b></td><td>${e(r.all_recommendations)}</td><td>${e(r.intervention_reads)}</td><td>${e(r.target_readers)}</td><td>${e(nm.direct_events??'—')}</td><td>${e(nm.direct_edges??'—')}</td></tr>`}).join('')}
   </tbody></table></div>`:''}
   ${changes.length?`<h3>各组维度均值变化（T0 基线 → T12 终点）</h3>
   <div class="tableScroll"><table><thead><tr><th>组别</th><th>维度</th><th>n</th><th>基线</th><th>终点</th><th>变化 Δ</th><th>改善人数</th></tr></thead><tbody>
   ${changes.map(r=>`<tr><td>${readLabel(r.group)}</td><td>${readLabel(r.dimension)}</td><td>${e(r.n)}</td><td>${fmt(Number(r.baseline))}</td><td>${fmt(Number(r.final))}</td><td><b>${Number(r.delta)>0?'+':''}${fmt(Number(r.delta))}</b></td><td>${e(r.improved)}</td></tr>`).join('')}
   </tbody></table></div>`:''}`
 }
 if(hm.case_id!=='jiangxi')return ''
 const v=hm.verification||{},vg=v.groups||{},comp=hm.comparison||{},pc=comp.pairing_check||{},tables=comp.tables||{}
 const pairedEvid=(tables.paired_effects||[]).filter(r=>String(r.item_name||'').includes('EVID'))
 const elapsedEvid=(tables.elapsed_effects||[]).filter(r=>String(r.item_name||'').includes('EVID'))
 const delivery=tables.announcement_delivery||[]
 return `<div class="spread section"><h2>配对与等时长对照（全周期 T0–T12）</h2><small>配对校验：${pc.valid?'通过（valid=true）':'未通过'}　·　来源：comparison/ 官方分析表</small></div>
 <div class="tableScroll"><table><thead><tr><th>实验组</th><th>总成功动作</th><th>T4 动作</th><th>T8 动作</th><th>转发路径浏览</th><th>网络边 / 好友</th><th>来源引用 (EVID) T12 均值</th></tr></thead><tbody>
 ${[['none','无通报组'],['early','早通报组（T4）'],['late','晚通报组（T8）']].map(([k,l],i)=>{const g=vg[k]||{};return `<tr><td>${dot(palette[i])}　${l}</td><td><b>${g.executed_actions??'—'}</b></td><td>${g.T4_actions??'—'}</td><td>${g.T8_actions??'—'}</td><td>${g.repost_path_browsed??'—'}</td><td>${g.edges??'—'} / ${g.friends??'—'}</td><td><b>${v.evid_t12_means?.[k]??'—'}</b></td></tr>`}).join('')}
 </tbody></table></div>
 <small><b>指标说明 · 来源引用 (EVID)</b>：衡量成员已执行发言中主动引用可追溯信息来源的程度（1 分=未给出任何来源，5 分=明确引用可追溯来源并说明边界；未发言记为缺失）。总测评 ${v.total_assessments??'—'} 条（有效 ${v.valid_assessments??'—'} 条，空值 ${v.total_assessments?((1-v.valid_assessments/v.total_assessments)*100).toFixed(2)+'%':'—'}）；三组共同有效 ${v.common_evid_n??'—'} 人在 T3 共同基线均值为 ${v.evid_t3_mean??'—'}。</small>
 ${elapsedEvid.length?`<div class="spread section"><h3>来源引用 (EVID) 等时长校正效应（elapsed_effects.csv）</h3></div>
 <div class="tableScroll"><table><thead><tr><th>比较</th><th>等时长间隔</th><th>有效人数</th><th>校正后均值差</th></tr></thead><tbody>
 ${elapsedEvid.map(r=>`<tr><td>${readLabel(r.comparison)}</td><td>+${e(r.elapsed_steps)} 步</td><td>${e(r.n_complete_users)} / ${e(r.n_users)}</td><td><b>${Number(r.mean_delta_difference)>0?'+':''}${fmt(Number(r.mean_delta_difference))}</b></td></tr>`).join('')}
 </tbody></table></div>`:''}
 ${delivery.length?`<div class="spread section"><h3>官方通报送达与阅读（announcement_delivery.csv）</h3></div>
 <div class="tableScroll"><table><thead><tr><th>组别</th><th>发布步</th><th>预期人数</th><th>送达人数</th><th>声明已读</th><th>送达率</th><th>已读率</th></tr></thead><tbody>
 ${delivery.map(r=>`<tr><td>${readLabel(r.group)}</td><td>${r.release_step?'T'+e(r.release_step):'—'}</td><td>${e(r.expected_users)}</td><td>${e(r.delivered_users)}</td><td>${e(r.read_users)}</td><td>${e(r.delivery_rate||'—')}</td><td>${e(r.read_rate_among_delivered||'—')}</td></tr>`).join('')}
 </tbody></table></div>`:''}`
}
function matrix(s){
 const keys=s.historicalMeta?.case_id==='employment'?['shown','browse','like','talk','share']:['sent','see','ref','claim','check','share','talk']
 return `<div class="spread section"><h2>累计行为与信息接触</h2>${btn('download:csv','导出 CSV','download','link')}</div>
 <div class="tableScroll"><table><thead><tr><th>条件</th><th>有记录成员</th>${keys.map(k=>'<th>'+metrics[k][0]+'</th>').join('')}</tr></thead><tbody>
 ${s.runs.map((r,i)=>`<tr><td>${dot(palette[i])}　${e(group(r))}</td>${!frame(s,i)?'<td colspan="8">尚未提交</td>':`<td>${new Set(history(r,s.t,null,'actions').filter(x=>x.status==='executed').map(x=>x.user_id)).size} / ${Object.keys(frame(s,i).state.users).length}</td>${keys.map(k=>`<td>${btn('point:'+i+':'+s.t+':'+k,series(r,s.t,k).at(-1).sum,'up','link')}</td>`).join('')}`}</tr>`).join('')}</tbody></table></div>
 <small>有记录成员按已执行行为去重。曝光、浏览和行动分别计次。单击数值查看逐条证据。</small>`
}
function distribution(s){
 const frames=s.runs.map((r,i)=>frame(s,i)),items=[...new Set(frames.flatMap(f=>f?.assessments.map(x=>x.item_name)||[]))]
 const item=items.includes(s.item)?s.item:items[0]
 const assessSteps=s.runs[0]?.frames.filter(f=>f.assessments?.length).map(f=>f.step)||[]
 return `<div class="spread section"><h2>测评分布 · T${s.t}</h2>${item?`<select id="item">${items.map(n=>`<option value="${e(n)}" ${item===n?'selected':''}>${e(scaleLabel(n))}</option>`).join('')}</select>`:''}</div>
 ${item?`<div class="dist row gap">${frames.map((f,i)=>{
   const list=[...new Map(f?.assessments.filter(a=>a.item_name===item).map(a=>[a.user_id,a])||[]).values()].filter(a=>Number.isInteger(a.score)&&a.score>=1&&a.score<=5)
   return `<div class="grow"><b>${e(group(s.runs[i]))}</b>　<small>有效 ${list.length} / ${f?Object.keys(f.state.users).length:'—'}</small>
   ${[1,2,3,4,5].map(n=>{let num=list.filter(a=>a.score===n).length;return `<div class="row">${n} 分<div class="grow"><i style="width:${100*num/(list.length||1)}%;background:${palette[i]}"></i></div>${num}</div>`}).join('')}</div>`
 }).join('')}</div><small>每人每步按最后一条记录计，有效 1–5 整数用于分布，缺失或超界不插补。条长以有效人数为分母。</small>`:`<div class="empty">本步没有测评，可跳转至测评时点：${assessSteps.map(t=>btn('time:'+t,'T'+t,'clock','link')).join(' ')}</div>`}`
}
function individual(s){
 return `<h2 class="section">${e(person(frame(s,0),s.uid).name)} 的个体记录</h2><div class="trajectories row gap">${s.runs.map((r,i)=>{
   const f=frame(s,i),id=s.uid
   if(!f?.state.users[id])return empty('未找到同一成员')
   const logs=['actions','exposures','inputs','memories','assessments'].flatMap(k=>history(r,s.t,id,k)).filter(x=>!x.message||x.message.type==='interaction').sort((a,b)=>b.step-a.step)
   return `<section class="grow"><div class="spread"><b>${dot(palette[i])}　${e(group(r))}</b>${btn('locate:'+i+':'+s.t+':'+encodeURIComponent(id),'个体检查器','up','link')}</div>
   <div class="scroll">${logs.map(x=>`<button class="logrow" data-do="${e(evidence(i,x))}"><time>T${x.step}</time><span>${e(desc(x,r.frames[x.step]))}</span></button>`).join('')||empty('暂无记录')}</div></section>`
 }).join('')}</div>`
}
function allScaleItems(s){
 const set=new Set()
 for(const r of s.runs)for(const f of r.frames.filter(f=>f.step<=s.t))for(const a of (f.assessments||[]))if(a.item_name)set.add(a.item_name)
 const arr=[...set]
 // Put EVID/FACT/WAIT/ATTACK first for quick discovery
 return arr.sort((a,b)=>{
   const rank=x=>x.includes('EVID')?0:x.includes('FACT')?1:x.includes('WAIT')?2:x.includes('ATTACK')?3:10
   return rank(a)-rank(b)
 })
}
function activeScaleItem(s){
 const items=allScaleItems(s)
 if(!items.length)return ''
 return items.includes(s.scaleItem)?s.scaleItem:items[0]
}
function scaleTrendSvg(s,itemName){
 const item=itemName||activeScaleItem(s)
 if(!item)return ''
 const steps=[...new Set(s.runs.flatMap(r=>r.frames.filter(f=>f.step<=s.t&&f.assessments?.some(a=>a.item_name===item)).map(f=>f.step)))].sort((a,b)=>a-b)
 if(!steps.length)return ''
 const maxStep=Math.max(1,s.t)
 const x=t=>58+680*t/maxStep,y=v=>268-(v-1)*44
 const curves=s.runs.map((r,i)=>{
   const pts=[]
   for(const st of steps){
     const f=at(r,st)
     if(!f)continue
     const m=new Map()
     for(const a of (f.assessments||[]))if(a.item_name===item&&Number.isInteger(a.score)&&a.score>=1&&a.score<=5)m.set(a.user_id,a.score)
     const vals=[...m.values()]
     if(vals.length)pts.push({t:st,v:vals.reduce((a,b)=>a+b,0)/vals.length,n:vals.length})
   }
   return {r,i,pts}
 })
 return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="330" viewBox="0 0 800 330" style="${chartFont}" fill="#546672">
 <rect width="800" height="330" fill="white"/><text x="20" y="28" fill="#18242d" font-size="15" font-weight="600">${e(shorten(scaleTitle(item),36))}<title>${e(scaleLabel(item))}</title></text>
 <text x="772" y="28" text-anchor="end" font-size="13">1–5 分均值 · T0 – T${s.t}</text>
 ${curves.map(({r,i,pts},j)=>`<g transform="translate(${22+j*185},52)"><path stroke="${palette[i%palette.length]}" d="M0 0h22" stroke-width="3"/><text x="28" y="4">${e(s.runs.length===4?group(r).slice(0,1):shorten(group(r),7))} ${pts.length?'('+pts.at(-1).v.toFixed(2)+', n='+pts.at(-1).n+')':''}</text></g>`).join('')}
 ${[1,2,3,4,5].map(v=>`<path d="M58 ${y(v)}H742" stroke="#e4eaef"/><text x="46" y="${y(v)+4}" text-anchor="end">${v}.0</text>`).join('')}
 ${s.runs.map((r,i)=>r.release!=null&&r.release<=s.t?`<path d="M${x(r.release)} 76V268" stroke="${palette[i%palette.length]}" stroke-dasharray="4 4"/><text x="${x(r.release)}" y="72" text-anchor="middle" fill="${palette[i%palette.length]}" font-size="13">T${r.release} 发布</text>`:'').join('')}
 ${curves.map(({i,pts,r})=>pts.length?`<polyline fill="none" stroke="${palette[i%palette.length]}" stroke-width="2.6" stroke-linejoin="round" points="${pts.map(p=>x(p.t)+','+y(p.v)).join(' ')}"/>
 ${pts.map(p=>`<circle class="point" role="button" tabindex="0" data-do="scaleRows:${i}:${p.t}:${encodeURIComponent(item)}" cx="${x(p.t)}" cy="${y(p.v)}" r="4.2" fill="white" stroke="${palette[i%palette.length]}" stroke-width="2.2"><title>${e(group(r))} · T${p.t} · 均值 ${p.v.toFixed(3)}（有效 n=${p.n}）</title></circle>`).join('')}`:'').join('')}
 ${steps.map(t=>`<text x="${x(t)}" y="292" text-anchor="middle">T${t}</text>`).join('')}
 <text x="58" y="316" font-size="13" fill="#7c8d99">${item.includes("（")?e(shorten(scaleLabel(item).slice(item.indexOf("（")+1).replace(/）$/,""),31))+"。":""}按当步有效 1–5 分计算均值，缺失不插补。</text></svg>`
}
function pulseSvg(s){
 const Tmax=Math.max(1,s.t)
 const seqs=s.runs.map((r,i)=>({r,i,pts:r.frames.filter(f=>f.step<=s.t).map(f=>({t:f.step,n:done(f).length}))}))
 const top=Math.max(10,...seqs.flatMap(q=>q.pts.map(p=>p.n)))
 const inc=Math.max(1,Math.ceil(top/4)),limit=inc*4
 const x=t=>54+684*t/Tmax,y=v=>250-165*v/limit
 return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="305" viewBox="0 0 800 305" style="${chartFont}" fill="#546672">
 <rect width="800" height="305" fill="white"/><text x="20" y="26" fill="#18242d" font-size="15" font-weight="600">每步已执行动作数</text>
 ${seqs.map(({r,i},j)=>`<g transform="translate(${22+j*193},48)"><path stroke="${palette[i%palette.length]}" d="M0 0h22" stroke-width="2.8"/><text x="28" y="4">${e(shorten(group(r),11))}</text></g>`).join('')}
 ${Array.from({length:5},(_,j)=>`<path d="M54 ${y(j*inc)}H742" stroke="#e4eaef"/><text x="44" y="${y(j*inc)+4}" text-anchor="end">${j*inc}</text>`).join('')}
 ${s.runs.map((r,i)=>r.release!=null&&r.release<=s.t?`<path d="M${x(r.release)} 70V250" stroke="${palette[i%palette.length]}" stroke-dasharray="4 4"/><text x="${x(r.release)}" y="66" text-anchor="middle" fill="${palette[i%palette.length]}" font-size="13">T${r.release}</text>`:'').join('')}
 ${seqs.map(({i,pts,r})=>`<polyline fill="none" stroke="${palette[i%palette.length]}" stroke-width="2.4" stroke-linejoin="round" points="${pts.map(p=>x(p.t)+','+y(p.n)).join(' ')}"/>
 ${pts.map(p=>`<circle cx="${x(p.t)}" cy="${y(p.n)}" r="3.6" fill="white" stroke="${palette[i%palette.length]}" stroke-width="2"><title>${e(group(r))} · T${p.t} · 当步执行 ${p.n} 次</title></circle>`).join('')}`).join('')}
 ${Array.from({length:s.t+1},(_,t)=>t).map(t=>`<text x="${x(t)}" y="274" text-anchor="middle">T${t}</text>`).join('')}
 <text x="54" y="294" font-size="13" fill="#7c8d99">按当步已执行动作计数。</text></svg>`
}
function elapsedSvg(s){
 if(s.t<max(s))return ''
 const rows=(s.historicalMeta?.comparison?.tables?.elapsed_effects||[]).filter(r=>String(r.item_name||'').includes('EVID')&&String(r.comparison||'').includes('early_minus_late'))
 if(!rows.length)return ''
 const maxAbs=Math.max(1,...rows.map(r=>Math.abs(Number(r.mean_delta_difference)||0)))
 const zeroY=144,scale=76/maxAbs
 return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="305" viewBox="0 0 800 305" style="${chartFont}" fill="#546672">
 <rect width="800" height="305" fill="white"/><text x="20" y="26" fill="#18242d" font-size="15" font-weight="600">来源引用 (EVID) 等时长校正净效应（早通报 − 晚通报）</text>
 <text x="774" y="26" text-anchor="end" font-size="13">扣除同期无通报组自然变化</text>
 <path d="M70 ${zeroY}H740" stroke="#94a3b8" stroke-width="1.4"/>
 ${rows.map((r,idx)=>{
   const val=Number(r.mean_delta_difference)||0,cx=70+(idx+.5)*670/rows.length,h=Math.abs(val)*scale,y=val>=0?zeroY-h:zeroY
   const col=val>=0?'#087958':'#ad6328'
   return `<rect x="${cx-44}" y="${y}" width="88" height="${Math.max(2,h)}" rx="4" fill="${col}" opacity=".88"><title>+${e(r.elapsed_steps)} 步：${val.toFixed(3)}（n=${e(r.n_complete_users)}）</title></rect>
   <text x="${cx}" y="${val>=0?y-8:y+h+16}" text-anchor="middle" fill="${col}" font-weight="600">${val>0?'+':''}${val.toFixed(3)}</text>
   <text x="${cx}" y="254" text-anchor="middle" fill="#18242d">发布后 +${e(r.elapsed_steps)} 步</text>
   <text x="${cx}" y="272" text-anchor="middle" font-size="13">有效 n=${e(r.n_complete_users)}/${e(r.n_users)}</text>`
 }).join('')}
 <text x="70" y="294" font-size="13" fill="#7c8d99">正值表示在相同暴露时长下，早通报组相对晚通报组的 EVID 净提升更高。</text></svg>`
}
function repostFunnelSvg(s){
 const Tmax=Math.max(1,s.t)
 const seqs=s.runs.map((r,i)=>({r,i,pts:r.frames.filter(f=>f.step<=s.t).map(f=>({t:f.step,n:forwards(r,f.step).filter(z=>f.state.posts[z.m.post_id]?.announcement_id).length}))}))
 if(s.historicalMeta?.case_id!=='jiangxi'){
   const rows=s.runs.map(r=>r.frames.slice(0,s.t+1).map(f=>forwards(r,f.step).length))
   const limit=Math.max(1,...rows.flat()),dx=Math.min(40,524/rows[0].length)
   return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="305" viewBox="0 0 800 305" fill="#546672" style="${chartFont}"><rect width="800" height="305" fill="white"/><text x="22" y="28" font-weight="600">转发输入已读人次 · 截至 T${s.t}</text>
   ${rows.map((counts,i)=>`<g transform="translate(20 ${60+i*48})"><text y="20">${e(shorten(group(s.runs[i]),11))}</text>${counts.map((n,j)=>`<rect x="${170+j*dx}" width="${dx-3}" height="30" rx="3" fill="${palette[i]}" fill-opacity="${.07+.93*n/limit}"/><text x="${168+(j+.5)*dx}" y="20" text-anchor="middle" fill="${n>limit*.5?'white':'#546672'}">${n}</text>`).join('')}<text x="740" text-anchor="middle" y="20">${counts.reduce((a,b)=>a+b,0)}</text></g>`).join('')}
   ${rows[0].map((n,j)=>`<text x="${188+(j+.5)*dx}" y="266" text-anchor="middle">T${j}</text>`).join('')}<text x="760" text-anchor="middle" y="266">合计</text></svg>`
 }
 const top=Math.max(5,...seqs.flatMap(q=>q.pts.map(p=>p.n)))
 const x=t=>48+330*t/Tmax,y=v=>238-152*v/top
 const totals=seqs.map(q=>q.pts.reduce((a,p)=>a+p.n,0))
 const refs=s.runs.map(r=>r.frames.filter(f=>f.step<=s.t).reduce((a,f)=>a+data(f,'ref').length,0))
 const reads=s.runs.map(r=>r.frames.filter(f=>f.step<=s.t).reduce((a,f)=>a+data(f,'see').length,0))
 const stages=[['通报已读',reads[1]||0,reads[2]||0],['通报根帖回应',refs[1]||0,refs[2]||0],['转发二次浏览',totals[1]||0,totals[2]||0]]
 const fMax=Math.max(1,...stages.flatMap(([,a,b])=>[a,b]))
 return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="305" viewBox="0 0 800 305" style="${chartFont}" fill="#546672">
 <rect width="800" height="305" fill="white"/>
 <text x="20" y="26" fill="#18242d" font-size="15" font-weight="600">通报的二次浏览趋势与累计互动</text>
 <path d="M48 238H386" stroke="#cbd5e1"/><path d="M48 86V238" stroke="#cbd5e1"/>
 ${seqs.slice(1).map(({i,pts,r})=>`<polyline fill="none" stroke="${palette[i]}" stroke-width="2.5" points="${pts.map(p=>x(p.t)+','+y(p.n)).join(' ')}"/>
 ${pts.map(p=>p.n?`<circle cx="${x(p.t)}" cy="${y(p.n)}" r="3.6" fill="white" stroke="${palette[i]}" stroke-width="2"><title>${e(group(r))} · T${p.t} · 转发路径浏览 ${p.n} 人次</title></circle>`:'').join('')}`).join('')}
 ${[0,4,8,12].filter(t=>t<=s.t).map(t=>`<text x="${x(t)}" y="258" text-anchor="middle">T${t}</text>`).join('')}
 <text x="48" y="76" font-size="13">当步转发路径浏览（人次）</text>
 <g transform="translate(432,76)">
  <text x="0" y="0" font-size="13" fill="#087958" font-weight="600">■ 早通报组（T4）</text>
  <text x="145" y="0" font-size="13" fill="#ad6328" font-weight="600">■ 晚通报组（T8）</text>
  ${stages.map(([lbl,v1,v2],k)=>{
    const yy=24+k*60
    return `<text x="0" y="${yy}" fill="#18242d" font-weight="500">${lbl}</text>
    <rect x="0" y="${yy+8}" width="${Math.max(0,260*v1/fMax)}" height="14" rx="3" fill="#087958" opacity=".88"/><text x="${Math.max(0,260*v1/fMax)+8}" y="${yy+19}" fill="#087958" font-weight="600">${v1}</text>
    <rect x="0" y="${yy+26}" width="${Math.max(0,260*v2/fMax)}" height="14" rx="3" fill="#ad6328" opacity=".88"/><text x="${Math.max(0,260*v2/fMax)+8}" y="${yy+37}" fill="#ad6328" font-weight="600">${v2}</text>`
  }).join('')}
 </g>
 <text x="20" y="294" font-size="13" fill="#7c8d99">按粉丝互动输入链统计声明浏览人次（允许重复接触），区分直接送达与二次转发传播。</text></svg>`
}
function individualShiftSvg(s,itemName){
 const item=itemName||activeScaleItem(s)
 if(!item)return ''
 const baseStep=s.historicalMeta?.case_id==='jiangxi'&&s.t>=3&&at(s.runs[0],3)?.assessments?.some(a=>a.item_name===item)?3:0
 const endStep=[...s.runs[0].frames].reverse().find(f=>f.step<=s.t&&f.assessments?.some(a=>a.item_name===item))?.step
 if(endStep==null||endStep<=baseStep)return ''
 const stats=s.runs.map((r,i)=>{
   const getMap=st=>{const m=new Map();for(const a of (at(r,st)?.assessments||[]))if(a.item_name===item&&Number.isInteger(a.score)&&a.score>=1&&a.score<=5)m.set(a.user_id,a.score);return m}
   const b=getMap(baseStep),eMap=getMap(endStep)
   let up=0,same=0,down=0
   for(const [u,bv] of b){if(eMap.has(u)){const d=eMap.get(u)-bv;if(d>0)up++;else if(d<0)down++;else same++}}
   return {r,i,up,same,down,total:up+same+down}
 })
 return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="300" viewBox="0 0 800 300" style="${chartFont}" fill="#546672">
 <rect width="800" height="300" fill="white"/><text x="20" y="26" fill="#18242d" font-size="15" font-weight="600">T${baseStep} → T${endStep} · ${e(shorten(scaleTitle(item),39))}<title>${e(scaleLabel(item))}</title></text>
 <g transform="translate(20,48)"><rect width="12" height="12" fill="#087958"/><text x="18" y="10">上升 (Δ&gt;0)</text>
 <rect x="110" width="12" height="12" fill="#cbd5e1"/><text x="128" y="10">持平 (Δ=0)</text>
 <rect x="220" width="12" height="12" fill="#d97757"/><text x="238" y="10">下降 (Δ&lt;0)</text></g>
 ${stats.map((st,idx)=>{
   const yy=82+idx*48,W=420,den=Math.max(1,st.total),w1=W*st.up/den,w2=W*st.same/den,w3=W*st.down/den
   return `<text x="20" y="${yy+17}" fill="#18242d" font-weight="600">${e(shorten(group(st.r),12))}</text>
   <g transform="translate(195,${yy})">
    <rect x="0" y="0" width="${w1}" height="24" fill="#087958"/>
    <rect x="${w1}" y="0" width="${w2}" height="24" fill="#cbd5e1"/>
    <rect x="${w1+w2}" y="0" width="${w3}" height="24" fill="#d97757"/>
    <text x="${W+12}" y="17" font-size="13">↑${st.up} / =${st.same} / ↓${st.down}（n=${st.total}）</text>
   </g>`
 }).join('')}
 <text x="20" y="282" font-size="13" fill="#7c8d99">仅统计在 T${baseStep} 与 T${endStep} 均有有效整数评分的配对个体。</text></svg>`
}
function trendDashboard(s){
 const items=allScaleItems(s),cur=activeScaleItem(s)
 const c1=scaleTrendSvg(s,cur),c2=pulseSvg(s),c3=elapsedSvg(s),c4=repostFunnelSvg(s),c5=individualShiftSvg(s,cur)
 if(!c1&&!c2)return ''
 const cards=[
  [c1,'量表变化','点击测量点核对个体记录。有效作答人数可能随时间变化，均值变化不一定来自同一批人。'],
  [c5,'个体方向','只比较两个时点都有有效分数的成员。分数上升的含义取决于题目。'],
  [c2,'行为节奏','观察各组活动峰值是否同步。动作总量包括同一成员的多次行动。'],
  [c4,'转发与接触',s.historicalMeta?.case_id==='jiangxi'?'仅统计通报原帖。阅读、回应和二次浏览可能来自不同成员，不构成转化漏斗。':'深色表示该步更多转发输入被标记为浏览。按记录计次，不按人数去重。'],
  [c3,'对齐干预时间','将早、晚两组各自的发布时刻设为起点，再扣除同期无通报组变化。']
 ].filter(([svg])=>svg)
 return `<div class="spread section"><h2>测量与传播</h2><div class="row">${items.length?`<small>量表题目</small><select id="scaleItem" aria-label="选择量表维度">${items.map(n=>`<option value="${e(n)}" ${n===cur?'selected':''}>${e(scaleLabel(n))}</option>`).join('')}</select>`:''}</div></div>
 <div class="chartGrid">${cards.map(([svg,title,tip],i)=>`<section class="chartCard"><div><small>FIG. 0${i+1}</small><h3>${title}</h3><p>${tip}</p></div>${svg}</section>`).join('')}</div>`
}
function buildHtmlReport(s){
 const hm=s.runs[0]?.mode==='historical'?s.historicalMeta:null,p=hm?.provenance||{},v=hm?.verification||{}
 const curItem=activeScaleItem(s)
 // Illustrative records follow the roster order, not a ranking.
 const rEarly=s.runs[1]||s.runs[0]
 const sampleIds=Object.keys(rEarly.frames[0].state.users).slice(0,3)
 const caseCards=sampleIds.map(uid=>{
   const u0=person(rEarly.frames[0],uid)
   const cols=s.runs.map((r,i)=>{
     const acts=r.frames.filter(f=>f.step<=s.t).flatMap(f=>done(f).filter(a=>a.user_id===uid))
     const cmts=acts.filter(a=>a.text).slice(0,2)
     const lastMem=r.frames.filter(f=>f.step<=s.t).flatMap(f=>(f.memories||[]).filter(m=>m.user_id===uid)).at(-1)
     return `<td><b>${e(group(r))}</b><br/>执行 ${acts.length} 次${cmts.map(c=>`<p>「T${c.step}」${e(c.text.slice(0,90))}${c.text.length>90?'…':''}</p>`).join('')}${lastMem?`<small>记忆：${e(lastMem.memory.slice(0,80))}</small>`:''}</td>`
   }).join('')
   return `<h4>${e(u0.name)}（${e(uid)} · ${e(u0.role)}）</h4><p>${e(u0.profile||'')}</p><table><tr>${cols}</tr></table>`
 }).join('')
 return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${e(s.name)} · 研究分析报告</title>
 <style>body{font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;max-width:980px;margin:32px auto;padding:0 24px;color:#18242d;line-height:1.75;background:#fafbfc}
 h1{font-size:26px;margin-bottom:6px}h2{font-size:19px;margin-top:34px;border-bottom:2px solid #087958;padding-bottom:6px}h3{font-size:15px;margin-top:20px}
 .meta{background:#e9f6f1;border-left:4px solid #087958;padding:14px 18px;border-radius:6px;font-size:13px;margin:16px 0}
 .fig{background:white;border:1px solid #dbe2e8;border-radius:8px;padding:14px;margin:16px 0}svg{width:100%;height:auto;display:block}
 table{width:100%;border-collapse:collapse;background:white;margin:14px 0;font-size:13px}th,td{border:1px solid #dbe2e8;padding:8px 10px;text-align:left;vertical-align:top}th{background:#eef3f6}
 .foot{margin-top:40px;font-size:12px;color:#64748b;border-top:1px solid #dbe2e8;padding-top:14px}@media print{body{background:white;margin:0;max-width:none}.fig{break-inside:avoid}}</style></head>
 <body><h1>${e(s.name)} · 实验分析报告</h1>
 <div class="meta"><b>数据来源：</b>${e(origins[s.runs[0].mode])} · 观察截止 <b>T${s.t}</b><br/>
 ${hm?`<b>模型与参数：</b>${e(p.model||'')} · seed=${e(p.seed)} · ${e(p.n_users)} 人 · ${e(p.n_steps)} 步 · 配对校验 ${hm.comparison?.pairing_check?.valid?'通过（valid=true）':'请核对归档验证表'}<br/><b>边界说明：</b>${e(p.boundary_note||'')}`:'<b>边界说明：</b>规则合成演示记录，未使用付费模型或真实观测。'}</div>
 <h2>一、研究问题与核心发现</h2><p>${e(hm?.question||s.name)}</p><h3>${e(observation(s).title)}</h3><p>${e(observation(s).text)}</p><p>${e(observation(s).ask)}</p><p>${e(finding(s)||'')}</p>
 ${notes(s).length?`<h3>研究者批注</h3>${notes(s).map(n=>`<p style="white-space:pre-wrap;overflow-wrap:anywhere"><b>${e(n.context)}</b>　${e(n.text)}</p>`).join('')}`:''}
 ${historicalComparison(s)}
 <h2>二、多维趋势与传播动力学图表</h2>
 <div class="fig">${scaleTrendSvg(s,curItem)}</div>
 <div class="fig">${pulseSvg(s)}</div>
 <div class="fig">${repostFunnelSvg(s)}</div>
 ${elapsedSvg(s)?`<div class="fig">${elapsedSvg(s)}</div>`:''}
 ${individualShiftSvg(s,curItem)?`<div class="fig">${individualShiftSvg(s,curItem)}</div>`:''}
 <h2>三、名单前 3 名成员的跨组记录摘录</h2>${caseCards}
 <div class="foot">由 SOCIUS · 人智协同社会计算实验平台自动生成（只读脱敏归档，支持浏览器直接打印为 PDF）。</div></body></html>`
}
export function analysis(s){
 if(!s.runs?.length||s.loadingExp||s.expError)return `${header(s)}${experimentGate(s,'analysis')}`
 const actors=values(frame(s,0,0).state.users)
 return `${header(s)}<div class="scroll grow" id="paper"><main class="reports">
 <div class="spread"><div class="row gap"><h1>实验分析</h1>${source(s.runs[0].mode)}<span class="muted cut">${e(s.name)}</span></div>
 <div class="row">${btn('go:studio','回到控制室','studio')}${btn('download:html','导出研究报告 (HTML)','report','btn')}${btn('download:zip','下载实验包','download','btn primary')}</div></div>
 <div class="spread modebar">${tabs('mode',modes,s.mode)}
 <div class="row"><small>观察截止</small><input id="cutoff" type="range" value="${s.t}" min="0" max="${max(s)}" aria-label="观察截止"><b>T${s.t}</b>${btn('time:'+max(s),'最新快照','next','link')}</div></div>
 ${s.mode==='validity'?renderValidityPanel(s):`
 ${s.mode==='overview'?reading(s):''}
 <div class="plotSpace">
 <div class="fig"><div class="spread wrap">
 <div class="row"><select id="metric" aria-label="指标">${Object.entries(metrics).filter(([k])=>s.historicalMeta?.case_id!=='employment'||!['sent','see','claim','check','ref'].includes(k)).map(([k,[l]])=>`<option value="${k}" ${k===s.metric?'selected':''}>${l}</option>`).join('')}</select>
 ${s.mode==='individual'?`<select id="uid">${actors.map((u,i)=>`<option value="${e(u.user_id)}" ${s.uid===u.user_id?'selected':''}>${e(u.name||u.user_id)}</option>`).join('')}</select>`:''}
 <select id="from" aria-label="局部放大">${Array.from({length:Math.max(1,s.t)},(_,i)=>`<option value="${i}" ${s.from===i?'selected':''}>${i?'放大 · 从 T'+i:'完整区间'}</option>`).join('')}</select></div>
 <div class="row">${btn('download:svg','SVG','download','quiet')}${btn('download:png','PNG','download','quiet')}</div></div>
 ${plot(s)}<div class="spread"><div class="row">${s.runs.map((r,i)=>`<button class="legend ${s.hidden.includes(i)?'off':''}" data-do="legend:${i}">${dot(palette[i%palette.length])} ${e(group(r))}</button>`).join('')}</div><small id="tipChart">点击数据点查看证据</small></div></div>
 ${compare(s)}</div>
 ${s.mode==='overview'?overview(s):''}
 ${s.mode==='overview'&&finding(s)?`<div class="finding spread"><p>${finding(s)}</p>${btn('checkClaim','查看停保提及','up','link')}</div>`:''}
 ${s.mode==='individual'?individual(s):s.mode==='compare'?distribution(s)+trendDashboard(s)+historicalComparison(s)+matrix(s):s.mode==='time'?timeTable(s):trendDashboard(s)+historicalComparison(s)+matrix(s)}`}
 </main></div>`
}
function timeTable(s){
 return `<h2 class="section">逐步明细 · ${label(s)}</h2><div class="tableScroll"><table><thead><tr><th>时间步</th>${s.runs.map(r=>'<th>'+e(group(r))+' · 当步 / 累计</th>').join('')}</tr></thead><tbody>
 ${Array.from({length:s.t-s.from+1},(_,j)=>s.from+j).map(t=>`<tr><td>${btn('time:'+t,'T'+t,'clock','link')}</td>${s.runs.map((r,i)=>{const p=seriesFor(s,r)[t];return '<td>'+(p?btn('point:'+i+':'+t+':'+s.metric,p.n+' / '+p.sum,'up','link'):'—')+'</td>'}).join('')}</tr>`).join('')}</tbody></table></div>`
}
export function results(s){
 return s.runs.flatMap((r,i)=>r.frames.filter(f=>f.step<=s.t).map(f=>({
  origin:origins[r.mode],run_id:r.id,condition:group(r),step:f.step,release:r.release,
  ...Object.fromEntries(Object.keys(metrics).map(k=>[k,data(f,k).length]))
 })))
}
export async function exportRun(s,type){
 const name='socius-'+s.runs[0].mode+'-T'+s.t
 if(type==='html')return download(name+'-report.html',buildHtmlReport(s),'text/html;charset=utf-8')
 const svg=new XMLSerializer().serializeToString(document.querySelector('#trend'))
 if(type==='svg')return download(name+'.svg',svg,'image/svg+xml')
 if(type==='png')return saveBlob(name+'.png',await svgToPng(svg))
 const stats=csv(results(s))
 if(type==='csv')return download(name+'.csv',stats,'text/csv;charset=utf-8')
 const origin=origins[s.runs[0].mode],config=s.runs.map(r=>({id:r.id,condition:group(r),seed:r.config.seed,n:r.config.n_users,steps:r.config.n_steps,release:r.release}))
 const lines=['# '+s.name,origin+' · 观察截止 T'+s.t,s.historicalMeta?s.historicalMeta.question:s.temp?'仅据已打开的快照。需另行核对源任务。':question+'\n\n基于独立合成材料，未使用模型或真实观测。通报语境参考 [媒体转引]('+link+')。T 表示实验步。', '## 对照结果',observation(s).text,observation(s).ask,finding(s),...s.runs.map(r=>group(r)+' · '+r.id+'　'+(at(r,s.t)?Object.keys(metrics).map(k=>metrics[k][0]+' '+series(r,s.t,k).at(-1).sum).join('，'):'该步尚未提交')),'## 数据说明',s.historicalMeta?'历史模拟回放，各条件基线独立列出，未重跑实验。推荐依据见各组配置，触发消息与互动事件请参阅 actions 和 inputs。':s.temp?'请按原运行目录核对初始化信息。':'baseline.json 为共享初始状态。配置中的干预材料属于预设，投递请查 exposures.csv。规则按编号、种子、步号与推荐内容长度决定互动，测评分数由编号、种子、步号和短期记忆长度取模生成。不能作为独立实测。','汇总表按步统计，上述正文累计至观察截止，关注关系取当步存量。各指标按已提交日志计算，不把成员视为独立重复。未做显著性检验。图表使用当前指标、窗口、可见组别与个体范围。',...Object.entries(metrics).map(([k,[l,d]])=>'- '+k+' · '+l+'　'+d)]
 const files={'README.md':lines.join('\n\n'),'report.html':buildHtmlReport(s),'config.json':JSON.stringify({origin,config,design:s.historicalMeta?s.runs.map(r=>({id:r.id,config:r.config,mechanism:r.mechanism})):s.temp?undefined:s.cfg,until:s.t},null,2),'by-step.csv':stats,'trend.svg':svg}
 if(s.historicalMeta)files['baseline.json']=JSON.stringify({origin,groups:s.runs.map(r=>({id:r.id,state:r.frames[0].state}))});else if(!s.temp)files['baseline.json']=JSON.stringify({origin,shared:s.runs[0].frames[0].state},null,2)
 for(const k of ['actions','inputs','exposures','assessments','relations','memories','posts','comments']){
   const records=s.runs.flatMap(r=>history(r,s.t,null,k).map(x=>({origin,group:group(r),run:r.id,...x})))
   files[k+'.csv']=csv(records,[...new Set(records.flatMap(Object.keys))])
 }
 saveBlob(name+'.zip',zip(files))
}
