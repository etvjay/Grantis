-- Durable buyer SIWE sessions and Ed25519 private membership credential revocations.
-- Ensures logins and revocations survive API restarts and work across multiple instances.

CREATE TABLE IF NOT EXISTS buyer_sessions (
  token_hash   TEXT PRIMARY KEY,
  wallet       TEXT NOT NULL,
  expires_at   TIMESTAMPTZ NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_buyer_sessions_expires
  ON buyer_sessions (expires_at);

CREATE TABLE IF NOT EXISTS revoked_credentials (
  credential_id   TEXT PRIMARY KEY,
  merchant_handle TEXT NOT NULL,
  revoked_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
