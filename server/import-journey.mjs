// /api/v1/import/journey/*: read-only access to the Journey/Lernen SQLite files that
// naomix.eu keeps in the same Hostinger account (~/naomix-lernen-data). Nothing on
// naomix.eu is changed. "inspect" returns only counts and field names, never values.
import {existsSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';

const dataDir = () => process.env.JOURNEY_DATA_DIR || join(homedir(), 'naomix-lernen-data');

async function open(file) {
  let DatabaseSync;
  try { ({DatabaseSync} = await import('node:sqlite')); } catch { return {error: 'node:sqlite is not available in this Node version (' + process.version + ')'}; }
  const path = join(dataDir(), file);
  if (!existsSync(path)) return {error: 'missing', path: file};
  return {db: new DatabaseSync(path, {readOnly: true})};
}

function describe(db) {
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(r => r.name);
  const out = {};
  for (const t of tables) {
    const columns = db.prepare(`PRAGMA table_info("${t.replace(/"/g, '')}")`).all().map(c => c.name);
    out[t] = {rows: db.prepare(`SELECT COUNT(*) AS n FROM "${t.replace(/"/g, '')}"`).get().n, columns};
  }
  return out;
}

export async function inspectJourney() {
  const result = {node: process.version, dir: dataDir().replace(homedir(), '~')};
  const fokus = await open('fokus.sqlite');
  if (fokus.error) result.fokus = fokus;
  else {
    const db = fokus.db;
    try {
      result.fokus = {tables: describe(db)};
      if (result.fokus.tables.items) {
        const types = {};
        for (const row of db.prepare('SELECT uid, type, data FROM items').iterate()) {
          const t = types[row.type] ||= {count: 0, users: new Set(), keys: {}};
          t.count++; t.users.add(row.uid);
          let data; try { data = JSON.parse(row.data); } catch { continue; }
          if (data && typeof data === 'object' && !Array.isArray(data)) for (const [k, v] of Object.entries(data)) {
            const kind = Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v;
            t.keys[k] = t.keys[k] || {}; t.keys[k][kind] = (t.keys[k][kind] || 0) + 1;
          }
        }
        result.fokus.items = Object.fromEntries(Object.entries(types).map(([k, v]) => [k, {count: v.count, users: v.users.size, keys: v.keys}]));
      }
      if (result.fokus.tables.hlog) result.fokus.habits = {distinctHabits: db.prepare('SELECT COUNT(DISTINCT hid) AS n FROM hlog').get().n, statuses: db.prepare('SELECT s, COUNT(*) AS n FROM hlog GROUP BY s').all(), range: db.prepare('SELECT MIN(d) AS first, MAX(d) AS last FROM hlog').get()};
      if (result.fokus.tables.mood) result.fokus.moodRange = db.prepare('SELECT MIN(d) AS first, MAX(d) AS last FROM mood').get();
    } finally { db.close(); }
  }
  const lernen = await open('lernen.sqlite');
  if (lernen.error) result.lernen = lernen;
  else { try { result.lernen = {tables: describe(lernen.db)}; } finally { lernen.db.close(); } }
  return result;
}

export async function importRoutes({path, method, send}) {
  if (!path.startsWith('/api/v1/import/journey')) return false;
  if (path === '/api/v1/import/journey/inspect' && method === 'GET') { send(200, await inspectJourney()); return true; }
  send(404, {error: 'Not found'}); return true;
}
