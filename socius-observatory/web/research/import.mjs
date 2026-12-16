function csv(text){
 const rows=[];let row=[],field='',quoted=false
 for(let i=0;i<text.length;i++){
   const c=text[i]
   if(c==='"'&&quoted&&text[i+1]==='"'){field+='"';i++}
   else if(c==='"')quoted=!quoted
   else if(!quoted&&(c===','||c==='\n'||c==='\r')){
     row.push(field);field=''
     if(c!==','){if(row.some(x=>x.trim()))rows.push(row);row=[];if(c==='\r'&&text[i+1]==='\n')i++}
   }else field+=c
 }
 if(quoted)throw Error('CSV 存在未闭合的引号')
 row.push(field);if(row.some(x=>x.trim()))rows.push(row)
 return rows
}
export function parseDataset(name,raw,previewLimit=50){
 const text=raw.replace(/^\uFEFF/,'')
 let headers,rows
 if(/\.json$/i.test(name)){
   const arr=JSON.parse(text)
   if(!Array.isArray(arr)||!arr.every(r=>r&&typeof r==='object'&&!Array.isArray(r)))throw Error('JSON 须为对象数组')
   headers=[...new Set(arr.flatMap(Object.keys))]
   if(arr.length*headers.length>100000)throw Error('数据超出预览上限')
   rows=arr.map(r=>headers.map(h=>Object.hasOwn(r,h)?r[h]:null))
 }else if(/\.csv$/i.test(name)){
   const arr=csv(text);headers=arr.shift()?.map(h=>h.trim());rows=arr
 }else throw Error('请选择 CSV 或 JSON 文件')
 if(!headers?.length||!rows.length||headers.some(h=>!h.trim())||new Set(headers).size!==headers.length)throw Error('需要非空、无重复的列名及至少一行记录')
 if(headers.length>100||headers.length*rows.length>100000||rows.some(r=>r.length!==headers.length))throw Error('请检查行宽一致且不超过 100 列、10 万单元格')
 const summary=headers.map((h,i)=>{
   const col=rows.map(r=>r[i]).filter(x=>x!=null&&String(x).trim()!=='')
   const numeric=col.length&&col.every(x=>['number','string'].includes(typeof x)&&Number.isFinite(Number(x)))
   const ns=numeric?col.map(Number):[]
   return {name:h,valid:col.length,missing:rows.length-col.length,unique:new Set(col.map(x=>JSON.stringify(x))).size,
    mean:numeric?Number((ns.reduce((a,b)=>a+b,0)/ns.length).toFixed(3)):null,
    min:numeric?Math.min(...ns):null,max:numeric?Math.max(...ns):null}
 })
 return {name,headers,n:rows.length,preview:rows.slice(0,previewLimit).map(r=>r.map(v=>typeof v==='object'&&v!==null?JSON.stringify(v):v)),summary}
}
