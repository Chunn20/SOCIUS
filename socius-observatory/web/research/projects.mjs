import {selectedScale,assessmentBank} from './custom-scales.mjs'
// SOCIUS Project Lifecycle, Python Engine Config Mapping, Design Auditor,
// Honest Collaborative Design Assistant & Model Runtime Manager.
import {e,btn,icon} from './ui.mjs'
import {schedule} from './core.mjs'

export const PARADIGMS=[
 {
  id:'exploratory',
  name:'探索性基线模拟',
  en:'Exploratory Simulation',
  armsLabel:'单组演化（1 组）',
  armsCount:1,
  engineEntry:'python3 -m socialsim',
  desc:'不预设外部对照条件，在设定的社交网络与推荐机制下观察群体讨论、关系演化与态度基线轨迹。'
 },
 {
  id:'single_factor',
  name:'单因素对照实验',
  en:'Single-Factor Controlled',
  armsLabel:'对照组 vs 干预组（2 组）',
  armsCount:2,
  engineEntry:'socialsim + shared_baseline',
  desc:'固定共享初始群体与环境参数，仅操纵单一刺激或机制变量（无干预对照 vs 干预投放），识别净差异。'
 },
 {
  id:'timing_3arm',
  name:'干预时机配对实验',
  en:'Intervention Timing (3-Arm)',
  armsLabel:'无干预 / 早干预 / 晚干预（3 组）',
  armsCount:3,
  engineEntry:'scripts/run_jiangxi_timing.py',
  desc:'三组共享 T0 初始化及干预前完整历史前缀（copy_prefix），严格检验信息介入时机与等时长演化效应。'
 },
 {
  id:'factorial_2x2',
  name:'双因素 2×2 实验',
  en:'2×2 Factorial Design',
  armsLabel:'因素 A × 因素 B（4 组）',
  armsCount:4,
  engineEntry:'socialsim factorial_condition',
  desc:'同时操纵两个自变量（各 2 水平，共 4 个实验条件），分析主效应与跨因素交互作用（如情境 × 支持类型）。'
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
  // Stage 1: Purpose & Design
  topic:'',
  question:'',
  hypothesis:'',
  paradigm:'single_factor',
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
 const arms=pObj.armsCount
 const n=proj.n_users||30
 const T=proj.n_steps||12
 const mSteps=getMeasurementSteps(proj)
 const targetN=proj.assessment_target_only?Math.max(4,Math.round(n*0.25)):n
 // Shared prefix optimization for timing_3arm
 const effectiveArmSteps=proj.paradigm==='timing_3arm'
  ? (T + (T - Math.max(0,(proj.early_step||4)-1)) + (T - Math.max(0,(proj.late_step||8)-1)))
  : (T * arms)
 const decisions=n*effectiveArmSteps
 const llmRecs=proj.recommendation==='llm'?n*effectiveArmSteps:0
 const shortMem=n*effectiveArmSteps
 const longMem=n*Math.floor(effectiveArmSteps/Math.max(1,proj.memory_interval||3))
 const scaleCalls=targetN*mSteps.length*arms*(proj.use_supplemental_4?2:1)
 return {
  arms,
  armsLabel:pObj.armsLabel,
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

 if(!proj.topic?.trim())issues.push({level:'missing',stage:0,text:'尚未填写核心研究议题（第 1 步），模拟引擎初始化与兴趣匹配需要明确议题语境。'})
 if(proj.paradigm==='timing_3arm'){
  if(proj.early_step>=proj.late_step)issues.push({level:'conflict',stage:3,text:`早干预步（T${proj.early_step}）必须早于晚干预步（T${proj.late_step}）。`})
  if(proj.late_step>proj.n_steps)issues.push({level:'conflict',stage:3,text:`晚干预步（T${proj.late_step}）超出总步数（T${proj.n_steps}）。`})
  if(!proj.stimulus_text?.trim())issues.push({level:'missing',stage:3,text:'干预时机配对实验需要提供待投放的干预/通报文本（第 4 步）。'})
 }
 if(proj.paradigm==='single_factor'&&!proj.stimulus_text?.trim()){
  issues.push({level:'missing',stage:3,text:'单因素对照实验尚未配置实验组的刺激/干预材料（第 4 步）。'})
 }
 if(proj.paradigm==='factorial_2x2'){
  const cells=[proj.cell_A1B1,proj.cell_A1B2,proj.cell_A2B1,proj.cell_A2B2]
  if(cells.some(c=>!c?.trim()))issues.push({level:'missing',stage:3,text:'2×2 双因素实验还有部分实验单元（Cell）未填写具体刺激说明（第 4 步）。'})
 }
 if(!proj.seed_posts_text?.trim()){
  issues.push({level:'missing',stage:3,text:'尚未提供 T0 初始社区种子帖（第 4 步），建议提供 2–5 条初始讨论帖启动互动。'})
 }
 // Cohort size vs pool check
 if(proj.cohortSource==='pool_jiangxi'&&proj.n_users>50){
  issues.push({level:'conflict',stage:1,text:`微博公共事件脱敏池当前共 50 名真实画像，当前设定样本量（${proj.n_users}）超出可用上限。`})
 }
 // Topic vs Scale alignment check
 const topicAll=(proj.topic+' '+proj.question).toLowerCase()
 if(/(就业|求职|职场|失业|秋招|工作|焦虑)/.test(topicAll)&&proj.primary_scale_id==='dibao_likert_13'){
  issues.push({level:'tip',stage:4,text:'研究议题涉及就业/职场，但当前主量表为「公共议题与社会分配量表（13 题）」，建议核对是否应切换为「青年就业与工作心态量表（22 题）」。'})
 }
 if(/(通报|辟谣|谣言|低保|公共事件|核查)/.test(topicAll)&&proj.primary_scale_id==='job_likert_22'){
  issues.push({level:'tip',stage:4,text:'研究议题涉及公共事件或信息核查，当前主量表为就业量表，建议考虑切换为「公共议题主量表（13 题）」并勾选 4 题行为核查补充题。'})
 }
 const weightsSum=(+proj.popularity_weight||0)+(+proj.recency_weight||0)+(+proj.interest_weight||0)+(+proj.social_weight||0)
 if(proj.recommendation==='baseline'&&weightsSum<=0){
  issues.push({level:'conflict',stage:2,text:'基线推荐算法的四项权重之和不能为 0，否则无法对候选帖进行有效排序。'})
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
   schema_version:'socius-design-2.0',
   title:proj.title,
   paradigm:proj.paradigm,
   research_question:proj.question||null,
   hypothesis:proj.hypothesis||null,
   cohort_provenance:proj.cohortMeta||{source:proj.cohortSource,label:proj.peopleSource||proj.cohortSource,n_users:proj.n_users},
   measurement_steps:mSteps,
   ...(custom?{assessment_bank:assessmentBank(custom)}:{}),
   seed_posts:seedPosts,
   conditions:proj.paradigm==='exploratory'
    ? [{arm:'baseline',treatment:null}]
    : proj.paradigm==='single_factor'
    ? [{arm:'control',treatment:null},{arm:'treatment',step:proj.intervention_step,require_read:proj.require_read,stimulus:proj.stimulus_text}]
    : proj.paradigm==='timing_3arm'
    ? [{arm:'none',step:null},{arm:'early',step:proj.early_step,require_read:proj.require_read,stimulus:proj.stimulus_text},{arm:'late',step:proj.late_step,require_read:proj.require_read,stimulus:proj.stimulus_text}]
    : [
       {arm:'A1_B1',factorA:proj.factorA_l1,factorB:proj.factorB_l1,stimulus:proj.cell_A1B1},
       {arm:'A1_B2',factorA:proj.factorA_l1,factorB:proj.factorB_l2,stimulus:proj.cell_A1B2},
       {arm:'A2_B1',factorA:proj.factorA_l2,factorB:proj.factorB_l1,stimulus:proj.cell_A2B1},
       {arm:'A2_B2',factorA:proj.factorA_l2,factorB:proj.factorB_l2,stimulus:proj.cell_A2B2}
      ]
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
 const pObj=PARADIGMS.find(x=>x.id===proj.paradigm)||PARADIGMS[1]
 const est=estimateProjectResources(proj)
 const custom=selectedScale(proj)
 const scaleName=custom?custom.title+'（自定义，'+custom.items.length+' 题）':proj.primary_scale_id==='dibao_likert_13'?'公共议题、社会分配与网络互动主量表（13 题）':'青年就业、工作压力与经济心态量表（22 题）'
 return `# SOCIUS 实验研究方案：${proj.title}

## 1. 研究目的与设计类型
- **研究议题**：${proj.topic||'（未填写）'}
- **实验设计范式**：${pObj.name}（${pObj.armsLabel} · 引擎入口 \`${pObj.engineEntry}\`）
- **研究问题（选填）**：${proj.question||'（研究者未预设，按探索/自有方案执行）'}
- **工作假设（选填）**：${proj.hypothesis||'（未预设假设）'}

## 2. 研究对象与分组方式
- **人口样本来源**：${proj.peopleSource||proj.cohortSource}
- **样本规模**：N = ${proj.n_users}（年龄范围 ${proj.age_min}–${proj.age_max} 岁，意见领袖 ${proj.n_influencers} 人）
- **分组与测评范围**：共享 T0 初始群体跨条件对照；${proj.assessment_target_only?'仅对目标子群体施测（assessment_target_only=true）':'全员独立施测（assessment_target_only=false）'}

## 3. 数字社会环境与平台机制
- **社交网络**：初始关注密度 p = ${proj.follow_probability}，互关朋友对 = ${proj.n_friend_pairs}，允许运行中动态调整关注 = ${proj.enable_relation_updates}
- **推荐机制**：${proj.recommendation==='llm'?'LLM 语义重排':'基线多因素加权'}（每步推送 ${proj.recommendation_count} 条 / 候选池 ${proj.candidate_count} 条；权重：热度 ${proj.popularity_weight} · 时效 ${proj.recency_weight} · 兴趣 ${proj.interest_weight} · 社交 ${proj.social_weight}）
- **智能体认知与反思**：允许开放互动 = ${proj.enable_agent_interaction}，长期反思间隔 = 每 ${proj.memory_interval} 步（智能体可自主跳过推荐并保持静默）

## 4. 实验条件、材料与时序
- **模拟总步数**：T0 – T${proj.n_steps}
${proj.paradigm==='timing_3arm'?`- **干预时机三组**：无干预对照 / 早干预（T${proj.early_step}）/ 晚干预（T${proj.late_step}），强制阅读 = ${proj.require_read}\n- **干预材料**：${proj.stimulus_text||'（待填写）'}`:proj.paradigm==='single_factor'?`- **单因素两组**：对照组 vs 干预组（T${proj.intervention_step} 投放，强制阅读 = ${proj.require_read}）\n- **刺激材料**：${proj.stimulus_text||'（待填写）'}`:proj.paradigm==='factorial_2x2'?`- **2×2 因素结构**：${proj.factorA_name}（${proj.factorA_l1} / ${proj.factorA_l2}） × ${proj.factorB_name}（${proj.factorB_l1} / ${proj.factorB_l2}）`:'- **探索性模拟**：不注入外部干预刺激，观察自发互动演化'}

## 5. 观察指标与测量日程
- **主测量工具**：${scaleName}
- **行为编码补充题**：${proj.use_supplemental_4?'启用 4 题核查与来源引用编码（FACT / WAIT / EVID / ATTACK）':'未启用'}
- **施测时间点**：${est.measurementSteps.map(t=>'T'+t).join(' · ')}（证据不足严格记为 \`null\`，不作插补）

## 6. 复现参数与资源估算
- **随机种子**：模拟种子 \`seed=${proj.seed}\` · 网络种子 \`network_seed=${proj.network_seed||proj.seed}\`
- **模型配置**：服务地址 \`${runtime.baseUrl}\` · 模拟决策/记忆 \`${proj.model_override_mode==='custom'?proj.simulation_model:runtime.simulationModel}\`
- **预估模型调用规模**：行为决策 ${est.decisions.toLocaleString()} + 记忆反思 ${est.memories.toLocaleString()} + 独立测评 ${est.assessments.toLocaleString()}${est.llmRecs?` + LLM 推荐 ${est.llmRecs.toLocaleString()}`:''} = **约 ${est.totalCalls.toLocaleString()} 次**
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

// Marked Demonstration Dialogues (Section 六: explicitly tagged as [示范对话], never disguised as live LLM)
export const DEMO_DIALOGUES=[
 {
  id:'algo_anxiety',
  badge:'示范对话 1',
  title:'算法热度偏好对青年求职焦虑扩散的单因素对照',
  userPrompt:'我想研究平台推荐算法偏重“高热度内容”与偏重“社交关注关系”时，36名18到30岁求职青年的焦虑情绪如何演化，跑12步，用就业心理量表每3步测一次。',
  explanation:'示范说明：展示助手如何从自然语言提取研究议题、推荐 CFPS 青年人口池、设置推荐算法权重并匹配 22 题就业量表，同时向研究者追问实验刺激材料。'
 },
 {
  id:'rumor_timing',
  badge:'示范对话 2',
  title:'突发公共议题中核查信息早晚介入的时机配对设计',
  userPrompt:'我们已有研究方案：50名公共事件参与者，12个时间步，对比无辟谣、第3步早辟谣和第8步晚辟谣三组，观察讨论中的信息核查和来源引用变化。',
  explanation:'示范说明：展示研究者带着成熟方案进入系统时，助手如何一次性生成三组时机配对草稿并标记待确认项，不擅自编造未提供的辟谣正文。'
 }
]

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

 // 2. Detect Paradigm
 if(/(2\s*[*×xX]\s*2|双因素|两因素|交叉设计|交互效应)/.test(text)){
  proposals.paradigm='factorial_2x2'
  reasons.push('识别到双因素交叉结构 → 建议采用「双因素 2×2 实验」')
 }else if(/(早.{0,8}晚|时机|时间点对比|三组配对|无辟谣.{0,10}早|早通报)/.test(text)){
  proposals.paradigm='timing_3arm'
  reasons.push('识别到介入早晚时序对比 → 建议采用「干预时机配对实验（3 组）」')
 }else if(/(对照|实验组|干预组|相比|对比|vs|VS)/.test(text)){
  proposals.paradigm='single_factor'
  reasons.push('识别到条件对比意图 → 建议采用「单因素对照实验（2 组）」')
 }else if(/(探索|自发演化|基线观察|不加干预)/.test(text)){
  proposals.paradigm='exploratory'
  reasons.push('识别到开放演化观察意图 → 建议采用「探索性基线模拟（1 组）」')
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
 return {applied:appliedKeys,questions}
}

export const FIELD_LABELS={
 topic:'研究议题',question:'研究问题',hypothesis:'工作假设',paradigm:'实验范式',
 cohortSource:'样本数据基础',n_users:'样本规模',n_influencers:'意见领袖人数',
 age_min:'最小年龄',age_max:'最大年龄',assessment_target_only:'测评对象范围',
 follow_probability:'初始关注密度',n_friend_pairs:'互关朋友对',enable_relation_updates:'动态关系演化',
 recommendation:'推荐排序机制',recommendation_count:'每步推送条数',
 popularity_weight:'热度权重',recency_weight:'时效权重',interest_weight:'兴趣匹配权重',social_weight:'社交关注权重',
 memory_interval:'长期反思周期',n_steps:'模拟总步数',intervention_step:'干预投放步',
 early_step:'早干预步',late_step:'晚干预步',require_read:'强制阅读设置',
 primary_scale_id:'主测量量表',use_supplemental_4:'行为编码补充题',eval_interval:'施测周期',seed:'随机种子'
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
