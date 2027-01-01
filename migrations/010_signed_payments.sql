-- Payments Grantis sent for a buyer, so each one goes once and none is forgotten on its way.
-- `nonce` is the number USDC gives a signature. It can only be used once on each chain.

CREATE TABLE IF NOT EXISTS gas_travel (
  chain       TEXT NOT NULL,
  nonce       TEXT NOT NULL,
  tx_hash     TEXT NOT NULL,
  order_code  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (chain, nonce)
);

CREATE INDEX IF NOT EXISTS idx_gas_travel_open ON gas_travel (created_at) WHERE order_code IS NULL;
