# Changelog

Details, evidence and blockers for each version are in `docs/PROJECT-HANDOFF.md`.

## 0.26.0 — 2026-12-05
- XRechnung validated with the official KoSIT validator 1.6.3 and XRechnung 3.0.2 configuration: 6/6 samples acceptable, no warnings. Service period as BG-14/BT-72 (required in the missing-data list). New CI job runs the pinned validator on every push.

## 0.25.0 — 2026-12-05
- XRechnung 3.0 (UBL 2.1) download for invoices with a missing-data list; buyer e-mail and reference, contact name and country in the settings. Samples pass the UBL 2.1 XSD; KoSIT Schematron not run yet.

## 0.24.0 — 2026-12-05
- Security review (docs/SECURITY-REVIEW.md); login throttling in the database per account (10 failures in 15 minutes).
- Production performance measured with PageSpeed: LCP 0.37 s desktop, 1.1 s mobile, TBT 0, CLS 0.

## 0.23.0 — 2026-12-05
- Compliance (module 07): 26 verified obligations for SK/DE/EU with sources and check date, state/note/validity per workspace, renewal reminders and 10-month site warnings in the command centre, 12-month site counter (DBA DE–SK), minimum wages 2026–2028, timeline 2025–2030.

## 0.22.0 — 2026-12-05
- Sessions: list of signed-in devices, end one device, end all others.
- Database backups: daily gzipped JSON in the private data folder (14 kept), create, verify and download in Security; restore into an empty database tested.
- Lighthouse on the local build: performance 100, accessibility 100.

## 0.21.0 — 2026-12-05
- Plantafel: crews × days board with tap-to-assign and drag, notes, week copy without overwriting, crew colours, utilisation, Gantt with a today line.
- Payment reminders: Zahlungserinnerung, 1. Mahnung, Letzte Mahnung with new due dates and a German letter (copy, e-mail, print); the KPI alerts use the new due date.
- Accessibility: axe WCAG 2 A/AA passes on 11 pages; KPI date in Macedonian.
- Docs: CHANGELOG, AGENTS.md, API route list.

## 0.20.0
- CRM: activity history, follow-ups, conversion funnel, templates in DE/SK/EN/SR.

## 0.19.0
- Finance: budgets from the ledger, debts (avalanche), reserves, contract cancel-by dates, break-even, scenarios, ECB rates.

## 0.18.0
- KPI command centre and strategy tools (goals, risks, decisions, plans).

## 0.17.0
- Montage on PV orders: messages, private German client link with signed acceptance, transfer from naomix.eu/app.

## 0.16.0
- Lernen: Goethe-style mock exams, German pronunciation, progress transfer from naomix.eu.

## 0.15.0
- Old Journey on naomix.eu retired after a verified backup (owner request); redirect to naomix.pro.

## 0.11.0–0.14.0
- Journey on naomix.pro: Fokus API on MySQL, transfer, AI with server-side keys, iCal work days, company lookup (RPO, VIES), Web Push reminders.

## 0.10.0 and earlier
- STEP 01–05 base: workspace, records, journal, documents, training and academy, PV orders, quotes and invoices, partner network, progress map.
