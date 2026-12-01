---
trigger: always_on
description: "Firebase ppam-beta project targeting, Node 22 Cloud Functions, and secret/env safety guardrails."
---

# Firebase Backend & Security Rules (`ppam-beta`)

## Target Project & Runtime
- The production Firebase project ID is `ppam-beta` (configured in `.firebaserc`). Never deploy to another Firebase project unless explicitly instructed.
- Cloud Functions in `functions/` target **Node.js 22** (`functions/package.json` `"engines": { "node": "22" }`). Keep all code in `functions/index.js` compatible with Node 22 and CommonJS (`require`).
- Scheduled functions (`sendDailyReminders`, `sendPostShiftReportReminders`) run in timezone `America/Asuncion` and read configuration from Firestore document `settings/notifications`.

## Secrets & Environment Variables
- Never hardcode secrets, Gmail App Passwords, service account JSON files, or private API keys anywhere in committed files.
- Store local Cloud Functions secrets (`GMAIL_EMAIL`, `GMAIL_PASSWORD`) in `functions/.env` (gitignored). Never remove `.env` or `functions/.env` from `.gitignore`.
- Before committing or pushing, always verify `git status` does not include `.env`, `functions/.env`, or credential files.

## Safe Deployments
- Always run `node --check functions/index.js` before deploying Cloud Functions.
- Use scoped deploys so unrelated services are never overwritten accidentally:
  - Cloud Functions: `firebase deploy --only functions`
  - Firestore Rules: `firebase deploy --only firestore:rules`
  - Storage Rules: `firebase deploy --only storage`
- Never run `firebase init` over this repository—`.firebaserc`, `firebase.json`, `firestore.rules`, `storage.rules`, and `functions/` are already configured.
- Keep notification deduplication keys intact (e.g., `daily_reminder_<shiftId>_<uid>_<daysBefore>d`) so re-runs do not spam publishers.
