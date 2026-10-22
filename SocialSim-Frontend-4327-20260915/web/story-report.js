/** Narrative exports assembled from saved fictional simulation frames. */
const BACKGROUND_URL = 'https://www.rmlt.com.cn/2026/0430/750016.shtml';
const BACKGROUND_TITLE = '郑雯：青年网络化生存与社会支持系统构建';
const DIVERGENCE_THRESHOLD = 1; // Matches the UI's stated demonstration threshold, not a significance test.
const num = value => typeof value === 'number' && Number.isFinite(value) ? value : null;
const str = value => value == null ? '未提供' : typeof value === 'object' ? JSON.stringify(value) : String(value);
const escape = value => str(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const cell = value => str(value).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
const format = value => num(value) === null ? '未提供' : new Intl.NumberFormat('zh-CN', {maximumFractionDigits:1}).format(value);
const change = value => num(value) === null ? '未提供' : `${value > 0 ? '+' : value < 0 ? '−' : ''}${format(Math.abs(value))}`;
const difference = (a, b) => num(a) !== null && num(b) !== null ? a - b : null;
const average = values => values.length && values.every(value => num(value) !== null) ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
const list = value => Array.isArray(value) ? value : [];
const short = (value, length = 48) => {
  if (value == null || String(value).trim() === '') return '该段日志未提供';
  const chars = [...str(value).replace(/\s+/g, ' ').trim()];
  return chars.length > length ? `${chars.slice(0, length).join('')}…` : chars.join('');
};
const supportNames = {none:'未获得支持', ai:'AI回应', 'ai-misleading':'AI错误建议', human:'人工回应', waiting:'等待人工回应', self:'自主应对'};
const RESPONSE_KINDS = new Set(['ai', 'ai-misleading', 'human']);

function frameAt(scenario, day) {
  return list(scenario?.frames).find(frame => frame.day === day);
}

function lastFrame(scenario) {
  return [...list(scenario?.frames)].filter(frame => num(frame.day) !== null).sort((a, b) => a.day - b.day).at(-1);
}

function aggregate(frame, population) {
  if (!frame) return {day:null, control:null, pressure:null, low:null, count:0, complete:false};
  const agents = list(frame.agents);
  const ids = new Set(agents.map(agent => agent.id));
  const expected = population.length;
  const complete = agents.length > 0 && ids.size === agents.length &&
    (!expected || agents.length === expected && population.every(person => ids.has(person.id)));
  const controls = agents.map(agent => num(agent.control));
  const pressures = agents.map(agent => num(agent.emotion));
  const allControls = complete && controls.every(value => value !== null);
  return {day:frame.day, control:complete ? average(controls) : null, pressure:complete ? average(pressures) : null,
    low:allControls ? controls.filter(value => value < 40).length : null, count:controls.filter(value => value !== null).length,
    complete:allControls && pressures.every(value => value !== null)};
}

function groupMean(frame, people) {
  const agents = list(frame?.agents);
  if (!people.length) return null;
  return average(people.map(person => num(agents.find(agent => agent.id === person.id)?.control)));
}

function savedTotals(scenario) {
  const frames = list(scenario.frames);
  const served = frames.map(frame => num(frame.servedCount));
  const total = served.length && served.every(value => value !== null) ? served.reduce((sum, value) => sum + value, 0) : null;
  const people = new Set();
  let logsComplete = frames.length > 0;
  for (const frame of frames) {
    if (!Array.isArray(frame.agents) || !frame.agents.length) logsComplete = false;
    for (const agent of list(frame.agents)) {
      if (!agent.id || !agent.support?.kind) logsComplete = false;
      if (agent.id && RESPONSE_KINDS.has(agent.support?.kind)) people.add(agent.id);
    }
  }
  return {total, unique:logsComplete ? people.size : null};
}

function stateModel(supplied) {
  const snapshot = supplied && typeof supplied === 'object' ? supplied : {};
  const population = list(snapshot.population);
  const scenarios = list(snapshot.scenarios).map(scenario => {
    const finalFrame = lastFrame(scenario);
    const initial = aggregate(frameAt(scenario, 0), population);
    const final = aggregate(finalFrame, population);
    return {...scenario, name:scenario.name || scenario.id || '未命名方案', initial, final, finalFrame,
      controlChange:difference(final.control, initial.control), totals:savedTotals(scenario)};
  });
  const complete = scenarios.length >= 2 && scenarios.every(scenario => scenario.final.complete) &&
    new Set(scenarios.map(scenario => scenario.final.day)).size === 1;
  const maximum = complete ? Math.max(...scenarios.map(scenario => scenario.final.control)) : null;
  const winners = maximum === null ? [] : scenarios.filter(scenario => Math.abs(scenario.final.control - maximum) < 1e-7);
  const baseline = scenarios.find(scenario => scenario.id === 'baseline');
  const groups = [...new Set(population.map(person => person.group).filter(Boolean))].map(id => {
    const people = population.filter(person => person.group === id);
    return {id, name:people[0]?.groupLabel || id, count:people.length, people,
      from:groupMean(frameAt(baseline, 0), people), to:groupMean(baseline?.finalFrame, people)};
  });
  const groupChanges = groups.map(group => ({...group, change:difference(group.to, group.from)})).filter(group => group.change !== null);
  const biggestMagnitude = groupChanges.length ? Math.max(...groupChanges.map(group => Math.abs(group.change))) : null;
  const biggestGroups = biggestMagnitude === null ? [] : groupChanges.filter(group => Math.abs(Math.abs(group.change) - biggestMagnitude) < 1e-7);
  const commonDays = scenarios.length >= 2 ? list(scenarios[0].frames).map(frame => frame.day)
    .filter(day => num(day) !== null && scenarios.every(scenario => aggregate(frameAt(scenario, day), population).control !== null)).sort((a,b) => a-b) : [];
  const divergenceDay = commonDays.find(day => {
    const values = scenarios.map(scenario => aggregate(frameAt(scenario, day), population).control);
    return Math.max(...values) - Math.min(...values) >= DIVERGENCE_THRESHOLD - 1e-7;
  }) ?? null;
  return {snapshot, population, scenarios, baseline, complete, winners, groups, biggestGroups, biggestMagnitude,
    divergenceDay, commonDays, day:complete ? scenarios[0].final.day : null};
}

function ranking(model) {
  if (!model.complete) return '末日、人物记录或评分未齐，暂不排列方案。';
  const names = model.winners.map(scenario => scenario.name).join('、');
  const first = model.winners[0];
  return `第 ${format(model.day)} 个虚构日，${names}${model.winners.length > 1 ? '并列' : ''}具有最高的平均掌控感评分 ${format(first.final.control)} 分。这里只按这一演示指标比较，不等于综合治理最优。`;
}

function groupFinding(model) {
  if (!model.biggestGroups.length) return '缺少可匹配的组别初始与末日记录，暂不判断组别差异。';
  if (model.biggestMagnitude === 0) return '常规方案下，各个可比较组别的平均掌控感评分均未改变。';
  return `常规方案中，${model.biggestGroups.map(group => `${group.name}（${change(group.change)} 分）`).join('、')}${model.biggestGroups.length > 1 ? '并列' : ''}具有相对初始状态最大的变化幅度。这是合成人群及规则的结果，不是真实青年群体分类。`;
}

function firstDifference(model) {
  if (!model.commonDays.length) return '暂无共同日期的完整记录，不能判断方案何时出现差异。';
  return model.divergenceDay === null ? '在共同保存的日期中，方案平均掌控感的差距尚未达到1分的演示阈值；这不等于完全没有细微差异。' :
    `共同日志中，方案平均掌控感的差距首次在第 ${format(model.divergenceDay)} 个虚构日达到1分的演示阈值；这不是统计显著性，也不是现实调查的时间拐点。`;
}

function representativePeople(model) {
  const ids = list(model.snapshot.representativeIds);
  return (ids.length ? ids.map(id => model.population.find(person => person.id === id)).filter(Boolean) : model.population.slice(0,3)).slice(0,3);
}

function diaryRecords(model) {
  const scenario = model.scenarios.find(item => item.id === 'collab') || model.scenarios[0];
  if (!scenario) return [];
  const preferredDays = [num(model.snapshot.params?.interventionDay),9,14].filter(day => day !== null);
  return representativePeople(model).map((person,index) => {
    const preferred = frameAt(scenario, preferredDays[index]);
    const frame = preferred || lastFrame(scenario);
    const agent = list(frame?.agents).find(item => item.id === person.id);
    return {person, scenario, frame, agent};
  }).filter(item => item.agent);
}

function buildSections(model) {
  const {snapshot, population, scenarios, baseline} = model;
  const diaries = diaryRecords(model);
  const findings = [ranking(model), firstDifference(model), groupFinding(model)];
  const outcomeRows = scenarios.map(scenario => [scenario.name, format(scenario.final.day), format(scenario.final.control),
    format(scenario.final.pressure), format(scenario.final.low), change(scenario.controlChange),
    change(difference(scenario.final.control, baseline?.final.control))]);
  const serviceRows = scenarios.map(scenario => [scenario.name, format(scenario.totals.total), format(scenario.totals.unique), format(scenario.finalFrame?.waitingCount)]);
  const groupRows = model.groups.map(group => [group.name, `${group.count} 人`, ...scenarios.map(scenario => format(groupMean(scenario.finalFrame, group.people)))]);
  const diaryRows = diaries.map(({person,scenario,frame,agent}) => [
    `虚构日 ${format(frame.day)} · ${person.name || person.id}`, scenario.name,
    short(agent.exposure?.title), short(agent.appraisal), short(agent.action),
    `${supportNames[agent.support?.kind] || '支持状态未提供'}：${short(agent.support?.text)}`,
    `${change(agent.delta?.control)} / ${change(agent.delta?.emotion)}`
  ]);
  const peerRows = diaries.filter(item => item.agent.peer?.text).map(({person,frame,agent}) => [
    `虚构日 ${format(frame.day)}`, person.name || person.id, agent.peer.name || agent.peer.id || '未命名同伴', short(agent.peer.text,70), format(agent.peer.impact)
  ]);
  const params = snapshot.params || {};
  const parameterLabels = {seed:'随机种子', recommendation:'推荐参数', humanSlots:'每日人工回应名额', interventionDay:'设定介入日'};
  return [
    {title:'本次研究什么', paragraphs:[
      '用一段已执行的虚构情境，观察信息接触、同伴互动和不同支持方式如何共同改变数字青年的状态。重点是解释过程，以及支持何时到达、谁仍在等待。',
      'AI辅助编写了模型与程序；程序实际计算并保存人物日志。此处没有实时调用远程大模型，讲解与对话均从已保存的合成记录组织。'
    ]},
    {title:'合成人群与真实研究背景', paragraphs:[
      `本次包含 ${population.length ? population.length : '未提供数量的'} 名合成人物。人物、关系、事件、对话和评分均属虚构，不是郑雯调查中的受访者或实测记录。`,
      '掌控感为0—100的模型内评分，越高表示模型中的掌控感越强；压力评分也是0—100，越高表示压力越大。掌控感低于40仅作演示阈值，不是诊断或经验证的量表界限。',
      '郑雯的研究提供网络参与与社会支持的研究背景；其调查比例没有用于校准这些评分，也未被转换为人物画像或关系网络。'
    ], tables:[{title:'本次合成人群', headings:['模型组别','人数'], rows:model.groups.map(group => [group.name, `${group.count} 人`])}]},
    {title:'比较了哪些方案', paragraphs:[
      '常规、AI信息支持、人智协同是程序中的虚构方案。以下指标由各方案最后保存的完整人物帧重新汇总，不读取预写的最优结论。',
      '掌控变化与方案差使用模型评分点；低分人数不是现实风险率，压力评分也不是临床指标。'
    ], tables:[{title:'已计算的末日状态', headings:['方案','虚构日','平均掌控','平均压力','掌控<40人数','掌控较初始','掌控较常规'], rows:outcomeRows}]},
    {title:'三条主要发现', list:findings},
    {title:'哪些合成组别变化更大', paragraphs:[groupFinding(model),
      '先比较常规方案中各组合成评分的初始与末日差，再并排查看支持方案的末日均值。资源档位不是现实青年的性格或心理标签。'
    ], tables:[{title:'组别末日平均掌控感', headings:['组别','合成人数',...scenarios.map(scenario => scenario.name)], rows:groupRows}]},
    {title:'最佳与并列条件', paragraphs:[ranking(model),
      '若方案均值相同，应明确报告并列；若日期或评分缺失，停止排序。支持回应次数不等于支持有效：AI错误建议也可能被计为一次回应。'
    ], tables:[{title:'支持是否真正到达 · 合成过程', headings:['方案','累计回应人次','获回应去重人数','末日日末待人工回应'], rows:serviceRows}],
      note:'人次为每日servedCount之和；去重按日志中human、ai、ai-misleading的接收者计算。等待人数是日末队列存量，不能跨日相加成人数。'},
    {title:'机制证据：回到人物日志', paragraphs:[
      '以下片段直接取自本次保存的人物帧。它们展示“接触—评价—行动—支持—状态变化”的程序执行过程，不是真实聊天，也不是实证因果证据。'
    ], tables:[
      {title:'代表人物的保存片段', headings:['时间与合成人物','方案','接触内容','认知评价','行动','支持回应','掌控/压力变化'], rows:diaryRows},
      {title:'同伴反馈片段 · 虚构', headings:['虚构日','接收者','同伴','已存发言','压力影响量'], rows:peerRows}
    ], note:'同伴影响量为正表示增压，为负表示缓解。片段为便于阅读可能截短；完整文字、评分和逐日状态保留在运行快照。'},
    {title:'结果边界与不确定性', list:[
      '这是规则模型的一次已执行虚构实验；相同参数与种子的复现性不等于现实预测准确。',
      '程序中的资源、推荐和支持作用规则决定结果方向。没有真实校准或随机对照研究，不能把方案差称为现实政策效果。',
      '人物发言、错误建议与排队事件均为合成记录；没有通过日志确认的事件不补写为已发生。',
      '本快照未提供多种子统计区间，不生成置信区间、显著性、稳定性百分比或群体诊断。'
    ]},
    {title:'下一步研究什么', list:[
      '先复查代表人物在哪一天接触什么、如何理解、求助后有没有得到回应，再判断规则是否合理。',
      '改变推荐参数、人工名额和介入日期，保存完整的新运行，与当前结果比较。',
      '如用于真实研究，应取得授权资料、核实变量和量表，再设计过程观测及干预；保留与模型预测不符的证据。'
    ]},
    {title:'参数与证据附件', paragraphs:[
      `模型版本：${str(snapshot.version)}；运行编号：${str(snapshot.runId)}。`,
      '完整附件为本次快照：参数、合成人物、代表人物编号、虚构事件、逐日帧与支持记录。缺失值保留缺失，不能补零或补写对话。'
    ], tables:[
      {title:'本次全部参数', headings:['参数','取值'], rows:Object.entries(params).map(([key,value]) => [parameterLabels[key] || key, str(value)])},
      {title:'已保存的虚构事件', headings:['虚构日','事件','渠道','内容'], rows:list(snapshot.events).map(event => [format(event.day), event.title, str(event.channel), short(event.content,85)])}
    ]}
  ];
}

function markdownTable(table) {
  if (!table.rows.length) return '未提供相应记录。';
  return [`| ${table.headings.map(cell).join(' | ')} |`, `| ${table.headings.map(()=>'---').join(' | ')} |`,
    ...table.rows.map(row => `| ${row.map(cell).join(' | ')} |`)].join('\n');
}

export function buildStoryMarkdown(snapshot) {
  const model = stateModel(snapshot);
  const parts = [`# ${str(model.snapshot.title || '青年社会心态故事实验')} · 故事推演简报`,
    '> 虚构情境 · 合成人物 · 程序实际计算；不是调查实测或实时大模型聊天。'];
  buildSections(model).forEach((section,index) => {
    parts.push(`## ${index+1}. ${section.title}`, ...(section.paragraphs || []));
    if (section.list?.length) parts.push(section.list.map(item=>`- ${str(item).replace(/\r?\n/g,' ')}`).join('\n'));
    for (const table of section.tables || []) parts.push(`### ${table.title}`, markdownTable(table));
    if (section.note) parts.push(`口径：${section.note}`);
  });
  parts.push(`## 真实研究背景\n\n[${BACKGROUND_TITLE}](${BACKGROUND_URL})`,
    '该来源仅作研究背景。人物、情境、对话及计算结论不归属于该文的实证结果。');
  return `${parts.join('\n\n')}\n`;
}

const styles = `
.story-brief{--story-ink:#25251f;--story-muted:#787368;--story-accent:#a34a33;--story-rule:#ddd5c6;max-width:980px;margin:0 auto;padding:40px 44px;background:#faf7ee;color:var(--story-ink);font:14px/1.8 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;text-align:left}.story-brief *{box-sizing:border-box}.story-brief .story-brief-cover{padding-bottom:24px;border-bottom:2px solid var(--story-ink);margin-bottom:28px}.story-brief .story-brief-kicker{font-size:11px;letter-spacing:.1em;color:var(--story-accent);margin:0 0 12px}.story-brief h1{font:600 28px/1.5 "Songti SC",SimSun,serif;margin:0 0 12px;overflow-wrap:anywhere}.story-brief .story-brief-label{display:inline-block;color:var(--story-accent);border:1px solid #c08c78;padding:2px 9px;font-size:11px}.story-brief h2{font:600 20px/1.55 "Songti SC",SimSun,serif;margin:0 0 12px;break-after:avoid}.story-brief .story-brief-num{display:inline-block;min-width:30px;color:var(--story-accent);font:14px Georgia,serif}.story-brief h3{font-size:13px;margin:20px 0 8px;break-after:avoid}.story-brief section{margin:0 0 28px;break-inside:auto}.story-brief p{margin:8px 0;overflow-wrap:anywhere}.story-brief ul{padding-left:20px;margin:10px 0}.story-brief li{margin:7px 0;padding-left:2px;overflow-wrap:anywhere}.story-brief .story-brief-note{padding-left:12px;border-left:2px solid var(--story-accent);font-size:12px;color:var(--story-muted)}.story-brief .story-brief-table{overflow:auto;margin:10px 0 18px}.story-brief table{width:100%;border-collapse:collapse;font-size:11px;line-height:1.7}.story-brief th{text-align:left;padding:9px 7px;color:var(--story-muted);font-weight:500;border-bottom:1px solid var(--story-ink);white-space:nowrap}.story-brief td{padding:10px 7px;border-bottom:1px solid var(--story-rule);vertical-align:top;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.story-brief tr{break-inside:avoid}.story-brief thead{display:table-header-group}.story-brief .story-brief-source{border-top:1px solid var(--story-ink);padding-top:18px;font-size:12px}.story-brief a{color:var(--story-accent);text-underline-offset:3px;overflow-wrap:anywhere}.story-brief .story-brief-meta{font-size:11px;color:var(--story-muted)}
@media(max-width:640px){.story-brief{padding:26px 18px}.story-brief h1{font-size:23px}.story-brief table{min-width:500px}}
@media print{@page{size:A4;margin:16mm 13mm}.story-brief{max-width:none;padding:0;background:white;font-size:10pt}.story-brief h1{font-size:21pt}.story-brief h2{font-size:15pt}.story-brief table{font-size:8pt;min-width:0}.story-brief .story-brief-table{overflow:visible}.story-brief a{color:inherit}.story-brief .story-brief-source a::after{content:" (" attr(href) ")";font-size:8pt}}
`;

function htmlTable(table) {
  if (!table.rows.length) return '<p class="story-brief-note">未提供相应记录。</p>';
  return `<div class="story-brief-table"><table><thead><tr>${table.headings.map(item=>`<th scope="col">${escape(item)}</th>`).join('')}</tr></thead><tbody>${table.rows.map(row=>`<tr>${row.map(item=>`<td>${escape(item)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

export function buildStoryHTML(snapshot) {
  const model = stateModel(snapshot);
  const content = buildSections(model).map((section,index)=>`<section><h2><span class="story-brief-num">${String(index+1).padStart(2,'0')}</span>${escape(section.title)}</h2>${(section.paragraphs||[]).map(item=>`<p>${escape(item)}</p>`).join('')}${section.list?.length?`<ul>${section.list.map(item=>`<li>${escape(item)}</li>`).join('')}</ul>`:''}${(section.tables||[]).map(table=>`<h3>${escape(table.title)}</h3>${htmlTable(table)}`).join('')}${section.note?`<p class="story-brief-note">${escape(section.note)}</p>`:''}</section>`).join('');
  return `<style>${styles}</style><article class="story-brief" aria-label="虚构情境故事推演简报"><header class="story-brief-cover"><p class="story-brief-kicker">SocialSim / STORY EXPERIMENT</p><h1>${escape(model.snapshot.title||'青年社会心态故事实验')}</h1><p class="story-brief-meta">运行 ${escape(model.snapshot.runId)} · 版本 ${escape(model.snapshot.version)}</p><span class="story-brief-label">虚构情境 · 合成人物 · 程序实际计算</span></header>${content}<div class="story-brief-source"><h2>真实研究背景</h2><a href="${BACKGROUND_URL}" target="_blank" rel="noopener noreferrer">${BACKGROUND_TITLE}</a><p>仅作研究背景。人物、事件、对话与评分不属于该研究的实测资料，调查比例未用于校准模型评分。</p></div></article>`;
}

export function buildTalkTrack(snapshot) {
  const model = stateModel(snapshot);
  const scenario = model.scenarios.find(item=>item.id==='collab') || model.scenarios[0];
  const people = representativePeople(model);
  const personAt = (index,day) => {
    const person=people[index] || people[0];
    return {person, agent:list(frameAt(scenario,day)?.agents).find(item=>item.id===person?.id)};
  };
  const first=personAt(0,2),second=personAt(1,4),third=personAt(2,6);
  const frame9=frameAt(scenario,9);
  const final=scenario?.final;
  const endDays=model.day ?? lastFrame(scenario)?.day;
  const name=item=>item.person?.name || '代表人物';
  return [
    {day:0,title:'先认识这组数字青年',text:`这段故事覆盖 ${format(endDays)} 个虚构日，包含 ${model.population.length || '尚未载入的'} 名合成人物。人物、事件、对话和评分都不是真实调查。AI辅助编写模型，程序已经执行并保存；这里没有实时远程大模型聊天。掌控感分数越高表示越有掌控，压力分数越高则表示压力越大。`},
    {day:2,title:'信息如何被理解',text:first.agent ? `来到第2日，${name(first)}接触了“${short(first.agent.exposure?.title,28)}”。日志中的评价是：“${short(first.agent.appraisal,36)}”。当日掌控感为 ${format(first.agent.control)} 分，压力为 ${format(first.agent.emotion)} 分。这里可以沿着接触内容、理解与行动逐项回看，不把看到信息和状态改变当成同一件事。` : '第2日的代表人物日志尚未提供，这一幕不补写经历。完整记录应让我们看到接触了什么、怎样理解，以及随后的行动与状态。'},
    {day:4,title:'同伴进入反馈过程',text:second.agent ? `第4日看${name(second)}。${second.agent.peer?.text ? `同伴${second.agent.peer.name || second.agent.peer.id || ''}的已存发言是：“${short(second.agent.peer.text,32)}”。` : '这一日没有保存可展示的同伴发言。'}随后记录的行动是“${short(second.agent.action,18)}”，掌控感变化 ${change(second.agent.delta?.control)} 分。对话是合成日志；它帮助我们查看信息如何经社会联系继续影响状态。` : '第4日缺少人物反馈日志，不能补出同伴发言。研究时应保留谁影响了谁、互动顺序，以及当日状态变化的对应记录。'},
    {day:6,title:'回应能否到达',text:third.agent ? `第6日，查看${name(third)}是否获得回应。支持记录为“${supportNames[third.agent.support?.kind] || '未提供'}”，内容是：“${short(third.agent.support?.text,34)}”。本次设定在第 ${format(model.snapshot.params?.interventionDay)} 日介入，因此要结合日期看过程。发出求助、等待和得到有效帮助是不同环节，不能只凭一次回应判断方案成功。` : `第6日的支持记录未提供。本次设定的介入日为第 ${format(model.snapshot.params?.interventionDay)} 日；没有实际保存的记录时，不补写真人或AI已经给出回应。`},
    {day:9,title:'把镜头转向等待队列',text:frame9 ? `到第9日，${scenario.name}当天有 ${format(frame9.helpCount)} 人发起求助，${format(frame9.servedCount)} 人得到支持回应，其中人工回应 ${format(frame9.humanServedCount)} 人；日末仍有 ${format(frame9.waitingCount)} 人等待人工支持。名额是模型设定，等待是保存的过程状态。这一幕让我们讨论支持是否可及，而不是只看总体平均分。` : '第9日未保存求助与排队记录，不能把缺失写成无人等待。真实执行的模型应分别留下当日求助、已回应和日末等待人数，便于追查服务是否到达。'},
    {day:14,title:'从故事回到可检查的结论',text:`最后回到已保存的末日结果。${ranking(model)}${num(final?.low)!==null ? `${scenario.name}中有 ${format(final.low)} 人的掌控感低于40，这只是演示阈值。` : ''}接下来可以改变推荐、人工名额与介入日，重新执行并比较日志；这些结论仍须与真实研究证据分开。`}
  ];
}
