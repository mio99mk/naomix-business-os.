// CRM (STEP 01, module 03): communication history, follow-ups, conversion and message templates.
export const CHANNELS = ['call', 'email', 'meeting', 'message', 'visit', 'note'];
export const LANGS = ['de', 'sk', 'en', 'sr'];
const date = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const str = (v, max) => typeof v === 'string' && v.length <= max && !v.includes('\0');

export function validActivity(a) {
  return a && CHANNELS.includes(a.channel) && date(a.date) && str(a.party, 200) && a.party.trim() && str(a.summary, 4000) && a.summary.trim()
    && (a.follow_up == null || a.follow_up === '' || date(a.follow_up)) && (a.record_id == null || a.record_id === '' || /^[0-9a-f-]{36}$/i.test(a.record_id));
}

// Open follow-ups: overdue first, then by date.
export function followUps(activities, today) {
  return activities.filter(a => a.follow_up && !a.done).map(a => ({...a, days: Math.round((Date.parse(a.follow_up) - Date.parse(today)) / 864e5)}))
    .sort((a, b) => a.follow_up.localeCompare(b.follow_up));
}

// Leads (records) and quotes (billing) as a funnel. Rates are null until there is something to divide by.
export function funnel({leads, quotes}) {
  const won = leads.filter(l => l.status === 'done').length;
  const sent = quotes.filter(q => q.status !== 'draft' && q.status !== 'cancelled').length;
  const accepted = quotes.filter(q => q.status === 'accepted' || q.status === 'paid').length;
  const rejected = quotes.filter(q => q.status === 'rejected').length;
  const pct = (a, b) => b ? Math.round(a / b * 100) : null;
  return {leads: leads.length, leadsWon: won, leadRate: pct(won, leads.length), quotesSent: sent, accepted, rejected, open: sent - accepted - rejected, quoteRate: pct(accepted, accepted + rejected)};
}

// Fills {placeholders}; unknown ones stay visible so nothing is sent half-filled without notice.
export const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? '').toString().trim() || m);
export const missing = (text, vars) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]).filter(k => !String(vars[k] ?? '').trim()))];
