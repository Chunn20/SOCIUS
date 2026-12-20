// Digital Platform Environment Editor, Dual-Perspective Live Feed (Participant vs Researcher),
// Experimental Condition Comparison Matrix, and 3-Tier Progressive Disclosure.
import {e,btn,icon,avatar,dot} from './ui.mjs'
import {ALL_PLATFORM_ACTIONS,defaultPlatformEnv} from './projects.mjs'
import {helpButton,helpNote} from './field-help.mjs'

export const ACTION_META={
 like:['点赞','like'],
 comment:['评论','comment'],
 repost:['转发','repost'],
 post:['发帖','edit'],
 reply:['回复','comment'],
 dm:['私信','sound'],
 follow:['关注','person'],
 unfollow:['取关','x']
}

export const RANKING_MODES=[
 ['baseline','多因素加权推荐','综合热度、时效、内容匹配与关注关系排序','active'],
 ['llm','大模型语义重排','结合个体画像与记忆在候选内容中排序','active'],
 ['popularity','热度优先排序','优先展示高互动帖子（仅预览，正式运行可用热度权重近似）','preview'],
 ['chronological','时间倒序流','按发布时间先后呈现（仅预览，正式运行可用时效权重近似）','preview']
]

export const AUTHOR_ROLES=['普通用户','意见领袖','媒体账号','官方机构']

const ROLE_COLORS={
 '普通用户':{bg:'#EEF0F6',fg:'#475569'},
 '意见领袖':{bg:'#EEF2FF',fg:'#3254D1'},
 '媒体账号':{bg:'#F4F0FF',fg:'#6D52BA'},
 '官方机构':{bg:'#FEF3C7',fg:'#9A6015'}
}

export function scoreStimulusForPreview(post,proj,step=4,agentText=''){
 const env=proj.platformEnv||defaultPlatformEnv()
 const mode=env.ranking_mode||'baseline'
 const popRaw=Math.log1p(Math.max(0,+post.likes||0)+Math.max(0,+post.reposts||0)+Math.max(0,+post.comment_count||0))
 const recRaw=1/(1+Math.max(0,step-(+post.created_step||0)))
 const tokens=new Set((agentText.match(/[\u4e00-\u9fff]{2}|[a-zA-Z]+/g)||[]))
 const hay=(post.text||'')+(post.topic||'')
 let hits=0;for(const tok of tokens)if(hay.includes(tok))hits++
 const intRaw=tokens.size?hits/tokens.size:0.25
 let pw=+proj.popularity_weight||1,rw=+proj.recency_weight||1,iw=+proj.interest_weight||1
 if(mode==='popularity'){pw=3.0;rw=0.2;iw=0}
 else if(mode==='chronological'){pw=0;rw=3.0;iw=0}
 const total=pw*popRaw+rw*recRaw+iw*intRaw
 return {total:+total.toFixed(2),pop:+(pw*popRaw).toFixed(2),rec:+(rw*recRaw).toFixed(2),interest:+(iw*intRaw).toFixed(2)}
}

export function rankFeedPosts(proj,step=4,agentText=''){
 const env=proj.platformEnv||defaultPlatformEnv()
 const all=(env.stimuli||[]).filter(p=>String(p.text||'').trim())
 const interventions=all.filter(p=>p.is_intervention&&(+(p.inject_step||0)<=step))
 const regular=all.filter(p=>!p.is_intervention).map(p=>({post:p,score:scoreStimulusForPreview(p,proj,step,agentText)}))
 regular.sort((a,b)=>b.score.total-a.score.total||String(a.post.post_id).localeCompare(String(b.post.post_id)))
 const limit=Math.max(1,Number(proj.recommendation_count)||4)
 return {
  interventions:interventions.map(p=>({post:p,score:null,isPinnedIntervention:true,exposed:true})),
  regular:regular.map((item,idx)=>({...item,rank:idx+1,exposed:idx<limit})),
  limit
 }
}

export function computeCapabilityAlignment(proj){
 const env=proj.platformEnv||defaultPlatformEnv()
 const cues=env.cues||{}
 const allowed=env.allowed_actions||ALL_PLATFORM_ACTIONS
 const stimuli=env.stimuli||[]
 const showLikes=cues.show_likes!==false
 const otherHidden=cues.show_reposts===false||cues.show_comments===false||cues.show_comment_thread===false
 const hasMedia=stimuli.some(p=>p.modality==='image_text'||Boolean(p.image_caption))
 const hasFact=stimuli.some(p=>Boolean(p.fact_check_label))
 const customActionSubset=allowed.length>0&&allowed.length<ALL_PLATFORM_ACTIONS.length
 const mode=env.ranking_mode||'baseline'
 return [
  {
   id:'show_likes',
   label:`点赞数量可见性（${showLikes?'显示':'隐藏'}）`,
   status:'active',
   badge:'已接入后端',
   note:showLikes?'模型决策输入与推荐排序均可读取点赞数。':'隐藏后，智能体决策输入中不再包含点赞计数，但平台内部保留真实点赞数，推荐算法仍可正常使用。'
  },
  {
   id:'stimuli',
   label:'帖子正文、初始计数与定时干预',
   status:'active',
   badge:'已接入后端',
   note:'正文、初始互动基数及干预投放轮次可直接进入模拟状态与导出配置。'
  },
  {
   id:'ranking',
   label:`推荐排序方式（${(RANKING_MODES.find(x=>x[0]===mode)||RANKING_MODES[0])[1]}）`,
   status:(mode==='baseline'||mode==='llm')?'active':'preview',
   badge:(mode==='baseline'||mode==='llm')?'已接入后端':'仅预览生效',
   note:(mode==='baseline'||mode==='llm')?'后端原生支持多因素加权与大模型语义重排。':'此排序预设用于预览和方案记录，正式运行可用权重近似。'
  },
  {
   id:'other_cues',
   label:'转发/评论显隐、认证标与核查提示',
   status:'preview',
   badge:otherHidden||hasFact?'仅预览生效':'仅界面呈现',
   note:'除点赞可见性外，其余界面线索开关与提示横幅目前仅影响预览，尚未进入模型输入过滤。'
  },
  {
   id:'actions',
   label:`允许互动行为（${allowed.length}/${ALL_PLATFORM_ACTIONS.length} 项）`,
   status:customActionSubset?'preview':'active',
   badge:customActionSubset?'仅预览生效':'已接入后端',
   note:customActionSubset?'后端目前支持整体开关社区互动，单项动作禁用暂仅作方案留存。':'与后端互动开关设置一致。'
  },
  {
   id:'modality',
   label:'内容形态（纯文本 / 图文卡片）',
   status:hasMedia?'preview':'active',
   badge:hasMedia?'未接入视觉模型':'纯文本已接入',
   note:hasMedia?'图文配图当前仅用于界面预览与方案记录，后端不会发送图像给模型。':'所有刺激材料均为纯文本。'
  }
 ]
}

// Renders one social media card.
// perspective === 'participant': realistic social media feed (no IDs, scores, or admin tags).
// perspective === 'researcher' : overlays stimulus ID, rank score, intervention timing, hidden-cue annotations.
export function renderFeedCard(post,cues,allowedActions,opts={}){
 const perspective=opts.perspective||'participant'
 const isResearcher=perspective==='researcher'
 const roleStyle=ROLE_COLORS[post.author_role]||ROLE_COLORS['普通用户']
 const isInt=Boolean(post.is_intervention)
 const actionsSet=new Set(allowedActions||[])
 const shownActions=[
  ['like','点赞',cues.show_likes?post.likes:null],
  ['comment','评论',cues.show_comments?(post.comment_count??post.comments?.length??0):null],
  ['repost','转发',cues.show_reposts?post.reposts:null],
  ['follow','关注',null]
 ].filter(([k])=>actionsSet.has(k))

 const hiddenCues=[]
 if(!cues.show_likes)hiddenCues.push('点赞数')
 if(!cues.show_reposts)hiddenCues.push('转发数')
 if(!cues.show_comments)hiddenCues.push('评论数')

 const timeText=isResearcher
  ? `${e(post.post_id)} · ${e(post.topic||'社区')} · T${e(post.created_step??0)}`
  : (isInt?'刚刚发布':post.created_step?`${post.created_step*10} 分钟前`:'今天')

 const researcherBadge=isResearcher
  ? (isInt
     ? `<span class="sfTag official">干预 · T${e(post.inject_step||opts.step||4)}</span>`
     : opts.rank?`<span class="sfTag rank">推荐 #${opts.rank}${opts.score?` · 分值 ${opts.score.total}`:''}</span>`:'')
  : ''

 const cutoffNote=isResearcher&&opts.exposed===false&&opts.showCutoff
  ? `<div class="sfCutoffBanner">超出每轮推送上限（${opts.limit} 条），本轮不进入智能体视野</div>`
  : ''

 return `<article class="sfCard ${isInt?'isIntervention':''} ${isResearcher&&opts.selected?'isSelected':''} ${isResearcher&&opts.exposed===false?'isDimmed':''}">
  ${cutoffNote}
  <header class="sfCardHead spread">
   <div class="row" style="gap:10px">
    ${avatar((post.post_id||'').charCodeAt((post.post_id||'a').length-1)%6,32)}
    <div>
     <div class="row" style="gap:6px;flex-wrap:wrap">
      <b class="sfAuthor">${e(post.author_name||'社区用户')}</b>
      ${cues.show_author_badge&&post.author_role&&post.author_role!=='普通用户'?`<span class="sfRoleChip" style="background:${roleStyle.bg};color:${roleStyle.fg}">${e(post.author_role)}</span>`:''}
      ${cues.show_author_badge&&post.verified_badge?`<span class="sfVerified" title="认证账号">${icon('check')}认证</span>`:''}
     </div>
     <small class="sfSubMeta">${timeText}</small>
    </div>
   </div>
   ${researcherBadge?`<div class="row" style="gap:6px">${researcherBadge}</div>`:''}
  </header>

  ${cues.show_fact_check_label&&post.fact_check_label?`<div class="sfFactBar ${isInt?'official':'warn'}">${icon('flag')}<span>${e(post.fact_check_label)}</span></div>`:''}

  <div class="sfText">${e(post.text)}</div>

  ${post.modality==='image_text'&&cues.show_media?`<figure class="sfMediaMock">
   <div class="sfMediaArt" aria-hidden="true">
    <svg viewBox="0 0 360 104" width="100%" height="88">
     <rect width="360" height="104" rx="5" fill="#F1F4FA"/>
     <rect x="16" y="14" width="94" height="76" rx="4" fill="#DCE5FB"/>
     <circle cx="44" cy="38" r="9" fill="#8DABFF"/>
     <path d="M24 80 L52 54 L74 70 L90 58 L102 80 Z" fill="#3254D1" opacity=".52"/>
     <rect x="126" y="24" width="164" height="9" rx="3" fill="#CBD5E1"/>
     <rect x="126" y="42" width="204" height="8" rx="3" fill="#DDE3EE"/>
     <rect x="126" y="58" width="176" height="8" rx="3" fill="#DDE3EE"/>
    </svg>
   </div>
   <figcaption>${e(post.image_caption||'配图文字说明（当前为纯文本模拟，配图仅作界面参考）')}</figcaption>
  </figure>`:''}

  <footer class="sfCardFoot spread">
   <div class="row wrap" style="gap:10px">
    ${shownActions.length?shownActions.map(([k,lbl,num])=>`<span class="sfActBtn">${icon(ACTION_META[k][1])}<span>${lbl}</span>${num!=null?`<b class="mono">${num}</b>`:''}</span>`).join(''):`<span class="sfMutedNote">仅浏览模式</span>`}
   </div>
   ${isResearcher&&hiddenCues.length?`<span class="sfCueHiddenTag">已隐藏：${hiddenCues.join(' / ')}</span>`:''}
  </footer>

  ${cues.show_comment_thread&&(post.comments||[]).length?`<div class="sfComments">
   ${post.comments.map(c=>`<div class="sfCommentRow"><b>${e(c.author_name||'成员')}</b><span>${e(c.text)}</span></div>`).join('')}
  </div>`:''}
 </article>`
}

function renderConditionCompareTab(s,proj){
 const env=proj.platformEnv||defaultPlatformEnv()
 const cues=env.cues||{}
 const stimuli=(env.stimuli||[]).filter(p=>String(p.text||'').trim())
 const targetPost=stimuli.find(p=>p.post_id===s.selectedStimulusId)||stimuli[0]||null
 const isLikesVar=proj.paradigm==='platform_cue'||proj.manipulatedVariable==='show_likes'
 const cohortLabel=proj.cohortMeta?.name||proj.peopleSource||(proj.cohortSource==='pool_jiangxi'?'公共事件脱敏样本':'青年人口样本')
 const modeName=(RANKING_MODES.find(x=>x[0]===(env.ranking_mode||'baseline'))||RANKING_MODES[0])[1]

 return `<div class="ccWrap">
  <section class="plCard">
   <div class="spread wrap" style="gap:12px">
    <div>
     <h3>实验条件对照与变量控制</h3>
     <small>明确区分“本实验改变什么”与“哪些条件在各组之间严格保持一致”</small>
    </div>
    <div class="row wrap" style="gap:8px">
     <button type="button" class="btn ${isLikesVar?'primary':''}" data-do="plSetVar:show_likes">${icon('check')}${isLikesVar?'已设为实验变量：点赞数量可见性':'将「点赞数量可见性」设为实验变量'}</button>
     ${isLikesVar?`<button type="button" class="quiet" data-do="plSetVar:intervention_post">改用信息干预对照</button>`:''}
    </div>
   </div>

   <div class="ccMatrixGrid">
    <div class="ccArmBox control">
     <div class="spread"><b>对照组（基线条件）</b><span class="plMiniBadge ok">已接入后端</span></div>
     <p class="ccArmDesc">${isLikesVar?'参与者界面与智能体模型输入均<strong>显示点赞数量</strong>。':'保持基础社区信息流，不投放额外干预内容。'}</p>
     ${targetPost?`<div class="ccPreviewWrap"><small class="ccCap">参与者视角示意</small>${renderFeedCard(targetPost,{...cues,show_likes:true},env.allowed_actions,{perspective:'participant'})}</div>`:''}
    </div>
    <div class="ccArmBox treatment">
     <div class="spread"><b>实验组（变化条件）</b><span class="plMiniBadge ok">${isLikesVar?'已接入后端':'依干预设置'}</span></div>
     <p class="ccArmDesc">${isLikesVar?'参与者界面与智能体模型输入均<strong>隐藏点赞数量</strong>（平台内部保留真实点赞数，推荐排序保持一致）。':'在指定轮次向实验组投放干预材料，观察讨论与态度变化。'}</p>
     ${targetPost?`<div class="ccPreviewWrap"><small class="ccCap">参与者视角示意</small>${renderFeedCard(targetPost,{...cues,show_likes:isLikesVar?false:cues.show_likes},env.allowed_actions,{perspective:'participant'})}</div>`:''}
    </div>
   </div>
  </section>

  <section class="plCard">
   <h3>实验变量与控制条件一览</h3>
   <div class="tableScroll">
    <table class="ccTable">
     <thead><tr><th>实验要素</th><th>对照组</th><th>实验组</th><th>是否保持一致</th></tr></thead>
     <tbody>
      <tr class="ccDiffRow">
       <td><b>${isLikesVar?'点赞数量可见性（自变量）':'干预材料投放（自变量）'}</b></td>
       <td>${isLikesVar?'显示点赞数量':'无外部干预'}</td>
       <td><b>${isLikesVar?'隐藏点赞数量（模型不可见）':'T'+(proj.intervention_step||proj.early_step||4)+' 投放干预帖'}</b></td>
       <td><span class="plMiniBadge warn">操纵变量</span></td>
      </tr>
      <tr><td>参与数字人口</td><td>${e(cohortLabel)}（${proj.n_users} 人）</td><td>同一批 ${proj.n_users} 人（共享初始状态）</td><td><span class="plMiniBadge ok">保持一致</span></td></tr>
      <tr><td>初始帖子与评论</td><td>${stimuli.filter(x=>!x.is_intervention).length} 条初始帖子</td><td>完全相同正文与评论</td><td><span class="plMiniBadge ok">保持一致</span></td></tr>
      <tr><td>推荐排序机制</td><td>${e(modeName)}（每轮 ${proj.recommendation_count} 条）</td><td>相同推荐算法${isLikesVar?'与真实内部点赞数':''}</td><td><span class="plMiniBadge ok">保持一致</span></td></tr>
      <tr><td>初始社交关系</td><td>关注密度 ${proj.follow_probability} · ${proj.n_friend_pairs} 对互关</td><td>相同初始关注网络</td><td><span class="plMiniBadge ok">保持一致</span></td></tr>
      <tr><td>测量指标与时间</td><td>共 ${Math.max(2,Math.ceil((proj.n_steps||12)/Math.max(1,proj.eval_interval||3))+1)} 个测量节点</td><td>相同量表与测量时间点</td><td><span class="plMiniBadge ok">保持一致</span></td></tr>
     </tbody>
    </table>
   </div>
   ${isLikesVar?`<p class="ccNote">机制说明：当仅操控“点赞数量可见性”时，引擎会在构造智能体输入时移除点赞数，而帖子池内部仍保留真实点赞计数，因此推荐算法不受可见性开关的连带干扰，确保组间差异可归因于点赞可见性本身。</p>`:''}
  </section>
 </div>`
}

export function renderPlatformLab(s,proj){
 const env=proj.platformEnv||defaultPlatformEnv()
 const cues=env.cues||{}
 const stimuli=env.stimuli||[]
 const selectedId=stimuli.some(x=>x.post_id===s.selectedStimulusId)?s.selectedStimulusId:(stimuli[0]?.post_id||'')
 const activePost=stimuli.find(x=>x.post_id===selectedId)||stimuli[0]||null
 const defaultStep=(proj.paradigm==='timing_3arm'?proj.early_step:proj.intervention_step)||4
 const previewStep=Math.max(0,Math.min(proj.n_steps||12,Number(s.platformPreviewStep??defaultStep)))
 const ranked=rankFeedPosts(proj,previewStep,proj.topic||'')
 const alignment=computeCapabilityAlignment(proj)
 const allowedSet=new Set(env.allowed_actions||[])
 const subTab=s.platformSubTab||'feed'
 const feedView=s.feedPerspective||'participant'
 const isLikesVar=proj.paradigm==='platform_cue'||proj.manipulatedVariable==='show_likes'

 return `<div class="plWrap">
  <div class="plTopBanner spread wrap">
   <div class="tabs">
    <button type="button" class="${subTab==='feed'?'on':''}" data-do="plSubTab:feed">${icon('feed')}平台环境与实时预览</button>
    <button type="button" class="${subTab==='compare'?'on':''}" data-do="plSubTab:compare">${icon('compare')}实验条件对照</button>
    <button type="button" class="${subTab==='vision'?'on':''}" data-do="plSubTab:vision">${icon('eye')}智能体输入检查</button>
   </div>
   <div class="row wrap" style="gap:8px">
    ${isLikesVar?`<span class="plHonestPill ok">${dot('#15803D')}实验变量：点赞数量可见性（后端已打通）</span>`:`<button type="button" class="btn" data-do="plSetVar:show_likes">将点赞可见性设为实验变量</button>`}
   </div>
  </div>

  ${subTab==='vision'?'__AGENT_VISION_SLOT__':subTab==='compare'?renderConditionCompareTab(s,proj):`
  <div class="plGrid">
   <!-- LEFT: 3-Tier Progressive Platform Controls -->
   <div class="plControls">

    <!-- TIER 1: Core Research Design — Stimuli & Visible Platform Cues -->
    <section class="plCard">
     <div class="spread plCardHead">
      <div>
       <h3>一、帖子内容与刺激材料</h3>
       <small>使用贴近真实社区语境的文本，避免将研究问题或假设写入普通帖子</small>
      </div>
      <div class="row" style="gap:6px">
       ${btn('plAddStimulus:regular','新增帖子','plus','btn')}
       ${btn('plAddStimulus:intervention','新增干预帖','flag','btn')}
      </div>
     </div>

     <div class="stimPills">
      ${stimuli.map((p,i)=>`<button type="button" class="stimPill ${p.post_id===selectedId?'on':''} ${p.is_intervention?'isInt':''}" data-do="plSelectStim:${encodeURIComponent(p.post_id)}">
       <span class="mono">${p.is_intervention?'干预':'帖'+(i+1)}</span>
       <span class="cut">${e((p.text||'空帖子').slice(0,18))}</span>
      </button>`).join('')}
     </div>

     ${activePost?`<div class="stimEditor">
      <div class="spread" style="margin-bottom:8px">
       <small>${activePost.is_intervention?'定时干预材料':'社区初始帖子'}（${e(activePost.author_name||'社区用户')}）</small>
       ${stimuli.length>1?btn('plDelStim:'+encodeURIComponent(activePost.post_id),'移除','x','quiet'):''}
      </div>

      <label>帖子正文
       <textarea data-stim="text" data-stim-id="${e(activePost.post_id)}" rows="3" maxlength="800" placeholder="输入自然、具体的社交媒体帖子正文…">${e(activePost.text)}</textarea>
      </label>

      <div class="plFields3">
       <label>发帖人昵称
        <input type="text" data-stim="author_name" data-stim-id="${e(activePost.post_id)}" value="${e(activePost.author_name||'')}">
       </label>
       <label>账号身份
        <select data-stim="author_role" data-stim-id="${e(activePost.post_id)}">
         ${AUTHOR_ROLES.map(r=>`<option value="${e(r)}" ${activePost.author_role===r?'selected':''}>${e(r)}</option>`).join('')}
        </select>
       </label>
       <label class="plCheckLabel"><span>身份认证标识</span>
        <span class="plToggleInline"><input type="checkbox" data-stim-chk="verified_badge" data-stim-id="${e(activePost.post_id)}" ${activePost.verified_badge?'checked':''}> 显示认证徽章</span>
       </label>
      </div>

      <div class="plFields3">
       <label>点赞数量
        <input type="number" min="0" max="999999" data-stim="likes" data-stim-id="${e(activePost.post_id)}" value="${e(activePost.likes??0)}">
       </label>
       <label>转发数量
        <input type="number" min="0" max="999999" data-stim="reposts" data-stim-id="${e(activePost.post_id)}" value="${e(activePost.reposts??0)}">
       </label>
       <label>评论数量
        <input type="number" min="0" max="999999" data-stim="comment_count" data-stim-id="${e(activePost.post_id)}" value="${e(activePost.comment_count??0)}">
       </label>
      </div>

      <div class="plFields3">
       <label>内容形态
        <select data-stim="modality" data-stim-id="${e(activePost.post_id)}">
         <option value="text" ${activePost.modality!=='image_text'?'selected':''}>纯文本</option>
         <option value="image_text" ${activePost.modality==='image_text'?'selected':''}>图文卡片（仅界面预览）</option>
        </select>
       </label>
       <label>投放方式
        <select data-stim="is_intervention" data-stim-id="${e(activePost.post_id)}">
         <option value="false" ${!activePost.is_intervention?'selected':''}>初始社区帖子</option>
         <option value="true" ${activePost.is_intervention?'selected':''}>指定轮次投放干预</option>
        </select>
       </label>
       <label>${activePost.is_intervention?'投放轮次':'话题分类'}
        ${activePost.is_intervention
         ? `<input type="number" min="1" max="${proj.n_steps||12}" data-stim="inject_step" data-stim-id="${e(activePost.post_id)}" value="${e(activePost.inject_step||4)}">`
         : `<input type="text" data-stim="topic" data-stim-id="${e(activePost.post_id)}" value="${e(activePost.topic||'')}">`}
       </label>
      </div>

      ${activePost.modality==='image_text'?`<label>配图说明（注：当前后端不传输图像，仅作界面预览）
       <input type="text" data-stim="image_caption" data-stim-id="${e(activePost.post_id)}" value="${e(activePost.image_caption||'')}">
      </label>`:''}

      <label>平台提示 / 事实核查标签（留空则不显示）
       <input type="text" data-stim="fact_check_label" data-stim-id="${e(activePost.post_id)}" value="${e(activePost.fact_check_label||'')}" placeholder="例如：提示：该信息尚未附带官方出处链接">
      </label>

      <div class="plCommentsBox">
       <div class="spread"><small><b>预置评论区（${(activePost.comments||[]).length} 条）</b></small>${btn('plAddComment:'+encodeURIComponent(activePost.post_id),'添加评论','plus','link')}</div>
       ${(activePost.comments||[]).map((c,ci)=>`<div class="plCommentEdit row">
        <input type="text" class="plCmtAuthor" data-cmt-field="author_name" data-stim-id="${e(activePost.post_id)}" data-cmt-idx="${ci}" value="${e(c.author_name||'')}" placeholder="评论者">
        <input type="text" class="grow" data-cmt-field="text" data-stim-id="${e(activePost.post_id)}" data-cmt-idx="${ci}" value="${e(c.text||'')}" placeholder="评论内容…">
        <button type="button" class="icon" data-do="plDelComment:${encodeURIComponent(activePost.post_id)}:${ci}" title="删除评论">${icon('x')}</button>
       </div>`).join('')}
      </div>
     </div>`:`<div class="empty">暂无帖子，请点击上方按钮添加。</div>`}
    </section>

    <!-- TIER 1B: Platform Cues & Visibility (Highlighting show_likes real backend support!) -->
    <section class="plCard">
     <div class="spread plCardHead">
      <div>
       <h3>二、平台界面线索与互动权限</h3>
       <small>可单独开关各项社会线索，并将「点赞数量可见性」直接设为实验对照变量</small>
      </div>
      ${helpButton('show_likes')}
     </div>
     ${helpNote('show_likes')}

     <div class="cueSwitchGrid">
      <label class="cueSwitch highlightCue ${cues.show_likes?'on':''}">
       <input type="checkbox" data-cue="show_likes" ${cues.show_likes?'checked':''}>
       <span><b>显示点赞数量 <em class="inlineOk">已接入后端</em></b><small>关闭后界面与智能体决策输入均隐藏点赞数</small></span>
      </label>
      ${[
       ['show_reposts','显示转发数量','界面预览生效（后端暂未过滤）'],
       ['show_comments','显示评论数量','界面预览生效（后端暂未过滤）'],
       ['show_author_badge','显示身份与认证徽章','界面预览生效'],
       ['show_fact_check_label','显示核查提示标签','界面预览生效'],
       ['show_comment_thread','展示预设评论区','界面预览生效']
      ].map(([k,lbl,tip])=>`<label class="cueSwitch ${cues[k]?'on':''}">
       <input type="checkbox" data-cue="${k}" ${cues[k]?'checked':''}>
       <span><b>${lbl}</b><small>${tip}</small></span>
      </label>`).join('')}
     </div>

     <div style="margin-top:14px">
      <div class="spread" style="margin-bottom:8px"><small><b>智能体可采取的互动行为</b></small><small class="muted">同步更新右侧界面操作栏</small></div>
      <div class="actionChipGrid">
       ${ALL_PLATFORM_ACTIONS.map(act=>`<button type="button" class="actChip ${allowedSet.has(act)?'on':''}" data-do="plToggleAction:${act}">
        ${icon(ACTION_META[act][1])}<span>${ACTION_META[act][0]}</span>
       </button>`).join('')}
      </div>
     </div>
    </section>

    <!-- SCENARIO-SPECIFIC: Controlled Interaction Rules (when scenario === 'interaction') -->
    ${proj.scenario==='interaction'?`<section class="plCard">
     <div class="spread plCardHead">
      <div>
       <h3>三、受控互动对象与沟通规则</h3>
       <small>针对「受控社会互动」场景设定交流对象角色、小组规模与反馈规则</small>
      </div>
     </div>
     <div class="plFields3">
      <label>互动对象角色
       <input type="text" data-int-cfg="partnerRole" value="${e(proj.interactionConfig?.partnerRole||'同伴支持者')}" placeholder="例如：同伴支持者 / AI 辅导员 / 反对意见者">
      </label>
      <label>单组互动人数
       <input type="number" min="2" max="12" data-int-cfg="groupSize" value="${e(proj.interactionConfig?.groupSize||2)}">
      </label>
      <label>计划交流轮次
       <input type="number" min="1" max="20" data-int-cfg="turns" value="${e(proj.interactionConfig?.turns||6)}">
      </label>
     </div>
     <label style="margin-top:8px">沟通规则与反馈说明
      <textarea data-int-cfg="rules" rows="2" placeholder="描述允许的回复方式、支持策略或互动约束…">${e(proj.interactionConfig?.rules||'')}</textarea>
     </label>
    </section>`:''}

    <!-- TIER 2: Simulation Mechanics (Scenario-adaptive) -->
    ${proj.scenario==='individual'?`<details class="advSettings" style="margin-top:4px"><summary>社交网络、推荐算法与多轮记忆（独立刺激场景默认跳过 · 如需开启可展开）</summary>`:''}
    <section class="plCard" ${proj.scenario==='individual'?'style="margin-top:10px"':''}>
     <div class="spread plCardHead">
      <div>
       <h3>${proj.scenario==='interaction'?'四':'三'}、信息分发与模拟机制（已设合理默认值）</h3>
       <small>${proj.scenario==='sequential'?'聚焦信息流排序与浏览呈现；复杂社交网络可在高级项按需调整':'决定信息如何分发、成员如何建立关系以及记忆如何更新'}</small>
      </div>
     </div>

     <div class="guidedTitle" style="margin-bottom:6px"><span>信息推荐与分发方式</span>${helpButton('recommendation')}</div>
     ${helpNote('recommendation')}
     <div class="rankModeGrid">
      ${RANKING_MODES.map(([id,name,desc])=>`<button type="button" class="rankCard ${(env.ranking_mode||'baseline')===id?'on':''}" data-do="plRankMode:${id}">
       <b>${name}</b>
       <small>${desc}</small>
      </button>`).join('')}
     </div>

     <div class="plFields3" style="margin-top:14px">
      <div>
       <div class="guidedTitle"><label for="plRecCount">每轮推荐内容数量</label>${helpButton('recommendation_count')}</div>
       <input id="plRecCount" type="number" data-proj="recommendation_count" min="1" max="8" value="${e(proj.recommendation_count)}">
      </div>
      <div>
       <div class="guidedTitle"><label for="plDensity">初始关注关系密度</label>${helpButton('density')}</div>
       <input id="plDensity" type="number" data-proj="follow_probability" min="0.05" max="0.8" step="0.05" value="${e(proj.follow_probability)}">
      </div>
      <div>
       <div class="guidedTitle"><label for="plMemInt">记忆整理频率（轮）</label>${helpButton('memory_interval')}</div>
       <input id="plMemInt" type="number" data-proj="memory_interval" min="1" max="12" value="${e(proj.memory_interval)}">
      </div>
     </div>
     ${helpNote('recommendation_count')}${helpNote('density')}${helpNote('memory_interval')}

     <!-- TIER 3: Advanced Technical Configuration (Collapsed by default!) -->
     <details class="advSettings" style="margin-top:14px">
      <summary>高级技术配置（推荐权重明细、候选池与记忆字数上限）</summary>
      ${(env.ranking_mode||'baseline')==='baseline'?`
      <div class="weightSliders" style="margin-top:12px">
       <label><span>互动热度对推荐的影响 ${helpButton('popularity_weight')} <b>${proj.popularity_weight}</b></span><input type="range" data-proj="popularity_weight" min="0" max="3" step="0.2" value="${e(proj.popularity_weight)}"></label>
       <label><span>发布时效对推荐的影响 <b>${proj.recency_weight}</b></span><input type="range" data-proj="recency_weight" min="0" max="3" step="0.2" value="${e(proj.recency_weight)}"></label>
       <label><span>内容兴趣匹配影响 <b>${proj.interest_weight}</b></span><input type="range" data-proj="interest_weight" min="0" max="3" step="0.2" value="${e(proj.interest_weight)}"></label>
       <label><span>社会关系对推荐的影响 ${helpButton('social_weight')} <b>${proj.social_weight}</b></span><input type="range" data-proj="social_weight" min="0" max="3" step="0.2" value="${e(proj.social_weight)}"></label>
      </div>
      ${helpNote('popularity_weight')}${helpNote('social_weight')}`:''}
      <div class="plFields3" style="margin-top:12px">
       <label>关系是否随互动更新
        <select data-proj="enable_relation_updates">
         <option value="true" ${proj.enable_relation_updates?'selected':''}>允许关注与取关</option>
         <option value="false" ${!proj.enable_relation_updates?'selected':''}>固定初始社交关系</option>
        </select>
       </label>
       <label>推荐候选池上限
        <input type="number" data-proj="candidate_count" min="10" max="100" value="${e(proj.candidate_count)}">
       </label>
       <label>短期记忆字数上限
        <input type="number" data-proj="short_memory_chars" min="300" max="3000" step="100" value="${e(proj.short_memory_chars)}">
       </label>
      </div>
     </details>
    </section>
    ${proj.scenario==='individual'?'</details>':''}

   </div>

   <!-- RIGHT: Sticky Dual-Perspective Live Feed -->
   <div class="plPreviewCol">
    <div class="sfViewport">
     <header class="sfTopBar spread wrap">
      <div>
       <b>${feedView==='participant'?'社区信息流':'社区信息流 · 研究者视图'}</b>
       <small>${feedView==='participant'?'呈现实验参与者实际看到的界面，隐藏内部编号与评分':'叠加显示刺激编号、推荐排序分值与隐藏线索提示'}</small>
      </div>
      <div class="row" style="gap:6px">
       <div class="sfViewSwitch">
        <button type="button" class="${feedView==='participant'?'on':''}" data-do="plPerspective:participant">参与者视角</button>
        <button type="button" class="${feedView==='researcher'?'on':''}" data-do="plPerspective:researcher">研究者视角</button>
       </div>
       ${feedView==='researcher'?`<select id="plPreviewStep" class="sfStepMini" aria-label="预览轮次">
        ${Array.from({length:(proj.n_steps||12)+1},(_,t)=>`<option value="${t}" ${t===previewStep?'selected':''}>第 ${t} 轮</option>`).join('')}
       </select>`:''}
      </div>
     </header>

     <div class="sfStream" id="plLiveFeed">
      ${ranked.interventions.map(it=>renderFeedCard(it.post,cues,env.allowed_actions,{perspective:feedView,selected:it.post.post_id===selectedId,exposed:true,step:previewStep})).join('')}
      ${ranked.regular.map(it=>renderFeedCard(it.post,cues,env.allowed_actions,{perspective:feedView,selected:it.post.post_id===selectedId,rank:it.rank,score:it.score,exposed:it.exposed,showCutoff:true,limit:ranked.limit,step:previewStep})).join('')}
      ${(!ranked.interventions.length&&!ranked.regular.length)?`<div class="empty">添加帖子后在此实时预览信息流。</div>`:''}
     </div>

     <footer class="sfViewportFoot spread">
      <button type="button" class="link" data-do="plSubTab:compare">对比实验组与对照组</button>
      ${btn('plSubTab:vision','检查智能体实际输入 →','eye','btn primary')}
     </footer>
    </div>
   </div>
  </div>

  <!-- Collapsible Capability Alignment Strip -->
  <details class="advSettings plAlignDetails" open>
   <summary>当前平台配置与后端执行能力对照（${alignment.filter(x=>x.status==='active').length} 项已接入后端 · ${alignment.filter(x=>x.status!=='active').length} 项仅预览）</summary>
   <div class="alignList" style="margin-top:12px">
    ${alignment.map(row=>`<div class="alignRow ${row.status}">
     <div class="spread" style="gap:8px">
      <b>${e(row.label)}</b>
      <span class="plMiniBadge ${row.status==='active'?'ok':'warn'}">${e(row.badge)}</span>
     </div>
     <p>${e(row.note)}</p>
    </div>`).join('')}
   </div>
  </details>
  `}
 </div>`
}
