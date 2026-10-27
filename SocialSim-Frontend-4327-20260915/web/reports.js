/** Research briefs built exclusively from the supplied evidence package. */
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const plain = value => String(value ?? '').replace(/\r\n?/g, '\n');
const mdCell = value => plain(value).replace(/\|/g, '\\|').replace(/\n/g, ' ');
const number = value => Number.isFinite(Number(value)) && value !== null && value !== '' ? Number(value) : null;
const formatNumber = value => number(value) === null ? '未提供' : new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 6 }).format(Number(value));
const formatValue = observation => !observation || number(observation.value) === null ? '未提供' : `${formatNumber(observation.value)}${observation.unit === 'percent' ? '%' : observation.unit === 'responses' ? '份' : observation.unit === 'percentage_points' ? '个百分点' : observation.unit || ''}`;
const formatChange = value => number(value) === null ? '未提供' : `${Number(value) > 0 ? '+' : Number(value) < 0 ? '−' : ''}${formatNumber(Math.abs(Number(value)))}个百分点`;
const safeURL = value => /^https?:\/\/[^\s]+$/i.test(String(value ?? '')) ? String(value) : '';
const fileName = (name, extension) => `${String(name || '大学生调查研究简报').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 90)}.${extension}`;

function buildModel(evidence = {}, task = {}) {
  const observations = Array.isArray(evidence.observations) ? evidence.observations : [];
  const sources = Array.isArray(evidence.sources) ? evidence.sources : [];
  const years = [...new Set(observations.map(item => number(item.year)).filter(value => value !== null))].sort((a, b) => a - b);
  const baselineYear = number(task.baselineYear) ?? years.at(-1);
  const referenceYear = number(task.referenceYear) ?? years[0];
  const at = (id, year = baselineYear) => observations.find(item => item.id === id && Number(item.year) === year);
  const sourceName = id => {
    const source = sources.find(item => item.id === id);
    return source ? `${source.id} · ${source.title}` : id || '来源未提供';
  };
  const comparisonIds = [...new Set(observations.filter(item => item.unit === 'percent' && number(at(item.id, referenceYear)?.value) !== null && number(at(item.id, baselineYear)?.value) !== null).map(item => item.id))];
  const changes = comparisonIds.map(id => {
    const from = at(id, referenceYear);
    const to = at(id, baselineYear);
    const stored = (evidence.derived_changes || []).find(item => item.id === id && Number(item.year_from) === referenceYear && Number(item.year_to) === baselineYear);
    const calculated = number(from.value) !== null && number(to.value) !== null ? Math.round((Number(to.value) - Number(from.value)) * 1e6) / 1e6 : null;
    return { id, label: to.label || from.label || id, from, to, value: calculated, formula: `${baselineYear}年公开比例 − ${referenceYear}年公开比例`, source_id: to.source_id, stored_value: stored?.value };
  });
  const comparisonRows = changes.map(item => [item.label, formatValue(item.from), formatValue(item.to), formatChange(item.value), item.source_id || '未提供']);
  const positive = changes.find(item => item.id === 'life_control.positive');
  const negative = changes.find(item => item.id === 'life_control.negative');
  const participation = changes.filter(item => item.id.startsWith('participation.') && item.value !== null);
  const strongest = [...participation].sort((a, b) => Math.abs(b.value) - Math.abs(a.value))[0];
  const capital = observations.filter(item => item.id.startsWith('online_capital.') && Number(item.year) === baselineYear);
  const direction = value => value > 0 ? '上升' : value < 0 ? '下降' : '保持不变';
  const findings = [
    positive && negative ? `生活掌控感的肯定比例从${formatValue(positive.from)}变为${formatValue(positive.to)}（${formatChange(positive.value)}）；否定比例从${formatValue(negative.from)}变为${formatValue(negative.to)}（${formatChange(negative.value)}）。` : '当前年份组合没有完整的生活掌控感两期数据，暂不生成变化结论。',
    strongest ? `在已公开的${formatNumber(participation.length)}项可比参与指标中，“${strongest.label}”的百分点变化幅度最大：${formatValue(strongest.from)} → ${formatValue(strongest.to)}，${direction(strongest.value)}${strongest.value === 0 ? '' : `${formatNumber(Math.abs(strongest.value))}个百分点`}。` : '当前年份组合没有可比较的网络参与指标，暂不生成参与变化结论。',
    capital.length ? `${baselineYear}年线上社会资本的公开分布为：${capital.map(item => `${item.label.replace('线上社会资本：', '')}${formatValue(item)}`).join('、')}。这一分档描述线上资源积累，不能直接当作风险分档。` : '当前观测年未提供线上社会资本分布，暂不生成群体分档结论。'
  ];
  const scenarios = Array.isArray(task.scenarios) ? task.scenarios : [];
  const scenarioRows = scenarios.map((scenario, index) => {
    const object = typeof scenario === 'string' ? { name: scenario } : scenario || {};
    return [object.name || object.label || object.title || `情景 ${index + 1}`, object.description || object.intent || object.hypothesis || '待补充作用环节与观察指标', '研究设计；未提供实验结果'];
  });
  const rawPrompt = plain(task.rawPrompt).trim();
  const title = plain(task.name).trim() || `${evidence.case_label || '大学生调查'}研究简报`;
  const caseLabel = evidence.case_label || '大学生社会心态调查';
  const sampleRows = years.map(year => [`${year}年`, formatValue(at('sample_size', year)), '当期有效问卷总数；不等于所有问项的有效分母']);
  const appendixRows = observations.map(item => [item.label || item.id, item.year ?? '未提供', formatValue(item), item.source_id || '未提供', item.source_section || '未提供']);
  const qualityNotes = Array.isArray(evidence.quality_notes) ? evidence.quality_notes : [];
  const missing = Array.isArray(evidence.missing_evidence) ? evidence.missing_evidence : [];
  const availableLabel = [referenceYear, baselineYear].filter(value => value !== undefined).join(' → ');
  const sections = [
    { title: '研究问题', paragraphs: [`基于“${caseLabel}”公开汇总统计，比较${referenceYear ?? '参考'}年与${baselineYear ?? '观测'}年的生活掌控感和网络参与比例，整理可用于后续社会支持研究的观测依据。`, ...(rawPrompt ? [`任务原始描述：${rawPrompt}`] : [])] },
    { title: '青年群体与数据', paragraphs: ['研究对象为调查所覆盖的在校大学生。当前接入的是论文公开统计，未接入逐个受访者记录。各项比例按原文口径保留，不生成真实个体档案。'], table: { headings: ['调查期', '有效问卷', '口径'], rows: sampleRows } },
    { title: '比较情景', paragraphs: [`本次实际比较${referenceYear ?? '参考'}年与${baselineYear ?? '观测'}年的已公开数据。年份之间的比例差反映两个观测时点的分布差异。`, scenarioRows.length ? '以下为用户选择的待检验情景，仅记录研究设计，不附加假设效果值。' : '当前任务没有提交治理实验分组。'], ...(scenarioRows.length ? { table: { headings: ['情景名称', '研究意图', '证据状态'], rows: scenarioRows } } : {}) },
    { title: '三条主要发现', list: findings, note: '以上为公开统计的描述和算术比较，不能解释为同一个体的变化或治理因果效应。' },
    { title: '哪些群体更敏感', paragraphs: ['现有公开表未提供人口属性、参与方式、线上社会资本与生活掌控感的联合分布，无法识别哪个交叉群体变化最大。可将线上社会资本较低者作为后续抽样与服务需求研究的关注对象；不能据此认定其已处于高风险。'] },
    { title: '哪种方案效果更好', paragraphs: ['现有材料没有治理干预分组、对照组和干预后测量，不能排名治理方案，也不能报告风险降低率或改善幅度。当前任务的情景列表属于待实施的研究计划。'] },
    { title: '可能的作用机制', paragraphs: ['可继续考察信息接触、关系联结与支持获得之间的关系，区分信息、机会、情感和关系等支持环节。当前汇总统计未估计这些环节的路径系数，尚不能确认推荐方式或支持方式导致了心态变化。'], note: '机制表述用于提出可检验问题，不是已验证的实验结论。' },
    { title: '不确定性与适用边界', paragraphs: ['公开比例缺少问项级有效分母、权重与抽样设计细节，本简报不计算置信区间或显著性。两个观测时点不能补成逐年的真实轨迹，也不能外推至所有青年。'], list: qualityNotes, ...(missing.length ? { extraTitle: '尚缺少的证据', extraList: missing } : {}) },
    { title: '下一步研究', list: ['获取授权的微观问卷、问项口径、权重和量表分档说明，先核对变量与样本。', '使用真实联合分布检验群体差异；如建立合成数字青年，单独标明生成规则与合成身份。', '按研究问题设计基线、干预与对照记录，预先明确支持内容、观察窗口和评价指标。', '在获得实际实验或追踪记录后，再比较治理效果、机制与稳健性，并保留参数和数据版本。'] },
    { title: '任务参数与证据附件', paragraphs: [`任务：${title}`, `案例编号：${evidence.case_id || '未提供'}；观测年：${baselineYear ?? '未提供'}；参考年：${referenceYear ?? '未提供'}。`, `数据级别：${evidence.data_level || '公开汇总统计'}；摘录日期：${evidence.compiled_on || '未提供'}。`, `本包包含${formatNumber(observations.length)}条公开观测、${formatNumber(changes.length)}项当前年份可比指标。以下差值按展示的原始比例相减，单位为百分点。`], table: { headings: ['可比指标', `${referenceYear ?? '参考'}年`, `${baselineYear ?? '观测'}年`, '变化', '来源'], rows: comparisonRows }, appendix: { headings: ['公开观测', '年份', '数值', '来源', '原文位置'], rows: appendixRows } }
  ];
  return { title, caseLabel, availableLabel, evidence, task, sections, sources, sourceName, findings, observations };
}

function markdownTable(table) {
  if (!table?.rows?.length) return '当前任务没有相应数据。';
  return [`| ${table.headings.map(mdCell).join(' | ')} |`, `| ${table.headings.map(() => '---').join(' | ')} |`, ...table.rows.map(row => `| ${row.map(mdCell).join(' | ')} |`)].join('\n');
}

export function buildBriefMarkdown(evidence, task) {
  const model = buildModel(evidence, task);
  const parts = [`# ${model.title}`, `调查研究简报 · ${model.caseLabel} · ${model.availableLabel}`, '证据类型：公开调查汇总统计与由其计算的差值。'];
  model.sections.forEach((section, index) => {
    parts.push(`## ${index + 1}. ${section.title}`);
    if (section.paragraphs) parts.push(...section.paragraphs);
    if (section.list?.length) parts.push(section.list.map(text => `- ${plain(text).replace(/\n/g, ' ')}`).join('\n'));
    if (section.table) parts.push(markdownTable(section.table));
    if (section.note) parts.push(`说明：${section.note}`);
    if (section.extraList?.length) parts.push(`### ${section.extraTitle}`, section.extraList.map(text => `- ${text}`).join('\n'));
    if (section.appendix) parts.push('### 完整公开观测', markdownTable(section.appendix));
  });
  parts.push('### 原始出处');
  model.sources.forEach(source => {
    const author = source.author || (source.authors || []).join('、');
    const bibliographic = [source.id, author, source.title, source.publication, source.year ? `${source.year}年` : '', source.issue ? `第${source.issue}期` : '', source.web_published_at].filter(Boolean).join(' · ');
    const url = safeURL(source.url);
    parts.push(`${bibliographic}${url ? `\n\n[查看原始出处](${url})` : ''}${source.purpose ? `\n\n用途：${source.purpose}` : ''}`);
  });
  return `${parts.join('\n\n')}\n`;
}

const briefStyles = `
.survey-brief{--brief-ink:#242420;--brief-paper:#faf8f2;--brief-muted:#77756c;--brief-rule:#dedbd1;--brief-accent:#984b3a;color:var(--brief-ink);background:var(--brief-paper);max-width:900px;margin:0 auto;padding:46px 52px;font:14px/1.8 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;text-align:left}
.survey-brief *{box-sizing:border-box}.survey-brief .brief-kicker{display:flex;flex-wrap:wrap;gap:8px 18px;color:var(--brief-accent);font-size:11px;letter-spacing:1px;margin:0 0 18px}.survey-brief h1{font-family:"Songti SC","Noto Serif SC",SimSun,serif;font-weight:600;font-size:30px;line-height:1.5;margin:0 0 14px;overflow-wrap:anywhere}.survey-brief .brief-deck{margin:0;color:var(--brief-muted);font-size:12px}.survey-brief .brief-cover{padding-bottom:28px;border-bottom:2px solid var(--brief-ink);margin-bottom:32px}.survey-brief section{margin:0 0 30px;break-inside:auto}.survey-brief h2{display:flex;align-items:baseline;gap:13px;font-family:"Songti SC","Noto Serif SC",SimSun,serif;font-size:20px;line-height:1.5;font-weight:600;margin:0 0 12px;break-after:avoid}.survey-brief .brief-num{font-family:Georgia,serif;color:var(--brief-accent);font-size:14px;font-weight:400;min-width:22px}.survey-brief h3{font-size:13px;font-weight:600;margin:22px 0 9px;break-after:avoid}.survey-brief p{margin:8px 0;overflow-wrap:anywhere}.survey-brief ul{padding-left:20px;margin:10px 0}.survey-brief li{padding-left:3px;margin:7px 0;overflow-wrap:anywhere}.survey-brief .brief-note{padding-left:12px;border-left:2px solid var(--brief-accent);color:var(--brief-muted);font-size:12px;margin-top:14px}.survey-brief .brief-table-wrap{overflow:auto;margin:16px 0}.survey-brief table{width:100%;border-collapse:collapse;font-size:12px;line-height:1.65}.survey-brief th{text-align:left;color:var(--brief-muted);font-weight:500;padding:9px 8px;border-bottom:1px solid var(--brief-ink);white-space:nowrap}.survey-brief td{padding:10px 8px;border-bottom:1px solid var(--brief-rule);vertical-align:top;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.survey-brief tr{break-inside:avoid}.survey-brief thead{display:table-header-group}.survey-brief .brief-sources{padding-top:16px;border-top:1px solid var(--brief-ink)}.survey-brief .brief-source{font-size:12px;margin:0 0 15px;overflow-wrap:anywhere}.survey-brief a{color:var(--brief-accent);text-underline-offset:3px}.survey-brief .brief-source small{display:block;color:var(--brief-muted)}.survey-brief .brief-footer{font-size:11px;color:var(--brief-muted);border-top:1px solid var(--brief-rule);padding-top:14px;margin-top:28px}
@media(max-width:640px){.survey-brief{padding:28px 20px}.survey-brief h1{font-size:25px}.survey-brief table{min-width:480px}}
@media print{@page{size:A4;margin:16mm 14mm}.survey-brief{max-width:none;padding:0;background:white;font-size:10pt;line-height:1.7}.survey-brief h1{font-size:23pt}.survey-brief h2{font-size:15pt}.survey-brief section{margin-bottom:20px}.survey-brief .brief-table-wrap{overflow:visible}.survey-brief table{font-size:8pt;min-width:0}.survey-brief .brief-source a{color:inherit}.survey-brief .brief-source a::after{content:" (" attr(href) ")";font-size:8pt;overflow-wrap:anywhere}.survey-brief a{text-decoration:none}.survey-brief .brief-cover{margin-bottom:24px}}
`;

function htmlTable(table) {
  if (!table?.rows?.length) return '<p class="brief-note">当前任务没有相应数据。</p>';
  return `<div class="brief-table-wrap"><table><thead><tr>${table.headings.map(text => `<th scope="col">${escapeHTML(text)}</th>`).join('')}</tr></thead><tbody>${table.rows.map(row => `<tr>${row.map(text => `<td>${escapeHTML(text)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

export function buildBriefHTML(evidence, task) {
  const model = buildModel(evidence, task);
  const sections = model.sections.map((section, index) => `<section><h2><span class="brief-num">${String(index + 1).padStart(2, '0')}</span>${escapeHTML(section.title)}</h2>${(section.paragraphs || []).map(text => `<p>${escapeHTML(text)}</p>`).join('')}${section.list?.length ? `<ul>${section.list.map(text => `<li>${escapeHTML(text)}</li>`).join('')}</ul>` : ''}${section.table ? htmlTable(section.table) : ''}${section.note ? `<p class="brief-note">${escapeHTML(section.note)}</p>` : ''}${section.extraList?.length ? `<h3>${escapeHTML(section.extraTitle)}</h3><ul>${section.extraList.map(text => `<li>${escapeHTML(text)}</li>`).join('')}</ul>` : ''}${section.appendix ? `<h3>完整公开观测</h3>${htmlTable(section.appendix)}` : ''}</section>`).join('');
  const sourceHTML = model.sources.map(source => {
    const author = source.author || (source.authors || []).join('、');
    const meta = [author, source.publication, source.year ? `${source.year}年` : '', source.issue ? `第${source.issue}期` : '', source.web_published_at].filter(Boolean).join(' · ');
    const url = safeURL(source.url);
    return `<div class="brief-source"><b>${escapeHTML(source.id || '')}</b> ${url ? `<a href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(source.title)}</a>` : escapeHTML(source.title)}<small>${escapeHTML(meta)}</small>${source.purpose ? `<small>${escapeHTML(source.purpose)}</small>` : ''}</div>`;
  }).join('');
  return `<style>${briefStyles}</style><article class="survey-brief" aria-label="调查研究简报"><header class="brief-cover"><p class="brief-kicker"><span>调查研究简报</span><span>${escapeHTML(model.availableLabel)}</span><span>${escapeHTML(evidence?.case_id || '')}</span></p><h1>${escapeHTML(model.title)}</h1><p class="brief-deck">${escapeHTML(model.caseLabel)} · 公开调查汇总统计与由其计算的差值</p></header>${sections}<div class="brief-sources"><h3>原始出处</h3>${sourceHTML || '<p>未提供来源。</p>'}</div><footer class="brief-footer">本简报随当前任务与证据版本生成。公开观测、算术差值和待检验设计分别注明；未提供的实验结果保持为空。</footer></article>`;
}

function download(content, name, mime) {
  if (typeof document === 'undefined') throw new Error('下载功能需要在浏览器中使用。');
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return { filename: name, bytes: blob.size };
}

export function downloadEvidence(evidence) {
  return download(`${JSON.stringify(evidence, null, 2)}\n`, fileName(`${evidence?.case_label || '大学生调查'}_公开统计证据`, 'json'), 'application/json;charset=utf-8');
}

export function downloadBrief(evidence, task) {
  return download(buildBriefMarkdown(evidence, task), fileName(task?.name || `${evidence?.case_label || '大学生调查'}_研究简报`, 'md'), 'text/markdown;charset=utf-8');
}

export function printBrief(evidence, task) {
  if (typeof document === 'undefined') throw new Error('打印功能需要在浏览器中使用。');
  const frame = document.createElement('iframe');
  frame.title = '调查研究简报打印';
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  const html = buildBriefHTML(evidence, task);
  const title = task?.name || `${evidence?.case_label || '大学生调查'}研究简报`;
  const completion = new Promise((resolve, reject) => {
    frame.onload = async () => {
      try {
        const printWindow = frame.contentWindow;
        if (!printWindow) throw new Error('无法创建打印预览。');
        if (frame.contentDocument?.fonts?.ready) await frame.contentDocument.fonts.ready;
        printWindow.addEventListener('afterprint', () => frame.remove(), { once: true });
        printWindow.focus();
        printWindow.print();
        // Browsers without iframe afterprint still receive bounded cleanup.
        setTimeout(() => frame.remove(), 300000);
        resolve({ title });
      } catch (error) {
        frame.remove();
        reject(error);
      }
    };
    frame.onerror = () => { frame.remove(); reject(new Error('打印预览加载失败。')); };
  });
  frame.srcdoc = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${escapeHTML(title)}</title><style>html,body{margin:0;background:white}</style></head><body>${html}</body></html>`;
  document.body.append(frame);
  return completion;
}
