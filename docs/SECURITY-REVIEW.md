# Security review — 2026-12-05 (V0.24)

Scope: naomix.pro in production (read-only probes, no load or exploit attempts) and the code in this repository. This is a structured review with automated probes, not a formal penetration test or OWASP ZAP scan.

## Live probes (naomix.pro)
| Check | Result |
|---|---|
| Security headers | HSTS 1 year, CSP `default-src 'self'; script-src 'self'; frame-ancestors 'none'`, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, `noindex` |
| TLS | TLS 1.3; http → https 301 |
| Session cookie (code) | `__Host-` prefix, Secure, HttpOnly, SameSite=Strict, 8 h, hashed in the database |
| 13 API routes without a session | all 401 |
| Old Journey routes | redirect to sign-in or 401 |
| Path traversal and private files (`../package.json`, `.env`, `.git/config`, migrations, server code, docs, backups) | 400/403/404 |
| Writes from a foreign Origin | 403 |
| Oversized body (3 MB) | 413 |
| Guessed client link | 404 (tokens are 160-bit random) |
| Failed logins | **finding**: 12 wrong passwords in a row were not throttled |

## Code review
- SQL: all values are parameters; dynamic column and table names come only from fixed lists (`fokus` mood keys, journal tables, field lists) or from `information_schema` (backups).
- XSS: the interface builds nodes with `textContent`; the only `innerHTML` writes constant SVG icons.
- Dependencies: one runtime dependency (mysql2), `npm audit` 0 vulnerabilities.
- Secrets: only in Hostinger environment variables and `j_kv` on the server; backups exclude sessions and are stored with mode 600 outside the web root.

## Fixed in V0.24
- Login throttling moved from process memory (keyed on the Hostinger proxy address, so ineffective in production) to the database: 10 failed logins per account in 15 minutes lock that account for the rest of the window, even with the right password; a successful login clears the counter. The client address is added as a second key only when `TRUST_PROXY=1`, so other people cannot lock the owner out through the shared proxy address. The in-memory limit stays as a flood guard (30 per minute).

## Remaining
- Formal scan (OWASP ZAP or similar) and a real iPhone/Safari test.
- Optional: second factor or passkey for the e-mail login (the NAOMIX ID login already has a code).
