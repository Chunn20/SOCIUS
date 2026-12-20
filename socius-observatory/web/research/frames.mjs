import {ACTION_LABELS} from '../socialsim/data.mjs'
export const values=v=>Object.values(v||{})
export const at=(run,t)=>run?.frames.find(f=>f.step===t)
export const done=f=>(f?.actions||[]).filter(a=>a.status==='executed')
export const isNotice=r=>r.source==='announcement'||r.strategy==='broadcast'
export const uid=i=>'u'+String(i+1).padStart(2,'0')
export const labels=ACTION_LABELS
import {initial,topics,names,replies,responses,followup,preset} from './case.mjs'
const roles=['研究生','社区工作者','软件工程师','媒体编辑','高校学生','自由职业者','教师','设计师']
const bios=['习惯先核对来源，再参与公共议题讨论。关注社会保障与信息透明。','关心基层政策执行，常用身边的例子解释审核流程。','经常比较多方证据，愿意给出更正与补充。','对消息的时间和出处很敏感，关注媒体如何呈现争议。','常参与校园公共议题讨论，重视当事人的隐私。','偏好观察不同立场，较少转发未核实的内容。']
export const item='核对信息来源的倾向'
export const defaults=preset
export function validate(c){
 if(!['n','steps','early','late','seed'].every(k=>Number.isInteger(c[k]))||c.n<8||c.n>50||c.steps<4||c.steps>24||c.early<2||c.early>=c.late||c.late>c.steps||c.seed<0||c.seed>99999)throw Error('合成设置需要 8–50 人、4–24 步、2 ≤ 早期 < 晚期 ≤ 总步数，种子为 0–99999 的整数')
 if(!Number.isInteger(c.reach)||c.reach<1||c.reach>100||!Number.isInteger(c.degree)||c.degree<1||c.degree>5||!Number.isInteger(c.leaders)||c.leaders<0||c.leaders>c.n||!c.notice.trim()||!c.first.trim()||!c.title.trim()||c.people&&c.people.length!==c.n)throw Error('请检查人数、领袖数、关注数、送达比例和文本材料')
 return c
}
const customCommentPool=(topic)=>[
 `【结构预演占位】围绕「${topic}」发表了简短看法，用于校验评论链路（非真实模型生成）。`,
 `【结构预演占位】关注「${topic}」讨论进展，等待更多社区互动样本（非真实模型生成）。`,
 `【结构预演占位】就「${topic}」提出补充视角，用于检查互动记录与回复层级。`,
 `【结构预演占位】转发并记录「${topic}」相关讨论节点，仅展示结构拓扑。`
]
const customNoticeReplies=[
 '【结构预演占位】已收到实验刺激/干预材料，用于校验定向投放与阅读记录。',
 '【结构预演占位】针对投放材料产生了一条占位评论，实际语义需由 LLM 引擎运行生成。'
]
const customTopics=(topic)=>[
 `【结构预演占位】社区成员围绕「${topic}」发起新讨论帖（非真实 LLM 文本）。`,
 `【结构预演占位】围绕「${topic}」的延伸观察帖（用于验证推荐曝光与时间轴）。`,
 `【结构预演占位】关于「${topic}」的经验分享占位帖（结构预演模式）。`
]
function previewArms(config){
 const {early,late,paradigm,interventionStep}=config
 if(!config.customPreview)return [
  {groupId:'none',label:'无通报组',release:null},
  {groupId:'early',label:'早通报组',release:early},
  {groupId:'late',label:'晚通报组',release:late}
 ]
 if(paradigm==='exploratory')return [{groupId:'baseline',label:'基线组',release:null}]
 if(paradigm==='single_factor')return [
  {groupId:'control',label:'对照组',release:null},
  {groupId:'treatment',label:'干预组',release:interventionStep||early}
 ]
 if(paradigm==='factorial_2x2')return [
  {groupId:'A1_B1',label:'A1 × B1',release:null},
  {groupId:'A1_B2',label:'A1 × B2',release:null},
  {groupId:'A2_B1',label:'A2 × B1',release:null},
  {groupId:'A2_B2',label:'A2 × B2',release:null}
 ]
 return [
  {groupId:'none',label:'无干预对照',release:null},
  {groupId:'early',label:`早干预组 (T${early})`,release:early},
  {groupId:'late',label:`晚干预组 (T${late})`,release:late}
 ]
}
// Deterministic illustrative records. No real profiles, source text or model calls.
export function fixtures(config=defaults, key='case'){
 const {n,steps,early,late,seed}=validate(config)
 const isCustom=Boolean(config.customPreview)
 const topicLabel=(config.topic||config.title||'自定义议题').slice(0,28)
 const cReplies=isCustom?customCommentPool(topicLabel):replies
 const cResponses=isCustom?customNoticeReplies:responses
 const cTopics=isCustom?customTopics(topicLabel):topics
 const arms=previewArms(config)
 const allowRelUpdates=config.enableRelationUpdates!==false
 return arms.map(({groupId,label:armLabel,release})=>{
 const id=['sim3',key,n,steps,early,late,seed,groupId].join('-'),frames=[],users={},posts={},commentsById={},edges=[]
 const pick=k=>uid(((k%n)+n)%n)
 for(let i=0;i<n;i++){
   users[uid(i)]={user_id:uid(i),name:isCustom?('成员 '+String(i+1).padStart(2,'0')):(names[i]||'成员 '+(i+1)),role:isCustom?'普通成员':roles[i%8],profile:isCustom?'自定义实验结构预演成员（占位画像）':bios[i%6],demographic:{age:21+(7*i+seed)%17},short_term_memory:'',long_term_memory:''}
   Object.assign(users[uid(i)],config.people?.[i],{leader:i<config.leaders})
   if(!isCustom){
     users[uid(i)].source_history=[
       i%2?'我通常先看公开通报的时间，再回到原帖核对。':'遇到来源不清的消息时，我会先对照两个说法。',
       i%3?'参与公共讨论前，我希望能找到原始出处。':'我常阅读社区话题，但较少立即转发。'
     ]
   }
   const targets=new Set()
   if(i>=config.leaders&&config.leaders)targets.add(uid(i%config.leaders))
   for(const d of [1,3,7,10,13,2,4,5,6]){
     if(targets.size>=config.degree)break
     if(pick(i+d)!==uid(i))targets.add(pick(i+d))
   }
   targets.forEach(x=>edges.push([uid(i),x]))
 }
 for(let step=0;step<=steps;step++){
   const just=release!=null&&step===release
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
   if(step===0){
     const initPosts=config.posts?.length?config.posts:(isCustom?[config.first]:initial)
     initPosts.forEach((text,i)=>post('initial-'+i,i+1,text))
   }
   if(just)post('notice',0,config.notice,true)
   const read=new Set(),seen=new Map()
   if(step){
     let count=0
     for(let i=0;i<n;i++){
       const broadcast=just&&i<Math.ceil(n*config.reach/100)
       const user_id=uid(i),target=broadcast?'notice':'p'+(step-1),p=posts[target],message_id='m'+step+'-'+i
       const browsed=i===0||(i+step+seed)%5!==0,source=broadcast?'announcement':'content_pool'
       add('inputs',{user_id,browsed,message:{type:'recommended_content',message_id,post_id:target,sender_id:p.author_id,text:p.text,source}})
       add('exposures',{user_id,message_id,post_id:target,exposed:true,browsed,source,...(broadcast?{delivered:true,announcement_id:'demo-notice'}:{})})
       if(!browsed)continue
       read.add(i);seen.set(i,p)
       if(broadcast)users[user_id].readStep=step
       if(user_id===p.author_id)continue
       const j=count++,msg=message_id
       // Same eligibility rule for all conditions. The object being read changes.
       const mix=(i*17+step*23+seed+p.text.length)%101
       if(j===0||mix<13){
         const cid='c'+step+'-'+j,pool=broadcast?cResponses:cReplies
         const text=isCustom?pool[(step+p.comment_count+seed)%pool.length]:(broadcast&&config.notice!==preset.notice?'我已看到这条说明，接下来想核对信息来源。':pool[(step+p.comment_count+seed)%pool.length])
         act(i,'comment',target,cid,text,msg)
         commentsById[cid]=add('comments',{comment_id:cid,parent_id:null,author_id:user_id,text,post_id:target,created_step:step})
         p.comment_count++
       }
       if(mix%4<2){act(i,'like',target,null,'',msg);p.likes++;p.liked_by.push(user_id)}
       if(mix%7===0){act(i,'repost',target,null,'',msg);p.reposts++;p.reposted_by.push(user_id)}
     }
     // Replies always target an earlier message delivered this step.
     if(step>1){
       const parent=commentsById[step%3===0?'r'+(step-1):'c'+(step-1)+'-0']
       if(parent){
         const i=(step*2+1)%n,user_id=uid(i),cid='r'+step,msg='reply'+step
         const text=isCustom?cReplies[(step*5+seed)%cReplies.length]:(parent.post_id==='notice'&&config.notice===preset.notice?'我也会把预警和处理决定分开看。':cReplies[(step*5+seed)%cReplies.length])
         add('inputs',{user_id,browsed:true,message:{type:'interaction',sender_id:parent.author_id,message_id:msg,comment_id:parent.comment_id,post_id:parent.post_id,text:parent.text}})
         act(i,'reply',parent.comment_id,cid,text,msg)
         commentsById[cid]=add('comments',{comment_id:cid,author_id:user_id,parent_id:parent.comment_id,post_id:parent.post_id,text,created_step:step})
         posts[parent.post_id].comment_count++
       }
     }
     if(allowRelUpdates&&step%2===0){
       const i=(step+seed)%n,from=uid(i),to=pick(i+4)
       if(step%4===0){
         const k=edges.findIndex(pair=>pair[0]===from)
         if(k>=0){
           const [a,b]=edges.splice(k,1)[0]
           act(i,'unfollow',b);add('relations',{from_user:a,to_user:b,change:'unfollow'})
         }
       }
       if(!edges.some(([a,b])=>a===from&&b===to)){
         edges.push([from,to]);act(i,'follow',to);add('relations',{from_user:from,to_user:to,change:'follow'})
       }
     }
   }
   const author=step*3,prior=users[pick(author)].readStep
   const text=(!isCustom&&prior!=null&&prior<step&&config.notice===preset.notice)?
     followup[(step-prior-1)%followup.length]:cTopics[(step-1)%cTopics.length]
   post('p'+step,author,step?text:config.first)
   for(let [i,u] of values(users).entries()){
     const user_id=u.user_id,own=f.actions.filter(a=>a.user_id===user_id)
     if(step){
       u.short_term_memory=read.has(i)?(seen.get(i).announcement_id?'已读干预材料，记下「'+seen.get(i).text.slice(0,24)+'…」':'读到「'+seen.get(i).text.slice(0,20)+'…」'):'没有浏览本步推荐内容。'
       add('memories',{user_id,kind:'short',memory:u.short_term_memory})
       if(step%3===0){
         u.long_term_memory=isCustom?'结构预演占位反思（实际长期记忆反思需由 LLM 引擎运行生成）。':(own.some(a=>a.action==='comment')?'多次接触讨论后，开始更留意信息的出处和表述。':'保留对讨论内容的疑问，继续核对已有信息。')
         add('memories',{user_id,kind:'long',memory:u.long_term_memory})
       }
     }
     if(!isCustom&&[0,early-1,early,late-1,late,steps-1,steps].includes(step)){
       // An illustrative item with no treatment bonus or target effect size.
       const score=1+(i*17+seed+step*11+(u.short_term_memory.length*(i+1)))%5
       add('assessments',{item_name:item,user_id,score,model:'规则合成示例'})
     }
   }
   f.state=structuredClone({step,users,posts,comments:commentsById,edges})
   // Keep log provenance on the event table, not on mutable social objects.
   for(const c of values(f.state.comments)){delete c.run_id;delete c.record_id}
   f.posts=structuredClone(f.posts)
   frames.push(f)
 }
 return {id,mode:'demo',status:'completed',groupId,label:armLabel,config:{n_users:n,n_steps:steps,seed,announcement_schedule:release?[{step:release}]:[]},frames,release}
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
 if(['follow','unfollow','dm'].includes(a.action))return a.target_id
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
