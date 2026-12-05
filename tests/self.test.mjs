import test from 'node:test';
import assert from 'node:assert/strict';
import {validCheck,self} from '../server/self.mjs';
const habit_id='4f8e317a-bead-4251-aa0a-d2a1deb35c01';
test('habit diary accepts leap days, all outcomes and clearing a check',()=>{
 for(const outcome of ['done','missed','clear'])assert.equal(validCheck({habit_id,day:'2024-02-29',outcome}),true);
});
test('rejects invalid dates, identities and outcomes',()=>{
 const row={habit_id,day:'2026-02-01',outcome:'done'};
 for(const change of [{day:'2026-02-29'},{day:'2026-2-1'},{outcome:'unknown'},{habit_id:'wrong'}])assert.equal(validCheck({...row,...change}),false);
});
test('self route denies non-owner or company scopes before querying personal data',async()=>{
 const sql=[];let status;const client={query:async q=>{sql.push(q);return {rowCount:0};},release(){}};
 await self({path:'/api/v1/workspaces/'+habit_id+'/self',method:'GET',userId:habit_id,pool:{connect:async()=>client},send:s=>{status=s;}});
 assert.equal(status,403);assert.equal(sql.length,3);assert.match(sql[1],/kind='personal'/);assert.match(sql[1],/role='owner'/);
});
