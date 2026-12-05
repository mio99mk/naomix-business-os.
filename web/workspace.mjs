const labels = {
  "Home": "Почетна",
  "Self": "Личен развој",
  "Academy": "Академија",
  "Business": "Бизнис",
  "Finance": "Финансии",
  "task": "задача",
  "company": "компанија",
  "contact": "контакт",
  "lead": "потенцијален клиент",
  "partner": "партнер",
  "project": "проект",
  "goal": "цел",
  "habit": "навика",
  "campaign": "кампања",
  "document": "документ",
  "compliance": "обврска",
  "lesson": "лекција",
  "draft": "нацрт",
  "active": "активно",
  "done": "завршено",
  "archived": "архивирано",
  "fact": "факт",
  "self_assessment": "самопроценка",
  "assumption": "претпоставка",
  "ai_recommendation": "AI препорака",
  "income": "приход",
  "expense": "трошок",
  "personal": "личен",
  "records": "записи",
  "memory": "меморија",
  "ledger": "трансакции"
};
const display = key => labels[key] ?? key;
const $ = id => document.getElementById(id);
const areas = ['Home','Self','Academy','Business','Finance'];
const personalKinds = ['goal','habit'];
const businessKinds = ['company','contact','lead','partner','project','campaign','document','compliance'];
let data = null, area = 'Home', revision = 0;
const notice = message => { $('notice').textContent = message; };
const el = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
function button(label, action, cls='secondary') {
  const control = el('button',label,cls);
  control.type = 'button';
  control.onclick = action;
  return control;
}
function reset() {
  revision++;
  data = null;
  $('desk').hidden = true;
  $('gate').hidden = false;
  $('view').replaceChildren();
  $('scope').replaceChildren();
  $('modal').close();
  $('modalBody').replaceChildren();
  $('login').reset();
}
async function request(path, method='GET', payload) {
  const res = await fetch('/api/v1/'+path,{method,credentials:'same-origin',cache:'no-store',headers:payload ? {'Content-Type':'application/json'} : {},body:payload ? JSON.stringify(payload) : undefined});
  if (res.status===401 && path==='password') throw new Error('Сегашната лозинка не е точна.');
  if (res.status===401 && path!=='login') { reset(); throw new Error('Најави се за да продолжиш.'); }
  if (!res.ok) {
    const messages = {401:'Провери ги корисничкото име, лозинката и кодот.',503:'Најавата преку NAOMIX ID моментално не е достапна.',403:'Немаш пристап до овој простор.',409:'Записот е променет. Затвори ја формата и освежи ја страницата.',422:'Провери ги внесените вредности.',429:'Премногу обиди. Обиди се подоцна.'};
    throw new Error(messages[res.status] || 'Услугата е недостапна. Обиди се повторно.');
  }
  if (!res.headers.get('content-type')?.includes('application/json')) throw new Error('Приватниот API е недостапен на оваа адреса.');
  return res.json();
}
const endpoint = resource => 'workspaces/'+encodeURIComponent($('scope').value)+'/'+resource;
async function load() {
  const ticket = ++revision;
  data = null;
  $('view').replaceChildren();
  $('modal').close();
  if (!$('scope').value) return notice('На оваа сметка сè уште нема доделен работен простор.');
  notice('Се вчитува работниот простор…');
  try {
    const [records,memory,ledger,flow] = await Promise.all(['records','memory','ledger','cash-flow'].map(key=>request(endpoint(key))));
    if (ticket!==revision) return;
    data={records,memory,ledger,flow}; notice(''); render();
  } catch(e) {
    if(ticket===revision){notice(e.message);$('view').append(button('Обиди се повторно',load));}
  }
}
async function enter() {
  const me = await request('me');
  // Coming from Journey (naomix.pro/journey/): go back there after signing in.
  if (new URLSearchParams(location.search).get('to') === 'journey') { location.replace('/journey/'); return; }
  $('scope').replaceChildren(...me.workspaces.map(w=>new Option(w.name,w.id)));
  $('gate').hidden = true; $('desk').hidden = false; await load();
}
$('login').onsubmit = async event => {
  event.preventDefault();
  const submit=event.target.querySelector('button');submit.disabled=true;
  try {
    const result=await request('login','POST',Object.fromEntries(new FormData(event.target)));
    if(result.need2fa){$('codeField').hidden=false;const code=event.target.elements.code;code.required=true;code.focus();notice('Внеси го 6-цифрениот код од апликацијата за автентикација.');return;}
    event.target.reset();$('codeField').hidden=true;event.target.elements.code.required=false;await enter();
  }
  catch(e){notice(e.message);} finally{submit.disabled=false;}
};
$('jtransfer').onclick=async()=>{
  if(!confirm('Да ги пренесам твоите Journey податоци од naomix.eu во NAOMIX PRO? Претходно пренесените Journey записи на naomix.pro ќе се заменат. naomix.eu не се менува.'))return;
  notice('Се пренесува…');
  try{const r=await fetch('/api/v1/import/journey/transfer',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm:true})});
    const j=await r.json().catch(()=>({}));
    if(!r.ok)return notice(j.error||'Преносот не успеа.');
    const c=j.counts||{};notice(`Пренесено: ${c.items??0} записи, ${c.habitDays??0} дена навики, ${c.moodDays??0} дена расположение, ${c.files??0} датотеки. Отвори Journey.`);
  }catch(e){notice(e.message);}
};
$('logout').onclick=async()=>{try{await request('logout','POST',{});reset();notice('Успешна одјава.');}catch(e){notice(e.message);}};
$('scope').onchange=load;
$('close').onclick=()=>$('modal').close();
$('theme').value=localStorage.getItem('naomix.theme')||'System';
function theme(){document.documentElement.dataset.theme=$('theme').value;}
theme();$('theme').onchange=()=>{theme();localStorage.setItem('naomix.theme',$('theme').value);};
const panel=title=>{const box=el('section',undefined,'panel');box.append(el('h2',title));return box;};
function row(title,detail,action) {
  const node=el('div',undefined,'row'), info=el('div');
  info.append(el('p',title),el('small',detail));node.append(info);
  if(action) node.append(action);return node;
}
function openDialog(title) {
  $('modalTitle').textContent=title;$('modalBody').replaceChildren();
  if(!$('modal').open)$('modal').showModal();
  return $('modalBody');
}
const statuses=['draft','active','done'];
const schema={
  records:[['title','Наслов','text'],['kind','Вид',[]]],
  memory:[['title','Наслов','text'],['kind','Вид на запис',['fact','self_assessment','assumption','ai_recommendation']],['category','Категорија','text'],['source','Извор','text'],['date','Датум','date'],['details','Детали','textarea'],['status','Статус',['active','archived']]],
  ledger:[['title','Опис','text'],['direction','Движење',['income','expense']],['amount','Износ','text'],['currency','Валута','text'],['date','Датум','date']]
};
const today=()=>{const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);};
function editor(resource,entry,kinds) {
  const body=openDialog(entry?'Уреди запис':'Нов запис'), form=el('form'), path=endpoint(resource)+(entry?'/'+encodeURIComponent(entry.id):'');
  const fields=resource==='records'&&entry?[['title','Наслов','text'],['status','Статус',statuses]]:schema[resource];
  for(const [key,label,type] of fields){
    const wrapper=el('label',label),input=el(Array.isArray(type)?'select':type==='textarea'?'textarea':'input');
    if(Array.isArray(type)) for(const val of (type.length?type:kinds))input.append(new Option(display(val),val));
    else if(type!=='textarea')input.type=type;
    input.name=key;input.required=key!=='details';
    if(key==='amount'){input.inputMode='decimal';input.pattern='(0|[1-9][0-9]{0,15})([.][0-9]{1,2})?';}
    if(key==='currency'){input.pattern='[A-Z]{3}';input.maxLength=3;}
    if(entry)input.value=entry[key];else if(key==='date')input.value=today();else if(key==='currency')input.value='EUR';
    wrapper.append(input);form.append(wrapper);
  }
  const msg=el('p');msg.setAttribute('role','status');
  const save=el('button','Зачувај');form.append(save,msg);
  async function mutate(method,payload){
    for(const ctl of form.elements)ctl.disabled=true;
    try{await request(path,method,payload);$('modal').close();await load();}
    catch(e){msg.textContent=e.message;}finally{for(const ctl of form.elements)ctl.disabled=false;}
  }
  form.onsubmit=e=>{e.preventDefault();const values=Object.fromEntries(new FormData(form));if(entry)values.version=entry.version;mutate(entry?(resource==='records'?'PATCH':'PUT'):'POST',values);};
  if(entry&&resource!=='records')form.append(button('Избриши',()=>{if(confirm('Трајно да се избрише овој запис?'))mutate('DELETE',{version:entry.version});}));
  body.append(form);
}
function records(title,kinds,board=false){
  const section=panel(title), list=data.records.filter(r=>kinds.includes(r.kind));
  section.append(button('Додај запис',()=>editor('records',null,kinds)));
  const container=el('div',undefined,board?'board':'');
  for(const status of (board?statuses:['all'])){
    const group=board?panel(display(status)):el('div'), entries=list.filter(r=>status==='all'||r.status===status);
    for(const r of entries)group.append(row(r.title,display(r.kind)+' · '+display(r.status),button('Уреди',()=>editor('records',r))));
    if(!entries.length)group.append(el('p','Нема записи.'));
    container.append(group);
  }
  section.append(container);return section;
}
function journal(resource,title){
  const section=panel(title);section.append(button('Додај запис',()=>editor(resource)));
  for(const item of data[resource]){
    const detail=resource==='memory'?[item.date,display(item.kind),item.source,display(item.status)]:[item.date,display(item.direction),item.amount+' '+item.currency];
    section.append(row(item.title,detail.join(' · '),button('Уреди',()=>editor(resource,item))));
  }
  if(!data[resource].length)section.append(el('p','Сè уште нема записи во овој простор.'));
  return section;
}
function cashHistory(){
  const section=panel('Месечни приливи и одливи'), label=el('label','Валута'), select=el('select'), chart=el('div');
  for(const currency of [...new Set(data.ledger.map(e=>e.currency))].sort()) select.append(new Option(currency,currency));
  label.append(select);section.append(label,chart);
  function draw(){
    const monthly=new Map();
    for(const entry of data.ledger.filter(e=>e.currency===select.value)){
      const key=entry.date.slice(0,7), month=monthly.get(key)||{income:0n,expense:0n};
      const [whole,fraction='']=entry.amount.split('.');
      month[entry.direction]+=BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));
      monthly.set(key,month);
    }
    const peak=[...monthly.values()].reduce((max,m)=>[max,m.income,m.expense].reduce((a,b)=>a>b?a:b),1n);
    chart.replaceChildren();
    for(const [month,values] of [...monthly].sort(([a],[b])=>b.localeCompare(a))){
      const group=el('details');group.append(el('summary',month));group.open=chart.children.length===0;
      for(const flow of ['income','expense']){
        const cents=values[flow],value=(cents/100n)+'.'+String(cents%100n).padStart(2,'0');
        const bar=el('progress');bar.max=1000;bar.value=Number(cents*1000n/peak);
        bar.setAttribute('aria-label',month+' '+flow+' '+value+' '+select.value);
        group.append(row(display(flow),value+' '+select.value),bar);
      }
      chart.append(group);
    }
  }
  select.onchange=draw;draw();return section;
}
function render(){
  const view=$('view');view.replaceChildren();
  $('areas').replaceChildren(...areas.map(name=>{const b=button(display(name),()=>{area=name;render();});if(name===area)b.setAttribute('aria-current','page');return b;}));
  if(!data)return;
  const titles={Home:'Дневен преглед',Self:'Личен развој',Academy:'Знаење и вештини',Business:'Деловни активности',Finance:'Паричен тек'};
  view.append(el('p',display(area).toUpperCase(),'eyebrow'),el('h1',titles[area]));
  if(area==='Home'){
    const tasks=data.records.filter(r=>r.kind==='task'),done=tasks.filter(r=>r.status==='done').length;
    const plan=panel('Напредок на задачите'),progress=el('progress');progress.max=tasks.length||1;progress.value=done;progress.setAttribute('aria-label','Завршени задачи');
    plan.append(el('p',done+' од '+tasks.length+' завршени','figure'),progress);
    const train=panel('Тренинг');const go=el('a','Отвори: германски 10×, мисли напамет, навики, книги →');go.href='train.html';
    train.append(el('p','Дневната рутина за учење и навики.'),go);
    view.append(train,plan,records('Список на задачи',['task']));
  }else if(area==='Self')view.append(records('Цели и навики',personalKinds),journal('memory','Контекст и меморија'));
  else if(area==='Academy'){
    const link=el('a','Отвори академија →');link.href='academy.html';view.append(link,records('План за учење',['lesson']));
  }else if(area==='Business'){
    const links=el('div',undefined,'row');
    for(const [text,href] of [['Journey','/journey/'],['PV налози','pv.html?workspace='+encodeURIComponent($('scope').value)],['Понуди и фактури','billing.html?workspace='+encodeURIComponent($('scope').value)],['Партнери','partners.html?workspace='+encodeURIComponent($('scope').value)],['Планирање','planning.html?workspace='+encodeURIComponent($('scope').value)],['Приватни документи','documents.html'],['Процена на понуда','qualification.html']]){
      const a=el('a',text+' →');a.href=href;links.append(a);
    }
    view.append(links,records('Работа по статус',businessKinds,true));
  }
  else{
    const grid=el('div',undefined,'grid');
    for(const f of data.flow){const box=panel(f.currency);box.append(el('p',f.net,'figure'),el('p','Нето паричен тек'),row('Приходи',f.income),row('Трошоци',f.expense));grid.append(box);}
    view.append(grid);if(data.ledger.length)view.append(cashHistory());view.append(journal('ledger','Трансакции'));
  }
}
function search(){
  if(!data)return;
  const box=openDialog('Пребарување'),label=el('label','Пребарај записи, меморија и трансакции'),input=el('input'),results=el('div');
  input.type='search';label.append(input);box.append(label,results);
  function show(){results.replaceChildren();let count=0;const term=input.value.trim().toLowerCase();
    for(const k of ['records','memory','ledger'])for(const r of data[k]){
      if(![r.title,r.kind,r.source,r.category,r.details].some(v=>v?.toLowerCase().includes(term)))continue;
      results.append(row(r.title,display(k),button('Отвори',()=>editor(k,r))));count++;
    }
    if(!count)results.append(el('p','Нема резултати.'));
  }
  input.oninput=show;input.focus();show();
}
$('search').onclick=search;
document.addEventListener('keydown',e=>{if(data&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();search();}});
enter().catch(e=>notice(e.message));

if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('./sw.js').catch(() => {});

// Security: change the local NAOMIX PRO password (sessions on other devices end).
$('security').onclick=()=>{
  const body=openDialog('Безбедност'),form=el('form'),msg=el('p');msg.setAttribute('role','status');
  body.append(el('p','Најава со NAOMIX корисничко име ја користи лозинката и кодот од naomix.eu. Овде се менува посебната лозинка за најава со е-пошта.'));
  for(const [name,label,auto] of [['current','Сегашна лозинка','current-password'],['next','Нова лозинка (најмалку 12 знаци)','new-password'],['repeat','Повтори ја новата лозинка','new-password']]){
    const wrap=el('label',label),input=el('input');input.type='password';input.name=name;input.required=true;input.autocomplete=auto;if(name!=='current')input.minLength=12;wrap.append(input);form.append(wrap);
  }
  form.append(el('button','Промени ја лозинката'),msg);body.append(form);
  // Signed-in devices
  const dev=el('section');dev.append(el('h3','Најавени уреди'));const list=el('ul'),dmsg=el('p');dmsg.setAttribute('role','status');list.className='sessions';
  const two=n=>String(n).padStart(2,'0'),fmt=t=>{const d=new Date(t);return `${d.getDate()}.${d.getMonth()+1}. ${two(d.getHours())}:${two(d.getMinutes())}`;};
  const load=async()=>{try{const rows=await request('sessions');list.replaceChildren(...rows.map(r=>{
      const li=el('li');li.append(el('strong',r.device+(r.current?' (овој уред)':'')),el('span',(r.created?' · најава '+fmt(r.created):'')+' · важи до '+fmt(r.expires)));
      if(!r.current){const b=el('button','Одјави');b.className='secondary';b.setAttribute('aria-label','Одјави '+r.device);b.onclick=async()=>{try{await request('sessions/'+r.id,'DELETE');dmsg.textContent=r.device+' е одјавен.';load();}catch(err){dmsg.textContent=err.message;}};li.append(' ',b);}
      return li;}));}catch(err){dmsg.textContent=err.message;}};
  const all=el('button','Одјави ги сите други уреди');all.className='secondary';
  all.onclick=async()=>{try{const r=await request('sessions/others','POST',{});dmsg.textContent='Одјавени уреди: '+r.ended+'.';load();}catch(err){dmsg.textContent=err.message;}};
  dev.append(list,all,dmsg);body.append(dev);load();
  // Database backups (owner only): daily automatic, manual now, integrity check, download
  const bk=el('section');bk.append(el('h3','Бекап на базата'),el('p','Секој ден по 03:00 (UTC) автоматски, се чуваат последните 14. Датотеката има приватни податоци: чувај ја само кај тебе.'));
  const blist=el('ul');blist.className='sessions';const bmsg=el('p');bmsg.setAttribute('role','status');
  const kb=n=>Math.max(1,Math.round(n/1024))+' KB';
  const bload=async()=>{try{const rows=await request('backups');blist.replaceChildren(...(rows.length?rows:[{empty:true}]).map(r=>{const li=el('li');
      if(r.empty){li.textContent='Уште нема бекап.';return li;}
      const a=el('a',r.name.slice(7,17));a.href='/api/v1/backups/'+encodeURIComponent(r.name);a.download=r.name;
      const chk=el('button','Провери');chk.className='secondary';chk.setAttribute('aria-label','Провери бекап '+r.name.slice(7,17));
      chk.onclick=async()=>{try{const v=await request('backups/'+encodeURIComponent(r.name)+'/verify','POST',{});bmsg.textContent=`${r.name.slice(7,17)}: исправен, ${v.tablesOk}/${v.tables} табели, ${v.rows} записи.`;}catch(err){bmsg.textContent=err.message;}};
      li.append(a,' · '+kb(r.bytes)+' ',chk);return li;}));}catch(err){bmsg.textContent=err.message;}};
  const now=el('button','Направи бекап сега');now.className='secondary';
  now.onclick=async()=>{now.disabled=true;try{const r=await request('backups','POST',{});bmsg.textContent='Бекапот е направен: '+r.name.slice(7,17)+'.';bload();}catch(err){bmsg.textContent=err.message;}finally{now.disabled=false;}};
  bk.append(blist,now,bmsg);body.append(bk);bload();
  form.onsubmit=async e=>{e.preventDefault();const v=Object.fromEntries(new FormData(form));
    if(v.next!==v.repeat){msg.textContent='Новите лозинки не се исти.';return;}
    try{await request('password','POST',{current:v.current,next:v.next});form.reset();msg.textContent='Лозинката е променета. Другите уреди се одјавени.';}
    catch(err){msg.textContent=err.message;}};
};
