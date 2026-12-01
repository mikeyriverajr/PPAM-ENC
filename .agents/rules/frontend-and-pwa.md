---
trigger: always_on
description: "Frontend static architecture, mandatory PWA cache-busting, and PPAM Informes/Boletín conventions."
---

# Frontend, PWA Caching & Domain Rules

## Static Architecture & Syntax Verification
- Keep the frontend zero-build vanilla HTML, CSS, and JavaScript compatible with GitHub Pages (`ppam-enc.org`). Do not introduce a bundler or framework rewrite unless explicitly requested.
- After editing `app.js`, `app-admin.js`, `tutorials.js`, or `service-worker.js`, always run `node --check <file>` before committing.
- Keep `server.js` as a pure static file server for local preview; do not add runtime AI/TTS calls for tutorials (tutorial videos are pre-rendered static MP4s in `public/tutorials/videos/`).

## Mandatory Cache-Busting on Frontend Releases
- Whenever `app.js`, `app-admin.js`, or `style.css` changes, bump the query string version (`?v=NN`) consistently in both `index.html` and `admin.html`.
- Whenever cached assets or caching behavior change, bump `CACHE_NAME` in `service-worker.js` to match the new version (e.g., `ppam-schedule-v29`).
- Preserve the **Network-First** strategy for same-origin `.html`, `.js`, and `.css` requests in `service-worker.js` so users on `ppam-enc.org` receive GitHub Pages updates immediately on refresh.

## Domain Invariants (Informes de Turno & Boletín)
- **Shift Scheduling vs. Reporting Locations:** Never mutate raw `shift.location` values in Firestore (`Location 1`, `Location 2`) — publishers and the scheduler need exact cart numbers. In **Informes de Turno**, **Informe Mensual (Admin)**, and **Boletín Participantes**, always normalize locations via `getReportLocationName()` / `getBaseLocationName()` so sibling carts merge into one preaching point.
- **Boletín Anonymity:** When `anonymousQuotes` is enabled in the Boletín studio, omit default publisher names completely (render empty string `""` — never `"Publicador PPAM"` and never leave a dangling `·` separator), while preserving any signature manually typed by an admin.
- **Boletín Non-Destructive Edits:** Edits made inside the Boletín studio are stored in `settings/monthly_highlights` and must never modify the publisher's original shift report.
- **Spanish UI Copy:** Maintain natural Spanish UI labels throughout the app (Rioplatense/Paraguay friendly tone for onboarding tutorials).
