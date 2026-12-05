import {assess,recommend} from './lib/academy.mjs';
import {lessons} from './academy-content.mjs';
const $=id=>document.getElementById(id);
let history={attempts:[],practice:[],threshold:95},connected=false;
let selected=lessons.find(l=>l.id===location.hash.slice(1))||lessons[0];
function el(tag,content){const node=document.createElement(tag);if(content!=null)node.textContent=content;return node;}
async function request(path, method='GET',data){
  const res=await fetch('/api/v1/academy/'+path,{method,headers:data?{'Content-Type':'application/json'}:{},credentials:'same-origin',cache:'no-store',body:data?JSON.stringify(data):undefined});
  if(!res.ok)throw Error(res.status===401?'Sign in to your workspace to save learning history.':'Learning service unavailable ('+res.status+').');
  return res.json();
}
const prior=id=>history.attempts.find(a=>a.lesson_id===id);
const due=id=>prior(id)&&Date.parse(prior(id).due_at)<=Date.now();
function list(){
  const filter=$('filter').value;
  const items=lessons.filter(l=>filter==='All levels'||filter===l.level||(filter==='Due for review'&&due(l.id)));
  const nav=$('topics');nav.replaceChildren();
  if(!items.length){nav.append(el('p','No reviews due.'));return;}
  for(const l of items){const button=el('button',l.topic);button.setAttribute('aria-current',String(l.id===selected.id));button.onclick=()=>choose(l);nav.append(button);}
}
function choose(l){selected=l;window.history.replaceState(null,'','#'+l.id);list();render();}
function render(){
  const l=selected, article=$('lesson'),attempt=prior(l.id),record=history.practice.find(p=>p.lesson_id===l.id);
  article.replaceChildren(el('small',l.level+' / '+l.topic),el('h2',l.title),el('p',l.concept));
  if(attempt)article.append(el('p','Latest quiz: '+attempt.score+'%. Next review: '+new Date(attempt.due_at).toLocaleDateString()+'.'));
  article.append(el('h3','Business scenario'),el('p',l.example));
  const flow=el('div');flow.className='flow';flow.setAttribute('aria-label','Learning sequence');for(const item of ['Read scenario','→','Decide','→','Apply'])flow.append(el('span',item));article.append(flow);
  const flash=el('details');flash.append(el('summary','Recall the principle'),el('p',l.concept));article.append(flash);
  const quiz=el('form');
  l.questions.forEach((question,index)=>{
    const field=el('fieldset');field.append(el('legend',question.prompt));
    const order=[0,1,2];for(let i=2;i>0;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
    for(const i of order){const label=el('label'),radio=el('input');radio.type='radio';radio.name='q'+index;radio.value=i;radio.required=true;label.append(radio,' '+question.answers[i]);field.append(label);}
    quiz.append(field);
  });
  const check=el('button','Check answers'),result=el('div');result.setAttribute('role','status');quiz.append(check,result);article.append(el('h3','Decision check'),quiz);
  quiz.onsubmit=async ev=>{ev.preventDefault();const form=new FormData(quiz),answers=l.questions.map((_,i)=>Number(form.get('q'+i)));check.disabled=true;
    try{const assessment=assess(answers,history.threshold);
      if(connected){const row=await request('attempt/'+l.id,'POST',{answers});history.attempts=history.attempts.filter(a=>a.lesson_id!==l.id).concat(row);list();}
      result.replaceChildren(el('p',assessment.score+'%. '+(connected?'Attempt saved.':'Practice only.')));
      for(const index of assessment.missed){const q=l.questions[index];result.append(el('p',q.prompt+' '+q.answers[0]));}
      const next=recommend(lessons,history.attempts);
      if(next&&next.id!==l.id){const b=el('button','Recommended: '+next.title);b.type='button';b.onclick=()=>choose(next);result.append(b);}
    }catch(error){result.textContent=error.message;}finally{check.disabled=false;}};
  article.append(el('h3','Apply it to NAOMIX'),el('p',l.practice));
  const practice=el('form'),note=el('textarea'),confidence=el('select');note.required=true;note.maxLength=4000;note.value=record?.note||'';
  for(let i=1;i<=5;i++){const o=el('option',String(i));o.value=i;confidence.append(o);}confidence.value=String(record?.confidence??3);
  const nl=el('label','Practice evidence or observations'),cl=el('label','Self-rated confidence (1–5)');nl.append(note);cl.append(confidence);
  const save=el('button','Save practice'),message=el('p');message.setAttribute('role','status');save.disabled=!connected;practice.append(nl,cl,save,message);
  if(record){const del=el('button','Delete evidence');del.type='button';del.onclick=async()=>{try{await request('practice/'+l.id,'DELETE');history.practice=history.practice.filter(p=>p.lesson_id!==l.id);render();}catch(e){message.textContent=e.message;}};practice.append(' ',del);}
  practice.onsubmit=async ev=>{ev.preventDefault();save.disabled=true;const item={lesson_id:l.id,note:note.value.trim(),confidence:Number(confidence.value)};
    try{await request('practice/'+l.id,'PUT',item);history.practice=history.practice.filter(p=>p.lesson_id!==l.id).concat(item);render();$('notice').textContent='Practice evidence saved.';}catch(e){message.textContent=e.message;}finally{save.disabled=!connected;}};
  article.append(practice,el('p','Confidence is self-reported. The quiz measures this decision. Practice evidence awaits independent review.'));
  const a=el('a','Reference · '+new URL(l.source).hostname);a.href=l.source;a.rel='noreferrer';article.append(a);
}
$('filter').onchange=()=>{const f=$('filter').value;const first=lessons.find(l=>l.level===f||(f==='Due for review'&&due(l.id)));if(first)choose(first);else list();};
$('preferences').onsubmit=async ev=>{ev.preventDefault();try{const data=await request('threshold','PUT',{threshold:Number($('threshold').value)});history.threshold=data.threshold;$('notice').textContent='Threshold saved for new attempts.';}catch(e){$('notice').textContent=e.message;}};
try{history=await request('state');connected=true;$('threshold').value=history.threshold;$('notice').textContent=history.attempts.length+' of '+lessons.length+' decision checks attempted.';}catch(e){$('notice').textContent=e.message.startsWith('Sign in')?e.message:'Learning history is unavailable. You can read and practise without saving.';}
$('preferences').querySelector('button').disabled=!connected;list();render();
