// Compliance rules shared by server and browser: obligation state, renewal reminders, the 12-month
// site counter (DBA DE–SK) and minimum wage by date. Information only, not tax or legal advice.
export const STATES = ['open', 'progress', 'done', 'na'];
export const STATE_NAME = {open: 'Отворено', progress: 'Во тек', done: 'Исполнено', na: 'Не важи за мене'};
const DAY = 864e5;
const iso = d => new Date(d).toISOString().slice(0, 10);
export const addDays = (date, n) => iso(Date.parse(date + 'T00:00:00Z') + n * DAY);
export const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY);
const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '') && !Number.isNaN(Date.parse(v + 'T00:00:00Z'));

export function validStatus(s) {
  if (!s || !STATES.includes(s.state)) return false;
  if (s.note != null && (typeof s.note !== 'string' || s.note.length > 2000)) return false;
  if (s.valid_until != null && s.valid_until !== '' && !isDate(s.valid_until)) return false;
  return true;
}

// The date to act on for an item: renewal reminder (valid_until minus lead days) for renewable items.
export function reminder(item, rec) {
  if (!rec || rec.state === 'na' || !rec.valid_until || !item.renew_months) return null;
  return {date: addDays(rec.valid_until, -(item.lead_days || 30)), expires: rec.valid_until};
}

// Per item: state, reminder and whether attention is needed today.
export function itemState(item, rec, today) {
  const state = rec?.state || 'open', r = reminder(item, rec);
  const expired = !!(r && r.expires < today), due = !!(r && r.date <= today);
  const attention = state === 'na' ? false : state !== 'done' || expired || due;
  return {state, reminder: r, expired, due, attention};
}

export function summary(items, recs, today) {
  const by = Object.fromEntries((recs || []).map(r => [r.item_id, r]));
  const out = {total: items.length, open: 0, progress: 0, done: 0, na: 0, attention: 0, adviser: 0};
  for (const it of items) {
    const s = itemState(it, by[it.id], today);
    out[s.state]++;
    if (s.attention) out.attention++;
    if (it.certainty === 'adviser' && s.state !== 'na' && s.state !== 'done') out.adviser++;
  }
  out.percent = out.total - out.na ? Math.round(out.done / (out.total - out.na) * 100) : 100;
  return out;
}

// Dates for the command centre alerts.
export function dueDates(items, recs) {
  const by = Object.fromEntries((recs || []).map(r => [r.item_id, r]));
  return items.map(it => ({it, r: reminder(it, by[it.id])})).filter(x => x.r)
    .map(({it, r}) => ({date: r.date, expires: r.expires, id: it.id, title: it.title}));
}

// 12-month rule for building and installation sites: months from start to end (or today); warn at 6 and 10.
export function siteCounter(order, today) {
  if (!isDate(order.start_date)) return null;
  if (order.start_date > today) return {days: 0, months: 0, level: 'ok', limit: addDays(order.start_date, 365), open: false, upcoming: true};
  const end = order.status === 'accepted' && isDate(order.end_date) ? order.end_date : today;
  const days = Math.max(0, daysBetween(order.start_date, end) + 1);
  const months = Math.round(days / 30.44 * 10) / 10;
  const level = days > 365 ? 'over' : months >= 10 ? 'high' : months >= 6 ? 'watch' : 'ok';
  return {days, months, level, limit: addDays(order.start_date, 365), open: end === today};
}

export function wageOn(table, date) {
  let v = null;
  for (const row of [...table].sort((a, b) => a.from.localeCompare(b.from))) if (row.from <= date) v = row.eur;
  return v;
}
