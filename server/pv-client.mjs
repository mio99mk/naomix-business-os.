// The client's (Auftraggeber's) view of one PV order through its private link:
// progress, photos, messages and the Abnahme signature. No prices, notes or contact data.
// The 40-character random key in the link is the access; renewing or switching it off ends it.
import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';
import {join} from 'node:path';
import {canMove, checklist, statuses} from '../lib/pv.mjs';
import {photoDir} from './pv.mjs';

const route = /^\/api\/v1\/client\/([a-f0-9]{40})(?:\/(.*))?$/;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const optText = (v, max) => v == null || v === '' || (typeof v === 'string' && v.length <= max && !v.includes('\0'));

export async function pvClient({path, method, req, res, pool, send, readJson}) {
  const m = route.exec(path);
  if (!m) return path.startsWith('/api/v1/client/') ? (send(404, {error: 'Dieser Link ist nicht mehr gültig.'}), true) : false;
  const reply = (status, data) => { send(status, data); return true; };
  const order = (await pool.query("SELECT workspace_id, id, number, title, address, status, DATE_FORMAT(start_date,'%Y-%m-%d') AS start_date FROM pv_orders WHERE client_token=?", [m[1]])).rows[0];
  if (!order) return reply(404, {error: 'Dieser Link ist nicht mehr gültig.'});
  const {workspace_id: ws, id} = order;
  const parts = (m[2] || '').split('/').filter(Boolean);
  const counts = async () => Object.fromEntries((await pool.query('SELECT step, COUNT(*) AS n FROM pv_photos WHERE workspace_id=? AND order_id=? GROUP BY step', [ws, id])).rows.map(r => [r.step, Number(r.n)]));

  if (!parts.length && method === 'GET') {
    const c = await counts();
    const photos = (await pool.query('SELECT id, step FROM pv_photos WHERE workspace_id=? AND order_id=? ORDER BY created_at', [ws, id])).rows;
    const messages = (await pool.query('SELECT role, author, body, created_at FROM pv_messages WHERE workspace_id=? AND order_id=? ORDER BY created_at, id', [ws, id])).rows;
    const acceptance = (await pool.query('SELECT signer, place, defects, signed_at FROM pv_acceptance WHERE workspace_id=? AND order_id=?', [ws, id])).rows[0] || null;
    const missing = canMove('ac_done', 'accepted', c, true).missing;
    return reply(200, {number: order.number, title: order.title, address: order.address, start_date: order.start_date, status: order.status,
      statusName: statuses.find(s => s[0] === order.status)?.[1] || order.status, statuses: statuses.map(s => [s[0], s[1]]),
      steps: checklist.map(s => ({step: s.step, de: s.de, done: (c[s.step] || 0) > 0})), photos, messages, acceptance,
      canSign: !acceptance && !missing.length && order.status !== 'cancelled'});
  }
  if (parts[0] === 'photos' && uuid.test(parts[1] || '') && method === 'GET') {
    const photo = (await pool.query('SELECT mime FROM pv_photos WHERE workspace_id=? AND order_id=? AND id=?', [ws, id, parts[1]])).rows[0];
    const file = join(photoDir(), ws, id, parts[1]);
    const info = photo && await stat(file).catch(() => null);
    if (!info) return reply(404, {error: 'Nicht gefunden'});
    res.statusCode = 200;
    res.setHeader('Content-Type', photo.mime);
    res.setHeader('Content-Length', info.size);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    createReadStream(file).pipe(res);
    return true;
  }
  if (parts[0] === 'messages' && method === 'POST') {
    const input = await readJson(req, 8192);
    const body = typeof input?.body === 'string' ? input.body.trim() : '';
    const author = typeof input?.author === 'string' ? input.author.trim() : '';
    if (!body || body.length > 2000 || body.includes('\0') || !author || author.length > 120) return reply(422, {error: 'Bitte Name und Nachricht eintragen.'});
    const recent = Number((await pool.query("SELECT COUNT(*) AS n FROM pv_messages WHERE workspace_id=? AND order_id=? AND role='client' AND created_at > DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 1 HOUR)", [ws, id])).rows[0].n);
    if (recent >= 30) return reply(429, {error: 'Zu viele Nachrichten. Bitte später erneut.'});
    await pool.query("INSERT INTO pv_messages(workspace_id,order_id,role,author,body) VALUES(?,?,'client',?,?)", [ws, id, author, body]);
    return reply(201, {ok: true});
  }
  if (parts[0] === 'sign' && method === 'POST') {
    const a = await readJson(req, 1024 * 1024);
    if (typeof a?.signer !== 'string' || !a.signer.trim() || a.signer.length > 200 || !optText(a.place, 200) || !optText(a.defects, 5000)
      || typeof a.signature !== 'string' || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(a.signature) || a.signature.length > 700000) return reply(422, {error: 'Bitte Name und Unterschrift eintragen.'});
    if ((await pool.query('SELECT 1 FROM pv_acceptance WHERE workspace_id=? AND order_id=?', [ws, id])).rowCount) return reply(409, {error: 'Dieses Projekt ist bereits abgenommen.'});
    if (canMove('ac_done', 'accepted', await counts(), true).missing.length || order.status === 'cancelled') return reply(409, {error: 'Die Abnahme ist noch nicht möglich: Es fehlen Fotos der Montage.'});
    await pool.transaction(async db => {
      await db.query('INSERT INTO pv_acceptance(workspace_id,order_id,signer,place,defects,signature) VALUES(?,?,?,?,?,?)', [ws, id, a.signer.trim(), a.place?.trim() || null, a.defects?.trim() || null, a.signature]);
      await db.query("UPDATE pv_orders SET status='accepted',version=version+1 WHERE workspace_id=? AND id=?", [ws, id]);
      await db.query("INSERT INTO audit_logs(workspace_id,record_id,action) VALUES(?,?,'pv.accepted.client')", [ws, id]);
    });
    return reply(200, {ok: true});
  }
  return reply(405, {error: 'Nicht erlaubt'});
}
