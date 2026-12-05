import test from 'node:test';
import assert from 'node:assert/strict';
import {alerts, mondayOf, monthlyInvoicing, weeklyHours} from '../lib/kpi.mjs';

test('weekly person-hours from Monday, breaks left out, outside weeks ignored', () => {
  assert.equal(mondayOf('2026-12-06'), '2026-11-30');
  const w = weeklyHours([
    {date: '2026-12-01', kind: 'work', minutes: 480, people: 3},
    {date: '2026-12-02', kind: 'travel', minutes: 60, people: 2},
    {date: '2026-12-02', kind: 'break', minutes: 30, people: 3},
    {date: '2026-11-24', kind: 'work', minutes: 90, people: 1},
    {date: '2026-01-01', kind: 'work', minutes: 600, people: 1}
  ], '2026-12-05', 4);
  assert.deepEqual(w.map(x => x.week), ['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30']);
  assert.deepEqual(w.map(x => x.hours), [0, 0, 1.5, 26]);
});

test('monthly invoicing counts issued invoices only', () => {
  const m = monthlyInvoicing([
    {kind: 'invoice', status: 'paid', issue_date: '2026-12-02', grossCents: 100000, paidCents: 100000},
    {kind: 'invoice', status: 'sent', issue_date: '2026-11-15', grossCents: 50000, paidCents: 10000},
    {kind: 'invoice', status: 'draft', issue_date: '2026-12-03', grossCents: 999, paidCents: 0},
    {kind: 'quote', status: 'sent', issue_date: '2026-12-03', grossCents: 777, paidCents: 0},
    {kind: 'invoice', status: 'sent', issue_date: '2026-01-10', grossCents: 5, paidCents: 0}
  ], '2026-12-05', 3);
  assert.deepEqual(m, [{month: '2026-10', invoicedCents: 0, paidCents: 0}, {month: '2026-11', invoicedCents: 50000, paidCents: 10000}, {month: '2026-12', invoicedCents: 100000, paidCents: 100000}]);
});

test('alerts: overdue first, soon within 3 days, nothing past the horizon, paid and done left out', () => {
  const a = alerts({today: '2026-12-05', horizon: 14,
    invoices: [{kind: 'invoice', status: 'sent', number: 'R-1', client: 'A', due_date: '2026-12-01', openCents: 500}, {kind: 'invoice', status: 'paid', number: 'R-2', client: 'B', due_date: '2026-12-02', openCents: 0}],
    orders: [{status: 'planned', number: 'PV-1', title: 'EFH', start_date: '2026-12-07', end_date: '2026-12-30'}, {status: 'accepted', number: 'PV-2', title: 'x', end_date: '2026-12-06'}],
    evidence: [{type: 'A1', partner: 'Team Novak', valid_until: '2026-12-15'}],
    records: [{title: 'УВ пријава', status: 'open', end_date: '2026-12-05'}, {title: 'стара', status: 'done', end_date: '2026-12-04'}],
    risks: [{title: 'Скеле', review: '2027-02-01'}]});
  assert.deepEqual(a.map(x => [x.kind, x.level, x.days]), [['invoice', 'overdue', -4], ['record', 'soon', 0], ['pv', 'soon', 2], ['partner', 'later', 10]]);
  assert.match(a[0].text, /R-1/);
});
