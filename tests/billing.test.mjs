import test from 'node:test';
import assert from 'node:assert/strict';
import {totals, lineCents, toCents, fromCents, isOverdue, formatEUR, validMoney} from '../lib/billing.mjs';

test('money is exact in cents', () => {
  assert.equal(toCents('0.1') + toCents('0.2'), 30);
  assert.equal(fromCents(toCents('1234.5')), '1234.50');
  assert.equal(lineCents({quantity: '12.3', unit_price: '200.00'}), 246000);
  assert.equal(lineCents({quantity: '0.333', unit_price: '10.00'}), 333);
  assert.equal(validMoney('1.005'), false);
});
test('VAT modes', () => {
  const lines = [{quantity: '12.3', unit_price: '200'}, {quantity: '2', unit_price: '45.50'}];
  assert.deepEqual([totals(lines, 'rc13b').net, totals(lines, 'rc13b').vat, totals(lines, 'rc13b').gross], ['2551.00', '0.00', '2551.00']);
  const de = totals(lines, 'de19', toCents('1000'));
  assert.deepEqual([de.vat, de.gross, de.paid, de.open], ['484.69', '3035.69', '1000.00', '2035.69']);
});
test('overdue only for unpaid sent invoices past due', () => {
  assert.equal(isOverdue({kind: 'invoice', status: 'sent', due_date: '2026-12-01'}, '2026-12-05'), true);
  assert.equal(isOverdue({kind: 'invoice', status: 'paid', due_date: '2026-12-01'}, '2026-12-05'), false);
  assert.equal(isOverdue({kind: 'quote', status: 'sent', due_date: '2026-12-01'}, '2026-12-05'), false);
});
test('German money format', () => assert.equal(formatEUR('12345.60'), '12.345,60 €'));
