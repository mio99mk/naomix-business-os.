// NAOMIX PRO · Стратегија: SWOT, ризици, можности, одлуки со тежини, планови 30/60/90/365.
import {$, el, api, toast, workspaceOf} from './common.mjs';
import {HORIZONS, OPPORTUNITY_WEIGHTS, evaluate, riskScore} from './lib/strategy.mjs';
const tabs = [['risk', 'Ризици'], ['opportunity', 'Можности'], ['decision', 'Одлуки'], ['plan', 'Планови'], ['swot', 'SWOT']];
const levelName = {low: 'низок', medium: 'среден', high: 'висок', critical: 'критичен'};
const levelColor = {low: 'var(--line)', medium: '#f5b942', high: '#ff9b54', critical: 'var(--red)'};
const oppNames = {market: 'Пазар / побарувачка', margin: 'Маржа', fit: 'Се вклопува во NAOMIX', effort: 'Напор', risk: 'Ризик'};
let ws, tab = new URLSearchParams(location.search).get('tab') || 'risk', data;
const scale = (name, value) => el('select', {name, 'aria-label': name}, ...[1, 2, 3, 4, 5].map(n => el('option', {value: n, selected: Number(value) === n, text: String(n)})));
const lines = v => v.split('\n').map(s => s.trim()).filter(Boolean);

async function show() {
  data = await api(`workspaces/${ws}/strategy`);
  history.replaceState(null, '', `strategy.html?workspace=${ws}&tab=${tab}`);
  const items = data.items.filter(i => i.kind === tab);
  $('view').replaceChildren(...[
    el('p', {class: 'eyebrow', text: 'Модул 01 · одлуки со бројки'}), el('h1', {text: 'Стратегија'}),
    el('div', {class: 'segment', role: 'tablist'}, ...tabs.map(([k, t]) => el('button', {type: 'button', 'aria-pressed': String(k === tab), onclick: () => { tab = k; show(); }, text: `${t} (${data.items.filter(i => i.kind === k).length})`}))),
    tab === 'plan' ? el('div', {class: 'grid', id: 'plan-progress'}, ...data.plans.map(p => el('div', {class: 'card stat'}, el('span', {class: 'eyebrow', text: p.horizon + ' дена'}), el('b', {text: p.total ? p.percent + ' %' : '—'}), el('span', {class: 'small muted', text: `${p.done}/${p.total} цели`})))) : null,
    el('div', {class: 'row'}, el('button', {class: 'btn', onclick: () => form(), text: '+ Додај'})),
    ...(items.length ? items.map(card) : [el('p', {class: 'empty', text: empty[tab]})])].filter(Boolean));
}
const empty = {risk: 'Нема ризици. Пример: „Паѓање од скеле“, веројатност 2, влијание 5, мерка: обука и опрема.', opportunity: 'Нема можности. Додај нова работа или клиент и оцени ја.', decision: 'Нема одлуки. Спореди опции според критериуми со тежина.', plan: 'Нема цели. Подели ја годишната цел на 30, 60, 90 и 365 дена.', swot: 'Нема SWOT. Запиши ги силите, слабостите, можностите и заканите.'};

function card(i) {
  const edit = el('button', {class: 'btn ghost', style: 'min-height:34px;padding:4px 10px', onclick: () => form(i), text: 'Уреди'});
  const head = (right) => el('div', {class: 'row between'}, el('h3', {style: 'margin:0', text: i.title}), right);
  if (i.kind === 'risk') return el('div', {class: 'card stack', style: `border-left:5px solid ${levelColor[i.level]}`},
    head(el('b', {text: `${i.score} · ${levelName[i.level]}`})),
    el('span', {class: 'small muted', text: `Веројатност ${i.data.probability} × влијание ${i.data.impact}${i.data.owner ? ' · одговорен: ' + i.data.owner : ''}${i.data.review ? ' · преглед: ' + i.data.review : ''}${i.data.status === 'closed' ? ' · затворен' : ''}`}),
    i.data.mitigation ? el('p', {class: 'small', text: 'Мерка: ' + i.data.mitigation}) : null, edit);
  if (i.kind === 'opportunity') return el('div', {class: 'card stack'}, head(el('b', {text: `${i.score} / 100 · ${i.priority}`})),
    el('div', {class: 'bar'}, el('i', {style: `width:${i.score}%`})),
    el('span', {class: 'small muted', text: Object.keys(OPPORTUNITY_WEIGHTS).map(k => `${oppNames[k]} ${i.data[k]}`).join(' · ')}), i.data.note ? el('p', {class: 'small', text: i.data.note}) : null, edit);
  if (i.kind === 'decision') return el('div', {class: 'card stack'}, head(el('b', {text: '→ ' + i.best})),
    el('span', {class: 'small muted', text: 'Критериуми: ' + i.data.criteria.map(c => `${c.name} (×${c.weight})`).join(', ')}),
    ...i.ranking.map((r, k) => el('div', {class: 'stack', style: 'gap:2px'}, el('div', {class: 'row between small'}, el('span', {text: `${k + 1}. ${r.name}`}), el('b', {text: r.total + ' / 100'})), el('div', {class: 'bar'}, el('i', {style: `width:${r.total}%`})))), edit);
  if (i.kind === 'plan') return el('div', {class: 'card row between'}, el('label', {class: 'row', style: 'gap:10px;color:inherit;font-size:1rem'},
    el('input', {type: 'checkbox', checked: i.data.done, style: 'width:22px;height:22px', onchange: async e => { try { await api(`workspaces/${ws}/strategy/${i.id}`, 'PUT', {kind: 'plan', title: i.title, data: {...i.data, done: e.target.checked}, version: i.version}); show(); } catch (err) { toast(err.message); } }}),
    el('span', {}, el('b', {text: i.title}), el('br'), el('span', {class: 'small muted', text: `${i.data.horizon} дена${i.data.due ? ' · до ' + i.data.due : ''}${i.data.note ? ' · ' + i.data.note : ''}`}))), edit);
  const quad = (k, t, c) => el('div', {class: 'card', style: `margin:0;border-top:4px solid ${c}`}, el('b', {text: t}), el('ul', {style: 'margin:6px 0 0;padding-left:18px'}, ...(i.data[k] || []).map(x => el('li', {text: x}))));
  return el('div', {class: 'card stack'}, head(edit), el('div', {class: 'grid', style: 'grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr))'},
    quad('s', 'Силни страни', 'var(--lime)'), quad('w', 'Слаби страни', '#f5b942'), quad('o', 'Можности', '#7cc4ff'), quad('t', 'Закани', 'var(--red)')));
}

function form(i) {
  const d = i?.data || {}, title = el('input', {name: 'title', value: i?.title || '', required: true, maxlength: 200, placeholder: 'Наслов'});
  const fields = el('div', {class: 'stack'});
  let collect;
  if (tab === 'risk') {
    const p = scale('Веројатност', d.probability || 3), im = scale('Влијание', d.impact || 3);
    const preview = el('b'); const upd = () => { const r = riskScore(Number(p.value), Number(im.value)); preview.textContent = `${r.score} · ${levelName[r.level]}`; }; p.onchange = im.onchange = upd; upd();
    const owner = el('input', {value: d.owner || '', placeholder: 'Одговорен', maxlength: 120}), mit = el('textarea', {placeholder: 'Мерка за намалување', maxlength: 2000, style: 'min-height:70px'}, d.mitigation || '');
    const review = el('input', {type: 'date', value: d.review || ''}), status = el('select', {}, ...[['open', 'отворен'], ['watch', 'следење'], ['closed', 'затворен']].map(([v, t]) => el('option', {value: v, selected: (d.status || 'open') === v, text: t})));
    fields.append(el('div', {class: 'row'}, el('label', {}, 'Веројатност 1–5', p), el('label', {}, 'Влијание 1–5', im), preview), owner, mit, el('label', {}, 'Преглед до', review), el('label', {}, 'Статус', status));
    collect = () => ({probability: Number(p.value), impact: Number(im.value), owner: owner.value.trim(), mitigation: mit.value.trim(), review: review.value, status: status.value});
  } else if (tab === 'opportunity') {
    const s = Object.fromEntries(Object.keys(OPPORTUNITY_WEIGHTS).map(k => [k, scale(oppNames[k], d[k] || 3)]));
    const note = el('textarea', {placeholder: 'Белешка', maxlength: 2000, style: 'min-height:60px'}, d.note || '');
    const preview = el('b'); const upd = () => { const r = evaluate('opportunity', Object.fromEntries(Object.entries(s).map(([k, v]) => [k, Number(v.value)]))); preview.textContent = `${r.score} / 100 · ${r.priority}`; };
    Object.values(s).forEach(x => (x.onchange = upd)); upd();
    fields.append(el('div', {class: 'grid', style: 'grid-template-columns:repeat(auto-fit,minmax(140px,1fr))'}, ...Object.entries(s).map(([k, v]) => el('label', {}, oppNames[k] + ' 1–5', v))), preview, note);
    collect = () => ({...Object.fromEntries(Object.entries(s).map(([k, v]) => [k, Number(v.value)])), note: note.value.trim()});
  } else if (tab === 'decision') {
    const crit = el('textarea', {placeholder: 'Критериум; тежина 1–5 (по еден во ред)\nЦена; 5\nРизик; 3', style: 'min-height:90px'}, (d.criteria || []).map(c => `${c.name}; ${c.weight}`).join('\n'));
    const opts = el('textarea', {placeholder: 'Опција; оценка по критериум 1–5\nПодизведувач А; 4; 2\nСвој тим; 3; 4', style: 'min-height:90px'}, (d.options || []).map(o => [o.name, ...o.scores].join('; ')).join('\n'));
    fields.append(el('label', {}, 'Критериуми', crit), el('label', {}, 'Опции', opts));
    collect = () => ({criteria: lines(crit.value).map(l => { const [n, w] = l.split(';').map(x => x.trim()); return {name: n, weight: Number(w) || 1}; }),
      options: lines(opts.value).map(l => { const [n, ...sc] = l.split(';').map(x => x.trim()); return {name: n, scores: sc.map(Number)}; })});
  } else if (tab === 'plan') {
    const h = el('select', {}, ...HORIZONS.map(n => el('option', {value: n, selected: (d.horizon || 30) === n, text: n + ' дена'})));
    const due = el('input', {type: 'date', value: d.due || ''}), note = el('input', {value: d.note || '', placeholder: 'Мерило (како знам дека е готово)', maxlength: 1000});
    fields.append(el('label', {}, 'Хоризонт', h), el('label', {}, 'Рок', due), note);
    collect = () => ({horizon: Number(h.value), due: due.value, note: note.value.trim(), done: !!d.done});
  } else {
    const q = Object.fromEntries(['s', 'w', 'o', 't'].map(k => [k, el('textarea', {style: 'min-height:80px', placeholder: 'по една ставка во ред'}, (d[k] || []).join('\n'))]));
    fields.append(el('label', {}, 'Силни страни', q.s), el('label', {}, 'Слаби страни', q.w), el('label', {}, 'Можности', q.o), el('label', {}, 'Закани', q.t));
    collect = () => Object.fromEntries(Object.entries(q).map(([k, v]) => [k, lines(v.value).slice(0, 30)]));
  }
  const f = el('form', {class: 'card stack', id: 'strategy-form'}, el('h2', {text: (i ? 'Уреди: ' : 'Ново: ') + tabs.find(t => t[0] === tab)[1]}), title, fields,
    el('div', {class: 'row'}, el('button', {class: 'btn', text: 'Зачувај'}), el('button', {type: 'button', class: 'btn ghost', onclick: show, text: 'Откажи'}),
      i ? el('button', {type: 'button', class: 'btn ghost', style: 'color:var(--red)', onclick: async () => { if (!confirm('Да се избрише?')) return; await api(`workspaces/${ws}/strategy/${i.id}`, 'DELETE'); show(); }, text: 'Избриши'}) : null));
  f.onsubmit = async e => {
    e.preventDefault();
    const body = {kind: tab, title: title.value.trim(), data: collect()};
    try { if (i) await api(`workspaces/${ws}/strategy/${i.id}`, 'PUT', {...body, version: i.version}); else await api(`workspaces/${ws}/strategy`, 'POST', body); toast('Зачувано'); show(); }
    catch (err) { toast(err.message === 'Invalid item' ? 'Провери ги полињата (оценки 1–5, барем 2 опции).' : err.message); }
  };
  $('view').replaceChildren(f); title.focus();
}
ws = await workspaceOf(v => { ws = v; show(); });
show().catch(e => toast(e.message));
