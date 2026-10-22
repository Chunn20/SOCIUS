/** Observed event metadata only. This module does not infer identity, beliefs or mental states. */
const VIEWS = new Set(['config', 'agents', 'run', 'mindset', 'compare', 'results']);
const GROUP_NAMES = {event_discussion:'事件讨论集', official_response:'官方回应议题集'};
const DEFAULT_STATE = Object.freeze({dayIndex:0, accountId:null, groupId:'all', question:0});
const h = value => String(value ?? '').replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const count = value => Number.isFinite(value) && value >= 0 ? value : 0;
const fmt = value => new Intl.NumberFormat('zh-CN').format(count(value));
const arr = value => Array.isArray(value) ? value : [];
const dayOf = value => String(value || '').slice(0,10);
const shortDay = value => dayOf(value).replace(/^\d{4}-0?/, '').replace('-0','/').replace('-','/');
const stamp = value => value ? String(value).replace('T',' ').replace(/(?:\.\d+)?(?:\+08:00|Z)$/, '').slice(0,19) : '未记录';
const groupName = group => GROUP_NAMES[group?.id] || group?.label || group?.id || '未标分组';
const groupIds = record => arr(record?.groups);
const isEvent = record => !record?.history && ['post','comment'].includes(record?.kind);
const total = records => ({posts:records.filter(record=>record.kind==='post').length, comments:records.filter(record=>record.kind==='comment').length, records:records.length, accounts:new Set(records.map(record=>record.accountId)).size});
const percent = (part,whole) => whole ? `${(part / whole * 100).toFixed(1)}%` : '未提供';

export function normalizeEventState(study, input = {}) {
  const source = input && typeof input === 'object' ? input : {};
  const days = arr(study?.daily), groups = arr(study?.groups), accounts = arr(study?.accounts);
  const integer = (value, maximum) => Number.isFinite(Number(value)) ? Math.max(0,Math.min(maximum,Math.trunc(Number(value)))) : 0;
  return {
    dayIndex:integer(source.dayIndex, Math.max(0,days.length-1)),
    accountId:accounts.some(account=>account.id===source.accountId) ? source.accountId : null,
    groupId:source.groupId==='all' || groups.some(group=>group.id===source.groupId) ? source.groupId : 'all',
    question:integer(source.question, 3)
  };
}

/** A compact descriptive export: source hashes and aggregates, never the full record payload. */
export function eventReport(study = {}, task = {}) {
  const counts = study.counts || {}, daily = arr(study.daily), groups = arr(study.groups);
  const peak = daily.length ? daily.reduce((best,day)=>count(day.records)>count(best.records)?day:best) : null;
  const annotation = study.annotation || {};
  const annotationTotal = count(annotation.total ?? counts.annotationRecords);
  const annotationCompleted = count(annotation.completed ?? counts.annotatedRecords);
  const first = groups.find(group=>group.id==='event_discussion'), second = groups.find(group=>group.id==='official_response');
  const overlap = count(counts.crossGroupAccounts), allAccounts = count(counts.allAccounts), groupedAccounts = count(counts.groupedAccounts);
  const ungroupedAccounts = Math.max(0,allAccounts-groupedAccounts);
  const findings = [
    {title:'采集记录的高点', value:peak ? `${shortDay(peak.date)} · ${fmt(peak.records)} 条` : '尚无日计数', text:peak ? `${dayOf(peak.date)} 的采集记录最多：原帖 ${fmt(peak.posts)} 条、评论 ${fmt(peak.comments)} 条，占本批事件记录的 ${percent(count(peak.records),count(counts.eventRecords))}。` : '日计数尚未提供，无法确定记录高点。', boundary:'仅描述当前采集批次；采集时间与覆盖不完整，不能等同于全网热度峰值。'},
    {title:'议题账户存在交集', value:`${fmt(overlap)} 个账户`, text:`两组来源议题集合共享 ${fmt(overlap)} 个账户；有分组账户并集 ${fmt(groupedAccounts)} 个，另有 ${fmt(ungroupedAccounts)} 个账户未获得分组。`, boundary:'分组并不互斥。评论沿用父帖的议题标签，不代表作者立场或确已阅读官方回应。'},
    {title:'表达标注尚未完成', value:`${fmt(annotationCompleted)} / ${fmt(annotationTotal)}`, text:`标注表 ${fmt(annotationTotal)} 条，目前已完成 ${fmt(annotationCompleted)} 条。源文件选定 ${fmt(counts.selectedAccounts)} 个账户，其中 ${fmt(annotation.selectedWithHistory ?? counts.historyAccounts)} 个账户有历史帖。`, boundary:'年龄未知，选定账户不是代表性青年样本；不能计算情绪、认知、价值或治理效果评分。'}
  ];
  return {
    schemaVersion:1, kind:'observed-event-summary', studyId:study.id || null, title:study.title || '事件观察',
    taskName:task.name || task.title || '', researchPrompt:task.rawPrompt || '',
    source:study.source || {}, timeRange:study.timeRange || {}, historyRange:study.historyRange || {},
    counts:{...counts,ungroupedAccounts}, groups:groups.map(group=>({...group})), daily:daily.map(day=>({...day})),
    annotation:{...annotation}, quality:study.quality || {}, findings,
    comparison:first && second ? {nonexclusive:true,accountOverlap:overlap,recordsDifference:count(first.records)-count(second.records),accountsDifference:count(first.accounts)-count(second.accounts),direction:'event_discussion minus official_response'} : null,
    boundaries:['观察范围来自上传文件，平台为微博，源时间按 UTC+08:00。','账户为匿名标识，年龄与人口属性未知。','原帖与评论分开计数；历史帖不计入事件记录。','两组是来源检索/议题集合，评论标签继承父帖；不能推断立场、阅读、因果关系或治理效果。',...arr(study.source?.limitations)]
  };
}

export function buildEventBriefMarkdown(study, task) {
  const report=eventReport(study,task), c=report.counts;
  return `# ${report.title}｜事件观察简报\n\n${report.taskName ? `研究任务：${report.taskName}\n\n` : ''}观察窗口：${dayOf(report.timeRange.start) || '未提供'} 至 ${dayOf(report.timeRange.end) || '未提供'}（UTC+08:00）。\n\n## 数据范围\n\n事件原帖 ${fmt(c.eventPosts)} 条，评论 ${fmt(c.comments)} 条，共 ${fmt(c.eventRecords)} 条事件记录；全部账户 ${fmt(c.allAccounts)} 个，有分组账户 ${fmt(c.groupedAccounts)} 个，未分组账户 ${fmt(c.ungroupedAccounts)} 个。历史帖 ${fmt(c.historyPosts)} 条，单独保留。\n\n## 三项描述发现\n\n${report.findings.map((finding,index)=>`### ${index+1}. ${finding.title}\n\n${finding.text}\n\n边界：${finding.boundary}`).join('\n\n')}\n\n## 议题集合比较\n\n| 来源议题集 | 原帖 | 评论 | 记录 | 账户 |\n| --- | ---: | ---: | ---: | ---: |\n${report.groups.map(group=>`| ${groupName(group)} | ${fmt(group.posts)} | ${fmt(group.comments)} | ${fmt(group.records)} | ${fmt(group.accounts)} |`).join('\n')}\n\n集合非互斥，共享 ${fmt(c.crossGroupAccounts)} 个账户，不可把两组人数直接相加。\n\n## 继续研究所需证据\n\n- 核实信息接触：需要回应发布时间、个体曝光或阅读记录。\n- 分析表达变化：需要明确标注规范、双人复核及同一账户的前后表达。\n- 比较治理效果：需要真实干预记录、可比对照与完整观察期。\n\n## 数据边界\n\n${report.boundaries.map(note=>`- ${note}`).join('\n')}\n- 采集评论 ${fmt(report.quality.capturedComments)} 条；原帖所列评论数合计 ${fmt(report.quality.declaredComments)} 条，二者时间口径可能不同，不能据此当作精确采集率。\n- ${fmt(report.annotation.completed ?? c.annotatedRecords)} / ${fmt(report.annotation.total ?? c.annotationRecords)} 条表达标注完成。\n\n## 来源与校验\n\n导出日期：${report.source.exportedAt || '未提供'}。\n\n${arr(report.source.files).map(file=>`- ${file.name}：${fmt(file.rows)} 行，${file.role || '来源文件'}。SHA-256：\`${file.sha256 || '未提供'}\``).join('\n')}\n`;
}

export function dailyCountSVG(rows, width=640, selected=-1, id='event-count') {
  const w=Math.max(250,Math.round(width)), height=226, left=44, right=12, top=22, bottom=38;
  const plotHeight=height-top-bottom, plotWidth=w-left-right, max=Math.max(1,...rows.map(row=>count(row.records)));
  const topValue=Math.max(1,Math.ceil(max/10**Math.floor(Math.log10(max)))*10**Math.floor(Math.log10(max)));
  const step=plotWidth/Math.max(1,rows.length), barWidth=Math.max(3,Math.min(38,step*.62));
  const y=value=>top+plotHeight*(1-count(value)/topValue);
  const ticks=[0,.5,1].map(fraction=>topValue*fraction);
  const labelEvery=w<460?3:1;
  return `<svg class="ev-count-svg" width="100%" height="${height}" viewBox="0 0 ${w} ${height}" role="img" aria-labelledby="${h(id)}-title ${h(id)}-desc"><title id="${h(id)}-title">每日采集记录：原帖与评论</title><desc id="${h(id)}-desc">${h(rows.map(row=>`${shortDay(row.date)}，原帖${count(row.posts)}条，评论${count(row.comments)}条`).join('；'))}。横轴日期，纵轴条数，从零起。</desc>${ticks.map(value=>`<path class="ev-gridline" d="M${left} ${y(value)}H${w-right}"/><text class="ev-axis" x="${left-8}" y="${y(value)+4}" text-anchor="end">${h(fmt(value))}</text>`).join('')}${rows.map((row,index)=>{
    const x=left+step*(index+.5)-barWidth/2, posts=count(row.posts), comments=count(row.comments), totalCount=posts+comments;
    const postHeight=plotHeight*posts/topValue, commentHeight=plotHeight*comments/topValue;
    return `${selected===index?`<rect class="ev-day-focus" x="${left+step*index}" y="${top-5}" width="${step}" height="${plotHeight+10}" rx="4"/>`:''}<rect class="ev-mark-post" x="${x}" y="${y(posts)}" width="${barWidth}" height="${postHeight}"/><rect class="ev-mark-comment" x="${x}" y="${y(totalCount)}" width="${barWidth}" height="${commentHeight}"/>${(w>=520||index===selected)&&totalCount>0?`<text class="ev-value" x="${x+barWidth/2}" y="${y(totalCount)-7}" text-anchor="middle">${fmt(totalCount)}</text>`:''}${index%labelEvery===0||index===rows.length-1?`<text class="ev-axis" x="${x+barWidth/2}" y="${height-12}" text-anchor="middle">${h(shortDay(row.date))}</text>`:''}`;
  }).join('')}</svg>`;
}

export function createEventWorkspace(hooks = {}) {
  let state={...DEFAULT_STATE}, currentView='config', timer=null, cachedStudy=null, index=null;
  const doc=typeof document==='undefined'?null:document;
  const study=()=>hooks.getEvidence?.()?.eventStudy || null;
  function data() {
    const source=study();
    if(source!==cachedStudy || !index) {
      cachedStudy=source;
      const records=arr(source?.records), accounts=arr(source?.accounts), threadIds=new Map(), byAccount=new Map();
      for(const record of records) {
        if(record.postId && !threadIds.has(record.postId))threadIds.set(record.postId,`T${String(threadIds.size+1).padStart(4,'0')}`);
        if(!byAccount.has(record.accountId))byAccount.set(record.accountId,[]);
        byAccount.get(record.accountId).push(record);
      }
      const ordered=records.slice().sort((a,b)=>String(a.at).localeCompare(String(b.at))||String(a.id).localeCompare(String(b.id)));
      index={records:ordered,events:ordered.filter(isEvent),accounts,selected:accounts.filter(account=>account.selected),byAccount,threadIds};
    }
    return index;
  }
  const groupLabel=id=>groupName(arr(study()?.groups).find(group=>group.id===id) || {id});
  const inGroup=record=>state.groupId==='all'||groupIds(record).includes(state.groupId);
  const scopedRecords=(person=false)=>data().events.filter(record=>inGroup(record)&&(!person||!state.accountId||record.accountId===state.accountId));
  function dayRows(person=false) {
    const s=study();
    if(person && state.accountId) {
      const records=scopedRecords(true);
      return arr(s?.daily).map(day=>({date:day.date,...total(records.filter(record=>dayOf(record.at)===day.date))}));
    }
    return arr(s?.daily).map(day=>state.groupId==='all'?day:{date:day.date,...(day.byGroup?.[state.groupId] || {posts:0,comments:0,records:0,accounts:0})});
  }
  const note=text=>`<p class="ev-note">${text}</p>`;
  const button=(label,attributes='',secondary=true)=>`<button type="button" class="button${secondary?' secondary':''}" ${attributes}>${label}</button>`;
  const head=(title,copy,actions='')=>`<header class="ev-head"><div><span class="overline">微博 · 已采集事件观察</span><h1>${title}</h1><p>${copy}</p></div>${actions?`<div class="ev-head-actions">${actions}</div>`:''}</header>`;
  const shell=content=>`<div class="ev-workspace" data-ev-workspace>${content}</div>`;
  const stats=items=>`<dl class="ev-stats">${items.map(([label,value,caption])=>`<div><dt>${h(label)}</dt><dd>${h(value)}</dd>${caption?`<small>${h(caption)}</small>`:''}</div>`).join('')}</dl>`;
  const groupControl=()=>`<label class="ev-select-label">议题范围<select data-ev-group aria-label="筛选来源议题集合"><option value="all"${state.groupId==='all'?' selected':''}>全部记录</option>${arr(study()?.groups).map(group=>`<option value="${h(group.id)}"${state.groupId===group.id?' selected':''}>${h(groupName(group))}</option>`).join('')}</select></label>`;
  const groupTags=groups=>arr(groups).length?arr(groups).map(id=>`<span class="ev-tag${id==='official_response'?' ev-green':''}">${h(groupLabel(id))}</span>`).join(''):'<span class="ev-tag ev-neutral">未标分组</span>';
  function sourceDetails() {
    const source=study()?.source||{}, quality=study()?.quality||{};
    return `<details class="ev-disclosure"><summary>来源文件与数据边界</summary><p>${h(source.platform||'微博')} · 导出于 ${h(source.exportedAt||'未记录')} · 时间按 UTC+08:00。${h(quality.sourceComplete?'此批文件已标记完整。':'本批采集不完整。')}</p><ul class="ev-source-files">${arr(source.files).map(file=>`<li><strong>${h(file.name)}</strong><span>${fmt(file.rows)} 行 · ${h(file.role)}</span><code>SHA-256 ${h(file.sha256||'未提供')}</code></li>`).join('')}</ul>${arr(source.limitations).length?`<ul>${arr(source.limitations).map(item=>`<li>${h(item)}</li>`).join('')}</ul>`:''}${note('匿名账户没有年龄、职业或收入画像；议题标签不等于作者立场。')}</details>`;
  }
  function timeline(records,limit=6) {
    if(!records.length)return '<p class="ev-empty">当前筛选下没有已采集记录。</p>';
    return `<ol class="ev-timeline">${records.slice(0,limit).map(record=>`<li><time>${h(stamp(record.at))}${record.timePrecision==='day'?'（仅日期）':''}</time><div><strong>${h(record.accountId)} · ${record.kind==='comment'?'发表评论':record.kind==='history_post'?'发布历史帖':'发布事件帖'}</strong><span>匿名帖 ${h(data().threadIds.get(record.postId)||'未关联')}${record.rootCommentId?' · 有根评论关联':''}</span><small>${h(record.source?.file||'来源未记录')} · 第 ${fmt(record.source?.row)} 行${record.truncated?' · 原文本已截断':''}</small></div><button type="button" class="ev-row-detail" data-ev-record="${h(record.id)}" aria-label="查看 ${h(record.accountId)} 的记录来源">详情 ↗</button></li>`).join('')}</ol>`;
  }
  function dailyTable(rows) {
    return `<details class="ev-disclosure ev-chart-table"><summary>查看每日精确计数</summary><table><caption>当前筛选范围 · 按日计数</caption><thead><tr><th scope="col">日期</th><th scope="col">原帖</th><th scope="col">评论</th><th scope="col">账户</th></tr></thead><tbody>${rows.map(row=>`<tr><th scope="row">${h(shortDay(row.date))}</th><td>${fmt(row.posts)}</td><td>${fmt(row.comments)}</td><td>${fmt(row.accounts)}</td></tr>`).join('')}</tbody></table></details>`;
  }
  function chart(person=false) {
    const rows=dayRows(person);
    return `<div class="ev-chart-key"><span><i class="ev-post-key"></i>原帖</span><span><i class="ev-comment-key"></i>评论</span><small>条 / 日 · 采集量</small></div><div class="ev-plot" data-ev-plot="${person?'run':'mindset'}">${dailyCountSVG(rows,640,person?state.dayIndex:-1,person?'ev-run-count':'ev-expression-count')}</div>${dailyTable(rows)}`;
  }
  function renderConfig() {
    const s=study(), c=s.counts||{}, prompt=hooks.getPrompt?.()||hooks.getTask?.()?.rawPrompt||`观察${s.topic||s.title}。依据已采集微博原帖与评论，查看匿名账户的活动、按日表达数量与两组来源议题集合的差异；保留选定账户的历史帖，明确缺失标注与采集边界。`;
    const sections=[
      ['研究对象',`${fmt(c.allAccounts)} 个匿名账户`,`源文件选定 ${fmt(c.selectedAccounts)} 个账户供查看；年龄与人口属性未知。`,'研究对象是采集记录中出现的账户。一个账户不保证对应一个自然人，选定账户也不是随机抽样。'],
      ['观察窗口',`${shortDay(s.timeRange?.start)}—${shortDay(s.timeRange?.end)}`,`${arr(s.daily).length} 个自然日 · ${fmt(c.eventRecords)} 条事件记录`,'原帖与评论按来源时间回放。历史帖用于查看记录连续性，单独计数，不并入事件窗口。'],
      ['议题比较','两个来源议题集',`非互斥集合 · ${fmt(c.crossGroupAccounts)} 个账户有交集`,'事件讨论与官方回应议题来自源文件检索分组。评论继承父帖标签，不能认定评论作者支持某种观点或读过回应。'],
      ['证据准备',`${fmt(s.annotation?.completed)} / ${fmt(s.annotation?.total)} 条已标注`,`原帖 ${fmt(c.eventPosts)} · 评论 ${fmt(c.comments)} · 历史帖 ${fmt(c.historyPosts)}`,'当前可报告数量、时间、来源分组与关联记录。表达标注尚未完成，情緒与治理效果需要额外证据。']
    ];
    return shell(head('任务配置','把研究问题与现有证据对齐，沿着实际记录开展事件观察。',button('修改研究描述','data-ev-open-chat',false))+`<section class="ev-topic"><span>当前独立案例</span><h2>${h(s.title)}</h2><p>${h(s.topic)}</p></section><div class="ev-config-grid">${sections.map(([title,value,copy,detail],i)=>`<section class="ev-config-section"><span class="ev-section-number">0${i+1}</span><div><h2>${title}</h2><strong>${value}</strong><p>${copy}</p><details><summary>查看口径</summary><p>${detail}</p></details></div></section>`).join('')}</div><section class="ev-prompt"><div><h2>自然语言研究描述</h2><p>${h(prompt)}</p></div><div class="ev-actions">${button('填入交互窗口','data-ev-open-chat')}${button('复制描述','data-ev-copy-prompt')}</div></section>${sourceDetails()}`);
  }
  function renderAgents() {
    const s=study(),c=s.counts||{}, selected=data().selected.filter(inGroup), person=selected.find(account=>account.id===state.accountId)||selected[0];
    const activity=person?(data().byAccount.get(person.id)||[]).slice().sort((a,b)=>String(a.at).localeCompare(String(b.at))):[];
    const eventActivity=activity.filter(isEvent), history=activity.filter(record=>record.history||record.kind==='history_post');
    return shell(head('参与者画像','按源文件选定的账户查看活动元数据。匿名编号仅用于本案例。',groupControl())+stats([['全部账户',fmt(c.allAccounts),'覆盖本批事件记录'],['有分组账户',fmt(c.groupedAccounts),'两集合并集，去重'],['源文件选定',fmt(c.selectedAccounts),'非随机选取'],['附历史帖',fmt(s.annotation?.selectedWithHistory??c.historyAccounts),'选定账户中的数量']])+`<div class="ev-profile-layout"><section class="ev-panel"><div class="ev-section-head"><h2>选定账户</h2><span>${selected.length} 个 · 点击查看</span></div><div class="ev-account-grid">${selected.map(account=>`<button type="button" class="ev-account${person?.id===account.id?' is-selected':''}" data-ev-account="${h(account.id)}" aria-pressed="${person?.id===account.id}"><i aria-hidden="true"></i><span>${h(account.id)}</span></button>`).join('')||'<p class="ev-empty">当前议题范围内没有选定账户。</p>'}</div>${note('每个标记代表一个源文件选定账户；位置、大小不表示心理、影响力或社会关系。')}</section><section class="ev-panel ev-account-profile"><div class="ev-section-head"><h2>${h(person?.id||'账户档案')}</h2><span>活动元数据</span></div>${person?`<div class="ev-tags">${groupTags(person.groups)}</div>${stats([['事件原帖',fmt(person.posts)],['事件评论',fmt(person.comments)],['活跃天数',fmt(person.activeDays)],['历史帖',fmt(person.historyPosts)]])}<dl class="ev-facts"><div><dt>首次事件记录</dt><dd>${h(stamp(person.firstAt))}</dd></div><div><dt>末次事件记录</dt><dd>${h(stamp(person.lastAt))}</dd></div><div><dt>人口属性</dt><dd>年龄、职业、收入未提供</dd></div></dl>${button('在回放中查看','data-ev-person-run="'+h(person.id)+'"',false)}`:'<p class="ev-empty">请选择一个账户。</p>'}</section></div><section class="ev-panel ev-activity"><div class="ev-section-head"><h2>记录时间线</h2><span>${h(person?.id||'')} · 事件 ${eventActivity.length} 条</span></div>${timeline(eventActivity,5)}<details class="ev-disclosure"><summary>查看历史帖元数据 · ${history.length} 条</summary>${history.length?timeline(history.slice().reverse(),6):'<p>该选定账户在本批文件中没有历史帖，不能将缺失解释为没有历史活动。</p>'}${history.length>6?note('展示最近 6 条历史帖元数据。'):''}</details></section>`);
  }
  function replayControls() {
    const days=arr(study()?.daily);
    return `<div class="ev-replay-actions">${button('上一日',`data-ev-step="-1" aria-label="回放上一日"${state.dayIndex===0?' disabled':''}`)}${button(timer?'暂停回放':'开始回放',`data-ev-play aria-pressed="${Boolean(timer)}"${!days.length?' disabled':''}`,false)}${button('下一日',`data-ev-step="1" aria-label="回放下一日"${state.dayIndex>=days.length-1?' disabled':''}`)}</div>`;
  }
  function renderRun() {
    const rows=dayRows(true), day=rows[state.dayIndex], records=scopedRecords(true).filter(record=>dayOf(record.at)===day?.date);
    const accounts=data().selected;
    return shell(head('事件回放','按真实日期逐日查看采集到的原帖和评论。',replayControls())+`<div class="ev-replay-strip"><label for="ev-day-slider"><strong>${h(day?.date||'无日期')}</strong><span>第 ${rows.length?state.dayIndex+1:0} / ${rows.length} 个自然日</span></label><input id="ev-day-slider" data-ev-day type="range" min="0" max="${Math.max(0,rows.length-1)}" step="1" value="${state.dayIndex}" aria-label="事件回放日期" aria-valuetext="${h(day?.date)}"><div class="ev-range-ends"><span>${h(shortDay(rows[0]?.date))}</span><span>${h(shortDay(rows.at(-1)?.date))}</span></div></div><section class="ev-panel"><div class="ev-section-head"><h2>采集记录的时间分布</h2><span>${state.accountId?h(state.accountId):'全部账户'} · ${state.groupId==='all'?'全部记录':h(groupLabel(state.groupId))}</span></div>${chart(true)}${stats([['当日原帖',fmt(day?.posts),'条'],['当日评论',fmt(day?.comments),'条'],['当日账户',fmt(day?.accounts),'去重账户']])}</section><div class="ev-filter-row">${groupControl()}<label class="ev-select-label">账户范围<select data-ev-person aria-label="回放账户"><option value="">全部账户</option>${accounts.map(account=>`<option value="${h(account.id)}"${state.accountId===account.id?' selected':''}>${h(account.id)}</option>`).join('')}${state.accountId&&!accounts.some(account=>account.id===state.accountId)?`<option selected value="${h(state.accountId)}">${h(state.accountId)}</option>`:''}</select></label>${state.accountId?button('清除账户筛选','data-ev-clear-person'):''}</div><section class="ev-panel"><div class="ev-section-head"><h2>当日活动片段</h2><span>时间顺序 · ${fmt(records.length)} 条中的前 ${Math.min(6,records.length)} 条</span></div>${timeline(records,6)}${note('片段只展示活动类型、匿名帖标识与文件行号，不展示原文。记录高低同时受采集范围与时间影响。')}</section>`);
  }
  function renderMindset() {
    const rows=dayRows(),records=scopedRecords(),summary=total(records),peak=rows.length?rows.reduce((best,day)=>count(day.records)>count(best.records)?day:best):null;
    return shell(head('群体表达','先观察表达出现的时间与数量，再补充内容标注。',groupControl())+`<section class="ev-panel"><div class="ev-section-head"><h2>每日表达记录</h2><span>${state.groupId==='all'?'全部采集记录':h(groupLabel(state.groupId))}</span></div>${chart()}${stats([['事件原帖',fmt(summary.posts),'条'],['评论记录',fmt(summary.comments),'条'],['出现账户',fmt(summary.accounts),'当前筛选去重']])}</section><div class="ev-reading"><section><h2>当前可见</h2><p>${peak?`${h(shortDay(peak.date))} 采集记录最多，共 ${fmt(peak.records)} 条。`:'尚无日计数。'}图中呈现表达数量，不代表群体意见强弱。</p></section><section><h2>还缺什么</h2><p>表达标注完成 ${fmt(study()?.annotation?.completed)} / ${fmt(study()?.annotation?.total)} 条。情绪、认知与价值倾向需要内容标注与复核后再分析。</p></section></div>${note('不同日期的账户数不可直接相加；评论继承父帖议题标签。当前数量变化不能证明态度转变、回应效果或因果关系。')}`);
  }
  function renderCompare() {
    const s=study(),groups=arr(s.groups),report=eventReport(s,hooks.getTask?.()),maxRecords=Math.max(1,...groups.map(group=>count(group.records))),maxAccounts=Math.max(1,...groups.map(group=>count(group.accounts)));
    return shell(head('议题比较','比较两个来源检索与议题集合的采集数量。')+`<div class="ev-comparison-head"><div><strong>${fmt(s.counts?.crossGroupAccounts)}</strong><span>个账户同时出现在两组</span></div><p>两组非互斥；${fmt(s.counts?.groupedAccounts)} 个有分组账户是去重并集。另 ${fmt(report.counts.ungroupedAccounts)} 个账户未标分组。</p></div><section class="ev-panel"><div class="ev-section-head"><h2>同口径数量对照</h2><span>原帖与评论分别保留</span></div><div class="ev-compare-grid">${groups.map((group,i)=>`<article class="ev-compare-group${i===1?' ev-green':''}"><h3>${h(groupName(group))}</h3><div class="ev-compare-number"><strong>${fmt(group.records)}</strong><span>条记录</span></div><div class="ev-count-track" aria-hidden="true"><i style="width:${count(group.records)/maxRecords*100}%"></i></div><p>原帖 ${fmt(group.posts)} 条 · 评论 ${fmt(group.comments)} 条</p><div class="ev-compare-number"><strong>${fmt(group.accounts)}</strong><span>个账户</span></div><div class="ev-count-track" aria-hidden="true"><i style="width:${count(group.accounts)/maxAccounts*100}%"></i></div><p>组内去重；跨组仍可能重复。</p></article>`).join('')}</div>${report.comparison?note(`事件讨论集减去官方回应议题集：记录差 ${report.comparison.recordsDifference>=0?'+':''}${fmt(Math.abs(report.comparison.recordsDifference))}${report.comparison.recordsDifference<0?'（少于）':''} 条；账户差 ${report.comparison.accountsDifference>=0?'+':''}${fmt(Math.abs(report.comparison.accountsDifference))}${report.comparison.accountsDifference<0?'（少于）':''} 个。差异描述采集集合，不是支持率或效果。`):''}</section><section class="ev-next-evidence"><h2>治理研究还需哪些证据</h2><div><article><span>01</span><h3>信息是否触达</h3><p>补充回应时间与个体曝光、阅读记录。</p></article><article><span>02</span><h3>表达如何变化</h3><p>建立标注规范，复核同一账户前后表达。</p></article><article><span>03</span><h3>变化来自何处</h3><p>记录真实干预与可比对照，明确观察期。</p></article></div></section>${note('“官方回应议题集”是来源议题标签。评论沿用父帖标签，不能据此认定作者读过回应、支持回应或属于某种立场。')}`);
  }
  function answer(question) {
    const s=study(),c=s.counts||{},r=eventReport(s,hooks.getTask?.());
    return [
      ['讨论在何时集中？',r.findings[0].text,r.findings[0].boundary],
      ['两个议题集有何区别？',`事件讨论集 ${fmt(arr(s.groups).find(g=>g.id==='event_discussion')?.records)} 条记录；官方回应议题集 ${fmt(arr(s.groups).find(g=>g.id==='official_response')?.records)} 条。共享 ${fmt(c.crossGroupAccounts)} 个账户。`,r.findings[1].boundary],
      ['能看到情绪或态度变化吗？',`目前表达标注完成 ${fmt(s.annotation?.completed)} / ${fmt(s.annotation?.total)} 条，尚不能给出情绪或立场结论。`,`原帖与评论时间序列可以观察数量变化；识别态度变化还需人工标注、复核与同一账户的前后记录。`],
      ['这些账户代表哪些人？',`当前批次共 ${fmt(c.allAccounts)} 个匿名账户，源文件选定 ${fmt(c.selectedAccounts)} 个，其中 ${fmt(s.annotation?.selectedWithHistory??c.historyAccounts)} 个有历史帖。`,'账户年龄与人口属性未知，选取机制不支持代表性推断；也不能将账户等同于青年个体。']
    ][question];
  }
  function renderResults() {
    const s=study(),report=eventReport(s,hooks.getTask?.()),response=answer(state.question),questions=['时间集中点','议题集差异','情绪与态度','样本代表性'];
    return shell(head('观察结果','三项描述性发现，均由当前数据计算。',button('查看来源','data-ev-sources'))+`<section class="ev-result-intro"><span class="overline">${h(shortDay(s.timeRange?.start))}—${h(shortDay(s.timeRange?.end))} · 当前采集批次</span><h2>${fmt(s.counts?.eventRecords)} 条记录，构成一次事件观察</h2><p>${fmt(s.counts?.eventPosts)} 条原帖与 ${fmt(s.counts?.comments)} 条评论；${fmt(s.counts?.historyPosts)} 条历史帖单独保留。</p></section><div class="ev-findings">${report.findings.map((finding,i)=>`<article><span class="ev-section-number">0${i+1}</span><h3>${finding.title}</h3><strong>${h(finding.value)}</strong><p>${h(finding.text)}</p><details><summary>结论边界</summary><p>${h(finding.boundary)}</p></details></article>`).join('')}</div><section class="ev-inquiry"><div class="ev-questions" role="group" aria-label="继续追问">${questions.map((question,i)=>`<button type="button" data-ev-question="${i}" aria-pressed="${state.question===i}">${question}</button>`).join('')}</div><div class="ev-answer" aria-live="polite"><h2>${response[0]}</h2><p>${h(response[1])}</p><p class="ev-note">${h(response[2])}</p></div></section><section class="ev-export"><div><h2>事件观察简报</h2><p>描述发现、研究边界与来源校验；数据附件仅含汇总。</p></div><div class="ev-actions">${button('预览简报','data-ev-brief',false)}${button('下载 Markdown','data-ev-download="markdown"')}${button('汇总 JSON ↓','data-ev-download="json"')}</div></section>`);
  }
  const renderers={config:renderConfig,agents:renderAgents,run:renderRun,mindset:renderMindset,compare:renderCompare,results:renderResults};
  function publish(render=true) {
    hooks.onChange?.({...state});
    if(render) {
      const focused=doc?.activeElement;
      const attribute=focused?.getAttributeNames?.().find(name=>name.startsWith('data-ev-'));
      const value=attribute?focused.getAttribute(attribute):null;
      hooks.render?.();
      if(attribute) {
        const root=doc?.getElementById?.(currentView)||doc;
        const replacement=Array.from(root?.querySelectorAll?.(`[${attribute}]`)||[]).find(element=>element.getAttribute(attribute)===value);
        replacement?.focus?.({preventScroll:true});
      }
    }
    resize();
  }
  function stop(render=false) {
    if(timer!==null){clearInterval(timer);timer=null;doc?.querySelectorAll('[data-ev-play]').forEach(button=>{button.textContent='开始回放';button.setAttribute('aria-pressed','false');});if(render)publish();}
  }
  function update(patch, render=true) {
    state=normalizeEventState(study(),{...state,...patch});
    publish(render);
  }
  function togglePlayback() {
    if(timer!==null){stop(true);return;}
    if(!arr(study()?.daily).length)return;
    if(state.dayIndex>=arr(study()?.daily).length-1)state.dayIndex=0;
    timer=setInterval(()=>{
      if(currentView!=='run'||doc?.hidden){stop(true);return;}
      if(state.dayIndex>=arr(study()?.daily).length-1){stop(true);return;}
      state.dayIndex++;
      if(state.dayIndex>=arr(study()?.daily).length-1)stop();
      publish();
    },1400);
    publish();
  }
  async function copyPrompt() {
    const text=hooks.getPrompt?.()||hooks.getTask?.()?.rawPrompt||`观察${study()?.topic||study()?.title||'本次事件'}，按日期、匿名账户与来源议题集合分析已采集记录，明确数据边界。`;
    try {await navigator.clipboard.writeText(text);hooks.toast?.('研究描述已复制');}
    catch {hooks.detail?.('研究描述',`<p>可选中下方文本复制。</p><textarea class="ev-copy-text" readonly rows="8">${h(text)}</textarea>`);}
  }
  function download(kind) {
    if(!doc)return;
    const markdown=kind==='markdown',content=markdown?buildEventBriefMarkdown(study(),hooks.getTask?.()):JSON.stringify(eventReport(study(),hooks.getTask?.()),null,2);
    const url=URL.createObjectURL(new Blob([content],{type:markdown?'text/markdown;charset=utf-8':'application/json;charset=utf-8'}));
    const link=doc.createElement('a');link.href=url;link.download=`event-observation-${study()?.source?.exportedAt||'summary'}.${markdown?'md':'json'}`;
    doc.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);hooks.toast?.(markdown?'观察简报已下载':'汇总数据已下载');
  }
  function click(event) {
    const target=event.target?.closest?.('[data-ev-open-chat],[data-ev-copy-prompt],[data-ev-account],[data-ev-person-run],[data-ev-step],[data-ev-play],[data-ev-clear-person],[data-ev-record],[data-ev-question],[data-ev-sources],[data-ev-brief],[data-ev-download]');
    if(!target||!study()||target.disabled)return;
    if(target.hasAttribute('data-ev-open-chat')){stop();hooks.openChat?.();return;}
    if(target.hasAttribute('data-ev-copy-prompt')){copyPrompt();return;}
    if(target.hasAttribute('data-ev-account')){update({accountId:target.dataset.evAccount});return;}
    if(target.hasAttribute('data-ev-person-run')){update({accountId:target.dataset.evPersonRun});hooks.navigate?.('run');return;}
    if(target.hasAttribute('data-ev-step')){stop();update({dayIndex:state.dayIndex+Number(target.dataset.evStep)});return;}
    if(target.hasAttribute('data-ev-play')){togglePlayback();return;}
    if(target.hasAttribute('data-ev-clear-person')){update({accountId:null});return;}
    if(target.hasAttribute('data-ev-question')){update({question:Number(target.dataset.evQuestion)});return;}
    if(target.hasAttribute('data-ev-sources')){hooks.detail?.('来源与数据边界',sourceDetails().replace('<details class="ev-disclosure">','<details class="ev-disclosure" open>'),true);return;}
    if(target.hasAttribute('data-ev-brief')){hooks.detail?.('事件观察简报',`<pre class="ev-brief-text">${h(buildEventBriefMarkdown(study(),hooks.getTask?.()))}</pre>`,true);return;}
    if(target.hasAttribute('data-ev-download')){download(target.dataset.evDownload);return;}
    if(target.hasAttribute('data-ev-record')) {
      const record=data().records.find(item=>item.id===target.dataset.evRecord);
      if(record)hooks.detail?.('活动记录来源',`<div class="ev-workspace"><h3>${h(record.accountId)} · ${record.kind==='comment'?'评论':record.kind==='history_post'?'历史帖':'事件原帖'}</h3><dl class="ev-facts"><div><dt>来源时间</dt><dd>${h(stamp(record.at))} · UTC+08:00</dd></div><div><dt>匿名帖标识</dt><dd>${h(data().threadIds.get(record.postId)||'未关联')}</dd></div><div><dt>来源位置</dt><dd>${h(record.source?.file)} · 第 ${fmt(record.source?.row)} 行（含表头）</dd></div><div><dt>时间精度</dt><dd>${h(record.timePrecision||'未注明')}</dd></div><div><dt>文本完整性</dt><dd>${record.truncated?'原文本已截断':'未标记截断'}</dd></div></dl><div class="ev-tags">${groupTags(record.groups)}</div>${note('这里展示可核查的活动元数据；分组不代表作者立场，根评论关联不等于已识别的直接回复关系。')}</div>`);
    }
  }
  function change(event) {
    if(!study())return;
    const target=event.target;
    if(target?.hasAttribute?.('data-ev-group')){stop();update({groupId:target.value});}
    if(target?.hasAttribute?.('data-ev-person')){stop();update({accountId:target.value||null});}
    if(target?.hasAttribute?.('data-ev-day'))publish();
  }
  function input(event) {
    if(study()&&event.target?.hasAttribute?.('data-ev-day')) {
      stop();update({dayIndex:Number(event.target.value)},false);
      const date=arr(study()?.daily)[state.dayIndex]?.date||'';
      const label=doc?.querySelector?.('.ev-replay-strip>label');
      if(label)label.innerHTML=`<strong>${h(date)}</strong><span>第 ${state.dayIndex+1} / ${arr(study()?.daily).length} 个自然日</span>`;
      event.target.setAttribute?.('aria-valuetext',date);
    }
  }
  function hidden(){if(doc?.hidden)stop(true);}
  function resize() {
    if(!doc||!study())return;
    doc.querySelectorAll('[data-ev-plot]').forEach(element=>{
      const width=Math.floor(element.getBoundingClientRect().width);if(width<20)return;
      const person=element.dataset.evPlot==='run';
      element.innerHTML=dailyCountSVG(dayRows(person),width,person?state.dayIndex:-1,person?'ev-run-count':'ev-expression-count');
    });
  }
  doc?.addEventListener('click',click);doc?.addEventListener('change',change);doc?.addEventListener('input',input);doc?.addEventListener('visibilitychange',hidden);
  return {
    render(view) {if(!VIEWS.has(view))return '';if(!study())return shell(head('事件观察','当前案例的事件数据尚未载入。'));data();state=normalizeEventState(study(),state);return renderers[view]();},
    getState:()=>({...state}),
    restoreState(value) {stop();state=normalizeEventState(study(),value);},
    clear() {stop();state={...DEFAULT_STATE};cachedStudy=null;index=null;},
    onNavigate(view) {if(view!=='run')stop();currentView=view;resize();},
    resize,
    buildBriefMarkdown:()=>buildEventBriefMarkdown(study(),hooks.getTask?.()),
    destroy() {stop();doc?.removeEventListener('click',click);doc?.removeEventListener('change',change);doc?.removeEventListener('input',input);doc?.removeEventListener('visibilitychange',hidden);}
  };
}
