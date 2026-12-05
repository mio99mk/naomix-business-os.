// Plantafel and Gantt against MySQL/MariaDB.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const {createPool, migrate} = await import('../../server/db.mjs');
const {hashPassword} = await import('../../server/auth.mjs');
const {createApp} = await import('../../server/http.mjs');
const pool = createPool(process.env.TEST_DATABASE_URL);
await migrate(pool);
const origin = 'https://naomix.invalid', user = randomUUID(), ws = randomUUID(), other = randomUUID();
await pool.query('INSERT INTO users(id,email,password_hash) VALUES(?,?,?)', [user, user + '@example.invalid', await hashPassword('plan-test-pass-1')]);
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
  const login = await fetch(base + '/api/v1/login', {method: 'POST', headers: {Origin: origin, 'Content-Type': 'application/json'}, body: JSON.stringify({username: user + '@example.invalid', password: 'plan-test-pass-1'})});
  cookie = login.headers.get('set-cookie').split(';')[0];
  assert.equal((await api(other + '/plan')).status, 403);
  const o1 = randomUUID(), o2 = randomUUID(), oOther = randomUUID();
  await pool.query("INSERT INTO pv_orders(workspace_id,id,number,title,status,start_date,end_date) VALUES(?,?,'PV-2026-001','EFH Halle','planned','2026-12-01','2026-12-03'),(?,?,'PV-2026-002','Halle Nord','montage','2026-11-25','2027-01-20'),(?,?,'PV-2026-009','fremd','planned',NULL,NULL)", [ws, o1, ws, o2, other, oOther]);
  assert.equal((await api(ws + '/plan/crew', 'POST', {name: ''})).status, 422);
  assert.equal((await api(ws + '/plan/crew', 'POST', {name: 'Тим А', color: 'red'})).status, 422);
  const a = (await api(ws + '/plan/crew', 'POST', {name: 'Тим А'})).json.id;
  const b = (await api(ws + '/plan/crew', 'POST', {name: 'Novak s.r.o.', color: '#7cc4ff'})).json.id;
  assert.equal((await api(ws + '/plan/cell', 'PUT', {crew_id: a, date: '2026-12-01', order_id: oOther})).status, 422, 'not another workspace order');
  for (const d of ['2026-12-01', '2026-12-02', '2026-12-03']) assert.equal((await api(ws + '/plan/cell', 'PUT', {crew_id: a, date: d, order_id: o1})).status, 200);
  await api(ws + '/plan/cell', 'PUT', {crew_id: b, date: '2026-12-02', order_id: o2, note: 'Скеле'});
  await api(ws + '/plan/cell', 'PUT', {crew_id: b, date: '2026-12-05', order_id: null, note: 'Сервис комбе'});
  let P = (await api(ws + '/plan?week=2026-12-03')).json;
  assert.deepEqual([P.monday, P.week, P.days.length], ['2026-11-30', 49, 7]);
  assert.equal(P.cells.length, 5);

  assert.deepEqual(P.utilisation.find(u => u.crew === a), {crew: a, booked: 3, workdays: 5});
  assert.deepEqual(P.planned[o1], ['2026-12-01', '2026-12-02', '2026-12-03']);
  assert.deepEqual(P.gantt.bars.map(x => x.number), ['PV-2026-002', 'PV-2026-001']);
  assert.equal(P.gantt.from, '2026-11-23');
  // Overwrite a day, clear another
  await api(ws + '/plan/cell', 'PUT', {crew_id: a, date: '2026-12-03', order_id: o2});
  await api(ws + '/plan/cell', 'PUT', {crew_id: b, date: '2026-12-05', order_id: null, note: ''});
  P = (await api(ws + '/plan?week=2026-12-03')).json;
  assert.equal(P.cells.find(c => c.crew_id === a && c.date === '2026-12-03').order_id, o2);
  assert.ok(!P.cells.some(c => c.crew_id === b && c.date === '2026-12-05'), 'empty day removed');
  // Copy into next week, only into empty days
  await api(ws + '/plan/cell', 'PUT', {crew_id: a, date: '2026-12-08', order_id: o2, note: 'веќе планирано'});
  assert.equal((await api(ws + '/plan/copy-week', 'POST', {from: '2026-12-01'})).json.copied, 3);
  const N = (await api(ws + '/plan?week=2026-12-07')).json;
  assert.equal(N.cells.length, 4);
  assert.equal(N.cells.find(c => c.crew_id === a && c.date === '2026-12-08').note, 'веќе планирано', 'nothing overwritten');
  // Inactive crew drops out of the board, cancelled order drops out of the palette
  assert.equal((await api(ws + '/plan/crew/' + b, 'PATCH', {active: false})).status, 200);
  await pool.query("UPDATE pv_orders SET status='cancelled' WHERE workspace_id=? AND id=?", [ws, o1]);
  P = (await api(ws + '/plan?week=2026-12-03')).json;
  assert.deepEqual([P.utilisation.length, P.orders.map(o => o.number)], [1, ['PV-2026-002']]);
  console.log('Passed plan integration: crews (validation, colours, inactive), cells (order, note, overwrite, clear, other workspace refused), utilisation, planned days, Gantt window, copy week without overwriting, access.');
} finally { app.close(); await pool.end(); }
