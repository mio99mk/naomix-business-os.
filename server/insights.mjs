// /api/v1/workspaces/:ws/kpi (charts and alerts for the command centre) and
// /api/v1/workspaces/:ws/strategy (strategy tools). Owner of the workspace only.
import {loadCompliance, complianceRecords} from './compliance.mjs';
import {dueDates} from '../lib/compliance.mjs';
import {randomUUID} from 'node:crypto';
import {totals} from '../lib/billing.mjs';
import {alerts, monthlyInvoicing, weeklyHours, addDays} from '../lib/kpi.mjs';
import {KINDS, evaluate, planProgress, validItem} from '../lib/strategy.mjs';
import {cancelBy} from '../lib/finance.mjs';

const route = /^\/api\/v1\/workspaces\/([^/]+)\/(kpi|strategy)(?:\/([^/]+))?$/;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const today = () => new Date().toLocaleDateString('sv-SE', {timeZone: 'Europe/Berlin'});
const row = r => { const data = JSON.parse(r.data); return {id: r.id, kind: r.kind, title: r.title, data, version: r.version, updated_at: r.updated_at, ...evaluate(r.kind, data)}; };

export async function insights({path, method, userId, pool, body, send, query}) {
  const m = route.exec(path);
  if (!m) return false;
  const reply = (status, data) => { send(status, data); return true; };
  const [, ws, area, id] = m;
  if (!uuid.test(ws) || !(await pool.query("SELECT 1 FROM memberships WHERE user_id=? AND workspace_id=? AND role='owner'", [userId, ws])).rowCount) return reply(403, {error: 'Forbidden'});

  if (area === 'kpi' && !id && method === 'GET') {
    const t = /^\d{4}-\d{2}-\d{2}$/.test(query.get('date') || '') ? query.get('date') : today();
    const orders = (await pool.query("SELECT id, number, title, status, CAST(kwp AS CHAR) AS kwp, DATE_FORMAT(start_date,'%Y-%m-%d') AS start_date, DATE_FORMAT(end_date,'%Y-%m-%d') AS end_date FROM pv_orders WHERE workspace_id=?", [ws])).rows;
    const time = (await pool.query("SELECT DATE_FORMAT(date,'%Y-%m-%d') AS date, kind, minutes, people FROM pv_time WHERE workspace_id=? AND date >= ?", [ws, addDays(t, -70)])).rows;
    const docs = (await pool.query("SELECT id, kind, number, status, client, DATE_FORMAT(issue_date,'%Y-%m-%d') AS issue_date, DATE_FORMAT(due_date,'%Y-%m-%d') AS due_date, vat_mode FROM billing_docs WHERE workspace_id=? AND kind='invoice'", [ws])).rows;
    const lines = (await pool.query('SELECT doc_id, quantity, unit_price FROM billing_lines WHERE workspace_id=?', [ws])).rows;
    const paid = new Map((await pool.query('SELECT doc_id, SUM(amount) AS s FROM billing_payments WHERE workspace_id=? GROUP BY doc_id', [ws])).rows.map(r => [r.doc_id, Math.round(Number(r.s) * 100)]));
    const rem = new Map((await pool.query("SELECT doc_id, MAX(level) AS level, DATE_FORMAT(MAX(new_due),'%Y-%m-%d') AS due FROM billing_reminders WHERE workspace_id=? GROUP BY doc_id", [ws])).rows.map(r => [r.doc_id, r]));
    const invoices = docs.map(d => { const tt = totals(lines.filter(l => l.doc_id === d.id).map(l => ({quantity: String(l.quantity), unit_price: String(l.unit_price)})), d.vat_mode, paid.get(d.id) || 0); const r = rem.get(d.id); return {...d, due_date: r ? r.due : d.due_date, number: r ? `${d.number} (опомена ${r.level})` : d.number, grossCents: tt.grossCents, openCents: tt.openCents, paidCents: paid.get(d.id) || 0}; });
    const evidence = (await pool.query("SELECT e.type, DATE_FORMAT(e.valid_until,'%Y-%m-%d') AS valid_until, p.name AS partner FROM partner_evidence e JOIN partners p ON p.workspace_id=e.workspace_id AND p.id=e.partner_id WHERE e.workspace_id=? AND e.valid_until IS NOT NULL", [ws])).rows;
    const records = (await pool.query("SELECT title, status, DATE_FORMAT(end_date,'%Y-%m-%d') AS end_date FROM records WHERE workspace_id=? AND end_date IS NOT NULL", [ws])).rows;
    const risks = (await pool.query("SELECT title, data, DATE_FORMAT(review_date,'%Y-%m-%d') AS review FROM strategy_items WHERE workspace_id=? AND kind='risk' AND review_date IS NOT NULL", [ws])).rows.filter(r => JSON.parse(r.data).status !== 'closed');
    const contracts = (await pool.query("SELECT title, data FROM finance_items WHERE workspace_id=? AND kind='contract'", [ws])).rows.map(r => ({title: r.title, ...cancelBy(JSON.parse(r.data), t)}));
    const follow = (await pool.query("SELECT party, summary, DATE_FORMAT(follow_up,'%Y-%m-%d') AS follow_up FROM crm_activities WHERE workspace_id=? AND done=0 AND follow_up IS NOT NULL", [ws])).rows;
    const active = orders.filter(o => !['accepted', 'cancelled'].includes(o.status));
    const C = await loadCompliance();
    const compliance = [
      ...dueDates(C.items, await complianceRecords(pool, ws)).map(d => ({date: d.date, text: `Обнови: ${d.title} (важи до ${d.expires.split('-').reverse().join('.')})`})),
      ...active.filter(o => o.start_date).map(o => ({date: addDays(o.start_date, 304), text: `10 месеци на градилиште: ${o.number} (правило 12 месеци)`, link: 'compliance.html?tab=sites'}))
    ];
    const weeks = weeklyHours(time, t, 8);
    const open = invoices.filter(i => i.status === 'sent');
    const overdue = open.filter(i => i.due_date && i.due_date < t);
    const vocab = (await pool.query('SELECT COUNT(*) AS n FROM vocab_progress WHERE user_id=? AND mastered_at IS NOT NULL', [userId])).rows[0];
    const learned = (await pool.query('SELECT COUNT(*) AS n FROM lesson_progress WHERE user_id=? AND learned_at IS NOT NULL', [userId])).rows[0];
    const exams = (await pool.query('SELECT COUNT(*) AS n, SUM(passed=1) AS passed FROM exams WHERE user_id=? AND submitted_at IS NOT NULL', [userId])).rows[0];
    return reply(200, {
      date: t,
      tiles: {
        activeOrders: active.length, kwpActive: Math.round(active.reduce((a, o) => a + Number(o.kwp || 0), 0) * 10) / 10,
        accepted: orders.filter(o => o.status === 'accepted').length,
        hoursThisWeek: weeks.at(-1).hours, hoursLastWeek: weeks.at(-2).hours,
        openCents: open.reduce((a, i) => a + i.openCents, 0), overdueCents: overdue.reduce((a, i) => a + i.openCents, 0), overdueCount: overdue.length,
        wordsMastered: Number(vocab.n), exercisesLearned: Number(learned.n), exams: Number(exams.n), examsPassed: Number(exams.passed || 0)
      },
      ordersByStatus: ['planned', 'montage', 'dc_done', 'ac_done', 'accepted'].map(s => ({status: s, count: orders.filter(o => o.status === s).length})),
      weeks, months: monthlyInvoicing(invoices, t, 6),
      alerts: alerts({invoices, orders, evidence, records, risks, contracts, follow, compliance, today: t, horizon: 21})
    });
  }

  if (area === 'strategy') {
    if (!id && method === 'GET') {
      const items = (await pool.query('SELECT id, kind, title, data, version, updated_at FROM strategy_items WHERE workspace_id=? ORDER BY kind, updated_at DESC', [ws])).rows.map(row);
      return reply(200, {items, plans: planProgress(items.filter(i => i.kind === 'plan').map(i => i.data))});
    }
    const read = async () => {
      const input = await body();
      const title = typeof input?.title === 'string' ? input.title.trim() : '';
      if (!title || title.length > 200 || !KINDS.includes(input.kind) || !validItem(input.kind, input.data)) return null;
      return {...input, title};
    };
    if (!id && method === 'POST') {
      const input = await read();
      if (!input) return reply(422, {error: 'Invalid item'});
      const newId = randomUUID();
      await pool.query('INSERT INTO strategy_items(workspace_id,id,kind,title,data,review_date) VALUES(?,?,?,?,?,?)', [ws, newId, input.kind, input.title, JSON.stringify(input.data), input.kind === 'risk' && input.data.review ? input.data.review : null]);
      return reply(201, row((await pool.query('SELECT id, kind, title, data, version, updated_at FROM strategy_items WHERE workspace_id=? AND id=?', [ws, newId])).rows[0]));
    }
    if (!uuid.test(id || '')) return reply(404, {error: 'Not found'});
    if (method === 'PUT') {
      const input = await read();
      if (!input || !Number.isInteger(input.version)) return reply(422, {error: 'Invalid item'});
      const r = await pool.query('UPDATE strategy_items SET title=?, data=?, review_date=?, version=version+1, updated_at=UTC_TIMESTAMP(3) WHERE workspace_id=? AND id=? AND kind=? AND version=?',
        [input.title, JSON.stringify(input.data), input.kind === 'risk' && input.data.review ? input.data.review : null, ws, id, input.kind, input.version]);
      return r.rowCount ? reply(200, {ok: true}) : reply(409, {error: 'Changed elsewhere'});
    }
    if (method === 'DELETE') { await pool.query('DELETE FROM strategy_items WHERE workspace_id=? AND id=?', [ws, id]); return reply(200, {ok: true}); }
  }
  return reply(405, {error: 'Method not allowed'});
}
