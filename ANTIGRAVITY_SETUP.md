# Moving PPAM Encarnación to Google Antigravity (Windows Guide)

This guide walks you through moving your development workflow to **Google Antigravity IDE on Windows** so you can manage both **frontend GitHub Pages pushes (`ppam-enc.org`)** and **Firebase Cloud Functions / Rules deploys (`ppam-beta`)** from one place.

Because your repository already includes `GEMINI.md`, `.agents/rules/`, and `.agents/skills/`, Antigravity will automatically learn your project's architecture, PWA cache-busting rules, and Firebase deployment safety checks as soon as you open the folder.

---

## Step 1: Sync Your Latest Changes to GitHub
Before cloning on Windows, make sure your latest changes (including this guide and the `.agents/` workspace rules) are pushed/merged to your GitHub repository (`main` branch).

---

## Step 2: One-Time Windows Prerequisites

Install these four tools on your Windows PC:

1. **Git for Windows** — [git-scm.com/download/win](https://git-scm.com/download/win) (default options are fine; keep *Git Credential Manager* enabled so GitHub login is automatic).
2. **Node.js 22 LTS** — [nodejs.org](https://nodejs.org/) (install **v22 LTS** so your local Node version matches Firebase Cloud Functions in `functions/package.json`).
3. **Google Antigravity IDE** — Download and install the Windows desktop app from [antigravity.google](https://antigravity.google/) and sign in with your Google account.
4. **PowerShell Script Permission + Firebase CLI** — Open **PowerShell** (or Antigravity's terminal later) and run:
   ```powershell
   Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
   npm install -g firebase-tools
   ```
   Verify all tools work:
   ```powershell
   git --version
   node -v
   npm -v
   firebase --version
   ```

---

## Step 3: Clone & Open the Project in Google Antigravity

1. Launch **Google Antigravity**.
2. Choose **Clone Repository** (or press `Ctrl+Shift+P` and run **`Git: Clone`**).
3. Paste your GitHub repository URL (e.g. `https://github.com/<your-user>/<your-repo>.git`) and pick a clean local folder like `C:\Projects\ppam-encarnacion`.
4. When prompted, click **Open** and **Trust the Workspace**.
5. Antigravity will automatically index `GEMINI.md` and `.agents/rules/*.md` into its agent context.

---

## Step 4: Install Dependencies & Run Local Preview

Open the integrated terminal inside Antigravity (`Ctrl+\``) and run:

```powershell
npm install
npm --prefix functions install
```

Test the local preview server:
```powershell
npm run dev
```
Open **`http://localhost:3000`** in your browser to preview the app locally (press `Ctrl+C` in the terminal to stop the server).

---

## Step 5: Connect Firebase CLI (`ppam-beta`)

Your repo already has `.firebaserc` (`ppam-beta`) and `firebase.json` configured, so you **do not** need to run `firebase init`. Just log in once:

```powershell
firebase login
firebase use ppam-beta
```

### Setting Up Gmail Credentials for Email Reminders (Optional, Local Only)
If you deploy Cloud Functions (`functions/index.js`) and use Gmail for shift reminder emails, create a local file at `functions/.env` (this file is automatically gitignored and will **never** be pushed to GitHub):

```env
GMAIL_EMAIL=your-sender-address@gmail.com
GMAIL_PASSWORD=your-16-char-gmail-app-password
```

*(Firebase CLI automatically uploads `functions/.env` as runtime environment variables when you run `firebase deploy --only functions`.)*

---

## Step 6: Day-to-Day Workflows in Antigravity

### Pushing Frontend Changes to `ppam-enc.org` (GitHub Pages)
Ask Antigravity to make your edit, then either ask it to run the **`deploy-frontend`** skill or run:
```powershell
node --check app.js
node --check app-admin.js
node --check service-worker.js
git status
git add -A
git commit -m "Your update summary"
git push origin main
```
*(Remember to bump `?v=NN` in `index.html`/`admin.html` and `CACHE_NAME` in `service-worker.js` — Antigravity's workspace rules will remind/do this automatically.)*

Wait ~1 minute for the green checkmark under your GitHub repo's **Actions** tab, then refresh `https://ppam-enc.org/`.

### Deploying Firebase Cloud Functions or Security Rules (`ppam-beta`)
Ask Antigravity to run the **`deploy-firebase`** skill, or run directly in the terminal:
```powershell
# Deploy all Cloud Functions
firebase deploy --only functions

# Or deploy just one function (faster)
firebase deploy --only functions:sendDailyReminders

# Deploy Firestore or Storage rules
firebase deploy --only firestore:rules
firebase deploy --only storage

# Inspect live pre-shift reminder logs
firebase functions:log --only sendDailyReminders -n 30
```

---

## Troubleshooting on Windows

| Issue | Fix |
| :--- | :--- |
| **`firebase` or `npm` says "running scripts is disabled on this system"** | Run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` in PowerShell, then reopen the terminal. |
| **Frontend edits don't appear on `ppam-enc.org` after `git push`** | Check the repo's **Actions** tab for a green deploy, and verify `?v=NN` in `index.html`/`admin.html` and `CACHE_NAME` in `service-worker.js` were bumped. |
| **Cloud Functions deploy fails with a Billing error** | Ensure project `ppam-beta` is on the Firebase **Blaze** (pay-as-you-go) plan. |
| **Pre-shift reminder emails aren't sending** | Check `firebase functions:log --only sendDailyReminders` for missing `GMAIL_EMAIL` / `GMAIL_PASSWORD` warnings, and verify `functions/.env` is present before deploying. |
