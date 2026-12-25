-- V4 Rule-Based Payout Delegation
-- Enforces per-order amount, daily cap, expiry, revocation, and one-execution-per-(rule, order) atomically.

CREATE TABLE IF NOT EXISTS payout_rules (
  rule_id                TEXT PRIMARY KEY,
  merchant_handle        TEXT NOT NULL REFERENCES merchants(handle) ON DELETE CASCADE,
  recipient_g            TEXT NOT NULL,
  amount_per_order_units TEXT NOT NULL,
  daily_cap_units        TEXT NOT NULL,
  expires_at             TIMESTAMPTZ NOT NULL,
  revoked                BOOLEAN NOT NULL DEFAULT FALSE,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payout_rule_executions (
  execution_id     TEXT PRIMARY KEY,
  rule_id          TEXT NOT NULL REFERENCES payout_rules(rule_id) ON DELETE CASCADE,
  order_id         TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  day_bucket       TEXT NOT NULL,
  amount_units     TEXT NOT NULL,
  status           TEXT NOT NULL CHECK (status IN ('reserved', 'sent', 'failed')),
  stellar_tx_hash  TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (rule_id, order_id)
);

CREATE INDEX IF NOT EXISTS idx_payout_rule_exec_day
  ON payout_rule_executions (rule_id, day_bucket);
