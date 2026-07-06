// ----------------------------- EXPLORA · web-app jugador -----------------------------
const app = document.getElementById('app');
const nav = document.getElementById('nav');

const store = {
  get token() { return localStorage.getItem('explora_token'); },
  set token(v) { v ? localStorage.setItem('explora_token', v) : localStorage.removeItem('explora_token'); },
  get user() { try { return JSON.parse(localStorage.getItem('explora_user')); } catch { return null; } },
  set user(v) { v ? localStorage.setItem('explora_user', JSON.stringify(v)) : localStorage.removeItem('explora_user'); },
};

async function api(path, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (store.token) headers.Authorization = `Bearer ${store.token}`;
  const res = await fetch(`/api/${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) { store.token = null; store.user = null; }
  return { ok: res.ok, status: res.status, data };
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.innerHTML = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}

function go(hash) { location.hash = hash; }

const KIND = {
  historia: '📜 Història', curiositat: '💡 Curiositat', llegenda: '🐉 Llegenda',
  repte: '❓ Repte', missio: '🧩 Missió',
};

// ----------------------------- contingut audiovisual (fotos · 360 · vídeo) -----------------------------
function mediaBlock(p) {
  const photos = String(p.photos || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  let html = '';

  if (p.panorama_url) {
    html += `<div class="panorama" data-pano>
      <img class="pano-track" src="${esc(p.panorama_url)}" alt="Vista 360 de ${esc(p.name)}" draggable="false" />
      <div class="pano-badge">360° <span class="spin">⟳</span></div>
      <div class="pano-hint">🔄 Arrossega per mirar al voltant</div>
    </div>`;
  }

  if (photos.length) {
    html += `<div class="gallery">${photos.map((src) => `<img src="${esc(src)}" loading="lazy" alt="${esc(p.name)}" />`).join('')}</div>`;
  }

  html += `<div class="video-slot" data-video="${p.video_url ? esc(p.video_url) : ''}">`;
  html += p.video_url
    ? `<video controls playsinline preload="none" src="${esc(p.video_url)}"></video>`
    : `<div class="video-placeholder"><span class="play">▶</span><span>Vídeo d'aquest punt</span><span class="muted" style="font-size:12px">(properament)</span></div>`;
  html += `</div>`;

  return html;
}

function bindMedia(root) {
  root.querySelectorAll('[data-pano]').forEach((pano) => {
    const track = pano.querySelector('.pano-track');
    let dragging = false, startX = 0, startTx = 0, tx = 0, introDone = false;

    const max = () => Math.max(0, track.offsetWidth - pano.clientWidth);
    const clamp = (v) => Math.min(0, Math.max(-max(), v));
    const apply = (v) => { tx = clamp(v); track.style.transform = `translateX(${tx}px)`; };

    // Petita animació d'invitació a interactuar
    requestAnimationFrame(() => {
      track.style.transition = 'transform 1s ease';
      apply(-Math.min(60, max()));
      setTimeout(() => { apply(0); setTimeout(() => { track.style.transition = 'none'; introDone = true; }, 1050); }, 700);
    });

    const onDown = (e) => {
      dragging = true; introDone = true; track.style.transition = 'none';
      startX = (e.touches ? e.touches[0].clientX : e.clientX); startTx = tx;
      pano.classList.add('grabbing');
    };
    const onMove = (e) => {
      if (!dragging) return;
      const x = (e.touches ? e.touches[0].clientX : e.clientX);
      apply(startTx + (x - startX));
    };
    const onUp = () => { dragging = false; pano.classList.remove('grabbing'); };

    pano.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  });

  root.querySelectorAll('.video-placeholder').forEach((el) => {
    el.onclick = () => toast('Vídeo d\'exemple: aquí s\'incrustaria un vídeo curt real d\'aquest punt.');
  });
}

// ----------------------------- router -----------------------------
const routes = [];
function route(re, handler) { routes.push({ re, handler }); }

async function render() {
  const hash = location.hash.replace(/^#/, '') || '/';
  for (const { re, handler } of routes) {
    const m = hash.match(re);
    if (m) { await handler(...m.slice(1)); renderNav(hash); window.scrollTo(0, 0); return; }
  }
  app.innerHTML = `<div class="empty">Pàgina no trobada. <a href="#/">Inici</a></div>`;
}
window.addEventListener('hashchange', render);
window.addEventListener('load', render);

// ----------------------------- nav -----------------------------
function renderNav(hash) {
  if (/^\/(login|register|scan\/)/.test(hash)) { nav.style.display = 'none'; return; }
  nav.style.display = 'flex';
  const act = (p) => (hash === p || (p !== '/' && hash.startsWith(p)) ? 'active' : '');
  nav.innerHTML = `
    <a href="#/" class="${act('/')}"><span class="ic">🧭</span>Explora</a>
    <a href="#/scanner" class="scanbtn"><span class="ic">⌖</span>Escaneja</a>
    <a href="#/profile" class="${act('/profile')}"><span class="ic">👤</span>Perfil</a>`;
}

// ----------------------------- topbar -----------------------------
function topbar() {
  return `<div class="topbar">
    <div class="brand"><span class="logo">🧭</span><span>EXP<b>LORA</b></span></div>
    ${store.user ? `<span class="xp-pill">${store.user.icon || '🧭'} ${store.user.xp} XP</span>` : `<a class="tag" href="#/login">Entra</a>`}
  </div>`;
}

// ----------------------------- HOME -----------------------------
route(/^\/$/, async () => {
  app.innerHTML = topbar() + `<div class="empty">Carregant territoris…</div>`;
  const { data } = await api('worlds');
  let levelCard = '';
  if (store.user) {
    const u = store.user;
    levelCard = `<div class="card level-card">
      <div class="level-head">
        <div class="level-emoji">${u.icon || '🧭'}</div>
        <div>
          <div class="level-name">${esc(u.level || 'Explorador')}</div>
          <div class="level-sub">${u.next ? `${u.xpToNext} XP per ser ${esc(u.next)}` : 'Nivell màxim assolit!'}</div>
        </div>
        <div class="xp-pill">${u.xp} XP</div>
      </div>
      <div class="bar"><i style="width:${Math.round((u.progress || 0) * 100)}%"></i></div>
    </div>`;
  } else {
    levelCard = `<div class="card center">
      <div style="font-size:40px">🧭</div>
      <h2 style="margin:8px 0">Comença a explorar</h2>
      <p class="muted">Escaneja QR pel territori, completa reptes i col·lecciona insígnies.</p>
      <a class="btn" href="#/register">Crea el teu perfil</a>
      <div class="spacer"></div>
      <a class="btn secondary" href="#/login">Ja tinc compte</a>
    </div>`;
  }

  const worlds = (data.worlds || []).map((w) => `
    <div class="card world" onclick="location.hash='#/world/${w.slug}'">
      <div class="world-logo" style="background:${esc(w.color || '#2f7d52')}33">${esc(w.logo || '📍')}</div>
      <div class="world-info">
        <div class="world-name">${esc(w.name)}</div>
        <div class="world-sub">${esc(w.subtitle || w.description || '')}</div>
        <div class="world-prog">${w.done}/${w.points} punts descoberts</div>
      </div>
      <div class="chev">›</div>
    </div>`).join('') || `<div class="empty">Encara no hi ha territoris publicats.</div>`;

  app.innerHTML = topbar() + levelCard + `<div class="section-title">Territoris</div>` + worlds;
});

// ----------------------------- WORLD DETAIL -----------------------------
route(/^\/world\/([^/]+)$/, async (slug) => {
  app.innerHTML = `<div class="empty">Carregant…</div>`;
  const { ok, data } = await api(`worlds/${slug}`);
  if (!ok) { app.innerHTML = `<div class="empty">Territori no trobat. <a href="#/">Inici</a></div>`; return; }
  const { world, points, missions, badges, scannedCodes = [], progress } = data;
  const done = new Set(scannedCodes);

  const pts = points.map((p, i) => `
    <div class="point ${done.has(p.code) ? 'done' : ''}">
      <div class="point-num">${done.has(p.code) ? '✓' : i + 1}</div>
      <div>
        <div class="point-name">${esc(p.name)}</div>
        <div class="point-kind">${KIND[p.kind] || p.kind}</div>
      </div>
      ${done.has(p.code) ? `<span class="tick">+${p.xp_reward}</span>` : `<span class="tag">${p.xp_reward} XP</span>`}
    </div>`).join('');

  const earned = store.user ? null : null; // les insígnies obtingudes es veuen al perfil
  const badgeEls = badges.map((b) => `
    <div class="badge ${done.size >= points.length && b.condition === 'world_complete' ? '' : (b.condition.startsWith('point:') && done.has(b.condition.slice(6)) ? '' : 'locked')}">
      <div class="ic">${esc(b.icon)}</div><div class="nm">${esc(b.name)}</div>
    </div>`).join('');

  const missionEls = missions.map((m) => `
    <div class="card">
      <div style="font-weight:700">🧩 ${esc(m.name)}</div>
      <div class="muted" style="font-size:14px;margin:4px 0">${esc(m.description || '')}</div>
      ${m.reward ? `<div class="reward" style="font-size:14px">🎁 ${esc(m.reward)}</div>` : ''}
      <div class="tag" style="margin-top:8px">${m.xp_reward} XP</div>
    </div>`).join('');

  app.innerHTML = `
    <button class="back" onclick="history.back()">‹ Tornar</button>
    <div class="card" style="text-align:center">
      <div class="world-logo" style="margin:0 auto 8px;width:72px;height:72px;font-size:38px;background:${esc(world.color)}33">${esc(world.logo)}</div>
      <h1 style="margin:0">${esc(world.name)}</h1>
      <div class="muted">${esc(world.subtitle || '')}</div>
      <p class="content-box" style="font-size:14px">${esc(world.description || '')}</p>
      <div class="bar" style="margin-top:6px"><i style="width:${points.length ? Math.round((progress.done / points.length) * 100) : 0}%"></i></div>
      <div class="muted" style="font-size:13px;margin-top:6px">${progress.done}/${points.length} punts descoberts</div>
    </div>
    <div class="section-title">Punts d'interès</div>
    <div class="card">${pts || '<div class="empty">Sense punts encara.</div>'}</div>
    ${missions.length ? `<div class="section-title">Missions</div>${missionEls}` : ''}
    ${badges.length ? `<div class="section-title">Col·leccionables</div><div class="badges-grid">${badgeEls}</div>` : ''}
    <div class="spacer"></div>
    <a class="btn" href="#/scanner">⌖ Escanejar un punt</a>`;
});

// ----------------------------- SCAN (deep-link del QR físic) -----------------------------
route(/^\/scan\/([^/]+)$/, async (code) => {
  app.innerHTML = `<div class="empty">Llegint el punt…</div>`;

  if (!store.token) {
    sessionStorage.setItem('explora_pending_scan', code);
    app.innerHTML = `${topbar()}<div class="card center">
      <div style="font-size:44px">🔒</div>
      <h2>Identifica't per registrar el descobriment</h2>
      <p class="muted">Crea el teu perfil o entra per guanyar XP i insígnies en aquest punt.</p>
      <a class="btn" href="#/register">Crear perfil</a><div class="spacer"></div>
      <a class="btn secondary" href="#/login">Entrar</a>
    </div>`;
    return;
  }

  const { ok, data } = await api(`scan/${code}`); // GET info
  if (!ok) { app.innerHTML = `<div class="empty">QR no reconegut. <a href="#/">Inici</a></div>`; return; }

  const claim = async () => {
    const { ok, data } = await api(`scan/${code}`, { method: 'POST' });
    if (!ok) return toast('No s\'ha pogut registrar');
    store.user = data.user;
    renderResult(data);
  };

  function renderResult(r) {
    const p = r.point, w = r.world;
    let extra = '';
    if (r.already) extra = `<div class="tag">Ja havies descobert aquest punt</div>`;
    else extra = `<div class="reward confetti">⭐ +${r.xpGained} XP</div>`;

    let celebrate = '';
    if (r.worldCompleted) celebrate = `<div class="card center confetti" style="margin-top:14px;border-color:var(--gold)">
      <div style="font-size:40px">🏆</div><b>Territori completat!</b>
      <div class="muted">Has descobert tot ${esc(w.name)}</div></div>`;
    let newBadges = '';
    if (r.newBadges?.length) newBadges = `<div class="card center confetti" style="margin-top:14px">
      <div class="muted" style="font-size:12px;text-transform:uppercase;letter-spacing:1px">Insígnia desbloquejada</div>
      <div class="badges-grid" style="margin-top:10px">${r.newBadges.map((b) => `<div class="badge"><div class="ic">${esc(b.icon)}</div><div class="nm">${esc(b.name)}</div></div>`).join('')}</div></div>`;

    app.innerHTML = `${topbar()}
      <div class="card scan-hero">
        <div class="pin">📍</div>
        <h1>${esc(p.name)}</h1>
        <div class="place">${esc(w.logo)} ${esc(w.name)}</div>
        <div>${extra}</div>
      </div>
      <div class="card">
        <span class="tag">${KIND[p.kind] || p.kind}</span>
        <p class="content-box">${esc(p.content || p.description || '')}</p>
      </div>
      ${mediaBlock(p)}
      ${celebrate}${newBadges}
      <div class="spacer"></div>
      <a class="btn" href="#/world/${esc(w.slug)}">Veure el territori</a>
      <div class="spacer"></div>
      <a class="btn secondary" href="#/scanner">Escanejar un altre punt</a>`;
    bindMedia(app);
  }

  // Mostra previsualització + botó per reclamar
  const p = data.point, w = data.world;
  app.innerHTML = `${topbar()}
    <div class="card scan-hero">
      <div class="pin">📍</div>
      <h1>${esc(p.name)}</h1>
      <div class="place">${esc(w.logo)} ${esc(w.name)}</div>
      ${data.scanned ? '<div class="tag" style="margin-top:10px">Ja descobert</div>' : `<div class="reward">⭐ +${p.xp_reward} XP</div>`}
    </div>
    <div class="card"><p class="content-box">${esc(p.content || p.description || '')}</p></div>
    ${mediaBlock(p)}
    <div class="spacer"></div>
    <button class="btn" id="claim">${data.scanned ? 'Tornar a veure' : 'Descobrir aquest punt'}</button>`;
  bindMedia(app);
  document.getElementById('claim').onclick = claim;
});

// ----------------------------- SCANNER (càmera) -----------------------------
route(/^\/scanner$/, async () => {
  if (!store.token) { go('/login'); return; }
  app.innerHTML = `${topbar()}
    <div class="section-title">Escaneja un QR</div>
    <div id="reader"></div>
    <div class="spacer"></div>
    <p class="muted center" id="scanmsg">Apunta la càmera al codi QR del punt.</p>
    <hr class="sep">
    <div class="field">
      <label>O introdueix el codi manualment</label>
      <input id="manual" placeholder="ex: valls-placa-blat" />
    </div>
    <button class="btn secondary" id="manualbtn">Anar al punt</button>`;

  document.getElementById('manualbtn').onclick = () => {
    const c = document.getElementById('manual').value.trim();
    if (c) go(`/scan/${extractCode(c)}`);
  };

  const msg = document.getElementById('scanmsg');
  if (!('BarcodeDetector' in window)) {
    msg.innerHTML = 'El teu navegador no permet escanejar amb càmera.<br>Usa el codi manual o obre el QR amb la càmera del mòbil.';
    return;
  }
  try {
    const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    const reader = document.getElementById('reader');
    const video = document.createElement('video');
    video.setAttribute('playsinline', '');
    video.srcObject = stream;
    reader.appendChild(video);
    await video.play();
    let stop = false;
    const tick = async () => {
      if (stop || !document.body.contains(video)) { stream.getTracks().forEach((t) => t.stop()); return; }
      try {
        const codes = await detector.detect(video);
        if (codes.length) {
          stop = true;
          stream.getTracks().forEach((t) => t.stop());
          go(`/scan/${extractCode(codes[0].rawValue)}`);
          return;
        }
      } catch {}
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    window.addEventListener('hashchange', () => { stop = true; stream.getTracks().forEach((t) => t.stop()); }, { once: true });
  } catch (e) {
    msg.innerHTML = 'No s\'ha pogut accedir a la càmera. Usa el codi manual.';
  }
});

function extractCode(raw) {
  // El QR pot contenir una URL (.../#/scan/<code>) o el codi directament
  const m = String(raw).match(/scan\/([^/?#\s]+)/);
  return m ? m[1] : String(raw).trim();
}

// ----------------------------- PROFILE -----------------------------
route(/^\/profile$/, async () => {
  if (!store.token) { go('/login'); return; }
  app.innerHTML = `${topbar()}<div class="empty">Carregant perfil…</div>`;
  const { ok, data } = await api('me/progress');
  if (!ok) { go('/login'); return; }
  store.user = data.user;
  const u = data.user;

  const prog = (data.progress || []).filter((p) => p.total > 0).map((p) => `
    <div class="card world">
      <div class="world-logo" style="background:${esc(p.color)}33">${esc(p.logo)}</div>
      <div class="world-info">
        <div class="world-name">${esc(p.name)}</div>
        <div class="bar" style="margin-top:8px"><i style="width:${Math.round((p.done / p.total) * 100)}%"></i></div>
        <div class="world-prog">${p.done}/${p.total} punts</div>
      </div>
    </div>`).join('') || '<div class="empty">Encara no has explorat cap territori.</div>';

  const badges = (data.badges || []).map((b) => `
    <div class="badge"><div class="ic">${esc(b.icon)}</div><div class="nm">${esc(b.name)}</div></div>`).join('')
    || '<div class="empty">Cap insígnia encara. Surt a explorar!</div>';

  app.innerHTML = `${topbar()}
    <div class="card level-card">
      <div class="level-head">
        <div class="level-emoji">${u.icon}</div>
        <div>
          <div class="level-name">${esc(u.name)}</div>
          <div class="level-sub">${esc(u.level)} · ${data.totalScans} punts descoberts</div>
        </div>
        <div class="xp-pill">${u.xp} XP</div>
      </div>
      <div class="bar"><i style="width:${Math.round((u.progress || 0) * 100)}%"></i></div>
      <div class="level-sub">${u.next ? `${u.xpToNext} XP per ser ${esc(u.next)}` : 'Nivell màxim!'}</div>
    </div>
    <div class="section-title">Insígnies</div>
    <div class="badges-grid">${badges}</div>
    <div class="section-title">Progrés per territori</div>
    ${prog}
    <div class="spacer"></div>
    <button class="btn secondary" id="logout">Tancar sessió</button>`;
  document.getElementById('logout').onclick = () => { store.token = null; store.user = null; go('/'); };
});

// ----------------------------- AUTH -----------------------------
route(/^\/login$/, async () => {
  app.innerHTML = topbar() + `
    <div class="card">
      <h2>Entrar</h2>
      <div class="field"><label>Correu</label><input id="email" type="email" autocomplete="email" /></div>
      <div class="field"><label>Contrasenya</label><input id="password" type="password" autocomplete="current-password" /></div>
      <button class="btn" id="submit">Entrar</button>
      <div class="spacer"></div>
      <p class="center muted">No tens compte? <a href="#/register">Crea'n un</a></p>
    </div>`;
  document.getElementById('submit').onclick = async () => {
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const { ok, data } = await api('auth/login', { method: 'POST', body: { email, password } });
    if (!ok) return toast(data.error === 'invalid_credentials' ? 'Credencials incorrectes' : 'Error');
    store.token = data.token; store.user = data.user;
    afterAuth();
  };
});

route(/^\/register$/, async () => {
  app.innerHTML = topbar() + `
    <div class="card">
      <h2>Crear perfil</h2>
      <div class="field"><label>Nom</label><input id="name" /></div>
      <div class="field"><label>Correu</label><input id="email" type="email" /></div>
      <div class="field"><label>Contrasenya</label><input id="password" type="password" /></div>
      <button class="btn" id="submit">Començar a explorar</button>
      <div class="spacer"></div>
      <p class="center muted">Ja tens compte? <a href="#/login">Entra</a></p>
    </div>`;
  document.getElementById('submit').onclick = async () => {
    const name = document.getElementById('name').value.trim();
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    if (!name || !email || !password) return toast('Omple tots els camps');
    const { ok, data } = await api('auth/register', { method: 'POST', body: { name, email, password } });
    if (!ok) return toast(data.error === 'email_taken' ? 'Aquest correu ja existeix' : 'Error');
    store.token = data.token; store.user = data.user;
    afterAuth();
  };
});

function afterAuth() {
  const pending = sessionStorage.getItem('explora_pending_scan');
  if (pending) { sessionStorage.removeItem('explora_pending_scan'); go(`/scan/${pending}`); }
  else go('/');
}
