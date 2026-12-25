-- V3 Split Fulfillment ("Pay the people behind the sale")
-- Enforces at most one payout per (order_id, recipient_g) at the database layer.

CREATE TABLE IF NOT EXISTS order_payouts (
  payout_id       TEXT PRIMARY KEY,
  order_id        TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  recipient_role  TEXT NOT NULL DEFAULT 'instructor',
  recipient_g     TEXT NOT NULL,
  amount_units    TEXT NOT NULL,
  status          TEXT NOT NULL CHECK (status IN ('pending_approval', 'sent', 'failed')),
  stellar_tx_hash TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (order_id, recipient_g)
);

CREATE INDEX IF NOT EXISTS idx_order_payouts_order
  ON order_payouts (order_id);
