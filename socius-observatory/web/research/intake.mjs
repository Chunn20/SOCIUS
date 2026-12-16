import {parseDataset} from './import.mjs'
import {btn,e,download} from './ui.mjs'

const formats={
 people:['数字人口',1,'8–50 名成员，化名唯一。替换草稿中的名单和人数。',[
 ['name','化名','昵称','姓名','nickname'],['age','年龄'],['role','角色','职业'],['profile','画像','简介','bio']]],
 env:['平台环境',2,'一行配置。初始关注概率 0.05–0.8，每步推荐 1–8 条。排序权重为 0–3，写入设计和配置导出。结构预演只近似使用关注概率。',[
 ['follow_probability','初始关注概率','关注密度'],['recommendation_count','每步推荐数','推荐数'],['popularity_weight','热度权重'],['interest_weight','兴趣权重'],['social_weight','社交权重'],['recency_weight','时效权重']]],
 event:['事件干预',3,'一行干预正文，最多 800 字。单因素设计可附投放步，三组时机设计沿用原来的早晚步。结构预演最多显示 600 字。',[
 ['stimulus_text','干预正文','事件正文','通报','text','content','正文'],['intervention_step','投放步','step']]],
 posts:['社媒帖子',3,'最多读取 1000 行。筛选后按原顺序写入 1–50 条初始帖，保留重复帖，共限 2000 字。类型与日期只用于筛选，结构预演只取首帖前 450 字。',[
 ['text','正文','帖子内容','微博正文','内容','content','full_text','body','微博内容'],['type','内容类型','类型','post_type'],['date','发布时间','日期','created_at','时间','timestamp']]]
}
const example={
 people:Array.from({length:8},(_,i)=>['成员'+(i+1),21+i,'成员','合成示例']),
 env:[[0.2,4,1,1,1,1]],event:[['合成示例，请核对原始出处。',4]],posts:[['合成示例，大家如何判断消息的来源？','原帖','2025-01-01'],['合成示例，我也想知道。','评论','2025-01-02']]
}
const required=k=>['name','age','text','stimulus_text'].includes(k)
export function intake(s,kind,open,commit){
 const p=s.activeProject
 let data,map,version=0
 const $=q=>document.querySelector('dialog '+q)
 const show=()=>{
  const [label,,tip,fields]=formats[kind]
  open('导入研究数据',`<div class="intake stack">
   <div class="tabs">${Object.entries(formats).map(([id,[title]])=>`<button type="button" data-kind="${id}" class="${id===kind?'on':''}">${title}</button>`).join('')}</div>
   <div><b>${label}　·　${e(p.title)}</b><p>${tip}</p>
   <small>${fields.map(([k,l])=>l+(required(k)?' *':'')).join('　')}</small></div>
   <div class="dropData"><input type="file" id="materialFile" aria-label="选择研究数据" accept=".csv,.json"><button class="link" id="sampleFile">下载示例 CSV</button></div>
   <small>仅在浏览器解析 UTF-8 CSV 或 JSON 对象数组，最大 1 MiB。请使用有权处理的脱敏资料。确认后映射内容会保存在本机草稿，未映射字段不会写入。</small>
   <div id="mapFields"></div><div id="screenPosts" class="row wrap"></div><div id="previewData"></div>
   <div class="modalActions spread"><div id="importState" role="status">请选择文件</div><div class="row">${btn('close','取消','','quiet')}<button class="btn primary" id="applyMaterial" disabled>确认写入当前草稿</button></div></div>
  </div>`)
  for(const b of document.querySelectorAll('[data-kind]'))b.onclick=()=>{version++;kind=b.dataset.kind;show()}
  $('#sampleFile').onclick=()=>download(kind+'.csv','\uFEFF'+[fields.map(f=>f[0]),...example[kind]].map(row=>row.join(',')).join('\r\n'),'text/csv;charset=utf-8')
  $('#materialFile').onchange=async ev=>{
   const file=ev.target.files[0],v=++version
   $('#applyMaterial').disabled=true
   $('#mapFields').innerHTML=$('#previewData').innerHTML=$('#screenPosts').innerHTML=''
   try{
    if(!file||file.size>1048576)throw Error('请选择 1 MiB 以内的文件')
    const raw=await file.text()
    if(v!==version||!ev.target.isConnected)return
    if(raw.includes('�'))throw Error('请先将文件另存为 UTF-8')
    data=parseDataset(file.name,raw,kind==='posts'?1000:50)
    if(data.n>(['event','env'].includes(kind)?1:kind==='posts'?1000:50))throw Error('行数超出该类型上限，请先筛选')
    map=Object.fromEntries(fields.map(([k,...aliases])=>[k,data.headers.findIndex(h=>[k,...aliases].includes(h.toLowerCase().trim()))]))
    $('#mapFields').innerHTML=fields.map(([k,l])=>`<label>${l}${required(k)?' *':''}<select data-map="${k}"><option value="-1">不导入</option>${data.headers.map((h,i)=>`<option value="${i}" ${map[k]===i?'selected':''}>${e(h)}</option>`).join('')}</select></label>`).join('')
    $('#mapFields').onchange=ev=>{map[ev.target.dataset.map]=+ev.target.value;filters();preview()}
    filters();preview()
   }catch(err){$('#importState').textContent=err.message}
  }
 }
 function filters(){
  if(kind!=='posts')return
  const types=[...new Set(data.preview.map(r=>String(r[map.type]??'').trim()).filter(Boolean))]
  const holder=$('#screenPosts'),prior=$('#onlyType')?.value,day=$('#beforeDate')?.value
  holder.innerHTML=(map.type>=0?`<label>保留类型 <select id="onlyType"><option value="">全部类型</option>${types.map(x=>`<option value="${e(x)}" ${x===prior?'selected':''}>${e(x)}</option>`).join('')}</select></label>`:'')+
   (map.date>=0?`<label>早于 <input type="date" id="beforeDate" value="${day||''}"></label><small>按原文日期 YYYY-MM-DD，不换算时区。留空不限。</small>`:'')
  holder.onchange=preview
 }
 function preview(){
  const [,stage,,fields]=formats[kind],selected=fields.filter(([k])=>map[k]>=0)
  let rows=data.preview.map(r=>Object.fromEntries(selected.map(([k])=>[k,String(r[map[k]]??'').trim()])))
  const apply=$('#applyMaterial')
  apply.disabled=true
  const type=$('#onlyType')?.value,date=$('#beforeDate')?.value
  if(type)rows=rows.filter(r=>r.type===type)
  if(date){
   for(const row of rows){
    const day=row.date?.slice(0,10)
    if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day){
     $('#previewData').textContent=''
     $('#importState').textContent='发布时间须以有效 YYYY-MM-DD 日期开头'
     return
    }
   }
   rows=rows.filter(r=>r.date.slice(0,10)<date)
  }
  $('#previewData').innerHTML=`<small>共 ${data.n} 行 · 选中 ${rows.length} 行 · 预览前 ${Math.min(5,rows.length)} 行</small><div class="tableScroll"><table><thead><tr>${selected.map(([,l])=>`<th>${l}</th>`).join('')}</tr></thead><tbody>${rows.slice(0,5).map(r=>`<tr>${Object.values(r).map(x=>`<td>${e(x.slice(0,120))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
  const fail=msg=>{$('#importState').textContent=msg}
  if(!rows.length||rows.length>50)return fail("请筛选至 1–50 条记录")
  if(!selected.length||fields.some(([k])=>required(k)&&rows.some(r=>!r[k])))return fail('请映射所需字段并检查空值')
  if(new Set(selected.map(([k])=>map[k])).size!==selected.length)return fail('请勿重复映射同一列')
  const patch={},first=rows[0]
  if(kind==='people'){
   if(data.n<8||rows.some(r=>!Number.isInteger(+r.age)||+r.age<18||+r.age>100)||new Set(rows.map(r=>r.name)).size!==data.n)return fail('需要 8–50 个不同化名，年龄为 18–100 的整数')
   Object.assign(patch,{people:rows.map(r=>({name:r.name,role:r.role||'成员',profile:r.profile||'未填写',demographic:{age:+r.age}})),n_users:data.n,cohortSource:'uploaded',peopleSource:'研究者导入 · '+data.n+' 人',cohortMeta:null,savedCohortId:''})
  }else if(kind==='posts'){
   patch.seed_posts_text=rows.map(r=>r.text.replace(/[\r\n]+/g,' ')).join('\n')
   if(patch.seed_posts_text.length>2000)return fail('初始帖超过 2000 字，请先筛选')
  }else if(kind==='event'){
   if(!['single_factor','timing_3arm'].includes(p.paradigm))return fail('仅支持单因素或三组时机设计，请先选择范式')
   if(first.stimulus_text.length>800)return fail('干预正文超过 800 字')
   patch.stimulus_text=first.stimulus_text
   if(first.intervention_step){
    if(p.paradigm!=='single_factor')return fail('三组设计请取消投放步映射')
    const n=+first.intervention_step
    if(!Number.isInteger(n)||n<1||n>p.n_steps)return fail('投放步须为 1–'+p.n_steps+' 的整数')
    patch.intervention_step=n
   }
  }else for(const [k,l] of selected){
   const n=Number(first[k])
   if(!first[k]||!Number.isFinite(n)||(k==='follow_probability'?n<.05||n>.8:k==='recommendation_count'?!Number.isInteger(n)||n<1||n>8:n<0||n>3))return fail(l+' 超出范围')
   patch[k]=n
  }
  $('#importState').textContent='将替换草稿中的'+({people:'人口与人数',posts:'全部初始帖',event:'对应干预字段',env:'已映射参数'})[kind]
  apply.disabled=false
  apply.onclick=()=>commit(p,patch,stage)
 }
 show()
}
