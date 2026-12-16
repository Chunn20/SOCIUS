/* Frontend adapter for qingjing_socialsim. Demo fixtures never invoke or impersonate a model. */
export const ACTIONS = ['like','comment','repost','post','reply','dm','follow','unfollow'];
export const LOG_TABLES = ['actions','exposures','posts','comments','messages','relations','memories','assessments','inputs'];
export const CSV_FIELDS = {
 individual_scores:['run_id','user_id','step','item_name','score','score_description','reason','model','record_id','baseline_score','delta_from_baseline','initial_item_score','final_delta_from_baseline'],
 aggregate_by_item:['step','item_name','valid_count','coverage','mean_score','std_score','mean_delta','std_delta','paired_count',...Array.from({length:5},(_,i)=>[`count_${i+1}`,`proportion_${i+1}`]).flat()],
 summary_overall:['run_id','n_users','completed_steps','requested_steps','recommendation_exposures','recommendation_browsed','all_messages_browsed','assessment_rows','valid_assessments','assessment_coverage','total_interactions','rejected_actions','follow_changes',...ACTIONS,'average_interactions_per_user'],
 activity_by_step:['step',...ACTIONS,'exposures','browsed','average_interactions_per_user']
};
export const ACTION_LABELS = {like:'点赞',comment:'评论',repost:'转发',post:'发帖',reply:'回复',dm:'私信',follow:'关注',unfollow:'取关'};
const STORE_KEY='qingjing.socialsim.engine-preview.v1';
const FIXTURE_REVISION='20261105-12steps-v1';
const BUILTIN_IDS=new Set(['sample_job_baseline','sample_job_llm','sample_dibao_baseline']);
const clone=x=>JSON.parse(JSON.stringify(x));
const arr=x=>Array.isArray(x)?x:Object.values(x||{});
const valid=x=>Number.isInteger(x)&&x>=1&&x<=5;
const avg=xs=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:null;
const sd=xs=>xs.length>1?Math.sqrt(xs.reduce((a,x)=>a+(x-avg(xs))**2,0)/(xs.length-1)):null;
function hash(s){let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return(h>>>0).toString(16);}
function rnd(seed){let x=seed>>>0;return()=>{x=(1664525*x+1013904223)>>>0;return x/4294967296;};}
const uid=i=>`user_${String(i+1).padStart(4,'0')}`;
const letter=i=>i<26?String.fromCharCode(65+i):`Y${i+1}`;
function relation(edges,a,b){const ab=edges.some(e=>e[0]===a&&e[1]===b),ba=edges.some(e=>e[0]===b&&e[1]===a);return ab&&ba?'朋友':ab?'关注':ba?'粉丝':'无';}
function friends(edges){return edges.filter(([a,b])=>a<b&&edges.some(e=>e[0]===b&&e[1]===a));}
function emptyFrame(step){return{step,...Object.fromEntries(LOG_TABLES.map(k=>[k,[]]))};}
function commit(run,frame,state){for(const t of LOG_TABLES)frame[t]=frame[t].map((r,i)=>({...clone(r),run_id:run.id,step:frame.step,record_id:`${frame.step}:${t}:${i}`}));frame.state=clone(state);run.frames.push(frame);}
function context(u){return Object.fromEntries(['user_id','profile','role','short_term_memory','long_term_memory'].map(k=>[k,u[k]]));}
export function validateConfig(c,{demo=false}={}){
 const errors=[];
 const ints=['n_users','n_posts','age_min','age_max','profile_chars','seed','n_steps','memory_interval','eval_interval','short_memory_chars','long_memory_chars','recommendation_count','candidate_count','max_tokens','concurrency','timeout','retries','n_influencers','n_friend_pairs'];
 for(const k of ints)if(!Number.isInteger(c[k]))errors.push(`${k} 须为整数`);
 for(const k of ['n_users','memory_interval','eval_interval','concurrency','timeout','max_tokens','n_influencers'])if(c[k]<1)errors.push(`${k} 须至少为1`);
 for(const k of ['n_posts','n_steps','recommendation_count','candidate_count','retries','n_friend_pairs'])if(c[k]<0)errors.push(`${k} 不能为负数`);
 if(c.age_min<0||c.age_max>120||c.age_min>c.age_max)errors.push('年龄范围须在0—120岁且下限不大于上限');
 if(c.profile_chars<40)errors.push('画像长度至少40字');
 if(c.short_memory_chars<1||c.long_memory_chars<1)errors.push('记忆长度至少1字');
 if(!Number.isFinite(c.follow_probability)||c.follow_probability<0||c.follow_probability>1)errors.push('关注概率须在0—1之间');
 for(const k of ['temperature','popularity_weight','recency_weight','interest_weight','social_weight'])if(!Number.isFinite(c[k]))errors.push(`${k} 须为有限数值`);
 if(!['baseline','llm'].includes(c.recommendation))errors.push('推荐方式须为baseline或llm');
 if(typeof c.topic!=='string'||!c.topic.trim())errors.push('请填写研究主题');
 for(const k of ['base_url','synthesis_model','simulation_model'])if(typeof c[k]!=='string'||!c[k].trim())errors.push(`${k} 不能为空`);
 if(c.assessment_model!==null&&typeof c.assessment_model!=='string')errors.push('测评模型须为字符串或null');
 if(typeof c.save_prompts!=='boolean')errors.push('提示词保存须为布尔值');
 if(!c.content_fields||typeof c.content_fields!=='object'||Array.isArray(c.content_fields))errors.push('内容字段映射须为JSON对象');
 for(const k of ['plot_users','plot_items'])if(!Array.isArray(c[k])||c[k].some(x=>typeof x!=='string'))errors.push(`${k} 须为字符串数组`);
 if(demo&&(c.n_users>50||c.n_steps>30||c.n_posts>100))errors.push('本地交互样例最多50人、30步、100条初始内容；真实任务请使用后端连接');
 return errors;
}
function assertConfig(c,opts){const e=validateConfig(c,opts);if(e.length)throw Error(e.join('；'));}
export function buildMetrics(run){
 const users=run.users,n=users.length;
 const measured=run.frames.flatMap(f=>f.assessments||[]).map(r=>({...r,score:valid(r.score)?r.score:null}));
 const base=new Map(measured.filter(r=>r.step===0).map(r=>[`${r.user_id}|${r.item_name}`,r.score]));
 const last=measured.length?Math.max(...measured.map(r=>r.step)):null;
 const final=new Map(measured.filter(r=>r.step===last).map(r=>[`${r.user_id}|${r.item_name}`,r.score]));
 const baselineOnly=new Set((run.scale?.items||[]).filter(i=>i.timepoints?.length===1&&i.timepoints[0]==='T0').map(i=>i.name));
 const byUser=new Map(users.map(u=>[u.user_id,u]));
 const individual=measured.map(r=>{const key=`${r.user_id}|${r.item_name}`,b=base.get(key),f=final.get(key);return{...r,baseline_score:b??null,delta_from_baseline:!baselineOnly.has(r.item_name)&&valid(r.score)&&valid(b)?r.score-b:null,initial_item_score:byUser.get(r.user_id)?.initial_item_scores?.[r.item_name]??null,final_delta_from_baseline:!baselineOnly.has(r.item_name)&&valid(f)&&valid(b)?f-b:null};});
 const groups=new Map();for(const r of individual){const key=`${r.step}|${r.item_name}`;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);}
 const aggregate=[...groups.values()].map(g=>{const values=g.map(r=>r.score).filter(valid),delta=g.map(r=>r.delta_from_baseline).filter(x=>x!==null);return{step:g[0].step,item_name:g[0].item_name,valid_count:values.length,coverage:n?values.length/n:0,mean_score:avg(values),std_score:sd(values),mean_delta:avg(delta),std_delta:sd(delta),paired_count:delta.length,...Object.fromEntries([1,2,3,4,5].flatMap(v=>[[`count_${v}`,values.filter(x=>x===v).length],[`proportion_${v}`,values.length?values.filter(x=>x===v).length/values.length:null]]))};}).sort((a,b)=>a.step-b.step||a.item_name.localeCompare(b.item_name,'zh'));
 const logs=Object.fromEntries(LOG_TABLES.map(k=>[k,run.frames.flatMap(f=>f[k]||[])]));
 const success=logs.actions.filter(a=>a.status==='executed');
 const summary={run_id:run.id,n_users:n,completed_steps:run.completedSteps,requested_steps:run.config.n_steps,recommendation_exposures:logs.exposures.length,recommendation_browsed:logs.exposures.filter(x=>x.browsed).length,all_messages_browsed:logs.inputs.filter(x=>x.browsed).length,assessment_rows:individual.length,valid_assessments:individual.filter(r=>valid(r.score)).length,assessment_coverage:individual.length?individual.filter(r=>valid(r.score)).length/individual.length:null,total_interactions:success.length,rejected_actions:logs.actions.length-success.length,follow_changes:logs.relations.length,...Object.fromEntries(ACTIONS.map(k=>[k,success.filter(a=>a.action===k).length])),average_interactions_per_user:n?success.length/n:0};
 const activity=run.frames.filter(f=>f.step>0).map(f=>{const a=f.actions.filter(a=>a.status==='executed');return{step:f.step,...Object.fromEntries(ACTIONS.map(k=>[k,a.filter(x=>x.action===k).length])),exposures:f.exposures.length,browsed:f.exposures.filter(x=>x.browsed).length,average_interactions_per_user:n?a.length/n:0};});
 run.assessments=measured;run.lastAssessmentStep=last;
 return{individual_scores:individual,aggregate_by_item:aggregate,summary_overall:[summary],activity_by_step:activity};
}
function makeInitial(c,scale,scaleId){
 const random=rnd(c.seed),users={};
 const leaders=[...Array(c.n_users).keys()].map(i=>({i,r:random()})).sort((a,b)=>a.r-b.r).slice(0,Math.min(c.n_users,c.n_influencers)).map(x=>x.i);
 for(let i=0;i<c.n_users;i++){
  const age=c.age_min+Math.floor(random()*(c.age_max-c.age_min+1));
  const demographic={'性别':i%3===0?'女':'男','年龄':age,'受教育程度':i%4===0?'硕士':'本科','就业状态':i%3===0?'在校学生':i%3===1?'全职就业':'待业/失业','个人月收入':i%3===0?1500:i%3===1?5500+i*120:800,'居住地类型':i%4===0?'乡镇':'城市','婚姻状况':i%4===0?'已婚':'未婚','常住地区':null};
  const initial=Object.fromEntries(scale.items.map((it,j)=>[it.name,1+((i*3+j*2+c.seed)%5)]));
  const role=leaders.includes(i)?'意见领袖':'普通青年';
  const profile=scaleId==='dibao'?`数字青年${letter(i)}关注消费选择与公共讨论，重视个人处境和可核实的信息。在评价他人的选择时会考虑实际生活压力，也会对片面的评论保持谨慎。${role==='意见领袖'?'作为博主，愿意梳理不同观点并回应讨论。':'通常先阅读，再决定是否表达观点。'}`:`数字青年${letter(i)}处于${demographic['就业状态']}阶段，关注就业机会、工作节奏和生活压力，希望在个人发展与稳定生活之间找到平衡。${role==='意见领袖'?'作为博主，愿意分享信息并组织理性讨论。':'会参考同伴经验，也关注可操作的就业建议。'}`;
  users[uid(i)]={user_id:uid(i),demographic,initial_item_scores:initial,role,profile:profile.slice(0,c.profile_chars),short_term_memory:'',long_term_memory:'',history:[],recommended_post_ids:[]};
 }
 const posts={};
 const texts=scaleId==='dibao'?['消费选择是否应被单一标签定义？我更想先了解具体处境。','讨论公共资源分配时，事实核查比情绪化判断更有帮助。','为兴趣付费和日常生活压力并存，不能只看一次消费。','遇到争议，先核对信息出处，再决定是否转发。']:['求职时如何权衡成长空间与稳定收入？不同处境可能有不同答案。','最近看到很多工作压力的讨论，我想把可用的求职信息整理出来。','比较他人的进展容易焦虑，明确自己的计划也许更有帮助。','讨论努力和机会时，也需要看到每个人面对的资源差异。'];
 function post(id,author,i){return{post_id:id,author_id:author,text:texts[i%texts.length],created_step:0,likes:0,comment_count:0,reposts:0,liked_by:[],reposted_by:[],topic:c.topic,emotion:['思考','担忧','平静'][i%3],comparison_type:['上行比较','相似经历','无'][i%3],support_type:['信息支持','情感支持','工具性支持','无'][i%4],author_type:users[author]?.role||'外部内容'};}
 for(let i=0;i<c.n_posts;i++){const id=`seed_${String(i+1).padStart(5,'0')}`;posts[id]=post(id,`external_${i+1}`,i);}
 for(const i of leaders){const id=`influencer_${uid(i)}`;posts[id]=post(id,uid(i),i);}
 const edges=[];const add=(a,b)=>{if(a!==b&&!edges.some(e=>e[0]===a&&e[1]===b))edges.push([a,b]);};
 for(const a of Object.keys(users))for(const b of Object.keys(users))if(a!==b&&random()<c.follow_probability)add(a,b);
 for(let i=0;i<c.n_users;i++)if(!leaders.includes(i))add(uid(i),uid(leaders[i%leaders.length]));
 let extra=0;for(let i=0;i<c.n_users&&extra<c.n_friend_pairs;i++)for(let j=i+1;j<c.n_users&&extra<c.n_friend_pairs;j++)if(relation(edges,uid(i),uid(j))!=='朋友'){add(uid(i),uid(j));add(uid(j),uid(i));extra++;}
 return{step:0,users,posts,comments:{},edges,friends:friends(edges),pending:{},messages:{}};
}
function measure(run,state,step){
 return Object.values(state.users).flatMap((u,i)=>run.scale.items.flatMap((item,j)=>{
  if(item.timepoints && !(step===0?item.timepoints.includes('T0'):(step===run.config.n_steps||run.assessmentEndpoints?.includes(step))&&item.timepoints.includes('T1')))return [];
  const base=1+((i*7+j+run.config.seed)%5),shift=step===0?0:((i+j)%3===0?1:-1)*Math.floor((step+(run.config.recommendation==='llm'?2:0))/4);
  const missing=(i+j+step)%19===0;const score=missing?null:Math.min(5,Math.max(1,base+shift));
  return{user_id:u.user_id,step,item_name:item.name,score,score_description:score===null?null:item.score[String(score)],reason:missing?'示例：该条目的可观察信息不足。':step===0?'示例：依据虚构画像完成独立基线评估，与初始化分数分别保存。':`示例：结合第${step}步前的阅读、成功互动与记忆进行评分；不代表真实模型判断。`,model:'illustrative-fixture / 非模型输出'};
 }));
}
function advance(run,state,step){
 const c=run.config,f=emptyFrame(step),beforeEdges=clone(state.edges),queues={},oldPosts=clone(state.posts),pending={};
 function notify(to,msg){(pending[to]??=[]).push(msg);}
 for(const [i,u] of Object.values(state.users).entries()){
  const q=[{message_id:`system_${step}_${u.user_id}`,type:'system',sender_id:'system',text:`模拟第${step}步，请按自身情况浏览并自主决定是否互动。`,allowed_actions:[],relation:'无'},...(state.pending[u.user_id]||[])];
  const tokens=[...new Set((u.profile+u.short_term_memory).match(/[\u4e00-\u9fff]{2}|[a-zA-Z]+/g)||[])];
  const rank=p=>c.popularity_weight*Math.log1p(p.likes+p.comment_count+p.reposts)+c.recency_weight/(1+Math.max(0,step-p.created_step))+c.interest_weight*tokens.filter(t=>(p.text+p.topic).includes(t)).length/Math.max(1,tokens.length)+c.social_weight*(beforeEdges.some(e=>e[0]===u.user_id&&e[1]===p.author_id)?1:0);
  let candidates=Object.values(oldPosts).filter(p=>p.author_id!==u.user_id&&!u.recommended_post_ids.includes(p.post_id)).sort((a,b)=>rank(b)-rank(a)||a.post_id.localeCompare(b.post_id)).slice(0,c.candidate_count);
  // The llm branch is a fixture reorder, never a model call.
  if(c.recommendation==='llm')candidates=candidates.filter((_,j)=>j%2===0).concat(candidates.filter((_,j)=>j%2));
  for(const [j,p] of candidates.slice(0,c.recommendation_count).entries()){
   q.push({message_id:`rec_${step}_${u.user_id}_${p.post_id}`,type:'recommended_content',sender_id:p.author_id,post_id:p.post_id,text:p.text,post:p,comments:Object.values(state.comments).filter(x=>x.post_id===p.post_id),rank:j+1,strategy:c.recommendation,source:beforeEdges.some(e=>e[0]===u.user_id&&e[1]===p.author_id)?'following':'content_pool',allowed_actions:['like','comment','repost','follow','dm'],relation:relation(beforeEdges,u.user_id,p.author_id)});
   u.recommended_post_ids.push(p.post_id);
  }
  queues[u.user_id]=q.map((message,j)=>({user_id:u.user_id,message,browsed:j===0||(i+j+step)%4!==0}));
 }
 for(const [i,u] of Object.values(state.users).entries()){
  const rows=queues[u.user_id];f.inputs.push(...rows);
  f.exposures.push(...rows.filter(x=>x.message.type==='recommended_content').map(({message:m,browsed})=>({user_id:u.user_id,message_id:m.message_id,post_id:m.post_id,rank:m.rank,strategy:m.strategy,source:m.source,exposed:true,browsed})));
  const read=rows.filter(x=>x.browsed).map(x=>x.message),visible=read.find(m=>m.post_id&&state.posts[m.post_id]);
  function action(kind,target,text='',source=visible?.message_id||''){
   const row={action:kind,target_id:target||'',source_message_id:source,text,event_id:`event_${step}_${u.user_id}_${f.actions.length}`,user_id:u.user_id,status:'executed'};
   if(['like','comment','repost'].includes(kind)&&(!visible||!read.some(m=>m.post_id===target))){row.status='rejected';row.reason='目标内容未出现在已浏览队列中';}
   if(row.status==='executed'&&kind==='like'){const p=state.posts[target];if(p.liked_by.includes(u.user_id)){row.status='rejected';row.reason='不能重复点赞';}else{p.likes++;p.liked_by.push(u.user_id);}}
   if(row.status==='executed'&&kind==='repost'){const p=state.posts[target];if(p.reposted_by.includes(u.user_id)){row.status='rejected';row.reason='不能重复转发';}else{p.reposts++;p.reposted_by.push(u.user_id);for(const [a,b] of beforeEdges)if(b===u.user_id)notify(a,{message_id:row.event_id+'_'+a,type:'repost',sender_id:u.user_id,post_id:p.post_id,text:p.text,relation:relation(beforeEdges,a,u.user_id)});}}
   if(row.status==='executed'&&['comment','reply'].includes(kind)){
    const parent=kind==='reply'?state.comments[target]:null,postId=parent?.post_id||target;
    const id=`comment_${step}_${i}_${f.comments.length}`;const x={comment_id:id,post_id:postId,parent_id:parent?.comment_id||null,author_id:u.user_id,author_type:u.role,text,created_step:step};state.comments[id]=x;f.comments.push(x);row.created_id=id;state.posts[postId].comment_count++;
    const receiver=parent?.author_id||state.posts[postId].author_id;if(state.users[receiver]&&receiver!==u.user_id)notify(receiver,{message_id:row.event_id,type:'comment',sender_id:u.user_id,post_id:postId,comment_id:id,text,relation:relation(beforeEdges,receiver,u.user_id)});
   }
   if(row.status==='executed'&&kind==='post'){
    const id=`post_${step}_${i}`;const p={post_id:id,author_id:u.user_id,text,created_step:step,likes:0,comment_count:0,reposts:0,liked_by:[],reposted_by:[],topic:c.topic,emotion:'思考',comparison_type:'相似经历',support_type:'信息支持',author_type:u.role};state.posts[id]=p;f.posts.push(p);row.created_id=id;
   }
   if(row.status==='executed'&&kind==='dm'){const id=`dm_${step}_${i}`;const m={message_id:id,sender_id:u.user_id,receiver_id:target,text,step};state.messages[id]=m;f.messages.push(m);row.created_id=id;notify(target,{...m,type:'dm',relation:relation(beforeEdges,target,u.user_id)});}
   if(row.status==='executed'&&kind==='follow'){if(!state.edges.some(e=>e[0]===u.user_id&&e[1]===target))state.edges.push([u.user_id,target]);else{row.status='rejected';row.reason='已经关注该用户';}}
   if(row.status==='executed'&&kind==='unfollow'){if(state.edges.some(e=>e[0]===u.user_id&&e[1]===target))state.edges=state.edges.filter(e=>!(e[0]===u.user_id&&e[1]===target));else{row.status='rejected';row.reason='尚未关注该用户';}}
   f.actions.push(row);if(row.status==='executed')u.history.push({...row,step});return row;
  }
  const k=(i+step)%8;
  if(k===3)action('post','',run.scaleId==='dibao'?'我想先核对事实，再讨论不同处境中的消费选择。':'把可用的就业信息整理出来，可能比单纯比较进展更有帮助。','');
  else if(k===5){const target=beforeEdges.find(e=>e[0]===u.user_id)?.[1]||beforeEdges.find(e=>e[1]===u.user_id)?.[0];if(target)action('dm',target,'想进一步了解你提到的信息，有明确出处吗？','');}
  else if(k===6){const target=read.map(m=>m.sender_id).find(id=>state.users[id]&&id!==u.user_id&&!state.edges.some(e=>e[0]===u.user_id&&e[1]===id))||beforeEdges.find(e=>e[1]===u.user_id&&!state.edges.some(x=>x[0]===u.user_id&&x[1]===e[0]))?.[0];if(target)action('follow',target,'','');}
  else if(k===7){const target=beforeEdges.find(e=>e[0]===u.user_id)?.[1];if(target)action('unfollow',target,'','');}
  else if(visible){if(k===4){const parent=visible.comments?.[0];if(parent)action('reply',parent.comment_id,'补充一个角度：判断时也需要考虑信息是否完整。');else action('comment',visible.post_id,'希望能看到更多具体信息，再作判断。');}else action(['like','comment','repost'][k],visible.post_id,k===1?'同一个问题在不同处境下，可能有不同的选择。':'');}
  if(step===2&&i===0)action('like','not_visible','', ''); // Explicit rejected fixture, never mutates a target.
  const previous=context(u),done=f.actions.filter(a=>a.user_id===u.user_id&&a.status==='executed');
  u.short_term_memory=`第${step}步浏览了${read.filter(m=>m.type!=='system').length}条内容或互动通知，完成${done.length}次互动。关注${run.scaleId==='job'?'就业机会与生活压力':'消费选择与事实核查'}；后续继续关注可操作的信息。`.slice(0,c.short_memory_chars);
  f.memories.push({user_id:u.user_id,kind:'short',input:previous,observed:read,actions:done,memory:u.short_term_memory});
  if(step%c.memory_interval===0){const input=context(u);u.long_term_memory=`持续讨论使我更注意信息出处与不同处境。比较时保留自己的判断，不把一次信息接触当作稳定结论。`.slice(0,c.long_memory_chars);f.memories.push({user_id:u.user_id,kind:'long',input,reflection:'示例反思：把即时响应与持续关注区分开。',memory:u.long_term_memory});}
 }
 // Enforce rejected target fixture independently of whether any visible post exists.
 const invalid=f.actions.find(a=>a.target_id==='not_visible');if(invalid){invalid.status='rejected';invalid.reason='目标内容未出现在已浏览队列中';}
 for(const [a,b] of [...beforeEdges,...state.edges]){const old=beforeEdges.some(e=>e[0]===a&&e[1]===b),now=state.edges.some(e=>e[0]===a&&e[1]===b);if(old!==now&&!f.relations.some(r=>r.from_user===a&&r.to_user===b))f.relations.push({from_user:a,to_user:b,change:now?'follow':'unfollow',previous_relation:relation(beforeEdges,a,b),relation:relation(state.edges,a,b)});}
 state.step=step;state.friends=friends(state.edges);state.pending=pending;
 if(step%c.eval_interval===0 || (run.scale.metadata?.measurement && (step===c.n_steps||run.assessmentEndpoints?.includes(step))))f.assessments=measure(run,state,step);
 commit(run,f,state);
}
export function buildDemoRun(catalog,{config={},scaleId='job',initialState=null,label,operation='run',id,assessmentEndpoints=[]}={}){
 const c={...clone(catalog.defaults),...clone(config)};
 const source=typeof initialState==='object'&&initialState?(initialState.initialState||initialState):null;
 if(source?.users)c.n_users=arr(source.users).length;
 assertConfig(c,{demo:true});const scale=clone(catalog.scales[scaleId]);if(!scale)throw Error('量表不存在');
 let state=source?clone(source):makeInitial(c,scale,scaleId);state.step=0;
 if(Array.isArray(state.users))state.users=Object.fromEntries(state.users.map(u=>[u.user_id,u]));
 const poolId=`pool_${hash(JSON.stringify(state))}`;
 const run={id:id||`demo_${Date.now()}_${hash(Math.random())}`,label:label||`${scale.name} · ${c.recommendation==='llm'?'模型重排':'规则推荐'}`,mode:'demo',scaleId,scale,assessmentEndpoints:[...new Set([...assessmentEndpoints,c.n_steps])],config:c,poolId,status:operation==='init'?'initialized':'completed',completedSteps:0,frames:[],initialState:clone(state),provenance:'交互样例：人口、内容、行为和评分为确定性示例；未调用大模型，不作为研究结果。',createdAt:new Date().toISOString(),capabilities:{resume:true,analyze:true,pause:false,stop:false}};
 if(operation!=='init'){const f=emptyFrame(0);f.assessments=measure(run,state,0);commit(run,f,state);for(let step=1;step<=c.n_steps;step++)advance(run,state,step);run.completedSteps=c.n_steps;}
 run.users=arr(state.users);run.posts=arr(state.posts);run.comments=arr(state.comments);run.edges=state.edges;run.friends=state.friends;run.metrics=buildMetrics(run);return run;
}
export function toCSV(table,rows){
 const fields=CSV_FIELDS[table]||[...new Set(rows.flatMap(Object.keys))];
 const cell=x=>{if(x==null)return'';let t=typeof x==='object'?JSON.stringify(x):String(x);if(typeof x==='string'&&/^[=+@\-\t\r]/.test(t))t="'"+t;return /[",\r\n]/.test(t)?`"${t.replaceAll('"','""')}"`:t;};
 return '\ufeff'+[fields.map(cell).join(','),...rows.map(r=>fields.map(k=>cell(r[k])).join(','))].join('\r\n');
}
function validateScale(scale){
 if(!scale||!scale.demographic||!Array.isArray(scale.items)||!scale.items.length)throw Error('量表缺少 demographic 或 items');
 if(new Set(scale.items.map(i=>i.name)).size!==scale.items.length)throw Error('量表条目名重复');
 for(const i of scale.items)if(typeof i.name!=='string'||Object.keys(i.score||{}).sort().join('')!=='12345')throw Error('每个量表条目必须提供1—5分锚点');
}
export async function parseRunFiles(files,catalog){
 const list=Array.from(files||[]);if(!list.length)throw Error('请选择一个完整的运行目录');
 if(list.reduce((s,f)=>s+f.size,0)>80*1024*1024)throw Error('本地导入上限80MB；大规模运行请连接后端');
 const raw=new Map();
 for(const f of list){const p=(f.webkitRelativePath||f.name).replaceAll('\\','/');if(p.split('/').includes('.pending')||p.includes('/.'))continue;raw.set(p,/\.(json|jsonl|csv)$/i.test(p)?await f.text():'');}
 const scalePaths=[...raw.keys()].filter(p=>p.endsWith('/initialization/scale.json')||p==='initialization/scale.json');
 if(scalePaths.length!==1)throw Error('请选择一个运行目录：必须且只能包含一个 initialization/scale.json');
 const prefix=scalePaths[0].slice(0,-'initialization/scale.json'.length),read=(p,required=false)=>{const text=raw.get(prefix+p);if(text===undefined){if(required)throw Error(`缺少 ${p}`);return null;}try{return JSON.parse(text.replace(/^\uFEFF/,''));}catch{throw Error(`${p} 不是有效JSON`);}};
 const jsonl=(p)=>{const text=raw.get(prefix+p);if(!text)return[];return text.replace(/^\uFEFF/,'').split(/\r?\n/).filter(x=>x.trim()).map((x,i)=>{try{return JSON.parse(x);}catch{throw Error(`${p} 第${i+1}行不是有效JSON`);}});};
 const scale=read('initialization/scale.json',true);validateScale(scale);
 const config=read('config.json')||read('initialization/config.json',true),initial=read('initialization/state.json',true);
 if(!initial.users||!initial.posts||!Array.isArray(initial.edges))throw Error('初始化状态缺少 users、posts 或 edges');
 const initialUsers=arr(initial.users);if(!initialUsers.length)throw Error('初始化用户池为空');
 for(const u of initialUsers){if(!u.user_id||!u.demographic||!u.initial_item_scores)throw Error('用户缺少ID、人口属性或初始条目分数');for(const item of scale.items)if(!valid(u.initial_item_scores[item.name]))throw Error(`${u.user_id} 的初始条目分数不完整`);}
 let scaleId=Object.keys(catalog.scales).find(k=>JSON.stringify(catalog.scales[k].items)===JSON.stringify(scale.items)&&JSON.stringify(catalog.scales[k].demographic)===JSON.stringify(scale.demographic));
 scaleId??=`imported_${hash(JSON.stringify(scale))}`;scale.id=scaleId;scale.name=catalog.scales[scaleId]?.name||'导入量表';
 const steps=[...new Set([...raw.keys()].map(p=>p.startsWith(prefix)?p.slice(prefix.length):'').map(p=>/^snapshots\/(\d{6})\/state\.json$/.exec(p)?.[1]).filter(Boolean))].sort();
 const frames=[];
 for(const dir of steps){const state=read(`snapshots/${dir}/state.json`,true);if(state.step!==Number(dir))throw Error(`快照${dir}与内部时间步不一致`);const f={...emptyFrame(Number(dir)),state};for(const k of LOG_TABLES)f[k]=jsonl(`snapshots/${dir}/${k}.jsonl`);frames.push(f);}
 if(frames.length&&frames[0].step!==0)throw Error('缺少已提交的t0基线快照，无法配对比较');
 for(let i=0;i<frames.length;i++)if(frames[i].step!==i)throw Error('已提交快照不连续；请选择完整运行目录');
 const runId=prefix.replace(/\/$/,'').split('/').pop()||`import_${Date.now()}`,latest=frames.at(-1)?.state||initial;
 const assessments=frames.flatMap(f=>f.assessments);const itemNames=new Set(scale.items.map(i=>i.name)),knownUsers=new Set(initialUsers.map(u=>u.user_id));
 const seen=new Set();for(const a of assessments){if(!knownUsers.has(a.user_id)||!itemNames.has(a.item_name)||!(a.score===null||valid(a.score)))throw Error('测评存在未知用户、条目或非1—5/null分数');const key=`${a.step}|${a.user_id}|${a.item_name}`;if(seen.has(key))throw Error('测评存在重复的用户/时间步/条目');seen.add(key);}
 if(frames.length&&!assessments.some(a=>a.step===0))throw Error('快照中没有t0测评记录');
 const run={id:`imported_${runId}_${hash(JSON.stringify(config))}`,sourceRunId:runId,label:`${scale.name} · 导入记录`,mode:'imported',scaleId,scale,config:{...catalog.defaults,...config,n_users:initialUsers.length},poolId:`pool_${hash(JSON.stringify(initial))}`,status:frames.length?(latest.step>=config.n_steps?'completed':'partial'):'initialized',completedSteps:latest.step||0,users:arr(latest.users),posts:arr(latest.posts),comments:arr(latest.comments),edges:latest.edges||[],friends:latest.friends||[],initialState:initial,frames,provenance:'从本机运行目录导入的已提交记录；模型输出不等于真实调查观测。',createdAt:new Date().toISOString(),capabilities:{resume:false,analyze:true,pause:false,stop:false},llmCalls:jsonl('llm_calls.jsonl'),importedFiles:[...raw.keys()].map(p=>p.slice(prefix.length)),sourceMetrics:Object.fromEntries(Object.keys(CSV_FIELDS).filter(k=>raw.has(prefix+`metrics/${k}.csv`)).map(k=>[k,raw.get(prefix+`metrics/${k}.csv`)]))};
 run.metrics=buildMetrics(run);return run;
}
function initialWithContent(run,content,catalog){
 if(!content)return run.initialState;
 const state=clone(run.initialState);state.posts=Object.fromEntries(Object.entries(state.posts).filter(([,p])=>p.author_id in state.users));state.comments={};
 const rows=Array.isArray(content)?content:content.rows;if(!Array.isArray(rows))throw Error('内容须为CSV/JSONL解析后的记录数组');
 const fields=run.config.content_fields||{},get=(row,key)=>row[fields[key]||key];
 for(const [i,row] of rows.entries()){
  if(row.kind==='comment')continue;
  const text=get(row,'text');if(typeof text!=='string'||!text.trim())throw Error(`第${i+1}条内容缺少正文 text`);
  const id=String(get(row,'post_id')||`imported_post_${i+1}`);if(state.posts[id])throw Error(`重复的内容ID：${id}`);
  const p={post_id:id,author_id:String(get(row,'author_id')||`external_${i+1}`),text,created_step:0,likes:0,comment_count:0,reposts:0,liked_by:[],reposted_by:[]};
  for(const key of ['topic','emotion','comparison_type','support_type','author_type'])p[key]=get(row,key)||'未编码（样例模式）';
  state.posts[id]=p;
 }
 for(const [i,row] of rows.entries()){
  let comments=[];
  if(row.kind==='comment')comments=[row];else{const v=get(row,'comments');if(Array.isArray(v))comments=v;else if(typeof v==='string'&&v.trim()){try{comments=JSON.parse(v);}catch{throw Error(`第${i+1}条内容的comments不是JSON数组`);}}}
  for(const [j,x] of comments.entries()){
   const post_id=String(x.post_id||get(row,'post_id')||`imported_post_${i+1}`),id=String(x.comment_id||`imported_comment_${i}_${j}`);
   if(!state.posts[post_id]||!x.text||state.comments[id])throw Error(`评论${id}缺少所属内容、正文或ID重复`);
   if(x.parent_id&&(!state.comments[x.parent_id]||state.comments[x.parent_id].post_id!==post_id))throw Error(`评论${id}的父评论须在同一帖子且先出现`);
   state.comments[id]={comment_id:id,post_id,parent_id:x.parent_id||null,author_id:x.author_id||`external_comment_${i}_${j}`,text:x.text,created_step:0};state.posts[post_id].comment_count++;
  }
 }
 return state;
}
export function createDataAPI({mode='demo',baseUrl='',catalog:injectedCatalog=null,storage}={}){
 let catalogCache=injectedCatalog?clone(injectedCatalog):null,runs=null;
 const local=storage===undefined?(()=>{try{return globalThis.localStorage;}catch{return null;}})():storage;
 async function remote(path,options={}){
  if(!baseUrl)throw Error('请先设置后端服务地址');
  const root=baseUrl.replace(/\/$/,'').replace(/\/api\/v1$/,'');
  const response=await fetch(root+'/api/v1'+path,{...options,headers:{'Content-Type':'application/json',...(options.headers||{})},signal:AbortSignal.timeout(30000)});
  if(!response.ok){let msg=`后端请求失败 (${response.status})`;try{const j=await response.json();msg=j.error?.message||j.message||msg;}catch{}throw Error(msg);}
  if(response.status===204)return null;return response.json();
 }
 async function catalog(){if(mode==='remote'){const c=await remote('/catalog');catalogCache=c;return clone(c);}if(!catalogCache){const r=await fetch(new URL('./catalog.json',import.meta.url));if(!r.ok)throw Error('量表与配置文件未能加载');catalogCache=await r.json();}return{...clone(catalogCache),actions:ACTIONS,actionLabels:ACTION_LABELS,logTables:LOG_TABLES,csvFields:CSV_FIELDS,mode:'demo',capabilities:{liveModel:false,naturalLanguageParser:false,governance:false,pause:false}};}
 async function load(){
  if(runs)return;const cat=await catalog();
  const a=buildDemoRun(cat,{id:'sample_job_baseline',label:'就业压力与信息接触 · 规则推荐',config:{n_steps:12}});
  const b=buildDemoRun(cat,{id:'sample_job_llm',label:'就业压力与信息接触 · 模型重排',config:{n_steps:12,recommendation:'llm'},initialState:a.initialState});
  const c=buildDemoRun(cat,{id:'sample_dibao_baseline',scaleId:'dibao',label:'消费选择与公共讨论 · 规则推荐',config:{n_steps:12,topic:'消费选择、公共资源与网络讨论'}});
  for(const r of [a,b,c])r.fixtureRevision=FIXTURE_REVISION;
  runs=[a,b,c];
  if(local){try{const saved=JSON.parse(local.getItem(STORE_KEY)||'[]');if(Array.isArray(saved))for(const stored of saved){const r=clone(stored);if(r?.scale?.items&&cat.scales[r.scaleId]&&JSON.stringify(r.scale.items)!==JSON.stringify(cat.scales[r.scaleId].items)){const revision=hash(JSON.stringify(r.scale.items));r.scaleId=`${r.scaleId}_snapshot_${revision}`;r.scale={...r.scale,id:r.scaleId};if(r.id.startsWith('sample_')){r.id=`${r.id}_snapshot_${revision}`;r.label=`${r.label} · 旧题库`;}}
   // Replace only stale reserved fixtures; user-created and imported records keep their history.
   if(BUILTIN_IDS.has(r?.id)&&(r._demo||r.mode==='demo')&&(r.fixtureRevision!==FIXTURE_REVISION||r.config?.n_steps<12))continue;
   if(r?._demo){catalogCache.scales[r.scaleId]=r.scale;const restored=buildDemoRun(catalogCache,{id:r.id,label:r.label,config:r.config,scaleId:r.scaleId,initialState:r.initialState,assessmentEndpoints:r.assessmentEndpoints||[],operation:r.status==='initialized'?'init':'run'});Object.assign(restored,{modified:true,createdAt:r.createdAt,requestedOutputDir:r.requestedOutputDir,contentSource:r.contentSource,fixtureRevision:r.fixtureRevision});const i=runs.findIndex(x=>x.id===r.id);if(i>=0)runs[i]=restored;else runs.push(restored);}else if(r?.id&&Array.isArray(r.frames)&&r.scale?.items){const i=runs.findIndex(x=>x.id===r.id);if(i>=0)runs[i]=r;else runs.push(r);catalogCache.scales[r.scaleId]=r.scale;}}}catch{/* Corrupted browser storage is ignored; starter fixtures remain available. */}}
 }
 function persist(next){if(local){try{local.setItem(STORE_KEY,JSON.stringify(next.filter(r=>!BUILTIN_IDS.has(r.id)||r.modified).map(r=>r.mode==='demo'?{_demo:true,id:r.id,label:r.label,config:r.config,scaleId:r.scaleId,scale:r.scale,initialState:r.initialState,assessmentEndpoints:r.assessmentEndpoints,status:r.status,createdAt:r.createdAt,requestedOutputDir:r.requestedOutputDir,contentSource:r.contentSource,fixtureRevision:r.fixtureRevision}:r)));}catch{throw Error('浏览器存储空间不足。请先导出已有记录或连接后端；此次记录尚未保存。');}}runs=next;}
 function find(id){const r=runs.find(r=>r.id===id);if(!r)throw Error('未找到该运行记录');return r;}
 const api={
  mode,baseUrl,catalog,
  async listRuns(){if(mode==='remote')return remote('/runs');await load();return clone(runs);},
  async getRun(id){if(mode==='remote')return remote(`/runs/${encodeURIComponent(id)}`);await load();return clone(find(id));},
  async createRun(request={}){
   if(mode==='remote')return remote('/runs',{method:'POST',body:JSON.stringify(request)});
   await load();const cat=await catalog();const req={...request};
   if(typeof req.initialState==='string'){const original=find(req.initialState);if(req.scaleId&&req.scaleId!==original.scaleId)throw Error('复用初始池必须使用相同量表');req.scaleId=original.scaleId;req.initialState=original.initialState;}
   if(req.runId){if(!/^[A-Za-z0-9_-]{1,80}$/.test(req.runId))throw Error('运行ID仅支持字母、数字、下划线、短横线，最多80字');if(runs.some(r=>r.id===req.runId))throw Error('该运行ID已存在，不能覆盖');req.id=req.runId;}
   if(req.content&&req.initialState)throw Error('复用初始池时保留其内容，不可同时替换内容');
   let r;
   if(req.content){const seed=buildDemoRun(cat,{...req,operation:'init'});const initialState=initialWithContent(seed,req.content,cat);r=buildDemoRun(cat,{...req,initialState});r.contentSource={kind:'imported-content',count:Array.isArray(req.content)?req.content.length:req.content.rows?.length};}
   else r=buildDemoRun(cat,req);
   if(req.outputDir)r.requestedOutputDir=req.outputDir;
   persist([...runs,r]);return clone(r);
  },
  async resumeRun(id,nSteps){
   if(mode==='remote')return remote(`/runs/${encodeURIComponent(id)}/resume`,{method:'POST',body:JSON.stringify({n_steps:nSteps})});
   await load();const old=find(id);if(old.mode!=='demo')throw Error('导入记录为只读；续跑真实任务需要连接拥有该目录的后端');
   if(!Number.isInteger(nSteps)||nSteps<old.config.n_steps)throw Error('续跑只允许维持或增加总时间步');
   const r=clone(old);r.assessmentEndpoints=[...new Set([...(r.assessmentEndpoints||[]),old.config.n_steps,nSteps])];r.config.n_steps=nSteps;assertConfig(r.config,{demo:true});
   const state=clone(r.frames.at(-1)?.state||r.initialState);
   if(!r.frames.length){const f=emptyFrame(0);f.assessments=measure(r,state,0);commit(r,f,state);}
   for(let step=state.step+1;step<=nSteps;step++)advance(r,state,step);
   r.completedSteps=nSteps;r.status='completed';r.users=arr(state.users);r.posts=arr(state.posts);r.comments=arr(state.comments);r.edges=state.edges;r.friends=state.friends;r.modified=true;r.metrics=buildMetrics(r);persist(runs.map(x=>x.id===id?r:x));return clone(r);
  },
  async analyzeRun(id){if(mode==='remote')return remote(`/runs/${encodeURIComponent(id)}/analyze`,{method:'POST',body:'{}'});await load();const r=clone(find(id));if(!r.frames.some(f=>f.assessments.length))throw Error('尚无已提交的t0测评，不能分析');r.metrics=buildMetrics(r);r.modified=true;persist(runs.map(x=>x.id===id?r:x));return clone(r);},
  async importRun(files){if(mode==='remote')throw Error('真实服务请使用后端运行ID；本地目录导入请切换为本地模式');await load();const r=await parseRunFiles(files,await catalog());if(runs.some(x=>x.id===r.id))throw Error('该运行已导入，保留原记录；请在列表中选择');catalogCache.scales[r.scaleId]=r.scale;persist([...runs,r]);return clone(r);},
  async exportRun(id){return api.getRun(id);},
  csv(table,run){if(!(table in CSV_FIELDS))throw Error('未知结果表');return toCSV(table,run.metrics[table]);},
  async testConnection(){if(mode!=='remote')return{status:'local',message:'本地交互样例，不调用模型'};return remote('/health');}
 };
 return api;
}
