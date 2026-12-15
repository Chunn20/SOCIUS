/** Read-only case assets. No archive data is copied to browser localStorage. */
const base=new URL('../cases/jiangxi/',import.meta.url);
const cache=new Map();
let backendBase=null;
export function configureCase2(baseUrl=''){
 const next=baseUrl?baseUrl.replace(/\/$/,'').replace(/\/api\/v1$/,''):null;
 if(next===backendBase)return;
 backendBase=next;cache.clear();bundlePromise=undefined;
}
async function get(path){
  const key=backendBase!==null?backendBase+'/api/v1/jiangxi/archive/'+path:new URL(path,base).href;
  if(!cache.has(key))cache.set(key,fetch(key).then(r=>{if(!r.ok)throw Error(`案例资料读取失败 (${r.status})`);return r.json();}).catch(e=>{cache.delete(key);throw e;}));
  return cache.get(key);
}
let bundlePromise;
export function isCase2(run){return run?.caseId==='jiangxi';}
export function loadCase2(){
  if(!bundlePromise)bundlePromise=(async()=>{
    const catalog=await get('catalog.json');
    const runs=await Promise.all(catalog.runs.map(r=>get(`runs/${r.groupId}.json`)));
    for(const run of runs){
      run.assessments=run.metrics.individual_scores;
      for(const frame of run.frames){frame.assessments=run.assessments.filter(r=>r.step===frame.step);frame.supplemental_assessments=frame.assessments.filter(r=>r.measure==='supplemental');}
    }
    return {...catalog,runs};
  })().catch(e=>{bundlePromise=undefined;throw e;});
  return bundlePromise;
}
export async function loadCase2Frame(group,step){
  group=String(group).replace(/^jiangxi_/,'');
  if(!['none','early','late'].includes(group)||!Number.isInteger(Number(step))||step<0||step>12)throw Error('无效的案例组别或时间步');
  const frame=await get(`frames/${group}/${String(step).padStart(2,'0')}.json`);
  frame.loaded=true;
  const bundle=await loadCase2(),run=bundle.runs.find(r=>r.groupId===group);
  run.frames[Number(step)]=frame;
  return frame;
}
export async function loadCase2ReportTable(name){
  const bundle=await loadCase2();
  if(!Object.hasOwn(bundle.reportTableIndex,name))throw Error('未知的分析数据表');
  if(bundle.reportTables[name])return bundle.reportTables[name];
  const rows=await get(`report/tables/${encodeURIComponent(name)}.json`);
  bundle.reportTables[name]=rows;
  return rows;
}
export async function loadCase2Run(group){return (await loadCase2()).runs.find(r=>r.groupId===group||r.id===group)||null;}
