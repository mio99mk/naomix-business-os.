// CRM against MySQL/MariaDB: activities, follow-ups (also in the command centre), conversion, templates.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const {createPool, migrate} = await import('../../server/db.mjs');
const {hashPassword} = await import('../../server/auth.mjs');
const {createApp} = await import('../../server/http.mjs');
const pool = createPool(process.env.TEST_DATABASE_URL);
await migrate(pool);
const origin = 'https://naomix.invalid', user = randomUUID(), ws = randomUUID(), other = randomUUID();
await pool.query('INSERT INTO users(id,email,password_hash) VALUES(?,?,?)', [user, user + '@example.invalid', await hashPassword('crm-test-pass-1')]);
for (const w of [ws, other]) await pool.query("INSERT INTO workspaces(id,kind,name) VALUES(?,'company','x')", [w]);
await pool.query("INSERT INTO memberships VALUES(?,?,'owner')", [user, ws]);
const app = createApp({pool, origin, distDir: null}).listen(0);
const base = `http://127.0.0.1:${app.address().port}`;
let cookie;
const api = async (path, method = 'GET', data) => {
  const r = await fetch(base + '/api/v1/workspaces/' + path, {method, headers: {Origin: origin, 'Content-Type': 'application/json', Cookie: cookie}, body: data === undefined ? undefined : JSON.stringify(data)});
  return {status: r.status, json: await r.json().catch(() => null)};
};
try {
  const login = await fetch(base + '/api/v1/login', {method: 'POST', headers: {Origin: origin, 'Content-Type': 'application/json'}, body: JSON.stringify({username: user + '@example.invalid', password: 'crm-test-pass-1'})});
  cookie = login.headers.get('set-cookie').split(';')[0];
  assert.equal((await api(other + '/crm')).status, 403);
  const lead = randomUUID(), lead2 = randomUUID(), foreign = randomUUID();
  await pool.query("INSERT INTO records(workspace_id,id,kind,title,status) VALUES(?,?,'lead','Solar Nord GmbH','done'),(?,?,'lead','EFH Meier','active'),(?,?,'task','x','draft')", [ws, lead, ws, lead2, ws, foreign]);
  for (const s of ['sent', 'accepted', 'rejected', 'draft', 'paid']) await pool.query("INSERT INTO billing_docs(workspace_id,id,kind,number,status,client,issue_date,vat_mode) VALUES(?,?,'quote',?,?,'x','2026-12-01','none')", [ws, randomUUID(), 'A-' + s, s]);
  assert.equal((await api(ws + '/crm', 'POST', {party: '', channel: 'call', date: '2026-12-05', summary: 'x'})).status, 422);
  assert.equal((await api(ws + '/crm', 'POST', {party: 'X', channel: 'fax', date: '2026-12-05', summary: 'x'})).status, 422);
  assert.equal((await api(ws + '/crm', 'POST', {record_id: foreign, party: 'X', channel: 'call', date: '2026-12-05', summary: 'x'})).status, 422, 'only leads, companies and contacts');
  const a1 = (await api(ws + '/crm', 'POST', {record_id: lead, party: 'Solar Nord GmbH', channel: 'call', date: '2026-12-01', summary: 'Понуда за 3 покриви', follow_up: '2026-12-03'})).json.id;
  await api(ws + '/crm', 'POST', {party: 'EFH Meier', channel: 'email', date: '2026-12-04', summary: 'Испратена понуда', follow_up: '2026-12-08'});
  await api(ws + '/crm', 'POST', {party: 'EFH Meier', channel: 'note', date: '2026-12-02', summary: 'Без follow-up'});
  const C = (await api(ws + '/crm?date=2026-12-05')).json;
  assert.equal(C.activities.length, 3);
  assert.deepEqual(C.followUps.map(f => [f.party, f.days]), [['Solar Nord GmbH', -2], ['EFH Meier', 3]]);
  assert.deepEqual(C.funnel, {leads: 2, leadsWon: 1, leadRate: 50, quotesSent: 4, accepted: 2, rejected: 1, open: 1, quoteRate: 67});
  assert.equal(C.records.length, 2);
  assert.equal(C.templates.templates.length, 6);
  const K = (await api(ws + '/kpi?date=2026-12-05')).json;
  assert.deepEqual(K.alerts.filter(a => a.kind === 'crm').map(a => a.level), ['overdue', 'soon']);
  assert.equal((await api(ws + '/crm/' + a1, 'PATCH', {follow_up: '2026-12-12'})).status, 200);
  assert.equal((await api(ws + '/crm?date=2026-12-05')).json.followUps[1].follow_up, '2026-12-12');
  assert.equal((await api(ws + '/crm/' + a1, 'PATCH', {done: true})).status, 200);
  assert.equal((await api(ws + '/crm?date=2026-12-05')).json.followUps.length, 1);
  assert.equal((await api(ws + '/crm/' + a1, 'PATCH', {done: 'yes'})).status, 422);
  assert.equal((await api(ws + '/crm/' + a1, 'DELETE')).status, 200);
  console.log('Passed CRM integration: activities (validation, record link), follow-ups (order, postpone, done, command centre), conversion funnel, templates, access.');
} finally { app.close(); await pool.end(); }
