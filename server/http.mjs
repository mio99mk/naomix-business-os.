import http from 'node:http';
import {randomUUID} from 'node:crypto';
import {readFile, stat} from 'node:fs/promises';
import {extname, join, normalize, sep} from 'node:path';
import {academy} from './academy.mjs';
import {handleDocuments} from './documents.mjs';
import {journal} from './journal.mjs';
import {training} from './training.mjs';
import {pv} from './pv.mjs';
import {insights} from './insights.mjs';
import {finance} from './finance.mjs';
import {crm} from './crm.mjs';
import {plan} from './plan.mjs';
import {backups} from './backup.mjs';
import {compliance} from './compliance.mjs';
import {pvClient} from './pv-client.mjs';
import {billing} from './billing.mjs';
import {partners} from './partners.mjs';
import {importRoutes} from './import-journey.mjs';
import {calFeed} from './journey-push.mjs';
import {archiveJourney, retireJourney, latestArchive, RETIRE_PHRASE} from './journey-retire.mjs';
import {fokus} from './fokus.mjs';
import {isJourneyAsset, servePage, serveAsset, servePrivateDoc, transferJourney} from './journey.mjs';
import {summarize} from '../lib/status.mjs';
import {verifyPassword, hashPassword, token, digest} from './auth.mjs';
import {verifyNaomixId} from './identity.mjs';
import {deviceLabel} from '../lib/device.mjs';

const kinds = new Set(['task','company','contact','lead','partner','project','goal','habit','campaign','lesson','document','compliance']);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.txt':'text/plain; charset=utf-8','.png':'image/png','.ico':'image/x-icon','.json':'application/json'};
const sessionHours = 8;
const loginFailLimit = 10;
const cookieName = '__Host-session';

function securityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
}

async function readJson(req, limit = 16384) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (Buffer.byteLength(raw) > limit) throw Object.assign(Error('Too large'), {status: 413});
  }
  try { return JSON.parse(raw); } catch { throw Object.assign(Error('Invalid JSON'), {status: 400}); }
}

export function createApp({pool, origin, distDir, trustProxy = false, identity = null, fetchImpl = fetch}) {
  // http://localhost is allowed only for local browser testing; browsers treat it as a secure context.
  if (!origin || !(origin.startsWith('https://') || /^http:\/\/localhost:\d+$/.test(origin))) throw Error('HTTPS APP_ORIGIN required');
  const limits = new Map();
  const clientKey = req => (trustProxy && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress;

  async function serveStatic(path, req, res) {
    if (!distDir || !['GET', 'HEAD'].includes(req.method)) return false;
    let file = path === '/' ? '/workspace.html' : path === '/favicon.ico' ? '/assets/icon.svg' : decodeURIComponent(path);
    const resolved = normalize(join(distDir, file));
    if (!resolved.startsWith(distDir + sep)) return false;
    try {
      if (!(await stat(resolved)).isFile()) return false;
    } catch { return false; }
    const type = types[extname(resolved)] || 'application/octet-stream';
    res.statusCode = 200;
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', resolved.endsWith('sw.js') || type.startsWith('text/html') ? 'no-cache' : 'public, max-age=300');
    // The legacy local demo (index.html) uses inline scripts; every other page runs script files only.
    const scripts = resolved.endsWith(sep + 'index.html') ? "'self' 'unsafe-inline'" : "'self'";
    if (type.startsWith('text/html')) res.setHeader('Content-Security-Policy', `default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src ${scripts}; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`);
    res.end(req.method === 'HEAD' ? undefined : await readFile(resolved));
    return true;
  }

  // The signed-in user from the session cookie, or null.
  async function currentUser(req) {
    const session = (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
    if (!session || !/^[a-f0-9]{64}$/.test(session)) return null;
    const row = (await pool.query('SELECT s.user_id, u.email FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id_hash=? AND s.expires_at > UTC_TIMESTAMP(3)', [digest(session)])).rows[0];
    return row ? {userId: row.user_id, email: row.email, sessionHash: digest(session)} : null;
  }
  const redirect = (res, to) => { res.statusCode = 302; res.setHeader('Location', to); res.setHeader('Cache-Control', 'no-store'); res.end(); };

  // NAOMIX Journey (see server/journey.mjs): page, assets and its API, all behind the session.
  async function journeyRoutes(req, res, url, send) {
    const path = url.pathname, method = req.method;
    if (path === '/journey') { redirect(res, '/journey/'); return true; }
    if (path === '/app' || path === '/app/') { redirect(res, '/pv.html'); return true; }
    if (path === '/login' || path === '/login/' || path === '/login/index.php') { redirect(res, '/workspace.html?to=journey'); return true; }
    if (isJourneyAsset(path) && ['GET', 'HEAD'].includes(method)) { if (await serveAsset(path, res)) return true; send(404, {error: 'Not found'}); return true; }
    if (path === '/fokus/cal.php' && method === 'GET') { // private calendar feed: the secret key is the access control
      const body = await calFeed(pool, url.searchParams.get('k'), origin);
      if (!body) { send(404, {error: 'Not found'}); return true; }
      res.statusCode = 200; res.setHeader('Content-Type', 'text/calendar; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(body); return true;
    }
    const legacy = ['/journey/', '/journey/index.php', '/journey/doc.php', '/fokus/api.php', '/login/api.php', '/lernen/api.php'];
    if (!legacy.includes(path)) return false;
    if (method !== 'GET' && method !== 'HEAD' && req.headers.origin && req.headers.origin !== origin) { send(403, {error: 'Origin rejected'}); return true; }
    const user = await currentUser(req);
    if (path === '/journey/' || path === '/journey/index.php') { if (!user) redirect(res, '/workspace.html?to=journey'); else await servePage(res); return true; }
    if (!user) { send(401, {error: 'Најави се'}); return true; }
    if (path === '/journey/doc.php') { if (!(await servePrivateDoc(url, res))) send(404, {error: 'Not found'}); return true; }
    if (path === '/fokus/api.php') { await fokus({req, res, url, method, userId: user.userId, userName: user.email.split('@')[0], pool, origin}); return true; }
    if (path === '/login/api.php') {
      const a = url.searchParams.get('a');
      if (a === 'logout' && method === 'POST') {
        await pool.query('DELETE FROM sessions WHERE id_hash=?', [user.sessionHash]);
        res.setHeader('Set-Cookie', `${cookieName}=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0`);
        send(200, {ok: true}); return true;
      }
      if (a === 'me') { send(200, {username: user.email, name: user.email.split('@')[0], role: 'admin'}); return true; }
      send(501, {error: 'На naomix.pro лозинката и одјавата се во NAOMIX PRO → Безбедност.'}); return true;
    }
    send(501, {error: 'Lernen на naomix.pro е во Тренинг → Курсеви.'}); return true;
  }

  return http.createServer(async (req, res) => {
    securityHeaders(res);
    let send = (status, data) => {
      res.statusCode = status;
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(data));
    };
    try {
      const url = new URL(req.url, origin);
      const path = url.pathname;
      const method = req.method;
      if (await journeyRoutes(req, res, url, send)) return;
      if (!path.startsWith('/api/') && path !== '/health') {
        if (await serveStatic(path, req, res)) return;
        return send(404, {error: 'Not found'});
      }
      if (method !== 'GET' && method !== 'HEAD' && req.headers.origin !== origin) return send(403, {error: 'Origin rejected'});
      if (path === '/health' && method === 'GET') {
        await pool.query('SELECT 1');
        return send(200, {status: 'ok', database: 'connected'});
      }
      if (await pvClient({path, method, req, res, pool, send, readJson})) return;
      if (path === '/api/v1/login' && method === 'POST') {
        const key = clientKey(req), now = Date.now();
        for (const [k, v] of limits) if (v.until < now) limits.delete(k);
        const limit = limits.get(key) || {n: 0, until: now + 60000};
        if (++limit.n > 30) return send(429, {error: 'Retry later'});
        limits.set(key, limit);
        const input = await readJson(req);
        const login = typeof input?.email === 'string' ? input.email : input?.username;
        if (typeof login !== 'string' || typeof input.password !== 'string') return send(400, {error: 'Invalid credentials'});
        // Failed logins are counted in the database per account and per client address (survives restarts and
        // several processes): 10 failures in 15 minutes lock that key for the rest of the window.
        const failKeys = ['acct:' + login.trim().toLowerCase(), ...(trustProxy ? ['ip:' + key] : [])].map(k => digest(k));
        const recent = (await pool.query('SELECT COUNT(*) AS n FROM login_failures WHERE key_hash IN (' + failKeys.map(() => '?').join(',') + ') AND at > UTC_TIMESTAMP(3) - INTERVAL 15 MINUTE GROUP BY key_hash ORDER BY n DESC LIMIT 1', failKeys)).rows[0];
        if (Number(recent?.n || 0) >= loginFailLimit) { res.setHeader('Retry-After', '900'); return send(429, {error: 'Retry later'}); }
        const sendRaw = send;
        send = async (status, body) => {
          if (status === 401) {
            await pool.query('INSERT INTO login_failures(key_hash) VALUES' + failKeys.map(() => '(?)').join(','), failKeys);
            await pool.query('DELETE FROM login_failures WHERE at < UTC_TIMESTAMP(3) - INTERVAL 1 DAY');
          }
          if (status === 200 && body?.ok) await pool.query('DELETE FROM login_failures WHERE key_hash=?', [failKeys[0]]);
          return sendRaw(status, body);
        };
        let user;
        if (login.includes('@')) {
          user = (await pool.query('SELECT id,password_hash FROM users WHERE email=?', [login.trim().toLowerCase()])).rows[0];
          if (!user || !await verifyPassword(input.password, user.password_hash)) return send(401, {error: 'Invalid credentials'});
        } else {
          if (!identity) return send(401, {error: 'Invalid credentials'});
          const result = await verifyNaomixId(identity, {username: login, password: input.password, code: input.code}, fetchImpl);
          if (result.need2fa) return send(200, {need2fa: true});
          if (!result.ok) return send(result.status, {error: result.error});
          user = (await pool.query('SELECT id FROM users ORDER BY created_at LIMIT 1')).rows[0];
          if (!user) return send(503, {error: 'Owner account is not initialized'});
          await pool.query("INSERT INTO audit_logs(user_id,action) VALUES(?,'user.login_naomix_id')", [user.id]);
        }
        await pool.query('DELETE FROM sessions WHERE expires_at < UTC_TIMESTAMP(3)');
        const session = token();
        await pool.query(`INSERT INTO sessions(id_hash,user_id,expires_at,created_at,device) VALUES(?,?,UTC_TIMESTAMP(3) + INTERVAL ${sessionHours} HOUR,UTC_TIMESTAMP(3),?)`, [digest(session), user.id, deviceLabel(req.headers['user-agent'])]);
        res.setHeader('Set-Cookie', `${cookieName}=${session}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${sessionHours * 3600}`);
        return send(200, {ok: true});
      }
      const session = (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
      if (!session || !/^[a-f0-9]{64}$/.test(session)) return send(401, {error: 'Unauthorized'});
      const current = (await pool.query('SELECT user_id FROM sessions WHERE id_hash=? AND expires_at > UTC_TIMESTAMP(3)', [digest(session)])).rows[0];
      if (!current) return send(401, {error: 'Unauthorized'});
      const userId = current.user_id;
      if (path === '/api/v1/logout' && method === 'POST') {
        await pool.query('DELETE FROM sessions WHERE id_hash=?', [digest(session)]);
        res.setHeader('Set-Cookie', `${cookieName}=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0`);
        return send(200, {ok: true});
      }
      if (path === '/api/v1/me' && method === 'GET') {
        const workspaces = (await pool.query('SELECT w.id,w.kind,w.name FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE m.user_id=? ORDER BY w.kind DESC', [userId])).rows;
        const email = (await pool.query('SELECT email FROM users WHERE id=?', [userId])).rows[0]?.email;
        return send(200, {id: userId, email, workspaces});
      }
      // Sessions: list signed-in devices, end one, or end all others. The id shown is a prefix of the stored hash, never the cookie.
      if (path === '/api/v1/sessions' && method === 'GET') {
        const rows = (await pool.query("SELECT id_hash, device, DATE_FORMAT(created_at,'%Y-%m-%dT%H:%i:%sZ') AS created, DATE_FORMAT(expires_at,'%Y-%m-%dT%H:%i:%sZ') AS expires FROM sessions WHERE user_id=? AND expires_at > UTC_TIMESTAMP(3) ORDER BY created_at DESC", [userId])).rows;
        const mine = digest(session);
        return send(200, rows.map(r => ({id: r.id_hash.slice(0, 16), device: r.device || 'Непознат уред', created: r.created, expires: r.expires, current: r.id_hash === mine})));
      }
      if (path === '/api/v1/sessions/others' && method === 'POST') {
        const out = await pool.query('DELETE FROM sessions WHERE user_id=? AND id_hash<>?', [userId, digest(session)]);
        await pool.query("INSERT INTO audit_logs(user_id,action) VALUES(?,'user.sessions_end_others')", [userId]);
        return send(200, {ended: out.rowCount});
      }
      const endOne = /^\/api\/v1\/sessions\/([a-f0-9]{16})$/.exec(path);
      if (endOne && method === 'DELETE') {
        const out = await pool.query('DELETE FROM sessions WHERE user_id=? AND LEFT(id_hash,16)=? AND id_hash<>?', [userId, endOne[1], digest(session)]);
        if (!out.rowCount) return send(404, {error: 'Сесијата не постои или е оваа'});
        await pool.query("INSERT INTO audit_logs(user_id,action) VALUES(?,'user.session_end')", [userId]);
        return send(200, {ok: true});
      }
      if (path === '/api/v1/password' && method === 'POST') {
        const input = await readJson(req);
        const user = (await pool.query('SELECT password_hash FROM users WHERE id=?', [userId])).rows[0];
        if (typeof input?.current !== 'string' || !await verifyPassword(input.current, user.password_hash)) return send(401, {error: 'Current password is incorrect'});
        let hash;
        try { hash = await hashPassword(input.next); } catch { return send(422, {error: 'New password must have 12 to 256 characters'}); }
        await pool.transaction(async db => {
          await db.query('UPDATE users SET password_hash=? WHERE id=?', [hash, userId]);
          await db.query('DELETE FROM sessions WHERE user_id=? AND id_hash<>?', [userId, digest(session)]);
          await db.query("INSERT INTO audit_logs(user_id,action) VALUES(?,'user.password_change')", [userId]);
        });
        return send(200, {ok: true});
      }
      if (await handleDocuments({path, method, req, res, pool, userId, send})) return;
      if (path === '/api/v1/import/journey/transfer' && method === 'POST') {
        const input = await readJson(req);
        if (input?.confirm !== true) return send(422, {error: 'confirm required'});
        let counts;
        try { counts = await transferJourney(pool, userId); }
        catch (e) { if (e.code === 'ENOENT' || e.status) return send(409, {error: /No Journey/.test(e.message) ? 'Во Journey нема податоци за пренос.' : 'Не ги најдов Journey податоците (fokus.sqlite) на серверот.'}); throw e; }
        await pool.query("INSERT INTO audit_logs(user_id,action) VALUES(?,'journey.transfer')", [userId]);
        return send(200, {ok: true, counts});
      }
      if (path.startsWith('/api/v1/journey/') && ['/api/v1/journey/archive', '/api/v1/journey/retire'].includes(path)) {
        // Only the owner (OWNER_EMAIL on the server) may copy or move naomix.eu's Journey files.
        const email = (await pool.query('SELECT email FROM users WHERE id=?', [userId])).rows[0]?.email || '';
        if (process.env.OWNER_EMAIL && email.toLowerCase() !== process.env.OWNER_EMAIL.toLowerCase()) return send(403, {error: 'Forbidden'});
        try {
          if (path === '/api/v1/journey/archive' && method === 'GET') return send(200, {archive: await latestArchive(), phrase: RETIRE_PHRASE});
          if (method !== 'POST') return send(405, {error: 'Method not allowed'});
          const input = await readJson(req);
          if (path === '/api/v1/journey/archive') {
            if (input?.confirm !== true) return send(422, {error: 'confirm required'});
            const archive = await archiveJourney();
            await pool.query("INSERT INTO audit_logs(user_id,action) VALUES(?,'journey.archive')", [userId]);
            return send(200, {ok: true, archive});
          }
          const result = await retireJourney({confirm: input?.confirm, redirect: input?.redirect !== false});
          await pool.query("INSERT INTO audit_logs(user_id,action) VALUES(?,'journey.retire')", [userId]);
          return send(200, result);
        } catch (e) { if (e.journey) return send(e.status, {error: e.message}); throw e; }
      }
      if (await importRoutes({path, method, send})) return;
      if (path === '/api/v1/status' && method === 'GET') return send(200, summarize(JSON.parse(await readFile(new URL('../content/status.json', import.meta.url), 'utf8'))));
      if (await partners({path, method, userId, pool, body: () => readJson(req), send, query: url.searchParams})) return;
      if (await billing({path, method, userId, pool, body: limit => readJson(req, Math.min(limit || 16384, 1048576)), send, res})) return;
      if (await pv({path, method, req, res, userId, pool, body: limit => readJson(req, Math.min(limit || 16384, 1048576)), send})) return;
      if (await insights({path, method, userId, pool, body: () => readJson(req, 65536), send, query: url.searchParams})) return;
      if (await finance({path, method, userId, pool, body: () => readJson(req, 65536), send, query: url.searchParams})) return;
      if (await crm({path, method, userId, pool, body: () => readJson(req, 65536), send, query: url.searchParams})) return;
      if (await plan({path, method, userId, pool, body: () => readJson(req, 65536), send, query: url.searchParams})) return;
      if (await compliance({path, method, userId, pool, body: () => readJson(req, 8192), send, query: url.searchParams})) return;
      if (await backups({path, method, userId, pool, send, res})) return;
      if (await training({path, method, req, res, userId, pool, body: () => readJson(req), send, query: url.searchParams})) return;
      if (await academy({path, method, userId, pool, body: () => readJson(req), send})) return;
      if (await journal({path, method, userId, pool, body: () => readJson(req), send})) return;
      const match = path.match(/^\/api\/v1\/workspaces\/([^/]+)\/records(?:\/([^/]+))?$/);
      if (!match || !uuid.test(match[1]) || (match[2] && !uuid.test(match[2]))) return send(404, {error: 'Not found'});
      const [, workspace, id] = match;
      if (!(await pool.query("SELECT 1 FROM memberships WHERE user_id=? AND workspace_id=? AND role='owner'", [userId, workspace])).rowCount) return send(403, {error: 'Forbidden'});
      const select = 'SELECT workspace_id,id,kind,title,status,version,DATE_FORMAT(start_date,\'%Y-%m-%d\') AS start_date,DATE_FORMAT(end_date,\'%Y-%m-%d\') AS end_date,created_at,updated_at FROM records';
      if (method === 'GET' && !id) return send(200, (await pool.query(select + ' WHERE workspace_id=? ORDER BY created_at DESC LIMIT 500', [workspace])).rows);
      if (method === 'POST' && !id) {
        const input = await readJson(req);
        if (!kinds.has(input?.kind) || typeof input.title !== 'string' || !input.title.trim() || input.title.length > 500) return send(422, {error: 'Invalid record'});
        const recordId = randomUUID();
        await pool.query('INSERT INTO records(workspace_id,id,kind,title) VALUES(?,?,?,?)', [workspace, recordId, input.kind, input.title.trim()]);
        return send(201, (await pool.query(select + ' WHERE workspace_id=? AND id=?', [workspace, recordId])).rows[0]);
      }
      if (method === 'PATCH' && id) {
        const input = await readJson(req);
        if (typeof input?.title !== 'string' || !input.title.trim() || input.title.length > 500 || !Number.isInteger(input.version) || !['draft', 'active', 'done'].includes(input.status)) return send(422, {error: 'Invalid record'});
        const scheduling = Object.hasOwn(input, 'start_date') || Object.hasOwn(input, 'end_date');
        if (scheduling && !(input.start_date === null && input.end_date === null)) {
          const validDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
          if (!validDate(input.start_date) || !validDate(input.end_date) || input.start_date > input.end_date) return send(422, {error: 'Invalid schedule'});
        }
        const updated = await pool.query(
          'UPDATE records SET title=?,status=?,start_date=IF(?,?,start_date),end_date=IF(?,?,end_date),version=version+1,updated_at=UTC_TIMESTAMP(3) WHERE workspace_id=? AND id=? AND version=?',
          [input.title.trim(), input.status, scheduling, input.start_date ?? null, scheduling, input.end_date ?? null, workspace, id, input.version]);
        if (!updated.rowCount) return send(409, {error: 'Missing or stale record'});
        return send(200, (await pool.query(select + ' WHERE workspace_id=? AND id=?', [workspace, id])).rows[0]);
      }
      return send(405, {error: 'Unsupported method'});
    } catch (error) {
      if (!error.status) console.error(error);
      if (!res.headersSent) send(error.status || 500, {error: error.status ? error.message : 'Server error'});
      else res.end();
    }
  });
}
