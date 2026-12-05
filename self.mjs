const $ = id => document.getElementById(id);
const labels = {communication:'Комуникација',discipline:'Дисциплина',finance:'Финансии',sales:'Продажба',leadership:'Лидерство'};
const outcomes = {done:'Исполнета',missed:'Пропуштена',clear:'Без запис'};
const statuses = {draft:'Планирани',active:'Активни',done:'Завршени'};
let base, data;
const dayInput=$('check').elements.day;
const localDay = date => [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
const today=localDay(new Date());
dayInput.value=today;
dayInput.max=today;
for (const [key,label] of Object.entries(labels)) $('rates').elements.skill.add(new Option(label,key));
async function api(url,method='GET',input){
  const res=await fetch(url,{method,cache:'no-store',headers:{'Content-Type':'application/json'},body:input?JSON.stringify(input):undefined});
  if(!res.ok){
    if(res.status===401 || res.status===403){$('private').hidden=true;data=null;}
    throw Error(res.status===401?'Најави се во работниот простор.':'Барањето не успеа ('+res.status+').');
  }
  return res.json();
}
function element(tag,text){const item=document.createElement(tag);item.textContent=text;return item;}
function heat(){
  const form=$('check').elements;
  const rows=data.checks.filter(row=>row.habit_id===form.habit.value);
  const known=new Map(rows.map(row=>[row.day,row.outcome]));
  const grid=$('heat');grid.replaceChildren();
  form.outcome.value=known.get(form.day.value)||'clear';
  $('history').replaceChildren(...rows.map(row=>element('li',row.day+' · '+outcomes[row.outcome])));
  if(!form.habit.value){$('range').textContent='Додај навика за да започнеш.';$('progress').textContent='';return;}
  if(!form.day.value||!form.day.validity.valid)return;
  const end=new Date(form.day.value+'T12:00:00');
  let done=0,seen=0;
  for(let offset=27;offset>=0;offset--){
    const date=new Date(end);
    date.setDate(date.getDate()-offset);
    const day=localDay(date),outcome=known.get(day)||'clear';
    if(offset===27)$('range').textContent='28 дена · '+day+' — '+form.day.value;
    if(outcome==='done')done++;
    if(outcome!=='clear')seen++;
    const cell=element('button',date.getDate()+' '+({done:'✓',missed:'×',clear:'·'})[outcome]);
    cell.type='button';cell.className=outcome;cell.title=day+' · '+outcomes[outcome];cell.setAttribute('aria-label',cell.title);
    cell.onclick=()=>{form.day.value=day;heat();form.outcome.focus();};
    grid.append(cell);
  }
  $('progress').textContent=done+' исполнети · '+(seen-done)+' пропуштени · '+(28-seen)+' дена без запис.';
}
function drawSkills(){
  const ratings=new Map(data.ratings.map(item=>[item.skill,item.rating]));
  const field=$('rates').elements;
  field.rating.value=String(ratings.get(field.skill.value)??1);
  $('legend').replaceChildren(...Object.entries(labels).map(([skill,label])=>element('li',label+' · '+(ratings.has(skill)?ratings.get(skill)+'/5':'без оценка'))));
  const graph=$('radar');graph.replaceChildren();graph.style.display=ratings.size===5?'block':'none';
  if(ratings.size!==5)return;
  const point=(i,radius)=>{const a=2*Math.PI*i/5-Math.PI/2;return [110+radius*Math.cos(a),110+radius*Math.sin(a)].join(',');};
  function shape(tag,attributes){const node=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attributes))node.setAttribute(k,v);graph.append(node);return node;}
  const keys=Object.keys(labels);
  for(let ring=1;ring<=5;ring++)shape('polygon',{points:keys.map((_,i)=>point(i,ring*17)).join(' '),fill:'none',stroke:'#677872'});
  shape('polygon',{points:keys.map((key,i)=>point(i,ratings.get(key)*17)).join(' '),fill:'#679b33','fill-opacity':'.45',stroke:'currentColor'});
  keys.forEach((key,i)=>{const [x,y]=point(i,100).split(',');shape('text',{x,y,fill:'currentColor','text-anchor':'middle'}).textContent=String(i+1);});
}
async function refresh(){
  data=await api(base+'self');
  const menu=$('check').elements.habit,selected=menu.value;
  menu.replaceChildren(...data.records.filter(item=>item.kind==='habit').map(item=>new Option(item.title,item.id)));
  if([...menu.options].some(option=>option.value===selected))menu.value=selected;
  $('check').querySelector('button').disabled=!menu.value;
  heat();drawSkills();
  const map=$('goals');map.replaceChildren();
  for(const [status,label] of Object.entries(statuses)){
    const goals=data.records.filter(row=>row.kind==='goal'&&row.status===status);
    const group=document.createElement('details');group.open=goals.length>0;
    group.append(element('summary',label+' ('+goals.length+')'));
    const list=document.createElement('ul');for(const goal of goals)list.append(element('li',goal.title));
    group.append(list);map.append(group);
  }
}
function onSave(id,action){
  const form=$(id);
  form.onsubmit=async ev=>{ev.preventDefault();const button=form.querySelector('button');button.disabled=true;
    try{await action(form.elements);await refresh();$('message').textContent='Зачувано.';}
    catch(error){$('message').textContent=error.message;}finally{button.disabled=false;}
  };
}
for(const [id,kind] of [['newGoal','goal'],['newHabit','habit']])onSave(id,async fields=>{
  await api(base+'records','POST',{kind,title:fields.title.value.trim()});fields.title.value='';
});
onSave('check',f=>api(base+'self/check','PUT',{day:f.day.value,habit_id:f.habit.value,outcome:f.outcome.value}));
onSave('rates',f=>api(base+'self/rating','PUT',{skill:f.skill.value,rating:Number(f.rating.value)}));
dayInput.onchange=heat;$('check').elements.habit.onchange=heat;$('rates').elements.skill.onchange=drawSkills;
try{
  const owner=await api('/api/v1/me');
  const workspace=owner.workspaces.find(w=>w.kind==='personal');
  if(!workspace)throw Error('Потребен е личен работен простор.');
  base='/api/v1/workspaces/'+workspace.id+'/';
  await refresh();$('private').hidden=false;
}catch(error){$('message').textContent=error.message;}
