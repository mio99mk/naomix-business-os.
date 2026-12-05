import test from 'node:test';
import assert from 'node:assert/strict';
import {decisionMatrix, evaluate, opportunityScore, planProgress, riskScore, validItem} from '../lib/strategy.mjs';

test('risk levels by probability × impact', () => {
  assert.deepEqual(riskScore(1, 4), {score: 4, level: 'low'});
  assert.deepEqual(riskScore(1, 5), {score: 5, level: 'medium'});
  assert.deepEqual(riskScore(2, 5), {score: 10, level: 'high'});
  assert.deepEqual(riskScore(3, 5), {score: 15, level: 'critical'});
});

test('weighted decision matrix ranks options 0..100', () => {
  const crit = [{name: 'Маржа', weight: 5}, {name: 'Ризик', weight: 2}];
  const r = decisionMatrix(crit, [{name: 'A', scores: [5, 1]}, {name: 'B', scores: [3, 5]}, {name: 'C', scores: [5, 5]}]);
  assert.deepEqual(r, [{name: 'C', total: 100}, {name: 'B', total: 71}, {name: 'A', total: 77}].sort((a, b) => b.total - a.total));
});

test('opportunity score: effort and risk count against', () => {
  assert.deepEqual(opportunityScore({market: 5, margin: 5, fit: 5, effort: 1, risk: 1}), {score: 100, priority: 'A'});
  assert.deepEqual(opportunityScore({market: 1, margin: 1, fit: 1, effort: 5, risk: 5}), {score: 0, priority: 'C'});
  assert.equal(opportunityScore({market: 4, margin: 4, fit: 3, effort: 3, risk: 3}).priority, 'B');
});

test('plan progress per horizon and validation', () => {
  const p = planProgress([{horizon: 30, done: true}, {horizon: 30, done: false}, {horizon: 365, done: true}]);
  assert.deepEqual(p.map(x => [x.horizon, x.done, x.total, x.percent]), [[30, 1, 2, 50], [60, 0, 0, 0], [90, 0, 0, 0], [365, 1, 1, 100]]);
  assert.ok(validItem('risk', {probability: 3, impact: 4, owner: 'Mio', mitigation: 'Скеле', review: '2026-12-20'}));
  assert.ok(!validItem('risk', {probability: 6, impact: 4}));
  assert.ok(validItem('decision', {criteria: [{name: 'Цена', weight: 3}], options: [{name: 'A', scores: [2]}, {name: 'B', scores: [4]}]}));
  assert.ok(!validItem('decision', {criteria: [{name: 'Цена', weight: 3}], options: [{name: 'A', scores: [2, 3]}, {name: 'B', scores: [4]}]}));
  assert.ok(validItem('swot', {s: ['Искуство'], w: [], o: ['Ново градилиште'], t: []}));
  assert.ok(!validItem('plan', {horizon: 45}));
  assert.equal(evaluate('decision', {criteria: [{name: 'x', weight: 1}], options: [{name: 'A', scores: [1]}, {name: 'B', scores: [5]}]}).best, 'B');
});
