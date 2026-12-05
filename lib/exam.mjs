// Exams in the Goethe style for the Lernen courses: timed, scored per part, passed at 60 %.
// Pure rules shared by the server (building and grading) and the page (labels, timer).
export const EXAM_MINUTES = 30;
export const PASS_PERCENT = 60;
export const GRACE_SECONDS = 60;
// Parts that the server can grade by itself; match and sort are graded on the page, so they stay in practice only.
export const PARTS = [
  {id: 'lesen', title: 'Читање и разбирање', de: 'Lesen', kinds: ['mc', 'tf'], count: 12},
  {id: 'schreiben', title: 'Пишување', de: 'Schreiben', kinds: ['gap'], count: 8},
  {id: 'satzbau', title: 'Реченици', de: 'Satzbau', kinds: ['ord'], count: 5}
];

export const norm = s => String(s ?? '').replace(/\s+/g, ' ').trim();
export function gradeItem(item, answer, ok) {
  if (item.k === 'mc' || item.k === 'tf') return norm(answer) === norm(item.o[0]);
  if (item.k === 'gap') return item.a.some(a => norm(a) === norm(answer));
  if (item.k === 'ord') return norm(item.a[0]) === norm(answer);
  return ok === true;
}
export const expected = item => item.k === 'mc' || item.k === 'tf' ? item.o[0] : item.a?.[0];

// Seeded shuffle so a test can check the order; the server passes a random seed.
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
export function shuffle(list, rand) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// Picks items from the lessons up to `upto` (all when empty). Returns item ids per part.
export function pickExam(course, upto, rand) {
  const end = upto ? course.lessons.findIndex(l => l.id === upto) : course.lessons.length - 1;
  if (end < 0) return null;
  const pool = course.lessons.slice(0, end + 1).flatMap(l => l.items.map(i => ({...i, lesson: l.id})));
  const parts = PARTS.map(p => ({id: p.id, items: shuffle(pool.filter(i => p.kinds.includes(i.k)), rand).slice(0, p.count).map(i => i.id)}));
  return parts.some(p => p.items.length) ? parts : null;
}

// What the page may see of an item: never the answer.
export function publicItem(item, rand, texts = {}) {
  const q = {id: item.id, k: item.k, q: item.q};
  if (item.k === 'mc') q.o = shuffle(item.o, rand);
  if (item.k === 'tf') q.o = ['Richtig', 'Falsch'];
  if (item.k === 'ord') { q.q = item.mk || 'Состави ја реченицата'; q.words = shuffle(item.a[0].split(' '), rand); }
  if (item.t && texts[item.t]) q.text = texts[item.t];
  return q;
}

// Grades the answers. `items` maps id → item; `parts` is what pickExam returned.
export function gradeExam(parts, items, answers, {startedAt, deadline, submittedAt}) {
  const late = submittedAt > deadline + GRACE_SECONDS * 1000;
  const result = {parts: [], score: 0, total: 0, wrong: [], late};
  for (const p of parts) {
    const meta = PARTS.find(x => x.id === p.id);
    let score = 0;
    for (const id of p.items) {
      const item = items.get(id);
      const a = typeof answers?.[id] === 'string' ? answers[id].slice(0, 500) : '';
      const ok = !late && Boolean(a) && gradeItem(item, a);
      if (ok) score++;
      else result.wrong.push({id, part: p.id, q: item.k === 'ord' ? (item.mk || item.q) : item.q, given: a, expected: expected(item)});
    }
    result.parts.push({id: p.id, title: meta.title, de: meta.de, score, total: p.items.length, percent: p.items.length ? Math.round(score / p.items.length * 100) : 0});
    result.score += score; result.total += p.items.length;
  }
  result.percent = result.total ? Math.round(result.score / result.total * 100) : 0;
  result.passed = !late && result.percent >= PASS_PERCENT;
  result.secs = Math.max(0, Math.round((Math.min(submittedAt, deadline) - startedAt) / 1000));
  result.grade = result.percent >= 90 ? 'sehr gut' : result.percent >= 80 ? 'gut' : result.percent >= 70 ? 'befriedigend' : result.percent >= 60 ? 'ausreichend' : 'nicht bestanden';
  return result;
}
