import test from 'node:test';
import assert from 'node:assert/strict';
import {nextReminder, reminderLetter} from '../lib/dunning.mjs';
const doc = {kind: 'invoice', status: 'sent', number: 'R-2026-004', issue_date: '2026-11-01', due_date: '2026-11-15', openCents: 120000};
test('three levels, each only after the previous due date', () => {
  assert.match(nextReminder(doc, [], '2026-11-15').error, /уште не поминал/);
  const r1 = nextReminder(doc, [], '2026-11-20');
  assert.deepEqual([r1.level, r1.de, r1.new_due], [1, 'Zahlungserinnerung', '2026-11-27']);
  assert.match(nextReminder(doc, [r1], '2026-11-25').error, /27\.11\.2026/);
  const r2 = nextReminder(doc, [r1], '2026-11-28');
  assert.deepEqual([r2.level, r2.new_due], [2, '2026-12-05']);
  const r3 = nextReminder(doc, [r1, r2], '2026-12-06');
  assert.deepEqual([r3.level, r3.de, r3.new_due], [3, 'Letzte Mahnung', '2026-12-11']);
  assert.match(nextReminder(doc, [r1, r2, r3], '2026-12-20').error, /сите три/);
  assert.match(nextReminder({...doc, openCents: 0}, [], '2026-12-20').error, /платена/);
  assert.match(nextReminder({...doc, status: 'draft'}, [], '2026-12-20').error, /испратени/);
});
test('German letter with amount, dates and bank details', () => {
  const L = nextReminder(doc, [], '2026-11-20');
  const t = reminderLetter(L, doc, '1.200,00 €', {name: 'NAOMIX s.r.o.', iban: 'SK00 0000 0000 0000 0000 0000'});
  assert.equal(t.subject, 'Zahlungserinnerung – Rechnung R-2026-004');
  assert.match(t.body, /vom 01\.11\.2026 über 1\.200,00 € ist seit dem 15\.11\.2026 fällig/);
  assert.match(t.body, /bis zum 27\.11\.2026/);
  assert.match(t.body, /IBAN SK00/);
});
