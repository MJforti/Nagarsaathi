/* NagarSaathi hero: townspeople walk across the tea-garden hills. Now and then one of them
   needs something (a doctor, an electrician, O+ blood), a thread runs from the search box to
   them, and the bubble turns into what NagarSaathi found. Decorative only (aria-hidden). */
(function () {
  const hero = document.querySelector('.ns-hero');
  if (!hero) return;

  const canvas = document.createElement('canvas');
  canvas.className = 'ns-crowd';
  canvas.setAttribute('aria-hidden', 'true');
  const tipLayer = document.createElement('div');
  tipLayer.className = 'ns-crowd-tips';
  tipLayer.setAttribute('aria-hidden', 'true');
  const scene = hero.querySelector('.ns-scene');
  scene.after(canvas, tipLayer);
  const g = canvas.getContext('2d');

  // Needs and what the directory offers for them: real categories and localities, no invented businesses.
  const STORIES = [
    { tag: 'Needs', kind: 'plain', need: 'An electrician near Hijuguri', found: 'Technicians listed nearby' },
    { tag: 'Urgent', kind: 'danger', need: 'O+ blood at Civil Hospital', found: 'O+ donors in Tinsukia' },
    { tag: 'Needs', kind: 'plain', need: 'A doctor open tonight', found: 'Doctors near Thana Chariali' },
    { tag: 'Needs', kind: 'plain', need: 'Movers for Saturday', found: 'Movers and packers listed' },
    { tag: 'Looking for', kind: 'plain', need: 'Work as a driver', found: 'Profile shared with employers' },
    { tag: 'Needs', kind: 'plain', need: 'Pest control at home', found: 'Pest control near GNB Road' },
    { tag: 'Needs', kind: 'plain', need: 'A car to Dibrugarh', found: 'Rent a car and drivers' },
    { tag: 'Needs', kind: 'plain', need: 'A cake for Sunday', found: 'Home bakers in Tinsukia' }
  ];

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let W = 0, H = 0, dpr = 1, mobile = false;
  let seed = 20260611;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

  // ---------- colours (follow the light/dark scene tokens) ----------
  const hex = (h) => { h = h.trim().replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const mix = (a, b, k) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',')})`;
  const SKIN = ['#8d5a3b', '#a86b45', '#6f4630', '#b9805a', '#7b4b32'].map(hex);
  const SHIRT = ['#f1ece2', '#3f6b4a', '#7a2e2a', '#2f4a6b', '#c49a3a', '#5b6b7a', '#e2d6c2', '#8a3f5c'].map(hex);
  const LOWER = ['#2b2f36', '#5b4a3a', '#efe7d8', '#3d3a52', '#6b2f2a', '#8a7a5a'].map(hex);
  const HAIR = hex('#1d1814');
  let T = {};
  function readTheme() {
    const cs = getComputedStyle(document.documentElement);
    const dark = document.documentElement.classList.contains('dark');
    T = {
      dark,
      sky: hex(cs.getPropertyValue('--scene-sky') || '#e8eddf'),
      accent: cs.getPropertyValue('--accent').trim() || '#2f6b3f',
      onAccent: cs.getPropertyValue('--on-accent').trim() || '#fff',
      danger: cs.getPropertyValue('--danger').trim() || '#b42318',
      surface: cs.getPropertyValue('--surface').trim() || '#fdfbf7'
    };
    people.forEach(paint);
  }
  // Farther people fade into the haze; at night everyone sits a little darker.
  function paint(p) {
    const k = (1 - p.depth) * 0.55 + (T.dark ? 0.35 : 0);
    const haze = T.dark ? [22, 28, 25] : T.sky;
    p.c = { skin: mix(p.skin, haze, k), shirt: mix(p.shirt, haze, k), lower: mix(p.lower, haze, k), hair: mix(HAIR, haze, k * 0.8), acc: mix(p.accCol, haze, k) };
  }

  // ---------- people ----------
  const people = [];
  function place(p, anywhere) {
    p.depth = rnd();                         // 0 = far hill, 1 = front
    p.h = mobile ? 26 + p.depth * 30 : 40 + p.depth * 50;   // figure height in px
    p.dir = rnd() < 0.5 ? 1 : -1;
    p.speed = (18 + rnd() * 22) * (0.7 + p.depth * 0.5);   // px per second
    p.x = anywhere ? rnd() * W : (p.dir > 0 ? -40 : W + 40);
    p.phase = rnd() * 6.28; p.v = 1; p.state = 'walk'; p.done = 0;
    p.skin = SKIN[(rnd() * SKIN.length) | 0]; p.shirt = SHIRT[(rnd() * SHIRT.length) | 0]; p.lower = LOWER[(rnd() * LOWER.length) | 0];
    const r = rnd();
    p.acc = r < 0.22 ? 'umbrella' : r < 0.32 ? 'japi' : r < 0.5 ? 'bag' : 'none';
    p.accCol = p.acc === 'umbrella' ? hex(rnd() < 0.5 ? '#2a2a2e' : '#7a2e2a') : p.acc === 'japi' ? hex('#c9a66b') : hex('#6b4f36');
    p.skirt = rnd() < 0.4;                   // mekhela / long skirt
    p.longHair = p.skirt && rnd() < 0.8;
    p.hop = 0;
    if (T.sky) paint(p);
  }
  const groundY = (p) => H - (mobile ? 18 : 26) - (1 - p.depth) * (mobile ? 46 : 120);

  function drawPerson(p, now) {
    const u = p.h / 10, gy = groundY(p) - p.hop;
    const swing = Math.sin(p.phase) * 0.5 * p.v;
    const bob = -Math.abs(Math.sin(p.phase)) * 0.25 * u * p.v;
    g.save();
    g.translate(p.x, gy + bob);
    g.scale(p.dir, 1);
    g.lineCap = 'round'; g.lineJoin = 'round';
    const hipY = -4.6 * u, shY = -7.7 * u;
    // legs
    g.strokeStyle = p.skirt ? p.c.skin : p.c.lower; g.lineWidth = 0.85 * u;
    for (const s of [swing, -swing]) { g.beginPath(); g.moveTo(0, hipY); g.lineTo(Math.sin(s) * 4.6 * u, hipY + Math.cos(s) * 4.6 * u); g.stroke(); }
    // back arm
    g.strokeStyle = p.c.shirt; g.lineWidth = 0.7 * u;
    if (p.acc !== 'umbrella') { g.beginPath(); g.moveTo(0, shY); g.lineTo(Math.sin(swing * 0.8) * 3 * u, shY + Math.cos(swing * 0.8) * 3 * u); g.stroke(); }
    // lower body
    if (p.skirt) {
      g.fillStyle = p.c.lower; g.beginPath();
      g.moveTo(-1.1 * u, hipY - 0.6 * u); g.lineTo(1.1 * u, hipY - 0.6 * u); g.lineTo(1.6 * u, -1.1 * u); g.lineTo(-1.6 * u, -1.1 * u); g.closePath(); g.fill();
    }
    // torso
    g.fillStyle = p.c.shirt; g.beginPath(); g.roundRect(-1.15 * u, shY - 0.5 * u, 2.3 * u, 3.8 * u, 0.9 * u); g.fill();
    // bag
    if (p.acc === 'bag') { g.fillStyle = p.c.acc; g.beginPath(); g.roundRect(-1.9 * u, hipY - 1.6 * u, 1.3 * u, 1.6 * u, 0.3 * u); g.fill(); }
    // head
    const hy = -9.05 * u;
    g.fillStyle = p.c.skin; g.beginPath(); g.arc(0.15 * u, hy, 0.95 * u, 0, 6.283); g.fill();
    g.fillStyle = p.c.hair; g.beginPath(); g.arc(0.05 * u, hy - 0.15 * u, 0.98 * u, Math.PI * 1.05, Math.PI * 2.05); g.fill();
    if (p.longHair) { g.beginPath(); g.arc(-0.85 * u, hy + 0.2 * u, 0.55 * u, 0, 6.283); g.fill(); }
    // front arm (or the one holding the umbrella)
    g.strokeStyle = p.c.shirt; g.lineWidth = 0.7 * u;
    if (p.acc === 'umbrella') {
      g.beginPath(); g.moveTo(0, shY); g.lineTo(1.1 * u, shY - 1.6 * u); g.stroke();
      g.strokeStyle = p.c.acc; g.lineWidth = 0.22 * u; g.beginPath(); g.moveTo(1.1 * u, shY - 1.2 * u); g.lineTo(1.1 * u, hy - 2.6 * u); g.stroke();
      g.fillStyle = p.c.acc; g.beginPath(); g.arc(1.1 * u, hy - 1.4 * u, 2.7 * u, Math.PI, 0); g.closePath(); g.fill();
    } else {
      g.beginPath(); g.moveTo(0, shY); g.lineTo(Math.sin(-swing * 0.8) * 3 * u, shY + Math.cos(-swing * 0.8) * 3 * u); g.stroke();
    }
    if (p.acc === 'japi') {   // the Assamese japi: a wide, shallow conical hat
      g.fillStyle = p.c.acc; g.beginPath(); g.moveTo(-1.9 * u, hy - 0.5 * u); g.lineTo(0.1 * u, hy - 1.9 * u); g.lineTo(2.1 * u, hy - 0.5 * u); g.closePath(); g.fill();
    }
    g.restore();
    // check mark once NagarSaathi found what they needed
    if (p.done > now) {
      const k = Math.min(1, (p.done - now) / 0.4);
      const cx = p.x + 1.6 * u * p.dir, cy = gy + bob - 10.4 * u, r = 6.5;
      g.save(); g.globalAlpha = k; g.fillStyle = T.accent; g.beginPath(); g.arc(cx, cy, r, 0, 6.283); g.fill();
      g.strokeStyle = T.onAccent; g.lineWidth = 1.8; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(cx - 3, cy); g.lineTo(cx - 0.8, cy + 2.3); g.lineTo(cx + 3.2, cy - 2.2); g.stroke(); g.restore();
    }
  }
  const headPos = (p) => [p.x, groundY(p) - p.hop - p.h * 0.93];

  // ---------- reaches ----------
  const slots = [0, 1].map(() => {
    const el = document.createElement('div');
    el.className = 'ns-crowd-tip';
    el.innerHTML = '<div class="ns-crowd-bubble"></div>';
    tipLayer.appendChild(el);
    return { el, box: el.firstChild, p: null };
  });
  let storyIx = 0, nextAt = 1.2;
  const relRect = (el) => { if (!el) return null; const a = el.getBoundingClientRect(), b = hero.getBoundingClientRect(); return { l: a.left - b.left, t: a.top - b.top, r: a.right - b.left, b: a.bottom - b.top }; };
  function blocked(x, y) {
    // keep bubbles clear of the search box, the buttons and the emergency card
    const pad = 12, bw = 280, bh = 46;
    return ['.ns-search', '.ns-hero-actions', '.ns-sos'].some(sel => {
      const r = relRect(hero.querySelector(sel));
      return r && x + bw / 2 > r.l - pad && x - bw / 2 < r.r + pad && y > r.t - pad && y - bh < r.b + pad;
    });
  }
  function pick() {
    const busy = slots.filter(s => s.p).map(s => s.p.x);
    const ok = people.filter(p => {
      if (p.state !== 'walk' || p.depth < 0.45) return false;
      const ahead = p.x + p.dir * p.speed * 3;
      if (p.x < 160 || p.x > W - 160 || ahead < 140 || ahead > W - 140) return false;
      if (busy.some(b => Math.abs(b - p.x) < 320)) return false;
      const [hx, hy] = headPos(p);
      return !blocked(hx, hy - 18) && !blocked(ahead, hy - 18);
    });
    return ok.length ? ok[(rnd() * ok.length) | 0] : null;
  }
  const setBubble = (s, kind, tag, text, icon) => {
    s.box.className = 'ns-crowd-bubble';
    s.box.innerHTML = `<span class="ns-crowd-tag ns-crowd-${kind}">${tag}</span><span>${text}</span>${icon ? '<i class="fa-solid fa-phone" aria-hidden="true"></i>' : ''}`;
  };
  const show = (s, on) => s.el.classList.toggle('is-on', on);
  function startReach(now) {
    const s = slots.find(x => !x.p); if (!s) { nextAt = now + 0.5; return; }
    const p = pick(); if (!p) { nextAt = now + 0.6; return; }
    s.p = p; s.d = STORIES[storyIx++ % STORIES.length]; s.t0 = now; s.st = 0;
    p.state = 'locked'; nextAt = now + 3.4;
  }

  function drawThread(s, a, now) {
    if (mobile) return;
    const from = relRect(hero.querySelector('.ns-search'));
    if (!from) return;
    const p = s.p, [hx, hy0] = headPos(p), hy = hy0 - 4;
    const P0 = [from.l + 28, from.b], P1 = [(P0[0] + hx) / 2, Math.max(P0[1], hy) + 40];
    const B = (t) => { const v = 1 - t; return [v * v * P0[0] + 2 * v * t * P1[0] + t * t * hx, v * v * P0[1] + 2 * v * t * P1[1] + t * t * hy]; };
    const seg = (t0, t1) => { g.beginPath(); for (let i = 0; i <= 30; i++) { const q = B(t0 + (t1 - t0) * i / 30); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); } g.stroke(); };
    g.save(); g.strokeStyle = T.accent; g.lineCap = 'round';
    if (a >= 1.2 && a < 4.6) {      // dashed thread while searching
      g.globalAlpha = 0.45 * Math.min(1, (4.6 - a) / 0.5); g.lineWidth = 1.3; g.setLineDash([3, 6]); g.lineDashOffset = -now * 20;
      seg(0, Math.min(1, (a - 1.2) / 0.7));
    }
    if (a >= 2.0 && a < 2.9) {      // a pin travels to the person
      const t = ease((a - 2.0) / 0.9), q = B(t);
      g.setLineDash([]); g.globalAlpha = 0.8; g.lineWidth = 2.2; seg(Math.max(0, t - 0.18), t);
      g.globalAlpha = 1; g.fillStyle = T.accent; g.beginPath(); g.arc(q[0], q[1] - 7, 5.5, Math.PI * 0.85, Math.PI * 2.15); g.lineTo(q[0], q[1]); g.closePath(); g.fill();
      g.fillStyle = T.surface; g.beginPath(); g.arc(q[0], q[1] - 7, 2.1, 0, 6.283); g.fill();
    }
    if (a >= 2.9 && a < 3.6) {      // it lands
      const k = (a - 2.9) / 0.7; g.setLineDash([]); g.globalAlpha = 1 - k; g.lineWidth = 2;
      g.beginPath(); g.arc(hx, hy0, p.h * 0.12 + k * p.h * 0.3, 0, 6.283); g.stroke();
    }
    g.restore();
  }

  // ---------- loop ----------
  function tick(now, dt, draw) {
    for (const p of people) {
      const tv = p.state === 'walk' ? 1 : p.state === 'locked' ? 0.35 : 0;
      p.v += (tv - p.v) * Math.min(1, dt * 4);
      p.x += p.dir * p.speed * p.v * dt;
      p.phase += dt * (3 + p.speed * 0.06) * p.v;
      if (p.state === 'walk' && (p.x < -60 || p.x > W + 60)) place(p, false);
    }
    if (now >= nextAt) startReach(now);
    if (draw) {
      g.clearRect(0, 0, W, H);
      people.sort((a, b) => a.depth - b.depth);
    }
    for (const s of slots) {
      if (!s.p) continue;
      const a = now - s.t0, p = s.p, d = s.d;
      if (s.st < 1 && a >= 0.5) { s.st = 1; setBubble(s, d.kind, d.tag, d.need, false); show(s, true); }
      if (s.st < 2 && a >= 2.9) {
        s.st = 2; s.el.classList.add('is-flip');
        setTimeout(() => { setBubble(s, 'found', 'Found', d.found, true); s.el.classList.remove('is-flip'); }, 140);
        p.hopT = now;
      }
      if (s.st < 3 && a >= 5.6) { s.st = 3; show(s, false); p.state = 'walk'; p.done = now + 6; }
      if (a >= 6.0) { s.p = null; continue; }
      if (p.hopT) { const k = (now - p.hopT) / 0.5; p.hop = k < 1 ? Math.sin(k * Math.PI) * p.h * 0.12 : 0; if (k >= 1) p.hopT = 0; }
      if (draw) {
        const [hx, hy] = headPos(p);
        s.el.style.transform = `translate(${hx.toFixed(1)}px, ${(hy - 16).toFixed(1)}px)`;
        drawThread(s, a, now);
      }
    }
    if (draw) for (const p of people) drawPerson(p, now);
  }

  function size() {
    const r = hero.getBoundingClientRect();
    W = r.width; H = r.height;
    const wasMobile = mobile; mobile = W < 1024;
    if (wasMobile !== mobile) people.forEach(p => place(p, true));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const want = mobile ? 9 : 18;
    while (people.length < want) { const p = {}; place(p, true); people.push(p); }
    people.length = want;
  }

  size(); readTheme();
  new ResizeObserver(() => { size(); if (!running) tick(clock, 0, true); }).observe(hero);
  new MutationObserver(() => { readTheme(); if (!running) tick(clock, 0, true); }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  let clock = 0, last = 0, raf = 0, running = false, visible = true;
  function frame(ms) {
    const dt = Math.min(0.1, Math.max(0, (ms - last) / 1000)); last = ms; clock += dt;
    tick(clock, dt, true);
    raf = requestAnimationFrame(frame);
  }
  function update() {
    const want = visible && !document.hidden && !reduce.matches && !hero.closest('.hidden');
    if (want && !running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
    if (!want && running) { running = false; cancelAnimationFrame(raf); }
  }
  // Reduced motion: settle on one still frame with a person and their answer.
  function still() {
    let t = 0;
    for (let i = 0; i < 600; i++) { t = i / 30; tick(t, 1 / 30, false); if (slots.some(s => s.p && s.st >= 2)) break; }
    clock = t; tick(t, 0, true);
  }
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; update(); }).observe(hero);
  document.addEventListener('visibilitychange', update);
  reduce.addEventListener('change', () => { update(); if (reduce.matches) still(); });
  new MutationObserver(update).observe(document.getElementById('view-home') || hero, { attributes: true, attributeFilter: ['class'] });
  if (reduce.matches) still(); else update();
})();
