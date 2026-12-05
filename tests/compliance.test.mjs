import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validStatus, reminder, itemState, summary, dueDates, siteCounter, wageOn} from '../lib/compliance.mjs';
const C = JSON.parse(readFileSync(new URL('../content/compliance.json', import.meta.url)));

test('catalogue is complete and sourced', () => {
  const ids = C.items.map(i => i.id);
  assert.equal(new Set(ids).size, ids.length, 'unique ids');
  assert.equal(ids.length, 26);
  for (const i of C.items) {
    assert.ok(C.areas[i.area], i.id + ' area');
    assert.ok(['certain', 'depends', 'adviser'].includes(i.certainty), i.id);
    assert.ok(i.applies.length && i.applies.every(a => ['sro', 'zivnost'].includes(a)), i.id);
    assert.ok(i.title && i.what && i.when && i.risk, i.id);
    assert.ok(i.sources.length && i.sources.every(s => /^https:\/\//.test(s.url) && s.title && s.date), i.id + ' sources');
  }
  assert.match(C.checked, /^\d{4}-\d{2}-\d{2}$/);
});

test('status validation', () => {
  assert.ok(validStatus({state: 'done', valid_until: '2029-01-31', note: 'ok'}));
  assert.ok(validStatus({state: 'na'}));
  assert.ok(!validStatus({state: 'maybe'}));
  assert.ok(!validStatus({state: 'done', valid_until: '2029-02-31x'}));
  assert.ok(!validStatus({state: 'done', note: 'x'.repeat(2001)}));
});

test('renewal reminders', () => {
  const fsb = C.items.find(i => i.id === 'DE-10');
  assert.deepEqual(reminder(fsb, {state: 'done', valid_until: '2029-06-30'}), {date: '2029-03-02', expires: '2029-06-30'});
  assert.equal(reminder(fsb, {state: 'na', valid_until: '2029-06-30'}), null);
  assert.equal(reminder(C.items.find(i => i.id === 'DE-07'), {state: 'done', valid_until: '2029-06-30'}), null, 'only renewable items');
  assert.deepEqual(itemState(fsb, {state: 'done', valid_until: '2029-06-30'}, '2027-01-01'), {state: 'done', reminder: {date: '2029-03-02', expires: '2029-06-30'}, expired: false, due: false, attention: false});
  assert.equal(itemState(fsb, {state: 'done', valid_until: '2029-06-30'}, '2029-04-01').attention, true, 'renewal due');
  assert.equal(itemState(fsb, {state: 'done', valid_until: '2029-06-30'}, '2029-07-01').expired, true);
  assert.equal(itemState(fsb, undefined, '2027-01-01').state, 'open');
});

test('summary and due dates', () => {
  const recs = [{item_id: 'DE-10', state: 'done', valid_until: '2027-02-01'}, {item_id: 'DE-09', state: 'na'}, {item_id: 'SK-01', state: 'progress'}];
  const s = summary(C.items, recs, '2026-12-05');
  assert.deepEqual([s.total, s.done, s.na, s.progress, s.open], [26, 1, 1, 1, 23]);
  assert.equal(s.percent, 4);
  assert.equal(s.attention, 25, 'all open/progress plus DE-10 renewal due (lead 120 days)');
  assert.deepEqual(dueDates(C.items, recs), [{date: '2026-10-04', expires: '2027-02-01', id: 'DE-10', title: 'Freistellungsbescheinigung (§48b EStG)'}]);
});

test('12-month site counter', () => {
  assert.equal(siteCounter({start_date: null}, '2026-12-05'), null);
  assert.equal(siteCounter({start_date: '2027-01-10', status: 'planned'}, '2026-12-05').upcoming, true);
  assert.equal(siteCounter({start_date: '2026-11-01', status: 'montage'}, '2026-12-05').level, 'ok');
  assert.equal(siteCounter({start_date: '2026-05-01', status: 'montage'}, '2026-12-05').level, 'watch');
  assert.equal(siteCounter({start_date: '2026-01-15', status: 'montage'}, '2026-12-05').level, 'high');
  const over = siteCounter({start_date: '2025-11-01', status: 'montage'}, '2026-12-05');
  assert.deepEqual([over.level, over.limit, over.open], ['over', '2026-11-01', true]);
  const done = siteCounter({start_date: '2026-01-01', end_date: '2026-03-01', status: 'accepted'}, '2026-12-05');
  assert.deepEqual([done.days, done.level, done.open], [60, 'ok', false]);
});

test('minimum wage by date', () => {
  assert.equal(wageOn(C.wages.elektro, '2026-12-05'), 14.93);
  assert.equal(wageOn(C.wages.elektro, '2027-01-01'), 15.49);
  assert.equal(wageOn(C.wages.elektro, '2028-06-01'), 16.10);
  assert.equal(wageOn(C.wages.statutory, '2027-03-01'), 14.60);
  assert.equal(wageOn(C.wages.statutory, '2025-06-01'), null);
});
