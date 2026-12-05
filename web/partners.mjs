// NAOMIX PRO · Партнери: register, evidence with validity, hard gates, ranking for a PV order.
import {evidenceTypes, requiredEvidence} from './lib/partners.mjs';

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
const de = iso => iso ? iso.split('-').reverse().join('.') : '';
const toast = m => { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3000); };
const field = (label, input) => el('label', {}, label, input);
const sheet = (title, ...c) => { $('sheetTitle').textContent = title; $('sheetBody').replaceChildren(...c); if (!$('sheet').open) $('sheet').showModal(); };
const close = () => $('sheet').close();
const langNames = {de: 'DE', en: 'EN', sk: 'SK', mk: 'MK', sr: 'SR', pl: 'PL', cs: 'CS', hu: 'HU', ro: 'RO', bg: 'BG', uk: 'UK', ru: 'RU'};
const forms = {szco: 'SZČO (živnosť)', sro: 's.r.o.', gmbh: 'GmbH', ug: 'UG', einzel: 'Einzelunternehmen', other: 'друго'};
let workspace = '';

async function api(path, method = 'GET', data, raw) {
  const res = await fetch('/api/v1/workspaces/' + workspace + '/' + path, {method, credentials: 'same-origin', cache: 'no-store', headers: raw ? raw.headers : data ? {'Content-Type': 'application/json'} : {}, body: raw ? raw.body : data ? JSON.stringify(data) : undefined});
  if (res.status === 401) { location.href = 'workspace.html'; throw Error('Најави се'); }
  const json = (res.headers.get('content-type') || '').includes('json') ? await res.json() : null;
  if (!res.ok) throw Object.assign(Error(json?.error === 'Partner not eligible' ? 'Партнерот не ги исполнува задолжителните услови.' : json?.error || 'Грешка ' + res.status), {data: json});
  return json;
}

function reasons(check) {
  const name = t => evidenceTypes[t]?.mk.split(' (')[0] || t;
  return [
    ...check.missing.map(t => '❌ нема: ' + name(t)),
    ...check.unverified.map(t => '⚠️ непроверено: ' + name(t)),
    ...check.expired.map(t => '⌛ истечено до крајот на работата: ' + name(t)),
    check.languageOk === false ? '🗣 нема бараниот јазик' : null,
    check.active === false ? '⏸ неактивен' : null
  ].filter(Boolean);
}

async function start() {
  const me = await (await fetch('/api/v1/me', {credentials: 'same-origin'})).json().catch(() => null);
  if (!me?.workspaces) { location.href = 'workspace.html'; return; }
  const q = new URLSearchParams(location.search);
  workspace = q.get('workspace') || me.workspaces.find(w => w.kind === 'company')?.id || me.workspaces[0].id;
  $('scope').replaceChildren(...me.workspaces.map(w => el('option', {value: w.id, text: w.name})));
  $('scope').value = workspace;
  $('scope').onchange = () => { workspace = $('scope').value; list(); };
  q.get('order') ? match(q.get('order')) : q.get('partner') ? detail(q.get('partner')) : list();
}

// ---------------------------------------------------------------- register
async function list() {
  history.replaceState(null, '', 'partners.html?workspace=' + workspace);
  const {partners} = await api('partners');
  const view = $('view');
  const eligible = partners.filter(p => p.check.eligible).length;
  const expiring = partners.flatMap(p => p.evidence.filter(e => e.valid_until && e.valid_until >= new Date().toISOString().slice(0, 10) && (Date.parse(e.valid_until) - Date.now()) / 86400000 <= 30).map(e => ({p, e})));
  view.replaceChildren(el('p', {class: 'eyebrow', text: 'Subunternehmer · задолжителни услови'}), el('h1', {text: 'Партнери'}),
    el('p', {class: 'small muted', text: 'Партнерот влегува во рангирањето само ако сите задолжителни докази се внесени, проверени и важат до крајот на работата. Ова е внатрешна листа, не правно одобрување.'}),
    el('div', {class: 'grid'},
      el('div', {class: 'card stat'}, el('span', {class: 'eyebrow', text: 'Подобни (DE, подизведување)'}), el('b', {text: `${eligible}/${partners.length}`}), el('span', {class: 'small muted', text: 'со сите докази денес'})),
      el('div', {class: 'card stat'}, el('span', {class: 'eyebrow', text: 'Истекуваат за 30 дена'}), el('b', {style: expiring.length ? 'color:var(--amber)' : null, text: String(expiring.length)}), el('span', {class: 'small muted', text: expiring.slice(0, 3).map(x => `${x.p.name}: ${evidenceTypes[x.e.type].de} ${de(x.e.valid_until)}`).join(' · ') || 'ништо не истекува'}))),
    el('div', {class: 'row'}, el('button', {class: 'btn', onclick: () => partnerForm(), text: '+ Партнер'}), el('a', {class: 'btn ghost', href: 'pv.html?workspace=' + workspace, text: 'PV налози →'})));
  if (!partners.length) view.append(el('p', {class: 'empty', text: 'Додај го првиот партнер (SZČO, s.r.o. или тим) со неговите докази.'}));
  for (const p of partners) {
    const why = reasons(p.check);
    view.append(el('div', {class: 'card order', role: 'button', tabindex: 0, onclick: () => detail(p.id), onkeydown: e => e.key === 'Enter' && detail(p.id)},
      el('div', {class: 'row between'}, el('b', {text: p.name}), el('span', {class: 'pill ' + (p.check.eligible ? 'accepted' : 'cancelled'), text: p.check.eligible ? 'Подобен' : 'Блокиран'})),
      el('p', {class: 'small muted', text: [forms[p.legal_form], p.country, p.languages && p.languages.split(',').map(l => langNames[l] || l).join('/'), p.team_size + ' луѓе', p.kwp_rate && p.kwp_rate + ' €/kWp', p.rating && '★'.repeat(p.rating)].filter(Boolean).join(' · ')}),
      why.length ? el('p', {class: 'small', text: why.join(' · ')}) : null));
  }
}

function partnerForm(p) {
  const inp = (name, label, attrs = {}) => field(label, el('input', {name, value: p?.[name] ?? '', ...attrs}));
  const select = (name, options, value) => { const s = el('select', {name}); for (const [k, v] of options) s.append(el('option', {value: k, text: v, selected: k === value})); return s; };
  const langs = el('div', {class: 'chips'}, ...Object.entries(langNames).map(([k, v]) => el('button', {type: 'button', class: 'chip', 'aria-pressed': String((p?.languages || '').split(',').includes(k)), onclick: e => e.target.setAttribute('aria-pressed', String(e.target.getAttribute('aria-pressed') !== 'true')), 'data-lang': k, text: v})));
  const check = (name, label) => el('label', {class: 'row', style: 'display:flex'}, el('input', {type: 'checkbox', name, checked: !!p?.[name], style: 'width:auto'}), label);
  const form = el('form', {class: 'stack'}, inp('name', 'Име / фирма', {required: true}),
    el('div', {class: 'grid'}, field('Форма', select('legal_form', Object.entries(forms), p?.legal_form || 'szco')), inp('country', 'Земја (ISO)', {maxlength: 2, value: p?.country || 'SK', pattern: '[A-Z]{2}'})),
    inp('contact', 'Контакт лице'), el('div', {class: 'grid'}, inp('phone', 'Телефон', {type: 'tel'}), inp('email', 'Е-пошта', {type: 'email'})),
    el('label', {}, 'Јазици', langs), inp('regions', 'Региони (одвоени со запирка)', {placeholder: 'Leipzig, Dresden'}),
    el('div', {class: 'grid'}, inp('team_size', 'Луѓе во тимот', {type: 'number', min: 1, max: 100, value: p?.team_size || 1}), field('Оценка', select('rating', [['', '—'], ['5', '★★★★★'], ['4', '★★★★'], ['3', '★★★'], ['2', '★★'], ['1', '★']], String(p?.rating || '')))),
    el('div', {class: 'grid'}, inp('kwp_rate', 'Цена €/kWp', {inputmode: 'decimal'}), inp('day_rate', 'Цена €/ден (тим)', {inputmode: 'decimal'})),
    check('has_vehicle', 'Има возило'), check('has_tools', 'Има алат'), check('has_scaffold', 'Има скеле'),
    p ? field('Статус', select('status', [['active', 'Активен'], ['inactive', 'Неактивен']], p.status)) : null,
    field('Белешки', el('textarea', {name: 'notes', style: 'min-height:70px', text: p?.notes || ''})),
    el('button', {class: 'btn', text: 'Зачувај'}),
    p ? el('button', {class: 'btn ghost', type: 'button', onclick: async () => { if (confirm('Да се избрише партнерот?')) { await api('partners/' + p.id, 'DELETE'); close(); list(); } }, text: 'Избриши'}) : null);
  form.onsubmit = async e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(form));
    const payload = {...v, country: (v.country || 'SK').toUpperCase(), languages: [...langs.querySelectorAll('[aria-pressed=true]')].map(b => b.dataset.lang), team_size: Number(v.team_size || 1), has_vehicle: !!v.has_vehicle, has_tools: !!v.has_tools, has_scaffold: !!v.has_scaffold, kwp_rate: v.kwp_rate.replace(',', '.'), day_rate: v.day_rate.replace(',', '.')};
    try { if (p) { await api('partners/' + p.id, 'PUT', {...payload, version: p.version}); close(); detail(p.id); } else { const r = await api('partners', 'POST', payload); close(); detail(r.id); } }
    catch (err) { toast(err.message === 'Invalid partner' ? 'Провери ги полињата (цени со најмногу 2 децимали).' : err.message); }
  };
  sheet(p ? 'Уреди партнер' : 'Нов партнер', form);
}

async function detail(id) {
  history.replaceState(null, '', `partners.html?workspace=${workspace}&partner=${id}`);
  const {partners} = await api('partners');
  const p = partners.find(x => x.id === id);
  if (!p) return list();
  const needed = requiredEvidence({country: 'DE', model: 'subcontract'}, p);
  const view = $('view');
  view.replaceChildren(el('button', {class: 'btn ghost', onclick: list, text: '← Партнери'}),
    el('p', {class: 'eyebrow', style: 'margin-top:14px', text: [forms[p.legal_form], p.country].join(' · ')}), el('h1', {text: p.name}),
    el('div', {class: 'row'}, el('span', {class: 'pill ' + (p.check.eligible ? 'accepted' : 'cancelled'), text: p.check.eligible ? 'Подобен за DE подизведување' : 'Блокиран'}), el('button', {class: 'btn ghost', onclick: () => partnerForm(p), text: 'Уреди'})),
    reasons(p.check).length ? el('div', {class: 'feedback bad', text: reasons(p.check).join(' · ')}) : null,
    el('h2', {style: 'margin-top:18px', text: 'Докази'}),
    el('p', {class: 'small muted', text: 'Задолжителни за PV монтажа во Германија како подизведувач: ' + needed.map(t => evidenceTypes[t].de).join(', ') + '. За AC работи и Elektrofachkraft.'}),
    ...Object.keys(evidenceTypes).map(type => {
      const items = p.evidence.filter(e => e.type === type);
      const mandatory = needed.includes(type);
      return el('div', {class: 'shot' + (items.some(e => e.verified && (!e.valid_until || e.valid_until >= new Date().toISOString().slice(0, 10))) ? ' done' : '')},
        el('div', {class: 'row between'}, el('div', {}, el('b', {text: evidenceTypes[type].mk + (mandatory ? ' *' : '')}), el('div', {class: 'small muted', lang: 'de', text: evidenceTypes[type].de})), el('button', {class: 'btn ghost', onclick: () => evidenceForm(p, type), text: '+ Доказ'})),
        ...items.map(e => el('div', {class: 'row between small'}, el('span', {text: [e.verified ? '✓ проверено' : '⚠️ непроверено', e.valid_until ? 'важи до ' + de(e.valid_until) : 'без рок', e.note].filter(Boolean).join(' · ')}),
          el('div', {class: 'row'}, e.document_id ? el('a', {href: `/api/v1/workspaces/${workspace}/documents/${e.document_id}`, text: 'Документ'}) : null, el('button', {class: 'btn ghost', onclick: () => evidenceForm(p, type, e), text: 'Уреди'})))));
    }));
}

function evidenceForm(p, type, e) {
  const file = el('input', {type: 'file', accept: 'application/pdf,image/*'});
  const form = el('form', {class: 'stack'},
    field('Важи до', el('input', {type: 'date', name: 'valid_until', value: e?.valid_until || ''})),
    el('label', {class: 'row', style: 'display:flex'}, el('input', {type: 'checkbox', name: 'verified', checked: !!e?.verified, style: 'width:auto'}), 'Го видов оригиналот / копијата и е точен'),
    field('Белешка (број, издавач)', el('input', {name: 'note', maxlength: 500, value: e?.note || ''})),
    field(e?.document_id ? 'Замени документ (PDF/слика до 2 MB)' : 'Документ (PDF/слика до 2 MB, приватно)', file),
    el('button', {class: 'btn', text: 'Зачувај'}),
    e ? el('button', {class: 'btn ghost', type: 'button', onclick: async () => { if (confirm('Да се избрише доказот?')) { await api(`partners/${p.id}/evidence/${e.id}`, 'DELETE'); close(); detail(p.id); } }, text: 'Избриши'}) : null);
  form.onsubmit = async ev => {
    ev.preventDefault();
    const v = Object.fromEntries(new FormData(form));
    try {
      let document_id = e?.document_id || null;
      if (file.files[0]) {
        const doc = await api('documents', 'POST', null, {headers: {'Content-Type': 'application/octet-stream', 'X-Document-Name': encodeURIComponent(`${p.name} - ${evidenceTypes[type].de} - ${file.files[0].name}`.slice(0, 150)), ...(v.valid_until ? {'X-Expires-On': v.valid_until} : {})}, body: file.files[0]});
        document_id = doc.id;
      }
      const payload = {type, valid_until: v.valid_until || null, verified: !!v.verified, note: v.note, document_id};
      if (e) await api(`partners/${p.id}/evidence/${e.id}`, 'PUT', payload); else await api(`partners/${p.id}/evidence`, 'POST', payload);
      close(); detail(p.id);
    } catch (err) { toast(err.message); }
  };
  sheet(evidenceTypes[type].mk, form);
}

// ---------------------------------------------------------------- matching for a PV order
async function match(orderId) {
  const m = await api('partners/match?order=' + orderId);
  const o = m.order, view = $('view');
  const assign = async partnerId => {
    try { await api('partners/assign', 'PUT', {order_id: orderId, partner_id: partnerId}); toast(partnerId ? 'Партнерот е доделен' : 'Доделувањето е отстрането'); match(orderId); }
    catch (err) { toast(err.message); }
  };
  view.replaceChildren(el('a', {class: 'btn ghost', href: `pv.html?workspace=${workspace}&order=${orderId}`, text: '← Налог ' + o.number}),
    el('p', {class: 'eyebrow', style: 'margin-top:14px', text: 'Избор на партнер'}), el('h1', {text: o.title}),
    el('p', {class: 'small muted', text: [o.address, o.start_date && de(o.start_date) + (o.end_date ? ' – ' + de(o.end_date) : ''), o.needs_ac ? 'со AC работи' : null, o.needs_language ? 'јазик: ' + o.needs_language.toUpperCase() : null].filter(Boolean).join(' · ')}),
    el('p', {class: 'small', text: 'Прво задолжителните услови, па рангирање. Блокираните партнери не се рангираат и не можат да се доделат.'}));
  if (!m.partners.length) view.append(el('p', {class: 'empty', text: 'Нема партнери. '}, el('a', {href: 'partners.html?workspace=' + workspace, text: 'Додај партнер →'})));
  for (const p of m.partners) {
    const assigned = o.partner_id === p.id;
    view.append(el('div', {class: 'card stack', style: 'gap:6px'},
      el('div', {class: 'row between'}, el('b', {text: p.name}), p.check.eligible ? el('span', {class: 'pill accepted', text: p.score + ' / 100'}) : el('span', {class: 'pill cancelled', text: 'Блокиран'})),
      el('p', {class: 'small muted', text: [p.country, p.languages.split(',').map(l => langNames[l] || l).join('/'), p.team_size + ' луѓе', p.kwp_rate && p.kwp_rate + ' €/kWp', p.rating && '★'.repeat(p.rating), p.busy ? 'зафатен во тој период' : null].filter(Boolean).join(' · ')}),
      reasons(p.check).length ? el('p', {class: 'small', text: reasons(p.check).join(' · ')}) : null,
      p.check.expiring.length ? el('p', {class: 'small', style: 'color:var(--amber)', text: 'Истекува наскоро: ' + p.check.expiring.map(t => evidenceTypes[t].de).join(', ')}) : null,
      el('div', {class: 'row'}, assigned ? el('button', {class: 'btn ghost', onclick: () => assign(null), text: 'Отстрани ✓ доделен'}) : p.check.eligible ? el('button', {class: 'btn', onclick: () => assign(p.id), text: 'Додели'}) : null,
        el('a', {class: 'btn ghost', href: `partners.html?workspace=${workspace}&partner=${p.id}`, text: 'Докази'}))));
  }
}

start().catch(e => $('view').replaceChildren(el('p', {text: e.message})));
