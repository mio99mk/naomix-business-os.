// NAOMIX PRO · KPI и рокови: what the numbers say now and everything due in the next three weeks.
import {$, el, api, toast, workspaceOf, eur, bars} from './common.mjs';
const statusNames = {planned: 'План', montage: 'Монтажа', dc_done: 'DC', ac_done: 'AC', accepted: 'Готово'};
const kindIcon = {invoice: '€', pv: '☀', partner: '🪪', record: '📌', risk: '⚠', contract: '📄', crm: '☎', compliance: '§'};
let ws;
// Macedonian date without relying on the device's locale data.
const mkDate = iso => { const d = new Date(iso + 'T12:00:00Z'); return `${['недела', 'понеделник', 'вторник', 'среда', 'четврток', 'петок', 'сабота'][d.getUTCDay()]}, ${d.getUTCDate()} ${['јануари', 'февруари', 'март', 'април', 'мај', 'јуни', 'јули', 'август', 'септември', 'октомври', 'ноември', 'декември'][d.getUTCMonth()]}`; };
async function show() {
  const view = $('view');
  let K;
  try { K = await api(`workspaces/${ws}/kpi`); } catch (e) { view.replaceChildren(el('p', {class: 'feedback bad', text: e.message})); return; }
  const t = K.tiles, overdue = K.alerts.filter(a => a.level === 'overdue');
  const tile = (big, label, sub, warn) => el('div', {class: 'card stat'}, el('span', {class: 'eyebrow', text: label}), el('b', {style: warn ? 'color:var(--red)' : '', text: big}), sub ? el('span', {class: 'small muted', text: sub}) : null);
  const diff = t.hoursThisWeek - t.hoursLastWeek;
  view.replaceChildren(
    el('p', {class: 'eyebrow', text: 'Командна табла · ' + mkDate(K.date)}),
    el('h1', {text: 'KPI и рокови'}),
    el('p', {class: 'muted', id: 'takeaway', text: overdue.length ? `${overdue.length} работи доцнат. Прво нив.` : K.alerts.length ? `Ништо не доцни. ${K.alerts.length} рокови во следните 3 недели.` : 'Ништо не доцни и нема рокови во следните 3 недели.'}),
    el('div', {class: 'grid', id: 'tiles'},
      tile(String(t.activeOrders), 'Активни налози', `${t.kwpActive} kWp во работа · ${t.accepted} примопредадени`),
      tile(t.hoursThisWeek + ' ч', 'Работни часови оваа недела', `${diff >= 0 ? '+' : '−'}${Math.abs(Math.round(diff * 10) / 10)} ч од минатата`),
      tile(eur(t.openCents), 'Отворени побарувања', t.overdueCount ? `${t.overdueCount} доцнат · ${eur(t.overdueCents)}` : 'ништо не доцни', t.overdueCount > 0),
      tile(String(t.exercisesLearned), 'Германски: научени вежби', `${t.wordsMastered} зборови 10× · испити ${t.examsPassed}/${t.exams} положени`)),
    el('div', {class: 'card', id: 'alerts'}, el('h2', {text: 'Рокови и предупредувања'}),
      K.alerts.length ? el('div', {class: 'stack', style: 'gap:6px'}, ...K.alerts.map(a => el('a', {href: a.link, class: 'row between', style: `text-decoration:none;color:inherit;padding:8px 10px;border-radius:10px;background:var(--s2);border-left:4px solid ${a.level === 'overdue' ? 'var(--red)' : a.level === 'soon' ? 'var(--amber, #f5b942)' : 'var(--line)'}`},
        el('span', {}, (kindIcon[a.kind] || '•') + ' ' + a.text), el('b', {class: 'small', style: 'white-space:nowrap', text: a.days < 0 ? `доцни ${-a.days} д` : a.days === 0 ? 'денес' : a.days === 1 ? 'утре' : `за ${a.days} д`}))))
        : el('p', {class: 'small muted', text: 'Нема рокови: фактури со датум на доспевање, почеток и крај на налози, докази на партнери, записи со рок и прегледи на ризици се појавуваат тука.'})),
    el('div', {class: 'grid'},
      el('div', {class: 'card', id: 'hours'}, el('h2', {text: 'Работни часови по недела'}), el('p', {class: 'small muted', text: 'Последни 8 недели, лице-часови без паузи (PV налози → Време)'}),
        bars(K.weeks.map(w => ({label: w.week.slice(8, 10) + '.' + w.week.slice(5, 7), values: [w.hours]})), [{name: 'часови', color: 'var(--lime)'}])),
      el('div', {class: 'card', id: 'money'}, el('h2', {text: 'Фактурирано и платено'}), el('p', {class: 'small muted', text: 'Последни 6 месеци, бруто, по датум на фактура'}),
        bars(K.months.map(m => ({label: m.month.slice(5, 7) + '/' + m.month.slice(2, 4), values: [m.invoicedCents, m.paidCents]})), [{name: 'фактурирано', color: 'var(--lime)'}, {name: 'платено', color: '#7cc4ff'}], {format: eur}))),
    el('div', {class: 'card', id: 'pipeline'}, el('h2', {text: 'PV налози по статус'}),
      bars(K.ordersByStatus.map(s => ({label: statusNames[s.status], values: [s.count]})), [{name: 'налози', color: 'var(--lime)'}], {height: 150})),
    el('p', {class: 'small muted', text: 'Бројките доаѓаат од PV налози, Фактури, Партнери, записите и Тренинг. Ова не е сметководство.'}));
}
ws = await workspaceOf(v => { ws = v; history.replaceState(null, '', 'kpi.html?workspace=' + v); show(); });
show().catch(e => toast(e.message));
