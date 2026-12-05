// NAOMIX PRO · Тренинг: Today, German 10× drill, grammar auf Deutsch, memorised texts, habits and books.
import {maskText} from './lib/training.mjs';

const $ = id => document.getElementById(id);
const el = (tag, attrs = {}, ...kids) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'text') node.textContent = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) node.append(kid);
  return node;
};
const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const icons = {
  today: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  german: '<path d="M4 5h9M8.5 3v2M6 5c0 4 3 7 6 8M11 5c-1 4-4 7-7 8M13 21l4-9 4 9M14.5 18h5"/>',
  grammar: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3Z"/><path d="M5 17a3 3 0 0 1 3-3h11"/>',
  memory: '<path d="M12 3a7 7 0 0 0-4 12.7V19h8v-3.3A7 7 0 0 0 12 3Z"/><path d="M9 22h6"/>',
  habits: '<circle cx="12" cy="12" r="8"/><path d="m8.5 12.5 2.3 2.3 4.7-5.3"/>',
  books: '<path d="M4 19V5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2Z"/><path d="M8 7h6"/>',
  courses: '<path d="M3 7l9-4 9 4-9 4Z"/><path d="M7 9v5c0 1.5 2.2 3 5 3s5-1.5 5-3V9"/>'
};
const tabs = [['today', 'Денес'], ['courses', 'Курсеви'], ['german', 'Зборови'], ['grammar', 'Граматика'], ['memory', 'Меморија'], ['habits', 'Навики'], ['books', 'Книги']];
let tab = new URLSearchParams(location.search).get('tab') || sessionStorage.getItem('train.tab') || 'today';

function toast(message) {
  const t = $('toast'); t.textContent = message; t.classList.add('on');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.remove('on'), 2600);
}
async function api(path, method = 'GET', data, raw) {
  const sep = path.includes('?') ? '&' : '?';
  const res = await fetch('/api/v1/train/' + path + sep + 'date=' + today(), {
    method, credentials: 'same-origin', cache: 'no-store',
    headers: raw ? raw.headers : data ? {'Content-Type': 'application/json'} : {},
    body: raw ? raw.body : data ? JSON.stringify(data) : undefined
  });
  if (res.status === 401) { location.href = 'workspace.html'; throw Error('Најави се'); }
  const json = (res.headers.get('content-type') || '').includes('json') ? await res.json() : null;
  if (!res.ok) throw Error(json?.error || 'Грешка ' + res.status);
  return json;
}
function sheet(title, ...content) {
  $('sheetTitle').textContent = title;
  $('sheetBody').replaceChildren(...content);
  if (!$('sheet').open) $('sheet').showModal();
  return $('sheetBody');
}
const closeSheet = () => $('sheet').close();
const bar = (value, max) => el('div', {class: 'bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': max, 'aria-valuenow': value, 'aria-label': `${value} од ${max}`}, el('i', {style: `width:${max ? Math.min(100, value / max * 100) : 0}%`}));
const field = (label, input) => el('label', {}, label, input);
const haptic = () => navigator.vibrate?.(12);

function renderTabs() {
  $('tabs').replaceChildren(...tabs.map(([id, name]) => {
    const b = el('button', {type: 'button', 'aria-current': id === tab ? 'page' : null, onclick: () => go(id)});
    b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[id]}</svg>`;
    b.append(name); return b;
  }));
}
async function go(id) {
  tab = id; sessionStorage.setItem('train.tab', id); renderTabs();
  const view = $('view'); view.replaceChildren(el('p', {class: 'muted', text: 'Се вчитува…'}));
  try { await views[id](view); } catch (e) { view.replaceChildren(el('div', {class: 'card'}, el('p', {text: e.message}), el('button', {class: 'btn ghost', onclick: () => go(id), text: 'Обиди се повторно'}))); }
  view.focus({preventScroll: true});
}

// ---------------------------------------------------------------- Денес
async function viewToday(view) {
  const [t, habits] = await Promise.all([api('today'), api('habits')]);
  const hour = new Date().getHours();
  const greet = hour < 11 ? 'Добро утро.' : hour < 18 ? 'Добар ден.' : 'Добра вечер.';
  const cards = el('div', {class: 'grid'},
    statCard('Германски', `${t.drill.due + t.drill.learning}`, `${t.drill.due} за повторување · ${t.drill.learning} во учење · ${t.drill.mastered}/${t.drill.total} научени`, 'Вежбај 10×', () => go('german')),
    statCard('Меморија', `${t.memory.perfectToday}/${t.memory.total}`, 'мисли напишани точно денес, по ред', 'Пиши од меморија', () => go('memory')),
    statCard('Навики', `${t.habits.doneToday}/${t.habits.total}`, 'завршени денес', 'Отвори навики', () => go('habits')));
  view.replaceChildren(el('p', {class: 'eyebrow', text: new Date().toLocaleDateString('mk', {weekday: 'long', day: 'numeric', month: 'long'})}), el('h1', {text: greet}), cards);
  if (t.books.length) {
    const box = el('div', {class: 'card'}, el('h2', {text: 'Читање денес'}));
    for (const b of t.books) {
      const q = b.quota;
      box.append(el('div', {class: 'row between'}, el('div', {}, el('b', {text: b.title}), el('p', {class: 'small muted', text: q.perDay ? `Цел: стр. ${q.from}–${q.to} · прочитано ${b.readToday}/${q.perDay}${b.readToday >= q.perDay ? ' ✓' : ''}` : `Стр. ${b.current_page}/${b.pages} · прочитано денес ${b.readToday}`})), el('button', {class: 'btn ghost', onclick: () => go('books'), text: 'Читај'})));
    }
    view.append(box);
  }
  if (habits.length) view.append(el('div', {class: 'card'}, el('h2', {text: 'Навики'}), habitGrid(habits, () => go('today'))));
  else view.append(el('div', {class: 'card'}, el('p', {text: 'Додај ја првата навика, на пример „10 германски глаголи“ наутро.'}), el('button', {class: 'btn', onclick: () => habitForm(null, () => go('today')), text: 'Нова навика'})));
}
function statCard(title, big, sub, cta, action) {
  return el('div', {class: 'card stat'}, el('span', {class: 'eyebrow', text: title}), el('b', {text: big}), el('span', {class: 'small muted', text: sub}), el('button', {class: 'btn', style: 'margin-top:10px', onclick: action, text: cta}));
}

// ---------------------------------------------------------------- Германски 10×
const filters = {level: '', type: '', status: 'learning', q: '', ids: '', idsLabel: ''};
const typeNames = {noun: 'Именки', verb: 'Глаголи', adj: 'Придавки', phrase: 'Изрази'};
const statusNames = {learning: 'Во учење', new: 'Нови', due: 'Повторување', mastered: 'Научени'};
async function viewGerman(view) {
  const settings = await api('settings');
  const head = el('div', {}, el('p', {class: 'eyebrow', text: 'Германски · ' + settings.drill_target + '× правило'}), el('h1', {text: 'Зборови и глаголи'}),
    el('p', {class: 'muted', text: `Секој збор го пишуваш на германски и со превод ${settings.drill_target} пати. Германскиот мора да биде точен до буква, вклучувајќи ги големите букви и умлаутите. Првата половина од повторувањата зборот е видлив, а потоа го пишуваш од меморија.`}));
  const chipRow = (key, options) => el('div', {class: 'chips'}, ...options.map(([value, label]) => el('button', {class: 'chip', type: 'button', 'aria-pressed': String(filters[key] === value), onclick: () => { filters[key] = filters[key] === value && key !== 'status' ? '' : value; go('german'); }, text: label})));
  const search = el('input', {type: 'search', placeholder: 'Барај германски или македонски…', value: filters.q, autocapitalize: 'off'});
  search.addEventListener('change', () => { filters.q = search.value; go('german'); });
  const tools = el('div', {class: 'row'}, el('button', {class: 'btn ghost', onclick: () => customWordForm(), text: '+ Мој збор'}),
    el('label', {class: 'row', style: 'display:flex'}, 'Повторувања', (() => { const s = el('select', {style: 'width:auto', onchange: async e => { await api('settings', 'PUT', {drill_target: Number(e.target.value)}); go('german'); }}); for (const n of [3, 5, 10, 15, 20]) s.append(el('option', {value: n, selected: n === settings.drill_target, text: n + '×'})); return s; })()));
  const params = new URLSearchParams({limit: 60, status: filters.status, ...(filters.level && {level: filters.level}), ...(filters.type && {type: filters.type}), ...(filters.q && {q: filters.q}), ...(filters.ids && {ids: filters.ids})});
  let list = await api('vocab?' + params);
  if (filters.status === 'learning' && !list.total) { params.set('status', 'new'); list = await api('vocab?' + params); }
  const area = el('div');
  const lessonChip = filters.ids ? el('div', {class: 'row'}, el('span', {class: 'pill', text: 'Лекција: ' + filters.idsLabel}), el('button', {class: 'btn ghost', onclick: () => { filters.ids = ''; filters.idsLabel = ''; go('german'); }, text: 'Сите зборови'})) : null;
  view.replaceChildren(head, lessonChip, chipRow('status', Object.entries(statusNames)), chipRow('level', [['A1', 'A1'], ['A2', 'A2'], ['B1', 'B1'], ['B2', 'B2'], ['Мои', 'Мои зборови']]), chipRow('type', Object.entries(typeNames)), search, tools, area);
  if (!list.items.length) { area.append(el('p', {class: 'empty', text: 'Нема зборови за овој филтер.'})); return; }
  drill(area, list.items, settings.drill_target);
}
function verbTable(v) {
  return el('dl', {class: 'verbtable'}, el('dt', {text: 'ich'}), el('dd', {text: v.ich}), el('dt', {text: 'er/sie/es'}), el('dd', {text: v.er}), el('dt', {text: 'Präteritum'}), el('dd', {text: v.praet}), el('dt', {text: 'Perfekt'}), el('dd', {text: v.perfekt}), el('dt', {text: 'Hilfsverb'}), el('dd', {text: v.aux + (v.irregular ? ' · неправилен' : '') + (v.sep ? ' · разделен (' + v.sep + ')' : '')}));
}
function drill(area, items, target) {
  let index = 0;
  const show = () => {
    const item = items[index];
    if (!item) { area.replaceChildren(el('div', {class: 'card celebrate'}, el('h2', {text: 'Готово за оваа листа 🎉'}), el('button', {class: 'btn', onclick: () => go('german'), text: 'Следна листа'}))); return; }
    const p = item.progress, review = p.status === 'due' || p.status === 'mastered';
    const reps = review ? 0 : p.reps;
    const visible = !review && reps < Math.ceil(target / 2);
    const article = item.article ? 'art-' + item.article : '';
    const deInput = el('input', {name: 'de', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', placeholder: 'Германски' + (item.type === 'noun' ? ' (со член)' : ''), required: true, lang: 'de'});
    const mkInput = el('input', {name: 'mk', autocomplete: 'off', placeholder: 'Превод на македонски', required: true, lang: 'mk'});
    const out = el('div', {'aria-live': 'polite'});
    const pips = el('div', {class: 'pips', 'aria-label': `${reps} од ${target}`}, ...Array.from({length: target}, (_, i) => el('i', {class: i < reps ? 'on' : ''})));
    const form = el('form', {class: 'stack'}, field('Германски', deInput), field('Превод', mkInput), el('button', {class: 'btn', text: review ? 'Провери (повторување)' : `Запиши (${reps + 1}/${target})`}), out);
    const card = el('div', {class: 'card stack'},
      el('div', {class: 'row between'}, el('span', {class: 'eyebrow', text: `${item.level} · ${typeNames[item.type] || item.type} · ${index + 1}/${items.length}`}), el('button', {class: 'ghost btn', style: 'min-height:34px;padding:4px 10px', onclick: () => { index++; show(); }, text: 'Прескокни'})),
      visible ? el('div', {}, el('div', {class: 'row', style: 'gap:8px'}, el('div', {class: 'word ' + article, lang: 'de', text: item.de}), sayBtn(item.de)), el('p', {class: 'muted', text: item.mk})) : el('div', {}, el('div', {class: 'word', text: item.mk}), el('p', {class: 'muted', text: review ? 'Повторување: напиши го германскиот збор од меморија.' : 'Од меморија: напиши го германскиот збор.'})),
      item.verb && visible ? verbTable(item.verb) : null,
      item.explanation_de ? el('p', {class: 'small', lang: 'de', text: '🇩🇪 ' + item.explanation_de}) : null,
      review ? null : pips, form,
      el('p', {class: 'small muted', text: (item.sources || []).join(' · ')}));
    form.onsubmit = async e => {
      e.preventDefault();
      const button = form.querySelector('button'); button.disabled = true;
      try {
        const r = await api(`vocab/${item.id}/rep`, 'POST', {de: deInput.value, mk: mkInput.value});
        if (r.ok) {
          haptic();
          item.progress = {...item.progress, reps: r.progress.reps, stage: r.progress.stage, status: r.progress.mastered_at ? 'mastered' : 'learning'};
          if (review || r.progress.mastered_at) {
            toast(review ? 'Точно. Следното повторување е подоцна.' : `Научено ${target}×. Прво повторување утре.`);
            index++; show(); return;
          }
          show(); toast(`${r.progress.reps}/${target}`);
        } else {
          const reason = r.hint === 'case' ? 'Внимавај на големите и малите букви.' : !r.deOk ? 'Германскиот не е точен.' : 'Преводот не е точен.';
          out.replaceChildren(el('div', {class: 'feedback bad'}, reason + ' Точно: ', el('span', {lang: 'de', text: r.expected.de}), ' ', sayBtn(r.expected.de), ' — ' + r.expected.mk));
          button.disabled = false; deInput.select();
        }
      } catch (err) { out.replaceChildren(el('div', {class: 'feedback bad', text: err.message})); button.disabled = false; }
    };
    area.replaceChildren(card);
    deInput.focus({preventScroll: true});
  };
  show();
}
function customWordForm() {
  const form = el('form', {class: 'stack'},
    field('Германски (именка со член)', el('input', {name: 'de', required: true, autocapitalize: 'off', lang: 'de'})),
    field('Превод', el('input', {name: 'mk', required: true})),
    field('Вид', (() => { const s = el('select', {name: 'type'}); for (const [k, v] of Object.entries(typeNames)) s.append(el('option', {value: k, text: v})); return s; })()),
    field('Објаснување на германски (по желба)', el('textarea', {name: 'explanation_de', lang: 'de', style: 'min-height:80px'})),
    el('button', {class: 'btn', text: 'Зачувај'}));
  form.onsubmit = async e => { e.preventDefault(); try { await api('vocab/custom', 'POST', Object.fromEntries(new FormData(form))); closeSheet(); filters.level = 'Мои'; filters.status = 'new'; go('german'); } catch (err) { toast(err.message); } };
  sheet('Мој збор', form);
}

// ---------------------------------------------------------------- Граматика auf Deutsch
async function viewGrammar(view) {
  const topics = await api('grammar');
  view.replaceChildren(el('p', {class: 'eyebrow', text: 'Grammatik auf Deutsch'}), el('h1', {text: 'Граматика'}), el('p', {class: 'muted', text: 'Објаснувањата се на германски (ниво B1). Допри „Превод“ ако ти треба македонски.'}));
  for (const level of ['A1', 'A2', 'B1']) {
    view.append(el('h2', {style: 'margin-top:18px', text: level}));
    for (const t of topics.filter(x => x.level === level)) {
      const mk = el('p', {class: 'mk', hidden: true, text: t.mk});
      view.append(el('details', {class: 'card grammar'}, el('summary', {}, el('span', {lang: 'de', text: t.title})),
        el('p', {class: 'de', lang: 'de', text: t.de}),
        el('button', {class: 'btn ghost', type: 'button', onclick: e => { mk.hidden = !mk.hidden; e.target.textContent = mk.hidden ? 'Превод' : 'Скриј превод'; }, text: 'Превод'}), mk,
        ...t.examples.map(([de, m]) => el('div', {class: 'ex'}, el('b', {lang: 'de', text: de}), el('small', {text: m})))));
    }
  }
}

// ---------------------------------------------------------------- Меморија (case-sensitive)
const hintNames = ['Цел текст', 'Секој трет збор скриен', 'Само први букви', 'Без помош'];
async function viewMemory(view) {
  const data = await api('memory');
  const active = data.texts.filter(t => t.active);
  const done = active.filter(t => t.today?.perfect).length;
  const next = active.find(t => !t.today?.perfect);
  view.replaceChildren(el('p', {class: 'eyebrow', text: 'Напамет · секој ден по ред'}), el('h1', {text: 'Мисли'}),
    el('div', {class: 'card'}, el('div', {class: 'row between'}, el('b', {text: `${done}/${active.length} точно денес`}), next ? el('button', {class: 'btn', onclick: () => recall(view, active, active.indexOf(next)), text: done ? 'Продолжи' : 'Почни'}) : el('span', {class: 'streak', text: 'Сите се точни денес ✓'})),
      bar(done, active.length), heat(data.days, active.length)),
    el('div', {class: 'row'}, el('button', {class: 'btn ghost', onclick: () => textForm(null, active.length), text: '+ Нова мисла'})));
  const list = el('div');
  data.texts.forEach((t, i) => list.append(el('div', {class: 'card'},
    el('div', {class: 'row between'}, el('b', {text: `${i + 1}. ${t.title}`}), el('span', {class: 'small ' + (t.today?.perfect ? 'streak' : 'muted'), text: t.today?.perfect ? '✓ денес' : t.today ? `${t.today.best}%` : (t.active ? '' : 'исклучена')})),
    el('p', {class: 'small muted', text: `${t.perfect_days} совршени дена · помош: ${hintNames[t.stage]}`}),
    el('div', {class: 'row'}, el('button', {class: 'btn ghost', onclick: () => recall(view, [t], 0), text: 'Пиши'}), el('button', {class: 'btn ghost', onclick: () => textForm(t), text: 'Уреди'}),
      i > 0 ? el('button', {class: 'btn ghost', 'aria-label': 'Нагоре', onclick: () => move(data.texts, i, -1), text: '↑'}) : null,
      i < data.texts.length - 1 ? el('button', {class: 'btn ghost', 'aria-label': 'Надолу', onclick: () => move(data.texts, i, 1), text: '↓'}) : null))));
  view.append(list);
}
function heat(days, total) {
  const map = new Map(days.map(d => [d.date, d.perfect]));
  const grid = el('div', {class: 'heat', 'aria-label': 'Совршени денови во последните 16 недели'});
  const start = new Date(); start.setDate(start.getDate() - 111 - ((start.getDay() + 6) % 7));
  for (let i = 0; i < 112 + ((new Date().getDay() + 6) % 7) + 1; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i);
    const key = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const n = map.get(key) || 0;
    grid.append(el('i', {class: n && n >= total ? 'd' : n ? 'p1' : '', title: key + ': ' + n}));
  }
  return el('div', {style: 'margin-top:12px'}, grid);
}
async function move(texts, i, dir) {
  const a = texts[i], b = texts[i + dir];
  try {
    await api('memory/' + a.id, 'PUT', {title: a.title, body: a.body, author: a.author, active: a.active, position: b.position, version: a.version});
    await api('memory/' + b.id, 'PUT', {title: b.title, body: b.body, author: b.author, active: b.active, position: a.position, version: b.version});
  } catch (e) { toast(e.message); }
  go('memory');
}
function recall(view, queue, index) {
  const t = queue[index];
  if (!t) { go('memory'); return; }
  let stage = t.stage;
  const hint = el('p', {class: 'hint'});
  const drawHint = () => { hint.textContent = stage >= 3 ? '' : maskText(t.body, stage); hint.hidden = stage >= 3; };
  const chips = el('div', {class: 'chips'}, ...hintNames.map((n, i) => el('button', {class: 'chip', type: 'button', 'aria-pressed': String(i === stage), onclick: e => { stage = i; drawHint(); for (const c of chips.children) c.setAttribute('aria-pressed', String(c === e.target)); }, text: n})));
  const area = el('textarea', {autocapitalize: 'sentences', autocorrect: 'off', spellcheck: 'false', autocomplete: 'off', placeholder: 'Напиши ја мислата точно, со големи букви и интерпункција…', 'aria-label': 'Текст од меморија'});
  const out = el('div', {'aria-live': 'polite'});
  const check = el('button', {class: 'btn', text: 'Провери'});
  const form = el('form', {class: 'stack'}, area, check, out);
  form.onsubmit = async e => {
    e.preventDefault(); check.disabled = true;
    try {
      const r = await api(`memory/${t.id}/recall`, 'POST', {typed: area.value});
      const diff = el('p', {class: 'diff'}, ...r.tokens.map(x => el('span', {class: x.status, title: x.status === 'ok' ? '' : 'напишано: ' + (x.typed || '—'), text: x.word})), ...r.extra.map(w => el('span', {class: 'extra', text: w})));
      if (r.perfect) {
        haptic();
        out.replaceChildren(el('div', {class: 'feedback ok celebrate', text: `Совршено. ${r.perfectDays} совршени дена.`}), el('button', {class: 'btn', type: 'button', onclick: () => recall(view, queue, index + 1), text: index + 1 < queue.length ? 'Следна мисла →' : 'Заврши'}));
      } else {
        out.replaceChildren(el('div', {class: 'feedback bad', text: `${r.accuracy}% точно. Жолто = голема/мала буква или интерпункција, црвено = погрешен или испуштен збор.`}), diff);
        check.disabled = false;
      }
    } catch (err) { out.replaceChildren(el('div', {class: 'feedback bad', text: err.message})); check.disabled = false; }
  };
  drawHint();
  view.replaceChildren(el('p', {class: 'eyebrow', text: `Мисла ${index + 1} од ${queue.length}`}), el('h2', {text: t.title}), el('p', {class: 'small muted', text: t.author || ''}), chips, hint, form,
    el('button', {class: 'btn ghost', onclick: () => go('memory'), text: '← Назад'}));
  area.focus({preventScroll: true});
}
function textForm(t, count) {
  const form = el('form', {class: 'stack'},
    field('Наслов', el('input', {name: 'title', required: true, value: t?.title || ''})),
    field('Текст (се проверува буква по буква)', el('textarea', {name: 'body', required: true, text: t?.body || ''})),
    field('Автор / извор', el('input', {name: 'author', value: t?.author || ''})),
    t ? el('label', {class: 'row', style: 'display:flex'}, el('input', {type: 'checkbox', name: 'active', checked: t.active, style: 'width:auto'}), 'Активна во дневното пишување') : null,
    el('button', {class: 'btn', text: 'Зачувај'}),
    t ? el('button', {class: 'btn ghost', type: 'button', onclick: async () => { if (confirm('Да се избрише?')) { await api('memory/' + t.id, 'DELETE'); closeSheet(); go('memory'); } }, text: 'Избриши'}) : null);
  form.onsubmit = async e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(form));
    try {
      if (t) await api('memory/' + t.id, 'PUT', {title: v.title, body: v.body, author: v.author, active: !!v.active, position: t.position, version: t.version});
      else await api('memory', 'POST', {title: v.title, body: v.body, author: v.author});
      closeSheet(); go('memory');
    } catch (err) { toast(err.message); }
  };
  sheet(t ? 'Уреди мисла' : 'Нова мисла', form);
}

// ---------------------------------------------------------------- Навики
const slots = [['morning', 'Утро'], ['day', 'Ден'], ['evening', 'Вечер']];
async function viewHabits(view) {
  const habits = await api('habits');
  const done = habits.filter(h => h.today === 'done').length;
  view.replaceChildren(el('p', {class: 'eyebrow', text: 'Навики · држи 0,6 s за потврда'}), el('h1', {text: 'Навики'}),
    el('div', {class: 'card'}, el('div', {class: 'row between'}, el('b', {text: `${done}/${habits.length} денес`}), el('button', {class: 'btn', onclick: () => habitForm(null, () => go('habits')), text: '+ Навика'})), bar(done, habits.length)),
    habits.length ? habitGrid(habits, () => go('habits')) : el('p', {class: 'empty', text: 'Започни со една мала навика. На пример „облечи патики“, а не „тренирај 1 час“.'}));
}
function habitGrid(habits, refresh) {
  const wrap = el('div');
  for (const [slot, name] of slots) {
    const own = habits.filter(h => h.slot === slot);
    if (!own.length) continue;
    wrap.append(el('div', {class: 'slot'}, el('p', {class: 'eyebrow', text: name}), el('div', {class: 'habits'}, ...own.map(h => habitCard(h, refresh)))));
  }
  return wrap;
}
function habitCard(h, refresh) {
  const ring = el('button', {class: 'ring' + (h.today === 'done' ? ' done' : h.today === 'skip' ? ' skip' : ''), type: 'button', 'aria-label': `${h.name}: ${h.today === 'done' ? 'завршено' : 'држи за потврда'}`}, el('span', {text: h.icon || (h.kind === 'quit' ? '🚫' : '●')}));
  let timer, start;
  const set = async status => {
    try {
      if (status) await api(`habits/${h.id}/log/${today()}`, 'PUT', {status}); else await api(`habits/${h.id}/log/${today()}`, 'DELETE');
      haptic(); refresh();
    } catch (e) { toast(e.message); }
  };
  const tick = () => { const p = Math.min(1, (performance.now() - start) / 600); ring.style.setProperty('--p', p); if (p >= 1) { cancel(); set('done'); } else timer = requestAnimationFrame(tick); };
  const cancel = () => { cancelAnimationFrame(timer); timer = null; if (h.today !== 'done') ring.style.setProperty('--p', 0); };
  ring.addEventListener('pointerdown', e => { if (h.today === 'done') return; e.preventDefault(); start = performance.now(); timer = requestAnimationFrame(tick); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) ring.addEventListener(ev, () => timer && cancel());
  ring.addEventListener('click', () => { if (h.today === 'done' || h.today === 'skip') habitSheet(h, set, refresh); });
  ring.addEventListener('keydown', e => { if (e.key === 'Enter' && h.today !== 'done') { e.preventDefault(); set('done'); } });
  ring.addEventListener('contextmenu', e => e.preventDefault());
  return el('div', {class: 'habit'}, ring, el('span', {class: 'name', text: h.name}), h.identity ? el('span', {class: 'identity', text: h.identity}) : null,
    el('span', {class: 'streak', text: `🔥 ${h.streak.current} · најдобро ${h.streak.best}`}),
    el('button', {class: 'ghost btn', style: 'min-height:32px;padding:2px 10px;font-size:.78rem', onclick: () => habitSheet(h, set, refresh), text: 'Детали'}));
}
function habitSheet(h, set, refresh) {
  const map = new Map(h.logs.map(l => [l.date, l.status]));
  const grid = el('div', {class: 'heat'});
  const start = new Date(); start.setDate(start.getDate() - 7 * 25 - ((start.getDay() + 6) % 7));
  const end = today();
  for (let d = new Date(start); ; d.setDate(d.getDate() + 1)) {
    const key = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    if (key > end) break;
    const s = map.get(key);
    grid.append(el('i', {class: s === 'done' ? 'd' : s === 'skip' ? 's' : '', title: key}));
  }
  sheet(h.name,
    h.identity ? el('p', {class: 'muted', text: '„' + h.identity + '“'}) : null,
    el('p', {class: 'streak', text: `🔥 ${h.streak.current} дена · најдобро ${h.streak.best} · паузи овој месец ${h.skipsThisMonth}/4`}), grid,
    el('div', {class: 'row', style: 'margin-top:14px'},
      h.today !== 'done' ? el('button', {class: 'btn', onclick: () => { closeSheet(); set('done'); }, text: 'Завршено'}) : null,
      h.today !== 'skip' ? el('button', {class: 'btn ghost', onclick: () => { closeSheet(); set('skip'); }, text: 'Пауза (не го крши низот)'}) : null,
      h.today ? el('button', {class: 'btn ghost', onclick: () => { closeSheet(); set(null); }, text: 'Врати'}) : null,
      el('button', {class: 'btn ghost', onclick: () => habitForm(h, refresh), text: 'Уреди'})));
}
function habitForm(h, refresh) {
  const select = (name, options, value) => { const s = el('select', {name}); for (const [k, v] of options) s.append(el('option', {value: k, selected: k === value, text: v})); return s; };
  const form = el('form', {class: 'stack'},
    field('Навика (мала и конкретна)', el('input', {name: 'name', required: true, maxlength: 120, value: h?.name || '', placeholder: '10 германски глаголи'})),
    field('Идентитет (кој сакаш да станеш)', el('input', {name: 'identity', maxlength: 200, value: h?.identity || '', placeholder: 'Јас сум човек што учи секој ден'})),
    field('Кога', select('slot', slots, h?.slot || 'morning')),
    field('Вид', select('kind', [['build', 'Градам навика'], ['quit', 'Оставам навика (денови без)']], h?.kind || 'build')),
    field('Икона (емоџи)', el('input', {name: 'icon', maxlength: 8, value: h?.icon || '', placeholder: '📚'})),
    el('button', {class: 'btn', text: 'Зачувај'}),
    h ? el('button', {class: 'btn ghost', type: 'button', onclick: async () => { if (confirm('Да се архивира навиката?')) { await api('habits/' + h.id, 'DELETE'); closeSheet(); refresh(); } }, text: 'Архивирај'}) : null);
  form.onsubmit = async e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(form));
    try { if (h) await api('habits/' + h.id, 'PUT', {...v, version: h.version}); else await api('habits', 'POST', v); closeSheet(); refresh(); } catch (err) { toast(err.message); }
  };
  sheet(h ? 'Уреди навика' : 'Нова навика', form);
}

// ---------------------------------------------------------------- Книги
async function viewBooks(view) {
  const books = await api('books');
  view.replaceChildren(el('p', {class: 'eyebrow', text: 'Книги · план, сесии, цитати'}), el('h1', {text: 'Читање'}),
    el('div', {class: 'row'}, el('button', {class: 'btn', onclick: () => bookForm(null), text: '+ Книга'})));
  if (!books.length) view.append(el('p', {class: 'empty', text: 'Додај книга со број на страници и краен рок. Секој ден ќе ја добиваш дневната квота.'}));
  for (const b of books) {
    const q = b.quota;
    view.append(el('div', {class: 'card book'}, el('div', {class: 'cover', text: b.title.slice(0, 1).toUpperCase()}),
      el('div', {class: 'stack', style: 'gap:8px'},
        el('div', {}, el('h3', {text: b.title}), el('p', {class: 'small muted', text: [b.author, b.status === 'done' ? 'прочитана' : b.status === 'paused' ? 'паузирана' : null].filter(Boolean).join(' · ')})),
        bar(b.current_page, b.pages), el('p', {class: 'small muted', text: `стр. ${b.current_page}/${b.pages}` + (b.pagesPerHour ? ` · ${b.pagesPerHour} стр./час` : '') + (b.highlights ? ` · ${b.highlights} цитати` : '')}),
        b.status === 'reading' && q.perDay ? el('p', {class: 'quota' + (q.overdue ? ' over' : ''), text: q.overdue ? `Рокот помина. Остануваат ${q.left} стр.` : b.readToday >= q.perDay ? `Денешната цел е исполнета ✓ (${b.readToday} стр.)` : `Денес: стр. ${q.from}–${q.to} · прочитано ${b.readToday}/${q.perDay}`}) : null,
        el('div', {class: 'row'},
          b.status !== 'done' ? el('button', {class: 'btn', onclick: () => sessionSheet(b), text: 'Читај'}) : null,
          el('button', {class: 'btn ghost', onclick: () => highlightsSheet(b), text: 'Цитати'}),
          b.file_name ? el('a', {class: 'btn ghost', href: `/api/v1/train/books/${b.id}/file`, target: '_blank', rel: 'noopener', text: 'Отвори PDF'}) : null,
          el('button', {class: 'btn ghost', onclick: () => bookForm(b), text: 'Уреди'})))));
  }
}
function bookForm(b) {
  const file = el('input', {type: 'file', accept: 'application/pdf,application/epub+zip'});
  const form = el('form', {class: 'stack'},
    field('Наслов', el('input', {name: 'title', required: true, value: b?.title || ''})),
    field('Автор', el('input', {name: 'author', value: b?.author || ''})),
    field('Вкупно страници', el('input', {name: 'pages', type: 'number', min: 1, max: 20000, required: true, inputmode: 'numeric', value: b?.pages || ''})),
    field('Тековна страница', el('input', {name: 'current_page', type: 'number', min: 0, inputmode: 'numeric', value: b?.current_page ?? 0})),
    field('Заврши до (краен рок)', el('input', {name: 'target_date', type: 'date', value: b?.target_date || ''})),
    b ? field('Статус', (() => { const s = el('select', {name: 'status'}); for (const [k, v] of [['reading', 'Читам'], ['paused', 'Пауза'], ['done', 'Прочитана']]) s.append(el('option', {value: k, selected: k === b.status, text: v})); return s; })()) : null,
    field('PDF / EPUB (по желба, до 100 MB, приватно)', file),
    el('button', {class: 'btn', text: 'Зачувај'}),
    b ? el('button', {class: 'btn ghost', type: 'button', onclick: async () => { if (confirm('Да се избрише книгата со сесиите и цитатите?')) { await api('books/' + b.id, 'DELETE'); closeSheet(); go('books'); } }, text: 'Избриши'}) : null);
  form.onsubmit = async e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(form));
    const payload = {title: v.title, author: v.author, pages: Number(v.pages), current_page: Number(v.current_page || 0), target_date: v.target_date || null};
    const button = form.querySelector('.btn'); button.disabled = true;
    try {
      let id = b?.id;
      if (b) await api('books/' + b.id, 'PUT', {...payload, status: v.status, version: b.version});
      else id = (await api('books', 'POST', payload)).id;
      if (file.files[0]) {
        toast('Се прикачува…');
        await api(`books/${id}/file`, 'PUT', null, {headers: {'Content-Type': file.files[0].type || 'application/pdf', 'X-File-Name': encodeURIComponent(file.files[0].name)}, body: file.files[0]});
      }
      closeSheet(); go('books');
    } catch (err) { toast(err.message); button.disabled = false; }
  };
  sheet(b ? 'Уреди книга' : 'Нова книга', form);
}
function sessionSheet(b) {
  let started = null, elapsed = 0, raf;
  const clock = el('div', {class: 'timer', text: '00:00'});
  const draw = () => { const s = Math.floor((elapsed + (started ? Date.now() - started : 0)) / 1000); clock.textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); if (started) raf = requestAnimationFrame(draw); };
  const toggle = el('button', {class: 'btn', type: 'button', text: 'Старт'});
  toggle.onclick = () => { if (started) { elapsed += Date.now() - started; started = null; toggle.textContent = 'Продолжи'; } else { started = Date.now(); toggle.textContent = 'Пауза'; draw(); } };
  const startPage = el('input', {type: 'number', name: 'start_page', min: 0, max: b.pages, value: b.current_page, inputmode: 'numeric'});
  const endPage = el('input', {type: 'number', name: 'end_page', min: 0, max: b.pages, required: true, inputmode: 'numeric', placeholder: b.quota.to || ''});
  const minutes = el('input', {type: 'number', name: 'minutes', min: 0, max: 1440, inputmode: 'numeric', placeholder: 'од тајмерот'});
  const form = el('form', {class: 'stack'}, el('div', {class: 'row between'}, clock, toggle), field('Од страница', startPage), field('До страница', endPage), field('Минути', minutes), el('button', {class: 'btn', text: 'Зачувај сесија'}));
  form.onsubmit = async e => {
    e.preventDefault(); cancelAnimationFrame(raf);
    const total = elapsed + (started ? Date.now() - started : 0);
    try {
      await api(`books/${b.id}/session`, 'POST', {start_page: Number(startPage.value), end_page: Number(endPage.value), minutes: minutes.value ? Number(minutes.value) : Math.round(total / 60000)});
      closeSheet(); toast('Сесијата е зачувана'); go('books');
    } catch (err) { toast(err.message); }
  };
  sheet('Читање · ' + b.title, b.quota.perDay ? el('p', {class: 'quota', text: `Цел денес: до стр. ${b.quota.to}`}) : null, form);
  $('sheet').addEventListener('close', () => cancelAnimationFrame(raf), {once: true});
}
async function highlightsSheet(b) {
  const list = await api(`books/${b.id}/highlights`);
  const form = el('form', {class: 'stack'}, field('Цитат или белешка', el('textarea', {name: 'text', required: true, style: 'min-height:90px'})), field('Страница', el('input', {name: 'page', type: 'number', min: 1, max: b.pages, inputmode: 'numeric'})), el('button', {class: 'btn', text: 'Додај'}));
  form.onsubmit = async e => { e.preventDefault(); const v = Object.fromEntries(new FormData(form)); try { await api(`books/${b.id}/highlights`, 'POST', {text: v.text, page: v.page ? Number(v.page) : null}); highlightsSheet(b); } catch (err) { toast(err.message); } };
  sheet('Цитати · ' + b.title, form, ...list.map(h => el('div', {class: 'card'}, el('p', {text: h.text}), el('p', {class: 'small muted', text: h.page ? 'стр. ' + h.page : ''}),
    el('div', {class: 'row'}, el('button', {class: 'btn ghost', onclick: async () => { await api(`books/${b.id}/highlights/${h.id}/memorize`, 'POST', {}); toast('Додадено во Меморија'); }, text: 'Учи напамет'}),
      el('button', {class: 'btn ghost', onclick: async () => { await api(`books/${b.id}/highlights/${h.id}`, 'DELETE'); highlightsSheet(b); }, text: 'Избриши'})))));
}

const views = {today: viewToday, courses: viewCourses, german: viewGerman, grammar: viewGrammar, memory: viewMemory, habits: viewHabits, books: viewBooks};
$('date').textContent = new Date().toLocaleDateString('mk', {day: 'numeric', month: 'short'});
if (!views[tab]) tab = 'today';
renderTabs(); go(tab);
if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('./sw.js').catch(() => {});

// ---------------------------------------------------------------- Курсеви (Lernen)
const kindNames = {mc: 'Избери', tf: 'Точно или неточно', gap: 'Напиши', ord: 'Состави реченица', match: 'Поврзи', sort: 'Подреди по член'};
const shuffle = a => { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
let courseOpen = null;
async function viewCourses(view) {
  const courses = await api('courses');
  if (courseOpen) {
    const c = courses.find(x => x.id === courseOpen);
    view.replaceChildren(el('button', {class: 'btn ghost', onclick: () => { courseOpen = null; go('courses'); }, text: '← Курсеви'}), el('p', {class: 'eyebrow', style: 'margin-top:14px', text: c.title}), el('h1', {text: c.short}), await examPanel(c),
      ...c.lessons.map(l => el('div', {class: 'card order', role: 'button', tabindex: 0, onclick: () => openLesson(view, c.id, l.id), onkeydown: e => e.key === 'Enter' && openLesson(view, c.id, l.id)},
        el('div', {class: 'row between'}, el('b', {text: l.title}), el('span', {class: 'small muted', text: l.level})), l.sub ? el('span', {class: 'small muted', lang: 'de', text: l.sub}) : null,
        bar(l.learned, l.items), el('span', {class: 'small muted', text: `${l.learned}/${l.items} вежби научени · ${l.vocab} зборови`}))));
    return;
  }
  const total = courses.reduce((a, c) => a + c.lessons.reduce((b, l) => b + l.items, 0), 0), learned = courses.reduce((a, c) => a + c.lessons.reduce((b, l) => b + l.learned, 0), 0);
  view.replaceChildren(el('p', {class: 'eyebrow', text: 'NAOMIX Lernen · пренесено'}), el('h1', {text: 'Курсеви'}),
    el('div', {class: 'card'}, el('div', {class: 'row between'}, el('b', {text: `${learned}/${total} вежби научени`}), el('span', {class: 'small muted', text: 'научено = 2 пати точно по ред'})), bar(learned, total),
      el('div', {class: 'row', style: 'margin-top:10px'}, el('button', {class: 'btn ghost', id: 'lernen-import', onclick: e => lernenImport(e.currentTarget), text: 'Пренеси напредок од naomix.eu Lernen'}), el('span', {class: 'small muted', text: 'Испит: отвори курс'}))),
    el('div', {class: 'grid'}, ...courses.map(c => {
      const t = c.lessons.reduce((a, l) => a + l.items, 0), d = c.lessons.reduce((a, l) => a + l.learned, 0);
      return el('div', {class: 'card order', role: 'button', tabindex: 0, onclick: () => { courseOpen = c.id; go('courses'); }, onkeydown: e => e.key === 'Enter' && (courseOpen = c.id, go('courses'))},
        el('span', {class: 'eyebrow', text: c.lessons.length + ' лекции'}), el('h3', {text: c.short}), el('span', {class: 'small muted', text: c.title}), bar(d, t), el('span', {class: 'small muted', text: `${d}/${t} научени`}));
    })));
}
async function openLesson(view, courseId, lessonId) {
  const L = await api(`courses/${courseId}/${lessonId}`);
  const open = L.items.filter(i => !L.progress[i.id]?.learned);
  view.replaceChildren(el('button', {class: 'btn ghost', onclick: () => go('courses'), text: '← ' + L.course.short}),
    el('p', {class: 'eyebrow', style: 'margin-top:14px', text: [L.level, L.date].filter(Boolean).join(' · ')}), el('h1', {text: L.title}), L.sub ? el('p', {class: 'muted', lang: 'de', text: L.sub}) : null,
    el('div', {class: 'row'}, open.length ? el('button', {class: 'btn', onclick: () => practice(view, L), text: `Вежби (${open.length} неучени)`}) : el('span', {class: 'streak', text: 'Сите вежби се научени ✓'}),
      L.vocabIds.length ? el('button', {class: 'btn ghost', onclick: () => { filters.ids = L.vocabIds.join(','); filters.idsLabel = L.title; filters.status = 'new'; filters.level = ''; filters.type = ''; go('german'); }, text: `Зборови 10× (${L.vocabIds.length})`}) : null),
    bar(L.items.length - open.length, L.items.length),
    ...L.notes.map(([h, rows]) => el('details', {class: 'card grammar', open: true}, el('summary', {text: h}), el('ul', {style: 'margin:10px 0 0;padding-left:18px;display:grid;gap:4px'}, ...rows.map(r => el('li', {text: r}))))),
    ...Object.entries(L.texts || {}).map(([k, t]) => el('div', {class: 'card'}, el('div', {class: 'row between'}, el('p', {class: 'eyebrow', text: 'Текст · ' + k}), sayBtn(t)), el('p', {lang: 'de', style: 'line-height:1.7', text: t}))),
    L.vocab.length ? el('details', {class: 'card'}, el('summary', {text: `Речник (${L.vocab.length})`}), el('dl', {class: 'verbtable', style: 'margin-top:10px'}, ...L.vocab.flatMap(v => [el('dt', {lang: 'de', style: 'color:var(--ink)'}, v.de, ' ', sayBtn(v.de)), el('dd', {class: 'muted', style: 'font-weight:400', text: v.mk})]))) : null);
}
function practice(view, L) {
  const p = L.progress;
  const rank = i => !p[i.id] ? 0 : p[i.id].streak === 0 ? 1 : 2;
  // Freshest first (never seen → wrong → once right), mixing exercise kinds within each group.
  const open = L.items.filter(i => !p[i.id]?.learned).sort((a, b) => rank(a) - rank(b));
  const queue = [];
  for (const r of [0, 1, 2]) {
    const byKind = {};
    for (const i of open.filter(i => rank(i) === r)) (byKind[i.k] ||= []).push(i);
    const lists = Object.values(byKind);
    while (queue.length < 10 && lists.some(l => l.length)) for (const l of lists) if (l.length && queue.length < 10) queue.push(l.shift());
    if (queue.length >= 10) break;
  }
  let index = 0, right = 0;
  const next = () => {
    const it = queue[index];
    if (!it) {
      view.replaceChildren(el('div', {class: 'card celebrate stack'}, el('h2', {text: `Рундата заврши: ${right}/${queue.length} точно`}),
        el('div', {class: 'row'}, el('button', {class: 'btn', onclick: async () => practice(view, await api(`courses/${L.course.id}/${L.id}`)), text: 'Следна рунда'}), el('button', {class: 'btn ghost', onclick: () => openLesson(view, L.course.id, L.id), text: 'Назад кон лекцијата'}))));
      return;
    }
    const out = el('div', {'aria-live': 'polite'});
    const card = el('div', {class: 'card stack'}, el('div', {class: 'row between'}, el('span', {class: 'eyebrow', text: `${kindNames[it.k]} · ${index + 1}/${queue.length}`}), el('button', {class: 'btn ghost', style: 'min-height:34px;padding:4px 10px', onclick: () => { index++; next(); }, text: 'Прескокни'})),
      it.t && L.texts?.[it.t] ? el('p', {class: 'small', lang: 'de', style: 'line-height:1.6;border-left:3px solid var(--line);padding-left:10px', text: L.texts[it.t]}) : null,
      el('div', {class: 'row', style: 'gap:6px;align-items:flex-start'}, el('h2', {style: 'margin:0', lang: /^Што|^На германски|^Поврзи|^Повлечи|^Избери/.test(it.q) ? 'mk' : 'de', text: it.k === 'ord' ? (it.mk || 'Состави ја реченицата') : it.k === 'sort' ? 'Избери го членот за секој збор: ' + it.o.join(', ') : it.q}), /^Што|^На германски|^Поврзи|^Повлечи|^Избери/.test(it.q) || it.k === 'ord' || it.k === 'sort' ? null : sayBtn(it.q)));
    const send = async (answer, ok) => {
      const r = await api(`courses/${L.course.id}/${L.id}/answer`, 'POST', answer != null ? {item: it.id, answer} : {item: it.id, ok});
      if (r.ok) { right++; haptic(); }
      p[it.id] = r.progress;
      out.replaceChildren(el('div', {class: 'feedback ' + (r.ok ? 'ok' : 'bad')}, r.ok ? (r.progress.learned ? 'Точно ✓ · научено' : 'Точно ✓') : 'Не е точно.', r.expected ? el('div', {class: 'row', style: 'gap:6px'}, el('span', {lang: 'de', text: 'Точно: ' + r.expected}), sayBtn(r.expected)) : null),
        it.tr ? el('p', {class: 'small muted', text: it.tr}) : null, it.n ? el('p', {class: 'small', text: '💡 ' + it.n}) : null,
        el('button', {class: 'btn', onclick: () => { index++; next(); }, text: index + 1 < queue.length ? 'Следна →' : 'Заврши'}));
      for (const b of card.querySelectorAll('.opt')) b.disabled = true;
    };
    if (it.k === 'mc' || it.k === 'tf') {
      const options = it.k === 'tf' ? ['Richtig', 'Falsch'].filter(x => it.o.includes(x)) : shuffle(it.o);
      card.append(el('div', {class: 'stack', style: 'gap:8px'}, ...options.map(o => el('button', {class: 'btn ghost opt', style: 'justify-content:flex-start;text-align:left', onclick: e => { e.target.style.borderColor = 'var(--ink)'; send(o); }, text: o}))));
    } else if (it.k === 'gap') {
      const input = el('input', {autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', lang: 'de', placeholder: 'Напиши на германски'});
      const form = el('form', {class: 'stack'}, input, el('button', {class: 'btn opt', text: 'Провери'}));
      form.onsubmit = e => { e.preventDefault(); send(input.value); };
      card.append(form); setTimeout(() => input.focus(), 50);
    } else if (it.k === 'ord') {
      const words = it.a[0].split(' ');
      const pool = el('div', {class: 'chips', style: 'flex-wrap:wrap'}), built = el('div', {class: 'chips', style: 'flex-wrap:wrap;min-height:44px;border:1px dashed var(--line);border-radius:12px;padding:8px'});
      const order = [];
      const draw = () => {
        built.replaceChildren(...order.map((w, k) => el('button', {class: 'chip', type: 'button', lang: 'de', onclick: () => { order.splice(k, 1); draw(); }, text: words[w]})));
        pool.replaceChildren(...shuffled.filter(i => !order.includes(i)).map(i => el('button', {class: 'chip', type: 'button', lang: 'de', onclick: () => { order.push(i); draw(); }, text: words[i]})));
      };
      const shuffled = shuffle(words.map((_, i) => i));
      draw();
      card.append(built, pool, el('button', {class: 'btn opt', onclick: () => send(order.map(i => words[i]).join(' ')), text: 'Провери'}));
    } else if (it.k === 'match') {
      const pairs = it.a.map(x => x.split('|'));
      const right_ = shuffle(pairs.map(x => x[1]));
      let pick = null, mistakes = 0, done = 0;
      const left = el('div', {class: 'stack', style: 'gap:6px'}), rightBox = el('div', {class: 'stack', style: 'gap:6px'});
      pairs.forEach(([de]) => left.append(el('button', {class: 'btn ghost', lang: 'de', onclick: e => { for (const b of left.children) b.style.outline = ''; pick = de; e.target.style.outline = '2px solid var(--lime)'; }, text: de})));
      right_.forEach(mk => rightBox.append(el('button', {class: 'btn ghost', onclick: e => {
        if (!pick) return;
        const ok = pairs.find(x => x[0] === pick)[1] === mk;
        const lb = [...left.children].find(b => b.textContent === pick);
        if (ok) { lb.disabled = true; e.target.disabled = true; lb.style.outline = ''; done++; if (done === pairs.length) send(null, mistakes === 0); }
        else { mistakes++; e.target.style.borderColor = 'var(--red)'; setTimeout(() => (e.target.style.borderColor = ''), 600); }
        pick = null;
      }, text: mk})));
      card.append(el('div', {class: 'grid', style: 'grid-template-columns:1fr 1fr'}, left, rightBox));
    } else if (it.k === 'sort') {
      const rows = it.a.map(x => x.split('|')); let mistakes = 0, done = 0;
      card.append(el('div', {class: 'stack', style: 'gap:8px'}, ...rows.map(([w, cat]) => {
        const row = el('div', {class: 'row between'}, el('b', {lang: 'de', text: w}));
        row.append(el('div', {class: 'row'}, ...it.o.map(o => el('button', {class: 'chip', type: 'button', onclick: e => {
          if (o === cat) { for (const b of e.target.parentNode.children) b.disabled = true; e.target.setAttribute('aria-pressed', 'true'); done++; if (done === rows.length) send(null, mistakes === 0); }
          else { mistakes++; e.target.style.borderColor = 'var(--red)'; }
        }, text: o}))));
        return row;
      })));
    }
    card.append(out);
    view.replaceChildren(el('button', {class: 'btn ghost', onclick: () => openLesson(view, L.course.id, L.id), text: '← ' + L.title}), bar(index, queue.length), card);
  };
  next();
}

// ---------------------------------------------------------------- Изговор (Web Speech API, германски глас на уредот)
const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;
let deVoice = null, slowNext = false;
const pickVoice = () => { const v = speechSynthesis.getVoices(); deVoice = v.find(x => /^de[-_]DE/i.test(x.lang)) || v.find(x => /^de/i.test(x.lang)) || null; };
if (canSpeak) { pickVoice(); speechSynthesis.addEventListener?.('voiceschanged', pickVoice); }
function speak(text) {
  if (!canSpeak || !text) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(String(text).replace(/\s*\(.*?\)\s*/g, ' '));
  u.lang = 'de-DE'; if (deVoice) u.voice = deVoice;
  u.rate = slowNext ? 0.55 : 0.9; slowNext = !slowNext; // второ притискање: побавно
  speechSynthesis.speak(u);
}
function sayBtn(text) {
  if (!canSpeak || !text) return null;
  return el('button', {type: 'button', class: 'say', 'aria-label': 'Слушај: ' + text, title: 'Слушај (уште еднаш = побавно)', onclick: e => { e.preventDefault(); e.stopPropagation(); speak(text); }, text: '🔊'});
}

// ---------------------------------------------------------------- Испит (Goethe стил) и пренос од Lernen
const fmtTime = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
async function examPanel(c) {
  const history = (await api('exams')).filter(h => h.course === c.id).slice(0, 5);
  const upto = el('select', {'aria-label': 'До лекција'}, el('option', {value: '', text: 'Целиот курс'}), ...c.lessons.map(l => el('option', {value: l.id, text: 'До: ' + l.title})));
  return el('div', {class: 'card stack', id: 'exam-card'},
    el('div', {class: 'row between'}, el('b', {text: 'Испит во Goethe стил'}), el('span', {class: 'small muted', text: '30 мин · 3 дела · положено од 60 %'})),
    el('p', {class: 'small muted', text: 'Читање и разбирање (12), Пишување (8), Реченици (5). Одговорите се гледаат дури по предавањето.'}),
    el('div', {class: 'row'}, upto, el('button', {class: 'btn', onclick: async e => { e.target.disabled = true; try { exam(document.querySelector('main'), await api('exams', 'POST', {course: c.id, upto: upto.value})); } catch (err) { toast(err.message); e.target.disabled = false; } }, text: 'Почни испит'})),
    history.length ? el('div', {class: 'stack', style: 'gap:6px'}, el('span', {class: 'eyebrow', text: 'Претходни испити'}),
      ...history.map(h => el('div', {class: 'row between small'}, el('span', {text: new Date(h.started).toLocaleDateString('mk-MK') + (h.upto ? ' · до ' + h.upto : '')}),
        el('b', {style: h.passed ? 'color:var(--lime-text,var(--lime))' : '', text: h.percent == null ? 'непредаден' : `${h.percent} % · ${h.passed ? 'положено' : h.late ? 'истечено време' : 'не е положено'}`})))) : null);
}
function exam(view, E) {
  const answers = {}, deadline = new Date(E.deadline).getTime();
  const timer = el('div', {class: 'timer', 'aria-live': 'off'});
  let finished = false;
  const tick = () => {
    if (finished || !document.body.contains(timer)) return;
    const left = Math.max(0, Math.round((deadline - Date.now()) / 1000));
    timer.textContent = fmtTime(left); timer.style.color = left < 300 ? 'var(--red)' : '';
    if (left === 0) return submit(true);
    setTimeout(tick, 1000);
  };
  const question = (q, n) => {
    const box = el('div', {class: 'card stack', id: 'q-' + q.id},
      el('span', {class: 'eyebrow', text: `${n}. ${kindNames[q.k] || ''}`}),
      q.text ? el('p', {class: 'small', lang: 'de', style: 'line-height:1.6;border-left:3px solid var(--line);padding-left:10px', text: q.text}) : null,
      el('div', {class: 'row', style: 'gap:6px;align-items:flex-start'}, el('h2', {style: 'margin:0', lang: /^Што|^На германски|^Избери|^Состави|^Реченица/.test(q.q) ? 'mk' : 'de', text: q.q}), /^Што|^На германски/.test(q.q) || q.k === 'ord' ? null : sayBtn(q.q)));
    if (q.k === 'mc' || q.k === 'tf') {
      const opts = el('div', {class: 'stack', style: 'gap:8px'}, ...q.o.map(o => el('button', {type: 'button', class: 'btn ghost opt', style: 'justify-content:flex-start;text-align:left', 'aria-pressed': 'false', onclick: e => {
        answers[q.id] = o; for (const b of opts.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); for (const b of opts.children) b.style.borderColor = b === e.currentTarget ? 'var(--lime)' : '';
      }, text: o})));
      box.append(opts);
    } else if (q.k === 'gap') {
      box.append(el('input', {autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', lang: 'de', placeholder: 'Напиши на германски', oninput: e => { answers[q.id] = e.target.value; }}));
    } else if (q.k === 'ord') {
      const order = [], built = el('div', {class: 'chips', style: 'flex-wrap:wrap;min-height:44px;border:1px dashed var(--line);border-radius:12px;padding:8px'}), pool = el('div', {class: 'chips', style: 'flex-wrap:wrap'});
      const draw = () => {
        built.replaceChildren(...order.map((w, k) => el('button', {class: 'chip', type: 'button', lang: 'de', onclick: () => { order.splice(k, 1); draw(); }, text: q.words[w]})));
        pool.replaceChildren(...q.words.map((w, i) => order.includes(i) ? null : el('button', {class: 'chip', type: 'button', lang: 'de', onclick: () => { order.push(i); draw(); }, text: w})).filter(Boolean));
        answers[q.id] = order.map(i => q.words[i]).join(' ');
      };
      draw(); box.append(built, pool);
    }
    return box;
  };
  const submit = async auto => {
    if (finished) return;
    const all = E.parts.flatMap(p => p.questions), empty = all.filter(q => !answers[q.id]).length;
    if (!auto && empty && !confirm(`Без одговор: ${empty}. Да го предадам испитот?`)) return;
    finished = true;
    try { examResult(view, E, await api(`exams/${E.id}/submit`, 'POST', {answers})); } catch (err) { finished = false; toast(err.message); }
  };
  let n = 0;
  view.replaceChildren(
    el('div', {class: 'card row between', style: 'position:sticky;top:0;z-index:3'}, el('div', {}, el('p', {class: 'eyebrow', style: 'margin:0', text: 'Испит · ' + E.course.short}), el('span', {class: 'small muted', text: 'Време до крај'})), timer),
    ...E.parts.filter(p => p.questions.length).flatMap(p => [el('h2', {style: 'margin-top:18px', text: `${p.title} · ${p.de}`}), ...p.questions.map(q => question(q, ++n))]),
    el('button', {class: 'btn', style: 'width:100%;margin-top:12px', onclick: () => submit(false), text: 'Предај го испитот'}));
  tick();
  window.scrollTo({top: 0});
}
function examResult(view, E, R) {
  view.replaceChildren(
    el('button', {class: 'btn ghost', onclick: () => go('courses'), text: '← ' + E.course.short}),
    el('div', {class: 'card celebrate stack', style: 'margin-top:12px'},
      el('p', {class: 'eyebrow', text: R.late ? 'Времето истече' : 'Резултат'}),
      el('div', {class: 'row between'}, el('span', {class: 'timer', text: R.percent + ' %'}), el('b', {style: R.passed ? 'color:var(--lime-text,var(--lime))' : 'color:var(--red)', text: R.passed ? 'Положено ✓' : 'Не е положено'})),
      el('p', {class: 'muted', lang: 'de', text: `${R.score}/${R.total} Punkte · ${R.grade}`}), bar(R.score, R.total),
      ...R.parts.map(p => el('div', {class: 'stack', style: 'gap:4px'}, el('div', {class: 'row between small'}, el('span', {text: `${p.title} · ${p.de}`}), el('b', {text: `${p.score}/${p.total}`})), bar(p.score, p.total)))),
    R.wrong.length ? el('div', {class: 'card stack'}, el('b', {text: `За повторување (${R.wrong.length})`}),
      ...R.wrong.map(w => el('div', {class: 'stack', style: 'gap:2px;border-top:1px solid var(--line);padding-top:8px'}, el('span', {class: 'small muted', text: w.q}),
        w.given ? el('span', {class: 'small', lang: 'de', style: 'color:var(--red)', text: 'Твој одговор: ' + w.given}) : el('span', {class: 'small muted', text: 'Без одговор'}),
        el('div', {class: 'row', style: 'gap:6px'}, el('b', {lang: 'de', text: 'Точно: ' + w.expected}), sayBtn(w.expected))))) : null,
    el('div', {class: 'row'}, el('button', {class: 'btn', onclick: () => { courseOpen = E.course.id; go('courses'); }, text: 'Нов испит'})));
  window.scrollTo({top: 0});
}
async function lernenImport(btn) {
  if (!confirm('Да го пренесам твојот напредок од naomix.eu Lernen (научени вежби, резултати по лекција, историја)? Може повторно, не се дуплира.')) return;
  btn.disabled = true;
  try {
    const r = await api('lernen-import', 'POST', {confirm: true});
    toast(`Пренесено: ${r.counts.items} вежби (${r.counts.learned} научени), ${r.counts.lessons} лекции, ${r.counts.log} записи`);
    go('courses');
  } catch (e) { toast(e.message); btn.disabled = false; }
}
