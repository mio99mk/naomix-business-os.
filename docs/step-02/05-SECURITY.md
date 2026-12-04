# 05-SECURITY

Status: technical draft, 2026-12-04.

No public signup; owner bootstrap via server CLI, Argon2id or supported secure password hash. Secure HttpOnly SameSite cookies, session rotation/revocation, CSRF token, rate limits, recovery tokens hashed and expiring. MFA optional. Deny by default, object-level scope checks, parameterized SQL, CSP, HSTS after HTTPS, redacted logs, dependency scanning. Threats: stolen device -> revoke; IDOR -> scope tests; uploads -> quarantine; credential leak -> rotate; data loss -> restore. No secrets in repo or localStorage. Incident runbook: isolate, revoke, investigate, restore, assess notification obligations.
