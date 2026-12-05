// NAOMIX · the client's (Auftraggeber's) page for one PV project, opened through the private link
// client.html#<key>. The key stays in the address fragment, so it is not sent in logs or referrers.
const $ = id => document.getElementById(id);
const el = (tag, attrs = {}, ...kids) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'text') node.textContent = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) node.append(kid);
  return node;
};
const key = location.hash.slice(1);
const base = '/api/v1/client/' + key;
function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 3200); }
async function api(path = '', method = 'GET', data) {
  const r = await fetch(base + path, {method, headers: data ? {'Content-Type': 'application/json'} : {}, body: data ? JSON.stringify(data) : undefined, credentials: 'omit', cache: 'no-store'});
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'Fehler'), {status: r.status});
  return j;
}
const fmt = d => new Date(d).toLocaleString('de-DE', {dateStyle: 'short', timeStyle: 'short'});

async function show() {
  const view = $('view');
  if (!/^[a-f0-9]{40}$/.test(key)) { view.replaceChildren(el('div', {class: 'card'}, el('h1', {text: 'Link ungültig'}), el('p', {class: 'muted', text: 'Bitte den vollständigen Link aus der Nachricht von NAOMIX öffnen.'}))); return; }
  let P;
  try { P = await api(); } catch (e) { view.replaceChildren(el('div', {class: 'card'}, el('h1', {text: 'Link nicht mehr gültig'}), el('p', {class: 'muted', text: e.message}))); return; }
  const idx = P.statuses.findIndex(s => s[0] === P.status);
  const done = P.steps.filter(s => s.done).length;
  view.replaceChildren(
    el('p', {class: 'eyebrow', text: P.number}), el('h1', {text: P.title}),
    el('p', {class: 'muted', text: [P.address, P.start_date && 'Termin: ' + new Date(P.start_date + 'T12:00:00Z').toLocaleDateString('de-DE')].filter(Boolean).join(' · ')}),
    el('div', {class: 'card stack', id: 'status'}, el('b', {text: 'Stand: ' + P.statusName}),
      el('div', {class: 'steps'}, ...P.statuses.map((_, i) => el('span', {class: i <= idx ? 'on' : ''}))), el('div', {class: 'stepnames'}, ...P.statuses.map(s => el('span', {text: s[1]})))),
    el('div', {class: 'card stack', id: 'progress'}, el('b', {text: `Fotodokumentation: ${done}/${P.steps.length} Schritte`}),
      el('ul', {style: 'margin:0;padding:0;list-style:none;display:grid;gap:4px'}, ...P.steps.map(s => el('li', {text: (s.done ? '✓ ' : '○ ') + s.de}))),
      P.photos.length ? el('div', {class: 'grid', style: 'grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px'}, ...P.photos.map(p => el('a', {href: base + '/photos/' + p.id, target: '_blank', rel: 'noopener'}, el('img', {src: base + '/photos/' + p.id, alt: P.steps.find(s => s.step === p.step)?.de || 'Foto', loading: 'lazy', style: 'width:100%;aspect-ratio:1;object-fit:cover;border-radius:10px'})))) : null),
    chat(P), acceptance(P));
}
function chat(P) {
  const list = el('div', {class: 'stack', style: 'gap:8px'}, ...(P.messages.length ? P.messages.map(m => el('div', {style: `padding:10px 12px;border-radius:12px;background:var(--s2);${m.role === 'client' ? 'margin-left:18%' : 'margin-right:18%'}`},
    el('div', {class: 'small muted', text: `${m.author} · ${fmt(m.created_at)}`}), el('div', {text: m.body}))) : [el('p', {class: 'small muted', text: 'Noch keine Nachrichten.'})]));
  const name = el('input', {name: 'author', placeholder: 'Ihr Name', maxlength: 120, required: true, autocomplete: 'name', value: localStorageGet('nx.client.name')});
  const body = el('textarea', {name: 'body', placeholder: 'Nachricht an NAOMIX', maxlength: 2000, required: true, style: 'min-height:80px'});
  const form = el('form', {class: 'stack'}, name, body, el('button', {class: 'btn', text: 'Senden'}));
  form.onsubmit = async e => {
    e.preventDefault();
    try { await api('/messages', 'POST', {author: name.value, body: body.value}); localStorageSet('nx.client.name', name.value); toast('Nachricht gesendet'); show(); }
    catch (err) { toast(err.message); }
  };
  return el('div', {class: 'card stack', id: 'chat'}, el('b', {text: 'Nachrichten'}), list, form);
}
function acceptance(P) {
  if (P.acceptance) return el('div', {class: 'card stack', id: 'abnahme'}, el('b', {text: 'Abnahme erfolgt ✓'}), el('p', {class: 'muted', text: `Unterschrieben von ${P.acceptance.signer} am ${fmt(P.acceptance.signed_at)}${P.acceptance.place ? ' in ' + P.acceptance.place : ''}.`}), P.acceptance.defects ? el('p', {text: 'Mängel: ' + P.acceptance.defects}) : null);
  if (!P.canSign) return el('div', {class: 'card', id: 'abnahme'}, el('b', {text: 'Abnahme'}), el('p', {class: 'small muted', text: 'Die Abnahme ist möglich, sobald die Montage dokumentiert ist.'}));
  const canvas = el('canvas', {width: 600, height: 200, style: 'width:100%;height:160px;background:#fff;border-radius:12px;touch-action:none', 'aria-label': 'Unterschriftsfeld'});
  const ctx = canvas.getContext('2d'); let drawing = false, signed = false;
  ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.strokeStyle = '#0b0f12';
  const pos = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * canvas.width / r.width, (e.clientY - r.top) * canvas.height / r.height]; };
  canvas.addEventListener('pointerdown', e => { drawing = true; canvas.setPointerCapture(e.pointerId); ctx.beginPath(); ctx.moveTo(...pos(e)); });
  canvas.addEventListener('pointermove', e => { if (!drawing) return; ctx.lineTo(...pos(e)); ctx.stroke(); signed = true; });
  canvas.addEventListener('pointerup', () => { drawing = false; });
  const signer = el('input', {placeholder: 'Name (Auftraggeber)', required: true, maxlength: 200, autocomplete: 'name'});
  const place = el('input', {placeholder: 'Ort', maxlength: 200});
  const defects = el('textarea', {placeholder: 'Mängel / Bemerkungen (leer = keine)', maxlength: 5000, style: 'min-height:70px'});
  const form = el('form', {class: 'stack'}, signer, place, defects, canvas,
    el('div', {class: 'row'}, el('button', {class: 'btn ghost', type: 'button', onclick: () => { ctx.clearRect(0, 0, canvas.width, canvas.height); signed = false; }, text: 'Löschen'}), el('button', {class: 'btn', text: 'Abnahme unterschreiben'})));
  form.onsubmit = async e => {
    e.preventDefault();
    if (!signed) return toast('Bitte unterschreiben.');
    try { await api('/sign', 'POST', {signer: signer.value, place: place.value, defects: defects.value, signature: canvas.toDataURL('image/png')}); toast('Abnahme gespeichert. Danke!'); show(); }
    catch (err) { toast(err.message); }
  };
  return el('div', {class: 'card stack', id: 'abnahme'}, el('b', {text: 'Abnahme'}), el('p', {class: 'small muted', text: 'Mit Ihrer Unterschrift bestätigen Sie die Fertigstellung der Montageleistung. Mängel tragen Sie bitte oben ein.'}), form);
}
function localStorageGet(k) { try { return localStorage.getItem(k) || ''; } catch { return ''; } }
function localStorageSet(k, v) { try { localStorage.setItem(k, v); } catch {} }
show();
