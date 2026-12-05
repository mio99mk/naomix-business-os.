// Montage on naomix.pro: chat per PV order, the client's private link (view, messages, Abnahme)
// and the transfer of projects from the old naomix.eu/app (app.sqlite).
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp, mkdir, writeFile, readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
process.env.PV_DIR = await mkdtemp(join(tmpdir(), 'naomix-pv-'));
process.env.MONTAGE_DATA_DIR = await mkdtemp(join(tmpdir(), 'naomix-app-'));
const {createPool, migrate} = await import('../../server/db.mjs');
const {hashPassword} = await import('../../server/auth.mjs');
const {createApp} = await import('../../server/http.mjs');
const {checklist} = await import('../../lib/pv.mjs');

const pool = createPool(process.env.TEST_DATABASE_URL);
await migrate(pool);
const origin = 'https://naomix.invalid', user = randomUUID(), company = randomUUID();
await pool.query('INSERT INTO users(id,email,password_hash) VALUES(?,?,?)', [user, user + '@example.invalid', await hashPassword('montage-test-pass-1')]);
await pool.query("INSERT INTO workspaces(id,kind,name) VALUES(?,'company','x')", [company]);
await pool.query("INSERT INTO memberships VALUES(?,?,'owner')", [user, company]);
const app = createApp({pool, origin, distDir: null}).listen(0);
const base = `http://127.0.0.1:${app.address().port}`;
let cookie;
const api = async (path, method = 'GET', data, headers = {}) => {
  const res = await fetch(base + '/api/v1/workspaces/' + company + '/pv' + path, {method, headers: {Origin: origin, 'Content-Type': 'application/json', Cookie: cookie, ...headers}, body: data === undefined ? undefined : Buffer.isBuffer(data) ? data : JSON.stringify(data)});
  return {status: res.status, json: (res.headers.get('content-type') || '').includes('json') ? await res.json() : null};
};
const client = async (token, path = '', method = 'GET', data) => {
  const res = await fetch(base + '/api/v1/client/' + token + path, {method, headers: {Origin: origin, 'Content-Type': 'application/json'}, body: data === undefined ? undefined : JSON.stringify(data)});
  return {status: res.status, json: (res.headers.get('content-type') || '').includes('json') ? await res.json() : null, res};
};
const sig = 'data:image/png;base64,iVBORw0KGgo=';
try {
  const login = await fetch(base + '/api/v1/login', {method: 'POST', headers: {Origin: origin, 'Content-Type': 'application/json'}, body: JSON.stringify({username: user + '@example.invalid', password: 'montage-test-pass-1'})});
  cookie = login.headers.get('set-cookie').split(';')[0];
  const o = (await api('', 'POST', {title: 'EFH Schulz', client: 'Solar GmbH', contact: '+49 1', address: 'Ring 2, Halle', kwp: '9.90', price: '4200.00', notes: 'intern: Hund im Hof'})).json;
  const p = '/' + o.id;

  // Messages
  assert.equal((await api(p + '/messages', 'POST', {body: ''})).status, 422);
  assert.equal((await api(p + '/messages', 'POST', {body: 'Montage am Montag ab 7 Uhr', role: 'office'})).status, 201);
  assert.equal((await api(p + '/messages', 'POST', {body: 'Haken gesetzt', role: 'fitter', author: 'Monteur'})).status, 201);
  assert.deepEqual((await api(p + '/messages')).json.map(m => m.role), ['office', 'fitter']);

  // Client link
  const t1 = (await api(p + '/link', 'POST', {})).json.token;
  assert.match(t1, /^[a-f0-9]{40}$/);
  assert.equal((await api(p + '/link', 'POST', {})).json.token, t1, 'same link until renewed');
  assert.equal((await api(p)).json.clientToken, t1);
  const view = (await client(t1)).json;
  assert.deepEqual([view.title, view.address, view.status], ['EFH Schulz', 'Ring 2, Halle', 'planned']);
  const raw = JSON.stringify(view);
  assert.ok(!raw.includes('4200') && !raw.includes('Hund') && !raw.includes('+49') && !raw.includes('Solar GmbH'), 'no price, notes, contact or client company');
  assert.equal(view.messages.length, 2);
  assert.equal(view.canSign, false);
  assert.equal((await client(t1, '/messages', 'POST', {author: 'Herr Schulz', body: ''})).status, 422);
  assert.equal((await client(t1, '/messages', 'POST', {author: 'Herr Schulz', body: 'Bitte Tor offen lassen?'})).status, 201);
  assert.equal((await api(p + '/messages')).json.at(-1).role, 'client');
  assert.equal((await client(t1, '/sign', 'POST', {signer: 'Herr Schulz', signature: sig})).status, 409, 'no Abnahme before the photos');
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  for (const c of checklist) assert.equal((await api(p + '/photos', 'POST', jpeg, {'Content-Type': 'image/jpeg', 'X-Step': c.step, 'X-File-Name': c.step + '.jpg'})).status, 201);
  const v2 = (await client(t1)).json;
  assert.equal(v2.canSign, true);
  assert.equal(v2.photos.length, checklist.length);
  const img = await client(t1, '/photos/' + v2.photos[0].id);
  assert.equal(img.res.headers.get('content-type'), 'image/jpeg');
  assert.equal((await client(t1, '/photos/' + randomUUID())).status, 404);
  assert.equal((await client(t1, '/sign', 'POST', {signer: 'Herr Schulz', signature: 'nope'})).status, 422);
  assert.equal((await client(t1, '/sign', 'POST', {signer: 'Herr Schulz', place: 'Halle', signature: sig})).status, 200);
  assert.equal((await api(p)).json.status, 'accepted');
  assert.equal((await api(p)).json.acceptance.signer, 'Herr Schulz');
  assert.equal((await client(t1, '/sign', 'POST', {signer: 'X', signature: sig})).status, 409, 'signed once');
  const t2 = (await api(p + '/link', 'POST', {renew: true})).json.token;
  assert.notEqual(t2, t1);
  assert.equal((await client(t1)).status, 404, 'old link stops');
  assert.equal((await client(t2)).status, 200);
  assert.equal((await api(p + '/link', 'POST', {off: true})).json.token, null);
  assert.equal((await client(t2)).status, 404, 'switched off');
  assert.equal((await client('zz')).status, 404);

  // Transfer from naomix.eu/app
  assert.equal((await api('/import-montage', 'POST', {confirm: true})).status, 409, 'no app.sqlite yet');
  const dir = process.env.MONTAGE_DATA_DIR;
  await mkdir(join(dir, 'photos'));
  await writeFile(join(dir, 'photos', 'abc123.jpg'), jpeg);
  const src = new DatabaseSync(join(dir, 'app.sqlite'));
  src.exec(`CREATE TABLE projects(id TEXT PRIMARY KEY, data TEXT, token TEXT, updated INTEGER);
CREATE TABLE items(id TEXT PRIMARY KEY, pid TEXT, kind TEXT, data TEXT, ts INTEGER);`);
  src.prepare('INSERT INTO projects VALUES(?,?,?,?)').run('p1', JSON.stringify({name: 'Halle Nord', auftraggeber: 'Bau AG', kontakt: 'Frau K', strasse: 'Weg 3', ort: 'Leipzig', kwp: '24,5', module: 56, dach: 'Flachdach', preis: '9.800', termin: '2026-11-20', status: 'fertig', team: 'Mio, Ana', protocol: {kunde: 'Frau K', sig, signedAt: 1764000000000}}), '', 1764000000000);
  src.prepare('INSERT INTO projects VALUES(?,?,?,?)').run('p2', JSON.stringify({name: 'Garage', status: 'geplant', dach: 'Schrägdach Ziegel'}), '', 1764000000001);
  src.prepare('INSERT INTO items VALUES(?,?,?,?,?)').run('m1', 'p1', 'msgs', JSON.stringify({t: 'Fertig!', role: 'monteur', name: 'Mio'}), 1764000000000);
  src.prepare('INSERT INTO items VALUES(?,?,?,?,?)').run('h1', 'p1', 'hours', JSON.stringify({d: '2026-11-20', h: 7.5, who: 'Mio', note: 'DC'}), 1764000000000);
  src.prepare('INSERT INTO items VALUES(?,?,?,?,?)').run('f1', 'p1', 'photos', JSON.stringify({phase: 'haken', file: 'abc123.jpg', type: 'image/jpeg'}), 1764000000000);
  src.prepare('INSERT INTO items VALUES(?,?,?,?,?)').run('f2', 'p1', 'photos', JSON.stringify({phase: 'dc', file: 'missing.jpg', type: 'image/jpeg'}), 1764000000000);
  src.close();
  const imp = (await api('/import-montage', 'POST', {confirm: true})).json.counts;
  assert.deepEqual(imp, {projects: 2, existing: 0, messages: 1, hours: 1, photos: 1, missingPhotos: 1, signed: 1});
  const again = (await api('/import-montage', 'POST', {confirm: true})).json.counts;
  assert.deepEqual(again, {projects: 0, existing: 2, messages: 0, hours: 0, photos: 0, missingPhotos: 1, signed: 0}, 'safe to run again');
  const list = (await api('')).json;
  const halle = list.find(x => x.title === 'Halle Nord');
  assert.deepEqual([halle.client, halle.contact, halle.address, halle.kwp, halle.modules, halle.roof, halle.status, halle.start_date], ['Bau AG', 'Frau K', 'Weg 3, Leipzig', '24.50', 56, 'flat', 'accepted', '2026-11-20']);
  assert.equal(list.find(x => x.title === 'Garage').roof, 'tile');
  const d = (await api('/' + halle.id)).json;
  assert.deepEqual([d.photoList[0].step, d.time[0].minutes, d.acceptance.signer], ['hooks', 450, 'Frau K']);
  assert.match(d.notes, /Тим: Mio, Ana/);
  assert.equal((await readdir(join(process.env.PV_DIR, company, halle.id))).length, 1, 'photo file copied');
  console.log('Passed Montage integration: messages, client link (view without price/notes/contact, client message, photo, sign after photos, once, renew, off), transfer from naomix.eu/app (fields, roof, status, messages, hours, photos copied, missing photo counted, signature, idempotent).');
} finally { app.close(); await pool.end(); }
