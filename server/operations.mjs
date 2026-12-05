import {randomUUID} from 'node:crypto';

const criteria = ['qualification','insurance','capacity'];
const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
const text = (value, limit) => typeof value === 'string' && value.trim().length > 0 && value.length <= limit && !value.includes('\0');
const validDate = value => typeof value === 'string' && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
export function validateOperation(action,input) {
  if (!input || typeof input !== 'object') return false;
  switch (action) {
    case 'review': return ['decision','risk'].includes(input.kind) && text(input.title,160) && text(input.rationale,2000) && validDate(input.review_on);
    case 'close': return uuid.test(input.id);
    case 'evidence': return uuid.test(input.id) && criteria.includes(input.criterion) && text(input.source,500) && validDate(input.valid_until) && Number.isSafeInteger(input.version) && input.version >= 0;
    case 'site': return uuid.test(input.id) && text(input.label,160) && Number.isFinite(input.latitude) && Math.abs(input.latitude)<=90 && Number.isFinite(input.longitude) && Math.abs(input.longitude)<=180 && Number.isSafeInteger(input.version) && input.version >= 0;
    default: return false;
  }
}
export function rankPartners(partners, evidence, asOf) {
  return partners.map(partner => {
    const verified = criteria.filter(c => evidence.some(e => e.partner_id===partner.id && e.criterion===c && e.valid_until>=asOf));
    const missing = criteria.filter(c => !verified.includes(c));
    return {id:partner.id,title:partner.title,verified,missing,eligible:missing.length===0};
  }).sort((a,b)=>b.verified.length-a.verified.length || a.title.localeCompare(b.title));
}
export async function operations({path,method,userId,pool,body,send}) {
  const match = /^\/api\/v1\/workspaces\/([^/]+)\/operations(?:\/(review|close|evidence|site))?$/.exec(path);
  if (!match) return false;
  const [, workspace,action] = match;
  const reply=(status,data)=>{send(status,data);return true;};
  if (!uuid.test(workspace)) return reply(404,{error:'Unknown workspace'});
  const db=await pool.connect();
  let active=false;
  try {
    await db.query('BEGIN');active=true;
    const owner=await db.query("SELECT 1 FROM memberships m JOIN workspaces w ON w.id=m.workspace_id WHERE w.id=$1 AND w.kind='company' AND m.user_id=$2 AND m.role='owner' FOR SHARE",[workspace,userId]);
    if (!owner.rowCount) return reply(403,{error:'Company owner access required'});
    if (method==='GET' && !action) {
      const records=(await db.query("SELECT id,kind,title FROM records WHERE workspace_id=$1 AND kind IN ('partner','project') ORDER BY title,id",[workspace])).rows;
      const reviews=(await db.query('SELECT id,kind,title,rationale,review_on::text,closed_at FROM operational_reviews WHERE workspace_id=$1 ORDER BY closed_at NULLS FIRST,review_on,id',[workspace])).rows;
      const evidence=(await db.query('SELECT partner_id,criterion,source,valid_until::text,version FROM partner_evidence WHERE workspace_id=$1',[workspace])).rows;
      const sites=(await db.query('SELECT project_id,label,latitude,longitude,version FROM project_sites WHERE workspace_id=$1',[workspace])).rows;
      const asOf=new Date().toISOString().slice(0,10);
      await db.query('COMMIT');active=false;
      return reply(200,{records,reviews,evidence,sites,asOf,partners:rankPartners(records.filter(r=>r.kind==='partner'),evidence,asOf)});
    }
    if (!action || method!=='POST') return reply(405,{error:'Unsupported method'});
    const input=await body();
    if (!validateOperation(action,input)) return reply(422,{error:'Invalid fields'});
    let result;
    const id=action==='review'?randomUUID():input.id;
    if (action==='review') result=await db.query('INSERT INTO operational_reviews(workspace_id,id,kind,title,rationale,review_on) VALUES($1,$2,$3,$4,$5,$6)',[workspace,id,input.kind,input.title.trim(),input.rationale.trim(),input.review_on]);
    if (action==='close') result=await db.query('UPDATE operational_reviews SET closed_at=now() WHERE workspace_id=$1 AND id=$2 AND closed_at IS NULL',[workspace,id]);
    if (action==='site' || action==='evidence') {
      const recordKind=action==='site'?'project':'partner';
      const rec=await db.query('SELECT id FROM records WHERE workspace_id=$1 AND id=$2 AND kind=$3 FOR SHARE',[workspace,id,recordKind]);
      if (!rec.rowCount) return reply(404,{error:'Record unavailable'});
      if (action==='site') {
        const values=[workspace,id,input.label.trim(),input.latitude,input.longitude];
        result=input.version===0 ? await db.query('INSERT INTO project_sites VALUES($1,$2,$3,$4,$5,1) ON CONFLICT DO NOTHING',values) : await db.query('UPDATE project_sites SET label=$3,latitude=$4,longitude=$5,version=version+1 WHERE workspace_id=$1 AND project_id=$2 AND version=$6',[...values,input.version]);
      } else {
        const values=[workspace,id,input.criterion,input.source.trim(),input.valid_until];
        result=input.version===0 ? await db.query('INSERT INTO partner_evidence(workspace_id,partner_id,criterion,source,valid_until,version) VALUES($1,$2,$3,$4,$5,1) ON CONFLICT DO NOTHING',values) : await db.query('UPDATE partner_evidence SET source=$4,valid_until=$5,created_at=now(),version=version+1 WHERE workspace_id=$1 AND partner_id=$2 AND criterion=$3 AND version=$6',[...values,input.version]);
      }
    }
    if (!result.rowCount) return reply(409,{error:'Record changed; reload before saving'});
    await db.query('INSERT INTO audit_logs(workspace_id,user_id,record_id,action) VALUES($1,$2,$3,$4)',[workspace,userId,id,'operations.'+action]);
    await db.query('COMMIT');active=false;
    return reply(200,{id});
  } finally {try {if(active)await db.query('ROLLBACK');} finally {db.release();}}
}
