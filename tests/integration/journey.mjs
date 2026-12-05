// Journey on naomix.pro: page gate, assets, the Fokus-compatible API on MySQL and the
// data transfer from a fokus.sqlite like the one naomix.eu keeps.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp, mkdir, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';

const tmp = await mkdtemp(join(tmpdir(), 'naomix-journey-'));
process.env.JOURNEY_DATA_DIR = join(tmp, 'data');
process.env.LEGACY_SITE_ROOT = join(tmp, 'site');
process.env.PRO_DATA_DIR = join(tmp, 'pro');
await mkdir(join(tmp, 'data', 'fokus_files'), {recursive: true});
await mkdir(join(tmp, 'site', 'journey', 'private'), {recursive: true});
await mkdir(join(tmp, 'site', 'fokus', 'img'), {recursive: true});
await writeFile(join(tmp, 'site', 'journey', 'index.php'), "<?php\nrequire __DIR__ . '/gate.inc.php';\n?>\n<!doctype html><html><body>JOURNEY PAGE<script>var x=1;</script></body></html>");
await writeFile(join(tmp, 'site', 'journey', 'gate.inc.php'), '<?php secret();');
await writeFile(join(tmp, 'site', 'journey', 'private', 'sara-exercises.pdf'), '%PDF-1.4 sara');
await writeFile(join(tmp, 'site', 'fokus', 'img', 'sky.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
await writeFile(join(tmp, 'data', 'fokus_files', 'a'.repeat(24)), '%PDF-1.4 book');
await writeFile(join(tmp, 'data', 'fokus_files', 'a'.repeat(24) + '.m'), 'application/pdf');

// A fokus.sqlite with the same schema as naomix.eu; owner uid 7, plus another user's row.
const src = new DatabaseSync(join(tmp, 'data', 'fokus.sqlite'));
src.exec(`CREATE TABLE items(id INTEGER PRIMARY KEY, uid INTEGER NOT NULL, type TEXT NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL);
CREATE TABLE item_log(id INTEGER PRIMARY KEY, uid INTEGER NOT NULL, item_id INTEGER NOT NULL, type TEXT NOT NULL, op TEXT NOT NULL, data TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE stats(uid INTEGER NOT NULL, date TEXT NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(uid, date));
CREATE TABLE hlog(uid INTEGER NOT NULL, hid TEXT NOT NULL, d TEXT NOT NULL, s TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', at TEXT NOT NULL DEFAULT '', upd INTEGER NOT NULL, cnt INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(uid, hid, d));
CREATE TABLE mood(uid INTEGER NOT NULL, d TEXT NOT NULL, am INTEGER, pm INTEGER, st INTEGER, en INTEGER, upd INTEGER NOT NULL, PRIMARY KEY(uid, d));
CREATE TABLE kv(k TEXT PRIMARY KEY, v TEXT);`);
src.prepare('INSERT INTO items VALUES(?,?,?,?,?,?)').run(41, 7, 'goal', JSON.stringify({n: 'Резерва', target: 1000}), 1700000000, 1700000000);
src.prepare('INSERT INTO items VALUES(?,?,?,?,?,?)').run(42, 7, 'task', JSON.stringify({title: 'Понуда', goal: 41}), 1700000001, 1700000001);
src.prepare('INSERT INTO items VALUES(?,?,?,?,?,?)').run(43, 7, 'pref', JSON.stringify({theme: 'light', a: {b: 1}}), 1700000002, 1700000002);
src.prepare('INSERT INTO items VALUES(?,?,?,?,?,?)').run(44, 9, 'task', JSON.stringify({title: 'someone else'}), 1700000003, 1700000003);
src.prepare('INSERT INTO hlog VALUES(?,?,?,?,?,?,?,?)').run(7, 'water', '2026-12-04', 'c', '', '07:30', 1700000100, 8);
src.prepare('INSERT INTO mood VALUES(?,?,?,?,?,?,?)').run(7, '2026-12-04', 7, 6, 3, 8, 1700000100);
src.prepare('INSERT INTO stats VALUES(?,?,?,?)').run(7, '2026-12-04', JSON.stringify({h: 9.5}), 1700000100);
src.prepare('INSERT INTO item_log VALUES(?,?,?,?,?,?,?)').run(1, 7, 42, 'task', 'upd', JSON.stringify({title: 'Понуда стара'}), 1700000050);
src.prepare('INSERT INTO kv VALUES(?,?)').run('cu_key', 'pk_test');
src.prepare('INSERT INTO kv VALUES(?,?)').run('push_subs', JSON.stringify([{endpoint: 'https://old.example/eu'}]));
src.close();
const lern = new DatabaseSync(join(tmp, 'data', 'lernen.sqlite'));
lern.exec("CREATE TABLE settings(k TEXT PRIMARY KEY, v TEXT); INSERT INTO settings VALUES('fokus_owner','7');");
lern.close();

const {createPool, migrate} = await import('../../server/db.mjs');
const {hashPassword} = await import('../../server/auth.mjs');
const {createApp} = await import('../../server/http.mjs');
const pool = createPool(process.env.TEST_DATABASE_URL);
await migrate(pool);
const origin = 'https://naomix.invalid', user = randomUUID();
await pool.query('INSERT INTO users(id,email,password_hash) VALUES(?,?,?)', [user, user + '@example.invalid', await hashPassword('journey-test-pass1')]);
const app = createApp({pool, origin, distDir: null}).listen(0);
const base = `http://127.0.0.1:${app.address().port}`;
let cookie;
const fk = async (a, body, extra = '') => {
  const r = await fetch(`${base}/fokus/api.php?a=${a}${extra}`, {method: body === undefined ? 'GET' : 'POST', redirect: 'manual', headers: {Origin: origin, 'X-NX': '1', 'Content-Type': 'application/json', Cookie: cookie}, body: body === undefined ? undefined : JSON.stringify(body)});
  return {status: r.status, json: (r.headers.get('content-type') || '').includes('json') ? await r.json() : null, r};
};
try {
  // Gate
  const anon = await fetch(base + '/journey/', {redirect: 'manual'});
  assert.equal(anon.status, 302);
  assert.equal(anon.headers.get('location'), '/workspace.html?to=journey');
  assert.equal((await fetch(base + '/fokus/api.php?a=all')).status, 401);
  const login = await fetch(base + '/api/v1/login', {method: 'POST', headers: {Origin: origin, 'Content-Type': 'application/json'}, body: JSON.stringify({username: user + '@example.invalid', password: 'journey-test-pass1'})});
  cookie = login.headers.get('set-cookie').split(';')[0];
  const page = await fetch(base + '/journey/', {headers: {Cookie: cookie}});
  const html = await page.text();
  assert.equal(page.status, 200);
  assert.ok(html.startsWith('<!doctype html>') && html.includes('JOURNEY PAGE') && !html.includes('<?php') && !html.includes('gate.inc'));
  assert.match(page.headers.get('content-security-policy'), /script-src 'self' 'unsafe-inline'/);
  assert.equal((await fetch(base + '/fokus/img/sky.jpg')).headers.get('content-type'), 'image/jpeg');
  assert.equal((await fetch(base + '/journey/gate.inc.php', {headers: {Cookie: cookie}})).status, 404, 'PHP files are never served');
  assert.equal((await fetch(base + '/fokus/img/../../journey/gate.inc.php')).status, 404);
  assert.equal((await fetch(base + '/journey/doc.php?f=sara', {headers: {Cookie: cookie}})).headers.get('content-type'), 'application/pdf');
  // CSRF header required for POST
  assert.equal((await fetch(base + '/fokus/api.php?a=save', {method: 'POST', headers: {Origin: origin, Cookie: cookie, 'Content-Type': 'application/json'}, body: '{"type":"task","data":{}}'})).status, 403);
  // Transfer from fokus.sqlite
  const tr = await fetch(base + '/api/v1/import/journey/transfer', {method: 'POST', headers: {Origin: origin, Cookie: cookie, 'Content-Type': 'application/json'}, body: JSON.stringify({confirm: true})});
  const counts = (await tr.json()).counts;
  assert.deepEqual(counts, {items: 3, habitDays: 1, moodDays: 1, statDays: 1, history: 1, settings: 1, files: 1});
  const all = (await fk('all')).json;
  assert.deepEqual(all.items.map(i => i.id), [41, 42, 43], 'ids kept so task → goal links still work');
  assert.equal(all.items[1].data.goal, 41);
  assert.deepEqual(all.hl, [['water', '2026-12-04', 'c', '', '07:30', 8]]);
  assert.deepEqual(all.mood, [['2026-12-04', 7, 6, 3, 8]]);
  // Item life cycle
  const saved = (await fk('save', {type: 'task', data: {title: 'Нова задача', due: '2026-12-10'}})).json.item;
  assert.equal(saved.data.title, 'Нова задача');
  assert.equal((await fk('save', {type: 'virus', data: {}})).status, 400);
  assert.equal((await fk('save', {id: 42, type: 'task', data: {title: 'Понуда v2', goal: 41}})).json.item.data.title, 'Понуда v2');
  const hist = (await fk('hist')).json.rows;
  assert.ok(hist.some(h => h.item === 42 && h.op === 'upd'));
  assert.equal((await fk('del', {id: saved.id})).json.ok, true);
  const delta = (await fk('all', undefined, '&since=' + (Math.floor(Date.now() / 1000) - 5))).json;
  assert.equal(delta.delta, true);
  assert.ok(delta.deleted.includes(saved.id));
  const back = (await fk('restore', {id: (await fk('hist')).json.rows.find(h => h.item === saved.id && h.op === 'del').id})).json.item;
  assert.equal(back.data.title, 'Нова задача');
  // Habits, mood, settings patch, stats
  assert.equal((await fk('hlog', {rows: [{hid: 'read', d: '2026-12-05', s: 'c', k: 2}, {hid: 'bad id!', d: '2026-12-05', s: 'c'}]})).json.n, 1);
  assert.equal((await fk('mood', {d: '2026-12-05', k: 'en', v: 12})).json.ok, true);
  assert.equal((await fk('mood', {d: '2026-12-05', k: 'xx', v: 1})).status, 400);
  const all2 = (await fk('all')).json;
  assert.deepEqual(all2.mood.find(m => m[0] === '2026-12-05'), ['2026-12-05', null, null, null, 10]);
  const pref = (await fk('ppatch', {id: 43, set: [[['theme'], 'dark'], [['x', 'y'], 5]], del: [['a', 'b']]})).json.item;
  assert.deepEqual(pref.data, {theme: 'dark', a: {}, x: {y: 5}});
  assert.equal((await fk('stat', {date: '2026-12-05', data: {h: 8}})).json.ok, true);
  assert.equal((await fk('stats', undefined, '&from=2026-12-01')).json.rows.length, 2);
  // Files
  const up = await fetch(base + '/fokus/api.php?a=fput&mime=application/pdf', {method: 'POST', headers: {Origin: origin, 'X-NX': '1', Cookie: cookie}, body: Buffer.from('%PDF-1.4 new')});
  const file = await up.json();
  assert.match(file.id, /^[a-f0-9]{24}$/);
  assert.equal((await fetch(base + '/fokus/api.php?a=fput&mime=application/pdf', {method: 'POST', headers: {Origin: origin, 'X-NX': '1', Cookie: cookie}, body: Buffer.from('<html>x')})).status, 400);
  assert.equal(await (await fetch(`${base}/fokus/api.php?a=fget&id=${'a'.repeat(24)}`, {headers: {Cookie: cookie}})).text(), '%PDF-1.4 book', 'transferred file is served');
  assert.equal((await fk('fdel', undefined, '&id=' + file.id)).status, 200);
  // Backup import (Извоз → Увоз) and functions not yet moved
  assert.equal((await fk('import', {items: [{id: 41, type: 'goal', data: {n: 'Резерва'}}, {type: 'nope', data: {}}]})).json.count, 1);
  // AI: keys stay on the server, each provider gets the right request, the monthly budget is enforced
  delete process.env.ANTHROPIC_API_KEY;
  const {aiDeps} = await import('../../server/journey-ai.mjs');
  const calls = [];
  aiDeps.fetch = async (u2, init) => {
    calls.push({url: u2, headers: init.headers, body: JSON.parse(init.body)});
    const body = u2.includes('anthropic') ? {content: [{type: 'text', text: 'Здраво од Claude'}], usage: {input_tokens: 100000, output_tokens: 100000}}
      : u2.includes('openai') ? {choices: [{message: {content: 'Здраво од ChatGPT'}}], usage: {prompt_tokens: 10, completion_tokens: 10}}
      : {candidates: [{content: {parts: [{text: 'мисла', thought: true}, {text: 'Здраво од Gemini'}]}}], usageMetadata: {promptTokenCount: 5, candidatesTokenCount: 5}};
    return new Response(JSON.stringify(body), {status: 200, headers: {'content-type': 'application/json'}});
  };
  assert.equal((await fk('ai_key')).json.ready, false);
  assert.equal((await fk('ai', {messages: [{role: 'user', content: 'здраво'}]})).status, 409, 'no key → not connected');
  assert.equal((await fk('ai_key', {key: 'not a key'})).status, 400);
  const ant = 'sk-ant-' + 'a'.repeat(40), oai = 'sk-' + 'b'.repeat(40), gem = 'AIza' + 'c'.repeat(30);
  assert.equal((await fk('ai_key', {key: `paste: ${ant} wrkspc_abc123`, budget: 0.1})).json.ok, true);
  assert.equal((await fk('ai_key', {okey: oai, gkey: gem, gfree: true})).json.ok, true);
  assert.equal((await fk('ai_key', {okey: 'bad'})).status, 400);
  const st = (await fk('ai_key')).json;
  assert.deepEqual([st.ready, st.ws, st.openai, st.gemini, st.gfree, st.budget], [true, true, true, true, true, 0.1]);
  assert.ok(!JSON.stringify(st).includes('sk-') && !JSON.stringify(st).includes('AIza'), 'keys are never sent back');
  const c1 = (await fk('ai', {messages: [{role: 'user', content: 'Колку часа работев?'}, {role: 'user', content: 'и вчера?'}], context: 'Денес: 8 ч', image: 'AAAA'})).json;
  assert.equal(c1.text, 'Здраво од Claude');
  assert.equal(c1.model, 'Haiku');
  assert.equal(calls[0].headers['x-api-key'], ant);
  assert.equal(calls[0].headers['anthropic-workspace-id'], 'wrkspc_abc123');
  assert.equal(calls[0].body.model, 'claude-haiku-5-5');
  assert.equal(calls[0].body.messages.length, 1, 'same-role messages are merged');
  assert.equal(calls[0].body.messages[0].content[0].type, 'image');
  assert.match(calls[0].body.system, /Денес: 8 ч/);
  assert.equal(c1.cost, 0.06);
  const g = (await fk('ai', {prov: 'gemini', mode: 'deep', messages: [{role: 'user', content: 'x'}]})).json;
  assert.equal(g.text, 'Здраво од Gemini', 'thinking parts are dropped');
  assert.equal(calls[1].headers['x-goog-api-key'], gem);
  assert.match(calls[1].url, /gemini-3\.8-flash:generateContent$/);
  assert.equal(g.cost, 0, 'Gemini free tier');
  assert.equal((await fk('ai', {prov: 'openai', messages: [{role: 'user', content: 'x'}]})).json.text, 'Здраво од ChatGPT');
  assert.equal(calls[2].body.messages[0].role, 'system');
  assert.equal((await fk('ai', {messages: [{role: 'user', content: 'x'}]})).json.cost, 0.06);
  assert.equal((await fk('ai', {messages: [{role: 'user', content: 'x'}]})).status, 402, 'monthly budget (0.1 $) reached after 0.12 $');
  // Calendar (iCal) and company lookup, with fake outside services
  const {extDeps} = await import('../../server/journey-ext.mjs');
  const fetched = [];
  extDeps.fetch = async u2 => {
    fetched.push(u2);
    if (u2.includes('calendar.google.com')) return new Response('BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:Montage\nDTSTART:' + new Date().toISOString().slice(0, 10).replaceAll('-', '') + 'T060000Z\nDTEND:' + new Date().toISOString().slice(0, 10).replaceAll('-', '') + 'T140000Z\nEND:VEVENT\nEND:VCALENDAR', {status: 200});
    if (u2.includes('vies')) return Response.json({isValid: true, name: 'NAOMIX s.r.o.', address: 'Ulica 1\n 811 01 Bratislava'});
    if (u2.includes('rpo')) return Response.json({results: [{fullNames: [{value: 'Stará', validTo: '2020-01-01'}, {value: 'Firma s.r.o.'}], identifiers: [{value: '12345678'}], addresses: [{street: 'Hlavná', buildingNumber: '5', postalCodes: ['01001'], municipality: {value: 'Žilina'}}]}]});
    return new Response('', {status: 404});
  };
  assert.deepEqual((await fk('ics')).json, {ready: false, words: 'Работа|Arbeit|Montage|EKD|Baustelle|🔧', days: []});
  assert.equal((await fk('ics', {url: 'https://evil.example/cal.ics'})).status, 400, 'only Google Calendar iCal addresses');
  assert.equal((await fk('ics', {url: 'https://calendar.google.com/calendar/ical/abc%40group/private-xyz/basic.ics', words: 'Montage'})).json.ok, true);
  const cal = (await fk('ics')).json;
  assert.equal(cal.ready, true);
  assert.equal(Object.values(cal.days)[0].h, 8);
  await fk('ics');
  assert.equal(fetched.filter(x => x.includes('calendar')).length, 1, 'cached for 15 minutes');
  await fk('ics', undefined, '&fresh=1');
  assert.equal(fetched.filter(x => x.includes('calendar')).length, 2, 'fresh=1 reloads');
  const vies = (await fk('company', {q: 'SK 2121234567'})).json.list[0];
  assert.deepEqual([vies.src, vies.valid, vies.n, vies.addr, vies.vat], ['VIES', true, 'NAOMIX s.r.o.', 'Ulica 1 811 01 Bratislava', 'SK2121234567']);
  const rpo = (await fk('company', undefined, '&q=12345678')).json.list[0];
  assert.deepEqual([rpo.n, rpo.ico, rpo.addr, rpo.active], ['Firma s.r.o.', '12345678', 'Hlavná 5, 01001 Žilina', true]);
  assert.match(fetched.at(-1), /identifier=12345678/);
  assert.equal((await fk('company', {q: 'ab'})).status, 400);
  await fk('company', {q: 'Slovnaft'});
  assert.match(fetched.at(-1), /rpo\/v1\/search\?fullName=Slovnaft/, 'a name that looks like a VAT number goes to the register');
  // Reminders: push without payload signed with VAPID, sent once when due, private calendar feed
  const {pushDeps, pushTick} = await import('../../server/journey-push.mjs');
  const {createPublicKey, verify} = await import('node:crypto');
  const pushes = [];
  let pushStatus = 201;
  pushDeps.fetch = async (u2, init) => { pushes.push({url: u2, headers: init.headers}); return new Response(null, {status: pushStatus}); };
  pushDeps.now = () => Date.parse('2026-12-07T08:10:00Z'); // Monday 09:10 in Berlin, 5 minutes after Sara 1
  const rem = (await fk('remind')).json;
  assert.equal(Buffer.from(rem.vapid, 'base64url').length, 65);
  assert.match(rem.cal, /^https:\/\/naomix\.invalid\/fokus\/cal\.php\?k=[0-9a-f-]{36}\.[0-9a-f]{40}$/);
  assert.deepEqual(rem.list.slice(0, 3).map(r => r[0]), ['09:05', '12:05', '18:30'], 'Sara 1, Sara 2, evening list');
  assert.equal(rem.subs, 0);
  assert.equal((await fk('push_sub', {endpoint: 'http://insecure'})).status, 400);
  const subd = (await fk('push_sub', {endpoint: 'https://push.example/abc', test: true})).json;
  assert.deepEqual(subd, {ok: true, sent: 1});
  const auth = pushes[0].headers.Authorization;
  const [, jwt, k] = /^vapid t=([^,]+), k=(.+)$/.exec(auth);
  const [h64, c64, s64] = jwt.split('.');
  assert.equal(JSON.parse(Buffer.from(c64, 'base64url')).aud, 'https://push.example');
  const raw = Buffer.from(k, 'base64url');
  const pub = createPublicKey({key: {kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url')}, format: 'jwk'});
  assert.ok(verify('sha256', Buffer.from(`${h64}.${c64}`), {key: pub, dsaEncoding: 'ieee-p1363'}, Buffer.from(s64, 'base64url')), 'VAPID signature verifies');
  assert.equal(pushes[0].headers['Content-Length'], '0', 'no payload');
  assert.deepEqual((await fk('push_next')).json, {title: 'NAOMIX Journey', body: 'Потсетниците се вклучени ✓', url: '/journey/'});
  assert.equal(await pushTick(pool), 1, 'Sara 1 (09:05) is due');
  assert.equal(await pushTick(pool), 0, 'not twice');
  assert.match((await fk('push_next')).json.title, /^Сара/);
  pushStatus = 410;
  pushDeps.now = () => Date.parse('2026-12-07T11:06:00Z'); // 12:06 Berlin, Sara 2
  assert.equal(await pushTick(pool), 0);
  assert.equal((await fk('remind')).json.subs, 0, 'a gone subscription is removed');
  const feed = await fetch(rem.cal.replace('https://naomix.invalid', base));
  assert.equal(feed.headers.get('content-type'), 'text/calendar; charset=utf-8');
  const ical = await feed.text();
  assert.match(ical, /DTSTART;TZID=Europe\/Berlin:20261207T090500/);
  assert.match(ical, /BEGIN:VALARM/);
  assert.ok(ical.split('\r\n').every(l => Buffer.byteLength(l) <= 75), 'lines folded');
  assert.equal((await fetch(rem.cal.replace('https://naomix.invalid', base).slice(0, -1) + (rem.cal.endsWith('0') ? '1' : '0'))).status, 404, 'wrong key');
  // Retiring the old Journey: verified backup first, exact phrase, folder moved not deleted, redirect left behind
  const {existsSync} = await import('node:fs');
  const {readFile: rf, readdir: rd} = await import('node:fs/promises');
  const api = (p, body) => fetch(base + p, {method: body ? 'POST' : 'GET', headers: {Origin: origin, Cookie: cookie, 'Content-Type': 'application/json'}, body: body && JSON.stringify(body)});
  assert.equal((await (await api('/api/v1/journey/archive')).json()).archive, null);
  assert.equal((await api('/api/v1/journey/retire', {confirm: 'ИЗБРИШИ СТАРА JOURNEY'})).status, 409, 'no retire without a verified backup');
  assert.equal((await api('/api/v1/journey/archive', {})).status, 422);
  const arch = (await (await api('/api/v1/journey/archive', {confirm: true})).json()).archive;
  assert.equal(arch.verified, true);
  assert.deepEqual([arch.data['fokus.sqlite'].rows, arch.data['fokus.sqlite'].copyRows], [4, 4]);
  assert.deepEqual(arch.code, ['journey', 'fokus']);
  assert.ok(existsSync(join(tmp, 'pro', 'journey-site', 'journey', 'index.php')), 'private copy for naomix.pro');
  assert.ok(existsSync(join(tmp, 'pro', 'backups', arch.dir, 'data', 'fokus_files', 'a'.repeat(24))));
  assert.equal((await api('/api/v1/journey/retire', {confirm: 'избриши'})).status, 422, 'exact phrase only');
  const ret = await (await api('/api/v1/journey/retire', {confirm: 'ИЗБРИШИ СТАРА JOURNEY'})).json();
  assert.deepEqual([ret.moved, ret.redirect], [true, true]);
  assert.match(await rf(join(tmp, 'site', 'journey', 'index.php'), 'utf8'), /Location: https:\/\/naomix\.pro\/journey\//);
  assert.ok(!existsSync(join(tmp, 'site', 'journey', 'gate.inc.php')), 'old Journey gone from the site');
  assert.ok((await rd(join(tmp, 'pro', 'backups', arch.dir, 'removed-from-naomix.eu', 'journey'))).includes('gate.inc.php'), 'moved into the backup, restorable');
  assert.equal((await (await api('/api/v1/journey/retire', {confirm: 'ИЗБРИШИ СТАРА JOURNEY'})).json()).already, true, 'second run changes nothing');
  const after = await fetch(base + '/journey/', {headers: {Cookie: cookie}});
  assert.ok((await after.text()).includes('JOURNEY PAGE'), 'naomix.pro keeps serving Journey from its private copy');
  assert.equal((await fetch(base + '/journey/doc.php?f=sara', {headers: {Cookie: cookie}})).headers.get('content-type'), 'application/pdf');
  assert.equal((await fetch(base + '/fokus/img/sky.jpg')).status, 200);
  // Logout through Journey's own button ends the NAOMIX PRO session
  assert.equal((await fetch(base + '/login/api.php?a=logout', {method: 'POST', headers: {Origin: origin, 'X-NX': '1', Cookie: cookie, 'Content-Type': 'application/json'}, body: '{}'})).status, 200);
  assert.equal((await fk('all')).status, 401);
  console.log('Passed Journey integration: gate, assets, private PDF, CSRF, transfer (ids, habits, mood, stats, history, settings, files), items, delta, restore, hlog, mood, ppatch, stats, files, import, AI (Claude, Gemini, ChatGPT, keys hidden, budget), iCal work days, company lookup (RPO, VIES), reminders (VAPID push, once, gone subs, calendar feed), retire old Journey (verified backup, phrase, move, redirect), not-yet functions, logout.');
} finally { app.close(); await pool.end(); }
