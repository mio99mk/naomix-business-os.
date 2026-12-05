# API routes (V0.25)

All routes are under `/api/v1`, need a session cookie and the CSRF header on writes, and check workspace membership on the server. `:ws` is the workspace id. The formal description in `api/openapi.json` still covers only the first STEP 01 routes; this list is the current reference.

| Area | Method and path | What it does |
|---|---|---|
| Account | `GET /me` | Signed-in user and workspaces |
| Account | `GET /sessions`, `DELETE /sessions/:id`, `POST /sessions/others` | Signed-in devices |
| Backups (owner) | `GET/POST /backups`, `POST /backups/:name/verify`, `GET /backups/:name` | Daily database backups |
| Records | `GET/POST /workspaces/:ws/records` | Tasks, contacts, partners, goals and other records |
| Journal | `GET/POST/PUT/DELETE /workspaces/:ws/memory[/:id]`, `.../ledger[/:id]`, `GET .../cash-flow` | Memory notes, ledger, cash flow |
| Documents | `GET/POST /workspaces/:ws/documents`, `GET/PUT/DELETE .../documents/:id`, `GET .../versions/:n` | Versioned documents |
| Training | `GET /train/today`, `GET/PUT /train/settings`, `GET /train/grammar` | Daily plan, drill target, grammar |
| Training | `GET/POST /train/exams`, `GET /train/exams/:id`, `POST .../submit` | Goethe-style mock exams |
| Training | `POST /train/lernen-import`, `GET /train/courses[...]`, `POST .../answer` | Lernen progress, courses and answers |
| Training | `GET /train/vocab`, `POST/DELETE .../custom`, `POST .../rep`, `POST .../reset` | Vocabulary and spaced repetition |
| Training | `/train/memory`, `/train/habits`, `/train/books` (GET/POST/PUT/DELETE, `recall`) | Memory cards, habits, books |
| Academy | `GET /academy/state`, `PUT /academy/threshold` | Academy progress |
| PV orders | `GET/POST /workspaces/:ws/pv`, `POST .../pv/import-montage` | Orders and montage import |
| PV orders | `GET/PUT/DELETE .../pv/:id`, `POST .../status`, `PUT .../acceptance` | Order, status, signed acceptance |
| PV orders | `GET/POST .../pv/:id/messages`, `POST .../link`, photos `POST/GET/DELETE` | Messages, client link, photos |
| Client (public, token) | `GET /client/:key`, `GET .../photos/:id`, `POST .../messages`, `POST .../sign` | Customer view in German |
| Plantafel | `GET /workspaces/:ws/plan?week=YYYY-MM-DD` | Week board, crews, utilisation, Gantt |
| Plantafel | `POST .../plan/crew`, `PATCH .../plan/crew/:id` | Crews (name, colour, active) |
| Plantafel | `PUT .../plan/cell`, `POST .../plan/copy-week` | Assign order or note; copy a week without overwriting |
| Billing | `GET/PUT .../billing/settings`, `GET/POST .../billing` | Issuer settings, quotes and invoices |
| Billing | `GET/PUT/DELETE .../billing/:id`, `POST .../status` | Document and status flow |
| Billing | `POST .../billing/:id/payments`, `DELETE .../payments/:n` | Payments |
| Billing | `GET .../billing/:id/xrechnung` | XRechnung 3.0 UBL file, or 422 with what is missing |
| Billing | `POST .../billing/:id/reminders`, `GET .../reminders/:level` | Payment reminder (3 levels) and German letter |
| Partners | `GET/POST .../partners`, `GET .../match`, `PUT .../assign`, `PUT/DELETE .../partners/:id`, proofs | Subcontractors and proofs |
| Compliance | `GET /workspaces/:ws/compliance`, `PUT .../compliance/:itemId` | Obligations, state, sites, wages, timeline |
| KPI | `GET /workspaces/:ws/kpi` | Command centre tiles, charts, alerts |
| Strategy | `GET/POST .../strategy`, `PUT/DELETE .../strategy/:id` | Goals, risks, decisions, plans |
| Finance | `GET /fx`, `GET/POST .../finance`, `PUT/DELETE .../finance/:id` | ECB rates, budgets, debts, reserve, contracts, scenarios |
| CRM | `GET/POST .../crm`, `PATCH/DELETE .../crm/:id` | Activities, follow-ups, funnel |
| Journey | `/journey/*` (Fokus API) | Personal Journey, owner only |
