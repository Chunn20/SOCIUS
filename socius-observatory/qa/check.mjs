import {readFileSync,readdirSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {ledger,forwards,trace} from '../web/research/observations.mjs'
import {checked,done} from '../web/research/frames.mjs'
import {scoreSummary} from '../web/research/core.mjs'
const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8')
for(const id of ['jiangxi','employment']){
 const j=id==='jiangxi'
 const runs=JSON.parse(read('research-demo2-round3/derived/'+id+'_historical.json')).runs
 for(const r of runs){
   const g=r.groupId
   checked(r,'historical')
   const src='archives/'+(j?'case2_jiangxi/timing_full_20261105_01/'+g:'case1_employment/cfps_2x2/full/s101/'+g+'/'+g)
   const log=k=>read(src+'/simulation/'+k+'.jsonl').split('\n').filter(Boolean).map(JSON.parse)
   const tables=Object.fromEntries(['inputs','actions','exposures','memories','assessments','relations'].map(k=>[k,log(k)]))
   if(j)tables.assessments.push(...log('supplemental_assessments'))
   const events=new Map(tables.actions.filter(x=>x.status==='executed').map(a=>[a.event_id,a]))
   const count=(xs,fn)=>xs.filter(fn).length
   let hits=0,unknown=0,unlinked=0
   for(const f of r.frames){
     const t=f.step,rows=ledger(r,t),raw=JSON.parse(read(src+'/snapshots/'+String(t).padStart(6,'0')+'/state.json'))
     for(const k of Object.keys(tables))assert.equal(f[k].length,tables[k].filter(x=>x.step===t).length,g+'/'+t+'/'+k)
     assert.equal(f.state.edges.length,raw.edges.length)
     assert.equal(Object.keys(f.state.users).length,50)
     assert.equal(Object.keys(f.state.posts).length,Object.keys(raw.posts).length)
     assert.equal(Object.keys(f.state.comments).length,Object.keys(raw.comments).length)
     const source=tables.inputs.filter(x=>x.step===t&&x.message.type!=='system')
     assert.equal(rows.length,source.length)
     assert.equal(rows.filter(z=>z.exposure).length,f.exposures.length)
     for(const z of rows){
       if(z.m.type==='interaction'&&!z.origin)unknown++
       if(z.origin)assert.equal(z.origin.step,t-1)
       if(z.exposure){assert.equal(z.exposure.browsed,z.x.browsed);assert.equal(z.exposure.post_id,z.m.post_id)}
       for(const a of z.actions)assert.equal(a.user_id,z.x.user_id)
     }
     unlinked+=done(f).filter(a=>a.source_message_id&&!rows.some(z=>z.actions.includes(a))).length
     const exact=source.filter(x=>x.browsed&&events.get(x.message.event_id)?.action==='repost')
     assert.equal(forwards(r,t).length,exact.length)
     hits+=exact.length
     const hint=j?'EVID':'ANX01'
     const sc=scoreSummary(r,t,hint)
     const measured=tables.assessments.filter(a=>a.step<=t&&a.item_name.includes(hint))
     const last=Math.max(...measured.map(x=>x.step))
     const vals=measured.filter(a=>a.step===last&&a.score!=null)
     assert.equal(sc.n,vals.length)
     assert.equal(sc.step,last)
     if(sc.n)assert.equal(sc.mean,vals.reduce((sum,x)=>sum+x.score,0)/vals.length)
     for(const pid of new Set(rows.map(x=>x.m.post_id).filter(Boolean))){
       const path=trace(r,t,pid)
       assert.ok(path.paths.every(z=>z.x.step<=t&&z.m.post_id===pid))
       assert.ok(path.actions.every(x=>x.step<=t))
     }
   }
   console.log(g,r.frames.length,'frames',events.size,'executed',tables.assessments.length,'assessments',hits,'forwarded reads',unknown,'unknown interactions',unlinked,'unlinked sources')
   assert.equal(unknown,0)
 }
}
