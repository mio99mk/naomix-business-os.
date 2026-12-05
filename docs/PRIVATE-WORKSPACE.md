# Private workspace and STEP 01 traceability

The authenticated interface opens at workspace.html. The explicit index.html address keeps the original thirteen-module local demo available. The private interface never imports browser-demo records implicitly. Private API requests use a same-origin session cookie. The owner selects a personal or company workspace before entering operational data. Academy progress belongs to the signed-in person across workspace selections.

| STEP 01 module | Area and current implementation | Outstanding acceptance |
|---|---|---|
| 00 Command center | Home, tasks, status changes, record search | Calendar and weekly review |
| 01 Strategy | Planning board, goals, decisions in structured memory | SWOT, PESTLE, weighted decision matrix |
| 02 Academy | Lessons, quizzes, recall, practice evidence and review queue | Full curriculum validation and supervised practical assessment |
| 03 CRM | Company, lead and contact records with status and planning views | Sales quotations, follow-up history, contact relationships |
| 04 Partners | Partner register and qualification/cost scenario | Persistent qualification evidence and ranked matches |
| 05 Projects | Project records, schedule and document storage | Field logs, defects and acceptance protocol |
| 06 Finance | Scoped ledger, cash flow by currency, pricing and margin calculation | Invoice/payment allocation, debt and reserve workflows |
| 07 Compliance | Compliance records and evidence storage | Jurisdiction-specific applicability and verified legal updates |
| 08 Documents | Workspace owner file controls, SQL storage | Operating retention and restore procedure on production |
| 09 Marketing | Campaign records and statuses | Attribution and conversion tracking |
| 10 Intelligence | Financial aggregation, search and learning recommendations | Forecasts, geographic analysis and consent-based external AI |
| 11 Settings | Authentication, sign-out and appearance | Production backup scheduling, recovery and session administration UI |
| 12 Personal development | Goals, habits and editable sourced memory | Habit frequency history, communication exercises and trend analysis |

## Data dictionary

- users, sessions and memberships connect a password hash to a user and a time-limited hashed session identifier. Workspace membership controls operational access.
- workspaces.kind identifies personal or company accounts. records holds typed operational items, draft/active/done status and a write version.
- memory_entries records the event date, title, source, category, statement kind, details and lifecycle status. Self-assessment is a distinct statement kind. Editing sends the current write version.
- ledger_entries stores a positive exact decimal amount with currency, movement direction and transaction date. Cash flow is income minus expense within each currency and workspace. No exchange rate is assumed.
- academy_preferences, academy_attempts and academy_practice separate a person's assessment threshold, scored responses and submitted practice evidence. Recording evidence does not establish professional certification.
- private_documents stores scoped file bytes and uploader metadata. Never place uploaded documents into dist or Git.
- invoices, payments and allocations provide a schema foundation. Production allocation and reconciliation rules still require implementation.
- audit_logs records the actor, scoped action and timestamp. Record bodies and passwords must stay out of audit messages.

The complete SQL definitions, constraints, indexes and foreign keys are in database/migrations. The deployment runbook is deployment/NAOMIX-PRO.md.
