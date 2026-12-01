---
name: deploy-frontend
description: "Safely verify, cache-bust, commit, and push frontend changes to GitHub Pages (ppam-enc.org) from Windows."
---

# Deploy Frontend to GitHub Pages (`ppam-enc.org`)

Follow these steps whenever shipping changes to `index.html`, `admin.html`, `empezar.html`, `app.js`, `app-admin.js`, `tutorials.js`, `style.css`, or `service-worker.js`.

## 1. Syntax Verification
Run Node syntax checks on all modified JavaScript files:
```powershell
node --check app.js
node --check app-admin.js
node --check service-worker.js
node --check tutorials.js
```
Fix any syntax errors before proceeding.

## 2. Bump Cache Versions
If any JS or CSS file changed:
1. Increment the `?v=NN` query parameter on `app.js` and `app-admin.js` in `index.html` and `admin.html` (and `tutorials.js?v=N` in `empezar.html` if `tutorials.js` changed).
2. Increment `CACHE_NAME` in `service-worker.js` to match (for example, `ppam-schedule-v28` -> `ppam-schedule-v29`).

## 3. Local Preview Check
Start the local static server and verify there are no console errors:
```powershell
npm run dev
```
Open `http://localhost:3000` (and `http://localhost:3000/empezar.html` if tutorials changed), then stop the server with `Ctrl+C`.

## 4. Safety Check & Git Push
Confirm no secrets or untracked `.env` files are staged:
```powershell
git status
```
Verify `.env`, `functions/.env`, and `node_modules/` are NOT listed. Then stage, commit, and push:
```powershell
git add -A
git commit -m "Describe the frontend change clearly"
git push origin main
```

## 5. Verify GitHub Pages Deployment
1. Open the GitHub repository **Actions** tab and wait (~1 minute) for the **pages build and deployment** workflow to turn green.
2. Refresh `https://ppam-enc.org/` (a normal reload or `Ctrl+Shift+R`) and verify the new `?v=NN` script version is loaded in DevTools → Network.
