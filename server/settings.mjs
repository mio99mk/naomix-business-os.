export async function settings({path, method, pool, userId, sessionHash, send}) {
  if (path === '/api/v1/settings/sessions' && method === 'GET') {
    const sessions = await pool.query(
      'SELECT expires_at, id_hash=$2 AS current FROM sessions WHERE user_id=$1 AND expires_at>now() ORDER BY expires_at DESC',
      [userId,sessionHash]);
    send(200,sessions.rows);
    return true;
  }
  if (path === '/api/v1/settings/other-sessions' && method === 'DELETE') {
    const removed = await pool.query('DELETE FROM sessions WHERE user_id=$1 AND id_hash<>$2',[userId,sessionHash]);
    send(200,{removed:removed.rowCount});
    return true;
  }
  const route=/^\/api\/v1\/workspaces\/([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})\/audit$/i.exec(path);
  if (!route || method!=='GET') return false;
  const events=await pool.query(
    "SELECT a.action,a.occurred_at FROM audit_logs a JOIN memberships m ON m.workspace_id=a.workspace_id WHERE m.user_id=$1 AND m.role='owner' AND a.workspace_id=$2 ORDER BY a.id DESC LIMIT 50",
    [userId,route[1]]);
  send(200,events.rows);
  return true;
}
