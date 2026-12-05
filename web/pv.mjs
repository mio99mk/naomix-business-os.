// NAOMIX PRO · PV налози: orders, status gates with photo evidence, time log, Abnahme with signature, A4 protocol.
import {statuses, checklist} from './lib/pv.mjs';

const $ = id => document.getElementById(id);
const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) n.append(c);
  return n;
};
const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const toast = m => { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2800); };
const statusName = s => (statuses.find(x => x[0] === s) || [s, s, s === 'cancelled' ? 'Откажано' : s])[2];
const field = (label, input) => el('label', {}, label, input);
const sheet = (title, ...c) => { $('sheetTitle').textContent = title; $('sheetBody').replaceChildren(...c); if (!$('sheet').open) $('sheet').showModal(); };
const close = () => $('sheet').close();
let workspace = '';

async function api(path, method = 'GET', data, raw) {
  const res = await fetch('/api/v1/' + path, {method, credentials: 'same-origin', cache: 'no-store', headers: raw ? raw.headers : data ? {'Content-Type': 'application/json'} : {}, body: raw ? raw.body : data ? JSON.stringify(data) : undefined});
  if (res.status === 401) { location.href = 'workspace.html'; throw Error('Најави се'); }
  const json = (res.headers.get('content-type') || '').includes('json') ? await res.json() : null;
  if (!res.ok) throw Object.assign(Error(json?.error || 'Грешка ' + res.status), {data: json});
  return json;
}
const pvPath = (rest = '') => `workspaces/${workspace}/pv${rest ? '/' + rest : ''}`;

async function start() {
  const me = await api('me');
  const scope = $('scope');
  scope.replaceChildren(...me.workspaces.map(w => el('option', {value: w.id, text: w.name})));
  workspace = new URLSearchParams(location.search).get('workspace') || me.workspaces.find(w => w.kind === 'company')?.id || me.workspaces[0]?.id;
  scope.value = workspace;
  scope.onchange = () => { workspace = scope.value; list(); };
  const id = new URLSearchParams(location.search).get('order');
  id ? detail(id) : list();
}

// ---------------------------------------------------------------- list
async function list() {
  history.replaceState(null, '', 'pv.html?workspace=' + workspace);
  const view = $('view');
  const orders = await api(pvPath());
  const active = orders.filter(o => !['accepted', 'cancelled'].includes(o.status));
  view.replaceChildren(el('p', {class: 'eyebrow', text: 'Aufträge · фото-докази · Abnahme'}), el('h1', {text: 'PV налози'}),
    el('div', {class: 'grid'},
      el('div', {class: 'card stat'}, el('span', {class: 'eyebrow', text: 'Активни'}), el('b', {text: String(active.length)}), el('span', {class: 'small muted', text: active.reduce((a, o) => a + Number(o.kwp || 0), 0).toFixed(1) + ' kWp во работа'})),
      el('div', {class: 'card stat'}, el('span', {class: 'eyebrow', text: 'Примопредадени'}), el('b', {text: String(orders.filter(o => o.status === 'accepted').length)}), el('span', {class: 'small muted', text: orders.reduce((a, o) => a + o.totals.personHours, 0) + ' работни часови вкупно'}))),
    el('div', {class: 'row'}, el('button', {class: 'btn', onclick: () => orderForm(), text: '+ Нов налог'}),
      el('button', {class: 'btn ghost', id: 'import-montage', onclick: async e => {
        if (!confirm('Да ги пренесам проектите од старата апликација naomix.eu/app (пораки, часови, фотографии, потписи)? Може повторно, не се дуплира.')) return;
        e.currentTarget.disabled = true;
        try { const r = await api(pvPath('import-montage'), 'POST', {confirm: true}); toast(`Пренесено: ${r.counts.projects} нови проекти, ${r.counts.photos} фото, ${r.counts.messages} пораки, ${r.counts.hours} записи за часови`); list(); }
        catch (err) { toast(err.message); e.currentTarget.disabled = false; }
      }, text: 'Пренеси од naomix.eu/app'})));
  if (!orders.length) view.append(el('p', {class: 'empty', text: 'Нема налози. Додај го првиот објект: адреса, kWp, број на модули и рок.'}));
  for (const o of orders) {
    view.append(el('div', {class: 'card order', role: 'button', tabindex: 0, onclick: () => detail(o.id), onkeydown: e => e.key === 'Enter' && detail(o.id)},
      el('div', {class: 'row between'}, el('span', {class: 'eyebrow', text: o.number}), el('span', {class: 'pill ' + o.status, text: statusName(o.status)})),
      el('h3', {text: o.title}),
      el('p', {class: 'small muted', text: [o.address, o.kwp && o.kwp + ' kWp', o.modules && o.modules + ' модули', o.start_date && o.start_date + (o.end_date && o.end_date !== o.start_date ? ' – ' + o.end_date : '')].filter(Boolean).join(' · ')}),
      el('p', {class: 'small', text: `📷 ${o.photoSteps}/${checklist.length} фото-чекори · ⏱ ${o.totals.personHours} ч` + (o.accepted ? ' · ✍️ потпишано' : '')})));
  }
}

function orderForm(o) {
  const input = (name, attrs = {}) => el('input', {name, value: o?.[name] ?? '', ...attrs});
  const select = (name, options) => { const s = el('select', {name}); for (const [v, t] of options) s.append(el('option', {value: v, text: t, selected: (o?.[name] ?? options[0][0]) === v})); return s; };
  const form = el('form', {class: 'stack'},
    field('Објект / наслов', input('title', {required: true, placeholder: 'EFH Müller, 12 kWp'})),
    field('Налогодавач (Generalunternehmer / клиент)', input('client')),
    field('Контакт (име, телефон)', input('contact')),
    field('Адреса', input('address', {autocomplete: 'street-address'})),
    el('div', {class: 'grid'}, field('kWp', input('kwp', {inputmode: 'decimal', pattern: '\\d+(\\.\\d{1,2})?'})), field('Модули', input('modules', {type: 'number', min: 1, inputmode: 'numeric'}))),
    field('Инвертер', input('inverter')),
    el('div', {class: 'grid'}, field('Покрив', select('roof', [['', '—'], ['tile', 'Ќерамида (Ziegel)'], ['flat', 'Рамен (Flachdach)'], ['metal', 'Лим (Trapezblech)'], ['other', 'Друго']])),
      field('Модел', select('model', [['subcontract', 'Подизведувач (Werkvertrag)'], ['brokerage', 'Посредување (провизија)'], ['direct', 'Директно изведување']]))),
    el('div', {class: 'grid'}, field('Почеток', input('start_date', {type: 'date'})), field('Крај', input('end_date', {type: 'date'}))),
    field('Цена (EUR, нето)', input('price', {inputmode: 'decimal', pattern: '\\d+(\\.\\d{1,2})?'})),
    el('label', {class: 'row', style: 'display:flex'}, el('input', {type: 'checkbox', name: 'needs_ac', checked: !!o?.needs_ac, style: 'width:auto'}), 'Вклучува AC работи (бара Elektrofachkraft кај партнерот)'),
    field('Потребен јазик кај партнерот', select('needs_language', [['', '—'], ['de', 'Германски'], ['en', 'Англиски'], ['sk', 'Словачки']])),
    field('Белешки', el('textarea', {name: 'notes', style: 'min-height:80px', text: o?.notes || ''})),
    el('button', {class: 'btn', text: 'Зачувај'}),
    o ? el('button', {class: 'btn ghost', type: 'button', onclick: async () => { if (confirm('Да се избрише налогот со фотографиите?')) { await api(pvPath(o.id), 'DELETE'); close(); list(); } }, text: 'Избриши налог'}) : null);
  form.onsubmit = async e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(form));
    try {
      v.needs_ac = !!v.needs_ac;
      if (o) { await api(pvPath(o.id), 'PUT', {...v, version: o.version}); close(); detail(o.id); }
      else { const c = await api(pvPath(), 'POST', v); close(); detail(c.id); }
    } catch (err) { toast(err.message === 'Invalid order' ? 'Провери ги полињата (kWp и цена со најмногу 2 децимали, крај по почеток).' : err.message); }
  };
  sheet(o ? 'Уреди налог' : 'Нов налог', form);
}

// ---------------------------------------------------------------- detail
let section = 'photos';
async function detail(id) {
  history.replaceState(null, '', `pv.html?workspace=${workspace}&order=${id}`);
  const o = await api(pvPath(id));
  const view = $('view');
  const idx = statuses.findIndex(s => s[0] === o.status);
  const next = statuses[idx + 1];
  const counts = {};
  for (const p of o.photoList) counts[p.step] = (counts[p.step] || 0) + 1;
  const stepper = el('div', {}, el('div', {class: 'steps'}, ...statuses.map((_, i) => el('span', {class: i <= idx ? 'on' : ''}))), el('div', {class: 'stepnames'}, ...statuses.map(s => el('span', {text: s[1]}))));
  const advance = next && o.status !== 'cancelled' ? el('button', {class: 'btn', onclick: async () => {
    if (next[0] === 'accepted') { section = 'accept'; detail(id); return; }
    try { await api(pvPath(id + '/status'), 'POST', {status: next[0]}); toast('Статус: ' + next[2]); detail(id); }
    catch (err) {
      const missing = err.data?.missing || [];
      toast(missing.length ? 'Недостасуваат фотографии: ' + missing.map(m => checklist.find(c => c.step === m).mk).join(', ') : err.message);
      section = 'photos'; detail(id);
    }
  }, text: `→ ${next[2]} (${next[1]})`}) : null;
  const tabs = [['photos', `Фото (${Object.keys(counts).length}/${checklist.length})`], ['time', `Време (${o.totals.personHours} ч)`], ['accept', o.acceptance ? 'Abnahme ✓' : 'Abnahme'], ['chat', 'Пораки'], ['client', o.clientToken ? 'Клиент 🔗' : 'Клиент'], ['info', 'Податоци']];
  const body = el('div');
  view.replaceChildren(
    el('button', {class: 'btn ghost', onclick: list, text: '← Налози'}),
    el('p', {class: 'eyebrow', style: 'margin-top:14px', text: o.number}), el('h1', {text: o.title}),
    el('div', {class: 'row'}, el('span', {class: 'pill ' + o.status, text: statusName(o.status)}), el('span', {class: 'small muted', text: [o.address, o.kwp && o.kwp + ' kWp'].filter(Boolean).join(' · ')}), el('a', {class: 'small', href: `billing.html?workspace=${workspace}`, text: 'Понуди/фактури →'})),
    stepper, el('div', {class: 'row'}, advance, idx > 0 && o.status !== 'accepted' ? el('button', {class: 'btn ghost', onclick: async () => { await api(pvPath(id + '/status'), 'POST', {status: statuses[idx - 1][0]}); detail(id); }, text: 'Чекор назад'}) : null),
    el('div', {class: 'segment'}, ...tabs.map(([k, t]) => el('button', {type: 'button', 'aria-pressed': String(section === k), onclick: () => { section = k; detail(id); }, text: t}))),
    body);
  ({photos, time, accept: acceptance, chat: chatTab, client: clientTab, info})[section](body, o, counts, id);
}

function photos(body, o, counts, id) {
  body.append(el('p', {class: 'small muted', text: 'Секој чекор бара најмалку една фотографија пред да се премине на следниот статус. Фотографиите се чуваат приватно на серверот.'}));
  for (const c of checklist) {
    const own = o.photoList.filter(p => p.step === c.step);
    const input = el('input', {type: 'file', accept: 'image/*', capture: 'environment', multiple: true, 'aria-label': 'Фотографирај: ' + c.mk});
    input.onchange = async () => {
      for (const f of input.files) {
        try {
          toast('Се прикачува ' + f.name + '…');
          await api(pvPath(id + '/photos'), 'POST', null, {headers: {'Content-Type': f.type || 'image/jpeg', 'X-Step': c.step, 'X-File-Name': encodeURIComponent(f.name)}, body: f});
        } catch (err) { toast(err.message); }
      }
      detail(id);
    };
    body.append(el('div', {class: 'shot' + (own.length ? ' done' : '')},
      el('div', {class: 'row between'}, el('div', {}, el('b', {text: (own.length ? '✓ ' : '') + c.mk}), el('div', {class: 'small muted', lang: 'de', text: c.de})), el('span', {class: 'btn ghost camera'}, '📷 Додај', input)),
      own.length ? el('div', {class: 'thumbs'}, ...own.map(p => el('figure', {}, el('a', {href: '/api/v1/' + pvPath(`${id}/photos/${p.id}`), target: '_blank', rel: 'noopener'}, el('img', {src: '/api/v1/' + pvPath(`${id}/photos/${p.id}`), alt: c.mk, loading: 'lazy'})),
        el('button', {type: 'button', 'aria-label': 'Избриши фотографија', onclick: async () => { if (confirm('Да се избрише фотографијата?')) { await api(pvPath(`${id}/photos/${p.id}`), 'DELETE'); detail(id); } }, text: '✕'})))) : null));
  }
}

function time(body, o, counts, id) {
  const t = o.totals, h = m => (m / 60).toFixed(1).replace('.0', '') + ' ч';
  const form = el('form', {class: 'stack card'},
    el('div', {class: 'grid'}, field('Датум', el('input', {type: 'date', name: 'date', value: today(), required: true})),
      field('Вид', (() => { const s = el('select', {name: 'kind'}); for (const [v, x] of [['work', 'Работа'], ['travel', 'Патување'], ['break', 'Пауза']]) s.append(el('option', {value: v, text: x})); return s; })())),
    el('div', {class: 'grid'}, field('Часови', el('input', {name: 'hours', inputmode: 'decimal', required: true, placeholder: '8', pattern: '\\d{1,2}([.,]\\d{1,2})?'})), field('Луѓе', el('input', {name: 'people', type: 'number', min: 1, max: 50, value: 3, inputmode: 'numeric'}))),
    field('Белешка', el('input', {name: 'note', maxlength: 300})),
    el('button', {class: 'btn', text: 'Запиши време'}));
  form.onsubmit = async e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(form));
    try { await api(pvPath(id + '/time'), 'POST', {date: v.date, kind: v.kind, minutes: Math.round(Number(v.hours.replace(',', '.')) * 60), people: Number(v.people), note: v.note}); detail(id); } catch (err) { toast(err.message); }
  };
  body.append(el('div', {class: 'grid'},
    el('div', {class: 'card stat'}, el('span', {class: 'eyebrow', text: 'Работни часови (лице)'}), el('b', {text: String(t.personHours)}), el('span', {class: 'small muted', text: `работа ${h(t.work)} · патување ${h(t.travel)} · пауза ${h(t.break)}`})),
    o.price && t.personHours ? el('div', {class: 'card stat'}, el('span', {class: 'eyebrow', text: 'EUR по работен час'}), el('b', {text: (Number(o.price) / t.personHours).toFixed(2)}), el('span', {class: 'small muted', text: 'цена ÷ работни часови (без материјал и трошоци)'})) : null),
    form, ...o.time.map(x => el('div', {class: 'row between card'}, el('div', {}, el('b', {text: `${x.date} · ${({work: 'Работа', travel: 'Патување', break: 'Пауза'})[x.kind]}`}), el('div', {class: 'small muted', text: `${h(x.minutes)} × ${x.people} лица` + (x.note ? ' · ' + x.note : '')})),
      el('button', {class: 'btn ghost', onclick: async () => { await api(pvPath(`${id}/time/${x.id}`), 'DELETE'); detail(id); }, text: '✕'}))));
}

function acceptance(body, o, counts, id) {
  if (o.acceptance) {
    body.append(el('div', {class: 'card stack'}, el('h2', {text: 'Примопредадено ✓'}),
      el('dl', {class: 'kv'}, el('dt', {text: 'Потпишал'}), el('dd', {text: o.acceptance.signer}), el('dt', {text: 'Место'}), el('dd', {text: o.acceptance.place || '—'}), el('dt', {text: 'Време'}), el('dd', {text: new Date(o.acceptance.signed_at).toLocaleString('mk')}), el('dt', {text: 'Забелешки'}), el('dd', {text: o.acceptance.defects || 'нема'})),
      el('img', {src: o.acceptance.signature, alt: 'Потпис', style: 'max-width:280px;background:#fff;border-radius:10px'}),
      el('button', {class: 'btn', onclick: () => printProtocol(o), text: '🖨 Протокол (A4 / PDF)'})));
    return;
  }
  const missing = checklist.filter(c => !counts[c.step]);
  if (missing.length) body.append(el('div', {class: 'feedback bad', text: 'Пред Abnahme недостасуваат фотографии: ' + missing.map(m => m.mk).join(', ')}));
  const canvas = el('canvas', {class: 'sign', 'aria-label': 'Поле за потпис'});
  const form = el('form', {class: 'stack card'},
    el('p', {class: 'small muted', lang: 'de', text: 'Abnahmeprotokoll: Der Auftraggeber bestätigt die Fertigstellung der Montageleistung. Mängel werden unten festgehalten.'}),
    field('Име на потписникот (Auftraggeber)', el('input', {name: 'signer', required: true, value: o.contact || ''})),
    field('Место', el('input', {name: 'place', value: (o.address || '').split(',').pop().trim()})),
    field('Забелешки / Mängel', el('textarea', {name: 'defects', style: 'min-height:80px'})),
    el('label', {}, 'Потпис (со прст)', canvas),
    el('div', {class: 'row'}, el('button', {class: 'btn ghost', type: 'button', onclick: () => clear(), text: 'Избриши потпис'}), el('button', {class: 'btn', text: 'Потпиши и примопредади'})));
  body.append(form);
  const ctx = canvas.getContext('2d');
  let drawing = false, signed = false;
  const fit = () => { const r = canvas.getBoundingClientRect(), s = devicePixelRatio || 1; canvas.width = r.width * s; canvas.height = r.height * s; ctx.scale(s, s); ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.strokeStyle = '#0b0f12'; };
  const clear = () => { ctx.clearRect(0, 0, canvas.width, canvas.height); signed = false; };
  requestAnimationFrame(fit);
  const pos = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.addEventListener('pointerdown', e => { drawing = true; canvas.setPointerCapture(e.pointerId); ctx.beginPath(); ctx.moveTo(...pos(e)); });
  canvas.addEventListener('pointermove', e => { if (!drawing) return; ctx.lineTo(...pos(e)); ctx.stroke(); signed = true; });
  for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, () => { drawing = false; });
  form.onsubmit = async e => {
    e.preventDefault();
    if (!signed) { toast('Потребен е потпис.'); return; }
    const v = Object.fromEntries(new FormData(form));
    try { await api(pvPath(id + '/acceptance'), 'PUT', {signer: v.signer, place: v.place, defects: v.defects, signature: canvas.toDataURL('image/png')}); toast('Примопредадено'); detail(id); }
    catch (err) { toast(err.data?.missing ? 'Недостасуваат фотографии.' : err.message); }
  };
}

function info(body, o) {
  const model = {subcontract: 'Подизведувач (Werkvertrag)', brokerage: 'Посредување (провизија)', direct: 'Директно изведување'}[o.model];
  body.append(el('div', {class: 'card stack'}, el('dl', {class: 'kv'}, ...[['Налогодавач', o.client], ['Контакт', o.contact], ['Адреса', o.address], ['kWp', o.kwp], ['Модули', o.modules], ['Инвертер', o.inverter], ['Модел', model], ['Период', [o.start_date, o.end_date].filter(Boolean).join(' – ')], ['Цена', o.price && o.price + ' EUR']].flatMap(([k, v]) => [el('dt', {text: k}), el('dd', {text: v || '—'})])),
    o.notes ? el('p', {text: o.notes}) : null,
    el('div', {class: 'row'}, el('b', {text: 'Партнер: '}), el('span', {text: o.partnerName || (o.partner_id ? 'доделен' : 'не е доделен')}), el('a', {class: 'btn ghost', href: `partners.html?workspace=${workspace}&order=${o.id}`, text: o.partner_id ? 'Промени партнер' : '🤝 Најди партнер'})),
    el('div', {class: 'row'}, el('a', {class: 'btn ghost', href: `billing.html?workspace=${workspace}&from_order=${o.id}&kind=quote`, text: '📄 Понуда од налогот'}), el('a', {class: 'btn ghost', href: `billing.html?workspace=${workspace}&from_order=${o.id}&kind=invoice`, text: '🧾 Фактура од налогот'})),
    o.address ? el('a', {class: 'btn ghost', href: 'https://www.openstreetmap.org/search?query=' + encodeURIComponent(o.address), target: '_blank', rel: 'noopener', text: '🗺 Мапа (OpenStreetMap)'}) : null,
    el('button', {class: 'btn', onclick: () => orderForm(o), text: 'Уреди'})));
}

function printProtocol(o) {
  const t = o.totals, counts = {};
  for (const p of o.photoList) counts[p.step] = (counts[p.step] || 0) + 1;
  const row = (...cells) => el('tr', {}, ...cells.map(c => el('td', {text: c ?? '—'})));
  $('print').replaceChildren(
    el('p', {class: 'muted', text: 'NAOMIX s.r.o. · PV-Montage'}), el('h1', {text: 'Abnahmeprotokoll ' + o.number}),
    el('table', {}, row('Bauvorhaben', o.title), row('Auftraggeber', o.client), row('Adresse', o.address), row('Anlage', [o.kwp && o.kwp + ' kWp', o.modules && o.modules + ' Module', o.inverter].filter(Boolean).join(' · ')), row('Ausführung', [o.start_date, o.end_date].filter(Boolean).join(' – '))),
    el('h3', {text: 'Fotodokumentation'}), el('table', {}, ...checklist.map(c => row(c.de, counts[c.step] ? counts[c.step] + ' Foto(s) ✓' : 'fehlt'))),
    el('h3', {text: 'Arbeitszeit'}), el('table', {}, row('Personenstunden (ohne Pausen)', String(t.personHours))),
    el('h3', {text: 'Mängel / Bemerkungen'}), el('p', {text: o.acceptance.defects || 'Keine.'}),
    el('p', {text: `Die Montageleistung wurde am ${new Date(o.acceptance.signed_at).toLocaleDateString('de-DE')} in ${o.acceptance.place || '—'} abgenommen.`}),
    el('table', {}, el('tr', {}, el('td', {}, 'Auftraggeber: ' + o.acceptance.signer, el('br'), el('img', {src: o.acceptance.signature, style: 'height:26mm'})), el('td', {text: 'Auftragnehmer: NAOMIX s.r.o.'}))),
    el('p', {class: 'muted', text: 'Dieses Protokoll dokumentiert die Abnahme. Es ersetzt keine rechtliche Prüfung.'}));
  window.print();
}

start().catch(e => $('view').replaceChildren(el('p', {text: e.message})));

// Messages per order: office and fitter here, the client through the private link.
async function chatTab(body, o, counts, id) {
  const msgs = await api(pvPath(id + '/messages'));
  const who = {office: 'Канцеларија', fitter: 'Монтер', client: 'Auftraggeber'};
  const text = el('textarea', {placeholder: 'Порака (клиентот ја гледа ако има линк)', maxlength: 2000, required: true, style: 'min-height:80px'});
  const role = el('select', {'aria-label': 'Како'}, el('option', {value: 'office', text: 'Како канцеларија'}), el('option', {value: 'fitter', text: 'Како монтер'}));
  const form = el('form', {class: 'stack'}, text, el('div', {class: 'row'}, role, el('button', {class: 'btn', text: 'Испрати'})));
  form.onsubmit = async e => { e.preventDefault(); try { await api(pvPath(id + '/messages'), 'POST', {body: text.value, role: role.value, author: role.value === 'fitter' ? 'Monteur' : 'NAOMIX'}); detail(id); } catch (err) { toast(err.message); } };
  body.append(el('div', {class: 'card stack'},
    ...(msgs.length ? msgs.map(m => el('div', {style: `padding:10px 12px;border-radius:12px;background:var(--s2);${m.role === 'client' ? 'margin-right:18%' : 'margin-left:18%'}`},
      el('div', {class: 'small muted', text: `${m.author} · ${who[m.role]} · ${new Date(m.created_at).toLocaleString('mk')}`}), el('div', {lang: m.role === 'client' ? 'de' : null, text: m.body}))) : [el('p', {class: 'small muted', text: 'Нема пораки.'})]),
    form));
}
// The client's private link: progress, photos, messages and signing the Abnahme, without prices or notes.
function clientTab(body, o, counts, id) {
  const url = o.clientToken ? `${location.origin}/client.html#${o.clientToken}` : '';
  const call = async data => { try { await api(pvPath(id + '/link'), 'POST', data); detail(id); } catch (err) { toast(err.message); } };
  body.append(el('div', {class: 'card stack'},
    el('p', {class: 'small muted', text: 'Auftraggeber гледа: статус, фото-докази, пораки и може да ја потпише Abnahme. Не гледа цена, белешки ни контакти.'}),
    url ? el('div', {class: 'stack'}, el('input', {readonly: true, value: url, onclick: e => e.target.select(), 'aria-label': 'Линк за клиентот'}),
      el('div', {class: 'row'}, el('button', {class: 'btn', onclick: async () => { try { await navigator.clipboard.writeText(url); toast('Копирано'); } catch { toast('Означи го линкот и копирај рачно'); } }, text: 'Копирај'}),
        el('button', {class: 'btn ghost', onclick: () => confirm('Нов линк? Стариот престанува да работи.') && call({renew: true}), text: 'Нов линк'}),
        el('button', {class: 'btn ghost', onclick: () => confirm('Да го исклучам линкот?') && call({off: true}), text: 'Исклучи'})))
      : el('button', {class: 'btn', onclick: () => call({}), text: 'Направи линк за клиентот'})));
}
