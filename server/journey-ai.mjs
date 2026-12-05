// Journey AI on naomix.pro: same contract as naomix.eu (`a=ai_key`, `a=ai`).
// Keys are stored per user in j_kv on the server and are never sent back to the browser.
export const aiDeps = {fetch: (...args) => fetch(...args)}; // replaced in tests

const PRICE = {'gpt-6-luna': [0.10, 0.50], 'gpt-6.1-terra': [1.0, 5.0], 'gpt-6.1-sol': [2.0, 10.0], 'gpt-5-nano': [0.05, 0.40], 'gpt-5-mini': [0.25, 2.0], 'gpt-5.4-mini': [0.75, 4.50],
  'gemini-3.1-flash-lite': [0.25, 1.50], 'gemini-3.5-flash-lite': [0.30, 2.50], 'gemini-3.8-flash': [1.50, 7.50], 'gemini-3.6-flash': [1.50, 7.50], 'gemini-3.1-pro-preview': [2.0, 12.0]};
const fail = (message, status = 400) => Object.assign(new Error(message), {status, fokus: true});
const cut = (s, n) => [...String(s ?? '')].slice(0, n).join('');

async function kvGet(db, u, k) { return (await db.query('SELECT v FROM j_kv WHERE user_id=? AND k=?', [u, k])).rows[0]?.v ?? ''; }
async function kvSet(db, u, k, v) { await db.query('INSERT INTO j_kv(user_id,k,v) VALUES(?,?,?) ON DUPLICATE KEY UPDATE v=VALUES(v)', [u, k, String(v)]); }
async function kvDel(db, u, k) { await db.query('DELETE FROM j_kv WHERE user_id=? AND k=?', [u, k]); }
const parse = (s, d) => { try { return JSON.parse(s) || d; } catch { return d; } };

async function models(db, u) {
  const m = parse(await kvGet(db, u, 'ai_models'), {});
  return {openai: {fast: m.openai?.fast || 'gpt-6-luna', deep: m.openai?.deep || 'gpt-6.1-terra'}, gemini: {fast: m.gemini?.fast || 'gemini-3.1-flash-lite', deep: m.gemini?.deep || 'gemini-3.8-flash'}};
}
const monthKey = () => new Date().toLocaleDateString('sv-SE', {timeZone: 'Europe/Berlin'}).slice(0, 7);

export async function aiKey(db, u, input, has) {
  if (!has) {
    const mon = parse(await kvGet(db, u, 'ai_month'), {});
    return {ready: Boolean(await kvGet(db, u, 'anthropic_key') || process.env.ANTHROPIC_API_KEY), ws: Boolean(await kvGet(db, u, 'anthropic_ws')),
      spent: Math.round(Number(await kvGet(db, u, 'ai_spent') || 0) * 1e4) / 1e4, budget: Number(await kvGet(db, u, 'ai_budget') || 5),
      openai: Boolean(await kvGet(db, u, 'openai_key')), gemini: Boolean(await kvGet(db, u, 'gemini_key')), gfree: (await kvGet(db, u, 'gemini_free')) !== '0',
      month: mon[monthKey()] || {}, models: await models(db, u)};
  }
  const budget = v => kvSet(db, u, 'ai_budget', Math.max(0, Math.min(1000, Number(v) || 0)));
  if ('okey' in input || 'gkey' in input || 'gfree' in input || 'models' in input) {
    if ('okey' in input) { const v = String(input.okey).trim(); if (v && !/^sk-[A-Za-z0-9_-]{20,300}$/.test(v)) throw fail('OpenAI клучот почнува со sk-…'); await kvSet(db, u, 'openai_key', v); }
    if ('gkey' in input) { const v = String(input.gkey).trim(); if (v && !/^AIza[A-Za-z0-9_-]{20,80}$/.test(v)) throw fail('Gemini клучот почнува со AIza…'); await kvSet(db, u, 'gemini_key', v); }
    if ('gfree' in input) await kvSet(db, u, 'gemini_free', input.gfree ? '1' : '0');
    if (input.models && typeof input.models === 'object') {
      const m = {};
      for (const p of ['openai', 'gemini']) for (const t of ['fast', 'deep']) { const v = String(input.models?.[p]?.[t] ?? ''); if (/^[a-z0-9.-]{3,60}$/.test(v)) (m[p] ||= {})[t] = v; }
      await kvSet(db, u, 'ai_models', JSON.stringify(m));
    }
    if ('budget' in input) await budget(input.budget);
    return {ok: true};
  }
  const paste = `${input.key ?? ''} ${input.ws ?? ''}`;
  const k = /sk-ant-[A-Za-z0-9_-]{20,200}/.exec(paste)?.[0] || '';
  const ws = /wrkspc_[A-Za-z0-9]{6,60}/.exec(paste)?.[0] || '';
  if (String(input.key ?? '').trim() && !k && !ws) throw fail('Не најдов клуч (sk-ant-…) ниту Workspace ID (wrkspc_…) во тоа што го залепи.');
  if (k) await kvSet(db, u, 'anthropic_key', k);
  if (ws) await kvSet(db, u, 'anthropic_ws', ws);
  else if ('ws' in input && String(input.ws).trim() === '') await kvSet(db, u, 'anthropic_ws', '');
  if ('budget' in input) { await budget(input.budget); if (input.reset) await kvDel(db, u, 'ai_spent'); }
  return {ok: true};
}

const SYSTEM = `Ти си личен асистент во NAOMIX Journey, приватна апликација за еден човек: PV-монтер (соларни панели, K2) од Македонија кој работи во Германија преку словачка живност. Одговарај на македонски, кратко, јасно и практично, со конкретни чекори и бројки кога има. Биди искрен и реален, без празни пофалби. За даноци и закони кажи кога треба да се провери кај сметководител. За здравје и психа биди поддржувачки и упатувај на стручно лице кога е потребно.

Можеш да предложиш промени во апликацијата. Корисникот ги потврдува со клик. За секоја промена додај посебен ред точно во овој облик (JSON во еден ред):
<<ACTION {"type":"work","date":"YYYY-MM-DD","h":10.75,"note":"..."}>>  (запиши часови)
<<ACTION {"type":"task","title":"...","due":"YYYY-MM-DD"}>>  (нова задача)
<<ACTION {"type":"goal","n":"...","target":1000}>>  (нова цел во €)
<<ACTION {"type":"cost","n":"...","v":50}>>  (нов фиксен месечен трошок во €)
Користи ги само кога корисникот бара нешто да се запише, додаде или смени.

Моментални податоци од апликацијата:
`;
const BOOK = 'Ти си тутор за читање во NAOMIX Journey. Корисникот чита своја купена книга само за лична употреба и ти праќа текст од неа. Одговарај на македонски, јасно и структурирано, со свои зборови: не преписувај долги делови од книгата (најмногу една кратка реченица како цитат). Користи наслови, кратки точки, примери од реалниот живот, клучни поими со објаснување, и на крај 2–3 прашања за проверка или една мала вежба. Ако нешто не е во текстот, кажи дека не е таму.';

async function post(url, headers, body) {
  const r = await aiDeps.fetch(url, {method: 'POST', headers: {'content-type': 'application/json', ...headers}, body: JSON.stringify(body), signal: AbortSignal.timeout(90000)});
  return {code: r.status, j: await r.json().catch(() => ({}))};
}

async function other(db, u, prov, deep, system, msgs, maxTok) {
  const key = await kvGet(db, u, prov === 'openai' ? 'openai_key' : 'gemini_key');
  if (!key) throw fail(`${prov === 'openai' ? 'ChatGPT (OpenAI)' : 'Gemini'} не е поврзан. Внеси клуч во AI → AI сервиси.`, 409);
  const model = (await models(db, u))[prov][deep ? 'deep' : 'fast'];
  let pr = PRICE[model] || (deep ? [2.0, 10.0] : [0.5, 2.0]);
  if (prov === 'gemini' && (await kvGet(db, u, 'gemini_free')) !== '0') pr = [0, 0];
  if (prov === 'openai') {
    const m = [{role: 'system', content: system}, ...msgs.map(x => ({role: x.role, content: Array.isArray(x.content)
      ? x.content.map(b => b.type === 'image' ? {type: 'image_url', image_url: {url: 'data:image/jpeg;base64,' + b.source.data}} : {type: 'text', text: String(b.text ?? '')}) : x.content}))];
    const {code, j} = await post('https://api.openai.com/v1/chat/completions', {authorization: 'Bearer ' + key}, {model, messages: m, max_completion_tokens: maxTok * 3});
    if (code !== 200) throw fail(code === 401 ? 'OpenAI клучот не е важечки.' : code === 429 ? 'OpenAI: премногу барања или нема кредит.' : `ChatGPT не одговори (${code}). ${cut(j.error?.message, 200)}`, code === 401 ? 409 : 502);
    return [String(j.choices?.[0]?.message?.content ?? ''), Number(j.usage?.prompt_tokens || 0), Number(j.usage?.completion_tokens || 0), model, pr];
  }
  const contents = msgs.map(x => ({role: x.role === 'assistant' ? 'model' : 'user', parts: Array.isArray(x.content)
    ? x.content.map(b => b.type === 'image' ? {inline_data: {mime_type: 'image/jpeg', data: b.source.data}} : {text: String(b.text ?? '')}) : [{text: String(x.content)}]}));
  const {code, j} = await post(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {'x-goog-api-key': key},
    {systemInstruction: {parts: [{text: system}]}, contents, generationConfig: {maxOutputTokens: maxTok * 3}});
  if (code !== 200) throw fail([400, 403].includes(code) && /key/i.test(j.error?.message || '') ? 'Gemini клучот не е важечки.' : code === 429 ? 'Gemini: дневниот бесплатен лимит е потрошен или премногу барања.' : `Gemini не одговори (${code}). ${cut(j.error?.message, 200)}`, 502);
  const text = (j.candidates?.[0]?.content?.parts || []).filter(p => typeof p.text === 'string' && !p.thought).map(p => p.text).join('');
  const um = j.usageMetadata || {};
  return [text, Number(um.promptTokenCount || 0), Number(um.candidatesTokenCount || 0) + Number(um.thoughtsTokenCount || 0), model, pr];
}

export async function ai(db, u, input, has) {
  if (!has) throw fail('POST', 405);
  const key = process.env.ANTHROPIC_API_KEY || await kvGet(db, u, 'anthropic_key');
  const prov = ['openai', 'gemini'].includes(input.prov) ? input.prov : 'claude';
  if (!key && prov === 'claude') throw fail('Claude уште не е поврзан. Внеси API-клуч.', 409);
  const msgs = [];
  for (const m of (Array.isArray(input.messages) ? input.messages : []).slice(-16)) {
    const role = m?.role === 'assistant' ? 'assistant' : 'user';
    const c = cut(String(m?.content ?? '').trim(), input.book ? 24000 : 4000) || '[слика]';
    if (msgs.length && msgs.at(-1).role === role) { msgs.at(-1).content += '\n\n' + c; continue; }
    msgs.push({role, content: c});
  }
  if (!msgs.length || msgs[0].role !== 'user' || msgs.at(-1).role !== 'user') throw fail('Празно прашање.');
  const img = String(input.image ?? '');
  if (img) {
    if (img.length > 2200000 || !/^[A-Za-z0-9+/=]+$/.test(img)) throw fail('Сликата е преголема.');
    msgs.at(-1).content = [{type: 'image', source: {type: 'base64', media_type: 'image/jpeg', data: img}}, {type: 'text', text: msgs.at(-1).content}];
  }
  let deep = input.mode === 'deep';
  let system = SYSTEM + cut(input.context, 3000);
  if (input.book) { deep = true; system = BOOK; }
  const scen = cut(String(input.scenario ?? '').trim(), 600);
  if (scen) system = `ВЕЖБА ЗА СОЦИЈАЛНИ ВЕШТИНИ. Глуми ја оваа улога: ${scen}\nОдговарај кратко (1–3 реченици), само како тој лик, природно и реално, на македонски освен ако улогата бара германски. Не излегувај од улогата. Кога корисникот ќе напише „крај“, излези од улогата и дај: оценка 1–10, што беше добро (2 точки), што да подобри (3 конкретни совети) и една реченица што можел да ја каже подобро. Не користи <<ACTION>>.`;
  const budget = Number(await kvGet(db, u, 'ai_budget') || 5);
  const mk = monthKey(), mon = parse(await kvGet(db, u, 'ai_month'), {});
  const sum = o => Object.values(o || {}).reduce((a, b) => a + Number(b || 0), 0);
  if (budget > 0 && sum(mon[mk]) >= budget) throw fail(`Месечниот AI лимит (${budget} $) е достигнат. Зголеми го во AI → AI сервиси.`, 402);
  const maxTok = input.book ? 2200 : deep ? 1600 : 900;
  const saveMonth = async (p, cost) => {
    mon[mk] = {...(mon[mk] || {}), [p]: Math.round((Number(mon[mk]?.[p] || 0) + cost) * 1e6) / 1e6};
    const keep = Object.keys(mon).sort().slice(-12);
    await kvSet(db, u, 'ai_month', JSON.stringify(Object.fromEntries(keep.map(k => [k, mon[k]]))));
  };
  const r5 = (n, d) => Math.round(n * 10 ** d) / 10 ** d;
  if (prov !== 'claude') {
    const [text, ui, uo, model, pr] = await other(db, u, prov, deep, system, msgs, maxTok);
    const cost = (ui * pr[0] + uo * pr[1]) / 1e6;
    await saveMonth(prov, cost);
    return {text, model, prov, cost: r5(cost, 5), month: r5(sum(mon[mk]), 4), budget};
  }
  const model = deep ? (process.env.ANTHROPIC_MODEL_DEEP || 'claude-sonnet-5-5') : (process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5');
  const price = deep ? [2.0, 10.0] : [0.10, 0.50];
  const headers = {'anthropic-version': '2023-06-01', 'x-api-key': key};
  const ws = process.env.ANTHROPIC_WORKSPACE_ID || await kvGet(db, u, 'anthropic_ws');
  if (ws) headers['anthropic-workspace-id'] = ws;
  const {code, j} = await post('https://api.anthropic.com/v1/messages', headers, {model, max_tokens: maxTok, system, messages: msgs});
  if (code === 400 && /workspace/i.test(j.error?.message || '')) throw fail('Клучот бара Workspace ID. Внеси го во Claude → Поврзување (console.anthropic.com → Settings → Workspaces), или направи клуч во workspace.', 409);
  if (code !== 200) throw fail(code === 401 ? 'API-клучот не е важечки. Внеси нов.' : code === 429 ? 'Премногу барања. Пробај за малку.' : `Claude не одговори (${code}). ${cut(j.error?.message, 200)}`, code === 401 ? 409 : 502);
  const text = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
  const cost = (Number(j.usage?.input_tokens || 0) * price[0] + Number(j.usage?.output_tokens || 0) * price[1]) / 1e6;
  const spent = Number(await kvGet(db, u, 'ai_spent') || 0) + cost;
  await kvSet(db, u, 'ai_spent', spent);
  await saveMonth('claude', cost);
  return {text, model: deep ? 'Sonnet' : 'Haiku', prov: 'claude', cost: r5(cost, 5), spent: r5(spent, 4), month: r5(sum(mon[mk]), 4), budget};
}
