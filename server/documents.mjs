import {randomUUID} from 'node:crypto';

export const documentLimit = 2 * 1024 * 1024;
const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const route = new RegExp('^/api/v1/workspaces/(' + uuid + ')/documents(?:/(' + uuid + ')(?:/versions/([1-9][0-9]{0,8}))?)?$','i');
const metadata = "id, filename, byte_count, created_at, version, DATE_FORMAT(expires_on,'%Y-%m-%d') AS expires_on, record_id";
const duplicateOrMissingParent = error => error.code === 'ER_NO_REFERENCED_ROW_2' || error.code === 'ER_NO_REFERENCED_ROW';
const failure = (status, message) => Object.assign(new Error(message), {status});

export function documentName(rawName) {
  let name;
  try { name = decodeURIComponent(rawName ?? '').trim().normalize('NFC'); }
  catch { throw failure(422, 'Invalid filename'); }
  if (!name || name.length > 160 || /[\p{Cc}\p{Cf}/\\]/u.test(name) || /^\.+$/.test(name)) {
    throw failure(422, 'Invalid filename');
  }
  return name;
}

export function documentMetadata(headers) {
  const expiry = headers['x-expires-on'] || null;
  const record = headers['x-record-id'] || null;
  if (expiry) {
    const date = new Date(expiry + 'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiry) || expiry.startsWith('0000') || !Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== expiry) throw failure(422,'Invalid expiry');
  }
  if (record && !new RegExp('^' + uuid + '$','i').test(record)) throw failure(422,'Invalid record');
  return {expiry,record};
}

export async function collectDocument(req) {
  const size = Number(req.headers['content-length'] || 0);
  if (size > documentLimit) throw failure(413, 'File exceeds 2 MiB');
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > documentLimit) throw failure(413, 'File exceeds 2 MiB');
    chunks.push(chunk);
  }
  if (!total) throw failure(422, 'Empty file');
  return Buffer.concat(chunks,total);
}

export async function handleDocuments({path,method,req,res,pool,userId,send}) {
  const match = route.exec(path);
  if (!match) return false;
  const [, workspace, id, revision] = match;
  const owner = await pool.query("SELECT 1 FROM memberships WHERE workspace_id=? AND user_id=? AND role='owner'",[workspace,userId]);
  if (!owner.rowCount) {
    send(403,{error:'Forbidden'});
    return true;
  }
  if (revision && method !== 'GET') {send(405,{error:'Read-only revision'}); return true;}
  if (method === 'GET' && !id) {
    const rows = await pool.query('SELECT ' + metadata + ' FROM private_documents WHERE workspace_id=? ORDER BY created_at DESC,id',[workspace]);
    send(200,rows.rows);
  } else if ((method === 'POST' && !id) || (method === 'PUT' && id)) {
    const name = documentName(req.headers['x-document-name']);
    const contents = await collectDocument(req);
    const {expiry,record} = documentMetadata(req.headers);
    if (method === 'PUT') {
      await replaceDocument({pool,workspace,id,userId,name,contents,expiry,record,req,send});
      return true;
    }
    const newId = randomUUID();
    let saved;
    try {
      saved = await pool.transaction(async db => {
        await db.query('INSERT INTO private_documents(workspace_id,id,filename,contents,byte_count,uploaded_by,expires_on,record_id) VALUES(?,?,?,?,?,?,?,?)',[workspace,newId,name,contents,contents.length,userId,expiry,record]);
        await db.query("INSERT INTO audit_logs(workspace_id,user_id,record_id,action) VALUES(?,?,?,'document.create')",[workspace,userId,newId]);
        return (await db.query('SELECT ' + metadata + ' FROM private_documents WHERE workspace_id=? AND id=?',[workspace,newId])).rows[0];
      });
    } catch (error) {if (duplicateOrMissingParent(error)) throw failure(422,'Unknown linked record'); throw error;}
    send(201,saved);
  } else if (method === 'GET' && id) {
    const {rows} = revision
      ? await pool.query('SELECT filename,contents FROM private_document_history WHERE workspace_id=? AND document_id=? AND version=? UNION ALL SELECT filename,contents FROM private_documents WHERE workspace_id=? AND id=? AND version=?',[workspace,id,revision,workspace,id,revision])
      : await pool.query('SELECT filename,contents FROM private_documents WHERE workspace_id=? AND id=?',[workspace,id]);
    if (!rows.length) send(404,{error:'Document not found'});
    else {
      res.setHeader('Content-Security-Policy',"sandbox");
      res.setHeader('Content-Type','application/octet-stream');
      res.setHeader('Content-Disposition',"attachment; filename*=UTF-8''" + encodeURIComponent(rows[0].filename).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16)));
      res.end(rows[0].contents);
    }
  } else if (method === 'DELETE' && id) {
    const deleted = await pool.transaction(async db => {
      const removed = await db.query('DELETE FROM private_documents WHERE workspace_id=? AND id=?',[workspace,id]);
      if (removed.rowCount) await db.query("INSERT INTO audit_logs(workspace_id,user_id,record_id,action) VALUES(?,?,?,'document.delete')",[workspace,userId,id]);
      return removed;
    });
    send(deleted.rowCount ? 200 : 404,deleted.rowCount ? {ok:true} : {error:'Document not found'});
  } else send(405,{error:'Unsupported method'});
  return true;
}

async function replaceDocument({pool,workspace,id,userId,name,contents,expiry,record,req,send}) {
  const expected = Number(req.headers['x-document-version']);
  if (!Number.isSafeInteger(expected) || expected < 1) throw failure(422,'Current version required');
  let updated;
  try {
    updated = await pool.transaction(async db => {
      const current = await db.query('SELECT version FROM private_documents WHERE workspace_id=? AND id=? FOR UPDATE',[workspace,id]);
      if (!current.rowCount) throw failure(404,'Document not found');
      if (expected !== current.rows[0].version) throw failure(409,'Document changed; reload before replacing it');
      await db.query('INSERT INTO private_document_history(workspace_id,document_id,version,filename,contents,created_at,uploaded_by) SELECT workspace_id,id,version,filename,contents,created_at,uploaded_by FROM private_documents WHERE workspace_id=? AND id=?',[workspace,id]);
      await db.query('UPDATE private_documents SET filename=?,contents=?,byte_count=?,uploaded_by=?,expires_on=?,record_id=?,version=version+1,created_at=UTC_TIMESTAMP(3) WHERE workspace_id=? AND id=?',[name,contents,contents.length,userId,expiry,record,workspace,id]);
      await db.query("INSERT INTO audit_logs(workspace_id,user_id,record_id,action) VALUES(?,?,?,'document.replace')",[workspace,userId,id]);
      return (await db.query('SELECT ' + metadata + ' FROM private_documents WHERE workspace_id=? AND id=?',[workspace,id])).rows[0];
    });
  } catch (error) {
    if (duplicateOrMissingParent(error)) throw failure(422,'Unknown linked record');
    throw error;
  }
  send(200,updated);
}
