/** Recorded model outputs: no inference or model execution occurs when loading these files. */
import { EVENT_CASE_ID, buildEventEvidence } from './event-case.js';

export const PERSONA_MODEL = 'event-persona-replay';
export const PERSONA_STUDY_ID = 'concert-persona-comparison-20260915';
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const requireThat = (ok, message) => { if (!ok) throw new Error(message); };
const count = value => Number.isInteger(value) && value >= 0;
const date = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
const sha = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const unique = values => new Set(values).size === values.length;
const fileNames = ['final_states.json','generated_expressions.jsonl','initial_users.json','persona_initialization.json','seeds.json'];
const numericFields = ['trust','activity','receptivity','platform_habit'];
const fields = (value, names, label) => {
  requireThat(object(value) && Object.keys(value).length === names.length && names.every(name => Object.hasOwn(value,name)), `${label}字段不完整或包含未知字段`);
};
const strings = values => Array.isArray(values) && values.every(value => typeof value === 'string');
function validateExpressionSummary(summary, expressions, stimulusIds) {
  const distinct = new Set(expressions.map(e => e.textHash)).size;
  requireThat(summary.expressionCount === expressions.length && summary.distinctTextCount === distinct && summary.duplicateCount === expressions.length-distinct, '字面文本汇总与明细不一致');
  const rate = expressions.length ? (expressions.length-distinct)/expressions.length : null;
  requireThat(rate === null ? summary.duplicateRate === null : Number.isFinite(summary.duplicateRate) && Math.abs(summary.duplicateRate-rate)<1e-12, '字面重复比例与明细不一致');
  requireThat(Array.isArray(summary.targetCounts) && summary.targetCounts.length === stimulusIds.size && unique(summary.targetCounts.map(t => t.stimulusId)), '目标材料汇总不完整或重复');
  for (const target of summary.targetCounts) {
    fields(target,['stimulusId','count'],'目标材料汇总');
    requireThat(stimulusIds.has(target.stimulusId) && target.count === expressions.filter(e => e.stimulusId===target.stimulusId).length, '目标材料计数与评论关联不一致');
  }
}

export function validatePersonaStudy(study, eventStudy) {
  fields(study,['schemaVersion','id','title','source','participants','stimuli','runs','comparison','quality'],'画像对照');
  requireThat(object(study) && study.schemaVersion === 1 && study.id === PERSONA_STUDY_ID, '画像对照数据格式或标识不匹配');
  fields(study.source,['files','archives','observationStudyId','linkage','limitations'],'模拟来源');
  requireThat(typeof study.title === 'string' && typeof study.source.observationStudyId === 'string' && strings(study.source.limitations), '画像对照缺少标题或来源');
  requireThat(Array.isArray(study.source.files) && study.source.files.length === 10 && unique(study.source.files.map(f=>`${f.run}/${f.file}`)), '两组各需五份独立来源文件');
  for (const f of study.source.files) {
    fields(f,['run','file','sha256','rows'],'来源文件');
    requireThat(fileNames.includes(f.file) && ['profile','control'].includes(f.run) && sha(f.sha256) && count(f.rows), '模拟来源文件与校验值无效');
  }
  requireThat(Array.isArray(study.source.archives) && study.source.archives.length===2 && unique(study.source.archives.map(a=>a.run)), '应保留两份独立来源压缩包');
  for (const archive of study.source.archives) {
    fields(archive,['run','file','sha256'],'来源压缩包');
    requireThat(['profile','control'].includes(archive.run) && archive.file===`persona_${archive.run}.zip` && sha(archive.sha256), '来源压缩包标识或校验值无效');
  }
  fields(study.source.linkage,['matchedParticipants','selectedObservationAccounts','annotationRecordsForParticipants','method'],'观察账号关联');
  const linkage=study.source.linkage;
  requireThat(count(linkage.matchedParticipants) && count(linkage.selectedObservationAccounts) && count(linkage.annotationRecordsForParticipants) && typeof linkage.method==='string', '观察账号关联统计无效');
  requireThat(Array.isArray(study.participants) && study.participants.length === 12 && unique(study.participants.map(p => p.id)), '画像对照应包含 12 名独立配对参与者');
  requireThat(unique(study.participants.map(p=>p.sourceAccountId)), '不同参与者不能重复关联同一个观察账号');
  const ids = new Set(study.participants.map(p => p.id));
  for (const p of study.participants) {
    fields(p,['id','sourceAccountId','sourceAnnotationCount','age','region','profile','validIndicatorCount','indicators'],'参与者');
    requireThat(/^[A-L]$/.test(p.id) && typeof p.profile === 'string' && count(p.validIndicatorCount) && Array.isArray(p.indicators) && p.indicators.length === p.validIndicatorCount, '参与者画像或指标条目数无效');
    requireThat(p.age === null && p.region === null && /^A\d{4}$/.test(p.sourceAccountId) && count(p.sourceAnnotationCount), '参与者不可填入未提供的人口属性或原账号');
    requireThat(unique(p.indicators.map(i=>i.id)), '参与者画像编码不能重复');
    for (const indicator of p.indicators) {
      fields(indicator,['id','code'],'画像编码');
      requireThat(/^[A-Z]\d+$/.test(indicator.id) && count(indicator.code), '画像编码格式无效');
    }
    if (eventStudy) {
      const account=eventStudy.accounts.find(a=>a.id===p.sourceAccountId&&a.selected);
      requireThat(account && p.sourceAnnotationCount===account.posts+account.comments+account.historyPosts, '模拟参与者未匹配到事件观察的选定账号及其记录数');
    }
  }
  requireThat(linkage.matchedParticipants===ids.size && linkage.annotationRecordsForParticipants===study.participants.reduce((sum,p)=>sum+p.sourceAnnotationCount,0) && linkage.selectedObservationAccounts>=ids.size, '观察账号关联汇总与参与者明细不一致');
  if (eventStudy) requireThat(study.source.observationStudyId===eventStudy.id && linkage.selectedObservationAccounts===eventStudy.counts.selectedAccounts && linkage.selectedObservationAccounts===eventStudy.accounts.filter(p=>p.selected).length, '来源观察案例或选定账号口径不一致');
  requireThat(Array.isArray(study.stimuli) && study.stimuli.length === 4 && unique(study.stimuli.map(s => s.id)), '需要四份共享刺激材料');
  const stimuli = new Set(study.stimuli.map(s => s.id));
  for (const s of study.stimuli) {
    fields(s,['id','title','text','sourceType','sourceHash','at'],'刺激材料摘要');
    requireThat(/^S[1-4]$/.test(s.id) && typeof s.text==='string' && typeof s.title==='string' && s.sourceType==='synthetic_news_not_verified_reporting' && sha(s.sourceHash) && date(s.at), '刺激材料必须标为未核实的合成文本并保留原始校验值');
  }
  requireThat(Array.isArray(study.runs) && study.runs.length === 2 && unique(study.runs.map(r => r.id)), '模拟结果必须分成有画像和无画像两组');
  for (const run of study.runs) {
    fields(run,['id','label','usesPersona','status','participants','expressions','summary'],'模拟运行');
    requireThat(['profile','control'].includes(run.id) && run.usesPersona === (run.id === 'profile') && ['complete','partial'].includes(run.status), '运行条件或完整性无效');
    requireThat(run.label===(run.id==='profile'?'有画像':'无画像'), '运行名称不能混淆画像条件');
    requireThat(Array.isArray(run.participants) && run.participants.length === ids.size && unique(run.participants.map(p => p.id)) && run.participants.every(p => ids.has(p.id)), '两组参与者不能错配');
    requireThat(Array.isArray(run.expressions) && unique(run.expressions.map(e => e.id)), '评论记录标识须唯一');
    const pairs = new Set();
    for (const e of run.expressions) {
      fields(e,['id','participantId','round','at','kind','text','textHash','stimulusId','sourceLine'],'生成评论');
      const key = `${e.participantId}/${e.round}`;
      requireThat(ids.has(e.participantId) && Number.isInteger(e.round) && e.round >= 1 && e.round <= 12 && !pairs.has(key), '评论作者或轮次无效、重复');
      requireThat(new RegExp(`^${run.id==='profile'?'P':'C'}\\d{4}$`).test(e.id) && typeof e.text === 'string' && sha(e.textHash) && e.kind === 'comment' && stimuli.has(e.stimulusId) && date(e.at) && Number.isInteger(e.sourceLine) && e.sourceLine >= 1, '评论正文、来源或刺激关联无效');
      pairs.add(key);
    }
    requireThat(unique(run.expressions.map(e=>e.sourceLine)), '评论来源行号不能重复');
    requireThat(run.expressions.every(e=>e.sourceLine<=run.expressions.length), '评论来源行号超过已载入文件范围');
    let stateCount = 0, errorCount = 0, pendingCount = 0, maxStateRound = 0;
    for (const p of run.participants) {
      fields(p,['id','initialState','finalState','updates','errors','pendingCount'],'参与者运行记录');
      requireThat(typeof p.initialState === 'string' && typeof p.finalState === 'string' && Array.isArray(p.updates) && Array.isArray(p.errors) && count(p.pendingCount), '模拟状态结构无效');
      let previousRound = 0, previousText = p.initialState;
      for (const u of p.updates) {
        fields(u,['round','at','previousState','text','stimulusIds'],'状态检查点');
        requireThat(Number.isInteger(u.round) && u.round > previousRound && u.round <= 12 && u.round % 2 === 0 && date(u.at) && typeof u.text === 'string' && u.previousState === previousText, '文字状态轮次或前后链接不一致');
        requireThat(Array.isArray(u.stimulusIds) && u.stimulusIds.every(s => stimuli.has(s)), '状态指向不存在的刺激材料');
        previousRound = u.round; previousText = u.text; stateCount++; maxStateRound = Math.max(maxStateRound, u.round);
      }
      requireThat(p.finalState === previousText, '最终文字状态与最后检查点不一致');
      for (const error of p.errors) {
        fields(error,['stage','step','type','message'],'运行异常');
        requireThat(typeof error.stage === 'string' && typeof error.type === 'string' && typeof error.message === 'string' && count(error.step), '运行错误描述无效');
      }
      errorCount += p.errors.length;
      pendingCount += p.pendingCount;
    }
    const maxExpressionRound = Math.max(0, ...run.expressions.map(e => e.round));
    fields(run.summary,['expressionCount','distinctTextCount','duplicateCount','duplicateRate','targetCounts','stateCount','maxExpressionRound','maxStateRound','errorCount','pendingCount'],'运行汇总');
    validateExpressionSummary(run.summary,run.expressions,stimuli);
    requireThat(run.summary.stateCount === stateCount && run.summary.maxExpressionRound === maxExpressionRound && run.summary.maxStateRound === maxStateRound && run.summary.errorCount === errorCount && run.summary.pendingCount===pendingCount, '运行汇总与明细不一致');
    requireThat(run.status !== 'complete' || (errorCount === 0 && run.participants.every(p => !p.pendingCount && p.updates.at(-1)?.round === 12 && Array.from({length:12},(_,i)=>i+1).every(round=>pairs.has(`${p.id}/${round}`))) && maxExpressionRound === 12), '不完整的运行不能标记已完成');
    for (const file of study.source.files.filter(f=>f.run===run.id)) {
      const expectedRows=file.file==='generated_expressions.jsonl'?run.expressions.length:file.file==='seeds.json'?stimuli.size:ids.size;
      requireThat(file.rows===expectedRows, '来源文件条数与载入明细不一致');
    }
  }
  fields(study.comparison,['pairedParticipants','expressionRounds','stateRounds','runs','textEqualityRule','targetMeaning','stateWindowMeaning'],'共同窗口对照');
  requireThat(object(study.comparison) && JSON.stringify(study.comparison.expressionRounds) === '[1,11]' && JSON.stringify(study.comparison.stateRounds) === '[2,4,6,8,10]', '共同对照窗口不一致');
  requireThat(study.comparison.pairedParticipants===ids.size && ['textEqualityRule','targetMeaning','stateWindowMeaning'].every(k=>typeof study.comparison[k]==='string') && Array.isArray(study.comparison.runs) && study.comparison.runs.length===2 && unique(study.comparison.runs.map(r=>r.runId)), '共同窗口对照条目不完整');
  for (const run of study.runs) {
    const commonSummary=study.comparison.runs.find(r=>r.runId===run.id);
    fields(commonSummary,['runId','expressionCount','distinctTextCount','duplicateCount','duplicateRate','targetCounts','stateCount'],'共同窗口运行汇总');
    const commonExpressions=run.expressions.filter(e=>e.round>=1&&e.round<=11);
    validateExpressionSummary(commonSummary,commonExpressions,stimuli);
    requireThat(commonSummary.stateCount===run.participants.reduce((sum,p)=>sum+p.updates.filter(u=>study.comparison.stateRounds.includes(u.round)).length,0), '共同状态计数与检查点明细不一致');
    for (const id of ids) {
      requireThat(run.expressions.filter(e => e.participantId === id && e.round <= 11).length === 11, '共同评论窗口有缺失');
      requireThat(study.comparison.stateRounds.every(round => run.participants.find(p => p.id === id).updates.some(u => u.round === round)), '共同文字状态检查点有缺失');
    }
  }
  fields(study.quality,['numericStateFieldsUnchanged','numericFields','notes'],'数据质量');
  requireThat(object(study.quality) && study.quality.numericStateFieldsUnchanged === true && Array.isArray(study.quality.notes), '不得把未变化的数值字段解释为心理变化');
  requireThat(strings(study.quality.notes) && Array.isArray(study.quality.numericFields) && study.quality.numericFields.length===numericFields.length && unique(study.quality.numericFields) && study.quality.numericFields.every(f=>numericFields.includes(f)), '数据质量说明或原始数值字段口径无效');
  return study;
}

export function personaPrompt(study) {
  return `案例名称：演唱会与低保资格争议。群体与基线：使用已匹配到事件观察资料的 ${study.participants.length} 名匿名数字参与者 A–L，配对比较有画像和无画像输入；年龄与人口属性未提供。社会/AI环境：使用两份运行文件共享的 4 份合成刺激材料，回放大模型已经生成的评论与文字状态，不将材料当成核实新闻。互动与治理：逐轮查看参与者回应了哪份材料以及记录的状态更新；本次比较画像条件，不计算治理效果。数据：载入 persona_profile 与 persona_control，分别保留 144/132 条评论、72/60 条状态记录；共同评论窗口为第 1–11 轮，状态比较为第 2、4、6、8、10 轮。无画像组末阶段报错，保留缺口；只回放已导入结果，不现场重新运行大模型。保存为第二案例的新版本，保留原事件观察版本。`;
}

export function matchesPersonaPrompt(text,{eventContext=false}={}) {
  if(typeof text!=='string')return false;
  // A generic mention of persona is not permission to substitute this event.
  const rejected=/(?:不要|不用|不使用|不想|不需要|无需|不再|别用|取消|排除|不是|不做)[^。；;\n]{0,18}(?:persona|画像对照|有画像|无画像)/i.test(text);
  if(rejected)return false;
  const namedCase=text.match(/(?:案例名称|新案例|新题材|研究主题)[：:]\s*([^。；;\n]+)/)?.[1];
  if(namedCase&&!/演唱会|低保|赴港追星/.test(namedCase))return false;
  const files=/(?<![a-z0-9_])persona_profile(?:\.zip)?(?![a-z0-9_])/i.test(text)&&/(?<![a-z0-9_])persona_control(?:\.zip)?(?![a-z0-9_])/i.test(text);
  if(files)return true;
  const topic=/演唱会|低保资格|赴港追星/.test(text);
  const dual=/有画像[\s\S]{0,40}无画像|无画像[\s\S]{0,40}有画像|画像对照/.test(text);
  if(!dual)return false;
  if(topic)return true;
  // Context enables a short follow-up, but not an explicit unrelated scenario.
  if(/新案例|全新案例|新题材|换个案例|另一个案例|校园环保|求职|就业|婚恋|动物保护/.test(text))return false;
  if(!eventContext)return false;
  const remaining=text.replace(/当前案例|这个案例|本案例|当前事件|这个事件|有画像|无画像|画像对照|输入条件|两种条件|对照条件|对照|对比|比较|回放|查看|加载|载入|切换|加入|增加|添加|继续|使用|请|帮我|做|一个|一下|一组|一份|一轮|的|与|和|及|或/g,'').replace(/[\s，,。.!！?？:：；;、/／—–\-+()（）]/g,'');
  return remaining==='';
}
export function buildPersonaTask(study, rawPrompt = personaPrompt(study)) {
  return {caseId:EVENT_CASE_ID, name:'演唱会与低保资格争议', rawPrompt, modelId:PERSONA_MODEL, dataMode:'recorded_model_outputs', scenarios:[], sections:['12 名匿名参与者；有画像 / 无画像配对','4 份共享合成材料；12 轮记录回放','画像条件比较；不代表治理效应','两份运行输出；控制组末阶段未完成']};
}
export function buildPersonaEvidence(eventStudy, personaStudy) {
  validatePersonaStudy(personaStudy, eventStudy);
  const evidence = buildEventEvidence(eventStudy);
  return {...evidence, compiled_on:'2026-09-15', data_level:'事件采集背景与已导入模型输出分层保存；合成刺激未核实，文字状态非真实心理测量', personaStudy,
    sources:[...evidence.sources, ...personaStudy.source.files.map((f,i) => ({id:`M${i+1}`, title:`${f.run}/${f.file}`, filename:f.file, sha256:f.sha256, rows:f.rows, purpose:'用户提供的模拟文件；匿名规范化后保存，非真实参与者测量'}))],
    missing_evidence:[...evidence.missing_evidence, '模型完整参数、随机种子、执行提示词和独立重复运行未提供。','无画像组末阶段报错，最后一轮评论与最终状态检查点缺失。','已生成文字存在重复和身份串写风险，不能作为个人经历或模型有效性的证明。']};
}
