import test from 'node:test';
import assert from 'node:assert/strict';
import {gantt, isoWeek, mondayOf, orderDays, utilisation, weekDays} from '../lib/plan.mjs';
test('weeks, ISO week number, utilisation', () => {
  assert.equal(mondayOf('2026-12-06'), '2026-11-30');
  assert.equal(isoWeek('2026-12-05'), 49);
  assert.equal(isoWeek('2027-01-01'), 53);
  const days = weekDays('2026-11-30');
  assert.equal(days.length, 7);
  const u = utilisation([{id: 'a'}, {id: 'b'}], [{crew_id: 'a', date: '2026-11-30', order_id: 'o1'}, {crew_id: 'a', date: '2026-12-01', order_id: 'o1'}, {crew_id: 'a', date: '2026-12-02', order_id: null}], days);
  assert.deepEqual(u, [{crew: 'a', booked: 2, workdays: 5}, {crew: 'b', booked: 0, workdays: 5}]);
  assert.deepEqual(orderDays([{order_id: 'o1', date: '2026-12-02'}, {order_id: 'o1', date: '2026-12-01'}, {order_id: 'o1', date: '2026-12-01'}]), {o1: ['2026-12-01', '2026-12-02']});
});
test('gantt bars are clipped to the window and sorted', () => {
  const g = gantt([
    {id: '1', number: 'PV-2', title: 'B', status: 'planned', start_date: '2026-12-02', end_date: '2026-12-04'},
    {id: '2', number: 'PV-1', title: 'A', status: 'montage', start_date: '2026-11-20', end_date: '2026-12-01'},
    {id: '3', number: 'PV-3', title: 'C', status: 'planned', start_date: '2027-03-01', end_date: null},
    {id: '4', number: 'PV-4', title: 'D', status: 'planned', start_date: null},
    {id: '5', number: 'PV-5', title: 'E', status: 'planned', start_date: '2026-12-10', end_date: null}
  ], '2026-11-30', 2);
  assert.deepEqual(g.map(b => [b.number, b.offset, b.length, b.clippedStart]), [['PV-1', 0, 2, true], ['PV-2', 2, 3, false], ['PV-5', 10, 1, false]]);
  assert.equal(Math.round(g[1].left * 10) / 10, Math.round(2 / 14 * 1000) / 10);
});
