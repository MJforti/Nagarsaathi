// NagarSaathi News Channel API (Express). Used by server.js locally and api/index.js on Vercel.
const express = require('express');
const crypto = require('crypto');
const path = require('path');
const { createStore } = require('./store');

const ON_VERCEL = !!process.env.VERCEL;

module.exports = function createApp() {
  // On Vercel both secrets must come from environment variables; locally there are test defaults.
  const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || (ON_VERCEL ? '' : 'admin123');
  const TOKEN_SECRET = process.env.TOKEN_SECRET || (ON_VERCEL ? '' : crypto.randomBytes(32).toString('hex'));
  const store = createStore({ file: path.join(__dirname, '..', 'data.json') });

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
    if (!TOKEN_SECRET) return null;
    const [body, sig] = token.split('.');
    if (!body || !sig) return null;
    const good = crypto.createHmac('sha256', TOKEN_SECRET).update(body).digest('base64url');
    if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
    try {
      const data = JSON.parse(Buffer.from(body, 'base64url').toString());
      return data.exp > Date.now() ? data : null;
    } catch { return null; }
  };
  const safeUrl = (u) => { try { const x = new URL(u); return ['http:', 'https:'].includes(x.protocol) ? x.href : null; } catch { return null; } };
  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

  // Rate limits are kept per server instance: `max` hits per `windowMs` per IP.
  const limiter = (max, windowMs) => {
    const hits = new Map();
    return (ip) => {
      const now = Date.now();
      const arr = (hits.get(ip) || []).filter(t => now - t < windowMs);
      arr.push(now); hits.set(ip, arr);
      if (hits.size > 5000) hits.clear();
      return arr.length > max;
    };
  };
  const limited = limiter(8, 600000);        // channel login: 8 tries / 10 min
  const adminLimited = limiter(10, 600000);  // wrong admin passwords: 10 / 10 min

  const adminOnly = (req, res, next) => {
    if (!ADMIN_PASSWORD) return res.status(503).json({ error: 'Admin password is not set on the server' });
    const given = Buffer.from(req.get('x-admin-password') || '');
    const real = Buffer.from(ADMIN_PASSWORD);
    if (given.length === real.length && crypto.timingSafeEqual(given, real)) return next();
    if (adminLimited(req.ip)) return res.status(429).json({ error: 'Too many wrong passwords. Try again later.' });
    res.status(401).json({ error: 'Wrong admin password' });
  };
  const channelOnly = wrap(async (req, res, next) => {
    const t = verify((req.get('authorization') || '').replace('Bearer ', ''));
    if (!t) return res.status(401).json({ error: 'Please log in again' });
    const db = await store.read();
    const ch = db.channels.find(c => c.username === t.u);
    if (!ch) return res.status(401).json({ error: 'Channel not found' });
    req.channel = ch; next();
  });

  // ---------- app ----------
  const app = express();
  if (ON_VERCEL) app.set('trust proxy', true);
  app.disable('x-powered-by');
  // Vercel may hand over an already-parsed body; otherwise parse JSON ourselves.
  // Listings carry up to five resized photos, so allow larger bodies (Vercel caps requests at 4.5 MB).
  const jsonBody = express.json({ limit: '4mb' });
  app.use((req, res, next) => (req.body !== undefined ? next() : jsonBody(req, res, next)));
  app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

  // Public: news list (newest first)
  app.get('/api/news', wrap(async (req, res) => {
    const db = await store.read();
    res.json(db.news.slice().sort((a, b) => b.createdAt - a.createdAt));
  }));

  // Channel login
  app.post('/api/channel/login', wrap(async (req, res) => {
    if (limited(req.ip)) return res.status(429).json({ error: 'Too many attempts. Try later.' });
    if (!TOKEN_SECRET) return res.status(503).json({ error: 'Login is not configured on the server' });
    const { username = '', password = '' } = req.body || {};
    const db = await store.read();
    const ch = db.channels.find(c => c.username === String(username).trim().toLowerCase());
    if (!ch || !checkPw(String(password), ch.pw)) return res.status(401).json({ error: 'Wrong username or password' });
    res.json({ token: sign({ u: ch.username, exp: Date.now() + 12 * 3600 * 1000 }), name: ch.name, username: ch.username });
  }));

  // Channel: my news / add / delete
  app.get('/api/channel/news', channelOnly, wrap(async (req, res) => {
    const db = await store.read();
    res.json(db.news.filter(n => n.channel === req.channel.username).sort((a, b) => b.createdAt - a.createdAt));
  }));

  app.post('/api/news', channelOnly, wrap(async (req, res) => {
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
      date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }),
      channel: req.channel.username,
      createdAt: Date.now()
    };
    await store.update(db => { db.news.push(item); });
    res.json(item);
  }));

  app.delete('/api/news/:id', channelOnly, wrap(async (req, res) => {
    const r = await store.update(db => {
      const i = db.news.findIndex(n => n.id === req.params.id && n.channel === req.channel.username);
      if (i < 0) return { error: 'Not found' };
      db.news.splice(i, 1);
    });
    if (r && r.error) return res.status(404).json(r);
    res.json({ ok: true });
  }));

  // Admin: manage channel accounts
  app.get('/api/admin/channels', adminOnly, wrap(async (req, res) => {
    const db = await store.read();
    res.json(db.channels.map(c => ({ username: c.username, name: c.name, createdAt: c.createdAt,
      posts: db.news.filter(n => n.channel === c.username).length })));
  }));

  app.post('/api/admin/channels', adminOnly, wrap(async (req, res) => {
    const name = String((req.body || {}).name || '').trim();
    const username = String((req.body || {}).username || '').trim().toLowerCase();
    const password = String((req.body || {}).password || '');
    if (!name || !/^[a-z0-9_.-]{3,30}$/.test(username)) return res.status(400).json({ error: 'Name required; username 3-30 letters/numbers' });
    if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
    const pw = hashPw(password);
    const r = await store.update(db => {
      if (db.channels.some(c => c.username === username)) return { error: 'Username already exists' };
      db.channels.push({ username, name: name.slice(0, 80), pw, createdAt: Date.now() });
    });
    if (r && r.error) return res.status(409).json(r);
    res.json({ ok: true });
  }));

  app.put('/api/admin/channels/:username', adminOnly, wrap(async (req, res) => {
    const password = String((req.body || {}).password || '');
    if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
    const pw = hashPw(password);
    const r = await store.update(db => {
      const ch = db.channels.find(c => c.username === req.params.username);
      if (!ch) return { error: 'Not found' };
      ch.pw = pw;
    });
    if (r && r.error) return res.status(404).json(r);
    res.json({ ok: true });
  }));

  app.delete('/api/admin/channels/:username', adminOnly, wrap(async (req, res) => {
    await store.update(db => {
      db.channels = db.channels.filter(c => c.username !== req.params.username);
      db.news = db.news.filter(n => n.channel !== req.params.username);
    });
    res.json({ ok: true });
  }));

  // Service listings, reviews and blood/help forms
  require('./content')(app, { store, adminOnly, wrap, limiter });

  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
  app.use((err, req, res, next) => {
    if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'The upload is too large. Try fewer or smaller photos.' });
    if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid request' });
    console.error(err);
    res.status(500).json({ error: 'Server error. Please try again.' });
  });

  app.locals.storeKind = store.kind;
  app.locals.adminPasswordIsDefault = ADMIN_PASSWORD === 'admin123';
  return app;
};
