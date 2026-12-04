# 11-PWA-SYNC

Status: technical draft, 2026-12-04.

Manifest/icons, HTTPS, service worker caches versioned static assets only. Network-first API, no confidential offline cache; offline read/write disabled initially. Server source of truth; optimistic concurrency version/If-Match, 409 conflict with reload/reapply. Retry safe reads and idempotent writes only. Safari Add to Home Screen; actual device tests pending. Update prompt and logout clears transient state.
