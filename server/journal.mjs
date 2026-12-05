import {randomUUID} from 'node:crypto';

const definitions = {
  memory: {table: 'memory_entries', fields: ['title', 'details', 'source', 'category', 'kind', 'status', 'date']},
  ledger: {table: 'ledger_entries', fields: ['title', 'date', 'direction', 'amount', 'currency']}
};
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const bounded = (value, limit) => typeof value === 'string' && value.trim().length > 0 && value.length <= limit && !value.includes('\0');

export function validEntry(resource, entry) {
  if (!bounded(entry?.title, 500) || typeof entry.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date) || entry.date.startsWith('0000')) return false;
  const date = new Date(`${entry.date}T00:00:00Z`);
  if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== entry.date) return false;
  if (resource === 'memory') {
    return typeof entry.details === 'string' && entry.details.length <= 4000 && !entry.details.includes('\0') && bounded(entry.source, 500) && bounded(entry.category, 100)
      && ['fact', 'self_assessment', 'assumption', 'ai_recommendation'].includes(entry.kind) && ['active', 'archived'].includes(entry.status);
  }
  return resource === 'ledger' && ['income', 'expense'].includes(entry.direction) && typeof entry.currency === 'string' && /^[A-Z]{3}$/.test(entry.currency)
    && typeof entry.amount === 'string' && /^(?:0|[1-9]\d{0,15})(?:\.\d{1,2})?$/.test(entry.amount) && /[1-9]/.test(entry.amount);
}

export async function journal({path, method, userId, pool, body, send}) {
  const match = /^\/api\/v1\/workspaces\/([^/]+)\/(memory|ledger|cash-flow)(?:\/([^/]+))?$/.exec(path);
  if (!match) return false;
  const [, workspaceId, resource, id] = match;
  const reply = (status, data) => { send(status, data); return true; };
  if (!uuid.test(workspaceId) || (id && !uuid.test(id))) return reply(404, {error: 'Not found'});
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    const membership = await db.query("SELECT 1 FROM memberships WHERE workspace_id=$1 AND user_id=$2 AND role='owner' FOR SHARE", [workspaceId, userId]);
    if (!membership.rowCount) return reply(403, {error: 'Forbidden'});
    if (resource === 'cash-flow') {
      if (id || method !== 'GET') return reply(405, {error: 'Unsupported method'});
      const summary = await db.query(`SELECT currency,
        COALESCE(sum(amount) FILTER (WHERE direction='income'),0)::text AS income,
        COALESCE(sum(amount) FILTER (WHERE direction='expense'),0)::text AS expense,
        sum(CASE WHEN direction='income' THEN amount ELSE -amount END)::text AS net
        FROM ledger_entries WHERE workspace_id=$1 GROUP BY currency ORDER BY currency`, [workspaceId]);
      return reply(200, summary.rows);
    }
    const {table, fields} = definitions[resource];
    const columns = ['id','version',...fields.map(f => f === 'date' ? 'to_char(date,\'YYYY-MM-DD\') AS date' : f)].join(', ');
    if (method === 'GET') {
      const result = await db.query(`SELECT ${columns} FROM ${table} WHERE workspace_id=$1 ${id ? 'AND id=$2' : 'ORDER BY date DESC,id'}`, id ? [workspaceId,id] : [workspaceId]);
      if (id && !result.rowCount) return reply(404, {error: 'Not found'});
      return reply(200, id ? result.rows[0] : result.rows);
    }
    const create = method === 'POST' && !id;
    if (!create && !(id && ['PUT','DELETE'].includes(method))) return reply(405, {error: 'Unsupported method'});
    const input = await body();
    if (!create && (!Number.isInteger(input?.version) || input.version < 1 || input.version > 2147483647)) return reply(422, {error: 'Invalid version'});
    if (method !== 'DELETE' && !validEntry(resource,input)) return reply(422, {error: 'Invalid entry'});
    const recordId = id || randomUUID();
    let result;
    if (method === 'DELETE') {
      result = await db.query(`DELETE FROM ${table} WHERE workspace_id=$1 AND id=$2 AND version=$3`, [workspaceId,id,input.version]);
    } else {
      const values = fields.map(field => input[field].trim());
      const params = fields.map((_,i) => `$${i+3}`);
      const query = create
        ? `INSERT INTO ${table} (workspace_id,id,${fields}) VALUES ($1,$2,${params})`
        : `UPDATE ${table} SET ${fields.map((f,i) => `${f}=${params[i]}`)},version=version+1 WHERE workspace_id=$1 AND id=$2 AND version=$${fields.length+3}`;
      result = await db.query(`${query} RETURNING ${columns}`, [workspaceId,recordId,...values,...(create ? [] : [input.version])]);
    }
    if (!result.rowCount) return reply(409, {error: 'Missing or stale entry'});
    await db.query('INSERT INTO audit_logs(workspace_id,user_id,record_id,action) VALUES($1,$2,$3,$4)', [workspaceId,userId,recordId,`${resource}.${method.toLowerCase()}`]);
    await db.query('COMMIT');
    return reply(create ? 201 : 200, result.rows[0] || {ok: true});
  } finally {
    try { await db.query('ROLLBACK'); } finally { db.release(); }
  }
}
