import assert from 'node:assert/strict'
import {fixtures,defaults,checked,history,done} from '../web/research/frames.mjs'
import {metrics,data,series} from '../web/research/core.mjs'
import {results} from '../web/research/analytics.mjs'
import {parseDataset} from '../web/research/import.mjs'
for(const cfg of [defaults,{...defaults,n:8,steps:5,early:2,late:4,leaders:0,degree:5,reach:5,seed:19},{...defaults,n:50,steps:24,degree:5,early:13,late:14,seed:2}]){
 const runs=fixtures(cfg)
 for(const [i,r] of runs.entries()){
   checked(r,'demo')
   const scheduled=new Set([0,cfg.early-1,cfg.early,cfg.late-1,cfg.late,cfg.steps-1,cfg.steps])
   for(const f of r.frames){
     const t=f.step
     if(t<(r.release||cfg.steps+1))assert.deepEqual(f.state,runs[0].frames[t].state)
     assert.equal(!!f.state.posts.notice,!!r.release&&r.release<=t)
     assert.equal(f.assessments.length,scheduled.has(t)?cfg.n:0)
     assert.equal(data(f,'see').length<=data(f,'sent').length,true)
     assert.equal(data(f,'sent').length,r.release===t?Math.ceil(cfg.n*cfg.reach/100):0)
     for(const a of done(f)){
       if(a.source_message_id)assert.ok(f.inputs.some(x=>x.message.message_id===a.source_message_id&&x.user_id===a.user_id&&x.browsed))
       if(a.action==='post')assert.equal(f.state.posts[a.created_id].author_id,a.user_id)
       if(a.action==='comment'||a.action==='reply')assert.equal(f.state.comments[a.created_id].author_id,a.user_id)
       if(a.action==='reply')assert.ok(f.state.comments[a.target_id].created_step<t)
     }
     for(const a of Object.values(f.state.users))assert.ok(!a.readStep||a.readStep<=t)
     const edges=new Set(f.state.edges.map(a=>a.join('-')))
     assert.equal(edges.size,f.state.edges.length)
     if(!t)assert.equal(edges.size,cfg.n*cfg.degree)
     for(const x of f.relations)assert.equal(edges.has(x.from_user+'-'+x.to_user),x.change==='follow')
     for(const p of Object.values(f.state.posts)){
       assert.equal(p.likes,p.liked_by.length)
       assert.equal(p.reposts,p.reposted_by.length)
       assert.equal(p.comment_count,Object.values(f.state.comments).filter(c=>c.post_id===p.post_id).length)
     }
     for(const key of Object.keys(metrics)){
       const seq=series(r,t,key)
       assert.equal(seq.at(-1).sum,key==='edges'?edges.size:r.frames.slice(0,t+1).reduce((v,z)=>v+data(z,key).length,0))
     }
     for(const k of ['assessments','memories','exposures','actions','posts','comments','inputs','relations'])assert.ok(history(r,t,null,k).every(x=>x.step<=t&&x.run_id===r.id))
     assert.equal(results({runs,t}).length,3*(t+1))
   }
 }
 console.log('PASS',cfg.n,cfg.steps,runs.map(r=>Object.fromEntries(['check','claim','ref','share'].map(k=>[k,series(r,cfg.steps,k).at(-1).sum]))))
}
const altered=fixtures()[0]
altered.frames[1].state.posts.p1.created_step=10
assert.throws(()=>checked(altered,'imported'))
assert.throws(()=>fixtures({...defaults,late:2}))
assert.throws(()=>parseDataset('bad.csv','x,x\n1,2'))
assert.equal(parseDataset('a.csv','name,age\n"A, B",21').preview[0][0],'A, B')
console.log('Rejected invalid frames, design, duplicate headers')
