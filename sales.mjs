const $=id=>document.getElementById(id);
const stages={qualified:'Квалификувана',proposal:'Понуда',won:'Добиена',lost:'Изгубена'};
const kinds={followup:'Следен контакт',call:'Телефонски разговор',email:'Е-пошта',meeting:'Средба'};
let base,state;
const element=(tag,text)=>{const node=document.createElement(tag);node.textContent=text;return node;};
async function request(path,method='GET',input){
  const res=await fetch(path,{method,cache:'no-store',headers:{'Content-Type':'application/json'},body:input?JSON.stringify(input):undefined});
  if(!res.ok){
    if(res.status===401||res.status===403){$('app').hidden=true;state=null;}
    throw Error(res.status===401?'Најави се во работниот простор.':res.status===409?'Конфликт. Провери го бројот на понудата или освежи ја можноста.':'Барањето не успеа ('+res.status+').');
  }
  return res.json();
}
function menu(select,options){
 const previous=select.value;
 select.replaceChildren(...options.map(([key,title])=>new Option(title,key)));
 if(options.some(([key])=>key===previous))select.value=previous;
}
menu($('stage').elements.stage,Object.entries(stages));
function showDetail(){
 const id=$('selected').value,deal=state.deals.find(item=>item.id===id);
 $('detail').hidden=!deal;
 if(!deal)return;
 $('stage').elements.stage.value=deal.stage;
 const quotes=state.quotes.filter(q=>q.deal_id===id);
 $('quotes').replaceChildren(...quotes.map(q=>element('li',q.reference+' · '+q.amount+' '+q.currency+' · '+q.scope)));
 if(!quotes.length)$('quotes').append(element('li','Нема понуди.'));
 const activities=state.activities.filter(a=>a.deal_id===id);
 $('activities').replaceChildren(...activities.map(a=>element('li',a.day+' · '+kinds[a.kind]+' · '+a.note+(a.completed_at?' · завршено':''))));
 if(!activities.length)$('activities').append(element('li','Нема записи за комуникација.'));
}
async function refresh(){
 state=await request(base+'sales');
 const campaigns=state.records.filter(r=>r.kind==='campaign'),customers=state.records.filter(r=>r.kind!=='campaign');
 menu($('deal').elements.customer,customers.map(r=>[r.id,r.title]));
 menu($('deal').elements.campaign,[['','Без кампања'],...campaigns.map(r=>[r.id,r.title])]);
 $('deal').querySelector('button').disabled=!customers.length;
 menu($('selected'),state.deals.map(d=>[d.id,d.title]));showDetail();
 const board=$('board');board.replaceChildren();
 for(const [stage,label] of Object.entries(stages)){
   const deals=state.deals.filter(d=>d.stage===stage);
   const lane=element('article','');lane.className='lane';lane.append(element('h3',label+' · '+deals.length));
   for(const d of deals){
     const buyer=customers.find(c=>c.id===d.customer_id);
     const btn=element('button',d.title+' · '+(buyer?.title??''));btn.type='button';
     btn.onclick=()=>{$('selected').value=d.id;showDetail();$('selected').focus();};
     lane.append(btn);
   }
   board.append(lane);
 }
 const due=state.activities.filter(a=>a.kind==='followup'&&!a.completed_at).sort((a,b)=>a.day.localeCompare(b.day));
 $('upcoming').replaceChildren(...due.map(a=>{
   const d=state.deals.find(x=>x.id===a.deal_id);
   const item=element('li',a.day+' · '+d.title+' · '+a.note+' ');
   const done=element('button','Означи завршено');done.type='button';
   done.onclick=async()=>{done.disabled=true;try{await request(base+'sales/complete','PUT',{activity_id:a.id});await refresh();}catch(e){$('notice').textContent=e.message;}finally{done.disabled=false;}};
   item.append(done);return item;
 }));
 if(!due.length)$('upcoming').append(element('li','Нема закажани контакти.'));
 const box=$('campaigns');box.replaceChildren();
 for(const campaign of campaigns){
   const deals=state.deals.filter(d=>d.campaign_id===campaign.id),won=deals.filter(d=>d.stage==='won').length;
   const row=element('p',campaign.title+' · ');row.className='meter';
   if(deals.length){
     const meter=document.createElement('progress');meter.value=won;meter.max=deals.length;meter.setAttribute('aria-label',campaign.title);
     row.append(meter,won+'/'+deals.length+' ('+Math.round(100*won/deals.length)+'%)');
   }else row.append('Нема поврзани можности.');
   box.append(row);
 }
 if(!campaigns.length)box.append(element('p','Нема внесени кампањи.'));
}
function form(id,run){const f=$(id);f.onsubmit=async ev=>{ev.preventDefault();const button=f.querySelector('button');button.disabled=true;
 try{await run(f.elements);await refresh();$('notice').textContent='Зачувано.';}catch(e){$('notice').textContent=e.message;}finally{button.disabled=false;}
};}
form('record',async f=>{await request(base+'records','POST',{kind:f.kind.value,title:f.title.value});f.title.value='';});
form('deal',async f=>{await request(base+'sales/deals','POST',{title:f.title.value,customer_id:f.customer.value,campaign_id:f.campaign.value||null});f.title.value='';});
form('stage',f=>{const d=state.deals.find(d=>d.id===$('selected').value);return request(base+'sales/stage','PUT',{deal_id:d.id,version:d.version,stage:f.stage.value});});
form('quote',async f=>{await request(base+'sales/quotes','POST',{deal_id:$('selected').value,reference:f.reference.value,amount:f.amount.value,currency:f.currency.value,scope:f.scope.value});f.reference.value='';f.scope.value='';f.amount.value='';});
form('activity',async f=>{await request(base+'sales/activities','POST',{deal_id:$('selected').value,kind:f.kind.value,day:f.day.value,note:f.note.value});f.note.value='';});
$('selected').onchange=showDetail;
try{
 const identity=await request('/api/v1/me'),workspace=identity.workspaces.find(w=>w.kind==='company');
 if(!workspace)throw Error('Потребен е работен простор за компанија.');
 base='/api/v1/workspaces/'+workspace.id+'/';await refresh();$('app').hidden=false;
}catch(e){$('notice').textContent=e.message;}
