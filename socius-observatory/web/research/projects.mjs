import {selectedScale,assessmentBank} from './custom-scales.mjs'
// SOCIUS Project Lifecycle, Universal Experiment Schema, Design Auditor,
// Honest Collaborative Design Assistant & Model Runtime Manager.
import {e,btn,icon} from './ui.mjs'
import {schedule} from './core.mjs'
import {
 SCENARIOS,getScenarioMeta,defaultFlowForScenario,
 buildDefaultDesignDimensions,buildUniversalRepresentation,generateFactorialConditions
} from './scenarios.mjs'

export const PARADIGMS=[
 {
  id:'platform_cue',
  name:'平台线索对照实验',
  en:'Platform Cue A/B',
  armsLabel:'对照组 vs 线索隐藏组（2 组）',
  armsCount:2,
  engineEntry:'python3 -m socialsim --no-show-likes',
  desc:'固定人群、帖子内容、社交网络与推荐排序，仅改变单一平台线索（如显示 vs 隐藏点赞数量），分离界面呈现对转发与互动的净效应。'
 },
 {
  id:'single_factor',
  name:'单因素干预对照',
  en:'Single-Factor Controlled',
  armsLabel:'无干预对照 vs 干预投放（2 组）',
  armsCount:2,
  engineEntry:'socialsim + shared_baseline',
  desc:'固定共享初始群体与平台环境，仅在实验组指定轮次投放一条新信息或干预材料，对比干预前后的行为与态度差异。'
 },
 {
  id:'timing_3arm',
  name:'干预时机配对实验',
  en:'Intervention Timing (3-Arm)',
  armsLabel:'无干预 / 早干预 / 晚干预（3 组）',
  armsCount:3,
  engineEntry:'scripts/run_jiangxi_timing.py',
  desc:'三组共享初始状态及干预前历史前缀，比较同一干预信息在不同轮次介入的时效与等时长效应。'
 },
 {
  id:'factorial_2x2',
  name:'双因素 2×2 实验',
  en:'2×2 Factorial Design',
  armsLabel:'因素 A × 因素 B（4 组）',
  armsCount:4,
  engineEntry:'socialsim factorial_condition',
  desc:'同时操纵两个自变量（各 2 水平，共 4 组），检验主效应与跨因素交互作用。'
 },
 {
  id:'exploratory',
  name:'探索性基线模拟',
  en:'Exploratory Simulation',
  armsLabel:'单组演化（1 组）',
  armsCount:1,
  engineEntry:'python3 -m socialsim',
  desc:'不设外部对照分组，观察设定的数字人口在特定推荐与社交环境中的自发讨论与关系演化。'
 }
]

export const DEFAULT_RUNTIME={
 providerType:'compatible', // 'cloud' | 'compatible' | 'local'
 providerLabel:'OpenAI 兼容推理服务',
 baseUrl:'https://zenmux.ai/api/v1',
 localPreset:'ollama', // 'ollama' | 'vllm'
 temperature:0.7,
 maxTokens:6000,
 concurrency:3,
 timeout:180,
 unifiedMode:true,
 unifiedModel:'deepseek/deepseek-v4.1-flash',
 assistantModel:'deepseek/deepseek-v4.1-flash',
 synthesisModel:'openai/gpt-6-luna',
 simulationModel:'deepseek/deepseek-v4.1-flash',
 assessmentModel:'deepseek/deepseek-v4.1-flash',
 lastCheckAt:'',
 lastCheckNote:''
}

export const ALL_PLATFORM_ACTIONS=['like','comment','repost','post','reply','dm','follow','unfollow']

export function defaultPlatformEnv(overrides={}){
 const base={
  platform_name:'模拟社区信息流',
  ranking_mode:'baseline', // 'baseline' | 'chronological' | 'popularity' | 'llm'
  allowed_actions:[...ALL_PLATFORM_ACTIONS],
  cues:{
   show_likes:true,
   show_reposts:true,
   show_comments:true,
   show_comment_thread:true,
   show_author_badge:true,
   show_fact_check_label:true,
   show_media:true
  },
  stimuli:[
   {
    post_id:'stim_01',
    author_id:'u_citizen_01',
    author_name:'林夕日常',
    author_role:'普通用户',
    verified_badge:false,
    text:'听说下个月起附近几条主干道的早晚高峰限行范围要扩大到外环了，家里有老车的是不是得赶紧看下细则？群里好几个人都在转这张截图。',
    topic:'本地民生',
    likes:186,
    reposts:64,
    comment_count:2,
    created_step:0,
    modality:'text',
    image_caption:'',
    fact_check_label:'提示：该内容未附带官方文件链接',
    is_intervention:false,
    inject_step:0,
    comments:[
     {comment_id:'c_01',author_name:'阿哲通勤记',author_role:'普通用户',text:'截图里连发文单位和日期都没露全，先别急着转发吧。'},
     {comment_id:'c_02',author_name:'城北车友会',author_role:'意见领袖',text:'刚才去交管官网查了一圈还没看到新通知，等正式公告比较稳妥。'}
    ]
   },
   {
    post_id:'stim_02',
    author_id:'u_kol_02',
    author_name:'城市生活志',
    author_role:'媒体账号',
    verified_badge:true,
    text:'周末实探了城南新开的几处社区共享自习室，上午十点前基本都能找到靠窗座位，插座和网络比较稳定，适合备考或居家办公换换环境。',
    topic:'城市生活',
    likes:42,
    reposts:9,
    comment_count:1,
    created_step:0,
    modality:'image_text',
    image_caption:'社区共享自习室靠窗阅览区实景照片说明（文字占位，后端暂未接入图像输入）',
    fact_check_label:'',
    is_intervention:false,
    inject_step:0,
    comments:[
     {comment_id:'c_03',author_name:'小周在备考',author_role:'普通用户',text:'离地铁口远吗？收藏一下这周末去看看。'}
    ]
   },
   {
    post_id:'stim_03',
    author_id:'official_notice',
    author_name:'市交通信息发布',
    author_role:'官方机构',
    verified_badge:true,
    text:'【情况说明】针对网传下月扩大机动车限行范围的消息，经核实目前并无相关调整方案。具体交通管理措施请以市交管部门正式通告为准。',
    topic:'官方核查',
    likes:95,
    reposts:48,
    comment_count:0,
    created_step:4,
    modality:'text',
    image_caption:'',
    fact_check_label:'官方核查说明',
    is_intervention:true,
    inject_step:4,
    comments:[]
   }
  ]
 }
 return {
  ...base,
  ...overrides,
  cues:{...base.cues,...(overrides.cues||{})},
  allowed_actions:Array.isArray(overrides.allowed_actions)?[...overrides.allowed_actions]:[...base.allowed_actions],
  stimuli:Array.isArray(overrides.stimuli)?structuredClone(overrides.stimuli):structuredClone(base.stimuli)
 }
}

export function syncProjectFromPlatformEnv(proj){
 if(!proj?.platformEnv)return proj
 const env=proj.platformEnv
 const regular=(env.stimuli||[]).filter(x=>!x.is_intervention&&String(x.text||'').trim())
 const inter=(env.stimuli||[]).filter(x=>x.is_intervention&&String(x.text||'').trim())
 if(regular.length)proj.seed_posts_text=regular.map(x=>x.text.trim()).join('\n')
 if(inter.length)proj.stimulus_text=inter[0].text.trim()
 if(env.ranking_mode==='llm')proj.recommendation='llm'
 else proj.recommendation='baseline'
 proj.enable_agent_interaction=(env.allowed_actions||[]).length>0
 return proj
}

export function createBlankProject(seq=1,overrides={}){
 const now=new Date().toISOString()
 const base={
  id:'proj_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,6),
  title:`社会模拟研究项目 ${seq}`,
  createdAt:now,
  updatedAt:now,
  status:'draft', // 'draft' | 'ready' | 'previewed'
  templateOrigin:null,
  collabMode:'stepwise', // 'stepwise' | 'full' | 'manual'
  // Stage 1: Research Idea & Experimental Scenario
  topic:'',
  researchIdea:'',
  researchPurpose:'',
  theoryBasis:'',
  question:'',
  hypothesis:'',
  scenario:null, // hydrated from paradigm if not explicitly provided
  customFlow:null,
  useCustomFlow:false,
  paradigm:'platform_cue',
  manipulatedVariable:'show_likes', // 'show_likes' | 'intervention_post' | 'none'
  // Decoupled Experimental Design Dimensions (Step 4)
  conditionMode:null,
  allocationMode:'parallel_twin', // 'parallel_twin' | 'between' | 'within' | 'mixed'
  factors:null,
  conditions:null,
  temporal:null,
  interactionConfig:{
   partnerRole:'同伴支持者',
   groupSize:2,
   rules:'围绕既定情境开展多轮结构化回复，保持自然交流语气',
   turns:6
  },
  // Stage 2: Participants & Cohort
  cohortSource:'pool_cfps', // 'pool_cfps' | 'pool_jiangxi' | 'saved_cohort' | 'uploaded' | 'parametric'
  savedCohortId:'',
  cohortMeta:null,
  people:null,
  peopleSource:'',
  n_users:30,
  n_influencers:2,
  age_min:18,
  age_max:35,
  assessment_target_only:false,
  // Stage 3: Environment & Agent Rules (1-to-1 with socialsim configs)
  follow_probability:0.2,
  n_friend_pairs:2,
  enable_relation_updates:true,
  recommendation:'baseline', // 'baseline' | 'llm'
  recommendation_count:4,
  candidate_count:30,
  popularity_weight:1.0,
  recency_weight:1.0,
  interest_weight:1.0,
  social_weight:1.0,
  enable_agent_interaction:true,
  memory_interval:3,
  short_memory_chars:1200,
  long_memory_chars:1800,
  // Stage 4: Factors, Conditions & Stimuli
  n_steps:12,
  intervention_step:4,
  early_step:4,
  late_step:8,
  require_read:false,
  seed_posts:[],
  seed_posts_text:'',
  stimulus_text:'',
  factorA_name:'情境因素 A',
  factorA_l1:'水平 A1',
  factorA_l2:'水平 A2',
  factorB_name:'干预因素 B',
  factorB_l1:'水平 B1',
  factorB_l2:'水平 B2',
  cell_A1B1:'',
  cell_A1B2:'',
  cell_A2B1:'',
  cell_A2B2:'',
  intervention_post_count:4,
  // Stage 5: Observation & Scales
  primary_scale_id:'job_likert_22',
  customScales:[],
  use_supplemental_4:false,
  eval_interval:3,
  // Stage 6: Reproducibility & Models
  seed:42,
  network_seed:42,
  save_prompts:true,
  model_override_mode:'inherit', // 'inherit' | 'custom'
  simulation_model:'deepseek/deepseek-v4.1-flash',
  synthesis_model:'openai/gpt-6-luna',
  assessment_model:'deepseek/deepseek-v4.1-flash',
  // Stage 3b: Digital Platform Environment & Cues (SOCIUS Platform Lab)
  platformEnv:defaultPlatformEnv(),
  // Stage 6b: Lightweight Experiment Harness reservation (budget & multi-seed)
  harness:{
   max_llm_calls:2000,
   max_estimated_usd:null,
   seeds:[42],
   input_audit_enabled:true
  },
  // Provenance & Assistant history
  provenance:{
   paradigm:'system',n_users:'system',n_influencers:'system',follow_probability:'system',
   recommendation:'system',recommendation_count:'system',n_steps:'system',
   primary_scale_id:'system',eval_interval:'system',seed:'system'
  },
  previousValues:{},
  undoStack:[],
  chatLog:[
   {
    role:'assistant',
    kind:'welcome',
    text:'您好！我是 SOCIUS 实验设计协同助手（当前运行于本地结构化解析模式，不调用外部付费 API）。您可以直接用自然语言描述您的研究想法、目标人群或对比条件，也可点击下方示范对话体验协同流程，或在中间画布直接编辑。'
   }
  ]
 }
 return normalizeProject({...base,...overrides})
}

export function normalizeProject(p){
 if(!p||typeof p!=='object')return createBlankProject(1)
 p.provenance=p.provenance||{}
 p.previousValues=p.previousValues||{}
 p.undoStack=p.undoStack||[]
 p.chatLog=Array.isArray(p.chatLog)&&p.chatLog.length?p.chatLog:[
  {role:'assistant',kind:'welcome',text:'已载入研究项目。您可以继续在中间工作区调整研究设计，或通过自然语言补充实验条件。'}
 ]
 p.n_users=Math.max(8,Math.min(100,Number(p.n_users)||30))
 p.n_influencers=Math.max(0,Math.min(p.n_users,Number(p.n_influencers)??2))
 p.n_steps=Math.max(4,Math.min(24,Number(p.n_steps)||12))
 p.early_step=Math.max(1,Math.min(p.n_steps-1,Number(p.early_step)||4))
 p.late_step=Math.max(p.early_step+1,Math.min(p.n_steps,Number(p.late_step)||Math.min(p.n_steps,p.early_step+4)))
 p.intervention_step=Math.max(1,Math.min(p.n_steps,Number(p.intervention_step)||4))
 p.eval_interval=Math.max(1,Math.min(p.n_steps,Number(p.eval_interval)||3))
 if(!p.platformEnv||typeof p.platformEnv!=='object'){
  const seedLines=(p.seed_posts_text||'').split('\n').map(x=>x.trim()).filter(Boolean)
  const stimuli=seedLines.length
   ? seedLines.map((txt,i)=>({
      post_id:`stim_${String(i+1).padStart(2,'0')}`,
      author_id:`seed_u${i+1}`,
      author_name:i===0?'社区发起者':`社区成员 ${i+1}`,
      author_role:i===0?'意见领袖':'普通用户',
      verified_badge:i===0,
      text:txt,
      topic:p.topic||'公共讨论',
      likes:18+i*15,reposts:5+i*6,comment_count:0,created_step:0,
      modality:'text',image_caption:'',fact_check_label:'',
      is_intervention:false,inject_step:0,comments:[]
     }))
   : defaultPlatformEnv().stimuli
  if(p.stimulus_text?.trim()&&seedLines.length){
   stimuli.push({
    post_id:'stim_intervention',
    author_id:'official_notice',
    author_name:'实验干预发布方',
    author_role:'官方机构',
    verified_badge:true,
    text:p.stimulus_text.trim(),
    topic:p.topic||'实验干预',
    likes:64,reposts:28,comment_count:0,
    created_step:p.paradigm==='timing_3arm'?p.early_step:p.intervention_step,
    modality:'text',image_caption:'',
    fact_check_label:`干预材料 · T${p.paradigm==='timing_3arm'?p.early_step:p.intervention_step}`,
    is_intervention:true,
    inject_step:p.paradigm==='timing_3arm'?p.early_step:p.intervention_step,
    comments:[]
   })
  }
  p.platformEnv=defaultPlatformEnv({
   ranking_mode:p.recommendation==='llm'?'llm':'baseline',
   allowed_actions:p.enable_agent_interaction===false?[]:[...ALL_PLATFORM_ACTIONS],
   stimuli
  })
 }else{
  p.platformEnv=defaultPlatformEnv(p.platformEnv)
 }
 if(!p.harness||typeof p.harness!=='object'){
  p.harness={max_llm_calls:2000,max_estimated_usd:null,seeds:[p.seed||42],input_audit_enabled:true}
 }
 if(!p.manipulatedVariable){
  p.manipulatedVariable=p.paradigm==='platform_cue'?'show_likes':(p.paradigm==='exploratory'?'none':'intervention_post')
 }
 // Hydrate decoupled scenario, customFlow, factors, conditions, allocation & temporal dimensions
 const fallbackDim=buildDefaultDesignDimensions(p.paradigm||'platform_cue',p)
 if(!p.scenario||!SCENARIOS.some(s=>s.id===p.scenario)){
  p.scenario=fallbackDim.scenario
 }
 if(!Array.isArray(p.customFlow)||!p.customFlow.length){
  p.customFlow=defaultFlowForScenario(p.scenario)
 }
 if(!p.conditionMode){
  p.conditionMode=fallbackDim.conditionMode
 }
 if(!p.allocationMode){
  p.allocationMode=fallbackDim.allocationMode
 }
 if(!Array.isArray(p.factors)){
  p.factors=fallbackDim.factors
 }
 if(!Array.isArray(p.conditions)||!p.conditions.length){
  p.conditions=fallbackDim.conditions
 }
 if(!p.temporal||typeof p.temporal!=='object'){
  p.temporal=fallbackDim.temporal
 }
 if(!p.interactionConfig||typeof p.interactionConfig!=='object'){
  p.interactionConfig={partnerRole:'同伴支持者',groupSize:2,rules:'围绕既定情境开展多轮结构化回复，保持自然交流语气',turns:6}
 }
 if(p.researchIdea==null)p.researchIdea=''
 if(p.researchPurpose==null)p.researchPurpose=''
 if(p.theoryBasis==null)p.theoryBasis=''
 return p
}

export function cloneCaseAsProject(caseId,samplePools=[],seq=1){
 if(caseId==='employment'){
  const cfps=(samplePools||[]).find(p=>p.id==='cfps_youth')
  const picked=(cfps?.people||[]).slice(0,50)
  return createBlankProject(seq,{
   title:'青年求职困境与社会支持 · 复现与扩展草稿',
   status:'ready',
   templateOrigin:'employment',
   topic:'青年求职压力、归因情境与在线社区社会支持互动',
   question:'面对不同求职困境归因（技能准备不足 vs 外部岗位竞争），在线社区的信息策略支持与情感共鸣支持如何影响求职困境青年的焦虑与自我效能感演化？',
   hypothesis:'在技能准备不足情境下，信息策略支持更能缓解求职焦虑并提升自我效能；在岗位竞争情境下，情感共鸣支持对维持求助意愿更有效。',
   paradigm:'factorial_2x2',
   cohortSource:'pool_cfps',
   people:picked.length?picked.map(u=>({
    user_id:u.user_id,name:u.name,role:u.role||'普通青年',profile:u.profile||'',
    source_id:'cfps_youth',initial_item_scores:u.initial_item_scores||{},
    demographic:{...(u.demographic||{}),age:Number(String(u.age??'').match(/\d+/)?.[0])||24}
   })):null,
   peopleSource:'中国青年人口（CFPS 2022 衍生 · 前 50 名分层样本）',
   n_users:50,
   n_influencers:2,
   age_min:18,
   age_max:35,
   assessment_target_only:true,
   follow_probability:0.2,
   n_friend_pairs:2,
   recommendation:'baseline',
   recommendation_count:4,
   n_steps:12,
   factorA_name:'求职困境情境',
   factorA_l1:'技能准备不足 (J01)',
   factorA_l2:'外部岗位竞争 (J02)',
   factorB_name:'社区支持类型',
   factorB_l1:'信息策略支持 (INFO)',
   factorB_l2:'情感共鸣支持 (EMO)',
   cell_A1B1:'定向推送针对技能缺口拆解、简历修改与岗位匹配策略的实操建议帖。',
   cell_A1B2:'定向推送理解技能成长周期、接纳阶段性挫败的同伴共鸣与鼓励帖。',
   cell_A2B1:'定向推送行业供需分析、跨赛道投递策略与面试结构化准备经验帖。',
   cell_A2B2:'定向推送缓解同辈竞争焦虑、反对唯结果论的群体情感支持讨论帖。',
   intervention_post_count:4,
   seed_posts_text:'秋招投递已经三周了，看到身边同学陆续拿到面试，心里还是有些发慌。\n大家在准备跨专业求职时，是先补项目经历还是先海投试试市场反馈？\n最近社区里不少分享求职复盘的帖子很实在，至少让人知道不是自己一个人在扛。',
   primary_scale_id:'job_likert_22',
   use_supplemental_4:false,
   eval_interval:3,
   seed:101,
   network_seed:101,
   provenance:{
    paradigm:'template',topic:'template',question:'template',hypothesis:'template',
    cohortSource:'template',n_users:'template',assessment_target_only:'template',
    primary_scale_id:'template',eval_interval:'template',n_steps:'template',seed:'template'
   },
   chatLog:[
    {role:'assistant',kind:'info',text:'已从「青年求职困境与社会支持 · 2×2 因子实验」复制独立研究草稿。所有实验因素、CFPS 青年样本与就业心态量表均已按该案例隔离配置，不会混入江西案例材料。您可以自由修改任意条件。'}
   ]
  })
 }
 // Default: Jiangxi timing template
 const jx=(samplePools||[]).find(p=>p.id==='jiangxi_anon')
 const picked=(jx?.people||[]).slice(0,50)
 return createBlankProject(seq,{
  title:'公共事件官方通报时机 · 复现与扩展草稿',
  status:'ready',
  templateOrigin:'jiangxi',
  topic:'公共事件网络讨论中的核查信息介入时机与来源引用演化',
  question:'在多智能体社区讨论中，官方核查通报在早期（T4）或晚期（T8）介入，相比无通报对照如何影响成员的信息接触、来源引用（EVID）与转发传播？',
  hypothesis:'共享干预前历史的前提下，早通报组（T4）相比晚通报组（T8）与无通报组能够更早建立可追溯来源引用，并改变后续二次转发路径。',
  paradigm:'timing_3arm',
  cohortSource:'pool_jiangxi',
  people:picked.length?picked.map(u=>({
   user_id:u.user_id,name:u.name,role:u.role||'普通用户',profile:u.profile||'',
   source_id:'jiangxi_anon',initial_item_scores:u.initial_item_scores||{},
   demographic:{...(u.demographic||{}),age:Number(String(u.age??'').match(/\d+/)?.[0])||28}
  })):null,
  peopleSource:'公共事件参与者（微博行为脱敏 · 50 名）',
  n_users:50,
  n_influencers:2,
  age_min:18,
  age_max:45,
  assessment_target_only:false,
  follow_probability:0.2,
  n_friend_pairs:2,
  recommendation:'baseline',
  recommendation_count:1,
  n_steps:12,
  early_step:4,
  late_step:8,
  require_read:false,
  seed_posts_text:'网传某地女孩赴港看演唱会后全家低保被取消，目前只看到家属求助转述，有人见过正式核查结论吗？\n把动态监测预警直接写成已经停保，中间缺少正式出处，转发前建议先看原始说明。\n资助家庭成员的文化消费边界与资格复核程序，应该分开讨论，也不该曝光当事人隐私。',
  stimulus_text:'关于网传赴港观看演唱会后全家低保被取消一事，此次行程触发了动态监测预警，社区已作政策宣讲与提醒。家属因担心待遇受影响而发帖求助，目前家庭实际经济情况仍在按程序核查中，将依规处置。',
  primary_scale_id:'dibao_likert_13',
  use_supplemental_4:true,
  eval_interval:4,
  seed:42,
  network_seed:42,
  provenance:{
   paradigm:'template',topic:'template',question:'template',hypothesis:'template',
   cohortSource:'template',n_users:'template',early_step:'template',late_step:'template',
   primary_scale_id:'template',use_supplemental_4:'template',n_steps:'template',seed:'template'
  },
  chatLog:[
   {role:'assistant',kind:'info',text:'已从「江西公共事件 · 官方通报时机实验」复制独立研究草稿（无通报 / T4 早通报 / T8 晚通报三组配对，共享前缀历史）。原历史归档保持只读不变，您可以在此基础上修改通报文本、介入时点或推荐权重。'}
  ]
 })
}

export function migrateLegacyEntry(entry,idx=1){
 const c=entry?.c||{}
 return createBlankProject(idx,{
  id:entry.id||('proj_legacy_'+idx),
  title:c.title||`迁移实验草稿 ${idx}`,
  createdAt:entry.created||new Date().toISOString(),
  updatedAt:entry.created||new Date().toISOString(),
  status:'previewed',
  topic:c.title||'',
  question:c.rq||'',
  hypothesis:c.h1||'',
  paradigm:c.paradigm==='factorial_2x2'?'factorial_2x2':'timing_3arm',
  n_users:c.n||30,
  n_influencers:c.leaders??2,
  n_steps:c.steps||12,
  early_step:c.early||4,
  late_step:c.late||8,
  seed_posts_text:c.first||'',
  stimulus_text:c.notice||'',
  seed:c.seed||42,
  people:c.people||null,
  peopleSource:c.peopleSource||'',
  cohortMeta:c.cohortMeta||null
 })
}

export function getMeasurementSteps(proj){
 const T=proj.n_steps||12
 if(proj.paradigm==='timing_3arm'){
  return schedule({steps:T,early:proj.early_step||4,late:proj.late_step||8})
 }
 const iv=Math.max(1,Number(proj.eval_interval)||3)
 const steps=new Set([0,T])
 for(let t=iv;t<=T;t+=iv)steps.add(t)
 if(proj.paradigm==='single_factor'&&proj.intervention_step){
  steps.add(Math.max(0,proj.intervention_step-1))
  steps.add(Math.min(T,proj.intervention_step))
 }
 return [...steps].sort((a,b)=>a-b)
}

export function estimateProjectResources(proj){
 const pObj=PARADIGMS.find(x=>x.id===proj.paradigm)||PARADIGMS[1]
 const activeConds=(proj.conditions||[]).filter(c=>c.enabled!==false)
 const arms=Math.max(1,activeConds.length||pObj.armsCount)
 const armsLabel=activeConds.length?`共 ${activeConds.length} 个启用条件`:pObj.armsLabel
 const n=proj.n_users||30
 const T=proj.scenario==='individual'?1:(proj.n_steps||12)
 const mSteps=getMeasurementSteps(proj)
 const targetN=proj.assessment_target_only?Math.max(4,Math.round(n*0.25)):n
 // Shared prefix optimization for timing_3arm
 const effectiveArmSteps=proj.paradigm==='timing_3arm'&&arms===3
  ? (T + (T - Math.max(0,(proj.early_step||4)-1)) + (T - Math.max(0,(proj.late_step||8)-1)))
  : (T * arms)
 const decisions=n*effectiveArmSteps
 const llmRecs=proj.scenario!=='individual'&&proj.recommendation==='llm'?n*effectiveArmSteps:0
 const shortMem=proj.scenario==='individual'?0:n*effectiveArmSteps
 const longMem=proj.scenario==='individual'?0:n*Math.floor(effectiveArmSteps/Math.max(1,proj.memory_interval||3))
 const scaleCalls=targetN*mSteps.length*arms*(proj.use_supplemental_4?2:1)
 return {
  arms,
  armsLabel,
  measurementSteps:mSteps,
  targetN,
  decisions,
  llmRecs,
  memories:shortMem+longMem,
  assessments:scaleCalls,
  totalCalls:decisions+llmRecs+shortMem+longMem+scaleCalls
 }
}

export function auditExperimentDesign(proj,samplePools=[]){
 const issues=[] // {level:'conflict'|'missing'|'tip', stage:number, text:string}
 const pendingFields=Object.entries(proj.provenance||{}).filter(([,v])=>v==='assistant_pending').map(([k])=>k)
 const env=proj.platformEnv||defaultPlatformEnv()
 const cues=env.cues||{}
 const stimuli=env.stimuli||[]
 const regularPosts=stimuli.filter(x=>!x.is_intervention&&String(x.text||'').trim())
 const interPosts=stimuli.filter(x=>x.is_intervention&&String(x.text||'').trim())

 if(!regularPosts.length&&!proj.seed_posts_text?.trim()){
  issues.push({level:'missing',stage:2,text:'尚未配置初始社区帖子：建议在「数字平台环境」中至少添加 1–3 条贴近真实语境的讨论帖。'})
 }
 if(proj.paradigm==='timing_3arm'){
  if(proj.early_step>=proj.late_step)issues.push({level:'conflict',stage:3,text:`早干预轮次（T${proj.early_step}）必须早于晚干预轮次（T${proj.late_step}）。请调整两组投放时间点。`})
  if(proj.late_step>proj.n_steps)issues.push({level:'conflict',stage:3,text:`晚干预轮次（T${proj.late_step}）超出总互动轮次（T${proj.n_steps}）。`})
  if(!proj.stimulus_text?.trim()&&!interPosts.length)issues.push({level:'missing',stage:3,text:'干预时机配对实验需要提供待投放的干预信息正文。'})
 }
 if(proj.paradigm==='single_factor'&&!proj.stimulus_text?.trim()&&!interPosts.length){
  issues.push({level:'missing',stage:3,text:'单因素干预对照尚未设置实验组的干预材料。如需改为比较平台界面线索（如点赞可见性），可在第 1 步或第 3 步切换实验类型。'})
 }
 if(proj.paradigm==='factorial_2x2'){
  const cells=[proj.cell_A1B1,proj.cell_A1B2,proj.cell_A2B1,proj.cell_A2B2]
  if(cells.some(c=>!c?.trim()))issues.push({level:'missing',stage:3,text:'2×2 双因素实验还有部分实验单元未填写刺激说明。'})
 }
 // Stimulus leak check: intervention text appearing inside T0 background posts
 const intSample=(proj.stimulus_text||interPosts[0]?.text||'').trim().slice(0,18)
 if(intSample.length>=12&&regularPosts.some(p=>String(p.text||'').includes(intSample))){
  issues.push({level:'conflict',stage:2,text:'检测到干预材料文本已出现在初始背景帖中，可能导致对照组提前接触干预内容。建议将干预正文移至定时干预帖。'})
 }
 // Visual-only cue vs backend execution check
 const visualOnlyHidden=[]
 if(cues.show_reposts===false)visualOnlyHidden.push('转发数')
 if(cues.show_comments===false)visualOnlyHidden.push('评论数')
 if(cues.show_comment_thread===false)visualOnlyHidden.push('评论区')
 if(visualOnlyHidden.length){
  issues.push({level:'tip',stage:2,text:`「${visualOnlyHidden.join('、')}」隐藏当前仅改变界面预览，尚未过滤出模型输入。如需后端真实生效的线索对照，建议以「点赞数量可见性」作为实验变量。`})
 }
 if(stimuli.some(p=>p.modality==='image_text')){
  issues.push({level:'tip',stage:2,text:'方案中包含图文卡片，当前后端仅发送纯文本内容，图片不会传入模型。建议确保关键实验信息同时体现在帖子文字中。'})
 }
 // Cohort size vs pool check
 if(proj.cohortSource==='pool_jiangxi'&&proj.n_users>50){
  issues.push({level:'conflict',stage:1,text:`公共事件脱敏样本池当前共 50 人，已选样本量（${proj.n_users}）超出上限，请调至 50 人以内或更换样本池。`})
 }
 // Topic vs Scale alignment check
 const topicAll=(proj.topic+' '+proj.question).toLowerCase()
 if(/(就业|求职|职场|失业|秋招|工作|焦虑)/.test(topicAll)&&proj.primary_scale_id==='dibao_likert_13'){
  issues.push({level:'tip',stage:4,text:'研究议题涉及就业或职场压力，但当前主量表为公共议题量表。建议在第 5 步核对是否切换为就业心态量表或上传自定义量表。'})
 }
 if(/(通报|辟谣|谣言|转发|未证实|低保|公共事件|核查)/.test(topicAll)&&proj.primary_scale_id==='job_likert_22'){
  issues.push({level:'tip',stage:4,text:'研究议题涉及公共讨论或信息核查，当前主量表为就业量表。建议切换为公共议题量表（并可叠加 4 题信息核查行为编码），或上传您自己的量表。'})
 }
 const weightsSum=(+proj.popularity_weight||0)+(+proj.recency_weight||0)+(+proj.interest_weight||0)+(+proj.social_weight||0)
 if(proj.recommendation==='baseline'&&weightsSum<=0){
  issues.push({level:'conflict',stage:2,text:'推荐排序的四项权重之和不能为 0，请至少保留一项大于 0 的权重。'})
 }
 if((proj.harness?.seeds||[proj.seed]).length<=1){
  issues.push({level:'tip',stage:5,text:'当前仅配置了单个随机种子，单次模拟结果可能受随机波动影响；正式实验时建议在高级设置中添加多个随机种子评估稳定性。'})
 }

 const conflicts=issues.filter(x=>x.level==='conflict')
 const missing=issues.filter(x=>x.level==='missing')
 const ready=conflicts.length===0&&missing.length===0
 return {issues,conflicts,missing,pendingFields,ready}
}

// 1-to-1 Python socialsim config.json compiler
export function compilePythonConfig(proj,runtime=DEFAULT_RUNTIME){
 const useUnified=runtime.unifiedMode&&proj.model_override_mode==='inherit'
 const simModel=proj.model_override_mode==='custom'?proj.simulation_model:(useUnified?runtime.unifiedModel:runtime.simulationModel)
 const synModel=proj.model_override_mode==='custom'?proj.synthesis_model:(useUnified?runtime.unifiedModel:runtime.synthesisModel)
 const assModel=proj.model_override_mode==='custom'?proj.assessment_model:(useUnified?runtime.unifiedModel:runtime.assessmentModel)
 const custom=selectedScale(proj)
 const scalePath=(custom?proj.cohortSource==='pool_jiangxi':proj.primary_scale_id==='dibao_likert_13')?'metrics/dibao_likert_with_demographic.json':'metrics/job_likert_with_demographic.json'
 const seedPosts=(proj.seed_posts_text||'').split('\n').map(x=>x.trim()).filter(Boolean)
 const mSteps=getMeasurementSteps(proj)

 const engineConfig={
  run_id:proj.id,
  base_url:runtime.baseUrl,
  synthesis_model:synModel,
  simulation_model:simModel,
  assessment_model:assModel||null,
  temperature:runtime.temperature,
  max_tokens:runtime.maxTokens,
  concurrency:runtime.concurrency,
  timeout:runtime.timeout,
  retries:2,
  save_prompts:Boolean(proj.save_prompts),
  n_users:proj.n_users,
  n_influencers:proj.n_influencers,
  n_posts:seedPosts.length||4,
  age_min:proj.age_min,
  age_max:proj.age_max,
  profile_chars:450,
  topic:proj.topic||proj.title,
  seed:proj.seed,
  network_seed:proj.network_seed||proj.seed,
  network_initialization:'original',
  follow_probability:Number(proj.follow_probability),
  n_friend_pairs:Number(proj.n_friend_pairs),
  enable_agent_interaction:Boolean(proj.enable_agent_interaction),
  enable_relation_updates:Boolean(proj.enable_relation_updates),
  show_likes:Boolean(proj.platformEnv?.cues?.show_likes??true),
  n_steps:proj.n_steps,
  memory_interval:proj.memory_interval,
  eval_interval:proj.eval_interval,
  short_memory_chars:proj.short_memory_chars||1200,
  long_memory_chars:proj.long_memory_chars||1800,
  recommendation:proj.recommendation,
  recommendation_count:proj.recommendation_count,
  candidate_count:proj.candidate_count,
  popularity_weight:Number(proj.popularity_weight),
  recency_weight:Number(proj.recency_weight),
  interest_weight:Number(proj.interest_weight),
  social_weight:Number(proj.social_weight),
  assessment_target_only:Boolean(proj.assessment_target_only),
  scale_path:scalePath,
  assessment_scale_path:custom?'assessment-scale.json':scalePath,
  supplemental_scale_path:proj.use_supplemental_4?'metrics/jiangxi_announcement.json':null,
  users_path:proj.cohortSource==='pool_cfps'?'data/case1_employment/factorial/full/agents_J01.jsonl':proj.cohortSource==='pool_jiangxi'?'data/case2_jiangxi/users.jsonl':null,
  factorial_condition:proj.paradigm==='factorial_2x2'?`${proj.factorA_name} × ${proj.factorB_name}`:null,
  intervention_post_count:proj.paradigm==='factorial_2x2'?Number(proj.intervention_post_count||4):0,
  socius_experiment_protocol:{
   schema_version:'socius-design-2.2',
   title:proj.title,
   scenario:proj.scenario||'sequential',
   research_purpose:proj.researchPurpose||null,
   research_idea:proj.researchIdea||null,
   theory_basis:proj.theoryBasis||null,
   paradigm:proj.paradigm,
   research_question:proj.question||null,
   hypothesis:proj.hypothesis||null,
   cohort_provenance:proj.cohortMeta||{source:proj.cohortSource,label:proj.peopleSource||proj.cohortSource,n_users:proj.n_users},
   platform_environment:proj.platformEnv||defaultPlatformEnv(),
   universal_representation:buildUniversalRepresentation(proj),
   experiment_harness:{
    schema_version:'socius-harness/v0.1',
    seeds:proj.harness?.seeds||[proj.seed||42],
    budget_guard:{max_llm_calls:proj.harness?.max_llm_calls||2000,max_estimated_usd:proj.harness?.max_estimated_usd??null},
    input_audit_enabled:proj.harness?.input_audit_enabled!==false
   },
   measurement_steps:mSteps,
   ...(custom?{assessment_bank:assessmentBank(custom)}:{}),
   seed_posts:seedPosts,
   conditions:(proj.conditions||[]).filter(c=>c.enabled!==false).map(c=>({
    arm:c.id,
    label:c.label,
    factor_values:c.factorValues||{},
    inject_step:c.injectStep??null,
    stimulus:c.stimulus||'',
    overrides:c.overrides||{}
   }))
  }
 }
 return JSON.stringify(engineConfig,null,2)
}

// CLI-strict single-run engine config (strips non-CLI protocol & supplemental keys so python3 -m socialsim accepts it)
export function compileCliEngineConfig(proj,runtime=DEFAULT_RUNTIME){
 const {socius_experiment_protocol:_protocol,supplemental_scale_path:_supp,...config}=JSON.parse(compilePythonConfig(proj,runtime))
 return JSON.stringify(config,null,2)
}

// Keep the study protocol alongside, but outside, the CLI's strict config schema.
export function scaleBundle(proj,runtime=DEFAULT_RUNTIME){
 const {socius_experiment_protocol:protocol,supplemental_scale_path,...config}=JSON.parse(compilePythonConfig(proj,runtime))
 if(!protocol.assessment_bank)throw Error('请先选择自定义量表。')
 const {assessment_bank,...plan}=protocol
 return {
  'engine-config.json':JSON.stringify(config,null,2),
  [config.assessment_scale_path]:JSON.stringify(assessment_bank,null,2),
  'protocol.json':JSON.stringify({...plan,supplemental_scale_path,assessment_scale_path:config.assessment_scale_path},null,2),
  '研究方案.md':buildResearchProtocolMd(proj,runtime),
  '使用说明.txt':[
   '将压缩包解压到独立目录。正式运行前，请将 engine-config.json 中的 assessment_scale_path 指向同包的 assessment-scale.json，或在解压目录下运行并将其他相对路径改为有效路径。',
   'scale_path 用于初始化人口，assessment_scale_path 用于后续施测。请确认人口文件和初始化量表匹配，另行准备样本、模型和运行环境。',
   '单次运行配置按 eval_interval 施测，包含初测和最后一步。protocol.json 另存实验组别、刺激材料、附加测量时间点及补充题安排，这些需要对应的实验运行器执行。'
  ].join('\n')
 }
}

export function buildResearchProtocolMd(proj,runtime=DEFAULT_RUNTIME){
 const sc=getScenarioMeta(proj.scenario)
 const est=estimateProjectResources(proj)
 const custom=selectedScale(proj)
 const scaleName=custom?custom.title+'（自定义，'+custom.items.length+' 题）':proj.primary_scale_id==='dibao_likert_13'?'公共议题、社会分配与网络互动主量表（13 题）':'青年就业、工作压力与经济心态量表（22 题）'
 const activeConds=(proj.conditions||[]).filter(c=>c.enabled!==false)
 return `# SOCIUS 实验研究方案：${proj.title}

## 1. 研究构想与实验场景
- **研究议题**：${proj.topic||proj.researchIdea||'（未填写）'}
- **实验场景**：${sc.name}（${sc.en}）
- **核心流程**：${(proj.customFlow||sc.defaultFlow).map(x=>x.label).join(' → ')}
- **研究问题（选填）**：${proj.question||'（研究者未预设，按自有方案执行）'}
- **理论依据 / 工作假设（选填）**：${proj.hypothesis||proj.theoryBasis||'（未预设）'}

## 2. 研究对象与分配方式
- **人口样本来源**：${proj.peopleSource||proj.cohortSource}
- **样本规模**：N = ${proj.n_users}（年龄范围 ${proj.age_min}–${proj.age_max} 岁${sc.id==='individual'?'':`，意见领袖 ${proj.n_influencers} 人`}）
- **分配与测评范围**：${proj.allocationMode||'parallel_twin'}；${proj.assessment_target_only?'仅对目标子群体施测':'全员独立施测'}

## 3. 实验环境与互动机制
- **社交网络**：${sc.id==='individual'?'独立暴露（不启用成员间社交网络）':`初始关注密度 p = ${proj.follow_probability}，互关朋友对 = ${proj.n_friend_pairs}，允许动态调整关注 = ${proj.enable_relation_updates}`}
- **信息呈现与推荐**：${sc.id==='individual'?'直接独立呈现刺激材料':`${proj.recommendation==='llm'?'大模型语义重排':'多因素加权推荐'}（每轮推送 ${proj.recommendation_count} 条；点赞数量可见性 = ${proj.platformEnv?.cues?.show_likes!==false?'显示':'隐藏'}）`}

## 4. 实验条件与时间结构
- **启用条件数**：共 ${activeConds.length} 个条件（${activeConds.map(c=>c.label).join(' / ')}）
- **互动轮次**：${sc.id==='individual'?'单次独立刺激':`T0 – T${proj.n_steps}`}

## 5. 观察指标与测量日程
- **主测量工具**：${scaleName}
- **行为编码补充题**：${proj.use_supplemental_4?'启用 4 题核查与来源引用编码（FACT / WAIT / EVID / ATTACK）':'未启用'}
- **施测时间点**：${est.measurementSteps.map(t=>'T'+t).join(' · ')}（证据不足严格记为 \`null\`，不作插补）

## 6. 复现参数与资源估算
- **随机种子**：模拟种子 \`seed=${proj.seed}\` · 多种子清单 \`${(proj.harness?.seeds||[proj.seed]).join(', ')}\`
- **模型配置**：服务地址 \`${runtime.baseUrl}\` · 模拟决策/记忆 \`${proj.model_override_mode==='custom'?proj.simulation_model:runtime.simulationModel}\`
- **预估模型调用规模**：行为决策 ${est.decisions.toLocaleString()} + 记忆反思 ${est.memories.toLocaleString()} + 独立测评 ${est.assessments.toLocaleString()}${est.llmRecs?` + 语义推荐 ${est.llmRecs.toLocaleString()}`:''} = **约 ${est.totalCalls.toLocaleString()} 次**
`
}

// Adapter to preview topology & timeline structure in Studio (explicitly rule-based structural preview)
export function toStudioPreviewConfig(proj,samplePools=[]){
 const n=Math.max(8,Math.min(50,Number(proj.n_users)||30))
 const steps=Math.max(4,Math.min(24,Number(proj.n_steps)||12))
 const early=Math.max(2,Math.min(steps-2,Number(proj.early_step||proj.intervention_step)||3))
 const late=Math.max(early+1,Math.min(steps-1,Number(proj.late_step)||Math.min(steps-1,early+3)))
 const seeds=(proj.seed_posts_text||'').split('\n').map(x=>x.trim()).filter(Boolean)
 const firstPost=seeds[0]||`围绕「${proj.topic||proj.title}」的初始社区讨论帖（结构预演占位文本）。`
 const noticeText=proj.paradigm==='factorial_2x2'
  ? (proj.cell_A1B1||`【${proj.factorA_l1} × ${proj.factorB_l1}】实验刺激材料结构预演。`)
  : (proj.stimulus_text||`围绕「${proj.topic||proj.title}」的实验干预材料结构预演。`)

 let people=proj.people
 if(!people?.length){
  const poolId=proj.cohortSource==='pool_jiangxi'?'jiangxi_anon':'cfps_youth'
  const pool=(samplePools||[]).find(p=>p.id===poolId)
  if(pool?.people?.length){
   people=pool.people.slice(0,n).map(u=>({
    user_id:u.user_id,name:u.name,role:u.role||'成员',profile:u.profile||'数字人口样本画像',
    demographic:{age:Number(String(u.age??'').match(/\d+/)?.[0])||25}
   }))
  }
 }
 if(people?.length){
  people=people.slice(0,n).map((u,i)=>({
   name:u.name||`成员 ${i+1}`,
   role:u.role||'成员',
   profile:u.profile||'数字人口样本画像',
   demographic:{age:Math.max(18,Math.min(100,Number(u.demographic?.age)||25))}
  }))
 }
 return {
  title:proj.title+'（本地结构预演）',
  customPreview:true,
  paradigm:proj.paradigm||'single_factor',
  topic:proj.topic||proj.title,
  interventionStep:Math.max(1,Math.min(steps-1,Number(proj.intervention_step)||early)),
  enableRelationUpdates:Boolean(proj.enable_relation_updates),
  n:people?.length?people.length:n,
  leaders:Math.max(0,Math.min(people?.length||n,Number(proj.n_influencers)??2)),
  degree:Math.max(1,Math.min(5,Math.round((proj.follow_probability||0.2)*12))),
  steps,
  early,
  late,
  reach:100,
  seed:Number(proj.seed)||42,
  first:firstPost.slice(0,450),
  notice:noticeText.slice(0,600),
  ...(people?.length>=8?{people}:{}),
  ...(seeds.length?{posts:seeds.slice(0,50)}:{})
 }
}

// Marked Demonstration Dialogues (diverse scenarios, local rule demo, never disguised as live LLM)
export const DEMO_DIALOGUES=[
 {
  id:'news_credibility',
  badge:'独立刺激',
  title:'新闻事实核查标签与 AI 身份披露对可信度判断的影响',
  userPrompt:'我想研究不同的事实核查标签和 AI 生成标注，是否会影响读者对一条健康新闻的可信度判断，不需要成员之间互相讨论。',
  explanation:'推荐「独立刺激与反应」场景，跳过不必要的社交网络与推荐配置。'
 },
 {
  id:'likes_repost',
  badge:'连续信息流',
  title:'点赞数量可见性对未经证实信息转发意愿的影响',
  userPrompt:'我想研究社交媒体上的点赞数量是否会影响用户对未经证实信息的转发意愿，希望比较显示和隐藏点赞数量两种情况。',
  explanation:'推荐「连续信息接触」场景，配置显示/隐藏点赞数对照与控制变量清单。'
 },
 {
  id:'social_support',
  badge:'受控互动',
  title:'信息支持与情感支持对求职受挫青年的作用比较',
  userPrompt:'我希望比较信息支持与情感支持两种不同类型的社会支持，在多轮交流中如何影响36名18到30岁求职受挫青年的焦虑与自我效能。',
  explanation:'推荐「受控社会互动」场景与青年人口样本、就业心态量表。'
 },
 {
  id:'rumor_timing',
  badge:'社区演化',
  title:'官方通报发布时机对网络讨论演化的影响',
  userPrompt:'我希望观察官方通报的发布时间如何影响网络讨论的演化：50名公共事件参与者，12个时间步，对比无通报、第4步早通报和第8步晚通报三组。',
  explanation:'推荐「动态社区演化」场景，复用完整社交网络、推荐分发与时序干预。'
 }
]

// Contextual Q&A grounded in the researcher's CURRENT active project configuration
export function answerContextualQuestion(rawText,proj){
 const text=(rawText||'').trim()
 const p=normalizeProject(proj)
 const cues=p.platformEnv?.cues||{}
 const isCueExp=p.paradigm==='platform_cue'||p.manipulatedVariable==='show_likes'

 if(/隐藏点赞.*推荐|推荐.*点赞|点赞.*排序/.test(text)){
  return {
   title:'隐藏点赞数量后，推荐算法还会使用点赞数吗？',
   text:`会的。当前后端引擎将「平台内部真实点赞数」与「智能体决策输入可见性」分开处理：当您将「点赞数量可见性」设为隐藏时，智能体收到的消息队列中不再包含 likes 字段，但平台帖子池仍保留真实点赞计数。因此，在您当前的「${p.recommendation==='llm'?'大模型语义重排':'多因素加权推荐'}」（热度权重 ${p.popularity_weight}）下，推荐排序仍会使用原有真实点赞数，确保实验只隔离“用户是否看见点赞”的效应，而不意外改变算法排序。如您希望同时关闭热度排序，可将热度权重调为 0 或改用时间倒序。`,
   links:[['section:2','前往平台环境核对']]
  }
 }
 if(/为什么.*对照|对照组/.test(text)){
  return {
   title:'为什么需要设置对照组？',
   text:`多智能体社区即使没有任何外部干预，帖子讨论和成员态度也会随互动轮次自然漂移。设置保持人口、初始帖子、推荐机制和社交关系完全一致的对照组${isCueExp?'（例如“显示点赞数量”组）':''}，才能将“${isCueExp?'隐藏点赞数量':'实验干预'}”带来的净变化与社区自然演化区分开来，避免把基线波动误判为实验效应。`,
   links:[['section:2','查看实验条件对照矩阵']]
  }
 }
 if(/自主浏览.*强制|强制阅读|require_read/.test(text)){
  return {
   title:'自主浏览和强制阅读有什么区别？',
   text:`在「自主浏览」下，干预信息虽然会送达成员的信息流队列，但智能体可以像真实用户一样跳过不感兴趣的内容，未浏览的内容不会进入记忆，也不能触发互动（当前项目设为：${p.require_read?'强制阅读':'自主浏览'}）。「强制阅读」则要求所有成员必须将该条干预列入已浏览（不要求认同或互动），适合在您想排除“触达率不足”干扰、单纯比较信息内容本身效果时使用。`,
   links:[['section:3','前往干预阅读设置']]
  }
 }
 if(/重复运行|多种子|为什么.*种子|seed/.test(text)){
  const seeds=p.harness?.seeds||[p.seed||42]
  return {
   title:'我的实验为什么需要重复运行？',
   text:`大模型生成与社区互动顺序都带有一定随机性，单次运行（当前已配置 ${seeds.length} 个随机种子：${seeds.join(', ')}）看到的组间差异可能混杂偶然波动。在相同实验条件下使用多个不同随机种子重复运行，可以检验核心结论是否稳健，并识别不确定性区间。`,
   links:[['section:5','前往复现与高级设置']]
  }
 }
 return null
}

// Honest Local Natural-Language Research Intent Extractor & Clarifier
export function processAssistantTurn(rawText,proj,samplePools=[],isDemo=false){
 const text=(rawText||'').trim()
 if(!text)return {applied:[],questions:[],reply:'请输入您的研究设想、目标人群或实验对比条件。'}

 const snapshot={}
 const proposals={} // key -> value
 const reasons=[]

 // 1. Extract Topic
 if(/^(我想研究|我们想探索|希望模拟|研究一下|研究议题[：:])/.test(text)){
  const cleaned=text.replace(/^(我想研究|我们想探索|我们已有研究方案[:：]?|希望模拟|研究一下|研究议题[：:])/,'').split(/[，。；,.]/)[0].trim()
  if(cleaned.length>=4&&cleaned.length<=68){
   proposals.topic=cleaned
   reasons.push(`提取研究议题为「${cleaned}」`)
  }
 }

 // 2. Detect Experimental Scenario + Paradigm & Variable Manipulation
 let designBrief=null
 if(/(可信度|广告效果|AI\s*身份|身份披露|标签.*判断|单条|独立阅读|不需要.*讨论|框架.*态度|提示方式)/.test(text)){
  proposals.scenario='individual'
  proposals.conditionMode='single_factor'
  proposals.paradigm='single_factor'
  proposals.follow_probability=0
  proposals.enable_agent_interaction=false
  reasons.push('你希望观察不同材料或标签对个体判断的影响，当前研究可以从「独立刺激与反应」开始，无需构建完整的社会网络或推荐算法')
  designBrief={
   candidateIV:'信息材料 / 事实核查或 AI 身份标签（独立暴露）',
   arms:'对照组（无标签） ｜ 实验组（带标签或不同框架，可在第 4 步自由增减更多条件）',
   controlledVars:'保持一致：数字人口样本、材料主体内容与测量量表（不引入同伴互动干扰）',
   suggestedMeasures:'即时可信度判断、态度变化与分享意愿（支持自定义量表）',
   openDecisions:'待您决定：需要对比的标签水平数量、具体新闻或材料正文'
  }
 }else if(/(点赞.{0,10}(显示|隐藏|可见|影响)|隐藏点赞|点赞数量|信息流排序|选择性接触|点击行为)/.test(text)){
  proposals.scenario='sequential'
  proposals.conditionMode='single_factor'
  proposals.paradigm='platform_cue'
  proposals.manipulatedVariable='show_likes'
  reasons.push('识别到信息流呈现与点赞可见性操纵 → 推荐「连续信息接触」场景（显示 vs 隐藏点赞数量）')
  if(!proposals.topic){
   proposals.topic='点赞数量可见性对未经证实信息转发意愿的影响'
   reasons.push('梳理研究议题为「点赞数量可见性对未经证实信息转发意愿的影响」')
  }
  if(/(未经证实|谣言|转发|核查|假新闻)/.test(text)){
   proposals.primary_scale_id='dibao_likert_13'
   proposals.use_supplemental_4=true
   reasons.push('建议结合行为转发次数与「信息核查与来源引用编码（4 题）」共同观测')
  }
  designBrief={
   candidateIV:'点赞数量可见性（已接入后端引擎：隐藏时从模型输入移除 likes，保留内部真实计数）',
   arms:'对照组：显示点赞数量 ｜ 实验组：隐藏点赞数量',
   controlledVars:'保持一致：数字人口样本、初始帖子与评论、内部真实点赞数、推荐算法、初始社交关系与测量时间点',
   suggestedMeasures:'核心因变量：目标帖转发次数、实际浏览率、评论核查表达（可叠加信息核查编码题或自定义转发意愿量表）',
   openDecisions:'待您决定：目标未经证实帖的原始正文与点赞基数、样本规模及是否同时控制推荐算法的热度权重'
  }
 }else if(/(社会支持|信息支持|情感支持|人际说服|小组讨论|人智协作|多轮交流|对话)/.test(text)){
  proposals.scenario='interaction'
  proposals.conditionMode=/(2\s*[*×xX]\s*2|双因素|两因素|交叉)/.test(text)?'factorial':'single_factor'
  proposals.paradigm=proposals.conditionMode==='factorial'?'factorial_2x2':'single_factor'
  reasons.push('识别到指定对象之间的社会支持或受控交流 → 推荐「受控社会互动」场景，重点配置互动角色、规则与反馈类型')
  designBrief={
   candidateIV:'互动支持类型 / 沟通策略（如信息支持 vs 情感支持）',
   arms:'可在第 4 步按单因素或多因素自由展开实验矩阵',
   controlledVars:'保持一致：参与人群、情境背景、互动轮次与基线测量',
   suggestedMeasures:'心理状态变化（焦虑/自我效能）、求助与采纳意愿、对话内容编码',
   openDecisions:'待您决定：互动对象角色（同伴 / AI 助手）、互动轮次及是否叠加归因情境因素'
  }
 }else if(/(2\s*[*×xX]\s*2|双因素|两因素|交叉设计|交互效应)/.test(text)){
  proposals.scenario='community'
  proposals.conditionMode='factorial'
  proposals.paradigm='factorial_2x2'
  reasons.push('识别到多因素交叉结构 → 推荐「动态社区演化」并开启多因素实验矩阵')
 }else if(/(早.{0,8}晚|时机|时间点对比|三组配对|无辟谣.{0,10}早|早通报|官方通报.*演化)/.test(text)){
  proposals.scenario='community'
  proposals.conditionMode='single_factor'
  proposals.paradigm='timing_3arm'
  reasons.push('识别到公共事件讨论与介入时机比较 → 推荐「动态社区演化」场景，保留完整社交网络、推荐分发与时序干预')
 }else if(/(对照|实验组|干预组|相比|对比|vs|VS)/.test(text)){
  proposals.scenario='community'
  proposals.conditionMode='single_factor'
  proposals.paradigm='single_factor'
  reasons.push('识别到条件对比意图 → 推荐「动态社区演化」单因素对照结构')
 }else if(/(探索|自发演化|基线观察|不加干预|舆论演化|极化)/.test(text)){
  proposals.scenario='community'
  proposals.conditionMode='single'
  proposals.paradigm='exploratory'
  reasons.push('识别到群体演化观察意图 → 推荐「动态社区演化」单一情境模拟')
 }

 // 3. Sample Size, Steps, Age Range, Timing
 const mUsers=text.match(/(?<!\d)(\d{1,3})\s*(?:名|个(?=青年|用户|参与者|智能体|样本|受访|人)|位|人)(?:青年|用户|参与者|智能体|样本|受访)?/)
 if(mUsers){
  const n=Math.max(8,Math.min(100,Number(mUsers[1])))
  proposals.n_users=n
  reasons.push(`样本规模设为 N=${n}`)
 }
 const mSteps=text.match(/(?:跑|运行|模拟|演化|共|持续|步数[为设到改成至：:\s]*|^|[，,。；])\s*(\d{1,2})\s*个?(?:时间步|步|轮|周期)/)
 if(mSteps){
  const st=Math.max(4,Math.min(24,Number(mSteps[1])))
  proposals.n_steps=st
  reasons.push(`模拟总步数设为 T0–T${st}`)
 }
 const mAge=text.match(/(\d{2})\s*(?:[-~～到至])\s*(\d{2})\s*岁/)
 if(mAge){
  proposals.age_min=Math.min(+mAge[1],+mAge[2])
  proposals.age_max=Math.max(+mAge[1],+mAge[2])
  reasons.push(`年龄范围限定为 ${proposals.age_min}–${proposals.age_max} 岁`)
 }
 const mEarly=text.match(/第?\s*([1-9]\d?)(?!\d)\s*步\s*(?:早|首次|提前)/)||text.match(/早(?:期|通报|辟谣|干预)[^0-9]{0,6}[T第]?\s*([1-9]\d?)(?!\d)/)
 const mLate=text.match(/第?\s*([1-9]\d?)(?!\d)\s*步\s*(?:晚|延迟|延后)/)||text.match(/晚(?:期|通报|辟谣|干预)[^0-9]{0,6}[T第]?\s*([1-9]\d?)(?!\d)/)
 if(mEarly)proposals.early_step=Number(mEarly[1])
 if(mLate)proposals.late_step=Number(mLate[1])
 if(mEarly||mLate)reasons.push(`干预时机定位至早步 T${proposals.early_step||proj.early_step} / 晚步 T${proposals.late_step||proj.late_step}`)

 const mEval=text.match(/每\s*(\d{1,2})\s*步\s*(?:测|施测|评估|测量)/)
 if(mEval){
  proposals.eval_interval=Math.max(1,Math.min(12,Number(mEval[1])))
  reasons.push(`测评间隔设为每 ${proposals.eval_interval} 步一次`)
 }

 // 4. Cohort & Scale Recommendation grounded in real SOCIUS resources
 if(/(青年|求职|就业|秋招|职场|失业|工作|CFPS)/i.test(text)){
  proposals.cohortSource='pool_cfps'
  proposals.primary_scale_id='job_likert_22'
  reasons.push('匹配现有「中国青年人口（CFPS 2022 衍生 · 100 人）」样本池与「青年就业与工作心态量表（22 题）」')
 }else if(/(公共事件|微博|通报|辟谣|谣言|低保|舆论|核查|来源引用)/.test(text)){
  proposals.cohortSource='pool_jiangxi'
  proposals.primary_scale_id='dibao_likert_13'
  if(/(核查|来源|辟谣|通报|证据)/.test(text))proposals.use_supplemental_4=true
  reasons.push('匹配现有「公共事件参与者（微博脱敏 · 50 人）」样本池与「公共议题主量表（13 题）+ 核查行为编码（4 题）」')
 }

 // 5. Platform Recommendation & Mechanism cues
 if(/(大模型重排|语义推荐|LLM\s*推荐)/i.test(text)){
  proposals.recommendation='llm'
  reasons.push('推荐机制设为「LLM 语义重排」')
 }else if(/(热度|算法偏重|流量优先)/.test(text)){
  proposals.recommendation='baseline'
  proposals.popularity_weight=2.4
  proposals.social_weight=0.8
  reasons.push('调整基线推荐权重：提高热度权重（2.4）以模拟热度导向信息流')
 }

 // Respect Collaboration Mode: in 'stepwise' mode, limit automatic changes to <=4 core items so researcher stays ahead
 const entries=Object.entries(proposals).filter(([key,v])=>proj[key]!==v)
 const selectedEntries=proj.collabMode==='stepwise'&&!isDemo?entries.slice(0,4):entries

 const appliedKeys=[]
 for(const [k,val] of selectedEntries){
  if(proj[k]!==val){
   snapshot[k]={value:proj[k],prov:proj.provenance[k]||'system'}
   proj.previousValues[k]=proj[k]
   proj[k]=val
   proj.provenance[k]='assistant_pending'
   appliedKeys.push(k)
  }
 }
 if(appliedKeys.length){
  proj.undoStack.push({at:new Date().toISOString(),fields:snapshot})
 }
 normalizeProject(proj)

 // Targeted Clarifying Questions (never invent materials or hypotheses!)
 const questions=[]
 const effParadigm=proj.paradigm
 if(effParadigm!=='exploratory'&&!proj.stimulus_text?.trim()&&effParadigm!=='factorial_2x2'){
  questions.push('您希望向实验组投放怎样的具体干预/刺激文本？（为保证科研严谨性，助手不会擅自编造实验刺激材料，请您在「④ 实验条件与材料」中录入或粘贴原文。）')
 }
 if(effParadigm==='factorial_2x2'&&!proj.cell_A1B1?.trim()){
  questions.push('您选择了 2×2 双因素设计，请确认两个实验因素的名称与各自的两个水平分别是什么？')
 }
 if(!proj.seed_posts_text?.trim()){
  questions.push('模拟启动时（T0），社区中需要放入哪几条初始背景讨论帖来引发互动？')
 }
 if(proj.collabMode==='stepwise'&&entries.length>selectedEntries.length){
  questions.push(`当前处于「逐步协同探索」模式：本轮先列出 ${selectedEntries.length} 项参数建议，其余关于环境权重和量表周期的建议可在您确认当前方向后继续展开。`)
 }

 const tagPrefix=isDemo?'【示范对话 · 离线结构解析】':'【离线结构解析 · 待您确认】'
 const summaryText=appliedKeys.length
  ? `${tagPrefix} 已根据您的描述生成 ${appliedKeys.length} 项配置建议（已在右侧画布标为「助手建议 · 待确认」，您可逐项确认、修改或一键撤销）：\n• ${reasons.join('\n• ')}`
  : `${tagPrefix} 已审阅您的输入，当前画布配置与您的描述一致，未做额外改动。`
 const qText=questions.length?`\n\n为完善实验方案，建议您进一步确认：\n${questions.map((q,i)=>`${i+1}. ${q}`).join('\n')}`:''

 proj.chatLog.push({role:'user',kind:isDemo?'demo':'user',text})
 proj.chatLog.push({role:'assistant',kind:isDemo?'demo':'proposal',appliedKeys,text:summaryText+qText})
 proj.updatedAt=new Date().toISOString()
 return {applied:appliedKeys,questions,designBrief}
}

export const FIELD_LABELS={
 scenario:'实验场景',researchPurpose:'研究目的',conditionMode:'条件分组结构',allocationMode:'参与者分配方式',
 topic:'研究议题',question:'研究问题',hypothesis:'工作假设',paradigm:'实验结构模板',manipulatedVariable:'实验操纵变量',
 cohortSource:'研究样本池',n_users:'样本规模',n_influencers:'意见领袖人数',
 age_min:'最小年龄',age_max:'最大年龄',assessment_target_only:'施测对象范围',
 follow_probability:'初始关注关系密度',n_friend_pairs:'初始互关好友对',enable_relation_updates:'动态关注演化',
 recommendation:'信息推荐方式',recommendation_count:'每轮推荐内容数量',
 popularity_weight:'互动热度对推荐的影响',recency_weight:'发布时效对推荐的影响',interest_weight:'内容兴趣匹配影响',social_weight:'社会关系对推荐的影响',
 memory_interval:'记忆整理频率',n_steps:'模拟互动轮次',intervention_step:'干预投放轮次',
 early_step:'早干预轮次',late_step:'晚干预轮次',require_read:'干预信息阅读方式',
 primary_scale_id:'主测量量表',use_supplemental_4:'信息核查行为编码',eval_interval:'测量间隔',seed:'随机种子'
}

export function provBadge(proj,key){
 const p=proj?.provenance?.[key]
 if(p==='assistant_pending'){
  return `<span class="provBadge pending" title="由设计助手提议，等待研究者确认或修改">助手建议 · 待确认 <button type="button" data-do="confirmField:${key}">确认</button><button type="button" data-do="revertField:${key}">还原</button></span>`
 }
 if(p==='researcher')return `<span class="provBadge researcher">研究者设定</span>`
 if(p==='template')return `<span class="provBadge template">案例模板</span>`
 return ''
}

// Model & Runtime Environment Management Modal HTML
export function renderRuntimeModal(s){
 const rt=s.runtimeConfig||DEFAULT_RUNTIME
 const st=s.runtimeStatus||{}
 const status=s.runtimeStatus?[st.python_engine_available?'已找到引擎文件':'未找到引擎文件',st.has_backend_api_key?'后端已配置密钥':'后端未配置密钥','已载入 '+s.scalesCatalog.length+' 套量表'].join('　·　'):'暂时无法读取本地状态'
 return `<div class="rtModal stack">
 <div class="rtSummary"><b>本地预览</b>　只保存配置，不请求模型。密钥由后端管理，请勿填入地址或模型名称。</div>
 <section class="rtBlock">
   <h3>模型服务</h3>
   <div class="rtProviders">
    ${[
      ['cloud','第三方云端大模型服务','OpenAI / DeepSeek / 官方云端接口','https://api.deepseek.com/v1'],
      ['compatible','自定义 OpenAI 兼容 API','聚合网关或机构科研推理服务','https://zenmux.ai/api/v1'],
      ['local','本地部署大语言模型','Ollama (11434) / vLLM (8000) 私有部署','http://127.0.0.1:11434/v1']
    ].map(([id,title,sub,url])=>`<button type="button" class="rtProvCard ${rt.providerType===id?'on':''}" data-do="rtProvider:${id}:${encodeURIComponent(url)}">
     <b>${e(title)}</b><small>${e(sub)}</small><code>${e(id===rt.providerType?rt.baseUrl:url)}</code>
    </button>`).join('')}
   </div>
   <div class="fields" style="margin-top:12px">
    <label style="grid-column:span 2">接口地址<input id="rtBaseUrl" value="${e(rt.baseUrl)}" placeholder="https://.../v1"></label>
    <label>并发上限<input type="number" id="rtConcurrency" min="1" max="32" value="${e(rt.concurrency)}"></label>
   </div>
   <div class="fields">
    <label>采样温度<input type="number" id="rtTemp" min="0" max="1.5" step="0.1" value="${e(rt.temperature)}"></label>
    <label>最大输出 Token 数<input type="number" id="rtMaxTokens" min="512" max="16384" step="1" value="${e(rt.maxTokens)}"></label>
    <label>超时阈值（秒）<input type="number" id="rtTimeout" min="30" max="600" value="${e(rt.timeout)}"></label>
   </div>
  </section>

  <section class="rtBlock">
   <div class="spread">
    <h3>模型分配</h3>
    <label class="row" style="font-size:13px;cursor:pointer"><input type="checkbox" id="rtUnified" ${rt.unifiedMode?'checked':''}> 统一使用同一模型</label>
   </div>
   ${rt.unifiedMode?`<label style="display:block;margin-top:10px">全局统一模型名称<input id="rtUnifiedModel" value="${e(rt.unifiedModel)}" placeholder="例如 deepseek/deepseek-v4.1-flash 或 qwen2.5:14b"></label>`:`
   <div class="rtRoleGrid">
    <label><span>初始化与材料合成</span><input id="rtSynModel" value="${e(rt.synthesisModel)}"></label>
    <label><span>行为决策、推荐与记忆</span><input id="rtSimModel" value="${e(rt.simulationModel)}"></label>
    <label><span>独立测评</span><input id="rtAssModel" value="${e(rt.assessmentModel)}"></label>
    <label><span>协同助手（预留）</span><input id="rtAstModel" value="${e(rt.assistantModel)}"></label>
   </div>`}
  </section>

  <div class="modalActions spread"><div><small id="runtimeState">${e(status)}</small><div role="alert" id="runtimeError"></div></div>
    <div class="row">${btn('rtTest','刷新本地状态','pulse','btn')}${btn('rtSave','保存配置','check','btn primary')}</div></div>
 </div>`
}
