// ❄️ Ma'lumotlar bazasi (SQLite — better-sqlite3, cPanel/eski Node'da ham ishlaydi)
// bot.js, app.js, web.js — hammasi SHU bitta game.db ni baham ko'radi.
const path = require('path');
const Database = require('better-sqlite3');

const db = new Database(path.join(__dirname, 'game.db'));

// bot va sayt birga yozganda xavfsiz bo'lishi uchun
db.pragma('journal_mode = WAL');

db.exec(`
CREATE TABLE IF NOT EXISTS players (
  tg_id         INTEGER PRIMARY KEY,
  username      TEXT,
  first_name    TEXT,
  last_name     TEXT,
  phone_hash    TEXT UNIQUE,
  login_email   TEXT UNIQUE,
  gender        TEXT,
  joined_at     INTEGER,
  last_active   INTEGER,
  alive         INTEGER DEFAULT 1,
  days_survived INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS login_codes (
  tg_id      INTEGER,
  code       TEXT,
  expires_at INTEGER
);

CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  tg_id      INTEGER,
  created_at INTEGER
);

CREATE TABLE IF NOT EXISTS stones (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  tg_id      INTEGER,
  name       TEXT,
  days       INTEGER,
  x          INTEGER,
  y          INTEGER,
  created_at INTEGER
);

-- admin sozlamalari (o'yin boshlanishi, davomiyligi va h.k.)
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT
);
`);

// eski bazaga yangi ustunlar (bo'lmasa qo'shamiz)
for (const col of ['x INTEGER DEFAULT 0', 'y INTEGER DEFAULT 0', 'activated_day TEXT']) {
  try { db.exec(`ALTER TABLE players ADD COLUMN ${col};`); } catch (e) { /* allaqachon bor */ }
}

module.exports = db;
