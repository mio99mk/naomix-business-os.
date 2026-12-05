// Session management: list devices, end one, end all others.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const {createPool, migrate} = await import('../../server/db.mjs');
const {hashPassword} = await import('../../server/auth.mjs');
const {createApp} = await import('../../server/http.mjs');
const pool = createPool(process.env.TEST_DATABASE_URL);
await migrate(pool);
const origin = 'https://naomix.invalid', user = randomUUID(), other = randomUUID();
for (const [id, pass] of [[user, 'sessions-test-pass-1'], [other, 'sessions-test-pass-2']]) await pool.query('INSERT INTO users(id,email,password_hash) VALUES(?,?,?)', [id, id + '@example.invalid', await hashPassword(pass)]);
const app = createApp({pool, origin, distDir: null}).listen(0);
const base = `http://127.0.0.1:${app.address().port}`;
const login = async (id, pass, ua) => (await fetch(base + '/api/v1/login', {method: 'POST', headers: {Origin: origin, 'Content-Type': 'application/json', 'User-Agent': ua}, body: JSON.stringify({username: id + '@example.invalid', password: pass})})).headers.get('set-cookie').split(';')[0];
const api = async (cookie, path, method = 'GET', data) => {
  const r = await fetch(base + '/api/v1/' + path, {method, headers: {Origin: origin, 'Content-Type': 'application/json', Cookie: cookie}, body: data === undefined ? undefined : JSON.stringify(data)});
  return {status: r.status, json: await r.json().catch(() => null)};
};
try {
  const phone = await login(user, 'sessions-test-pass-1', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1');
  const laptop = await login(user, 'sessions-test-pass-1', 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0 Safari/537.36');
  const tablet = await login(user, 'sessions-test-pass-1', 'Mozilla/5.0 (Linux; Android 14) Firefox/130.0');
  const foreign = await login(other, 'sessions-test-pass-2', 'curl/8');
  let L = (await api(laptop, 'sessions')).json;
  assert.equal(L.length, 3, 'only own sessions');
  assert.deepEqual(L.filter(s => s.current).map(s => s.device), ['Windows · Chrome']);
  assert.ok(L.every(s => /^[a-f0-9]{16}$/.test(s.id) && s.created && s.expires));
  const phoneId = L.find(s => s.device === 'iPhone · Safari').id;
  const meId = L.find(s => s.current).id;
  assert.equal((await api(laptop, 'sessions/' + meId, 'DELETE')).status, 404, 'cannot end the current one here');
  assert.equal((await api(foreign, 'sessions/' + phoneId, 'DELETE')).status, 404, 'cannot end another user session');
  assert.equal((await api(laptop, 'sessions/' + phoneId, 'DELETE')).status, 200);
  assert.equal((await api(phone, 'sessions')).status, 401, 'phone signed out');
  assert.equal((await api(laptop, 'sessions/others', 'POST', {})).json.ended, 1);
  assert.equal((await api(tablet, 'sessions')).status, 401, 'tablet signed out');
  assert.equal((await api(laptop, 'sessions')).json.length, 1);
  assert.equal((await api(foreign, 'sessions')).json.length, 1, 'other user untouched');
  assert.equal((await api('', 'sessions')).status, 401);
  // Failed logins: counted in the database per account; 10 in 15 minutes lock the account, other accounts unaffected
  const tryLogin = async (id, pass) => (await fetch(base + '/api/v1/login', {method: 'POST', headers: {Origin: origin, 'Content-Type': 'application/json'}, body: JSON.stringify({username: id + '@example.invalid', password: pass})})).status;
  await pool.query('DELETE FROM login_failures');
  const victim = randomUUID();
  await pool.query('INSERT INTO users(id,email,password_hash) VALUES(?,?,?)', [victim, victim + '@example.invalid', await hashPassword('sessions-test-pass-3')]);
  for (let i = 0; i < 5; i++) assert.equal(await tryLogin(victim, 'wrong-password-123'), 401);
  assert.equal(await tryLogin(victim, 'sessions-test-pass-3'), 200, 'success clears the account counter');
  assert.equal(Number((await pool.query('SELECT COUNT(*) AS n FROM login_failures')).rows[0].n), 0);
  const fails = [];
  for (let i = 0; i < 10; i++) fails.push(await tryLogin(victim, 'wrong-password-123'));
  assert.deepEqual(fails, Array(10).fill(401));
  assert.equal(await tryLogin(victim, 'sessions-test-pass-3'), 429, 'locked even with the right password');
  assert.equal(await tryLogin(other, 'sessions-test-pass-2'), 200, 'other accounts unaffected');
  await pool.query("UPDATE login_failures SET at = at - INTERVAL 16 MINUTE");
  assert.equal(await tryLogin(victim, 'sessions-test-pass-3'), 200, 'unlocked after 15 minutes');
  console.log('Passed sessions integration: device labels, own sessions only, end one, end all others, current kept, other users untouched, failed-login lock per account in the database (10 in 15 min).');
} finally { app.close(); await pool.end(); }
