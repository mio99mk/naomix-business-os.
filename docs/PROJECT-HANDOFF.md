# Project handoff — 2026-12-04
## Intent
A private founder operating system for NAOMIX s.r.o., connecting SELF (skills, discipline, education), COMPANY (operations, finance, partners) and BUSINESS (strategy, sales, growth). Macedonian primary; German, Slovak, Serbian and English business templates. Rooftop PV/DC, independent B2B brokerage and subcontracting across EU; no regulated work without qualification. Three workflows: A direct client-partner contract with commission; B NAOMIX contracts defined result and independent subcontractors; C legally organized direct execution. No disguised labor leasing.
## Conversation decisions
STEP 01 V2.1 approved master architecture; immutable canonical document. STEP 02 V2.1 approved all 15 technical subphases; architecture branch merged to main. STEP 03 V3.0 approved functional frontend rather than mockups. User repeatedly requested ALL features, not more planning, and direct deployable main. Hostinger import previously failed to read branch; domain displayed Coming soon. User requested public repository visibility but connector could not change it; actual visibility unverified. Keep application and data private regardless of repository visibility. No purchases. Do not modify naomix.eu or naomix.de. Target naomix.pro. Protected ShipStatic previews V0.2 and V0.3 were published; no verified production deployment. Never commit preview passwords.
## Required modules
00 Founder command center: priorities, deadlines, KPI, calendar, weekly review, quick actions and search.
01 Strategy: business tree, SWOT/PESTLE, scoring, risk register, decision matrix, 30/60/90/365 plans.
02 Academy: beginner to advanced entrepreneurship, company duties, B2B, sales, negotiation, communication/EQ, leadership, recruitment, finance, taxes, risk, marketing, project management, EU, PV, construction, digital, AI, German. Definitions, examples, errors, exercises, sources, tests, flashcards, spaced repetition, practical rubrics, 95% mastery, skill radar and history. Separate self-rating and objective assessment; no IQ/certification claims.
03 CRM: companies, contacts, leads, pipeline, qualification, followups, communication, quotations, conversion, multilingual editable templates.
04 Partners: independent companies/teams, skills, languages, availability, equipment, vehicle, pricing, certificates, expiry, insurance. Hard gates before ranking; unknown mandatory requirement blocks.
05 Projects: map, Gantt, milestones, logs, materials/tools/scaffold/transport/accommodation responsibility, photo evidence, quality, defects, acceptance and A4 print.
06 Finance: personal/company separation; actual/estimate/invoiced/paid; income, expenses, invoices, payments, cash flow, commission, margin, markup, hourly/team/kWp price, break-even, scenario, reserve. Decimal/integer cents, not statutory accounting.
07 Compliance: SK/DE/EU official sources, dates, applicability, A1, authorization, Werkvertrag, AÜG, independence, Freistellung, VAT, safety, qualifications. Not legal approval.
08 Documents: private uploads, metadata, versions, expiry, linking, preview, export, retention.
09 Marketing: B2B/B2C, recruitment, content calendar, SEO, attribution, costs and conversions.
10 Intelligence: real KPI, line/bar/donut/radar/funnel/heatmap, maps, knowledge graph, forecasts and optional AI.
11 Settings: themes, language, permissions, sessions, notifications, integrations, audit, backup/restore.
12 Personal development: goals, habits, discipline, skill inventory, reflection, evidence, separate personal data.
## Design and engineering
Dark #0B0F12, light #F1F2F4, lime #C6FF3A, Inter/Inter Tight, Lucide, original SVG and authorized photos, responsive desktop sidebar and mobile bottom nav, iPhone PWA, reduced motion, WCAG AA, print A4. All previously demonstrated charts, calculators, illustrations, templates and interactions should become real components, not screenshots. React/TS/Vite/MUI/Recharts/React Flow/Leaflet target; existing standalone HTML retained as fallback. No fake APIs or fabricated metrics. Server-side secrets, sessions, CSRF, rate limiting, workspace isolation, private storage, audit, backup. Integrations OSM/VIES/ECB/SMTP/Calendar/ClickUp/AI and learning/company data only when verified.
## Existing work
STEP01 canonical spec; STEP02 19 architecture documents, candidate PostgreSQL migration, partial OpenAPI, pure business rules and test source. STEP03 HTML V0.3.1 with 14 sections, basic local CRUD/Kanban, 10 micro-lessons, quiz history, calculators, checklists, skill sliders, SVG, theme, search, backup, PWA metadata and offline fallback. GitHub CI configured; results not verified. Local data not secure for private business use. Health server diagnostic only. See STEP-04-05.md for new candidate backend.
## Remaining work in priority order
1. Inspect actual repository tree and CI; fix runtime errors and test HTML on mobile/desktop. Preserve STEP01.
2. Confirm Hostinger runtime, database, HTTPS, private storage and deployment access; do not assume PostgreSQL supported.
3. Validate backend, migrations, auth, authorization, CSRF, session expiry, rate limits and integration tests. Wire frontend to authenticated API; no sensitive localStorage.
4. Normalize domain schemas, transactional finance allocations, audit, secure document storage, backup/restore, synchronization/conflict handling.
5. Build complete React UI and all modules, migrate demo features, add full original curriculum and verified official references, authorized images and multilingual templates. No invented course/API access.
6. Verify integrations, performance, accessibility, Safari, PWA installation, security and production deployment. Publish only tested artifacts; update README and acceptance matrix.
## Acceptance
No completion claim without executed tests, build, verified live URL and feature evidence. Report exact missing features, commit SHA, screenshots, test logs and blockers. This is a consolidated summary of available conversation and repository specifications, not a verbatim transcript; earlier truncated messages and original visual assets are not fully available.
## Private workspace implementation, 5 December 2026

See docs/PRIVATE-WORKSPACE.md for the module-by-module status. This iteration adds the authenticated five-area interface, scoped memory and ledger, planning, document storage with version history, learning routes and a bid calculator. The canonical STEP 01 remains intact.

Local verification: six Node test files passed and the static build packaged 21 public assets. Production infrastructure, live database scenarios, restore, mobile Safari, accessibility and performance acceptance still require evidence. The curriculum has one case per subject across 24 subjects. An individual case currently uses three scored questions; full beginner-to-advanced coverage in every subject remains open. Hosted API integration or deployment must be verified before entering confidential data.

## Iteration 2026-12-05 — Hostinger runtime (V0.5)
Verified through the Hostinger API: naomix.pro is a Node.js site on the shared account; MySQL only, no PostgreSQL; it was publishing the Naomix-Demo repository (a copy of naomix.de). Decision and consequences: docs/ADR-001-MYSQL-HOSTINGER.md.

Changed: backend ported to MySQL/MariaDB (mysql2, consolidated schema database/mysql/001_core.sql, automatic migrations and owner bootstrap at startup); the Node process serves dist/ with CSP and security headers; password change endpoint and "Безбедност" dialog; optional NAOMIX ID sign-in through naomix.eu/login/api.php with the authenticator code (naomix.eu not modified); CI now runs MariaDB 10.11.

Evidence (local, MariaDB 10.11.14, Node 22): npm test 19/19 passed with TEST_DATABASE_URL; npm run test:integration passed (health, origin rejection, sessions, workspace isolation, record versioning and schedule, memory, exact decimal cash flow, academy, document versions, password change, NAOMIX ID two-step login); Chrome desktop 1440×900 and mobile 390×844: sign-in, five areas, security dialog, no unexpected console errors.

Open: React/TypeScript frontend rewrite; full curriculum; CRM quotations, partner eligibility persistence, field logs, invoice allocation UI; SWOT/decision matrix; integrations (VIES, ECB, ClickUp, Calendar, SMTP); Safari on a physical iPhone; accessibility audit; restore drill on production. Repository name currently ends with a dot ("naomix-business-os.") — rename in GitHub settings.

## Iteration 2026-12-05 (b): Тренинг module and structure (V0.6)
The owner asked to move Lernen and Journey features into naomix.pro and gave priorities 3–9. This iteration delivers:
- **German 10× drill** (`web/train.mjs`, `server/training.mjs`, `lib/training.mjs`). 1,955 unique entries imported from NAOMIX Lernen by `tools/import-lernen.mjs`: duplicates merged, levels normalised to A1–B2, sorted by level, word type and alphabet; 389 verbs with generated Präsens, Präteritum, Perfekt and auxiliary. Audit: docs/GERMAN-MATERIAL-AUDIT.md. Each word is written in German and with its translation N times (default 10, configurable 1–50). German is checked case-sensitively. For the first half of the repetitions the word is visible, then it is written from memory. Afterwards the word is reviewed after 1/3/7/14/30/60/120 days. Own words can carry a German explanation.
- **Grammatik auf Deutsch**: 18 topics (A1–B1) with German explanations, a Macedonian translation on demand, and work examples (content/german/grammar-de.json).
- **Memorised thoughts**: the 20 Journey quotes are seeded once. Every day they are written in order from memory, checked case-sensitively and word by word (ok/case/wrong/missing/extra). Help levels: full text, every third word hidden, first letters, none. The help shrinks with each perfect day. A heatmap shows the perfect days.
- **Habits**: morning/day/evening slots, a 0.6 s hold-to-confirm ring, an identity sentence, build/quit kinds, a pause (up to 4 per month) that keeps the streak, current and best streak, a 26-week heatmap, archive.
- **Books**: a reading plan with a daily quota fixed from the page the day started on, sessions with a timer, pages per hour, highlights → memorisation, and private PDF/EPUB storage up to 100 MB outside the web root (BOOKS_DIR, default ~/naomix-pro-data/books).
- **Today** screen combining all four. Linked from the workspace (toolbar "Тренинг" and the Home panel).
- **Structure**: browser files moved to `web/`, shared rules in `lib/`, content in `content/`; the build creates `dist/` from those only.

Evidence: npm test 25/25 (MariaDB 10.11), both integration suites passed, and the Chrome mobile (390×844) and desktop flows covered today, drill (wrong case → hint, correct reps → recall mode), grammar, memory diff and perfect, habit hold, book plan and session, with no console errors.

Blocked: deployment to naomix.pro. Hostinger rejects the repository name "naomix-business-os." because of the trailing dot, and renaming through the API is not permitted from this session. The naomix.pro database (u684411350_naomixpro) and environment variables are configured. After the owner renames the repository to `naomix-business-os`, deploy with entry `server/app.mjs` and build `npm run build` (deployment/NAOMIX-PRO.md).
Not yet moved from Journey: the full PDF reader with page notes (books now open in the browser's own viewer), Sara, budget, therapy/sleep modules. Lernen exams (A1/A2/B1 Goethe format) are still on naomix.eu/lernen.

## Live deployment, 2026-12-05
The owner renamed the repository to `mio99mk/naomix-business-os`. naomix.pro now deploys from its `main` branch through Hostinger Git auto-deploy (Node 22, build `npm run build`, entry `server/app.mjs`), replacing the Naomix-Demo copy that was there before. Database: u684411350_naomixpro. Verified live: `/health` reports `database: connected`; server, content and package files return 404; security headers and CSP are present; owner sign-in by email works; all Тренинг tabs load on a 390×844 viewport (20 seeded thoughts, 1,955 words); auto-deploy confirmed by merging PR #6 (favicon). The owner must change the initial password under Безбедност.

## Iteration 2026-12-05 (c): PV налози and status checklist (V0.7)
- PV orders (`web/pv.*`, `server/pv.mjs`, `lib/pv.mjs`, migration 003):
  - numbering, plant data, delivery model, status pipeline Geplant → Montage → DC fertig → AC/Zählersetzung → Abnahme (one step forward at a time);
  - a 9-step photo checklist that gates each status;
  - time log (work/travel/break × people → person-hours, EUR per hour);
  - Abnahme with a finger signature and a German A4 protocol;
  - photos stored privately on disk (PV_DIR, default ~/naomix-pro-data/pv).
- docs/STATUS-CHECKLIST.md is now the single overview of what is done and what is not.
- Evidence: npm test 28/28; integration (workspace, training, pv) passed on MariaDB 10.11; a Chrome 390×844 flow with a blocked status, 9 photos, three status steps, a time entry, a signature, acceptance and the A4 PDF produced no console errors.

## Iteration 2026-12-05 (d): quotes and invoices (V0.8)
- Billing (`web/billing.*`, `server/billing.mjs`, `lib/billing.mjs`, migration 004):
  - quotes (AN-YYYY-NNN) and invoices (RE-YYYY-NNN), made by hand, from a PV order, or from an accepted quote;
  - status transitions per document kind; VAT modes rc13b, de19, zero12 and none;
  - money in integer cents; payments create ledger income entries and undo them on delete;
  - a paid invoice locks; summary of open, overdue, paid this month and year, and the tax reserve;
  - issuer settings per workspace, seeded with IČO 57036799;
  - German A4 print that meets the usual §14 UStG fields. The owner must verify it with an accountant.
- Evidence: npm test 32/32; integration (workspace, training, pv, billing) passed on MariaDB 10.11; a Chrome 390×844 flow covered settings, PV order → quote → edit with a second line → sent → accepted → invoice → sent → part payment → A4 PDF, with no console errors.

## Iteration 2026-12-05 (e): partner network with hard gates (V0.9)
- Partners (`web/partners.*`, `server/partners.mjs`, `lib/partners.mjs`, migration 005):
  - register; evidence per type with validity, a verified flag and an optional private document;
  - mandatory evidence derived from the job: country DE, subcontract model, AC work, and the partner's country for A1;
  - hard gate: missing, unverified, or expired before the job end date, wrong language or inactive partner means no ranking and no assignment (enforced server-side);
  - scoring 0–100 for eligible partners only; 30-day expiry warnings;
  - PV orders gained partner_id, needs_ac and needs_language.
- Evidence: npm test 35/35; five integration suites passed on MariaDB 10.11; a Chrome 390×844 flow created two partners (one blocked: unverified safety training, Freistellung expiring before the job, no German) with a document upload, a PV order requiring German, matching (75/100 versus blocked) and assignment, with no console errors.

## Iteration 2026-12-05 (f): progress map, Lernen courses, Journey inspector (V0.10)
- **Single source for progress:** `content/status.json` (one item per requirement, with status done/ok/partial/blocked/todo/warn and automatic percentages).
  - `npm run status` regenerates docs/STATUS-CHECKLIST.md.
  - The page `/status.html` (behind login, `/api/v1/status`) shows the same map.
  - The checklist now includes a full inventory of the naomix.eu private side: Journey screens, Lernen, the Fokus API, the Montage app and login, each mapped to its NAOMIX PRO target.
- **Lernen courses** (Тренинг → Курсеви):
  - `tools/import-lernen.mjs` copies 9 courses (100 lessons, 10,384 exercises) to `content/german/courses/`;
  - the lesson view shows notes, texts, vocabulary and „Зборови 10×“;
  - practice covers all six kinds; mc/tf/gap/ord are graded server-side;
  - an item counts as learned after two correct answers in a row (migration 006, `lesson_progress`).
- **Journey inspector:**
  - `/api/v1/import/journey/inspect` opens ~/naomix-lernen-data/fokus.sqlite and lernen.sqlite read-only with node:sqlite;
  - it returns only table, row and field counts (unit test asserts no values leak);
  - it is the basis for the actual import.
- Evidence: unit tests pass, integration suites pass on MariaDB 10.11, and a Chrome 390×844 course flow exercised all six kinds with no console errors.

## Iteration 2026-12-05 (g): Journey on naomix.pro (V0.11)
- The whole Journey app now runs at `naomix.pro/journey/` behind the NAOMIX PRO session (no session → `/workspace.html?to=journey`, then back). The page and its static assets are read at runtime from the naomix.eu site folder (`LEGACY_SITE_ROOT`, read-only; the PHP gate is stripped, `.php` files are never served). **Journey's code is deliberately not committed**: it holds personal, health and money notes and this repository is public. If the owner wants it in git, the repository must be made private first.
- `server/fokus.mjs`: the Fokus API contract (`/fokus/api.php?a=…`, `X-NX: 1` on POST) re-implemented on MySQL (`database/mysql/007_journey.sql`, `j_*` tables per user): all/delta, save/del, hist/restore, hlog, mood, ppatch, stat/stats, fput/fget/fdel, import, me. Not yet moved (answer 501 with a Macedonian message, Journey shows it): AI, ClickUp (`cu` GET answers "not connected"), ICS, reminders/push, company lookup, weekly e-mail. `/login/api.php?a=logout` ends the NAOMIX PRO session; `/lernen/api.php` answers 501 (Lernen lives in Тренинг → Курсеви).
- `POST /api/v1/import/journey/transfer {confirm:true}` copies fokus.sqlite (owner uid from lernen settings `fokus_owner`) into the signed-in user's `j_*` rows with the same item ids, plus habits log, mood, stats, last 600 history rows, settings and files (`PRO_DATA_DIR/fokus_files`). Audited. Re-running replaces, it does not duplicate.
- `server/paths.mjs` finds the account home from the app path, fixing the live inspector's "fokus.sqlite missing" (Node's homedir differs from PHP's).
- Evidence: `npm test` 36/36; `npm run test:integration` all six suites pass on an empty MariaDB, including the new `tests/integration/journey.mjs` (gate, asset whitelist, traversal, private PDF, CSRF header, transfer counts and ids, items, delta, restore, hlog, mood, ppatch, stats, files, import, 501s, logout); `npm run build` OK. Playwright at 390×844 and 1440×900 against the real Journey page: signs in, renders, saves a task (200); remaining console messages are the pre-login `/api/v1/me` 401 and the expected 501 for ICS/security.
- Blockers / next: deploy and confirm the inspector sees fokus.sqlite on the live server; then run the transfer once (owner approved "Прифаќам се од понуденото"); then port AI (key in `j_kv`, owner consent), ClickUp, ICS/push, RPO/VIES, weekly e-mail. Progress map: 48 % over 193 items.
- Live evidence (2026-12-05 12:0x CET): owner signed in on naomix.pro, transfer returned 37 items, 38 habit days, 2 mood days, 7 stat days, 32 history rows, 21 settings, 7 files; `/fokus/api.php?a=all` returns them; Playwright at 390px on the live site shows Journey with the owner's data. Remaining console 501s: ICS and Journey's own security gate (sign-in is protected by NAOMIX PRO).

## Iteration 2026-12-05 (h): Journey AI on naomix.pro (V0.12)
- `server/journey-ai.mjs` ports `a=ai_key` and `a=ai` from naomix.eu: Claude (claude-haiku-5-5 fast, claude-sonnet-5-5 deep, optional workspace id, `ANTHROPIC_API_KEY` env fallback), OpenAI and Gemini with the same models, prices, free-tier switch and monthly budget (default 5 $, 402 when reached). Keys live per user in `j_kv`; the status call only says which are set. The transfer already copied the owner's naomix.eu settings, so keys saved there come along.
- Evidence: journey integration test with a fake provider (no paid calls) checks hidden keys, key validation, request shape per provider, merged roles, image block, context in the system prompt, cost, Gemini thinking parts dropped, budget stop. npm test 36/36, 6/6 integration suites, build OK.

## Iteration 2026-12-05 (i): iCal work days and company lookup (V0.13)
- `server/journey-ext.mjs` ports `a=ics` (secret Google Calendar iCal address per user in `j_kv`, only `https://calendar.google.com/calendar/ical/…ics` accepted, 15-minute cache, `fresh=1`, work words filter, Berlin time incl. DST, weekly/daily repeats with BYDAY/UNTIL/COUNT, EXDATE, cancelled overrides, ±120 days) and `a=company` (RPO by IČO or name, VIES by VAT number).
- ClickUp postponed by the owner; marked blocked in the map.
- Evidence: `tests/journey-ext.test.mjs` (parser and expansion), journey integration with fake Google/RPO/VIES responses (URL allow-list, cache, refresh, field mapping); npm test, 6/6 integration suites, build.

## Iteration 2026-12-05 (j): reminders and push on naomix.pro (V0.14)
- `server/journey-push.mjs` ports `remind`, `push_sub`, `push_next`, the reminder list (Sara 09:05/12:05/19:30, evening list, habit times, learning plan, open tasks 18:15) and `cal.php` (private calendar with alarms; key = `<user>.<hmac>`, timing-safe check). Push carries no payload; VAPID ES256 key per user in `j_kv` (the transferred naomix.eu key is reused when valid). `server/app.mjs` runs `pushTick` every minute: what became due in the last 20 minutes, once per day per key, evening items already ticked are skipped, 404/410 subscriptions dropped.
- The transfer no longer copies naomix.eu's push subscriptions and send logs (they would double every reminder); migration 008 removes the ones the first live transfer copied. The phone must enable reminders again inside naomix.pro/journey.
- iCal work days: built, not connected by the owner's choice.
- Evidence: journey integration verifies the VAPID JWT signature with the published key, no payload, once-only sending, gone subscription removal, calendar feed lines and wrong key 404; npm test, 6/6 integration suites, build.

## 2026-12-05: progress dashboard and completion prompt
- `docs/NEXT-PROMPT.md`: the prompt for a new session to finish the remaining work (rules, priorities, skills, connectors, per-item routine).
- Status map aligned: VIES and AI providers marked done (built in Journey); ClickUp and Google Calendar marked postponed by the owner. 51 % over 194 items.
- Interactive dashboard (Claude artifact, private to the owner): progress by area, checklist with filters, next steps, the owner's own log of decisions and evidence, the prompt with a copy button. Its checklist is a snapshot of `content/status.json` and must be re-uploaded after each iteration.

## Iteration 2026-12-05 (k): retiring the old Journey (V0.15)
- Owner decision: no Journey e-mails (morning, evening, weekly); push reminders replace them.
- `server/journey-retire.mjs` + owner-only routes `GET/POST /api/v1/journey/archive` and `POST /api/v1/journey/retire`. Archive: `VACUUM INTO` copies of fokus.sqlite and lernen.sqlite, fokus_files, the naomix.eu `journey/` and `fokus/` code into `~/naomix-pro-data/backups/journey-<time>/`, row and table counts compared on the copies, and a private copy of the page and assets in `~/naomix-pro-data/journey-site`, which naomix.pro serves from then on (`journeySiteRoot`). Retire needs a verified archive and the exact phrase `ИЗБРИШИ СТАРА JOURNEY`; it moves naomix.eu's `journey/` into the backup (restorable) and leaves a 301 to naomix.pro/journey/ so naomix.eu's login tile and Lernen button keep working. naomix.eu `fokus/` stays (Lernen and login reference it); its cron `fokus/cron.php` is removed through Hostinger once the owner confirms.
- Evidence: journey integration covers no-retire-without-backup, verified counts, private copy, wrong phrase, move, redirect, idempotent second run, and naomix.pro still serving the page, PDF and images; npm test, 6/6 integration suites, build.
- Live (2026-12-05 13:07 CET): archive `journey-2026-12-05T12-07-24` verified (fokus.sqlite 37/37 rows, 6/6 tables; lernen.sqlite 881/881, 8/8; fokus_files 15/15; code journey + fokus). After the owner's explicit confirmation: retire moved naomix.eu `journey/` into that backup and left the 301; checks: naomix.eu/journey → 301 naomix.pro/journey/, old gate file 404, naomix.eu /lernen/ and /login/ 200, naomix.pro /journey/ and the Sara PDF 200. Hostinger cron `fokus/cron.php` deleted (cron list empty).
- Restore if ever needed: move `~/naomix-pro-data/backups/journey-2026-12-05T12-07-24/removed-from-naomix.eu/journey` back to `~/domains/naomix.eu/public_html/journey`.

## Iteration 2026-12-05 (l): Lernen exams, pronunciation, progress transfer (V0.16)
- `lib/exam.mjs` (pure): Goethe-style exam with three parts (Lesen 12 mc/tf, Schreiben 8 gap, Satzbau 5 ord), 30 minutes, 60 seconds grace, pass at 60 %, Goethe grade words; the page never receives answers. Grading is shared with practice (`gradeItem`).
- Migration 009: `exams`, `lesson_results`, `study_log`. Routes `GET/POST /api/v1/train/exams`, `GET /exams/:id`, `POST /exams/:id/submit` (one submission, late after deadline + grace = not passed), `POST /api/v1/train/lernen-import {confirm:true}` (`server/import-lernen-progress.mjs`: owner's items, lesson results and log from lernen.sqlite; same item ids; counters keep the higher value; log replaced).
- Page: exam panel in each course (range up to a lesson, history), timed exam with sticky timer and auto-submit, result with parts and wrong answers; Lernen transfer button; 🔊 German pronunciation via the device's German voice (second press slower) in practice, vocabulary, texts, 10× words and exam results.
- Evidence: `tests/exam.test.mjs` (3), `tests/integration/lernen.mjs` (transfer owner-only, unknown items, idempotent, learned rule; exam parts, range, no answers, grading 22/25 = 88 % gut, single submission, late, history, isolation); Playwright 390 and 1440: exam, submit, result, no page errors (a 'null' text bug in sentence building found and fixed).

## Iteration 2026-12-05 (m): Montage on PV orders (V0.17)
- Migration 010: `pv_messages`, `pv_orders.client_token` and `legacy_id`, `legacy_id` on photos and time.
- Owner routes: `GET/POST /pv/:id/messages` (office or fitter), `POST /pv/:id/link` (create, `renew`, `off`), `POST /pv/import-montage {confirm:true}` (`server/pv-import.mjs`: ~/naomix-app-data/app.sqlite read-only; projects → orders with numbering, roof and status mapping; messages, hours, photos copied into the PV folder, signed Abnahme; idempotent by old ids).
- Client routes without a session, by the 40-hex key: `GET /api/v1/client/:key` (title, address, status, steps, photos, messages, acceptance; never price, notes, contact or client company), photo download, `POST messages` (30 per hour), `POST sign` (only after the photo gates, once). Page `web/client.html#<key>` in German; the key stays in the fragment.
- PV page: tabs Пораки and Клиент (copy, renew, switch off), button to import from naomix.eu/app. `photoDir` is now a function (env read at call time).
- Not yet: separate fitter accounts (fitters currently write through the owner's session as "Монтер").
- Evidence: `tests/integration/montage.mjs`; Playwright 390: chat, link, client page, client message, no price on the client page, no page errors.

## Iteration 2026-12-05 (n): KPI / command centre and strategy (V0.18)
- `lib/kpi.mjs`: weekly person-hours (Monday weeks, breaks out), monthly invoicing (issued invoices), one alert list (overdue, soon ≤ 3 days, horizon) from invoices, PV start/end, partner proofs, records, risk reviews. `lib/strategy.mjs`: risk score/levels, weighted decision matrix, opportunity score (effort and risk count against), plan progress per 30/60/90/365, validation.
- Migration 011 `strategy_items`. `server/insights.mjs`: `GET /workspaces/:ws/kpi`, `GET/POST/PUT/DELETE /workspaces/:ws/strategy` (owner only, versions).
- Pages `kpi.html` (tiles, alerts, SVG bar charts that size to their box, "no data yet" when empty) and `strategy.html` (risks, opportunities, decisions, plans, SWOT with live score previews); shared `web/common.mjs`; links in the workspace toolbar. Journey already covers reflection, decision journal, social-skills practice and rituals; the map now says so.
- Evidence: `tests/kpi.test.mjs`, `tests/strategy.test.mjs`, `tests/integration/insights.mjs`; Playwright 390 and 1440 (a 'null' text and crowded labels found and fixed).

## Iteration 2026-12-05 (o): finance tools and ECB rates (V0.19)
- `lib/finance.mjs`: conversion through EUR, budgets against ledger expenses by keywords (other currencies converted), debt payoff and avalanche order, reserves, contract cancel-by with automatic renewal, break-even (kWp/month), three scenarios, validation.
- Migration 012 `finance_items`, `fx_rates`. `server/finance.mjs`: `GET /api/v1/fx` (ECB daily XML, stored, asked at most every 6 h when older than today), `GET/POST/PUT/DELETE /workspaces/:ws/finance` (owner, versions). Contract cancel-by dates feed the KPI alerts.
- Page `finance.html` (budgets with month picker, debts, reserves, contracts, break-even, scenarios, converter), linked from the workspace.
- Evidence: `tests/finance.test.mjs`, `tests/integration/finance.mjs` (fake ECB), Playwright 390/1440.

## Iteration 2026-12-05 (p): CRM (V0.20)
- `lib/crm.mjs` (activity validation, follow-ups, funnel, template fill and missing placeholders), `content/crm-templates.json` (6 templates × DE/SK/EN/SR: quote follow-up, installation date, payment reminder, overdue notice, thanks after Abnahme, capacity offer to PV companies).
- Migration 013 `crm_activities`; `server/crm.mjs` (`GET/POST /workspaces/:ws/crm`, `PATCH/DELETE /crm/:id`, owner only); open follow-ups feed the KPI alerts. Page `crm.html` (activities with filter and quick follow-up dates, follow-up list, conversion, templates with copy, mail and WhatsApp).
- Evidence: `tests/crm.test.mjs`, `tests/integration/crm.mjs`, Playwright 390/1440.

## Iteration 2026-12-05 (q): Plantafel, Gantt, payment reminders, accessibility, docs (V0.21)
- Plantafel (`web/plantafel.html`, `server/plan.mjs`, `lib/plan.mjs`, migration 014): crews × days, tap or drag to assign, notes, copy week with INSERT IGNORE (never overwrites), crew colours and active flag, utilisation, Gantt with today line. Order ids are checked by the server against the workspace.
- Payment reminders (`lib/dunning.mjs`, migration 015, `server/billing.mjs`): three levels (7, 7, 5 days), German letter with copy, mailto and print. Fees and interest are not added automatically; the owner decides. KPI alerts use the latest new due date.
- Accessibility: axe-core WCAG 2 A/AA on 11 pages at 390×844 and 1440×900, no violations after fixes (segment roles, Gantt labels, progress bar labels).
- Docs: `CHANGELOG.md`, `AGENTS.md`, `docs/API-ROUTES.md`.
- Evidence: `npm test` 57/57, integration 12 suites passed on an empty MariaDB, build 57 assets.
- Still open: XRechnung (needs KoSIT validator and accountant), compliance sources SK/DE/EU, offline capture, separate fitter accounts, Lighthouse and real iPhone test, formal security scan, session list, marketing module.

## Iteration 2026-12-05 (r): sessions and database backups (V0.22)
- Sessions (migration 016, `lib/device.mjs`): device label from the User-Agent, `GET /api/v1/sessions`, end one, end all others; the current session cannot be ended from the list.
- Backups (`server/backup.mjs`): gzipped JSON of all tables except `sessions` and `schema_migrations` in `~/naomix-pro-data/backups` (mode 600), daily after 03:00 UTC, 14 kept; owner-only list, create, verify, download. `restore()` refuses a non-empty target and is used only by tests/tools, never on the live database.
- Evidence: unit 58/58, integration 14 suites on an empty MariaDB (backup: 53 tables restored identical), axe WCAG A/AA clean on the Security dialog at 390 and 1440 px, Lighthouse local: performance 100, accessibility 100, best practices 96, SEO 54 (noindex on purpose).
- Open: Lighthouse on production, real iPhone test, formal security scan.

## Iteration 2026-12-05 (s): compliance module 07 (V0.23)
- Sources: research report of 05.12.2026 (BMF letters 2024–2026, UStG, EStG, MiLoG/AEntG, Zoll, HwO, NAV, MaStRV, DBA DE–SK, Sociálna poisťovňa, Finančná správa, EU 2018/957 and 2025/516). Stored in `content/compliance.json` with source date and check date; certainty certain / depends / adviser.
- `lib/compliance.mjs` (state, renewal reminder, summary, 12-month site counter, wage by date), migration 017 `compliance_status`, `server/compliance.mjs`, `web/compliance.html`. KPI alerts get renewal dates (DE-10 Freistellung 120 days, SK-01 A1 60, DE-17 Anzeige 30) and a warning at 10 months for active PV orders.
- Evidence: unit 64/64, integration 15 suites, axe WCAG A/AA clean on all four tabs at 390 and 1440 px.
- Open: items marked adviser need Steuerberater / daňový poradca; Elektrohandwerk wage figures are from Innung/HwK, confirm on zoll.de; third BMF letter (15.10.2026) only partly read.

## Iteration 2026-12-05 (t): security review and production performance (V0.24)
- Read-only probes of naomix.pro and a code review, see `docs/SECURITY-REVIEW.md`. Finding fixed: login throttling was in process memory keyed on the Hostinger proxy address and did not trigger live (12 failures, no 429). Now migration 018 `login_failures`: 10 failures per account in 15 minutes lock that account; client address only with `TRUST_PROXY=1`.
- Lighthouse from this environment to production is blocked (403 by the egress proxy); measured with the PageSpeed connector instead: desktop LCP 372 ms, mobile 1.1 s, TBT 0, CLS 0; the only hint is the http→https redirect.
- Evidence: sessions integration covers lock, unlock after 15 minutes, other accounts unaffected, success clears the counter.

## Iteration 2026-12-05 (u): XRechnung 3.0 (V0.25)
- `lib/xrechnung.mjs`: UBL 2.1 Invoice with CustomizationID `urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0`; VAT modes rc13b → AE (VATEX-EU-AE), de19 → S, zero12 → Z, none → E; address parsing ("street / postcode city / country"), UN/ECE unit codes, SEPA transfer (58) with IBAN; `missing()` lists gaps in Macedonian instead of producing an invalid file.
- Migration 019: `billing_settings.contact_name`, `country`; `billing_docs.client_email`, `buyer_reference`. Route `GET billing/:id/xrechnung`; button "XRechnung (XML)" on invoices.
- Evidence: four samples (`tools/xrechnung-samples.mjs`) pass the UBL 2.1 XSD from the KoSIT configuration 2026-08-31 (lxml); unit tests for EN 16931 sums and category rules; integration test through the API; axe clean.
- Blocker: running the KoSIT validator jar (and installing Saxon for the Schematron XSLT) was refused by this session's safety rules for executing downloaded code. Needs the owner's permission, a CI step, or a check by the accountant's software before the first real XRechnung is sent.

## Iteration 2026-12-05 (v): XRechnung validated with KoSIT (V0.26)
- Owner allowed running the KoSIT validator (05.12.2026). Validator 1.6.3 with xrechnung-3.0.2-validator-configuration-2026-08-31: first run 4/4 acceptable with warning BR-DE-TMP-32 (no delivery date/period). Fixed: `servicePeriod()` turns "01.12.2026 – 04.12.2026" into BG-14 and a single date into BT-72; the period is now required by `missing()` (also §14 Abs. 4 Nr. 6 UStG). Second run: 6/6 acceptable, schema and Schematron Y, no messages (variants: 4 VAT modes, single date without BIC, Austrian buyer with umlauts and ampersand).
- CI job `xrechnung`: downloads the validator and configuration pinned by version and SHA-256, generates the samples, fails on any rejected file or Schematron N.
- Still for the owner: check the first real XRechnung with the accountant or the client's software.
