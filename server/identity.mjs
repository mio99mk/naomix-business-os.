// NAOMIX ID: lets the owner sign in to naomix.pro with the existing NAOMIX account
// (naomix.eu/login, same username, password and authenticator code).
// naomix.eu is only called, never changed. Enabled when IDENTITY_URL and
// IDENTITY_USERS (comma-separated usernames allowed into NAOMIX PRO) are set.
export function identityConfig(env = process.env) {
  const url = env.IDENTITY_URL;
  const users = new Set(String(env.IDENTITY_USERS || '').split(',').map(u => u.trim().toLowerCase()).filter(Boolean));
  if (!url || !users.size) return null;
  if (!url.startsWith('https://') && !env.IDENTITY_ALLOW_HTTP) throw Error('IDENTITY_URL must use HTTPS');
  return {url, users};
}

// Returns {ok:true}, {need2fa:true} or {error, status}.
export async function verifyNaomixId(config, {username, password, code}, fetchImpl = fetch) {
  const name = String(username || '').trim().toLowerCase();
  if (!config || !config.users.has(name)) return {error: 'Invalid credentials', status: 401};
  let response;
  try {
    response = await fetchImpl(config.url + (config.url.includes('?') ? '&' : '?') + 'a=login', {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Accept: 'application/json'},
      body: JSON.stringify({username: name, password: String(password || ''), ...(code ? {code: String(code)} : {})}),
      redirect: 'error',
      signal: AbortSignal.timeout(10000)
    });
  } catch {
    return {error: 'NAOMIX ID is unreachable', status: 503};
  }
  let data = {};
  try { data = await response.json(); } catch { /* non-JSON answer */ }
  if (response.status === 429) return {error: 'Too many attempts. Try again in 15 minutes.', status: 429};
  if (response.ok && data.need2fa === true) return {need2fa: true};
  if (response.ok && data.ok === true) return {ok: true};
  return {error: 'Invalid credentials', status: response.status === 403 ? 403 : 401};
}
