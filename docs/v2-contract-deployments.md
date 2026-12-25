# Contract Deployments — v2 Hardened + V4 On-Chain Policy (v1 Frozen & Archived)

All deployed v1 contracts remain **frozen and unchanged** on testnet as historical proof of the original v1/v2/V3 live end-to-end runs. All new hardened enforcement lives on **separately deployed v2 & V4 contracts**.

## Active Testnet Deployments (v2 + V4)

| Contract | Network | Address | Key Enforcement |
| --- | --- | --- | --- |
| **Hardened `PaidGrantedPass` (v2)** | Avalanche Fuji (`43113`) | `0x580347826406e936213645e79E71434EF7C0593e` | `setPaused`, two-step `transferAdmin`/`acceptAdmin`, trusted router binding, consume-once `orderKey`, exact `+2592000s` extension |
| **Hardened `PaidGrantedRouter` (v2)** | Stellar Testnet | `CBBAYNYDAJAYON2YV5DYBV7MEEUPU5WTPZWMY2GKWUZZN4YCUSBS4TZD` | `set_paused`, `is_paused`, `extend_ttl`, `extend_dispatch_ttl`, `rotate_operator`, atomic Axelar `pay_gas` + `call_contract` |
| **Shared v2 `routeHash`** | Both | `0xdd8fb8d6fb7a8ec035bea649d36c35387eee85072834c014d7961b01c756ca3a` | Computed on-chain by v2 Fuji `configureTrustedRouter` |
| **`GrantisPayoutPolicy` (V4)** | Stellar Testnet | `CAVA4KKDZ4BKYCX55NH7IG32OQHFOPU5UMNGDPY4RP6HZMGMDL25HUUQ` | On-chain per-order amount, daily cap, expiry, revocation, duplicate `order_key` guard, optional SAC custody payout (`execute_payout`), `set_paused`, persistent TTL extension |
| **`GrantisWorkshopEscrow` (V5)** | Stellar Testnet | `CCUCYINDTIPGBZGIBVFYL7ZK24DDXMYERENOPYPQHI3CGFHVPGERUVBG` | *Run or Refund* escrow: holds seat deposits until cutoff, pays instructor+studio if `funded_seats >= min_seats`, otherwise cancels & refunds each payer's locked `refund_address`; idempotent `finalize` |
| **`GrantisSponsoredSeat` (V6)** | Stellar Testnet | `CDUGUE2KBMY55656WJOT4RFEH3ZCSWQI3YNNDI4J7NUMQZBNILM3P4QO` | *Sponsored Seats*: two-payer `5 + 5 = 10 USDC`, per-round nullifier uniqueness (zero PII on-chain), cancel returns exact `5` to student and restores `5` to sponsor budget |

### Deployment & Configuration Transactions
- Fuji `PaidGrantedPass` v2 deploy: [`0xda6ab10d8056f88c0c7e185121163a1bdb87bc790f9b182f46a53ea4f85eaf0d`](https://testnet.snowtrace.io/tx/0xda6ab10d8056f88c0c7e185121163a1bdb87bc790f9b182f46a53ea4f85eaf0d)
- Fuji `PaidGrantedPass` v2 `configureTrustedRouter`: [`0xe679d5ef7491fe8a86f222b153c34201184c6ec11c78c89d9018e67c81c341a1`](https://testnet.snowtrace.io/tx/0xe679d5ef7491fe8a86f222b153c34201184c6ec11c78c89d9018e67c81c341a1)
- Stellar `PaidGrantedRouter` v2 `initialize`: [`706151abe684bb370e52601efdc3115c52ffe57c4d843bcb53e78bbe0ba1b081`](https://stellar.expert/explorer/testnet/tx/706151abe684bb370e52601efdc3115c52ffe57c4d843bcb53e78bbe0ba1b081) (WASM `10,844 bytes`, hash `bebd3f8cb5bbaf2ac87d6f3142d5fecf0ab7a9c2298b35a915095db7012d2ff9`)
- Stellar `GrantisPayoutPolicy` (V4) `initialize`: [`0c7bad69221e2852ceb929e401042e258f75a0c650a21dfe947124e71f045ff5`](https://stellar.expert/explorer/testnet/tx/0c7bad69221e2852ceb929e401042e258f75a0c650a21dfe947124e71f045ff5) (WASM `9,857 bytes`, hash `189a5a176574313834b6c6e1d8d1dfb98d1ae270de68c1b36c4a9e8f675dd71d`)

### Live On-Chain V4 Proof (`GrantisPayoutPolicy`)
Rule: `3.0000000 USDC` (`30000000`) per order, `6.0000000 USDC/day` (`60000000`) cap, 7-day expiry.

| Step | Tx / On-Chain Result |
| --- | --- |
| `create_rule` | [`6ef7c51f...49a`](https://stellar.expert/explorer/testnet/tx/6ef7c51f05db66d012a5b91cb98b99ff8cd00ace710caada5375dbfeead4249a) |
| Order #1 (`3 USDC`) | [`9f30b052...8e34`](https://stellar.expert/explorer/testnet/tx/9f30b0528b3de7882b083ee8e434101654b7ae2fb45301ddcf165913097b8e34) → `spent = "30000000"` |
| Order #2 (`3 USDC`, hits cap) | [`e3e60d7f...2d6e`](https://stellar.expert/explorer/testnet/tx/e3e60d7f3452a08ceb7882e8d788bd6423982edcc33727fcf8a8fb6c2ee72d6e) → `spent = "60000000"` |
| Order #3 (exceeds daily cap) | Rejected **`Error(Contract, #11)`** (`DailyCapExceeded`) |
| Duplicate Order #2 | Rejected **`Error(Contract, #12)`** (`AlreadyExecuted`) |
| Wrong amount (`4 USDC`) | Rejected **`Error(Contract, #10)`** (`AmountMismatch`) |
| `revoke_rule` | [`38bd6446...3fc`](https://stellar.expert/explorer/testnet/tx/38bd64464231152379b0beaf9784caafbf5ee48ee2a37502b741bae760d3d3fc) |
| Post-revoke call | Rejected **`Error(Contract, #6)`** (`RuleRevoked`) |

*(Full 10-allowed / #11-blocked test + real SAC vault transfer test pass in `cargo test --manifest-path contracts/stellar-payout-policy/Cargo.toml`.)*

### Live On-Chain V5 Proof (`GrantisWorkshopEscrow`)
- `initialize`: [`9fc58f61...bb95`](https://stellar.expert/explorer/testnet/tx/9fc58f6137544feb5c08194f3dcf2573d38824eaf8f0f06e6608ea9b6c4cbb95) (WASM `10,130 bytes`, hash `7ee44bd85242ba1025a5a141320f2468ecdf66263ab86a76e64b7ea88e1d6c19`)
- `create_workshop` (`10 USDC` seat, `3 USDC` instructor share, `min_seats = 2`): [`ae75c91e...691b`](https://stellar.expert/explorer/testnet/tx/ae75c91e7b20115c5d1ace1b380909f88afa1cf06b0b91d1b6f34529d38d691b)
- `finalize` before cutoff (`--send=no`): rejected **`Error(Contract, #9)`** (`BeforeCutoff`)
- `claim_refund` while open (`--send=no`): rejected **`Error(Contract, #12)`** (`NotCanceled`)
- Full Run path (`2 >= 2`: `6` instructor + `14` studio, late seat rejected, idempotent retry) & Refund path (`1 < 2`: exact `10` refunded, double-refund rejected) verified in `cargo test --manifest-path contracts/stellar-workshop-escrow/Cargo.toml` (**3/3**).

### Live On-Chain V6 Proof (`GrantisSponsoredSeat`)
- `initialize`: [`75368ca3...5e5c`](https://stellar.expert/explorer/testnet/tx/75368ca31453ec97204fed965673840ff520bf7b480ab2ca9c8148a0ea3e5e5c) (WASM `11,140 bytes`, hash `3441a7082dac4a8a7ea79b2abe04a5e0e0f57a94f20e28c462a78735557d40de`)
- `is_nullifier_used` initial probe (`--send=no`): `false`
- `withdraw_unused_budget` on missing round (`--send=no`): rejected **`Error(Contract, #4)`** (`RoundNotFound`)
- Full `5 + 5 = 10 USDC` completion, nullifier reuse guard, insufficient budget guard, cancel (`5` student refund + `5` sponsor budget restored), and zero-balance conservation verified in `cargo test --manifest-path contracts/stellar-sponsored-seat/Cargo.toml` (**2/2**).
- Note: ZK proof verification (Semaphore / Groth16) is a future adapter on top of the on-chain nullifier set; no mock verifier is shipped.

---

## Frozen & Archived v1 Deployments (Do Not Modify)

| Contract | Network | Address | Status |
| --- | --- | --- | --- |
| `PaidGrantedPass` (v1) | Avalanche Fuji (`43113`) | `0xeA4673e5Add91ebcA740635C4dEAF6aa8013f389` | **Frozen / Archived** |
| `PaidGrantedRouter` (v1) | Stellar Testnet | `CC24A5VBX2EGRLH5SREUES6NIULCZL56G2YDHPTY26V7IIUQVUJDTCRD` | **Frozen / Archived** |
| Shared v1 `routeHash` | Both | `0xbbeef3e9c69438532cb7fbf05979ad885a6f5f9d77e2f9e6199e49cd917d35c5` | **Frozen / Archived** |

Historical proofs tied to v1 are preserved in [`docs/live-testnet-proof.md`](live-testnet-proof.md), [`docs/pilot-e2e-receipt.md`](pilot-e2e-receipt.md), and [`docs/v3-split-payout-receipt.md`](v3-split-payout-receipt.md).
