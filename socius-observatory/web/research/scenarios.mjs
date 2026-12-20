// SOCIUS Universal Experimental Scenario Templates, Original Dynamic SVG Visuals,
// Custom Experimental Flow Builder, Multi-Condition Matrix Generator & 8-Dimension Schema.
import {e} from './ui.mjs'

export const RESEARCH_PURPOSES=[
 {id:'explore',label:'探索社会现象',hint:'观察行为模式、态度分布或群体演化特征'},
 {id:'compare_intervention',label:'比较干预方案',hint:'对照不同信息材料、界面线索或介入时机的净效应'},
 {id:'test_mechanism',label:'检验行为机制',hint:'分离特定变量对认知判断、选择或互动的影响路径'},
 {id:'evaluate_simulation',label:'评估模拟方法与配置',hint:'比较不同建模假设、提示结构或推荐策略的敏感性'}
]

export const RESEARCH_DOMAINS=[
 '信息接触与认知判断',
 '社会影响与行为决策',
 '人际互动与社会关系',
 '信息传播与群体演化',
 '算法分发与平台治理',
 '人智互动与协作'
]

export const SCENARIOS=[
 {
  id:'individual',
  code:'A',
  name:'独立刺激与反应',
  en:'Individual Exposure & Response',
  tagline:'个体独立接触材料并作出判断或评价，参与者之间无直接互动',
  flowText:'接触刺激材料 → 个体反应 → 结果测量',
  typicalStudies:['新闻可信度判断','广告效果评估','AI 身份披露','信息框架与态度变化','不同提示方式对决策的影响'],
  activeModules:['刺激材料与线索','个体画像与反应','独立量表与判断测量'],
  skippedModules:['关注社交网络','信息流推荐算法','多轮群体演化','长期社区记忆'],
  capabilityTier:'design_and_preview',
  capabilityLabel:'可配置与输入预览 · 正式独立批测运行器开发中',
  defaults:{
   n_steps:4,
   follow_probability:0,
   n_friend_pairs:0,
   enable_relation_updates:false,
   enable_agent_interaction:false,
   recommendation:'baseline',
   recommendation_count:1
  },
  defaultFlow:[
   {id:'f_read',type:'independent_read',label:'独立阅读刺激材料',detail:'每位参与者独立查看所属实验条件下的信息材料'},
   {id:'f_resp',type:'immediate_measure',label:'即时判断与反应',detail:'记录可信度评分、分享意愿或开放式理由'},
   {id:'f_scale',type:'followup_measure',label:'结果量表测量',detail:'独立施测核心态度或行为倾向指标'}
  ]
 },
 {
  id:'sequential',
  code:'B',
  name:'连续信息接触',
  en:'Sequential Information Exposure',
  tagline:'在受控信息流中连续浏览多条内容，观测点击、跳过、选择与线索影响',
  flowText:'信息流呈现 → 浏览与选择 → 后续信息呈现 → 结果测量',
  typicalStudies:['推荐算法与选择性接触','信息流排序','点赞数量与社会线索','广告与普通内容混合呈现','图文信息与点击行为'],
  activeModules:['信息材料池与排序','社会线索（点赞可见性）','个性化推荐与浏览选择','结果测量'],
  skippedModules:['复杂关注关系演化','跨成员私信/群组传播'],
  capabilityTier:'backend_partial',
  capabilityLabel:'点赞可见性与推荐排序已接入模拟引擎 · 固定序列精控预览中',
  defaults:{
   n_steps:6,
   follow_probability:0.05,
   n_friend_pairs:0,
   enable_relation_updates:false,
   enable_agent_interaction:true,
   recommendation:'baseline',
   recommendation_count:4
  },
  defaultFlow:[
   {id:'f_base',type:'baseline_measure',label:'基线测量（可选）',detail:'记录浏览信息流前的初始态度或关注倾向'},
   {id:'f_feed',type:'feed_browse',label:'连续信息流浏览与选择',detail:'按排序策略与平台线索呈现多条内容，记录浏览、跳过与互动'},
   {id:'f_next',type:'adaptive_feed',label:'后续内容反馈呈现',detail:'根据前序浏览或固定序列继续呈现下一批信息'},
   {id:'f_end',type:'followup_measure',label:'浏览后结果测量',detail:'采集转发/点击行为及态度变化量表'}
  ]
 },
 {
  id:'interaction',
  code:'C',
  name:'受控社会互动',
  en:'Controlled Social Interaction',
  tagline:'参与者与指定对象、智能体或特定群体在受控规则下进行多轮交流',
  flowText:'设定互动情境 → 指定互动对象 → 多轮交流 → 结果测量',
  typicalStudies:['信息支持与情感支持','人际说服','群体讨论','人智协作','社会规范与意见表达'],
  activeModules:['互动情境与角色设定','指定互动对象与沟通规则','多轮对话/评论交流','心理与行为测量'],
  skippedModules:['全站推荐排序算法','大规模开放广场传播'],
  capabilityTier:'backend_partial',
  capabilityLabel:'2×2 社会支持社区互动已验证 · 指定双人对话协议预览中',
  defaults:{
   n_steps:8,
   follow_probability:0.2,
   n_friend_pairs:4,
   enable_relation_updates:false,
   enable_agent_interaction:true,
   recommendation:'baseline',
   recommendation_count:3
  },
  defaultFlow:[
   {id:'f_ctx',type:'baseline_measure',label:'情境导入与基线测量',detail:'设定受控互动背景并记录参与者初始状态'},
   {id:'f_chat',type:'group_discussion',label:'指定对象多轮交流',detail:'按设定角色与规则开展信息支持、说服或协作互动'},
   {id:'f_iv',type:'intervention_inject',label:'定向反馈或支持干预',detail:'按实验条件提供不同类型的同伴或 AI 反馈'},
   {id:'f_end',type:'followup_measure',label:'互动后结果测量',detail:'评估焦虑、自我效能、态度或协作产出'}
  ]
 },
 {
  id:'community',
  code:'D',
  name:'动态社区演化',
  en:'Dynamic Social Simulation',
  tagline:'异质性数字人口在共享社会环境中持续互动，行为反过来重塑信息与关系',
  flowText:'构建初始社区 → 信息传播与互动 → 环境反馈 → 群体演化',
  typicalStudies:['舆论演化','谣言传播','群体极化','社区治理','官方信息干预','网络关系形成'],
  activeModules:['数字人口与初始社区','关注网络与关系演化','推荐分发与平台线索','短期/长期记忆与定时干预'],
  skippedModules:[],
  capabilityTier:'backend_verified',
  capabilityLabel:'已完整接入模拟引擎并完成历史案例验证',
  defaults:{
   n_steps:12,
   follow_probability:0.2,
   n_friend_pairs:2,
   enable_relation_updates:true,
   enable_agent_interaction:true,
   recommendation:'baseline',
   recommendation_count:4
  },
  defaultFlow:[
   {id:'f_init',type:'baseline_measure',label:'构建初始社区与 T0 基线',detail:'初始化数字人口、社交关系网络、初始帖子与基线测评'},
   {id:'f_prop',type:'feed_browse',label:'持续信息传播与社区互动',detail:'多轮推荐、浏览、发帖、评论、转发与记忆更新'},
   {id:'f_iv',type:'intervention_inject',label:'定时干预或官方信息投放',detail:'按预设时机注入干预材料并追踪二次传播路径'},
   {id:'f_evo',type:'delayed_measure',label:'群体演化与周期/终末测量',detail:'采集全周期行为轨迹、网络演化与多时点量表'}
  ]
 }
]

export const FLOW_STAGE_LIBRARY=[
 {type:'baseline_measure',label:'基线测量',detail:'实验开始前采集初始态度或状态基线'},
 {type:'independent_read',label:'独立阅读刺激',detail:'参与者彼此独立地接触文本或图文刺激材料'},
 {type:'feed_browse',label:'信息流浏览',detail:'在受控信息流中连续浏览、跳过或互动'},
 {type:'group_discussion',label:'小组 / 双人互动',detail:'与指定对象或小组成员开展多轮交流'},
 {type:'intervention_inject',label:'干预投放',detail:'在指定节点向对应实验组投放信息或线索干预'},
 {type:'immediate_measure',label:'即时测量',detail:'刺激或互动结束后立即测量反应与判断'},
 {type:'followup_measure',label:'后续测量',detail:'收集完整态度量表或行为编码结果'},
 {type:'delayed_measure',label:'延迟 / 追踪测量',detail:'经过若干轮次后再次评估持续效应'}
]

export const ALLOCATION_MODES=[
 {
  id:'parallel_twin',
  label:'同一数字人口的平行模拟',
  badge:'模拟特有',
  desc:'从完全相同的初始数字人口与状态副本出发，分别运行不同实验条件（无真人“练习/污染效应”，适合精确分离净效应）。'
 },
 {
  id:'between',
  label:'组间设计（Between-Subjects）',
  badge:'经典对照',
  desc:'将不同参与者随机分配至各实验条件，每位参与者仅经历一个条件，对应标准随机对照实验。'
 },
 {
  id:'within',
  label:'组内设计（Within-Subjects）',
  badge:'重复接触',
  desc:'同一批参与者在保持连续记忆的前提下依次经历多个条件（需注意顺序效应与平衡设计，区别于状态复制的平行模拟）。'
 },
 {
  id:'mixed',
  label:'混合设计（Mixed Design）',
  badge:'组间 × 组内',
  desc:'同时包含跨条件分组因素（如不同平台环境）与时间/材料重复测量因素（如干预前后多时点追踪）。'
 }
]

export const CONDITION_MODES=[
 {id:'single',label:'单一实验情境',desc:'不设跨组对照，观察单一配置下的行为或演化过程'},
 {id:'single_factor',label:'单因素多水平',desc:'操纵一个核心自变量，自由设置 2 个及以上水平'},
 {id:'factorial',label:'多因素交叉设计',desc:'定义 2 个及以上因素及其水平，自动生成完整或部分实验矩阵'},
 {id:'custom',label:'自定义条件组合',desc:'自由添加、命名和编辑任意数量的独立实验条件（不受固定组数限制）'}
]

export function getScenarioMeta(id){
 return SCENARIOS.find(x=>x.id===id)||SCENARIOS[3]
}

export function defaultFlowForScenario(id){
 return structuredClone(getScenarioMeta(id).defaultFlow)
}

export function generateFactorialConditions(factors=[],prevConditions=[]){
 const valid=(factors||[]).filter(f=>String(f.name||'').trim()&&(f.levels||[]).some(l=>String(l||'').trim()))
 if(!valid.length)return [{id:'cond_1',label:'基线条件',factorValues:{},enabled:true,stimulus:'',injectStep:null,overrides:{}}]
 let combos=[{}]
 for(const f of valid){
  const lvls=(f.levels||[]).map(x=>String(x||'').trim()).filter(Boolean)
  const next=[]
  for(const c of combos){
   for(const lv of lvls){
    next.push({...c,[f.name.trim()]:lv})
   }
  }
  combos=next
  if(combos.length>24){combos=combos.slice(0,24);break}
 }
 const prevMap=new Map((prevConditions||[]).map(c=>[c.label,c]))
 return combos.map((fv,idx)=>{
  const label=Object.values(fv).join(' × ')
  const old=prevMap.get(label)
  return {
   id:old?.id||`cond_${idx+1}`,
   label,
   factorValues:fv,
   enabled:old?old.enabled!==false:true,
   stimulus:old?.stimulus||'',
   injectStep:old?.injectStep??null,
   overrides:old?.overrides||{}
  }
 })
}

export function buildDefaultDesignDimensions(paradigm='platform_cue',proj={}){
 if(paradigm==='platform_cue'){
  return {
   scenario:'sequential',
   conditionMode:'single_factor',
   allocationMode:'parallel_twin',
   factors:[{id:'fac_1',name:'点赞数量可见性',levels:['显示点赞数量','隐藏点赞数量']}],
   conditions:[
    {id:'cond_1',label:'显示点赞数量',factorValues:{'点赞数量可见性':'显示点赞数量'},enabled:true,stimulus:'界面与智能体输入均展示点赞计数',injectStep:null,overrides:{show_likes:true}},
    {id:'cond_2',label:'隐藏点赞数量',factorValues:{'点赞数量可见性':'隐藏点赞数量'},enabled:true,stimulus:'界面与智能体输入均隐藏点赞计数（内部排序保持一致）',injectStep:null,overrides:{show_likes:false}}
   ],
   temporal:{exposureType:'multi_round',hasBaseline:true,hasImmediate:true,hasDelayed:false,repeatedMeasure:true}
  }
 }
 if(paradigm==='timing_3arm'){
  const eStep=proj.early_step||4,lStep=proj.late_step||8
  return {
   scenario:'community',
   conditionMode:'single_factor',
   allocationMode:'parallel_twin',
   factors:[{id:'fac_1',name:'官方通报介入时机',levels:['无通报对照',`早通报 (T${eStep})`,`晚通报 (T${lStep})`]}],
   conditions:[
    {id:'cond_none',label:'无通报对照',factorValues:{'官方通报介入时机':'无通报对照'},enabled:true,stimulus:'不投放官方通报，作为自然演化基线',injectStep:null,overrides:{}},
    {id:'cond_early',label:`早通报 (T${eStep})`,factorValues:{'官方通报介入时机':`早通报 (T${eStep})`},enabled:true,stimulus:proj.stimulus_text||'在早期时间步投放官方通报',injectStep:eStep,overrides:{}},
    {id:'cond_late',label:`晚通报 (T${lStep})`,factorValues:{'官方通报介入时机':`晚通报 (T${lStep})`},enabled:true,stimulus:proj.stimulus_text||'在晚期时间步投放官方通报',injectStep:lStep,overrides:{}}
   ],
   temporal:{exposureType:'multi_round',hasBaseline:true,hasImmediate:true,hasDelayed:true,repeatedMeasure:true}
  }
 }
 if(paradigm==='factorial_2x2'){
  const fA=proj.factorA_name||'情境因素 A',a1=proj.factorA_l1||'水平 A1',a2=proj.factorA_l2||'水平 A2'
  const fB=proj.factorB_name||'干预因素 B',b1=proj.factorB_l1||'水平 B1',b2=proj.factorB_l2||'水平 B2'
  return {
   scenario:'interaction',
   conditionMode:'factorial',
   allocationMode:'parallel_twin',
   factors:[
    {id:'fac_a',name:fA,levels:[a1,a2]},
    {id:'fac_b',name:fB,levels:[b1,b2]}
   ],
   conditions:[
    {id:'cond_1',label:`${a1} × ${b1}`,factorValues:{[fA]:a1,[fB]:b1},enabled:true,stimulus:proj.cell_A1B1||'',injectStep:null,overrides:{}},
    {id:'cond_2',label:`${a1} × ${b2}`,factorValues:{[fA]:a1,[fB]:b2},enabled:true,stimulus:proj.cell_A1B2||'',injectStep:null,overrides:{}},
    {id:'cond_3',label:`${a2} × ${b1}`,factorValues:{[fA]:a2,[fB]:b1},enabled:true,stimulus:proj.cell_A2B1||'',injectStep:null,overrides:{}},
    {id:'cond_4',label:`${a2} × ${b2}`,factorValues:{[fA]:a2,[fB]:b2},enabled:true,stimulus:proj.cell_A2B2||'',injectStep:null,overrides:{}}
   ],
   temporal:{exposureType:'multi_round',hasBaseline:true,hasImmediate:false,hasDelayed:true,repeatedMeasure:true}
  }
 }
 if(paradigm==='exploratory'){
  return {
   scenario:'community',
   conditionMode:'single',
   allocationMode:'parallel_twin',
   factors:[],
   conditions:[{id:'cond_1',label:'单一演化情境',factorValues:{},enabled:true,stimulus:'不设外部对照分组，观察自发讨论与关系演化',injectStep:null,overrides:{}}],
   temporal:{exposureType:'multi_round',hasBaseline:true,hasImmediate:false,hasDelayed:true,repeatedMeasure:true}
  }
 }
 return {
  scenario:'community',
  conditionMode:'single_factor',
  allocationMode:'parallel_twin',
  factors:[{id:'fac_1',name:'信息干预条件',levels:['无干预对照','干预投放组']}],
  conditions:[
   {id:'cond_1',label:'无干预对照',factorValues:{'信息干预条件':'无干预对照'},enabled:true,stimulus:'保持基础社区讨论，不注入干预材料',injectStep:null,overrides:{}},
   {id:'cond_2',label:'干预投放组',factorValues:{'信息干预条件':'干预投放组'},enabled:true,stimulus:proj.stimulus_text||'在指定轮次投放干预材料',injectStep:proj.intervention_step||4,overrides:{}}
  ],
  temporal:{exposureType:'multi_round',hasBaseline:true,hasImmediate:true,hasDelayed:false,repeatedMeasure:true}
 }
}

// Lightweight extensible 8-dimension representation (design reference, not rigid kernel lock-in)
export function buildUniversalRepresentation(proj){
 const sc=getScenarioMeta(proj.scenario)
 const activeConds=(proj.conditions||[]).filter(c=>c.enabled!==false)
 return {
  schema_version:'socius-universal-draft/0.1',
  person:{
   cohort_source:proj.cohortSource,
   n_users:proj.n_users,
   age_range:[proj.age_min,proj.age_max],
   n_influencers:proj.n_influencers
  },
  content:{
   stimuli_count:(proj.platformEnv?.stimuli||[]).length,
   modalities:[...new Set((proj.platformEnv?.stimuli||[]).map(x=>x.modality||'text'))],
   has_intervention:(proj.platformEnv?.stimuli||[]).some(x=>x.is_intervention)||Boolean(proj.stimulus_text?.trim())
  },
  social_context:{
   scenario_id:sc.id,
   follow_probability:sc.id==='individual'?0:proj.follow_probability,
   enable_relation_updates:sc.id==='community'?Boolean(proj.enable_relation_updates):false,
   interaction_framing:proj.interactionConfig||null
  },
  platform:{
   ranking_mode:sc.id==='individual'?'none':(proj.platformEnv?.ranking_mode||proj.recommendation||'baseline'),
   cues:proj.platformEnv?.cues||{show_likes:true},
   allowed_actions:sc.id==='individual'?['rate','respond']:proj.platformEnv?.allowed_actions||[]
  },
  interaction:{
   mode:sc.id,
   enable_agent_interaction:sc.id!=='individual'&&Boolean(proj.enable_agent_interaction),
   custom_flow:(proj.customFlow||[]).map(s=>({type:s.type,label:s.label}))
  },
  measurement:{
   primary_scale_id:proj.primary_scale_id,
   use_supplemental_4:Boolean(proj.use_supplemental_4),
   assessment_target_only:Boolean(proj.assessment_target_only)
  },
  experimental_design:{
   purpose:proj.researchPurpose||null,
   condition_mode:proj.conditionMode||'single_factor',
   allocation_mode:proj.allocationMode||'parallel_twin',
   factors:proj.factors||[],
   active_conditions_count:activeConds.length,
   conditions:activeConds.map(c=>({id:c.id,label:c.label,factorValues:c.factorValues||{},injectStep:c.injectStep??null,overrides:c.overrides||{}}))
  },
  temporal_structure:{
   exposure_type:proj.temporal?.exposureType||(sc.id==='individual'?'single':'multi_round'),
   n_steps:proj.n_steps,
   eval_interval:proj.eval_interval,
   has_baseline:proj.temporal?.hasBaseline!==false,
   has_immediate:Boolean(proj.temporal?.hasImmediate),
   has_delayed:Boolean(proj.temporal?.hasDelayed),
   repeated_measure:proj.temporal?.repeatedMeasure!==false
  }
 }
}

// ============================================================================
// ORIGINAL DYNAMIC MECHANISM SVGs (Unified SOCIUS Light Instrument Visual System)
// ============================================================================
export function scenarioVisualSvg(id){
 if(id==='individual'){
  // 3 isolated participant bays: stimulus card drops into each agent -> independent response pulse, zero cross-links
  return `<svg class="scSvg scSvg-individual" viewBox="0 0 260 118" aria-hidden="true">
   <rect width="260" height="118" rx="6" fill="#F8FAFC"/>
   <!-- Isolation bay dividers -->
   <line x1="87" y1="12" x2="87" y2="106" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="3 3"/>
   <line x1="173" y1="12" x2="173" y2="106" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="3 3"/>
   ${[
    {x:43,col:'#3254D1',body:'#8DABFF',delay:'0s',badge:'A'},
    {x:130,col:'#6D52BA',body:'#B6A1E9',delay:'0.6s',badge:'B'},
    {x:216,col:'#15803D',body:'#76D6B8',delay:'1.2s',badge:'A'}
   ].map(b=>`<g class="scBay" style="--d:${b.delay}">
    <!-- Stimulus card descending -->
    <g class="scStimDrop">
     <rect x="${b.x-22}" y="13" width="44" height="22" rx="3" fill="#FFFFFF" stroke="${b.col}" stroke-width="1.2"/>
     <line x1="${b.x-15}" y1="21" x2="${b.x+9}" y2="21" stroke="${b.col}" stroke-width="1.6" stroke-linecap="round"/>
     <line x1="${b.x-15}" y1="27" x2="${b.x+14}" y2="27" stroke="#CBD5E1" stroke-width="1.4" stroke-linecap="round"/>
    </g>
    <path d="M${b.x} 38 L${b.x} 52" stroke="${b.col}" stroke-width="1.2" stroke-dasharray="2 2" class="scFlowDash"/>
    <!-- SOCIUS miniature agent figure -->
    <g transform="translate(${b.x},71)">
     <ellipse cx="0" cy="14" rx="10" ry="3.2" fill="#E2E8F0"/>
     <rect x="-7" y="-2" width="14" height="15" rx="7" fill="${b.body}"/>
     <circle cx="0" cy="-9" r="6" fill="#FCE2CC" stroke="#E5C4A8" stroke-width=".7"/>
    </g>
    <!-- Independent response check pill -->
    <g class="scRespPop">
     <rect x="${b.x-18}" y="92" width="36" height="14" rx="7" fill="#FFFFFF" stroke="${b.col}" stroke-width="1"/>
     <circle cx="${b.x-8}" cy="99" r="2.6" fill="${b.col}"/>
     <line x1="${b.x-2}" y1="99" x2="${b.x+11}" y2="99" stroke="#64748B" stroke-width="1.4" stroke-linecap="round"/>
    </g>
   </g>`).join('')}
  </svg>`
 }

 if(id==='sequential'){
  // Controlled vertical/horizontal feed stream passing through a single viewport with select/skip & feedback arc
  return `<svg class="scSvg scSvg-sequential" viewBox="0 0 260 118" aria-hidden="true">
   <rect width="260" height="118" rx="6" fill="#F8FAFC"/>
   <!-- Feed viewport frame -->
   <rect x="94" y="10" width="96" height="98" rx="7" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
   <rect x="94" y="10" width="96" height="14" rx="7" fill="#EEF2FF"/>
   <circle cx="104" cy="17" r="2.2" fill="#3254D1"/>
   <line x1="111" y1="17" x2="148" y2="17" stroke="#94A3B8" stroke-width="1.6" stroke-linecap="round"/>
   <!-- Animated stream of 3 cards inside viewport -->
   <g class="scFeedStream">
    <g class="scCardItem scCard1">
     <rect x="102" y="30" width="80" height="20" rx="3" fill="#F8FAFC" stroke="#E2E8F0"/>
     <line x1="108" y1="37" x2="152" y2="37" stroke="#64748B" stroke-width="1.6" stroke-linecap="round"/>
     <line x1="108" y1="43" x2="138" y2="43" stroke="#CBD5E1" stroke-width="1.4" stroke-linecap="round"/>
     <circle cx="171" cy="40" r="3" fill="#E2E8F0"/>
    </g>
    <g class="scCardItem scCard2">
     <rect x="102" y="54" width="80" height="22" rx="3" fill="#EEF2FF" stroke="#3254D1" stroke-width="1.2"/>
     <line x1="108" y1="62" x2="158" y2="62" stroke="#3254D1" stroke-width="1.6" stroke-linecap="round"/>
     <line x1="108" y1="69" x2="144" y2="69" stroke="#8DABFF" stroke-width="1.4" stroke-linecap="round"/>
     <circle cx="171" cy="65" r="3.4" fill="#3254D1"/>
    </g>
    <g class="scCardItem scCard3">
     <rect x="102" y="80" width="80" height="20" rx="3" fill="#F8FAFC" stroke="#E2E8F0"/>
     <line x1="108" y1="87" x2="148" y2="87" stroke="#94A3B8" stroke-width="1.6" stroke-linecap="round"/>
     <line x1="108" y1="93" x2="130" y2="93" stroke="#CBD5E1" stroke-width="1.4" stroke-linecap="round"/>
    </g>
   </g>
   <!-- Observing agent on the left -->
   <g transform="translate(42,66)">
    <ellipse cx="0" cy="17" rx="12" ry="3.8" fill="#E2E8F0"/>
    <rect x="-8.5" y="-2" width="17" height="18" rx="8.5" fill="#8DABFF"/>
    <circle cx="0" cy="-10" r="7" fill="#FCE2CC" stroke="#E5C4A8" stroke-width=".8"/>
   </g>
   <!-- Gaze & selection beam -->
   <path d="M56 60 L92 64" stroke="#3254D1" stroke-width="1.4" stroke-dasharray="3 3" class="scFlowDash"/>
   <!-- Adaptive feedback loop on right -->
   <path d="M194 65 C224 65, 224 34, 194 34" fill="none" stroke="#6D52BA" stroke-width="1.4" stroke-dasharray="3 3" class="scFlowDash"/>
   <polygon points="193,34 199,31 199,37" fill="#6D52BA"/>
   <text x="223" y="53" fill="#6D52BA" font-size="8.5" font-weight="600" text-anchor="middle">排序</text>
   <text x="223" y="63" fill="#6D52BA" font-size="8.5" font-weight="600" text-anchor="middle">反馈</text>
  </svg>`
 }

 if(id==='interaction'){
  // Controlled dyadic / triad exchange with alternating message packets & role labels
  return `<svg class="scSvg scSvg-interaction" viewBox="0 0 260 118" aria-hidden="true">
   <rect width="260" height="118" rx="6" fill="#F8FAFC"/>
   <!-- Structured interaction table / channel -->
   <rect x="74" y="28" width="112" height="58" rx="8" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1.1"/>
   <!-- Left agent (Participant) -->
   <g transform="translate(44,62)">
    <ellipse cx="0" cy="17" rx="12" ry="3.8" fill="#E2E8F0"/>
    <rect x="-8.5" y="-2" width="17" height="18" rx="8.5" fill="#8DABFF"/>
    <circle cx="0" cy="-10" r="7" fill="#FCE2CC" stroke="#E5C4A8" stroke-width=".8"/>
    <text x="0" y="32" text-anchor="middle" fill="#475569" font-size="8.5" font-weight="600">参与者</text>
   </g>
   <!-- Right agent (Partner / Support / AI) -->
   <g transform="translate(216,62)">
    <ellipse cx="0" cy="17" rx="12" ry="3.8" fill="#E2E8F0"/>
    <rect x="-8.5" y="-2" width="17" height="18" rx="8.5" fill="#B6A1E9"/>
    <circle cx="0" cy="-10" r="7" fill="#FCE2CC" stroke="#E5C4A8" stroke-width=".8"/>
    <text x="0" y="32" text-anchor="middle" fill="#6D52BA" font-size="8.5" font-weight="600">指定对象</text>
   </g>
   <!-- Bidirectional arcs & animated message bubbles -->
   <path d="M62 46 Q130 22 198 46" fill="none" stroke="#3254D1" stroke-width="1.3" stroke-dasharray="3 3" class="scFlowDash"/>
   <path d="M198 68 Q130 92 62 68" fill="none" stroke="#6D52BA" stroke-width="1.3" stroke-dasharray="3 3" class="scFlowDashRev"/>
   <g class="scMsgRight">
    <rect x="86" y="37" width="44" height="15" rx="7.5" fill="#EEF2FF" stroke="#3254D1" stroke-width="1"/>
    <line x1="95" y1="44.5" x2="121" y2="44.5" stroke="#3254D1" stroke-width="1.6" stroke-linecap="round"/>
   </g>
   <g class="scMsgLeft">
    <rect x="130" y="61" width="44" height="15" rx="7.5" fill="#F4F0FF" stroke="#6D52BA" stroke-width="1"/>
    <line x1="139" y1="68.5" x2="165" y2="68.5" stroke="#6D52BA" stroke-width="1.6" stroke-linecap="round"/>
   </g>
   <text x="130" y="106" text-anchor="middle" fill="#64748B" font-size="8.5">受控规则 · 多轮交流</text>
  </svg>`
 }

 // Dynamic Community Evolution: interconnected heterogeneous network with ripple propagation
 const nodes=[
  [130,56,'#B45309',true,'0s'],
  [76,34,'#3254D1',false,'0.35s'],
  [184,34,'#6D52BA',false,'0.45s'],
  [54,78,'#15803D',false,'0.75s'],
  [104,88,'#3254D1',false,'0.7s'],
  [162,88,'#6D52BA',false,'0.8s'],
  [210,76,'#3254D1',false,'0.95s'],
  [130,22,'#15803D',false,'0.5s']
 ]
 const edges=[[0,1],[0,2],[0,4],[0,5],[0,7],[1,3],[1,7],[2,6],[2,7],[3,4],[4,5],[5,6]]
 return `<svg class="scSvg scSvg-community" viewBox="0 0 260 118" aria-hidden="true">
  <rect width="260" height="118" rx="6" fill="#F8FAFC"/>
  <!-- Ripple rings from origin node -->
  <circle cx="130" cy="56" r="18" fill="none" stroke="#3254D1" stroke-opacity=".28" class="scRipple1"/>
  <circle cx="130" cy="56" r="36" fill="none" stroke="#6D52BA" stroke-opacity=".22" class="scRipple2"/>
  <!-- Social network edges -->
  ${edges.map(([a,b])=>`<line x1="${nodes[a][0]}" y1="${nodes[a][1]}" x2="${nodes[b][0]}" y2="${nodes[b][1]}" stroke="#CBD5E1" stroke-width="1.1"/>`).join('')}
  <!-- Active diffusion edges -->
  <line x1="130" y1="56" x2="76" y2="34" stroke="#3254D1" stroke-width="1.5" stroke-dasharray="3 3" class="scFlowDash"/>
  <line x1="130" y1="56" x2="184" y2="34" stroke="#6D52BA" stroke-width="1.5" stroke-dasharray="3 3" class="scFlowDash"/>
  <line x1="130" y1="56" x2="104" y2="88" stroke="#3254D1" stroke-width="1.3" stroke-dasharray="3 3" class="scFlowDash"/>
  <!-- Network agent nodes -->
  ${nodes.map(([x,y,col,hub,delay])=>`<g class="scNetNode" style="--d:${delay}" transform="translate(${x},${y})">
   <circle r="${hub?8.5:5.5}" fill="#FFFFFF" stroke="${col}" stroke-width="${hub?2:1.5}"/>
   <circle r="${hub?4.2:2.6}" fill="${col}"/>
  </g>`).join('')}
  <text x="14" y="109" fill="#64748B" font-size="8.5" font-family="JetBrains Mono,monospace">T0 → T12 · 群体扩散与关系反馈</text>
 </svg>`
}
