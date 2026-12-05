import test from 'node:test';
import assert from 'node:assert/strict';
import {breakEven, budgetMonth, cancelBy, convert, debtOrder, debtPayoff, reserveProgress, scenarios, validItem} from '../lib/finance.mjs';

const rates = {CZK: 25, USD: 1.25};
test('currency conversion through EUR', () => {
  assert.equal(convert(2500, 'CZK', 'EUR', rates), 100);
  assert.equal(convert(100, 'EUR', 'USD', rates), 125);
  assert.equal(convert(100, 'MKD', 'EUR', rates), null);
});

test('budgets: keywords, month, other currencies, the rest and unconverted', () => {
  const b = budgetMonth([{id: 'b1', title: 'Гориво', data: {limit: '300.00', keywords: ['aral', 'shell']}}, {id: 'b2', title: 'Алат', data: {limit: '100', keywords: ['hilti']}}], [
    {direction: 'expense', date: '2026-12-02', title: 'ARAL Leipzig', amount: '80.50', currency: 'EUR'},
    {direction: 'expense', date: '2026-12-03', title: 'Shell CZ', amount: '2500', currency: 'CZK'},
    {direction: 'expense', date: '2026-12-04', title: 'Hilti Bohrer', amount: '120', currency: 'EUR'},
    {direction: 'expense', date: '2026-12-04', title: 'Пица', amount: '12', currency: 'EUR'},
    {direction: 'expense', date: '2026-12-04', title: 'Aral MK', amount: '10', currency: 'MKD'},
    {direction: 'expense', date: '2026-11-30', title: 'Aral', amount: '999', currency: 'EUR'},
    {direction: 'income', date: '2026-12-04', title: 'Aral refund', amount: '5', currency: 'EUR'}
  ], '2026-12', rates);
  assert.deepEqual(b.budgets.map(x => [x.title, x.spentCents, x.percent, x.over]), [['Гориво', 18050, 60, false], ['Алат', 12000, 120, true]]);
  assert.deepEqual([b.other.spentCents, b.other.count, b.unconverted], [1200, 1, ['MKD']]);
});

test('debts: months and interest, never when the payment is too small, avalanche order', () => {
  assert.deepEqual(debtPayoff({balance: '1200', rate: 0, payment: '100'}), {months: 12, interestCents: 0, never: false});
  const d = debtPayoff({balance: '5000', rate: 12, payment: '200'});
  assert.equal(d.months, 29);
  assert.ok(d.interestCents > 70000 && d.interestCents < 80000);
  assert.equal(debtPayoff({balance: '10000', rate: 24, payment: '150'}).never, true);
  assert.deepEqual(debtOrder([{id: 'a', data: {rate: 5, balance: '100'}}, {id: 'b', data: {rate: 19, balance: '900'}}, {id: 'c', data: {rate: 5, balance: '50'}}]), ['b', 'c', 'a']);
});

test('reserves, contracts with notice and renewal, break-even, scenarios', () => {
  assert.deepEqual(reserveProgress({target: '3000', saved: '1200', monthly: '300'}), {percent: 40, leftCents: 180000, months: 6});
  assert.equal(reserveProgress({target: '3000', saved: '0', monthly: '0'}).months, null);
  assert.deepEqual(cancelBy({end: '2027-03-31', noticeDays: 30, renewMonths: 12}, '2026-12-05'), {end: '2027-03-31', cancelBy: '2027-03-01'});
  assert.deepEqual(cancelBy({end: '2026-12-31', noticeDays: 30, renewMonths: 12}, '2026-12-05'), {end: '2027-12-31', cancelBy: '2027-12-01'}, 'too late this term: next term');
  assert.deepEqual(cancelBy({end: '2026-12-31', noticeDays: 30, renewMonths: 0}, '2026-12-05'), {end: '2026-12-31', cancelBy: '2026-12-01'});
  assert.deepEqual(breakEven({fixed: '2400', price: '180', cost: '100'}), {kwp: 30, marginCents: 8000});
  assert.equal(breakEven({fixed: '1', price: '10', cost: '10'}).kwp, null);
  assert.deepEqual(scenarios({revenue: '10000', costs: '7000'}).map(s => [s.case, s.netCents]), [['pessimistic', 30000], ['base', 300000], ['optimistic', 450000]]);
  assert.ok(validItem('contract', {end: '2027-01-01', noticeDays: 30, renewMonths: 12, monthly: '19.99', note: ''}));
  assert.ok(!validItem('contract', {end: '2027-01-01', noticeDays: 30, renewMonths: 5}));
  assert.ok(!validItem('budget', {limit: '-1', keywords: ['a']}));
});
