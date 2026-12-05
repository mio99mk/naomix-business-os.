// Progress from content/status.json: each item counts by its status weight
// (done 1, unverified 0.8, partial 0.5, blocked/todo 0); warnings are not counted.
export const marks = {done: '✅', ok: '🟢', partial: '🟡', blocked: '⛔', todo: '⬜', warn: '⚠️'};
export const labels = {done: 'готово и проверено', ok: 'готово, непроверено', partial: 'делумно', blocked: 'блокирано', todo: 'не е направено', warn: 'предупредување'};

export function percent(items, weights) {
  const counted = items.filter(i => i.s in weights);
  if (!counted.length) return 0;
  return Math.round(counted.reduce((a, i) => a + weights[i.s], 0) / counted.length * 100);
}
export function summarize(status) {
  const w = status.weights;
  const groups = status.groups.map(g => {
    const modules = g.modules.map(m => ({...m, percent: percent(m.items, w), counts: count(m.items)}));
    const all = g.modules.flatMap(m => m.items);
    return {...g, modules, percent: percent(all, w), counts: count(all)};
  });
  const all = status.groups.flatMap(g => g.modules.flatMap(m => m.items));
  return {...status, groups, percent: percent(all, w), counts: count(all)};
}
const count = items => items.reduce((c, i) => (c[i.s] = (c[i.s] || 0) + 1, c), {});
export const bar = (p, width = 10) => '█'.repeat(Math.round(p / 100 * width)) + '░'.repeat(width - Math.round(p / 100 * width));
