// Plantafel (crew × days) and Gantt for PV orders (STEP 01, module 05). Dates are ISO strings.
const DAY = 864e5;
export const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
export const mondayOf = iso => addDays(iso, -((new Date(iso + 'T00:00:00Z').getUTCDay() + 6) % 7));
export const weekDays = monday => Array.from({length: 7}, (_, i) => addDays(monday, i));
export const isoWeek = iso => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 3 - (d.getUTCDay() + 6) % 7); const y = new Date(Date.UTC(d.getUTCFullYear(), 0, 4)); return 1 + Math.round(((d - y) / DAY - 3 + (y.getUTCDay() + 6) % 7) / 7); };
export const COLORS = ['#c6ff3a', '#7cc4ff', '#ffb86b', '#ff7aa8', '#b49bff', '#5fe0c0', '#ffd84d', '#9aa5b1'];
export const validColor = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);

// Days each crew is booked in the week, and orders with more crews than one on a day.
export function utilisation(crew, cells, days) {
  return crew.map(c => ({crew: c.id, booked: days.filter(d => cells.some(x => x.crew_id === c.id && x.date === d && x.order_id)).length, workdays: days.filter(d => { const w = new Date(d + 'T00:00:00Z').getUTCDay(); return w >= 1 && w <= 5; }).length}));
}
// Planned days per order from the board, compared with its start and end dates.
export function orderDays(cells) {
  const out = {};
  for (const c of cells) if (c.order_id) (out[c.order_id] ||= new Set()).add(c.date);
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, [...v].sort()]));
}
// Bars for a window of `weeks` weeks from `from` (a Monday): offset and length in days, clipped to the window.
export function gantt(orders, from, weeks = 8) {
  const end = addDays(from, weeks * 7 - 1), span = weeks * 7;
  return orders.filter(o => o.start_date && (o.end_date || o.start_date) >= from && o.start_date <= end).map(o => {
    const s = o.start_date < from ? from : o.start_date, e0 = o.end_date || o.start_date, e = e0 > end ? end : e0;
    const offset = Math.round((Date.parse(s) - Date.parse(from)) / DAY), length = Math.round((Date.parse(e) - Date.parse(s)) / DAY) + 1;
    return {id: o.id, number: o.number, title: o.title, status: o.status, start: o.start_date, end: e0, offset, length, left: offset / span * 100, width: length / span * 100, clippedStart: o.start_date < from, clippedEnd: e0 > end};
  }).sort((a, b) => a.offset - b.offset || a.number.localeCompare(b.number));
}
