// KPI / command centre and strategy tools against MySQL/MariaDB.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const {createPool, migrate} = await import('../../server/db.mjs');
const {hashPassword} = await import('../../server/auth.mjs');
const {createApp} = await import('../../server/http.mjs');
const {addDays} = await import('../../lib/kpi.mjs');

const pool = createPool(process.env.TEST_DATABASE_URL);
await migrate(pool);
const origin = 'https://naomix.invalid', user = randomUUID(), ws = randomUUID(), other = randomUUID();
await pool.query('INSERT INTO users(id,email,password_hash) VALUES(?,?,?)', [user, user + '@example.invalid', await hashPassword('insights-pass-1')]);
for (const w of [ws, other]) await pool.query("INSERT INTO workspaces(id,kind,name) VALUES(?,'company','x')", [w]);
await pool.query("INSERT INTO memberships VALUES(?,?,'owner')", [user, ws]);
const app = createApp({pool, origin, distDir: null}).listen(0);
const base = `http://127.0.0.1:${app.address().port}`;
let cookie;
const api = async (path, method = 'GET', data) => {
  const r = await fetch(base + '/api/v1/workspaces/' + path, {method, headers: {Origin: origin, 'Content-Type': 'application/json', Cookie: cookie}, body: data === undefined ? undefined : JSON.stringify(data)});
  return {status: r.status, json: await r.json().catch(() => null)};
};
const today = '2026-12-05';
try {
  const login = await fetch(base + '/api/v1/login', {method: 'POST', headers: {Origin: origin, 'Content-Type': 'application/json'}, body: JSON.stringify({username: user + '@example.invalid', password: 'insights-pass-1'})});
  cookie = login.headers.get('set-cookie').split(';')[0];
  assert.equal((await api(other + '/kpi')).status, 403);
  assert.equal((await api(other + '/strategy')).status, 403);

  // Strategy
  assert.equal((await api(ws + '/strategy', 'POST', {kind: 'risk', title: 'Пад од скеле', data: {probability: 9, impact: 1}})).status, 422);
  const risk = (await api(ws + '/strategy', 'POST', {kind: 'risk', title: 'Пад од скеле', data: {probability: 3, impact: 5, owner: 'Mio', mitigation: 'Обука, појаси', review: addDays(today, 5), status: 'open'}})).json;
  assert.deepEqual([risk.score, risk.level], [15, 'critical']);
  const dec = (await api(ws + '/strategy', 'POST', {kind: 'decision', title: 'Кој тим за Лајпциг', data: {criteria: [{name: 'Цена', weight: 5}, {name: 'Јазик DE', weight: 3}], options: [{name: 'Тим А', scores: [4, 2]}, {name: 'Тим Б', scores: [3, 5]}]}})).json;
  assert.equal(dec.best, 'Тим Б');
  await api(ws + '/strategy', 'POST', {kind: 'opportunity', title: 'Сервис за чистење панели', data: {market: 4, margin: 4, fit: 5, effort: 2, risk: 2, note: ''}});
  const goal = (await api(ws + '/strategy', 'POST', {kind: 'plan', title: '3 нови клиенти', data: {horizon: 90, due: '2027-03-01', note: 'потпишани понуди', done: false}})).json;
  await api(ws + '/strategy', 'POST', {kind: 'swot', title: 'NAOMIX 2027', data: {s: ['Искуство на покриви'], w: ['Мал тим'], o: ['Германски пазар'], t: ['Цени на модули']}});
  assert.equal((await api(ws + '/strategy/' + goal.id, 'PUT', {kind: 'plan', title: '3 нови клиенти', data: {horizon: 90, done: true, note: '', due: ''}, version: 1})).status, 200);
  assert.equal((await api(ws + '/strategy/' + goal.id, 'PUT', {kind: 'plan', title: 'x', data: {horizon: 90, done: false}, version: 1})).status, 409, 'stale version');
  const all = (await api(ws + '/strategy')).json;
  assert.equal(all.items.length, 5);
  assert.deepEqual(all.plans.find(p => p.horizon === 90), {horizon: 90, total: 1, done: 1, percent: 100});

  // KPI: an order starting soon, hours this week, one overdue and one paid invoice, an expiring partner proof
  const orderId = randomUUID();
  await pool.query("INSERT INTO pv_orders(workspace_id,id,number,title,status,kwp,start_date,end_date) VALUES(?,?,'PV-2026-001','EFH','planned',10.5,?,?)", [ws, orderId, addDays(today, 2), addDays(today, 30)]);
  await pool.query("INSERT INTO pv_time(workspace_id,order_id,date,kind,minutes,people) VALUES(?,?,?, 'work', 480, 2),(?,?,?, 'break', 30, 2)", [ws, orderId, '2026-12-01', ws, orderId, '2026-12-01']);
  const inv1 = randomUUID(), inv2 = randomUUID();
  await pool.query("INSERT INTO billing_docs(workspace_id,id,kind,number,status,client,issue_date,due_date,vat_mode) VALUES(?,?,'invoice','R-2026-001','sent','Solar GmbH','2026-11-10','2026-11-24','none'),(?,?,'invoice','R-2026-002','paid','Bau AG','2026-12-01','2026-12-15','none')", [ws, inv1, ws, inv2]);
  await pool.query("INSERT INTO billing_lines(workspace_id,doc_id,position,description,quantity,unit,unit_price) VALUES(?,?,1,'Montage',1,'Stk',1000.00),(?,?,1,'Montage',2,'Stk',750.00)", [ws, inv1, ws, inv2]);
  await pool.query("INSERT INTO billing_payments(workspace_id,doc_id,date,amount) VALUES(?,?,'2026-12-03',1500.00),(?,?,'2026-11-30',200.00)", [ws, inv2, ws, inv1]);
  const pid = randomUUID();
  await pool.query("INSERT INTO partners(workspace_id,id,name) VALUES(?,?,'Team Novak')", [ws, pid]).catch(async () => {
    const cols = (await pool.query("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='partners' AND IS_NULLABLE='NO' AND COLUMN_DEFAULT IS NULL")).rows.map(r => r.COLUMN_NAME);
    throw new Error('partners needs: ' + cols.join(','));
  });
  await pool.query("INSERT INTO partner_evidence(workspace_id,id,partner_id,type,valid_until) VALUES(?,?,?,'a1',?)", [ws, randomUUID(), pid, addDays(today, 10)]);
  const K = (await api(ws + '/kpi?date=' + today)).json;
  assert.deepEqual([K.tiles.activeOrders, K.tiles.kwpActive, K.tiles.hoursThisWeek, K.tiles.hoursLastWeek], [1, 10.5, 16, 0]);
  assert.deepEqual([K.tiles.openCents, K.tiles.overdueCents, K.tiles.overdueCount], [80000, 80000, 1]);
  assert.deepEqual(K.months.slice(-2), [{month: '2026-11', invoicedCents: 100000, paidCents: 20000}, {month: '2026-12', invoicedCents: 150000, paidCents: 150000}]);
  assert.equal(K.weeks.length, 8);
  assert.deepEqual(K.alerts.map(a => [a.kind, a.level]), [['invoice', 'overdue'], ['pv', 'soon'], ['risk', 'later'], ['partner', 'later']]);
  assert.equal(K.ordersByStatus.find(s => s.status === 'planned').count, 1);
  // Payment reminder on the overdue invoice: new due date, German letter, three levels at most, shown in the alerts
  const bill = (path, method = 'GET', data) => fetch(base + '/api/v1/workspaces/' + ws + '/billing/' + path, {method, headers: {Origin: origin, 'Content-Type': 'application/json', Cookie: cookie}, body: data && JSON.stringify(data)}).then(async r => ({status: r.status, json: await r.json()}));
  const rem = await bill(inv1 + '/reminders', 'POST', {});
  assert.equal(rem.status, 201);
  assert.equal(rem.json.level, 1);
  assert.match(rem.json.letter.body, /R-2026-001 vom 10\.11\.2026 über 800,00 €/);
  assert.equal((await bill(inv1 + '/reminders', 'POST', {})).status, 409, 'not again before the new due date');
  assert.equal((await bill(inv2 + '/reminders', 'POST', {})).status, 409, 'paid invoice');
  assert.equal((await bill(inv1 + '/reminders/1')).json.de, 'Zahlungserinnerung');
  assert.equal((await bill(inv1)).json.reminders.length, 1);
  const K2 = (await api(ws + '/kpi?date=' + rem.json.date)).json;
  const ia = K2.alerts.find(a => a.kind === 'invoice');
  assert.equal(ia.date, rem.json.new_due);
  assert.match(ia.text, /опомена 1/);
  console.log('Passed insights integration: strategy (validation, risk level, decision ranking, plans progress, versions, access), KPI (tiles, weekly hours, monthly invoicing, receivables, alerts from invoices, orders, risks and partner proofs), payment reminders (level, letter, new due date in the alerts).');
} finally { app.close(); await pool.end(); }
