/* NagarSaathi - News Channel add-on (works with server.js). */
(function () {
  const $ = (sel, root = document) => root.querySelector(sel);
  const el = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    kids.forEach(k => n.append(k));
    return n;
  };
  const api = async (url, opts = {}, headers = {}) => {
    const r = await fetch(url, {
      method: opts.method || 'GET',
      headers: Object.assign({ 'Content-Type': 'application/json' }, headers),
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || 'Request failed');
    return data;
  };
  const toast = (msg, kind) => { try { showToast(msg, kind || 'success'); } catch { alert(msg); } };

  // ---------- 1. Load shared news from the server into the site ----------
  // The channel login only appears when the news API answers (it is absent on a static deploy).
  let serverOk = false;
  async function loadNews() {
    try {
      const list = await api('/api/news');
      if (!Array.isArray(list)) throw new Error('No news API');
      newsItems = list;           // global used by the existing site
      renderAll();
      if (!serverOk) { serverOk = true; fab.hidden = false; buildAdminCard(); }
    } catch (e) { console.warn('News server not reachable:', e.message); }
  }

  // ---------- 2. News channel login + upload modal ----------
  const css = el('style', { textContent: `
    .nc-fab{position:fixed;left:16px;bottom:16px;z-index:60;background:var(--surface);color:var(--text);border:1px solid var(--line-strong);border-radius:10px;height:36px;padding:0 12px;font:500 13px Figtree,sans-serif;box-shadow:var(--shadow-lg);cursor:pointer}.nc-fab:hover{background:var(--raised)}.nc-fab[hidden],.ns-chip-btn[hidden]{display:none}
    .nc-overlay{position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:100;display:none;align-items:center;justify-content:center;padding:12px}
    .nc-box{background:var(--surface);color:var(--text);width:100%;max-width:460px;max-height:92vh;overflow:auto;border-radius:16px;padding:18px;font:14px Figtree,sans-serif}
    .nc-box h3{margin:0 0 4px;font-size:18px;font-weight:500} .nc-box p.sub{margin:0 0 12px;color:var(--text-2);font-size:13px}
    .nc-box input,.nc-box textarea{width:100%;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:10px;padding:9px 10px;margin:4px 0 10px;font:14px sans-serif;color:#0f172a;background:#fff}
    .nc-box label{font-size:13px;font-weight:500;color:var(--text-2)}
    .nc-btn{background:var(--accent);color:var(--on-accent);border:0;border-radius:10px;padding:10px 16px;font:500 14px Figtree,sans-serif;cursor:pointer}
    .nc-btn.alt{background:var(--raised);color:var(--text)} .nc-btn.red{background:var(--danger);color:#fff}
    .nc-row{display:flex;gap:8px;align-items:center;justify-content:space-between;border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;margin-top:8px;font-size:12px}
    .nc-admin{grid-column:1/-1;background:var(--surface);color:var(--text);border:1px solid var(--line-strong);border-radius:16px;padding:16px;font:14px Figtree,sans-serif}
    .nc-admin input{border:1px solid #cbd5e1;border-radius:8px;padding:8px;margin:3px 4px 3px 0;color:#0f172a;background:#fff}
  `});
  document.head.append(css);

  const overlay = el('div', { className: 'nc-overlay' });
  const box = el('div', { className: 'nc-box' });
  overlay.append(box);
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.style.display = 'none'; });
  document.body.append(overlay);
  // Sits in the footer account row next to "Email login" and "Admin"; floats only if that row is missing.
  const footerRow = document.querySelector('.ns-footer-account');
  const fab = el('button', { className: footerRow ? 'ns-chip-btn' : 'nc-fab', type: 'button', onclick: openChannel, hidden: true });
  fab.innerHTML = '<i class="fa-solid fa-newspaper ns-i" aria-hidden="true"></i> News channel login';
  footerRow ? footerRow.prepend(fab) : document.body.append(fab);

  const session = () => JSON.parse(sessionStorage.getItem('nc_session') || 'null');
  const auth = () => ({ Authorization: 'Bearer ' + session().token });

  function field(label, id, type = 'text', ph = '') {
    return [el('label', { textContent: label, htmlFor: id }), el('input', { id, type, placeholder: ph })];
  }

  function openChannel() {
    overlay.style.display = 'flex';
    session() ? renderDashboard() : renderLogin();
  }

  function renderLogin() {
    box.replaceChildren(
      el('h3', { textContent: 'News channel login' }),
      el('p', { className: 'sub', textContent: 'Use the username and password given to your channel by NagarSaathi admin.' }),
      ...field('Username', 'nc-user'), ...field('Password', 'nc-pass', 'password'),
      el('div', { style: 'display:flex;gap:8px' },
        el('button', { className: 'nc-btn', textContent: 'Login', onclick: async () => {
          try {
            const r = await api('/api/channel/login', { method: 'POST', body: { username: $('#nc-user').value, password: $('#nc-pass').value } });
            sessionStorage.setItem('nc_session', JSON.stringify(r)); renderDashboard();
          } catch (e) { toast(e.message, 'error'); }
        } }),
        el('button', { className: 'nc-btn alt', textContent: 'Close', onclick: () => overlay.style.display = 'none' })));
  }

  async function renderDashboard() {
    const me = session();
    const list = el('div');
    box.replaceChildren(
      el('h3', { textContent: me.name }),
      el('p', { className: 'sub', textContent: 'Add a news link. It appears on the NagarSaathi homepage and News page.' }),
      ...field('News headline', 'nc-title', 'text', 'e.g. New bridge opens in Tinsukia'),
      ...field('News link (URL)', 'nc-url', 'url', 'https://...'),
      el('label', { textContent: 'Short summary (optional)', htmlFor: 'nc-sum' }), el('textarea', { id: 'nc-sum', rows: 2 }),
      ...field('City (optional, e.g. Tinsukia)', 'nc-city'),
      el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' },
        el('button', { className: 'nc-btn', textContent: 'Publish news', onclick: async () => {
          try {
            await api('/api/news', { method: 'POST', body: { title: $('#nc-title').value, url: $('#nc-url').value, summary: $('#nc-sum').value, city: $('#nc-city').value } }, auth());
            toast('News published'); renderDashboard(); loadNews();
          } catch (e) { toast(e.message, 'error'); if (/log in/i.test(e.message)) { sessionStorage.removeItem('nc_session'); renderLogin(); } }
        } }),
        el('button', { className: 'nc-btn alt', textContent: 'Logout', onclick: () => { sessionStorage.removeItem('nc_session'); renderLogin(); } }),
        el('button', { className: 'nc-btn alt', textContent: 'Close', onclick: () => overlay.style.display = 'none' })),
      el('h3', { textContent: 'Your published news', style: 'margin-top:16px;font-size:14px' }), list);
    try {
      const mine = await api('/api/channel/news', {}, auth());
      if (!mine.length) list.append(el('p', { className: 'sub', textContent: 'Nothing published yet.' }));
      mine.forEach(n => {
        const t = el('span'); t.innerHTML = n.title;              // server already escaped
        list.append(el('div', { className: 'nc-row' }, t,
          el('button', { className: 'nc-btn red', textContent: 'Delete', onclick: async () => {
            if (!confirm('Delete this news?')) return;
            try { await api('/api/news/' + n.id, { method: 'DELETE' }, auth()); renderDashboard(); loadNews(); }
            catch (e) { toast(e.message, 'error'); }
          } })));
      });
    } catch (e) { sessionStorage.removeItem('nc_session'); renderLogin(); }
  }

  // ---------- 3. Admin: create / reset / delete channel accounts ----------
  function buildAdminCard() {
    const host = $('#admin-panel-news');
    if (!serverOk || !host || $('#nc-admin-card')) return;
    const pw = el('input', { type: 'password', placeholder: 'Admin password (not needed if you are signed in)', id: 'nc-admin-pw' });
    const listBox = el('div');
    const H = () => { let saved = ''; try { saved = sessionStorage.getItem('ns_admin_pw') || ''; } catch {} return { 'x-admin-password': $('#nc-admin-pw').value || saved }; };
    async function refresh() {
      try {
        const chs = await api('/api/admin/channels', {}, H());
        listBox.replaceChildren(...(chs.length ? chs.map(c => el('div', { className: 'nc-row' },
          el('span', { textContent: `${c.name}  (@${c.username}) · ${c.posts} posts` }),
          el('span', {},
            el('button', { className: 'nc-btn alt', textContent: 'Reset password', onclick: async () => {
              const np = prompt('New password for @' + c.username + ' (min 8 characters):'); if (!np) return;
              try { await api('/api/admin/channels/' + c.username, { method: 'PUT', body: { password: np } }, H()); toast('Password changed'); } catch (e) { toast(e.message, 'error'); }
            } }), ' ',
            el('button', { className: 'nc-btn red', textContent: 'Delete', onclick: async () => {
              if (!confirm('Delete channel and all its news?')) return;
              try { await api('/api/admin/channels/' + c.username, { method: 'DELETE' }, H()); refresh(); loadNews(); } catch (e) { toast(e.message, 'error'); }
            } }))))
          : [el('p', { textContent: 'No channels yet.', style: 'font-size:12px;color:#475569' })]));
      } catch (e) { listBox.replaceChildren(el('p', { textContent: e.message, style: 'color:#dc2626;font-size:12px' })); }
    }
    const nName = el('input', { placeholder: 'Channel name' }), nUser = el('input', { placeholder: 'Username' }), nPass = el('input', { placeholder: 'Password (8+ chars)' });
    const card = el('div', { className: 'nc-admin', id: 'nc-admin-card' },
      el('h3', { textContent: 'News channel accounts', style: 'margin:0 0 4px;font-weight:500' }),
      el('p', { textContent: 'Create a username and password for each news channel. Give them these details; they log in with the “News channel login” button.', style: 'margin:0 0 8px;font-size:12px;color:#475569' }),
      pw, el('button', { className: 'nc-btn alt', textContent: 'Load channels', onclick: refresh }),
      el('div', { style: 'margin-top:8px' }, nName, nUser, nPass,
        el('button', { className: 'nc-btn', textContent: 'Create channel', onclick: async () => {
          try { await api('/api/admin/channels', { method: 'POST', body: { name: nName.value, username: nUser.value, password: nPass.value } }, H());
            toast('Channel created'); nName.value = nUser.value = nPass.value = ''; refresh(); } catch (e) { toast(e.message, 'error'); }
        } })), listBox);
    host.prepend(card);
  }
  loadNews();
  new MutationObserver(buildAdminCard).observe(document.body, { childList: true, subtree: true });
})();
