-- Paid -> Granted core relational schema (Postgres reference; mirrored in services/api SQLite store)

CREATE TABLE IF NOT EXISTS orders (
  id                     TEXT PRIMARY KEY,
  order_key              TEXT NOT NULL UNIQUE,
  route_hash             TEXT NOT NULL,
  offer_id               TEXT NOT NULL,
  merchant_handle        TEXT NOT NULL,
  buyer_fuji_wallet      TEXT NOT NULL,
  payout_account_g       TEXT NOT NULL,
  invoice_tag            BIGINT NOT NULL UNIQUE,
  invoice_muxed_m        TEXT NOT NULL UNIQUE,
  net_due_evm_units      TEXT NOT NULL,
  net_due_stellar_units  TEXT NOT NULL,
  pass_duration_seconds  BIGINT NOT NULL,
  expires_at             TIMESTAMPTZ NOT NULL,

  -- Independent Track 1: Payment (Avalanche Fuji -> Stellar Testnet via CCTP V2)
  payment_status         TEXT NOT NULL DEFAULT 'awaiting_payment',
  fuji_burn_tx_hash      TEXT,
  cctp_nonce             TEXT,
  cctp_message_hex       TEXT,
  cctp_attestation_hex   TEXT,
  stellar_forward_tx_hash TEXT,
  stellar_ledger_seq     BIGINT,
  stellar_event_index    INTEGER,
  stellar_settled_amount TEXT,
  settlement_ref         TEXT,
  payment_review_reason  TEXT,

  -- Independent Track 2: Grant (Stellar Testnet -> Avalanche Fuji via Axelar GMP)
  grant_status           TEXT NOT NULL DEFAULT 'not_ready',
  stellar_approval_tx_hash TEXT,
  axelar_command_id      TEXT,
  payload_hash           TEXT,
  fuji_grant_tx_hash     TEXT,
  fuji_grant_block       BIGINT,
  pass_granted_at        TIMESTAMPTZ,
  pass_expires_at        TIMESTAMPTZ,

  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_buyer_wallet ON orders (buyer_fuji_wallet);
CREATE INDEX IF NOT EXISTS idx_orders_payment_status ON orders (payment_status);
CREATE INDEX IF NOT EXISTS idx_orders_grant_status ON orders (grant_status);
