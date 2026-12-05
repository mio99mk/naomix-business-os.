# Deploying NAOMIX PRO to naomix.pro (Hostinger Node.js)

Verified on 2026-12-05: naomix.pro is a Node.js website on the Hostinger web hosting account (Node 22). It has MySQL/MariaDB available and no PostgreSQL. See docs/ADR-001-MYSQL-HOSTINGER.md.

## Hostinger build settings
- Source: GitHub `mio99mk/naomix-business-os`, branch `main` (auto-deploy).
- Node 22 · package manager npm · build command `npm run build` · entry file `server/app.mjs`.
- Environment variables: see `deployment/.env.example`. DATABASE_URL must use host 127.0.0.1, port 3306.

## First start
1. Create a MySQL database for naomix.pro in hPanel or through the API. Put its credentials into DATABASE_URL.
2. Set OWNER_EMAIL and a strong OWNER_PASSWORD. The first start applies `database/mysql/*.sql` and creates the owner with the workspaces "Лично" and "NAOMIX s.r.o.".
3. Optional: set IDENTITY_URL and IDENTITY_USERS so the owner signs in with the naomix.eu account and authenticator code.
4. Check `https://naomix.pro/health` → `{"status":"ok","database":"connected"}`. Then sign in, create a record, sign out and sign in again.
5. After the first sign-in, change the email password under "Безбедност". The bootstrap variables can stay, because they are ignored once a user exists.

## Backup and restore
Hostinger creates automatic account backups, which include the database. Before each schema change, also export the database (hPanel → Databases → phpMyAdmin → Export). Restore into a separate database first, start a copy of the app against it, and switch DATABASE_URL only after you verify it.

## Local run
```
DATABASE_URL=mysql://user:pass@127.0.0.1:3306/naomix_dev APP_ORIGIN=http://localhost:4100 PORT=4100 \
OWNER_EMAIL=you@example.com OWNER_PASSWORD=local-password-123 npm start
```
Tests: `npm test` (unit tests; set TEST_DATABASE_URL to add the database test) and `TEST_DATABASE_URL=… npm run test:integration` (needs an empty database).

naomix.eu and naomix.de are separate websites built from the Naomix-Demo repository. Never change them from here.
