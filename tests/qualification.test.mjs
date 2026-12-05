import test from 'node:test';
import assert from 'node:assert/strict';
import { assessBid } from '../lib/qualification.mjs';

test('An unknown qualification blocks eligibility even on a profitable bid', () => {
  assert.deepEqual(assessBid(['verified', 'unknown'], 2000, 2, 8, 8000, 50000),
    {eligible: false, cost: 40000, profit: 10000, margin: 0.2});
});
test('Verified gates and a loss can coexist', () => {
  const bid = assessBid(['verified'], 6000, 1, 1, 0, 5000);
  assert.equal(bid.eligible, true);
  assert.equal(bid.profit, -1000);
});
test('Reject empty criteria, invalid states, overflow and zero quote', () => {
  for (const args of [[[],1,1,1,0,1],[['yes'],1,1,1,0,1],[['verified'],1e15,50,5,0,1],[['verified'],1,1,1,0,0]]) {
    assert.throws(() => assessBid(...args), RangeError);
  }
});
