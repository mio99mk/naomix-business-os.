const el = id => document.getElementById(id);
const space = el('space');
const file = el('file');
const status = el('status');
let documents = [];
const target = el('target');
const record = el('record');
const expiry = el('expiry');
const endpoint = () => '/api/v1/workspaces/' + encodeURIComponent(space.value) + '/documents';
async function request(url, options) {
  const response = await fetch(url,{cache:'no-store',...options});
  if (response.status === 401) throw Error('Најави се преку NAOMIX PRO.');
  const result = await response.json();
  if (!response.ok) throw Error(result.error || 'Барањето не успеа.');
  return result;
}
function busy(value) {
  space.disabled = value || !space.options.length;
  el('save').disabled = space.disabled;
  file.disabled = space.disabled;
  for (const field of [target,record,expiry]) field.disabled=space.disabled;
  el('items').inert = value;
}
async function run(action) {
  busy(true);
  try { await action(); }
  catch (error) {status.textContent = error.message;}
  finally {busy(false);}
}
async function refresh() {
  const url = endpoint();
  const list = el('items');
  list.replaceChildren();
  const [rows, records] = await Promise.all([request(url),request(url.replace(/documents$/,'records'))]);
  documents = rows;
  target.replaceChildren(new Option('Нов документ',''));
  record.replaceChildren(new Option('Без поврзување',''));
  expiry.value = '';
  for (const r of records) record.add(new Option(r.title,r.id));
  const names = new Map(records.map(r=>[r.id,r.title]));
  for (const row of rows) {
    target.add(new Option(row.filename + ' · v' + row.version,row.id));
    if (row.record_id && !names.has(row.record_id)) {
      names.set(row.record_id,row.record_id);
      record.add(new Option(row.record_id,row.record_id));
    }
    const li = document.createElement('li');
    const link = document.createElement('a');
    link.href = url + '/' + encodeURIComponent(row.id);
    link.textContent = row.filename;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Избриши';
    remove.setAttribute('aria-label','Избриши ' + row.filename);
    remove.onclick = () => {
      if (confirm('Трајно избриши „' + row.filename + '“?')) run(async () => {
        await request(link.href,{method:'DELETE'});
        await refresh();
      });
    };
    li.append(link,' · ' + row.byte_count.toLocaleString('mk') + ' B · ' + new Date(row.created_at).toLocaleDateString('mk') + ' ',remove);
    li.append(' · v' + row.version);
    if (row.expires_on) li.append(' · Важи до ' + row.expires_on);
    if (row.record_id) li.append(' · ' + names.get(row.record_id));
    if (row.version > 1) {
      const field = document.createElement('input');
      field.type='number'; field.min='1'; field.max=String(row.version-1); field.value=field.max;
      field.setAttribute('aria-label','Број на претходна верзија за ' + row.filename);
      const old = document.createElement('a');
      old.href = link.href + '/versions/' + field.value;
      old.textContent = 'Преземи претходна верзија';
      field.oninput=()=>{if (field.value && field.validity.valid) old.href=link.href + '/versions/' + field.value; else old.removeAttribute('href');};
      li.append(' ',field,' ',old);
    }
    list.append(li);
  }
  status.textContent = rows.length ? 'Документи: ' + rows.length : 'Овој простор сè уште нема документи.';
}
target.onchange = () => {
  const doc = documents.find(row=>row.id === target.value);
  expiry.value = doc?.expires_on || '';
  record.value = doc?.record_id || '';
};
space.onchange = () => run(async () => {file.value=''; await refresh();});
el('upload').onsubmit = event => {
  event.preventDefault();
  run(async () => {
    const selected = file.files[0];
    if (!selected || !selected.size || selected.size > 2097152) throw Error('Избери датотека од 1 бајт до 2 MiB.');
    const doc = documents.find(row=>row.id === target.value);
    const headers = {'X-Document-Name':encodeURIComponent(selected.name),'Content-Type':'application/octet-stream'};
    if (doc) headers['X-Document-Version'] = String(doc.version);
    if (expiry.value) headers['X-Expires-On'] = expiry.value;
    if (record.value) headers['X-Record-Id'] = record.value;
    await request(endpoint() + (doc ? '/' + doc.id : ''),{method:doc ? 'PUT' : 'POST',headers,body:selected});
    file.value='';
    await refresh();
  });
};
run(async () => {
  const me = await request('/api/v1/me');
  for (const w of me.workspaces) space.add(new Option(w.name,w.id));
  if (space.value) await refresh();
  else status.textContent = 'Нема достапен работен простор.';
});
