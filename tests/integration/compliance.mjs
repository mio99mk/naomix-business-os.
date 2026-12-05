// Compliance module against MySQL/MariaDB: catalogue, owner state, renewals in the command centre, 12-month sites.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const {createPool, migrate} = await import('../../server/db.mjs');
const {hashPassword} = await import('../../server/auth.mjs');
const {createApp} = await import('../../server/http.mjs');
const pool = createPool(process.env.TEST_DATABASE_URL);
await migrate(pool);
const origin = 'https://naomix.invalid', user = randomUUID(), ws = randomUUID(), other = randomUUID();
await pool.query('INSERT INTO users(id,email,password_hash) VALUES(?,?,?)', [user, user + '@example.invalid', await hashPassword('compliance-test-1')]);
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
  const login = await fetch(base + '/api/v1/login', {method: 'POST', headers: {Origin: origin, 'Content-Type': 'application/json'}, body: JSON.stringify({username: user + '@example.invalid', password: 'compliance-test-1'})});
  cookie = login.headers.get('set-cookie').split(';')[0];
  assert.equal((await api(other + '/compliance')).status, 403);
  let C = (await api(ws + '/compliance?date=2026-12-05')).json;
  assert.equal(C.items.length, 26);
  assert.ok(C.items.every(i => i.sources.length && i.status.state === 'open'));
  assert.deepEqual([C.summary.done, C.summary.attention, C.wages.elektro, C.wages.statutory], [0, 26, 14.93, 13.9]);
  assert.equal(C.timeline.length, 9);
  // State, note, validity; validation; unknown item
  assert.equal((await api(ws + '/compliance/DE-10', 'PUT', {state: 'done', valid_until: '2027-02-01', note: 'FA Chemnitz-Süd, St.-Nr. test'})).status, 200);
  assert.equal((await api(ws + '/compliance/DE-09', 'PUT', {state: 'na'})).status, 200);
  assert.equal((await api(ws + '/compliance/DE-09', 'PUT', {state: 'maybe'})).status, 422);
  assert.equal((await api(ws + '/compliance/XX-99', 'PUT', {state: 'done'})).status, 404);
  assert.equal((await api(other + '/compliance/DE-10', 'PUT', {state: 'done'})).status, 403);
  C = (await api(ws + '/compliance?date=2026-12-05')).json;
  const fsb = C.items.find(i => i.id === 'DE-10').status;
  assert.deepEqual([fsb.state, fsb.valid_until, fsb.due, fsb.note], ['done', '2027-02-01', true, 'FA Chemnitz-Süd, St.-Nr. test']);
  assert.deepEqual([C.summary.done, C.summary.na], [1, 1]);
  // Update keeps one row
  await api(ws + '/compliance/DE-10', 'PUT', {state: 'done', valid_until: '2029-11-30', note: ''});
  assert.equal((await pool.query('SELECT note FROM compliance_status WHERE workspace_id=? AND item_id=?', [ws, 'DE-10'])).rows[0].note, null);
  // 12-month counter and command centre alerts
  await pool.query("INSERT INTO pv_orders(workspace_id,id,number,title,status,start_date,end_date) VALUES(?,?,'PV-2026-001','Halle Nord','montage','2026-02-01',NULL),(?,?,'PV-2026-002','EFH','accepted','2026-03-01','2026-03-20'),(?,?,'PV-2026-003','neu','planned',NULL,NULL)", [ws, randomUUID(), ws, randomUUID(), ws, randomUUID()]);
  C = (await api(ws + '/compliance?date=2026-12-05')).json;
  assert.deepEqual(C.sites.map(s => [s.number, s.level, s.open]), [['PV-2026-001', 'high', true], ['PV-2026-002', 'ok', false]]);
  await api(ws + '/compliance/DE-10', 'PUT', {state: 'done', valid_until: '2027-01-20'});
  const K = (await api(ws + '/kpi?date=2026-12-05')).json;
  const comp = K.alerts.filter(a => a.kind === 'compliance');
  assert.ok(comp.some(a => /Freistellungsbescheinigung/.test(a.text) && a.level === 'overdue'), 'renewal reminder in command centre');
  assert.ok(comp.some(a => /10 месеци на градилиште: PV-2026-001/.test(a.text)), '10-month site warning');
  console.log('Passed compliance integration: 26 sourced obligations, state/note/validity per workspace, validation, access, renewal reminders and 10-month site warnings in the command centre, 12-month counter, minimum wages, timeline.');
} finally { app.close(); await pool.end(); }
