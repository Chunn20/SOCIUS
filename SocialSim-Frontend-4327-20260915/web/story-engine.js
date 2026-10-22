/** Fictional job-search story: every character state and service action is computed. */
export const STORY_VERSION = 'job-support-story-1.1.2';
export const STORY_DEFAULTS = Object.freeze({ seed: 20260908, recommendation: 1, humanSlots: 3, interventionDay: 6, days: 14, populationSize: 60, lowControlThreshold: 40 });
const SCENARIOS = Object.freeze([{ id: 'baseline', name: '常规服务' }, { id: 'ai', name: 'AI信息支持' }, { id: 'collab', name: '人智协同' }]);
const REPRESENTATIVES = ['p01', 'p06', 'p38'];
const finite = value => typeof value === 'number' && Number.isFinite(value);
const clamp = (value, min = 0, max = 100) => Math.max(min, Math.min(max, value));
const round = (value, digits = 3) => Math.round((value + Number.EPSILON) * 10 ** digits) / 10 ** digits || 0;
const mean = values => round(values.reduce((sum, value) => sum + value, 0) / values.length, 6);
const idFor = index => `p${String(index + 1).padStart(2, '0')}`;
function letterCode(index) {
  let value = index + 1;
  let label = '';
  while (value > 0) {
    value--;
    label = String.fromCharCode(65 + value % 26) + label;
    value = Math.floor(value / 26);
  }
  return label;
}

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
}
function hash(text) {
  let result = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) { result ^= text.charCodeAt(index); result = Math.imul(result, 0x01000193); }
  result ^= result >>> 16;
  result = Math.imul(result, 0x7feb352d);
  result ^= result >>> 15;
  result = Math.imul(result, 0x846ca68b);
  return (result ^ (result >>> 16)) >>> 0;
}
// Indexed randomness prevents one scenario's branches from shifting another's draws.
const random = (seed, personId, day, kind) => hash(`${seed}|${personId}|${day}|${kind}`) / 4294967296;

function parameters(overrides) {
  if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) throw new TypeError('故事参数须为对象。');
  for (const key of Object.keys(overrides)) {
    if (!Object.hasOwn(STORY_DEFAULTS, key)) throw new TypeError(`未识别参数：${key}`);
    if (['days', 'populationSize', 'lowControlThreshold'].includes(key) && overrides[key] !== STORY_DEFAULTS[key]) throw new RangeError(`当前故事固定参数：${key}`);
  }
  const params = { ...STORY_DEFAULTS, ...overrides };
  if (!Number.isInteger(params.seed) || params.seed < 0 || params.seed > 0xffffffff) throw new RangeError('种子须为非负32位整数。');
  if (![0.6, 1, 1.4].includes(params.recommendation)) throw new RangeError('推荐倍率须为0.6、1或1.4。');
  if (![0, 3, 8].includes(params.humanSlots)) throw new RangeError('人工名额须为0、3或8。');
  if (![4, 6, 9].includes(params.interventionDay)) throw new RangeError('支持开始日须为4、6或9。');
  return params;
}

function createPopulation(params) {
  return Array.from({ length: params.populationSize }, (_, index) => {
    const id = idFor(index);
    const group = index < 5 ? 'low' : index < 37 ? 'medium' : 'high';
    const groupLabel = { low: '低线上社会资本', medium: '中线上社会资本', high: '高线上社会资本' }[group];
    const rand = kind => random(params.seed, id, 0, kind);
    const base = { low: 0.24, medium: 0.48, high: 0.68 }[group];
    const resources = {
      digitalAccess: round(clamp(base + rand('access') * 0.2, 0, 1)),
      verification: round(clamp(base + rand('verify') * 0.24, 0, 1)),
      financialBuffer: round(clamp(0.18 + rand('buffer') * 0.65, 0, 1)),
      socialSupport: round(clamp(base + rand('social') * 0.2, 0, 1)),
      helpSeeking: round(clamp(0.25 + rand('seeking') * 0.6, 0, 1))
    };
    const representativeLabels = { p01: 'A', p06: 'B', p38: 'C' };
    const ordinaryIndex = index - 1 - (index >= 5 ? 1 : 0) - (index >= 37 ? 1 : 0) + 3;
    const roles = { p01: '异地求职毕业生', p06: '应届求职学生', p38: '转岗求职青年' };
    const peerIndices = [...new Set([(index + 1) % 60, (index + 9) % 60, (index + 23) % 60])];
    return { id, name: representativeLabels[id] || letterCode(ordinaryIndex), group, groupLabel, role: roles[id] || ['应届求职学生', '实习转正青年', '毕业求职青年'][index % 3], resources, peers: peerIndices.map(idFor), initial: { control: round(57 + rand('control') * 8), emotion: round(69 + rand('emotion') * 7), memory: 0 } };
  });
}

function storyEvents(params) {
  return [
    { day: 0, title: '带着期待开始求职', content: '合成青年整理简历，初始状态为虚构设定。', channel: '人物档案', kind: 'initial' },
    { day: 2, title: '心仪岗位缩减招聘', content: '虚构招聘通知与拒信进入信息流，求职压力开始上升。', channel: '招聘平台', kind: 'setback' },
    { day: 4, title: '失利故事反复出现', content: '高热度失利帖增加接触频率，已有记忆影响人物理解。', channel: '推荐信息流', kind: 'repeated_exposure' },
    { day: params.interventionDay, title: '三种支持路径开启', content: '按人物需求触达自助、AI或人工服务，人工回应受每日名额限制。', channel: '求职支持入口', kind: 'intervention' },
    { day: 9, title: '新的岗位机会出现', content: '人物根据资源、既有建议和状态，决定核实、投递或暂缓。', channel: '校友岗位群', kind: 'opportunity' },
    { day: 12, title: '支持进入后续行动', content: '投递反馈、等待与同伴交流继续影响情绪和慢变量。', channel: '交流与回访', kind: 'follow_up' }
  ].sort((a, b) => a.day - b.day);
}

function chooseExposure(person, day, params) {
  if (day === 0) return { title: '整理求职材料', channel: '个人计划', valence: 0 };
  if (day === 1) return { title: '毕业季岗位更新', channel: '招聘平台', valence: 0.15 };
  if (day === 2) return { title: '心仪岗位缩招通知', channel: '招聘平台', valence: -1 };
  const feed = random(params.seed, person.id, day, 'feed');
  const negativeProbability = clamp((day <= 8 ? 0.63 : 0.32) * params.recommendation, 0, 0.95);
  if ([4, 5, 7, 8, 11].includes(day) && feed < negativeProbability) return { title: day === 4 ? '求职失败的高赞讨论' : '投递失利故事再次推送', channel: '推荐信息流', valence: day === 4 ? -0.95 : -0.7 };
  if (day === 3) return { title: '简历进度暂未更新', channel: '投递记录', valence: -0.55 };
  if (day === 9) return feed < 0.48 + person.resources.digitalAccess * 0.4 ? { title: '校友分享新岗位机会', channel: '校友岗位群', valence: 0.7 } : { title: '尚未接触到新岗位', channel: '个人信息流', valence: -0.15 };
  if (day === 12) return { title: '同伴交流投递经验', channel: '求职交流群', valence: 0.45 };
  if (day >= 10) return { title: '岗位材料与面试清单', channel: '公共信息页', valence: 0.25 };
  return { title: '岗位要求与准备建议', channel: '公共信息页', valence: 0.1 };
}

function noSupport() { return { kind: 'none', text: '尚无新增回应', effect: 0, emotionEffect: 0, memoryRelief: 0, planDays: 0 }; }
function automaticSupport(person, day, params) {
  if (random(params.seed, person.id, day, 'service-access') > 0.55 + person.resources.digitalAccess * 0.43) return { ...noSupport(), text: '本次未连接到咨询' };
  const errorProbability = 0.31 - person.resources.verification * 0.2;
  const misleading = random(params.seed, person.id, day, 'ai-accuracy') < errorProbability;
  return misleading
    ? { kind: 'ai-misleading', text: '收到未核实的乐观建议', effect: -0.35, emotionEffect: 3, memoryRelief: 0, planDays: 0 }
    : { kind: 'ai', text: '收到可核对的准备清单', effect: 0.5, emotionEffect: 3.5, memoryRelief: 2.5, planDays: 2 };
}

function initialAgent(person) {
  return { id: person.id, ...person.initial, action: '整理求职材料', appraisal: '对求职有期待', exposure: { title: '带着期待开始求职', channel: '个人计划', valence: 0 }, peer: { id: person.peers[0], name: '', text: '尚未互动', impact: 0, sourceDay: 0 }, support: { kind: 'none', text: '尚无新增回应', effect: 0 }, delta: { control: 0, emotion: 0 }, numericFactors: { exposureEmotion: 0, memoryDrag: 0, supportEmotion: 0, control: { pressure: 0, memory: 0, support: 0, action: 0, feedback: 0, boundary: 0, rounding: 0 } }, applications: 0, waitingDays: 0 };
}

function makeFrame(day, agents, counts, params) {
  return { day, meanControl: mean(agents.map(agent => agent.control)), meanEmotion: mean(agents.map(agent => agent.emotion)), lowControlCount: agents.filter(agent => agent.control < params.lowControlThreshold).length, helpCount: counts.helpCount || 0, servedCount: counts.servedCount || 0, humanServedCount: counts.humanServedCount || 0, aiServedCount: counts.aiServedCount || 0, waitingCount: counts.waitingCount || 0, agents };
}

function runScenario(scenario, population, params) {
  const personById = Object.fromEntries(population.map(person => [person.id, person]));
  const initialAgents = population.map(person => ({ ...initialAgent(person), peer: { ...initialAgent(person).peer, name: personById[person.peers[0]].name } }));
  const frames = [makeFrame(0, initialAgents, {}, params)];
  let hidden = Object.fromEntries(population.map(person => [person.id, { planUntil: 0, cooldownUntil: 0, pending: [], applications: 0 }]));
  let queue = [];
  const servedIds = new Set();
  let totalServed = 0;
  let totalHumanServed = 0;
  let totalAIResponses = 0;
  let totalMisleadingResponses = 0;
  let totalHelp = 0;
  for (let day = 1; day <= params.days; day++) {
    const prior = Object.fromEntries(frames.at(-1).agents.map(agent => [agent.id, agent]));
    const exposures = Object.fromEntries(population.map(person => [person.id, chooseExposure(person, day, params)]));
    const supports = Object.fromEntries(population.map(person => [person.id, noSupport()]));
    let helpCount = 0;
    if (day >= params.interventionDay) {
      for (const person of population) {
        const before = prior[person.id];
        if (queue.some(entry => entry.id === person.id) || hidden[person.id].cooldownUntil >= day) continue;
        const need = Math.max(0, (58 - before.control) / 25) + before.memory / 90 + Math.max(0, -exposures[person.id].valence) * 0.5;
        const seekProbability = clamp(0.08 + 0.25 * need + 0.35 * person.resources.helpSeeking, 0.05, 0.92);
        if (random(params.seed, person.id, day, 'seek-help') >= seekProbability) continue;
        helpCount++;
        hidden[person.id].cooldownUntil = day + 1;
        if (scenario.id === 'baseline') {
          supports[person.id] = { kind: 'self', text: '自行查阅公共岗位指引', effect: 0.15, emotionEffect: 0.7, memoryRelief: 0.5, planDays: 1 };
        } else if (scenario.id === 'ai') {
          supports[person.id] = automaticSupport(person, day, params);
        } else {
          const needsHuman = before.control < 53 || before.memory > 25 || person.resources.digitalAccess < 0.45;
          if (needsHuman) queue.push({ id: person.id, joinedDay: day });
          else supports[person.id] = automaticSupport(person, day, params);
        }
      }
    }
    // Staff respond to the oldest requests; previous-day control breaks ties.
    queue.sort((a, b) => a.joinedDay - b.joinedDay || prior[a.id].control - prior[b.id].control || a.id.localeCompare(b.id));
    const servedToday = scenario.id === 'collab' ? queue.splice(0, params.humanSlots) : [];
    for (const entry of servedToday) {
      supports[entry.id] = { kind: 'human', text: '收到人工回应与行动计划', effect: 1.3, emotionEffect: 6, memoryRelief: 4.5, planDays: 3 };
      hidden[entry.id].cooldownUntil = day + 3;
    }
    for (const entry of queue) {
      const daysWaiting = day - entry.joinedDay + 1;
      supports[entry.id] = { kind: 'waiting', text: `等待人工回应，第${daysWaiting}天`, effect: daysWaiting > 2 ? -0.15 : 0, emotionEffect: daysWaiting > 2 ? -1.3 : -0.5, memoryRelief: 0, planDays: 0 };
    }
    const counts = { helpCount, servedCount: 0, humanServedCount: 0, aiServedCount: 0, waitingCount: queue.length };
    const agents = population.map(person => {
      const before = prior[person.id];
      const state = hidden[person.id];
      const exposure = exposures[person.id];
      const support = supports[person.id];
      if (['human', 'ai', 'ai-misleading'].includes(support.kind)) {
        counts.servedCount++;
        servedIds.add(person.id);
        if (support.kind === 'human') counts.humanServedCount++;
        else counts.aiServedCount++;
        if (support.kind === 'ai-misleading') totalMisleadingResponses++;
      }
      if (support.planDays) state.planUntil = Math.max(state.planUntil, day + support.planDays);
      const planActive = state.planUntil >= day;
      const peerId = person.peers[Math.floor(random(params.seed, person.id, day, 'peer-choice') * person.peers.length)];
      const peerBefore = prior[peerId];
      const peerImpact = round(clamp((peerBefore.emotion - before.emotion) * 0.075, -2.5, 2.5));
      const peerText = peerBefore.delta.emotion > 0 ? '昨日心情略有缓和' : peerBefore.delta.emotion < 0 ? '昨日仍有些求职焦虑' : '昨日状态暂时平稳';
      const due = state.pending.filter(entry => entry.day === day);
      state.pending = state.pending.filter(entry => entry.day > day);
      const successes = due.filter(entry => entry.success).length;
      const failures = due.length - successes;
      const responseControl = successes * 1.8 - failures * 0.45;
      const responseEmotion = successes * 4 - failures * 1.8;
      const vulnerability = 1.16 - person.resources.financialBuffer * 0.25;
      const exposureEmotion = exposure.valence * 13 * (exposure.valence < 0 ? vulnerability : 1);
      const memory = round(clamp(0.84 * before.memory + 13 * Math.max(0, -exposure.valence) * vulnerability - 7 * Math.max(0, exposure.valence) - support.memoryRelief + failures * 1.5 - successes));
      const memoryDrag = memory * 0.085;
      const jitter = (random(params.seed, person.id, day, 'emotion-jitter') - 0.5) * 1.2;
      const emotion = round(clamp(0.62 * before.emotion + 0.38 * person.initial.emotion + exposureEmotion - memoryDrag + peerImpact + support.emotionEffect + responseEmotion + jitter));
      const applyProbability = clamp(0.26 + 0.003 * (before.control - 50) + (planActive ? 0.19 : 0) + person.resources.digitalAccess * 0.1 + (day === 9 && exposure.valence > 0 ? 0.2 : 0), 0.05, 0.9);
      let action;
      let actionControl = 0;
      if (support.kind === 'ai-misleading') {
        action = '追逐尚未核实的机会';
        state.applications++;
        state.pending.push({ day: day + 2, success: random(params.seed, person.id, day, 'misleading-response') < 0.06 });
        actionControl = -0.1;
      } else if (random(params.seed, person.id, day, 'apply') < applyProbability) {
        action = planActive ? '按计划核对并投递' : '继续尝试投递岗位';
        state.applications++;
        state.pending.push({ day: day + 2, success: random(params.seed, person.id, day, 'application-response') < 0.18 + person.resources.verification * 0.25 + (planActive ? 0.2 : 0) });
        actionControl = 0.3;
      } else if (emotion < 53) {
        action = person.resources.socialSupport > 0.55 ? '向熟悉的同伴倾诉' : '反复浏览求职消息';
        actionControl = person.resources.socialSupport > 0.55 ? 0.1 : -0.12;
      } else {
        action = '核对要求并调整材料';
        actionControl = 0.12;
      }
      if (successes > 0) action = '收到面试邀约，继续准备';
      else if (failures > 0) action = `${action.replace('岗位', '')}，等待反馈`;
      const unboundedControl = before.control + 0.08 * (emotion - person.initial.emotion) - 0.024 * memory + support.effect + actionControl + responseControl;
      const control = round(clamp(unboundedControl));
      const controlFactors = { pressure: round(0.08 * (emotion - person.initial.emotion)), memory: round(-0.024 * memory), support: support.effect, action: actionControl, feedback: round(responseControl), boundary: round(clamp(unboundedControl) - unboundedControl) };
      controlFactors.rounding = round(control - before.control - Object.values(controlFactors).reduce((sum, value) => sum + value, 0));
      let appraisal = exposure.valence < 0 ? (memory > 30 ? '担心努力难以换来机会' : '认为求职竞争暂时加剧') : '新线索值得核实尝试';
      if (support.kind === 'human') appraisal = '把困难拆成可执行步骤';
      if (support.kind === 'ai') appraisal = '借清单明确下一步行动';
      if (support.kind === 'ai-misleading') appraisal = '把乐观建议当成新机会';
      if (support.kind === 'waiting') appraisal = '已求助，仍在等待回应';
      const queueEntry = queue.find(entry => entry.id === person.id);
      return { id: person.id, control, emotion, memory, action, appraisal, exposure: { ...exposure }, peer: { id: peerId, name: personById[peerId].name, text: peerText, impact: peerImpact, sourceDay: day - 1 }, support: { kind: support.kind, text: support.text, effect: support.effect }, delta: { control: round(control - before.control), emotion: round(emotion - before.emotion) }, numericFactors: { exposureEmotion: round(exposureEmotion), memoryDrag: round(memoryDrag), supportEmotion: support.emotionEffect, control: controlFactors }, applications: state.applications, waitingDays: queueEntry ? day - queueEntry.joinedDay + 1 : 0 };
    });
    frames.push(makeFrame(day, agents, counts, params));
    totalServed += counts.servedCount;
    totalHumanServed += counts.humanServedCount;
    totalAIResponses += counts.aiServedCount;
    totalHelp += helpCount;
  }
  const last = frames.at(-1);
  return { ...scenario, frames, summary: { meanControl: last.meanControl, meanEmotion: last.meanEmotion, lowControlCount: last.lowControlCount, totalServed, uniqueServed: servedIds.size, totalHumanServed, totalAIResponses, totalMisleadingResponses, totalHelp, finalWaitingCount: last.waitingCount, changeControl: round(last.meanControl - frames[0].meanControl, 6), totalApplications: last.agents.reduce((sum, person) => sum + person.applications, 0) } };
}

export function runStory(overrides = {}) {
  const params = parameters(overrides);
  const population = createPopulation(params);
  const scenarios = SCENARIOS.map(scenario => runScenario(scenario, population, params));
  // The internal recurrence uses comfort; the public contract uses pressure.
  // Transform every related field together so charts, deltas, and peer logs agree.
  population.forEach(person => { person.initial.emotion = round(100 - person.initial.emotion); });
  scenarios.forEach(scenario => {
    scenario.frames.forEach(frame => {
      frame.agents.forEach(agent => {
        agent.emotion = round(100 - agent.emotion);
        agent.delta.emotion = round(-agent.delta.emotion);
        agent.peer.impact = round(-agent.peer.impact);
        agent.numericFactors.exposureEmotion = round(-agent.numericFactors.exposureEmotion);
        agent.numericFactors.supportEmotion = round(-agent.numericFactors.supportEmotion);
      });
      frame.meanEmotion = mean(frame.agents.map(agent => agent.emotion));
    });
    scenario.summary.meanEmotion = scenario.frames.at(-1).meanEmotion;
  });
  const rankings = [...scenarios].sort((a, b) => b.summary.meanControl - a.summary.meanControl).map(scenario => ({ id: scenario.id, name: scenario.name, meanControl: scenario.summary.meanControl, lowControlCount: scenario.summary.lowControlCount, totalHumanServed: scenario.summary.totalHumanServed, finalWaitingCount: scenario.summary.finalWaitingCount }));
  const baseline = scenarios[0];
  const tiedScenarioIds = rankings.filter(row => Math.abs(row.meanControl - rankings[0].meanControl) < 1e-6).map(row => row.id);
  const firstDivergence = baseline.frames.find(frame => Math.max(...scenarios.map(scenario => scenario.frames[frame.day].meanControl)) - Math.min(...scenarios.map(scenario => scenario.frames[frame.day].meanControl)) >= 1);
  const mostChanged = [...baseline.frames.at(-1).agents].sort((a, b) => {
    const aStart = population.find(person => person.id === a.id).initial.control;
    const bStart = population.find(person => person.id === b.id).initial.control;
    return Math.abs(b.control - bStart) - Math.abs(a.control - aStart);
  })[0];
  const inputSignature = hash(canonical({ version: STORY_VERSION, params })).toString(16).padStart(8, '0');
  return {
    version: STORY_VERSION,
    runId: `STORY-${inputSignature.toUpperCase()}`,
    params: { ...params },
    title: '求职受挫后的信息接触与社会支持',
    provenance: {
      kind: 'simulated',
      method: '大模型辅助设计故事与规则 · 本地确定性逐人运算',
      runtimeLLM: false,
      fictional: true,
      realDataUsage: '调查仅用于研究背景；三档人数大致参照公开分布。全部人物、资源、初值、关系和事件均为虚构，未将问卷比例换算为人物评分，也未进行实证校准。',
      scales: { control: '0—100虚构内部掌控感指标，越高表示模型内越有掌控感', emotion: '0—100虚构内部情绪压力指标，越高表示压力更大', memory: '0—100虚构压力记忆强度，越高表示累积负担更多', lowControl: 'control<40仅为演示阈值，不是临床或调查分类' },
      mechanics: [
        '随机数以种子、人物、日期和事件类型索引；三个方案使用同一外部环境，分支不会改变其他随机数。',
        '记忆 = 0.84×昨日记忆 + 13×负面接触×脆弱性 − 7×正面接触 − 支持缓解 + 未获积极反馈累积；限制在0—100。',
        '情绪压力 = 0.62×昨日压力 + 0.38×初始压力 + 接触压力冲击 + 0.085×记忆 + 昨日同伴影响 + 支持压力变化 + 投递压力反馈 + 小幅扰动。',
        '掌控感 = 昨日掌控感 − 0.08×压力相对初值变化 − 0.024×记忆 + 支持增量 + 当日行动 + 投递反馈；限制在0—100。',
        '日志numericFactors.control中的pressure、memory、support、action、feedback、boundary和rounding相加，等于该人物的delta.control；boundary为边界截断，rounding为显示精度余项。',
        'AI回复存在触达失败和未核实建议；协同将高需求者排入人工队列，按等待时长和前日状态分配名额。',
        '等待会占用获取直接建议的机会，并可能增加负担；方案没有预先指定赢家。'
      ],
      limitations: ['这是可复算的虚构情景，不是对现实人物的预测。', '名额、准确率、记忆系数和行动概率为模型假设；结论依赖这些设定。', '同伴文本由前日状态生成，不能当作真实聊天记录。', '服务回应人次包括错误AI回应，不等于成功帮助人数。']
    },
    population,
    representativeIds: [...REPRESENTATIVES],
    events: storyEvents(params),
    scenarios,
    findings: { bestScenarioId: rankings[0].id, tiedScenarioIds, rankings, rankingMetric: '第14日群体平均掌控感（虚构指标）', firstDivergenceDay: firstDivergence?.day ?? null, divergenceThreshold: 1, maxAbsoluteChangePersonId: mostChanged.id, changePersonBasis: '常规服务中相对本人初值的绝对变化最大者', representativeOutcomes: REPRESENTATIVES.map(id => ({ id, name: population.find(person => person.id === id).name, initialControl: population.find(person => person.id === id).initial.control, finalByScenario: Object.fromEntries(scenarios.map(scenario => [scenario.id, scenario.frames.at(-1).agents.find(agent => agent.id === id).control])) })), interpretation: '结论由已存逐人日志聚合得到，仅用于比较这组虚构事件、资源和服务规则。' }
  };
}

export function validateStory(snapshot) {
  const errors = [];
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return { valid: false, errors: ['故事结果须为对象。'] };
  if (snapshot.version !== STORY_VERSION) errors.push('故事模型版本不匹配。');
  try {
    const expected = runStory(snapshot.params);
    if (snapshot.runId !== expected.runId) errors.push('运行标识与输入参数不匹配。');
    if (canonical(snapshot) !== canonical(expected)) errors.push('故事内容与可复算日志不一致，须重新运行。');
  } catch (error) { errors.push(`故事输入无效：${error.message}`); }
  return { valid: errors.length === 0, errors };
}
