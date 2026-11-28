// NagarSaathi local server: serves the website from public/ plus the News Channel API.
// Data is kept in data.json unless BLOB_READ_WRITE_TOKEN is set.
const express = require('express');
const path = require('path');
const createApp = require('./lib/app');

const PORT = process.env.PORT || 3000;
const app = createApp();
app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, () => {
  console.log(`\nNagarSaathi running:  http://localhost:${PORT}`);
  console.log(`Storage: ${app.locals.storeKind === 'blob' ? 'Vercel Blob' : 'data.json'}`);
  console.log(`Admin server password: ${app.locals.adminPasswordIsDefault ? 'admin123 (default - change with ADMIN_PASSWORD)' : '(from ADMIN_PASSWORD)'}\n`);
});
