// Quotes, invoices and payments against MySQL/MariaDB.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const {createPool, migrate} = await import('../../server/db.mjs');
const {hashPassword} = await import('../../server/auth.mjs');
const {createApp} = await import('../../server/http.mjs');
const pool = createPool(process.env.TEST_DATABASE_URL);
await migrate(pool);
const origin = 'https://naomix.invalid', user = randomUUID(), w = randomUUID();
await pool.query('INSERT INTO users(id,email,password_hash) VALUES(?,?,?)', [user, user + '@example.invalid', await hashPassword('billing-test-pass1')]);
await pool.query("INSERT INTO workspaces(id,kind,name) VALUES(?,'company','x')", [w]);
await pool.query("INSERT INTO memberships VALUES(?,?,'owner')", [user, w]);
const app = createApp({pool, origin, distDir: null}).listen(0);
const base = `http://127.0.0.1:${app.address().port}`;
let cookie;
const api = async (path, method = 'GET', data) => {
  const r = await fetch(`${base}/api/v1/workspaces/${w}/${path}`, {method, headers: {Origin: origin, 'Content-Type': 'application/json', Cookie: cookie}, body: data === undefined ? undefined : JSON.stringify(data)});
  return {status: r.status, json: await r.json()};
};
try {
  const login = await fetch(base + '/api/v1/login', {method: 'POST', headers: {Origin: origin, 'Content-Type': 'application/json'}, body: JSON.stringify({username: user + '@example.invalid', password: 'billing-test-pass1'})});
  cookie = login.headers.get('set-cookie').split(';')[0];
  assert.equal((await api('billing/settings')).json.ico, '57036799');
  assert.equal((await api('billing/settings', 'PUT', {company: 'NAOMIX s.r.o.', address: 'Bratislava', ico: '57036799', iban: 'SK00 0000', payment_days: 10, tax_reserve_pct: 30})).status, 200);
  // Quote from a PV order
  const order = (await api('pv', 'POST', {title: 'EFH Müller', client: 'Solar GmbH', address: 'Leipzig', kwp: '12.30', modules: 28, price: '2460.00'})).json;
  const quote = await api('billing', 'POST', {kind: 'quote', from_order: order.id, issue_date: '2026-12-05'});
  assert.equal(quote.status, 201);
  assert.equal(quote.json.number, 'AN-2026-001');
  assert.equal(quote.json.totals.gross, '2460.00');
  assert.equal(quote.json.vat_mode, 'rc13b');
  assert.match(quote.json.lines[0].description, /12\.30 kWp/);
  // Edit lines, send, accept
  const q = quote.json;
  const edited = await api('billing/' + q.id, 'PUT', {...q, lines: [...q.lines, {description: 'Anfahrt', quantity: '2', unit: 'Fahrt', unit_price: '45.50'}]});
  assert.equal(edited.json.totals.gross, '2551.00');
  assert.equal((await api('billing', 'POST', {kind: 'invoice', from_quote: q.id})).json.error, 'Quote not accepted');
  assert.equal((await api(`billing/${q.id}/status`, 'POST', {status: 'accepted'})).status, 422, 'draft cannot jump to accepted');
  await api(`billing/${q.id}/status`, 'POST', {status: 'sent'});
  await api(`billing/${q.id}/status`, 'POST', {status: 'accepted'});
  // Invoice from quote, numbering, due date from settings
  const inv = (await api('billing', 'POST', {kind: 'invoice', from_quote: q.id, issue_date: '2026-12-05'})).json;
  assert.equal(inv.number, 'RE-2026-001');
  assert.equal(inv.due_date, '2026-12-15');
  assert.equal(inv.totals.gross, '2551.00');
  assert.equal((await api(`billing/${inv.id}/payments`, 'POST', {date: '2026-12-06', amount: '100.00'})).status, 409, 'draft cannot be paid');
  await api(`billing/${inv.id}/status`, 'POST', {status: 'sent'});
  assert.equal((await api(`billing/${inv.id}/payments`, 'POST', {date: '2026-12-06', amount: '9999.00'})).status, 422);
  const part = (await api(`billing/${inv.id}/payments`, 'POST', {date: '2026-12-06', amount: '1000.00'})).json;
  assert.equal(part.totals.open, '1551.00');
  assert.equal(part.status, 'sent');
  const full = (await api(`billing/${inv.id}/payments`, 'POST', {date: '2026-12-07', amount: '1551.00'})).json;
  assert.equal(full.status, 'paid');
  assert.equal((await api('billing/' + inv.id, 'PUT', {...full})).status, 409, 'paid invoice is locked');
  // Ledger received both payments
  const flow = (await api('cash-flow')).json.find(x => x.currency === 'EUR');
  assert.equal(flow.income, '2551.00');
  // Summary and undo of a payment
  const list = (await api('billing')).json;
  assert.equal(list.summary.paidYear, '2551.00');
  assert.equal(list.summary.taxReserve, '765.30');
  const undone = (await api(`billing/${inv.id}/payments/${full.payments[1].id}`, 'DELETE')).json;
  assert.equal(undone.status, 'sent');
  assert.equal((await api('cash-flow')).json.find(x => x.currency === 'EUR').income, '1000.00');
  // Manual invoice validation and draft deletion
  assert.equal((await api('billing', 'POST', {kind: 'invoice', client: 'X', lines: [{description: 'a', quantity: '1', unit_price: '1.005'}]})).status, 422);
  const draft = (await api('billing', 'POST', {kind: 'invoice', client: 'Kunde', vat_mode: 'de19', lines: [{description: 'Service', quantity: '1', unit_price: '100'}]})).json;
  assert.equal(draft.totals.gross, '119.00');
  assert.equal(draft.number, 'RE-' + new Date().getUTCFullYear() + '-002');
  assert.equal((await api('billing/' + draft.id, 'DELETE')).status, 200);
  console.log('Passed billing integration: settings, quote from PV order, edit, status flow, invoice from quote, numbering, due date, partial/full payment, lock, ledger link, tax reserve, undo, validation.');
} finally { app.close(); await pool.end(); }
