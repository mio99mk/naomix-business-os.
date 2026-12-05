// Journey reminders on naomix.pro: the same list as naomix.eu (Sara, evening list, habit times,
// learning plan, open tasks), sent as Web Push without payload (the phone asks `a=push_next`
// for the text) and offered as a private calendar feed with alarms. Runs once a minute in the app.
import {createHmac, createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, sign, timingSafeEqual} from 'node:crypto';

export const pushDeps = {fetch: (...args) => fetch(...args), now: () => Date.now()}; // replaced in tests
const fail = (message, status = 400) => Object.assign(new Error(message), {status, fokus: true});
async function kvGet(db, u, k) { return (await db.query('SELECT v FROM j_kv WHERE user_id=? AND k=?', [u, k])).rows[0]?.v ?? ''; }
async function kvSet(db, u, k, v) { await db.query('INSERT INTO j_kv(user_id,k,v) VALUES(?,?,?) ON DUPLICATE KEY UPDATE v=VALUES(v)', [u, k, String(v)]); }
const parse = (s, d) => { try { return JSON.parse(s) ?? d; } catch { return d; } };
const b64u = buf => Buffer.from(buf).toString('base64url');

export function berlinNow(ms = pushDeps.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short'})
    .formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  return {d: `${p.year}-${p.month}-${p.day}`, m: Number(p.hour) * 60 + Number(p.minute), hm: `${p.hour}:${p.minute}`, dow: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday) + 1};
}
const hm = x => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(x)); return m ? Number(m[1]) * 60 + Number(m[2]) : -1; };
const dowOf = d => { const w = new Date(d + 'T12:00:00Z').getUTCDay(); return w === 0 ? 7 : w; };

async function pref(db, u) {
  const r = (await db.query("SELECT data FROM j_items WHERE user_id=? AND type='pref' ORDER BY id LIMIT 1", [u])).rows[0];
  return r ? parse(r.data, {}) : {};
}
async function dayDone(db, u, d) {
  for (const r of (await db.query("SELECT data FROM j_items WHERE user_id=? AND type='day' ORDER BY id", [u])).rows) { const x = parse(r.data, {}); if (x.date === d) return x.done || {}; }
  return {};
}
async function openTasks(db, u, d) {
  const o = [];
  for (const r of (await db.query("SELECT id, data FROM j_items WHERE user_id=? AND type='task'", [u])).rows) {
    const x = parse(r.data, {}), due = String(x.due || '');
    if (!x.done && due && due <= d) o.push({t: String(x.title || ''), due});
  }
  return o.sort((a, b) => a.due.localeCompare(b.due)).slice(0, 12);
}
const evList = p => p?.lists?.ev || [['e1', 'Германски 25 мин', '18:30'], ['e2', 'Движење 20 мин', '19:00'], ['e3', 'Облека и алат за утре', ''], ['e4', 'Телефонот настрана', '21:15']];

// [key, 'HH:MM', title, body, daily, url]
export async function reminders(db, u, d) {
  const p = await pref(db, u), o = [];
  const dn = Math.round((Date.parse(d + 'T00:00:00Z') - Date.parse('2026-01-01T00:00:00Z')) / 864e5), tq = p.tq && typeof p.tq === 'object' ? p.tq : {};
  for (const [k, t, name] of [['s1', '09:05', 'Пауза 1'], ['s2', '12:05', 'Пауза 2'], ['s3', '19:30', 'Вечер']]) {
    const L = Object.values(tq[k] || {}), q = L.length ? L[((dn % L.length) + L.length) % L.length] : null;
    o.push(['sara-' + k, t, 'Сара · ' + (q ? String(q[0]) : name), q ? [...String(q[1])].slice(0, 180).join('') : 'Одговори на прашањето од Сара.', true, '/journey/#sara-' + k]);
  }
  for (const e of evList(p)) if (e?.[2] && hm(e[2]) >= 0) o.push(['ev-' + e[0], String(e[2]), String(e[1]), 'Вечерва · NAOMIX Journey', true]);
  for (const [hid, st] of Object.entries(p.hab || {})) {
    if (!st?.on || !Array.isArray(st.rem)) continue;
    for (const t of st.rem) if (hm(t) >= 0) o.push([`hab-${hid}-${t}`, String(t), String(st.nm || 'Навика'), 'Време е за твојата навика.', true]);
  }
  const dw = dowOf(d);
  for (const r of p.bplrem || []) {
    if (!r || hm(r.t) < 0) continue;
    if (Array.isArray(r.days) && r.days.length && !r.days.map(Number).includes(dw)) continue;
    o.push([`bpl-${Number(r.id) || 0}-${d}`, String(r.t), [...String(r.title || 'Лекција')].slice(0, 120).join(''), 'План за учење · повторување и лекција', true]);
  }
  const tk = await openTasks(db, u, d);
  if (tk.length) o.push(['tasks-' + d, '18:15', `${tk.length} ${tk.length === 1 ? 'задача' : 'задачи'} за денес`, tk.slice(0, 3).map(t => t.t).join(' · '), false]);
  return o.sort((a, b) => hm(a[1]) - hm(b[1]));
}

async function vapid(db, u) {
  let pem = await kvGet(db, u, 'vapid_pem');
  try { if (pem) createPrivateKey(pem); } catch { pem = ''; }
  if (!pem) { pem = generateKeyPairSync('ec', {namedCurve: 'prime256v1'}).privateKey.export({type: 'pkcs8', format: 'pem'}); await kvSet(db, u, 'vapid_pem', pem); }
  const jwk = createPublicKey(createPrivateKey(pem)).export({format: 'jwk'});
  return {pem, pub: b64u(Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]))};
}
async function pushOne(key, endpoint) {
  let url;
  try { url = new URL(endpoint); } catch { return 0; }
  const head = b64u(JSON.stringify({typ: 'JWT', alg: 'ES256'}));
  const claims = b64u(JSON.stringify({aud: url.origin, exp: Math.floor(pushDeps.now() / 1000) + 43200, sub: 'mailto:' + (process.env.OWNER_EMAIL || 'journey@naomix.pro')}));
  const sig = sign('sha256', Buffer.from(`${head}.${claims}`), {key: key.pem, dsaEncoding: 'ieee-p1363'});
  try {
    const r = await pushDeps.fetch(endpoint, {method: 'POST', body: '', signal: AbortSignal.timeout(10000),
      headers: {Authorization: `vapid t=${head}.${claims}.${b64u(sig)}, k=${key.pub}`, TTL: '3600', Urgency: 'high', 'Content-Length': '0'}});
    return r.status;
  } catch { return 0; }
}
export async function pushAll(db, u, title, body, url = '') {
  const subs = parse(await kvGet(db, u, 'push_subs'), []);
  if (!subs.length) return 0;
  const q = parse(await kvGet(db, u, 'push_q'), []);
  q.push({t: title, b: body, u: url, at: Math.floor(pushDeps.now() / 1000)});
  await kvSet(db, u, 'push_q', JSON.stringify(q.slice(-10)));
  const key = await vapid(db, u), keep = [];
  let n = 0;
  for (const s of subs) { const c = await pushOne(key, String(s.endpoint || '')); if (c === 404 || c === 410) continue; keep.push(s); if (c >= 200 && c < 300) n++; }
  await kvSet(db, u, 'push_subs', JSON.stringify(keep));
  return n;
}

async function calSecret(db, u) {
  let k = await kvGet(db, u, 'mailkey');
  if (k.length < 32) { k = randomBytes(32).toString('hex'); await kvSet(db, u, 'mailkey', k); }
  return k;
}
export async function calToken(db, u) { return `${u}.${createHmac('sha256', await calSecret(db, u)).update(`cal|${u}`).digest('hex').slice(0, 40)}`; }

export async function remind(db, u, origin) {
  const key = await vapid(db, u), {d} = berlinNow();
  return {cal: `${origin}/fokus/cal.php?k=${await calToken(db, u)}`, vapid: key.pub, subs: parse(await kvGet(db, u, 'push_subs'), []).length,
    list: (await reminders(db, u, d)).map(r => [r[1], r[2]])};
}
export async function pushSub(db, u, input, ua) {
  if (!input?.endpoint || !/^https:\/\//.test(String(input.endpoint))) throw fail('Неважечка претплата.');
  const subs = parse(await kvGet(db, u, 'push_subs'), []).filter(x => x.endpoint !== input.endpoint);
  subs.push({endpoint: String(input.endpoint).slice(0, 1000), ua: String(ua || '').slice(0, 120), at: Math.floor(pushDeps.now() / 1000)});
  await kvSet(db, u, 'push_subs', JSON.stringify(subs.slice(-5)));
  return {ok: true, sent: input.test ? await pushAll(db, u, 'NAOMIX Journey', 'Потсетниците се вклучени ✓') : 0};
}
export async function pushNext(db, u) {
  const m = parse(await kvGet(db, u, 'push_q'), []).at(-1) || {t: 'NAOMIX Journey', b: 'Потсетник'};
  return {title: m.t, body: m.b, url: m.u || '/journey/'};
}

// Private calendar feed: /fokus/cal.php?k=<user>.<hmac>. Returns null for a wrong key.
export async function calFeed(db, k, origin) {
  const u = String(k || '').split('.')[0];
  if (!/^[0-9a-f-]{36}$/.test(u)) return null;
  const want = Buffer.from(await calToken(db, u)), got = Buffer.from(String(k));
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  const {d} = berlinNow(), esc = s => String(s).replace(/[\r\n]+/g, ' ').replace(/([,;\\])/g, '\\$1');
  const stamp = new Date(pushDeps.now()).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//NAOMIX//Journey//MK', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:NAOMIX Journey', 'X-WR-TIMEZONE:Europe/Berlin', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H'];
  for (const [key, t, title, body, daily] of await reminders(db, u, d)) {
    const [h, mi] = t.split(':');
    L.push('BEGIN:VEVENT', `UID:${key.replace(/[^a-z0-9-]/gi, '')}@journey.naomix.pro`, `DTSTAMP:${stamp}`, `DTSTART;TZID=Europe/Berlin:${d.replaceAll('-', '')}T${h.padStart(2, '0')}${mi}00`, 'DURATION:PT10M');
    if (daily) L.push('RRULE:FREQ=DAILY');
    L.push(`SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(`${body} · ${origin}/journey/`)}`, `URL:${origin}/journey/`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(title)}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT');
  }
  L.push('END:VCALENDAR');
  const fold = l => { const out = []; let b = Buffer.from(l); while (b.length > 74) { let c = 74; while (c > 0 && (b[c] & 0xc0) === 0x80) c--; out.push(b.subarray(0, c).toString()); b = Buffer.concat([Buffer.from(' '), b.subarray(c)]); } out.push(b.toString()); return out.join('\r\n'); };
  return L.map(fold).join('\r\n') + '\r\n';
}

// Every minute: send what became due in the last 20 minutes, once per day per key; skip evening items already ticked.
export async function pushTick(db) {
  const {d, m} = berlinNow();
  const users = (await db.query("SELECT user_id FROM j_kv WHERE k='push_subs' AND v NOT IN ('', '[]')")).rows.map(r => r.user_id);
  let sentCount = 0;
  for (const u of users) {
    const sentK = 'push_sent_' + d, sent = parse(await kvGet(db, u, sentK), []), done = await dayDone(db, u, d);
    let changed = false;
    for (const r of await reminders(db, u, d)) {
      const t = hm(r[1]);
      if (t < 0 || t > m || m - t > 20 || sent.includes(r[0])) continue;
      sent.push(r[0]); changed = true;
      if (r[0].startsWith('ev-') && done[r[0].slice(3)]) continue;
      sentCount += await pushAll(db, u, r[2], r[3], r[5] || '');
    }
    if (changed) { await kvSet(db, u, sentK, JSON.stringify(sent)); await db.query("DELETE FROM j_kv WHERE user_id=? AND k LIKE 'push_sent_%' AND k < ?", [u, 'push_sent_' + d]); }
  }
  return sentCount;
}
