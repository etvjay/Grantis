-- Paid -> Granted v2 migration 003: versioned multi-merchant @handle registry

CREATE TABLE IF NOT EXISTS merchants (
  handle                TEXT PRIMARY KEY,
  active_version        INTEGER NOT NULL DEFAULT 1,
  payout_account_g      TEXT NOT NULL,
  router_contract_id    TEXT NOT NULL,
  pass_contract_address TEXT NOT NULL,
  default_price_evm     TEXT NOT NULL,
  default_price_stellar TEXT NOT NULL,
  status                TEXT NOT NULL DEFAULT 'active',
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS merchant_versions (
  handle                TEXT NOT NULL REFERENCES merchants(handle),
  version               INTEGER NOT NULL,
  payout_account_g      TEXT NOT NULL,
  router_contract_id    TEXT NOT NULL,
  pass_contract_address TEXT NOT NULL,
  updated_by            TEXT NOT NULL,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (handle, version)
);

INSERT INTO merchants (
  handle, active_version, payout_account_g, router_contract_id,
  pass_contract_address, default_price_evm, default_price_stellar
) VALUES (
  '@studio', 1,
  'GARWEYGOAWKEUAWSNCPO4ZQXFBDUZO2232HNHLSIRGSBM6LPCQDFYSBR',
  'CC24A5VBX2EGRLH5SREUES6NIULCZL56G2YDHPTY26V7IIUQVUJDTCRD',
  '0xeA4673e5Add91ebcA740635C4dEAF6aa8013f389',
  '10000000',
  '100000000'
) ON CONFLICT (handle) DO NOTHING;

INSERT INTO merchant_versions (
  handle, version, payout_account_g, router_contract_id, pass_contract_address, updated_by
) VALUES (
  '@studio', 1,
  'GARWEYGOAWKEUAWSNCPO4ZQXFBDUZO2232HNHLSIRGSBM6LPCQDFYSBR',
  'CC24A5VBX2EGRLH5SREUES6NIULCZL56G2YDHPTY26V7IIUQVUJDTCRD',
  '0xeA4673e5Add91ebcA740635C4dEAF6aa8013f389',
  'bootstrap'
) ON CONFLICT (handle, version) DO NOTHING;
