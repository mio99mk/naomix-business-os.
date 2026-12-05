import test from 'node:test';
import assert from 'node:assert/strict';
import {checkDrill, compareText, maskText, habitStreak, readingQuota, nextReview} from '../lib/training.mjs';

test('drill: German is case-sensitive, translation accepts alternatives', () => {
  const item = {de: 'der Wechselrichter', mk: 'инвертер / претворувач'};
  assert.equal(checkDrill(item, 'der Wechselrichter', 'Инвертер').ok, true);
  assert.equal(checkDrill(item, ' der  Wechselrichter ', 'претворувач').ok, true);
  const lower = checkDrill(item, 'der wechselrichter', 'инвертер');
  assert.equal(lower.ok, false); assert.equal(lower.hint, 'case');
  assert.equal(checkDrill(item, 'die Wechselrichter', 'инвертер').ok, false);
  assert.equal(checkDrill(item, 'der Wechselrichter', 'батерија').mkOk, false);
  assert.equal(checkDrill({de: 'abholen', mk: 'зема (некого) / подига'}, 'abholen', 'зема').ok, true);
});
test('recall: perfect only when every character matches', () => {
  const text = 'Не брои ги деновите. Направи деновите да се бројат.';
  assert.equal(compareText(text, text).perfect, true);
  assert.equal(compareText(text, text).accuracy, 100);
  const lower = compareText(text, 'не брои ги деновите. Направи деновите да се бројат.');
  assert.equal(lower.perfect, false);
  assert.equal(lower.tokens[0].status, 'case');
  const missing = compareText(text, 'Не брои деновите. Направи деновите да се бројат.');
  assert.equal(missing.tokens[2].status, 'missing');
  const wrong = compareText(text, 'Не брои ги часовите. Направи деновите да се бројат.');
  assert.equal(wrong.tokens[3].status, 'wrong');
  assert.ok(wrong.accuracy > 85 && wrong.accuracy < 100);
  assert.deepEqual(compareText('a b', 'a x b').extra, ['x']);
});
test('mask stages hide progressively', () => {
  assert.equal(maskText('Biди вода, пријателе.', 0), 'Biди вода, пријателе.');
  assert.equal(maskText('Биди вода, пријателе.', 2), 'Б___ в___, п________.');
  assert.equal(maskText('x', 3), '');
});
test('habit streak: skip keeps the streak, a gap breaks it, today may be open', () => {
  const logs = [{date: '2026-12-01', status: 'done'}, {date: '2026-12-02', status: 'skip'}, {date: '2026-12-03', status: 'done'}, {date: '2026-12-04', status: 'done'}];
  assert.deepEqual(habitStreak(logs, '2026-12-05'), {current: 3, best: 3});
  assert.equal(habitStreak(logs, '2026-12-06').current, 0);
  assert.equal(habitStreak([...logs, {date: '2026-12-05', status: 'done'}], '2026-12-05').current, 4);
});
test('reading quota spreads remaining pages over the remaining days', () => {
  assert.deepEqual(readingQuota({pages: 300, current_page: 100, target_date: '2026-12-14'}, '2026-12-05'), {left: 200, perDay: 20, daysLeft: 10, overdue: false, from: 101, to: 120});
  assert.equal(readingQuota({pages: 300, current_page: 290, target_date: '2026-12-01'}, '2026-12-05').overdue, true);
  assert.equal(readingQuota({pages: 100, current_page: 0}, '2026-12-05').perDay, null);
});
test('review intervals grow and cap', () => {
  const base = new Date('2026-12-05T00:00:00Z');
  assert.equal(nextReview(0, base).toISOString().slice(0, 10), '2026-12-06');
  assert.equal(nextReview(99, base).toISOString().slice(0, 10), '2027-04-04');
});
