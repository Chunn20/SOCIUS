/** Research exports for explicit model runs. Published observations remain separate. */
const finite = value => typeof value === 'number' && Number.isFinite(value) ? value : null;
const text = value => value == null ? '未提供' : typeof value === 'object' ? JSON.stringify(value) : String(value);
const escapeHTML = value => text(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const mdCell = value => text(value).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
const format = value => finite(value) === null ? '未提供' : new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 3 }).format(value);
const percent = value => finite(value) === null ? '未提供' : `${format(value)}%`;
const pp = value => finite(value) === null ? '未提供' : `${value > 0 ? '+' : value < 0 ? '−' : ''}${format(Math.abs(value))} 个百分点`;
const subtract = (a, b) => finite(a) !== null && finite(b) !== null ? Math.round((a - b) * 1e9) / 1e9 : null;
const safeURL = value => {
  try { const url = new URL(String(value)); return ['https:', 'http:'].includes(url.protocol) ? url.href : ''; } catch { return ''; }
};
const safeFilename = (label, extension) => `${String(label || '模拟研究简报').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 100)}.${extension}`;
const lastPoint = scenario => [...(Array.isArray(scenario.series) ? scenario.series : [])]
  .filter(point => finite(point.step) !== null).sort((a, b) => a.step - b.step).at(-1);

function summarizeScenarios(snapshot) {
  const start = finite(snapshot.baseline?.negativePercent);
  return (Array.isArray(snapshot.scenarios) ? snapshot.scenarios : []).map(scenario => {
    const last = lastPoint(scenario);
    // A missing last observation is missing, not the last earlier non-missing value.
    const end = last ? finite(last.negativePercent) : finite(scenario.final?.negativePercent);
    const groups = (Array.isArray(last?.groups) ? last.groups : Array.isArray(scenario.groups) ? scenario.groups : [])
      .map(group => ({ id: group.id, name: group.name || group.id || '未命名分组', value: finite(group.negativePercent) }));
    return { id: scenario.id, name: scenario.name || scenario.id || '未命名情景', end, step: last?.step ?? null,
      change: subtract(end, start), groups, series: Array.isArray(scenario.series) ? scenario.series : [] };
  });
}

function lowest(rows, getValue = row => row.end) {
  const valid = rows.filter(row => finite(getValue(row)) !== null);
  if (!valid.length) return [];
  const minimum = Math.min(...valid.map(getValue));
  return valid.filter(row => Math.abs(getValue(row) - minimum) < 1e-9);
}

function firstDivergence(scenarios, threshold) {
  if (scenarios.length < 2 || finite(threshold) === null || threshold <= 0) return null;
  const series = scenarios.map(scenario => new Map(scenario.series
    .filter(point => finite(point.step) !== null && finite(point.negativePercent) !== null)
    .map(point => [point.step, point.negativePercent])));
  const steps = [...series[0].keys()].filter(step => series.every(items => items.has(step))).sort((a, b) => a - b);
  return steps.find(step => {
    const values = series.map(items => items.get(step));
    return Math.max(...values) - Math.min(...values) >= threshold - 1e-9;
  }) ?? null;
}

function evidenceModel(evidence, snapshot) {
  const observations = Array.isArray(evidence?.observations) ? evidence.observations : [];
  const year = finite(snapshot.baseline?.year);
  const observed = id => observations.find(item => item.id === id && item.year === year);
  const observation = observed('life_control.negative');
  const sourceValue = finite(observation?.value);
  const anchor = finite(snapshot.baseline?.negativePercent);
  const baselineMatch = sourceValue !== null && anchor !== null && Math.abs(sourceValue - anchor) < 1e-9;
  const selected = observations.filter(item => item.year === year &&
    /^(life_control\.|online_capital\.|online_activity\.)/.test(item.id));
  const samples = observations.filter(item => item.id === 'sample_size');
  return { year, sourceValue, anchor, baselineMatch, selected, samples,
    sources: Array.isArray(evidence?.sources) ? evidence.sources : [] };
}

function parameterRows(params) {
  const labels = { steps: '计划模拟步数', seed: '主运行随机种子', pressureMultiplier: '压力作用乘数', supportMultiplier: '支持作用乘数' };
  return Object.entries(params || {}).map(([key, value]) => [labels[key] || key, text(value), key]);
}

function buildModel(evidence, task, suppliedSnapshot) {
  const snapshot = suppliedSnapshot && typeof suppliedSnapshot === 'object' ? suppliedSnapshot : {};
  const observed = evidenceModel(evidence, snapshot);
  const scenarios = summarizeScenarios(snapshot);
  const baseline = scenarios.find(item => item.id === 'baseline');
  const valid = scenarios.filter(item => item.end !== null);
  const alignedFinalSteps = new Set(valid.map(item => item.step)).size <= 1;
  const winners = lowest(scenarios);
  const complete = scenarios.length >= 2 && scenarios.every(item => item.end !== null) && alignedFinalSteps;
  const winnerNames = winners.map(item => item.name).join('、');
  const winner = alignedFinalSteps && winners.length === 1 ? winners[0] : null;
  const reduction = winner && baseline ? subtract(baseline.end, winner.end) : null;
  const threshold = finite(snapshot.comparison?.divergenceThresholdPP);
  const divergence = firstDivergence(scenarios, threshold);
  const spread = complete ? subtract(Math.max(...valid.map(item => item.end)), Math.min(...valid.map(item => item.end))) : null;
  const groupDifferences = baseline ? baseline.groups.map(group => ({ name: group.name,
    value: subtract(group.value, observed.anchor) })).filter(item => item.value !== null) : [];
  const maxGroupMagnitude = groupDifferences.length ? Math.max(...groupDifferences.map(item => Math.abs(item.value))) : null;
  const maxGroups = groupDifferences.filter(item => Math.abs(Math.abs(item.value) - maxGroupMagnitude) < 1e-9);
  const referenceCopy = '参照情景是模型设定的“常规信息服务”等研究条件，不是论文的真实实验对照组。';
  const bestFinding = !valid.length ? '尚无可用的情景末值，不能比较方案。' :
    !alignedFinalSteps ? '各情景末值对应的时间步不一致，暂不据此排序或判断哪种方案更有利。' :
    `在本次${complete ? '' : '已提供末值的'}模型情景中，${winnerNames}${winners.length > 1 ? '并列' : ''}具有最低的生活掌控感否定比例（${percent(winners[0].end)}）。${reduction === null ? '' : `相对模型参照情景的减少量为 ${pp(reduction)}。`}这只按单一指标比较，不是综合治理最优结论。`;
  const divergenceFinding = threshold === null || threshold <= 0 ? '分化阈值未提供，暂不生成分化时间判断。' :
    divergence === null ? `在所有情景均有记录的共同时间步中，未观察到极差达到 ${format(threshold)} 个百分点的时点；缺失时点不作推断。` :
      `所有情景的共同时间步中，第 ${format(divergence)} 步的否定比例极差首次达到 ${format(threshold)} 个百分点。这是人为阈值下的模型分化点，不是历史分化年份。`;
  const groupFinding = maxGroups.length ? maxGroupMagnitude === 0 ?
    '模型参照情景中，各个有记录的分组相对共同起点均未变化；不存在变化幅度更大的分组。' :
    `模型参照情景中，${maxGroups.map(group => `${group.name}（${pp(group.value)}）`).join('、')}${maxGroups.length > 1 ? '并列' : ''}具有相对共同起点最大的变化幅度。分组状态和差异均由模型生成，不能解释为调查发现的敏感群体。` :
    '模型参照情景缺少分组末值或共同起点，暂不生成群体变化排名。';

  const robust = snapshot.robustness && typeof snapshot.robustness === 'object' ? snapshot.robustness : {};
  const robustnessRows = (Array.isArray(robust.scenarios) ? robust.scenarios : []).map(item => [
    scenarios.find(scenario => scenario.id === item.id)?.name || item.id || '未命名情景', percent(item.min), percent(item.max), percent(item.mean)
  ]);
  const sensitivity = Array.isArray(snapshot.sensitivity) ? snapshot.sensitivity : [];
  const sensitivityRows = sensitivity.map(item => {
    const outcomes = scenarios.map(scenario => ({ ...scenario, value: finite(item.finalByScenario?.[scenario.id]) }));
    const found = lowest(outcomes, row => row.value);
    const allAvailable = outcomes.length >= 2 && outcomes.every(row => row.value !== null);
    return { complete: allAvailable, winnerIds: found.map(row => row.id), cells: [
      format(item.pressureMultiplier), format(item.supportMultiplier), ...outcomes.map(row => percent(row.value)),
      found.length ? `${found.map(row => row.name).join('、')}${allAvailable ? '' : '（仅在已提供值中）'}` : '暂无可比较末值'
    ] };
  });
  const validScans = sensitivityRows.filter(row => row.complete);
  const unchanged = winner ? validScans.filter(row => row.winnerIds.length === 1 && row.winnerIds[0] === winner.id).length : null;
  const assumptions = Array.isArray(snapshot.assumptions) ? snapshot.assumptions : [];
  const groups = Array.isArray(snapshot.baseline?.groups) ? snapshot.baseline.groups : [];
  const events = Array.isArray(snapshot.events) ? snapshot.events : [];
  const provenance = snapshot.provenance || {};
  const limitations = Array.isArray(provenance.limitations) ? provenance.limitations : [];
  const runtimeCopy = provenance.runtimeLLM === false ?
    '本次未在平台实时调用大模型或 API。大模型在本轮开发中辅助提出显式假设并编写模型；平台根据参数与随机种子执行本地确定性计算，并保存运行快照。' :
    '快照未确认“运行时未调用大模型/API”的状态；需核对运行来源，不能据此声称已完成实时大模型推演。';
  const baselineCopy = observed.baselineMatch ?
    `模型总体起点采用 ${format(observed.year)} 年公开的生活掌控感否定比例 ${percent(observed.sourceValue)}。将同一比例赋给各模型分组，是缺少真实联合分布时的共同基线假设，不是论文报告的分组观测。` :
    `模型起点为 ${percent(observed.anchor)}；传入证据中对应公开值为 ${percent(observed.sourceValue)}。两者未能核对一致，模型起点不能直接标成论文实测值。各分组采用共同起点属于人为假设。`;
  const name = evidence?.case_label || task?.name || '青年社会心态研究';
  const title = `${name} · 模型推演简报`;
  const scenarioRows = scenarios.map(item => [item.name, format(item.step), percent(item.end), pp(item.change), pp(subtract(baseline?.end, item.end))]);
  const groupRows = scenarios.flatMap(item => item.groups.map(group => [item.name, group.name, percent(group.value), pp(subtract(group.value, observed.anchor))]));
  const stateRows = scenarios.map(item => {
    const last = lastPoint(item);
    return [item.name, format(last?.exposure), format(last?.memory), format(last?.support), format(last?.peerFeedback)];
  });
  const sections = [
    { title: '本次研究什么', paragraphs: [
      `以“${name}”的公开观察为参照，探索压力、信息支持与人智协同支持的显式假设如何影响模型中的生活掌控感否定比例。`,
      '本文将公开调查观测与演示模型结果分开。轨迹、分档差异、干预效果和参数扫描均是模型计算，均不是郑雯研究的实证结论。', runtimeCopy
    ] },
    { title: '群体与数据依据', paragraphs: [baselineCopy,
      '调查问卷总数不等于每个问项的有效分母；模型分档不还原真实受访者，也不生成微观调查记录。'
    ], tables: [
      { title: '公开调查规模', headings: ['年份', '有效问卷', '来源'], rows: observed.samples.map(item => [format(item.year), `${format(item.value)} 份`, item.source_id || '未提供']) },
      { title: '当前观测年公开比例', headings: ['公开指标', '年份', '比例', '来源'], rows: observed.selected.map(item => [item.label || item.id, format(item.year), percent(item.value), item.source_id || '未提供']) },
      { title: '模型分组与初始化权重', headings: ['模型分组', '权重', '共同初始否定比例'], rows: groups.map(group => [group.name || group.id, percent(group.weightPercent), percent(observed.anchor)]) }
    ] },
    { title: '比较了哪些情景', paragraphs: [referenceCopy,
      '所有情景都属于演示模型。以下末值优先取各情景最后一个已记录时间步；若该末步缺失则保留缺失，不用较早时点代替。'
    ], tables: [{ title: '本次模型情景', headings: ['情景', '已记录末步', '末步否定比例', '相对共同起点变化', '相对模型参照减少量'], rows: scenarioRows }] },
    { title: '三条主要模型发现', list: [bestFinding, divergenceFinding, groupFinding], note: '减少量为“模型参照末值 − 当前情景末值”；负数表示当前情景更高。差值单位为百分点，不能写成现实治理效果。' },
    { title: '哪些模型分组变化更大', paragraphs: [groupFinding,
      '缺少分组联合调查数据，各组初始否定比例相同；后续差异来自模型参数、事件和状态更新。低线上社会资本不等于高风险、焦虑或已经缺乏支持。'
    ], tables: [{ title: '模型分组末值', headings: ['情景', '模型分组', '否定比例', '相对共同起点变化'], rows: groupRows }] },
    { title: '哪种方案在本模型中更有利', paragraphs: [bestFinding,
      `已完整记录情景末值的极差：${finite(spread) === null ? '未提供' : `${format(spread)} 个百分点`}。评价仅针对否定比例这一模型指标；当前没有实测成本、覆盖、公平性或副作用资料，不生成综合评分。`, referenceCopy
    ] },
    { title: '模型通过什么机制产生变化', paragraphs: [
      '以下是模型写明的作用假设与保存的末步状态，用于追溯计算过程，不是通过真实实验识别的因果机制。暴露、记忆、支持与同伴反馈按模型内部量纲展示，不自动换算为调查百分比。',
      `建模方式：${text(provenance.method)}。大模型参与环节：${text(provenance.llmRole)}。`
    ], tables: [
      { title: '显式假设', headings: ['假设', '取值', '设定理由'], rows: assumptions.map(item => [item.name, text(item.value), text(item.reason)]) },
      { title: '模型事件', headings: ['时间步', '事件', '设定内容'], rows: events.map(item => [format(item.step), item.title, item.description]) },
      { title: '保存的末步状态', headings: ['情景', '暴露', '记忆', '支持', '同伴反馈'], rows: stateRows }
    ] },
    { title: '不确定性、重复种子与适用边界', paragraphs: [
      `快照记录的重复运行数：${format(robust.runs)}；种子范围：${Array.isArray(robust.seedRange) && robust.seedRange.length === 2 ? robust.seedRange.map(format).join('—') : '未提供'}。以下最小值、最大值与均值来自快照保存的种子运行汇总。`,
      '种子范围内的模拟输出区间不是置信区间，也不包含抽样误差、模型结构错误或真实社会的不确定性。确定性计算只表示相同版本、参数与种子可复现，不表示现实结果稳定。',
      finite(unchanged) !== null ? `在 ${format(validScans.length)} 组具有完整末值的参数组合中，${format(unchanged)} 组与主运行保持同一唯一最低末值情景。仅表示已扫描参数组合内的模型敏感性，不是实证稳健性。` : '没有可用于比较主运行排名的完整参数扫描，暂不生成参数一致性结论。',
      ...(robust.note ? [text(robust.note)] : [])
    ], list: ['公开汇总统计不能识别个体行为、联合分布和干预效果。', '未观测到的动态路径和分组共同起点均为模型设定，不能还原2015—2025真实演化。', ...limitations.map(text)], tables: [
      { title: '重复种子输出汇总 · 模拟', headings: ['情景', '最小否定比例', '最大否定比例', '平均否定比例'], rows: robustnessRows },
      { title: '参数敏感性 · 模拟', headings: ['压力乘数', '支持乘数', ...scenarios.map(item => `${item.name}末值`), '该组合最低末值情景'], rows: sensitivityRows.map(row => row.cells) }
    ] },
    { title: '建议下一步研究什么', list: [
      '核对原问项、分母、抽样权重与社会资本分档，取得授权的微观或分组联合统计。',
      '用过程观测检验暴露、记忆、支持和参与之间的状态更新假设，保留不符合观测的结果。',
      '设计真实的支持服务、对照条件、前后测与过程记录，再识别治理效果。',
      '在保存模型版本、完整参数和运行快照的基础上扩展参数扫描；始终分别报告观测、假设与模型输出。'
    ] },
    { title: '完整参数与证据附件', paragraphs: [
      `运行编号：${text(snapshot.runId)}；模型版本：${text(snapshot.modelVersion)}；快照结构版本：${text(snapshot.schemaVersion)}。`,
      `数据案例：${text(evidence?.case_id)}；公开数据整理日期：${text(evidence?.compiled_on)}。`,
      `分化判定阈值：${threshold === null ? '未提供' : `${format(threshold)} 个百分点`}；该阈值为模型分析设定。`,
      '完整模型数据下载保留传入快照中的全部参数、假设、事件、逐步状态、分组末值、重复种子汇总与敏感性结果。下载JSON中的未提供值保持缺失，不补零。公开证据须同时保留以下原文来源。'
    ], tables: [{ title: '本次完整参数', headings: ['参数', '取值', '字段'], rows: parameterRows(snapshot.params) }] }
  ];
  return { title, runId: snapshot.runId, modelVersion: snapshot.modelVersion, sections, sources: observed.sources };
}

function markdownTable(table) {
  if (!table.rows?.length) return '未提供相应数据。';
  return [`| ${table.headings.map(mdCell).join(' | ')} |`, `| ${table.headings.map(() => '---').join(' | ')} |`,
    ...table.rows.map(row => `| ${row.map(mdCell).join(' | ')} |`)].join('\n');
}

export function buildSimulationBriefMarkdown(evidence, task, snapshot) {
  const model = buildModel(evidence, task, snapshot);
  const parts = [`# ${model.title}`, '> 数据身份：演示模型结果；不属于原研究的实证结果。', `运行：${text(model.runId)} · 模型：${text(model.modelVersion)}`];
  model.sections.forEach((section, index) => {
    parts.push(`## ${index + 1}. ${section.title}`, ...(section.paragraphs || []));
    if (section.list?.length) parts.push(section.list.map(item => `- ${text(item).replace(/\r?\n/g, ' ')}`).join('\n'));
    for (const table of section.tables || []) parts.push(`### ${table.title}`, markdownTable(table));
    if (section.note) parts.push(`口径：${section.note}`);
  });
  parts.push('## 公开观测出处');
  for (const source of model.sources) {
    const url = safeURL(source.url);
    parts.push([source.id, source.author || source.authors?.join('、'), source.title, source.publication,
      source.year ? `${source.year}年` : '', source.issue ? `第${source.issue}期` : ''].filter(Boolean).join(' · '));
    if (url) parts.push(`[打开来源](${url.replace(/\)/g, '%29')})`);
    if (source.purpose) parts.push(`来源用途：${text(source.purpose)}`);
  }
  return `${parts.join('\n\n')}\n`;
}

const styles = `
.sim-brief{--sim-brief-ink:#25251f;--sim-brief-muted:#777469;--sim-brief-accent:#a44b35;--sim-brief-rule:#ded7c8;max-width:940px;margin:0 auto;padding:42px 46px;background:#faf7ef;color:var(--sim-brief-ink);font:14px/1.8 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;text-align:left}
.sim-brief *{box-sizing:border-box}.sim-brief .sim-brief-cover{border-bottom:2px solid var(--sim-brief-ink);padding-bottom:26px;margin-bottom:30px}.sim-brief .sim-brief-kicker{font-size:11px;letter-spacing:.08em;color:var(--sim-brief-accent);margin:0 0 14px}.sim-brief h1{font:600 29px/1.5 "Songti SC",SimSun,serif;margin:0 0 12px;overflow-wrap:anywhere}.sim-brief .sim-brief-meta{font-size:12px;color:var(--sim-brief-muted)}.sim-brief .sim-brief-status{display:inline-block;padding:3px 10px;border:1px solid #bd8875;color:var(--sim-brief-accent);font-size:11px;margin-top:12px}.sim-brief section{margin:0 0 30px;break-inside:auto}.sim-brief h2{font:600 20px/1.55 "Songti SC",SimSun,serif;margin:0 0 12px;break-after:avoid}.sim-brief .sim-brief-number{display:inline-block;min-width:30px;color:var(--sim-brief-accent);font:14px Georgia,serif}.sim-brief h3{font-size:13px;margin:20px 0 8px;break-after:avoid}.sim-brief p{margin:8px 0;overflow-wrap:anywhere}.sim-brief ul{margin:10px 0;padding-left:21px}.sim-brief li{margin:7px 0;padding-left:2px;overflow-wrap:anywhere}.sim-brief .sim-brief-note{border-left:2px solid var(--sim-brief-accent);padding-left:12px;color:var(--sim-brief-muted);font-size:12px}.sim-brief .sim-brief-table{overflow:auto;margin:10px 0 18px}.sim-brief table{border-collapse:collapse;width:100%;font-size:12px;line-height:1.7}.sim-brief th{text-align:left;font-weight:500;color:var(--sim-brief-muted);padding:9px 8px;border-bottom:1px solid var(--sim-brief-ink);white-space:nowrap}.sim-brief td{padding:10px 8px;border-bottom:1px solid var(--sim-brief-rule);vertical-align:top;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.sim-brief tr{break-inside:avoid}.sim-brief thead{display:table-header-group}.sim-brief a{color:var(--sim-brief-accent);text-underline-offset:3px;overflow-wrap:anywhere}.sim-brief .sim-brief-sources{border-top:1px solid var(--sim-brief-ink);padding-top:18px}.sim-brief .sim-brief-source{font-size:12px;margin:12px 0}.sim-brief .sim-brief-source small{display:block;color:var(--sim-brief-muted)}.sim-brief .sim-brief-footer{font-size:11px;color:var(--sim-brief-muted);border-top:1px solid var(--sim-brief-rule);padding-top:16px;margin-top:24px}
@media(max-width:640px){.sim-brief{padding:28px 20px}.sim-brief h1{font-size:24px}.sim-brief table{min-width:500px}}
@media print{@page{size:A4;margin:16mm 14mm}.sim-brief{max-width:none;padding:0;background:white;font-size:10pt;line-height:1.7}.sim-brief h1{font-size:22pt}.sim-brief h2{font-size:15pt}.sim-brief section{margin-bottom:22px}.sim-brief .sim-brief-table{overflow:visible}.sim-brief table{min-width:0;font-size:8pt}.sim-brief .sim-brief-source a::after{content:" (" attr(href) ")";font-size:8pt}.sim-brief a{color:inherit;text-decoration:none}}
`;

function htmlTable(table) {
  if (!table.rows?.length) return '<p class="sim-brief-note">未提供相应数据。</p>';
  return `<div class="sim-brief-table"><table><thead><tr>${table.headings.map(item => `<th scope="col">${escapeHTML(item)}</th>`).join('')}</tr></thead><tbody>${table.rows.map(row => `<tr>${row.map(item => `<td>${escapeHTML(item)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

export function buildSimulationBriefHTML(evidence, task, snapshot) {
  const model = buildModel(evidence, task, snapshot);
  const body = model.sections.map((section, index) => `<section><h2><span class="sim-brief-number">${String(index + 1).padStart(2, '0')}</span>${escapeHTML(section.title)}</h2>${(section.paragraphs || []).map(item => `<p>${escapeHTML(item)}</p>`).join('')}${section.list?.length ? `<ul>${section.list.map(item => `<li>${escapeHTML(item)}</li>`).join('')}</ul>` : ''}${(section.tables || []).map(table => `<h3>${escapeHTML(table.title)}</h3>${htmlTable(table)}`).join('')}${section.note ? `<p class="sim-brief-note">${escapeHTML(section.note)}</p>` : ''}</section>`).join('');
  const sources = model.sources.map(source => {
    const url = safeURL(source.url);
    return `<div class="sim-brief-source"><b>${escapeHTML(source.id || '')}</b> ${url ? `<a href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(source.title)}</a>` : escapeHTML(source.title)}<small>${escapeHTML([source.author || source.authors?.join('、'), source.publication, source.year ? `${source.year}年` : '', source.issue ? `第${source.issue}期` : ''].filter(Boolean).join(' · '))}</small>${source.purpose ? `<small>${escapeHTML(source.purpose)}</small>` : ''}</div>`;
  }).join('');
  return `<style>${styles}</style><article class="sim-brief" aria-label="演示模型研究简报"><header class="sim-brief-cover"><p class="sim-brief-kicker">SocialSim / MODEL RESEARCH BRIEF</p><h1>${escapeHTML(model.title)}</h1><p class="sim-brief-meta">运行 ${escapeHTML(model.runId)} · 模型 ${escapeHTML(model.modelVersion)}</p><span class="sim-brief-status">演示模型结果 · 非原研究实证结论</span></header>${body}<div class="sim-brief-sources"><h2>公开观测出处</h2>${sources || '<p>未提供公开来源。</p>'}</div><footer class="sim-brief-footer">本简报依据传入的运行快照生成。公开观测、模型假设与计算结果分别说明；未提供的字段不补零。</footer></article>`;
}

function download(content, filename, mime) {
  if (typeof document === 'undefined') throw new Error('下载需要在浏览器中进行。');
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = filename;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return { filename, bytes: blob.size };
}

export function downloadSimulationBrief(evidence, task, snapshot) {
  return download(buildSimulationBriefMarkdown(evidence, task, snapshot),
    safeFilename(`${evidence?.case_label || task?.name || '青年研究'}_模型推演简报_${snapshot?.runId || '未命名运行'}`, 'md'), 'text/markdown;charset=utf-8');
}

export function downloadSimulationData(snapshot) {
  return download(`${JSON.stringify(snapshot ?? null, null, 2)}\n`,
    safeFilename(`模型完整数据_${snapshot?.runId || '未命名运行'}`, 'json'), 'application/json;charset=utf-8');
}

export function printSimulationBrief(evidence, task, snapshot) {
  if (typeof document === 'undefined') throw new Error('打印需要在浏览器中进行。');
  const html = buildSimulationBriefHTML(evidence, task, snapshot);
  const title = `${evidence?.case_label || '青年研究'} · 模型推演简报`;
  const frame = document.createElement('iframe');
  frame.title = '模型推演简报打印'; frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  const completion = new Promise((resolve, reject) => {
    frame.onload = async () => {
      try {
        const printWindow = frame.contentWindow;
        if (!printWindow) throw new Error('无法建立打印预览。');
        if (frame.contentDocument?.fonts?.ready) await frame.contentDocument.fonts.ready;
        printWindow.addEventListener('afterprint', () => frame.remove(), { once: true });
        printWindow.focus(); printWindow.print();
        setTimeout(() => frame.remove(), 300000);
        resolve({ title });
      } catch (error) { frame.remove(); reject(error); }
    };
    frame.onerror = () => { frame.remove(); reject(new Error('打印预览加载失败。')); };
  });
  frame.srcdoc = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${escapeHTML(title)}</title><style>html,body{margin:0;background:white}</style></head><body>${html}</body></html>`;
  document.body.append(frame);
  return completion;
}
