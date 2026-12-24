-- Paid -> Granted migration 002: atomic invoice tag sequence, durable cursors, SIWE nonces, receipt token hash

CREATE SEQUENCE IF NOT EXISTS invoice_tag_seq START 1;

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS receipt_token_hash TEXT,
  ADD COLUMN IF NOT EXISTS sac_from_contract TEXT,
  ADD COLUMN IF NOT EXISTS sac_to_account TEXT,
  ADD COLUMN IF NOT EXISTS sac_to_muxed_id TEXT,
  ADD COLUMN IF NOT EXISTS stellar_ledger_closed_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS cursors (
  name       TEXT PRIMARY KEY,
  cursor_val TEXT,
  ledger_seq BIGINT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS siwe_nonces (
  nonce      TEXT PRIMARY KEY,
  wallet     TEXT NOT NULL,
  message    TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at    TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS approval_challenges (
  id             TEXT PRIMARY KEY,
  order_id       TEXT NOT NULL REFERENCES orders(id),
  nonce          TEXT NOT NULL,
  payload_hash   TEXT NOT NULL,
  expires_at     TIMESTAMPTZ NOT NULL,
  consumed_at    TIMESTAMPTZ
);
