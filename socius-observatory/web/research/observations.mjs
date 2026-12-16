// One index per committed frame. Never use a later state to resolve an event.
import {done} from './frames.mjs'
const indexed=new WeakMap()
export const postKey=(f,a)=>a.action==='reply'?f.state.comments[a.target_id]?.post_id:a.action==='post'?a.created_id:a.post_id||a.target_id
const key=(uid,id)=>JSON.stringify([uid,id])
export function ledger(run,t){
 const f=run.frames[t]
 if(indexed.has(f))return indexed.get(f)
 const previous=run.frames[t-1]
 const events=new Map(done(previous).filter(a=>a.event_id).map(a=>[a.event_id,a]))
 const exposures=new Map(f.exposures.map(x=>[key(x.user_id,x.message_id),x]))
 const responses=new Map()
 for(const a of f.actions){
   if(!a.source_message_id)continue
   const id=key(a.user_id,a.source_message_id)
   if(!responses.has(id))responses.set(id,[])
   responses.get(id).push(a)
 }
 const items=[]
 for(const x of f.inputs){
   const m=x.message
   if(m.type==='system')continue
   const id=key(x.user_id,m.message_id)
   const candidate=m.event_id&&events.get(m.event_id)
   const origin=candidate&&candidate.user_id===m.sender_id&&
     (candidate.action==='dm'?candidate.target_id===x.user_id:
      m.post_id&&postKey(previous,candidate)===m.post_id&&(!m.comment_id||candidate.created_id===m.comment_id))?candidate:null
   const kind=m.source==='announcement'?'broadcast':m.type==='recommended_content'?'rec':origin?.action||'other'
   const material=!!run.mechanism?.materials?.includes(m.post_id)
   const channel=({broadcast:'通报广播',rec:m.source==='following'?'来自关注':material?'干预推荐':'内容推荐',repost:'转发',reply:'回复',comment:'评论',dm:'私信',other:'互动输入'})[kind]||'其他输入'
   const actions=responses.get(id)||[]
   items.push({x,m,origin,kind,channel,material,exposure:exposures.get(id),actions,success:actions.filter(a=>a.status==='executed')})
 }
 indexed.set(f,items)
 return items
}
export function forwards(r,t){return ledger(r,t).filter(z=>z.kind==='repost'&&z.x.browsed===true)}
export function trace(r,t,pid){
 const paths=[],actions=[]
 for(let j=0;j<=t;j++){
   const f=r.frames[j]
   paths.push(...ledger(r,j).filter(z=>z.m.post_id===pid))
   actions.push(...done(f).filter(a=>postKey(f,a)===pid))
 }
 return {paths,actions}
}
export function routes(r,t){
 const counts=new Map()
 for(let j=0;j<=t;j++)for(const z of ledger(r,j)){
   if(!z.m.post_id)continue
   const p=z.m.post_id
   counts.set(p,(counts.get(p)||0)+(z.kind==='repost'?100000:z.origin?100:1))
 }
 return Object.values(r.frames[t].state.posts).sort((a,b)=>(counts.get(b.post_id)||0)-(counts.get(a.post_id)||0))
}
