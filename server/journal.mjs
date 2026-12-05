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
  const owner = await pool.query("SELECT 1 FROM memberships WHERE workspace_id=? AND user_id=? AND role='owner'", [workspaceId, userId]);
  if (!owner.rowCount) return reply(403, {error: 'Forbidden'});
  if (resource === 'cash-flow') {
    if (id || method !== 'GET') return reply(405, {error: 'Unsupported method'});
    const summary = await pool.query(`SELECT currency,
      CAST(COALESCE(SUM(CASE WHEN direction='income' THEN amount END),0) AS CHAR) AS income,
      CAST(COALESCE(SUM(CASE WHEN direction='expense' THEN amount END),0) AS CHAR) AS expense,
      CAST(SUM(CASE WHEN direction='income' THEN amount ELSE -amount END) AS CHAR) AS net
      FROM ledger_entries WHERE workspace_id=? GROUP BY currency ORDER BY currency`, [workspaceId]);
    return reply(200, summary.rows);
  }
  const {table, fields} = definitions[resource];
  const columns = ['id', 'version', ...fields.map(f => f === 'date' ? "DATE_FORMAT(date,'%Y-%m-%d') AS date" : f === 'amount' ? 'CAST(amount AS CHAR) AS amount' : f)].join(', ');
  if (method === 'GET') {
    const result = await pool.query(`SELECT ${columns} FROM ${table} WHERE workspace_id=? ${id ? 'AND id=?' : 'ORDER BY date DESC,id'}`, id ? [workspaceId, id] : [workspaceId]);
    if (id && !result.rowCount) return reply(404, {error: 'Not found'});
    return reply(200, id ? result.rows[0] : result.rows);
  }
  const create = method === 'POST' && !id;
  if (!create && !(id && ['PUT', 'DELETE'].includes(method))) return reply(405, {error: 'Unsupported method'});
  const input = await body();
  if (!create && (!Number.isInteger(input?.version) || input.version < 1 || input.version > 2147483647)) return reply(422, {error: 'Invalid version'});
  if (method !== 'DELETE' && !validEntry(resource, input)) return reply(422, {error: 'Invalid entry'});
  const recordId = id || randomUUID();
  const saved = await pool.transaction(async db => {
    let result;
    if (method === 'DELETE') {
      result = await db.query(`DELETE FROM ${table} WHERE workspace_id=? AND id=? AND version=?`, [workspaceId, id, input.version]);
    } else {
      const values = fields.map(field => input[field].trim());
      result = create
        ? await db.query(`INSERT INTO ${table} (workspace_id,id,${fields}) VALUES (?,?,${fields.map(() => '?')})`, [workspaceId, recordId, ...values])
        : await db.query(`UPDATE ${table} SET ${fields.map(f => `${f}=?`)},version=version+1 WHERE workspace_id=? AND id=? AND version=?`, [...values, workspaceId, recordId, input.version]);
    }
    if (!result.rowCount) return null;
    await db.query('INSERT INTO audit_logs(workspace_id,user_id,record_id,action) VALUES(?,?,?,?)', [workspaceId, userId, recordId, `${resource}.${method.toLowerCase()}`]);
    if (method === 'DELETE') return {ok: true};
    return (await db.query(`SELECT ${columns} FROM ${table} WHERE workspace_id=? AND id=?`, [workspaceId, recordId])).rows[0];
  });
  if (!saved) return reply(409, {error: 'Missing or stale entry'});
  return reply(create ? 201 : 200, saved);
}
