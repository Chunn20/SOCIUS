// Optional Empirical Validity Entry inside #analysis.
// Restrained and compact when no external human data is present; zero fabricated numbers.
import {e,btn,icon,dot} from './ui.mjs'
import {group,origins} from './core.mjs'
import {at,done} from './frames.mjs'

export const HUMAN_BENCHMARK_TEMPLATE=`group_id,item_name,mean_score,sd_score,n,subgroup
none,EVID,2.10,0.85,120,all
early,EVID,3.40,0.92,118,all
late,EVID,2.75,0.88,122,all`

export function parseBenchmarkFile(filename,text){
 const trimmed=String(text||'').trim()
 if(!trimmed)throw Error('导入文件为空')
 let rows=[]
 if(filename.toLowerCase().endsWith('.json')){
  const parsed=JSON.parse(trimmed)
  rows=Array.isArray(parsed)?parsed:(Array.isArray(parsed.rows)?parsed.rows:[])
 }else{
  const lines=trimmed.split(/\r?\n/).filter(Boolean)
  if(lines.length<2)throw Error('CSV 至少需要表头与一行数据')
  const headers=lines[0].split(',').map(x=>x.trim().replace(/^"|"$/g,''))
  rows=lines.slice(1).map(line=>{
   const cols=line.split(',').map(x=>x.trim().replace(/^"|"$/g,''))
   return Object.fromEntries(headers.map((h,i)=>[h,cols[i]??'']))
  })
 }
 const cleaned=rows.map(r=>({
  group_id:String(r.group_id||r.condition||r.group||'').trim(),
  item_name:String(r.item_name||r.metric||r.dimension||'').trim(),
  mean_score:r.mean_score!==''&&r.mean_score!=null?Number(r.mean_score):null,
  sd_score:r.sd_score!==''&&r.sd_score!=null?Number(r.sd_score):null,
  n:r.n!==''&&r.n!=null?Number(r.n):null,
  subgroup:String(r.subgroup||'all').trim()||'all'
 })).filter(r=>r.group_id&&r.item_name&&Number.isFinite(r.mean_score))
 if(!cleaned.length)throw Error('未识别到合法数据行（需包含 group_id、item_name 与数值型 mean_score）')
 return {filename,uploadedAt:new Date().toISOString(),rows:cleaned}
}

function computeSimulationGroupMeans(s){
 const out=[]
 for(const r of (s.runs||[])){
  const f=at(r,s.t)
  if(!f)continue
  const byItem=new Map()
  for(const a of (f.assessments||[])){
   if(!Number.isInteger(a.score)||a.score<1||a.score>5)continue
   if(!byItem.has(a.item_name))byItem.set(a.item_name,new Map())
   byItem.get(a.item_name).set(a.user_id,a.score)
  }
  for(const [item,uMap] of byItem){
   const vals=[...uMap.values()]
   if(!vals.length)continue
   const mean=vals.reduce((a,b)=>a+b,0)/vals.length
   const sd=vals.length>1?Math.sqrt(vals.reduce((a,v)=>a+(v-mean)**2,0)/(vals.length-1)):null
   out.push({run_id:r.id,group_id:r.groupId||r.id,label:group(r),item_name:item,mean,sd,n:vals.length})
  }
 }
 return out
}

export function renderValidityPanel(s){
 const bench=s.externalBenchmark||null
 const simMeans=computeSimulationGroupMeans(s)
 const runs=s.runs||[]
 const seeds=[...new Set(runs.map(r=>r.config?.seed).filter(x=>x!=null))]
 const models=[...new Set(runs.map(r=>r.model||r.config?.simulation_model).filter(Boolean))]
 const totalExecuted=runs.reduce((acc,r)=>acc+r.frames.filter(f=>f.step<=s.t).reduce((a,f)=>a+done(f).length,0),0)

 let matched=[]
 if(bench){
  matched=bench.rows.map(hr=>{
   const sim=simMeans.find(sm=>
    (sm.group_id.toLowerCase()===hr.group_id.toLowerCase()||sm.label.includes(hr.group_id))&&
    (sm.item_name===hr.item_name||sm.item_name.includes(hr.item_name))
   )
   const diff=sim?(sim.mean-hr.mean_score):null
   return {human:hr,sim,diff}
  })
 }
 const pairedValid=matched.filter(m=>m.sim&&m.human.subgroup==='all')
 const mae=pairedValid.length?pairedValid.reduce((a,m)=>a+Math.abs(m.diff),0)/pairedValid.length:null
 let ateCompare=null
 if(pairedValid.length>=2){
  const a=pairedValid[0],b=pairedValid[1]
  const humAte=b.human.mean_score-a.human.mean_score
  const simAte=b.sim.mean-a.sim.mean
  ateCompare={
   pair:`${b.human.group_id} − ${a.human.group_id}`,
   humanAte:humAte,simAte:simAte,
   signMatch:(humAte===0&&simAte===0)||(humAte*simAte>0)
  }
 }

 return `<section class="valRoot">
  <div class="valCompactHead spread wrap">
   <div>
    <h2>外部实证效度检验（可选）</h2>
    <p>常规模拟分析无需提供真人数据。如您持有外部实证对照基线，可在浏览器本地导入 CSV/JSON 核对组均值、处理效应方向与群体差异（不上传至外部服务器）。</p>
   </div>
   <div class="row wrap" style="gap:8px">
    ${btn('valDownloadTpl','下载模板 (CSV)','download','btn')}
    ${btn('valPickFile','导入外部基线','upload','btn primary')}
    ${bench?btn('valClearBench','清除','x','quiet'):''}
    <input type="file" id="valBenchmarkFile" accept=".csv,.json" hidden>
   </div>
  </div>

  ${!bench?`
  <div class="valCalmEmpty">
   <p><b>当前未导入外部真人数据。</b>系统不会编造对照基线或效度分值；左侧「实验概览 / 时间演化 / 条件比较 / 个体轨迹」均可正常独立使用。</p>
   <div class="valKvRow">
    <span>当前记录来源：<b>${e(origins[runs[0]?.mode]||'—')}</b></span>
    <span>模型：<b>${e(models.join(' / ')||'未记录')}</b></span>
    <span>随机种子：<b>${seeds.length?`${seeds.length} 个（${seeds.join(', ')}）`:'未记录'}</b></span>
    <span>累计执行动作：<b>${totalExecuted.toLocaleString()}</b></span>
   </div>
   ${seeds.length<=1?'<small class="muted">提示：当前归档为单次随机种子运行，暂不能评估多次重复之间的稳定性区间。</small>':''}
  </div>
  `:`
  <div class="valLoadedBox">
   <div class="spread wrap" style="margin-bottom:12px">
    <div class="row" style="gap:8px">
     <span class="plHonestPill ok">${dot('#15803D')}已导入：${e(bench.filename)}</span>
     <small>共 ${bench.rows.length} 行 · 匹配 ${matched.filter(m=>m.sim).length} 条模拟结果（第 ${s.t} 轮）</small>
    </div>
    ${mae!=null?`<small><b>均值绝对误差 MAE = ${mae.toFixed(3)}</b></small>`:''}
   </div>

   ${ateCompare?`<div class="valAteBar spread wrap">
    <div><b>处理效应方向对照（${e(ateCompare.pair)}）</b><small style="display:block">描述性对齐，不替代统计显著性检验</small></div>
    <div class="row gap mono" style="font-size:13px">
     <span>真人 Δ = <b>${ateCompare.humanAte>0?'+':''}${ateCompare.humanAte.toFixed(3)}</b></span>
     <span>模拟 Δ = <b>${ateCompare.simAte>0?'+':''}${ateCompare.simAte.toFixed(3)}</b></span>
     <span class="plMiniBadge ${ateCompare.signMatch?'ok':'warn'}">${ateCompare.signMatch?'方向一致':'方向相反'}</span>
    </div>
   </div>`:''}

   <div class="tableScroll">
    <table>
     <thead><tr><th>实验组</th><th>测量维度</th><th>子群体</th><th>真人均值 (n)</th><th>模拟均值 T${s.t} (n)</th><th>偏差 (模拟 − 真人)</th></tr></thead>
     <tbody>
      ${matched.map(m=>`<tr>
       <td><b>${e(m.human.group_id)}</b></td>
       <td>${e(m.human.item_name)}</td>
       <td>${e(m.human.subgroup)}</td>
       <td class="mono">${m.human.mean_score.toFixed(3)}${m.human.sd_score!=null?` ± ${m.human.sd_score.toFixed(2)}`:''} ${m.human.n?`(n=${m.human.n})`:''}</td>
       <td class="mono">${m.sim?`${m.sim.mean.toFixed(3)}${m.sim.sd!=null?` ± ${m.sim.sd.toFixed(2)}`:''} (n=${m.sim.n})`:'<span class="muted">当前轮次未匹配</span>'}</td>
       <td class="mono"><b>${m.diff!=null?(m.diff>0?'+':'')+m.diff.toFixed(3):'—'}</b></td>
      </tr>`).join('')}
     </tbody>
    </table>
   </div>
  </div>
  `}
 </section>`
}
