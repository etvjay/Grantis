# Grantis V3 — Live Split Payout Receipt ("Pay the people behind the sale")

Date: **2026-12-25**
Order ID (Neon Postgres `wispy-haze-04230548`): `ord_c15d545bb494`
Invariant: **One incoming `10 USDC` payment → paused at `pending_approval` → resumed from the same receipt → exactly one `3 USDC` payout to the guest instructor (no pass issued) → `@pilot` retains exact `7 USDC`, even after retries.**

## Live On-Chain Balances (Exact 7-Decimal Integer Math)

| Party | Stellar `G`-account | USDC Before Split | USDC After Split | Pass Issued? |
| --- | --- | --- | --- | --- |
| `@pilot` studio | `GDDIRLAED22NWKI5GUCWTXF6NR4OUTCGI7Q2JVG2WW56HVXFFDHMF3V5` | `10.0000000` | **`7.0000000`** | No |
| Guest instructor | `GAQNUITLPXGYJV5L3ZUQ3TGR5MH4URZ4L5CQ6UGZVZ2D7QX5FSOJJWQ3` | `0.0000000` | **`3.0000000`** | **No** |

## Transaction Trail (Same Order Receipt)

1. **Incoming settlement (Fuji → Stellar `@pilot`, `10.0000000` USDC):**
   - Fuji burn: [`0x7fcbebc8ab22dc1ccc0bcad1cbf035e01cff2940664ccd9e5561808baba48d84`](https://testnet.snowtrace.io/tx/0x7fcbebc8ab22dc1ccc0bcad1cbf035e01cff2940664ccd9e5561808baba48d84)
   - Stellar `mint_and_forward`: [`e3c3fb5d7ef9440db59cb5c8cb851afcd066f94c6bed5ad8ce90710ebd899793`](https://stellar.expert/explorer/testnet/tx/e3c3fb5d7ef9440db59cb5c8cb851afcd066f94c6bed5ad8ce90710ebd899793)
2. **Instructor onboarding (native USDC trustline):**
   - [`de71e4362f83bffd9cb3ded237a04f925d833f7f035a9e2ce0ef16cb85830d62`](https://stellar.expert/explorer/testnet/tx/de71e4362f83bffd9cb3ded237a04f925d833f7f035a9e2ce0ef16cb85830d62)
3. **Approved split payout (`3.0000000` USDC from `@pilot` → guest instructor):**
   - [`44f90a5d1081e2548ae4bd5e161909e0fa6e7dffcb845820e6e3a4f6e13dbf05`](https://stellar.expert/explorer/testnet/tx/44f90a5d1081e2548ae4bd5e161909e0fa6e7dffcb845820e6e3a4f6e13dbf05)
4. **Buyer 30-day pass grant approved & delivered (`Stellar → Fuji` via Axelar GMP):**
   - Stellar `approve_and_dispatch`: [`01eb01ed081b0086e1586378eb5e1c5701db35d8774c214346f3f722adee0ac1`](https://stellar.expert/explorer/testnet/tx/01eb01ed081b0086e1586378eb5e1c5701db35d8774c214346f3f722adee0ac1)
   - Axelarscan GMP: [`01eb01ed081b0086e1586378eb5e1c5701db35d8774c214346f3f722adee0ac1`](https://testnet.axelarscan.io/gmp/01eb01ed081b0086e1586378eb5e1c5701db35d8774c214346f3f722adee0ac1)
   - Duplicate dispatch probe (`--send=no`): rejected with `Error(Contract, #5)` (`OrderAlreadyDispatched`)
   - Live Fuji `getPass` before (block `63245941`): `active: true`, `expiresAt: 1800740966` (`2027-01-23T21:49:26.000Z`)
   - Live Fuji `getOrderGrant(orderKey)` after (block `63245974`): `exists: true`, `durationSeconds: 2592000`, `expiresAt: 1803332966` (`2027-02-22T21:49:26.000Z` — exact `+2592000s` extension)

## Database-Level Idempotency Proof (`migrations/006_v3_payout_splits.sql`)

`UNIQUE (order_id, recipient_g)` on `order_payouts` verified live on Neon Postgres:
- Duplicate `createOrderPayout` for `(ord_c15d545bb494, GAQNUITL...JWQ3)`: **returned original `pay_v3_instructor_01`** (`samePayoutIdOnDup: true`)
- First `confirmOrderPayout`: `idempotentReplay: false`
- Retry `confirmOrderPayout` (same tx hash): **`idempotentReplay: true`**
- Conflicting tx hash on same payout: rejected with **`conflicting_payout_tx`**
