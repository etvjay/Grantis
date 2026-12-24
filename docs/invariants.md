# Paid → Granted — System Invariants & Live Testnet Evidence

Date verified: **2026-12-24**

Every invariant below is backed by either a **live testnet transaction/simulation** against the deployed contracts, an **automated test**, or an **executable experiment**.

## 1. Core Product Invariants

| # | Invariant | Enforcement | Proof / Experiment |
| --- | --- | --- | --- |
| I1 | **Paid is not granted.** Payment and fulfillment stay on separate state tracks (`payment_status` and `grant_status`). | `services/api/src/store.ts`, `pgStore.ts`, `app.ts`, `apps/web/src/App.tsx` | Full live E2E (`docs/live-testnet-proof.md`) + `services/workers/src/e2e.test.ts` |
| I2 | **Unpaid or reviewed orders can never be approved for grant dispatch.** | `POST /v1/orders/:id/approval-tx` & `/approval-challenge` return `409 order_not_paid` when `paymentStatus !== "paid"` | `services/api/src/api.test.ts` (`409` asserted) + 3-operator experiment (`12/12` exceptions kept `grantStatus: "not_ready"`) |
| I3 | **Exact integer money math (no floats).** `10 USDC` = `10000000` (Fuji 6 dec) = `100000000` (Stellar 7 dec). Non-zero 7th decimal throws. | `packages/protocol/src/units.ts` | `packages/protocol/src/protocol.test.ts` |
| I4 | **Unique invoice `M`-address per order; no Protocol 30 `W`-addresses in CCTP.** | `deriveMuxedAddress`, `buildCctpForwarderHookData` + Postgres `UNIQUE` on `invoice_tag` and `invoice_muxed_m` | `packages/protocol/src/protocol.test.ts` + 3-operator experiment (`30/30` unique M-addresses) |
| I5 | **Both `mintRecipient` and `destinationCaller` bind to `CctpForwarder`.** `M`-address goes only in `hookData` (version `0`). | `prepareDepositForBurnWithHookParams` | Live Fuji burn `0x99d7a5ea...` -> Stellar `mint_and_forward` `5a1db138...` |
| I6 | **Only exact, on-time SAC settlement from `CctpForwarder` to the studio `G`-account settles an invoice.** | `reconcileStellarSettlement` checks token, `forwardRecipient`, `sacTransfer.fromContractId`, `toAccountG`, `toMuxedId`, exact `amountUnits`, and `ledgerClosedAt <= expiresAt` | `tests/operator-experiments.mjs` (`0` false matches across 30 sales) + `services/workers/src/settlementStrict.test.ts` |
| I7 | **Cross-language ABI payload & `routeHash` match byte-for-byte across TS, Solidity, and Rust.** | `encodeGrantPayload` / `abi.encode` / `encode_grant_payload` | `tests/fixtures/golden-vectors.json` + live `routeHash` `0xbbeef3e9c69438532cb7fbf05979ad885a6f5f9d77e2f9e6199e49cd917d35c5` |
| I8 | **Each order is dispatched and granted at most once.** Identical redelivery on Fuji is a no-op (expiry unchanged); conflicting duplicate reverts. | Stellar `DataKey::Dispatched(order_key)` + Fuji `_orderGrants[orderKey]` | Live Stellar duplicate simulation rejected (`Error(Contract, #5)`) + Forge tests (`testDuplicateOrderIsNoOpAndPreservesExpiry`, `testConflictingDuplicateOrderReverts`) |
| I9 | **Pass receiver accepts only the exact peer source chain and router C-address and approved Axelar gateway messages.** | `PaidGrantedPass.execute` | Live Fuji `eth_call` probes below + Forge tests |
| I10 | **Access check reads Avalanche Fuji directly; read errors return `503 access_unavailable`, never `false`.** | `GET /v1/access/:fuji_wallet` (`readLiveFujiAccess`) | Live Fuji `getPass` before (`active: false`, block `63217896`) & after (`active: true`, block `63217975`) + `services/api/src/api.test.ts` (`503` check) |
| I11 | **One-time initialization and peer binding on both contracts.** | Stellar `DataKey::Config` check + Fuji `routerConfigured` flag | Live adversarial probes below |
| I12 | **Wallet login nonces are single-use and bound to domain, URI, chainId (`43113`), and expiry.** | `SiweAuthService` (`viem` `verifyMessage`) | `services/api/src/auth.test.ts` |

## 2. Live On-Chain Adversarial Probes (2026-12-24)

### Stellar Testnet Router (`CC24A5VBX2EGRLH5SREUES6NIULCZL56G2YDHPTY26V7IIUQVUJDTCRD`, `--send=no`)
| Probe | Result | Expected Error |
| --- | --- | --- |
| `already_initialized` | Reverted (`exit=1`) | `Error(Contract, #1)` (`AlreadyInitialized`) |
| `duplicate_order_key` | Reverted (`exit=1`) | `Error(Contract, #5)` (`OrderAlreadyDispatched`) |
| `zero_beneficiary` | Reverted (`exit=1`) | `Error(Contract, #6)` (`InvalidBeneficiary`) |
| `wrong_duration` (`86400`) | Reverted (`exit=1`) | `Error(Contract, #3)` (`InvalidDuration`) |
| `zero_gas` (`0`) | Reverted (`exit=1`) | `Error(Contract, #4)` (`InvalidGasAmount`) |

### Avalanche Fuji Pass (`0xeA4673e5Add91ebcA740635C4dEAF6aa8013f389`, `cast call`)
| Probe | Result | Expected Error |
| --- | --- | --- |
| `reconfigure_router_rejected` | Reverted (`exit=1`) | `RouterAlreadyConfigured` |
| `untrusted_source_chain` (`"stellar-wrong"`) | Reverted (`exit=1`) | `UntrustedSourceChain("stellar-wrong")` |
| `untrusted_source_address` (`"CWRONGROUTER"`) | Reverted (`exit=1`) | `UntrustedSourceAddress("CWRONGROUTER")` |
| `unapproved_gateway_call` | Reverted (`exit=1`) | `NotApprovedByGateway(...)` |

## 3. 3-Operator Reconciliation Experiment (`tests/operator-experiments.mjs`)

Simulated 3 distinct operators (`@alpha`, `@beta`, `@gamma`), 10 equal-price `10 USDC` invoices each (6 exact, 1 underpaid, 1 wrong `to_muxed_id`, 1 direct bypass sender, 1 late ledger close time):

- **Total orders:** `30`
- **Unique `M`-addresses:** `30` (`0` collisions)
- **Auto-matched `paid`:** `18` (`6/6` per operator)
- **Routed to `in_review` (`grantStatus` stayed `not_ready`):** `12` (`underpaid: 3`, `sac_muxed_id_mismatch: 3`, `sac_wrong_sender: 3`, `late_settlement: 3`)
- **False matches:** `0`

## 4. Outbound Second-Demo Preflight (`Stellar 27 → Fuji 1`)

Live Circle Iris sandbox fee quotes queried on `2026-12-24`:
- Inbound Fuji (`1`) → Stellar (`27`): `[{"finalityThreshold":1000,"minimumFee":0},{"finalityThreshold":2000,"minimumFee":0}]`
- Outbound Stellar (`27`) → Fuji (`1`): `[{"finalityThreshold":1000,"minimumFee":0},{"finalityThreshold":2000,"minimumFee":0}]`

Note: Full outbound execution (burning USDC from Stellar back to Fuji) remains a separate second demo outside the v1 inbound prototype.
