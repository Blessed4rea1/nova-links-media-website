-- Nova Links Media — Cloudflare D1 schema
-- Apply with:  npx wrangler d1 execute nova-links-db --remote --file=./schema.sql

CREATE TABLE IF NOT EXISTS creators (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT NOT NULL DEFAULT (datetime('now')),
  status           TEXT NOT NULL DEFAULT 'new',   -- new | contacted | in_progress | active | archived
  full_name        TEXT NOT NULL,
  email            TEXT NOT NULL UNIQUE,
  phone            TEXT,
  country          TEXT,
  primary_platform TEXT,
  handle           TEXT,
  profile_url      TEXT,
  followers_range  TEXT,
  niche            TEXT,
  other_platforms  TEXT,
  message          TEXT,
  marketing_opt_in INTEGER NOT NULL DEFAULT 0,
  consent_at       TEXT,
  notes            TEXT,                           -- internal notes from the admin dashboard
  ip_hash          TEXT,                           -- salted hash, used only for rate limiting
  user_agent       TEXT
);
CREATE INDEX IF NOT EXISTS idx_creators_updated ON creators (updated_at);
CREATE INDEX IF NOT EXISTS idx_creators_ip ON creators (ip_hash, updated_at);

CREATE TABLE IF NOT EXISTS brands (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT NOT NULL DEFAULT (datetime('now')),
  status           TEXT NOT NULL DEFAULT 'new',
  company_name     TEXT NOT NULL,
  contact_name     TEXT NOT NULL,
  email            TEXT NOT NULL,
  phone            TEXT,
  website          TEXT,
  industry         TEXT,
  budget_range     TEXT,
  goal             TEXT,
  timeline         TEXT,
  message          TEXT,
  marketing_opt_in INTEGER NOT NULL DEFAULT 0,
  consent_at       TEXT,
  notes            TEXT,
  ip_hash          TEXT,
  user_agent       TEXT
);
CREATE INDEX IF NOT EXISTS idx_brands_updated ON brands (updated_at);
CREATE INDEX IF NOT EXISTS idx_brands_ip ON brands (ip_hash, updated_at);

-- Keep updated_at fresh when the admin changes status / notes
CREATE TRIGGER IF NOT EXISTS trg_creators_touch AFTER UPDATE OF status, notes ON creators
BEGIN UPDATE creators SET updated_at = datetime('now') WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS trg_brands_touch AFTER UPDATE OF status, notes ON brands
BEGIN UPDATE brands SET updated_at = datetime('now') WHERE id = NEW.id; END;
