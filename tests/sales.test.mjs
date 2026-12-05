import test from 'node:test';
import assert from 'node:assert/strict';
import {validSalesInput,sales} from '../server/sales.mjs';
const id='4f8e317a-bead-4251-aa0a-d2a1deb35c01';
test('sales records require valid scoped linkage and exact positive decimal values',()=>{
 assert.ok(validSalesInput('deals',{title:'Roof installation',customer_id:id,campaign_id:null}));
 assert.equal(validSalesInput('deals',{title:'Job',customer_id:id,campaign_id:'external'}),false);
 const quote={deal_id:id,reference:'Q-12',amount:'120.03',currency:'EUR',scope:'Handover review'};
 assert.ok(validSalesInput('quotes',quote));
 for(const amount of ['-1','1e2','0.001','0.00','123456789012345'])assert.equal(validSalesInput('quotes',{...quote,amount}),false);
});
test('activity and update reject invalid dates, dates that roll over and stale-version shapes',()=>{
 assert.equal(validSalesInput('activities',{deal_id:id,note:'Call buyer',kind:'followup',day:'2026-02-29'}),false);
 assert.ok(validSalesInput('activities',{deal_id:id,note:'Call buyer',kind:'followup',day:'2028-02-29'}));
 assert.equal(validSalesInput('stage',{deal_id:id,version:0,stage:'won'}),false);
});
test('company owner membership checked before reading sales data',async()=>{
 const sql=[];let code;
 const client={query:async q=>{sql.push(q);return {rowCount:0};},release(){}};
 await sales({path:'/api/v1/workspaces/'+id+'/sales',method:'GET',userId:id,pool:{connect:async()=>client},send:s=>{code=s;}});
 assert.equal(code,403);assert.equal(sql.length,3);assert.match(sql[1],/kind='company'/);
});
