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
