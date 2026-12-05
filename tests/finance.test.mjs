import test from 'node:test';
import assert from 'node:assert/strict';
import {validFinanceInput} from '../server/finance.mjs';
test('receivables require a real due date, positive decimal and currency',()=>{
  const base={number:'A1',customer:'Client',due_date:'2028-02-29',amount:'12.03',currency:'EUR'};
  assert.equal(validFinanceInput('invoices',base),true);
  for(const extra of [{due_date:'2027-02-29'},{amount:'0.00'},{amount:'1e2'},{currency:'euro'},{amount:'1.234'}])
    assert.equal(validFinanceInput('invoices',{...base,...extra}),false);
});
test('allocation can reset an invoice/payment pair to zero',()=>{
  const ids={invoice_id:'00000000-0000-4000-8000-000000000001',payment_id:'00000000-0000-4000-8000-000000000002'};
  assert.equal(validFinanceInput('allocations',{...ids,amount:'0.00'}),true);
  assert.equal(validFinanceInput('allocations',{...ids,amount:'-1'}),false);
  assert.equal(validFinanceInput('reserves',{currency:'EUR',amount:'0'}),true);
});
