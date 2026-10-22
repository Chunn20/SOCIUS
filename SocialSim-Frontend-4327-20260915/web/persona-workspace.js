/** Fixed, imported model runs. Playback never sends prompts or invents missing results. */
const VIEWS = new Set(['config','agents','run','mindset','compare','results']);
const DEFAULT_STATE = Object.freeze({runId:'profile',participantId:'A',round:1,question:0});
const arr = value => Array.isArray(value) ? value : [];
const h = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const integer = (value, low, high, fallback=low) => Number.isFinite(Number(value)) ? Math.max(low,Math.min(high,Math.trunc(Number(value)))) : fallback;
const fmt = value => new Intl.NumberFormat('zh-CN').format(Number.isFinite(value)?value:0);
const percent = (n,d) => d ? `${(100*n/d).toFixed(1)}%` : '未提供';
const excerpt = (text,n=160) => String(text || '').length>n ? `${String(text).slice(0,n)}…` : String(text || '');
const label = id => id==='profile'?'有画像':'无画像';
const stamp = value => value ? String(value).replace('T',' ').replace(/(?:\.\d+)?(?:\+08:00|Z)$/,'').slice(0,19) : '未记录';
const maxRound = study => Math.max(12,...arr(study?.runs).flatMap(run=>arr(run.expressions).map(row=>row.round || 0)));
const hash = row => row.textHash || row.text || '';
const rowFor = (run,id) => arr(run?.participants).find(row=>row.id===id);
const stateAt = (run,id,round) => arr(rowFor(run,id)?.updates).filter(row=>row.round<=round).sort((a,b)=>b.round-a.round)[0] || null;

export function normalizePersonaState(study, input={}) {
  const source=input && typeof input==='object'?input:{};
  return {
    runId:arr(study?.runs).some(run=>run.id===source.runId)?source.runId:(arr(study?.runs)[0]?.id || 'profile'),
    participantId:arr(study?.participants).some(row=>row.id===source.participantId)?source.participantId:(arr(study?.participants)[0]?.id || 'A'),
    round:integer(source.round,1,maxRound(study)),
    question:integer(source.question,0,5)
  };
}

/** All comparisons use the shared expression window or paired recorded checkpoints. */
export function personaReport(study={},task={}) {
  const bounds=arr(study.comparison?.expressionRounds).length===2?study.comparison.expressionRounds:[1,11];
  const checkpoints=arr(study.comparison?.stateRounds).length?study.comparison.stateRounds:[2,4,6,8,10];
  const runs=arr(study.runs).map(run=>{
    const expressions=arr(run.expressions), common=expressions.filter(row=>row.round>=bounds[0]&&row.round<=bounds[1]);
    const updates=arr(run.participants).flatMap(row=>arr(row.updates));
    const uniqueTexts=new Set(common.map(hash)).size;
    const targets=arr(study.stimuli).map(stimulus=>({id:stimulus.id,title:stimulus.title,count:common.filter(row=>row.stimulusId===stimulus.id).length}));
    const dominant=targets.slice().sort((a,b)=>b.count-a.count)[0]||null;
    return {id:run.id,label:label(run.id),status:run.status,usesPersona:Boolean(run.usesPersona),participantCount:arr(run.participants).length,
      expressionCount:expressions.length,stateCount:updates.length,maxExpressionRound:Math.max(0,...expressions.map(row=>row.round)),maxStateRound:Math.max(0,...updates.map(row=>row.round)),
      errorCount:arr(run.participants).reduce((sum,row)=>sum+arr(row.errors).length,0),pendingCount:arr(run.participants).reduce((sum,row)=>sum+(row.pendingCount||0),0),
      common:{expressionCount:common.length,uniqueTexts,repeatedBeyondFirst:common.length-uniqueTexts,repeatRate:common.length?(common.length-uniqueTexts)/common.length:null,
        stateCount:updates.filter(row=>checkpoints.includes(row.round)).length,targets,dominant}};
  });
  const p=runs.find(run=>run.id==='profile'),c=runs.find(run=>run.id==='control');
  const findings=[
    {title:'同一批人，两种输入条件',value:`${arr(study.participants).length} 名配对智能体`,text:`两组使用相同的匿名个体和 ${arr(study.stimuli).length} 份合成材料；有画像组加入画像描述，无画像组未加入该描述。`,boundary:'年龄、职业与地区未知；画像是模型输入，不是经过验证的人格测量。缺少完整执行配置，不能审计全部运行条件。'},
    {title:'表达差异可以逐条核查',value:p&&c?`${p.common.uniqueTexts} / ${c.common.uniqueTexts} 种文本`:'等待可比结果',text:p&&c?`共同第 ${bounds[0]}—${bounds[1]} 轮内，两组各 ${p.common.expressionCount} 条评论。有画像组有 ${p.common.uniqueTexts} 种、无画像组有 ${c.common.uniqueTexts} 种字面不同的完整文本。`:'需要两组共有的完整表达轮次后再比较。',boundary:'按原始完整文本的 SHA-256 去重；字面不同不等于立场多样性、心理变化或模拟更真实。'},
    {title:'完整性决定比较边界',value:p&&c?`${p.maxStateRound} / ${c.maxStateRound} 轮状态`:'保留缺失',text:c?`无画像组有 ${c.errorCount} 条运行异常、${c.pendingCount} 条待处理经验；最后可用状态在第 ${c.maxStateRound} 轮。状态对照仅使用第 ${checkpoints.join('、')} 轮。`:'未提供状态记录，不填补为零。',boundary:'第 12 轮异常是输入长度范围错误；时间戳到达终点不代表完成。不能把有画像第 12 轮与无画像第 10 轮当作同步终态。'}
  ];
  return {schemaVersion:1,kind:'imported-persona-comparison',studyId:study.id||null,title:study.title||'演唱会争议｜画像条件对照',taskName:task.name||task.title||'',
    participantCount:arr(study.participants).length,stimulusCount:arr(study.stimuli).length,expressionRounds:bounds.slice(),stateRounds:checkpoints.slice(),runs,findings,
    source:study.source||{},quality:study.quality||{},boundaries:[
      '这里回放已导入的模型结果，不会调用大模型重新推演；修改参数需要另行运行并导入新版本。',
      '材料为合成、未核实的情境刺激，不作为新闻事实；模拟时钟不等于真实事件发生顺序。',
      '页面材料文字是原刺激的中性编辑摘要，不是实际输入模型的逐字原文；材料 SHA-256 对应来源中的原始刺激全文，不对应摘要。',
      '生成的评论和文本状态不是真实人的表达或心理，第一人称经历可能存在身份串写，不能作为真实个人经历。',
      '信任、活跃度、接受度与平台习惯数值在初始和末态均为 0.5；变化记录在文本中，不能绘制为量化心理趋势。',
      '评论指向材料不等于完整曝光记录；没有足够的推荐、接触或人际交互日志来识别完整机制。',
      '这是画像条件对照，不是治理效果实验；运行长度不同、评论对象分布不同且配置不完整，不能给出画像的独立因果效应。',
      '每种条件只有一份运行，缺少重复种子、人工标注与真实后测，不能证明稳定性或真实性。',
      ...arr(study.source?.limitations)]};
}

export function buildPersonaBriefMarkdown(study,task) {
  const report=personaReport(study,task);
  // Both archives use the same filenames; keep condition names explicit in the brief.
  const r={...report,source:{...report.source,files:arr(report.source.files).map(file=>({...file,name:`${file.run?`${label(file.run)} / `:''}${file.name||file.file||'来源文件'}`}))}};
  return `# ${r.title}｜画像对照简报\n\n研究任务：${r.taskName||'查看有画像与无画像两份已导入模拟结果'}。\n\n## 一、本次研究什么\n\n在同一争议情境与同一批匿名个体下，核对加入画像描述与不加入画像描述时的生成表达、文本状态及运行完整性。本文是固定运行的描述性比较，不是治理效果检验。\n\n## 二、使用哪些人群与数据\n\n${r.participantCount} 名配对智能体，${r.stimulusCount} 份合成且未核实的情境材料。年龄、地区、职业未知；画像是提供给模型的输入描述。事件采集背景、合成材料与模型输出分层保存，不能相互替代。\n\n## 三、比较哪些条件\n\n| 条件 | 评论总数 | 文本状态总数 | 最后评论轮 | 最后状态轮 | 运行异常 |\n| --- | ---: | ---: | ---: | ---: | ---: |\n${r.runs.map(run=>`| ${run.label} | ${run.expressionCount} | ${run.stateCount} | ${run.maxExpressionRound} | ${run.maxStateRound} | ${run.errorCount} |`).join('\n')}\n\n共同表达窗口：第 ${r.expressionRounds.join('—')} 轮。共同状态检查点：第 ${r.stateRounds.join('、')} 轮。轮次不是天数，模拟时间戳不是已核实事件时间。\n\n## 四、三条主要发现\n\n${r.findings.map((item,i)=>`${i+1}. **${item.title}**：${item.text}\n\n   边界：${item.boundary}`).join('\n\n')}\n\n## 五、哪些青年群体最敏感\n\n尚不能确定。缺少可验证的人口属性、统一的状态量表与人工标注。可以按 A—L 逐一核对文本，不能把指标数量当作敏感度分数。\n\n## 六、哪一种治理方案效果最好\n\n本次没有治理方案实验，不能排序治理效果。有画像与无画像是模型输入条件，不是治理措施。\n\n## 七、通过什么机制产生作用\n\n可以追溯评论所指向的材料与状态更新关联的材料 ID，但缺少完整曝光、推荐与人际互动日志，不能把这条关联链解释为完整因果机制。\n\n## 八、不确定性与适用边界\n\n${r.boundaries.map(note=>`- ${note}`).join('\n')}\n\n## 九、建议下一步\n\n1. 修复无画像运行第 12 轮异常，保留原版本并导入新的完整运行。\n2. 保留执行模型、提示词、温度、随机种子及完整接触日志；使用相同轮次与条件进行多次重复。\n3. 为状态与表达建立人工标注规范，检查生成内容的身份串写和重复问题，再使用真实后测检验有效性。\n\n## 十、参数与证据附件\n\n| 条件 | 共同窗口评论 | 不同完整文本 | 首次以外重复评论 | 共同检查点状态 |\n| --- | ---: | ---: | ---: | ---: |\n${r.runs.map(run=>`| ${run.label} | ${run.common.expressionCount} | ${run.common.uniqueTexts} | ${run.common.repeatedBeyondFirst} | ${run.common.stateCount} |`).join('\n')}\n\n字面去重使用原始完整文本的 SHA-256，避免匿名化后的文字替换改变计数。完整证据可从结果中心下载脱敏 JSON；保留轮次、材料关联、来源行号与运行异常。\n\n${arr(r.source.files).map(file=>`- ${file.name||file.file||'来源文件'}：SHA-256 \`${file.sha256||file.sourceHash||'未提供'}\``).join('\n')}\n`;
}

export function createPersonaWorkspace(hooks={}) {
  let state={...DEFAULT_STATE},currentView='config',timer=null;
  const doc=typeof document==='undefined'?null:document;
  const study=()=>hooks.getEvidence?.()?.personaStudy||null;
  const run=()=>arr(study()?.runs).find(row=>row.id===state.runId)||arr(study()?.runs)[0];
  const person=()=>arr(study()?.participants).find(row=>row.id===state.participantId)||arr(study()?.participants)[0];
  const button=(text,attrs='',primary=false)=>`<button type="button" class="button${primary?'':' secondary'}" ${attrs}>${text}</button>`;
  const note=text=>`<p class="ps-note">${text}</p>`;
  const shell=body=>`<div class="ps-workspace" data-ps-workspace>${body}</div>`;
  const head=(title,copy,actions='')=>`<header class="ps-head"><div><span class="overline">固定运行 · 画像条件对照</span><h1>${title}</h1><p>${copy}</p></div>${actions?`<div class="ps-head-actions">${actions}</div>`:''}</header>`;
  const stats=items=>`<dl class="ps-stats">${items.map(([name,value,detail])=>`<div><dt>${h(name)}</dt><dd>${h(value)}</dd><small>${h(detail||'')}</small></div>`).join('')}</dl>`;
  const condition=()=>`<div class="ps-condition" role="group" aria-label="选择画像条件">${arr(study()?.runs).map(item=>`<button type="button" data-ps-run="${h(item.id)}" aria-pressed="${state.runId===item.id}" class="ps-${h(item.id)}">${h(label(item.id))}${item.status==='partial'?'<span>部分完成</span>':''}</button>`).join('')}</div>`;
  const personSelect=()=>`<label class="ps-select">匿名个体<select data-ps-person aria-label="选择匿名个体">${arr(study()?.participants).map(item=>`<option value="${h(item.id)}"${item.id===state.participantId?' selected':''}>${h(item.id)}</option>`).join('')}</select></label>`;
  const questionTitles=['谁的变化最大？','何时出现差异？','什么材料有关？','画像如何起作用？','结果是否稳定？','换参数仍成立吗？'];
  function sourceDetails() {
    return `<details class="ps-disclosure"><summary>来源校验与数据口径</summary><p>原始文件独立留存，页面使用脱敏、结构化的导入结果。不是在线重新计算。</p><ul class="ps-source-list">${arr(study()?.source?.files).map(file=>`<li><strong>${file.run?`${h(label(file.run))} / `:''}${h(file.name||file.file||'来源文件')}</strong><code>SHA-256 ${h(file.sha256||file.sourceHash||'未提供')}</code></li>`).join('')}</ul><ul>${personaReport(study()).boundaries.map(text=>`<li>${h(text)}</li>`).join('')}</ul></details>`;
  }
  function renderConfig() {
    const s=study(),report=personaReport(s),prompt=hooks.getPrompt?.()||hooks.getTask?.()?.rawPrompt||'使用演唱会与低保资格争议案例，查看同一批 12 名匿名智能体在有画像与无画像条件下的固定模拟结果。保留 4 份合成材料，按共同轮次核对评论与文本状态，不补造缺失数据，也不将两种条件解释为治理措施。';
    const items=[['群体与基线',`${report.participantCount} 名配对智能体`,'同一批 A—L；有画像加入描述，无画像不加入。','画像来自提供的初始化文件。年龄、职业、地区未知，不能将这批个体视为代表性青年样本。'],['社会 / AI 环境',`${report.stimulusCount} 份合成材料`,'演唱会消费与福利资格争议。','材料是合成且未核实的情境刺激，不是已验证的新闻报道；模型与推荐参数的完整执行配置尚未提供。'],['互动与对照','有画像 / 无画像','回放评论及文本状态；不设置治理效果。','生成表达均为对材料的评论，不足以重建智能体之间的完整互动网络。画像条件不等于治理干预。'],['数据与轮次','共同第 1—11 轮','状态对照为第 2、4、6、8、10 轮。','有画像有第 12 轮结果；无画像第 12 轮异常，最后状态在第 10 轮。导入新运行时保存新版本，原始快照不覆盖。']];
    return shell(head('同一事件，两种画像条件','事件采集提供背景；这次深入查看模型已经生成的过程与表达。',button('自然交互配置','data-ps-open-chat',true))+stats([['配对个体',report.participantCount,'两组使用相同 ID'],['合成材料',report.stimulusCount,'未核实情境刺激'],['可比表达轮次','1—11','每组 132 条评论']])+`<section class="ps-config-grid">${items.map((item,i)=>`<article><span class="ps-number">0${i+1}</span><div><h2>${item[0]}</h2><strong>${h(item[1])}</strong><p>${h(item[2])}</p><details><summary>查看口径</summary><p>${h(item[3])}</p></details></div></article>`).join('')}</section><section class="ps-prompt"><div><h2>用一句话开始研究</h2><p>${h(excerpt(prompt,235))}</p></div>${button('查看 / 复制描述','data-ps-prompt')}</section>${note('当前页面是已保存运行的配置说明；自然交互可组织研究任务，但不会将新参数直接计算为新结果。')}${sourceDetails()}`);
  }
  function renderAgents() {
    const p=person(),profile=String(p?.profile||'未提供画像描述');
    return shell(head('十二个体，成对查看','选择同一个体，核对输入画像与两组输出；字母是匿名标识。',button('跟随此个体回放 →','data-ps-navigate="run"',true))+`<div class="ps-people-layout"><section class="ps-people"><div class="ps-section-head"><h2>A—L 匿名个体</h2><span>同一批人 · 两种条件</span></div><div class="ps-person-grid">${arr(study()?.participants).map(item=>`<button type="button" data-ps-select-person="${h(item.id)}" aria-pressed="${state.participantId===item.id}"><strong>${h(item.id)}</strong><span>${fmt(item.validIndicatorCount)} 项输入指标</span></button>`).join('')}</div>${note('指标数量表示已有画像信息的条目数，不是心理分数或人格强度。')}</section><section class="ps-profile"><div class="ps-profile-title"><span class="ps-monogram">${h(p?.id)}</span><div><h2>匿名个体 ${h(p?.id)}</h2><p>事件观察账户 ${h(p?.sourceAccountId||'未关联')}</p></div></div><p class="ps-profile-copy">${h(excerpt(profile,205))}</p>${button('完整画像与指标','data-ps-profile')}<div class="ps-profile-facts"><span>年龄 <b>未知</b></span><span>职业 <b>未知</b></span><span>地区 <b>未知</b></span></div></section></div><section class="ps-paired ps-initial"><article class="ps-profile"><span class="ps-kicker">有画像 · 输入描述</span><h2>保留该个体的差异信息</h2><p>${h(excerpt(profile,115))}</p></article><article class="ps-control"><span class="ps-kicker">无画像 · 空描述</span><h2>不注入画像描述</h2><p>沿用同一匿名个体和初始数值字段；画像描述在初始化时留空。</p></article></section>${note('画像是模型输入。模型后续生成的第一人称经历不等于该个体的真实经历，不能补作人口属性。')}`);
  }
  function roundStrip() {
    const row=arr(run()?.expressions).find(item=>item.round===state.round),missing=!row;
    return `<section class="ps-round-strip"><div><strong>第 <b data-ps-round-label>${state.round}</b> / ${maxRound(study())} 轮</strong><span>${missing?'该轮没有已导入评论':`${h(stamp(row.at))} · 模拟时钟`}</span></div><input type="range" min="1" max="${maxRound(study())}" step="1" value="${state.round}" data-ps-round aria-label="回放轮次" aria-valuetext="第 ${state.round} 轮"><div class="ps-round-ends"><span>第 1 轮</span><span>轮次不是天数</span><span>第 ${maxRound(study())} 轮</span></div></section>`;
  }
  function renderRun() {
    const r=run(),p=person(),expression=arr(r?.expressions).find(row=>row.participantId===state.participantId&&row.round===state.round),update=stateAt(r,state.participantId,state.round),stimulus=arr(study()?.stimuli).find(row=>row.id===expression?.stimulusId),errors=arr(rowFor(r,state.participantId)?.errors),atError=errors.some(error=>error.step<=state.round),current=arr(r?.expressions).filter(row=>row.round===state.round);
    const actions=`${button('上一轮',`data-ps-step="-1"${state.round<=1?' disabled':''}`)}${button(timer?'暂停回放':'开始回放',`data-ps-play aria-pressed="${timer!==null}"`,true)}${button('下一轮',`data-ps-step="1"${state.round>=maxRound(study())?' disabled':''}`)}`;
    const stateCaption=update?(update.round===state.round?'本轮新增的状态记录':`最近记录：第 ${update.round} 轮 · 本轮未更新`):'尚未到首个状态检查点';
    return shell(head('推演过程，可以逐步读懂','这里只播放已导入记录。选择一个体，看材料、表达与状态如何关联。',actions)+`<div class="ps-toolbar">${condition()}${personSelect()}<span class="ps-readonly">固定结果回放</span></div>${roundStrip()}${atError?`<div class="ps-warning" role="status"><strong>无画像运行在第 12 轮出现异常</strong><span>本轮结果缺失；最近文本状态仍为第 10 轮，不自动填补。</span>${button('查看运行记录','data-ps-error')}</div>`:''}<section class="ps-process" aria-label="当前轮次记录链"><article><span class="ps-kicker">01 · 评论指向的材料</span><h2>${h(stimulus?.title||'本轮无关联材料')}</h2><p>${h(stimulus?.text?excerpt(stimulus.text,145):'没有评论记录，不能推断本轮接触了什么信息。')}</p><div class="ps-process-bottom"><span class="ps-tag">合成材料摘要 · 未核实</span>${stimulus?button('摘要与来源',`data-ps-stimulus="${h(stimulus.id)}"`):''}</div></article><article class="ps-expression"><span class="ps-kicker">02 · 个体 ${h(p?.id)} 的生成评论</span><h2>${expression?'表达被记录下来':'本轮评论缺失'}</h2><blockquote>${h(expression?excerpt(expression.text,190):'该轮没有已导入评论。缺失不代表沉默或没有态度。')}</blockquote><div class="ps-process-bottom"><span class="ps-tag ps-neutral">模型生成</span>${expression?button('完整评论',`data-ps-expression="${h(expression.id)}"`):''}</div></article><article><span class="ps-kicker">03 · 文本状态</span><h2>${h(stateCaption)}</h2><p>${h(update?excerpt(update.text,170):'状态以离散检查点保存，首个检查点为第 2 轮。不会把每次评论即时换算为心理分数。')}</p><div class="ps-process-bottom"><span class="ps-tag ps-neutral">${update?`第 ${update.round} 轮记录`:'尚无状态记录'}</span>${update?button('完整状态',`data-ps-state="${update.round}" data-ps-state-run="${h(r.id)}"`):''}</div></article></section><div class="ps-under-process"><span>本轮记录 <b>${current.length}</b> 条评论</span><span>当前个体累计 <b>${arr(r?.expressions).filter(row=>row.participantId===state.participantId&&row.round<=state.round).length}</b> 条</span><span>最近状态检查点 <b>${update?`第 ${update.round} 轮`:'未到达'}</b></span></div>${note('箭头顺序表示可核对的记录关联，不是完整的因果机制；材料卡展示中性摘要而非模型输入原文，材料与模型文字都不能当作真实新闻或真实个人经历。')}`);
  }
  function checkpoints() {
    return `<div class="ps-checkpoint-chart" role="group" aria-label="两组离散文本状态检查点">${arr(study()?.runs).map(r=>`<div class="ps-checkpoint-row ps-${h(r.id)}"><strong>${h(label(r.id))}</strong><div class="ps-checkpoints">${[2,4,6,8,10,12].map(round=>{const actual=arr(rowFor(r,state.participantId)?.updates).some(row=>row.round===round);return `<button type="button" class="${actual?'is-recorded':'is-missing'}${state.round===round?' is-current':''}" data-ps-checkpoint="${round}" data-ps-checkpoint-run="${h(r.id)}" aria-pressed="${state.round===round&&state.runId===r.id}" aria-label="${h(label(r.id))}第 ${round} 轮${actual?'，查看状态':'，缺失'}"><i aria-hidden="true"></i><span>${round}</span>${!actual?'<small>缺失</small>':''}</button>`;}).join('')}</div></div>`).join('')}<div class="ps-checkpoint-key"><span><i></i>已记录状态</span><span><i class="is-missing"></i>未完成检查点</span><span>横向位置仅表示轮次</span></div></div>`;
  }
  function stateCard(r) {
    const exact=arr(rowFor(r,state.participantId)?.updates).find(row=>row.round===state.round),latest=stateAt(r,state.participantId,state.round),missing=state.round===12&&!exact;
    return `<article class="ps-${h(r.id)}${missing?' ps-state-missing':''}"><span class="ps-kicker">${h(label(r.id))} · 个体 ${h(state.participantId)}</span><h2>${exact?`第 ${state.round} 轮状态`:missing?'第 12 轮状态缺失':latest?`沿用第 ${latest.round} 轮记录`:'首个检查点尚未到达'}</h2><p>${h(exact?excerpt(exact.text,205):missing?'运行出现异常，不能用第 10 轮状态代替本轮结果。可返回第 10 轮，在共同检查点逐条核对。':latest?excerpt(latest.text,205):'第 1 轮没有状态记录。选择第 2 轮开始查看，不补造初始文本。')}</p>${exact||(!missing&&latest)?button('阅读完整文本',`data-ps-state="${(exact||latest).round}" data-ps-state-run="${h(r.id)}"`):''}<small>${exact?`关联材料：${arr(exact.stimulusIds).map(h).join('、')||'未记录'}`:missing?'缺失不等于零或没有变化':'不会在检查点之间插值'}</small></article>`;
  }
  function renderMindset() {
    return shell(head('从离散记录，读状态轨迹','文本记录才是本次可查看的状态证据。选择轮次，成对核对同一个体。',personSelect())+checkpoints()+`<section class="ps-paired ps-state-pair">${arr(study()?.runs).map(stateCard).join('')}</section><section class="ps-measurement-note"><div><span class="ps-kicker">为什么没有心理趋势曲线</span><h2>数值字段没有更新，不能画成心理变化</h2></div><p>信任、活跃度、接受度、平台习惯在初始和末态均为 <b>0.5</b>。本页不把生成文本擅自转换为分数；量化结论需要独立标注与测量依据。</p></section>${note('生成的“我曾经……”等经历可能来自材料内容串写；请作为输出质量问题核查，不要当作真实人物背景。')}`);
  }
  function renderCompare() {
    const report=personaReport(study());
    return shell(head('画像改变输入，结果需要检验','在共同窗口内比较表达形式与记录完整性，不把文本差异当成治理效果。',button('查看比较口径','data-ps-comparison-method'))+`<section class="ps-compare-intro"><div><strong>1—11</strong><span>共同表达轮次</span></div><p>两组均保留 <b>132 条</b> 评论。以下以相同轮次为分母，按原始完整文本去重。</p></section><section class="ps-comparison-bars">${report.runs.map(r=>`<article class="ps-${h(r.id)}"><div class="ps-section-head"><h2>${h(r.label)}</h2><span>${r.common.expressionCount} 条评论</span></div><div class="ps-main-value"><strong>${r.common.uniqueTexts}</strong><span>种字面不同的完整文本</span></div><div class="ps-count-bar" role="img" aria-label="${h(r.label)}，${r.common.expressionCount} 条评论中，${r.common.uniqueTexts} 种不同完整文本，首次之外重复 ${r.common.repeatedBeyondFirst} 条"><i style="width:${r.common.expressionCount?r.common.uniqueTexts/r.common.expressionCount*100:0}%"></i></div><div class="ps-bar-caption"><span>不同文本 ${r.common.uniqueTexts}</span><span>首次以外重复 ${r.common.repeatedBeyondFirst}</span></div><dl class="ps-compare-facts"><div><dt>字面重复比例</dt><dd>${percent(r.common.repeatedBeyondFirst,r.common.expressionCount)}</dd></div><div><dt>评论主要指向</dt><dd>${h(r.common.dominant?.id||'未记录')} · ${r.common.dominant?percent(r.common.dominant.count,r.common.expressionCount):'未提供'}</dd></div></dl></article>`).join('')}</section>${note('条形从零开始，总长为各组共同窗口的评论数；有色段是不同文本数，其余为首次以外的重复。字面不同不是“观点更丰富”或“模拟更准确”。')}<section class="ps-comparison-boundary"><div><h2>状态只比共同检查点</h2><p>第 2、4、6、8、10 轮 · 每组 ${report.runs[0]?.common.stateCount||0} 条状态</p>${button('逐个体核对状态 →','data-ps-navigate="mindset"')}</div><div><h2>尚不能判断哪组更真实</h2><p>两组评论对象分布不同，无画像运行未完整结束，执行参数也不完整。需补齐运行、统一条件与人工后测。</p>${button('查看材料指向分布','data-ps-targets')}</div></section>`);
  }
  function inquiry() {
    const report=personaReport(study()),answers=[
      ['先核对文本，再定义“变化”','现有文件没有有效的心理变化分数，也没有可验证的人口分组。可以逐个查看 A—L 的状态文字，不能据此评出最敏感青年群体。','到“状态轨迹”选择同一个体与共同检查点，再依据统一编码规则开展标注。'],
      ['最早可核对的是第 2 轮状态','文本状态从第 2 轮开始记录，每两轮一个检查点。可逐点比较，但无法由稀疏记录推断差异首次发生的准确时刻。','第 1 轮评论已存在；评论表达与状态更新是不同层次的记录。'],
      ['材料关联可追溯，完整接触链仍缺失','每条评论记录其父材料，状态更新也保留关联材料 ID。点击材料与完整状态可以逐条核对。','评论目标不是完整曝光记录，缺少推荐候选、排序、阅读和完整人际互动日志，不能确认哪条内容造成了变化。'],
      ['画像是输入条件，不是治理措施','有画像组加入输入画像，无画像组初始画像描述为空。同一个体可以成对查看两组输出。','运行长度、评论材料分布和执行配置并未完全对齐，不能把所有差异归因于画像，更不能解释为治理效果。'],
      ['当前不能给出稳定性结论',`共同窗口各 ${report.runs[0]?.common.expressionCount||0} 条评论来自各一份运行，不是多次重复实验；字面重复也不等于统计稳定。`,'需要重复随机种子、修复异常、保留执行配置，并由人工或真实后测独立评价。'],
      ['需要重新运行，再导入新版本','当前平台播放固定文件。修改自然语言或选择参数，不会自动触发后台大模型或生成新的可信结果。','把新运行作为新版本导入，与本次固定快照并存；用相同窗口再次核对。']
    ],answer=answers[state.question];
    return `<section class="ps-inquiry"><div class="ps-questions" role="group" aria-label="继续追问研究结果">${questionTitles.map((title,i)=>`<button type="button" data-ps-question="${i}" aria-pressed="${state.question===i}">${title}</button>`).join('')}</div><div class="ps-answer" aria-live="polite"><span class="ps-kicker">研究追问 ${String(state.question+1).padStart(2,'0')}</span><h2>${answer[0]}</h2><p>${h(answer[1])}</p>${note(h(answer[2]))}</div></section>`;
  }
  function renderResults() {
    const report=personaReport(study());
    return shell(head('先看结论，再追问证据','这次能够说明输出有什么不同，也必须说明哪些判断尚无证据。',button('预览研究简报','data-ps-brief',true))+`<section class="ps-result-intro"><span class="ps-kicker">本次运行的可核查结论</span><h2>两组生成表达不同，<br class="ps-desktop-break">但还不能认定画像让模拟更真实。</h2><p>共同窗口各 132 条评论，有画像 / 无画像为 41 / 52 种字面不同文本；无画像末轮异常，状态比较截至第 10 轮。</p></section><section class="ps-findings">${report.findings.map((finding,i)=>`<article><span class="ps-number">0${i+1}</span><h3>${h(finding.title)}</h3><strong>${h(finding.value)}</strong><p>${h(finding.text)}</p><details><summary>解释边界</summary><p>${h(finding.boundary)}</p></details></article>`).join('')}</section>${inquiry()}<section class="ps-export"><div><h2>把发现连同边界一起带走</h2><p>十项研究简报、逐条脱敏证据、原始文件校验。</p></div><div>${button('下载简报','data-ps-download="markdown"',true)}${button('证据 JSON ↓','data-ps-download="evidence"')}${button('来源与校验','data-ps-sources')}</div></section>`);
  }
  const renderers={config:renderConfig,agents:renderAgents,run:renderRun,mindset:renderMindset,compare:renderCompare,results:renderResults};
  function publish(render=true) {
    hooks.onChange?.({...state});
    if(render){const focused=doc?.activeElement,attrs=(focused?.getAttributeNames?.()||[]).filter(name=>name.startsWith('data-ps-')).map(name=>[name,focused.getAttribute(name)]);hooks.render?.();if(attrs.length){const root=doc?.getElementById?.(currentView)||doc;const next=Array.from(root?.querySelectorAll?.(`[${attrs[0][0]}]`)||[]).find(el=>attrs.every(([name,value])=>el.getAttribute(name)===value));next?.focus?.({preventScroll:true});}}
  }
  function stop(render=false) {if(timer!==null){clearInterval(timer);timer=null;doc?.querySelectorAll?.('[data-ps-play]').forEach(el=>{el.textContent='开始回放';el.setAttribute('aria-pressed','false');});if(render)publish();}}
  function update(patch,render=true){state=normalizePersonaState(study(),{...state,...patch});publish(render);}
  function play() {
    if(timer!==null){stop(true);return;}
    if(state.round>=maxRound(study()))state.round=1;
    timer=setInterval(()=>{if(currentView!=='run'||doc?.hidden){stop(true);return;}state.round++;if(state.round>=maxRound(study())){state.round=maxRound(study());stop();}publish();},1800);publish();
  }
  function fullText(title,text,meta='') {hooks.detail?.(title,`<div class="ps-workspace ps-detail"><p class="ps-note">模型生成内容，不代表真实个人经历或真实心理。${h(meta)}</p><p class="ps-full-text">${h(text)}</p></div>`,true);}
  function download(kind) {
    if(!doc)return;const markdown=kind==='markdown',body=markdown?buildPersonaBriefMarkdown(study(),hooks.getTask?.()):JSON.stringify({report:personaReport(study(),hooks.getTask?.()),personaStudy:study()},null,2);
    const url=URL.createObjectURL(new Blob([body],{type:markdown?'text/markdown;charset=utf-8':'application/json;charset=utf-8'})),link=doc.createElement('a');link.href=url;link.download=`persona-comparison.${markdown?'md':'json'}`;doc.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);hooks.toast?.(markdown?'研究简报已下载':'脱敏证据已下载');
  }
  function click(event) {
    const target=event.target?.closest?.('[data-ps-run],[data-ps-select-person],[data-ps-step],[data-ps-play],[data-ps-checkpoint],[data-ps-question],[data-ps-open-chat],[data-ps-navigate],[data-ps-profile],[data-ps-prompt],[data-ps-stimulus],[data-ps-expression],[data-ps-state],[data-ps-error],[data-ps-sources],[data-ps-comparison-method],[data-ps-targets],[data-ps-brief],[data-ps-download]');
    if(!target||!study()||target.disabled)return;
    if(target.hasAttribute('data-ps-run')){stop();update({runId:target.dataset.psRun});return;}
    if(target.hasAttribute('data-ps-select-person')){update({participantId:target.dataset.psSelectPerson});return;}
    if(target.hasAttribute('data-ps-step')){stop();update({round:state.round+Number(target.dataset.psStep)});return;}
    if(target.hasAttribute('data-ps-play')){play();return;}
    if(target.hasAttribute('data-ps-checkpoint')){stop();update({round:Number(target.dataset.psCheckpoint),runId:target.dataset.psCheckpointRun});return;}
    if(target.hasAttribute('data-ps-question')){update({question:Number(target.dataset.psQuestion)});return;}
    if(target.hasAttribute('data-ps-open-chat')){stop();hooks.openChat?.();return;}
    if(target.hasAttribute('data-ps-navigate')){stop();if(target.dataset.psNavigate==='mindset'&&state.round===1)update({round:2},false);hooks.navigate?.(target.dataset.psNavigate);return;}
    if(target.hasAttribute('data-ps-profile')){const p=person();hooks.detail?.(`个体 ${p.id}｜输入画像`,`<div class="ps-workspace ps-detail"><p class="ps-full-text">${h(p.profile||'未提供')}</p><p class="ps-note">输入画像，不是已验证人格测量；年龄、职业、地区未知。</p><details><summary>原始指标编码 · ${fmt(p.validIndicatorCount)} 项</summary><ul>${arr(p.indicators).map(item=>`<li>${h(item.id)}：${h(item.code)}</li>`).join('')}</ul><p>文件未附完整编码手册，不解释编码的量尺含义。</p></details></div>`,true);return;}
    if(target.hasAttribute('data-ps-prompt')){hooks.detail?.('自然语言研究描述',`<div class="ps-workspace"><p>可选中下方文字复制。当前任务回放已有运行，不调用模型重算。</p><textarea class="ps-copy-text" readonly rows="9">${h(hooks.getPrompt?.()||hooks.getTask?.()?.rawPrompt||'查看同一批 12 名匿名智能体在有画像与无画像条件下的已导入结果。比较共同第 1—11 轮评论与第 2、4、6、8、10 轮状态，不补造缺失，不推断治理效果。')}</textarea></div>`,true);return;}
    if(target.hasAttribute('data-ps-stimulus')){const s=arr(study()?.stimuli).find(item=>item.id===target.dataset.psStimulus);if(s)hooks.detail?.(`${s.id}｜合成材料摘要`, `<div class="ps-workspace ps-detail"><span class="ps-tag">合成材料摘要 · 未核实</span><h3>${h(s.title)}</h3><p class="ps-full-text">${h(s.text)}</p><p class="ps-note">以上为原刺激的中性编辑摘要，不是实际输入模型的逐字原文，也不是已验证新闻。SHA-256 对应源文件中的原始刺激全文，不对应本页摘要；模拟时间戳不作为真实事件发生顺序。</p><code>原始刺激全文 SHA-256 ${h(s.sourceHash||'未提供')}</code></div>`,true);return;}
    if(target.hasAttribute('data-ps-expression')){const e=arr(run()?.expressions).find(item=>item.id===target.dataset.psExpression);if(e)fullText(`${label(run().id)} · ${e.participantId} · 第 ${e.round} 轮评论`,e.text,`来源 generated_expressions.jsonl 第 ${e.sourceLine} 行；关联材料 ${e.stimulusId}。`);return;}
    if(target.hasAttribute('data-ps-state')){const r=arr(study()?.runs).find(item=>item.id===target.dataset.psStateRun)||run(),row=arr(rowFor(r,state.participantId)?.updates).find(item=>item.round===Number(target.dataset.psState));if(row)fullText(`${label(r.id)} · ${state.participantId} · 第 ${row.round} 轮状态`,row.text,`模拟时钟 ${stamp(row.at)}；关联材料 ${arr(row.stimulusIds).join('、')||'未记录'}。`);return;}
    if(target.hasAttribute('data-ps-error')){const row=rowFor(run(),state.participantId);hooks.detail?.('运行异常与缺失',`<div class="ps-workspace ps-detail"><h3>个体 ${h(state.participantId)} · ${h(label(run()?.id))}</h3><ul>${arr(row?.errors).map(e=>`<li>第 ${h(e.step)} 轮 · ${h(e.stage)} · ${h(e.type)}<p>${h(e.message)}</p></li>`).join('')}</ul><p>待处理经验：${fmt(row?.pendingCount||0)} 条。</p><p class="ps-note">只记录文件提供的错误，不推定长度单位或更深层根因；终止时间戳不能证明运行完成。</p></div>`,true);return;}
    if(target.hasAttribute('data-ps-sources')){hooks.detail?.('来源与数据边界',`<div class="ps-workspace">${sourceDetails().replace('<details class="ps-disclosure">','<details class="ps-disclosure" open>')}</div>`,true);return;}
    if(target.hasAttribute('data-ps-comparison-method')){hooks.detail?.('共同窗口的比较方法',`<div class="ps-workspace ps-detail"><h3>先对齐轮次，再计算描述统计</h3><p>表达选择第 1—11 轮，两组各 132 条；状态只选择第 2、4、6、8、10 轮，两组各 60 条。保留个体 A—L 的配对关系。</p><p>用匿名化之前完整文本的 SHA-256 计数字面不同文本；重复条数 = 评论条数 − 不同文本数。此指标不测量态度差异、心理变化或真实性。</p><p class="ps-note">没有共同终态时不做末态对比；运行参数、接触路径和重复实验不足，不能推断画像独立因果效应。</p></div>`,true);return;}
    if(target.hasAttribute('data-ps-targets')){const report=personaReport(study());hooks.detail?.('共同窗口｜评论所指向的材料',`<div class="ps-workspace ps-detail">${report.runs.map(r=>`<h3>${h(r.label)} · ${r.common.expressionCount} 条</h3><ul>${r.common.targets.map(t=>`<li>${h(t.id)} · ${h(t.title)}：${t.count} 条（${percent(t.count,r.common.expressionCount)}）</li>`).join('')}</ul>`).join('')}<p class="ps-note">这只是评论父材料的分布，不是阅读率、曝光份额或推荐概率。</p></div>`,true);return;}
    if(target.hasAttribute('data-ps-brief')){hooks.detail?.('画像对照研究简报',`<pre class="ps-brief-text">${h(buildPersonaBriefMarkdown(study(),hooks.getTask?.()))}</pre>`,true);return;}
    if(target.hasAttribute('data-ps-download'))download(target.dataset.psDownload);
  }
  function change(event){const target=event.target;if(!study())return;if(target?.hasAttribute?.('data-ps-person')){stop();update({participantId:target.value});}if(target?.hasAttribute?.('data-ps-round')){stop();update({round:Number(target.value)});}}
  function input(event){if(study()&&event.target?.hasAttribute?.('data-ps-round')){stop();update({round:Number(event.target.value)},false);const label=doc?.querySelector?.('[data-ps-round-label]');if(label)label.textContent=state.round;event.target.setAttribute?.('aria-valuetext',`第 ${state.round} 轮`);}}
  function hidden(){if(doc?.hidden)stop(true);}
  doc?.addEventListener('click',click);doc?.addEventListener('change',change);doc?.addEventListener('input',input);doc?.addEventListener('visibilitychange',hidden);
  return {
    render(view){if(!VIEWS.has(view))return '';if(!study())return shell(head('画像对照','当前案例尚未载入画像对照数据。'));state=normalizePersonaState(study(),state);return renderers[view]();},
    getState:()=>({...state}),restoreState(value){stop();state=normalizePersonaState(study(),value);},clear(){stop();state={...DEFAULT_STATE};},
    onNavigate(view){if(view!=='run')stop();currentView=view;if(view==='mindset'&&state.round===1){state.round=2;hooks.onChange?.({...state});}if(VIEWS.has(view)&&study())hooks.render?.();},resize(){},buildBriefMarkdown:()=>buildPersonaBriefMarkdown(study(),hooks.getTask?.()),
    destroy(){stop();doc?.removeEventListener('click',click);doc?.removeEventListener('change',change);doc?.removeEventListener('input',input);doc?.removeEventListener('visibilitychange',hidden);}
  };
}
