/* NagarSaathi - connects service listings, reviews and blood/help forms to the server API.
   Runs after index.html's own script. If /api is not reachable (e.g. the file is opened
   locally without server.js), nothing changes and the site keeps using browser storage. */
(function () {
  const ADMIN_KEY = 'ns_admin_pw';
  const SNAPSHOT_KEY = 'nagarsaathi_local_before_server_v1';
  const ss = {
    get: (k) => { try { return sessionStorage.getItem(k) || ''; } catch { return ''; } },
    set: (k, v) => { try { v ? sessionStorage.setItem(k, v) : sessionStorage.removeItem(k); } catch {} }
  };
  const toast = (m, k) => { try { showToast(m, k || 'success'); } catch { alert(m); } };
  const call = (fn, ...a) => { try { if (typeof window[fn] === 'function') return window[fn](...a); } catch (e) { console.warn(fn, e); } };

  async function api(url, { method = 'GET', body, admin = false, password } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (admin) headers['x-admin-password'] = password || ss.get(ADMIN_KEY);
    const r = await fetch(url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(data.error || 'Could not reach the server'); e.status = r.status; throw e; }
    return data;
  }

  const normalize = (list) => {
    list.forEach(l => { const c = CATEGORIES.find(x => x.key === l.category && x.name !== x.key); if (c) l.category = c.name; });
    return list;
  };
  function rerender() {
    call('renderAll');
    call('renderHomeBloodDonors');
    call('renderHomeHelpRequests');
    if (isAdminUnlocked) call('renderAdminPanel');
  }

  // Load what this visitor may see; the admin gets everything, including pending items.
  async function refresh() {
    let data = null;
    if (isAdminUnlocked && ss.get(ADMIN_KEY)) {
      try { data = await api('/api/admin/data', { admin: true }); }
      catch (e) { if (e.status === 401) { ss.set(ADMIN_KEY, ''); isAdminUnlocked = false; call('syncAdminLockUI'); } }
    }
    if (!data) {
      const [l, w] = await Promise.all([api('/api/listings'), api('/api/welfare')]);
      data = { listings: l, welfare: w };
    }
    listings = normalize(data.listings);
    welfareSubmissions = data.welfare;
    rerender();
  }

  function snapshotLocalData() {
    try {
      if (localStorage.getItem(SNAPSHOT_KEY)) return;
      const l = JSON.parse(localStorage.getItem('nagarsaathi_listings_v1') || '[]').filter(x => x && !x.isDemo);
      const w = JSON.parse(localStorage.getItem('nagarsaathi_welfare_v1') || '[]');
      if (l.length || w.length) localStorage.setItem(SNAPSHOT_KEY, JSON.stringify({ listings: l, welfare: w, at: new Date().toISOString() }));
    } catch {}
  }
  const snapshot = () => { try { return JSON.parse(localStorage.getItem(SNAPSHOT_KEY) || 'null'); } catch { return null; } };

  // Replace a global function; `orig` is whatever was there before (including the activity-log wrapper).
  function replace(name, make) {
    const orig = window[name];
    if (typeof orig === 'function') window[name] = make(orig);
  }

  function installServerMode() {
    // ----- public submissions -----
    replace('handleServiceRegistration', (orig) => async function (e) {
      const before = listings[0] && listings[0].id;
      orig.call(this, e);
      const item = listings[0];
      if (!item || item.id === before) return;              // the form did not validate
      try {
        const saved = await api('/api/listings', { method: 'POST', body: { ...item, city: item.city || activeCity } });
        Object.assign(item, saved);
        saveState();
      } catch (err) {
        listings = listings.filter(l => l !== item); saveState(); rerender();
        toast('Your listing was not saved: ' + err.message, 'error');
      }
    });

    replace('handleWelfareFormSubmit', (orig) => async function (e) {
      const before = welfareSubmissions[0] && welfareSubmissions[0].id;
      orig.call(this, e);
      const item = welfareSubmissions[0];
      if (!item || item.id === before) return;
      try {
        const saved = await api('/api/welfare', { method: 'POST', body: { ...item, city: item.city || activeCity } });
        Object.assign(item, saved);
        saveState(); rerender();
      } catch (err) {
        welfareSubmissions = welfareSubmissions.filter(w => w !== item); saveState(); rerender();
        toast('Your form was not saved: ' + err.message, 'error');
      }
    });

    replace('handleSubmitProfileReview', (orig) => async function (e, listingId) {
      const l = listings.find(x => x.id === listingId);
      const before = l && l.reviews && l.reviews[0] && l.reviews[0].id;
      orig.call(this, e, listingId);
      const review = l && l.reviews && l.reviews[0];
      if (!review || review.id === before) return;
      try { Object.assign(review, await api(`/api/listings/${encodeURIComponent(listingId)}/reviews`, { method: 'POST', body: review })); saveState(); }
      catch (err) { l.reviews.shift(); saveState(); rerender(); toast('Your review was not saved: ' + err.message, 'error'); }
    });

    // ----- admin actions: the server first, then the page's own handler (points, toasts, activity log) -----
    const adminAction = (name, url, method) => replace(name, (orig) => async function (id, ...rest) {
      try { await api(url(id), { method, admin: true }); }
      catch (err) { toast(err.message, 'error'); if (err.status === 401) lockAdmin(); return; }
      return orig.call(this, id, ...rest);
    });
    adminAction('approveListing', (id) => `/api/admin/listings/${encodeURIComponent(id)}/approve`, 'POST');
    adminAction('deleteListing', (id) => `/api/admin/listings/${encodeURIComponent(id)}`, 'DELETE');
    adminAction('approveWelfare', (id) => `/api/admin/welfare/${encodeURIComponent(id)}/approve`, 'POST');
    adminAction('deleteWelfareSubmission', (id) => `/api/admin/welfare/${encodeURIComponent(id)}`, 'DELETE');

    replace('renameCategoryAdmin', (orig) => async function (key, ...rest) {
      const c = CATEGORIES.find(x => x.key === key);
      const from = c && c.name;
      const r = orig.call(this, key, ...rest);
      const to = c && c.name;
      if (from && to && from !== to) {
        try { await api('/api/admin/listings/rename-category', { method: 'POST', admin: true, body: { from, to } }); }
        catch (err) { toast('Category renamed here, but not on the server: ' + err.message, 'error'); }
      }
      return r;
    });

    // ----- admin sign-in uses the server password -----
    window.updateAdminLockHints = function () {
      const lf = document.getElementById('admin-login-form'), sf = document.getElementById('admin-setup-form'), hint = document.getElementById('admin-lock-hint');
      if (lf) lf.classList.remove('hidden');
      if (sf) sf.classList.add('hidden');
      if (hint) hint.textContent = 'Enter the admin password to manage NagarSaathi.';
    };
    window.handleAdminUnlock = async function (e) {
      e.preventDefault();
      const input = document.getElementById('admin-pin-input');
      const pw = input.value.trim();
      if (!pw) return;
      try {
        await api('/api/admin/verify', { method: 'POST', admin: true, password: pw, body: {} });
      } catch (err) {
        call('logAdmin', 'Failed admin login', err.status === 401 ? 'Wrong password' : err.message);
        toast(err.status === 401 ? 'Wrong password.' : err.message, 'error');
        return;
      }
      ss.set(ADMIN_KEY, pw);
      input.value = '';
      isAdminUnlocked = true;
      call('syncAdminLockUI');
      call('logAdmin', 'Admin login', 'Admin panel unlocked');
      await refresh().catch(() => {});
      call('renderAdminPanel');
      toast('Signed in as admin', 'success');
    };
    replace('lockAdmin', (orig) => function () { ss.set(ADMIN_KEY, ''); const r = orig.apply(this, arguments); refresh().catch(() => {}); return r; });
    window.renderSecurityStatus = function () {
      const el = document.getElementById('sec-status');
      if (el) el.textContent = 'The admin password is kept on the server. Change ADMIN_PASSWORD in Vercel (Project settings, Environment Variables) and redeploy.';
    };
    window.changeAdminPassword = function () {
      toast('Change the admin password in Vercel: Project settings, Environment Variables, ADMIN_PASSWORD. Then redeploy.', 'info');
    };
    window.updateAdminLockHints();

    installMigrationCard();
  }

  // ----- one-time move of data saved in this browser before the server existed -----
  function installMigrationCard() {
    const host = document.getElementById('admin-panel-backup');
    if (!host || document.getElementById('ns-migrate-card')) return;
    const snap = snapshot();
    const count = snap ? (snap.listings.length + snap.welfare.length) : 0;
    if (!count) return;
    const card = document.createElement('div');
    card.id = 'ns-migrate-card';
    card.className = 'apna-surface bg-darksurface border border-darkborder rounded-2xl p-5';
    card.innerHTML = `
      <h3 class="apna-text-main text-base font-semibold text-white">Move this browser's data to the server</h3>
      <p class="apna-text-sub text-sm text-slate-400 mt-1">This browser still holds ${snap.listings.length} listing(s) and ${snap.welfare.length} blood or help form(s) saved before the server was set up. Upload them so every visitor sees them. Items already on the server are skipped.</p>
      <button type="button" id="ns-migrate-btn" class="ns-btn ns-btn-primary" style="margin-top:16px">Upload to server</button>
      <p id="ns-migrate-status" class="ns-meta" style="margin-top:8px"></p>`;
    host.prepend(card);
    document.getElementById('ns-migrate-btn').onclick = async () => {
      const btn = document.getElementById('ns-migrate-btn'), status = document.getElementById('ns-migrate-status');
      btn.disabled = true;
      let done = 0, failed = 0;
      for (const l of snap.listings) {
        status.textContent = `Uploading listing ${done + failed + 1} of ${snap.listings.length}`;
        try { await api('/api/admin/import/listing', { method: 'POST', admin: true, body: l }); done++; }
        catch (err) { failed++; console.warn('Listing not uploaded', l.id, err.message); if (err.status === 401) break; }
      }
      let wf = { added: 0, skipped: 0 };
      if (snap.welfare.length) {
        try { wf = await api('/api/admin/import/welfare', { method: 'POST', admin: true, body: { items: snap.welfare } }); }
        catch (err) { failed += snap.welfare.length; }
      }
      status.textContent = `Done: ${done} listing(s) and ${wf.added} form(s) uploaded${failed ? `, ${failed} failed (see the browser console)` : ''}.`;
      if (!failed) { try { localStorage.removeItem(SNAPSHOT_KEY); } catch {} }
      btn.disabled = false;
      refresh().catch(() => {});
    };
  }

  // ----- start -----
  (async function start() {
    let ok = false;
    try { ok = Array.isArray(await api('/api/listings')); } catch {}
    if (!ok) return;
    window.NS_SERVER = true;
    snapshotLocalData();
    installServerMode();
    if (ss.get(ADMIN_KEY)) {
      try { await api('/api/admin/verify', { method: 'POST', admin: true, body: {} }); isAdminUnlocked = true; call('syncAdminLockUI'); }
      catch { ss.set(ADMIN_KEY, ''); }
    }
    await refresh().catch(e => console.warn('Could not load listings from the server:', e.message));
    new MutationObserver(installMigrationCard).observe(document.getElementById('view-admin') || document.body, { childList: true, subtree: true });
  })();
})();
