// Strategy tools (STEP 01, module 01): SWOT, weighted decision matrix, opportunity scoring,
// risk register and 30/60/90/365 plans. Pure rules shared by the server and the page.
export const KINDS = ['swot', 'decision', 'opportunity', 'risk', 'plan'];
export const HORIZONS = [30, 60, 90, 365];
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const str = (v, max) => typeof v === 'string' && v.length <= max && !v.includes('\0');
const list = (v, max, each) => Array.isArray(v) && v.length <= max && v.every(x => str(x, each));

export function riskScore(probability, impact) {
  const score = probability * impact;
  return {score, level: score >= 15 ? 'critical' : score >= 10 ? 'high' : score >= 5 ? 'medium' : 'low'};
}

// criteria: [{name, weight 1..5}], options: [{name, scores: [1..5 per criterion]}] → ranked, total 0..100.
export function decisionMatrix(criteria, options) {
  const max = criteria.reduce((a, c) => a + c.weight * 5, 0) || 1;
  return options.map(o => ({name: o.name, total: Math.round(criteria.reduce((a, c, i) => a + c.weight * (o.scores[i] || 0), 0) / max * 100)}))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}

// Each 1..5. Market, margin and fit count for, effort and risk against.
export const OPPORTUNITY_WEIGHTS = {market: 0.3, margin: 0.3, fit: 0.2, effort: 0.1, risk: 0.1};
export function opportunityScore(o) {
  const v = k => (k === 'effort' || k === 'risk') ? 6 - o[k] : o[k];
  const score = Math.round(Object.entries(OPPORTUNITY_WEIGHTS).reduce((a, [k, w]) => a + w * (v(k) - 1) / 4, 0) * 100);
  return {score, priority: score >= 75 ? 'A' : score >= 55 ? 'B' : 'C'};
}

export function planProgress(goals) {
  return HORIZONS.map(h => { const g = goals.filter(x => x.horizon === h); const done = g.filter(x => x.done).length; return {horizon: h, total: g.length, done, percent: g.length ? Math.round(done / g.length * 100) : 0}; });
}

export function validItem(kind, d) {
  if (!d || typeof d !== 'object') return false;
  if (kind === 'swot') return ['s', 'w', 'o', 't'].every(k => list(d[k] ?? [], 30, 300));
  if (kind === 'risk') return int(d.probability, 1, 5) && int(d.impact, 1, 5) && str(d.owner ?? '', 120) && str(d.mitigation ?? '', 2000)
    && (d.review == null || d.review === '' || /^\d{4}-\d{2}-\d{2}$/.test(d.review)) && ['open', 'watch', 'closed', undefined].includes(d.status);
  if (kind === 'opportunity') return Object.keys(OPPORTUNITY_WEIGHTS).every(k => int(d[k], 1, 5)) && str(d.note ?? '', 2000);
  if (kind === 'plan') return HORIZONS.includes(d.horizon) && typeof (d.done ?? false) === 'boolean' && str(d.note ?? '', 1000)
    && (d.due == null || d.due === '' || /^\d{4}-\d{2}-\d{2}$/.test(d.due));
  if (kind === 'decision') return Array.isArray(d.criteria) && d.criteria.length >= 1 && d.criteria.length <= 12
    && d.criteria.every(c => str(c?.name, 80) && c.name.trim() && int(c.weight, 1, 5))
    && Array.isArray(d.options) && d.options.length >= 2 && d.options.length <= 12
    && d.options.every(o => str(o?.name, 120) && o.name.trim() && Array.isArray(o.scores) && o.scores.length === d.criteria.length && o.scores.every(s => int(s, 1, 5)));
  return false;
}

// What the page shows next to each item.
export function evaluate(kind, d) {
  if (kind === 'risk') return riskScore(d.probability, d.impact);
  if (kind === 'opportunity') return opportunityScore(d);
  if (kind === 'decision') { const r = decisionMatrix(d.criteria, d.options); return {ranking: r, best: r[0]?.name}; }
  return {};
}
