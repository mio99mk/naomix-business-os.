import {lessons} from '../academy-content.mjs';
import {assess, revision, thresholdValid} from '../lib/academy.mjs';
const catalog = new Set(lessons.map(lesson=>lesson.id));
export async function academy({path,method,userId,pool,body,send}) {
  if (!path.startsWith('/api/v1/academy/')) return false;
  const reply=(status,data)=>{send(status,data);return true;};
  if (path === '/api/v1/academy/state' && method === 'GET') {
    const [preferences, attempts, practice] = await Promise.all([
      pool.query('SELECT threshold FROM academy_preferences WHERE user_id=$1',[userId]),
      pool.query('SELECT DISTINCT ON (lesson_id) lesson_id, answers, score, threshold, streak, due_at, created_at FROM academy_attempts WHERE user_id=$1 AND revision=$2 ORDER BY lesson_id,id DESC',[userId,revision]),
      pool.query('SELECT lesson_id,note,confidence,updated_at FROM academy_practice WHERE user_id=$1 AND revision=$2',[userId,revision])
    ]);
    return reply(200,{threshold:preferences.rows[0]?.threshold??95,attempts:attempts.rows,practice:practice.rows});
  }
  if (path === '/api/v1/academy/threshold' && method === 'PUT') {
    const input=await body();
    if (!thresholdValid(input?.threshold)) return reply(422,{error:'Threshold must be an integer from 1 to 100'});
    await pool.query('INSERT INTO academy_preferences VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET threshold=EXCLUDED.threshold',[userId,input.threshold]);
    return reply(200,{threshold:input.threshold});
  }
  const route=path.match(/^\/api\/v1\/academy\/(attempt|practice)\/([a-z]+)$/);
  if (!route || !catalog.has(route[2])) return reply(404,{error:'Unknown lesson'});
  const lesson=route[2];
  if (route[1]==='practice' && method==='DELETE') {
    await pool.query('DELETE FROM academy_practice WHERE user_id=$1 AND lesson_id=$2 AND revision=$3',[userId,lesson,revision]);
    return reply(200,{ok:true});
  }
  if (route[1]==='practice' && method==='PUT') {
    const input=await body();
    if(typeof input?.note!=='string' || !input.note.trim() || input.note.length>4000 || !Number.isInteger(input.confidence) || input.confidence<1 || input.confidence>5) return reply(422,{error:'Enter evidence and confidence from 1 to 5'});
    await pool.query('INSERT INTO academy_practice(user_id,lesson_id,revision,note,confidence) VALUES($1,$2,$3,$4,$5) ON CONFLICT(user_id,lesson_id,revision) DO UPDATE SET note=EXCLUDED.note,confidence=EXCLUDED.confidence,updated_at=now()',[userId,lesson,revision,input.note.trim(),input.confidence]);
    return reply(200,{ok:true});
  }
  if (route[1]==='attempt' && method==='POST') {
    const input=await body();
    if (!Array.isArray(input?.answers) || input.answers.length!==3 || !input.answers.every(a=>Number.isInteger(a)&&a>=0&&a<=2)) return reply(422,{error:'Invalid answer'});
    const db=await pool.connect();
    try {
      await db.query('BEGIN');
      await db.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[userId]);
      const preferences=await db.query('SELECT threshold FROM academy_preferences WHERE user_id=$1',[userId]);
      const threshold=preferences.rows[0]?.threshold??95;
      const previous=await db.query('SELECT streak FROM academy_attempts WHERE user_id=$1 AND lesson_id=$2 AND revision=$3 ORDER BY id DESC LIMIT 1',[userId,lesson,revision]);
      const {score,streak,days}=assess(input.answers,threshold,previous.rows[0]?.streak??0);
      const result=await db.query("INSERT INTO academy_attempts(user_id,lesson_id,revision,answers,score,threshold,streak,due_at) VALUES($1,$2,$3,$4,$5,$6,$7,now()+$8*interval '1 day') RETURNING lesson_id,answers,score,threshold,streak,due_at,created_at",[userId,lesson,revision,input.answers,score,threshold,streak,days]);
      await db.query('COMMIT');
      return reply(201,result.rows[0]);
    } catch(error) {await db.query('ROLLBACK');throw error;} finally {db.release();}
  }
  return reply(405,{error:'Unsupported method'});
}
