import test from 'node:test';
import assert from 'node:assert/strict';
import {rankPartners,validateOperation,operations} from '../server/operations.mjs';

const id='293eb7bb-5aa0-49c7-bff5-8ac02d72601e';
test('Partner gates include the expiry date and reject missing or expired evidence',()=>{
  const partners=[{id:'p1',title:'A'},{id:'p2',title:'B'}];
  const evidence=['qualification','insurance','capacity'].map(criterion=>({partner_id:'p2',criterion,valid_until:'2026-03-10'}));
  evidence.push({partner_id:'p1',criterion:'qualification',valid_until:'2026-03-09'});
  const [eligible,blocked]=rankPartners(partners,evidence,'2026-03-10');
  assert.equal(eligible.id,'p2');assert.equal(eligible.eligible,true);assert.equal(blocked.verified.length,0);
  assert.equal(rankPartners(partners,evidence,'2026-03-11').some(p=>p.eligible),false);
});
test('Reject impossible dates, malformed sources, negative versions and non-finite coordinates',()=>{
  const evidence={id,criterion:'capacity',source:'Checked owner roster',valid_until:'2028-02-29',version:0};
  assert.ok(validateOperation('evidence',evidence));
  assert.equal(validateOperation('evidence',{...evidence,valid_until:'2026-02-29'}),false);
  assert.equal(validateOperation('evidence',{...evidence,source:'\0'}),false);
  assert.equal(validateOperation('evidence',{...evidence,version:-1}),false);
  const position={id,label:'Site A',latitude:0,longitude:180,version:0};
  assert.ok(validateOperation('site',position));
  assert.equal(validateOperation('site',{...position,latitude:NaN}),false);
  assert.equal(validateOperation('site',{...position,longitude:181}),false);
});
test('Owner access is checked before reading an operation and a denied transaction is released',async()=>{
  const queries=[];let released=false,status;
  const db={query:async(sql)=>{queries.push(sql);return {rowCount:0};},release:()=>{released=true;}};
  const matched=await operations({path:'/api/v1/workspaces/'+id+'/operations',method:'GET',userId:id,pool:{connect:async()=>db},send:s=>{status=s;}});
  assert.equal(matched,true);assert.equal(status,403);assert.equal(released,true);assert.equal(queries.at(-1),'ROLLBACK');
  assert.match(queries[1],/w.kind='company'/);
});
