// Context-sensitive parameter help built on the existing `?` toggle interaction.
// Every key parameter explains: (1) what it controls, (2) what changes in the simulation,
// (3) when researchers should pay attention, plus collapsible technical details.
const help={
 density:{
  title:'初始关注关系密度',
  what:'控制模拟启动时，成员之间随机建立初始关注关系的紧密程度（取值 0.05–0.80）。',
  effect:'调高后，初始社交网络更紧密，消息更容易经由关注关系和转发快速扩散；调低后，信息传播更依赖平台推荐流。',
  when:'研究社交网络结构、信息级联扩散或弱连接传播时，需要重点控制该设置。',
  tech:'底层参数 follow_probability（单向独立建边概率，另叠加互关好友与意见领袖关注）。'
 },
 steps:{
  title:'模拟互动轮次',
  what:'控制整个模拟运行多少个离散互动回合（T0 为初始状态，随后依次进行 T1 至 Tn 轮）。',
  effect:'轮次越多，成员之间可发生多轮回帖、转发与记忆演化，但模型调用量也会同步增加。每轮代表一次浏览与决策周期，不固定对应现实小时数。',
  when:'需要观察干预后的短期反应与中长期衰减（如对比干预后 +2 轮与 +6 轮）时，应合理规划总轮次。',
  tech:'底层参数 n_steps（有效范围 4–24 步）。'
 },
 seed:{
  title:'随机种子（用于实验复现）',
  what:'固定抽样、初始网络连边和每轮成员出场顺序所使用的随机数序列。',
  effect:'保持名单与参数不变时，使用相同种子可复现一致的初始条件；更换不同种子可用于检查结论是否受单次随机波动影响。',
  when:'开展多组对照实验（各组共享同一起点）或评估模拟稳定性时需重点记录。',
  tech:'底层参数 seed 与 network_seed（手动固定名单时仅作用于初始网络与互动顺序）。'
 },
 show_likes:{
  title:'点赞数量可见性',
  what:'控制智能体在阅读帖子时，是否能够看到每条帖子的当前点赞数量。',
  effect:'选择隐藏后，模拟引擎在构造智能体决策输入时会移除点赞计数字段，智能体只能依据帖子正文、评论与其他线索做判断；但平台内部仍保留真实点赞数，若未修改推荐算法，推荐排序仍可正常使用原点赞数。',
  when:'研究从众效应、社会认同线索、热门效应或虚假信息转发意愿时，可直接将其设为实验变量对比显示与隐藏两组。',
  tech:'底层参数 show_likes（布尔值，已接入后端引擎输入组装，默认 true 保持历史实验兼容）。'
 },
 recommendation:{
  title:'信息推荐与分发方式',
  what:'决定系统按什么逻辑从社区帖子池中挑选并排序要展示给每位成员的内容。',
  effect:'多因素加权按热度、时效、兴趣与社交关系综合打分，结果透明可控；大模型语义重排会结合成员画像与近期记忆做语义排序，但成本更高。',
  when:'研究算法放大、信息茧房、回音室效应或平台排序策略改革时，这是最核心的平台机制设置。',
  tech:'底层参数 recommendation（引擎原生支持 baseline / llm；热度优先与时间倒序可于预览验证并在运行时用权重近似）。'
 },
 recommendation_count:{
  title:'每轮推荐内容数量',
  what:'限制每位成员在单个互动轮次中，最多从推荐流中接收到几条帖子。',
  effect:'数量过小会缩小信息暴露面；数量过大可能稀释单条刺激材料的注意力，使成员更容易跳过部分内容。',
  when:'控制信息过载程度、竞争性刺激曝光概率或对比不同信息流密度时需重点设定。',
  tech:'底层参数 recommendation_count（每步每人推送条数，默认 1–8 条）。'
 },
 social_weight:{
  title:'社会关系对推荐的影响',
  what:'决定成员已关注对象发布的内容，在推荐排序中获得多少额外权重。',
  effect:'提高该权重后，成员更频繁地接触已有社交圈内的内容，圈外异质信息曝光减少。',
  when:'研究信息隔离、群体极化、同质性传播或意见领袖影响力时，可以重点调节此项。',
  tech:'底层参数 social_weight（baseline 推荐线性打分项之一）。'
 },
 popularity_weight:{
  title:'互动热度对推荐的影响',
  what:'决定高点赞、高转发、高评论帖子在推荐排序中的优先程度。',
  effect:'提高权重会放大“马太效应”，热门帖更容易被反复推给更多成员，冷门帖较难获得曝光。',
  when:'研究病毒式传播、流量导向算法或高热情绪贴的扩散机制时，应重点关注。',
  tech:'底层参数 popularity_weight（按 log(1 + likes + comments + reposts) 加权）。'
 },
 memory_interval:{
  title:'记忆整理频率',
  what:'设定智能体每隔多少互动轮次，将近期浏览与行为片段整理提炼为长期记忆反思。',
  effect:'频率越高，成员越频繁更新较稳定的态度总结，但每轮消耗的模型调用也相应增加。',
  when:'研究长期态度沉淀、反复暴露累积效应或跨多轮持续讨论时需合理设定。',
  tech:'底层参数 memory_interval（默认每 3 轮触发一次长期反思）。'
 },
 require_read:{
  title:'干预信息的阅读方式',
  what:'决定定时投放的官方通报或平台提示，是允许成员自主选择是否点开浏览，还是要求全员必须阅读。',
  effect:'自主浏览更贴近真实社交平台，部分成员可能忽略干预信息；强制阅读可确保信息触达全员，便于分离“信息内容本身”与“触达率不足”的影响。',
  when:'区分意图处理效应（送达即算）与实际接触效应（阅读才算）时非常关键。',
  tech:'底层参数 require_read（布尔值；无论是否强制阅读，均不要求成员认同或互动）。'
 },
 eval_interval:{
  title:'态度与行为测量间隔',
  what:'控制独立评估模型每隔多少轮对成员执行一次量表施测（始终包含 T0 基线与最终轮）。',
  effect:'间隔越短越能捕捉演化曲线拐点，但会线性增加测评调用量；测量结果独立记录，不会写入成员记忆。',
  when:'需要追踪干预前后的短期波动与恢复趋势时，建议对齐关键干预轮次前后施测。',
  tech:'底层参数 eval_interval（干预时机配对实验则按关键节点自动对齐施测）。'
 }
}

const closed=new Set()
function expanded(key){
 try{return sessionStorage.getItem('socius.help.'+key)==='open'}catch{return closed.has('open:'+key)}
}
export function helpButton(key){
 const item=help[key]
 if(!item)return ''
 return `<button type="button" class="helpToggle" data-help="${key}" aria-controls="hint-${key}" aria-label="${item.title}说明" aria-expanded="${expanded(key)}" title="查看「${item.title}」的研究说明">?</button>`
}
export function helpNote(key){
 const item=help[key]
 if(!item)return ''
 return `<aside class="fieldHint richHint" id="hint-${key}" ${expanded(key)?'':'hidden'}>
  <div class="hintBody">
   <div class="hintHead"><strong>${item.title}</strong><button type="button" data-help="${key}" aria-label="关闭${item.title}说明">×</button></div>
   <div class="hintRows">
    <p><b>控制什么：</b>${item.what}</p>
    <p><b>模拟变化：</b>${item.effect}</p>
    <p><b>适用场景：</b>${item.when}</p>
   </div>
   <details class="hintTech"><summary>查看技术参数说明</summary><small>${item.tech}</small></details>
  </div>
 </aside>`
}
export function toggleHelp(button){
 const key=button.dataset.help
 const note=document.getElementById('hint-'+key)
 const toggle=document.querySelector('[aria-controls="hint-'+key+'"]')
 if(!note||!toggle)return
 note.hidden=!note.hidden
 toggle.setAttribute('aria-expanded',String(!note.hidden))
 if(note.hidden){closed.delete('open:'+key);toggle.focus({preventScroll:true})}
 else closed.add('open:'+key)
 try{sessionStorage.setItem('socius.help.'+key,note.hidden?'closed':'open')}catch{}
}
