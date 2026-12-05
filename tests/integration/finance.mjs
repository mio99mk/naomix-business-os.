import {randomUUID} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import pg from 'pg';
import {finance} from '../../server/finance.mjs';

// A random schema keeps fixtures isolated from parallel test jobs.
if(!process.env.DATABASE_URL)throw Error('DATABASE_URL required for integration tests');
const schema='finance_test_'+randomUUID().replaceAll('-','');
const admin=new pg.Client({connectionString:process.env.DATABASE_URL});
await admin.connect();
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,options:'-c search_path='+schema});
const user=randomUUID(), workspace=randomUUID(), other=randomUUID(), receipt=randomUUID();
async function call(type,data,scope=workspace){
  let out;
  await finance({path:'/api/v1/workspaces/'+scope+'/finance'+(type?'/'+type:''),method:type?'POST':'GET',userId:user,pool,
    body:async()=>data,send:(status,body)=>{out={status,body};}});
  return out;
}
try{
  await admin.query('CREATE SCHEMA '+schema);
  for(const name of (await readdir('database/migrations')).filter(n=>n.endsWith('.postgresql.sql')).sort())
    await pool.query(await readFile('database/migrations/'+name,'utf8'));
  await pool.query('INSERT INTO users(id,email,password_hash) VALUES($1,$2,$3)',[user,'finance@example.invalid','unusable']);
  await pool.query("INSERT INTO workspaces VALUES($1,'personal','Private'),($2,'company','Other')",[workspace,other]);
  await pool.query("INSERT INTO memberships VALUES($1,$2,'owner')",[user,workspace]);
  await pool.query("INSERT INTO ledger_entries(workspace_id,id,title,date,direction,amount,currency) VALUES($1,$2,'Bank receipt',CURRENT_DATE,'income',60,'EUR')",[workspace,receipt]);
  await assert.rejects(call(null,null,other),e=>e.status===403);
  const invoice={customer:'Client',number:'A',due_date:'2027-01-15',currency:'EUR',amount:'100'};
  await call('invoices',invoice);await call('invoices',{...invoice,number:'B'});
  await call('payments',{ledger_id:receipt});await call('payments',{ledger_id:receipt});
  const first=(await call()).body;
  assert.equal(first.payments.length,1);
  const payment=first.payments[0].id;
  const allocate=(idx,amount)=>call('allocations',{invoice_id:first.invoices[idx].id,payment_id:payment,amount});
  const writes=await Promise.allSettled([allocate(0,'35'),allocate(1,'35')]);
  assert.equal(writes.filter(w=>w.status==='fulfilled').length,1);
  assert.equal(writes.find(w=>w.status==='rejected').reason.status,409);
  const idx=writes.findIndex(w=>w.status==='fulfilled');
  await allocate(idx,'35');
  assert.equal((await call()).body.invoices[idx].outstanding,'65.0000');
  await allocate(idx,'20');
  await call('reserves',{currency:'EUR',amount:'10'});
  const final=(await call()).body;
  assert.equal(final.payments[0].available,'40.0000');
  assert.equal(final.reserves[0].after_reserve,'50.00');
  await assert.rejects(pool.query("UPDATE ledger_entries SET amount=55 WHERE id=$1",[receipt]),e=>e.code==='23503');
  console.log('Finance integration passed: scope, partial allocation, concurrent over-allocation, idempotency, reserves, linked receipt protection.');
}finally{
  await pool.end();
  await admin.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');
  await admin.end();
}
