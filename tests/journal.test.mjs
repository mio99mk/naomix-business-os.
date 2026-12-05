import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {journal, validEntry} from '../server/journal.mjs';

const note = {title:'Decision', date:'2024-02-29', details:'Review weekly', source:'Owner', category:'strategy', kind:'assumption', status:'active'};
const receipt = {title:'Payment', date:'2026-03-01', direction:'income', amount:'12.34', currency:'EUR'};

test('memory requires valid provenance, evidence type and date', () => {
  assert.ok(validEntry('memory', note));
  for (const patch of [{date:'2025-02-29'}, {source:' '}, {kind:'verified_iq'}, {category:null}, {details:'a\0b'}]) {
    assert.equal(validEntry('memory', {...note,...patch}), false);
  }
});
test('cash amounts are positive decimal strings within database precision', () => {
  assert.ok(validEntry('ledger', receipt));
  for (const amount of [0.1,'0','0.00','-2','1e2','1.235','12345678901234567.00']) {
    assert.equal(validEntry('ledger',{...receipt,amount}),false);
  }
});

test('journal MySQL isolation, mutation history, optimistic conflicts and per-currency totals', {skip: !process.env.TEST_DATABASE_URL}, async () => {
  const {createPool, migrate} = await import('../server/db.mjs');
  const pool = createPool(process.env.TEST_DATABASE_URL);
  try {
    await migrate(pool);
    await pool.query('DELETE FROM audit_logs');
    await verifyJournal(pool);
  } finally {
    await pool.end();
  }
});

export async function verifyJournal(pool) {
  const user = randomUUID(), outsider = randomUUID(), workspace = randomUUID();
  await pool.query('INSERT INTO users(id,email,password_hash) VALUES(?,?,?)',[user,user+'@invalid.test','test fixture']);
  await pool.query("INSERT INTO workspaces VALUES(?,'personal','Test')",[workspace]);
  await pool.query("INSERT INTO memberships VALUES(?,?,'owner')",[user,workspace]);
  async function request(path, method='GET', payload, userId=user) {
    let result;
    await journal({pool,path:'/api/v1/workspaces/'+workspace+'/'+path,method,userId,body:async()=>payload,send:(status,data)=>{ result={status,data}; }});
    return result;
  }
  assert.equal((await request('memory','GET',null,outsider)).status,403);
  const created = await request('memory','POST',note);
  assert.equal(created.status,201);
  assert.equal(created.data.date,note.date);
  const path = 'memory/'+created.data.id;
  assert.equal((await request(path,'PUT',{...note,version:1})).data.version,2);
  assert.equal((await request(path,'DELETE',{version:1})).status,409);
  assert.equal((await request(path,'DELETE',{version:2})).status,200);
  assert.equal((await request(path)).status,404);
  for (const payload of [receipt,{...receipt,amount:'0.29',direction:'expense'},{...receipt,amount:'1.00',currency:'USD'}]) {
    assert.equal((await request('ledger','POST',payload)).status,201);
  }
  assert.deepEqual((await request('cash-flow')).data,[{currency:'EUR',income:'12.34',expense:'0.29',net:'12.05'},{currency:'USD',income:'1.00',expense:'0.00',net:'1.00'}]);
  const {rows} = await pool.query('SELECT action FROM audit_logs WHERE workspace_id=? ORDER BY id',[workspace]);
  assert.deepEqual(rows.map(row=>row.action),['memory.post','memory.put','memory.delete','ledger.post','ledger.post','ledger.post']);
}
