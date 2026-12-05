// Finance tools and ECB rates against MySQL/MariaDB (the ECB answer is a fake).
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const {createPool, migrate} = await import('../../server/db.mjs');
const {hashPassword} = await import('../../server/auth.mjs');
const {createApp} = await import('../../server/http.mjs');
const {fxDeps, resetFxThrottle} = await import('../../server/finance.mjs');

const pool = createPool(process.env.TEST_DATABASE_URL);
await migrate(pool);
const origin = 'https://naomix.invalid', user = randomUUID(), ws = randomUUID(), other = randomUUID();
await pool.query('INSERT INTO users(id,email,password_hash) VALUES(?,?,?)', [user, user + '@example.invalid', await hashPassword('finance-pass-1')]);
for (const w of [ws, other]) await pool.query("INSERT INTO workspaces(id,kind,name) VALUES(?,'company','x')", [w]);
await pool.query("INSERT INTO memberships VALUES(?,?,'owner')", [user, ws]);
const app = createApp({pool, origin, distDir: null}).listen(0);
const base = `http://127.0.0.1:${app.address().port}`;
let cookie, ecbCalls = 0;
fxDeps.now = () => Date.parse('2026-12-05T10:00:00Z');
fxDeps.fetch = async () => { ecbCalls++; return new Response(`<?xml version="1.0"?><gesmes:Envelope><Cube><Cube time='2026-12-04'><Cube currency='USD' rate='1.2500'/><Cube currency='CZK' rate='25.000'/></Cube></Cube></gesmes:Envelope>`, {status: 200}); };
resetFxThrottle();
const api = async (path, method = 'GET', data) => {
  const r = await fetch(base + '/api/v1/' + path, {method, headers: {Origin: origin, 'Content-Type': 'application/json', Cookie: cookie}, body: data === undefined ? undefined : JSON.stringify(data)});
  return {status: r.status, json: await r.json().catch(() => null)};
};
try {
  const login = await fetch(base + '/api/v1/login', {method: 'POST', headers: {Origin: origin, 'Content-Type': 'application/json'}, body: JSON.stringify({username: user + '@example.invalid', password: 'finance-pass-1'})});
  cookie = login.headers.get('set-cookie').split(';')[0];
  assert.equal((await api(`workspaces/${other}/finance`)).status, 403);
  const fx = (await api('fx')).json;
  assert.deepEqual([fx.date, fx.rates.CZK, fx.rates.USD], ['2026-12-04', 25, 1.25]);
  await api('fx');
  assert.equal(ecbCalls, 1, 'asks the ECB at most every 6 hours');

  assert.equal((await api(`workspaces/${ws}/finance`, 'POST', {kind: 'budget', title: 'Гориво', data: {limit: 'abc', keywords: ['aral']}})).status, 422);
  await api(`workspaces/${ws}/finance`, 'POST', {kind: 'budget', title: 'Гориво', data: {limit: '300.00', keywords: ['aral', 'shell']}});
  for (const [title, amount, currency, date] of [['ARAL Leipzig', '80.50', 'EUR', '2026-12-02'], ['Shell Brno', '2500.00', 'CZK', '2026-12-03'], ['Пица', '12.00', 'EUR', '2026-12-04'], ['Aral', '999.00', 'EUR', '2026-11-30']])
    await pool.query("INSERT INTO ledger_entries(workspace_id,id,title,date,direction,currency,amount) VALUES(?,?,?,?,'expense',?,?)", [ws, randomUUID(), title, date, currency, amount]);
  await api(`workspaces/${ws}/finance`, 'POST', {kind: 'debt', title: 'Лизинг комбе', data: {balance: '5000', rate: 12, payment: '200', lender: 'Bank'}});
  await api(`workspaces/${ws}/finance`, 'POST', {kind: 'debt', title: 'Картичка', data: {balance: '800', rate: 19.9, payment: '100', lender: ''}});
  const res = (await api(`workspaces/${ws}/finance`, 'POST', {kind: 'reserve', title: 'Данок', data: {target: '3000', saved: '1200', monthly: '300'}})).json;
  assert.deepEqual([res.percent, res.months], [40, 6]);
  const con = (await api(`workspaces/${ws}/finance`, 'POST', {kind: 'contract', title: 'Осигурување комбе', data: {end: '2026-12-31', noticeDays: 20, renewMonths: 12, monthly: '45.00', note: ''}})).json;
  assert.equal(con.cancelBy, '2026-12-11');
  assert.equal((await api(`workspaces/${ws}/finance`, 'POST', {kind: 'breakeven', title: 'PV месечно', data: {fixed: '2400', price: '180', cost: '100'}})).json.kwp, 30);
  assert.equal((await api(`workspaces/${ws}/finance`, 'POST', {kind: 'scenario', title: 'Зима', data: {revenue: '10000', costs: '7000', down: 50, up: 10, costUp: 0}})).json.cases[0].netCents, -200000);
  const F = (await api(`workspaces/${ws}/finance?month=2026-12&date=2026-12-05`)).json;
  assert.deepEqual([F.budget.budgets[0].spentCents, F.budget.budgets[0].count, F.budget.other.spentCents], [18050, 2, 1200]);
  assert.equal(F.items.find(i => i.title === 'Лизинг комбе').months, 29);
  assert.deepEqual(F.debtOrder.map(id => F.items.find(i => i.id === id).title), ['Картичка', 'Лизинг комбе']);
  assert.equal(F.fx.date, '2026-12-04');
  const K = (await api(`workspaces/${ws}/kpi?date=2026-12-05`)).json;
  assert.ok(K.alerts.some(a => a.kind === 'contract' && a.date === '2026-12-11'), 'cancel-by date reaches the command centre');
  const v1 = F.items.find(i => i.kind === 'reserve');
  assert.equal((await api(`workspaces/${ws}/finance/${v1.id}`, 'PUT', {kind: 'reserve', title: 'Данок', data: {target: '3000', saved: '3000', monthly: '0'}, version: 1})).status, 200);
  assert.equal((await api(`workspaces/${ws}/finance/${v1.id}`, 'PUT', {kind: 'reserve', title: 'Данок', data: {target: '3000', saved: '1', monthly: '0'}, version: 1})).status, 409);
  assert.equal((await api(`workspaces/${ws}/finance/${v1.id}`, 'DELETE')).status, 200);
  console.log('Passed finance integration: ECB rates (parse, store, throttle), budgets from the ledger with keywords and CZK conversion, debts and avalanche order, reserve, contract cancel-by in the command centre, break-even, scenarios, versions, access.');
} finally { app.close(); await pool.end(); }
