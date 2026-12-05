// NAOMIX PRO · CRM: историја на комуникација, follow-up, конверзија, шаблони на DE/SK/EN/SR.
import {$, el, api, toast, workspaceOf} from './common.mjs';
import {CHANNELS, fill, missing} from './lib/crm.mjs';
const tabs = [['log', 'Активности'], ['follow', 'Follow-up'], ['funnel', 'Конверзија'], ['tpl', 'Шаблони']];
const chName = {call: '📞 Повик', email: '✉ Е-пошта', meeting: '🤝 Средба', message: '💬 Порака', visit: '🚗 Посета', note: '📝 Белешка'};
const langName = {de: 'Deutsch', sk: 'Slovenčina', en: 'English', sr: 'Srpski'};
let ws, tab = new URLSearchParams(location.search).get('tab') || 'log', C, filter = '';
const fmt = d => new Date(d + 'T12:00:00Z').toLocaleDateString('mk-MK');

async function show() {
  history.replaceState(null, '', `crm.html?workspace=${ws}&tab=${tab}`);
  C = await api(`workspaces/${ws}/crm`);
  const overdue = C.followUps.filter(f => f.days < 0).length;
  $('view').replaceChildren(el('p', {class: 'eyebrow', text: 'Модул 03'}), el('h1', {text: 'CRM'}),
    el('div', {class: 'segment', role: 'tablist', style: 'flex-wrap:wrap'}, ...tabs.map(([k, t]) => el('button', {type: 'button', 'aria-pressed': String(k === tab), onclick: () => { tab = k; show(); }, text: k === 'follow' && C.followUps.length ? `${t} (${C.followUps.length}${overdue ? ', ' + overdue + ' доцнат' : ''})` : t}))),
    ({log, follow, funnel: funnelView, tpl})[tab]());
}
function activityRow(a) {
  return el('div', {class: 'card stack', style: 'gap:4px'},
    el('div', {class: 'row between'}, el('b', {text: a.party}), el('span', {class: 'small muted', text: `${chName[a.channel]} · ${fmt(a.date)}`})),
    el('p', {style: 'margin:0;white-space:pre-wrap', text: a.summary}),
    a.follow_up ? el('label', {class: 'row small', style: 'gap:8px;color:inherit'}, el('input', {type: 'checkbox', checked: a.done, style: 'width:20px;height:20px', onchange: async e => { await api(`workspaces/${ws}/crm/${a.id}`, 'PATCH', {done: e.target.checked}); show(); }}), `Follow-up ${fmt(a.follow_up)}${a.done ? ' · завршено' : ''}`) : null);
}
function log() {
  const today = C.today, party = el('input', {name: 'party', list: 'parties', placeholder: 'Со кого (фирма или лице)', required: true, maxlength: 200, value: filter});
  const rec = el('select', {name: 'record_id', 'aria-label': 'Поврзи со запис'}, el('option', {value: '', text: 'Без запис'}), ...C.records.map(r => el('option', {value: r.id, text: `${r.kind === 'lead' ? 'Лид' : r.kind === 'company' ? 'Фирма' : 'Контакт'}: ${r.title}`})));
  rec.onchange = () => { const r = C.records.find(x => x.id === rec.value); if (r && !party.value) party.value = r.title; };
  const ch = el('select', {name: 'channel', 'aria-label': 'Канал'}, ...CHANNELS.map(c => el('option', {value: c, text: chName[c]})));
  const date = el('input', {type: 'date', name: 'date', value: today, required: true});
  const sum = el('textarea', {name: 'summary', required: true, maxlength: 4000, placeholder: 'Што се договоривте? Следен чекор?', style: 'min-height:80px'});
  const fu = el('input', {type: 'date', name: 'follow_up', 'aria-label': 'Follow-up датум'});
  const quick = el('div', {class: 'chips'}, ...[[2, 'за 2 дена'], [7, 'за недела'], [14, 'за 2 недели']].map(([d, t]) => el('button', {type: 'button', class: 'chip', onclick: () => { fu.value = new Date(Date.parse(today) + d * 864e5).toISOString().slice(0, 10); }, text: t})));
  const form = el('form', {class: 'card stack', id: 'crm-form'}, el('b', {text: 'Нова активност'}), rec, party, el('div', {class: 'row'}, ch, date), sum, el('label', {}, 'Follow-up (опционално)', fu), quick, el('button', {class: 'btn', text: 'Зачувај'}));
  form.onsubmit = async e => {
    e.preventDefault();
    try { await api(`workspaces/${ws}/crm`, 'POST', {record_id: rec.value, party: party.value, channel: ch.value, date: date.value, summary: sum.value, follow_up: fu.value}); toast('Зачувано'); filter = ''; show(); }
    catch (err) { toast(err.message); }
  };
  const parties = [...new Set(C.activities.map(a => a.party))];
  const search = el('input', {type: 'search', placeholder: 'Филтер по име', value: filter, oninput: e => { filter = e.target.value; draw(); }});
  const list = el('div', {class: 'stack', id: 'crm-list'});
  const draw = () => { const f = filter.toLowerCase(), rows = C.activities.filter(a => !f || a.party.toLowerCase().includes(f)); list.replaceChildren(...(rows.length ? rows.map(activityRow) : [el('p', {class: 'empty', text: C.activities.length ? 'Нема активности за ова име.' : 'Уште нема активности. Запиши го секој повик, мејл или средба, со датум за следниот чекор.'})])); };
  draw();
  return el('div', {class: 'stack'}, form, el('datalist', {id: 'parties'}, ...parties.map(p => el('option', {value: p}))), search, list);
}
function follow() {
  if (!C.followUps.length) return el('p', {class: 'empty', text: 'Нема отворени follow-up. Додај датум кога запишуваш активност.'});
  return el('div', {class: 'stack'}, ...C.followUps.map(f => el('div', {class: 'card stack', style: `gap:4px;border-left:5px solid ${f.days < 0 ? 'var(--red)' : f.days <= 2 ? '#f5b942' : 'var(--line)'}`},
    el('div', {class: 'row between'}, el('b', {text: f.party}), el('span', {class: 'small', text: f.days < 0 ? `доцни ${-f.days} д` : f.days === 0 ? 'денес' : `за ${f.days} д`})),
    el('p', {style: 'margin:0', text: f.summary}),
    el('div', {class: 'row'}, el('button', {class: 'btn', onclick: async () => { await api(`workspaces/${ws}/crm/${f.id}`, 'PATCH', {done: true}); show(); }, text: 'Завршено'}),
      el('button', {class: 'btn ghost', onclick: async () => { await api(`workspaces/${ws}/crm/${f.id}`, 'PATCH', {follow_up: new Date(Date.parse(C.today) + 7 * 864e5).toISOString().slice(0, 10)}); show(); }, text: '+7 дена'}),
      el('button', {class: 'btn ghost', onclick: () => { filter = f.party; tab = 'log'; show(); }, text: 'Запиши активност'})))));
}
function funnelView() {
  const F = C.funnel, bar = (label, n, max, note) => el('div', {class: 'stack', style: 'gap:2px'}, el('div', {class: 'row between small'}, el('span', {text: label}), el('b', {text: String(n)})), el('div', {class: 'bar'}, el('i', {style: `width:${max ? n / max * 100 : 0}%`})), note ? el('span', {class: 'small muted', text: note}) : null);
  const max = Math.max(F.leads, F.quotesSent, 1);
  return el('div', {class: 'stack'},
    el('div', {class: 'grid'}, el('div', {class: 'card stat'}, el('span', {class: 'eyebrow', text: 'Лидови → добиени'}), el('b', {text: F.leadRate == null ? '—' : F.leadRate + ' %'}), el('span', {class: 'small muted', text: `${F.leadsWon} од ${F.leads} лидови со статус „готово“`})),
      el('div', {class: 'card stat'}, el('span', {class: 'eyebrow', text: 'Понуди прифатени'}), el('b', {text: F.quoteRate == null ? '—' : F.quoteRate + ' %'}), el('span', {class: 'small muted', text: `${F.accepted} прифатени, ${F.rejected} одбиени, ${F.open} чекаат`}))),
    el('div', {class: 'card stack', id: 'funnel'}, el('h2', {text: 'Од лид до договор'}), bar('Лидови', F.leads, max), bar('Испратени понуди', F.quotesSent, max), bar('Прифатени понуди', F.accepted, max), bar('Одбиени', F.rejected, max)),
    el('p', {class: 'small muted', text: 'Лидовите се записи од работниот простор (вид „лид“), понудите се од Фактури. Процентот на понуди се смета само од одлучените (прифатени + одбиени).'}));
}
function tpl() {
  const T = C.templates, vars = {absender: localStorageGet('nx.crm.absender')};
  const pick = el('select', {'aria-label': 'Шаблон'}, ...T.templates.map(t => el('option', {value: t.id, text: t.title})));
  const lang = el('select', {'aria-label': 'Јазик'}, ...Object.entries(langName).map(([k, v]) => el('option', {value: k, text: v})));
  const fields = el('div', {class: 'grid', style: 'grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px'});
  const subject = el('input', {readonly: true, 'aria-label': 'Наслов'}), text = el('textarea', {style: 'min-height:220px', 'aria-label': 'Текст'}), warn = el('p', {class: 'small', style: 'color:var(--red)'});
  const update = () => {
    const t = T.templates.find(x => x.id === pick.value).texts[lang.value];
    const used = [...new Set([...`${t.subject} ${t.body}`.matchAll(/\{(\w+)\}/g)].map(m => m[1]))];
    fields.replaceChildren(...used.map(k => el('label', {}, T.vars[k] || k, el('input', {value: vars[k] || '', oninput: e => { vars[k] = e.target.value; if (k === 'absender') localStorageSet('nx.crm.absender', e.target.value); render(); }}))));
    render();
  };
  const render = () => { const t = T.templates.find(x => x.id === pick.value).texts[lang.value]; subject.value = fill(t.subject, vars); text.value = fill(t.body, vars); const m = missing(t.subject + ' ' + t.body, vars); warn.textContent = m.length ? 'Пополни: ' + m.map(k => T.vars[k] || k).join(', ') : ''; };
  pick.onchange = lang.onchange = update;
  const copy = async () => { try { await navigator.clipboard.writeText(`${subject.value}\n\n${text.value}`); toast('Копирано'); } catch { text.select(); toast('Означено: копирај рачно'); } };
  const mail = () => { location.href = `mailto:?subject=${encodeURIComponent(subject.value)}&body=${encodeURIComponent(text.value)}`; };
  const wa = () => window.open(`https://wa.me/?text=${encodeURIComponent(text.value)}`, '_blank', 'noopener');
  const box = el('div', {class: 'card stack', id: 'templates'}, el('div', {class: 'row'}, pick, lang), fields, warn, subject, text,
    el('div', {class: 'row'}, el('button', {class: 'btn', onclick: copy, text: 'Копирај'}), el('button', {class: 'btn ghost', onclick: mail, text: 'Отвори во пошта'}), el('button', {class: 'btn ghost', onclick: wa, text: 'WhatsApp'})),
    el('p', {class: 'small muted', text: 'Текстот можеш да го дотераш пред праќање. Опомената е љубезен текст, не правен совет.'}));
  update();
  return box;
}
function localStorageGet(k) { try { return localStorage.getItem(k) || ''; } catch { return ''; } }
function localStorageSet(k, v) { try { localStorage.setItem(k, v); } catch {} }
ws = await workspaceOf(v => { ws = v; show(); });
show().catch(e => toast(e.message));
