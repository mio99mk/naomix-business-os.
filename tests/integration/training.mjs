// End-to-end test of /api/v1/train/* against a real MySQL/MariaDB database.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

process.env.BOOKS_DIR = await mkdtemp(join(tmpdir(), 'naomix-books-'));
const {createPool, migrate} = await import('../../server/db.mjs');
const {hashPassword} = await import('../../server/auth.mjs');
const {createApp} = await import('../../server/http.mjs');

const url = process.env.TEST_DATABASE_URL;
if (!url) throw Error('Set TEST_DATABASE_URL');
const origin = 'https://naomix.invalid';
const pool = createPool(url);
await migrate(pool);
const email = randomUUID() + '@example.invalid', password = 'training-test-password';
await pool.query('INSERT INTO users(id,email,password_hash) VALUES(?,?,?)', [randomUUID(), email, await hashPassword(password)]);
const app = createApp({pool, origin, distDir: null}).listen(0);
const base = `http://127.0.0.1:${app.address().port}`;
let cookie;
const day = '2026-12-05';
async function api(path, method = 'GET', data, headers = {}) {
  const res = await fetch(new URL('/api/v1/train/' + path, base), {method, headers: {Origin: origin, 'Content-Type': 'application/json', Cookie: cookie, ...headers}, body: data === undefined ? undefined : (Buffer.isBuffer(data) ? data : JSON.stringify(data))});
  const type = res.headers.get('content-type') || '';
  return {status: res.status, json: type.includes('json') ? await res.json() : null, res};
}
try {
  const login = await fetch(base + '/api/v1/login', {method: 'POST', headers: {Origin: origin, 'Content-Type': 'application/json'}, body: JSON.stringify({username: email, password})});
  cookie = login.headers.get('set-cookie').split(';')[0];

  // Overview seeds the 20 Journey thoughts once
  const today = await api('today?date=' + day);
  assert.equal(today.status, 200);
  assert.equal(today.json.memory.total, 20);
  assert.ok(today.json.drill.total > 1000);
  assert.equal((await api('today?date=' + day)).json.memory.total, 20, 'seeding happens once');

  // 10× drill: target 3 for speed; case-sensitive German
  assert.equal((await api('settings', 'PUT', {drill_target: 3})).status, 200);
  const list = await api('vocab?type=noun&limit=5');
  assert.equal(list.status, 200);
  const word = list.json.items[0];
  assert.equal(word.progress.status, 'new');
  const lower = await api(`vocab/${word.id}/rep`, 'POST', {de: word.de.toLowerCase(), mk: word.mk.split(' / ')[0]});
  assert.equal(lower.json.ok, false);
  assert.equal(lower.json.hint, 'case');
  assert.equal(lower.json.progress.mistakes, 1);
  for (let i = 1; i <= 3; i++) {
    const rep = await api(`vocab/${word.id}/rep`, 'POST', {de: word.de, mk: word.mk.split(' / ')[0]});
    assert.equal(rep.json.ok, true);
    assert.equal(rep.json.progress.reps, i);
  }
  const after = (await api('vocab?q=' + encodeURIComponent(word.de) + '&limit=200')).json.items.find(v => v.id === word.id);
  assert.equal(after.progress.status, 'mastered');
  assert.ok(Date.parse(after.progress.due_at) > Date.now());
  const verb = (await api('vocab?type=verb&limit=1')).json.items[0];
  assert.ok(verb.verb?.perfekt, 'verbs carry generated forms');
  const custom = await api('vocab/custom', 'POST', {de: 'der Dachhaken', mk: 'кука за покрив', type: 'noun', explanation_de: 'Ein Haken, der die Schiene am Dach hält.'});
  assert.equal(custom.status, 201);
  assert.equal((await api(`vocab/${custom.json.id}/rep`, 'POST', {de: 'der Dachhaken', mk: 'кука за покрив'})).json.ok, true);
  assert.equal((await api('vocab?level=' + encodeURIComponent('Мои'))).json.total, 1);
  assert.equal((await api('grammar')).json.length >= 15, true);

  // Memorised text: case-sensitive, in order
  const mem = (await api('memory?date=' + day)).json;
  assert.equal(mem.texts.length, 20);
  const first = mem.texts[0];
  const wrong = await api(`memory/${first.id}/recall?date=${day}`, 'POST', {typed: first.body.toLowerCase()});
  assert.equal(wrong.json.perfect, false);
  const right = await api(`memory/${first.id}/recall?date=${day}`, 'POST', {typed: first.body});
  assert.equal(right.json.perfect, true);
  assert.equal(right.json.perfectDays, 1);
  assert.equal((await api(`memory/${first.id}/recall?date=${day}`, 'POST', {typed: first.body})).json.perfectDays, 1, 'one perfect day per day');
  assert.equal((await api('today?date=' + day)).json.memory.perfectToday, 1);
  const own = await api('memory', 'POST', {title: 'Мое правило', body: 'Прво безбедност, потоа брзина.'});
  assert.equal(own.status, 201);

  // Habits with skip that keeps the streak
  const habit = await api('habits', 'POST', {name: '10 германски глаголи', identity: 'Јас сум човек што учи германски', slot: 'morning'});
  assert.equal(habit.status, 201);
  for (const [date, status] of [['2026-12-02', 'done'], ['2026-12-03', 'skip'], ['2026-12-04', 'done'], ['2026-12-05', 'done']])
    assert.equal((await api(`habits/${habit.json.id}/log/${date}`, 'PUT', {status})).status, 200);
  assert.equal((await api(`habits/${habit.json.id}/log/2099-01-01`, 'PUT', {status: 'done'})).status, 422);
  const habits = (await api('habits?date=' + day)).json;
  assert.deepEqual(habits[0].streak, {current: 3, best: 3});
  assert.equal(habits[0].today, 'done');

  // Books: plan, session, highlight → memorise, file
  const book = await api('books?date=' + day, 'POST', {title: 'Atomic Habits', author: 'James Clear', pages: 320, target_date: '2026-12-14'});
  assert.equal(book.status, 201);
  assert.equal((await api(`books/${book.json.id}/session?date=${day}`, 'POST', {start_page: 0, end_page: 40, minutes: 50})).status, 201);
  const shelf = (await api('books?date=' + day)).json;
  assert.equal(shelf[0].current_page, 40);
  assert.equal(shelf[0].quota.perDay, 32, 'goal stays fixed from the start of the day');
  assert.equal(shelf[0].readToday, 40);
  assert.equal(shelf[0].pagesPerHour, 48);
  const hl = await api(`books/${book.json.id}/highlights`, 'POST', {page: 12, text: 'Ти паѓаш на нивото на твоите системи.'});
  assert.equal((await api(`books/${book.json.id}/highlights/${hl.json.id}/memorize`, 'POST', {})).status, 201);
  const pdf = Buffer.from('%PDF-1.4\n%test\n');
  assert.equal((await api(`books/${book.json.id}/file`, 'PUT', pdf, {'Content-Type': 'application/pdf', 'X-File-Name': 'atomic.pdf'})).status, 200);
  assert.equal((await api(`books/${book.json.id}/file`, 'PUT', pdf, {'Content-Type': 'text/html'})).status, 415);
  const file = await api(`books/${book.json.id}/file`);
  assert.equal(file.res.headers.get('content-type'), 'application/pdf');
  const today2 = (await api('today?date=' + day)).json;
  assert.equal(today2.books[0].readToday, 40);
  assert.equal(today2.memory.total, 22);
  // Lernen courses: index, lesson, server-side grading, learned after two correct in a row
  const courses = (await api('courses')).json;
  assert.equal(courses.length, 9);
  const firstLesson = courses.find(c => c.id === 'deutsch').lessons[0];
  const lesson = (await api('courses/deutsch/' + firstLesson.id)).json;
  assert.ok(lesson.items.length > 50 && lesson.notes.length && lesson.vocabIds.length > 10);
  const mc = lesson.items.find(i => i.k === 'mc'), gap = lesson.items.find(i => i.k === 'gap');
  assert.equal((await api(`courses/deutsch/${firstLesson.id}/answer`, 'POST', {item: mc.id, answer: mc.o[1]})).json.ok, false);
  assert.equal((await api(`courses/deutsch/${firstLesson.id}/answer`, 'POST', {item: mc.id, answer: mc.o[0]})).json.progress.learned, false);
  const learned = (await api(`courses/deutsch/${firstLesson.id}/answer`, 'POST', {item: mc.id, answer: mc.o[0]})).json;
  assert.equal(learned.progress.learned, true);
  assert.equal(learned.progress.streak, 2);
  const gapWrong = (await api(`courses/deutsch/${firstLesson.id}/answer`, 'POST', {item: gap.id, answer: gap.a[0].toLowerCase()})).json;
  assert.equal(gapWrong.ok, gap.a[0] === gap.a[0].toLowerCase(), 'gap answers are case-sensitive');
  assert.equal((await api(`courses/deutsch/${firstLesson.id}/answer`, 'POST', {item: 'nope', answer: 'x'})).status, 422);
  const lessonAfter = (await api('courses')).json.find(c => c.id === 'deutsch').lessons[0];
  assert.deepEqual([lessonAfter.seen, lessonAfter.learned], [2, 1]);
  assert.equal((await api('vocab?ids=' + lesson.vocabIds.slice(0, 3).join(','))).json.total, 3);

  console.log('Passed training integration: seeding, 10× drill (case-sensitive), custom words, grammar, recall, habits with skip, books with plan, sessions, highlights and PDF storage.');
} finally {
  app.close(); await pool.end();
}
