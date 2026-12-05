// /api/v1/fx (ECB reference rates, cached) and /api/v1/workspaces/:ws/finance (budgets, debts, reserves,
// contracts, break-even, scenarios). Owner of the workspace only for the finance items.
import {randomUUID} from 'node:crypto';
import {KINDS, budgetMonth, debtOrder, evaluate, validItem} from '../lib/finance.mjs';

export const fxDeps = {fetch: (...a) => fetch(...a), now: () => Date.now()};
const ECB = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const route = /^\/api\/v1\/workspaces\/([^/]+)\/finance(?:\/([^/]+))?$/;
const berlinToday = () => new Date(fxDeps.now()).toLocaleDateString('sv-SE', {timeZone: 'Europe/Berlin'});
let lastTry = 0;

export function parseEcb(xml) {
  const date = /time=['"](\d{4}-\d{2}-\d{2})['"]/.exec(xml)?.[1];
  const rates = {};
  for (const m of xml.matchAll(/currency=['"]([A-Z]{3})['"]\s+rate=['"]([0-9.]+)['"]/g)) rates[m[1]] = Number(m[2]);
  return date && Object.keys(rates).length ? {date, rates} : null;
}
// Latest stored rates; asks the ECB at most every 6 hours when the stored day is older than today.
export async function latestRates(pool) {
  const read = async () => {
    const d = (await pool.query("SELECT DATE_FORMAT(MAX(date),'%Y-%m-%d') AS d FROM fx_rates")).rows[0]?.d;
    if (!d) return null;
    const rows = (await pool.query("SELECT currency, CAST(rate AS CHAR) AS rate FROM fx_rates WHERE date=?", [d])).rows;
    return {date: d, rates: Object.fromEntries(rows.map(r => [r.currency, Number(r.rate)])), source: 'ECB'};
  };
  let cur = await read();
  if ((!cur || cur.date < berlinToday()) && fxDeps.now() - lastTry > 6 * 3600e3) {
    lastTry = fxDeps.now();
    try {
      const r = await fxDeps.fetch(ECB, {signal: AbortSignal.timeout(15000)});
      const p = r.ok ? parseEcb(await r.text()) : null;
      if (p && (!cur || p.date > cur.date)) {
        for (const [c, v] of Object.entries(p.rates)) await pool.query('INSERT IGNORE INTO fx_rates(date,currency,rate) VALUES(?,?,?)', [p.date, c, v]);
        cur = await read();
      }
    } catch {}
  }
  return cur;
}
export const resetFxThrottle = () => { lastTry = 0; };

const row = (r, today) => { const data = JSON.parse(r.data); return {id: r.id, kind: r.kind, title: r.title, data, version: r.version, ...evaluate(r.kind, data, today)}; };

export async function finance({path, method, userId, pool, body, send, query}) {
  const reply = (status, data) => { send(status, data); return true; };
  if (path === '/api/v1/fx' && method === 'GET') {
    const r = await latestRates(pool);
    return reply(200, r || {date: null, rates: {}, source: 'ECB'});
  }
  const m = route.exec(path);
  if (!m) return false;
  const [, ws, id] = m;
  if (!uuid.test(ws) || !(await pool.query("SELECT 1 FROM memberships WHERE user_id=? AND workspace_id=? AND role='owner'", [userId, ws])).rowCount) return reply(403, {error: 'Forbidden'});
  const today = /^\d{4}-\d{2}-\d{2}$/.test(query.get('date') || '') ? query.get('date') : berlinToday();
  if (!id && method === 'GET') {
    const items = (await pool.query('SELECT id, kind, title, data, version FROM finance_items WHERE workspace_id=? ORDER BY kind, title', [ws])).rows.map(r => row(r, today));
    const month = /^\d{4}-\d{2}$/.test(query.get('month') || '') ? query.get('month') : today.slice(0, 7);
    const fx = await latestRates(pool);
    const expenses = (await pool.query("SELECT title, DATE_FORMAT(date,'%Y-%m-%d') AS date, direction, currency, CAST(amount AS CHAR) AS amount FROM ledger_entries WHERE workspace_id=? AND direction='expense' AND date BETWEEN ? AND LAST_DAY(?)", [ws, month + '-01', month + '-01'])).rows;
    const budget = budgetMonth(items.filter(i => i.kind === 'budget'), expenses, month, fx?.rates || {});
    return reply(200, {today, items, budget, debtOrder: debtOrder(items.filter(i => i.kind === 'debt')), fx: fx ? {date: fx.date, source: fx.source} : null});
  }
  const read = async () => {
    const input = await body();
    const title = typeof input?.title === 'string' ? input.title.trim() : '';
    return title && title.length <= 200 && KINDS.includes(input.kind) && validItem(input.kind, input.data) ? {...input, title} : null;
  };
  if (!id && method === 'POST') {
    const input = await read();
    if (!input) return reply(422, {error: 'Invalid item'});
    const newId = randomUUID();
    await pool.query('INSERT INTO finance_items(workspace_id,id,kind,title,data) VALUES(?,?,?,?,?)', [ws, newId, input.kind, input.title, JSON.stringify(input.data)]);
    return reply(201, row({id: newId, kind: input.kind, title: input.title, data: JSON.stringify(input.data), version: 1}, today));
  }
  if (!uuid.test(id || '')) return reply(404, {error: 'Not found'});
  if (method === 'PUT') {
    const input = await read();
    if (!input || !Number.isInteger(input.version)) return reply(422, {error: 'Invalid item'});
    const r = await pool.query('UPDATE finance_items SET title=?, data=?, version=version+1, updated_at=UTC_TIMESTAMP(3) WHERE workspace_id=? AND id=? AND kind=? AND version=?', [input.title, JSON.stringify(input.data), ws, id, input.kind, input.version]);
    return r.rowCount ? reply(200, {ok: true}) : reply(409, {error: 'Changed elsewhere'});
  }
  if (method === 'DELETE') { await pool.query('DELETE FROM finance_items WHERE workspace_id=? AND id=?', [ws, id]); return reply(200, {ok: true}); }
  return reply(405, {error: 'Method not allowed'});
}
