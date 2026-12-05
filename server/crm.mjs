// /api/v1/workspaces/:ws/crm: communication history, follow-ups, conversion and message templates. Owner only.
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {followUps, funnel, validActivity} from '../lib/crm.mjs';

const route = /^\/api\/v1\/workspaces\/([^/]+)\/crm(?:\/([^/]+))?$/;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const today = () => new Date().toLocaleDateString('sv-SE', {timeZone: 'Europe/Berlin'});
let templates;
const loadTemplates = async () => templates ||= JSON.parse(await readFile(new URL('../content/crm-templates.json', import.meta.url), 'utf8'));

export async function crm({path, method, userId, pool, body, send, query}) {
  const m = route.exec(path);
  if (!m) return false;
  const reply = (status, data) => { send(status, data); return true; };
  const [, ws, id] = m;
  if (!uuid.test(ws) || !(await pool.query("SELECT 1 FROM memberships WHERE user_id=? AND workspace_id=? AND role='owner'", [userId, ws])).rowCount) return reply(403, {error: 'Forbidden'});
  const t = /^\d{4}-\d{2}-\d{2}$/.test(query.get('date') || '') ? query.get('date') : today();
  if (!id && method === 'GET') {
    const activities = (await pool.query("SELECT id, record_id, party, channel, DATE_FORMAT(date,'%Y-%m-%d') AS date, summary, DATE_FORMAT(follow_up,'%Y-%m-%d') AS follow_up, done FROM crm_activities WHERE workspace_id=? ORDER BY date DESC, created_at DESC LIMIT 300", [ws])).rows.map(a => ({...a, done: !!a.done}));
    const records = (await pool.query("SELECT id, kind, title, status FROM records WHERE workspace_id=? AND kind IN ('lead','company','contact') ORDER BY title", [ws])).rows;
    const quotes = (await pool.query("SELECT status FROM billing_docs WHERE workspace_id=? AND kind='quote'", [ws])).rows;
    const open = (await pool.query("SELECT id, record_id, party, channel, DATE_FORMAT(date,'%Y-%m-%d') AS date, summary, DATE_FORMAT(follow_up,'%Y-%m-%d') AS follow_up, done FROM crm_activities WHERE workspace_id=? AND done=0 AND follow_up IS NOT NULL", [ws])).rows;
    return reply(200, {today: t, activities, records, followUps: followUps(open, t), funnel: funnel({leads: records.filter(r => r.kind === 'lead'), quotes}), templates: await loadTemplates()});
  }
  if (!id && method === 'POST') {
    const a = await body();
    if (!validActivity(a)) return reply(422, {error: 'Invalid activity'});
    if (a.record_id && !(await pool.query("SELECT 1 FROM records WHERE workspace_id=? AND id=? AND kind IN ('lead','company','contact')", [ws, a.record_id])).rowCount) return reply(422, {error: 'Invalid record'});
    const newId = randomUUID();
    await pool.query('INSERT INTO crm_activities(workspace_id,id,record_id,party,channel,date,summary,follow_up) VALUES(?,?,?,?,?,?,?,?)', [ws, newId, a.record_id || null, a.party.trim(), a.channel, a.date, a.summary.trim(), a.follow_up || null]);
    return reply(201, {id: newId});
  }
  if (!uuid.test(id || '')) return reply(404, {error: 'Not found'});
  if (method === 'PATCH') {
    const a = await body();
    if (typeof a?.done !== 'boolean' && !(a?.follow_up === null || /^\d{4}-\d{2}-\d{2}$/.test(a?.follow_up ?? ''))) return reply(422, {error: 'Invalid change'});
    if (typeof a.done === 'boolean') await pool.query('UPDATE crm_activities SET done=? WHERE workspace_id=? AND id=?', [a.done ? 1 : 0, ws, id]);
    if ('follow_up' in a) await pool.query('UPDATE crm_activities SET follow_up=?, done=0 WHERE workspace_id=? AND id=?', [a.follow_up, ws, id]);
    return reply(200, {ok: true});
  }
  if (method === 'DELETE') { await pool.query('DELETE FROM crm_activities WHERE workspace_id=? AND id=?', [ws, id]); return reply(200, {ok: true}); }
  return reply(405, {error: 'Method not allowed'});
}
