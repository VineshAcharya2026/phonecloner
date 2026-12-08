-- Phone Cloner schema (MySQL 8+ / sql.js SQLite-compatible subset)

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(36) PRIMARY KEY,
  email VARCHAR(320) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  email_verified INTEGER NOT NULL DEFAULT 0,
  last_login_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  token_hash VARCHAR(64) NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  user_agent TEXT,
  ip_address TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS devices (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('source', 'destination')),
  device_name TEXT NOT NULL,
  platform TEXT NOT NULL DEFAULT 'android',
  model TEXT,
  manufacturer TEXT,
  os_version TEXT,
  app_version TEXT,
  device_fingerprint_hash TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'paired', 'disconnected', 'revoked')),
  paired_at TEXT,
  last_seen_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pairing_tokens (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  session_id VARCHAR(36),
  token_hash VARCHAR(64) NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('source', 'destination', 'join')),
  expires_at TEXT NOT NULL,
  consumed_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS migration_sessions (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  source_device_id VARCHAR(36),
  destination_device_id VARCHAR(36),
  status VARCHAR(20) NOT NULL DEFAULT 'created'
    CHECK (status IN (
      'created', 'pairing', 'permissions', 'selecting', 'transferring',
      'completed', 'failed', 'cancelled'
    )),
  selected_categories_json VARCHAR(4096) NOT NULL DEFAULT '[]',
  permission_state_json VARCHAR(4096) NOT NULL DEFAULT '{}',
  totals_json VARCHAR(4096) NOT NULL DEFAULT '{}',
  progress_json VARCHAR(4096) NOT NULL DEFAULT '{}',
  error_message TEXT,
  started_at TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS transfer_items (
  id VARCHAR(36) PRIMARY KEY,
  session_id VARCHAR(36) NOT NULL,
  category VARCHAR(30) NOT NULL
    CHECK (category IN ('contacts', 'photos', 'videos', 'documents', 'audio', 'sms', 'call_history')),
  item_key VARCHAR(512) NOT NULL,
  display_name TEXT NOT NULL,
  mime_type TEXT,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'transferring', 'completed', 'failed', 'skipped')),
  error_message TEXT,
  metadata_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS temp_files (
  id VARCHAR(36) PRIMARY KEY,
  session_id VARCHAR(36) NOT NULL,
  user_id VARCHAR(36) NOT NULL,
  category VARCHAR(30) NOT NULL,
  original_name TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  checksum_sha256 TEXT,
  encrypted INTEGER NOT NULL DEFAULT 1,
  expires_at TEXT NOT NULL,
  deleted_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(36) PRIMARY KEY,
  actor_user_id VARCHAR(36),
  action VARCHAR(120) NOT NULL,
  resource_type VARCHAR(80),
  resource_id VARCHAR(64),
  ip_address TEXT,
  user_agent TEXT,
  metadata_json TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_devices_user ON devices(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON migration_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_transfer_session ON transfer_items(session_id);
CREATE INDEX IF NOT EXISTS idx_temp_expires ON temp_files(expires_at);
CREATE INDEX IF NOT EXISTS idx_pairing_hash ON pairing_tokens(token_hash);
