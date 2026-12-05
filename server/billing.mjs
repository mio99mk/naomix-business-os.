// /api/v1/workspaces/:workspace/billing/*: quotes (Angebote) and invoices (Rechnungen),
// created by hand, from a PV order or from an accepted quote; payments feed the ledger.
import {randomUUID} from 'node:crypto';
import {totals, toCents, fromCents, validMoney, validQty, vatModes, isOverdue, formatEUR} from '../lib/billing.mjs';
import {LEVELS, nextReminder, reminderLetter} from '../lib/dunning.mjs';
import {missing, ubl} from '../lib/xrechnung.mjs';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const route = /^\/api\/v1\/workspaces\/([^/]+)\/billing(?:\/(.*))?$/;
const isoDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v;
const opt = (v, max) => v == null || v === '' || (typeof v === 'string' && v.length <= max && !v.includes('\0'));
const nul = v => (v == null || v === '' ? null : String(v).trim());
const todayUTC = () => new Date().toISOString().slice(0, 10);
const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const docColumns = "id,kind,number,status,order_id,source_id,client,client_address,client_vat_id,client_email,buyer_reference,project,DATE_FORMAT(issue_date,'%Y-%m-%d') AS issue_date,service_date,DATE_FORMAT(due_date,'%Y-%m-%d') AS due_date,vat_mode,currency,notes,version,created_at";
const settingsFields = ['company', 'address', 'ico', 'dic', 'vat_id', 'iban', 'bic', 'email', 'phone', 'contact_name', 'country', 'payment_days', 'tax_reserve_pct'];
const transitions = {
  quote: {draft: ['sent', 'cancelled'], sent: ['accepted', 'rejected', 'draft'], accepted: ['sent'], rejected: ['sent'], cancelled: ['draft']},
  invoice: {draft: ['sent', 'cancelled'], sent: ['draft', 'cancelled'], paid: [], cancelled: ['draft']}
};

function validDoc(d) {
  return typeof d?.client === 'string' && d.client.trim() && d.client.length <= 200 && opt(d.client_address, 400) && opt(d.client_vat_id, 40) && opt(d.client_email, 200) && opt(d.buyer_reference, 100) && opt(d.project, 300)
    && (d.issue_date == null || isoDate(d.issue_date)) && opt(d.service_date, 60) && (d.due_date == null || d.due_date === '' || isoDate(d.due_date))
    && (d.vat_mode == null || d.vat_mode in vatModes) && opt(d.notes, 5000)
    && Array.isArray(d.lines) && d.lines.length >= 1 && d.lines.length <= 100
    && d.lines.every(l => typeof l?.description === 'string' && l.description.trim() && l.description.length <= 500 && validQty(l.quantity) && validMoney(l.unit_price) && opt(l.unit, 20));
}

async function settings(pool, workspace) {
  await pool.query('INSERT IGNORE INTO billing_settings(workspace_id,ico) VALUES(?,?)', [workspace, '57036799']);
  return (await pool.query(`SELECT ${settingsFields} FROM billing_settings WHERE workspace_id=?`, [workspace])).rows[0];
}
async function nextNumber(db, workspace, kind, date) {
  const prefix = (kind === 'quote' ? 'AN-' : 'RE-') + date.slice(0, 4) + '-';
  const rows = (await db.query('SELECT number FROM billing_docs WHERE workspace_id=? AND number LIKE ? FOR UPDATE', [workspace, prefix + '%'])).rows;
  const max = rows.reduce((m, r) => Math.max(m, Number(r.number.slice(prefix.length)) || 0), 0);
  return prefix + String(max + 1).padStart(3, '0');
}
async function load(pool, workspace, id) {
  const doc = (await pool.query(`SELECT ${docColumns} FROM billing_docs WHERE workspace_id=? AND id=?`, [workspace, id])).rows[0];
  if (!doc) return null;
  const lines = (await pool.query('SELECT position,description,CAST(quantity AS CHAR) AS quantity,unit,CAST(unit_price AS CHAR) AS unit_price FROM billing_lines WHERE workspace_id=? AND doc_id=? ORDER BY position', [workspace, id])).rows
    .map(l => ({...l, quantity: l.quantity.replace(/\.?0+$/, '') || '0'}));
  const payments = (await pool.query("SELECT id,DATE_FORMAT(date,'%Y-%m-%d') AS date,CAST(amount AS CHAR) AS amount,ledger_id FROM billing_payments WHERE workspace_id=? AND doc_id=? ORDER BY date,id", [workspace, id])).rows;
  const paid = payments.reduce((s, p) => s + toCents(p.amount), 0);
  const reminders = (await pool.query("SELECT level, DATE_FORMAT(date,'%Y-%m-%d') AS date, DATE_FORMAT(new_due,'%Y-%m-%d') AS new_due FROM billing_reminders WHERE workspace_id=? AND doc_id=? ORDER BY level", [workspace, id])).rows;
  return {...doc, lines, payments, reminders, totals: totals(lines, doc.vat_mode, paid), overdue: isOverdue(doc, todayUTC())};
}
async function saveLines(db, workspace, id, lines) {
  await db.query('DELETE FROM billing_lines WHERE workspace_id=? AND doc_id=?', [workspace, id]);
  let position = 0;
  for (const l of lines) await db.query('INSERT INTO billing_lines(workspace_id,doc_id,position,description,quantity,unit,unit_price) VALUES(?,?,?,?,?,?,?)', [workspace, id, ++position, l.description.trim(), String(l.quantity), nul(l.unit) || 'Stk', String(l.unit_price)]);
}

export async function billing({path, method, userId, pool, body, send, res}) {
  const match = route.exec(path);
  if (!match) return false;
  const reply = (status, data) => { send(status, data); return true; };
  const [, workspace, rest = ''] = match;
  if (!uuid.test(workspace)) return reply(404, {error: 'Not found'});
  if (!(await pool.query("SELECT 1 FROM memberships WHERE user_id=? AND workspace_id=? AND role='owner'", [userId, workspace])).rowCount) return reply(403, {error: 'Forbidden'});
  const parts = rest ? rest.split('/') : [];
  const today = todayUTC();

  if (parts[0] === 'settings') {
    if (method === 'GET') return reply(200, await settings(pool, workspace));
    if (method === 'PUT') {
      const s = await body();
      const ok = typeof s?.company === 'string' && s.company.trim() && s.company.length <= 200 && ['address', 'ico', 'dic', 'vat_id', 'iban', 'bic', 'email', 'phone', 'contact_name'].every(k => opt(s[k], k === 'address' ? 400 : k === 'email' ? 200 : k === 'contact_name' ? 120 : 60)) && (s.country == null || s.country === '' || /^[A-Z]{2}$/.test(s.country))
        && Number.isInteger(s.payment_days) && s.payment_days >= 0 && s.payment_days <= 120 && Number.isInteger(s.tax_reserve_pct) && s.tax_reserve_pct >= 0 && s.tax_reserve_pct <= 60;
      if (!ok) return reply(422, {error: 'Invalid settings'});
      await settings(pool, workspace);
      await pool.query(`UPDATE billing_settings SET ${settingsFields.map(f => f + '=?')} WHERE workspace_id=?`, [...settingsFields.map(f => typeof s[f] === 'number' ? s[f] : nul(s[f]) ?? (f === 'company' ? 'NAOMIX s.r.o.' : f === 'country' ? 'SK' : null)), workspace]);
      return reply(200, {ok: true});
    }
  }

  if (!parts.length && method === 'GET') {
    const s = await settings(pool, workspace);
    const ids = (await pool.query('SELECT id FROM billing_docs WHERE workspace_id=? ORDER BY issue_date DESC, number DESC LIMIT 300', [workspace])).rows;
    const docs = [];
    for (const {id} of ids) docs.push(await load(pool, workspace, id));
    const invoices = docs.filter(d => d.kind === 'invoice' && d.status !== 'cancelled');
    const month = today.slice(0, 7);
    const paidMonth = invoices.flatMap(d => d.payments.filter(p => p.date.startsWith(month))).reduce((a, p) => a + toCents(p.amount), 0);
    const paidYear = invoices.flatMap(d => d.payments.filter(p => p.date.startsWith(today.slice(0, 4)))).reduce((a, p) => a + toCents(p.amount), 0);
    const open = invoices.filter(d => d.status !== 'draft').reduce((a, d) => a + d.totals.openCents, 0);
    const overdue = invoices.filter(d => d.overdue).reduce((a, d) => a + d.totals.openCents, 0);
    return reply(200, {docs: docs.map(({lines, ...d}) => ({...d, lineCount: lines.length})), summary: {open: fromCents(open), overdue: fromCents(overdue), paidMonth: fromCents(paidMonth), paidYear: fromCents(paidYear), taxReserve: fromCents(Math.round(paidYear * s.tax_reserve_pct / 100)), taxReservePct: s.tax_reserve_pct}});
  }

  if (!parts.length && method === 'POST') {
    const input = await body(65536);
    const kind = input?.kind;
    if (!['quote', 'invoice'].includes(kind)) return reply(422, {error: 'Invalid kind'});
    const s = await settings(pool, workspace);
    let doc = input;
    if (input.from_order) {
      if (!uuid.test(input.from_order)) return reply(422, {error: 'Invalid order'});
      const o = (await pool.query("SELECT id,number,title,client,address,CAST(kwp AS CHAR) AS kwp,modules,CAST(price AS CHAR) AS price,DATE_FORMAT(start_date,'%d.%m.%Y') AS s,DATE_FORMAT(end_date,'%d.%m.%Y') AS e FROM pv_orders WHERE workspace_id=? AND id=?", [workspace, input.from_order])).rows[0];
      if (!o) return reply(404, {error: 'Order not found'});
      const description = `PV-Montage ${o.title}` + (o.kwp ? `, ${o.kwp} kWp` : '') + (o.modules ? `, ${o.modules} Module` : '') + ` (Auftrag ${o.number})`;
      doc = {client: o.client || 'Auftraggeber', client_address: null, project: [o.title, o.address].filter(Boolean).join(', '), service_date: o.s ? (o.e && o.e !== o.s ? `${o.s} – ${o.e}` : o.s) : null, vat_mode: 'rc13b',
        lines: [o.price ? {description, quantity: '1', unit: 'pauschal', unit_price: o.price} : {description, quantity: o.kwp || '1', unit: o.kwp ? 'kWp' : 'pauschal', unit_price: '0.00'}], order_id: o.id};
    } else if (input.from_quote) {
      if (kind !== 'invoice' || !uuid.test(input.from_quote)) return reply(422, {error: 'Invalid quote'});
      const q = await load(pool, workspace, input.from_quote);
      if (!q || q.kind !== 'quote') return reply(404, {error: 'Quote not found'});
      if (q.status !== 'accepted') return reply(422, {error: 'Quote not accepted'});
      doc = {...q, source_id: q.id, due_date: null, notes: q.notes};
    } else if (!validDoc(doc)) return reply(422, {error: 'Invalid document'});
    const issue = isoDate(input.issue_date) ? input.issue_date : today;
    const newId = randomUUID();
    await pool.transaction(async db => {
      const number = await nextNumber(db, workspace, kind, issue);
      const due = kind === 'invoice' ? (isoDate(doc.due_date) ? doc.due_date : addDays(issue, s.payment_days)) : (isoDate(doc.due_date) ? doc.due_date : addDays(issue, 30));
      await db.query('INSERT INTO billing_docs(workspace_id,id,kind,number,order_id,source_id,client,client_address,client_vat_id,client_email,buyer_reference,project,issue_date,service_date,due_date,vat_mode,notes) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [workspace, newId, kind, number, doc.order_id || null, doc.source_id || null, doc.client.trim(), nul(doc.client_address), nul(doc.client_vat_id), nul(doc.client_email), nul(doc.buyer_reference), nul(doc.project), issue, nul(doc.service_date), due, doc.vat_mode || 'rc13b', nul(doc.notes)]);
      await saveLines(db, workspace, newId, doc.lines);
      await db.query('INSERT INTO audit_logs(workspace_id,user_id,record_id,action) VALUES(?,?,?,?)', [workspace, userId, newId, 'billing.create.' + kind]);
    });
    return reply(201, await load(pool, workspace, newId));
  }

  const id = parts[0];
  if (!uuid.test(id || '')) return reply(404, {error: 'Not found'});
  const doc = await load(pool, workspace, id);
  if (!doc) return reply(404, {error: 'Not found'});
  const sub = parts[1];

  if (!sub && method === 'GET') return reply(200, {...doc, issuer: await settings(pool, workspace), vat: vatModes[doc.vat_mode]});
  if (!sub && method === 'PUT') {
    const input = await body(65536);
    if (!['draft', 'sent'].includes(doc.status) || doc.payments.length) return reply(409, {error: 'Locked'});
    if (!validDoc(input) || !Number.isInteger(input.version) || !isoDate(input.issue_date)) return reply(422, {error: 'Invalid document'});
    const ok = await pool.transaction(async db => {
      const r = await db.query('UPDATE billing_docs SET client=?,client_address=?,client_vat_id=?,client_email=?,buyer_reference=?,project=?,issue_date=?,service_date=?,due_date=?,vat_mode=?,notes=?,version=version+1 WHERE workspace_id=? AND id=? AND version=?',
        [input.client.trim(), nul(input.client_address), nul(input.client_vat_id), nul(input.client_email), nul(input.buyer_reference), nul(input.project), input.issue_date, nul(input.service_date), nul(input.due_date), input.vat_mode || 'rc13b', nul(input.notes), workspace, id, input.version]);
      if (!r.rowCount) return false;
      await saveLines(db, workspace, id, input.lines);
      return true;
    });
    return ok ? reply(200, await load(pool, workspace, id)) : reply(409, {error: 'Changed elsewhere'});
  }
  if (!sub && method === 'DELETE') {
    if (doc.status !== 'draft' || doc.payments.length) return reply(409, {error: 'Only drafts can be deleted'});
    await pool.query('DELETE FROM billing_docs WHERE workspace_id=? AND id=?', [workspace, id]);
    return reply(200, {ok: true});
  }
  if (sub === 'status' && method === 'POST') {
    const {status} = await body() || {};
    if (!(transitions[doc.kind][doc.status] || []).includes(status)) return reply(422, {error: 'Invalid transition'});
    if (status === 'draft' && doc.payments.length) return reply(409, {error: 'Has payments'});
    await pool.query('UPDATE billing_docs SET status=?,version=version+1 WHERE workspace_id=? AND id=?', [status, workspace, id]);
    await pool.query('INSERT INTO audit_logs(workspace_id,user_id,record_id,action) VALUES(?,?,?,?)', [workspace, userId, id, 'billing.status.' + status]);
    return reply(200, await load(pool, workspace, id));
  }
  // XRechnung 3.0 (UBL) download; 422 lists what is missing (in Macedonian) instead of producing an invalid file.
  if (sub === 'xrechnung' && method === 'GET') {
    const issuer = await settings(pool, workspace);
    const gaps = missing(doc, issuer);
    if (gaps.length) return reply(422, {error: 'Missing data', missing: gaps});
    const xml = ubl(doc, issuer, doc.payments.reduce((s, p) => s + toCents(p.amount), 0));
    res.writeHead(200, {'Content-Type': 'application/xml; charset=utf-8', 'Content-Disposition': `attachment; filename="XRechnung-${doc.number.replace(/[^A-Za-z0-9-]/g, '_')}.xml"`, 'Cache-Control': 'no-store'});
    res.end(xml);
    return true;
  }
  if (sub === 'reminders' && method === 'POST') {
    const t = todayUTC();
    const next = nextReminder({...doc, openCents: doc.totals.openCents}, doc.reminders, t);
    if (next.error) return reply(409, {error: next.error});
    await pool.query('INSERT INTO billing_reminders(workspace_id,doc_id,level,date,new_due) VALUES(?,?,?,?,?)', [workspace, id, next.level, next.date, next.new_due]);
    await pool.query('INSERT INTO audit_logs(workspace_id,user_id,record_id,action) VALUES(?,?,?,?)', [workspace, userId, id, 'billing.reminder.' + next.level]);
    const issuer = await settings(pool, workspace);
    return reply(201, {...next, letter: reminderLetter(next, doc, formatEUR(doc.totals.open), issuer), doc: await load(pool, workspace, id)});
  }
  if (sub === 'reminders' && /^[1-3]$/.test(parts[2] || '') && method === 'GET') {
    const r = doc.reminders.find(x => String(x.level) === parts[2]);
    if (!r) return reply(404, {error: 'Not found'});
    const L = {...LEVELS[r.level - 1], ...r};
    return reply(200, {...L, letter: reminderLetter(L, doc, formatEUR(doc.totals.open), await settings(pool, workspace))});
  }
  if (sub === 'payments') {
    if (!parts[2] && method === 'POST') {
      const p = await body();
      if (doc.kind !== 'invoice' || !['sent', 'paid'].includes(doc.status)) return reply(409, {error: 'Send the invoice first'});
      if (!isoDate(p?.date) || !validMoney(p.amount) || toCents(p.amount) <= 0) return reply(422, {error: 'Invalid payment'});
      if (toCents(p.amount) > doc.totals.openCents) return reply(422, {error: 'More than the open amount'});
      await pool.transaction(async db => {
        let ledger = null;
        if (p.ledger !== false) {
          ledger = randomUUID();
          await db.query("INSERT INTO ledger_entries(workspace_id,id,title,date,direction,currency,amount) VALUES(?,?,?,?,'income',?,?)", [workspace, ledger, `Zahlung ${doc.number} · ${doc.client}`.slice(0, 500), p.date, doc.currency, p.amount]);
        }
        await db.query('INSERT INTO billing_payments(workspace_id,doc_id,date,amount,ledger_id) VALUES(?,?,?,?,?)', [workspace, id, p.date, p.amount, ledger]);
        if (toCents(p.amount) === doc.totals.openCents) await db.query("UPDATE billing_docs SET status='paid',version=version+1 WHERE workspace_id=? AND id=?", [workspace, id]);
        await db.query("INSERT INTO audit_logs(workspace_id,user_id,record_id,action) VALUES(?,?,?,'billing.payment')", [workspace, userId, id]);
      });
      return reply(201, await load(pool, workspace, id));
    }
    if (/^\d+$/.test(parts[2] || '') && method === 'DELETE') {
      const pay = doc.payments.find(x => String(x.id) === parts[2]);
      if (!pay) return reply(404, {error: 'Not found'});
      await pool.transaction(async db => {
        await db.query('DELETE FROM billing_payments WHERE workspace_id=? AND id=?', [workspace, pay.id]);
        if (pay.ledger_id) await db.query('DELETE FROM ledger_entries WHERE workspace_id=? AND id=?', [workspace, pay.ledger_id]);
        if (doc.status === 'paid') await db.query("UPDATE billing_docs SET status='sent',version=version+1 WHERE workspace_id=? AND id=?", [workspace, id]);
      });
      return reply(200, await load(pool, workspace, id));
    }
  }
  return reply(405, {error: 'Unsupported method'});
}
