// NAOMIX PRO · Plantafel: екипи × денови (тапни налог, па тапни ден; на десктоп и влечење) и Gantt на PV налозите.
import {$, el, api, toast, workspaceOf} from './common.mjs';
const dayNames = ['Пон', 'Вто', 'Сре', 'Чет', 'Пет', 'Саб', 'Нед'];
const statusName = {planned: 'Планирано', montage: 'Монтажа', dc_done: 'DC готово', ac_done: 'AC готово', accepted: 'Примопредадено'};
let ws, week = new URLSearchParams(location.search).get('week') || '', P, picked = null;
const short = d => d.slice(8, 10) + '.' + d.slice(5, 7);
const shift = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

async function show() {
  P = await api(`workspaces/${ws}/plan${week ? '?week=' + week : ''}`);
  week = P.monday;
  history.replaceState(null, '', `plantafel.html?workspace=${ws}&week=${week}`);
  const orderOf = id => P.orders.find(o => o.id === id);
  const colorOf = id => { const i = P.orders.findIndex(o => o.id === id); return P.colors[(i < 0 ? 0 : i) % P.colors.length]; };
  const active = P.crew.filter(c => c.active);
  const set = async (crew, date, order_id, note) => { try { await api(`workspaces/${ws}/plan/cell`, 'PUT', {crew_id: crew, date, order_id, note}); show(); } catch (e) { toast(e.message); } };
  const cell = (c, d) => {
    const x = P.cells.find(y => y.crew_id === c.id && y.date === d), o = x?.order_id && orderOf(x.order_id), weekend = P.days.indexOf(d) >= 5;
    const td = el('td', {class: 'pt-cell' + (weekend ? ' we' : '') + (d === P.today ? ' today' : ''), 'data-crew': c.id, 'data-date': d, tabindex: 0, role: 'button',
      'aria-label': `${c.name}, ${dayNames[P.days.indexOf(d)]} ${short(d)}: ${o ? o.number + ' ' + o.title : x?.note || 'слободно'}`,
      onclick: () => {
        if (picked === 'clear') return x && set(c.id, d, null, null);
        if (picked) return set(c.id, d, picked, x?.note || null);
        if (x) { const n = prompt(`Белешка за ${c.name}, ${short(d)} (празно = нема)`, x.note || ''); if (n !== null) set(c.id, d, x.order_id || null, n); }
        else toast('Прво избери налог горе, па тапни на денот');
      },
      ondragover: e => e.preventDefault(), ondrop: e => { e.preventDefault(); const id = e.dataTransfer.getData('text/order'); if (id) set(c.id, d, id === 'clear' ? null : id, x?.note || null); }},
      o ? el('span', {class: 'pt-chip', style: `background:${colorOf(o.id)}`, text: o.number.replace(/^PV-\d{4}-/, '#')}) : null,
      o ? el('span', {class: 'pt-sub', text: o.title}) : null,
      x?.note ? el('span', {class: 'pt-note', text: x.note}) : null);
    return td;
  };
  const util = id => P.utilisation.find(u => u.crew === id);
  const palette = el('div', {class: 'chips', id: 'palette', style: 'flex-wrap:wrap'},
    ...P.orders.map(o => el('button', {type: 'button', class: 'chip', draggable: 'true', 'aria-pressed': String(picked === o.id), style: `border-left:8px solid ${colorOf(o.id)}`,
      ondragstart: e => e.dataTransfer.setData('text/order', o.id), onclick: () => { picked = picked === o.id ? null : o.id; show(); }, text: `${o.number.replace(/^PV-\d{4}-/, '#')} ${o.title}`})),
    el('button', {type: 'button', class: 'chip', 'aria-pressed': String(picked === 'clear'), draggable: 'true', ondragstart: e => e.dataTransfer.setData('text/order', 'clear'), onclick: () => { picked = picked === 'clear' ? null : 'clear'; show(); }, text: '✕ Испразни'}));
  const board = active.length ? el('div', {class: 'pt-wrap'}, el('table', {class: 'pt', id: 'board'},
    el('thead', {}, el('tr', {}, el('th', {text: 'Екипа'}), ...P.days.map((d, i) => el('th', {class: (i >= 5 ? 'we' : '') + (d === P.today ? ' today' : ''), text: `${dayNames[i]} ${short(d)}`})))),
    el('tbody', {}, ...active.map(c => el('tr', {}, el('th', {scope: 'row'}, el('span', {class: 'pt-dot', style: `background:${c.color}`}), c.name, el('br'), el('small', {class: 'muted', text: `${util(c.id)?.booked || 0}/${util(c.id)?.workdays || 5} дена`})), ...P.days.map(d => cell(c, d)))))))
    : el('p', {class: 'empty', text: 'Нема екипи. Додај ја првата екипа (на пр. „Тим Мио“ или име на подизведувач) подолу.'});
  const name = el('input', {placeholder: 'Нова екипа (име)', maxlength: 120});
  const addCrew = el('form', {class: 'row', id: 'crew-form'}, name, el('button', {class: 'btn ghost', text: '+ Екипа'}));
  addCrew.onsubmit = async e => { e.preventDefault(); if (!name.value.trim()) return; try { await api(`workspaces/${ws}/plan/crew`, 'POST', {name: name.value}); show(); } catch (err) { toast(err.message); } };
  const inactive = P.crew.filter(c => !c.active);
  $('view').replaceChildren(...[
    el('p', {class: 'eyebrow', text: 'Модул 05 · распоред'}), el('h1', {text: `Plantafel · KW ${P.week}`}),
    el('div', {class: 'row'}, el('button', {class: 'btn ghost', onclick: () => { week = shift(week, -7); show(); }, text: '←'}), el('b', {text: `${short(P.days[0])} – ${short(P.days[6])}`}),
      el('button', {class: 'btn ghost', onclick: () => { week = shift(week, 7); show(); }, text: '→'}), el('button', {class: 'btn ghost', onclick: () => { week = ''; show(); }, text: 'Оваа недела'}),
      el('button', {class: 'btn ghost', onclick: async () => { const r = await api(`workspaces/${ws}/plan/copy-week`, 'POST', {from: week}); toast(`Копирано во следната недела: ${r.copied}`); }, text: 'Копирај во следната'})),
    P.orders.length ? el('div', {class: 'card stack'}, el('span', {class: 'small muted', text: picked ? (picked === 'clear' ? 'Тапни на ден за да го испразниш.' : 'Тапни на ден за да го доделиш налогот. Тапни го налогот повторно за крај.') : 'Избери налог, па тапни на ден (или влечи го на десктоп). Без избран налог: тапни зафатен ден за белешка.'}), palette)
      : el('p', {class: 'small muted', text: 'Нема отворени PV налози за распоредување.'}),
    board, addCrew,
    inactive.length ? el('p', {class: 'small muted'}, 'Неактивни: ', ...inactive.map(c => el('button', {type: 'button', class: 'chip', onclick: async () => { await api(`workspaces/${ws}/plan/crew/${c.id}`, 'PATCH', {active: true}); show(); }, text: c.name + ' ↺'}))) : null,
    active.length ? el('details', {class: 'small'}, el('summary', {text: 'Уреди екипи'}), ...active.map(c => el('div', {class: 'row', style: 'margin-top:6px'}, el('span', {class: 'pt-dot', style: `background:${c.color}`}), el('span', {text: c.name}),
      el('button', {type: 'button', class: 'btn ghost', style: 'min-height:32px;padding:2px 10px', onclick: async () => { await api(`workspaces/${ws}/plan/crew/${c.id}`, 'PATCH', {active: false}); show(); }, text: 'Неактивна'})))) : null,
    ganttView(colorOf)].filter(Boolean));
}
function ganttView(colorOf) {
  const G = P.gantt, weeks = Array.from({length: G.weeks}, (_, i) => shift(G.from, i * 7));
  const todayLeft = (Date.parse(P.today) - Date.parse(G.from)) / 864e5 / (G.weeks * 7) * 100;
  return el('div', {class: 'card stack', id: 'gantt'}, el('h2', {text: 'Gantt · 8 недели'}),
    G.bars.length ? el('div', {class: 'gantt', tabindex: 0, 'aria-label': 'Gantt на PV налозите'},
      el('div', {class: 'g-head'}, ...weeks.map(w => el('span', {text: short(w)}))),
      ...G.bars.map(b => el('div', {class: 'g-row'}, el('div', {class: 'g-label', title: b.title}, el('b', {text: b.number.replace(/^PV-\d{4}-/, '#')}), ' ', b.title),
        el('div', {class: 'g-track'}, todayLeft >= 0 && todayLeft <= 100 ? el('i', {class: 'g-today', style: `left:${todayLeft}%`}) : null,
          el('span', {class: 'g-bar', role: 'img', style: `left:${b.left}%;width:${Math.max(b.width, 1.5)}%;background:${colorOf(b.id)}`, title: `${b.start} – ${b.end || b.start} · ${statusName[b.status] || b.status}`,
            'aria-label': `${b.number} ${b.title}: ${b.start} до ${b.end || b.start}, ${statusName[b.status] || b.status}${P.planned[b.id] ? ', распоредени ' + P.planned[b.id].length + ' дена' : ''}`}, P.planned[b.id] ? String(P.planned[b.id].length) + ' д' : '')))))
      : el('p', {class: 'small muted', text: 'Налозите со датум на почеток (и крај) се појавуваат тука.'}),
    el('p', {class: 'small muted', text: 'Лентата е од почеток до крај на налогот; бројот е колку дена се распоредени во Plantafel.'}));
}
ws = await workspaceOf(v => { ws = v; show(); });
show().catch(e => toast(e.message));
