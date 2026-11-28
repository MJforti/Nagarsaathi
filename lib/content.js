// Service listings, listing reviews and blood/help forms.
// Public visitors can submit; only the admin (x-admin-password) sees everything and approves.
const crypto = require('crypto');

// The site inserts these values into HTML without escaping, so strip markup on the way in.
// "&" is left alone so names like "Sharma & Sons" stay readable; on its own it cannot open a tag.
const clean = (v, max = 300) => String(v == null ? '' : v).replace(/[<>"'`]/g, c => ({ '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[c])).trim().slice(0, max);
const cleanList = (v, max = 20) => (Array.isArray(v) ? v : (v ? [v] : [])).slice(0, max).map(x => clean(x, 120)).filter(Boolean);
const httpUrl = (u) => { try { const x = new URL(String(u)); return ['http:', 'https:'].includes(x.protocol) ? clean(x.href, 600) : ''; } catch { return ''; } };
const newId = (p) => p + '-' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
const today = () => new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });

const TEXT_FIELDS = { city: 60, name: 120, category: 80, subCategory: 120, schoolEstablishedDate: 40, cameraWorkType: 80, driverDayAmount: 40,
  astrologerClientVisit: 40, courierClientPickup: 40, providerName: 120, templeOpenTime: 20, templeCloseTime: 20, templeDayClosed: 40,
  templeBreakStart: 20, templeBreakEnd: 20, locality: 160, phone: 40, bio: 2000, contributorHandle: 60, playhouseAvailable: 40 };
const LIST_FIELDS = ['schoolClasses', 'cameraServices'];

const PHOTO_RE = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/;
const PHOTO_NAME_RE = /^[a-z0-9-]+\.(jpg|png|webp)$/;
const EXT = { jpeg: 'jpg', jpg: 'jpg', png: 'png', webp: 'webp' };
const TYPE = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

function cleanListing(body) {
  const out = {};
  for (const [k, max] of Object.entries(TEXT_FIELDS)) out[k] = clean(body[k], max);
  for (const k of LIST_FIELDS) out[k] = cleanList(body[k]);
  if (typeof body.schoolClasses === 'string') out.schoolClasses = clean(body.schoolClasses, 200);
  out.mapLink = body.mapLink ? httpUrl(body.mapLink) : '';
  return out;
}

const cleanReview = (r) => ({
  id: clean(r.id, 60) || newId('rev'),
  userName: clean(r.userName, 80),
  userEmail: clean(r.userEmail, 120),
  rating: Math.min(5, Math.max(1, Math.round(Number(r.rating) || 5))),
  comment: clean(r.comment, 600),
  date: clean(r.date, 30) || today()
});

const WELFARE_TYPES = { donate_blood: 'Blood Donor', need_blood: 'Urgent Blood Request', need_help: 'Help Request' };
const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];
function cleanWelfare(b) {
  const type = WELFARE_TYPES[b.type] ? b.type : null;
  if (!type) return { error: 'Unknown form type' };
  const w = {
    city: clean(b.city, 60) || 'Tinsukia',
    type,
    typeLabel: WELFARE_TYPES[type],
    name: clean(b.name, 120),
    phone: clean(b.phone, 40),
    bloodGroup: type === 'need_help' ? '' : (BLOOD_GROUPS.includes(b.bloodGroup) ? b.bloodGroup : ''),
    extra: clean(b.extra, 200),
    consent: b.consent === true,
    address: clean(b.address, 200),
    notes: clean(b.notes, 1000)
  };
  if (w.name.length < 2) return { error: 'Please enter a name' };
  if (!/[0-9]{6,}/.test(w.phone.replace(/\D/g, ''))) return { error: 'Please enter a valid phone number' };
  if (type !== 'need_help' && !w.bloodGroup) return { error: 'Please choose a blood group' };
  if (type !== 'need_blood' && !w.consent) return { error: 'Please tick the consent box' };
  return w;
}

// What the public site may see.
const publicListing = (l) => ({ ...l, contributorPhone: undefined, reviews: (l.reviews || []).map(({ userEmail, ...r }) => r) });
const publicWelfare = (w) => (w.type === 'donate_blood' && w.consent && w.approved !== false) || (w.type === 'need_help' && w.approved);

module.exports = function mountContent(app, { store, adminOnly, wrap, limiter }) {
  const submitLimited = limiter(20, 3600 * 1000);   // 20 public submissions per hour per IP
  const tooMany = (req, res) => { if (submitLimited(req.ip)) { res.status(429).json({ error: 'Too many submissions. Please try again later.' }); return true; } return false; };

  async function storePhotos(listingId, photos, { required, maxBytes }) {
    const list = Array.isArray(photos) ? photos.slice(0, 5) : [];
    if (list.length < required) return { error: `Please add at least ${required} photos` };
    const saved = [];
    for (let i = 0; i < list.length; i++) {
      const src = String(list[i] || '');
      if (/^\/api\/photos\/[a-z0-9-]+\.(jpg|png|webp)$/.test(src)) { saved.push(src); continue; }
      const m = src.match(PHOTO_RE);
      if (!m) return { error: 'Photos must be JPEG, PNG or WebP images' };
      const buf = Buffer.from(m[2], 'base64');
      if (buf.length > maxBytes) return { error: 'One of the photos is too large' };
      const ext = EXT[m[1]];
      const name = `${listingId}-${i + 1}.${ext}`;
      await store.savePhoto(name, buf, TYPE[ext]);
      saved.push(`/api/photos/${name}`);
    }
    return { photos: saved };
  }
  const photoNames = (l) => (l.photos || []).map(p => String(p).split('/').pop()).filter(n => PHOTO_NAME_RE.test(n));

  // ---------- public ----------
  app.get('/api/listings', wrap(async (req, res) => {
    const db = await store.read();
    res.json(db.listings.filter(l => l.status === 'approved').map(publicListing));
  }));

  app.post('/api/listings', wrap(async (req, res) => {
    if (tooMany(req, res)) return;
    const body = req.body || {};
    const item = cleanListing(body);
    if (item.name.length < 2) return res.status(400).json({ error: 'Please enter the name' });
    if (!item.category) return res.status(400).json({ error: 'Please choose a category' });
    if (!/[0-9]{6,}/.test(item.phone.replace(/\D/g, ''))) return res.status(400).json({ error: 'Please enter a valid phone number' });
    const id = newId('lst');
    const ph = await storePhotos(id, body.photos, { required: 2, maxBytes: 1.5 * 1024 * 1024 });
    if (ph.error) return res.status(400).json(ph);
    const listing = { id, ...item, photos: ph.photos, reviews: [], status: 'pending', createdAt: Date.now() };
    await store.update(db => { db.listings.unshift(listing); });
    res.json(listing);
  }));

  app.post('/api/listings/:id/reviews', wrap(async (req, res) => {
    if (tooMany(req, res)) return;
    const review = cleanReview({ ...(req.body || {}), id: '' });
    if (!review.userName) return res.status(400).json({ error: 'Please sign in before reviewing' });
    const r = await store.update(db => {
      const l = db.listings.find(x => x.id === req.params.id && x.status === 'approved');
      if (!l) return { error: 'Listing not found' };
      l.reviews = [review, ...(l.reviews || [])].slice(0, 200);
    });
    if (r && r.error) return res.status(404).json(r);
    const { userEmail, ...pub } = review;
    res.json(pub);
  }));

  app.get('/api/welfare', wrap(async (req, res) => {
    const db = await store.read();
    res.json(db.welfare.filter(publicWelfare));
  }));

  app.post('/api/welfare', wrap(async (req, res) => {
    if (tooMany(req, res)) return;
    const w = cleanWelfare(req.body || {});
    if (w.error) return res.status(400).json(w);
    const item = { id: newId('wf'), ...w, approved: w.type === 'donate_blood', date: today(), createdAt: Date.now() };
    await store.update(db => { db.welfare.unshift(item); });
    res.json(item);
  }));

  app.get('/api/photos/:name', wrap(async (req, res) => {
    if (!PHOTO_NAME_RE.test(req.params.name)) return res.status(404).end();
    const p = await store.readPhoto(req.params.name);
    if (!p) return res.status(404).end();
    res.set('Content-Type', TYPE[req.params.name.split('.').pop()]);
    res.set('Cache-Control', 'public, max-age=31536000, immutable');
    p.stream.pipe(res);
  }));

  // ---------- admin ----------
  app.post('/api/admin/verify', adminOnly, (req, res) => res.json({ ok: true }));

  app.get('/api/admin/data', adminOnly, wrap(async (req, res) => {
    const db = await store.read();
    res.json({ listings: db.listings, welfare: db.welfare });
  }));

  const setListing = (fn) => wrap(async (req, res) => {
    const r = await store.update(db => {
      const l = db.listings.find(x => x.id === req.params.id);
      if (!l) return { error: 'Listing not found' };
      return fn(l, db, req) || { ok: true, listing: l };
    });
    if (r && r.error) return res.status(404).json(r);
    res.json(r);
  });
  app.post('/api/admin/listings/:id/approve', adminOnly, setListing(l => { l.status = 'approved'; l.approvedAt = Date.now(); }));

  app.delete('/api/admin/listings/:id', adminOnly, wrap(async (req, res) => {
    let removed = null;
    await store.update(db => {
      removed = db.listings.find(x => x.id === req.params.id) || null;
      db.listings = db.listings.filter(x => x.id !== req.params.id);
    });
    if (removed) await store.deletePhotos(photoNames(removed));
    res.json({ ok: true });
  }));

  app.post('/api/admin/listings/rename-category', adminOnly, wrap(async (req, res) => {
    const from = clean((req.body || {}).from, 80), to = clean((req.body || {}).to, 80);
    if (!from || !to) return res.status(400).json({ error: 'Both names are required' });
    let changed = 0;
    await store.update(db => { db.listings.forEach(l => { if (l.category === from) { l.category = to; changed++; } }); });
    res.json({ ok: true, changed });
  }));

  app.post('/api/admin/welfare/:id/approve', adminOnly, wrap(async (req, res) => {
    const r = await store.update(db => {
      const w = db.welfare.find(x => x.id === req.params.id);
      if (!w) return { error: 'Record not found' };
      w.approved = true;
    });
    if (r && r.error) return res.status(404).json(r);
    res.json({ ok: true });
  }));

  app.delete('/api/admin/welfare/:id', adminOnly, wrap(async (req, res) => {
    await store.update(db => { db.welfare = db.welfare.filter(x => x.id !== req.params.id); });
    res.json({ ok: true });
  }));

  // Move data saved in one browser (before the backend existed) onto the server. Skips ids it already has.
  app.post('/api/admin/import/listing', adminOnly, wrap(async (req, res) => {
    const body = req.body || {};
    const id = /^[A-Za-z0-9_-]{3,60}$/.test(String(body.id || '')) ? String(body.id) : newId('lst');
    const db0 = await store.read();
    if (db0.listings.some(l => l.id === id)) return res.json({ ok: true, skipped: true });
    const item = cleanListing(body);
    if (item.name.length < 2) return res.status(400).json({ error: 'Listing has no name' });
    const ph = await storePhotos(id.toLowerCase().replace(/[^a-z0-9-]/g, '-'), body.photos, { required: 0, maxBytes: 3 * 1024 * 1024 });
    if (ph.error) return res.status(400).json(ph);
    const listing = { id, ...item, photos: ph.photos, reviews: (Array.isArray(body.reviews) ? body.reviews : []).slice(0, 200).map(cleanReview),
      status: body.status === 'approved' ? 'approved' : 'pending', createdAt: Date.now() };
    await store.update(db => { if (!db.listings.some(l => l.id === id)) db.listings.push(listing); });
    res.json({ ok: true });
  }));

  app.post('/api/admin/import/welfare', adminOnly, wrap(async (req, res) => {
    const items = Array.isArray((req.body || {}).items) ? req.body.items.slice(0, 500) : [];
    let added = 0, skipped = 0;
    await store.update(db => {
      for (const b of items) {
        const id = /^[A-Za-z0-9_-]{3,60}$/.test(String(b.id || '')) ? String(b.id) : newId('wf');
        if (db.welfare.some(w => w.id === id)) { skipped++; continue; }
        const w = cleanWelfare({ ...b, consent: b.consent === true || b.type === 'need_blood' });
        if (w.error) { skipped++; continue; }
        db.welfare.push({ id, ...w, approved: b.approved === true || (b.type === 'donate_blood' && b.approved !== false), date: clean(b.date, 30) || today(), createdAt: Date.now() });
        added++;
      }
    });
    res.json({ ok: true, added, skipped });
  }));
};
