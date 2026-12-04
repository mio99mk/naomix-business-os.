# 04-API-ARCHITECTURE

Status: technical draft, 2026-12-04.

REST /api/v1 same origin. CRUD collections: companies, contacts, leads, opportunities, partners, teams, certifications, projects, assignments, worklogs, inspections, quotes, invoices, payments, expenses, documents, courses, lessons, skills, goals, habits, tasks, campaigns, legal-sources, compliance-checks. GET list cursor/limit<=100; POST create 201; GET /{id}; PATCH with If-Match version; DELETE only permitted lifecycle. Auth POST login/logout, GET me; assessment POST attempts/{id}/submit; matching POST projects/{id}/match; analytics GET dashboard; integration POST verify. Errors {code,message,fieldErrors,requestId}; 400/401/403/404/409/422/429/500. Idempotency for financial writes; server validation and scope checks. Full OpenAPI request/response schemas and validation pending.
