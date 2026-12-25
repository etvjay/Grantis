# V7–V10 Live Proofs (Zero Mocks, Zero Simulations)

## V7 — Sponsored Cohorts (`GrantisSponsoredCohort`, Stellar Testnet)
- **Contract ID:** `CCJOVJ2NRUHDYDNKLCQGCRXKSJW4UIM2XYEXZ2P7GU4JTVHU7XC6BYTY`
- **WASM:** `10,547 bytes` optimized (hash `bac018c836feb3fada8f6b698cd14456f4cbbfd6042395c289ab7c248e649046`)
- **`initialize`:** [`ad8e23b3...ab32`](https://stellar.expert/explorer/testnet/tx/ad8e23b3fd35e82f8dbed316d9a9d16aed59fbd5b00f2d62818a1be0eb3fab32)

Live funded `2.0 + 2.0 = 4.0` test USDC cohort (`min_seats = 2`, 1 seat funded → `Canceled` → `Refunded` → `withdraw_unused_budget`):
- `create_cohort`: [`86804557...8a7c`](https://stellar.expert/explorer/testnet/tx/86804557a1375f3db2e8f86c48b52d1a90a4b258f1814b255760c4dd80378a7c)
- `fund_seat` (`funded_seats = 1`): [`329f2b0b...35d9`](https://stellar.expert/explorer/testnet/tx/329f2b0bc44561817c25d4d8b724768720c90b1dadd25c1ba729f9b1231c35d9)
- `finalize` (`status = 2 / Canceled`): [`0491d04b...92b`](https://stellar.expert/explorer/testnet/tx/0491d04b85565dfbc4a75b5a328f235c80f7b04caa1e73a5013751de3998792b)
- `settle_seat` (`outcome = 2 / Refunded`): [`4e5afd12...bff5`](https://stellar.expert/explorer/testnet/tx/4e5afd124d50d710e7b6f5054709ce4abfda5c461184612e73b0a18ca349bff5)
- `withdraw_unused_budget` (`20000000`): [`2916818b...2d42`](https://stellar.expert/explorer/testnet/tx/2916818b8cdc969601507387426231cd4416c2e2b9658ff46576241a15882d42)
- Final balances: `@pilot = 70000000`, `student = 30000000`, `contract = 0`
- Confirmed 2-seat path (`studio = 200000000`, retry no-op, `contract = 0`) verified in `cargo test --manifest-path contracts/stellar-sponsored-cohort/Cargo.toml` (**2/2**).

## V8, V9, V10 — Live Neon Postgres Proofs (`migrations/008_v8_v9_v10_cohorts.sql`, 16 live tables)

### V8 — Standby Seats (`standby_offers` + unique partial index)
- First offer expired: `reason: "offer_expired"`
- Second offer accepted once: `accepted: true`
- Overlapping active offer rejected by Postgres unique partial index: `overlapBlocked: true`

### V9 — New Date, Your Choice (`reschedule_proposals`)
- Attendee chose `move`: `status: "moved"`
- Retry with `refund` stayed locked to original decision: `status: "moved"` (never both)
- Second booking past deadline with no reply: `status: "refunded"` (`no_reply_past_deadline`)

### V10 — Round Statement (`round_ledger_events`, read-only accounting)
Opening `20.0` test USDC, two `5.0` sponsor shares reserved, one completed (`5.0` spent), one canceled (`5.0` released to available):
- **Before withdrawal:** `spent = "50000000"`, `available = "150000000"`, `reserved = "0"`, `returned = "0"`, **`unexplainedBalanceUnits = "0"`**, `studentContributionsNetUnits = "50000000"` (excluded from sponsor spend), `lastConfirmedLedger = 104`
- **After withdrawal (`15.0`):** `spent = "50000000"`, `returned = "150000000"`, `available = "0"`, `reserved = "0"`, **`unexplainedBalanceUnits = "0"`**, `lastConfirmedLedger = 105`

Synthetic V8/V9/V10 test rows were cleaned up after verification.
