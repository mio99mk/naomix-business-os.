// Small helpers shared by the KPI and strategy pages.
export const $ = id => document.getElementById(id);
export const el = (tag, attrs = {}, ...kids) => {
  const node = tag === 'svg' || attrs.svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false || k === 'svg') continue;
    if (k === 'class') node.setAttribute('class', v);
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'text') node.textContent = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) node.append(kid);
  return node;
};
export function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 3000); }
export async function api(path, method = 'GET', data) {
  const res = await fetch('/api/v1/' + path, {method, credentials: 'same-origin', cache: 'no-store', headers: data ? {'Content-Type': 'application/json'} : {}, body: data ? JSON.stringify(data) : undefined});
  if (res.status === 401) { location.href = 'workspace.html'; throw Error('Најави се'); }
  const json = (res.headers.get('content-type') || '').includes('json') ? await res.json() : null;
  if (!res.ok) throw Object.assign(Error(json?.error || 'Грешка ' + res.status), {data: json});
  return json;
}
// Picks the workspace (company first) and fills the selector; returns its id.
export async function workspaceOf(onChange) {
  const me = await api('me');
  const scope = $('scope');
  scope.replaceChildren(...me.workspaces.map(w => el('option', {value: w.id, text: w.name})));
  const ws = new URLSearchParams(location.search).get('workspace') || me.workspaces.find(w => w.kind === 'company')?.id || me.workspaces[0]?.id;
  scope.value = ws;
  scope.onchange = () => onChange(scope.value);
  return ws;
}
export const eur = cents => (cents / 100).toLocaleString('de-DE', {style: 'currency', currency: 'EUR', maximumFractionDigits: 0});
// Accessible bar chart in SVG, sized to its box. data: [{label, values: [n...]}], series: [{name, color}].
export function bars(data, series, {height = 180, format = v => String(v)} = {}) {
  const box = el('div', {class: 'chart', style: 'position:relative'});
  const draw = () => {
    const w = Math.max(280, box.clientWidth || 600), h = height, pad = {l: 8, r: 8, t: 18, b: 24};
    const max = Math.max(1, ...data.flatMap(d => d.values));
    const band = (w - pad.l - pad.r) / data.length, bw = Math.max(4, (band - 10) / series.length);
    const svg = el('svg', {viewBox: `0 0 ${w} ${h}`, width: '100%', height: h, role: 'img', 'aria-label': data.map(d => d.label + ': ' + d.values.map(format).join(' / ')).join('; ')});
    data.forEach((d, i) => d.values.forEach((v, s) => {
      const bh = (h - pad.t - pad.b) * v / max, x = pad.l + i * band + 5 + s * bw, y = h - pad.b - bh;
      svg.append(el('rect', {svg: true, x, y, width: bw - 2, height: Math.max(0, bh), rx: 3, fill: series[s].color}, el('title', {svg: true, text: `${d.label} · ${series[s].name}: ${format(v)}`})));
      if (v && series.length === 1) svg.append(el('text', {svg: true, x: x + (bw - 2) / 2, y: y - 4, 'text-anchor': 'middle', 'font-size': 10, fill: 'currentColor', text: format(v)}));
    }));
    data.forEach((d, i) => svg.append(el('text', {svg: true, x: pad.l + i * band + band / 2, y: h - 6, 'text-anchor': 'middle', 'font-size': 10, fill: 'currentColor', opacity: .7, text: d.label})));
    if (!data.some(d => d.values.some(v => v > 0))) { box.replaceChildren(el('p', {class: 'small muted', text: 'Уште нема податоци.'})); return; }
    box.replaceChildren(...[svg, series.length > 1 ? el('div', {class: 'row small muted', style: 'gap:12px'}, ...series.map(s => el('span', {}, el('i', {style: `display:inline-block;width:10px;height:10px;border-radius:3px;background:${s.color};margin-right:5px`}), s.name))) : null].filter(Boolean));
  };
  new ResizeObserver(draw).observe(box);
  return box;
}
