// NagarSaathi local test server: serves the website + News Channel API.
// Storage is a simple JSON file (data.json), so nothing else needs installing.
const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';           // CHANGE for real use
const TOKEN_SECRET = process.env.TOKEN_SECRET || crypto.randomBytes(32).toString('hex');
const DB_FILE = path.join(__dirname, 'data.json');

// ---------- tiny JSON database ----------
let db = { channels: [], news: [] };
if (fs.existsSync(DB_FILE)) db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
const save = () => fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));

// ---------- helpers ----------
const esc = (v = '') => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hashPw = (pw, salt = crypto.randomBytes(16).toString('hex')) =>
  ({ salt, hash: crypto.scryptSync(pw, salt, 64).toString('hex') });
const checkPw = (pw, rec) => {
  const a = Buffer.from(crypto.scryptSync(pw, rec.salt, 64).toString('hex'));
  const b = Buffer.from(rec.hash);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
const sign = (payload) => {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(body).digest('base64url');
  return body + '.' + sig;
};
const verify = (token = '') => {
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const good = crypto.createHmac('sha256', TOKEN_SECRET).update(body).digest('base64url');
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  const data = JSON.parse(Buffer.from(body, 'base64url').toString());
  return data.exp > Date.now() ? data : null;
};
const safeUrl = (u) => { try { const x = new URL(u); return ['http:', 'https:'].includes(x.protocol) ? x.href : null; } catch { return null; } };

// simple login rate limit: 8 tries / 10 min per IP
const tries = new Map();
const limited = (ip) => {
  const now = Date.now();
  const arr = (tries.get(ip) || []).filter(t => now - t < 600000);
  arr.push(now); tries.set(ip, arr);
  return arr.length > 8;
};

const adminOnly = (req, res, next) => {
  const given = Buffer.from(req.get('x-admin-password') || '');
  const real = Buffer.from(ADMIN_PASSWORD);
  if (given.length === real.length && crypto.timingSafeEqual(given, real)) return next();
  res.status(401).json({ error: 'Wrong admin password' });
};
const channelOnly = (req, res, next) => {
  const t = verify((req.get('authorization') || '').replace('Bearer ', ''));
  if (!t) return res.status(401).json({ error: 'Please log in again' });
  const ch = db.channels.find(c => c.username === t.u);
  if (!ch) return res.status(401).json({ error: 'Channel not found' });
  req.channel = ch; next();
};

// ---------- app ----------
const app = express();
app.use(express.json({ limit: '50kb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Public: news list (newest first)
app.get('/api/news', (req, res) => res.json(db.news.slice().sort((a, b) => b.createdAt - a.createdAt)));

// Channel login
app.post('/api/channel/login', (req, res) => {
  if (limited(req.ip)) return res.status(429).json({ error: 'Too many attempts. Try later.' });
  const { username = '', password = '' } = req.body || {};
  const ch = db.channels.find(c => c.username === String(username).trim().toLowerCase());
  if (!ch || !checkPw(String(password), ch.pw)) return res.status(401).json({ error: 'Wrong username or password' });
  res.json({ token: sign({ u: ch.username, exp: Date.now() + 12 * 3600 * 1000 }), name: ch.name, username: ch.username });
});

// Channel: my news / add / delete
app.get('/api/channel/news', channelOnly, (req, res) =>
  res.json(db.news.filter(n => n.channel === req.channel.username).sort((a, b) => b.createdAt - a.createdAt)));

app.post('/api/news', channelOnly, (req, res) => {
  const { title, url, summary = '', city = '' } = req.body || {};
  const link = safeUrl(url);
  if (!title || String(title).trim().length < 5) return res.status(400).json({ error: 'Title is too short' });
  if (!link) return res.status(400).json({ error: 'Enter a valid http/https news link' });
  const item = {
    id: 'news-' + crypto.randomBytes(6).toString('hex'),
    title: esc(String(title).trim().slice(0, 160)),
    summary: esc(String(summary).trim().slice(0, 300)),
    url: esc(link),
    tag: 'News',
    source: esc(req.channel.name),
    city: esc(String(city).trim().slice(0, 60)),
    date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
    channel: req.channel.username,
    createdAt: Date.now()
  };
  db.news.push(item); save(); res.json(item);
});

app.delete('/api/news/:id', channelOnly, (req, res) => {
  const i = db.news.findIndex(n => n.id === req.params.id && n.channel === req.channel.username);
  if (i < 0) return res.status(404).json({ error: 'Not found' });
  db.news.splice(i, 1); save(); res.json({ ok: true });
});

// Admin: manage channel accounts
app.get('/api/admin/channels', adminOnly, (req, res) =>
  res.json(db.channels.map(c => ({ username: c.username, name: c.name, createdAt: c.createdAt,
    posts: db.news.filter(n => n.channel === c.username).length }))));

app.post('/api/admin/channels', adminOnly, (req, res) => {
  const name = String(req.body.name || '').trim();
  const username = String(req.body.username || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!name || !/^[a-z0-9_.-]{3,30}$/.test(username)) return res.status(400).json({ error: 'Name required; username 3-30 letters/numbers' });
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
  if (db.channels.some(c => c.username === username)) return res.status(409).json({ error: 'Username already exists' });
  db.channels.push({ username, name, pw: hashPw(password), createdAt: Date.now() }); save();
  res.json({ ok: true });
});

app.put('/api/admin/channels/:username', adminOnly, (req, res) => {
  const ch = db.channels.find(c => c.username === req.params.username);
  if (!ch) return res.status(404).json({ error: 'Not found' });
  if (String(req.body.password || '').length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
  ch.pw = hashPw(String(req.body.password)); save(); res.json({ ok: true });
});

app.delete('/api/admin/channels/:username', adminOnly, (req, res) => {
  db.channels = db.channels.filter(c => c.username !== req.params.username);
  db.news = db.news.filter(n => n.channel !== req.params.username);
  save(); res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`\nNagarSaathi running:  http://localhost:${PORT}`);
  console.log(`Admin server password: ${ADMIN_PASSWORD === 'admin123' ? 'admin123 (default - change with ADMIN_PASSWORD)' : '(from ADMIN_PASSWORD)'}\n`);
});
