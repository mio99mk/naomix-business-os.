import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

// Target an isolated test database bootstrapped with these disposable credentials.
const base = process.env.TEST_API_URL;
const origin = process.env.APP_ORIGIN;
if (!base || !origin || !process.env.OWNER_PASSWORD) throw Error('Missing test environment');
let cookie;
async function request(path, method='GET', data) {
  return fetch(new URL('/api/v1/' + path, base), {
    method, headers: {Origin: origin, 'Content-Type': 'application/json', ...(cookie && {Cookie: cookie})},
    body: data === undefined ? undefined : JSON.stringify(data)
  });
}
assert.equal((await request('me')).status, 401);
const login = await request('login', 'POST', {email: process.env.OWNER_EMAIL, password: process.env.OWNER_PASSWORD});
assert.equal(login.status, 200);
cookie = login.headers.get('set-cookie').split(';')[0];
const {workspaces} = await (await request('me')).json();
const workspace = workspaces.find(item => item.kind === 'personal');
const path = 'workspaces/' + workspace.id + '/';
assert.equal((await request('workspaces/' + randomUUID() + '/memory')).status, 403);
const memory = {title:'QA observation',details:'integration fixture',source:'test',category:'decision',kind:'fact',status:'active',date:'2026-01-02'};
const created = await request(path + 'memory','POST',memory);
assert.equal(created.status,201);
const entry = await created.json();
assert.equal((await request(path+'memory/'+entry.id,'PUT',{...memory,status:'archived',version:entry.version})).status,200);
assert.equal((await request(path+'memory/'+entry.id,'DELETE',{version:entry.version})).status,409);
assert.equal((await request(path+'memory/'+entry.id,'DELETE',{version:entry.version+1})).status,200);
const payment = await request(path+'ledger','POST',{title:'QA cash',date:'2026-01-02',direction:'income',amount:'12.34',currency:'EUR'});
assert.equal(payment.status,201);
const saved = await payment.json();
assert.equal((await (await request(path+'cash-flow')).json()).find(x=>x.currency==='EUR').net,'12.34');
assert.equal((await request(path+'ledger/'+saved.id,'DELETE',{version:saved.version})).status,200);
assert.equal((await request('academy/state')).status,200);
assert.equal((await request('academy/attempt/entrepreneurship','POST',{answers:[0,0,1]})).status,201);
assert.equal((await request(path+'documents')).status,200);
assert.equal((await request('settings/sessions')).status,200);
assert.equal((await request(path+'audit')).status,200);
assert.equal((await request(path+'self/rating','PUT',{skill:'communication',rating:3})).status,200);
assert.equal((await request(path+'finance')).status,200);
const companyPath='workspaces/'+workspaces.find(item=>item.kind==='company').id+'/';
assert.equal((await request(companyPath+'self')).status,403);
assert.equal((await request(companyPath+'operations/review','POST',{kind:'risk',title:'QA risk',rationale:'Restore drill',review_on:'2026-03-01'})).status,200);
const upload=await fetch(new URL('/api/v1/'+path+'documents',base),{method:'POST',
  headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/octet-stream','X-Document-Name':'restore-fixture.txt'},body:'NAOMIX restore fixture'});
assert.equal(upload.status,201);
const document=await upload.json();
assert.equal(await (await request(path+'documents/'+document.id)).text(),'NAOMIX restore fixture');
assert.equal((await request('logout','POST')).status,200);
assert.equal((await request('me')).status,401);
console.log('Passed PostgreSQL session, scope, version, cash flow, academy and document checks.');
