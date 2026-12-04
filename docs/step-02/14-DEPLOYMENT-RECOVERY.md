# 14-DEPLOYMENT-RECOVERY

Status: technical draft, 2026-12-04.

Dev/staging/prod isolated databases and storage. CI lint/typecheck/unit/build/contract checks; staging migration dry run, backup, health check, owner approval, deploy, smoke test, rollback artifact. Separate document root and DB; no original site changes. Proposed daily encrypted backups, 7 daily/4 weekly copies, RPO 24h/RTO 4h targets subject to hosting verification. Restore drill before production. Logs redacted. Env names APP_ENV, APP_URL, DB_HOST, DB_NAME, DB_USER, DB_PASSWORD, SESSION_SECRET, STORAGE_ROOT, SMTP_HOST; values never committed.
