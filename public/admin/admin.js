// ----------------------------- EXPLORA · Backoffice -----------------------------
const app = document.getElementById('app');

const store = {
  get token() { return localStorage.getItem('explora_admin_token'); },
  set token(v) { v ? localStorage.setItem('explora_admin_token', v) : localStorage.removeItem('explora_admin_token'); },
  get user() { try { return JSON.parse(localStorage.getItem('explora_admin_user')); } catch { return null; } },
  set user(v) { v ? localStorage.setItem('explora_admin_user', JSON.stringify(v)) : localStorage.removeItem('explora_admin_user'); },
};

async function api(path, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (store.token) headers.Authorization = `Bearer ${store.token}`;
  const res = await fetch(`/api/${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function toast(m) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); }
function go(h) { location.hash = h; }
const scanUrl = (code) => `${location.origin}/#/scan/${code}`;
const qrImg = (code) => `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=8&data=${encodeURIComponent(scanUrl(code))}`;

// ---------- formulari modal genèric ----------
function formDialog(title, fields, initial = {}) {
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog');
    dlg.innerHTML = `<h2 style="margin-top:0">${esc(title)}</h2>
      <form method="dialog">
        ${fields.map((f) => {
          const v = esc(initial[f.name] ?? f.value ?? '');
          if (f.type === 'textarea') return `<div class="field"><label>${esc(f.label)}</label><textarea name="${f.name}">${v}</textarea></div>`;
          if (f.type === 'select') return `<div class="field"><label>${esc(f.label)}</label><select name="${f.name}">${f.options.map((o) => `<option value="${esc(o.value)}" ${o.value === (initial[f.name] ?? f.value) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select></div>`;
          return `<div class="field"><label>${esc(f.label)}</label><input name="${f.name}" type="${f.type || 'text'}" value="${v}" placeholder="${esc(f.placeholder || '')}" /></div>`;
        }).join('')}
        <div class="row" style="margin-top:10px">
          <button class="btn secondary" value="cancel" type="submit">Cancel·la</button>
          <button class="btn" value="ok" type="submit">Desa</button>
        </div>
      </form>`;
    document.body.appendChild(dlg);
    dlg.showModal();
    dlg.querySelector('form').addEventListener('submit', (e) => {
      const ret = e.submitter?.value;
      const data = {};
      if (ret === 'ok') new FormData(e.target).forEach((v, k) => (data[k] = v));
      dlg.close();
      dlg.remove();
      resolve(ret === 'ok' ? data : null);
    });
  });
}

// ----------------------------- router -----------------------------
const routes = [];
const route = (re, h) => routes.push({ re, h });
async function render() {
  const hash = location.hash.replace(/^#/, '') || '/';
  if (!store.token && hash !== '/login') return go('/login');
  for (const { re, h } of routes) { const m = hash.match(re); if (m) { await h(...m.slice(1)); window.scrollTo(0, 0); return; } }
  app.innerHTML = '<div class="empty">No trobat</div>';
}
window.addEventListener('hashchange', render);
window.addEventListener('load', render);

function header() {
  return `<div class="admin-head">
    <div class="brand"><span class="logo">🛠️</span> EXP<b>LORA</b> · Backoffice</div>
    <div class="who">${esc(store.user?.name || '')} · <a href="#" id="logout">Sortir</a></div>
  </div>`;
}
function bindHeader() {
  const l = document.getElementById('logout');
  if (l) l.onclick = (e) => { e.preventDefault(); store.token = null; store.user = null; go('/login'); };
}

// ----------------------------- LOGIN -----------------------------
route(/^\/login$/, async () => {
  app.innerHTML = `
    <div style="max-width:420px;margin:8vh auto 0">
      <div class="brand" style="justify-content:center;font-size:22px;margin-bottom:18px"><span class="logo">🛠️</span> EXP<b>LORA</b></div>
      <div class="card">
        <h2 style="margin-top:0">Accés clients</h2>
        <p class="muted" style="font-size:14px">Ajuntaments, oficines de turisme i associacions.</p>
        <div class="field"><label>Correu</label><input id="email" type="email" value="admin@valls.cat" /></div>
        <div class="field"><label>Contrasenya</label><input id="password" type="password" value="explora2027" /></div>
        <button class="btn" id="login">Entrar</button>
        <hr class="sep">
        <button class="btn secondary" id="reg">Crear compte de client</button>
      </div>
    </div>`;
  document.getElementById('login').onclick = async () => {
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const { ok, data } = await api('auth/login', { method: 'POST', body: { email, password } });
    if (!ok) return toast('Credencials incorrectes');
    if (data.user.role !== 'admin') return toast('Aquest compte no és de client');
    store.token = data.token; store.user = data.user; go('/');
  };
  document.getElementById('reg').onclick = async () => {
    const d = await formDialog('Crear compte de client', [
      { name: 'name', label: 'Nom de l\'entitat', placeholder: 'Ajuntament de…' },
      { name: 'email', label: 'Correu', type: 'email' },
      { name: 'password', label: 'Contrasenya', type: 'password' },
    ]);
    if (!d) return;
    const { ok, data } = await api('auth/register', { method: 'POST', body: { ...d, role: 'admin' } });
    if (!ok) return toast(data.error === 'email_taken' ? 'Correu ja registrat' : 'Error');
    store.token = data.token; store.user = data.user; go('/');
  };
});

// ----------------------------- DASHBOARD (llista de mons) -----------------------------
route(/^\/$/, async () => {
  app.innerHTML = header() + '<div class="empty">Carregant…</div>';
  bindHeader();
  const { ok, data } = await api('admin/worlds');
  if (!ok) { store.token = null; return go('/login'); }
  const worlds = (data.worlds || []).map((w) => `
    <div class="card world" onclick="location.hash='#/world/${w.id}'">
      <div class="world-logo" style="background:${esc(w.color)}33">${esc(w.logo)}</div>
      <div class="world-info">
        <div class="world-name">${esc(w.name)}</div>
        <div class="world-sub">/${esc(w.slug)} ${w.published ? '' : '· (esborrany)'}</div>
      </div><div class="chev">›</div>
    </div>`).join('') || '<div class="empty">Encara no has creat cap món. Crea el teu primer territori!</div>';

  app.innerHTML = header() + `
    <div style="display:flex;align-items:center;justify-content:space-between">
      <div class="section-title" style="margin:0">Els teus móns</div>
      <button class="btn sm" id="new">+ Nou món</button>
    </div>
    <div class="spacer"></div>${worlds}`;
  bindHeader();
  document.getElementById('new').onclick = async () => {
    const d = await formDialog('Nou món', [
      { name: 'name', label: 'Nom', placeholder: 'Montblanc' },
      { name: 'slug', label: 'Identificador (URL)', placeholder: 'montblanc' },
      { name: 'subtitle', label: 'Subtítol', placeholder: 'Vila Ducal' },
      { name: 'logo', label: 'Emoji / logo', value: '📍' },
      { name: 'color', label: 'Color', type: 'color', value: '#2f7d52' },
      { name: 'description', label: 'Descripció', type: 'textarea' },
    ]);
    if (!d) return;
    const { ok, data } = await api('admin/worlds', { method: 'POST', body: d });
    if (!ok) return toast(data.error === 'slug_taken' ? 'Identificador ja existent' : 'Revisa els camps');
    go(`/world/${data.world.id}`);
  };
});

// ----------------------------- WORLD DETAIL -----------------------------
let activeTab = 'points';
route(/^\/world\/(\d+)$/, async (id) => {
  app.innerHTML = header() + '<div class="empty">Carregant…</div>';
  bindHeader();
  const { ok, data } = await api(`admin/worlds/${id}/detail`);
  if (!ok) return go('/');
  const { world, points, missions, badges, stats } = data;

  const tabs = `<div class="tabbar">
    ${[['points', 'Punts QR'], ['missions', 'Missions'], ['badges', 'Insígnies'], ['stats', 'Estadístiques']]
      .map(([k, l]) => `<button data-tab="${k}" class="${activeTab === k ? 'active' : ''}">${l}</button>`).join('')}
  </div>`;

  let panel = '';
  if (activeTab === 'points') {
    panel = `<button class="btn sm" id="addpoint">+ Afegir punt</button><div class="spacer"></div>` +
      (points.map((p, i) => `
        <div class="card">
          <div class="qrcard">
            <img src="${qrImg(p.code)}" alt="QR" loading="lazy" onerror="this.style.display='none'" />
            <div style="flex:1;min-width:0">
              <div style="font-weight:700;font-size:17px">${i + 1}. ${esc(p.name)}</div>
              <div class="muted" style="font-size:13px;margin:2px 0 8px">${esc(p.description || '')}</div>
              <div class="codepill">${esc(scanUrl(p.code))}</div>
              <div class="inline-actions" style="margin-top:10px">
                <span class="tag">${esc(p.kind)}</span><span class="tag">${p.xp_reward} XP</span>
                <button class="btn sm ghost editpoint" data-id="${p.id}">Editar</button>
                <button class="btn sm danger delpoint" data-id="${p.id}">Esborrar</button>
                <a class="btn sm secondary" href="${qrImg(p.code)}" target="_blank">Descarregar QR</a>
              </div>
            </div>
          </div>
        </div>`).join('') || '<div class="empty">Cap punt encara.</div>');
  } else if (activeTab === 'missions') {
    panel = `<button class="btn sm" id="addmission">+ Afegir missió</button><div class="spacer"></div>` +
      (missions.map((m) => `
        <div class="card">
          <div style="display:flex;align-items:start;gap:10px">
            <div style="flex:1"><div style="font-weight:700">🧩 ${esc(m.name)}</div>
            <div class="muted" style="font-size:14px">${esc(m.description || '')}</div>
            ${m.reward ? `<div class="tag" style="margin-top:6px">🎁 ${esc(m.reward)}</div>` : ''} <span class="tag">${m.xp_reward} XP</span></div>
            <button class="btn sm danger delmission" data-id="${m.id}">Esborrar</button>
          </div>
        </div>`).join('') || '<div class="empty">Cap missió.</div>');
  } else if (activeTab === 'badges') {
    panel = `<button class="btn sm" id="addbadge">+ Afegir insígnia</button><div class="spacer"></div>
      <div class="grid3">` +
      (badges.map((b) => `
        <div class="card center">
          <div style="font-size:34px">${esc(b.icon)}</div>
          <div style="font-weight:700;margin:6px 0">${esc(b.name)}</div>
          <div class="muted" style="font-size:12px">${esc(b.description || '')}</div>
          <div class="tag" style="margin:8px 0">${esc(b.condition)}</div><br>
          <button class="btn sm danger delbadge" data-id="${b.id}">Esborrar</button>
        </div>`).join('') || '<div class="empty">Cap insígnia.</div>') + '</div>';
  } else if (activeTab === 'stats') {
    panel = `<div class="grid3">
        <div class="card stat"><div class="n">${stats.totalScans}</div><div class="l">Escanejos totals</div></div>
        <div class="card stat"><div class="n">${stats.uniqueVisitors}</div><div class="l">Visitants únics</div></div>
        <div class="card stat"><div class="n">${points.length}</div><div class="l">Punts actius</div></div>
      </div>
      <div class="section-title">Escanejos per punt</div>
      <div class="card"><table><thead><tr><th>Punt</th><th>Escanejos</th></tr></thead><tbody>
        ${stats.perPoint.map((p) => `<tr><td>${esc(p.name)}</td><td>${p.scans}</td></tr>`).join('') || '<tr><td colspan=2 class="muted">Sense dades</td></tr>'}
      </tbody></table></div>`;
  }

  app.innerHTML = header() + `
    <button class="back" onclick="location.hash='#/'">‹ Tots els móns</button>
    <div class="card" style="display:flex;align-items:center;gap:14px">
      <div class="world-logo" style="background:${esc(world.color)}33">${esc(world.logo)}</div>
      <div style="flex:1"><h1 style="margin:0">${esc(world.name)}</h1>
        <div class="muted">${esc(world.subtitle || '')} · <a href="/#/world/${esc(world.slug)}" target="_blank">veure com a jugador ↗</a></div></div>
      <button class="btn sm danger" id="delworld">Esborrar món</button>
    </div>
    ${tabs}${panel}`;
  bindHeader();

  // tabs
  app.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { activeTab = b.dataset.tab; render(); }));

  // delete world
  document.getElementById('delworld').onclick = async () => {
    if (!confirm('Segur que vols esborrar aquest món i tot el seu contingut?')) return;
    await api(`admin/worlds/${id}`, { method: 'DELETE' });
    go('/');
  };

  const kindField = { name: 'kind', label: 'Tipus', type: 'select', value: 'historia', options: [
    { value: 'historia', label: 'Història' }, { value: 'curiositat', label: 'Curiositat' },
    { value: 'llegenda', label: 'Llegenda' }, { value: 'repte', label: 'Repte' }, { value: 'missio', label: 'Missió' },
  ] };

  // add/edit point
  const addBtn = document.getElementById('addpoint');
  if (addBtn) addBtn.onclick = async () => {
    const d = await formDialog('Nou punt QR', [
      { name: 'name', label: 'Nom del punt', placeholder: 'Plaça Major' },
      kindField,
      { name: 'description', label: 'Descripció breu' },
      { name: 'content', label: 'Contingut (història/curiositat…)', type: 'textarea' },
      { name: 'xp_reward', label: 'XP', type: 'number', value: 50 },
      { name: 'panorama_url', label: 'Imatge 360 (URL)', placeholder: '/media/panoramas/exemple.svg' },
      { name: 'photos', label: 'Fotos (una URL per línia)', type: 'textarea' },
      { name: 'video_url', label: 'Vídeo (URL)', placeholder: 'https://…' },
    ]);
    if (!d) return;
    const { ok } = await api(`admin/worlds/${id}/points`, { method: 'POST', body: d });
    if (ok) render(); else toast('Error en crear el punt');
  };
  app.querySelectorAll('.editpoint').forEach((b) => (b.onclick = async () => {
    const p = points.find((x) => x.id == b.dataset.id);
    const d = await formDialog('Editar punt', [
      { name: 'name', label: 'Nom' }, kindField,
      { name: 'description', label: 'Descripció breu' },
      { name: 'content', label: 'Contingut', type: 'textarea' },
      { name: 'xp_reward', label: 'XP', type: 'number' },
      { name: 'panorama_url', label: 'Imatge 360 (URL)' },
      { name: 'photos', label: 'Fotos (una URL per línia)', type: 'textarea' },
      { name: 'video_url', label: 'Vídeo (URL)' },
    ], p);
    if (!d) return;
    const { ok } = await api(`admin/points/${p.id}`, { method: 'PUT', body: { ...d, xp_reward: Number(d.xp_reward) } });
    if (ok) render(); else toast('Error');
  }));
  app.querySelectorAll('.delpoint').forEach((b) => (b.onclick = async () => {
    if (!confirm('Esborrar aquest punt?')) return;
    await api(`admin/points/${b.dataset.id}`, { method: 'DELETE' }); render();
  }));

  // missions
  const am = document.getElementById('addmission');
  if (am) am.onclick = async () => {
    const d = await formDialog('Nova missió', [
      { name: 'name', label: 'Nom' },
      { name: 'description', label: 'Descripció', type: 'textarea' },
      { name: 'reward', label: 'Recompensa', placeholder: 'Descompte 10%…' },
      { name: 'xp_reward', label: 'XP', type: 'number', value: 250 },
    ]);
    if (!d) return;
    const { ok } = await api(`admin/worlds/${id}/missions`, { method: 'POST', body: d });
    if (ok) render(); else toast('Error');
  };
  app.querySelectorAll('.delmission').forEach((b) => (b.onclick = async () => {
    if (!confirm('Esborrar missió?')) return;
    await api(`admin/missions/${b.dataset.id}`, { method: 'DELETE' }); render();
  }));

  // badges
  const ab = document.getElementById('addbadge');
  if (ab) ab.onclick = async () => {
    const d = await formDialog('Nova insígnia', [
      { name: 'name', label: 'Nom' },
      { name: 'icon', label: 'Emoji', value: '🏅' },
      { name: 'description', label: 'Descripció' },
      { name: 'condition', label: 'Condició', type: 'select', value: 'world_complete', options: [
        { value: 'world_complete', label: 'En completar el territori' },
        ...points.map((p) => ({ value: `point:${p.code}`, label: `En visitar: ${p.name}` })),
        { value: 'manual', label: 'Manual' },
      ] },
    ]);
    if (!d) return;
    const { ok } = await api(`admin/worlds/${id}/badges`, { method: 'POST', body: d });
    if (ok) render(); else toast('Error');
  };
  app.querySelectorAll('.delbadge').forEach((b) => (b.onclick = async () => {
    if (!confirm('Esborrar insígnia?')) return;
    await api(`admin/badges/${b.dataset.id}`, { method: 'DELETE' }); render();
  }));
});
