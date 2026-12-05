// Pure training rules shared by the server and the browser: written recall,
// the 10× drill, review intervals, habit streaks and reading quotas.

export const reviewDays = [1, 3, 7, 14, 30, 60, 120];
const spaces = s => String(s ?? '').replace(/\s+/g, ' ').trim();

// German must match exactly, including capitals and umlauts. The Macedonian
// translation may match any of the alternatives separated by "/", ignoring case.
export function checkDrill(item, de, mk) {
  const deOk = spaces(de) === spaces(item.de);
  const options = String(item.mk).split('/').map(x => spaces(x).replace(/\s*\(.*?\)\s*/g, ' ').trim().toLowerCase()).filter(Boolean);
  const typed = spaces(mk).replace(/\s*\(.*?\)\s*/g, ' ').trim().toLowerCase();
  const mkOk = options.includes(typed) || spaces(mk).toLowerCase() === spaces(item.mk).toLowerCase();
  let hint = '';
  if (!deOk && spaces(de).toLowerCase() === spaces(item.de).toLowerCase()) hint = 'case';
  return {ok: deOk && mkOk, deOk, mkOk, hint};
}

export function nextReview(stage, from = new Date()) {
  const days = reviewDays[Math.min(Math.max(stage, 0), reviewDays.length - 1)];
  return new Date(from.getTime() + days * 86400000);
}

// Word-level comparison of a text written from memory. Case-sensitive: "Ich" ≠ "ich".
// Returns tokens with status ok | case | wrong | missing, plus extra words.
export function compareText(expected, typed) {
  const a = spaces(expected).split(' ').filter(Boolean);
  const b = spaces(typed).split(' ').filter(Boolean);
  const n = a.length, m = b.length;
  const loose = w => w.toLowerCase().replace(/[.,;:!?„“"'«»()–-]/g, '');
  const dp = Array.from({length: n + 1}, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    dp[i][j] = loose(a[i]) === loose(b[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const tokens = [], extra = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (loose(a[i]) === loose(b[j])) { tokens.push({word: a[i], typed: b[j], status: a[i] === b[j] ? 'ok' : 'case'}); i++; j++; }
    else if (dp[i + 1][j + 1] === dp[i][j]) { tokens.push({word: a[i], typed: b[j], status: 'wrong'}); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { tokens.push({word: a[i], typed: '', status: 'missing'}); i++; }
    else { extra.push(b[j]); j++; }
  }
  while (i < n) tokens.push({word: a[i++], typed: '', status: 'missing'});
  while (j < m) extra.push(b[j++]);
  const ok = tokens.filter(t => t.status === 'ok').length;
  const accuracy = n ? Math.round((ok / n) * 1000) / 10 : 0;
  return {tokens, extra, accuracy, perfect: spaces(expected) === spaces(typed)};
}

// Progressive hiding: 0 full text, 1 every third word hidden, 2 first letters only, 3 blank.
export function maskText(text, stage) {
  const words = spaces(text).split(' ');
  if (stage <= 0) return words.join(' ');
  if (stage >= 3) return '';
  return words.map((w, i) => {
    const letters = w.replace(/[^\p{L}\p{N}]/gu, '');
    if (stage === 1 && i % 3 !== 1) return w;
    return w.replace(/[\p{L}\p{N}]+/gu, part => part[0] + '_'.repeat(Math.max(0, part.length - 1))) || letters;
  }).join(' ');
}

const day = d => d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10);
const shift = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return day(d); };

// logs: [{date:'YYYY-MM-DD', status:'done'|'skip'}]. A skipped day keeps the streak
// alive without adding to it. Today may still be open without breaking the streak.
export function habitStreak(logs, today) {
  const map = new Map(logs.map(l => [day(l.date), l.status]));
  let cursor = day(today), current = 0;
  if (!map.has(cursor)) cursor = shift(cursor, -1);
  while (map.has(cursor)) { if (map.get(cursor) === 'done') current++; cursor = shift(cursor, -1); }
  let best = 0, run = 0;
  const dates = [...map.keys()].sort();
  let prev = null;
  for (const d of dates) {
    if (prev && shift(prev, 1) !== d) run = 0;
    if (map.get(d) === 'done') run++;
    best = Math.max(best, run); prev = d;
  }
  return {current, best};
}

// Pages per day still needed to finish by the target date (inclusive).
export function readingQuota({pages, current_page = 0, target_date}, today) {
  const left = Math.max(0, pages - current_page);
  if (!target_date) return {left, perDay: null, daysLeft: null, from: current_page + 1, to: null};
  const days = Math.round((Date.parse(day(target_date)) - Date.parse(day(today))) / 86400000) + 1;
  const daysLeft = Math.max(1, days);
  const perDay = Math.ceil(left / daysLeft);
  return {left, perDay, daysLeft, overdue: days < 1, from: Math.min(pages, current_page + 1), to: Math.min(pages, current_page + perDay)};
}
