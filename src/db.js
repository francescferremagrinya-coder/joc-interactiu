import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, '..', 'data');
mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(join(DATA_DIR, 'explora.db'));

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      name          TEXT NOT NULL,
      email         TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role          TEXT NOT NULL DEFAULT 'player',  -- 'player' | 'admin'
      xp            INTEGER NOT NULL DEFAULT 0,
      created_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS worlds (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      slug         TEXT NOT NULL UNIQUE,
      name         TEXT NOT NULL,
      subtitle     TEXT,
      description  TEXT,
      logo         TEXT,           -- emoji o URL
      color        TEXT DEFAULT '#2f7d52',
      owner_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
      published    INTEGER NOT NULL DEFAULT 1,
      created_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS qr_points (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      world_id     INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
      code         TEXT NOT NULL UNIQUE,   -- token dins del QR físic
      name         TEXT NOT NULL,
      kind         TEXT DEFAULT 'historia', -- historia | curiositat | llegenda | repte | missio
      description  TEXT,
      content      TEXT,
      lat          REAL,
      lng          REAL,
      xp_reward    INTEGER NOT NULL DEFAULT 50,
      order_index  INTEGER NOT NULL DEFAULT 0,
      photos       TEXT,   -- URLs separades per salt de línia
      video_url    TEXT,
      panorama_url TEXT,   -- imatge panoràmica per al visor 360
      created_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS missions (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      world_id     INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
      name         TEXT NOT NULL,
      description  TEXT,
      reward       TEXT,            -- recompensa física/digital (text)
      xp_reward    INTEGER NOT NULL DEFAULT 250,
      created_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS badges (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      world_id     INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
      name         TEXT NOT NULL,
      icon         TEXT DEFAULT '🏅',
      description  TEXT,
      -- condició: 'world_complete' o 'point:<code>' o 'manual'
      condition    TEXT NOT NULL DEFAULT 'manual',
      created_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS scans (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      qr_id       INTEGER NOT NULL REFERENCES qr_points(id) ON DELETE CASCADE,
      scanned_at  TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, qr_id)
    );

    CREATE TABLE IF NOT EXISTS user_badges (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      badge_id   INTEGER NOT NULL REFERENCES badges(id) ON DELETE CASCADE,
      earned_at  TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, badge_id)
    );

    CREATE TABLE IF NOT EXISTS user_missions (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      mission_id   INTEGER NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
      completed_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, mission_id)
    );
  `);

  // Migració suau: afegeix columnes de contingut audiovisual si falten
  // (bases de dades creades abans d'incorporar fotos/vídeo/360).
  const cols = db.prepare("PRAGMA table_info(qr_points)").all().map((c) => c.name);
  for (const [col, def] of [['photos', 'TEXT'], ['video_url', 'TEXT'], ['panorama_url', 'TEXT']]) {
    if (!cols.includes(col)) db.exec(`ALTER TABLE qr_points ADD COLUMN ${col} ${def}`);
  }
}
