// /api/v1/workspaces/:ws/compliance: verified obligations (content/compliance.json) with the owner's
// state per obligation, renewal dates, the 12-month site counter and minimum wages. Owner only.
import {readFile} from 'node:fs/promises';
import {summary, itemState, siteCounter, wageOn, validStatus} from '../lib/compliance.mjs';

const route = /^\/api\/v1\/workspaces\/([^/]+)\/compliance(?:\/([A-Z]{2}-\d{2}))?$/;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const today = () => new Date().toLocaleDateString('sv-SE', {timeZone: 'Europe/Berlin'});
let catalogue;
export const loadCompliance = async () => catalogue ||= JSON.parse(await readFile(new URL('../content/compliance.json', import.meta.url), 'utf8'));
export const complianceRecords = async (pool, ws) => (await pool.query("SELECT item_id, state, note, DATE_FORMAT(valid_until,'%Y-%m-%d') AS valid_until FROM compliance_status WHERE workspace_id=?", [ws])).rows;

export async function compliance({path, method, userId, pool, body, send, query}) {
  const m = route.exec(path);
  if (!m) return false;
  const reply = (status, data) => { send(status, data); return true; };
  const [, ws, itemId] = m;
  if (!uuid.test(ws) || !(await pool.query("SELECT 1 FROM memberships WHERE user_id=? AND workspace_id=? AND role='owner'", [userId, ws])).rowCount) return reply(403, {error: 'Forbidden'});
  const C = await loadCompliance();
  const t = /^\d{4}-\d{2}-\d{2}$/.test(query?.get('date') || '') ? query.get('date') : today();
  if (!itemId && method === 'GET') {
    const recs = await complianceRecords(pool, ws), by = Object.fromEntries(recs.map(r => [r.item_id, r]));
    const items = C.items.map(it => ({...it, status: {...itemState(it, by[it.id], t), note: by[it.id]?.note || '', valid_until: by[it.id]?.valid_until || ''}}));
    const orders = (await pool.query("SELECT id, number, title, status, DATE_FORMAT(start_date,'%Y-%m-%d') AS start_date, DATE_FORMAT(end_date,'%Y-%m-%d') AS end_date FROM pv_orders WHERE workspace_id=? AND status<>'cancelled' AND start_date IS NOT NULL ORDER BY start_date", [ws])).rows;
    const sites = orders.map(o => ({id: o.id, number: o.number, title: o.title, ...siteCounter(o, t)})).sort((a, b) => b.days - a.days);
    return reply(200, {today: t, checked: C.checked, note: C.note, areas: C.areas, items, summary: summary(C.items, recs, t), timeline: C.timeline, sites,
      wages: {statutory: wageOn(C.wages.statutory, t), elektro: wageOn(C.wages.elektro, t), table: C.wages}});
  }
  if (itemId && method === 'PUT') {
    if (!C.items.some(i => i.id === itemId)) return reply(404, {error: 'Not found'});
    const s = await body();
    if (!validStatus(s)) return reply(422, {error: 'Invalid status'});
    await pool.query('INSERT INTO compliance_status(workspace_id,item_id,state,note,valid_until) VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE state=VALUES(state), note=VALUES(note), valid_until=VALUES(valid_until)',
      [ws, itemId, s.state, (s.note || '').trim() || null, s.valid_until || null]);
    return reply(200, {ok: true});
  }
  return reply(405, {error: 'Method not allowed'});
}
