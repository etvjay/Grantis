-- V8 Standby Seats, V9 New Date Your Choice, V10 Round Statement
-- Real Postgres tables with strict uniqueness invariants; zero funds held while waiting.

-- V8: Time-limited vacancy offers (one active offer per vacancy_id at a time)
CREATE TABLE IF NOT EXISTS standby_offers (
  offer_id          TEXT PRIMARY KEY,
  cohort_id         TEXT NOT NULL,
  vacancy_id        TEXT NOT NULL,
  recipient_address TEXT NOT NULL,
  status            TEXT NOT NULL CHECK (status IN ('offered', 'accepted', 'expired', 'declined')),
  expires_at        TIMESTAMPTZ NOT NULL,
  funding_tx_hash   TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at       TIMESTAMPTZ
);

-- Prevents overlapping active or filled offers for the exact same vacancy
CREATE UNIQUE INDEX IF NOT EXISTS uniq_standby_active_offer
  ON standby_offers (vacancy_id)
  WHERE status IN ('offered', 'accepted');

-- V9: Reschedule proposals on an existing booking (one agreed outcome: moved OR refunded)
CREATE TABLE IF NOT EXISTS reschedule_proposals (
  proposal_id        TEXT PRIMARY KEY,
  order_id           TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  old_date           TIMESTAMPTZ NOT NULL,
  new_date           TIMESTAMPTZ NOT NULL,
  response_deadline  TIMESTAMPTZ NOT NULL,
  refund_terms       TEXT NOT NULL,
  status             TEXT NOT NULL CHECK (status IN ('pending', 'moved', 'refunded')),
  response_reason    TEXT,
  resolved_at        TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (order_id, proposal_id)
);

-- V10: Confirmed sponsor-round ledger movements (student contributions tracked separately, never in sponsor spend)
CREATE TABLE IF NOT EXISTS round_ledger_events (
  event_id           TEXT PRIMARY KEY,
  round_id           TEXT NOT NULL,
  event_type         TEXT NOT NULL CHECK (
    event_type IN (
      'opening_fund',
      'sponsor_reserve',
      'sponsor_spend',
      'sponsor_release_available',
      'sponsor_withdraw',
      'student_payment',
      'student_refund'
    )
  ),
  amount_units       TEXT NOT NULL,
  ledger_sequence    BIGINT,
  tx_hash            TEXT,
  po_reference       TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_round_ledger_round
  ON round_ledger_events (round_id, created_at);
