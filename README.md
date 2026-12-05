# NAOMIX Business OS — V2.1

## NAOMIX PRO private workspace

**Статус: [чек-листа готово/неготово](docs/STATUS-CHECKLIST.md)**

## Repository structure
- `web/`: browser pages (workspace, train, academy, planning, documents, qualification, legacy demo `index.html`). The build copies them to `dist/`.
- `lib/`: pure rules shared by the server and the browser (academy, qualification, training).
- `server/`: Node API, MySQL access, migrations runner, authentication.
- `content/`: Academy lessons, German vocabulary (`german/vocab.json`, imported from NAOMIX Lernen), German grammar explanations, and the thoughts to memorise.
- `database/mysql/`: schema migrations, applied automatically at startup. `database/migrations/postgresql-legacy/` is kept for reference only.
- `tools/`: import scripts (`node tools/import-lernen.mjs /path/to/naomix-demo`).
- `tests/`: unit tests (`npm test`) and API tests against MariaDB (`npm run test:integration`).
- `deployment/`, `docs/`: runbook, ADRs, handoff, audits.

Open `workspace.html` through the same HTTPS origin as the Node API. `partners.html` opens Партнери (evidence with validity, hard eligibility gates, ranking and gated assignment to PV orders). `billing.html` opens Понуди и фактури (quotes from PV orders, invoices, payments into the ledger, tax reserve, German A4). `pv.html` opens PV налози (orders, photo checklist, time, Abnahme with signature, A4 protocol). `train.html` opens Тренинг: Today, the German 10× drill, grammar in German, memorised thoughts, habits and books. The workspace includes Home, Self, Academy, Business and Finance. Operational data uses PostgreSQL. The existing `index.html` opens the local demo.

See [module coverage and data dictionary](docs/PRIVATE-WORKSPACE.md), [design research](docs/DESIGN-RESEARCH.md) and [deployment instructions](deployment/NAOMIX-PRO.md).


# STEP 01 — Master Architecture & Development Foundation V2.1
Status: approved project baseline; implementation and hosting verification pending.
## Mission
Private personal operating system for the founder, konateľ of NAOMIX s.r.o., IČO 57036799. Three connected domains: SELF (skills, discipline, knowledge), COMPANY (operations, finance, partners), BUSINESS (sales, strategy, growth). Slovakia, Germany and EU. Macedonian primary; DE/SK/EN/SR business templates. Reference naomix.eu and naomix.de read-only; never modify either or existing unrelated repositories.
## Roles
Solution architect, full-stack developer, database architect, UI/UX designer, security engineer, DevOps, QA, business analyst, B2B sales expert, financial analyst, learning experience designer, EU compliance researcher.
## Rules
Separate private repository; independent Hostinger deployment, proposed os.naomix.eu subject to approval. Verify hosting first. No purchases without approval, no exposed secrets, fabricated records/sources/APIs, fake completion or static demo. Preserve working features. Independent contractors are not employees. Legal checklists are not legal approval.
## Architecture
React + TypeScript + Material UI + Recharts + React Flow + Leaflet, responsive PWA for Safari/iPhone and desktop. Backend Node.js or PHP according to verified hosting; PostgreSQL or MySQL/MariaDB. Authenticated REST API, server sessions, input validation, migrations, private storage, audit, backup/restore. Modular monolith initially. Server-side secrets, CSRF protection, secure cookies, access control, rate limiting, upload validation, retention. Personal and company financial records separated.
## Design
Dark #0B0F12, light #F1F2F4, lime #C6FF3A, Inter/Inter Tight, Lucide, original SVG illustrations, licensed photography, reduced motion, accessibility, responsive sidebar/bottom navigation, global search, command palette, A4 printing.
## Modules
00 Founder Command Center: daily priorities, KPI, tasks, deadlines, alerts, financial overview, projects, learning progress, weekly review.
01 Strategy: business tree, verified registered activities, SWOT, decision matrix, opportunity scoring, risks, 30/60/90/365 plans.
02 Academy: beginner-to-advanced entrepreneurship, company duties, B2B brokerage, subcontracting, market research, communication, EQ, sales, negotiation, pricing, lead generation, recruitment, leadership, finance, tax, marketing, PV, construction, digital, scaling. Each lesson definitions, mechanics, NAOMIX examples, errors, sources, exercises and tests. Diagnostic assessment, skill radar, knowledge tree, flashcards, spaced repetition, practical assignments, configurable 95% mastery.
03 Sales CRM: companies, contacts, leads, qualification, opportunities, Kanban, communication history, follow-ups, quotations, negotiation preparation, conversion tracking, multilingual templates.
04 Partner Network: independent SZČO/s.r.o., teams, skills, certifications and expiry, languages (at least one DE/EN speaker where required), availability, regions, equipment, vehicles, pricing, verification. Matching hard gates for mandatory legal and safety requirements; rank eligible partners only.
05 Projects: location map, milestones, schedules, Gantt, assignments, work logs, quantities, photo evidence, inspections, defects, acceptance, printable reports. Explicit responsibility for material, tools, scaffolding, transport, accommodation.
06 Finance: revenue, expenses, quotations, invoices, payments, receivables, payables, commissions, margins, project profitability, cash flow, break-even, budgets, scenarios. Separate actual/estimated and invoiced/paid; not a replacement for statutory accounting.
07 Compliance: verify official SK company activities and SK/DE/EU rules for brokerage, PV, construction, cross-border services, A1, work authorization, qualifications, AÜG, Scheinselbstständigkeit, Werkvertrag, Freistellung, Bauabzugsteuer, VAT, insurance, occupational safety. Source URL, verification date, applicability. Exclude regulated activities without qualifications/permissions.
08 Documents: private uploads, contracts, certificates, invoices, photos, versions, metadata, access, retention, printing/export.
09 Marketing: B2B/B2C and partner recruitment campaigns, calendar, SEO, social, costs and conversions.
10 Intelligence: real KPI, opportunity analysis, financial insights, weekly reviews, optional AI assistant.
11 Settings: profile, permissions, sessions, language, themes, notifications, integrations, audit, backup/restore.
Journey (naomix.pro/journey/): the owner's personal app (today, tasks, money, habits, mood and sleep, growth, books with PDF reader) on NAOMIX PRO sign-in and MySQL. Its page is served at runtime from the naomix.eu folder and is not in this public repository; see docs/PROJECT-HANDOFF.md iteration (g).
12 Personal Development: skill inventory, goals, learning routines, habit tracker, self-assessments, evidence of practical performance, weekly reflection, personal progress distinct from company performance.
## Assessment API — future integration
Internal assessment endpoints for diagnostic tests, attempts, scores, rubric versions, evidence and progress history. Baseline per skill, periodic reassessment, compare scores only under comparable conditions, distinguish self-rating, objective quiz and practical rubric. Adaptive recommendations and spaced repetition. Optional AI roleplay for negotiation, communication, sales and business German/Slovak; explain scoring and allow review. No claims of validated IQ/personality or professional certification. AI and external course APIs disabled until documented, authorized and configured; no invented connections. Store consent, minimize personal data, avoid sending confidential records externally by default. Charts: skill radar, time series, mastery tree, error categories, next actions. Official sources: HubSpot Academy, IHK, SBA, Your Europe, Slov-Lex, Gesetze im Internet, BG BAU, K2 Systems, Google Skillshop, Microsoft Learn; verify specific lessons and licenses before use.
## Data model
Normalized users, roles, sessions, companies, contacts, leads, opportunities, activities, followups, partners, teams, skills, certifications, equipment, availability, projects, assignments, milestones, worklogs, inspections, defects, documents, attachments, quotes, invoices, payments, expenses, courses, lessons, questions, attempts, learning_progress, assessments, rubrics, skill_snapshots, habits, goals, tasks, legal_sources, checks, notifications, audit_logs. Foreign keys, indexes, timestamps, migrations; separate demo and production.
## Business workflows
A Brokerage: direct client-partner contract, agreed commission to NAOMIX.
B Subcontracting: NAOMIX contracts for defined result, engages genuinely independent subcontractor.
C Direct execution: legally organized resources.
Separate responsibilities, financial calculations and compliance gates. No disguised labor leasing.
## Integrations
Evaluate OSM, VIES, ECB, SMTP, Google Calendar, ClickUp, company-data services, learning providers, OpenAI. Verify official docs, licensing, availability, costs. Server-side secrets; no fake status.
## Repository layout
apps/web (module folders), apps/api (auth, clients, partners, projects, finance, learning, files, integrations), packages/ui, types, validation, business-logic; database/schema, migrations, demo-data; content/academy, quizzes, glossary, templates, official-sources; assets/images, illustrations, icons; tests; deployment; docs; .github/workflows; .env.example; .gitignore; README.md. Adapt layout if PHP hosting requires it.
## Phases
1 Foundation: inspect repository/hosting, architecture, schema, API spec, backlog, design system, auth, database, deployment config.
2 Dashboard, CRM, partners, projects, tasks.
3 Private storage, matching, logs, printing, quality.
4 Finance and analytics.
5 Academy, assessments, personal development, knowledge tracking.
6 Compliance and verified legal content.
7 Verified integrations and optional automation.
8 Security, performance, cross-device tests and production deployment.
After each phase test, document results and commit. Ask only essential blockers.
## Acceptance
Authenticated access; real SQL persistence; cross-device synchronization; CRUD; secure uploads; charts from actual data; saved learning progress; printable reports; Safari/desktop support; tested backup/restore; no secrets, fake APIs or dead controls; original websites preserved. Mandatory eligibility gates tested. Assessment scores traceable to attempts and rubric. Deliver working URL, repository URL, setup instructions, test report, feature status and limitations. No production readiness claim before verification.
## Status
Documentation baseline only. Hosting capabilities, domain, current company extract, external APIs and production readiness remain unverified. Next step: technical foundation specification and hosting inspection.

## Canonical specification
[STEP 01 — Master Architecture](docs/STEP-01-MASTER-ARCHITECTURE.md)

## STEP 02 — Technical architecture (conditional draft)
[Architecture index](docs/STEP-02-TECHNICAL-ARCHITECTURE.md) · [Acceptance report](docs/step-02/17-ACCEPTANCE-REPORT.md) · [STEP 03 preparation](docs/STEP-03-PREPARATION.md)
Hosting and technical validation pending. No production deployment.

## naomix.pro release preparation
[Deployment gate](deployment/NAOMIX-PRO.md) · [Environment template](deployment/.env.example) · [Traceability](docs/step-02/18-REQUIREMENTS-TRACEABILITY.md) · [Logical ERD](docs/step-02/19-ERD.md). No live release; hosting and full technical validation remain pending.

## Executable STEP 02 core
`node --test tests/business.test.mjs` runs pure business rules; `node deployment/build-static.mjs` produces dist/index.html (static demo only). PostgreSQL candidate migration: database/migrations/001_core.postgresql.sql; partial OpenAPI contract: api/openapi.json. Hosting compatibility and production backend remain unverified.

## Current handoff — V0.4 candidate
Start with [CLAUDE.md](CLAUDE.md), [complete project summary](docs/PROJECT-HANDOFF.md), [STEP 04/05 status](docs/STEP-04-05.md). Static UI V0.3.1; candidate Node/PostgreSQL backend with password hashing, owner bootstrap, sessions and scoped record endpoints. Run npm install, npm test, npm run build; backend requires verified PostgreSQL and HTTPS reverse proxy. No lockfile or executed integration tests yet. Frontend is not wired to API. Production not ready. Target naomix.pro supersedes original proposed subdomain. STEP01 unchanged.
