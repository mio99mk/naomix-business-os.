# naomix.pro deployment gate
Target: private Business OS at https://naomix.pro, superseding proposed hostname only for deployment planning; STEP 01 immutable.
Hostinger Mail connector does not provide hosting administration. Verify plan, domain ownership, runtime, SQL, SSH, cron, private storage, HTTPS and backups in hPanel. Do not change naomix.eu/de.
Node path: build React frontend, run supported Node LTS server with same-origin API and SQL. PHP path: compile frontend, deploy public assets and PHP public entry only; keep config/storage outside public_html. Do not upload entire repository or docs to public_html.
Set APP_URL=https://naomix.pro, APP_ENV=production, database credentials and session secret in server environment. SMTP optional and disabled until mailbox verified. No secrets in Git.
Require authenticated access to all private routes, noindex response header, no confidential cache. Robots rules are not authentication.
Release gate: reproducible build, lockfile, migrations, backup, restore drill, auth and scope tests, HTTPS, smoke tests, owner approval. No automatic production deployment. GitHub authorization must include exact repository with trailing dot.
Rollback: previous artifact and compatible DB migration or tested restore; preserve existing site until verified.
Status: preparation only; no application build or live deployment verified.
