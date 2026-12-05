// Finance tools (STEP 01, module 06): budgets against the ledger, debts, reserves, contracts with notice periods,
// break-even and scenarios, and currency conversion with ECB reference rates. Money in cents, dates ISO.
// Planning aid, not tax or financial advice.
export const KINDS = ['budget', 'debt', 'reserve', 'contract', 'breakeven', 'scenario'];
const money = /^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/;
export const toCents = s => { const [w, f = ''] = String(s).split('.'); return Number(w) * 100 + Number((f + '00').slice(0, 2)); };
const date = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const optDate = v => v == null || v === '' || date(v);
const str = (v, max) => typeof v === 'string' && v.length <= max && !v.includes('\0');
const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
export const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

// Rates are "1 EUR = rate × currency" (ECB). Returns cents in `to`, or null without a rate.
export function convert(cents, from, to, rates) {
  if (from === to) return cents;
  const r = c => c === 'EUR' ? 1 : rates[c];
  if (!r(from) || !r(to)) return null;
  return Math.round(cents / r(from) * r(to));
}

// Expenses of one month (YYYY-MM) against budgets: an expense counts for the first budget with a keyword in its title.
export function budgetMonth(budgets, expenses, month, rates = {}) {
  const rows = budgets.map(b => ({id: b.id, title: b.title, limitCents: toCents(b.data.limit), spentCents: 0, count: 0, keywords: b.data.keywords.map(k => k.toLowerCase())}));
  const rest = {spentCents: 0, count: 0}, unconverted = [];
  for (const e of expenses) {
    if (e.direction !== 'expense' || !String(e.date).startsWith(month)) continue;
    const eur = convert(toCents(e.amount), e.currency, 'EUR', rates);
    if (eur == null) { unconverted.push(e.currency); continue; }
    const title = e.title.toLowerCase(), row = rows.find(r => r.keywords.some(k => k && title.includes(k)));
    const into = row || rest; into.spentCents += eur; into.count++;
  }
  return {month, budgets: rows.map(({keywords, ...r}) => ({...r, percent: r.limitCents ? Math.round(r.spentCents / r.limitCents * 100) : 0, over: r.spentCents > r.limitCents, leftCents: r.limitCents - r.spentCents})),
    other: rest, unconverted: [...new Set(unconverted)]};
}

// Monthly payments until a debt is paid: interest on the balance, then the payment.
export function debtPayoff({balance, rate, payment}) {
  let b = toCents(balance), interest = 0, months = 0;
  const pay = toCents(payment), monthly = rate / 100 / 12;
  if (pay <= Math.round(b * monthly)) return {months: null, interestCents: null, never: true};
  while (b > 0 && months < 1200) { const i = Math.round(b * monthly); interest += i; b = b + i - pay; months++; }
  return {months, interestCents: interest, never: false};
}
// Avalanche: the highest rate first saves the most interest.
export const debtOrder = debts => [...debts].sort((a, b) => b.data.rate - a.data.rate || toCents(a.data.balance) - toCents(b.data.balance)).map(d => d.id);

export function reserveProgress({target, saved, monthly}) {
  const t = toCents(target), s = toCents(saved), m = toCents(monthly || '0');
  return {percent: t ? Math.min(100, Math.round(s / t * 100)) : 0, leftCents: Math.max(0, t - s), months: s >= t ? 0 : m > 0 ? Math.ceil((t - s) / m) : null};
}

// The last day to cancel before the term ends; with automatic renewal it moves on by the renewal months.
export function cancelBy({end, noticeDays, renewMonths}, today) {
  let e = end;
  while (renewMonths > 0 && addDays(e, -noticeDays) < today) { const d = new Date(e + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + renewMonths); e = d.toISOString().slice(0, 10); }
  return {end: e, cancelBy: addDays(e, -noticeDays)};
}

// kWp a month needed to cover fixed costs when each kWp earns (price − variable cost).
export function breakEven({fixed, price, cost}) {
  const margin = toCents(price) - toCents(cost), f = toCents(fixed);
  return margin <= 0 ? {kwp: null, marginCents: margin} : {kwp: Math.ceil(f / margin * 10) / 10, marginCents: margin};
}

// Net result per month for three cases: revenue and costs moved by the given percentages.
export function scenarios({revenue, costs, down = 20, up = 15, costUp = 10}) {
  const r = toCents(revenue), c = toCents(costs);
  return [
    {case: 'pessimistic', revenueCents: Math.round(r * (100 - down) / 100), costsCents: Math.round(c * (100 + costUp) / 100)},
    {case: 'base', revenueCents: r, costsCents: c},
    {case: 'optimistic', revenueCents: Math.round(r * (100 + up) / 100), costsCents: c}
  ].map(s => ({...s, netCents: s.revenueCents - s.costsCents}));
}

export function validItem(kind, d) {
  if (!d || typeof d !== 'object') return false;
  if (kind === 'budget') return money.test(d.limit) && Array.isArray(d.keywords) && d.keywords.length >= 1 && d.keywords.length <= 20 && d.keywords.every(k => str(k, 40) && k.trim());
  if (kind === 'debt') return money.test(d.balance) && num(d.rate, 0, 100) && money.test(d.payment) && str(d.lender ?? '', 120);
  if (kind === 'reserve') return money.test(d.target) && money.test(d.saved) && money.test(d.monthly ?? '0');
  if (kind === 'contract') return date(d.end) && Number.isInteger(d.noticeDays) && d.noticeDays >= 0 && d.noticeDays <= 730 && [0, 1, 3, 6, 12, 24].includes(d.renewMonths)
    && money.test(d.monthly ?? '0') && str(d.note ?? '', 500) && optDate(d.start);
  if (kind === 'breakeven') return money.test(d.fixed) && money.test(d.price) && money.test(d.cost);
  if (kind === 'scenario') return money.test(d.revenue) && money.test(d.costs) && [d.down ?? 20, d.up ?? 15, d.costUp ?? 10].every(v => num(v, 0, 100));
  return false;
}
export function evaluate(kind, d, today) {
  if (kind === 'debt') return debtPayoff(d);
  if (kind === 'reserve') return reserveProgress(d);
  if (kind === 'contract') return cancelBy(d, today);
  if (kind === 'breakeven') return breakEven(d);
  if (kind === 'scenario') return {cases: scenarios(d)};
  return {};
}
