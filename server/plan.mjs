// /api/v1/workspaces/:ws/plan: crews, the week board (crew × day → PV order or note) and a Gantt of PV orders. Owner only.
import {randomUUID} from 'node:crypto';
import {COLORS, addDays, gantt, isoWeek, mondayOf, orderDays, utilisation, validColor, weekDays} from '../lib/plan.mjs';

const route = /^\/api\/v1\/workspaces\/([^/]+)\/plan(?:\/(crew|cell|copy-week))?(?:\/([^/]+))?$/;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isoDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const today = () => new Date().toLocaleDateString('sv-SE', {timeZone: 'Europe/Berlin'});

export async function plan({path, method, userId, pool, body, send, query}) {
  const m = route.exec(path);
  if (!m) return false;
  const reply = (status, data) => { send(status, data); return true; };
  const [, ws, part, id] = m;
  if (!uuid.test(ws) || !(await pool.query("SELECT 1 FROM memberships WHERE user_id=? AND workspace_id=? AND role='owner'", [userId, ws])).rowCount) return reply(403, {error: 'Forbidden'});
  if (!part && method === 'GET') {
    const monday = mondayOf(isoDate(query.get('week')) ? query.get('week') : today()), days = weekDays(monday);
    const crew = (await pool.query('SELECT id, name, color, partner_id, active FROM crews WHERE workspace_id=? ORDER BY active DESC, name', [ws])).rows.map(c => ({...c, active: !!c.active}));
    const cells = (await pool.query("SELECT crew_id, DATE_FORMAT(date,'%Y-%m-%d') AS date, order_id, note FROM crew_days WHERE workspace_id=? AND date BETWEEN ? AND ?", [ws, days[0], days[6]])).rows;
    const orders = (await pool.query("SELECT id, number, title, status, address, DATE_FORMAT(start_date,'%Y-%m-%d') AS start_date, DATE_FORMAT(end_date,'%Y-%m-%d') AS end_date FROM pv_orders WHERE workspace_id=? AND status NOT IN ('cancelled') ORDER BY number", [ws])).rows;
    const from = addDays(monday, -7);
    const all = (await pool.query("SELECT crew_id, DATE_FORMAT(date,'%Y-%m-%d') AS date, order_id FROM crew_days WHERE workspace_id=? AND order_id IS NOT NULL", [ws])).rows;
    return reply(200, {monday, week: isoWeek(monday), days, today: today(), crew, cells, orders: orders.filter(o => o.status !== 'accepted' || cells.some(c => c.order_id === o.id)),
      utilisation: utilisation(crew.filter(c => c.active), cells, days), planned: orderDays(all), gantt: {from, weeks: 8, bars: gantt(orders, from, 8)}, colors: COLORS});
  }
  if (part === 'crew' && !id && method === 'POST') {
    const c = await body();
    const name = typeof c?.name === 'string' ? c.name.trim() : '';
    if (!name || name.length > 120 || (c.color != null && !validColor(c.color)) || (c.partner_id && !uuid.test(c.partner_id))) return reply(422, {error: 'Invalid crew'});
    if (c.partner_id && !(await pool.query('SELECT 1 FROM partners WHERE workspace_id=? AND id=?', [ws, c.partner_id])).rowCount) return reply(422, {error: 'Invalid partner'});
    const newId = randomUUID(), count = Number((await pool.query('SELECT COUNT(*) AS n FROM crews WHERE workspace_id=?', [ws])).rows[0].n);
    await pool.query('INSERT INTO crews(workspace_id,id,name,color,partner_id) VALUES(?,?,?,?,?)', [ws, newId, name, c.color || COLORS[count % COLORS.length], c.partner_id || null]);
    return reply(201, {id: newId});
  }
  if (part === 'crew' && uuid.test(id || '') && method === 'PATCH') {
    const c = await body();
    const name = c?.name === undefined ? null : typeof c.name === 'string' && c.name.trim() && c.name.length <= 120 ? c.name.trim() : false;
    if (name === false || (c.color !== undefined && !validColor(c.color)) || (c.active !== undefined && typeof c.active !== 'boolean')) return reply(422, {error: 'Invalid crew'});
    const r = await pool.query('UPDATE crews SET name=COALESCE(?,name), color=COALESCE(?,color), active=COALESCE(?,active) WHERE workspace_id=? AND id=?', [name, c.color ?? null, c.active === undefined ? null : c.active ? 1 : 0, ws, id]);
    return r.rowCount ? reply(200, {ok: true}) : reply(404, {error: 'Not found'});
  }
  if (part === 'cell' && method === 'PUT') {
    const c = await body();
    if (!uuid.test(c?.crew_id || '') || !isoDate(c.date) || (c.order_id != null && !uuid.test(c.order_id)) || (c.note != null && (typeof c.note !== 'string' || c.note.length > 200))) return reply(422, {error: 'Invalid cell'});
    if (!(await pool.query('SELECT 1 FROM crews WHERE workspace_id=? AND id=?', [ws, c.crew_id])).rowCount) return reply(422, {error: 'Invalid crew'});
    if (c.order_id && !(await pool.query("SELECT 1 FROM pv_orders WHERE workspace_id=? AND id=? AND status<>'cancelled'", [ws, c.order_id])).rowCount) return reply(422, {error: 'Invalid order'});
    const note = c.note?.trim() || null;
    if (!c.order_id && !note) await pool.query('DELETE FROM crew_days WHERE workspace_id=? AND crew_id=? AND date=?', [ws, c.crew_id, c.date]);
    else await pool.query('INSERT INTO crew_days(workspace_id,crew_id,date,order_id,note) VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE order_id=VALUES(order_id), note=VALUES(note), updated_at=UTC_TIMESTAMP(3)', [ws, c.crew_id, c.date, c.order_id || null, note]);
    return reply(200, {ok: true});
  }
  if (part === 'copy-week' && method === 'POST') {
    // Copies a week onto the next one, only into empty days, so nothing already planned is overwritten.
    const c = await body();
    if (!isoDate(c?.from)) return reply(422, {error: 'Invalid week'});
    const from = mondayOf(c.from), to = addDays(from, 7);
    const r = await pool.query(`INSERT IGNORE INTO crew_days(workspace_id,crew_id,date,order_id,note)
      SELECT workspace_id, crew_id, DATE_ADD(date, INTERVAL 7 DAY), order_id, note FROM crew_days WHERE workspace_id=? AND date BETWEEN ? AND ?`, [ws, from, addDays(from, 6)]);
    return reply(200, {copied: r.rowCount, week: to});
  }
  return reply(405, {error: 'Method not allowed'});
}
