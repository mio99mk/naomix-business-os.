// NAOMIX Journey on naomix.pro. The page itself stays private: it is read at request
// time from the naomix.eu build on the same Hostinger account (never copied into
// this public repository) and served only to the signed-in owner. Its API calls go
// to ./fokus.mjs (MySQL). Nothing on naomix.eu is changed.
import {readFile, stat, mkdir, copyFile, readdir} from 'node:fs/promises';
import {createReadStream, existsSync} from 'node:fs';
import {extname, join, normalize, sep} from 'node:path';
import {journeySiteRoot, journeyDataDir} from './paths.mjs';
import {replaceItems, filesDir} from './fokus.mjs';

const types = {'.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.pdf': 'application/pdf', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon'};
// Static files Journey needs from the naomix.eu build (no PHP, no private folder).
const allowed = [/^\/journey\/(pdfjs\/[\w.\-/]+|qrcode\.js|books\.css|sw\.js|manifest\.webmanifest)$/, /^\/fokus\/img\/[\w.\-/]+$/, /^\/assets\/(fonts|brand)\/[\w.\-/]+$/];
const journeyCsp = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://www.google.com https://*.gstatic.com; media-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:; connect-src 'self'; frame-src 'self' blob:; object-src 'self' blob:; frame-ancestors 'self'; base-uri 'none'; form-action 'self'";

export function isJourneyAsset(path) { return allowed.some(r => r.test(path)); }

export async function servePage(res) {
  const file = join(journeySiteRoot(), 'journey', 'index.php');
  let html;
  try { html = await readFile(file, 'utf8'); } catch {
    res.statusCode = 503; res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.end('Journey не е пронајден на серверот (naomix.eu/journey).');
  }
  // Drop the PHP gate at the top; NAOMIX PRO has already checked the session.
  if (html.startsWith('<?php')) html = html.slice(html.indexOf('?>') + 2).replace(/^\s+/, '');
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Security-Policy', journeyCsp);
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.end(html);
}

export async function serveAsset(path, res) {
  const root = journeySiteRoot();
  const file = normalize(join(root, decodeURIComponent(path)));
  if (!file.startsWith(root + sep) || !(extname(file) in types)) return false;
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) return false;
  res.statusCode = 200;
  res.setHeader('Content-Type', types[extname(file)]);
  res.setHeader('Content-Length', info.size);
  res.setHeader('Cache-Control', path.endsWith('sw.js') ? 'no-cache' : 'public, max-age=86400');
  if (path.endsWith('sw.js')) res.setHeader('Service-Worker-Allowed', '/journey/');
  createReadStream(file).pipe(res);
  return true;
}

// Sara's exercise PDF lives in the private folder of the naomix.eu build.
export async function servePrivateDoc(url, res) {
  if (url.searchParams.get('f') !== 'sara') return false;
  const file = join(journeySiteRoot(), 'journey', 'private', 'sara-exercises.pdf');
  const info = await stat(file).catch(() => null);
  if (!info) return false;
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Length', info.size);
  res.setHeader('Content-Disposition', (url.searchParams.get('dl') ? 'attachment' : 'inline') + '; filename="sara-exercises.pdf"');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  createReadStream(file).pipe(res);
  return true;
}

// One-time (repeatable) transfer of the Journey data from naomix.eu's fokus.sqlite.
// Replaces the owner's Journey data on naomix.pro with the current state there.
export async function transferJourney(pool, userId) {
  const {DatabaseSync} = await import('node:sqlite');
  const dir = journeyDataDir();
  const path = join(dir, 'fokus.sqlite');
  if (!existsSync(path)) throw Object.assign(Error('fokus.sqlite not found'), {status: 404});
  const src = new DatabaseSync(path, {readOnly: true});
  const counts = {};
  try {
    // The Journey owner on naomix.eu: the uid stored by Fokus, else the only/most frequent uid.
    let uid = null;
    if (existsSync(join(dir, 'lernen.sqlite'))) {
      const l = new DatabaseSync(join(dir, 'lernen.sqlite'), {readOnly: true});
      try { uid = Number(l.prepare("SELECT v FROM settings WHERE k='fokus_owner'").get()?.v) || null; } catch { /* no settings table */ } finally { l.close(); }
    }
    uid ??= src.prepare('SELECT uid, COUNT(*) AS n FROM items GROUP BY uid ORDER BY n DESC LIMIT 1').get()?.uid;
    if (uid == null) throw Object.assign(Error('No Journey data'), {status: 404});
    const tables = new Set(src.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r => r.name));
    const items = src.prepare('SELECT id, type, data, created, updated FROM items WHERE uid=? ORDER BY id').all(uid);
    counts.items = await replaceItems(pool, userId, items);
    await pool.transaction(async db => {
      for (const t of ['j_hlog', 'j_mood', 'j_stats', 'j_item_log']) await db.query(`DELETE FROM ${t} WHERE user_id=?`, [userId]);
      counts.habitDays = 0;
      if (tables.has('hlog')) {
        const cols = new Set(src.prepare('PRAGMA table_info(hlog)').all().map(c => c.name));
        for (const r of src.prepare(`SELECT hid, d, s, note, at, upd${cols.has('cnt') ? ', cnt' : ''} FROM hlog WHERE uid=?`).iterate(uid)) {
          await db.query('INSERT INTO j_hlog(user_id,hid,d,s,note,at,cnt,upd) VALUES(?,?,?,?,?,?,?,?)', [userId, String(r.hid).slice(0, 24), r.d, String(r.s).slice(0, 1), String(r.note ?? '').slice(0, 300), String(r.at ?? '').slice(0, 5), Number(r.cnt ?? 0), Number(r.upd)]);
          counts.habitDays++;
        }
      }
      counts.moodDays = 0;
      if (tables.has('mood')) for (const r of src.prepare('SELECT d, am, pm, st, en, upd FROM mood WHERE uid=?').iterate(uid)) {
        await db.query('INSERT INTO j_mood(user_id,d,am,pm,st,en,upd) VALUES(?,?,?,?,?,?,?)', [userId, r.d, r.am, r.pm, r.st, r.en, Number(r.upd)]); counts.moodDays++;
      }
      counts.statDays = 0;
      if (tables.has('stats')) for (const r of src.prepare('SELECT date, data, updated FROM stats WHERE uid=?').iterate(uid)) {
        await db.query('INSERT INTO j_stats(user_id,date,data,updated) VALUES(?,?,?,?)', [userId, r.date, r.data, Number(r.updated)]); counts.statDays++;
      }
      counts.history = 0;
      if (tables.has('item_log')) for (const r of src.prepare('SELECT item_id, type, op, data, at FROM item_log WHERE uid=? ORDER BY id DESC LIMIT 600').iterate(uid)) {
        await db.query('INSERT INTO j_item_log(user_id,item_id,type,op,data,at) VALUES(?,?,?,?,?,?)', [userId, Number(r.item_id), String(r.type).slice(0, 16), String(r.op).slice(0, 8), r.data, Number(r.at)]); counts.history++;
      }
      // Server-side settings (AI and ClickUp keys, calendar address) stay on the server.
      counts.settings = 0;
      if (tables.has('kv')) for (const r of src.prepare('SELECT k, v FROM kv').iterate()) {
        if (!/^[\w.-]{1,40}$/.test(r.k)) continue;
        // Phone subscriptions and send logs belong to naomix.eu's own reminders: copying them would double every push.
        if (/^(push_subs|push_q|push_sent_.*|mail_am|mail_pm|wk_sent|bk_sent)$/.test(r.k)) continue;
        await db.query('INSERT INTO j_kv(user_id,k,v) VALUES(?,?,?) ON DUPLICATE KEY UPDATE v=VALUES(v)', [userId, r.k, r.v]); counts.settings++;
      }
    });
  } finally { src.close(); }
  // Private files (PDF books, photos) referenced by items: copy the ones not yet here.
  counts.files = 0;
  const from = join(dir, 'fokus_files');
  if (existsSync(from)) {
    await mkdir(filesDir(), {recursive: true, mode: 0o700});
    for (const name of await readdir(from)) {
      if (!/^[a-f0-9]{24}(\.m)?$/.test(name) || existsSync(join(filesDir(), name))) continue;
      await copyFile(join(from, name), join(filesDir(), name));
      if (!name.endsWith('.m')) counts.files++;
    }
  }
  return counts;
}
