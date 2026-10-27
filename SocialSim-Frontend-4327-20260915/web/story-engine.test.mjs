import test from 'node:test';
import assert from 'node:assert/strict';
import { runStory, validateStory, STORY_DEFAULTS, STORY_VERSION } from './story-engine.js';

const story = runStory();
const clone = value => JSON.parse(JSON.stringify(value));
const near = (a, b, tolerance = 0.000002) => assert.ok(Math.abs(a - b) <= tolerance, `${a} differs from ${b}`);

test('same indexed seed deterministically reproduces a JSON snapshot under 2 MB', () => {
  assert.deepEqual(runStory(), story);
  assert.deepEqual(clone(story), story);
  assert.equal(story.version, STORY_VERSION);
  assert.ok(Buffer.byteLength(JSON.stringify(story)) < 2000000);
  assert.deepEqual(validateStory(story), { valid: true, errors: [] });
  assert.notDeepEqual(runStory({ seed: STORY_DEFAULTS.seed + 1 }).scenarios[0].frames, story.scenarios[0].frames);
});

test('runs, scenarios, frames, and defaults do not contaminate each other', () => {
  const first = runStory();
  first.scenarios[0].frames[0].agents[0].support.text = 'edited';
  first.population[0].resources.digitalAccess = 0;
  first.params.humanSlots = 0;
  assert.notEqual(first.scenarios[1].frames[0].agents[0].support.text, 'edited');
  assert.deepEqual(runStory(), story);
  assert.equal(STORY_DEFAULTS.humanSlots, 3);
});

test('sixty fictional people and all scenarios share initial states and pre-intervention paths', () => {
  assert.equal(story.population.length, 60);
  assert.deepEqual(['low', 'medium', 'high'].map(group => story.population.filter(person => person.group === group).length), [5, 32, 23]);
  assert.deepEqual(story.representativeIds.map(id => story.population.find(person => person.id === id).name), ['A', 'B', 'C']);
  assert.ok(story.population.every(person => person.initial.control > 50 && person.initial.control < 70 && person.initial.memory === 0));
  for (const scenario of story.scenarios) {
    assert.equal(scenario.frames.length, 15);
    for (let day = 0; day < story.params.interventionDay; day++) assert.deepEqual(scenario.frames[day], story.scenarios[0].frames[day]);
    for (const person of story.population) assert.equal(scenario.frames[0].agents.find(agent => agent.id === person.id).control, person.initial.control);
  }
});

test('anonymous letter labels are unique, trace through all peer names, and preserve numerical outcomes', () => {
  const labels = story.population.map(person => person.name);
  assert.equal(new Set(labels).size, 60);
  assert.ok(labels.every(label => /^[A-Z]+$/.test(label)));
  assert.equal(story.population.at(-1).name, 'BH');
  assert.equal(story.population[1].name, 'D');
  const people = Object.fromEntries(story.population.map(person => [person.id, person]));
  for (const scenario of story.scenarios) {
    for (const frame of scenario.frames) {
      for (const agent of frame.agents) assert.equal(agent.peer.name, people[agent.peer.id].name);
    }
  }
  assert.deepEqual(story.scenarios.map(scenario => scenario.summary.meanControl), [53.6376, 55.176933, 53.939]);
  assert.deepEqual(runStory({ seed: STORY_DEFAULTS.seed + 1 }).population.map(person => person.name), labels);
});

test('every group mean, threshold count, service count, and summary recomputes from agent logs', () => {
  for (const scenario of story.scenarios) {
    const served = new Set();
    let total = 0;
    for (const frame of scenario.frames) {
      assert.equal(frame.agents.length, 60);
      near(frame.meanControl, frame.agents.reduce((sum, agent) => sum + agent.control, 0) / 60);
      near(frame.meanEmotion, frame.agents.reduce((sum, agent) => sum + agent.emotion, 0) / 60);
      assert.equal(frame.lowControlCount, frame.agents.filter(agent => agent.control < 40).length);
      const responses = frame.agents.filter(agent => ['human', 'ai', 'ai-misleading'].includes(agent.support.kind));
      assert.equal(frame.servedCount, responses.length);
      assert.equal(frame.humanServedCount, responses.filter(agent => agent.support.kind === 'human').length);
      assert.equal(frame.aiServedCount, responses.filter(agent => agent.support.kind !== 'human').length);
      assert.equal(frame.waitingCount, frame.agents.filter(agent => agent.support.kind === 'waiting').length);
      responses.forEach(agent => served.add(agent.id));
      total += responses.length;
      assert.ok(frame.agents.every(agent => ['control', 'emotion', 'memory'].every(key => Number.isFinite(agent[key]) && agent[key] >= 0 && agent[key] <= 100)));
      for (const agent of frame.agents) {
        near(Object.values(agent.numericFactors.control).reduce((sum, value) => sum + value, 0), agent.delta.control);
        if (frame.day > 0) near(agent.delta.emotion, agent.emotion - scenario.frames[frame.day - 1].agents.find(item => item.id === agent.id).emotion);
      }
    }
    assert.equal(scenario.summary.totalServed, total);
    assert.equal(scenario.summary.uniqueServed, served.size);
    assert.equal(scenario.summary.meanControl, scenario.frames.at(-1).meanControl);
  }
});

test('human responses obey the daily resource cap; zero slots creates waiting with no human response', () => {
  for (const humanSlots of [0, 3, 8]) {
    const run = runStory({ humanSlots });
    for (const scenario of run.scenarios) {
      for (const frame of scenario.frames) {
        assert.ok(frame.humanServedCount <= humanSlots);
        if (scenario.id !== 'collab') assert.equal(frame.humanServedCount, 0);
      }
    }
    if (humanSlots === 0) {
      assert.equal(run.scenarios[2].summary.totalHumanServed, 0);
      assert.ok(run.scenarios[2].frames.some(frame => frame.waitingCount > 0));
    }
  }
});

test('setback day changes state, while support cannot act before the selected start day', () => {
  const frames = story.scenarios[0].frames;
  assert.ok(frames[2].meanEmotion > frames[1].meanEmotion);
  assert.ok(frames[2].agents.every(agent => agent.memory > 0));
  for (const interventionDay of [4, 6, 9]) {
    const run = runStory({ interventionDay });
    assert.ok(run.events.some(event => event.kind === 'intervention' && event.day === interventionDay));
    for (let day = 0; day < interventionDay; day++) {
      for (const scenario of run.scenarios) {
        assert.equal(scenario.frames[day].servedCount, 0);
        assert.equal(scenario.frames[day].helpCount, 0);
        assert.deepEqual(scenario.frames[day], run.scenarios[0].frames[day]);
      }
    }
    assert.ok(run.scenarios[1].frames[interventionDay].servedCount > 0);
  }
});

test('recommendation, capacity and intervention timing change outcomes, not only labels', () => {
  assert.notEqual(runStory({ recommendation: 0.6 }).scenarios[0].summary.meanControl, runStory({ recommendation: 1.4 }).scenarios[0].summary.meanControl);
  assert.notEqual(runStory({ humanSlots: 0 }).scenarios[2].summary.meanControl, runStory({ humanSlots: 8 }).scenarios[2].summary.meanControl);
  assert.notEqual(runStory({ interventionDay: 4 }).scenarios[1].summary.meanControl, runStory({ interventionDay: 9 }).scenarios[1].summary.meanControl);
  // With no staff, the queue can make collaboration worse than a direct AI route.
  const noStaff = runStory({ humanSlots: 0 });
  assert.ok(noStaff.scenarios[2].summary.meanControl < noStaff.scenarios[1].summary.meanControl);
});

test('reported divergence is the first day scenario means differ by at least one point', () => {
  for (const run of [story, runStory({ humanSlots: 8 }), runStory({ interventionDay: 9 })]) {
    const first = run.scenarios[0].frames.find(frame => {
      const values = run.scenarios.map(scenario => scenario.frames[frame.day].meanControl);
      return Math.max(...values) - Math.min(...values) >= 1;
    });
    assert.equal(run.findings.divergenceThreshold, 1);
    assert.equal(run.findings.firstDivergenceDay, first?.day ?? null);
  }
});

test('peer feedback uses a real fixed neighbor and only the previous-day state', () => {
  for (const scenario of story.scenarios) {
    for (const frame of scenario.frames.slice(1)) {
      const before = scenario.frames[frame.day - 1];
      for (const agent of frame.agents) {
        const person = story.population.find(person => person.id === agent.id);
        assert.ok(person.peers.includes(agent.peer.id));
        assert.equal(agent.peer.sourceDay, frame.day - 1);
        const peer = before.agents.find(item => item.id === agent.peer.id);
        const self = before.agents.find(item => item.id === agent.id);
        const impact = Math.max(-2.5, Math.min(2.5, (peer.emotion - self.emotion) * 0.075));
        near(agent.peer.impact, impact, 0.000501);
      }
    }
  }
});

test('validation rejects altered characters, results, labels, parameters, and old versions', () => {
  for (const alter of [
    value => { value.version = 'old'; },
    value => { value.scenarios[0].frames[3].agents[0].control += 1; },
    value => { value.scenarios[1].summary.meanControl = 99; },
    value => { value.findings.bestScenarioId = 'unknown'; },
    value => { value.params.humanSlots = 8; },
    value => { value.population[0].name = 'changed'; }
  ]) {
    const changed = clone(story);
    alter(changed);
    assert.equal(validateStory(changed).valid, false);
  }
  assert.equal(validateStory(null).valid, false);
  assert.throws(() => runStory({ recommendation: 3 }), /推荐倍率/);
  assert.throws(() => runStory({ humanSlots: -1 }), /人工名额/);
});
