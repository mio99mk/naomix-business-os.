import test from 'node:test';
import assert from 'node:assert/strict';
import {canMove, missingFor, timeTotals, checklist} from '../lib/pv.mjs';

const all = Object.fromEntries(checklist.map(c => [c.step, 1]));
test('status moves one step forward only, with photo evidence', () => {
  assert.deepEqual(canMove('planned', 'montage', {}).missing, ['roof_before']);
  assert.equal(canMove('planned', 'montage', {roof_before: 1}).ok, true);
  assert.equal(canMove('planned', 'dc_done', all).reason, 'skip');
  assert.deepEqual(missingFor('dc_done', {roof_before: 1, hooks: 2}), ['rails', 'cable_route', 'equipotential', 'roof_after']);
  assert.equal(canMove('dc_done', 'planned', {}).ok, true, 'moving back is allowed');
  assert.equal(canMove('montage', 'cancelled', {}).ok, true);
});
test('Abnahme needs every photo and a signature', () => {
  assert.equal(canMove('ac_done', 'accepted', all, false).reason, 'signature');
  assert.equal(canMove('ac_done', 'accepted', all, true).ok, true);
  assert.equal(canMove('ac_done', 'accepted', {...all, meter: 0}, true).reason, 'photos');
});
test('time totals count people and exclude breaks from person-hours', () => {
  const t = timeTotals([{kind: 'work', minutes: 480, people: 3}, {kind: 'travel', minutes: 60, people: 3}, {kind: 'break', minutes: 30, people: 3}]);
  assert.equal(t.work, 1440); assert.equal(t.travel, 180); assert.equal(t.break, 90); assert.equal(t.personHours, 27);
});
