// NAOMIX PRO · Усогласеност: проверени обврски SK/DE/EU со извор и датум, твој статус по обврска,
// рокови за обнова, правило 12 месеци по градилиште и минимални плати. Информација, не совет.
import {$, el, api, toast, workspaceOf} from './common.mjs';
import {STATES, STATE_NAME, addDays} from './lib/compliance.mjs';
const tabs = [['items', 'Обврски'], ['sites', 'Градилишта (12 месеци)'], ['wages', 'Плати'], ['timeline', 'Рокови 2025–2030']];
const certName = {certain: 'Сигурно', depends: 'Зависи од фактите', adviser: 'Провери со советник'};
const certColor = {certain: 'var(--green, #3ddc84)', depends: 'var(--amber, #ffb020)', adviser: 'var(--red, #ff5d5d)'};
const appliesName = {sro: 's.r.o.', zivnost: 'živnosť'};
const levelName = {ok: 'Во ред', watch: 'Следи (6+ месеци)', high: 'Внимание (10+ месеци)', over: 'Над 12 месеци'};
let ws, tab = new URLSearchParams(location.search).get('tab') || 'items', D, area = 'all', who = 'all', onlyOpen = false;
const fmt = d => d ? d.split('-').reverse().join('.') : '';
const eur = v => v == null ? '—' : v.toFixed(2).replace('.', ',') + ' €';

async function show() {
  history.replaceState(null, '', `compliance.html?workspace=${ws}&tab=${tab}`);
  D = await api(`workspaces/${ws}/compliance`);
  const S = D.summary;
  $('view').replaceChildren(el('p', {class: 'eyebrow', text: 'Модул 07'}), el('h1', {text: 'Усогласеност'}),
    el('p', {class: 'small muted', text: `${D.note} Проверено: ${fmt(D.checked)}.`}),
    el('div', {class: 'grid', style: 'grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px'},
      tile(`${S.percent} %`, 'исполнето'), tile(S.attention, 'бараат внимание'), tile(S.adviser, 'за советник'), tile(S.na, 'не важат')),
    el('div', {class: 'segment', style: 'flex-wrap:wrap'}, ...tabs.map(([k, t]) => el('button', {type: 'button', 'aria-pressed': String(k === tab), onclick: () => { tab = k; show(); }, text: t}))),
    ({items, sites, wages, timeline})[tab]());
}
const tile = (v, l) => el('div', {class: 'card', style: 'padding:12px'}, el('div', {style: 'font-size:1.5rem;font-weight:700', text: String(v)}), el('div', {class: 'small muted', text: l}));

function items() {
  const box = el('div', {class: 'stack'});
  const areaSel = el('select', {'aria-label': 'Област', onchange: e => { area = e.target.value; draw(); }}, el('option', {value: 'all', text: 'Сите области'}), ...Object.entries(D.areas).map(([k, v]) => el('option', {value: k, text: v, selected: k === area})));
  const whoSel = el('select', {'aria-label': 'За кого', onchange: e => { who = e.target.value; draw(); }}, ...[['all', 's.r.o. и živnosť'], ['sro', 'само s.r.o.'], ['zivnost', 'само živnosť']].map(([k, v]) => el('option', {value: k, text: v, selected: k === who})));
  const open = el('label', {class: 'row small', style: 'gap:6px;color:inherit'}, el('input', {type: 'checkbox', checked: onlyOpen, style: 'width:20px;height:20px', onchange: e => { onlyOpen = e.target.checked; draw(); }}), 'Само што бара внимание');
  const list = el('div', {class: 'stack'});
  const draw = () => {
    const rows = D.items.filter(i => (area === 'all' || i.area === area) && (who === 'all' || i.applies.includes(who)) && (!onlyOpen || i.status.attention));
    let last = '';
    list.replaceChildren(...rows.flatMap(i => { const h = i.area !== last ? el('h2', {style: 'margin:12px 0 0;font-size:1.05rem', text: D.areas[i.area]}) : null; last = i.area; return [h, card(i)].filter(Boolean); }));
    if (!rows.length) list.append(el('p', {class: 'muted', text: 'Нема ставки за овој филтер.'}));
  };
  box.append(el('div', {class: 'row', style: 'flex-wrap:wrap'}, areaSel, whoSel, open), list);
  draw();
  return box;
}

function card(i) {
  const s = i.status;
  const flag = s.expired ? 'Истечено' : s.due ? 'Време за обнова' : '';
  const state = el('select', {'aria-label': `Статус за ${i.id}`}, ...STATES.map(k => el('option', {value: k, text: STATE_NAME[k], selected: k === s.state})));
  const until = i.renew_months ? el('input', {type: 'date', value: s.valid_until, 'aria-label': `Важи до (${i.id})`}) : null;
  const note = el('textarea', {maxlength: 2000, placeholder: 'Белешка: број на потврда, со кого, што е договорено', style: 'min-height:56px', 'aria-label': `Белешка за ${i.id}`}, s.note);
  const save = el('button', {class: 'btn', type: 'button', text: 'Зачувај', onclick: async () => {
    try { await api(`workspaces/${ws}/compliance/${i.id}`, 'PUT', {state: state.value, note: note.value, valid_until: until ? until.value : ''}); toast('Зачувано'); show(); }
    catch (err) { toast(err.message); }
  }});
  const details = el('details', {}, el('summary', {text: 'Детали, ризик и извори'}),
    el('p', {style: 'white-space:pre-wrap', text: i.what}),
    el('p', {class: 'small', text: `Кога: ${i.when}`}), el('p', {class: 'small', text: `Ризик: ${i.risk}`}),
    el('ul', {class: 'small'}, ...i.sources.map(src => el('li', {}, el('a', {href: src.url, target: '_blank', rel: 'noopener', text: src.title}), ` · ${/^\d{4}-\d{2}-\d{2}$/.test(src.date) ? fmt(src.date) : src.date}`))),
    el('div', {class: 'stack', style: 'gap:6px'}, el('label', {}, 'Статус', state), until ? el('label', {}, `Важи до (потсетник ${i.lead_days} дена порано)`, until) : null, note, save));
  return el('article', {class: 'card stack', style: `gap:6px;border-left:4px solid ${certColor[i.certainty]}`},
    el('div', {class: 'row between', style: 'align-items:flex-start'}, el('b', {text: `${i.id} · ${i.title}`}), el('span', {class: 'small', style: 'white-space:nowrap', text: STATE_NAME[s.state]})),
    el('div', {class: 'small muted', text: `${i.applies.map(a => appliesName[a]).join(' · ')} · ${certName[i.certainty]} · ${i.when}${s.reminder ? ' · важи до ' + fmt(s.reminder.expires) : ''}`}),
    flag ? el('p', {class: 'small', style: 'margin:0;align-self:flex-start;background:#b3261e;color:#fff;border-radius:999px;padding:2px 10px;font-weight:600', text: '⚠ ' + flag}) : null,
    details);
}

function sites() {
  const box = el('div', {class: 'stack'}, el('p', {class: 'small muted', text: 'Правило од договорот DE–SK: градилиште или монтажа подолго од 12 месеци е германска деловна единица (Betriebsstätte). Броиме од почетокот на PV налогот до прифаќањето или до денес; паузите не го прекинуваат рокот. Проект над 6 месеци: разговарај со советник.'}));
  if (!D.sites.length) { box.append(el('p', {class: 'muted', text: 'Нема PV налози со датум на почеток.'})); return box; }
  box.append(...D.sites.map(s => el('div', {class: 'card stack', style: `gap:6px;border-left:4px solid ${s.level === 'ok' ? 'var(--line)' : s.level === 'watch' ? 'var(--amber, #ffb020)' : 'var(--red, #ff5d5d)'}`},
    el('div', {class: 'row between'}, el('b', {text: `${s.number} · ${s.title}`}), el('span', {class: 'small', text: levelName[s.level]})),
    el('div', {role: 'progressbar', 'aria-label': `${s.number}: ${s.months} од 12 месеци`, 'aria-valuemin': '0', 'aria-valuemax': '12', 'aria-valuenow': String(Math.min(12, s.months)), style: 'height:10px;border-radius:5px;background:var(--line);overflow:hidden'},
      el('span', {style: `display:block;height:100%;width:${Math.min(100, s.months / 12 * 100)}%;background:${s.level === 'ok' ? 'var(--accent, #c6ff3a)' : s.level === 'watch' ? 'var(--amber, #ffb020)' : 'var(--red, #ff5d5d)'}`})),
    el('div', {class: 'small muted', text: s.upcoming ? `Почнува на ${fmt(addDays(s.limit, -365))}` : `${s.months} месеци (${s.days} дена)${s.open ? ', уште трае' : ''} · граница ${fmt(s.limit)}`}))));
  return box;
}

function wages() {
  const rows = (t, label) => el('tr', {}, el('th', {scope: 'row', text: label}), ...['2026-01-01', '2027-01-01', '2028-01-01'].map(y => { const v = [...t].filter(r => r.from <= y).pop(); return el('td', {text: v ? eur(v.eur) : '—'}); }));
  return el('div', {class: 'stack'},
    el('div', {class: 'grid', style: 'grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px'}, tile(eur(D.wages.elektro), 'Elektrohandwerk денес, бруто/ч'), tile(eur(D.wages.statutory), 'законски минимум денес')),
    el('div', {class: 'card', style: 'overflow-x:auto'}, el('table', {style: 'width:100%;border-collapse:collapse'},
      el('caption', {class: 'small muted', style: 'text-align:left', text: 'Минимална бруто плата по час во Германија'}),
      el('thead', {}, el('tr', {}, el('th', {scope: 'col', text: ''}), ...['2026', '2027', '2028'].map(y => el('th', {scope: 'col', text: y})))),
      el('tbody', {}, rows(D.wages.table.elektro, 'Elektrohandwerk'), rows(D.wages.table.statutory, 'Законска (MiLoG)')))),
    el('p', {class: 'small muted', text: 'За упатени електро-монтери пресметувај со Elektrohandwerk. Дали чисто механичка монтажа на модули спаѓа таму: провери на zoll.de (DE-13).'}));
}

function timeline() {
  return el('ol', {class: 'stack', style: 'list-style:none;padding:0'}, ...D.timeline.map(e => el('li', {class: 'card row', style: `gap:12px;opacity:${e.date < D.today ? .6 : 1}`},
    el('b', {style: 'min-width:92px', text: fmt(e.date)}), el('span', {text: e.text + (e.date < D.today ? ' (поминато)' : '')}))));
}

ws = await workspaceOf(v => { ws = v; show(); });
show().catch(e => toast(e.message));
