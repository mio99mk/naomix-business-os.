const $ = selector => document.querySelector(selector);
const scope = $('#scope'), desk = $('#desk'), notice = $('#notice');
let generation = 0;
async function request(path, data) {
  const response = await fetch('/api/v1/' + path,{method:data?'POST':'GET',cache:'no-store',credentials:'same-origin',
    headers:data?{'Content-Type':'application/json'}:{},body:data?JSON.stringify(data):undefined});
  const result = await response.json();
  if (!response.ok) throw Error(response.status===401?'Најави се во работниот простор.':result.error);
  return result;
}
const el = (tag,text) => {const node=document.createElement(tag);node.textContent=text;return node;};
function table(id,headers,rows) {
  const root=$('#'+id);root.replaceChildren();
  if (!rows.length) {root.append(el('p','Нема записи.'));return;}
  const grid=el('table',''),head=grid.createTHead().insertRow(),body=grid.createTBody();
  for(const name of headers){const th=el('th',name);th.scope='col';head.append(th);}
  for(const row of rows){const tr=body.insertRow();for(const cell of row)tr.insertCell().textContent=cell??'—';}
  root.append(grid);
}
function options(name,items,label) {
  const select=$('[name="'+name+'"]');
  select.replaceChildren(new Option('Избери…',''),...items.map(item=>new Option(label(item),item.id)));
}
function draw(d) {
  const bill=i=>i.number+' · '+(i.customer??'—')+' · '+i.currency;
  const pay=p=>(p.title||p.id)+' · '+p.amount+' '+p.currency;
  table('invoices',['Број','Купувач','Рок','Валута','Вкупно','Отворено'],d.invoices.map(i=>[i.number,i.customer,i.due_date,i.currency,i.amount,i.outstanding]));
  table('payments',['Прилив','Датум','Валута','Примено','Нераспределено'],d.payments.map(p=>[p.title??p.id,p.date,p.currency,p.amount,p.available]));
  table('reserves',['Валута','Нето дневник','Цел','По резерва'],d.reserves.map(r=>[r.currency,r.net,r.target,r.after_reserve]));
  const bills=new Map(d.invoices.map(i=>[i.id,i])),payments=new Map(d.payments.map(p=>[p.id,p]));
  table('allocations',['Фактура','Уплата','Распределено'],d.allocations.map(a=>[bill(bills.get(a.invoice_id)),pay(payments.get(a.payment_id)),a.amount]));
  options('ledger_id',d.receipts,pay);options('payment_id',d.payments,pay);options('invoice_id',d.invoices,bill);
}
const base=()=> 'workspaces/'+scope.value+'/finance';
async function load() {
  const rev=++generation;desk.hidden=true;
  try {const d=await request(base());if(rev!==generation)return;draw(d);desk.hidden=false;notice.textContent='';}
  catch(error){if(rev===generation)notice.textContent=error.message;}
}
for (const form of document.querySelectorAll('form')) form.onsubmit=async event=>{
  event.preventDefault();const button=form.querySelector('button');button.disabled=true;const rev=generation;
  try {await request(base()+'/'+form.dataset.type,Object.fromEntries(new FormData(form)));if(rev!==generation)return;form.reset();await load();}
  catch(error){if(rev===generation)notice.textContent=error.message;}finally{button.disabled=false;}
};
scope.onchange=()=>{for(const form of document.forms)form.reset();load();};
$('#print').onclick=()=>print();
try {
  const me=await request('me');
  for(const w of me.workspaces)scope.add(new Option(w.name,w.id));
  if(scope.value)await load();else notice.textContent='Нема достапен работен простор.';
} catch(error){notice.textContent=error.message;}
