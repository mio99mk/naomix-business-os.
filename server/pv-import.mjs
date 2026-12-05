// Moves the projects of the old montage app (naomix.eu/app, ~/naomix-app-data/app.sqlite, read-only)
// into PV orders: messages, hours, photos (copied) and the signed Abnahme. Safe to run again:
// every row keeps the old id, so nothing is copied twice.
import {randomUUID} from 'node:crypto';
import {copyFile, mkdir, stat} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {accountHome} from './paths.mjs';
import {photoDir} from './pv.mjs';

export const montageDataDir = () => process.env.MONTAGE_DATA_DIR || join(accountHome(), 'naomix-app-data');
const fail = (message, status) => Object.assign(new Error(message), {status});
const parse = s => { try { return JSON.parse(s) || {}; } catch { return {}; } };
const text = (v, max) => { const s = String(v ?? '').trim(); return s ? s.slice(0, max) : null; };
const dec = v => { const n = Number(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) && n > 0 && n < 1e9 ? Math.round(n * 100) / 100 : null; };
const isoDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null;
const at = ms => new Date(Number(ms) > 1e12 ? Number(ms) : Number(ms) * 1000 || Date.now());

export const STEP_FROM_PHASE = {vorher: 'roof_before', sicherung: 'roof_before', haken: 'hooks', schienen: 'rails', module: 'rails', dc: 'cable_route', erdung: 'equipotential', messung: 'cable_route', nachher: 'roof_after', reinigung: 'roof_after', abnahme: 'roof_after'};
export function roofOf(dach) {
  const d = String(dach || '').toLowerCase();
  return /flach/.test(d) ? 'flat' : /blech/.test(d) ? 'metal' : /ziegel|biber|schiefer|schräg/.test(d) ? 'tile' : d ? 'other' : null;
}
export function statusOf(p) {
  const signed = Boolean(p.protocol?.sig);
  return {geplant: 'planned', pause: 'planned', montage: 'montage', abnahme: 'dc_done', fertig: signed ? 'accepted' : 'dc_done'}[p.status] || (signed ? 'accepted' : 'planned');
}

export async function importMontage(pool, workspace, userId) {
  const dir = montageDataDir(), file = join(dir, 'app.sqlite');
  if (!existsSync(file)) throw fail('Не ја најдов базата на старата апликација за монтажа (app.sqlite) на серверот.', 409);
  const src = new DatabaseSync(file, {readOnly: true});
  const counts = {projects: 0, existing: 0, messages: 0, hours: 0, photos: 0, missingPhotos: 0, signed: 0};
  try {
    for (const row of src.prepare('SELECT id, data, updated FROM projects ORDER BY updated').all()) {
      const p = parse(row.data), legacy = String(row.id).slice(0, 40);
      let orderId = (await pool.query('SELECT id FROM pv_orders WHERE workspace_id=? AND legacy_id=?', [workspace, legacy])).rows[0]?.id;
      if (orderId) counts.existing++;
      else {
        orderId = randomUUID();
        const notes = [p.notiz, p.team && 'Тим: ' + p.team, p.tel && 'Тел: ' + p.tel, 'Пренесено од naomix.eu/app'].filter(Boolean).join('\n').slice(0, 5000);
        await pool.transaction(async db => {
          const year = new Date(at(row.updated)).getUTCFullYear();
          const n = Number((await db.query('SELECT COUNT(*) AS n FROM pv_orders WHERE workspace_id=? AND number LIKE ? FOR UPDATE', [workspace, `PV-${year}-%`])).rows[0].n) + 1;
          await db.query(`INSERT INTO pv_orders(workspace_id,id,number,title,client,contact,address,kwp,modules,roof,status,start_date,price,notes,legacy_id)
            VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, [workspace, orderId, `PV-${year}-${String(n).padStart(3, '0')}`, text(p.name, 200) || 'Проект ' + legacy,
            text(p.auftraggeber, 200), text(p.kontakt, 200), text([p.strasse, p.ort].filter(Boolean).join(', '), 300), dec(p.kwp),
            Number.isInteger(Number(p.module)) && Number(p.module) > 0 ? Number(p.module) : null, roofOf(p.dach), statusOf(p), isoDate(p.termin), dec(p.preis), notes, legacy]);
          await db.query("INSERT INTO audit_logs(workspace_id,user_id,record_id,action) VALUES(?,?,?,'pv.import')", [workspace, userId, orderId]);
        });
        counts.projects++;
      }
      for (const it of src.prepare('SELECT id, kind, data, ts FROM items WHERE pid=? ORDER BY ts').iterate(row.id)) {
        const d = parse(it.data), lid = String(it.id).slice(0, 40);
        if (it.kind === 'msgs' && d.t) {
          const r = await pool.query('INSERT IGNORE INTO pv_messages(workspace_id,order_id,role,author,body,legacy_id,created_at) VALUES(?,?,?,?,?,?,?)',
            [workspace, orderId, {buero: 'office', monteur: 'fitter', kunde: 'client'}[d.role] || 'office', text(d.name, 120) || 'Auftraggeber', String(d.t).slice(0, 2000), lid, at(it.ts)]);
          counts.messages += r.rowCount;
        } else if (it.kind === 'hours' && Number(d.h) > 0) {
          const minutes = Math.min(1440, Math.max(1, Math.round(Number(d.h) * 60)));
          const r = await pool.query("INSERT IGNORE INTO pv_time(workspace_id,order_id,date,kind,minutes,people,note,legacy_id) VALUES(?,?,?,'work',?,1,?,?)",
            [workspace, orderId, isoDate(d.d) || at(it.ts).toISOString().slice(0, 10), minutes, text([d.who, d.note].filter(Boolean).join(' · '), 300), lid]);
          counts.hours += r.rowCount;
        } else if (it.kind === 'photos' && d.file) {
          if ((await pool.query('SELECT 1 FROM pv_photos WHERE workspace_id=? AND legacy_id=?', [workspace, lid])).rowCount) continue;
          const from = join(dir, 'photos', String(d.file).replace(/[^\w.-]/g, ''));
          const info = await stat(from).catch(() => null);
          if (!info?.isFile()) { counts.missingPhotos++; continue; }
          const photoId = randomUUID(), target = join(photoDir(), workspace, orderId);
          await mkdir(target, {recursive: true});
          await copyFile(from, join(target, photoId));
          const mime = ['image/jpeg', 'image/png', 'image/webp'].includes(d.type) ? d.type : 'image/jpeg';
          await pool.query('INSERT INTO pv_photos(workspace_id,id,order_id,step,file_name,mime,bytes,uploaded_by,legacy_id,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)',
            [workspace, photoId, orderId, STEP_FROM_PHASE[d.phase] || 'roof_before', String(d.file).slice(0, 200), mime, info.size, userId, lid, at(it.ts)]);
          counts.photos++;
        }
      }
      if (p.protocol?.sig && /^data:image\/png;base64,/.test(p.protocol.sig) && p.protocol.kunde) {
        const r = await pool.query('INSERT IGNORE INTO pv_acceptance(workspace_id,order_id,signer,signature,signed_at) VALUES(?,?,?,?,?)',
          [workspace, orderId, text(p.protocol.kunde, 200), p.protocol.sig.slice(0, 700000), at(p.protocol.signedAt)]);
        counts.signed += r.rowCount;
      }
    }
  } finally { src.close(); }
  return counts;
}
