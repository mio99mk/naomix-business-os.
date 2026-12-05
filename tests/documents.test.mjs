import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {documentName, collectDocument, documentLimit, handleDocuments} from '../server/documents.mjs';
function stream(chunks,headers={}) {return Object.assign(Readable.from(chunks),{headers});}
test('filenames preserve unicode and reject path or control characters',()=>{
  assert.equal(documentName(encodeURIComponent('Договор.pdf')),'Договор.pdf');
  for (const n of ['..','a%2Fb','a%5Cb','%0D','a'.repeat(161),'%EF%BB%BF','a%E2%80%AEb','%zx'])
    assert.throws(()=>documentName(n));
});
test('byte bounds apply to declared and streamed length',async()=>{
  assert.deepEqual(await collectDocument(stream([Buffer.from([1,2])])),Buffer.from([1,2]));
  await assert.rejects(collectDocument(stream([])),{status:422});
  await assert.rejects(collectDocument(stream([],{'content-length':documentLimit+1})),{status:413});
  await assert.rejects(collectDocument(stream([Buffer.alloc(documentLimit),Buffer.alloc(1)])),{status:413});
});
test('access rejected before document lookup',async()=>{
  let queries=0;
  const handled=await handleDocuments({path:'/api/v1/workspaces/00000000-0000-0000-0000-000000000001/documents',method:'GET',pool:{query:async()=>{queries++;return {rowCount:0};}},send:status=>assert.equal(status,403)});
  assert.equal(handled,true);assert.equal(queries,1);
});
import {documentMetadata} from '../server/documents.mjs';
test('validates expiry and record references before writing',()=>{
  assert.deepEqual(documentMetadata({}),{expiry:null,record:null});
  assert.equal(documentMetadata({'x-expires-on':'2028-02-29'}).expiry,'2028-02-29');
  for(const date of ['2025-02-29','2026-02-31','31/03/2026','0000-01-01']) assert.throws(()=>documentMetadata({'x-expires-on':date}));
  assert.throws(()=>documentMetadata({'x-record-id':'unscoped'}));
});
test('stale version rolls back and never changes contents',async()=>{
  const statements=[];
  const db={query:async sql=>{statements.push(sql);return {rowCount:1,rows:[{version:2}]};},release:()=>statements.push('RELEASE')};
  const pool={query:async()=>({rowCount:1}),transaction:async work=>{statements.push('START TRANSACTION');try{const r=await work(db);statements.push('COMMIT');return r;}catch(e){statements.push('ROLLBACK');throw e;}finally{db.release();}}};
  const id='00000000-0000-0000-0000-000000000001';
  const req=stream([Buffer.from('change')],{'x-document-name':'test.pdf','x-document-version':'1'});
  await assert.rejects(handleDocuments({path:'/api/v1/workspaces/'+id+'/documents/'+id,method:'PUT',req,pool}),{status:409});
  assert.deepEqual(statements.slice(-2),['ROLLBACK','RELEASE']);
  assert.ok(statements.every(s=>!s.includes('UPDATE private_documents')));
});
