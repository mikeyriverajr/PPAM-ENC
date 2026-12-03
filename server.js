const express = require('express');
const path = require('path');

const app = express();
const PORT = 3000;
const HOST = '0.0.0.0';

app.get('/firebase-config.js', (req, res) => {
  const apiKey = process.env.FIREBASE_API_KEY || 'AIzaSyC5HPI4WY19Om_HmQgJJl6IvXr0XrMmflQ';
  res.type('application/javascript').send(`// Firebase configuration for PPAM-Beta
const firebaseConfig = {
  apiKey: ${JSON.stringify(apiKey)},
  authDomain: "ppam-beta.firebaseapp.com",
  projectId: "ppam-beta",
  storageBucket: "ppam-beta.firebasestorage.app",
  messagingSenderId: "879252975424",
  appId: "1:879252975424:web:6e62c58c4b4ba8689d94a5",
  measurementId: "G-BXVKGLHV9L"
};
`);
});

const BLOCKED_PATH_PREFIXES = [
  '/functions/',
  '/scripts/',
  '/tests/',
  '/.agents/',
  '/node_modules/'
];
const BLOCKED_EXACT_PATHS = new Set([
  '/server.js',
  '/package.json',
  '/package-lock.json',
  '/bun.lock',
  '/firestore.rules',
  '/storage.rules',
  '/firebase.json',
  '/GEMINI.md',
  '/README.md',
  '/DEPLOY.md',
  '/ANTIGRAVITY_SETUP.md',
  '/check_syntax.js',
  '/check_syntax_admin.js',
  '/test_parsing.js'
]);

app.use((req, res, next) => {
  const cleanPath = (req.path || '').replace(/\\/g, '/');
  if (BLOCKED_EXACT_PATHS.has(cleanPath) || BLOCKED_PATH_PREFIXES.some(p => cleanPath.startsWith(p))) {
    return res.status(404).send('Not found');
  }
  next();
});

app.use(express.static(path.join(__dirname)));

app.get('*', (req, res) => {
  const ext = path.extname(req.path || '');
  if (ext && ext.toLowerCase() !== '.html') {
    return res.status(404).send('Not found');
  }
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`Server running at http://${HOST}:${PORT}`);
});
