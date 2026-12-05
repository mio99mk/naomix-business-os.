import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const {createPool, migrate} = await import('../../server/db.mjs');
const {hashPassword} = await import('../../server/auth.mjs');
const {createApp} = await import('../../server/http.mjs');
const pool = createPool(process.env.TEST_DATABASE_URL);
await migrate(pool);
const origin = 'https://naomix.invalid', user = randomUUID(), w = randomUUID();
await pool.query('INSERT INTO users(id,email,password_hash) VALUES(?,?,?)', [user, user + '@example.invalid', await hashPassword('partner-test-pass1')]);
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
  const login = await fetch(base + '/api/v1/login', {method: 'POST', headers: {Origin: origin, 'Content-Type': 'application/json'}, body: JSON.stringify({username: user + '@example.invalid', password: 'partner-test-pass1'})});
  cookie = login.headers.get('set-cookie').split(';')[0];
  const order = (await api('pv', 'POST', {title: 'EFH Müller', address: 'Hauptstr. 1, Leipzig', kwp: '12.30', modules: 28, price: '2460.00', start_date: '2027-03-08', end_date: '2027-03-09', needs_language: 'de'})).json;
  const a = (await api('partners', 'POST', {name: 'Montáž Novák SZČO', country: 'SK', languages: ['sk', 'de'], regions: 'Leipzig, Dresden', team_size: 3, has_vehicle: true, has_tools: true, kwp_rate: '150', rating: 5})).json.id;
  const b = (await api('partners', 'POST', {name: 'Team Horváth s.r.o.', legal_form: 'sro', country: 'SK', languages: 'sk', kwp_rate: '140', rating: 4})).json.id;
  assert.equal((await api('partners', 'POST', {name: 'X', languages: ['xx']})).status, 422);
  for (const type of ['trade_license', 'liability_insurance', 'safety_training', 'a1', 'freistellung']) {
    assert.equal((await api(`partners/${a}/evidence`, 'POST', {type, valid_until: '2027-12-31', verified: true})).status, 201);
    await api(`partners/${b}/evidence`, 'POST', {type, valid_until: type === 'a1' ? '2027-01-31' : '2027-12-31', verified: type !== 'freistellung'});
  }
  const match = (await api('partners/match?order=' + order.id)).json;
  assert.equal(match.partners[0].id, a);
  assert.equal(match.partners[0].check.eligible, true);
  assert.ok(match.partners[0].score > 50);
  const blocked = match.partners.find(p => p.id === b);
  assert.equal(blocked.check.eligible, false);
  assert.deepEqual(blocked.check.expired, ['a1']);
  assert.deepEqual(blocked.check.unverified, ['freistellung']);
  assert.equal(blocked.check.languageOk, false);
  assert.equal(blocked.score, null, 'blocked partners are not ranked');
  // Hard gate on assignment
  const refused = await api('partners/assign', 'PUT', {order_id: order.id, partner_id: b});
  assert.equal(refused.status, 422);
  assert.equal((await api('partners/assign', 'PUT', {order_id: order.id, partner_id: a})).status, 200);
  assert.equal((await api('pv/' + order.id)).json.partner_id, a);
  // AC work now needs an electrician → partner A no longer eligible
  const o = (await api('pv/' + order.id)).json;
  await api('pv/' + order.id, 'PUT', {...o, needs_ac: true});
  assert.equal((await api('partners/match?order=' + order.id)).json.partners.find(p => p.id === a).check.missing.includes('electrician'), true);
  const list = (await api('partners')).json;
  assert.equal(list.partners.length, 2);
  assert.ok(list.types.a1);
  assert.equal((await api('partners/' + a, 'DELETE')).status, 200);
  assert.equal((await api('pv/' + order.id)).json.partner_id, null, 'assignment removed with partner');
  console.log('Passed partners integration: register, evidence, hard gates (missing/unverified/expired/language/AC), ranking, gated assignment, delete.');
} finally { app.close(); await pool.end(); }
