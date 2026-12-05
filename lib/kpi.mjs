// KPI and command-centre rules: weekly hours, monthly invoicing, and one list of deadlines and alerts.
// Pure functions shared by the server and the page; dates are ISO strings (YYYY-MM-DD), money in cents.
const DAY = 864e5;
export const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
export const mondayOf = iso => { const d = new Date(iso + 'T00:00:00Z'), w = (d.getUTCDay() + 6) % 7; return addDays(iso, -w); };
export const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY);

// Person-hours per ISO week (Monday start) for the last `weeks` weeks, oldest first, breaks excluded.
export function weeklyHours(entries, today, weeks = 8) {
  const start = addDays(mondayOf(today), -7 * (weeks - 1));
  const out = Array.from({length: weeks}, (_, i) => ({week: addDays(start, 7 * i), hours: 0}));
  for (const e of entries) {
    if (e.kind === 'break' || !e.date || e.date < start || e.date > addDays(start, 7 * weeks - 1)) continue;
    out[Math.floor(daysBetween(start, e.date) / 7)].hours += e.minutes * (e.people || 1) / 60;
  }
  return out.map(w => ({...w, hours: Math.round(w.hours * 10) / 10}));
}

// Gross invoiced and paid per month for the last `months` months (drafts and cancelled left out).
export function monthlyInvoicing(invoices, today, months = 6) {
  const [y, m] = today.split('-').map(Number);
  const keys = Array.from({length: months}, (_, i) => { const d = new Date(Date.UTC(y, m - 1 - (months - 1 - i), 1)); return d.toISOString().slice(0, 7); });
  const out = keys.map(month => ({month, invoicedCents: 0, paidCents: 0}));
  for (const inv of invoices) {
    if (inv.kind !== 'invoice' || ['draft', 'cancelled'].includes(inv.status)) continue;
    const row = out.find(r => r.month === String(inv.issue_date).slice(0, 7));
    if (row) { row.invoicedCents += inv.grossCents; row.paidCents += inv.paidCents; }
  }
  return out;
}

// One list: overdue first, then the next `horizon` days. Each: {date, days, level, kind, text, link}.
export function alerts({invoices = [], orders = [], evidence = [], records = [], risks = [], contracts = [], follow = [], compliance = [], today, horizon = 14}) {
  const out = [];
  const add = (date, kind, text, link) => {
    if (!date) return;
    const days = daysBetween(today, date);
    if (days > horizon) return;
    out.push({date, days, level: days < 0 ? 'overdue' : days <= 3 ? 'soon' : 'later', kind, text, link});
  };
  for (const i of invoices) if (i.kind === 'invoice' && ['sent', 'draft'].includes(i.status) && i.openCents > 0) add(i.due_date, 'invoice', `Фактура ${i.number} · ${i.client}`, 'billing.html');
  for (const o of orders) if (['planned'].includes(o.status)) add(o.start_date, 'pv', `Почеток на монтажа: ${o.number} ${o.title}`, 'pv.html');
  for (const o of orders) if (!['accepted', 'cancelled'].includes(o.status)) add(o.end_date, 'pv', `Рок за завршување: ${o.number} ${o.title}`, 'pv.html');
  for (const e of evidence) add(e.valid_until, 'partner', `Истекува доказ (${e.type}) за ${e.partner}`, 'partners.html');
  for (const r of records) if (!['done', 'archived', 'cancelled'].includes(r.status)) add(r.end_date, 'record', `Рок: ${r.title}`, 'workspace.html');
  for (const r of risks) add(r.review, 'risk', `Преглед на ризик: ${r.title}`, 'strategy.html');
  for (const f of follow) add(f.follow_up, 'crm', `Follow-up: ${f.party} · ${String(f.summary).slice(0, 60)}`, 'crm.html?tab=follow');
  for (const c of contracts) add(c.cancelBy, 'contract', `Последен ден за откажување: ${c.title}`, 'finance.html?tab=contract');
  for (const c of compliance) add(c.date, 'compliance', c.text, c.link || 'compliance.html');
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind));
}
