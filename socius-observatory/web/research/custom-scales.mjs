import {parseDataset} from './import.mjs'
import {e,btn} from './ui.mjs'

export const template='\uFEFF题目,1,2,3,4,5\r\n我会在转发前核对消息来源,非常不同意,不同意,一般,同意,非常同意\r\n我会主动查找不同观点,非常不同意,不同意,一般,同意,非常同意\r\n'
const object=x=>x&&typeof x==='object'&&!Array.isArray(x)
const clean=x=>typeof x==='string'?x.trim():''
const validScore=x=>/^(0|-?[1-9]\d*)$/.test(x)&&Number.isSafeInteger(Number(x))
function csvItems(text){
 const {headers,preview}=parseDataset('scale.csv',text,100000)
 const [name,...keys]=headers
 if(!['题目','题项','name'].includes(name)||keys.length<2||!keys.every(validScore))
   throw Error('第一列请填“题目”，后面用整数分值作列名，例如 1、2、3、4、5。')
 return preview.map(([name,...cells])=>({name,score:Object.fromEntries(keys.map((key,i)=>[key,cells[i]]).filter(([,v])=>clean(v)))}))
}
export function parseScale(filename,raw){
 let data
 if(/\.csv$/i.test(filename))data={items:csvItems(raw)}
 else if(/\.json$/i.test(filename)){
   try{data=JSON.parse(raw.replace(/^\uFEFF/,''))}catch{throw Error('JSON 格式有误，请检查引号、逗号和括号。')}
   if(Array.isArray(data))data={items:data}
 }else throw Error('请选择 CSV 或 JSON 量表。')
 if(!Array.isArray(data?.items)||!data.items.length)throw Error('量表至少需要一道题。JSON 请提供 items 数组。')
 const seen=new Map()
 const items=data.items.map((it,i)=>{
   const name=clean(it?.name),where='第 '+(i+1)+' 题'
   if(!name)throw Error(where+'缺少题目文字。')
   const item={name,score:{},nullable:true}
   if(it.item_id!=null){
     if(!clean(it.item_id))throw Error(where+'的题号须为非空文本。')
     item.item_id=clean(it.item_id)
   }
   for(const key of new Set([name,item.item_id||name])){
     if(seen.has(key))throw Error(where+'与第 '+seen.get(key)+' 题的题目或题号重复。')
     seen.set(key,i+1)
   }
   if(!object(it.score)||Object.keys(it.score).length<2)throw Error(where+'至少需要两个评分选项。')
   for(const [key,label] of Object.entries(it.score)){
     if(!validScore(key)||!clean(label))throw Error(where+'的评分须为整数，选项说明不能为空。')
     item.score[key]=clean(label)
   }
   if(it.timepoints!=null){
     if(!Array.isArray(it.timepoints)||!it.timepoints.length||it.timepoints.some(t=>!['T0','T1'].includes(t)))throw Error(where+'的施测阶段只能填 T0 或 T1。')
     item.timepoints=[...new Set(it.timepoints)]
   }
   if(clean(it.dimension))item.dimension=clean(it.dimension)
   return item
 })
 const title=clean(data.title)||clean(data.name)||clean(data.metadata?.source_name)||filename.replace(/\.[^.]+$/,'').trim()||'自定义量表'
 const uid=typeof crypto!=='undefined'&&typeof crypto.randomUUID==='function'?crypto.randomUUID():(Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10))
 return {id:'scale_'+uid,title,items}
}
export function availableScales(proj,saved=[]){
 return [...new Map([...saved,...(proj.customScales||[])].map(sc=>[sc.id,sc])).values()]
}
export function selectedScale(proj){
 return proj.customScales?.find(sc=>sc.id===proj.primary_scale_id)
}
export function assessmentBank(sc){
 return {demographic:{},metadata:{source_name:sc.title},items:sc.items}
}
export function selectCustom(proj,sc){
 const local=(proj.customScales ??= [])
 const same=local.find(x=>x.id===sc.id)
 if(!same)local.push(structuredClone(sc))
 proj.primary_scale_id=sc.id
 proj.provenance.primary_scale_id='researcher'
}
export function scalePicker(proj,saved,remember=false){
 const options=availableScales(proj,saved)
 return `<div class="uploadPanel">
  <div class="scaleBar"><div class="row wrap">
   ${btn('pickScale','上传量表','upload','btn')}
   ${btn('scaleTemplate','下载 CSV 模板','download','link')}
   <input type="file" id="scaleFile" hidden accept=".csv,.json">
  </div><label class="remember row"><input id="rememberUpload" type="checkbox" ${remember?'checked':''}>记住下一份上传的量表</label></div>
  <p>上传后自动选为主量表。支持 UTF-8 CSV 和 JSON（含 items），最大 512 KB。默认只存入本项目，记住后可在本浏览器的其他项目中选用。</p>
  <div id="scaleError" role="alert" hidden></div>
 </div>
 ${options.map(sc=>{
   const active=sc.id===proj.primary_scale_id
   const shared=saved.some(x=>x.id===sc.id)
   return `<div class="ownScale ${active?'on':''}">
    <button type="button" class="ownPick" data-do="setScale:${e(sc.id)}" aria-pressed="${active}">
     <b>${e(sc.title)}（${sc.items.length} 题）</b>
     <small>${active?'已选为主量表 · ':''}${shared?'已记住，可跨项目使用':'仅本项目'}</small>
    </button>
    <label class="remember row"><input type="checkbox" data-remember-scale="${e(sc.id)}" ${shared?'checked':''}>跨项目复用</label>
   </div>`
 }).join('')}`
}
export function scalePreview(sc){
 return `<details class="advSettings ownPreview" open><summary>查看题目和评分选项（${sc.items.length} 题）</summary>
  <ol>${sc.items.map(it=>`<li><b>${e(it.name)}</b>${it.timepoints?.length===1?(it.timepoints[0]==='T0'?' · 仅初测':' · 仅后测'):''}
  <div>${Object.entries(it.score).sort(([a],[b])=>a-b).map(([k,v])=>`<span>${e(k)} · ${e(v)}</span>`).join('')}</div></li>`).join('')}</ol>
  ${btn('downloadScale','下载量表 JSON','download','link')}
 </details>`
}
