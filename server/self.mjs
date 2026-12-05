const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export const skills = ['communication','discipline','finance','sales','leadership'];
export function validCheck(input) {
  if (!input || !uuid.test(input.habit_id) || !['done','missed','clear'].includes(input.outcome) ||
      typeof input.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(input.day) || input.day.startsWith('0000')) return false;
  const time = Date.parse(input.day);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0,10) === input.day;
}

export async function self({path,method,userId,pool,body,send}) {
  const match = /^\/api\/v1\/workspaces\/([^/]+)\/self(?:\/(check|rating))?$/.exec(path);
  if (!match) return false;
  const [, workspace, resource] = match;
  const reply = (status,value) => {send(status,value);return true;};
  if (!uuid.test(workspace)) return reply(404,{error:'Workspace not found'});
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const allowed = await client.query("SELECT 1 FROM memberships m JOIN workspaces w ON w.id=m.workspace_id WHERE w.id=$1 AND w.kind='personal' AND m.user_id=$2 AND m.role='owner' FOR SHARE",[workspace,userId]);
    if (!allowed.rowCount) return reply(403,{error:'Private personal workspace required'});
    if (method==='GET' && !resource) {
      const records = await client.query("SELECT id,title,status,kind FROM records WHERE workspace_id=$1 AND kind IN ('habit','goal') ORDER BY created_at,id",[workspace]);
      const checks = await client.query("SELECT habit_id,to_char(day,'YYYY-MM-DD') AS day,outcome FROM habit_daily WHERE workspace_id=$1 ORDER BY day DESC",[workspace]);
      const ratings = await client.query('SELECT skill,rating,rated_at FROM skill_ratings WHERE workspace_id=$1',[workspace]);
      return reply(200,{records:records.rows,checks:checks.rows,ratings:ratings.rows});
    }
    if (method!=='PUT' || !resource) return reply(405,{error:'Unsupported method'});
    const input=await body();
    if (resource==='check') {
      if (!validCheck(input)) return reply(422,{error:'Invalid check-in'});
      const habit = await client.query("SELECT 1 FROM records WHERE workspace_id=$1 AND id=$2 AND kind='habit' FOR SHARE",[workspace,input.habit_id]);
      if (!habit.rowCount) return reply(404,{error:'Habit not found'});
      const values=[workspace,input.habit_id,input.day];
      if(input.outcome==='clear') await client.query('DELETE FROM habit_daily WHERE workspace_id=$1 AND habit_id=$2 AND day=$3',values);
      else await client.query('INSERT INTO habit_daily VALUES($1,$2,$3,$4) ON CONFLICT(workspace_id,habit_id,day) DO UPDATE SET outcome=EXCLUDED.outcome',[...values,input.outcome]);
    } else {
      if (!skills.includes(input?.skill) || !Number.isInteger(input.rating) || input.rating<1 || input.rating>5) return reply(422,{error:'Invalid self-assessment'});
      await client.query('INSERT INTO skill_ratings(workspace_id,skill,rating) VALUES($1,$2,$3) ON CONFLICT(workspace_id,skill) DO UPDATE SET rating=EXCLUDED.rating,rated_at=now()',[workspace,input.skill,input.rating]);
    }
    await client.query('INSERT INTO audit_logs(workspace_id,user_id,action) VALUES($1,$2,$3)',[workspace,userId,'self.'+resource]);
    await client.query('COMMIT');
    return reply(200,{ok:true});
  } finally {try {await client.query('ROLLBACK');} finally {client.release();}}
}
