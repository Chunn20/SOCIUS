import { validateSavedStoryState } from './story-ui.js';
import { EVENT_MODEL, EVENT_CASE_ID, validateEventStudy } from './event-case.js';
import { PERSONA_MODEL, validatePersonaStudy } from './persona-case.js';

export function validateEvidencePackage(data) {
  if(!data||typeof data.case_id!=='string'||typeof data.case_label!=='string'||!Array.isArray(data.observations)||!Array.isArray(data.sources)||!Array.isArray(data.missing_evidence))throw new Error('证据包需包含案例编号、名称、观测、来源与缺失说明');
  const sources=new Set();
  for(const source of data.sources){if(!source||typeof source.id!=='string'||typeof source.title!=='string'||sources.has(source.id))throw new Error('来源编号或标题无效');if(source.url&&!/^https?:\/\/[^\s]+$/i.test(source.url))throw new Error('来源链接须为http或https');sources.add(source.id);}
  const keys=new Set();
  for(const item of data.observations){
    if(!item||typeof item.id!=='string'||typeof item.label!=='string'||!Number.isInteger(item.year)||!['percent','responses','records','accounts'].includes(item.unit))throw new Error('观测字段不符合当前格式');
    if(item.value!==null&&(!Number.isFinite(item.value)||item.value<0||(item.unit==='percent'&&item.value>100)))throw new Error('观测值须在合理范围内，缺失请用null');
    if(!sources.has(item.source_id))throw new Error('观测缺少有效来源');
    const key=`${item.id}/${item.year}`;if(keys.has(key))throw new Error('观测编号与年份重复');keys.add(key);
  }
  if(data.derived_changes!==undefined&&!Array.isArray(data.derived_changes))throw new Error('derived_changes须为数组');
  if(data.missing_evidence.some(value=>typeof value!=='string'))throw new Error('缺失说明须为文本');
  for(const change of data.derived_changes||[]){const from=data.observations.find(v=>v.id===change.id&&v.year===change.year_from),to=data.observations.find(v=>v.id===change.id&&v.year===change.year_to);if(!from||!to)throw new Error('差值指向不存在的观测');if(from.value!=null&&to.value!=null&&(!Number.isFinite(change.value)||Math.abs(to.value-from.value-change.value)>.00001))throw new Error('差值与观测不一致，请同步更新或移除derived_changes');}
  if(data.eventStudy){if(data.case_id!==EVENT_CASE_ID)throw new Error('事件数据不能附着到其他案例');validateEventStudy(data.eventStudy);const c=data.eventStudy.counts,expected={event_posts:c.eventPosts,comments:c.comments,event_accounts:c.allAccounts,selected_accounts:c.selectedAccounts,history_posts:c.historyPosts,annotation_records:c.annotationRecords};for(const [id,value]of Object.entries(expected)){const o=data.observations.find(x=>x.id===id&&x.year===2026);if(!o||o.value!==value)throw new Error('事件观测与明细汇总不一致');}}
  if(data.personaStudy){if(!data.eventStudy)throw new Error('画像对照需保留事件观察背景');validatePersonaStudy(data.personaStudy,data.eventStudy);}
  return data;
}

export function validateCaseSnapshot(data) {
  if(!data||data.schemaVersion!==1||typeof data!=='object')throw new Error('不支持的案例快照格式');
  const visit=(value,depth=0)=>{if(depth>40)throw new Error('数据嵌套过深');if(typeof value==='number'&&!Number.isFinite(value))throw new Error('数据含非有限数值');if(value&&typeof value==='object')for(const [key,item] of Object.entries(value)){if(['__proto__','prototype','constructor'].includes(key))throw new Error('数据包含不安全字段');visit(item,depth+1);}};visit(data);
  validateEvidencePackage(data.evidence);
  if(typeof data.prompt!=='string'||!data.ui||!['home','config','agents','run','mindset','compare','results'].includes(data.ui.view)||!data.artifacts||typeof data.artifacts!=='object')throw new Error('快照缺少配置文本、视图或归档附件');
  for(const key of ['selectedCapital','selectedScheme','selectedQuestion'])if(!Number.isInteger(data.ui[key])||data.ui[key]<0||data.ui[key]>(key==='selectedQuestion'?5:2))throw new Error('已保存的视图选择无效');
  if(data.ui.dataDraft!==undefined&&data.ui.dataDraft!==null&&typeof data.ui.dataDraft!=='string')throw new Error('证据编辑草稿须为文本');
  if(data.ui.overview!==undefined&&!['population','environment','state','evolution','governance'].includes(data.ui.overview))throw new Error('首页概览选择无效');
  if(data.task!==null){
    if(!data.task||typeof data.task.name!=='string'||typeof data.task.rawPrompt!=='string'||!Array.isArray(data.task.scenarios)||!['job-support-story','unconfigured',EVENT_MODEL,PERSONA_MODEL].includes(data.task.modelId))throw new Error('任务结构或模型标识不受支持');
    if(data.task.caseId!==data.evidence.case_id)throw new Error('任务与证据包编号不一致');
    if(data.task.scenarios.some(s=>!s||typeof s.name!=='string'))throw new Error('方案名称无效');
  }
  if(data.task?.modelId===PERSONA_MODEL){
    if(data.task.caseId!==EVENT_CASE_ID||!data.evidence.eventStudy||!data.evidence.personaStudy||data.story!==null||data.task.scenarios.length)throw new Error('画像回放不能混入其他模型或治理效果');
    const state=data.ui.personaView;
    if(!state||!['profile','control'].includes(state.runId)||!data.evidence.personaStudy.participants.some(p=>p.id===state.participantId)||!Number.isInteger(state.round)||state.round<1||state.round>12||!Number.isInteger(state.question)||state.question<0||state.question>5)throw new Error('画像回放的视图状态无效');
  } else if(data.evidence.personaStudy)throw new Error('画像结果只能由画像回放模型载入');
  if(data.task?.modelId===EVENT_MODEL){
    if(data.task.caseId!==EVENT_CASE_ID||!data.evidence.eventStudy||data.story!==null||data.task.scenarios.length)throw new Error('事件观察不能混入求职故事或未经观测的治理结果');
    const state=data.ui.eventView;
    if(state!==undefined){if(!state||typeof state!=='object'||!Number.isInteger(state.dayIndex)||state.dayIndex<0||state.dayIndex>=data.evidence.eventStudy.daily.length||!Number.isInteger(state.question)||state.question<0||state.question>5)throw new Error('事件观察状态无效');if(state.accountId!==null&&!data.evidence.eventStudy.accounts.some(a=>a.id===state.accountId))throw new Error('观察账号不存在');if(!['all',...data.evidence.eventStudy.groups.map(g=>g.id)].includes(state.groupId))throw new Error('观察话题不存在');}
  } else if(data.task?.modelId==='job-support-story'&&data.evidence.eventStudy)throw new Error('求职模型不能使用事件观察数据');
  if(data.story){if(!data.task||data.task.modelId!=='job-support-story')throw new Error('未适配的任务不能带入旧模型结果');validateSavedStoryState(data.story);for(const key of ['seed','recommendation','humanSlots','interventionDay'])if(data.task.storyParams?.[key]!==data.story.snapshot.params[key])throw new Error('配置参数与已保存的推演参数不一致');}
  return data;
}

export function emptyEvidence() {
  return {case_id:'NEW-CASE',case_label:'待接入数据',platform_name:'青境 SocialSim——青年多智能体社会计算平台',compiled_on:'',data_level:'未接入',sources:[],observations:[],derived_changes:[],missing_evidence:['尚未接入案例数据']};
}
