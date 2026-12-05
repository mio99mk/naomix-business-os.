// NAOMIX PRO · Напредок: progress map from content/status.json (served by /api/v1/status).
import {marks, labels} from './lib/status.mjs';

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
const color = p => p >= 75 ? 'var(--lime)' : p >= 40 ? 'var(--amber)' : 'var(--red)';
const meter = p => el('div', {class: 'bar', role: 'progressbar', 'aria-valuenow': p, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-label': p + ' % готово'}, el('i', {style: `width:${p}%;background:${color(p)}`}));
let filter = 'all';

async function start() {
  const res = await fetch('/api/v1/status', {credentials: 'same-origin', cache: 'no-store'});
  if (res.status === 401) { location.href = 'workspace.html'; return; }
  const s = await res.json();
  const view = $('view');
  const total = Object.values(s.counts).reduce((a, b) => a + b, 0);
  const ring = el('div', {style: `width:120px;height:120px;border-radius:50%;background:conic-gradient(var(--lime) ${s.percent}%, var(--s2) 0);display:grid;place-items:center`}, el('div', {style: 'width:92px;height:92px;border-radius:50%;background:var(--s1);display:grid;place-items:center;font:800 1.8rem Inter', text: s.percent + '%'}));
  const draw = () => {
    const list = el('div');
    for (const g of s.groups) {
      list.append(el('h2', {style: 'margin-top:22px', text: `${g.title} · ${g.percent} %`}));
      if (g.note) list.append(el('p', {class: 'small muted', text: g.note}));
      for (const m of g.modules) {
        const items = m.items.filter(i => filter === 'all' || (filter === 'open' ? ['todo', 'partial', 'blocked'].includes(i.s) : i.s === filter));
        if (!items.length) continue;
        list.append(el('details', {class: 'card', open: filter !== 'all' ? true : null},
          el('summary', {style: 'cursor:pointer;list-style:none'}, el('div', {class: 'row between'}, el('b', {text: m.title}), el('span', {class: 'money', text: m.percent + ' %'})), meter(m.percent)),
          el('ul', {style: 'margin:12px 0 0;padding-left:0;list-style:none;display:grid;gap:6px'}, ...items.map(i => el('li', {class: 'small'}, `${marks[i.s]} ${i.t}`, i.sub ? el('ul', {style: 'margin:4px 0 0 18px;padding:0'}, ...i.sub.map(x => el('li', {class: 'muted', text: x}))) : null)))));
      }
    }
    return list;
  };
  const listBox = el('div');
  const chips = el('div', {class: 'chips'}, ...[['all', 'Сите'], ['open', 'Отворени'], ['done', marks.done + ' Готово'], ['partial', marks.partial + ' Делумно'], ['todo', marks.todo + ' Не е направено']].map(([k, t]) => el('button', {class: 'chip', type: 'button', 'aria-pressed': String(k === filter), onclick: e => { filter = k; for (const c of chips.children) c.setAttribute('aria-pressed', String(c === e.target)); listBox.replaceChildren(draw()); }, text: t})));
  view.replaceChildren(el('p', {class: 'eyebrow', text: `Ажурирано ${s.updated} · верзија ${s.version}`}), el('h1', {text: 'Напредок'}),
    el('div', {class: 'card row', style: 'gap:22px'}, ring, el('div', {class: 'stack', style: 'gap:4px'},
      ...['done', 'ok', 'partial', 'blocked', 'todo'].map(k => el('span', {class: 'small', text: `${marks[k]} ${s.counts[k] || 0} ${labels[k]}`})), el('span', {class: 'small muted', text: `${total} ставки · ✅ = 1, 🟢 = 0,8, 🟡 = 0,5`}))),
    el('div', {class: 'card'}, el('h2', {text: 'Мапа'}), el('div', {style: 'display:grid;gap:8px'}, ...s.groups.flatMap(g => g.modules).map(m => el('div', {style: 'display:grid;grid-template-columns:minmax(0,1.4fr) 2fr 3.2em;gap:10px;align-items:center'}, el('span', {class: 'small', style: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap', title: m.title, text: m.title}), meter(m.percent), el('span', {class: 'small money', style: 'text-align:right', text: m.percent + '%'}))))),
    el('div', {class: 'card'}, el('h2', {text: 'Следни чекори'}), el('ol', {style: 'margin:0;padding-left:20px;display:grid;gap:6px'}, ...s.next.map(n => el('li', {text: n})))),
    chips, listBox);
  listBox.replaceChildren(draw());
}
start().catch(e => $('view').replaceChildren(el('p', {text: e.message})));
