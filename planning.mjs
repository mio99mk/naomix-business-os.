const $ = id => document.getElementById(id);
const kinds = ['project','task','goal','lead','campaign'];
const stages = ['draft','active','done'];
const fields = $('form').elements;
const day = 86400000;
let records = [], view = 'Board', editing = null, generation = 0;
const capitalize = text => text[0].toUpperCase() + text.slice(1);
function element(tag, value, cls) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (cls) node.className = cls;
  return node;
}
function option(parent, value, label) { parent.add(new Option(label, value)); }
function resetSession() {
  generation++;
  records = [];
  editing = null;
  $('planning').hidden = true;
  $('editor').close();
  $('output').replaceChildren();
  $('scope').replaceChildren();
  $('form').reset();
  $('gateLink').hidden = false;
}
async function request(path, method = 'GET', body) {
  const response = await fetch('/api/v1/' + path, {
    method, cache: 'no-store', credentials: 'same-origin',
    headers: body ? {'Content-Type':'application/json'} : {},
    body: body ? JSON.stringify(body) : undefined
  });
  if (response.status === 401) {
    resetSession();
    throw Error('Sign in to open your planning board.');
  }
  if (!response.ok) {
    const error = Error(response.status === 409 ? 'Another change was saved first. Reopen this record to review the latest version.' : 'Request failed (' + response.status + ').');
    error.status = response.status;
    throw error;
  }
  return response.json();
}
function endpoint() { return 'workspaces/' + encodeURIComponent($('scope').value) + '/records'; }
async function refresh() {
  const revision = ++generation;
  records = [];
  $('output').replaceChildren();
  $('new').disabled = true;
  $('message').textContent = 'Loading records…';
  try {
    const result = await request(endpoint());
    if (revision !== generation) return;
    records = result.filter(row => kinds.includes(row.kind));
    $('message').textContent = result.length >= 500 ? 'Searching within the latest 500 workspace records.' : '';
    $('new').disabled = false;
    render();
  } catch (error) {
    if (revision === generation || $('planning').hidden) $('message').textContent = error.message;
  }
}
function recordButton(row, cls) {
  const button = element('button', undefined, cls);
  button.type = 'button';
  button.append(element('strong',row.title), element('small',capitalize(row.kind) + ' · ' + row.status,'metadata'));
  button.onclick = () => openEditor(row);
  return button;
}
function board(rows) {
  const lanes = element('div', undefined, 'lanes');
  for (const stage of stages) {
    const lane = element('section',undefined,'lane');
    const cards = rows.filter(row => row.status === stage);
    const heading = element('h2',stage);
    heading.append(element('small',String(cards.length)));
    lane.append(heading);
    cards.forEach(row => lane.append(recordButton(row,'ticket')));
    if (!cards.length) lane.append(element('p','No records in this stage.','metadata'));
    lanes.append(lane);
  }
  return lanes;
}
function timeline(rows) {
  const list = element('ol', undefined, 'history');
  const events = rows.flatMap(row => {
    const history = [{row, time: row.created_at, action: 'Created'}];
    if (row.updated_at !== row.created_at) history.push({row, time: row.updated_at, action: 'Last updated'});
    return history;
  }).sort((a,b) => Date.parse(b.time) - Date.parse(a.time));
  for (const event of events) {
    const item = element('li');
    item.append(element('p',event.action + ' · ' + new Date(event.time).toLocaleString(),'metadata'),recordButton(event.row,'ticket'));
    list.append(item);
  }
  return list;
}
function svg(tag, attributes) {
  const node = document.createElementNS('http://www.w3.org/2000/svg',tag);
  Object.entries(attributes).forEach(([name,value]) => node.setAttribute(name,String(value)));
  return node;
}
const dateOnly = value => String(value || '').slice(0,10);
function schedule(rows) {
  const container = element('div');
  const dated = rows.filter(row => row.start_date && row.end_date).sort((a,b) => a.start_date.localeCompare(b.start_date));
  if (dated.length) {
    const first = Math.min(...dated.map(row => Date.parse(dateOnly(row.start_date))));
    const last = Math.max(...dated.map(row => Date.parse(dateOnly(row.end_date))));
    const span = last - first + day;
    const axis = element('div',undefined,'axis');
    const bounds = element('div',undefined,'bounds');
    bounds.append(element('time',new Date(first).toISOString().slice(0,10)),element('time',new Date(last).toISOString().slice(0,10)));
    axis.append(element('span','Planned dates'),bounds);
    container.append(axis);
    dated.forEach(row => {
      const start = dateOnly(row.start_date), finish = dateOnly(row.end_date);
      const entry = element('div',undefined,'schedule-row');
      const button = recordButton(row);
      button.append(element('small',start + ' → ' + finish));
      const chart = svg('svg',{viewBox:'0 0 1000 20',preserveAspectRatio:'none','aria-hidden':'true'});
      chart.append(svg('rect',{width:1000,height:4,y:8,class:'track'}),svg('rect',{
        x:(Date.parse(start)-first)*1000/span,width:(Date.parse(finish)-Date.parse(start)+day)*1000/span,
        y:3,height:14,class:'bar'
      }));
      entry.append(button,chart);
      container.append(entry);
    });
  }
  const undated = rows.filter(row => !row.start_date || !row.end_date);
  if (undated.length) {
    container.append(element('h2','Unscheduled'),element('p','Open a record to set its planned dates.'));
    undated.forEach(row => container.append(recordButton(row,'ticket')));
  }
  return container;
}
function render() {
  const term = $('query').value.trim().toLocaleLowerCase();
  const rows = records.filter(row => (!$('kind').value || row.kind === $('kind').value) && row.title.toLocaleLowerCase().includes(term));
  const result = !rows.length ? element('p',records.length ? 'No matching records.' : 'Create a project, task, goal, lead or campaign to begin.') :
    view === 'Board' ? board(rows) : view === 'Schedule' ? schedule(rows) : timeline(rows);
  $('output').replaceChildren(result);
}
function openEditor(row) {
  editing = row;
  $('form').reset();
  $('editMessage').textContent = '';
  $('editTitle').textContent = row ? 'Edit record' : 'New record';
  fields.kind.value = row?.kind || $('kind').value || 'project';
  fields.kind.disabled = Boolean(row);
  $('existing').hidden = !row;
  fields.title.value = row?.title || '';
  fields.status.value = row?.status || 'draft';
  fields.start_date.value = dateOnly(row?.start_date);
  fields.end_date.value = dateOnly(row?.end_date);
  $('editor').showModal();
  fields.title.focus();
}
$('form').onsubmit = async event => {
  event.preventDefault();
  const title = fields.title.value.trim();
  if (!title) { $('editMessage').textContent = 'Enter a title.'; fields.title.focus(); return; }
  const start = fields.start_date.value, finish = fields.end_date.value;
  if (editing && (Boolean(start) !== Boolean(finish) || start > finish)) {
    $('editMessage').textContent = 'Enter both dates with the finish on or after the start, or clear both.';
    return;
  }
  const record = editing;
  const path = endpoint() + (record ? '/' + record.id : '');
  $('save').disabled = true;
  try {
    await request(path,record ? 'PATCH' : 'POST',record ? {title,status:fields.status.value,version:record.version,start_date:start || null,end_date:finish || null} : {kind:fields.kind.value,title});
    $('editor').close();
    await refresh();
  } catch (error) {
    if (error.status === 409) { $('editor').close(); await refresh(); }
    const target = $('editor').open ? 'editMessage' : 'message';
    $(target).textContent = error.message;
  } finally { $('save').disabled = false; }
};
$('cancel').onclick = () => $('editor').close();
$('new').onclick = () => openEditor(null);
$('query').oninput = render;
$('kind').onchange = render;
$('scope').onchange = refresh;
$('views').onclick = event => {
  const selected = event.target.closest('button[data-view]');
  if (!selected) return;
  $('views').querySelector('[aria-current]')?.removeAttribute('aria-current');
  selected.setAttribute('aria-current','page');
  view = selected.dataset.view;
  render();
};
for (const kind of kinds) { option($('kind'),kind,capitalize(kind)); option(fields.kind,kind,capitalize(kind)); }
try {
  document.documentElement.dataset.theme = localStorage.getItem('naomix.theme') || 'System';
} catch {}
try {
  const me = await request('me');
  for (const scope of me.workspaces) option($('scope'),scope.id,scope.name);
  const preferred = new URLSearchParams(location.search).get('workspace');
  if (me.workspaces.some(scope => scope.id === preferred)) $('scope').value = preferred;
  if ($('scope').value) { $('planning').hidden = false; await refresh(); }
  else $('message').textContent = 'No workspace is assigned to this account.';
} catch (error) { $('message').textContent = error.message; }
