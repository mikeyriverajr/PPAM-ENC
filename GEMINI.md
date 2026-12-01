# PPAM Encarnación — Project Context (Google Antigravity)

## Overview
This repository hosts the **PPAM Encarnación** public witnessing shift-scheduling and reporting web application.

- **Frontend (Static PWA on GitHub Pages):** Live at `https://ppam-enc.org/` (via `CNAME`). Zero bundler/build step; plain HTML, CSS, and vanilla JavaScript served directly.
- **Backend (Firebase project `ppam-beta`):** Firebase Auth, Firestore (`firestore.rules`), Storage (`storage.rules`), FCM Push Notifications, and Cloud Functions v1/v2 (`functions/index.js`, Node.js 22 runtime).
- **Local Dev Preview:** Express static server (`server.js`) listening on port `3000` (`npm run dev`).

## Core Architecture Map
- `index.html` — Unified Publisher + Admin SPA entry point (`window.PPAM_UNIFIED_APP = true`).
- `admin.html` — Standalone Admin entry point (shares `app-admin.js`).
- `app.js` — Publisher application logic (shifts, open shifts, cancellations, absences, shift reports, Boletín viewer, FCM notifications).
- `app-admin.js` — Admin panel logic (publishers, locations, schedule generator, shift reports, Admin Monthly Report + PDF print, Boletín Participantes studio + PNG export, notifications config).
- `empezar.html` & `tutorials.js` — Spanish vertical 9:16 onboarding video tutorials backed by pre-rendered static MP4 files in `public/tutorials/videos/` (zero runtime TTS calls).
- `service-worker.js` — PWA + Firebase Cloud Messaging service worker (Network-First for HTML/JS/CSS, Cache-First for static media).
- `functions/index.js` — Cloud Functions including `sendDailyReminders` (hourly check in `America/Asuncion`), `sendPostShiftReportReminders`, `sendCustomNotification`, `resetUserPassword`, and Firestore shift triggers.

## Development & Verification Commands (Windows PowerShell)
- Install root dependencies: `npm install`
- Install Cloud Functions dependencies: `npm --prefix functions install`
- Run local preview server: `npm run dev` (opens on `http://localhost:3000`)
- Validate JavaScript syntax before commits/deploys:
  - `node --check app.js`
  - `node --check app-admin.js`
  - `node --check service-worker.js`
  - `node --check functions/index.js`

## Workspace Rules & Skills
- Always follow modular project rules in `.agents/rules/`.
- Use on-demand deployment skills in `.agents/skills/` (`deploy-frontend` and `deploy-firebase`) when shipping changes.
- See `ANTIGRAVITY_SETUP.md` for Windows setup, GitHub Pages sync, and Firebase CLI instructions.
