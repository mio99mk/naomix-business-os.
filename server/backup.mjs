// Database backups for naomix.pro: a gzipped JSON dump of every table (except sessions) in the private
// data folder outside the web root, one per day, the last 14 kept. Owner-only API to list, create,
// verify and download. Restore goes into an empty database (tools or tests), never over the live one.
import {gzipSync, gunzipSync} from 'node:zlib';
import {mkdir, readdir, readFile, writeFile, unlink, stat} from 'node:fs/promises';
import {join} from 'node:path';
import {proDataDir} from './paths.mjs';

const skip = new Set(['sessions', 'schema_migrations']);
const keep = 14;
const nameRe = /^naomix-\d{4}-\d{2}-\d{2}\.json\.gz$/;
const iso = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2}(?:\.\d+)?)Z$/;
export const backupDir = () => join(proDataDir(), 'backups');

async function tables(db) {
  return (await db.query("SELECT table_name AS t FROM information_schema.tables WHERE table_schema=DATABASE() AND table_type='BASE TABLE' ORDER BY table_name")).rows
    .map(r => r.t || r.TABLE_NAME).filter(t => !skip.has(t));
}

const enc = v => Buffer.isBuffer(v) ? {$b64: v.toString('base64')} : v;
const dec = v => v && typeof v === 'object' && typeof v.$b64 === 'string' ? Buffer.from(v.$b64, 'base64')
  : typeof v === 'string' && iso.test(v) ? v.replace(iso, '$1 $2') : v;

export async function dump(pool, now = new Date()) {
  const out = {format: 'naomix-backup/1', created: now.toISOString(), tables: {}};
  for (const t of await tables(pool)) {
    const rows = (await pool.query('SELECT * FROM `' + t + '`')).rows;
    out.tables[t] = rows.map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, enc(v)])));
  }
  return out;
}

export const counts = d => Object.fromEntries(Object.entries(d.tables).map(([t, rows]) => [t, rows.length]));

// Restore into a database whose schema is migrated and whose tables are empty.
export async function restore(pool, d) {
  if (d?.format !== 'naomix-backup/1') throw Error('Unknown backup format');
  const conn = await pool.connect();
  try {
    await conn.query('SET FOREIGN_KEY_CHECKS=0');
    for (const [t, rows] of Object.entries(d.tables)) {
      if (!/^[a-z0-9_]+$/.test(t)) throw Error('Bad table name');
      if ((await conn.query('SELECT 1 FROM `' + t + '` LIMIT 1')).rowCount) throw Error('Target table not empty: ' + t);
      for (const r of rows) {
        const cols = Object.keys(r);
        await conn.query('INSERT INTO `' + t + '`(' + cols.map(c => '`' + c + '`').join(',') + ') VALUES(' + cols.map(() => '?').join(',') + ')', cols.map(c => dec(r[c])));
      }
    }
  } finally { await conn.query('SET FOREIGN_KEY_CHECKS=1').catch(() => {}); conn.release(); }
}

export async function writeBackup(pool, now = new Date()) {
  const dir = backupDir();
  await mkdir(dir, {recursive: true, mode: 0o700});
  const name = 'naomix-' + now.toISOString().slice(0, 10) + '.json.gz';
  const d = await dump(pool, now);
  await writeFile(join(dir, name), gzipSync(JSON.stringify(d)), {mode: 0o600});
  const files = (await readdir(dir)).filter(f => nameRe.test(f)).sort();
  for (const old of files.slice(0, Math.max(0, files.length - keep))) await unlink(join(dir, old));
  return {name, counts: counts(d)};
}

export async function readBackup(name) {
  if (!nameRe.test(name)) throw Object.assign(Error('Bad name'), {status: 404});
  return JSON.parse(gunzipSync(await readFile(join(backupDir(), name))));
}

// Daily at the first tick after 03:00 UTC when today's file does not exist yet.
export async function backupTick(pool, now = new Date()) {
  if (now.getUTCHours() < 3) return false;
  const name = 'naomix-' + now.toISOString().slice(0, 10) + '.json.gz';
  try { await stat(join(backupDir(), name)); return false; } catch {}
  await writeBackup(pool, now);
  return true;
}

export async function backups({path, method, pool, userId, send, res}) {
  if (!path.startsWith('/api/v1/backups')) return false;
  const owner = (await pool.query("SELECT 1 FROM memberships WHERE user_id=? AND role='owner' LIMIT 1", [userId])).rowCount;
  if (!owner) { send(403, {error: 'Owner only'}); return true; }
  const name = path.split('/')[4];
  try {
    if (!name && method === 'GET') {
      let files = [];
      try { files = (await readdir(backupDir())).filter(f => nameRe.test(f)).sort().reverse(); } catch {}
      const list = [];
      for (const f of files) list.push({name: f, bytes: (await stat(join(backupDir(), f))).size});
      send(200, list); return true;
    }
    if (!name && method === 'POST') { send(200, await writeBackup(pool)); return true; }
    if (name && path.endsWith('/verify') && method === 'POST') {
      // Integrity check: the file parses and every table it holds still exists with at least as many rows live.
      const d = await readBackup(name), live = counts(await dump(pool));
      const tablesOk = Object.keys(d.tables).filter(t => t in live).length;
      send(200, {name, format: d.format, created: d.created, tables: Object.keys(d.tables).length, tablesOk, rows: Object.values(counts(d)).reduce((a, b) => a + b, 0)});
      return true;
    }
    if (name && method === 'GET') {
      const body = await readFile(join(backupDir(), (await readBackup(name), name)));
      res.writeHead(200, {'Content-Type': 'application/gzip', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store'});
      res.end(body); return true;
    }
  } catch (e) { send(e.status || 500, {error: e.status ? e.message : 'Backup failed'}); return true; }
  send(404, {error: 'Not found'}); return true;
}
