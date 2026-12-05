// NAOMIX PRO · Финансии: буџети спрема книгата, долгови, резерви, договори со отказен рок, break-even, сценарија, курсеви (ECB).
// Помош за планирање, не даночен ни финансиски совет.
import {$, el, api, toast, workspaceOf, eur} from './common.mjs';
import {convert, toCents} from './lib/finance.mjs';
const tabs = [['budget', 'Буџети'], ['debt', 'Долгови'], ['reserve', 'Резерви'], ['contract', 'Договори'], ['breakeven', 'Break-even'], ['scenario', 'Сценарија'], ['fx', 'Курсеви']];
const caseName = {pessimistic: 'Песимистичко', base: 'Основно', optimistic: 'Оптимистичко'};
let ws, tab = new URLSearchParams(location.search).get('tab') || 'budget', month = new Date().toISOString().slice(0, 7), F;
const m2 = v => String(v).trim().replace(/\s/g, '').replace(',', '.');
const inp = (name, value, ph, type = 'text') => el('input', {name, value: value ?? '', placeholder: ph, inputmode: type === 'money' ? 'decimal' : null, type: type === 'money' ? 'text' : type, 'aria-label': ph});
const bar = (pct, warn) => el('div', {class: 'bar'}, el('i', {style: `width:${Math.min(100, pct)}%;${warn ? 'background:var(--red)' : ''}`}));

async function show() {
  history.replaceState(null, '', `finance.html?workspace=${ws}&tab=${tab}`);
  if (tab === 'fx') return fx();
  F = await api(`workspaces/${ws}/finance?month=${month}`);
  const items = F.items.filter(i => i.kind === tab);
  $('view').replaceChildren(...[head(),
    tab === 'budget' ? budgetSummary() : null,
    tab === 'debt' && items.length > 1 ? el('p', {class: 'small muted', text: 'Редослед за отплата (најголема камата прво): ' + F.debtOrder.map(id => items.find(i => i.id === id)?.title).join(' → ')}) : null,
    el('div', {class: 'row'}, el('button', {class: 'btn', onclick: () => form(), text: '+ Додај'})),
    ...(items.length ? items.map(card) : [el('p', {class: 'empty', text: empty[tab]})]),
    el('p', {class: 'small muted', text: 'Помош за планирање. Не е даночен ни финансиски совет.'})].filter(Boolean));
}
const head = () => el('div', {}, el('p', {class: 'eyebrow', text: 'Модул 06'}), el('h1', {text: 'Финансии'}),
  el('div', {class: 'segment', role: 'tablist', style: 'flex-wrap:wrap'}, ...tabs.map(([k, t]) => el('button', {type: 'button', 'aria-pressed': String(k === tab), onclick: () => { tab = k; show(); }, text: t}))));
const empty = {budget: 'Нема буџети. Пример: „Гориво“, 400 € месечно, клучни зборови: aral, shell, tankstelle. Трошоците од книгата со тие зборови во описот се бројат автоматски.', debt: 'Нема долгови. Внеси износ, камата и месечна рата за да видиш кога ќе се исплати.', reserve: 'Нема резерви. Пример: резерва за данок или за зима без работа.', contract: 'Нема договори. Внеси осигурувања, телефони, лизинг: крај, отказен рок и автоматско продолжување.', breakeven: 'Пресметај колку kWp месечно треба за да се покријат фиксните трошоци.', scenario: 'Спореди песимистичко, основно и оптимистичко сценарио за месецот.'};

function budgetSummary() {
  const B = F.budget, total = B.budgets.reduce((a, b) => a + b.limitCents, 0), spent = B.budgets.reduce((a, b) => a + b.spentCents, 0);
  const pick = el('input', {type: 'month', value: month, 'aria-label': 'Месец', onchange: e => { if (e.target.value) { month = e.target.value; show(); } }});
  return el('div', {class: 'card stack', id: 'budget-month'}, el('div', {class: 'row between'}, el('b', {text: `${eur(spent)} од ${eur(total)}`}), pick),
    total ? bar(spent / total * 100, spent > total) : null,
    el('span', {class: 'small muted', text: `Друго (без буџет): ${eur(B.other.spentCents)} во ${B.other.count} трошоци${B.unconverted.length ? ' · без курс: ' + B.unconverted.join(', ') : ''}${F.fx ? ' · курс ECB ' + F.fx.date : ''}`}));
}
function card(i) {
  const edit = el('button', {class: 'btn ghost', style: 'min-height:34px;padding:4px 10px', onclick: () => form(i), text: 'Уреди'});
  const h = right => el('div', {class: 'row between'}, el('h3', {style: 'margin:0', text: i.title}), right);
  if (i.kind === 'budget') { const b = F.budget.budgets.find(x => x.id === i.id); return el('div', {class: 'card stack'}, h(el('b', {style: b.over ? 'color:var(--red)' : '', text: `${eur(b.spentCents)} / ${eur(b.limitCents)}`})), bar(b.percent, b.over),
    el('span', {class: 'small muted', text: `${b.count} трошоци · ${b.over ? 'пречекорено за ' + eur(-b.leftCents) : 'останува ' + eur(b.leftCents)} · зборови: ${i.data.keywords.join(', ')}`}), edit); }
  if (i.kind === 'debt') return el('div', {class: 'card stack'}, h(el('b', {text: eur(toCents(i.data.balance))})),
    el('span', {class: 'small muted', text: `${i.data.rate} % годишно · рата ${eur(toCents(i.data.payment))}${i.data.lender ? ' · ' + i.data.lender : ''}`}),
    el('p', {style: i.never ? 'color:var(--red)' : '', text: i.never ? 'Ратата не ја покрива каматата: долгот никогаш нема да се исплати.' : `Исплатено за ${i.months} месеци (${Math.floor(i.months / 12)} г. ${i.months % 12} м.), камата вкупно ${eur(i.interestCents)}.`}), edit);
  if (i.kind === 'reserve') return el('div', {class: 'card stack'}, h(el('b', {text: i.percent + ' %'})), bar(i.percent),
    el('span', {class: 'small muted', text: `${eur(toCents(i.data.saved))} од ${eur(toCents(i.data.target))} · ${i.months === 0 ? 'целта е постигната' : i.months == null ? 'внеси месечна уплата за рок' : `уште ${i.months} месеци со ${eur(toCents(i.data.monthly))} месечно`}`}), edit);
  if (i.kind === 'contract') { const d = Math.round((Date.parse(i.cancelBy) - Date.parse(F.today)) / 864e5);
    return el('div', {class: 'card stack', style: d <= 30 ? 'border-left:5px solid var(--red)' : ''}, h(el('b', {text: i.data.monthly && i.data.monthly !== '0' ? eur(toCents(i.data.monthly)) + '/мес.' : ''})),
      el('span', {text: `Откажи најдоцна до ${new Date(i.cancelBy + 'T12:00:00Z').toLocaleDateString('mk-MK')} (${d >= 0 ? 'за ' + d + ' дена' : 'поминато'})`}),
      el('span', {class: 'small muted', text: `Крај на периодот ${i.end} · отказен рок ${i.data.noticeDays} дена · ${i.data.renewMonths ? 'автоматски се продолжува ' + i.data.renewMonths + ' мес.' : 'не се продолжува'}${i.data.note ? ' · ' + i.data.note : ''}`}), edit); }
  if (i.kind === 'breakeven') return el('div', {class: 'card stack'}, h(el('b', {text: i.kwp == null ? '—' : i.kwp + ' kWp/мес.'})),
    el('span', {class: 'small muted', text: i.kwp == null ? 'Цената мора да е поголема од варијабилниот трошок по kWp.' : `Фиксни ${eur(toCents(i.data.fixed))}/мес. · маржа ${eur(i.marginCents)} по kWp (цена ${eur(toCents(i.data.price))} − трошок ${eur(toCents(i.data.cost))})`}), edit);
  if (i.kind === 'scenario') return el('div', {class: 'card stack'}, h(edit), ...i.cases.map(c => el('div', {class: 'row between'}, el('span', {text: caseName[c.case]}),
    el('span', {class: 'small muted', text: `${eur(c.revenueCents)} − ${eur(c.costsCents)}`}), el('b', {style: c.netCents < 0 ? 'color:var(--red)' : '', text: eur(c.netCents)}))));
}
function form(i) {
  const d = i?.data || {}, title = inp('title', i?.title, 'Наслов');
  let fields, collect;
  if (tab === 'budget') { const lim = inp('limit', d.limit, 'Месечен лимит €', 'money'), kw = inp('keywords', (d.keywords || []).join(', '), 'Клучни зборови, одделени со запирка');
    fields = [lim, kw]; collect = () => ({limit: m2(lim.value), keywords: kw.value.split(',').map(s => s.trim()).filter(Boolean)}); }
  else if (tab === 'debt') { const b = inp('balance', d.balance, 'Остаток €', 'money'), r = inp('rate', d.rate, 'Камата % годишно', 'number'), p = inp('payment', d.payment, 'Месечна рата €', 'money'), l = inp('lender', d.lender, 'Кај кого (опционално)');
    r.step = '0.01'; fields = [b, r, p, l]; collect = () => ({balance: m2(b.value), rate: Number(r.value), payment: m2(p.value), lender: l.value.trim()}); }
  else if (tab === 'reserve') { const t = inp('target', d.target, 'Цел €', 'money'), s = inp('saved', d.saved ?? '0', 'Заштедено €', 'money'), mo = inp('monthly', d.monthly, 'Месечна уплата €', 'money');
    fields = [t, s, mo]; collect = () => ({target: m2(t.value), saved: m2(s.value), monthly: m2(mo.value || '0')}); }
  else if (tab === 'contract') { const end = inp('end', d.end, 'Крај на периодот', 'date'), n = inp('notice', d.noticeDays ?? 30, 'Отказен рок (дена)', 'number'), mo = inp('monthly', d.monthly, 'Месечно €', 'money'), note = inp('note', d.note, 'Белешка');
    const rn = el('select', {'aria-label': 'Продолжување'}, ...[[0, 'не се продолжува'], [1, '+1 месец'], [3, '+3 месеци'], [6, '+6 месеци'], [12, '+12 месеци'], [24, '+24 месеци']].map(([v, t]) => el('option', {value: v, selected: (d.renewMonths ?? 12) === v, text: t})));
    fields = [el('label', {}, 'Крај на периодот', end), el('label', {}, 'Отказен рок (дена)', n), el('label', {}, 'Автоматско продолжување', rn), mo, note];
    collect = () => ({end: end.value, noticeDays: Number(n.value), renewMonths: Number(rn.value), monthly: m2(mo.value || '0'), note: note.value.trim()}); }
  else if (tab === 'breakeven') { const f = inp('fixed', d.fixed, 'Фиксни трошоци месечно €', 'money'), p = inp('price', d.price, 'Цена по kWp €', 'money'), c = inp('cost', d.cost, 'Варијабилен трошок по kWp €', 'money');
    fields = [f, p, c]; collect = () => ({fixed: m2(f.value), price: m2(p.value), cost: m2(c.value)}); }
  else { const r = inp('revenue', d.revenue, 'Приход месечно €', 'money'), c = inp('costs', d.costs, 'Трошоци месечно €', 'money'), dn = inp('down', d.down ?? 20, 'Пад на приход % (песимистичко)', 'number'), up = inp('up', d.up ?? 15, 'Раст на приход % (оптимистичко)', 'number'), cu = inp('costUp', d.costUp ?? 10, 'Раст на трошоци % (песимистичко)', 'number');
    fields = [r, c, el('label', {}, 'Пад на приход %', dn), el('label', {}, 'Раст на приход %', up), el('label', {}, 'Раст на трошоци %', cu)];
    collect = () => ({revenue: m2(r.value), costs: m2(c.value), down: Number(dn.value), up: Number(up.value), costUp: Number(cu.value)}); }
  const f = el('form', {class: 'card stack', id: 'finance-form'}, el('h2', {text: (i ? 'Уреди: ' : 'Ново: ') + tabs.find(t => t[0] === tab)[1]}), title, ...fields,
    el('div', {class: 'row'}, el('button', {class: 'btn', text: 'Зачувај'}), el('button', {type: 'button', class: 'btn ghost', onclick: show, text: 'Откажи'}),
      i ? el('button', {type: 'button', class: 'btn ghost', style: 'color:var(--red)', onclick: async () => { if (confirm('Да се избрише?')) { await api(`workspaces/${ws}/finance/${i.id}`, 'DELETE'); show(); } }, text: 'Избриши'}) : null));
  f.onsubmit = async e => {
    e.preventDefault();
    const body = {kind: tab, title: title.value.trim(), data: collect()};
    try { if (i) await api(`workspaces/${ws}/finance/${i.id}`, 'PUT', {...body, version: i.version}); else await api(`workspaces/${ws}/finance`, 'POST', body); toast('Зачувано'); show(); }
    catch (err) { toast(err.message === 'Invalid item' ? 'Провери ги износите (на пр. 120.50) и полињата.' : err.message); }
  };
  $('view').replaceChildren(f); title.focus();
}
async function fx() {
  const R = await api('fx');
  const cur = ['EUR', ...Object.keys(R.rates).sort()];
  const amount = inp('amount', '100', 'Износ', 'money'), from = el('select', {'aria-label': 'Од'}, ...cur.map(c => el('option', {value: c, text: c, selected: c === 'EUR'}))), to = el('select', {'aria-label': 'Во'}, ...cur.map(c => el('option', {value: c, text: c, selected: c === 'CZK'})));
  const out = el('b', {style: 'font-size:1.6rem'});
  const calc = () => { const c = convert(toCents(m2(amount.value || '0').replace(/[^0-9.]/g, '') || '0'), from.value, to.value, R.rates); out.textContent = c == null ? '—' : (c / 100).toLocaleString('de-DE', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + ' ' + to.value; };
  amount.oninput = from.onchange = to.onchange = calc;
  $('view').replaceChildren(head(), el('div', {class: 'card stack', id: 'fx'},
    R.date ? el('span', {class: 'small muted', text: `Референтни курсеви на ECB од ${new Date(R.date + 'T12:00:00Z').toLocaleDateString('mk-MK')} (1 EUR = …). MKD и RSD не ги објавува ECB.`}) : el('span', {class: 'small muted', text: 'Курсевите уште не се вчитани од ECB.'}),
    el('div', {class: 'row'}, amount, from, el('span', {text: '→'}), to), out,
    el('div', {class: 'grid', style: 'grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:6px'}, ...['CZK', 'HUF', 'PLN', 'USD', 'GBP', 'CHF', 'RON', 'BGN', 'TRY'].filter(c => R.rates[c]).map(c => el('div', {class: 'card', style: 'margin:0;padding:10px'}, el('span', {class: 'small muted', text: c}), el('br'), el('b', {text: String(R.rates[c])}))))));
  calc();
}
ws = await workspaceOf(v => { ws = v; show(); });
show().catch(e => toast(e.message));
