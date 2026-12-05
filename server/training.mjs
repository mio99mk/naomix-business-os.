// /api/v1/train/*: German 10× drill, memorised texts, habits and books.
// Everything is scoped to the signed-in person (like the Academy).
import {randomUUID} from 'node:crypto';
import {readFile, mkdir, rename, rm, stat} from 'node:fs/promises';
import {createReadStream, createWriteStream} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {checkDrill, compareText, nextReview, habitStreak, readingQuota} from '../lib/training.mjs';
import {EXAM_MINUTES, gradeItem, gradeExam, pickExam, publicItem, rng, PARTS} from '../lib/exam.mjs';
import {importLernenProgress} from './import-lernen-progress.mjs';

const load = name => readFile(new URL('../content/' + name, import.meta.url), 'utf8').then(JSON.parse);
const vocabBase = await load('german/vocab.json');
const grammar = await load('german/grammar-de.json');
const quotes = await load('quotes.json');
const vocabById = new Map(vocabBase.map(v => [v.id, v]));
const vocabByDe = new Map(vocabBase.map(v => [v.de.toLowerCase(), v.id]));
const courseIndex = await load('german/courses/index.json');
const courseCache = new Map();
const course = async id => {
  if (!courseIndex.some(c => c.id === id)) return null;
  if (!courseCache.has(id)) courseCache.set(id, await load(`german/courses/${id}.json`));
  return courseCache.get(id);
};
// Answer checking is shared with the exams (lib/exam.mjs).
const booksDir = process.env.BOOKS_DIR || join(homedir(), 'naomix-pro-data', 'books');
const bookLimit = 100 * 1024 * 1024;

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isoDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v;
const text = (v, max, min = 1) => typeof v === 'string' && v.trim().length >= min && v.length <= max && !v.includes('\0');
const optional = (v, max) => v == null || v === '' || text(v, max);
const fail = (status, message) => Object.assign(new Error(message), {status});
const todayOf = q => isoDate(q) ? q : new Date().toISOString().slice(0, 10);

async function settings(pool, userId) {
  await pool.query('INSERT IGNORE INTO train_settings(user_id) VALUES(?)', [userId]);
  const row = (await pool.query('SELECT drill_target, seeded FROM train_settings WHERE user_id=?', [userId])).rows[0];
  if (!row.seeded) {
    // First use: the thoughts already collected in Journey become the memorisation list.
    await pool.transaction(async db => {
      const fresh = await db.query('UPDATE train_settings SET seeded=1 WHERE user_id=? AND seeded=0', [userId]);
      if (!fresh.rowCount) return;
      let position = 0;
      for (const q of quotes) await db.query('INSERT INTO memory_texts(user_id,id,position,title,body,author) VALUES(?,?,?,?,?,?)', [userId, randomUUID(), ++position, q.category + ' · ' + q.author, q.text, q.author]);
    });
  }
  return {drill_target: row.drill_target};
}

async function customVocab(pool, userId) {
  return (await pool.query('SELECT id,de,mk,type,explanation_de FROM vocab_custom WHERE user_id=? ORDER BY created_at DESC', [userId])).rows
    .map(v => ({...v, id: 'c-' + v.id, level: 'Мои', sources: ['Мои зборови'], custom: true, article: /^(der|die|das) /.exec(v.de)?.[1]}));
}

function withProgress(item, progress, target, now) {
  const p = progress.get(item.id);
  const status = !p || (!p.reps && !p.mastered_at) ? 'new' : !p.mastered_at ? 'learning' : (p.due_at && Date.parse(p.due_at) <= now ? 'due' : 'mastered');
  return {...item, progress: {reps: p?.reps || 0, target, mistakes: p?.mistakes || 0, stage: p?.stage || 0, due_at: p?.due_at || null, status}};
}

export async function training({path, method, req, res, userId, pool, body, send, query}) {
  if (!path.startsWith('/api/v1/train/')) return false;
  const reply = (status, data) => { send(status, data); return true; };
  const route = path.slice('/api/v1/train/'.length).split('/');
  const today = todayOf(query.get('date'));
  const {drill_target: target} = await settings(pool, userId);

  // ---------- overview ----------
  if (route[0] === 'today' && method === 'GET') {
    const progress = (await pool.query('SELECT item_id,reps,mastered_at,due_at FROM vocab_progress WHERE user_id=?', [userId])).rows;
    const now = Date.now();
    const texts = (await pool.query('SELECT COUNT(*) AS n FROM memory_texts WHERE user_id=? AND active=1', [userId])).rows[0].n;
    const recalled = (await pool.query('SELECT COUNT(DISTINCT text_id) AS n FROM recall_attempts WHERE user_id=? AND date=? AND perfect=1', [userId, today])).rows[0].n;
    const habits = (await pool.query('SELECT COUNT(*) AS n FROM habits WHERE user_id=? AND archived=0', [userId])).rows[0].n;
    const habitsDone = (await pool.query("SELECT COUNT(*) AS n FROM habit_logs l JOIN habits h ON h.user_id=l.user_id AND h.id=l.habit_id WHERE l.user_id=? AND l.date=? AND h.archived=0", [userId, today])).rows[0].n;
    const books = (await pool.query("SELECT id,title,pages,current_page,DATE_FORMAT(target_date,'%Y-%m-%d') AS target_date FROM books WHERE user_id=? AND status='reading' ORDER BY created_at", [userId])).rows;
    const read = (await pool.query('SELECT book_id, SUM(end_page-start_page) AS pages FROM reading_sessions WHERE user_id=? AND date=? GROUP BY book_id', [userId, today])).rows;
    const readMap = new Map(read.map(r => [r.book_id, Number(r.pages)]));
    return reply(200, {
      date: today,
      drill: {target, learning: progress.filter(p => !p.mastered_at && p.reps > 0).length, due: progress.filter(p => p.mastered_at && p.due_at && Date.parse(p.due_at) <= now).length, mastered: progress.filter(p => p.mastered_at).length, total: vocabBase.length},
      memory: {total: Number(texts), perfectToday: Number(recalled)},
      habits: {total: Number(habits), doneToday: Number(habitsDone)},
      // Today's goal is fixed from the page where the day started, so reading does not move it.
      books: books.map(b => { const readToday = readMap.get(b.id) || 0; return {...b, quota: readingQuota({...b, current_page: Math.max(0, b.current_page - readToday)}, today), readToday}; })
    });
  }
  if (route[0] === 'settings') {
    if (method === 'GET') return reply(200, {drill_target: target});
    if (method === 'PUT') {
      const input = await body();
      if (!Number.isInteger(input?.drill_target) || input.drill_target < 1 || input.drill_target > 50) return reply(422, {error: 'Target must be 1–50'});
      await pool.query('UPDATE train_settings SET drill_target=? WHERE user_id=?', [input.drill_target, userId]);
      return reply(200, {drill_target: input.drill_target});
    }
  }
  if (route[0] === 'grammar' && method === 'GET') return reply(200, grammar);

  // ---------- Exams (Goethe style) and the Lernen progress transfer ----------
  if (route[0] === 'exams') {
    if (route.length === 1 && method === 'GET') {
      const rows = (await pool.query('SELECT id, course, upto, started_at, submitted_at, score, total, percent, passed, late FROM exams WHERE user_id=? ORDER BY started_at DESC LIMIT 30', [userId])).rows;
      return reply(200, rows.map(r => ({id: r.id, course: r.course, upto: r.upto, started: r.started_at, submitted: r.submitted_at, score: r.score, total: r.total, percent: r.percent, passed: r.passed == null ? null : !!r.passed, late: !!r.late})));
    }
    if (route.length === 1 && method === 'POST') {
      const input = await body();
      const c = await course(String(input?.course || ''));
      if (!c) return reply(404, {error: 'Курсот не постои'});
      const upto = typeof input.upto === 'string' ? input.upto : '';
      const seed = (Math.random() * 2 ** 32) >>> 0, rand = rng(seed);
      const parts = pickExam(c, upto, rand);
      if (!parts) return reply(422, {error: 'Нема доволно вежби за испит'});
      const id = randomUUID(), started = Date.now(), deadline = started + EXAM_MINUTES * 60000;
      await pool.query('INSERT INTO exams(id,user_id,course,upto,parts,started_at,deadline) VALUES(?,?,?,?,?,?,?)', [id, userId, c.id, upto, JSON.stringify(parts), new Date(started), new Date(deadline)]);
      const items = new Map(c.lessons.flatMap(l => l.items.map(i => [i.id, {item: i, texts: l.texts || {}}])));
      return reply(201, {id, course: {id: c.id, short: c.short}, minutes: EXAM_MINUTES, deadline: new Date(deadline).toISOString(),
        parts: parts.map(p => ({...PARTS.find(x => x.id === p.id), questions: p.items.map(i => publicItem(items.get(i).item, rand, items.get(i).texts))}))});
    }
    const exam = (await pool.query('SELECT * FROM exams WHERE id=? AND user_id=?', [route[1] || '', userId])).rows[0];
    if (!exam) return reply(404, {error: 'Испитот не постои'});
    if (route.length === 2 && method === 'GET') return reply(200, {id: exam.id, course: exam.course, submitted: exam.submitted_at, result: exam.result ? JSON.parse(exam.result) : null});
    if (route[2] === 'submit' && method === 'POST') {
      if (exam.submitted_at) return reply(409, {error: 'Испитот е веќе предаден', result: JSON.parse(exam.result)});
      const input = await body();
      const c = await course(exam.course);
      const items = new Map(c.lessons.flatMap(l => l.items.map(i => [i.id, i])));
      const parts = JSON.parse(exam.parts), now = Date.now();
      const result = gradeExam(parts, items, input?.answers || {}, {startedAt: new Date(exam.started_at).getTime(), deadline: new Date(exam.deadline).getTime(), submittedAt: now});
      const done = await pool.query('UPDATE exams SET submitted_at=?, score=?, total=?, percent=?, passed=?, late=?, result=? WHERE id=? AND submitted_at IS NULL',
        [new Date(now), result.score, result.total, result.percent, result.passed ? 1 : 0, result.late ? 1 : 0, JSON.stringify(result), exam.id]);
      if (!done.rowCount) return reply(409, {error: 'Испитот е веќе предаден'});
      await pool.query("INSERT INTO study_log(user_id,source,course,lesson,mode,score,total,secs,at) VALUES(?,'pro',?,?,'exam',?,?,?,?)", [userId, exam.course, exam.upto, result.score, result.total, result.secs, new Date(now)]);
      return reply(200, result);
    }
    return reply(405, {error: 'Method not allowed'});
  }
  if (route[0] === 'lernen-import' && method === 'POST') {
    const input = await body();
    if (input?.confirm !== true) return reply(422, {error: 'confirm required'});
    const index = new Map();
    for (const ci of courseIndex) { const c = await course(ci.id); for (const l of c.lessons) for (const i of l.items) index.set(i.id, {course: c.id, lesson: l.id}); }
    try { return reply(200, {ok: true, counts: await importLernenProgress(pool, userId, index, new Set(courseIndex.map(c => c.id)))}); }
    catch (e) { if (e.status) return reply(e.status, {error: e.message}); throw e; }
  }

  // ---------- Lernen courses ----------
  if (route[0] === 'courses') {
    if (route.length === 1 && method === 'GET') {
      const rows = (await pool.query('SELECT course, lesson, COUNT(*) AS seen, SUM(learned_at IS NOT NULL) AS learned FROM lesson_progress WHERE user_id=? GROUP BY course, lesson', [userId])).rows;
      const key = new Map(rows.map(r => [r.course + '/' + r.lesson, {seen: Number(r.seen), learned: Number(r.learned)}]));
      return reply(200, courseIndex.map(c => ({...c, lessons: c.lessons.map(l => ({...l, ...(key.get(c.id + '/' + l.id) || {seen: 0, learned: 0})}))})));
    }
    const c = await course(route[1]);
    const lesson = c?.lessons.find(l => l.id === route[2]);
    if (!lesson) return reply(404, {error: 'Lesson not found'});
    if (route.length === 3 && method === 'GET') {
      const progress = (await pool.query('SELECT item_id, right_count, wrong_count, streak, learned_at FROM lesson_progress WHERE user_id=? AND course=? AND lesson=?', [userId, c.id, lesson.id])).rows;
      return reply(200, {course: {id: c.id, title: c.title, short: c.short}, ...lesson, vocabIds: lesson.vocab.map(v => vocabByDe.get(v.de.toLowerCase())).filter(Boolean),
        progress: Object.fromEntries(progress.map(p => [p.item_id, {right: p.right_count, wrong: p.wrong_count, streak: p.streak, learned: !!p.learned_at}]))});
    }
    if (route[3] === 'answer' && method === 'POST') {
      const input = await body();
      const item = lesson.items.find(i => i.id === input?.item);
      if (!item || (input.answer != null && (typeof input.answer !== 'string' || input.answer.length > 500))) return reply(422, {error: 'Invalid answer'});
      const ok = gradeItem(item, input.answer, input.ok);
      await pool.query(`INSERT INTO lesson_progress(user_id,item_id,course,lesson,right_count,wrong_count,streak,learned_at) VALUES(?,?,?,?,?,?,?,NULL)
        ON DUPLICATE KEY UPDATE right_count=right_count+VALUES(right_count), wrong_count=wrong_count+VALUES(wrong_count), streak=IF(VALUES(right_count)=1, streak+1, 0),
        learned_at=IF(learned_at IS NULL AND VALUES(right_count)=1 AND streak>=2, UTC_TIMESTAMP(3), learned_at), last_at=UTC_TIMESTAMP(3)`,
        [userId, item.id, c.id, lesson.id, ok ? 1 : 0, ok ? 0 : 1, ok ? 1 : 0]);
      const p = (await pool.query('SELECT right_count, wrong_count, streak, learned_at FROM lesson_progress WHERE user_id=? AND item_id=?', [userId, item.id])).rows[0];
      return reply(200, {ok, expected: ok ? undefined : (item.k === 'mc' || item.k === 'tf' ? item.o[0] : item.k === 'gap' || item.k === 'ord' ? item.a[0] : undefined), progress: {right: p.right_count, wrong: p.wrong_count, streak: p.streak, learned: !!p.learned_at}});
    }
  }

  // ---------- German vocabulary ----------
  if (route[0] === 'vocab') {
    if (route.length === 1 && method === 'GET') {
      const progress = new Map((await pool.query('SELECT item_id AS id,reps,mistakes,stage,mastered_at,due_at FROM vocab_progress WHERE user_id=?', [userId])).rows.map(r => [r.id, r]));
      const all = [...await customVocab(pool, userId), ...vocabBase];
      const level = query.get('level'), type = query.get('type'), status = query.get('status'), term = (query.get('q') || '').trim().toLowerCase();
      const now = Date.now();
      let list = all.map(v => withProgress(v, progress, target, now));
      if (level) list = list.filter(v => v.level === level);
      if (type) list = list.filter(v => v.type === type);
      if (status) list = list.filter(v => v.progress.status === status);
      if (term) list = list.filter(v => v.de.toLowerCase().includes(term) || v.mk.toLowerCase().includes(term));
      const ids = query.get('ids');
      if (ids) { const set = new Set(ids.split(',').slice(0, 500)); list = list.filter(v => set.has(v.id)); }
      if (status === 'due') list.sort((a, b) => Date.parse(a.progress.due_at) - Date.parse(b.progress.due_at));
      const offset = Math.max(0, Number(query.get('offset')) || 0), limit = Math.min(200, Math.max(1, Number(query.get('limit')) || 50));
      return reply(200, {total: list.length, items: list.slice(offset, offset + limit)});
    }
    if (route[1] === 'custom' && route.length === 2 && method === 'POST') {
      const input = await body();
      if (!text(input?.de, 200) || !text(input.mk, 300) || !optional(input.explanation_de, 1000) || !['noun', 'verb', 'adj', 'phrase'].includes(input.type || 'phrase')) return reply(422, {error: 'Invalid word'});
      const id = randomUUID();
      await pool.query('INSERT INTO vocab_custom(user_id,id,de,mk,type,explanation_de) VALUES(?,?,?,?,?,?)', [userId, id, input.de.trim(), input.mk.trim(), input.type || 'phrase', input.explanation_de?.trim() || null]);
      return reply(201, {id: 'c-' + id});
    }
    if (route[1] === 'custom' && uuid.test(route[2] || '') && method === 'DELETE') {
      await pool.query('DELETE FROM vocab_custom WHERE user_id=? AND id=?', [userId, route[2]]);
      await pool.query('DELETE FROM vocab_progress WHERE user_id=? AND item_id=?', [userId, 'c-' + route[2]]);
      return reply(200, {ok: true});
    }
    if (route.length === 3 && route[2] === 'rep' && method === 'POST') {
      const id = route[1];
      let item = vocabById.get(id);
      if (!item && /^c-/.test(id) && uuid.test(id.slice(2))) item = (await customVocab(pool, userId)).find(v => v.id === id);
      if (!item) return reply(404, {error: 'Unknown word'});
      const input = await body();
      if (typeof input?.de !== 'string' || typeof input.mk !== 'string' || input.de.length > 300 || input.mk.length > 300) return reply(422, {error: 'Invalid answer'});
      const result = checkDrill(item, input.de, input.mk);
      const progress = await pool.transaction(async db => {
        await db.query('INSERT IGNORE INTO vocab_progress(user_id,item_id) VALUES(?,?)', [userId, id]);
        const p = (await db.query('SELECT reps,mistakes,stage,mastered_at,due_at FROM vocab_progress WHERE user_id=? AND item_id=? FOR UPDATE', [userId, id])).rows[0];
        const review = !!p.mastered_at;
        if (!result.ok) {
          // A wrong review sends the word back to tomorrow; a wrong drill rep only counts the mistake.
          if (review) await db.query('UPDATE vocab_progress SET mistakes=mistakes+1,stage=1,due_at=?,last_at=UTC_TIMESTAMP(3) WHERE user_id=? AND item_id=?', [nextReview(0), userId, id]);
          else await db.query('UPDATE vocab_progress SET mistakes=mistakes+1,last_at=UTC_TIMESTAMP(3) WHERE user_id=? AND item_id=?', [userId, id]);
        } else if (review) {
          await db.query('UPDATE vocab_progress SET stage=stage+1,due_at=?,last_at=UTC_TIMESTAMP(3) WHERE user_id=? AND item_id=?', [nextReview(p.stage), userId, id]);
        } else if (p.reps + 1 >= target) {
          await db.query('UPDATE vocab_progress SET reps=?,stage=1,mastered_at=UTC_TIMESTAMP(3),due_at=?,last_at=UTC_TIMESTAMP(3) WHERE user_id=? AND item_id=?', [target, nextReview(0), userId, id]);
        } else {
          await db.query('UPDATE vocab_progress SET reps=reps+1,last_at=UTC_TIMESTAMP(3) WHERE user_id=? AND item_id=?', [userId, id]);
        }
        return (await db.query('SELECT reps,mistakes,stage,mastered_at,due_at FROM vocab_progress WHERE user_id=? AND item_id=?', [userId, id])).rows[0];
      });
      return reply(200, {...result, expected: result.ok ? undefined : {de: item.de, mk: item.mk}, progress: {...progress, target}});
    }
    if (route.length === 3 && route[2] === 'reset' && method === 'POST') {
      await pool.query('DELETE FROM vocab_progress WHERE user_id=? AND item_id=?', [userId, route[1]]);
      return reply(200, {ok: true});
    }
  }

  // ---------- memorised texts ----------
  if (route[0] === 'memory') {
    const id = route[1];
    if (!id && method === 'GET') {
      const texts = (await pool.query('SELECT id,position,title,body,author,stage,perfect_days,active,version FROM memory_texts WHERE user_id=? ORDER BY position,created_at', [userId])).rows;
      const attempts = (await pool.query("SELECT text_id, MAX(perfect) AS perfect, MAX(accuracy) AS best, COUNT(*) AS tries FROM recall_attempts WHERE user_id=? AND date=? GROUP BY text_id", [userId, today])).rows;
      const map = new Map(attempts.map(a => [a.text_id, {perfect: !!Number(a.perfect), best: Number(a.best), tries: Number(a.tries)}]));
      const days = (await pool.query("SELECT DATE_FORMAT(date,'%Y-%m-%d') AS date, COUNT(DISTINCT CASE WHEN perfect=1 THEN text_id END) AS perfect FROM recall_attempts WHERE user_id=? AND date >= ? - INTERVAL 120 DAY GROUP BY date ORDER BY date", [userId, today])).rows;
      return reply(200, {texts: texts.map(t => ({...t, active: !!t.active, today: map.get(t.id) || null})), days: days.map(d => ({date: d.date, perfect: Number(d.perfect)}))});
    }
    if (!id && method === 'POST') {
      const input = await body();
      if (!text(input?.title, 200) || !text(input.body, 5000) || !optional(input.author, 200)) return reply(422, {error: 'Invalid text'});
      const position = Number((await pool.query('SELECT COALESCE(MAX(position),0) AS p FROM memory_texts WHERE user_id=?', [userId])).rows[0].p) + 1;
      const newId = randomUUID();
      await pool.query('INSERT INTO memory_texts(user_id,id,position,title,body,author) VALUES(?,?,?,?,?,?)', [userId, newId, position, input.title.trim(), input.body.trim(), input.author?.trim() || null]);
      return reply(201, {id: newId});
    }
    if (!uuid.test(id || '')) return reply(404, {error: 'Not found'});
    if (route.length === 2 && method === 'PUT') {
      const input = await body();
      if (!text(input?.title, 200) || !text(input.body, 5000) || !optional(input.author, 200) || !Number.isInteger(input.position) || typeof input.active !== 'boolean' || !Number.isInteger(input.version)) return reply(422, {error: 'Invalid text'});
      const r = await pool.query('UPDATE memory_texts SET title=?,body=?,author=?,position=?,active=?,version=version+1 WHERE user_id=? AND id=? AND version=?', [input.title.trim(), input.body.trim(), input.author?.trim() || null, input.position, input.active ? 1 : 0, userId, id, input.version]);
      return r.rowCount ? reply(200, {ok: true}) : reply(409, {error: 'Changed elsewhere'});
    }
    if (route.length === 2 && method === 'DELETE') {
      await pool.query('DELETE FROM memory_texts WHERE user_id=? AND id=?', [userId, id]);
      return reply(200, {ok: true});
    }
    if (route[2] === 'recall' && method === 'POST') {
      const input = await body();
      if (typeof input?.typed !== 'string' || input.typed.length > 6000) return reply(422, {error: 'Invalid answer'});
      const t = (await pool.query('SELECT body,stage,perfect_days FROM memory_texts WHERE user_id=? AND id=?', [userId, id])).rows[0];
      if (!t) return reply(404, {error: 'Not found'});
      const result = compareText(t.body, input.typed);
      const missed = result.tokens.filter(x => x.status !== 'ok').map(x => x.word);
      const firstPerfectToday = result.perfect && !(await pool.query('SELECT 1 FROM recall_attempts WHERE user_id=? AND text_id=? AND date=? AND perfect=1 LIMIT 1', [userId, id, today])).rowCount;
      await pool.query('INSERT INTO recall_attempts(user_id,text_id,date,accuracy,perfect,missed) VALUES(?,?,?,?,?,?)', [userId, id, today, result.accuracy, result.perfect ? 1 : 0, JSON.stringify(missed.slice(0, 200))]);
      if (firstPerfectToday) await pool.query('UPDATE memory_texts SET perfect_days=perfect_days+1, stage=LEAST(3,perfect_days+1) WHERE user_id=? AND id=?', [userId, id]);
      return reply(200, {...result, perfectDays: t.perfect_days + (firstPerfectToday ? 1 : 0)});
    }
  }

  // ---------- habits ----------
  if (route[0] === 'habits') {
    const id = route[1];
    const validHabit = h => text(h?.name, 120) && optional(h.identity, 200) && ['build', 'quit'].includes(h.kind || 'build') && ['morning', 'day', 'evening'].includes(h.slot || 'day') && optional(h.icon, 8);
    if (!id && method === 'GET') {
      const habits = (await pool.query('SELECT id,name,identity,kind,slot,icon,position,version FROM habits WHERE user_id=? AND archived=0 ORDER BY position,created_at', [userId])).rows;
      const logs = (await pool.query("SELECT habit_id, DATE_FORMAT(date,'%Y-%m-%d') AS date, status FROM habit_logs WHERE user_id=? AND date >= ? - INTERVAL 370 DAY ORDER BY date", [userId, today])).rows;
      const month = today.slice(0, 7);
      return reply(200, habits.map(h => {
        const own = logs.filter(l => l.habit_id === h.id).map(l => ({date: l.date, status: l.status}));
        return {...h, logs: own, streak: habitStreak(own, today), today: own.find(l => l.date === today)?.status || null, skipsThisMonth: own.filter(l => l.status === 'skip' && l.date.startsWith(month)).length};
      }));
    }
    if (!id && method === 'POST') {
      const input = await body();
      if (!validHabit(input)) return reply(422, {error: 'Invalid habit'});
      const position = Number((await pool.query('SELECT COALESCE(MAX(position),0) AS p FROM habits WHERE user_id=?', [userId])).rows[0].p) + 1;
      const newId = randomUUID();
      await pool.query('INSERT INTO habits(user_id,id,name,identity,kind,slot,icon,position) VALUES(?,?,?,?,?,?,?,?)', [userId, newId, input.name.trim(), input.identity?.trim() || null, input.kind || 'build', input.slot || 'day', input.icon || null, position]);
      return reply(201, {id: newId});
    }
    if (!uuid.test(id || '')) return reply(404, {error: 'Not found'});
    if (route.length === 2 && method === 'PUT') {
      const input = await body();
      if (!validHabit(input) || !Number.isInteger(input.version)) return reply(422, {error: 'Invalid habit'});
      const r = await pool.query('UPDATE habits SET name=?,identity=?,kind=?,slot=?,icon=?,version=version+1 WHERE user_id=? AND id=? AND version=?', [input.name.trim(), input.identity?.trim() || null, input.kind || 'build', input.slot || 'day', input.icon || null, userId, id, input.version]);
      return r.rowCount ? reply(200, {ok: true}) : reply(409, {error: 'Changed elsewhere'});
    }
    if (route.length === 2 && method === 'DELETE') {
      await pool.query('UPDATE habits SET archived=1 WHERE user_id=? AND id=?', [userId, id]);
      return reply(200, {ok: true});
    }
    if (route[2] === 'log' && isoDate(route[3])) {
      if (!(await pool.query('SELECT 1 FROM habits WHERE user_id=? AND id=?', [userId, id])).rowCount) return reply(404, {error: 'Not found'});
      if (route[3] > today) return reply(422, {error: 'Future date'});
      if (method === 'PUT') {
        const input = await body();
        if (!['done', 'skip'].includes(input?.status)) return reply(422, {error: 'Invalid status'});
        if (input.status === 'skip') {
          const skips = (await pool.query("SELECT COUNT(*) AS n FROM habit_logs WHERE user_id=? AND habit_id=? AND status='skip' AND DATE_FORMAT(date,'%Y-%m')=? AND date<>?", [userId, id, route[3].slice(0, 7), route[3]])).rows[0].n;
          if (Number(skips) >= 4) return reply(422, {error: 'Максимум 4 паузи месечно'});
        }
        await pool.query('INSERT INTO habit_logs(user_id,habit_id,date,status) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE status=VALUES(status)', [userId, id, route[3], input.status]);
        return reply(200, {ok: true});
      }
      if (method === 'DELETE') {
        await pool.query('DELETE FROM habit_logs WHERE user_id=? AND habit_id=? AND date=?', [userId, id, route[3]]);
        return reply(200, {ok: true});
      }
    }
  }

  // ---------- books ----------
  if (route[0] === 'books') {
    const id = route[1];
    const validBook = b => text(b?.title, 300) && optional(b.author, 200) && Number.isInteger(b.pages) && b.pages >= 1 && b.pages <= 20000
      && (b.target_date == null || b.target_date === '' || isoDate(b.target_date)) && (b.current_page == null || (Number.isInteger(b.current_page) && b.current_page >= 0 && b.current_page <= b.pages));
    const columns = "id,title,author,pages,current_page,DATE_FORMAT(start_date,'%Y-%m-%d') AS start_date,DATE_FORMAT(target_date,'%Y-%m-%d') AS target_date,status,file_name,file_size,version";
    if (!id && method === 'GET') {
      const books = (await pool.query(`SELECT ${columns} FROM books WHERE user_id=? ORDER BY status='done', created_at DESC`, [userId])).rows;
      const sessions = (await pool.query("SELECT book_id, DATE_FORMAT(date,'%Y-%m-%d') AS date, SUM(end_page-start_page) AS pages, SUM(minutes) AS minutes FROM reading_sessions WHERE user_id=? AND date >= ? - INTERVAL 60 DAY GROUP BY book_id,date ORDER BY date", [userId, today])).rows;
      const highlights = (await pool.query('SELECT book_id, COUNT(*) AS n FROM highlights WHERE user_id=? GROUP BY book_id', [userId])).rows;
      return reply(200, books.map(b => {
        const own = sessions.filter(s => s.book_id === b.id).map(s => ({date: s.date, pages: Number(s.pages), minutes: Number(s.minutes)}));
        const minutes = own.reduce((a, s) => a + s.minutes, 0), pages = own.reduce((a, s) => a + s.pages, 0);
        const readToday = own.find(s => s.date === today)?.pages || 0;
        return {...b, quota: readingQuota({...b, current_page: Math.max(0, b.current_page - readToday)}, today), readToday, sessions: own, pagesPerHour: minutes ? Math.round(pages / minutes * 60) : null, highlights: Number(highlights.find(h => h.book_id === b.id)?.n || 0)};
      }));
    }
    if (!id && method === 'POST') {
      const input = await body();
      if (!validBook(input)) return reply(422, {error: 'Invalid book'});
      const newId = randomUUID();
      await pool.query('INSERT INTO books(user_id,id,title,author,pages,current_page,start_date,target_date) VALUES(?,?,?,?,?,?,?,?)', [userId, newId, input.title.trim(), input.author?.trim() || null, input.pages, input.current_page || 0, today, input.target_date || null]);
      return reply(201, {id: newId});
    }
    if (!uuid.test(id || '')) return reply(404, {error: 'Not found'});
    const book = (await pool.query(`SELECT ${columns} FROM books WHERE user_id=? AND id=?`, [userId, id])).rows[0];
    if (!book) return reply(404, {error: 'Not found'});
    if (route.length === 2 && method === 'PUT') {
      const input = await body();
      if (!validBook(input) || !['reading', 'paused', 'done'].includes(input.status) || !Number.isInteger(input.version)) return reply(422, {error: 'Invalid book'});
      const r = await pool.query('UPDATE books SET title=?,author=?,pages=?,current_page=?,target_date=?,status=?,version=version+1 WHERE user_id=? AND id=? AND version=?', [input.title.trim(), input.author?.trim() || null, input.pages, input.current_page ?? book.current_page, input.target_date || null, input.status, userId, id, input.version]);
      return r.rowCount ? reply(200, {ok: true}) : reply(409, {error: 'Changed elsewhere'});
    }
    if (route.length === 2 && method === 'DELETE') {
      await pool.query('DELETE FROM books WHERE user_id=? AND id=?', [userId, id]);
      await rm(join(booksDir, userId, id), {force: true});
      return reply(200, {ok: true});
    }
    if (route[2] === 'session' && method === 'POST') {
      const input = await body();
      const end = input?.end_page, start = input?.start_page ?? book.current_page;
      if (!Number.isInteger(end) || !Number.isInteger(start) || start < 0 || end < start || end > book.pages || !Number.isInteger(input.minutes ?? 0) || (input.minutes ?? 0) < 0 || (input.minutes ?? 0) > 1440) return reply(422, {error: 'Invalid session'});
      await pool.transaction(async db => {
        await db.query('INSERT INTO reading_sessions(user_id,book_id,date,start_page,end_page,minutes) VALUES(?,?,?,?,?,?)', [userId, id, today, start, end, input.minutes || 0]);
        await db.query("UPDATE books SET current_page=GREATEST(current_page,?), status=IF(GREATEST(current_page,?)>=pages,'done',status), version=version+1 WHERE user_id=? AND id=?", [end, end, userId, id]);
      });
      return reply(201, {ok: true});
    }
    if (route[2] === 'highlights') {
      if (route.length === 3 && method === 'GET') return reply(200, (await pool.query('SELECT id,page,text,note,created_at FROM highlights WHERE user_id=? AND book_id=? ORDER BY page,created_at', [userId, id])).rows);
      if (route.length === 3 && method === 'POST') {
        const input = await body();
        if (!text(input?.text, 3000) || !optional(input.note, 1000) || !(input.page == null || (Number.isInteger(input.page) && input.page >= 1 && input.page <= book.pages))) return reply(422, {error: 'Invalid highlight'});
        const hid = randomUUID();
        await pool.query('INSERT INTO highlights(user_id,id,book_id,page,text,note) VALUES(?,?,?,?,?,?)', [userId, hid, id, input.page ?? null, input.text.trim(), input.note?.trim() || null]);
        return reply(201, {id: hid});
      }
      const hid = route[3];
      if (uuid.test(hid || '') && route.length === 4 && method === 'DELETE') {
        await pool.query('DELETE FROM highlights WHERE user_id=? AND book_id=? AND id=?', [userId, id, hid]);
        return reply(200, {ok: true});
      }
      if (uuid.test(hid || '') && route[4] === 'memorize' && method === 'POST') {
        const h = (await pool.query('SELECT text,page FROM highlights WHERE user_id=? AND book_id=? AND id=?', [userId, id, hid])).rows[0];
        if (!h) return reply(404, {error: 'Not found'});
        const position = Number((await pool.query('SELECT COALESCE(MAX(position),0) AS p FROM memory_texts WHERE user_id=?', [userId])).rows[0].p) + 1;
        const mid = randomUUID();
        await pool.query('INSERT INTO memory_texts(user_id,id,position,title,body,author) VALUES(?,?,?,?,?,?)', [userId, mid, position, (book.title + (h.page ? ' · стр. ' + h.page : '')).slice(0, 200), h.text.slice(0, 5000), book.author]);
        return reply(201, {id: mid});
      }
    }
    if (route[2] === 'file') {
      const dir = join(booksDir, userId), file = join(dir, id);
      if (method === 'PUT') {
        const size = Number(req.headers['content-length'] || 0);
        const name = decodeURIComponent(String(req.headers['x-file-name'] || 'book.pdf')).replace(/[\p{Cc}/\\]/gu, '').slice(0, 200) || 'book.pdf';
        const type = String(req.headers['content-type'] || '');
        if (!/^application\/(pdf|epub\+zip)$/.test(type)) throw fail(415, 'PDF or EPUB only');
        if (!size || size > bookLimit) throw fail(413, 'File must be 1 byte to 100 MB');
        await mkdir(dir, {recursive: true, mode: 0o700});
        const temp = file + '.upload';
        let written = 0;
        await new Promise((resolve, reject) => {
          const out = createWriteStream(temp, {mode: 0o600});
          req.on('data', chunk => { written += chunk.length; if (written > bookLimit) { req.destroy(); out.destroy(); reject(fail(413, 'Too large')); } });
          req.pipe(out); out.on('finish', resolve); out.on('error', reject); req.on('error', reject);
        });
        await rename(temp, file);
        await pool.query('UPDATE books SET file_name=?,file_size=? WHERE user_id=? AND id=?', [name, written, userId, id]);
        return reply(200, {ok: true, size: written});
      }
      if (method === 'GET') {
        if (!book.file_name) return reply(404, {error: 'No file'});
        const info = await stat(file).catch(() => null);
        if (!info) return reply(404, {error: 'File missing'});
        res.statusCode = 200;
        res.setHeader('Content-Type', /\.epub$/i.test(book.file_name) ? 'application/epub+zip' : 'application/pdf');
        res.setHeader('Content-Length', info.size);
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('Content-Disposition', "inline; filename*=UTF-8''" + encodeURIComponent(book.file_name));
        createReadStream(file).pipe(res);
        return true;
      }
    }
  }
  return reply(404, {error: 'Not found'});
}
