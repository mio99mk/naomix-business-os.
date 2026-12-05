import {randomUUID} from 'node:crypto';
const uuid = value => typeof value==='string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
const bounded=(s,n)=>typeof s==='string' && s.trim().length>0 && s.length<=n && !s.includes('\0');
const day=s=>typeof s==='string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !s.startsWith('0000') && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
export function validSalesInput(resource,v) {
  if(!v || typeof v!=='object')return false;
  switch(resource){
    case 'deals':return bounded(v.title,240) && uuid(v.customer_id) && (v.campaign_id===null || uuid(v.campaign_id));
    case 'stage':return uuid(v.deal_id) && ['qualified','proposal','won','lost'].includes(v.stage) && Number.isInteger(v.version) && v.version>=1 && v.version<=2147483647;
    case 'quotes':return uuid(v.deal_id)&&bounded(v.reference,80)&&bounded(v.scope,2000)&&typeof v.currency==='string'&&/^[A-Z]{3}$/.test(v.currency)&&typeof v.amount==='string'&&/^(?:0|[1-9]\d{0,13})(?:\.\d{1,2})?$/.test(v.amount)&&/[1-9]/.test(v.amount);
    case 'activities':return uuid(v.deal_id)&&['call','email','meeting','followup'].includes(v.kind)&&day(v.day)&&bounded(v.note,2000);
    case 'complete':return uuid(v.activity_id);
    default:return false;
  }
}
async function state(db,w){
  const read=async q=>(await db.query(q,[w])).rows;
  const records=await read("SELECT id,title,kind FROM records WHERE workspace_id=$1 AND kind IN ('lead','company','contact','campaign') ORDER BY title,id");
  const deals=await read('SELECT id,title,customer_id,campaign_id,stage,version FROM sales_deals WHERE workspace_id=$1 ORDER BY title,id');
  const quotes=await read('SELECT id,reference,deal_id,scope,amount,currency,created_at FROM sales_quotes WHERE workspace_id=$1 ORDER BY created_at DESC,id');
  const activities=await read("SELECT id,deal_id,kind,to_char(day,'YYYY-MM-DD') AS day,note,completed_at FROM sales_activities WHERE workspace_id=$1 ORDER BY day DESC,created_at DESC");
  return {records,deals,quotes,activities};
}
export async function sales({path,method,userId,pool,body,send}){
  const match=/^\/api\/v1\/workspaces\/([^/]+)\/sales(?:\/(deals|quotes|activities|stage|complete))?$/.exec(path);
  if(!match)return false;
  const [,w,resource]=match;
  const reply=(status,x)=>{send(status,x);return true;};
  if(!uuid(w))return reply(404,{error:'Workspace not found'});
  const db=await pool.connect();
  try{
    await db.query('BEGIN');
    const allowed=await db.query("SELECT 1 FROM memberships m JOIN workspaces w ON w.id=m.workspace_id WHERE w.id=$1 AND w.kind='company' AND m.user_id=$2 AND m.role='owner' FOR SHARE",[w,userId]);
    if(!allowed.rowCount)return reply(403,{error:'Company owner required'});
    if(method==='GET' && !resource)return reply(200,await state(db,w));
    if(!resource || method!==(['stage','complete'].includes(resource)?'PUT':'POST'))return reply(405,{error:'Unsupported method'});
    const v=await body();
    if(!validSalesInput(resource,v))return reply(422,{error:'Invalid sales entry'});
    let id=randomUUID();
    if(resource==='deals'){
      const linked=await db.query("SELECT 1 FROM records WHERE workspace_id=$1 AND id=$2 AND kind IN ('lead','contact','company') AND ($3::uuid IS NULL OR EXISTS (SELECT 1 FROM records WHERE workspace_id=$1 AND id=$3 AND kind='campaign'))",[w,v.customer_id,v.campaign_id]);
      if(!linked.rowCount)return reply(422,{error:'Invalid customer or campaign'});
      await db.query('INSERT INTO sales_deals(workspace_id,id,title,customer_id,campaign_id) VALUES($1,$2,$3,$4,$5)',[w,id,v.title.trim(),v.customer_id,v.campaign_id]);
    }else if(resource==='stage'){
      id=v.deal_id;
      const updated=await db.query('UPDATE sales_deals SET stage=$3,version=version+1 WHERE workspace_id=$1 AND id=$2 AND version=$4',[w,id,v.stage,v.version]);
      if(!updated.rowCount)return reply(409,{error:'Missing or stale deal'});
    }else if(resource==='complete'){
      id=v.activity_id;
      const updated=await db.query("UPDATE sales_activities SET completed_at=coalesce(completed_at,now()) WHERE workspace_id=$1 AND id=$2 AND kind='followup'",[w,id]);
      if(!updated.rowCount)return reply(404,{error:'Follow-up not found'});
    }else{
      const deal=await db.query('SELECT 1 FROM sales_deals WHERE workspace_id=$1 AND id=$2 FOR SHARE',[w,v.deal_id]);
      if(!deal.rowCount)return reply(404,{error:'Deal not found'});
      if(resource==='quotes'){
        const r=await db.query('INSERT INTO sales_quotes(workspace_id,id,deal_id,reference,amount,currency,scope) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(workspace_id,reference) DO NOTHING',[w,id,v.deal_id,v.reference.trim(),v.amount,v.currency,v.scope.trim()]);
        if(!r.rowCount)return reply(409,{error:'Quote number already used'});
      }else await db.query('INSERT INTO sales_activities(workspace_id,id,deal_id,kind,day,note) VALUES($1,$2,$3,$4,$5,$6)',[w,id,v.deal_id,v.kind,v.day,v.note.trim()]);
    }
    await db.query('INSERT INTO audit_logs(workspace_id,user_id,record_id,action) VALUES($1,$2,$3,$4)',[w,userId,id,'sales.'+resource]);
    await db.query('COMMIT');
    return reply(method==='POST'?201:200,{id});
  }finally{try{await db.query('ROLLBACK');}finally{db.release();}}
}
