// Lernen on naomix.pro: Goethe-style exams and the progress transfer from naomix.eu's lernen.sqlite.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp, mkdir, readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';

const tmp = await mkdtemp(join(tmpdir(), 'naomix-lernen-'));
process.env.JOURNEY_DATA_DIR = join(tmp, 'data');
await mkdir(process.env.JOURNEY_DATA_DIR);
const bau = JSON.parse(await readFile(new URL('../../content/german/courses/bau.json', import.meta.url), 'utf8'));
const items = new Map(bau.lessons.flatMap(l => l.items.map(i => [i.id, i])));
const [first, second] = bau.lessons[0].items;

const {createPool, migrate} = await import('../../server/db.mjs');
const {hashPassword} = await import('../../server/auth.mjs');
const {createApp} = await import('../../server/http.mjs');
const pool = createPool(process.env.TEST_DATABASE_URL);
await migrate(pool);
const origin = 'https://naomix.invalid', email = randomUUID() + '@example.invalid', password = 'lernen-test-password';
const userId = randomUUID();
await pool.query('INSERT INTO users(id,email,password_hash) VALUES(?,?,?)', [userId, email, await hashPassword(password)]);
const app = createApp({pool, origin, distDir: null}).listen(0);
const base = `http://127.0.0.1:${app.address().port}`;
let cookie;
const api = async (path, method = 'GET', data) => {
  const r = await fetch(base + '/api/v1/train/' + path, {method, headers: {Origin: origin, 'Content-Type': 'application/json', Cookie: cookie}, body: data === undefined ? undefined : JSON.stringify(data)});
  return {status: r.status, json: await r.json().catch(() => null)};
};
try {
  const login = await fetch(base + '/api/v1/login', {method: 'POST', headers: {Origin: origin, 'Content-Type': 'application/json'}, body: JSON.stringify({username: email, password})});
  cookie = login.headers.get('set-cookie').split(';')[0];

  // Transfer: no database yet, then a lernen.sqlite like naomix.eu's (owner uid 3, a learner uid 4)
  assert.equal((await api('lernen-import', 'POST', {confirm: true})).status, 409);
  const src = new DatabaseSync(join(tmp, 'data', 'lernen.sqlite'));
  src.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY, username TEXT UNIQUE, name TEXT, role TEXT, pass TEXT, created INTEGER);
CREATE TABLE progress(uid INTEGER, course TEXT, lesson TEXT, best INTEGER, passed INTEGER, tests INTEGER, last INTEGER, PRIMARY KEY(uid, course, lesson));
CREATE TABLE items(uid INTEGER, item TEXT, ok INTEGER, bad INTEGER, streak INTEGER, last INTEGER, PRIMARY KEY(uid, item));
CREATE TABLE log(id INTEGER PRIMARY KEY, uid INTEGER, course TEXT, lesson TEXT, mode TEXT, score INTEGER, total INTEGER, secs INTEGER, ts INTEGER);
CREATE TABLE settings(k TEXT PRIMARY KEY, v TEXT);
INSERT INTO settings VALUES('fokus_owner','3');`);
  src.prepare('INSERT INTO items VALUES(?,?,?,?,?,?)').run(3, first.id, 4, 1, 3, 1764900000);
  src.prepare('INSERT INTO items VALUES(?,?,?,?,?,?)').run(3, second.id, 1, 2, 0, 1764900000);
  src.prepare('INSERT INTO items VALUES(?,?,?,?,?,?)').run(3, 'gone-123', 1, 0, 1, 1764900000);
  src.prepare('INSERT INTO items VALUES(?,?,?,?,?,?)').run(4, bau.lessons[0].items[2].id, 9, 0, 9, 1764900000);
  src.prepare('INSERT INTO progress VALUES(?,?,?,?,?,?,?)').run(3, 'bau', 'b01', 85, 1, 2, 1764900000);
  src.prepare('INSERT INTO progress VALUES(?,?,?,?,?,?,?)').run(3, 'unknown', 'x', 50, 0, 1, 1764900000);
  src.prepare('INSERT INTO log VALUES(?,?,?,?,?,?,?,?,?)').run(1, 3, 'bau', 'b01', 'test', 17, 20, 300, 1764900000);
  src.prepare('INSERT INTO log VALUES(?,?,?,?,?,?,?,?,?)').run(2, 4, 'bau', 'b01', 'test', 20, 20, 100, 1764900000);
  src.close();
  assert.equal((await api('lernen-import', 'POST', {})).status, 422);
  const imp = (await api('lernen-import', 'POST', {confirm: true})).json;
  assert.deepEqual(imp.counts, {items: 2, learned: 1, unmatched: 1, lessons: 1, log: 1}, 'only the owner, only known items and courses');
  const again = (await api('lernen-import', 'POST', {confirm: true})).json;
  assert.deepEqual(again.counts, imp.counts, 'safe to run again');
  const p = (await pool.query('SELECT right_count, wrong_count, streak, learned_at FROM lesson_progress WHERE user_id=? AND item_id=?', [userId, first.id])).rows[0];
  assert.deepEqual([p.right_count, p.wrong_count, p.streak, p.learned_at !== null], [4, 1, 3, true]);
  assert.equal(Number((await pool.query("SELECT COUNT(*) n FROM study_log WHERE user_id=? AND source='lernen'", [userId])).rows[0].n), 1, 'log not doubled');
  const course = (await api('courses')).json.find(c => c.id === 'bau');
  assert.equal(course.lessons[0].learned, 1, 'course overview shows the transferred progress');

  // Exams
  assert.equal((await api('exams', 'POST', {course: 'nope'})).status, 404);
  const ex = await api('exams', 'POST', {course: 'bau', upto: 'b03'});
  assert.equal(ex.status, 201);
  const e = ex.json;
  assert.equal(e.minutes, 30);
  assert.deepEqual(e.parts.map(x => [x.id, x.questions.length]), [['lesen', 12], ['schreiben', 8], ['satzbau', 5]]);
  const qs = e.parts.flatMap(x => x.questions);
  assert.ok(qs.every(q => !('a' in q)), 'no answers sent to the page');
  const allowed = new Set(bau.lessons.slice(0, 3).flatMap(l => l.items.map(i => i.id)));
  assert.ok(qs.every(q => allowed.has(q.id)), 'only lessons up to b03');
  const answers = {};
  for (const q of qs) { const it = items.get(q.id); answers[q.id] = it.k === 'gap' || it.k === 'ord' ? it.a[0] : it.o[0]; }
  for (const q of e.parts[0].questions.slice(0, 3)) answers[q.id] = 'погрешно';
  const res = await api(`exams/${e.id}/submit`, 'POST', {answers});
  assert.equal(res.status, 200);
  assert.deepEqual([res.json.score, res.json.total, res.json.percent, res.json.passed, res.json.late], [22, 25, 88, true, false]);
  assert.equal(res.json.grade, 'gut');
  assert.equal(res.json.parts[0].score, 9);
  assert.equal(res.json.wrong.length, 3);
  assert.equal((await api(`exams/${e.id}/submit`, 'POST', {answers})).status, 409, 'one submission only');
  // Late: the deadline passed more than a minute ago
  const ex2 = (await api('exams', 'POST', {course: 'bau'})).json;
  await pool.query('UPDATE exams SET deadline=DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 5 MINUTE) WHERE id=?', [ex2.id]);
  const late = (await api(`exams/${ex2.id}/submit`, 'POST', {answers: {}})).json;
  assert.deepEqual([late.late, late.passed], [true, false]);
  const hist = (await api('exams')).json;
  assert.equal(hist.length, 2);
  assert.equal(hist.find(h => h.id === e.id).percent, 88);
  assert.equal((await api(`exams/${e.id}`)).json.result.score, 22);
  // Another person cannot see or submit this exam
  const other = randomUUID() + '@example.invalid';
  await pool.query('INSERT INTO users(id,email,password_hash) VALUES(?,?,?)', [randomUUID(), other, await hashPassword(password)]);
  const l2 = await fetch(base + '/api/v1/login', {method: 'POST', headers: {Origin: origin, 'Content-Type': 'application/json'}, body: JSON.stringify({username: other, password})});
  const mine = cookie; cookie = l2.headers.get('set-cookie').split(';')[0];
  assert.equal((await api(`exams/${e.id}`)).status, 404);
  assert.equal((await api('exams')).json.length, 0);
  cookie = mine;
  console.log('Passed Lernen integration: progress transfer (owner only, known items, idempotent, learned rule, log), exams (parts, range, no answers leaked, grading, Goethe grade, one submission, late, history, isolation).');
} finally { app.close(); await pool.end(); }
