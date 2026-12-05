// NAOMIX Journey API on naomix.pro: the same contract as naomix.eu/fokus/api.php
// (so the Journey page works unchanged), stored in MySQL for the signed-in owner.
import {randomBytes} from 'node:crypto';
import {mkdir, writeFile, readFile, unlink, stat} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {join} from 'node:path';
import {proDataDir} from './paths.mjs';
import {ai, aiKey} from './journey-ai.mjs';
import {ics, company} from './journey-ext.mjs';
import {remind, pushSub, pushNext} from './journey-push.mjs';

export const TYPES = ['goal', 'task', 'habit', 'tx', 'review', 'note', 'focus', 'budget', 'quit', 'reward', 'event', 'track', 'plan', 'routine', 'ifthen', 'day', 'pref', 'growth', 'chat', 'invoice', 'doc'];
const LOGGED = new Set(['task', 'goal', 'doc', 'growth', 'invoice', 'tx', 'note', 'habit', 'quit', 'review', 'budget']);
const MIMES = {'application/pdf': Buffer.from('%PDF'), 'image/jpeg': Buffer.from([0xff, 0xd8, 0xff]), 'image/png': Buffer.from([0x89, 0x50, 0x4e, 0x47]), 'image/webp': Buffer.from('RIFF'), 'text/plain': Buffer.alloc(0)};
const EXT = {'application/pdf': '.pdf', 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'text/plain': '.txt'};
export const filesDir = () => join(proDataDir(), 'fokus_files');
const now = () => Math.floor(Date.now() / 1000);
const isDay = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

// Only plain JSON values; strings trimmed like the PHP version (4000 chars, 2000 keys, depth 8).
export function clean(v, depth = 0) {
  if (depth > 8) return null;
  if (typeof v === 'string') return [...v].slice(0, 4000).join('');
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'boolean' || v === null) return v;
  if (Array.isArray(v)) return v.slice(0, 2000).map(x => clean(x, depth + 1));
  if (typeof v === 'object') {
    const o = {};
    let n = 0;
    for (const [k, x] of Object.entries(v)) { if (++n > 2000) break; o[[...k].slice(0, 40).join('')] = clean(x, depth + 1); }
    return o;
  }
  return null;
}
const row = r => ({id: Number(r.id), type: r.type, data: JSON.parse(r.data), created: Number(r.created), updated: Number(r.updated)});
const fail = (message, status = 400) => Object.assign(new Error(message), {status, fokus: true});

async function readBody(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const c of req) { size += c.length; if (size > limit) throw fail(limit > 4e6 ? 'Датотеката е преголема.' : 'Премногу податоци.', 413); chunks.push(c); }
  return Buffer.concat(chunks);
}
async function logit(db, user, id, op) {
  const r = (await db.query('SELECT type, data FROM j_items WHERE id=? AND user_id=?', [id, user])).rows[0];
  if (!r || !LOGGED.has(r.type)) return;
  await db.query('INSERT INTO j_item_log(user_id,item_id,type,op,data,at) VALUES(?,?,?,?,?,?)', [user, id, r.type, op, r.data, now()]);
  if (Math.random() < 1 / 40) await db.query('DELETE FROM j_item_log WHERE user_id=? AND id < (SELECT m FROM (SELECT MIN(id) AS m FROM (SELECT id FROM j_item_log WHERE user_id=? ORDER BY id DESC LIMIT 600) t) x)', [user, user]);
}
const hlRows = async (db, user, since) => (await db.query('SELECT hid,d,s,note,at,cnt FROM j_hlog WHERE user_id=? AND upd > ? ORDER BY d', [user, since])).rows.map(r => [r.hid, r.d, r.s, r.note, r.at, Number(r.cnt)]);
const moodRows = async (db, user, since) => (await db.query('SELECT d,am,pm,st,en FROM j_mood WHERE user_id=? AND upd > ? ORDER BY d', [user, since])).rows.map(r => [r.d, r.am, r.pm, r.st, r.en]);

// Functions that live in PHP on naomix.eu and are not on naomix.pro yet answer clearly.
const NOT_YET = {
  cu: 'ClickUp уште не е пренесен на naomix.pro.', cu_key: 'ClickUp уште не е пренесен на naomix.pro.', cu_add: 'ClickUp уште не е пренесен на naomix.pro.', cu_done: 'ClickUp уште не е пренесен на naomix.pro.', cu_setup: 'ClickUp уште не е пренесен на naomix.pro.', cu_timer: 'ClickUp уште не е пренесен на naomix.pro.',
  report: 'Неделниот е-мејл уште не е пренесен на naomix.pro.', mailview: 'Неделниот е-мејл уште не е пренесен на naomix.pro.'
};

export async function fokus({req, res, url, method, userId, userName, pool, origin}) {
  const out = (data, status = 200) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(data));
  };
  try {
    const a = url.searchParams.get('a') || '';
    if (method === 'POST' && req.headers['x-nx'] !== '1') throw fail('Неважечко барање', 403);

    if (a === 'fput') {
      if (method !== 'POST') throw fail('Неважечко барање', 403);
      const mime = url.searchParams.get('mime') || '';
      if (!(mime in MIMES)) throw fail('Дозволено: PDF, JPG, PNG, WEBP, TXT.');
      const raw = await readBody(req, mime === 'application/pdf' ? 80e6 : 15e6);
      if (raw.length < 4) throw fail('Празна датотека.');
      if (MIMES[mime].length && !raw.subarray(0, MIMES[mime].length).equals(MIMES[mime])) throw fail('Содржината не одговара на типот.');
      await mkdir(filesDir(), {recursive: true, mode: 0o700});
      const id = randomBytes(12).toString('hex');
      await writeFile(join(filesDir(), id), raw, {mode: 0o600});
      await writeFile(join(filesDir(), id + '.m'), mime, {mode: 0o600});
      return out({id, size: raw.length, mime});
    }
    if (a === 'fget' || a === 'fdel') {
      const id = url.searchParams.get('id') || '';
      const file = join(filesDir(), id);
      if (!/^[a-f0-9]{24}$/.test(id) || !(await stat(file).catch(() => null))) throw fail('Нема таква датотека.', 404);
      if (a === 'fdel') {
        if (req.headers['x-nx'] !== '1') throw fail('Неважечко барање', 403);
        await unlink(file).catch(() => {}); await unlink(file + '.m').catch(() => {});
        return out({ok: true});
      }
      let mime = (await readFile(file + '.m', 'utf8').catch(() => '')).trim();
      if (!(mime in MIMES)) mime = 'application/octet-stream';
      const info = await stat(file);
      res.statusCode = 200;
      res.setHeader('Content-Type', mime);
      res.setHeader('Content-Length', info.size);
      res.setHeader('Content-Disposition', (url.searchParams.get('dl') ? 'attachment' : 'inline') + `; filename="naomix-${id}${EXT[mime] || ''}"`);
      res.setHeader('Cache-Control', 'private, max-age=86400');
      if (mime !== 'application/pdf') res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
      createReadStream(file).pipe(res);
      return;
    }

    let input = {};
    if (method === 'POST') {
      const raw = (await readBody(req, 3e6)).toString('utf8');
      try { input = raw ? JSON.parse(raw) : {}; } catch { input = {}; }
      if (!input || typeof input !== 'object') input = {};
    }
    const has = Object.keys(input).length > 0;
    const requirePost = () => { if (!has) throw fail('POST', 405); };
    const u = userId;

    if (a === 'cu' && method === 'GET') return out({ready: false, err: NOT_YET.cu}); // Journey shows this as 'not connected'
    if (a in NOT_YET) throw fail(NOT_YET[a], 501);
    switch (a) {
      case 'me': return out({name: userName || 'NAOMIX'});
      case 'ai_key': return out(await aiKey(pool, u, input, has));
      case 'ai': return out(await ai(pool, u, input, has));
      case 'ics': return out(await ics(pool, u, input, has, url.searchParams.get('fresh')));
      case 'remind': return out(await remind(pool, u, origin || process.env.APP_ORIGIN || 'https://naomix.pro'));
      case 'push_sub': return out(await pushSub(pool, u, input, req.headers['user-agent']));
      case 'push_next': return out(await pushNext(pool, u));
      case 'company': return out(await company(input, url.searchParams.get('q')));
      case 'lern': return out({days: {}, xp: 0, goal: 30});
      case 'ins': return out({rows: [], week: null});
      case 'all': {
        const since = Number(url.searchParams.get('since') || 0), t = now();
        if (since > 0) {
          const items = (await pool.query('SELECT * FROM j_items WHERE user_id=? AND updated > ? ORDER BY id', [u, since - 2])).rows.map(row);
          const del = (await pool.query("SELECT DISTINCT item_id FROM j_item_log WHERE user_id=? AND op IN ('del','gone') AND at > ?", [u, since - 2])).rows.map(r => Number(r.item_id));
          return out({items, deleted: del, hl: await hlRows(pool, u, since - 2), mood: await moodRows(pool, u, since - 2), now: t, delta: true});
        }
        const items = (await pool.query('SELECT * FROM j_items WHERE user_id=? ORDER BY id', [u])).rows.map(row);
        return out({items, hl: await hlRows(pool, u, 0), mood: await moodRows(pool, u, 0), now: t});
      }
      case 'hlog': {
        requirePost();
        const rows = Array.isArray(input.rows) ? input.rows.slice(0, 2000) : [input];
        let n = 0;
        await pool.transaction(async db => {
          for (const r of rows) {
            const hid = String(r?.hid ?? ''), d = String(r?.d ?? ''), s = String(r?.s ?? '');
            if (!/^[a-z0-9_]{1,24}$/i.test(hid) || !isDay(d) || !['c', 'x', 'p', ''].includes(s)) continue;
            const at = /^\d{2}:\d{2}$/.test(String(r.at ?? '')) ? r.at : '';
            await db.query('INSERT INTO j_hlog(user_id,hid,d,s,note,at,upd,cnt) VALUES(?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE s=VALUES(s),note=VALUES(note),at=VALUES(at),upd=VALUES(upd),cnt=VALUES(cnt)',
              [u, hid, d, s, [...String(r.n ?? '')].slice(0, 300).join(''), at, now(), Math.max(0, Math.min(99, parseInt(r.k ?? 0, 10) || 0))]);
            n++;
          }
        });
        return out({ok: true, n});
      }
      case 'mood': {
        requirePost();
        const d = String(input.d ?? ''), k = String(input.k ?? '');
        if (!isDay(d) || !['am', 'pm', 'st', 'en'].includes(k)) throw fail('Неважечко.');
        const v = input.v === null || input.v === '' || input.v === undefined ? null : Math.max(1, Math.min(10, parseInt(input.v, 10) || 1));
        await pool.query('INSERT IGNORE INTO j_mood(user_id,d,upd) VALUES(?,?,?)', [u, d, now()]);
        await pool.query(`UPDATE j_mood SET ${k}=?, upd=? WHERE user_id=? AND d=?`, [v, now(), u, d]);
        return out({ok: true});
      }
      case 'ppatch': {
        requirePost();
        const r = (await pool.query("SELECT * FROM j_items WHERE id=? AND user_id=? AND type='pref'", [Number(input.id) || 0, u])).rows[0];
        if (!r) throw fail('Не е најдено.', 404);
        const data = JSON.parse(r.data) || {};
        const okPath = p => Array.isArray(p) && p.length > 0 && p.length <= 6 && p.every(k => typeof k === 'string' || Number.isInteger(k));
        for (const p of Array.isArray(input.del) ? input.del : []) {
          if (!okPath(p)) continue;
          let ref = data; const path = [...p]; const last = path.pop(); let ok = true;
          for (const k of path) { if (ref == null || typeof ref !== 'object' || !(k in ref)) { ok = false; break; } ref = ref[k]; }
          if (ok && ref && typeof ref === 'object') { if (Array.isArray(ref) && Number.isInteger(last)) delete ref[last]; else delete ref[last]; }
        }
        for (const e of Array.isArray(input.set) ? input.set : []) {
          const p = Array.isArray(e) ? e[0] : null;
          if (!okPath(p)) continue;
          let ref = data; const path = [...p]; const last = path.pop();
          for (const k of path) { if (ref[k] == null || typeof ref[k] !== 'object') ref[k] = {}; ref = ref[k]; }
          ref[last] = clean(e[1] ?? null, 1);
        }
        const json = JSON.stringify(data);
        if (Buffer.byteLength(json) > 200000) throw fail('Ставката е преголема.');
        await pool.query('UPDATE j_items SET data=?, updated=? WHERE id=?', [json, now(), r.id]);
        return out({item: row((await pool.query('SELECT * FROM j_items WHERE id=?', [r.id])).rows[0])});
      }
      case 'stat': {
        requirePost();
        const d = String(input.date ?? '');
        if (!isDay(d)) throw fail('Датум?');
        const j = JSON.stringify(clean(input.data ?? {}));
        if (Buffer.byteLength(j) > 8000) throw fail('Преголемо.');
        await pool.query('INSERT INTO j_stats(user_id,date,data,updated) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE data=VALUES(data),updated=VALUES(updated)', [u, d, j, now()]);
        return out({ok: true});
      }
      case 'stats': {
        const f = url.searchParams.get('from');
        const from = isDay(f) ? f : new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
        const rows = (await pool.query('SELECT date,data FROM j_stats WHERE user_id=? AND date >= ? ORDER BY date', [u, from])).rows;
        return out({rows: rows.map(r => ({date: r.date, d: JSON.parse(r.data)}))});
      }
      case 'hist': {
        const rows = (await pool.query("SELECT id,item_id,type,op,data,at FROM j_item_log WHERE user_id=? AND op IN ('del','upd') ORDER BY id DESC LIMIT 60", [u])).rows;
        return out({rows: rows.map(r => ({id: Number(r.id), item: Number(r.item_id), type: r.type, op: r.op, data: JSON.parse(r.data), at: Number(r.at)}))});
      }
      case 'restore': {
        requirePost();
        const r = (await pool.query('SELECT * FROM j_item_log WHERE id=? AND user_id=?', [Number(input.id) || 0, u])).rows[0];
        if (!r) throw fail('Нема таков запис.', 404);
        let id;
        if ((await pool.query('SELECT 1 FROM j_items WHERE id=? AND user_id=?', [r.item_id, u])).rowCount) {
          await logit(pool, u, r.item_id, 'upd');
          await pool.query('UPDATE j_items SET data=?, updated=? WHERE id=?', [r.data, now(), r.item_id]);
          id = r.item_id;
        } else {
          id = (await pool.query('INSERT INTO j_items(user_id,type,data,created,updated) VALUES(?,?,?,?,?)', [u, r.type, r.data, now(), now()])).insertId;
        }
        return out({item: row((await pool.query('SELECT * FROM j_items WHERE id=?', [id])).rows[0])});
      }
      case 'save': {
        requirePost();
        const t = String(input.type ?? '');
        if (!TYPES.includes(t)) throw fail('Непознат тип.');
        const data = clean(input.data ?? {});
        if (!data || typeof data !== 'object') throw fail('Неважечки податоци.');
        const json = JSON.stringify(data);
        if (Buffer.byteLength(json) > 200000) throw fail('Ставката е преголема.');
        let id = Number(input.id) || 0;
        const t0 = now();
        if (id) {
          if (LOGGED.has(t)) {
            const last = (await pool.query("SELECT at FROM j_item_log WHERE user_id=? AND item_id=? AND op='upd' ORDER BY id DESC LIMIT 1", [u, id])).rows[0];
            if (!last || Number(last.at) < t0 - 600) await logit(pool, u, id, 'upd');
          }
          const r = await pool.query('UPDATE j_items SET data=?, updated=? WHERE id=? AND user_id=? AND type=?', [json, t0, id, u, t]);
          if (!r.rowCount) throw fail('Не е најдено.', 404);
        } else {
          if (Number((await pool.query('SELECT COUNT(*) AS n FROM j_items WHERE user_id=?', [u])).rows[0].n) > 50000) throw fail('Премногу ставки.');
          id = (await pool.query('INSERT INTO j_items(user_id,type,data,created,updated) VALUES(?,?,?,?,?)', [u, t, json, t0, t0])).insertId;
        }
        return out({item: row((await pool.query('SELECT * FROM j_items WHERE id=?', [id])).rows[0])});
      }
      case 'del': {
        requirePost();
        const id = Number(input.id) || 0;
        await logit(pool, u, id, 'del');
        await pool.query("INSERT INTO j_item_log(user_id,item_id,type,op,data,at) VALUES(?,?,'-','gone','{}',?)", [u, id, now()]);
        await pool.query('DELETE FROM j_items WHERE id=? AND user_id=?', [id, u]);
        return out({ok: true});
      }
      case 'import': {
        requirePost();
        if (!Array.isArray(input.items)) throw fail('Неважечка датотека.');
        const n = await replaceItems(pool, u, input.items.map(it => ({...it, created: Number(it?.created) || now(), updated: now()})));
        return out({ok: true, count: n});
      }
    }
    throw fail('Непознато барање', 404);
  } catch (error) {
    if (!error.status) console.error(error);
    out({error: error.status ? error.message : 'Грешка на серверот'}, error.status || 500);
  }
}

// Replaces all items of a user, keeping the old ids when they are free so links
// between items (task → goal) still work. Used by "Извоз/Увоз" and by the data transfer.
export async function replaceItems(pool, user, list) {
  let n = 0;
  await pool.transaction(async db => {
    await db.query('DELETE FROM j_items WHERE user_id=?', [user]);
    for (const it of list) {
      if (!it || typeof it !== 'object' || !TYPES.includes(it.type)) continue;
      let id = Number(it.id) || null;
      if (id && (await db.query('SELECT 1 FROM j_items WHERE id=?', [id])).rowCount) id = null;
      await db.query('INSERT INTO j_items(id,user_id,type,data,created,updated) VALUES(?,?,?,?,?,?)', [id, user, it.type, JSON.stringify(clean(typeof it.data === 'string' ? JSON.parse(it.data) : it.data ?? {})), Number(it.created) || now(), Number(it.updated) || now()]);
      if (++n > 50000) break;
    }
  });
  return n;
}
