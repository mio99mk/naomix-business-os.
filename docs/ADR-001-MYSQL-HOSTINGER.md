# ADR-001 — MySQL/MariaDB on Hostinger instead of PostgreSQL

Date: 2026-12-05 · Status: accepted

## Context
STEP 02 made the backend database conditional on verified hosting. The account was checked through the Hostinger API on 2026-12-05:

- naomix.pro exists as a Node.js website on the same web hosting account as naomix.eu and naomix.de (Node 22 available).
- The account offers MySQL-compatible databases only. No PostgreSQL service is available, and the account had no databases yet.
- A Node.js website serves every request through its entry file. There is no separate reverse proxy to configure.
- naomix.pro was publishing the Naomix-Demo repository, so it showed a copy of naomix.de.

## Decision
- The backend uses MySQL/MariaDB through `mysql2`. One consolidated schema lives in `database/mysql/001_core.sql`. The PostgreSQL files remain in `database/migrations/postgresql-legacy/` for reference.
- The Node app applies pending migrations at startup and records them in `schema_migrations`.
- On an empty database, the app creates the owner and two workspaces from OWNER_EMAIL/OWNER_PASSWORD.
- The same process serves `dist/` and the API, with security headers and a CSP.
- Money stays exact: DECIMAL columns are returned as strings, and amounts are validated with a regular expression before storage.
- Timestamps are stored in UTC and returned as ISO 8601 with a Z suffix, so Safari can parse them.
- NAOMIX ID is optional. The owner can sign in with the existing naomix.eu account, including the authenticator code. naomix.pro calls `naomix.eu/login/api.php` and never modifies naomix.eu. Only usernames listed in IDENTITY_USERS are accepted, and all of them map to the owner.

## Consequences
- The tests run against MariaDB 10.11 locally and in CI.
- MySQL commits DDL implicitly. If a migration fails partway, its statements must be repaired by hand before the next start. Back up the database before every schema change.
- NAOMIX ID login depends on naomix.eu being available. Email and password sign-in still works when it is not.
