// Human-Readable What-Agent-Sees Inspector (智能体输入检查器)
// Default view: Plain-language 4-column Environment -> Agent Input Contrast Table +
// Participant-view exposed posts + Chronologically strict pre-decision vs post-decision timeline.
// Technical JSON / raw prompt / multimodal protocol draft placed in collapsible Advanced Details.
// Strictly fixes historical replay chronology (pre-decision memory from T-1, post-decision below)
// and fixes exposure vs browsed denominators (recommended exposures vs system notices separated).
import {e,btn,icon,avatar,dot} from './ui.mjs'
import {ALL_PLATFORM_ACTIONS,defaultPlatformEnv} from './projects.mjs'
import {renderFeedCard,rankFeedPosts,ACTION_META} from './platform-lab.mjs'
import {at} from './frames.mjs'

export const TECH_MODES=[
 ['structured_json','结构化模型输入 (JSON)'],
 ['plain_text','纯文本线性表征'],
 ['multimodal_spec','图文协议草案（未接入视觉模型）']
]

export function getCandidateAgentsForProject(s,proj){
 if(Array.isArray(proj.people)&&proj.people.length)return proj.people.slice(0,50)
 const poolId=proj.cohortSource==='pool_jiangxi'?'jiangxi_anon':'cfps_youth'
 const pool=(s.samplePools||[]).find(p=>p.id===poolId)||(s.samplePools||[])[0]
 if(pool?.people?.length)return pool.people.slice(0,50)
 return [{
  user_id:'preview_u01',name:'默认预览成员 01',role:'普通用户',
  demographic:{'性别':'女','年龄':24,'受教育程度':'本科','城乡属性':'城镇'},
  profile:'关注本地民生与职场资讯，习惯在转发前先查看评论区反应。',
  short_term_memory:''
 }]
}

// Local deterministic preview fallback (explicitly badged as client preview until backend responds)
export function buildLocalPreviewFallback(proj,agent,step){
 const env=proj.platformEnv||defaultPlatformEnv()
 const cues=env.cues||{}
 const showLikes=cues.show_likes!==false
 const ranked=rankFeedPosts(proj,step,(agent.profile||'')+' '+(agent.short_term_memory||''))
 const exposed=[...ranked.interventions,...ranked.regular.filter(x=>x.exposed)]
 const allowed=env.allowed_actions||ALL_PLATFORM_ACTIONS
 const postAllowed=['like','comment','repost','follow','dm'].filter(a=>allowed.includes(a))
 const queue=[
  {message_id:`system_${step}_${agent.user_id}`,type:'system',sender_id:'system',text:`模拟第${step}步，请按自身情况浏览并自主决定是否互动。`,allowed_actions:[]},
  ...exposed.map((it,idx)=>{
   const postObj={post_id:it.post.post_id,author_id:it.post.author_id,text:it.post.text,topic:it.post.topic,reposts:it.post.reposts,comment_count:it.post.comment_count,created_step:it.post.created_step}
   if(showLikes)postObj.likes=it.post.likes
   return {
    message_id:`${it.post.is_intervention?'ann':'rec'}_${step}_${agent.user_id}_${it.post.post_id}`,
    type:'recommended_content',
    source:it.post.is_intervention?'announcement':'content_pool',
    sender_id:it.post.author_id||'author',
    post_id:it.post.post_id,
    text:it.post.text,
    post:postObj,
    comments:it.post.comments||[],
    rank:it.post.is_intervention?0:(idx+1),
    strategy:it.post.is_intervention?'broadcast':(env.ranking_mode||'baseline'),
    allowed_actions:postAllowed
   }
  })
 ]
 const plain=[
  `[轮次与个体] 第 ${step} 轮 · ${agent.name||agent.user_id}（${agent.role||'普通用户'}）`,
  `[人口特征] ${JSON.stringify(agent.demographic||{})}`,
  `[背景画像] ${agent.profile||'（无长段文字画像）'}`,
  `[允许行为] ${allowed.length?allowed.map(a=>ACTION_META[a]?.[0]||a).join('、'):'仅浏览'}`,
  '',
  '[本轮可接触信息]',
  ...queue.map(m=>m.type==='system'?`- 系统通知：${m.text}`:`- ${m.post.text}（${showLikes?'点赞:'+m.post.likes+' ':'点赞已隐藏 '}转发:${m.post.reposts} 评论:${m.post.comment_count}）`)
 ].join('\n')

 const hasMedia=exposed.some(x=>x.post.modality==='image_text')
 const hasVerified=exposed.some(x=>x.post.verified_badge)
 const hasFact=exposed.some(x=>Boolean(x.post.fact_check_label))
 const element_comparison=[
  {element:'帖子正文与评论',platform_view:`展示 ${exposed.length} 条帖子正文`,agent_input:'完整进入本轮待浏览队列',diff_status:cues.show_comment_thread===false?'gap':'aligned',diff_note:cues.show_comment_thread===false?'界面已折叠评论，但当前引擎仍会传入评论文本。':'内容一致，未浏览的正文不会写入后续记忆。'},
  {element:'点赞数量可见性',platform_view:showLikes?'显示点赞数量':'隐藏点赞数量',agent_input:showLikes?'传入点赞计数':'已从智能体输入中移除点赞计数',diff_status:'aligned',diff_note:showLikes?'平台展示与智能体输入一致。':'已接入后端：智能体看不到点赞数，但推荐排序仍可使用内部真实点赞数。'},
  {element:'转发数与评论数',platform_view:`转发${cues.show_reposts!==false?'显示':'隐藏'} · 评论数${cues.show_comments!==false?'显示':'隐藏'}`,agent_input:'传入转发与评论计数',diff_status:(cues.show_reposts!==false&&cues.show_comments!==false)?'aligned':'gap',diff_note:(cues.show_reposts!==false&&cues.show_comments!==false)?'与平台展示一致。':'目前仅点赞可见性接入后端过滤，隐藏转发/评论数仅影响界面预览。'},
  {element:'作者身份与认证标',platform_view:hasVerified?'显示作者与认证徽章':'显示作者名称与身份',agent_input:'传入发帖人编号与关注关系（不含认证徽章）',diff_status:hasVerified?'gap':'aligned',diff_note:hasVerified?'认证徽章目前仅在参与者界面中展示。':'基本一致。'},
  {element:'核查提示与配图',platform_view:(hasFact||hasMedia)?'含核查标签或图文卡片':'纯文本帖子',agent_input:'仅传入纯文本内容',diff_status:(hasFact||hasMedia)?'gap':'aligned',diff_note:(hasFact||hasMedia)?'标签样式与图片尚未进入模型输入，重要提示建议写入正文。':'无信息损失。'}
 ]

 return {
  mode:'preview',
  source_label:'实验设计前端示意预览（尚未运行，正在同步后端规则编译…）',
  compiled_by:'client_fallback',
  backend_multimodal_enabled:false,
  step,
  agent,
  allowed_actions:allowed,
  exposed_count:exposed.length,
  element_comparison,
  representations:{
   plain_text:plain,
   structured_json:[{role:'user',content:{user:{user_id:agent.user_id,name:agent.name,role:agent.role,demographic:agent.demographic||{},profile:agent.profile||''},queue}}],
   multimodal_spec:{preview_only:true,backend_multimodal_enabled:false,blocks:exposed.map(it=>({type:'text',text:it.post.text}))}
  }
 }
}

// Build REAL historical inspection data with STRICT chronological ordering and apples-to-apples denominators:
// 1. Pre-decision memory comes strictly from T{step-1} snapshot or `memories[kind=='short'].input` (NEVER post-decision T{step} state!).
// 2. Exposure vs Browsed counts ONLY `exposures` (recommended/broadcast posts); system & interaction notices are counted separately!
// 3. Post-decision executed actions & memory updates are rendered strictly AFTER decision inputs.
export function buildHistoricalVisionData(run,frame,uid){
 const uAfter=frame?.state?.users?.[uid]
 if(!uAfter)return null
 const prevFrame=frame.step>0?at(run,frame.step-1):null
 const uPrev=prevFrame?.state?.users?.[uid]||null
 const memRows=(frame.memories||[]).filter(m=>m.user_id===uid)
 const shortMemRow=memRows.find(m=>m.kind==='short')
 const longMemRow=memRows.find(m=>m.kind==='long')

 // Strict pre-decision memory (BEFORE step T's decision!)
 const preShortMem=shortMemRow?.input?.short_term_memory ?? uPrev?.short_term_memory ?? (frame.step===0?uAfter.short_term_memory:'')
 const preLongMem=shortMemRow?.input?.long_term_memory ?? uPrev?.long_term_memory ?? (frame.step===0?uAfter.long_term_memory:'')
 const postShortMem=shortMemRow?.memory ?? (frame.step>0?uAfter.short_term_memory:'')
 const postLongMem=longMemRow?.memory ?? ''

 // Apples-to-apples denominators: separate content exposures from system/interaction notices
 const allInputs=(frame.inputs||[]).filter(x=>x.user_id===uid)
 const contentExposures=(frame.exposures||[]).filter(x=>x.user_id===uid)
 const contentExposedN=contentExposures.length
 const contentBrowsedN=contentExposures.filter(x=>x.browsed).length
 const systemNotices=allInputs.filter(x=>x.message?.type==='system')
 const interactionNotices=allInputs.filter(x=>x.message?.type&&!['system','recommended_content'].includes(x.message.type))
 const executedActions=(frame.actions||[]).filter(x=>x.user_id===uid&&x.status==='executed')

 const postsMap=frame.state?.posts||{}
 const allowed=[...new Set(allInputs.flatMap(x=>x.message?.allowed_actions||[]))]
 const queue=allInputs.map(x=>x.message).filter(Boolean)

 const visualCards=allInputs.filter(x=>x.message?.type!=='system').map(x=>{
  const m=x.message||{}
  const p=m.post||postsMap[m.post_id]||{}
  const isRec=m.type==='recommended_content'
  return {
   post_id:m.post_id||m.message_id,
   author_id:m.sender_id||p.author_id||'unknown',
   author_name:frame.state?.users?.[m.sender_id]?.name||(m.source==='announcement'?'官方通报发布方':'社区成员'),
   author_role:m.source==='announcement'?'官方机构':(frame.state?.users?.[m.sender_id]?.role||'普通用户'),
   verified_badge:m.source==='announcement',
   text:m.text||p.text||'',
   topic:p.topic||'社区讨论',
   likes:p.likes??0,reposts:p.reposts??0,comment_count:p.comment_count??0,
   created_step:p.created_step??frame.step,
   modality:'text',
   fact_check_label:m.source==='announcement'?(m.require_read?'官方通报 · 要求阅读':'官方通报'):'',
   is_intervention:m.source==='announcement',
   inject_step:frame.step,
   comments:(m.comments||[]).slice(0,3),
   _browsed:Boolean(x.browsed),
   _kind:isRec?(m.source==='announcement'?'官方通报':'推荐帖子'):'互动通知',
   _rank:m.rank
  }
 })

 const hasLikesInQueue=queue.some(m=>(m.post&&Object.hasOwn(m.post,'likes'))||(m.post_id&&postsMap[m.post_id]&&Object.hasOwn(postsMap[m.post_id],'likes')))
 const element_comparison=[
  {element:'决策前记忆状态',platform_view:`承接 T${Math.max(0,frame.step-1)} 结束时的个体状态`,agent_input:preShortMem?'已传入决策前短期记忆':'无前期短期记忆（初始基线）',diff_status:'aligned',diff_note:'严格隔离本轮决策后产生的新记忆，防止事后信息混入决策前输入。'},
  {element:'本轮曝光内容',platform_view:`推荐与通报共 ${contentExposedN} 条，另含 ${interactionNotices.length} 条互动通知`,agent_input:`全部进入本轮待浏览队列，智能体声明浏览了其中 ${contentBrowsedN} 条曝光帖`,diff_status:'aligned',diff_note:'未声明浏览的内容正文不会被写入本轮决策后的记忆。'},
  {element:'点赞与互动计数',platform_view:'历史实验采用默认完整计数呈现',agent_input:hasLikesInQueue?'模型接收完整点赞、转发与评论数':'该轮次未包含帖子点赞计数',diff_status:'aligned',diff_note:'该历史实验在默认显示全部计数条件下运行（归档中通过帖子编号关联当步计数）。'},
  {element:'界面视觉与多模态',platform_view:'无视觉配图或网页排版渲染',agent_input:'纯文本结构化消息队列',diff_status:'aligned',diff_note:'历史归档由纯文本语言模型执行，不涉及图像输入，也不展示虚构的内部思维链。'}
 ]

 return {
  mode:'historical',
  source_label:`历史运行快照记录 · T${frame.step}（模型：${run.model||run.config?.simulation_model||'历史归档'}）`,
  compiled_by:'historical_snapshot_inputs',
  backend_multimodal_enabled:false,
  step:frame.step,
  agent:{
   user_id:uid,name:uAfter.name||uid,role:uAfter.role||'普通用户',
   demographic:uAfter.demographic||{},profile:uAfter.profile||'',
   pre_short_memory:preShortMem,
   pre_long_memory:preLongMem,
   post_short_memory:postShortMem,
   post_long_memory:postLongMem
  },
  counts:{
   contentExposed:contentExposedN,
   contentBrowsed:contentBrowsedN,
   systemNotices:systemNotices.length,
   interactionNotices:interactionNotices.length,
   executedActions:executedActions.length
  },
  executedActions,
  allowed_actions:allowed.length?allowed:ALL_PLATFORM_ACTIONS,
  visualCards,
  element_comparison,
  representations:{
   plain_text:[
    `[历史运行快照 · T${frame.step} 决策前输入] 个体：${uAfter.name||uid}（${uAfter.role||'普通用户'}）`,
    `[决策前短期记忆 (来自 T${Math.max(0,frame.step-1)})] ${preShortMem||'（空）'}`,
    `[本轮待浏览队列 · 推荐/通报 ${contentExposedN} 条，通知 ${systemNotices.length+interactionNotices.length} 条]`,
    ...allInputs.map(x=>`- [${x.browsed?'已浏览':'跳过'}] ${x.message?.text||x.message?.post?.text||''}`)
   ].join('\n'),
   structured_json:{
    note:'还原自已提交快照的决策前状态与输入队列（不含模型内部思维过程）',
    pre_decision_user:{user_id:uid,name:uAfter.name,role:uAfter.role,demographic:uAfter.demographic||{},profile:uAfter.profile||'',short_term_memory:preShortMem,long_term_memory:preLongMem},
    queue
   },
   multimodal_spec:{preview_only:true,backend_multimodal_enabled:false,note:'该历史实验为纯文本运行，原始记录不含图像输入。'}
  }
 }
}

function renderDemographicPills(demo){
 const entries=Object.entries(demo||{}).slice(0,8)
 if(!entries.length)return '<small class="muted">无结构化人口字段</small>'
 return entries.map(([k,v])=>`<span class="avDemoChip"><b>${e(k)}</b><span>${v==null||v===''?'缺失':e(String(v))}</span></span>`).join('')
}

export function renderAgentVisionInspector(s,proj,opts={}){
 const isHistorical=opts.mode==='historical'
 const techMode=s.visionRepMode||'structured_json'
 let data=null
 let agents=[]
 let selectedUid=''
 let step=0
 const env=proj?.platformEnv||defaultPlatformEnv()

 if(isHistorical){
  data=opts.historicalData
  if(!data)return '<div class="empty">当前轮次暂无可核对的智能体输入记录。</div>'
  step=data.step
  selectedUid=data.agent.user_id
 }else{
  agents=getCandidateAgentsForProject(s,proj)
  selectedUid=agents.some(a=>a.user_id===s.visionAgentId)?s.visionAgentId:(agents[0]?.user_id||'')
  const agent=agents.find(a=>a.user_id===selectedUid)||agents[0]
  const defaultStep=(proj.paradigm==='timing_3arm'?proj.early_step:proj.intervention_step)||4
  step=Math.max(1,Math.min(proj.n_steps||12,Number(s.platformPreviewStep??defaultStep)))
  const cacheKey=`${proj.id}:${selectedUid}:${step}:${JSON.stringify(env)}:${proj.recommendation_count}:${proj.popularity_weight}:${proj.recency_weight}:${proj.interest_weight}`
  if(s.visionBackendCache?.key===cacheKey&&s.visionBackendCache.data){
   data=s.visionBackendCache.data
  }else{
   data=buildLocalPreviewFallback(proj,agent,step)
  }
 }

 const isBackendCompiled=data.compiled_by==='socialsim.contracts.compile_agent_input_preview'
 const isHistSource=data.mode==='historical'
 const badgeCls=isHistSource?'hist':isBackendCompiled?'ok':'warn'
 const visualPosts=isHistSource
  ? (data.visualCards||[])
  : [...rankFeedPosts(proj,step,data.agent.profile||'').interventions,...rankFeedPosts(proj,step,data.agent.profile||'').regular.filter(x=>x.exposed)].map(x=>x.post)

 const allowedSet=new Set(data.allowed_actions||[])
 const rows=data.element_comparison||[]
 const preMem=isHistSource?data.agent.pre_short_memory:data.agent.short_term_memory

 return `<div class="avRoot" data-vision-mode="${isHistSource?'historical':'preview'}">
  <!-- Source & Agent Selector Bar -->
  <div class="avHeader spread wrap">
   <div class="row wrap" style="gap:10px">
    <span class="avSourceBadge ${badgeCls}">${dot('inherit')}${e(data.source_label)}</span>
    ${!isHistSource?`
     <label class="avInlineSelect"><span>查看成员</span>
      <select id="visionAgentSelect">
       ${agents.map(a=>`<option value="${e(a.user_id)}" ${a.user_id===selectedUid?'selected':''}>${e(a.name||a.user_id)}（${e(a.role||'普通成员')}）</option>`).join('')}
      </select>
     </label>
     <label class="avInlineSelect"><span>互动轮次</span>
      <select id="plPreviewStep">
       ${Array.from({length:(proj.n_steps||12)},(_,i)=>i+1).map(t=>`<option value="${t}" ${t===step?'selected':''}>第 ${t} 轮</option>`).join('')}
      </select>
     </label>
     ${btn('plRefreshVision','重新编译预览','reset','quiet')}
    `:`
     <div class="avStatStrip">
      <span>推荐/通报曝光 <b>${data.counts.contentExposed}</b> 条（其中已浏览 <b>${data.counts.contentBrowsed}</b> 条）</span>
      <span>·</span>
      <span>系统与互动通知 <b>${data.counts.systemNotices+data.counts.interactionNotices}</b> 条</span>
      <span>·</span>
      <span>当轮执行 <b>${data.counts.executedActions}</b> 次动作</span>
     </div>
    `}
   </div>
  </div>

  <!-- 1. Human-Readable 4-Column Contrast Table (DEFAULT VIEW) -->
  <section class="avPanel">
   <div class="spread" style="margin-bottom:10px">
    <div>
     <h3>平台环境与智能体实际输入对照</h3>
     <small class="muted">核对您设计的平台界面元素是否真实进入了智能体的决策条件</small>
    </div>
   </div>
   <div class="tableScroll">
    <table class="avContrastTable">
     <thead><tr><th style="width:18%">环境要素</th><th style="width:24%">平台呈现</th><th style="width:24%">智能体实际接收</th><th>差异与影响说明</th></tr></thead>
     <tbody>
      ${rows.map(r=>`<tr class="avRow-${r.diff_status||'aligned'}">
       <td><b>${e(r.element)}</b></td>
       <td>${e(r.platform_view)}</td>
       <td>${e(r.agent_input)}</td>
       <td><span class="avDiffDot ${r.diff_status||'aligned'}"></span>${e(r.diff_note)}</td>
      </tr>`).join('')}
     </tbody>
    </table>
   </div>
  </section>

  <!-- 2. Agent Persona + Pre-Decision Memory + Exposed Content -->
  <div class="avSplit">
   <section class="avPanel">
    <div class="spread" style="margin-bottom:8px">
     <div class="row" style="gap:10px">
      ${avatar((selectedUid||'a').charCodeAt((selectedUid||'a').length-1)%6,38)}
      <div>
       <b>${e(data.agent.name||data.agent.user_id)}</b>
       <small style="display:block;color:var(--muted)">${e(data.agent.role||'普通用户')} · 决策前背景状态</small>
      </div>
     </div>
    </div>
    <div class="avDemoRow">${renderDemographicPills(data.agent.demographic)}</div>
    <p class="avProfileText">${e(data.agent.profile||'该样本仅提供上述人口统计特征，未附带长段文字背景。')}</p>

    <div class="avMemSnippet">
     <small><b>${isHistSource?`决策前记忆（承接 T${Math.max(0,step-1)} 结束状态，不含本轮行为）`:'决策前记忆'}</b></small>
     <p>${e(preMem||'尚无前期记忆记录（处于初始状态）。')}</p>
    </div>

    <div class="avActionsBar">
     <div class="spread" style="margin-bottom:6px"><small><b>本轮允许采取的行为</b></small><small class="muted">${data.allowed_actions.length} / ${ALL_PLATFORM_ACTIONS.length} 项</small></div>
     <div class="row wrap" style="gap:6px">
      ${ALL_PLATFORM_ACTIONS.map(a=>`<span class="avActTag ${allowedSet.has(a)?'on':'off'}">${ACTION_META[a][0]}</span>`).join('')}
     </div>
    </div>
   </section>

   <section class="avPanel">
    <div class="spread" style="margin-bottom:10px">
     <b>本轮可接触的内容（${visualPosts.length} 条）</b>
     <small class="muted">${isHistSource?'按快照输入队列还原':'参与者视角'}</small>
    </div>
    <div class="avMiniFeed">
     ${visualPosts.map(p=>`<div class="avFeedItemWrap">
      ${isHistSource?`<div class="avBrowsePill ${p._browsed?'read':'skip'}">${e(p._kind||'信息')} · ${p._browsed?'已声明浏览（可互动并进入记忆）':'已曝光但跳过（不进入记忆）'}</div>`:''}
      ${renderFeedCard(p,isHistSource?{show_likes:true,show_reposts:true,show_comments:true,show_comment_thread:true,show_author_badge:true,show_fact_check_label:true,show_media:false}:env.cues,data.allowed_actions,{perspective:'participant',exposed:true,step})}
     </div>`).join('')||'<div class="empty">本轮没有待浏览帖子。</div>'}
    </div>
   </section>
  </div>

  <!-- 3. Historical Post-Decision Outcome (Strictly separated AFTER decision inputs!) -->
  ${isHistSource?`<section class="avPanel avPostDecision">
   <div class="spread" style="margin-bottom:10px">
    <div>
     <h3>决策后记录（T${step} 决策完成后产生，不属于决策前输入）</h3>
     <small class="muted">按严格时间顺序区分「决策前看到的材料」与「决策后采取的行动及记忆更新」</small>
    </div>
   </div>
   <div class="avSplit">
    <div>
     <small><b>本轮已执行行为（${data.executedActions.length} 次）</b></small>
     ${data.executedActions.length?`<ul class="avActList">${data.executedActions.map(a=>`<li><b>${e(ACTION_META[a.action]?.[0]||a.action)}</b>${a.text?`：「${e(a.text)}」`:''}</li>`).join('')}</ul>`:`<p class="muted" style="font-size:13px;margin-top:6px">本轮保持静默，未执行公开互动。</p>`}
    </div>
    <div>
     <small><b>决策后记忆更新（T${step} 结束后写入，供 T${step+1} 使用）</b></small>
     <p class="avProfileText">${e(data.agent.post_short_memory||'本轮无新增短期记忆更新。')}</p>
    </div>
   </div>
  </section>`:''}

  <!-- 4. Collapsible Technical Details (JSON / Plain Text / Multimodal Draft) -->
  <details class="advSettings avTechDetails">
   <summary>高级技术详情：查看原始模型消息结构、纯文本表征与协议草案</summary>
   <div style="margin-top:12px">
    <div class="spread wrap" style="margin-bottom:10px;gap:8px">
     <div class="tabs">
      ${TECH_MODES.map(([id,lbl])=>`<button type="button" class="${techMode===id?'on':''}" data-do="visionMode:${id}">${lbl}</button>`).join('')}
     </div>
     <small class="muted">仅呈现可核查的输入结构，不虚构模型内部思考过程</small>
    </div>
    ${techMode==='plain_text'?`<pre class="avCodePre">${e(data.representations.plain_text)}</pre>`:
      techMode==='multimodal_spec'?`<div class="avNoticeBox warn"><b>能力说明：</b>当前引擎仅执行纯文本模型调用，图像内容不会发送给大模型；下方仅为多模态扩展协议草案。</div><pre class="avCodePre">${e(JSON.stringify(data.representations.multimodal_spec,null,2))}</pre>`:
      `<pre class="avCodePre">${e(JSON.stringify(data.representations.structured_json,null,2))}</pre>`}
   </div>
  </details>
 </div>`
}
