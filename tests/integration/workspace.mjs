// End-to-end API test against a real MySQL/MariaDB database.
// Starts the app in-process on a random port with a mock NAOMIX ID server.
// Requires TEST_DATABASE_URL pointing at a disposable, empty database.
import assert from 'node:assert/strict';
import http from 'node:http';
import {randomUUID} from 'node:crypto';
import {createPool, migrate} from '../../server/db.mjs';
import {bootstrapOwner} from '../../server/bootstrap.mjs';
import {createApp} from '../../server/http.mjs';

const url = process.env.TEST_DATABASE_URL;
if (!url) throw Error('Set TEST_DATABASE_URL to a disposable mysql:// database');
const origin = 'https://naomix.invalid';
const email = 'owner@example.invalid', password = 'integration-only-password', nextPassword = 'integration-second-password';

// Mock of naomix.eu/login/api.php: user "miodrag" with 2FA code 123456.
const idServer = http.createServer(async (req, res) => {
  let raw = ''; for await (const c of req) raw += c;
  const input = JSON.parse(raw || '{}');
  res.setHeader('Content-Type', 'application/json');
  if (input.username !== 'miodrag' || input.password !== 'id-password') { res.statusCode = 401; return res.end('{"error":"x"}'); }
  if (!input.code) return res.end('{"need2fa":true}');
  if (input.code !== '123456') { res.statusCode = 401; return res.end('{"error":"code"}'); }
  res.end('{"ok":true}');
}).listen(0);
const idUrl = `http://127.0.0.1:${idServer.address().port}/login/api.php`;

const pool = createPool(url);
await migrate(pool);
await migrate(pool); // second run must be a no-op
assert.equal(await bootstrapOwner(pool, email, password), true);
assert.equal(await bootstrapOwner(pool, 'other@example.invalid', password), false);
const app = createApp({pool, origin, distDir: null, identity: {url: idUrl, users: new Set(['miodrag'])}}).listen(0);
const base = `http://127.0.0.1:${app.address().port}`;

let cookie;
async function request(path, method = 'GET', data, extra = {}) {
  return fetch(new URL('/api/v1/' + path, base), {
    method, headers: {Origin: origin, 'Content-Type': 'application/json', ...(cookie && {Cookie: cookie}), ...extra},
    body: data === undefined ? undefined : (Buffer.isBuffer(data) ? data : JSON.stringify(data))
  });
}
try {
  assert.equal((await fetch(base + '/health')).status, 200);
  assert.equal((await request('me')).status, 401);
  assert.equal((await fetch(new URL('/api/v1/login', base), {method: 'POST', headers: {Origin: 'https://evil.invalid'}, body: '{}'})).status, 403);
  assert.equal((await request('login', 'POST', {username: email, password: 'wrong-password-123'})).status, 401);
  const login = await request('login', 'POST', {username: email, password});
  assert.equal(login.status, 200);
  cookie = login.headers.get('set-cookie').split(';')[0];
  const me = await (await request('me')).json();
  assert.equal(me.email, email);
  const workspace = me.workspaces.find(item => item.kind === 'personal');
  const company = me.workspaces.find(item => item.kind === 'company');
  const path = 'workspaces/' + workspace.id + '/';
  assert.equal((await request('workspaces/' + randomUUID() + '/memory')).status, 403);

  // Records with optimistic versioning and schedule
  const rec = await request(path + 'records', 'POST', {kind: 'task', title: 'Call K2 Systems'});
  assert.equal(rec.status, 201);
  const task = await rec.json();
  assert.equal(task.version, 1);
  assert.match(task.created_at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  const patched = await request(path + 'records/' + task.id, 'PATCH', {title: 'Call K2', status: 'active', version: 1, start_date: '2026-12-07', end_date: '2026-12-08'});
  assert.equal(patched.status, 200);
  assert.equal((await patched.json()).start_date, '2026-12-07');
  assert.equal((await request(path + 'records/' + task.id, 'PATCH', {title: 'Stale', status: 'done', version: 1})).status, 409);
  assert.equal((await request(path + 'records/' + task.id, 'PATCH', {title: 'x', status: 'done', version: 2, start_date: '2026-12-09', end_date: '2026-12-01'})).status, 422);
  assert.equal((await (await request('workspaces/' + company.id + '/records')).json()).length, 0, 'workspace isolation');

  // Memory and ledger
  const memory = {title: 'QA observation', details: 'integration fixture', source: 'test', category: 'decision', kind: 'fact', status: 'active', date: '2026-01-02'};
  const created = await request(path + 'memory', 'POST', memory);
  assert.equal(created.status, 201);
  const entry = await created.json();
  assert.equal(entry.date, '2026-01-02');
  assert.equal((await request(path + 'memory/' + entry.id, 'PUT', {...memory, status: 'archived', version: entry.version})).status, 200);
  assert.equal((await request(path + 'memory/' + entry.id, 'DELETE', {version: entry.version})).status, 409);
  assert.equal((await request(path + 'memory/' + entry.id, 'DELETE', {version: entry.version + 1})).status, 200);
  for (const amount of ['12.34', '0.10', '0.20']) assert.equal((await request(path + 'ledger', 'POST', {title: 'QA cash', date: '2026-01-02', direction: 'income', amount, currency: 'EUR'})).status, 201);
  const expense = await (await request(path + 'ledger', 'POST', {title: 'QA cost', date: '2026-01-03', direction: 'expense', amount: '2.64', currency: 'EUR'})).json();
  assert.equal(expense.amount, '2.64');
  const flow = (await (await request(path + 'cash-flow')).json()).find(x => x.currency === 'EUR');
  assert.deepEqual([flow.income, flow.expense, flow.net], ['12.64', '2.64', '10.00'], 'exact decimal cash flow');
  assert.equal((await request(path + 'ledger', 'POST', {title: 'bad', date: '2026-01-02', direction: 'income', amount: '1.005', currency: 'EUR'})).status, 422);

  // Academy
  assert.equal((await request('academy/threshold', 'PUT', {threshold: 90})).status, 200);
  const attempt = await request('academy/attempt/entrepreneurship', 'POST', {answers: [0, 0, 1]});
  assert.equal(attempt.status, 201);
  assert.deepEqual((await attempt.json()).answers, [0, 0, 1]);
  assert.equal((await request('academy/practice/entrepreneurship', 'PUT', {note: 'Called two installers', confidence: 3})).status, 200);
  assert.equal((await request('academy/practice/entrepreneurship', 'PUT', {note: 'Called three installers', confidence: 4})).status, 200);
  const state = await (await request('academy/state')).json();
  assert.equal(state.threshold, 90);
  assert.equal(state.attempts.length, 1);
  assert.equal(state.practice[0].confidence, 4);

  // Documents with version history
  const file = Buffer.from('%PDF-1.4 test');
  const up = await request(path + 'documents', 'POST', file, {'Content-Type': 'application/octet-stream', 'X-Document-Name': encodeURIComponent('Ugovor.pdf'), 'X-Expires-On': '2027-01-31', 'X-Record-Id': task.id});
  assert.equal(up.status, 201);
  const doc = await up.json();
  assert.equal(doc.byte_count, file.length);
  assert.equal(doc.expires_on, '2027-01-31');
  const replaced = await request(path + 'documents/' + doc.id, 'PUT', Buffer.from('v2'), {'Content-Type': 'application/octet-stream', 'X-Document-Name': 'Ugovor-v2.pdf', 'X-Document-Version': '1'});
  assert.equal(replaced.status, 200);
  assert.equal((await replaced.json()).version, 2);
  assert.equal(Buffer.from(await (await request(path + 'documents/' + doc.id + '/versions/1')).arrayBuffer()).toString(), file.toString());
  assert.equal((await request(path + 'documents', 'POST', file, {'X-Document-Name': 'x.pdf', 'X-Record-Id': randomUUID()})).status, 422);
  assert.equal((await request(path + 'documents/' + doc.id, 'DELETE')).status, 200);

  // Password change keeps the current session and rejects the old password
  assert.equal((await request('password', 'POST', {current: 'wrong-password-123', next: nextPassword})).status, 401);
  assert.equal((await request('password', 'POST', {current: password, next: nextPassword})).status, 200);
  assert.equal((await request('me')).status, 200);
  assert.equal((await request('logout', 'POST', {})).status, 200);
  assert.equal((await request('me')).status, 401);
  cookie = undefined;
  assert.equal((await request('login', 'POST', {username: email, password})).status, 401);
  assert.equal((await request('login', 'POST', {username: email, password: nextPassword})).status, 200);

  // NAOMIX ID with two-step code
  assert.equal((await request('login', 'POST', {username: 'stranger', password: 'id-password'})).status, 401);
  const step1 = await request('login', 'POST', {username: 'Miodrag', password: 'id-password'});
  assert.deepEqual(await step1.json(), {need2fa: true});
  assert.equal(step1.headers.get('set-cookie'), null);
  assert.equal((await request('login', 'POST', {username: 'miodrag', password: 'id-password', code: '000000'})).status, 401);
  const step2 = await request('login', 'POST', {username: 'miodrag', password: 'id-password', code: '123456'});
  assert.equal(step2.status, 200);
  cookie = step2.headers.get('set-cookie').split(';')[0];
  assert.equal((await (await request('me')).json()).email, email);
  console.log('Passed MySQL integration: health, origin check, sessions, isolation, records, versions, memory, exact cash flow, academy, documents, password change, NAOMIX ID 2FA.');
} finally {
  app.close(); idServer.close(); await pool.end();
}
