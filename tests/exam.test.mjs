import test from 'node:test';
import assert from 'node:assert/strict';
import {gradeExam, pickExam, publicItem, rng, PARTS, PASS_PERCENT} from '../lib/exam.mjs';

const course = {lessons: [
  {id: 'l1', items: [
    ...Array.from({length: 15}, (_, i) => ({id: 'mc' + i, k: 'mc', q: 'Што значи ' + i, o: ['точно' + i, 'а', 'б']})),
    ...Array.from({length: 3}, (_, i) => ({id: 'tf' + i, k: 'tf', q: 'Ist das richtig ' + i, o: ['Richtig', 'Falsch']})),
    ...Array.from({length: 10}, (_, i) => ({id: 'gap' + i, k: 'gap', q: 'На германски ' + i, a: ['das Wort' + i, 'Wort' + i]})),
    {id: 'm1', k: 'match', q: 'Поврзи', a: ['a|b']}
  ]},
  {id: 'l2', items: Array.from({length: 6}, (_, i) => ({id: 'ord' + i, k: 'ord', mk: 'Реченица ' + i, q: '', a: ['Ich arbeite heute ' + i]}))}
]};
const items = new Map(course.lessons.flatMap(l => l.items.map(i => [i.id, i])));

test('exam picks per Goethe-style part, only server-gradable kinds, within the lesson range', () => {
  const parts = pickExam(course, '', rng(42));
  assert.deepEqual(parts.map(p => [p.id, p.items.length]), [['lesen', 12], ['schreiben', 8], ['satzbau', 5]]);
  assert.ok(!parts.flatMap(p => p.items).includes('m1'), 'match is never in an exam');
  const early = pickExam(course, 'l1', rng(1));
  assert.equal(early.find(p => p.id === 'satzbau').items.length, 0, 'lesson 2 is outside the range');
  assert.equal(pickExam(course, 'nope', rng(1)), null);
  assert.deepEqual(pickExam(course, '', rng(7)), pickExam(course, '', rng(7)), 'same seed, same exam');
});

test('the page never sees an answer', () => {
  const q = publicItem(items.get('mc3'), rng(3));
  assert.deepEqual([...q.o].sort(), ['а', 'б', 'точно3'].sort());
  assert.ok(!('a' in q));
  const o = publicItem(items.get('ord2'), rng(3));
  assert.deepEqual([...o.words].sort(), 'Ich arbeite heute 2'.split(' ').sort());
  assert.ok(!('a' in o) && o.q === 'Реченица 2');
  assert.deepEqual(publicItem(items.get('tf1'), rng(3)).o, ['Richtig', 'Falsch']);
});

test('grading per part, 60 % pass, grade words, wrong answers listed, late means not passed', () => {
  const parts = pickExam(course, '', rng(9));
  const answers = {};
  for (const id of parts.flatMap(p => p.items)) { const it = items.get(id); answers[id] = it.k === 'gap' ? ' ' + it.a[1] + ' ' : it.k === 'ord' ? it.a[0] : it.o[0]; }
  const t0 = 1_000_000;
  const all = gradeExam(parts, items, answers, {startedAt: t0, deadline: t0 + 1800e3, submittedAt: t0 + 600e3});
  assert.deepEqual([all.score, all.total, all.percent, all.passed, all.grade, all.secs], [25, 25, 100, true, 'sehr gut', 600]);
  const half = {...answers};
  for (const id of parts[0].items.slice(0, 11)) half[id] = 'погрешно';
  const r = gradeExam(parts, items, half, {startedAt: t0, deadline: t0 + 1800e3, submittedAt: t0 + 60e3});
  assert.equal(r.parts[0].score, 1);
  assert.equal(r.percent, Math.round(14 / 25 * 100));
  assert.equal(r.passed, r.percent >= PASS_PERCENT);
  assert.equal(r.wrong.length, 11);
  assert.equal(r.wrong[0].expected, items.get(r.wrong[0].id).o[0]);
  const late = gradeExam(parts, items, answers, {startedAt: t0, deadline: t0 + 1800e3, submittedAt: t0 + 1800e3 + 61e3});
  assert.deepEqual([late.late, late.passed, late.score], [true, false, 0]);
  assert.equal(PARTS.length, 3);
});
