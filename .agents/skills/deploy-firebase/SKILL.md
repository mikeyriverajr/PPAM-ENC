---
name: deploy-firebase
description: "Safely validate and deploy Firebase Cloud Functions, Firestore rules, or Storage rules to ppam-beta from Windows, and inspect live function logs."
---

# Deploy Firebase Backend (`ppam-beta`)

Use this skill when deploying changes to `functions/`, `firestore.rules`, or `storage.rules`.

## 1. Verify Active Firebase Project & Login
Confirm you are logged in and targeting `ppam-beta`:
```powershell
firebase use
```
If needed, authenticate and select the project:
```powershell
firebase login
firebase use ppam-beta
```

## 2. Validate Cloud Functions (when deploying `functions/`)
1. Check Node version (should be Node 22.x):
   ```powershell
   node -v
   ```
2. Install/update function dependencies if `functions/package.json` changed:
   ```powershell
   npm --prefix functions install
   ```
3. Run syntax check:
   ```powershell
   node --check functions/index.js
   ```
4. Confirm `functions/.env` exists locally if email notifications (`GMAIL_EMAIL`, `GMAIL_PASSWORD`) should remain active during deploy, and confirm `git status` shows it is ignored.

## 3. Run Scoped Deploy
Deploy only the service(s) that changed:
- **Cloud Functions:**
  ```powershell
  firebase deploy --only functions
  ```
- **Firestore Security Rules:**
  ```powershell
  firebase deploy --only firestore:rules
  ```
- **Storage Security Rules:**
  ```powershell
  firebase deploy --only storage
  ```
- **Single Function (faster iteration, e.g. pre-shift reminders):**
  ```powershell
  firebase deploy --only functions:sendDailyReminders
  ```

## 4. Post-Deploy Verification
Check recent Cloud Functions logs for startup or runtime errors:
```powershell
firebase functions:log --only sendDailyReminders -n 30
```
Or view all recent function logs:
```powershell
firebase functions:log -n 40
```
Confirm no `[CEREBRO] ❌` errors or missing Gmail credential warnings appear.
