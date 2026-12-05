// Retiring the old Journey on naomix.eu, in two steps the owner starts from NAOMIX PRO.
// 1. archive: a private copy of Journey's page and assets for naomix.pro, plus a dated
//    backup of the data (fokus.sqlite, lernen.sqlite, files) and of the code, checked by
//    opening the copies. Nothing on naomix.eu changes.
// 2. retire: only after a verified archive and the owner's exact confirmation. The
//    naomix.eu journey/ folder is moved into the backup (restorable), and an optional
//    redirect to naomix.pro/journey/ takes its place so naomix.eu's links keep working.
import {cp, mkdir, readFile, readdir, rename, rm, stat, writeFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {journeyDataDir, journeySiteCopy, legacySiteRoot, proDataDir} from './paths.mjs';

export const RETIRE_PHRASE = 'ИЗБРИШИ СТАРА JOURNEY';
const fail = (message, status = 400) => Object.assign(new Error(message), {status, journey: true});
const backupsDir = () => join(proDataDir(), 'backups');
const stamp = () => new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

function sqliteCopy(src, dest) {
  const db = new DatabaseSync(src, {readOnly: true});
  try { db.exec(`VACUUM INTO '${dest.replaceAll("'", "''")}'`); } finally { db.close(); }
}
function count(file, sql) {
  const db = new DatabaseSync(file, {readOnly: true});
  try { return Number(db.prepare(sql).get().n); } finally { db.close(); }
}
const tables = file => { const db = new DatabaseSync(file, {readOnly: true}); try { return db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all().map(r => r.name); } finally { db.close(); } };

export async function latestArchive() {
  const dirs = (await readdir(backupsDir()).catch(() => [])).filter(d => d.startsWith('journey-')).sort();
  for (const d of dirs.reverse()) {
    const m = await readFile(join(backupsDir(), d, 'manifest.json'), 'utf8').then(JSON.parse).catch(() => null);
    if (m) return {...m, dir: d};
  }
  return null;
}

export async function archiveJourney() {
  const site = legacySiteRoot(), data = journeyDataDir();
  if (!existsSync(join(site, 'journey', 'index.php'))) throw fail('Старата Journey не е пронајдена на naomix.eu.', 404);
  const dir = join(backupsDir(), 'journey-' + stamp());
  await mkdir(join(dir, 'data'), {recursive: true, mode: 0o700});
  const manifest = {at: new Date().toISOString(), data: {}, code: [], verified: false};
  // Data: consistent copies of the databases, then the uploaded files.
  for (const f of ['fokus.sqlite', 'lernen.sqlite']) {
    const src = join(data, f);
    if (!existsSync(src)) continue;
    const dest = join(dir, 'data', f);
    sqliteCopy(src, dest);
    const t = tables(src);
    const check = t.includes('items') ? 'SELECT COUNT(*) n FROM items' : `SELECT COUNT(*) n FROM "${t[0]}"`;
    manifest.data[f] = {tables: t.length, rows: count(src, check), copyRows: count(dest, check), copyTables: tables(dest).length};
  }
  if (existsSync(join(data, 'fokus_files'))) {
    await cp(join(data, 'fokus_files'), join(dir, 'data', 'fokus_files'), {recursive: true});
    manifest.data.fokus_files = {files: (await readdir(join(data, 'fokus_files'))).length, copyFiles: (await readdir(join(dir, 'data', 'fokus_files'))).length};
  }
  // Code: the naomix.eu folders that make up Journey.
  for (const p of ['journey', 'fokus']) {
    if (!existsSync(join(site, p))) continue;
    await cp(join(site, p), join(dir, 'code', p), {recursive: true});
    manifest.code.push(p);
  }
  // Private copy that naomix.pro serves from now on (page, pdf.js, images, fonts).
  const tmp = journeySiteCopy() + '.new';
  await rm(tmp, {recursive: true, force: true});
  for (const p of ['journey', join('fokus', 'img'), join('assets', 'fonts'), join('assets', 'brand')]) {
    if (existsSync(join(site, p))) await cp(join(site, p), join(tmp, p), {recursive: true});
  }
  await rm(journeySiteCopy(), {recursive: true, force: true});
  await rename(tmp, journeySiteCopy());
  manifest.site = existsSync(join(journeySiteCopy(), 'journey', 'index.php'));
  manifest.verified = manifest.site && Object.values(manifest.data).every(x => x.copyRows === undefined ? x.copyFiles === x.files : x.copyRows === x.rows && x.copyTables === x.tables)
    && 'fokus.sqlite' in manifest.data && manifest.code.includes('journey');
  await writeFile(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2), {mode: 0o600});
  return {...manifest, dir: dir.split('/').pop()};
}

export async function retireJourney({confirm, redirect = true} = {}) {
  if (confirm !== RETIRE_PHRASE) throw fail(`Потврди со точниот текст: ${RETIRE_PHRASE}`, 422);
  const m = await latestArchive();
  if (!m?.verified) throw fail('Прво направи бекап (архива) и тој мора да е проверен.', 409);
  if (!existsSync(join(journeySiteCopy(), 'journey', 'index.php'))) throw fail('Приватната копија на Journey за naomix.pro недостига. Направи ја архивата повторно.', 409);
  const site = legacySiteRoot(), from = join(site, 'journey');
  const info = await stat(from).catch(() => null);
  const stub = await readFile(join(from, 'index.php'), 'utf8').catch(() => '');
  if (!info?.isDirectory() || stub.includes('Journey moved to NAOMIX PRO')) return {ok: true, already: true, archive: m.dir};
  const dest = join(backupsDir(), m.dir, 'removed-from-naomix.eu', 'journey');
  await mkdir(join(dest, '..'), {recursive: true});
  await rename(from, dest);
  if (redirect) {
    await mkdir(from);
    await writeFile(join(from, 'index.php'), "<?php\n// Journey moved to NAOMIX PRO.\nheader('Location: https://naomix.pro/journey/', true, 301);\nexit;\n");
  }
  return {ok: true, moved: true, redirect: Boolean(redirect), archive: m.dir};
}
