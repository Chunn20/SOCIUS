/* ============================================================
 * 青境 SocialSim · 图表重设计渲染层（新增文件）
 * ------------------------------------------------------------
 * 与现有渲染器的关系：
 *  - lineChartRedesigned  对齐 socialsim/ui.mjs 的 lineChart
 *  - scoreDistributionRedesigned 对齐 socialsim/distribution-chart.mjs
 * 数据逻辑完全保留：相同的归一化规则、缺失值断点、无效输入处理、
 * SD 误差带与基线语义；本文件只改变视觉结构与交互挂载点。
 * 搭配 chart-redesign.css 与 chart-interaction-redesign.js 使用。
 * ========================================================== */

export const e = (value = '') => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fmt = (value, digits = 1) => value === null || value === undefined || value === '' || !Number.isFinite(Number(value)) ? '—' : Number(value).toLocaleString('zh-CN', { maximumFractionDigits: digits, minimumFractionDigits: digits });
export const pct = value => value == null ? '—' : `${fmt(value * 100, 0)}%`;

/* 序列色板：沿用现有墨绿 / 青灰 / 赭金 / 陶土 / 灰紫五色家族，
 * 仅微调节明度梯度，保证多序列并排时的层次区分度。 */
export const colors = ['#1f4a38', '#3f7a80', '#a2762a', '#b06a4e', '#7d6f9e'];

const finite = v => v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
const field = (point, names) => { for (const name of names) if (Object.hasOwn(point, name)) return finite(point[name]); return null; };
let chartCounter = 0;

/* 与原 lineChart 相同的数据归一化：接受 data/values，value/y/mean_score，std/std_score。 */
function normalizeSeries(series) {
  return (series || []).map((s, i) => ({
    name: String(s.name ?? `序列 ${i + 1}`),
    color: s.color || colors[i % colors.length],
    dash: ['', '7 4', '2 4', '9 3 2 3', '3 3'][i % 5],
    data: (s.data || s.values || []).map(d => ({
      step: field(d, ['step', 'x']),
      value: field(d, ['value', 'y', 'mean_score']),
      std: field(d, ['std', 'std_score'])
    })).filter(d => d.step !== null).sort((a, b) => a.step - b.step)
  }));
}

/* 缺失值断点：与原实现一致，null 值切断折线而非连线跨越。 */
function segment(points, predicate) {
  const result = []; let part = [];
  for (const d of points) { if (predicate(d)) part.push(d); else if (part.length) { result.push(part); part = []; } }
  if (part.length) result.push(part);
  return result;
}

/**
 * 重设计折线图。
 * 额外选项（相对原 lineChart 全部为增量，均有默认值）：
 *  - view: {from,to}  刷选缩放后的 X 轴窗口；null 表示全量
 *  - hidden: number[] 被图例筛选隐藏的序列下标
 */
export function lineChartRedesigned(series, { label = '测评轨迹', min = 1, max = 5, height = 300, band = false, width = 720, selectedStep = null, variant = 'auto', view = null, hidden = [] } = {}) {
  const normalized = normalizeSeries(series);
  const allSteps = [...new Set(normalized.flatMap(s => s.data.map(d => d.step)))].sort((a, b) => a - b);
  const w = Math.max(240, finite(width) ?? 720);
  const h = Math.max(220, finite(height) ?? 300);
  const low = finite(min) ?? 1, high = finite(max) ?? 5, range = high - low;

  const baseMin = Math.min(0, ...allSteps), baseMax = Math.max(1, ...allSteps);
  const requestedFrom = finite(view?.from), requestedTo = finite(view?.to);
  const clippedFrom = Math.max(baseMin, requestedFrom ?? baseMin), clippedTo = Math.min(baseMax, requestedTo ?? baseMax);
  const zoomed = requestedFrom !== null && requestedTo !== null && clippedTo > clippedFrom;
  const xMin = zoomed ? clippedFrom : baseMin, xMax = zoomed ? clippedTo : baseMax;
  const xs = allSteps.filter(s => s >= xMin && s <= xMax);

  const hiddenSet = new Set((Array.isArray(hidden) ? hidden : []).filter(i => Number.isInteger(i) && i >= 0 && i < normalized.length));
  const visible = normalized.map((s, i) => ({ ...s, index: i })).filter(s => !hiddenSet.has(s.index));
  /* 图例与绘图区保持一致：全部隐藏时显示筛选空态。 */
  const drawn = visible;

  const kind = variant === 'auto' ? (normalized.length > 1 ? 'comparison' : band ? 'aggregate' : low === 0 ? 'activity' : 'individual') : variant;
  const endLane = w >= 480 ? 64 : 18;
  const p = { l: 14, r: endLane, t: 18, b: 30 };
  const x = v => p.l + (v - xMin) / (xMax - xMin) * (w - p.l - p.r);
  const y = v => range === 0 ? (p.t + h - p.b) / 2 : h - p.b - (v - low) / range * (h - p.t - p.b);
  const id = 'qjrd-' + (++chartCounter);

  const target = finite(selectedStep);
  const pool = xs;
  const active = pool.length ? pool.reduce((a, b) => target === null ? b : Math.abs(b - target) < Math.abs(a - target) ? b : a) : null;

  const yTicks = range === 0 ? [low] : Array.from({ length: 5 }, (_, i) => low + range * i / 4);
  const tickCount = w < 480 ? 4 : 7;
  const tickIndices = new Set(Array.from({ length: Math.min(tickCount, xs.length) }, (_, i) => Math.round(i * (xs.length - 1) / Math.max(1, Math.min(tickCount, xs.length) - 1))));

  const spec = { series: normalized, options: { label, min: low, max: high, height: h, band, width: w, selectedStep: active, variant: kind, view: zoomed ? {from: xMin, to: xMax} : null, hidden: [...hiddenSet] } };
  const geometry = { left: p.l, right: w - p.r, top: p.t, bottom: h - p.b, xMin, xMax, min: low, max: high };

  /* ---------- 头部：标题 + 当前时间步 + 缩放复位 + 图例筛选 chips ---------- */
  let out = `<div class="qj-chart-rd qj-chart-rd--${e(kind)}" data-chart-spec="${e(JSON.stringify(spec))}">`;
  out += `<div class="qj-rd-head"><div class="qj-rd-heading"><span class="qj-rd-label">${e(label)}</span><span class="qj-rd-step" data-rd-step>${active === null ? '暂无时间记录' : `时间步 t${active}`}</span><button type="button" class="qj-rd-reset" data-rd-reset ${zoomed ? '' : 'hidden'}>${zoomed ? `重置缩放 · t${Number(xMin.toFixed(2))}—t${Number(xMax.toFixed(2))}` : '重置缩放'}</button></div>`;
  out += `<div class="qj-rd-legend" role="group" aria-label="序列显隐筛选：单击切换显示，双击只看该序列">`;
  normalized.forEach((s, i) => {
    const d = s.data.find(pt => pt.step === active);
    const available = d?.value !== null && d?.value !== undefined;
    const off = hiddenSet.has(i);
    out += `<button type="button" class="qj-rd-chip${off ? ' is-off' : ''}" data-rd-series="${i}" aria-pressed="${!off}" title="单击显隐该序列，双击只看该序列"><i class="qj-rd-key${s.dash ? ' is-dash' : ''}" style="--c:${e(s.color)}"></i><span class="qj-rd-name">${e(s.name)}</span><b data-rd-value="${i}">${available ? fmt(d.value, 2) : '—'}</b></button>`;
  });
  out += `</div></div>`;

  /* ---------- 绘图区 ---------- */
  out += `<div class="qj-rd-plot"><svg class="qj-rd-svg" viewBox="0 0 ${w} ${h}" data-chart-geometry="${e(JSON.stringify(geometry))}" tabindex="0" role="group" aria-labelledby="${id}" aria-describedby="${id}-status">`;
  out += `<title id="${id}">${e(label)}。纵轴 ${low} 至 ${high}；横轴为模拟步。</title><desc>各序列按时间步展示${band ? '，阴影范围为均值加减一个标准差' : ''}。缺失数值保留断点。支持拖拽框选缩放、双击或 Esc 复位。</desc>`;
  out += `<defs><clipPath id="${id}-plot"><rect x="${p.l - 6}" y="${p.t - 6}" width="${w - p.l - p.r + 12}" height="${Math.max(1, h - p.b - p.t + 12)}"/></clipPath>`;
  for (const s of drawn) out += `<linearGradient id="${id}-fade-${s.index}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${e(s.color)}" stop-opacity=".14"/><stop offset="1" stop-color="${e(s.color)}" stop-opacity="0"/></linearGradient>`;
  out += `</defs>`;

  /* 横向网格 + 内嵌 Y 轴标签（标签置于网格线之上，释放左侧空间） */
  out += '<g class="qj-rd-grid">' + yTicks.map(t =>
    `<line class="qj-rd-gridline" x1="${p.l}" y1="${y(t)}" x2="${w - p.r}" y2="${y(t)}"/><text class="qj-rd-axis-y" x="${p.l + 5}" y="${y(t) - 5}">${fmt(t, Number.isInteger(t) ? 0 : 1)}</text>`
  ).join('') + '</g>';
  out += xs.filter((_, i) => tickIndices.has(i)).map(t =>
    `<text class="qj-rd-axis-x" x="${x(t)}" y="${h - 7}" text-anchor="middle">t${t}</text>`
  ).join('');

  out += `<g clip-path="url(#${id}-plot)">`;
  for (const s of drawn) {
    if (band) for (const seg of segment(s.data, d => d.value !== null && d.std !== null && d.std >= 0)) {
      if (seg.length < 2) continue;
      const upper = seg.map(d => `${x(d.step)},${y(Math.min(high, d.value + d.std))}`);
      const lower = [...seg].reverse().map(d => `${x(d.step)},${y(Math.max(low, d.value - d.std))}`);
      out += `<polygon class="qj-rd-sd-band" points="${upper.concat(lower).join(' ')}" fill="${e(s.color)}"><title>${e(s.name)} · 标准差范围</title></polygon>`;
    }
    for (const seg of segment(s.data, d => d.value !== null)) {
      if (seg.length > 1 && (drawn.length === 1 || (kind === 'activity' && low === 0))) {
        out += `<polygon class="qj-rd-area" points="${x(seg[0].step)},${y(low)} ${seg.map(d => `${x(d.step)},${y(d.value)}`).join(' ')} ${x(seg.at(-1).step)},${y(low)}" fill="url(#${id}-fade-${s.index})"/>`;
      }
      out += `<polyline class="qj-rd-line" points="${seg.map(d => `${x(d.step)},${y(d.value)}`).join(' ')}" fill="none" stroke="${e(s.color)}" stroke-width="${drawn.length > 1 ? 2.4 : 2.8}" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="${s.dash}" vector-effect="non-scaling-stroke"/>`;
    }
    out += s.data.filter(d => d.value !== null && d.step >= xMin && d.step <= xMax).map(d =>
      `<circle class="qj-rd-point" data-series="${s.index}" data-step="${d.step}" cx="${x(d.step)}" cy="${y(d.value)}" r="3" fill="#ffffff" stroke="${e(s.color)}" stroke-width="1.75" vector-effect="non-scaling-stroke"><title>${e(s.name)} · t${d.step} · ${fmt(d.value, 2)}${band && d.std !== null && d.std >= 0 ? ` · 标准差 ${fmt(d.std, 2)}` : ''}</title></circle>`
    ).join('');
  }

  /* 单序列 t0 基线：虚线 + 直接标注，替代原来的隐性虚线 */
  const baseline = normalized.length === 1 ? normalized[0].data.find(d => d.step === 0 && d.value !== null) : null;
  if (drawn.length && baseline && baseline.value >= low && baseline.value <= high) {
    out += `<line class="qj-rd-baseline" x1="${p.l}" x2="${w - p.r}" y1="${y(baseline.value)}" y2="${y(baseline.value)}"/><text class="qj-rd-baseline-label" x="${w - p.r - 2}" y="${y(baseline.value) - 6}" text-anchor="end">t0 基线 ${fmt(baseline.value, 2)}</text>`;
  }
  out += '</g>';

  /* 末端数值直标（保留原碰撞避让算法，仅作用于可见序列与当前窗口） */
  if (w >= 480) {
    const ends = drawn.map(s => {
      const last = s.data.filter(d => d.step >= xMin && d.step <= xMax).at(-1);
      return last?.value !== null && last?.value !== undefined ? { s, d: last, actual: y(last.value), labelY: y(last.value) } : null;
    }).filter(Boolean).sort((a, b) => a.actual - b.actual);
    ends.forEach((v, i) => { v.labelY = Math.max(p.t + 8, v.actual, i ? ends[i - 1].labelY + 20 : -Infinity); });
    for (let i = ends.length - 1; i >= 0; i--) ends[i].labelY = Math.min(h - p.b - 4, ends[i].labelY, i < ends.length - 1 ? ends[i + 1].labelY - 20 : Infinity);
    for (const v of ends) {
      out += `<g class="qj-rd-end"><path d="M${x(v.d.step) + 5},${v.actual} L${w - p.r + 7},${v.actual} L${w - p.r + 12},${v.labelY}" fill="none" stroke="${e(v.s.color)}" stroke-width=".8" opacity=".5"/><text x="${w - p.r + 16}" y="${v.labelY + 4}" font-size="12" font-weight="600" fill="${e(v.s.color)}" font-variant-numeric="tabular-nums">${fmt(v.d.value, 2)}</text></g>`;
    }
  }

  /* 焦点游标：列底色 + 虚线规则线 + 各序列焦点光晕与点 */
  if (active !== null && drawn.length) {
    out += `<rect class="qj-rd-focus-column" x="${x(active) - 7}" y="${p.t}" width="14" height="${Math.max(1, h - p.b - p.t)}"/>`;
    out += `<line class="qj-rd-focus-rule" x1="${x(active)}" x2="${x(active)}" y1="${p.t}" y2="${h - p.b}"/>`;
    for (const s of drawn) {
      const d = s.data.find(pt => pt.step === active), present = d?.value !== null && d?.value !== undefined;
      out += `<circle class="qj-rd-focus-halo" data-halo-series="${s.index}" cx="${x(active)}" cy="${present ? y(d.value) : p.t}" r="11" fill="${e(s.color)}" opacity="${present ? .14 : 0}"/>`;
      out += `<circle class="qj-rd-focus-dot" data-focus-series="${s.index}" cx="${x(active)}" cy="${present ? y(d.value) : p.t}" r="5" fill="${e(s.color)}" stroke="#ffffff" stroke-width="2.5" opacity="${present ? 1 : 0}" vector-effect="non-scaling-stroke"/>`;
    }
  }

  /* 刷选缩放的选区矩形（由交互层驱动） */
  out += `<rect class="qj-rd-brush" data-rd-brush hidden/>`;
  if (!allSteps.length || !xs.length || !drawn.length) out += `<text x="${(p.l + w - p.r) / 2}" y="${(p.t + h - p.b) / 2}" text-anchor="middle" class="qj-rd-empty">${!allSteps.length ? '暂无时间记录' : !xs.length ? '当前范围暂无测评' : '请选择要显示的序列'}</text>`;
  out += `</svg><div class="qj-rd-tooltip" data-rd-tooltip hidden></div></div>`;

  const status = `${label}，${active === null ? '暂无时间记录' : `时间步 ${active}`}；${drawn.map(s => { const d = s.data.find(pt => pt.step === active); return `${s.name} ${fmt(d?.value, 2)}`; }).join('；')}`;
  return out + `<span class="qj-chart-status" id="${id}-status" aria-live="polite" aria-atomic="true">${e(status)}</span></div>`;
}

/**
 * 重设计五级评分构成环形图。
 * 数据逻辑与 scoreDistribution 一致：share 使用给定分母，不做子集重归一化。
 * 视觉调整：扇区间隙、中心联动读数、列表行内占比条。
 */
export function scoreDistributionRedesigned(row = {}, item = {}) {
  const palette = ['#d5e5da', '#acc9b7', '#78a793', '#497d6c', '#234e3a'];
  const levels = [1, 2, 3, 4, 5].map((score, i) => ({
    score, color: palette[i],
    share: finite(row[`proportion_${score}`]),
    count: finite(row[`count_${score}`]),
    anchor: item.score?.[score] ?? ''
  }));
  const total = levels.reduce((n, d) => n + (d.share ?? 0), 0);
  const valid = levels.every(d => d.share === null || (d.share >= 0 && d.share <= 1)) && total <= 1.001;
  const selected = levels.reduce((a, b) => (b.share ?? -1) > (a.share ?? -1) ? b : a, levels[0]);

  const r = 84, circumference = 2 * Math.PI * r, gap = 2.5;
  let offset = 0;
  const arcs = levels.map(d => {
    const length = valid && d.share !== null ? d.share * circumference : 0;
    const segmentGap = Math.min(gap, length / 2), draw = Math.max(0, length - segmentGap);
    const arc = draw > 0
      ? `<circle class="qj-dist-rd-segment${d.score === selected.score ? ' is-active' : ''}" data-score="${d.score}" cx="120" cy="120" r="${r}" fill="none" stroke="${d.color}" stroke-width="26" stroke-dasharray="${draw} ${circumference - draw}" stroke-dashoffset="${-(offset + segmentGap / 2)}" transform="rotate(-90 120 120)"><title>${d.score} 分 · ${pct(d.share)} · ${d.count === null ? '人数未提供' : fmt(d.count, 0) + ' 人'} · ${e(d.anchor)}</title></circle>`
      : '';
    offset += length;
    return arc;
  }).join('');

  const centerValue = d => d.share === null ? '—' : pct(d.share);
  const centerLabel = d => `${d.score} 分`;
  const centerSub = d => d.count === null ? '人数未提供' : `${fmt(d.count, 0)} 人`;

  return `<div class="qj-dist-rd" data-active-score="${selected.score}">
  <div class="qj-dist-rd-ring"><svg viewBox="0 0 240 240" role="img" aria-label="五级评分构成，有效评分 ${fmt(row.valid_count, 0)} 人"><circle cx="120" cy="120" r="${r}" fill="none" stroke="#eef3ec" stroke-width="26"/>${arcs}
    <text class="qj-dist-rd-center-value" data-rd-center-value x="120" y="112" text-anchor="middle">${centerValue(selected)}</text>
    <text class="qj-dist-rd-center-label" data-rd-center-label x="120" y="136" text-anchor="middle">${centerLabel(selected)} · ${centerSub(selected)}</text>
    <text class="qj-dist-rd-center-total" x="120" y="156" text-anchor="middle">有效评分 ${fmt(row.valid_count, 0)} 人</text>
  </svg></div>
  <div class="qj-dist-rd-list" role="group" aria-label="评分构成明细">${levels.map(d =>
    `<button type="button" class="qj-dist-rd-row" data-score="${d.score}" data-share="${e(d.share === null ? '' : String(d.share))}" data-count="${e(d.count === null ? '' : String(d.count))}" data-anchor="${e(d.anchor)}" aria-pressed="${d.score === selected.score}" aria-label="${d.score} 分，${d.share === null ? '比例未提供' : pct(d.share)}，${d.count === null ? '人数未提供' : fmt(d.count, 0) + ' 人'}，${e(d.anchor)}">
      <i class="qj-dist-rd-dot" style="background:${d.color}"></i>
      <span class="qj-dist-rd-name"><b>${d.score} 分</b><small>${e(d.anchor) || '—'}</small></span>
      <span class="qj-dist-rd-track" aria-hidden="true"><i style="width:${d.share === null ? 0 : Math.max(0, Math.min(100, d.share * 100))}%;background:${d.color}"></i></span>
      <b class="qj-dist-rd-share">${d.share === null ? '—' : pct(d.share)}</b>
      <small class="qj-dist-rd-count">${d.count === null ? '—' : fmt(d.count, 0)} 人</small>
    </button>`).join('')}</div>
</div>`;
}
