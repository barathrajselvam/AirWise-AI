/**
 * SQLite schema and connection (node:sqlite, no external database server).
 * The schema is created on startup; pilot cities are seeded once.
 */
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export type Db = DatabaseSync;

const SCHEMA = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','coordinator','admin')),
  language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en','hi')),
  alert_threshold INTEGER NOT NULL DEFAULT 201,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cities (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_hi TEXT NOT NULL,
  state TEXT NOT NULL,
  lat REAL NOT NULL,
  lon REAL NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1
);
-- state_hi, population, featured and source are added by the migration in openDatabase().

CREATE TABLE IF NOT EXISTS households (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  city_id TEXT NOT NULL REFERENCES cities(id),
  profile_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS household_members (
  household_id INTEGER NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('admin','member')),
  PRIMARY KEY (household_id, user_id)
);

CREATE TABLE IF NOT EXISTS household_invites (
  code_hash TEXT PRIMARY KEY,
  household_id INTEGER NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_actions (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action_key TEXT NOT NULL,
  input_json TEXT NOT NULL,
  result_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sensors (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  room TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS indoor_readings (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sensor_id INTEGER REFERENCES sensors(id) ON DELETE CASCADE,
  room TEXT NOT NULL,
  pm25 REAL NOT NULL,
  co2 REAL,
  humidity REAL,
  source TEXT NOT NULL CHECK (source IN ('sensor','manual')),
  observed_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS purifier_filters (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  installed_on TEXT NOT NULL,
  interval_days INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  dedupe_key TEXT NOT NULL,
  read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, dedupe_key)
);

CREATE TABLE IF NOT EXISTS communities (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  city_id TEXT NOT NULL REFERENCES cities(id),
  area TEXT NOT NULL,
  created_by INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS community_members (
  community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('coordinator','member')),
  PRIMARY KEY (community_id, user_id)
);

CREATE TABLE IF NOT EXISTS pollution_reports (
  id INTEGER PRIMARY KEY,
  community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
  reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  location_text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unverified' CHECK (status IN ('unverified','verified','rejected')),
  reviewed_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS community_activities (
  id INTEGER PRIMARY KEY,
  community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  happens_on TEXT NOT NULL,
  created_by INTEGER NOT NULL REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS activity_participants (
  activity_id INTEGER NOT NULL REFERENCES community_activities(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (activity_id, user_id)
);

CREATE TABLE IF NOT EXISTS ai_runs (
  id INTEGER PRIMARY KEY,
  intent TEXT NOT NULL,
  agents TEXT NOT NULL,
  engine TEXT NOT NULL,
  safety TEXT NOT NULL,
  latency_ms INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY,
  actor_id INTEGER,
  action TEXT NOT NULL,
  resource TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_readings_user ON indoor_readings(user_id, observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_actions_user ON user_actions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_community ON pollution_reports(community_id, status);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, read, created_at DESC);
`;

/**
 * Pilot cities from the blueprint (§29), featured in the city picker. Any other Indian
 * city is added on demand from the Open-Meteo Geocoding API (see lib/cities.ts).
 * Populations are GeoNames figures, used only to order lists.
 */
const SEED_CITIES = [
  ['delhi', 'Delhi NCR', 'दिल्ली एनसीआर', 'Delhi', 'दिल्ली', 28.6139, 77.209, 10927986],
  ['mumbai', 'Mumbai', 'मुंबई', 'Maharashtra', 'महाराष्ट्र', 19.076, 72.8777, 12691836],
  ['bengaluru', 'Bengaluru', 'बेंगलुरु', 'Karnataka', 'कर्नाटक', 12.9716, 77.5946, 5104047],
  ['lucknow', 'Lucknow', 'लखनऊ', 'Uttar Pradesh', 'उत्तर प्रदेश', 26.8467, 80.9462, 2472011],
] as const;

/** Columns added after the first release; applied to older databases on start-up. */
const CITY_COLUMNS: Array<[string, string]> = [
  ['state_hi', 'TEXT'],
  ['population', 'INTEGER'],
  ['featured', 'INTEGER NOT NULL DEFAULT 0'],
  ['source', "TEXT NOT NULL DEFAULT 'seed'"],
];

/** Opens (or creates) the database, applies the schema and any new columns, and seeds the pilot cities. */
export function openDatabase(path: string): Db {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec(SCHEMA);
  const existing = new Set((db.prepare('PRAGMA table_info(cities)').all() as Array<{ name: string }>).map((c) => c.name));
  for (const [column, type] of CITY_COLUMNS) if (!existing.has(column)) db.exec(`ALTER TABLE cities ADD COLUMN ${column} ${type}`);
  const upgrading = existing.size > 0 && !existing.has('featured');

  // Insert pilot cities once; fill in new columns on older databases without overriding admin changes.
  const insert = db.prepare(
    `INSERT INTO cities (id, name, name_hi, state, state_hi, lat, lon, population, featured, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'seed')
     ON CONFLICT(id) DO UPDATE SET state_hi = COALESCE(cities.state_hi, excluded.state_hi), population = COALESCE(cities.population, excluded.population)`,
  );
  for (const city of SEED_CITIES) insert.run(...city);
  if (upgrading) db.exec("UPDATE cities SET featured = 1 WHERE source = 'seed'");
  return db;
}

/** Records an administrative or security-relevant action in the audit log. */
export function audit(db: Db, actorId: number | null, action: string, resource: string, detail = ''): void {
  db.prepare('INSERT INTO audit_logs (actor_id, action, resource, detail) VALUES (?, ?, ?, ?)').run(
    actorId,
    action,
    resource,
    detail.slice(0, 500),
  );
}
