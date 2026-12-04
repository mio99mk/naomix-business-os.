# 02-TECHNOLOGY-STACK

Status: technical draft, 2026-12-04.

ADR-001: modular monolith, same-origin React/TypeScript/MUI frontend, REST backend. Candidate A Node LTS + PostgreSQL; B supported PHP + MySQL/MariaDB. Prefer B if existing shared hosting supports secure private storage, migrations and cron; A if supported at no extra cost. Compare operational cost, patch support, backup, deployment and portability. No final selection until audit. Recharts, React Flow, Leaflet lazy-loaded. Avoid microservices. Incremental cost target EUR 0, actual unknown.
