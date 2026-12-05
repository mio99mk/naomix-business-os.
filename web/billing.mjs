// NAOMIX PRO · Понуди и фактури: quotes and invoices, from PV orders, payments into the ledger, German A4 print.
import {totals, vatModes, formatEUR, validMoney, validQty} from './lib/billing.mjs';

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
const de = iso => iso ? iso.split('-').reverse().join('.') : '';
const toast = m => { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2800); };
const field = (label, input) => el('label', {}, label, input);
const sheet = (title, ...c) => { $('sheetTitle').textContent = title; $('sheetBody').replaceChildren(...c); if (!$('sheet').open) $('sheet').showModal(); };
const close = () => $('sheet').close();
const statusMk = {draft: 'Нацрт', sent: 'Испратено', accepted: 'Прифатена', rejected: 'Одбиена', paid: 'Платено', cancelled: 'Откажано'};
const kindMk = {quote: 'Понуда', invoice: 'Фактура'};
let workspace = '', filter = 'invoice';

async function api(path, method = 'GET', data) {
  const res = await fetch('/api/v1/workspaces/' + workspace + '/' + path, {method, credentials: 'same-origin', cache: 'no-store', headers: data ? {'Content-Type': 'application/json'} : {}, body: data ? JSON.stringify(data) : undefined});
  if (res.status === 401) { location.href = 'workspace.html'; throw Error('Најави се'); }
  const json = (res.headers.get('content-type') || '').includes('json') ? await res.json() : null;
  if (!res.ok) throw Error(({'Quote not accepted': 'Понудата прво мора да биде прифатена.', 'Send the invoice first': 'Прво означи ја фактурата како испратена.', 'More than the open amount': 'Износот е поголем од отвореното.', Locked: 'Платена или откажана фактура не може да се менува.', 'Invalid document': 'Провери ги полињата (износи со најмногу 2 децимали).'})[json?.error] || json?.error || 'Грешка ' + res.status);
  return json;
}

async function start() {
  const me = await (await fetch('/api/v1/me', {credentials: 'same-origin'})).json().catch(() => null);
  if (!me?.workspaces) { location.href = 'workspace.html'; return; }
  const q = new URLSearchParams(location.search);
  workspace = q.get('workspace') || me.workspaces.find(w => w.kind === 'company')?.id || me.workspaces[0].id;
  $('scope').replaceChildren(...me.workspaces.map(w => el('option', {value: w.id, text: w.name})));
  $('scope').value = workspace;
  $('scope').onchange = () => { workspace = $('scope').value; list(); };
  if (q.get('from_order')) {
    try { const d = await api('billing', 'POST', {kind: q.get('kind') || 'quote', from_order: q.get('from_order')}); toast(kindMk[d.kind] + ' ' + d.number + ' е креирана'); return detail(d.id); }
    catch (e) { toast(e.message); }
  }
  q.get('doc') ? detail(q.get('doc')) : list();
}

// ---------------------------------------------------------------- list
async function list() {
  history.replaceState(null, '', 'billing.html?workspace=' + workspace);
  const {docs, summary} = await api('billing');
  const view = $('view');
  const shown = docs.filter(d => d.kind === filter);
  view.replaceChildren(el('p', {class: 'eyebrow', text: 'Angebote · Rechnungen · Zahlungen'}), el('h1', {text: 'Понуди и фактури'}),
    el('div', {class: 'grid'},
      stat('Отворено', formatEUR(summary.open), 'испратени, неплатени фактури'),
      stat('Задоцнето', formatEUR(summary.overdue), 'по рокот за плаќање', summary.overdue !== '0.00'),
      stat('Наплатено овој месец', formatEUR(summary.paidMonth), 'годинава ' + formatEUR(summary.paidYear)),
      stat('Резерва за данок', formatEUR(summary.taxReserve), summary.taxReservePct + ' % од наплатеното годинава (прилагоди во Поставки)')),
    el('div', {class: 'row'}, el('button', {class: 'btn', onclick: () => editor({kind: filter}), text: '+ ' + (filter === 'quote' ? 'Понуда' : 'Фактура')}), el('button', {class: 'btn ghost', onclick: settingsForm, text: 'Поставки на фирмата'}), el('a', {class: 'btn ghost', href: 'pv.html?workspace=' + workspace, text: 'PV налози →'})),
    el('div', {class: 'segment'}, ...[['invoice', 'Фактури'], ['quote', 'Понуди']].map(([k, t]) => el('button', {type: 'button', 'aria-pressed': String(filter === k), onclick: () => { filter = k; list(); }, text: `${t} (${docs.filter(d => d.kind === k).length})`}))));
  if (!shown.length) view.append(el('p', {class: 'empty', text: filter === 'quote' ? 'Нема понуди. Креирај од PV налог или рачно.' : 'Нема фактури. Креирај од прифатена понуда, од PV налог или рачно.'}));
  for (const d of shown) {
    view.append(el('div', {class: 'card doc', role: 'button', tabindex: 0, onclick: () => detail(d.id), onkeydown: e => e.key === 'Enter' && detail(d.id)},
      el('div', {class: 'row between'}, el('span', {class: 'eyebrow', text: d.number}), el('span', {class: 'pill ' + (d.overdue ? 'overdue' : d.status), text: d.overdue ? 'Задоцнета' : statusMk[d.status]})),
      el('div', {class: 'row between'}, el('b', {text: d.client}), el('span', {class: 'money', text: formatEUR(d.totals.gross)})),
      el('span', {class: 'small muted', text: [de(d.issue_date), d.project, d.kind === 'invoice' && d.status !== 'paid' && d.totals.open !== d.totals.gross ? 'отворено ' + formatEUR(d.totals.open) : null, d.kind === 'invoice' && d.due_date ? 'рок ' + de(d.due_date) : null].filter(Boolean).join(' · ')})));
  }
}
const stat = (title, big, sub, alert) => el('div', {class: 'card stat'}, el('span', {class: 'eyebrow', text: title}), el('b', {style: alert ? 'color:var(--red)' : null, text: big}), el('span', {class: 'small muted', text: sub}));

// ---------------------------------------------------------------- editor
function editor(doc) {
  const lines = (doc.lines?.length ? doc.lines : [{description: '', quantity: '1', unit: 'Stk', unit_price: ''}]).map(l => ({...l}));
  const input = (name, attrs = {}) => el('input', {name, value: doc[name] ?? '', ...attrs});
  const vat = el('select', {name: 'vat_mode'}); for (const [k, v] of Object.entries(vatModes)) vat.append(el('option', {value: k, text: v.label, selected: (doc.vat_mode || 'rc13b') === k}));
  const linesBox = el('div', {class: 'lines'}), sum = el('div', {class: 'sum'});
  const recalc = () => {
    const valid = lines.filter(l => validQty(l.quantity) && validMoney(l.unit_price));
    const t = totals(valid, vat.value);
    sum.replaceChildren(el('span', {text: 'Нето'}), el('span', {class: 'money', text: formatEUR(t.net)}), el('span', {text: 'ДДВ ' + t.rate + ' %'}), el('span', {class: 'money', text: formatEUR(t.vat)}), el('span', {class: 'total', text: 'Вкупно'}), el('span', {class: 'money total', text: formatEUR(t.gross)}));
  };
  const drawLines = () => {
    linesBox.replaceChildren(...lines.map((l, i) => {
      const bind = (key, attrs) => { const x = el('input', {value: l[key] ?? '', ...attrs}); x.oninput = () => { l[key] = x.value.replace(',', '.'); recalc(); }; return x; };
      return el('div', {class: 'line'}, field('Опис (на германски за клиентот)', bind('description', {required: true, maxlength: 500, lang: 'de'})),
        el('div', {class: 'nums'}, field('Количина', bind('quantity', {inputmode: 'decimal', required: true})), field('Единица', bind('unit', {maxlength: 20})), field('Цена/ед. €', bind('unit_price', {inputmode: 'decimal', required: true})),
          el('button', {class: 'btn ghost', type: 'button', 'aria-label': 'Отстрани ставка', disabled: lines.length === 1, onclick: () => { lines.splice(i, 1); drawLines(); }, text: '✕'})));
    }));
    recalc();
  };
  vat.onchange = recalc;
  const form = el('form', {class: 'stack'},
    field('Клиент (Firma)', input('client', {required: true})), field('Адреса на клиентот', el('textarea', {name: 'client_address', style: 'min-height:70px', text: doc.client_address || ''})),
    field('ДДВ број на клиентот (USt-IdNr.)', input('client_vat_id')), field('Е-пошта на клиентот (за е-фактура)', input('client_email', {type: 'email'})),
    field('Referenz на клиентот (Bestellnummer, опционално)', input('buyer_reference', {maxlength: 100})), field('Проект / објект', input('project')),
    el('div', {class: 'grid'}, field('Датум', input('issue_date', {type: 'date', value: doc.issue_date || today(), required: true})), field(doc.kind === 'quote' ? 'Важи до' : 'Рок за плаќање', input('due_date', {type: 'date'}))),
    field('Период на изведба (Leistungszeitraum)', input('service_date', {placeholder: '08.12.2026 – 09.12.2026'})),
    field('ДДВ', vat), el('p', {class: 'small muted', text: 'Подизведувач за градежни/PV работи кон германска фирма: најчесто Reverse Charge §13b. Не е даночен совет. Провери со сметководител.'}),
    el('h3', {text: 'Ставки'}), linesBox, el('button', {class: 'btn ghost', type: 'button', onclick: () => { lines.push({description: '', quantity: '1', unit: 'Stk', unit_price: ''}); drawLines(); }, text: '+ Ставка'}), sum,
    field('Забелешка на документот', el('textarea', {name: 'notes', style: 'min-height:70px', lang: 'de', text: doc.notes || ''})),
    el('button', {class: 'btn', text: 'Зачувај'}));
  drawLines();
  form.onsubmit = async e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(form));
    if (lines.some(l => !validQty(l.quantity) || !validMoney(l.unit_price) || !l.description?.trim())) { toast('Провери ги ставките: опис, количина и цена (најмногу 2 децимали).'); return; }
    try {
      const saved = doc.id ? await api('billing/' + doc.id, 'PUT', {...v, lines, version: doc.version}) : await api('billing', 'POST', {...v, kind: doc.kind, lines});
      close(); detail(saved.id);
    } catch (err) { toast(err.message); }
  };
  sheet((doc.id ? 'Уреди ' : 'Нова ') + kindMk[doc.kind].toLowerCase(), form);
}

// ---------------------------------------------------------------- detail
async function detail(id) {
  history.replaceState(null, '', `billing.html?workspace=${workspace}&doc=${id}`);
  const d = await api('billing/' + id);
  const view = $('view');
  const t = d.totals;
  const status = async s => { try { await api(`billing/${id}/status`, 'POST', {status: s}); detail(id); } catch (e) { toast(e.message); } };
  const actions = el('div', {class: 'row'},
    el('button', {class: 'btn', onclick: () => printDoc(d), text: '🖨 A4 / PDF'}),
    d.kind === 'invoice' ? el('button', {class: 'btn ghost', onclick: () => xrechnung(d), text: 'XRechnung (XML)'}) : null,
    ['draft', 'sent'].includes(d.status) && !d.payments.length ? el('button', {class: 'btn ghost', onclick: () => editor(d), text: 'Уреди'}) : null,
    d.status === 'draft' ? el('button', {class: 'btn ghost', onclick: () => status('sent'), text: 'Означи испратено'}) : null,
    d.kind === 'quote' && d.status === 'sent' ? el('button', {class: 'btn ghost', onclick: () => status('accepted'), text: 'Прифатена ✓'}) : null,
    d.kind === 'quote' && d.status === 'sent' ? el('button', {class: 'btn ghost', onclick: () => status('rejected'), text: 'Одбиена'}) : null,
    d.kind === 'quote' && d.status === 'accepted' ? el('button', {class: 'btn', onclick: async () => { try { const inv = await api('billing', 'POST', {kind: 'invoice', from_quote: id}); toast('Фактура ' + inv.number); detail(inv.id); } catch (e) { toast(e.message); } }, text: '→ Направи фактура'}) : null,
    d.kind === 'invoice' && d.status === 'sent' ? el('button', {class: 'btn', onclick: () => paymentForm(d), text: '+ Плаќање'}) : null,
    d.kind === 'invoice' && d.status === 'sent' && d.overdue && (d.reminders || []).length < 3 ? el('button', {class: 'btn ghost', style: 'color:var(--red)', onclick: async () => {
      if (!confirm('Да се запише нова опомена (нов рок) и да се отвори германскиот текст?')) return;
      try { const r = await api(`billing/${id}/reminders`, 'POST', {}); letter(r); } catch (e) { toast(e.message); } }, text: ['Потсетување', 'Опомена', 'Последна опомена'][(d.reminders || []).length] + ' ✉'}) : null,
    ['draft', 'sent'].includes(d.status) && !d.payments.length ? el('button', {class: 'btn ghost', onclick: () => { if (confirm('Да се откаже документот?')) status('cancelled'); }, text: 'Откажи'}) : null,
    d.status === 'draft' ? el('button', {class: 'btn ghost', onclick: async () => { if (confirm('Да се избрише нацртот?')) { await api('billing/' + id, 'DELETE'); list(); } }, text: 'Избриши'}) : null);
  view.replaceChildren(el('button', {class: 'btn ghost', onclick: list, text: '← Листа'}),
    el('p', {class: 'eyebrow', style: 'margin-top:14px', text: kindMk[d.kind] + ' · ' + d.number}), el('h1', {text: d.client}),
    el('div', {class: 'row'}, el('span', {class: 'pill ' + (d.overdue ? 'overdue' : d.status), text: d.overdue ? 'Задоцнета' : statusMk[d.status]}), el('span', {class: 'small muted', text: [de(d.issue_date), d.project].filter(Boolean).join(' · ')})),
    actions,
    el('div', {class: 'card'}, ...d.lines.map(l => el('div', {class: 'row between', style: 'padding:6px 0;border-bottom:1px solid var(--line)'}, el('div', {}, el('b', {lang: 'de', text: l.description}), el('div', {class: 'small muted', text: `${l.quantity} ${l.unit} × ${formatEUR(l.unit_price)}`})), el('span', {class: 'money', text: formatEUR(totals([l], 'none').net)}))),
      el('div', {class: 'sum', style: 'margin-top:12px'}, el('span', {text: 'Нето'}), el('span', {class: 'money', text: formatEUR(t.net)}), el('span', {text: d.vat.label}), el('span', {class: 'money', text: formatEUR(t.vat)}), el('span', {class: 'total', text: 'Вкупно'}), el('span', {class: 'money total', text: formatEUR(t.gross)}),
        d.kind === 'invoice' ? [el('span', {text: 'Платено'}), el('span', {class: 'money', text: formatEUR(t.paid)}), el('span', {text: 'Отворено'}), el('span', {class: 'money', text: formatEUR(t.open)})] : null)),
    (d.reminders || []).length ? el('div', {class: 'card stack', id: 'reminders'}, el('h3', {text: 'Опомени'}), ...d.reminders.map(r => el('div', {class: 'row between'}, el('span', {text: `${r.level}. ${['Zahlungserinnerung', '1. Mahnung', 'Letzte Mahnung'][r.level - 1]} · ${de(r.date)} · нов рок ${de(r.new_due)}`}),
      el('button', {class: 'btn ghost', style: 'min-height:32px;padding:2px 10px', onclick: async () => letter(await api(`billing/${id}/reminders/${r.level}`)), text: 'Текст'})))) : null,
    d.kind === 'invoice' ? el('div', {class: 'card'}, el('h3', {text: 'Плаќања' + (d.due_date ? ' · рок ' + de(d.due_date) : '')}), d.payments.length ? null : el('p', {class: 'muted small', text: 'Сè уште нема плаќања.'}),
      ...d.payments.map(p => el('div', {class: 'row between'}, el('span', {text: `${de(p.date)} · ${formatEUR(p.amount)}` + (p.ledger_id ? ' · во книгата ✓' : '')}), el('button', {class: 'btn ghost', onclick: async () => { if (confirm('Да се врати плаќањето (и записот во книгата)?')) { await api(`billing/${id}/payments/${p.id}`, 'DELETE'); detail(id); } }, text: '✕'})))) : null,
    d.order_id ? el('a', {class: 'btn ghost', href: `pv.html?workspace=${workspace}&order=${d.order_id}`, text: '← PV налог'}) : null);
}

function paymentForm(d) {
  const form = el('form', {class: 'stack'}, field('Датум', el('input', {type: 'date', name: 'date', value: today(), required: true})), field('Износ €', el('input', {name: 'amount', inputmode: 'decimal', required: true, value: d.totals.open})),
    el('label', {class: 'row', style: 'display:flex'}, el('input', {type: 'checkbox', name: 'ledger', checked: true, style: 'width:auto'}), 'Запиши и во книгата (приход)'), el('button', {class: 'btn', text: 'Зачувај плаќање'}));
  form.onsubmit = async e => { e.preventDefault(); const v = Object.fromEntries(new FormData(form)); try { await api(`billing/${d.id}/payments`, 'POST', {date: v.date, amount: v.amount.replace(',', '.'), ledger: !!v.ledger}); close(); detail(d.id); } catch (err) { toast(err.message); } };
  sheet('Плаќање · ' + d.number, form);
}

async function settingsForm() {
  const s = await api('billing/settings');
  const inp = (name, label, attrs = {}) => field(label, el('input', {name, value: s[name] ?? '', ...attrs}));
  const form = el('form', {class: 'stack'}, inp('company', 'Фирма', {required: true}), field('Адреса', el('textarea', {name: 'address', style: 'min-height:70px', text: s.address || ''})),
    el('div', {class: 'grid'}, inp('ico', 'IČO'), inp('dic', 'DIČ / Steuernummer')), inp('vat_id', 'IČ DPH / USt-IdNr.'),
    el('div', {class: 'grid'}, inp('iban', 'IBAN'), inp('bic', 'BIC')), el('div', {class: 'grid'}, inp('email', 'Е-пошта', {type: 'email'}), inp('phone', 'Телефон')), el('div', {class: 'grid'}, inp('contact_name', 'Контакт лице (за е-фактура)'), inp('country', 'Држава (SK, DE …)', {maxlength: 2, pattern: '[A-Z]{2}'})),
    el('div', {class: 'grid'}, inp('payment_days', 'Рок за плаќање (дена)', {type: 'number', min: 0, max: 120}), inp('tax_reserve_pct', 'Резерва за данок %', {type: 'number', min: 0, max: 60})),
    el('button', {class: 'btn', text: 'Зачувај'}));
  form.onsubmit = async e => { e.preventDefault(); const v = Object.fromEntries(new FormData(form)); try { await api('billing/settings', 'PUT', {...v, payment_days: Number(v.payment_days), tax_reserve_pct: Number(v.tax_reserve_pct)}); close(); list(); } catch (err) { toast(err.message); } };
  sheet('Поставки на фирмата', el('p', {class: 'small muted', text: 'Овие податоци се печатат на секоја понуда и фактура. Провери ги со сметководител.'}), form);
}

// XRechnung 3.0 download, or a list of what is still missing.
async function xrechnung(d) {
  const res = await fetch(`/api/v1/workspaces/${workspace}/billing/${d.id}/xrechnung`, {credentials: 'same-origin', cache: 'no-store'});
  if (res.status === 422) {
    const j = await res.json();
    sheet('XRechnung: недостасува', el('p', {text: 'За е-фактура (EN 16931) пополни:'}), el('ul', {}, ...j.missing.map(m => el('li', {text: m.text}))),
      el('div', {class: 'row'}, el('button', {class: 'btn', onclick: () => editor(d), text: 'Уреди фактура'}), el('button', {class: 'btn ghost', onclick: settingsForm, text: 'Поставки на фирмата'})));
    return;
  }
  if (!res.ok) return toast('Грешка ' + res.status);
  const url = URL.createObjectURL(await res.blob()), a = el('a', {href: url, download: `XRechnung-${d.number}.xml`});
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast('XRechnung е преземена. Пред праќање провери ја во програмата на клиентот или кај сметководител.');
}

// ---------------------------------------------------------------- print (German)
function printDoc(d) {
  const s = d.issuer, t = d.totals, title = d.kind === 'quote' ? 'Angebot' : 'Rechnung';
  const row = (...c) => el('tr', {}, ...c.map((x, i) => el('td', {class: i >= 2 ? 'right' : '', text: x})));
  $('print').replaceChildren(...[
    el('div', {class: 'head'},
      el('div', {}, el('div', {class: 'sender', text: [s.company, (s.address || '').replace(/\n/g, ', ')].filter(Boolean).join(' · ')}), el('b', {text: d.client}), ...(d.client_address || '').split('\n').map(x => el('div', {text: x})), d.client_vat_id ? el('div', {text: 'USt-IdNr.: ' + d.client_vat_id}) : null),
      el('div', {}, el('b', {style: 'font-size:13pt', text: s.company}), ...(s.address || '').split('\n').map(x => el('div', {text: x})), s.email ? el('div', {text: s.email}) : null, s.phone ? el('div', {text: s.phone}) : null)),
    el('h1', {text: `${title} ${d.number}`}),
    el('table', {class: 'meta'}, row(title + 'sdatum', de(d.issue_date)), d.service_date ? row('Leistungszeitraum', d.service_date) : null, d.project ? row('Bauvorhaben', d.project) : null, d.due_date ? row(d.kind === 'quote' ? 'Gültig bis' : 'Zahlbar bis', de(d.due_date)) : null),
    el('table', {class: 'items'}, el('tr', {}, ...['Pos.', 'Beschreibung', 'Menge', 'Einzelpreis', 'Gesamt'].map((h, i) => el('th', {class: i >= 2 ? 'right' : '', text: h}))),
      ...d.lines.map((l, i) => row(String(i + 1), l.description, `${l.quantity.replace('.', ',')} ${l.unit}`, formatEUR(l.unit_price), formatEUR(totals([l], 'none').net)))),
    el('table', {class: 'totals'}, row('Nettobetrag', '', formatEUR(t.net)), row(d.vat.label, '', formatEUR(t.vat)), el('tr', {}, el('td', {}, el('b', {text: 'Gesamtbetrag'})), el('td'), el('td', {class: 'right'}, el('b', {text: formatEUR(t.gross)})))),
    d.vat.note ? el('p', {}, el('b', {text: d.vat.note})) : null,
    d.notes ? el('p', {text: d.notes}) : null,
    d.kind === 'invoice' ? el('p', {text: `Bitte überweisen Sie den Betrag von ${formatEUR(t.open)} bis ${de(d.due_date)} unter Angabe der Rechnungsnummer ${d.number}` + (s.iban ? ` auf IBAN ${s.iban}${s.bic ? ' (BIC ' + s.bic + ')' : ''}.` : '.')}) : el('p', {text: 'Wir freuen uns auf Ihren Auftrag.'}),
    el('footer', {}, el('span', {text: s.company}), el('span', {text: [s.ico && 'IČO ' + s.ico, s.dic && 'DIČ ' + s.dic, s.vat_id && 'IČ DPH ' + s.vat_id].filter(Boolean).join(' · ')}), el('span', {text: [s.iban && 'IBAN ' + s.iban, s.bic].filter(Boolean).join(' · ')}))].filter(Boolean));
  window.print();
}

start().catch(e => $('view').replaceChildren(el('p', {text: e.message})));

// Shows the German reminder letter: copy, open in mail, print.
function letter(r) {
  const text = `${r.letter.subject}\n\n${r.letter.body}`;
  const dlg = el('dialog', {class: 'card stack', style: 'max-width:640px;width:calc(100% - 24px)'}, el('h2', {text: r.de}), el('p', {class: 'small muted', text: `Нов рок: ${de(r.new_due)}. Шаблон, не правен совет.`}),
    el('textarea', {lang: 'de', style: 'min-height:300px', readonly: true}, text),
    el('div', {class: 'row'}, el('button', {class: 'btn', onclick: async () => { try { await navigator.clipboard.writeText(text); toast('Копирано'); } catch { toast('Означи и копирај рачно'); } }, text: 'Копирај'}),
      el('a', {class: 'btn ghost', href: `mailto:?subject=${encodeURIComponent(r.letter.subject)}&body=${encodeURIComponent(r.letter.body)}`, text: 'Во пошта'}),
      el('button', {class: 'btn ghost', onclick: () => { const w = window.open('', '_blank'); if (!w) return toast('Дозволи скокачки прозорци'); w.document.title = r.letter.subject; const pre = w.document.createElement('pre'); pre.style.cssText = 'font:12pt/1.5 Arial,sans-serif;white-space:pre-wrap;margin:25mm 20mm'; pre.textContent = r.letter.body; w.document.body.append(pre); w.print(); }, text: '🖨 Печати'}),
      el('button', {class: 'btn ghost', onclick: () => { dlg.close(); dlg.remove(); if (r.doc) detail(r.doc.id); }, text: 'Затвори'})));
  document.body.append(dlg); dlg.showModal();
}
