import { db } from './db.js';
import { XP } from './levels.js';

// Atorga una insígnia si encara no la té. Retorna la insígnia si és nova.
function grantBadge(userId, badge) {
  if (!badge) return null;
  const exists = db
    .prepare('SELECT 1 FROM user_badges WHERE user_id = ? AND badge_id = ?')
    .get(userId, badge.id);
  if (exists) return null;
  db.prepare('INSERT INTO user_badges (user_id, badge_id) VALUES (?, ?)').run(userId, badge.id);
  return badge;
}

function addXp(userId, amount) {
  db.prepare('UPDATE users SET xp = xp + ? WHERE id = ?').run(amount, userId);
}

// Compta quants punts del món ha escanejat l'usuari.
function worldProgress(userId, worldId) {
  const total = db
    .prepare('SELECT COUNT(*) c FROM qr_points WHERE world_id = ?')
    .get(worldId).c;
  const done = db
    .prepare(
      `SELECT COUNT(*) c FROM scans s
       JOIN qr_points p ON p.id = s.qr_id
       WHERE s.user_id = ? AND p.world_id = ?`
    )
    .get(userId, worldId).c;
  return { total, done };
}

// Processa l'escaneig d'un QR per un usuari. Transaccional.
export function scanPoint(userId, code) {
  const point = db.prepare('SELECT * FROM qr_points WHERE code = ?').get(code);
  if (!point) return { error: 'not_found' };
  const world = db.prepare('SELECT * FROM worlds WHERE id = ?').get(point.world_id);

  const already = db
    .prepare('SELECT 1 FROM scans WHERE user_id = ? AND qr_id = ?')
    .get(userId, point.id);

  const result = {
    point,
    world,
    already: !!already,
    xpGained: 0,
    newBadges: [],
    worldCompleted: false,
  };

  if (already) return result;

  db.exec('BEGIN');
  try {
    db.prepare('INSERT INTO scans (user_id, qr_id) VALUES (?, ?)').run(userId, point.id);
    addXp(userId, point.xp_reward);
    result.xpGained += point.xp_reward;

    // Insígnies condicionades a aquest punt
    const pointBadges = db
      .prepare('SELECT * FROM badges WHERE world_id = ? AND condition = ?')
      .all(world.id, `point:${code}`);
    for (const b of pointBadges) {
      const nb = grantBadge(userId, b);
      if (nb) result.newBadges.push(nb);
    }

    // Comprovació de territori complet
    const { total, done } = worldProgress(userId, world.id);
    if (total > 0 && done >= total) {
      result.worldCompleted = true;
      addXp(userId, XP.worldComplete);
      result.xpGained += XP.worldComplete;
      const wcBadges = db
        .prepare('SELECT * FROM badges WHERE world_id = ? AND condition = ?')
        .all(world.id, 'world_complete');
      for (const b of wcBadges) {
        const nb = grantBadge(userId, b);
        if (nb) result.newBadges.push(nb);
      }
    }

    db.exec('COMMIT');
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch {}
    throw e;
  }

  return result;
}

export function completeMission(userId, missionId) {
  const mission = db.prepare('SELECT * FROM missions WHERE id = ?').get(missionId);
  if (!mission) return { error: 'not_found' };
  const done = db
    .prepare('SELECT 1 FROM user_missions WHERE user_id = ? AND mission_id = ?')
    .get(userId, missionId);
  if (done) return { mission, already: true, xpGained: 0 };

  db.prepare('INSERT INTO user_missions (user_id, mission_id) VALUES (?, ?)').run(userId, missionId);
  addXp(userId, mission.xp_reward);
  return { mission, already: false, xpGained: mission.xp_reward };
}

export { worldProgress };
