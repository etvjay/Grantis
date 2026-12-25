# V4 Proof: Rule-Based Payout Delegation (`3 USDC/order`, `30 USDC/day`, Revocable)

## Schema (`migrations/007_v4_payout_rules.sql`)
- `payout_rules` — merchant handle, recipient Stellar `G`-address, exact `amount_per_order_units`, `daily_cap_units`, `expires_at`, `revoked`.
- `payout_rule_executions` — `UNIQUE (rule_id, order_id)` so retries never double-count against the daily cap.
- Enforced atomically in Postgres under a `SELECT ... FOR UPDATE` row lock on `payout_rules`.

## Live Neon Postgres Verification (`wispy-haze-04230548`)
13 live public tables verified after applying migration `007`.

Rule tested: `3.0000000` USDC (`30000000`) per settled order, `30.0000000` USDC (`300000000`) daily cap, expires `2027-01-01T23:59:59.000Z`.

| Probe | Expected | Live Result |
| --- | --- | --- |
| Sales #1–#10 | All 10 allowed (`30 USDC` spent) | `firstTenAllowed: true`, `spentAfterTen: "300000000"` |
| **Sale #11** | **Blocked, stops for manual approval** | `allowed: false`, `reason: "daily_cap_exceeded"`, `action: "manual_approval"`, `remainingDailyUnits: "0"` |
| Retry Sale #10 | Idempotent replay, not blocked by cap | `allowed: true`, `idempotentReplay: true`, `executionId: "exec_v4_10"` |
| Wrong amount (`4 USDC`) | Blocked | `allowed: false`, `reason: "amount_mismatch"`, `action: "manual_approval"` |
| Past expiry (`2027-01-02`) | Blocked | `allowed: false`, `reason: "rule_expired"`, `action: "manual_approval"` |
| Revoked rule | Blocked | `allowed: false`, `reason: "rule_revoked"`, `action: "manual_approval"` |

Synthetic V4 test rows were cleaned up after the run.

## API Routes
- `POST /v1/payout-rules` (operator-authenticated) — create a rule.
- `POST /v1/payout-rules/:id/revoke` (operator-authenticated) — revoke immediately.
- `POST /v1/payout-rules/:id/execute` (operator-authenticated) — requires `paymentStatus === "paid"`; returns `200` with reservation when allowed or `409` with `action: "manual_approval"` when blocked.
