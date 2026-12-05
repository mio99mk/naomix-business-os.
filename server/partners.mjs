// /api/v1/workspaces/:workspace/partners/*: partner register, evidence with validity,
// hard eligibility gates, ranking for a PV order and gated assignment.
import {randomUUID} from 'node:crypto';
import {evidenceTypes, evaluate, score, requiredEvidence} from '../lib/partners.mjs';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const route = /^\/api\/v1\/workspaces\/([^/]+)\/partners(?:\/(.*))?$/;
const isoDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v;
const opt = (v, max) => v == null || v === '' || (typeof v === 'string' && v.length <= max && !v.includes('\0'));
const nul = v => (v == null || v === '' ? null : String(v).trim());
const money = v => v == null || v === '' || /^\d{1,8}(\.\d{1,2})?$/.test(String(v));
const flag = v => (v === true || v === 'on' || v === 1 || v === '1' ? 1 : 0);
const cols = "id,name,legal_form,country,contact,phone,email,languages,regions,team_size,has_vehicle,has_tools,has_scaffold,CAST(kwp_rate AS CHAR) AS kwp_rate,CAST(day_rate AS CHAR) AS day_rate,rating,status,notes,version";
const fields = ['name', 'legal_form', 'country', 'contact', 'phone', 'email', 'languages', 'regions', 'team_size', 'has_vehicle', 'has_tools', 'has_scaffold', 'kwp_rate', 'day_rate', 'rating', 'status', 'notes'];
const orderCols = "id,number,title,address,model,modules,CAST(kwp AS CHAR) AS kwp,CAST(price AS CHAR) AS price,DATE_FORMAT(start_date,'%Y-%m-%d') AS start_date,DATE_FORMAT(end_date,'%Y-%m-%d') AS end_date,needs_ac,needs_language,partner_id,status";

function validPartner(p) {
  const langs = Array.isArray(p?.languages) ? p.languages : String(p?.languages || '').split(',').filter(Boolean);
  return typeof p?.name === 'string' && p.name.trim() && p.name.length <= 200
    && ['szco', 'sro', 'gmbh', 'ug', 'einzel', 'other', undefined].includes(p.legal_form) && (p.country == null || /^[A-Z]{2}$/.test(p.country))
    && opt(p.contact, 200) && opt(p.phone, 60) && opt(p.email, 200) && opt(p.regions, 300) && opt(p.notes, 5000)
    && langs.every(l => ['de', 'en', 'sk', 'mk', 'sr', 'pl', 'cs', 'hu', 'ro', 'bg', 'uk', 'ru'].includes(l))
    && (p.team_size == null || p.team_size === '' || (Number.isInteger(Number(p.team_size)) && Number(p.team_size) >= 1 && Number(p.team_size) <= 100))
    && money(p.kwp_rate) && money(p.day_rate) && (p.rating == null || p.rating === '' || [1, 2, 3, 4, 5].includes(Number(p.rating)))
    && [undefined, 'active', 'inactive'].includes(p.status);
}
const values = p => fields.map(f => {
  if (f === 'languages') return (Array.isArray(p.languages) ? p.languages : String(p.languages || '').split(',').filter(Boolean)).join(',');
  if (['has_vehicle', 'has_tools', 'has_scaffold'].includes(f)) return flag(p[f]);
  if (f === 'team_size') return p.team_size ? Number(p.team_size) : 1;
  if (f === 'rating') return p.rating ? Number(p.rating) : null;
  if (f === 'legal_form') return p.legal_form || 'szco';
  if (f === 'country') return p.country || 'SK';
  if (f === 'status') return p.status || 'active';
  return nul(p[f]);
});

async function evidenceOf(pool, workspace) {
  return (await pool.query("SELECT id,partner_id,type,DATE_FORMAT(valid_until,'%Y-%m-%d') AS valid_until,verified,document_id,note FROM partner_evidence WHERE workspace_id=? ORDER BY type, valid_until DESC", [workspace])).rows
    .map(e => ({...e, verified: !!e.verified}));
}
const overlaps = (a, b) => a.start_date && b.start_date && a.start_date <= (b.end_date || b.start_date) && b.start_date <= (a.end_date || a.start_date);

export async function partners({path, method, userId, pool, body, send, query}) {
  const match = route.exec(path);
  if (!match) return false;
  const reply = (status, data) => { send(status, data); return true; };
  const [, workspace, rest = ''] = match;
  if (!uuid.test(workspace)) return reply(404, {error: 'Not found'});
  if (!(await pool.query("SELECT 1 FROM memberships WHERE user_id=? AND workspace_id=? AND role='owner'", [userId, workspace])).rowCount) return reply(403, {error: 'Forbidden'});
  const parts = rest ? rest.split('/') : [];
  const today = new Date().toISOString().slice(0, 10);

  if (!parts.length && method === 'GET') {
    const list = (await pool.query(`SELECT ${cols} FROM partners WHERE workspace_id=? ORDER BY status, name`, [workspace])).rows;
    const evidence = await evidenceOf(pool, workspace);
    const generic = {country: 'DE', model: 'subcontract'};
    return reply(200, {types: evidenceTypes, partners: list.map(p => {
      const own = evidence.filter(e => e.partner_id === p.id);
      return {...p, evidence: own, check: evaluate(p, own, {...generic, start_date: today}, today)};
    })});
  }
  if (!parts.length && method === 'POST') {
    const p = await body();
    if (!validPartner(p)) return reply(422, {error: 'Invalid partner'});
    const id = randomUUID();
    await pool.query(`INSERT INTO partners(workspace_id,id,${fields}) VALUES(?,?,${fields.map(() => '?')})`, [workspace, id, ...values(p)]);
    return reply(201, {id});
  }
  if (parts[0] === 'match' && method === 'GET') {
    const orderId = query.get('order');
    if (!uuid.test(orderId || '')) return reply(422, {error: 'Order required'});
    const order = (await pool.query(`SELECT ${orderCols} FROM pv_orders WHERE workspace_id=? AND id=?`, [workspace, orderId])).rows[0];
    if (!order) return reply(404, {error: 'Order not found'});
    const job = {...order, country: 'DE', needs_ac: !!order.needs_ac, price_per_kwp: order.price && order.kwp ? Number(order.price) / Number(order.kwp) : null};
    const others = (await pool.query("SELECT partner_id,DATE_FORMAT(start_date,'%Y-%m-%d') AS start_date,DATE_FORMAT(end_date,'%Y-%m-%d') AS end_date FROM pv_orders WHERE workspace_id=? AND id<>? AND partner_id IS NOT NULL AND status NOT IN ('accepted','cancelled')", [workspace, orderId])).rows;
    const list = (await pool.query(`SELECT ${cols} FROM partners WHERE workspace_id=?`, [workspace])).rows;
    const evidence = await evidenceOf(pool, workspace);
    const ranked = list.map(p => {
      const check = evaluate(p, evidence.filter(e => e.partner_id === p.id), job, today);
      const busy = others.some(o => o.partner_id === p.id && overlaps(o, order));
      return {id: p.id, name: p.name, country: p.country, languages: p.languages, kwp_rate: p.kwp_rate, rating: p.rating, team_size: p.team_size, busy, check, score: check.eligible ? score(p, job, busy) : null};
    }).sort((a, b) => (b.check.eligible - a.check.eligible) || (b.score ?? -1) - (a.score ?? -1) || a.name.localeCompare(b.name));
    return reply(200, {order, required: requiredEvidence(job, {country: 'SK'}), partners: ranked});
  }
  if (parts[0] === 'assign' && method === 'PUT') {
    const input = await body();
    if (!uuid.test(input?.order_id || '') || !(input.partner_id === null || uuid.test(input.partner_id || ''))) return reply(422, {error: 'Invalid assignment'});
    const order = (await pool.query(`SELECT ${orderCols} FROM pv_orders WHERE workspace_id=? AND id=?`, [workspace, input.order_id])).rows[0];
    if (!order) return reply(404, {error: 'Order not found'});
    if (input.partner_id) {
      const p = (await pool.query(`SELECT ${cols} FROM partners WHERE workspace_id=? AND id=?`, [workspace, input.partner_id])).rows[0];
      if (!p) return reply(404, {error: 'Partner not found'});
      const check = evaluate(p, (await evidenceOf(pool, workspace)).filter(e => e.partner_id === p.id), {...order, country: 'DE', needs_ac: !!order.needs_ac}, today);
      if (!check.eligible) return reply(422, {error: 'Partner not eligible', check});
    }
    await pool.query('UPDATE pv_orders SET partner_id=?,version=version+1 WHERE workspace_id=? AND id=?', [input.partner_id, workspace, input.order_id]);
    await pool.query('INSERT INTO audit_logs(workspace_id,user_id,record_id,action) VALUES(?,?,?,?)', [workspace, userId, input.order_id, input.partner_id ? 'pv.partner.assign' : 'pv.partner.unassign']);
    return reply(200, {ok: true});
  }

  const id = parts[0];
  if (!uuid.test(id || '')) return reply(404, {error: 'Not found'});
  const partner = (await pool.query(`SELECT ${cols} FROM partners WHERE workspace_id=? AND id=?`, [workspace, id])).rows[0];
  if (!partner) return reply(404, {error: 'Not found'});
  if (parts.length === 1 && method === 'PUT') {
    const p = await body();
    if (!validPartner(p) || !Number.isInteger(p.version)) return reply(422, {error: 'Invalid partner'});
    const r = await pool.query(`UPDATE partners SET ${fields.map(f => f + '=?')},version=version+1 WHERE workspace_id=? AND id=? AND version=?`, [...values(p), workspace, id, p.version]);
    return r.rowCount ? reply(200, {ok: true}) : reply(409, {error: 'Changed elsewhere'});
  }
  if (parts.length === 1 && method === 'DELETE') {
    await pool.query('UPDATE pv_orders SET partner_id=NULL WHERE workspace_id=? AND partner_id=?', [workspace, id]);
    await pool.query('DELETE FROM partners WHERE workspace_id=? AND id=?', [workspace, id]);
    return reply(200, {ok: true});
  }
  if (parts[1] === 'evidence') {
    const eid = parts[2];
    const valid = e => e && e.type in evidenceTypes && (e.valid_until == null || e.valid_until === '' || isoDate(e.valid_until)) && opt(e.note, 500) && (e.document_id == null || e.document_id === '' || uuid.test(e.document_id));
    if (!eid && method === 'POST') {
      const e = await body();
      if (!valid(e)) return reply(422, {error: 'Invalid evidence'});
      const newId = randomUUID();
      await pool.query('INSERT INTO partner_evidence(workspace_id,id,partner_id,type,valid_until,verified,document_id,note) VALUES(?,?,?,?,?,?,?,?)', [workspace, newId, id, e.type, nul(e.valid_until), flag(e.verified), nul(e.document_id), nul(e.note)]);
      await pool.query("INSERT INTO audit_logs(workspace_id,user_id,record_id,action) VALUES(?,?,?,'partner.evidence.add')", [workspace, userId, id]);
      return reply(201, {id: newId});
    }
    if (uuid.test(eid || '') && method === 'PUT') {
      const e = await body();
      if (!valid(e)) return reply(422, {error: 'Invalid evidence'});
      await pool.query('UPDATE partner_evidence SET type=?,valid_until=?,verified=?,document_id=?,note=? WHERE workspace_id=? AND partner_id=? AND id=?', [e.type, nul(e.valid_until), flag(e.verified), nul(e.document_id), nul(e.note), workspace, id, eid]);
      return reply(200, {ok: true});
    }
    if (uuid.test(eid || '') && method === 'DELETE') {
      await pool.query('DELETE FROM partner_evidence WHERE workspace_id=? AND partner_id=? AND id=?', [workspace, id, eid]);
      return reply(200, {ok: true});
    }
  }
  return reply(405, {error: 'Unsupported method'});
}
