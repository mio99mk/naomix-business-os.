# Agent guide — NAOMIX PRO

Read `CLAUDE.md`, `README.md`, `docs/PROJECT-HANDOFF.md` and `content/status.json` first.

## Rules
- Do not change naomix.eu or naomix.de unless the owner names them.
- The repository is public: no secrets, no personal, health or financial data, no Journey code. Private data lives in the database and in `~/naomix-pro-data` on the server.
- Work on a `develop/*` branch, open a PR, merge only after CI passes. Never claim untested work is done.
- Interface text is Macedonian; customer-facing text (client page, letters) is German.

## Layout
- `server/` Node API (one module per area, returns `true` when it handled a route; list in `docs/API-ROUTES.md`).
- `lib/` pure rules shared by server and browser; add new files to `deployment/build-static.mjs`.
- `web/` vanilla JS pages, strict CSP (`script-src 'self'`), helpers in `web/common.mjs`.
- `database/mysql/NNN_*.sql` migrations, applied at startup.
- `content/status.json` is the progress map; `npm run status` regenerates `docs/STATUS-CHECKLIST.md`.

## Checks before a PR
1. `npm test` with `TEST_DATABASE_URL` pointing at an empty MariaDB database.
2. Recreate the database, then `npm run test:integration`.
3. `npm run build`.
4. Browser check at 390×844 and 1440×900, axe WCAG A/AA on changed pages.
5. Update `content/status.json`, `CHANGELOG.md` and a handoff iteration with evidence.

## Deploy
Merging to `main` auto-deploys to Hostinger (Node 22, MySQL) in about two minutes. Check `https://naomix.pro/health` afterwards.
