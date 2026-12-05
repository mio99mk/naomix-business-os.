import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluate, requiredEvidence, score} from '../lib/partners.mjs';

const sk = {country: 'SK', languages: 'sk,de', status: 'active'};
const full = ['trade_license', 'liability_insurance', 'safety_training', 'a1', 'freistellung'].map(type => ({type, verified: true, valid_until: '2027-06-30'}));
const job = {country: 'DE', model: 'subcontract', start_date: '2026-12-08', end_date: '2026-12-09'};

test('requirements depend on job and partner', () => {
  assert.deepEqual(requiredEvidence(job, sk), ['trade_license', 'liability_insurance', 'safety_training', 'a1', 'freistellung']);
  assert.ok(!requiredEvidence({...job, model: 'brokerage'}, {country: 'DE'}).includes('a1'));
  assert.ok(requiredEvidence({...job, needs_ac: true}, sk).includes('electrician'));
});
test('unknown, unverified and expired evidence block', () => {
  assert.equal(evaluate(sk, full, job, '2026-12-05').eligible, true);
  assert.deepEqual(evaluate(sk, full.slice(1), job, '2026-12-05').missing, ['trade_license']);
  assert.deepEqual(evaluate(sk, full.map(e => e.type === 'a1' ? {...e, verified: false} : e), job, '2026-12-05').unverified, ['a1']);
  assert.deepEqual(evaluate(sk, full.map(e => e.type === 'a1' ? {...e, valid_until: '2026-12-08'} : e), job, '2026-12-05').expired, ['a1'], 'must be valid through the end date');
  assert.deepEqual(evaluate(sk, full.map(e => e.type === 'a1' ? {...e, valid_until: '2026-12-20'} : e), job, '2026-12-05').expiring, ['a1']);
  assert.equal(evaluate({...sk, languages: 'sk'}, full, {...job, needs_language: 'de'}, '2026-12-05').eligible, false);
  assert.equal(evaluate({...sk, status: 'inactive'}, full, job, '2026-12-05').eligible, false);
});
test('ranking prefers region, rating, margin and free capacity', () => {
  const p = {rating: 5, regions: 'Leipzig, Dresden', has_vehicle: 1, has_tools: 1, team_size: 3, kwp_rate: '150'};
  const j = {address: 'Hauptstr. 1, Leipzig', modules: 28, price_per_kwp: 200};
  assert.ok(score(p, j) > score({...p, regions: 'München'}, j));
  assert.ok(score(p, j) > score(p, j, true));
  assert.ok(score({...p, kwp_rate: '230'}, j) < score(p, j));
});
