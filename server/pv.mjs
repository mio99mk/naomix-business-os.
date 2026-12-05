// /api/v1/workspaces/:workspace/pv/*: PV montage orders with photo checklist,
// status gates, time log and Abnahme with signature.
import {randomUUID} from 'node:crypto';
import {mkdir, rename, rm, stat} from 'node:fs/promises';
import {createReadStream, createWriteStream} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {importMontage} from './pv-import.mjs';
import {checklist, canMove, timeTotals} from '../lib/pv.mjs';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const route = /^\/api\/v1\/workspaces\/([^/]+)\/pv(?:\/(.*))?$/;
export const photoDir = () => process.env.PV_DIR || join(homedir(), 'naomix-pro-data', 'pv');
const photoLimit = 15 * 1024 * 1024;
const steps = new Set(checklist.map(c => c.step));
const fail = (status, message) => Object.assign(new Error(message), {status});
const isoDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v;
const optText = (v, max) => v == null || v === '' || (typeof v === 'string' && v.length <= max && !v.includes('\0'));
const nul = v => (v === '' || v == null ? null : typeof v === 'string' ? v.trim() : v);
const decimal = v => v == null || v === '' || (typeof v === 'string' || typeof v === 'number') && /^\d{1,9}(\.\d{1,2})?$/.test(String(v));
const columns = "id,number,title,client,contact,address,CAST(kwp AS CHAR) AS kwp,modules,inverter,roof,model,status,DATE_FORMAT(start_date,'%Y-%m-%d') AS start_date,DATE_FORMAT(end_date,'%Y-%m-%d') AS end_date,CAST(price AS CHAR) AS price,notes,partner_id,needs_ac,needs_language,version,created_at";
const fields = ['title', 'client', 'contact', 'address', 'kwp', 'modules', 'inverter', 'roof', 'model', 'start_date', 'end_date', 'price', 'notes', 'needs_ac', 'needs_language'];

function validOrder(o) {
  return typeof o?.title === 'string' && o.title.trim() && o.title.length <= 200
    && optText(o.client, 200) && optText(o.contact, 200) && optText(o.address, 300) && optText(o.inverter, 200) && optText(o.notes, 5000)
    && ['', null, undefined, 'tile', 'flat', 'metal', 'other'].includes(o.roof) && ['brokerage', 'subcontract', 'direct', undefined].includes(o.model)
    && decimal(o.kwp) && decimal(o.price) && (o.modules == null || o.modules === '' || (Number.isInteger(Number(o.modules)) && Number(o.modules) > 0 && Number(o.modules) < 100000))
    && (o.start_date == null || o.start_date === '' || isoDate(o.start_date)) && (o.end_date == null || o.end_date === '' || isoDate(o.end_date))
    && !(o.start_date && o.end_date && o.start_date > o.end_date)
    && [undefined, null, '', 'de', 'en', 'sk'].includes(o.needs_language);
}
const values = o => fields.map(f => f === 'needs_ac' ? (o.needs_ac === true || o.needs_ac === 'on' || o.needs_ac === 1 ? 1 : 0) : f === 'modules' ? (o.modules === '' || o.modules == null ? null : Number(o.modules)) : f === 'model' ? (o.model || 'subcontract') : nul(o[f]));

async function photoCounts(pool, workspace, id) {
  const rows = (await pool.query('SELECT step, COUNT(*) AS n FROM pv_photos WHERE workspace_id=? AND order_id=? GROUP BY step', [workspace, id])).rows;
  return Object.fromEntries(rows.map(r => [r.step, Number(r.n)]));
}

export async function pv({path, method, req, res, userId, pool, body, send}) {
  const match = route.exec(path);
  if (!match) return false;
  const reply = (status, data) => { send(status, data); return true; };
  const [, workspace, rest = ''] = match;
  if (!uuid.test(workspace)) return reply(404, {error: 'Not found'});
  if (!(await pool.query("SELECT 1 FROM memberships WHERE user_id=? AND workspace_id=? AND role='owner'", [userId, workspace])).rowCount) return reply(403, {error: 'Forbidden'});
  const parts = rest ? rest.split('/') : [];
  const id = parts[0];

  if (!id && method === 'GET') {
    const orders = (await pool.query(`SELECT ${columns} FROM pv_orders WHERE workspace_id=? ORDER BY FIELD(status,'montage','planned','dc_done','ac_done','accepted','cancelled'), start_date IS NULL, start_date, created_at DESC`, [workspace])).rows;
    const photos = (await pool.query('SELECT order_id, step, COUNT(*) AS n FROM pv_photos WHERE workspace_id=? GROUP BY order_id, step', [workspace])).rows;
    const time = (await pool.query('SELECT order_id, kind, minutes, people FROM pv_time WHERE workspace_id=?', [workspace])).rows;
    const signed = new Set((await pool.query('SELECT order_id FROM pv_acceptance WHERE workspace_id=?', [workspace])).rows.map(r => r.order_id));
    return reply(200, orders.map(o => {
      const counts = Object.fromEntries(photos.filter(p => p.order_id === o.id).map(p => [p.step, Number(p.n)]));
      return {...o, photos: counts, photoSteps: checklist.filter(c => counts[c.step]).length, totals: timeTotals(time.filter(t => t.order_id === o.id)), accepted: signed.has(o.id)};
    }));
  }
  if (!id && method === 'POST') {
    const input = await body();
    if (!validOrder(input)) return reply(422, {error: 'Invalid order'});
    const newId = randomUUID();
    await pool.transaction(async db => {
      const year = new Date().getUTCFullYear();
      const n = Number((await db.query("SELECT COUNT(*) AS n FROM pv_orders WHERE workspace_id=? AND number LIKE ? FOR UPDATE", [workspace, `PV-${year}-%`])).rows[0].n) + 1;
      await db.query(`INSERT INTO pv_orders(workspace_id,id,number,${fields}) VALUES(?,?,?,${fields.map(() => '?')})`, [workspace, newId, `PV-${year}-${String(n).padStart(3, '0')}`, ...values(input)]);
      await db.query("INSERT INTO audit_logs(workspace_id,user_id,record_id,action) VALUES(?,?,?,'pv.create')", [workspace, userId, newId]);
    });
    return reply(201, (await pool.query(`SELECT ${columns} FROM pv_orders WHERE workspace_id=? AND id=?`, [workspace, newId])).rows[0]);
  }
  if (id === 'import-montage' && method === 'POST') {
    const input = await body();
    if (input?.confirm !== true) return reply(422, {error: 'confirm required'});
    try { return reply(200, {ok: true, counts: await importMontage(pool, workspace, userId)}); }
    catch (e) { if (e.status) return reply(e.status, {error: e.message}); throw e; }
  }
  if (!uuid.test(id || '')) return reply(404, {error: 'Not found'});
  const order = (await pool.query(`SELECT ${columns} FROM pv_orders WHERE workspace_id=? AND id=?`, [workspace, id])).rows[0];
  if (!order) return reply(404, {error: 'Not found'});
  const sub = parts[1];

  if (!sub && method === 'GET') {
    const photos = (await pool.query('SELECT id,step,file_name,bytes,created_at FROM pv_photos WHERE workspace_id=? AND order_id=? ORDER BY created_at', [workspace, id])).rows;
    const time = (await pool.query("SELECT id,DATE_FORMAT(date,'%Y-%m-%d') AS date,kind,minutes,people,note FROM pv_time WHERE workspace_id=? AND order_id=? ORDER BY date,id", [workspace, id])).rows;
    const acceptance = (await pool.query('SELECT signer,place,defects,signature,signed_at FROM pv_acceptance WHERE workspace_id=? AND order_id=?', [workspace, id])).rows[0] || null;
    const partnerName = order.partner_id ? (await pool.query('SELECT name FROM partners WHERE workspace_id=? AND id=?', [workspace, order.partner_id])).rows[0]?.name || null : null;
    const token = (await pool.query('SELECT client_token FROM pv_orders WHERE workspace_id=? AND id=?', [workspace, id])).rows[0].client_token;
    return reply(200, {...order, partnerName, photoList: photos, time, totals: timeTotals(time), acceptance, checklist, clientToken: token});
  }
  if (!sub && method === 'PUT') {
    const input = await body();
    if (!validOrder(input) || !Number.isInteger(input.version)) return reply(422, {error: 'Invalid order'});
    const r = await pool.query(`UPDATE pv_orders SET ${fields.map(f => f + '=?')},version=version+1 WHERE workspace_id=? AND id=? AND version=?`, [...values(input), workspace, id, input.version]);
    return r.rowCount ? reply(200, {ok: true}) : reply(409, {error: 'Changed elsewhere'});
  }
  if (!sub && method === 'DELETE') {
    await pool.query('DELETE FROM pv_orders WHERE workspace_id=? AND id=?', [workspace, id]);
    await rm(join(photoDir(), workspace, id), {recursive: true, force: true});
    await pool.query("INSERT INTO audit_logs(workspace_id,user_id,record_id,action) VALUES(?,?,?,'pv.delete')", [workspace, userId, id]);
    return reply(200, {ok: true});
  }
  if (sub === 'messages' && method === 'GET') {
    return reply(200, (await pool.query('SELECT id, role, author, body, created_at FROM pv_messages WHERE workspace_id=? AND order_id=? ORDER BY created_at, id', [workspace, id])).rows.map(m => ({...m, id: Number(m.id)})));
  }
  if (sub === 'messages' && method === 'POST') {
    const input = await body();
    const text = typeof input?.body === 'string' ? input.body.trim() : '';
    if (!text || text.length > 2000 || text.includes('\0')) return reply(422, {error: 'Invalid message'});
    const role = input.role === 'fitter' ? 'fitter' : 'office';
    const author = typeof input.author === 'string' && input.author.trim() ? input.author.trim().slice(0, 120) : 'NAOMIX';
    await pool.query('INSERT INTO pv_messages(workspace_id,order_id,role,author,body) VALUES(?,?,?,?,?)', [workspace, id, role, author, text]);
    return reply(201, {ok: true});
  }
  if (sub === 'link' && method === 'POST') {
    // The private address for the client: renewing it closes the old one, off closes it.
    const input = await body();
    const current = (await pool.query('SELECT client_token FROM pv_orders WHERE workspace_id=? AND id=?', [workspace, id])).rows[0].client_token;
    let token = current;
    if (input?.off === true) token = null;
    else if (!current || input?.renew === true) token = randomBytes(20).toString('hex');
    await pool.query('UPDATE pv_orders SET client_token=? WHERE workspace_id=? AND id=?', [token, workspace, id]);
    await pool.query('INSERT INTO audit_logs(workspace_id,user_id,record_id,action) VALUES(?,?,?,?)', [workspace, userId, id, token ? 'pv.link' : 'pv.link.off']);
    return reply(200, {token});
  }
  if (sub === 'status' && method === 'POST') {
    const input = await body();
    const accepted = (await pool.query('SELECT 1 FROM pv_acceptance WHERE workspace_id=? AND order_id=?', [workspace, id])).rowCount > 0;
    const check = canMove(order.status, input?.status, await photoCounts(pool, workspace, id), accepted);
    if (!check.ok) return reply(422, {error: check.reason, missing: check.missing});
    await pool.query('UPDATE pv_orders SET status=?,version=version+1 WHERE workspace_id=? AND id=?', [input.status, workspace, id]);
    await pool.query('INSERT INTO audit_logs(workspace_id,user_id,record_id,action) VALUES(?,?,?,?)', [workspace, userId, id, 'pv.status.' + input.status]);
    return reply(200, {ok: true, status: input.status});
  }
  if (sub === 'photos') {
    const pid = parts[2];
    if (!pid && method === 'POST') {
      const step = String(req.headers['x-step'] || '');
      const type = String(req.headers['content-type'] || '');
      if (!steps.has(step)) return reply(422, {error: 'Unknown checklist step'});
      if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(type)) throw fail(415, 'Images only');
      const size = Number(req.headers['content-length'] || 0);
      if (!size || size > photoLimit) throw fail(413, 'Photo must be up to 15 MB');
      const photoId = randomUUID(), dir = join(photoDir(), workspace, id), file = join(dir, photoId);
      await mkdir(dir, {recursive: true, mode: 0o700});
      let written = 0;
      await new Promise((resolve, reject) => {
        const out = createWriteStream(file + '.upload', {mode: 0o600});
        req.on('data', c => { written += c.length; if (written > photoLimit) { req.destroy(); out.destroy(); reject(fail(413, 'Too large')); } });
        req.pipe(out); out.on('finish', resolve); out.on('error', reject); req.on('error', reject);
      });
      await rename(file + '.upload', file);
      const name = decodeURIComponent(String(req.headers['x-file-name'] || 'photo')).replace(/[\p{Cc}/\\]/gu, '').slice(0, 200) || 'photo';
      await pool.query('INSERT INTO pv_photos(workspace_id,id,order_id,step,file_name,mime,bytes,uploaded_by) VALUES(?,?,?,?,?,?,?,?)', [workspace, photoId, id, step, name, type, written, userId]);
      return reply(201, {id: photoId, step});
    }
    if (uuid.test(pid || '')) {
      const photo = (await pool.query('SELECT mime FROM pv_photos WHERE workspace_id=? AND order_id=? AND id=?', [workspace, id, pid])).rows[0];
      if (!photo) return reply(404, {error: 'Not found'});
      const file = join(photoDir(), workspace, id, pid);
      if (method === 'GET') {
        const info = await stat(file).catch(() => null);
        if (!info) return reply(404, {error: 'File missing'});
        res.statusCode = 200;
        res.setHeader('Content-Type', photo.mime);
        res.setHeader('Content-Length', info.size);
        res.setHeader('Cache-Control', 'private, max-age=86400');
        createReadStream(file).pipe(res);
        return true;
      }
      if (method === 'DELETE') {
        await pool.query('DELETE FROM pv_photos WHERE workspace_id=? AND order_id=? AND id=?', [workspace, id, pid]);
        await rm(file, {force: true});
        return reply(200, {ok: true});
      }
    }
  }
  if (sub === 'time') {
    if (!parts[2] && method === 'POST') {
      const t = await body();
      if (!isoDate(t?.date) || !['work', 'travel', 'break'].includes(t.kind) || !Number.isInteger(t.minutes) || t.minutes < 1 || t.minutes > 1440 || !Number.isInteger(t.people ?? 1) || (t.people ?? 1) < 1 || (t.people ?? 1) > 50 || !optText(t.note, 300)) return reply(422, {error: 'Invalid time entry'});
      await pool.query('INSERT INTO pv_time(workspace_id,order_id,date,kind,minutes,people,note) VALUES(?,?,?,?,?,?,?)', [workspace, id, t.date, t.kind, t.minutes, t.people ?? 1, nul(t.note)]);
      return reply(201, {ok: true});
    }
    if (/^\d+$/.test(parts[2] || '') && method === 'DELETE') {
      await pool.query('DELETE FROM pv_time WHERE workspace_id=? AND order_id=? AND id=?', [workspace, id, Number(parts[2])]);
      return reply(200, {ok: true});
    }
  }
  if (sub === 'acceptance' && method === 'PUT') {
    const a = await body(1024 * 1024);
    if (typeof a?.signer !== 'string' || !a.signer.trim() || a.signer.length > 200 || !optText(a.place, 200) || !optText(a.defects, 5000)
      || typeof a.signature !== 'string' || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(a.signature) || a.signature.length > 700000) return reply(422, {error: 'Invalid acceptance'});
    const missing = canMove('ac_done', 'accepted', await photoCounts(pool, workspace, id), true).missing;
    if (missing.length) return reply(422, {error: 'photos', missing});
    await pool.transaction(async db => {
      await db.query('INSERT INTO pv_acceptance(workspace_id,order_id,signer,place,defects,signature) VALUES(?,?,?,?,?,?) ON DUPLICATE KEY UPDATE signer=VALUES(signer),place=VALUES(place),defects=VALUES(defects),signature=VALUES(signature),signed_at=UTC_TIMESTAMP(3)', [workspace, id, a.signer.trim(), nul(a.place), nul(a.defects), a.signature]);
      await db.query("UPDATE pv_orders SET status='accepted',version=version+1 WHERE workspace_id=? AND id=?", [workspace, id]);
      await db.query("INSERT INTO audit_logs(workspace_id,user_id,record_id,action) VALUES(?,?,?,'pv.accepted')", [workspace, userId, id]);
    });
    return reply(200, {ok: true});
  }
  return reply(405, {error: 'Unsupported method'});
}
