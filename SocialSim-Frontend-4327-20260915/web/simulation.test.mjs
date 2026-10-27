import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { simulate, validateSimulation, inputSignature, MODEL_VERSION, DEFAULT_PARAMS } from './simulation.js';

const evidence = JSON.parse(await readFile(new URL('./data/evidence.json', import.meta.url), 'utf8'));
const original = JSON.stringify(evidence);
const snapshot = simulate(evidence);
const clone = value => JSON.parse(JSON.stringify(value));
const near = (a, b, tolerance = 0.000002) => assert.ok(Math.abs(a - b) <= tolerance, `${a} differs from ${b}`);

test('identical inputs are deterministic, serializable, and leave evidence untouched', () => {
  assert.deepEqual(simulate(evidence), snapshot);
  assert.deepEqual(JSON.parse(JSON.stringify(snapshot)), snapshot);
  assert.equal(JSON.stringify(evidence), original);
  assert.equal(snapshot.modelVersion, MODEL_VERSION);
  assert.equal(snapshot.inputSignature, inputSignature(evidence));
  assert.deepEqual(validateSimulation(snapshot, evidence), { valid: true, errors: [] });
  assert.notEqual(inputSignature(evidence, { seed: DEFAULT_PARAMS.seed + 1 }), snapshot.inputSignature);
  assert.notEqual(inputSignature(evidence, { supportMultiplier: 0.75 }), snapshot.inputSignature);
});

test('baseline values and weights are taken from the published observations', () => {
  const negative = evidence.observations.find(row => row.id === 'life_control.negative' && row.year === 2025);
  assert.equal(snapshot.baseline.negativePercent, negative.value);
  assert.equal(snapshot.baseline.fromEvidence.value, negative.value);
  assert.equal(snapshot.baseline.groups.reduce((sum, group) => sum + group.weightPercent, 0), 100);
  for (const group of snapshot.baseline.groups) {
    const observation = evidence.observations.find(row => row.id === `online_capital.${group.id}` && row.year === 2025);
    assert.equal(group.weightPercent, observation.value);
    assert.equal(group.initialNegativePercent, negative.value);
  }
  for (const scenario of snapshot.scenarios) {
    assert.equal(scenario.series.length, DEFAULT_PARAMS.steps + 1);
    for (const row of scenario.series) {
      near(row.negativePercent, row.groups.reduce((sum, group, index) => sum + group.negativePercent * snapshot.baseline.groups[index].weightPercent / 100, 0));
    }
    const final = scenario.series.at(-1);
    assert.equal(scenario.final.negativePercent, final.negativePercent);
    near(scenario.final.changeFromStartPP, final.negativePercent - negative.value);
    near(scenario.final.reductionVsBaselinePP, snapshot.scenarios[0].final.negativePercent - final.negativePercent);
  }
});

test('t0 and pre-event steps retain the common baseline; intervention starts only at its event', () => {
  for (const scenario of snapshot.scenarios) {
    for (const row of scenario.series.slice(0, DEFAULT_PARAMS.pressureStartStep)) {
      assert.equal(row.negativePercent, snapshot.baseline.negativePercent);
      assert.ok(row.groups.every(group => group.negativePercent === snapshot.baseline.negativePercent));
      for (const key of ['exposure', 'memory', 'support', 'peerFeedback']) assert.equal(row[key], 0);
    }
    for (const row of scenario.series.slice(0, DEFAULT_PARAMS.supportStartStep)) {
      assert.deepEqual(row, snapshot.scenarios[0].series[row.step]);
      assert.equal(row.support, 0);
    }
  }
  assert.ok(snapshot.scenarios[0].series[DEFAULT_PARAMS.pressureStartStep].negativePercent > snapshot.baseline.negativePercent);
  assert.ok(snapshot.scenarios[1].series[DEFAULT_PARAMS.supportStartStep].support > 0);
});

test('zero added support makes all three numeric paths exactly equal', () => {
  for (const pressureMultiplier of [0.8, 1, 1.2]) {
    const run = simulate(evidence, { supportMultiplier: 0, pressureMultiplier });
    for (const scenario of run.scenarios) {
      assert.deepEqual(scenario.series, run.scenarios[0].series);
      assert.deepEqual(scenario.final, run.scenarios[0].final);
      assert.deepEqual(scenario.groups, run.scenarios[0].groups);
    }
    assert.equal(run.comparison.divergenceStep, null);
    assert.equal(run.comparison.finalSpreadPP, 0);
    assert.equal(run.comparison.tiedScenarioIds.length, 3);
    assert.equal(run.summary.allScenariosTied, true);
  }
});

test('simulation ranges, seed ensemble, and parameter grid are computed and bounded', () => {
  assert.equal(snapshot.robustness.runs, DEFAULT_PARAMS.robustnessRuns);
  assert.deepEqual(snapshot.robustness.seedRange, [DEFAULT_PARAMS.seed, DEFAULT_PARAMS.seed + DEFAULT_PARAMS.robustnessRuns - 1]);
  assert.equal(snapshot.robustness.notCI, true);
  assert.equal(snapshot.sensitivity.length, 12);
  for (const row of snapshot.robustness.scenarios) {
    assert.ok(row.min >= 0 && row.max <= 100 && row.min <= row.mean && row.mean <= row.max);
    const main = snapshot.scenarios.find(scenario => scenario.id === row.id).final.negativePercent;
    assert.ok(main >= row.min && main <= row.max);
  }
  for (const cell of snapshot.sensitivity) {
    const run = simulate(evidence, { pressureMultiplier: cell.pressureMultiplier, supportMultiplier: cell.supportMultiplier });
    for (const scenario of run.scenarios) {
      assert.equal(cell.finalByScenario[scenario.id], scenario.final.negativePercent);
      for (const row of scenario.series) {
        assert.ok(row.negativePercent >= 0 && row.negativePercent <= 100);
        assert.ok(row.groups.every(group => group.negativePercent >= 0 && group.negativePercent <= 100));
        assert.ok(['exposure', 'memory', 'support', 'peerFeedback'].every(key => Number.isFinite(row[key])));
      }
    }
    if (cell.supportMultiplier === 0) assert.equal(new Set(Object.values(cell.finalByScenario)).size, 1);
  }
});

test('null or invalid evidence and unsupported parameters are rejected', () => {
  for (const value of [null, NaN, -1, 101, '18.7']) {
    const invalid = clone(evidence);
    invalid.observations.find(row => row.id === 'life_control.negative' && row.year === 2025).value = value;
    assert.throws(() => simulate(invalid), /有效百分比/);
  }
  const invalidWeights = clone(evidence);
  invalidWeights.observations.find(row => row.id === 'online_capital.low' && row.year === 2025).value = 10;
  assert.throws(() => simulate(invalidWeights), /权重/);
  assert.throws(() => simulate(evidence, { supportMultiplier: 5 }), /支持倍率/);
  assert.throws(() => simulate(evidence, { pressureMultiplier: 0 }), /压力倍率/);
  assert.throws(() => simulate(evidence, { steps: 12 }), /固定参数/);
});

test('old, mismatched, truncated, or edited cached snapshots fail validation', () => {
  const old = clone(snapshot);
  old.modelVersion = 'old-model';
  assert.equal(validateSimulation(old, evidence).valid, false);
  const changedEvidence = clone(evidence);
  changedEvidence.observations.find(row => row.id === 'life_control.negative' && row.year === 2025).value = 20;
  assert.equal(validateSimulation(snapshot, changedEvidence).valid, false);
  for (const mutate of [
    run => { run.inputSignature = 'stale'; },
    run => { run.scenarios[0].series.pop(); },
    run => { run.scenarios[0].series[4].negativePercent = 101; },
    run => { run.scenarios[0].series[4].groups[0].negativePercent = null; },
    run => { run.scenarios[1].final.reductionVsBaselinePP += 1; },
    run => { run.robustness.scenarios[0].mean += 1; },
    run => { run.params.supportMultiplier = 0; }
  ]) {
    const modified = clone(snapshot);
    mutate(modified);
    assert.equal(validateSimulation(modified, evidence).valid, false);
  }
});
