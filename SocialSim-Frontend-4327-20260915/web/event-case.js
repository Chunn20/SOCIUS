/** An observed event case. No fictional psychological model is invoked here. */
export const EVENT_MODEL = 'event-observation';
export const EVENT_CASE_ID = 'WEIBO-CONCERT-20260914';
export const EVENT_STUDY_ID = 'concert-benefit-discussion-20260914';
const count = (value, label) => { if (!Number.isInteger(value) || value < 0) throw new Error(`${label}须为非负整数`); return value; };
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const number = value => Number(value).toLocaleString('zh-CN');
const day = value => String(value || '').slice(0,10);
const onlyKeys=(value,keys,label)=>{if(!object(value)||Object.keys(value).some(key=>!keys.includes(key)))throw new Error(`${label}包含未支持的字段，不能带入原始身份或正文`);};
const sameSet=(a,b)=>a.length===b.size&&new Set(a).size===a.length&&a.every(v=>b.has(v));

export function validateEventStudy(study) {
  if (!object(study) || study.schemaVersion !== 1 || study.id !== EVENT_STUDY_ID || typeof study.title !== 'string') throw new Error('事件数据格式或案例标识不匹配');
  onlyKeys(study,['schemaVersion','id','title','topic','source','counts','timeRange','historyRange','groups','daily','accounts','records','annotation','quality'],'事件数据');
  for (const key of ['counts','source','timeRange','historyRange','annotation','quality']) if (!object(study[key])) throw new Error(`缺少事件数据字段：${key}`);
  for (const key of ['groups','daily','accounts','records']) if (!Array.isArray(study[key])) throw new Error(`事件数据${key}须为数组`);
  for (const key of ['eventPosts','comments','eventRecords','allAccounts','groupedAccounts','crossGroupAccounts','selectedAccounts','selectedEventRecords','historyPosts','historyAccounts','annotationRecords','annotatedRecords']) count(study.counts[key],key);
  if (study.counts.eventRecords !== study.counts.eventPosts + study.counts.comments) throw new Error('事件帖子与评论合计不一致');
  if (study.counts.annotatedRecords !== 0 || study.annotation.completed !== 0) throw new Error('当前数据适配器仅支持尚未标注的事件资料，不能直接接入新心理标签');
  if (!Array.isArray(study.source.files) || !Array.isArray(study.source.limitations)) throw new Error('事件数据缺少来源或边界说明');
  for (const f of study.source.files) if (!/^[a-z_]+\.(csv|jsonl|json)$/.test(f.name) || !/^[a-f0-9]{64}$/.test(f.sha256)) throw new Error('事件来源文件或哈希无效');
  const accountIds = new Set(), recordIds = new Set(), groupIds = new Set(study.groups.map(g=>g.id));
  if(groupIds.size!==study.groups.length||study.groups.length!==2||!groupIds.has('event_discussion')||!groupIds.has('official_response')||study.groups.some(g=>typeof g.label!=='string'))throw new Error('话题元数据重复或不受支持');
  for (const a of study.accounts) {
    onlyKeys(a,['id','groups','selected','posts','comments','activeDays','historyPosts','firstAt','lastAt'],'匿名账号');
    if (!/^A\d+$/.test(a.id) || accountIds.has(a.id) || typeof a.selected !== 'boolean' || !Array.isArray(a.groups) || a.groups.some(g=>!groupIds.has(g))) throw new Error('匿名账号结构无效');
    accountIds.add(a.id);
    for (const key of ['posts','comments','activeDays','historyPosts']) count(a[key],key);
  }
  let posts=0, comments=0, history=0, selectedEvents=0;
  const selectedIds=new Set(study.accounts.filter(a=>a.selected).map(a=>a.id));
  for (const r of study.records) {
    onlyKeys(r,['id','kind','accountId','at','postId','rootCommentId','groups','history','truncated','timePrecision','source'],'事件记录');
    onlyKeys(r.source,['file','row'],'记录来源');
    if(typeof r.truncated!=='boolean'||!['second','year_from_search_window'].includes(r.timePrecision))throw new Error('截断状态或时间精度类型无效');
    if (!/^[PCH]\d+$/.test(r.id) || recordIds.has(r.id) || !accountIds.has(r.accountId) || !['post','comment','history_post'].includes(r.kind) || !Number.isFinite(Date.parse(r.at)) || !/\+08:00$/.test(r.at)) throw new Error('事件记录标识、类型、账号或时间无效');
    if (!Array.isArray(r.groups) || r.groups.some(g=>!groupIds.has(g)) || typeof r.history!=='boolean' || !object(r.source) || !['posts.csv','comments.csv','history_posts.csv'].includes(r.source.file)) throw new Error('事件记录来源无效');
    count(r.source.row,'来源行号'); if(r.source.row<2)throw new Error('来源行号须包含标题行');
    if (r.history !== (r.kind==='history_post')) throw new Error('历史记录不能混入事件统计');
    recordIds.add(r.id);
    if(r.kind==='post')posts++; else if(r.kind==='comment')comments++; else history++;
    if(!r.history && selectedIds.has(r.accountId))selectedEvents++;
  }
  const byId=new Map(study.records.map(r=>[r.id,r]));
  for (const r of study.records) {
    if (r.postId!==null && r.postId!==undefined && !recordIds.has(r.postId)) throw new Error('记录指向不存在的帖子');
    if (r.rootCommentId!==null && r.rootCommentId!==undefined && !recordIds.has(r.rootCommentId)) throw new Error('根评论关联不存在');
    if(r.kind==='comment'){
      const post=byId.get(r.postId),root=r.rootCommentId?byId.get(r.rootCommentId):null;
      if(post?.kind!=='post'||post.at>r.at||!sameSet(r.groups,new Set(post.groups)))throw new Error('评论与父帖类型、时间或话题不一致');
      if(root&&(root.kind!=='comment'||root.postId!==r.postId||root.at>r.at))throw new Error('根评论类型或所属线程不一致');
    }else if(r.postId!==r.id||r.rootCommentId!==null)throw new Error('帖子不能指向其他记录');
  }
  if(posts!==study.counts.eventPosts || comments!==study.counts.comments || history!==study.counts.historyPosts || accountIds.size!==study.counts.allAccounts || selectedIds.size!==study.counts.selectedAccounts || selectedEvents!==study.counts.selectedEventRecords)throw new Error('事件明细与汇总不一致');
  if(study.daily.reduce((sum,d)=>sum+count(d.records,'日记录数'),0)!==posts+comments)throw new Error('日序合计与事件总量不一致');
  if(study.daily.some((d,i)=>!/^\d{4}-\d{2}-\d{2}$/.test(d.date)||(i>0&&d.date<=study.daily[i-1].date)||d.records!==d.posts+d.comments))throw new Error('日序或日汇总无效');
  const byAccount=new Map(study.accounts.map(a=>[a.id,{posts:0,comments:0,historyPosts:0,days:new Set(),groups:new Set(),first:null,last:null}]));
  const aggregate=()=>({posts:0,comments:0,records:0,accounts:new Set()});
  const byDay=new Map(study.daily.map(d=>[d.date,{...aggregate(),byGroup:Object.fromEntries([...groupIds].map(g=>[g,aggregate()]))}]));
  const byGroup=new Map([...groupIds].map(g=>[g,aggregate()]));
  const add=(target,r)=>{target[r.kind==='post'?'posts':'comments']++;target.records++;target.accounts.add(r.accountId);};
  const eventTimes=[],historyTimes=[],commentPosts=new Set();let rootLinks=0;
  for(const r of study.records){const a=byAccount.get(r.accountId);if(r.history){a.historyPosts++;historyTimes.push(r.at);continue;}eventTimes.push(r.at);a[r.kind==='post'?'posts':'comments']++;a.days.add(day(r.at));a.first=a.first===null||r.at<a.first?r.at:a.first;a.last=a.last===null||r.at>a.last?r.at:a.last;r.groups.forEach(g=>a.groups.add(g));const d=byDay.get(day(r.at));if(!d)throw new Error('事件日期不在日序中');add(d,r);for(const g of r.groups){add(d.byGroup[g],r);add(byGroup.get(g),r);}if(r.kind==='comment')commentPosts.add(r.postId);if(r.rootCommentId)rootLinks++;}
  const assertAggregate=(actual,expected,label)=>{for(const k of ['posts','comments','records'])if(actual[k]!==expected[k])throw new Error(`${label}合计不一致`);if(actual.accounts!==expected.accounts.size)throw new Error(`${label}账号数不一致`);};
  for(const a of study.accounts){const x=byAccount.get(a.id);if(a.posts!==x.posts||a.comments!==x.comments||a.historyPosts!==x.historyPosts||a.activeDays!==x.days.size||a.firstAt!==x.first||a.lastAt!==x.last||!sameSet(a.groups,x.groups))throw new Error('账号汇总与事件明细不一致');}
  for(const g of study.groups)assertAggregate(g,byGroup.get(g.id),'话题分组');
  for(const d of study.daily){const x=byDay.get(d.date);assertAggregate(d,x,'每日');for(const g of groupIds)assertAggregate(d.byGroup[g],x.byGroup[g],'每日话题');}
  const grouped=study.accounts.filter(a=>a.groups.length>0).length,cross=study.accounts.filter(a=>a.groups.length===2).length,historyAccounts=study.accounts.filter(a=>a.historyPosts>0).length,selectedHistory=study.accounts.filter(a=>a.selected&&a.historyPosts>0);
  if(grouped!==study.counts.groupedAccounts||cross!==study.counts.crossGroupAccounts||historyAccounts!==study.counts.historyAccounts)throw new Error('分组或历史账号口径不一致');
  if(study.annotation.total!==study.counts.annotationRecords||study.annotation.selectedAccounts!==selectedIds.size||study.annotation.selectedWithHistory!==selectedHistory.length||study.annotation.selectedWithoutHistory!==selectedIds.size-selectedHistory.length||study.counts.annotationRecords!==selectedEvents+selectedHistory.reduce((sum,a)=>sum+a.historyPosts,0))throw new Error('标注输入与选定账号记录不一致');
  eventTimes.sort();historyTimes.sort();
  if(study.timeRange.start!==eventTimes[0]||study.timeRange.end!==eventTimes.at(-1)||study.historyRange.start!==historyTimes[0]||study.historyRange.end!==historyTimes.at(-1))throw new Error('时间范围与原记录不一致');
  if(study.quality.capturedComments!==comments||study.quality.postsWithComments!==commentPosts.size||study.quality.postsWithoutComments!==posts-commentPosts.size||study.quality.rootThreadLinks!==rootLinks||study.quality.directReplyLinks!==0||study.quality.sourceComplete!==false)throw new Error('采集覆盖口径不一致');
  return study;
}

export function eventPrompt(study) {
  const c=study.counts;
  return `案例名称：${study.title}。群体与基线：使用导出资料中的${number(c.allAccounts)}个事件账号，默认观察源文件选定的${c.selectedAccounts}个跨话题账号，其中${c.historyAccounts}个有历史发帖记录；不预设年龄、心理评分或代表性。社会/AI环境：观察${day(study.timeRange.start)}至${day(study.timeRange.end)}的微博事件讨论，按真实时间戳回放帖子与评论；AI接触和推荐曝光数据未提供。互动与治理：比较事件讨论与回应相关话题的记录量、参与账号及交叉参与，话题标签不代表个人立场或已阅读回应；治理效果暂不计算。数据：接入export目录的8个文件，以${number(c.eventPosts)}条事件帖子、${number(c.comments)}条评论和${number(c.historyPosts)}条历史帖子为依据，timeline不重复计数；${number(c.annotationRecords)}条标注输入尚未标注。保留来源行号，匿名展示参与记录，输出时间线、数据覆盖说明和研究简报，与原有求职案例分别保存。`;
}

export function buildEventTask(study, rawPrompt=eventPrompt(study)) {
  const extracted=rawPrompt.match(/案例名称[：:]\s*([^；。\n]{1,40})/)?.[1]?.trim();
  return {caseId:EVENT_CASE_ID,name:extracted||study.title,rawPrompt,modelId:EVENT_MODEL,dataMode:'observed_events',scenarios:[],sections:[`${study.counts.allAccounts} 个事件账号；源文件选定 ${study.counts.selectedAccounts} 个观察账号`,`${day(study.timeRange.start)}—${day(study.timeRange.end)}，按真实时间戳回放`,'非互斥话题比较；没有干预效应观测',`${study.counts.eventPosts} 帖子 + ${study.counts.comments} 评论；标注未完成`]};
}

export function matchesEventPrompt(text) { return /演唱会|低保|赴港|export|事件讨论|official_response|event_discussion/i.test(text); }

export function eventPromptWarnings(text) {
  const warnings=[];
  if(/预测|模拟心理|心理评分|情绪评分|治理效果|因果/.test(text)) warnings.push('当前仅接入行为记录，心理评分、因果和治理效果不会自动生成。');
  if(/\d+\s*(?:人|名|天|日)/.test(text)) warnings.push('人数与日期以导出数据为准；描述中的数字不会改写真实记录。');
  return warnings;
}

export function buildEventEvidence(study) {
  validateEventStudy(study);
  const c=study.counts;
  return {case_id:EVENT_CASE_ID,case_label:study.title,platform_name:'青境 SocialSim——青年多智能体社会计算平台',compiled_on:'2026-09-14',data_level:'用户提供的事件采集记录；未独立核实事件事实，非心理测量或实验',sources:study.source.files.map((f,i)=>({id:`E${i+1}`,title:f.name,filename:f.name,sha256:f.sha256,rows:f.rows,purpose:f.role||'用户提供的导出文件；以本地文件及逻辑行号追溯'})),observations:[['event_posts','事件帖子',c.eventPosts,'records','posts.csv'],['comments','采集评论',c.comments,'records','comments.csv'],['event_accounts','事件账号',c.allAccounts,'accounts','posts.csv'],['selected_accounts','源文件选定账号',c.selectedAccounts,'accounts','cross_group_users.csv'],['history_posts','历史帖子',c.historyPosts,'records','history_posts.csv'],['annotation_records','待标注记录',c.annotationRecords,'records','annotation_input.jsonl']].map(([id,label,value,unit,file])=>({id, label,year:2026,value,unit,source_id:`E${study.source.files.findIndex(f=>f.name===file)+1}`,evidence_type:'provided_event_export'})),derived_changes:[],missing_evidence:['未提供年龄或大学生身份核验，不能将账号等同青年个体。','未提供心理量表、前后测或已完成情绪立场标注。','未提供内容曝光、AI接触、直接回复对象和真实干预分组。','采集并非全量，历史资料只覆盖部分选定账号。'],eventStudy:study};
}
