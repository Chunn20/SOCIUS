/**
 * A deliberately small, inspectable model. Published observations initialize it;
 * every subsequent state is computed from explicit assumptions, never a finding.
 */
export const MODEL_VERSION = 'survey-support-assumptions-1.0.0';

function freeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

export const DEFAULT_PARAMS = freeze({
  steps: 24,
  seed: 20260908,
  pressureMultiplier: 1,
  supportMultiplier: 1,
  pressureStartStep: 4,
  supportStartStep: 8,
  memoryRetention: 0.8,
  immediateGain: 0.26,
  memoryGain: 0.25,
  peerGain: 0.05,
  recoveryGain: 0.06,
  exposureRelief: 0.5,
  directSupportRelief: 0.9,
  shockAmplitude: 0.07,
  divergenceThresholdPP: 0.5,
  robustnessRuns: 20,
  groupSensitivity: { low: 1.2, medium: 1, high: 0.85 },
  scenarioEfficacy: { baseline: 0, ai: 0.48, collab: 0.7 },
  supportReach: {
    baseline: { low: 0, medium: 0, high: 0 },
    ai: { low: 0.72, medium: 0.9, high: 1 },
    collab: { low: 1, medium: 1, high: 0.94 }
  }
});

const SCENARIOS = freeze([
  { id: 'baseline', name: '常规信息服务' },
  { id: 'ai', name: 'AI信息支持' },
  { id: 'collab', name: '人智协同支持' }
]);
const GROUPS = freeze([
  { id: 'low', name: '低线上社会资本' },
  { id: 'medium', name: '中线上社会资本' },
  { id: 'high', name: '高线上社会资本' }
]);
const PRESSURES = freeze([0.8, 1, 1.2]);
const SUPPORTS = freeze([0, 0.75, 1, 1.25]);
const VARIABLE_KEYS = new Set(['seed', 'pressureMultiplier', 'supportMultiplier']);
const round = value => Math.round((value + Number.EPSILON) * 1e6) / 1e6;
const clamp = (value, min = 0, max = 100) => Math.min(max, Math.max(min, value));
const finite = value => typeof value === 'number' && Number.isFinite(value);

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
}

function resolveParams(overrides = {}) {
  if (!overrides || Array.isArray(overrides) || typeof overrides !== 'object') throw new TypeError('模型参数必须为对象。');
  Object.keys(overrides).forEach(key => {
    if (!(key in DEFAULT_PARAMS)) throw new TypeError(`未识别的模型参数：${key}`);
    if (!VARIABLE_KEYS.has(key) && stableStringify(overrides[key]) !== stableStringify(DEFAULT_PARAMS[key])) throw new RangeError(`本模型版本固定参数：${key}`);
  });
  const params = JSON.parse(JSON.stringify({ ...DEFAULT_PARAMS, ...overrides }));
  if (!PRESSURES.includes(params.pressureMultiplier)) throw new RangeError('压力倍率须为 0.8、1 或 1.2。');
  if (!SUPPORTS.includes(params.supportMultiplier)) throw new RangeError('支持倍率须为 0、0.75、1 或 1.25。');
  if (!Number.isInteger(params.seed) || params.seed < 0 || params.seed > 0xffffffff - params.robustnessRuns + 1) throw new RangeError('种子须为可覆盖重复运行范围的非负32位整数。');
  return params;
}

function readBaseline(evidence) {
  if (!evidence || !Array.isArray(evidence.observations)) throw new TypeError('缺少公开观测数据。');
  const read = id => {
    const matches = evidence.observations.filter(item => item.id === id && item.year === 2025);
    if (matches.length !== 1) throw new TypeError(`需要且仅需要一条2025年观测：${id}`);
    const record = matches[0];
    if (!finite(record.value) || record.value < 0 || record.value > 100 || record.unit !== 'percent') throw new TypeError(`观测须为有效百分比：${id}`);
    return record;
  };
  const origin = record => ({ id: record.id, year: record.year, value: record.value, unit: record.unit, sourceId: record.source_id || null, sourceSection: record.source_section || null });
  const negative = read('life_control.negative');
  const groups = GROUPS.map(group => {
    const record = read(`online_capital.${group.id}`);
    return { ...group, weightPercent: record.value, initialNegativePercent: negative.value, fromEvidence: origin(record) };
  });
  if (Math.abs(groups.reduce((sum, group) => sum + group.weightPercent, 0) - 100) > 1e-6) throw new RangeError('线上社会资本三档权重合计必须为100%；本模型不自动改写观测。');
  return { year: negative.year, negativePercent: negative.value, fromEvidence: origin(negative), groupInitialization: '因未提供联合分布，三档共同从总体否定比例初始化；不是观测到的组内比例。', groups };
}

/** Stable cache fingerprint, not a cryptographic proof of authenticity. */
export function inputSignature(evidence, overrides = {}) {
  readBaseline(evidence);
  const payload = stableStringify({ modelVersion: MODEL_VERSION, evidence, params: resolveParams(overrides) });
  let hash = 0x811c9dc5;
  for (let index = 0; index < payload.length; index++) {
    hash ^= payload.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return `survey-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

function randomSource(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const weighted = (values, groups) => groups.reduce((sum, group, index) => sum + values[index] * group.weightPercent / 100, 0);

function runCore(baseline, params) {
  const random = randomSource(params.seed);
  // One environmental shock per step is shared by all scenarios and groups.
  const exposure = Array.from({ length: params.steps + 1 }, (_, step) => step < params.pressureStartStep ? 0 : params.pressureMultiplier * (1 + params.shockAmplitude * (2 * random() - 1)));
  const scenarios = SCENARIOS.map(scenario => {
    let states = baseline.groups.map(() => baseline.negativePercent);
    let memories = baseline.groups.map(() => 0);
    let aggregate = baseline.negativePercent;
    const series = [{ step: 0, negativePercent: baseline.negativePercent, groups: baseline.groups.map(group => ({ id: group.id, name: group.name, negativePercent: baseline.negativePercent })), exposure: 0, memory: 0, support: 0, peerFeedback: 0 }];
    for (let step = 1; step <= params.steps; step++) {
      const feedback = params.peerGain * (aggregate - baseline.negativePercent);
      const supports = baseline.groups.map(group => step < params.supportStartStep ? 0 : params.supportMultiplier * params.scenarioEfficacy[scenario.id] * params.supportReach[scenario.id][group.id]);
      const effectiveExposures = supports.map(support => Math.max(0, exposure[step] - params.exposureRelief * support));
      const nextMemories = memories.map((memory, index) => params.memoryRetention * memory + (1 - params.memoryRetention) * effectiveExposures[index]);
      // Outcome unit is percentage points. All coefficients below are assumptions.
      const nextStates = states.map((state, index) => {
        const group = baseline.groups[index];
        const pressureChange = params.groupSensitivity[group.id] * (params.immediateGain * effectiveExposures[index] + params.memoryGain * nextMemories[index]);
        const supportChange = params.directSupportRelief * supports[index];
        const recovery = params.recoveryGain * (state - baseline.negativePercent);
        return clamp(state + pressureChange + feedback - supportChange - recovery);
      });
      states = nextStates;
      memories = nextMemories;
      aggregate = weighted(states, baseline.groups);
      series.push({ step, negativePercent: round(aggregate), groups: baseline.groups.map((group, index) => ({ id: group.id, name: group.name, negativePercent: round(states[index]) })), exposure: round(weighted(effectiveExposures, baseline.groups)), memory: round(weighted(memories, baseline.groups)), support: round(weighted(supports, baseline.groups)), peerFeedback: round(feedback) });
    }
    const final = series.at(-1);
    return { ...scenario, series, final: { negativePercent: final.negativePercent, changeFromStartPP: round(final.negativePercent - baseline.negativePercent), reductionVsBaselinePP: 0 }, groups: final.groups.map(group => ({ ...group, changePP: round(group.negativePercent - baseline.negativePercent) })) };
  });
  const baselineFinal = scenarios.find(scenario => scenario.id === 'baseline').final.negativePercent;
  scenarios.forEach(scenario => { scenario.final.reductionVsBaselinePP = round(baselineFinal - scenario.final.negativePercent); });
  return scenarios;
}

function selectBest(scenarios) {
  const minimum = Math.min(...scenarios.map(scenario => scenario.final.negativePercent));
  const ties = scenarios.filter(scenario => Math.abs(scenario.final.negativePercent - minimum) < 1e-6).map(scenario => scenario.id);
  // A tie uses the first fixed scenario id for a stable UI; tie ids stay explicit.
  return { bestScenarioId: ties[0], tiedScenarioIds: ties };
}

function assumptions(params) {
  return [
    { name: '分档初始化', value: '三档共同采用总体生活掌控感否定比例', reason: '公开材料没有分档与掌控感的联合分布；组内初始比例属于建模约定。' },
    { name: '抽象时间步', value: params.steps, reason: '每步仅表示一次模型更新，不对应天、月或真实调查年份。' },
    { name: '压力敏感度（低／中／高）', value: `${params.groupSensitivity.low} / ${params.groupSensitivity.medium} / ${params.groupSensitivity.high}`, reason: '人为设定差异以演示异质性；原研究没有估计这组敏感度。' },
    { name: '支持强度（常规／AI／协同）', value: `${params.scenarioEfficacy.baseline} / ${params.scenarioEfficacy.ai} / ${params.scenarioEfficacy.collab}`, reason: '这是相对常规服务增加的支持系数，不是实测效应；更强系数会影响方案排名。' },
    { name: 'AI触达（低／中／高）', value: `${params.supportReach.ai.low} / ${params.supportReach.ai.medium} / ${params.supportReach.ai.high}`, reason: '人为假设数字资源差异影响AI信息支持的可及性。' },
    { name: '协同触达（低／中／高）', value: `${params.supportReach.collab.low} / ${params.supportReach.collab.medium} / ${params.supportReach.collab.high}`, reason: '人为假设人工服务补充低资本群体的触达；没有真实干预数据验证。' },
    { name: '记忆更新', value: `m(t) = ${params.memoryRetention} × m(t−1) + ${round(1 - params.memoryRetention)} × x(t)`, reason: '用累积状态表示重复接触；系数未由个体追踪数据估计。' },
    { name: '有效压力', value: `x(t) = max(0, 外部压力 − ${params.exposureRelief} × 支持强度)`, reason: '支持同时影响接触环节和状态更新，两个作用均为可检查假设。' },
    { name: '同伴反馈', value: `f(t) = ${params.peerGain} × [上一时步总体否定比例 − 初始比例]`, reason: '采用总体状态近似群体反馈；没有生成或伪称真实社会关系网络。' },
    { name: '结局更新（百分点）', value: `p(t) = clip[p(t−1) + 敏感度 × (${params.immediateGain} × x(t) + ${params.memoryGain} × m(t)) + f(t) − ${params.directSupportRelief} × 支持强度 − ${params.recoveryGain} × (p(t−1) − 初始比例), 0, 100]`, reason: '唯一结局是生活掌控感否定比例的模型值；不能解释为高风险率。' },
    { name: '共同压力扰动', value: `压力倍率 × [1 + ${params.shockAmplitude} × (2u − 1)]，u为固定种子生成值`, reason: '同一步所有方案共用外部扰动；固定输入可以复算。' }
  ];
}

export function simulate(evidence, overrides = {}) {
  const params = resolveParams(overrides);
  const baseline = readBaseline(evidence);
  const signature = inputSignature(evidence, params);
  const scenarios = runCore(baseline, params);
  const best = selectBest(scenarios);
  const baselineScenario = scenarios.find(scenario => scenario.id === 'baseline');
  const maxChangeGroup = [...baselineScenario.groups].sort((a, b) => Math.abs(b.changePP) - Math.abs(a.changePP))[0];
  const divergence = scenarios[0].series.find(row => Math.max(...scenarios.map(scenario => scenario.series[row.step].negativePercent)) - Math.min(...scenarios.map(scenario => scenario.series[row.step].negativePercent)) >= params.divergenceThresholdPP);
  const repeated = Array.from({ length: params.robustnessRuns }, (_, index) => runCore(baseline, { ...params, seed: params.seed + index }));
  const robustness = {
    runs: params.robustnessRuns,
    seedRange: [params.seed, params.seed + params.robustnessRuns - 1],
    scenarios: SCENARIOS.map(scenario => {
      const values = repeated.map(run => run.find(item => item.id === scenario.id).final.negativePercent);
      return { id: scenario.id, min: round(Math.min(...values)), max: round(Math.max(...values)), mean: round(values.reduce((sum, value) => sum + value, 0) / values.length) };
    }),
    notCI: true,
    note: '仅为固定假设下不同随机种子的模型波动范围，不是置信区间、预测区间或调查抽样误差；未覆盖参数误设和模型结构误差。'
  };
  const sensitivity = PRESSURES.flatMap(pressureMultiplier => SUPPORTS.map(supportMultiplier => {
    const run = runCore(baseline, { ...params, pressureMultiplier, supportMultiplier });
    return { pressureMultiplier, supportMultiplier, ...selectBest(run), finalByScenario: Object.fromEntries(run.map(scenario => [scenario.id, scenario.final.negativePercent])) };
  }));
  const winning = scenarios.find(scenario => scenario.id === best.bestScenarioId);
  return {
    schemaVersion: 1,
    modelVersion: MODEL_VERSION,
    runId: `RUN-${signature.slice('survey-'.length).toUpperCase()}`,
    inputSignature: signature,
    provenance: {
      kind: 'simulated',
      method: '大模型辅助建模 · 本地确定性计算',
      llmRole: '大模型辅助设计可检查的假设、公式和代码；结果由本地数值程序计算，大模型不直接填写结果。',
      runtimeLLM: false,
      limitations: [
        '真实调查只提供总体初始比例和线上社会资本分档权重；后续状态均为模拟。',
        '三档初始结局相同，分档敏感度和支持触达差异为人为假设，不来自真实联合分布。',
        '本模型没有真实个体轨迹、推荐日志、关系网络或AI与真人支持的对照实验。',
        '方案结果不能作为真实治理效果、研究验证或政策建议；最低结局只表示当前假设下的模型比较。',
        '协同方案被赋予较大的支持系数，排名受这一设定影响；支持倍率为零时三方案完全相同。',
        '时间步是抽象更新次数，不对应现实时间；多种子范围不是置信区间。'
      ]
    },
    params,
    baseline,
    assumptions: assumptions(params),
    events: [
      { step: 0, title: '公开比例初始化', description: `从${baseline.year}年总体生活掌控感否定比例${baseline.negativePercent}%出发；三档采用共同初值。` },
      { step: params.pressureStartStep, title: '压力情景启动', description: '人为设置持续外部压力及小幅共同扰动，非真实历史事件。' },
      { step: params.supportStartStep, title: '支持情景启动', description: '按假设系数加入AI信息支持或人智协同支持；常规服务保留参照路径。' }
    ],
    scenarios,
    comparison: { ...best, maxChangeGroupId: maxChangeGroup.id, maxChangeGroupBasis: '常规信息服务方案中，相对共同初值的绝对变化最大分档', divergenceStep: divergence?.step ?? null, divergenceThresholdPP: params.divergenceThresholdPP, finalSpreadPP: round(Math.max(...scenarios.map(scenario => scenario.final.negativePercent)) - Math.min(...scenarios.map(scenario => scenario.final.negativePercent))) },
    robustness,
    sensitivity,
    summary: {
      outcome: '生活掌控感否定比例（模型值）',
      baselineNegativePercent: baseline.negativePercent,
      finalStep: params.steps,
      lowestScenarioId: winning.id,
      lowestNegativePercent: winning.final.negativePercent,
      reductionVsBaselinePP: winning.final.reductionVsBaselinePP,
      allScenariosTied: best.tiedScenarioIds.length === SCENARIOS.length,
      rankingDependsOnAssumptions: true,
      sensitivityTieCells: sensitivity.filter(cell => cell.tiedScenarioIds.length > 1).length,
      interpretation: best.tiedScenarioIds.length > 1 ? '当前支持设定下出现并列；不能判定唯一最优方案。' : '该方案仅在当前预设支持强度与触达假设下结局最低；这不是实际治理效果。'
    }
  };
}

/** Recompute the compact model to reject mismatched or edited cached results. */
export function validateSimulation(snapshot, evidence) {
  const errors = [];
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return { valid: false, errors: ['模拟结果须为对象。'] };
  if (snapshot.schemaVersion !== 1) errors.push('结果结构版本不匹配。');
  if (snapshot.modelVersion !== MODEL_VERSION) errors.push('模型版本不匹配，须重新计算。');
  let expected;
  try {
    expected = simulate(evidence, snapshot.params);
    if (snapshot.inputSignature !== expected.inputSignature) errors.push('输入签名与当前证据或参数不匹配。');
  } catch (error) {
    errors.push(`无法校验模型输入：${error.message}`);
  }
  if (!Array.isArray(snapshot.scenarios) || snapshot.scenarios.length !== SCENARIOS.length) {
    errors.push('方案数量不匹配。');
  } else {
    SCENARIOS.forEach((scenario, index) => {
      const item = snapshot.scenarios[index];
      if (!item || item.id !== scenario.id) { errors.push('方案标识或顺序不匹配。'); return; }
      if (!Array.isArray(item.series) || item.series.length !== DEFAULT_PARAMS.steps + 1) { errors.push(`${scenario.name}时间步数量不匹配。`); return; }
      item.series.forEach((row, step) => {
        if (!row || row.step !== step || !finite(row.negativePercent) || row.negativePercent < 0 || row.negativePercent > 100) errors.push(`${scenario.name}在时间步${step}的结局无效。`);
        if (!row || !Array.isArray(row.groups) || row.groups.length !== GROUPS.length || row.groups.some((group, position) => !group || group.id !== GROUPS[position].id || !finite(group.negativePercent) || group.negativePercent < 0 || group.negativePercent > 100)) errors.push(`${scenario.name}在时间步${step}的分档数据无效。`);
        if (!row || ['exposure', 'memory', 'support', 'peerFeedback'].some(key => !finite(row[key]))) errors.push(`${scenario.name}在时间步${step}的机制字段无效。`);
      });
    });
  }
  if (expected && stableStringify(snapshot) !== stableStringify(expected)) errors.push('缓存内容与可复算结果不一致，须重新计算。');
  return { valid: errors.length === 0, errors: [...new Set(errors)] };
}
