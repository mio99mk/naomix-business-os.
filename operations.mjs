const $=id=>document.getElementById(id);
const labels={qualification:'Квалификација',insurance:'Осигурување',capacity:'Капацитет'};
const el=(tag,txt)=>{const n=document.createElement(tag);n.textContent=txt;return n;};
let state,epoch=0;
async function request(path,data) {
  const response=await fetch(path,{method:data?'POST':'GET',credentials:'same-origin',cache:'no-store',headers:data?{'Content-Type':'application/json'}:{},body:data?JSON.stringify(data):undefined});
  if (!response.ok) throw Error(response.status===401?'Најави се во работниот простор.':response.status===409?'Записот е променет. Освежи пред повторно зачувување.':'Барањето не успеа ('+response.status+').');
  return response.json();
}
const path=()=>'/api/v1/workspaces/'+$('scope').value+'/operations';
async function load(){
  const token=++epoch;
  $('desk').hidden=true;
  const next=await request(path());
  if(token!==epoch)return;
  state=next;render();$('desk').hidden=false;
}
const showError=err=>{$('notice').textContent=err.message;};
async function save(action,data,form){
  const button=form?.querySelector('button');
  if(button)button.disabled=true;
  const token=epoch;
  try {await request(path()+'/'+action,data);if(token!==epoch)return;form?.reset();await load();$('notice').textContent='Зачувано.';}
  catch(err){showError(err);}
  finally{if(button)button.disabled=false;}
}
function options(select,rows,empty){
  const previous=select.value;
  select.replaceChildren(...rows.map(row=>new Option(row.title,row.id)));
  if(!rows.length)select.add(new Option(empty,''));
  if(rows.some(row=>row.id===previous))select.value=previous;
}
function render(){
  const reviews=$('reviews');reviews.replaceChildren();
  if(!state.reviews.length)reviews.append(el('p','Нема запишани одлуки или ризици.'));
  for(const record of state.reviews){
    const card=el('article','');
    card.append(el('small',(record.kind==='risk'?'Ризик':'Одлука')+' · '+record.review_on),el('h3',record.title),el('p',record.rationale));
    if(record.closed_at)card.append(el('p','Прегледано · '+record.closed_at.slice(0,10)));
    else{const close=el('button','Означи како прегледано');close.onclick=()=>save('close',{id:record.id});card.append(close);}
    reviews.append(card);
  }
  $('matches').replaceChildren();
  if(!state.partners.length)$('matches').append(el('p','Внеси партнер во деловниот простор за да приложиш доказ.'));
  for(const partner of state.partners){
    const card=el('article','');card.append(el('h3',partner.title),el('p',partner.eligible?'Сите три услови се потврдени.':'Недостига важечки доказ · '+partner.missing.map(c=>labels[c]).join(', ')));
    for(const ev of state.evidence.filter(e=>e.partner_id===partner.id))card.append(el('p',labels[ev.criterion]+' · '+ev.source+' · '+ev.valid_until));
    $('matches').append(card);
  }
  const projects=state.records.filter(r=>r.kind==='project');
  options($('site').elements.id,projects,'Нема проекти');options($('evidence').elements.id,state.partners,'Нема партнери');
  fillSite();fillEvidence();drawSites(projects);
}
function fillSite(){
  const f=$('site').elements,existing=state.sites.find(r=>r.project_id===f.id.value);
  for(const key of ['label','latitude','longitude'])f[key].value=existing?.[key]??'';
}
function fillEvidence(){
  const f=$('evidence').elements,existing=state.evidence.find(r=>r.partner_id===f.id.value&&r.criterion===f.criterion.value);
  f.source.value=existing?.source??'';f.valid_until.value=existing?.valid_until??'';
}
function drawSites(projects){
  const map=$('map');map.replaceChildren();$('places').replaceChildren();
  const graphic=(tag,attrs)=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);map.append(n);return n;};
  for(let x=28;x<=612;x+=73)graphic('line',{x1:x,x2:x,y1:18,y2:276,stroke:'#38504a'});
  for(let y=18;y<=276;y+=43)graphic('line',{x1:28,x2:612,y1:y,y2:y,stroke:'#38504a'});
  if(!state.sites.length){$('extent').textContent='Нема внесени координати.';return;}
  const lat=state.sites.map(s=>Number(s.latitude)),lon=state.sites.map(s=>Number(s.longitude));
  const extent=arr=>[Math.min(...arr)-0.02,Math.max(...arr)+0.02];
  const [bottom,top]=extent(lat),[left,right]=extent(lon);
  $('extent').textContent='Север ↑ · Ширина '+bottom.toFixed(3)+'° до '+top.toFixed(3)+'° · Должина '+left.toFixed(3)+'° до '+right.toFixed(3)+'°';
  for(const [i,s] of state.sites.entries()){
    const x=28+(lon[i]-left)/(right-left)*584,y=276-(lat[i]-bottom)/(top-bottom)*258;
    graphic('circle',{cx:x,cy:y,r:9,fill:'#c6ff3a'});
    const title=projects.find(r=>r.id===s.project_id)?.title??'';
    graphic('text',{x:x+12,y:y-6,fill:'#f1f2f4','font-size':15}).textContent=String(i+1);
    const card=el('article','');card.append(el('h3',(i+1)+'. '+s.label),el('p',title+' · '+s.latitude+'°, '+s.longitude+'°'));
    $('places').append(card);
  }
}
for(const button of document.querySelectorAll('nav button'))button.onclick=()=>{
  for(const nav of document.querySelectorAll('nav button')){const active=nav===button;nav.setAttribute('aria-pressed',String(active));$(nav.dataset.view).hidden=!active;}
};
document.querySelector('nav button').click();
for(const id of ['site','evidence','review'])$(id).onsubmit=e=>{
  e.preventDefault();const f=$(id),data=Object.fromEntries(new FormData(f));
  if(id==='site'){data.latitude=Number(data.latitude);data.longitude=Number(data.longitude);data.version=state.sites.find(s=>s.project_id===data.id)?.version??0;}
  if(id==='evidence')data.version=state.evidence.find(r=>r.partner_id===data.id&&r.criterion===data.criterion)?.version??0;
  save(id,data,f);
};
$('site').elements.id.onchange=fillSite;$('evidence').elements.id.onchange=fillEvidence;$('evidence').elements.criterion.onchange=fillEvidence;
$('scope').onchange=()=>load().catch(showError);
try{
  const {workspaces}=await request('/api/v1/me'),company=workspaces.filter(w=>w.kind==='company');
  options($('scope'),company.map(w=>({id:w.id,title:w.name})),'Нема компанија');
  if(!company.length)throw Error('Потребен е работен простор за компанија.');
  $('scope').disabled=false;await load();
}catch(err){showError(err);}
