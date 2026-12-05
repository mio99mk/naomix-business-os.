// Journey on naomix.pro: work days from a Google Calendar iCal address (`a=ics`) and
// company lookup in the Slovak register RPO and EU VIES (`a=company`). Same contract as naomix.eu.
export const extDeps = {fetch: (...args) => fetch(...args), now: () => Date.now()}; // replaced in tests

const fail = (message, status = 400) => Object.assign(new Error(message), {status, fokus: true});
const cut = (s, n) => [...String(s ?? '')].slice(0, n).join('');
async function kvGet(db, u, k) { return (await db.query('SELECT v FROM j_kv WHERE user_id=? AND k=?', [u, k])).rows[0]?.v ?? ''; }
async function kvSet(db, u, k, v) { await db.query('INSERT INTO j_kv(user_id,k,v) VALUES(?,?,?) ON DUPLICATE KEY UPDATE v=VALUES(v)', [u, k, String(v)]); }

const TZ = 'Europe/Berlin';
const berlinParts = ms => Object.fromEntries(new Intl.DateTimeFormat('en-GB', {timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'})
  .formatToParts(new Date(ms)).filter(p => p.type !== 'literal').map(p => [p.type, p.value]));
// A wall-clock time in Berlin → epoch ms (two passes settle the DST offset).
function berlinToMs(y, mo, d, h, mi, s) {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s);
  let ms = guess;
  for (let i = 0; i < 2; i++) { const p = berlinParts(ms); ms = guess - (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, s) - ms); }
  return ms;
}
// DTSTART/DTEND match → {ms, date, time} in Berlin, or only the date for all-day events.
function stamp(m) {
  if (!m) return null;
  const [y, mo, d] = [m[2].slice(0, 4), m[2].slice(4, 6), m[2].slice(6, 8)].map(Number);
  if (!m[4]) return {date: m[2].slice(0, 4) + '-' + m[2].slice(4, 6) + '-' + m[2].slice(6, 8)};
  const [h, mi, s] = [m[4].slice(0, 2), m[4].slice(2, 4), m[4].slice(4, 6)].map(Number);
  const ms = m[0].endsWith('Z') ? Date.UTC(y, mo - 1, d, h, mi, s) : berlinToMs(y, mo, d, h, mi, s);
  const p = berlinParts(ms);
  return {ms, date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}`};
}
const addDays = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const weekday = day => ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][new Date(day + 'T00:00:00Z').getUTCDay()];

export function parseIcs(body) {
  const text = body.replace(/\r?\n[ \t]/g, '');
  const ev = [];
  for (const blk of text.split('BEGIN:VEVENT').slice(1)) {
    const ds = /^DTSTART([^:\r\n]*):(\d{8})(T(\d{6})Z?)?/m.exec(blk);
    if (!ds) continue;
    const de = /^DTEND([^:\r\n]*):(\d{8})(T(\d{6})Z?)?/m.exec(blk);
    const sum = ((/^SUMMARY[^:\r\n]*:(.*)$/m.exec(blk) || [])[1] || '').replaceAll('\\,', ',').replaceAll('\\;', ';').replaceAll('\\n', ' ').trim();
    const a1 = stamp(ds), a2 = stamp(de);
    const h = a1?.ms && a2?.ms ? Math.round(Math.max(0, a2.ms - a1.ms) / 36e3) / 100 : 0;
    const ex = [];
    for (const xm of blk.matchAll(/^EXDATE[^:\r\n]*:(.*)$/gm)) for (const xv of xm[1].trim().split(',')) { const x = /^(\d{4})(\d{2})(\d{2})/.exec(xv.trim()); if (x) ex.push(`${x[1]}-${x[2]}-${x[3]}`); }
    const ri = /^RECURRENCE-ID[^:\r\n]*:(\d{8})/m.exec(blk);
    ev.push({d: a1.date, s: cut(sum, 120), h, st: a1.time || '', en: a2?.time || '', rr: ((/^RRULE:(.*)$/m.exec(blk) || [])[1] || '').trim(), ex,
      x: /^STATUS:CANCELLED/m.test(blk) ? 1 : 0, rid: ri ? `${ri[1].slice(0, 4)}-${ri[1].slice(4, 6)}-${ri[1].slice(6, 8)}` : ''});
  }
  return ev;
}

export function workDays(events, words, today) {
  let re;
  try { re = new RegExp(words, 'iu'); } catch { re = /(?!)/; }
  const from = addDays(today, -120), to = addDays(today, 120), drop = {}, days = {};
  for (const e of events) {
    for (const x of e.ex || []) drop[x] = 1;
    if (e.x && e.rid) drop[e.rid] = 1;
    if (e.rid && !re.test(e.s)) drop[e.rid] = 1;
  }
  for (const e of events) {
    if (e.x || !re.test(e.s)) continue;
    let dates = [e.d];
    const f = /FREQ=(DAILY|WEEKLY)/.exec(e.rr || '');
    if (f) {
      const by = (/BYDAY=([A-Z,]+)/.exec(e.rr) || [])[1]?.split(',') || [];
      const um = /UNTIL=(\d{8})/.exec(e.rr), until = um ? `${um[1].slice(0, 4)}-${um[1].slice(4, 6)}-${um[1].slice(6, 8)}` : to;
      const cnt = Number((/COUNT=(\d+)/.exec(e.rr) || [])[1] || 9999), start = weekday(e.d);
      dates = [];
      for (let d = e.d, n = 0; d <= until && d <= to && n < cnt; d = addDays(d, 1)) {
        if (f[1] === 'DAILY' || (by.length ? by.includes(weekday(d)) : weekday(d) === start)) { dates.push(d); n++; }
      }
    }
    for (const dd of dates) {
      if ((drop[dd] && !e.rid) || dd < from || dd > to) continue;
      days[dd] = {h: Math.max(days[dd]?.h || 0, e.h), s: e.s, st: e.st, en: e.en};
    }
  }
  return days;
}

export async function ics(db, u, input, has, fresh) {
  if (has) {
    if ('url' in input) {
      const url = String(input.url ?? '').trim();
      if (url && !/^https:\/\/calendar\.google\.com\/calendar\/ical\/[^\s"<>]{10,400}\.ics$/.test(url)) throw fail('Залепи ја „Тајна адреса во iCal формат“ (почнува со https://calendar.google.com/calendar/ical/ и завршува на .ics).');
      await kvSet(db, u, 'ics_url', url); await kvSet(db, u, 'ics_cache', '');
    }
    if ('words' in input) await kvSet(db, u, 'ics_words', cut(String(input.words).trim(), 200));
    return {ok: true};
  }
  const url = await kvGet(db, u, 'ics_url'), words = (await kvGet(db, u, 'ics_words')) || 'Работа|Arbeit|Montage|EKD|Baustelle|🔧';
  if (!url) return {ready: false, words, days: []};
  let cache = null;
  try { cache = JSON.parse(await kvGet(db, u, 'ics_cache') || 'null'); } catch {}
  const t = Math.floor(extDeps.now() / 1000);
  if (!cache || (cache.t || 0) < t - 900 || fresh) {
    let code = 0, body = '';
    try { const r = await extDeps.fetch(url, {redirect: 'follow', signal: AbortSignal.timeout(20000)}); code = r.status; body = await r.text(); } catch {}
    if (code !== 200 || !body.includes('BEGIN:VCALENDAR')) throw fail(`Календарот не се вчита (код ${code}). Провери ја тајната адреса.`, 502);
    cache = {t, ev: parseIcs(body)};
    await kvSet(db, u, 'ics_cache', JSON.stringify(cache));
  }
  const p = berlinParts(extDeps.now());
  return {ready: true, words, days: workDays(cache.ev, words, `${p.year}-${p.month}-${p.day}`), at: cache.t};
}

export async function company(input, q0) {
  const q = String(input.q ?? q0 ?? '').trim();
  if ([...q].length < 3) throw fail('Внеси IČO, ДДВ број или име');
  const get = async (url, ms) => {
    try { const r = await extDeps.fetch(url, {headers: {accept: 'application/json'}, signal: AbortSignal.timeout(ms)}); return r.status === 200 ? await r.json() : null; } catch { return null; }
  };
  const out = [];
  const vat = /^([A-Z]{2})\s*((?=[0-9A-Z]*\d)[0-9A-Z]{6,14})$/.exec(q.replaceAll(' ', '').toUpperCase());
  const dash = v => { const s = String(v ?? '').replace(/\s+/g, ' ').trim(); return s === '---' ? '' : s; };
  if (vat) {
    const cc = vat[1] === 'GR' ? 'EL' : vat[1];
    const j = await get(`https://ec.europa.eu/taxation_customs/vies/rest-api/ms/${cc}/vat/${vat[2]}`, 20000);
    if (j) out.push({src: 'VIES', valid: Boolean(j.isValid), n: dash(j.name), addr: dash(j.address), vat: vat[1] + vat[2], country: vat[1]});
  } else {
    const isIco = /^\d{6,8}$/.test(q);
    const j = await get('https://api.statistics.sk/rpo/v1/search?' + (isIco ? 'identifier=' + encodeURIComponent(q) : 'fullName=' + encodeURIComponent(q) + '&onlyActive=true'), isIco ? 35000 : 25000);
    if (!j) throw fail('Регистарот (RPO) не одговори. Пробај пак или со име на фирмата.', 504);
    for (const r of (j.results || []).slice(0, 8)) {
      const current = list => (list || []).filter(f => !f.validTo).at(-1);
      const nm = current(r.fullNames)?.value || r.fullNames?.[0]?.value || '';
      const ico = current(r.identifiers)?.value || '';
      const ad = current(r.addresses) || (r.addresses || []).at(-1);
      const addr = ad ? `${`${ad.street || ''} ${ad.buildingNumber ?? ad.regNumber ?? ''}`.trim()}, ${(ad.postalCodes || [''])[0] || ''} ${ad.municipality?.value || ''}`.replace(/^[ ,]+|[ ,]+$/g, '') : '';
      out.push({src: 'RPO', n: String(nm), ico: String(ico), addr, country: 'SK', active: !r.termination});
    }
  }
  return {list: out};
}
