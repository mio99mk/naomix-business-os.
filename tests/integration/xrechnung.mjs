// XRechnung download through the API: missing-data list, then a UBL file with the stored data.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const {createPool, migrate} = await import('../../server/db.mjs');
const {hashPassword} = await import('../../server/auth.mjs');
const {createApp} = await import('../../server/http.mjs');
const pool = createPool(process.env.TEST_DATABASE_URL);
await migrate(pool);
const origin = 'https://naomix.invalid', user = randomUUID(), ws = randomUUID();
await pool.query('INSERT INTO users(id,email,password_hash) VALUES(?,?,?)', [user, user + '@example.invalid', await hashPassword('xrechnung-test-1')]);
await pool.query("INSERT INTO workspaces(id,kind,name) VALUES(?,'company','x')", [ws]);
await pool.query("INSERT INTO memberships VALUES(?,?,'owner')", [user, ws]);
const app = createApp({pool, origin, distDir: null}).listen(0);
const base = `http://127.0.0.1:${app.address().port}`;
let cookie;
const call = async (path, method = 'GET', data) => {
  const r = await fetch(base + '/api/v1/workspaces/' + ws + '/billing' + path, {method, headers: {Origin: origin, 'Content-Type': 'application/json', Cookie: cookie}, body: data === undefined ? undefined : JSON.stringify(data)});
  const type = r.headers.get('content-type') || '';
  return {status: r.status, type, disposition: r.headers.get('content-disposition'), json: type.includes('json') ? await r.json() : null, text: type.includes('xml') ? await r.text() : null};
};
try {
  const login = await fetch(base + '/api/v1/login', {method: 'POST', headers: {Origin: origin, 'Content-Type': 'application/json'}, body: JSON.stringify({username: user + '@example.invalid', password: 'xrechnung-test-1'})});
  cookie = login.headers.get('set-cookie').split(';')[0];
  const inv = (await call('', 'POST', {kind: 'invoice', client: 'Muster Solar GmbH', client_address: 'Musterstraße 12', vat_mode: 'rc13b', issue_date: '2026-12-05', lines: [{description: 'Montage', quantity: '10', unit: 'Stk', unit_price: '40'}]})).json;
  let x = await call(`/${inv.id}/xrechnung`);
  assert.equal(x.status, 422);
  assert.deepEqual(x.json.missing.map(m => m.field).sort(), ['client_address', 'client_email', 'client_vat_id', 'service_date', 'settings.address', 'settings.email', 'settings.iban', 'settings.phone', 'settings.vat_id'].sort());
  assert.equal((await call('/settings', 'PUT', {company: 'Beispiel s.r.o.', address: 'Hlavná 5\n821 08 Bratislava', vat_id: 'SK2020123456', iban: 'SK3112000000198742637541', email: 'rechnung@example.invalid', phone: '+421 900 000 000', contact_name: 'Max Muster', country: 'SK', payment_days: 14, tax_reserve_pct: 25})).status, 200);
  assert.equal((await call('/settings', 'PUT', {company: 'X', country: 'sk', payment_days: 14, tax_reserve_pct: 25})).status, 422, 'country code');
  const cur = (await call(`/${inv.id}`)).json;
  assert.equal((await call(`/${inv.id}`, 'PUT', {...cur, client_address: 'Musterstraße 12\n06108 Halle (Saale)', client_email: 'buchhaltung@example.invalid', client_vat_id: 'DE123456789', buyer_reference: 'PO-4711', service_date: '01.12.2026 – 04.12.2026', lines: cur.lines, version: cur.version})).status, 200);
  x = await call(`/${inv.id}/xrechnung`);
  assert.equal(x.status, 200);
  assert.match(x.type, /application\/xml/);
  assert.match(x.disposition, /attachment; filename="XRechnung-RE-\d{4}-\d{3,4}\.xml"/);
  for (const s of ['xrechnung_3.0', `<cbc:ID>${cur.number}</cbc:ID>`, '<cbc:BuyerReference>PO-4711</cbc:BuyerReference>', '<cbc:ID>AE</cbc:ID>', '<cbc:PayableAmount currencyID="EUR">400.00</cbc:PayableAmount>', '<cbc:CompanyID>DE123456789</cbc:CompanyID>', '<cbc:Name>Max Muster</cbc:Name>', '<cbc:StartDate>2026-12-01</cbc:StartDate>']) assert.ok(x.text.includes(s), s);
  const quote = (await call('', 'POST', {kind: 'quote', client: 'Y', lines: [{description: 'a', quantity: '1', unit_price: '1'}]})).json;
  assert.ok((await call(`/${quote.id}/xrechnung`)).json.missing.some(m => m.field === 'kind'), 'quotes are not invoices');
  console.log('Passed XRechnung integration: missing-data list, settings (contact, country), buyer e-mail and reference, UBL download with §13b category, number, totals and file name, quotes refused.');
} finally { app.close(); await pool.end(); }
