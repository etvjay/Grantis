# V6 Live Testnet Proof — Funded `reserve → cancel → withdraw` Cycle

**Contract:** `GrantisSponsoredSeat` (`CDUGUE2KBMY55656WJOT4RFEH3ZCSWQI3YNNDI4J7NUMQZBNILM3P4QO`, Stellar Testnet)
**Token:** Native testnet USDC SAC (`CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`, 7 decimals)
**Round:** `2.0000000` USDC student + `2.0000000` USDC sponsor = `4.0000000` USDC seat (scaled to match available testnet wallet balances: `@pilot` `7.0`, `instructor` `3.0`)

## Ordered Live On-Chain Transactions

| Step | Tx Hash | Result |
| --- | --- | --- |
| 1. `create_round` (`@pilot` escrows `2.0000000`) | [`1d9cad29...fa5a`](https://stellar.expert/explorer/testnet/tx/1d9cad292c760ee5ec3f5f18c2a9e9c15e37af50b4ee4f35d54f467b3178fa5a) | `budget_remaining = "20000000"` |
| 2. `reserve_seat` (student pays `2.0000000` + reserves `2.0000000`) | [`f2d85f9c...bde2`](https://stellar.expert/explorer/testnet/tx/f2d85f9cd84ef7d3f4d1234c73142096f644892de67fb6117f71cc1cd0c0bde2) | `budget_remaining = "0"` |
| 3. Duplicate nullifier probe (`--send=no`) | Simulated | Rejected **`Error(Contract, #9)`** (`NullifierAlreadyUsed`) |
| 4. `cancel_seat` (refunds `2.0` to student, restores `2.0` to round) | [`d50e303b...d3fe`](https://stellar.expert/explorer/testnet/tx/d50e303bacee4c6ae88b30c40856e5f07b981f64679448b67203274b2dfcd3fe) | `budget_remaining = "20000000"` |
| 5. `withdraw_unused_budget` (after cutoff, returns `2.0` to `@pilot`) | [`6711ecaf...d91a`](https://stellar.expert/explorer/testnet/tx/6711ecafd705184af1313ddbb321d0cc058047bae08de554e0d87c7070c9d91a) | `withdrawn = "20000000"` |

## Final Live Balance Conservation (Exact to the Stroop)

| Account | Before | After |
| --- | --- | --- |
| Sponsor (`@pilot`) | `70000000` (`7.0000000`) | **`70000000` (`7.0000000`)** |
| Student (`instructor`) | `30000000` (`3.0000000`) | **`30000000` (`3.0000000`)** |
| Studio (`@studio`) | `0` | **`0`** |
| Contract (`CDUGUE2K...P4QO`) | `0` | **`0`** |

## Honest Scope Note
- Prevents reuse of a nullifier within its round; does **not** verify identity, prove ZK eligibility, or store aid documents on-chain.
- Completion path (`complete_seat` transferring both shares to studio) is proven in Cargo unit tests (`contracts/stellar-sponsored-seat`, **2/2**).
