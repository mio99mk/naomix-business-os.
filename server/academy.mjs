import {lessons} from '../content/academy-content.mjs';
import {assess, revision, thresholdValid} from '../lib/academy.mjs';
const catalog = new Set(lessons.map(lesson=>lesson.id));
const parseAttempt = row => ({...row, answers: JSON.parse(row.answers)});
export async function academy({path,method,userId,pool,body,send}) {
  if (!path.startsWith('/api/v1/academy/')) return false;
  const reply=(status,data)=>{send(status,data);return true;};
  if (path === '/api/v1/academy/state' && method === 'GET') {
    const [preferences, attempts, practice] = await Promise.all([
      pool.query('SELECT threshold FROM academy_preferences WHERE user_id=?',[userId]),
      pool.query('SELECT a.lesson_id, a.answers, a.score, a.threshold, a.streak, a.due_at, a.created_at FROM academy_attempts a JOIN (SELECT lesson_id, MAX(id) AS id FROM academy_attempts WHERE user_id=? AND revision=? GROUP BY lesson_id) latest ON latest.id=a.id ORDER BY a.lesson_id',[userId,revision]),
      pool.query('SELECT lesson_id,note,confidence,updated_at FROM academy_practice WHERE user_id=? AND revision=?',[userId,revision])
    ]);
    return reply(200,{threshold:preferences.rows[0]?.threshold??95,attempts:attempts.rows.map(parseAttempt),practice:practice.rows});
  }
  if (path === '/api/v1/academy/threshold' && method === 'PUT') {
    const input=await body();
    if (!thresholdValid(input?.threshold)) return reply(422,{error:'Threshold must be an integer from 1 to 100'});
    await pool.query('INSERT INTO academy_preferences(user_id,threshold) VALUES(?,?) ON DUPLICATE KEY UPDATE threshold=VALUES(threshold)',[userId,input.threshold]);
    return reply(200,{threshold:input.threshold});
  }
  const route=path.match(/^\/api\/v1\/academy\/(attempt|practice)\/([a-z]+)$/);
  if (!route || !catalog.has(route[2])) return reply(404,{error:'Unknown lesson'});
  const lesson=route[2];
  if (route[1]==='practice' && method==='DELETE') {
    await pool.query('DELETE FROM academy_practice WHERE user_id=? AND lesson_id=? AND revision=?',[userId,lesson,revision]);
    return reply(200,{ok:true});
  }
  if (route[1]==='practice' && method==='PUT') {
    const input=await body();
    if(typeof input?.note!=='string' || !input.note.trim() || input.note.length>4000 || !Number.isInteger(input.confidence) || input.confidence<1 || input.confidence>5) return reply(422,{error:'Enter evidence and confidence from 1 to 5'});
    await pool.query('INSERT INTO academy_practice(user_id,lesson_id,revision,note,confidence) VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE note=VALUES(note),confidence=VALUES(confidence),updated_at=UTC_TIMESTAMP(3)',[userId,lesson,revision,input.note.trim(),input.confidence]);
    return reply(200,{ok:true});
  }
  if (route[1]==='attempt' && method==='POST') {
    const input=await body();
    if (!Array.isArray(input?.answers) || input.answers.length!==3 || !input.answers.every(a=>Number.isInteger(a)&&a>=0&&a<=2)) return reply(422,{error:'Invalid answer'});
    const row=await pool.transaction(async db=>{
      await db.query('SELECT id FROM users WHERE id=? FOR UPDATE',[userId]);
      const preferences=await db.query('SELECT threshold FROM academy_preferences WHERE user_id=?',[userId]);
      const threshold=preferences.rows[0]?.threshold??95;
      const previous=await db.query('SELECT streak FROM academy_attempts WHERE user_id=? AND lesson_id=? AND revision=? ORDER BY id DESC LIMIT 1',[userId,lesson,revision]);
      const {score,streak,days}=assess(input.answers,threshold,previous.rows[0]?.streak??0);
      const inserted=await db.query('INSERT INTO academy_attempts(user_id,lesson_id,revision,answers,score,threshold,streak,due_at) VALUES(?,?,?,?,?,?,?,UTC_TIMESTAMP(3) + INTERVAL ? DAY)',[userId,lesson,revision,JSON.stringify(input.answers),score,threshold,streak,days]);
      return (await db.query('SELECT lesson_id,answers,score,threshold,streak,due_at,created_at FROM academy_attempts WHERE id=?',[inserted.insertId])).rows[0];
    });
    return reply(201,parseAttempt(row));
  }
  return reply(405,{error:'Unsupported method'});
}
