import { sales } from './sales.mjs';
import { settings } from './settings.mjs';
import { operations } from './operations.mjs';
import { finance } from './finance.mjs';
import { self } from './self.mjs';
import { academy } from './academy.mjs';
import { handleDocuments } from './documents.mjs';
import {journal} from './journal.mjs';
import http from 'node:http';import pg from 'pg';import {randomUUID} from 'node:crypto';import {verifyPassword,token,digest} from './auth.mjs';
const {DATABASE_URL,APP_ORIGIN}=process.env;if(!DATABASE_URL||!APP_ORIGIN||!APP_ORIGIN.startsWith('https://'))throw Error('DATABASE_URL and HTTPS APP_ORIGIN required');const pool=new pg.Pool({connectionString:DATABASE_URL});const kinds=new Set(['task','company','contact','lead','partner','project','goal','habit','campaign','lesson','document','compliance']);const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;const limits=new Map();
async function body(req){let b='';for await(const chunk of req){b+=chunk;if(Buffer.byteLength(b)>16384)throw Object.assign(Error('Too large'),{status:413})}try{return JSON.parse(b)}catch{throw Object.assign(Error('Invalid JSON'),{status:400})}}
const server=http.createServer(async(req,res)=>{res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');res.setHeader('X-Content-Type-Options','nosniff');const send=(s,x)=>{res.statusCode=s;res.end(JSON.stringify(x))};try{const path=new URL(req.url,APP_ORIGIN).pathname;const method=req.method;if(method!=='GET'&&req.headers.origin!==APP_ORIGIN)return send(403,{error:'Origin rejected'});if(path==='/health'&&method==='GET'){await pool.query('SELECT 1');return send(200,{status:'ok'})}
if(path==='/api/v1/login'&&method==='POST'){const key=req.socket.remoteAddress;const now=Date.now();for(const [k,v] of limits)if(v.until<now)limits.delete(k);let l=limits.get(key)||{n:0,until:now+60000};if(++l.n>10)return send(429,{error:'Retry later'});limits.set(key,l);const b=await body(req);if(typeof b?.email!=='string'||typeof b.password!=='string')return send(400,{error:'Invalid credentials'});const u=(await pool.query('SELECT id,password_hash FROM users WHERE email=$1',[b.email.trim().toLowerCase()])).rows[0];if(!u||!await verifyPassword(b.password,u.password_hash))return send(401,{error:'Invalid credentials'});const t=token();await pool.query("INSERT INTO sessions VALUES($1,$2,now()+interval '8 hours')",[digest(t),u.id]);res.setHeader('Set-Cookie','__Host-session='+t+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=28800');return send(200,{ok:true})}
const t=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-session='))?.slice(15);if(!t||!/^[a-f0-9]{64}$/.test(t))return send(401,{error:'Unauthorized'});const u=(await pool.query('SELECT user_id FROM sessions WHERE id_hash=$1 AND expires_at>now()',[digest(t)])).rows[0];if(!u)return send(401,{error:'Unauthorized'});if(path==='/api/v1/logout'&&method==='POST'){await pool.query('DELETE FROM sessions WHERE id_hash=$1',[digest(t)]);res.setHeader('Set-Cookie','__Host-session=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0');return send(200,{ok:true})}if(path==='/api/v1/me'&&method==='GET')return send(200,{id:u.user_id,workspaces:(await pool.query('SELECT w.id,w.kind,w.name FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE m.user_id=$1',[u.user_id])).rows});
if(await handleDocuments({path,method,req,res,pool,userId:u.user_id,send}))return;
if(await academy({path,method,userId:u.user_id,pool,body:()=>body(req),send}))return;
if(await self({path,method,userId:u.user_id,pool,body:()=>body(req),send}))return;
if(await finance({path,method,userId:u.user_id,pool,body:()=>body(req),send}))return;
if(await operations({path,method,userId:u.user_id,pool,body:()=>body(req),send}))return;
if(await settings({path,method,pool,userId:u.user_id,sessionHash:digest(t),send}))return;
if(await sales({path,method,userId:u.user_id,pool,body:()=>body(req),send}))return;
if(await journal({path,method,userId:u.user_id,pool,body:()=>body(req),send}))return;
const m=path.match(/^\/api\/v1\/workspaces\/([^/]+)\/records(?:\/([^/]+))?$/);if(!m||!uuid.test(m[1])||(m[2]&&!uuid.test(m[2])))return send(404,{error:'Not found'});const w=m[1],id=m[2];if(!(await pool.query("SELECT 1 FROM memberships WHERE user_id=$1 AND workspace_id=$2 AND role='owner'",[u.user_id,w])).rowCount)return send(403,{error:'Forbidden'});if(method==='GET'&&!id)return send(200,(await pool.query('SELECT * FROM records WHERE workspace_id=$1 ORDER BY created_at DESC LIMIT 500',[w])).rows);if(method==='POST'&&!id){const b=await body(req);if(!kinds.has(b?.kind)||typeof b.title!=='string'||!b.title.trim()||b.title.length>500)return send(422,{error:'Invalid record'});return send(201,(await pool.query('INSERT INTO records(workspace_id,id,kind,title) VALUES($1,$2,$3,$4) RETURNING *',[w,randomUUID(),b.kind,b.title.trim()])).rows[0])}if(method==='DELETE' && id) {
  const b=await body(req);
  if(!Number.isSafeInteger(b?.version)||b.version<1)return send(422,{error:'Current version required'});
  const deleted=await pool.query(`WITH removed AS (
    DELETE FROM records WHERE workspace_id=$1 AND id=$2 AND version=$3 RETURNING id
  ) INSERT INTO audit_logs(workspace_id,user_id,record_id,action)
    SELECT $1,$4,id,'record.delete' FROM removed RETURNING record_id`,[w,id,b.version,u.user_id]);
  return deleted.rowCount?send(200,{ok:true}):send(409,{error:'Missing or stale record'});
}
if(method==='PATCH'&&id){const b=await body(req);if(typeof b?.title!=='string'||!b.title.trim()||b.title.length>500||!Number.isInteger(b.version)||!['draft','active','done'].includes(b.status))return send(422,{error:'Invalid record'});const scheduling = Object.hasOwn(b,'start_date') || Object.hasOwn(b,'end_date');
if(scheduling && !(b.start_date===null && b.end_date===null)){
  const validDate = value => typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;
  if(!validDate(b.start_date)||!validDate(b.end_date)||b.start_date>b.end_date)return send(422,{error:'Invalid schedule'});
}
const r=await pool.query('UPDATE records SET title=$3,status=$4,start_date=CASE WHEN $6 THEN $7::date ELSE start_date END,end_date=CASE WHEN $6 THEN $8::date ELSE end_date END,version=version+1,updated_at=now() WHERE workspace_id=$1 AND id=$2 AND version=$5 RETURNING *',[w,id,b.title.trim(),b.status,b.version,scheduling,b.start_date??null,b.end_date??null]);return r.rowCount?send(200,r.rows[0]):send(409,{error:'Missing or stale record'})}return send(405,{error:'Unsupported method'})}catch(e){if(e.code==='23503')return send(409,{error:'Linked record is in use'});send(e.status||500,{error:e.status?e.message:'Server error'})}});server.listen(Number(process.env.PORT||3000),'127.0.0.1');
