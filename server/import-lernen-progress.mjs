// Brings the owner's progress from naomix.eu Lernen (lernen.sqlite, read-only) into NAOMIX PRO:
// exercise progress (same item ids as the courses here), lesson results and the study log.
// Safe to run again: counters keep the higher value and the Lernen log is replaced, not doubled.
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {journeyDataDir} from './paths.mjs';

const fail = (message, status) => Object.assign(new Error(message), {status});
const at = ts => new Date((Number(ts) || 0) * 1000);

export async function importLernenProgress(pool, userId, itemIndex, courses) {
  const file = join(journeyDataDir(), 'lernen.sqlite');
  if (!existsSync(file)) throw fail('Не ја најдов базата на Lernen (lernen.sqlite) на серверот.', 409);
  const src = new DatabaseSync(file, {readOnly: true});
  const counts = {items: 0, learned: 0, unmatched: 0, lessons: 0, log: 0};
  try {
    const tables = new Set(src.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r => r.name));
    const setting = tables.has('settings') ? src.prepare("SELECT v FROM settings WHERE k='fokus_owner'").get() : null;
    let uid = Number(setting?.v || 0);
    if (!uid && tables.has('users')) uid = Number(src.prepare("SELECT id FROM users WHERE role='admin' ORDER BY id LIMIT 1").get()?.id || 0);
    if (!uid) throw fail('Во Lernen не најдов сметка на сопственикот.', 409);
    if (tables.has('items')) for (const r of src.prepare('SELECT item, ok, bad, streak, last FROM items WHERE uid=?').iterate(uid)) {
      const id = String(r.item).split(/[:/]/).pop();
      const where = itemIndex.get(id);
      if (!where) { counts.unmatched++; continue; }
      const learned = Number(r.streak) >= 2 ? at(r.last) : null;
      await pool.query(`INSERT INTO lesson_progress(user_id,item_id,course,lesson,right_count,wrong_count,streak,learned_at,last_at) VALUES(?,?,?,?,?,?,?,?,?)
        ON DUPLICATE KEY UPDATE right_count=GREATEST(right_count,VALUES(right_count)), wrong_count=GREATEST(wrong_count,VALUES(wrong_count)),
        streak=GREATEST(streak,VALUES(streak)), learned_at=COALESCE(learned_at,VALUES(learned_at)), last_at=GREATEST(last_at,VALUES(last_at))`,
        [userId, id, where.course, where.lesson, Number(r.ok) || 0, Number(r.bad) || 0, Number(r.streak) || 0, learned, at(r.last)]);
      counts.items++; if (learned) counts.learned++;
    }
    if (tables.has('progress')) for (const r of src.prepare('SELECT course, lesson, best, passed, tests, last FROM progress WHERE uid=?').iterate(uid)) {
      if (!courses.has(String(r.course))) continue;
      await pool.query(`INSERT INTO lesson_results(user_id,course,lesson,best,passed,tests,last_at) VALUES(?,?,?,?,?,?,?)
        ON DUPLICATE KEY UPDATE best=GREATEST(best,VALUES(best)), passed=GREATEST(passed,VALUES(passed)), tests=GREATEST(tests,VALUES(tests)), last_at=GREATEST(COALESCE(last_at,VALUES(last_at)),VALUES(last_at))`,
        [userId, String(r.course).slice(0, 20), String(r.lesson).slice(0, 20), Number(r.best) || 0, r.passed ? 1 : 0, Number(r.tests) || 0, at(r.last)]);
      counts.lessons++;
    }
    if (tables.has('log')) {
      await pool.query("DELETE FROM study_log WHERE user_id=? AND source='lernen'", [userId]);
      for (const r of src.prepare('SELECT course, lesson, mode, score, total, secs, ts FROM log WHERE uid=? ORDER BY id').iterate(uid)) {
        await pool.query("INSERT INTO study_log(user_id,source,course,lesson,mode,score,total,secs,at) VALUES(?,'lernen',?,?,?,?,?,?,?)",
          [userId, String(r.course || '').slice(0, 20), String(r.lesson || '').slice(0, 20), String(r.mode || '').slice(0, 20), Number(r.score) || 0, Number(r.total) || 0, Number(r.secs) || 0, at(r.ts)]);
        counts.log++;
      }
    }
  } finally { src.close(); }
  return counts;
}
