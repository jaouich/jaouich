CREATE TABLE IF NOT EXISTS users (
  uid TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT '{}',
  ent TEXT NOT NULL DEFAULT '{}',
  wallet_pi TEXT NOT NULL DEFAULT '{"earned":0,"available":0,"withdrawn":0}',
  wallet TEXT NOT NULL DEFAULT '',
  week TEXT NOT NULL DEFAULT '',
  weekly_score REAL NOT NULL DEFAULT 0,
  saved_at INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS users_week_score ON users(week, weekly_score DESC);
CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  username TEXT NOT NULL,
  item TEXT NOT NULL,
  label TEXT NOT NULL,
  amount REAL NOT NULL,
  status TEXT NOT NULL,
  txid TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  completed_at TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS payments_uid ON payments(uid);
CREATE INDEX IF NOT EXISTS payments_status_time ON payments(status, completed_at);
CREATE TABLE IF NOT EXISTS withdrawals (
  id TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  username TEXT NOT NULL,
  address TEXT NOT NULL,
  amount REAL NOT NULL,
  status TEXT NOT NULL,
  txid TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS withdrawals_uid ON withdrawals(uid);
CREATE TABLE IF NOT EXISTS payouts (
  id TEXT PRIMARY KEY,
  winner TEXT NOT NULL,
  address TEXT NOT NULL,
  amount REAL NOT NULL,
  txid TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS conversions (
  id TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  crystals REAL NOT NULL,
  pi REAL NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS conversions_uid ON conversions(uid);
ALTER TABLE users ADD COLUMN referred_by TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN ref_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN ref_earned REAL NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN ref_pending REAL NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN ref_paid INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS users_referred_by ON users(referred_by);
CREATE INDEX IF NOT EXISTS users_username ON users(username);
