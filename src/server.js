import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { db, initSchema } from './db.js';
import { hashPassword, verifyPassword, createToken, verifyToken } from './auth.js';
import { levelInfo } from './levels.js';
import { scanPoint, completeMission, worldProgress } from './game.js';
import { seed } from './seed.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = join(__dirname, '..', 'public');
const PORT = process.env.PORT || 3000;

initSchema();
seed(); // sembra el pilot de Valls si la BD és nova

// ----------------------------- utilitats HTTP -----------------------------
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};

function send(res, status, body, headers = {}) {
  const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    ...headers,
  });
  res.end(data);
}

function json(res, status, obj) {
  send(res, status, JSON.stringify(obj), { 'Content-Type': 'application/json; charset=utf-8' });
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => {
      raw += c;
      if (raw.length > 1e6) req.destroy();
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch { resolve({}); }
    });
    req.on('error', () => resolve({}));
  });
}

function getUser(req) {
  const auth = req.headers['authorization'] || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  const payload = verifyToken(token);
  if (!payload) return null;
  return db.prepare('SELECT id, name, email, role, xp FROM users WHERE id = ?').get(payload.uid);
}

function publicUser(u) {
  if (!u) return null;
  return { id: u.id, name: u.name, email: u.email, role: u.role, xp: u.xp, ...levelInfo(u.xp) };
}

// ----------------------------- fitxers estàtics -----------------------------
async function serveStatic(req, res, urlPath) {
  let rel = decodeURIComponent(urlPath.split('?')[0]);
  if (rel === '/') rel = '/index.html';
  // backoffice SPA fallback
  let filePath = normalize(join(PUBLIC_DIR, rel));
  if (!filePath.startsWith(PUBLIC_DIR)) return json(res, 403, { error: 'forbidden' });

  try {
    const s = await stat(filePath);
    if (s.isDirectory()) filePath = join(filePath, 'index.html');
  } catch {
    // Fallbacks per a "rutes" del client
    if (rel.startsWith('/admin')) filePath = join(PUBLIC_DIR, 'admin', 'index.html');
    else filePath = join(PUBLIC_DIR, 'index.html');
  }

  try {
    const data = await readFile(filePath);
    const ext = extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(data);
  } catch {
    json(res, 404, { error: 'not_found' });
  }
}

// ----------------------------- router API -----------------------------
async function api(req, res, url) {
  const { pathname } = url;
  const method = req.method;
  const seg = pathname.replace(/^\/api\//, '').split('/').filter(Boolean);
  const body = method === 'POST' || method === 'PUT' ? await readBody(req) : {};
  const me = getUser(req);

  const requireAuth = () => {
    if (!me) { json(res, 401, { error: 'unauthorized' }); return false; }
    return true;
  };
  const requireAdmin = () => {
    if (!requireAuth()) return false;
    if (me.role !== 'admin') { json(res, 403, { error: 'admin_only' }); return false; }
    return true;
  };
  const ownsWorld = (worldId) => {
    const w = db.prepare('SELECT * FROM worlds WHERE id = ?').get(worldId);
    if (!w) { json(res, 404, { error: 'world_not_found' }); return null; }
    if (w.owner_id !== me.id) { json(res, 403, { error: 'not_owner' }); return null; }
    return w;
  };

  // ---------- AUTH ----------
  if (seg[0] === 'auth' && seg[1] === 'register' && method === 'POST') {
    const { name, email, password, role } = body;
    if (!name || !email || !password) return json(res, 400, { error: 'missing_fields' });
    const exists = db.prepare('SELECT 1 FROM users WHERE email = ?').get(email);
    if (exists) return json(res, 409, { error: 'email_taken' });
    const r = role === 'admin' ? 'admin' : 'player';
    const info = db
      .prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
      .run(name, email, hashPassword(password), r);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
    const token = createToken({ uid: user.id });
    return json(res, 201, { token, user: publicUser(user) });
  }

  if (seg[0] === 'auth' && seg[1] === 'login' && method === 'POST') {
    const { email, password } = body;
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email || '');
    if (!user || !verifyPassword(password || '', user.password_hash))
      return json(res, 401, { error: 'invalid_credentials' });
    const token = createToken({ uid: user.id });
    return json(res, 200, { token, user: publicUser(user) });
  }

  if (seg[0] === 'me' && seg.length === 1 && method === 'GET') {
    if (!requireAuth()) return;
    return json(res, 200, { user: publicUser(me) });
  }

  // Perfil complet: insígnies, progrés per món, scans
  if (seg[0] === 'me' && seg[1] === 'progress' && method === 'GET') {
    if (!requireAuth()) return;
    const badges = db
      .prepare(
        `SELECT b.*, ub.earned_at FROM user_badges ub
         JOIN badges b ON b.id = ub.badge_id
         WHERE ub.user_id = ? ORDER BY ub.earned_at DESC`
      )
      .all(me.id);
    const worlds = db.prepare('SELECT * FROM worlds WHERE published = 1').all();
    const progress = worlds.map((w) => {
      const { total, done } = worldProgress(me.id, w.id);
      return { slug: w.slug, name: w.name, logo: w.logo, color: w.color, total, done };
    });
    const totalScans = db.prepare('SELECT COUNT(*) c FROM scans WHERE user_id = ?').get(me.id).c;
    return json(res, 200, { user: publicUser(me), badges, progress, totalScans });
  }

  // ---------- WORLDS (públic) ----------
  if (seg[0] === 'worlds' && seg.length === 1 && method === 'GET') {
    const rows = db
      .prepare('SELECT id, slug, name, subtitle, description, logo, color FROM worlds WHERE published = 1 ORDER BY name')
      .all();
    const withCounts = rows.map((w) => {
      const points = db.prepare('SELECT COUNT(*) c FROM qr_points WHERE world_id = ?').get(w.id).c;
      const prog = me ? worldProgress(me.id, w.id) : { done: 0, total: points };
      return { ...w, points, done: prog.done };
    });
    return json(res, 200, { worlds: withCounts });
  }

  if (seg[0] === 'worlds' && seg.length === 2 && method === 'GET') {
    const w = db.prepare('SELECT * FROM worlds WHERE slug = ?').get(seg[1]);
    if (!w) return json(res, 404, { error: 'not_found' });
    const points = db
      .prepare('SELECT id, code, name, kind, description, lat, lng, xp_reward, order_index FROM qr_points WHERE world_id = ? ORDER BY order_index')
      .all(w.id);
    const missions = db.prepare('SELECT * FROM missions WHERE world_id = ?').all(w.id);
    const badges = db.prepare('SELECT * FROM badges WHERE world_id = ?').all(w.id);
    let scannedCodes = [];
    if (me) {
      scannedCodes = db
        .prepare(
          `SELECT p.code FROM scans s JOIN qr_points p ON p.id = s.qr_id
           WHERE s.user_id = ? AND p.world_id = ?`
        )
        .all(me.id, w.id)
        .map((r) => r.code);
    }
    const prog = me ? worldProgress(me.id, w.id) : { done: 0, total: points.length };
    return json(res, 200, { world: w, points, missions, badges, scannedCodes, progress: prog });
  }

  // ---------- SCAN ----------
  if (seg[0] === 'scan' && seg.length === 2 && method === 'GET') {
    const point = db.prepare('SELECT * FROM qr_points WHERE code = ?').get(seg[1]);
    if (!point) return json(res, 404, { error: 'not_found' });
    const world = db.prepare('SELECT slug, name, logo, color FROM worlds WHERE id = ?').get(point.world_id);
    const scanned = me
      ? !!db.prepare('SELECT 1 FROM scans WHERE user_id = ? AND qr_id = ?').get(me.id, point.id)
      : false;
    return json(res, 200, { point, world, scanned });
  }

  if (seg[0] === 'scan' && seg.length === 2 && method === 'POST') {
    if (!requireAuth()) return;
    const result = scanPoint(me.id, seg[1]);
    if (result.error) return json(res, 404, result);
    const fresh = db.prepare('SELECT * FROM users WHERE id = ?').get(me.id);
    return json(res, 200, { ...result, user: publicUser(fresh) });
  }

  // ---------- MISSIONS ----------
  if (seg[0] === 'missions' && seg[2] === 'complete' && method === 'POST') {
    if (!requireAuth()) return;
    const result = completeMission(me.id, Number(seg[1]));
    if (result.error) return json(res, 404, result);
    const fresh = db.prepare('SELECT * FROM users WHERE id = ?').get(me.id);
    return json(res, 200, { ...result, user: publicUser(fresh) });
  }

  // =========================================================
  //                    BACKOFFICE (admin)
  // =========================================================

  // Mons que administra l'usuari
  if (seg[0] === 'admin' && seg[1] === 'worlds' && seg.length === 2 && method === 'GET') {
    if (!requireAdmin()) return;
    const rows = db.prepare('SELECT * FROM worlds WHERE owner_id = ? ORDER BY created_at DESC').all(me.id);
    return json(res, 200, { worlds: rows });
  }

  // Crear món
  if (seg[0] === 'admin' && seg[1] === 'worlds' && seg.length === 2 && method === 'POST') {
    if (!requireAdmin()) return;
    const { slug, name, subtitle, description, logo, color } = body;
    if (!slug || !name) return json(res, 400, { error: 'missing_fields' });
    if (db.prepare('SELECT 1 FROM worlds WHERE slug = ?').get(slug))
      return json(res, 409, { error: 'slug_taken' });
    const info = db
      .prepare(
        `INSERT INTO worlds (slug, name, subtitle, description, logo, color, owner_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(slug, name, subtitle || null, description || null, logo || '📍', color || '#2f7d52', me.id);
    return json(res, 201, { world: db.prepare('SELECT * FROM worlds WHERE id = ?').get(info.lastInsertRowid) });
  }

  // Editar / esborrar món
  if (seg[0] === 'admin' && seg[1] === 'worlds' && seg.length === 3) {
    if (!requireAdmin()) return;
    const id = Number(seg[2]);
    const w = ownsWorld(id);
    if (!w) return;
    if (method === 'PUT') {
      const f = ['name', 'subtitle', 'description', 'logo', 'color', 'published'];
      const sets = [], vals = [];
      for (const k of f) if (k in body) { sets.push(`${k} = ?`); vals.push(body[k]); }
      if (sets.length) { vals.push(id); db.prepare(`UPDATE worlds SET ${sets.join(', ')} WHERE id = ?`).run(...vals); }
      return json(res, 200, { world: db.prepare('SELECT * FROM worlds WHERE id = ?').get(id) });
    }
    if (method === 'DELETE') {
      db.prepare('DELETE FROM worlds WHERE id = ?').run(id);
      return json(res, 200, { ok: true });
    }
  }

  // Detall complet d'un món per al backoffice (punts, missions, insígnies, stats)
  if (seg[0] === 'admin' && seg[1] === 'worlds' && seg[3] === 'detail' && method === 'GET') {
    if (!requireAdmin()) return;
    const w = ownsWorld(Number(seg[2]));
    if (!w) return;
    const points = db.prepare('SELECT * FROM qr_points WHERE world_id = ? ORDER BY order_index').all(w.id);
    const missions = db.prepare('SELECT * FROM missions WHERE world_id = ?').all(w.id);
    const badges = db.prepare('SELECT * FROM badges WHERE world_id = ?').all(w.id);
    const stats = {
      totalScans: db.prepare('SELECT COUNT(*) c FROM scans s JOIN qr_points p ON p.id = s.qr_id WHERE p.world_id = ?').get(w.id).c,
      uniqueVisitors: db.prepare('SELECT COUNT(DISTINCT s.user_id) c FROM scans s JOIN qr_points p ON p.id = s.qr_id WHERE p.world_id = ?').get(w.id).c,
      perPoint: db.prepare(
        `SELECT p.name, p.code, COUNT(s.id) scans FROM qr_points p
         LEFT JOIN scans s ON s.qr_id = p.id WHERE p.world_id = ?
         GROUP BY p.id ORDER BY p.order_index`
      ).all(w.id),
    };
    return json(res, 200, { world: w, points, missions, badges, stats });
  }

  // Crear punt QR
  if (seg[0] === 'admin' && seg[1] === 'worlds' && seg[3] === 'points' && method === 'POST') {
    if (!requireAdmin()) return;
    const w = ownsWorld(Number(seg[2]));
    if (!w) return;
    const { name, kind, description, content, lat, lng, xp_reward, order_index, photos, video_url, panorama_url } = body;
    if (!name) return json(res, 400, { error: 'missing_name' });
    const code = `${w.slug}-${Math.random().toString(36).slice(2, 8)}`;
    const info = db.prepare(
      `INSERT INTO qr_points (world_id, code, name, kind, description, content, lat, lng, xp_reward, order_index, photos, video_url, panorama_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      w.id, code, name, kind || 'historia', description || null, content || null,
      lat ?? null, lng ?? null, xp_reward || 50,
      order_index ?? (db.prepare('SELECT COALESCE(MAX(order_index),0)+1 n FROM qr_points WHERE world_id = ?').get(w.id).n),
      photos || null, video_url || null, panorama_url || null
    );
    return json(res, 201, { point: db.prepare('SELECT * FROM qr_points WHERE id = ?').get(info.lastInsertRowid) });
  }

  // Editar / esborrar punt
  if (seg[0] === 'admin' && seg[1] === 'points' && seg.length === 3) {
    if (!requireAdmin()) return;
    const point = db.prepare('SELECT * FROM qr_points WHERE id = ?').get(Number(seg[2]));
    if (!point) return json(res, 404, { error: 'not_found' });
    if (!ownsWorld(point.world_id)) return;
    if (method === 'PUT') {
      const f = ['name', 'kind', 'description', 'content', 'lat', 'lng', 'xp_reward', 'order_index', 'photos', 'video_url', 'panorama_url'];
      const sets = [], vals = [];
      for (const k of f) if (k in body) { sets.push(`${k} = ?`); vals.push(body[k]); }
      if (sets.length) { vals.push(point.id); db.prepare(`UPDATE qr_points SET ${sets.join(', ')} WHERE id = ?`).run(...vals); }
      return json(res, 200, { point: db.prepare('SELECT * FROM qr_points WHERE id = ?').get(point.id) });
    }
    if (method === 'DELETE') {
      db.prepare('DELETE FROM qr_points WHERE id = ?').run(point.id);
      return json(res, 200, { ok: true });
    }
  }

  // Crear missió
  if (seg[0] === 'admin' && seg[1] === 'worlds' && seg[3] === 'missions' && method === 'POST') {
    if (!requireAdmin()) return;
    const w = ownsWorld(Number(seg[2]));
    if (!w) return;
    const { name, description, reward, xp_reward } = body;
    if (!name) return json(res, 400, { error: 'missing_name' });
    const info = db.prepare(
      'INSERT INTO missions (world_id, name, description, reward, xp_reward) VALUES (?, ?, ?, ?, ?)'
    ).run(w.id, name, description || null, reward || null, xp_reward || 250);
    return json(res, 201, { mission: db.prepare('SELECT * FROM missions WHERE id = ?').get(info.lastInsertRowid) });
  }

  // Esborrar missió
  if (seg[0] === 'admin' && seg[1] === 'missions' && seg.length === 3 && method === 'DELETE') {
    if (!requireAdmin()) return;
    const m = db.prepare('SELECT * FROM missions WHERE id = ?').get(Number(seg[2]));
    if (!m) return json(res, 404, { error: 'not_found' });
    if (!ownsWorld(m.world_id)) return;
    db.prepare('DELETE FROM missions WHERE id = ?').run(m.id);
    return json(res, 200, { ok: true });
  }

  // Crear insígnia
  if (seg[0] === 'admin' && seg[1] === 'worlds' && seg[3] === 'badges' && method === 'POST') {
    if (!requireAdmin()) return;
    const w = ownsWorld(Number(seg[2]));
    if (!w) return;
    const { name, icon, description, condition } = body;
    if (!name) return json(res, 400, { error: 'missing_name' });
    const info = db.prepare(
      'INSERT INTO badges (world_id, name, icon, description, condition) VALUES (?, ?, ?, ?, ?)'
    ).run(w.id, name, icon || '🏅', description || null, condition || 'manual');
    return json(res, 201, { badge: db.prepare('SELECT * FROM badges WHERE id = ?').get(info.lastInsertRowid) });
  }

  // Esborrar insígnia
  if (seg[0] === 'admin' && seg[1] === 'badges' && seg.length === 3 && method === 'DELETE') {
    if (!requireAdmin()) return;
    const b = db.prepare('SELECT * FROM badges WHERE id = ?').get(Number(seg[2]));
    if (!b) return json(res, 404, { error: 'not_found' });
    if (!ownsWorld(b.world_id)) return;
    db.prepare('DELETE FROM badges WHERE id = ?').run(b.id);
    return json(res, 200, { ok: true });
  }

  return json(res, 404, { error: 'route_not_found', path: pathname });
}

// ----------------------------- servidor -----------------------------
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    return await serveStatic(req, res, url.pathname);
  } catch (e) {
    console.error('Error:', e);
    json(res, 500, { error: 'server_error', message: e.message });
  }
});

server.listen(PORT, () => {
  console.log(`\n  🧭 EXPLORA en marxa  →  http://localhost:${PORT}`);
  console.log(`     Jugador:    http://localhost:${PORT}/`);
  console.log(`     Backoffice: http://localhost:${PORT}/admin`);
  console.log(`     Admin demo: admin@valls.cat / explora2027\n`);
});
