const $=id=>document.getElementById(id);
async function request(path,method='GET'){
  const response=await fetch('/api/v1/'+path,{method,cache:'no-store'});
  if(!response.ok)throw Error(response.status===401?'Најави се на почетната страница.':'Барањето не успеа.');
  return response.json();
}
function list(id,strings){
  $(id).replaceChildren(...strings.map(text=>{const li=document.createElement('li');li.textContent=text;return li;}));
}
async function sessions(){
  const rows=await request('settings/sessions');
  list('sessions',rows.map(row=>(row.current?'Оваа сесија':'Друга сесија')+' · истекува '+new Date(row.expires_at).toLocaleString('mk')));
  $('revoke').disabled=rows.length<2;
}
async function audit(){
  const scope=$('scope').value;
  list('audit',[]);
  const rows=await request('workspaces/'+encodeURIComponent(scope)+'/audit');
  if(scope!==$('scope').value)return;
  list('audit',rows.length?rows.map(row=>new Date(row.occurred_at).toLocaleString('mk')+' · '+row.action):['Нема записи за овој простор.']);
}
function error(e){$('status').textContent=e.message;}
$('scope').onchange=()=>audit().catch(error);
$('revoke').onclick=async()=>{
  if(!confirm('Да се одјават сите други сесии?'))return;
  try{const response=await request('settings/other-sessions','DELETE');await sessions();$('status').textContent='Одјавени сесии: '+response.removed;}catch(e){error(e);}
};
try{
  const {workspaces}=await request('me');
  for(const w of workspaces)$('scope').add(new Option(w.name,w.id));
  await Promise.all([sessions(),workspaces.length?audit():Promise.resolve()]);
  $('private').hidden=false;
}catch(e){error(e);}
