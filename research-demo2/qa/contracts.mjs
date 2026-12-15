import assert from 'node:assert/strict'
import {fixtures,stats,checked,defaults,done,at} from '../web/research/frames.mjs'
import {rowsFor} from '../web/research/analysis.mjs'
import {parseDataset,pilot} from '../web/research/projects.mjs'
for(const config of [defaults,{n:8,steps:4,early:2,late:3,seed:0},{n:50,steps:12,early:4,late:8,seed:99}]){
 const runs=fixtures(config)
 for(const run of runs){
   checked(run,'demo')
   for(const f of run.frames){
     const control=at(runs[0],f.step),k=stats(f)
     if(!run.release||f.step<run.release)assert.deepEqual(f.state,control.state)
     assert.equal(k.delivered,run.release===f.step?config.n:0)
     assert(k.read<=k.exposed&&k.noticeRead<=k.delivered)
     assert.equal(k.comment,rowsFor(f,'comment').length)
     assert.equal(k.active,new Set(rowsFor(f,'active').map(x=>x.user_id)).size)
     for(const p of Object.values(f.state.posts)){
       assert.equal(p.comment_count,Object.values(f.state.comments).filter(c=>c.post_id===p.post_id).length)
       assert.equal(p.likes,p.liked_by.length)
       assert.equal(p.reposts,p.reposted_by.length)
       assert(p.created_step<=f.step)
     }
     for(const a of done(f)){
       if(a.source_message_id)assert(f.inputs.some(x=>x.user_id===a.user_id&&x.message.message_id===a.source_message_id&&x.browsed))
       if(a.action==='reply')assert(f.state.comments[a.target_id].created_step<f.step)
     }
   }
 }
 assert(!at(runs[1],0).state.posts.notice)
}
const table=parseDataset('sample.csv','a,b,c\r\n"row,1",0,"line1\nline2"\r\nrow2,,none')
assert.equal(table.n,2)
assert.equal(table.summary[1].mean,0)
assert.equal(table.summary[1].missing,1)
assert.throws(()=>parseDataset('bad.csv','a,a\n1,1'))
assert.throws(()=>parseDataset('bad.json','{"x":1}'))
assert.equal(pilot('一定赞成吗？',1).items[0].hints.length,1)
console.log('Contracts passed. Shared prefix, event links, per-step counts, no future state, CSV/JSON errors and pilot checks.')
