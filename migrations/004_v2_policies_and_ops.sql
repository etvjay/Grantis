-- v2 Scoped Delegation Policies & Persistent Grant Attempt Audit Log
-- Off-chain policy enforcement mirrors future Protocol 27 scoped authorization bounds.

CREATE TABLE IF NOT EXISTS delegation_policies (
  policy_id              TEXT PRIMARY KEY,
  merchant_handle        TEXT NOT NULL REFERENCES merchants(handle) ON DELETE CASCADE,
  allowed_route_hash     TEXT NOT NULL,
  allowed_duration_secs  INTEGER NOT NULL CHECK (allowed_duration_secs > 0),
  daily_grant_cap        INTEGER NOT NULL CHECK (daily_grant_cap > 0),
  expires_at             TIMESTAMPTZ NOT NULL,
  revoked                BOOLEAN NOT NULL DEFAULT FALSE,
  created_by             TEXT NOT NULL,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_delegation_policies_handle
  ON delegation_policies (merchant_handle);

CREATE TABLE IF NOT EXISTS grant_attempts (
  attempt_id             TEXT PRIMARY KEY,
  order_id               TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  policy_id              TEXT REFERENCES delegation_policies(policy_id) ON DELETE SET NULL,
  mode                   TEXT NOT NULL CHECK (mode IN ('passkey', 'delegation')),
  status                 TEXT NOT NULL CHECK (status IN ('submitted', 'delivered', 'failed', 'rejected')),
  stellar_tx_hash        TEXT,
  fuji_tx_hash           TEXT,
  error_reason           TEXT,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_grant_attempts_order
  ON grant_attempts (order_id, created_at DESC);
