import {ACTION_LABELS} from '../socialsim/data.mjs'
export const values=v=>Object.values(v||{})
export const at=(run,t)=>run?.frames.find(f=>f.step===t)
export const done=f=>(f?.actions||[]).filter(a=>a.status==='executed')
export const isNotice=r=>r.source==='announcement'||r.strategy==='broadcast'
export const uid=i=>'u'+String(i+1).padStart(2,'0')
export const labels=ACTION_LABELS
const names='林语安 陈泽 顾晓峰 徐宁 周奕然 叶青 许言 方知夏 苏晨 李然 夏南 郑一凡 宋清 何嘉 张可 赵洋 方晓 西洲 乔雨 秦越 程欣 田晓松 关月 陆舟'.split(' ')
const roles=['研究生','社区工作者','软件工程师','媒体编辑','高校学生','自由职业者','教师','设计师']
const bios=['习惯先核对来源，再参与公共议题讨论。关注社会保障与信息透明。','关心基层政策执行，常用身边的例子解释审核流程。','经常比较多方证据，愿意给出更正与补充。','对消息的时间和出处很敏感，关注媒体如何呈现争议。','常参与校园公共议题讨论，重视当事人的隐私。','偏好观察不同立场，较少转发未核实的内容。']
const topics=[
 '关于这起江西低保资格争议，有人整理过最早的信息来源吗？',
 '讨论里出现了不同版本的截图。先把发布时间和原始出处放在一起看吧。',
 '一笔消费能说明一个家庭的全部经济情况吗？我想了解资格是怎样审核的。',
 '我把大家的问题分成了两类，一类是资格审核，一类是网上信息的可信度。',
 '我们社区也讨论过类似的问题。政策细节可以讨论，个人隐私还是要保护好。',
 '我的时间线上出现不少重复的消息，看得多了，很容易把重复当成证实。',
 '想知道大家是从朋友转发、热门推荐，还是主动检索中看到这件事的？',
 '整理了一份讨论清单，哪些有公开来源，哪些还只是猜测？欢迎补充。',
 '回头看最开始的讨论，很多分歧来自对低保审核标准的不同理解。',
 '同一条信息的标题换了几次，大家的理解也跟着变了。',
 '讨论热度慢慢降下来了，还有哪些问题值得继续追踪？',
 '把不同时间点的说法摆在一起，才发现有些内容一直没有原始出处。',
 '这次讨论里，最影响你判断的是哪一条信息？'
]
const comments=['我会先查一下原文，再决定要不要转发。','同意，截图里没有完整的上下文。','也想听听熟悉审核流程的人怎么说。','现有信息还不足以下结论。','最好把时间和消息来源也列出来。','这条我之前在另一个话题里看过。','还是要把事实和个人推测分开。','谢谢整理，我再对照一下之前的内容。']
export const item='信息核查倾向'
export const defaults={n:24,steps:12,early:4,late:8,seed:42}
export function validate(c){
 if(!['n','steps','early','late','seed'].every(k=>Number.isInteger(c[k]))||c.n<8||c.n>50||c.steps<4||c.steps>24||c.early<2||c.early>=c.late||c.late>c.steps||c.seed<0||c.seed>99999)throw Error('合成设置需要 8–50 人、4–24 步、2 ≤ 早期 < 晚期 ≤ 总步数，种子为 0–99999 的整数')
 return c
}
// Deterministic illustrative records. No real profiles, source text or model calls.
export function fixtures(config=defaults){
 const {n,steps,early,late,seed}=validate(config)
 return [null,early,late].map((release,g)=>{
 const id=['fixture',n,steps,early,late,seed,['none','early','late'][g]].join('-'),frames=[],users={},posts={},commentsById={},edges=[]
 const pick=k=>uid(((k%n)+n)%n)
 for(let i=0;i<n;i++){
   users[uid(i)]={user_id:uid(i),name:names[i]||'成员 '+(i+1),role:roles[i%8],profile:bios[i%6],demographic:{age:21+(7*i+seed)%17},short_term_memory:'',long_term_memory:''}
   for(let d of [1,3,7])edges.push([uid(i),pick(i+d)])
 }
 for(let step=0;step<=steps;step++){
   const active=release!==null&&step>=release,just=step===release
   const f={step,posts:[],comments:[],inputs:[],exposures:[],actions:[],relations:[],messages:[],memories:[],assessments:[]}
   const add=(table,data)=>{const row={...data,step,run_id:id,record_id:step+':'+table+':'+f[table].length};f[table].push(row);return row}
   function act(i,action,target_id,created_id,text='',source_message_id=''){
     return add('actions',{user_id:pick(i),action,target_id,created_id,text,source_message_id,event_id:'ev'+step+'-'+f.actions.length,status:'executed'})
   }
   function post(pid,i,text,official=false){
     const p={post_id:pid,author_id:official?'official':pick(i),text,created_step:step,likes:0,comment_count:0,reposts:0,liked_by:[],reposted_by:[]}
     if(official)p.announcement_id='demo-notice'
     posts[pid]=p
     if(step){add('posts',p);if(!official)act(i,'post','',pid,text)}
   }
   if(just)post('notice',0,'关于网传低保资格问题的情况说明：相关部门已关注到网上讨论，将对有关情况进行核查。请以正式发布的信息为准。',true)
   const target=just?'notice':'p'+(step-1)
   const read=new Set()
   if(step){
     for(let i=0;i<n;i++){
       const user_id=uid(i),p=posts[target],message_id='m'+step+'-'+i
       const browsed=i===0||(i+step+seed)%5!==0
       const source=just?'announcement':'content_pool'
       add('inputs',{user_id,browsed,message:{type:'recommended_content',message_id,post_id:target,sender_id:p.author_id,text:p.text,post:structuredClone(p),source}})
       add('exposures',{user_id,message_id,post_id:target,exposed:true,browsed,source,...(just?{delivered:true,announcement_id:'demo-notice'}:{})})
       if(browsed)read.add(i)
     }
     const p=posts[target],talkers=[...read].filter(i=>uid(i)!==p.author_id)
     const count=Math.min(talkers.length,2+(step+seed)%4+(active?2:0))
     for(let [j,i] of talkers.entries()){
       const msg='m'+step+'-'+i
       if(j<count){
         const cid='c'+step+'-'+j
         const text=just&&j===0?'看到了情况说明。先等核查进展，再判断网上的说法。':comments[(j+step+Number(active))%comments.length]
         act(i,'comment',target,cid,text,msg)
         commentsById[cid]=add('comments',{comment_id:cid,parent_id:null,author_id:uid(i),text,post_id:target,created_step:step})
         p.comment_count++
       }
       if((j+step)%3!==0){act(i,'like',target,null,'',msg);p.likes++;p.liked_by.push(uid(i))}
       if((j+step+Number(active))%7===0){act(i,'repost',target,null,'',msg);p.reposts++;p.reposted_by.push(uid(i))}
     }
     // Replies always target an earlier message delivered this step.
     if(step>1){
       const parent=commentsById[step%3===0?'r'+(step-1):'c'+(step-1)+'-0']
       const i=(step*2+1)%n,user_id=uid(i),cid='r'+step,msg='reply'+step
       const text=comments[(step+3)%comments.length]
       add('inputs',{user_id,browsed:true,message:{type:'interaction',sender_id:parent.author_id,message_id:msg,comment_id:parent.comment_id,post_id:parent.post_id,text:parent.text}})
       act(i,'reply',parent.comment_id,cid,text,msg)
       commentsById[cid]=add('comments',{comment_id:cid,author_id:user_id,parent_id:parent.comment_id,post_id:parent.post_id,text,created_step:step})
       posts[parent.post_id].comment_count++
     }
     if(step%2===0){
       const i=(step+seed)%n,from=uid(i),to=pick(i+4)
       if(!edges.some(([a,b])=>a===from&&b===to)){
         edges.push([from,to]);act(i,'follow',to);add('relations',{from_user:from,to_user:to,change:'follow'})
       }
     }
   }
   post('p'+step,step*3,topics[step%topics.length])
   for(let [i,u] of values(users).entries()){
     const user_id=u.user_id,own=f.actions.filter(a=>a.user_id===user_id)
     if(step){
       u.short_term_memory=read.has(i)?(just?'读到模拟通报，准备关注后续核查。':'读到关于“'+posts[target].text.slice(0,16)+'…”的讨论。'):'没有浏览本步推荐内容。'
       add('memories',{user_id,kind:'short',memory:u.short_term_memory})
       if(step%3===0){
         u.long_term_memory=own.some(a=>a.action==='comment')?'多次接触讨论后，开始更留意信息的出处和表述。':'保留对讨论内容的疑问，继续核对已有信息。'
         add('memories',{user_id,kind:'long',memory:u.long_term_memory})
       }
     }
     if([0,early-1,early,late-1,late,steps-1,steps].includes(step)){
       const score=Math.min(5,1+(i+seed+Math.floor(step/3))%4+Number(active&&i%3!==1))
       add('assessments',{item_name:item,user_id,score,model:'规则合成示例'})
     }
   }
   f.state=structuredClone({step,users,posts,comments:commentsById,edges})
   // Keep log provenance on the event table, not on mutable social objects.
   for(const c of values(f.state.comments)){delete c.run_id;delete c.record_id}
   f.posts=structuredClone(f.posts)
   frames.push(f)
 }
 return {id,mode:'demo',status:'completed',groupId:['none','early','late'][g],config:{n_users:n,n_steps:steps,seed},frames,release}
 })
}
export const exposures=f=>f.exposures.filter(x=>x.exposed===true)
export function recipients(f,postId){
 const sent=f.exposures.filter(x=>isNotice(x)&&x.delivered===true&&x.post_id===postId)
 const users=rows=>new Set(rows.map(x=>x.user_id)).size
 return {sent:users(sent),read:users(sent.filter(x=>x.browsed===true))}
}
export function stats(f){
 if(!f)return null
 const a=done(f),exp=exposures(f),delivery=f.exposures.filter(isNotice)
 return {active:new Set(a.map(x=>x.user_id)).size,comment:a.filter(x=>['comment','reply'].includes(x.action)).length,
   like:a.filter(x=>x.action==='like').length,repost:a.filter(x=>x.action==='repost').length,
   exposed:exp.length,read:exp.filter(x=>x.browsed).length,delivered:delivery.filter(x=>x.delivered).length,
   noticeRead:delivery.filter(x=>x.delivered&&x.browsed).length,edges:f.state.edges.length}
}
export const measures={active:'活跃人数',comment:'评论与回复',like:'点赞',repost:'转发',exposed:'曝光次数',read:'浏览次数',edges:'关注边数'}
export function endpoint(f,a){
 const s=f.state
 if(a.action==='reply')return s.comments[a.target_id]?.author_id
 if(['like','comment','repost'].includes(a.action))return s.posts[a.target_id]?.author_id
 if(['follow','unfollow'].includes(a.action))return a.target_id
}
export function history(run,t,user,table){
 return run.frames.filter(f=>f.step<=t).flatMap(f=>f[table]||[]).filter(r=>!user||r.user_id===user)
}
export function checked(run,mode){
 if(!run.config||!Array.isArray(run.frames)||!run.frames.length)throw Error('尚无已提交快照')
 run.frames.forEach((f,i)=>{
   if(f.step!==i||f.state?.step!==i||!f.state.users||!Array.isArray(f.state.edges))throw Error('快照不连续或缺少必要状态')
   const {users,posts,comments,edges}=f.state
   if(!posts||!comments||[users,posts,comments].some(x=>typeof x!=='object'||Array.isArray(x))||
      !Object.keys(users).length||Object.entries(users).some(([id,u])=>u?.user_id!==id)||
      edges.some(x=>!Array.isArray(x)||x.length!==2||x.some(id=>!Object.hasOwn(users,id))))throw Error('用户或关系格式不符合快照规范')
   const ids=new Set()
   for(const k of ['posts','comments','actions','exposures','inputs','memories','assessments','relations']){
     if(!Array.isArray(f[k])||f[k].some(x=>x.step!==i))throw Error('快照日志缺失或步号不一致')
   }
   for(const row of [...f.actions,...f.exposures,...f.inputs,...f.assessments,...f.memories]){
     if(!Object.hasOwn(users,row.user_id)||!row.record_id||ids.has(row.record_id))throw Error('日志用户未知或记录 ID 缺失、重复')
     ids.add(row.record_id)
   }
   if(f.inputs.some(r=>!r.message)||f.exposures.some(r=>typeof r.exposed!=='boolean'||typeof r.browsed!=='boolean'))throw Error('输入或曝光记录不完整')
   for(const x of [...values(posts),...values(comments),...f.posts,...f.comments]){
     if(!Number.isInteger(x.created_step)||x.created_step>i||typeof x.text!=='string')throw Error('帖子或评论的时间与当前快照不符')
   }
 })
 const release=run.config?.announcement_schedule?.[0]?.step
 return {...run,mode,release:Number.isInteger(release)?release:null}
}
