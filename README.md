# Grantis

[![track](https://img.shields.io/badge/Stellar%20Hacks-Full%20Orbit-141413)](#for-the-judges)
[![CI](https://github.com/etvjay/Grantis/actions/workflows/ci.yml/badge.svg)](https://github.com/etvjay/Grantis/actions/workflows/ci.yml)
[![verify](https://img.shields.io/badge/live%20checks-29%20passed%2C%200%20failed-1f7a4d)](#check-it-yourself-in-90-seconds)
[![Sourcify](https://img.shields.io/badge/Sourcify-Fuji%20v2%20exact__match-1f7a4d)](https://repo.sourcify.dev/43113/0x580347826406e936213645e79E71434EF7C0593e)
[![ts](https://img.shields.io/badge/TS%20tests-24%20passing-1f7a4d)](#quickstart)
[![forge](https://img.shields.io/badge/forge%20tests-11%20passing-1f7a4d)](#quickstart)
[![cargo](https://img.shields.io/badge/soroban%20tests-13%20passing-1f7a4d)](#quickstart)
[![testnet](https://img.shields.io/badge/testnet-Fuji%20%C2%B7%20Stellar%20%C2%B7%20ETH%20%C2%B7%20Base-e0321c)](#live-testnet-deployments)

**Paid is not granted.** Grantis turns one **`@studio`** link into a two-track cross-chain receipt: buyers pay native USDC on **Avalanche Fuji** (no Stellar wallet required), `@studio` receives exact native USDC on **Stellar Testnet** via **Circle CCTP V2**, and access activates on Fuji via **Axelar GMP** only after explicit merchant approval.

> **What it means for your money.** A student opens `@studio` and pays **10 test USDC** on Avalanche Fuji (`10000000`, 6 decimals). **Exact 10 native test USDC** (`100000000`, 7 decimals) settles on Stellar Testnet through `CctpForwarder` using a unique invoice `M`-address. Until the studio approves, the receipt reads *"Paid · awaiting approval."* After approval, Axelar GMP activates a **30-day pass** on Fuji (`2592000` seconds) and consumes that order key once.

**[Live App](https://usegrantis.vercel.app)** · **[Docs & SDK](https://usegrantis.vercel.app/docs)** · **[npm SDK](https://www.npmjs.com/package/@grantis-stellar/sdk)** · **[Architecture SVG](docs/assets/architecture.svg)** · **[Verify on chain (zero keys)](#check-it-yourself-in-90-seconds)** · **[Evidence Table](#evidence-table-proven-on-chain-flows)**

---

### What only Grantis does

- **Separates payment from permission.** Settlement on Stellar never silently auto-grants a Fuji pass; the reopenable receipt holds at *"Paid · awaiting approval"* until the studio signs fulfillment.
- **Exact invoice routing without a buyer Stellar wallet.** Each order derives a unique muxed `M`-address passed in CCTP V2 `hookData` (`depositForBurnWithHook`), rejecting `W`-addresses.
- **Zero-drift 6 ↔ 7 decimal math.** Integer-only conversions in `@grantis-stellar/protocol` guarantee `10000000` (6dp EVM) maps to exact `100000000` (7dp Stellar).
- **Fail-closed access reads.** `GET /v1/access/:fuji_wallet` reads `PaidGrantedPass.getPass(wallet)` directly on Fuji and returns HTTP **`503 access_unavailable`** on RPC failure — never `false`.
- **Every live proof is re-checked with zero keys.** `node scripts/verify-live.mjs` queries public Horizon Testnet, Avalanche Fuji RPC, and Circle Iris V2 directly (`29 passed, 0 awaiting finality, 0 failed`).

### Measured

| What | Verified result |
| --- | --- |
| Zero-key live on-chain verifier (`node scripts/verify-live.mjs`) | **29 passed, 0 awaiting finality, 0 failed** (2026-12-27) |
| Live hosted app & API | Web: **`https://usegrantis.vercel.app`** · API: Neon Functions (`aws-us-east-2`) |
| Published npm packages | **`@grantis-stellar/protocol@0.1.0`** & **`@grantis-stellar/sdk@0.1.0`** (smoke-tested from npm) |
| Live testnet contracts deployed across Fuji & Stellar | **11** (2 frozen v1 archive + hardened v2 + payout/escrow/seat/cohort/handles + Protocol 30 PQC + Groth16 ZK) |
| Protocol 30 PQC & Groth16 ZK proofs | Hybrid **Ed25519 + ML-DSA-65** tx [`9ea2ffe9…ec1eb`](https://stellar.expert/explorer/testnet/tx/9ea2ffe93c15844f28e635ea2a5ad95015b724b84d0e15571607e3caf3aec1eb) · **Circom 2.2.2 BN254 Groth16** tx [`f76bb22a…91f4`](https://stellar.expert/explorer/testnet/tx/f76bb22a5bd70d8bfaf3ad73baaac6f9ddf275dc8ff88470e6031e5581bd91f4) |
| Exact Fuji → Stellar settlement (`d1 → d27`, `CctpForwarder`) | **`10.0000000` native test USDC** (`fee_collected: 0`) |
| Exact Ethereum Sepolia → Stellar settlement (`d0 → d27`) | **`10.0000000` native test USDC** (`@studio` `0 → 10.0000000`, ledger `6438199`) |
| Exact Base Sepolia → Stellar settlement (`d6 → d27`) | **`10.0000000` native test USDC** (`@studio` `10.0 → 20.0000000`, ledger `6446404`) |
| Live V3 split payout + Axelar GMP (`@pilot`) | **`3` instructor + `7` retained**; Fuji pass extended **`+30d`**; dup reverted **`#5`** |
| Live V6 sponsored seat (`2+2=4`, Stellar-only) | Exact conservation: **`@pilot 7.0`, `student 3.0`, `contract 0`** |
| Live V7 sponsored cohort (`2+2=4`, Stellar-only) | Finalized `Canceled` → `Refunded` → **`contract 0`** |
| Automated tests (`pnpm test:all` + Forge + Cargo) | **TS 24/24** (`protocol` 10, `api` 8, `workers` 6) · **Forge 11/11** · **Cargo 13/13** · **Web build passed** |

### Check it yourself in 90 seconds

1. **Re-verify live chain state (zero keys, zero installs):**
   ```bash
   node scripts/verify-live.mjs
   ```
   Queries public Avalanche Fuji RPC, Stellar Horizon Testnet, and Circle Iris V2 directly and confirms **29 passed, 0 awaiting finality, 0 failed**.
2. **Run the full app locally (zero secrets, auto-SQLite):**
   ```bash
   pnpm install && pnpm dev:demo
   ```
   Opens the Grantis overview at `http://localhost:5173` (with `/@studio` checkout, `/r/:orderId` receipt, `/connect` sign-in buffer, `/app/tickets`, `/app/studio` queue, and `/app/studio/ticket` for the separate Stellar-only sponsored seat proof) and the API at `http://localhost:4000`.
3. **Run every automated test suite:**
   See [Quickstart](#quickstart) below.

### For the judges

| Judged on | Where to see it |
| --- | --- |
| **Execution (real cross-chain txs)** | Fuji → Stellar settlement ([`5a1db138...3257`](https://stellar.expert/explorer/testnet/tx/5a1db138607df20fd899a7f97b42a37421bac5a7dd6178a3f9696dde41113257)), V3 Axelar GMP grant ([`01eb01ed...0ac1`](https://stellar.expert/explorer/testnet/tx/01eb01ed081b0086e1586378eb5e1c5701db35d8774c214346f3f722adee0ac1)), ETH Sepolia → Stellar settlement ([`85c5b537...b37e`](https://stellar.expert/explorer/testnet/tx/85c5b537aab1f2b4a01601e370d321f69925daed1cb9286b6ff7c7301902b37e)), and `node scripts/verify-live.mjs` |
| **Integration (meaningful Stellar + cross-chain work)** | See [Every Stellar & Cross-Chain Feature It Uses](#every-stellar--cross-chain-feature-it-uses) below |
| **Security & negative proofs** | See [Negative & Security Probes](#negative--security-probes) — every duplicate, cap breach, squatting attempt, and premature refund reverted on-chain |
| **Craft & reproducibility** | CI workflow (`.github/workflows/ci.yml`), architecture SVG (`docs/assets/architecture.svg`), zero-secret demo (`pnpm dev:demo`), and ordered proof docs under `docs/` |

---

## The Problem

In cross-chain digital commerce, **payment settlement and access fulfillment are treated as the same event**, which breaks both sides:

1. **Silent auto-grants after unverified transfers** lose control over capacity, eligibility, refunds, and split payouts.
2. **Opaque receipts** leave buyers guessing whether their funds landed or whether access is actually active.
3. **Pooled balances** destroy order-level accountability — when a sponsored seat or cohort cancels, you cannot prove who funded which dollar without a per-order ledger.
4. **Decimal mismatches** (`6` decimals on EVM USDC vs `7` decimals on Stellar USDC) silently introduce rounding errors unless enforced with exact integer math.

## Concept & Solution

**Grantis** separates **Track 1 (Settlement)** from **Track 2 (Grant)**:

1. A student pays **10 native test USDC on Avalanche Fuji** (`10000000`, 6 decimals).
2. `@studio` receives **exact 10 native test USDC on Stellar Testnet** (`100000000`, 7 decimals) via **Circle CCTP V2 Standard Transfer** (domain `1 -> 27`, finality `2000`) through `CctpForwarder` with a unique invoice **`M`-address** in `hookData`.
3. Until the studio approves, the receipt reads *"Paid · awaiting approval."*
4. After approval, the Soroban router sends **Axelar GMP** (`pay_gas` + `call_contract` in one transaction) to `PaidGrantedPass` on Avalanche Fuji, allowlisting the exact Stellar source chain and router `C`-address, consuming each order key once, and activating a **30-day pass** (`2592000` seconds).
5. `GET /v1/access/:fuji_wallet` reads `PaidGrantedPass.getPass(wallet)` directly and returns HTTP **`503 access_unavailable`** on any read failure (never `false`).

Separately on **Stellar Testnet only**, `GrantisSponsoredSeat` and `GrantisSponsoredCohort` prove order-level refund and sponsor budget conservation when a funded seat or cohort cancels (not bridged back to Fuji).

## Architecture

![Grantis Cross-Chain Architecture](docs/assets/architecture.svg)

```mermaid
flowchart LR
  Buyer[Buyer EVM Wallet<br/>Fuji / ETH / Base] -->|CCTP V2 + M-addr hookData| Forwarder[Stellar CctpForwarder<br/>exact 10 USDC 7dp]
  Forwarder -->|Matched invoice| Receipt[Receipt:<br/>Paid · awaiting approval]
  Receipt -->|Operator approves| Router[Soroban PaidGrantedRouter<br/>pay_gas + call_contract]
  Router -->|Axelar GMP| Pass[Fuji PaidGrantedPass<br/>1-time orderKey +30d]
  API[GET /v1/access/:wallet] -.->|Fail-closed 503| Pass
```

## Every Stellar & Cross-Chain Feature It Uses

| Feature | What Grantis does with it | Where |
| --- | --- | --- |
| **Circle CCTP V2 (`depositForBurnWithHook`)** | Routes USDC from EVM domains (`1` Fuji, `0` ETH Sepolia, `6` Base Sepolia) to Stellar (`27`) with `minFinalityThreshold: 2000` | `packages/protocol/src/cctp.ts` |
| **Stellar `CctpForwarder` + Muxed `M`-addresses** | Derives a unique per-invoice `M`-address embedded in `hookData` so funds route straight to `@studio` with exact `to_muxed_id` matching | `packages/protocol/src/cctp.ts` |
| **Soroban + Axelar GMP (`pay_gas` + `call_contract`)** | Atomic single-tx cross-chain fulfillment from Stellar to Avalanche Fuji after operator approval | `contracts/stellar-router/` |
| **Avalanche Fuji `PaidGrantedPass` receiver** | Allowlists exact Stellar source chain and router `C`-address, consumes each `orderKey` once, extends pass by `2592000` s | `contracts/avalanche-pass/` |
| **Soroban policy & escrow contracts (V4–V7)** | Per-order/daily payout caps, run-or-refund escrow with TTL extensions, `2+2=4` sponsored seats with nullifiers, min-seat cohorts | `contracts/stellar-*/` |
| **Permissionless `GrantisHandleRegistry`** | On-chain handle claiming with squatting rejection (`Error(Contract, #2)`) and two-party transfer | `contracts/stellar-handle-registry/` |
| **Dual persistence (SQLite default / Neon Postgres)** | Zero-secret local SQLite demo; Postgres migrations `001`–`008` prove atomic V4 daily caps and V8–V10 ledgers (`unexplainedBalanceUnits: "0"`) | `services/api/`, `migrations/` |

## Use Cases

| Use Case | Scope | What Grantis Proves |
| --- | --- | --- |
| **1. `@studio` One-Link Checkout** *(primary default tab)* | Fuji ↔ Stellar | Buyer pays 10 USDC on Fuji without a Stellar wallet; `@studio` receives exact 10 USDC on Stellar; Fuji pass activates only after approval. |
| **2. Split Payout (`@pilot`, V3)** | Fuji ↔ Stellar | 10 USDC order splits into 3 USDC guest instructor + 7 USDC retained on Stellar, then extends the buyer's Fuji pass `+30d` via Axelar GMP. |
| **3. Delegated Payout Policy (V4)** | Stellar + Neon | Automated payouts bounded by per-order (`3 USDC`) and atomic daily (`6 USDC`) caps; cap #3, duplicates, wrong amounts, and post-revoke calls all revert. |
| **4. Run-or-Refund Escrow (V5)** | Stellar-only | Workshop escrow rejects premature cancellation (`BeforeCutoff`) and unauthorized refunds (`NotCanceled`) with extended state TTLs. |
| **5. Sponsored Seat (`2+2=4`, V6)** | Stellar-only | Order-level split receipt: on cancellation, `2 USDC` returns to student and `2 USDC` restores to sponsor budget (exact conservation, duplicate nullifier blocked). |
| **6. Sponsored Cohort (V7)** | Stellar-only | Cohort below `min_seats` finalizes as `Canceled`, refunds student seat, and lets sponsor withdraw unused budget to exact `0` contract balance. |
| **7. Permissionless Handles** | Stellar-only | Any wallet claims an unclaimed handle on-chain (`claim_handle`); squatting reverts with `Error(Contract, #2)`. |
| **8. Multi-Chain Entry Routes** | ETH / Base → Stellar | Gated in `@grantis-stellar/protocol`'s `SUPPORT_MATRIX` so unsupported routes are rejected before funds move until full live proof completes. |

## Negative & Security Probes

| Attack / Edge Case Tested Live on Testnet | Result | Contract |
| --- | --- | --- |
| Duplicate Axelar GMP order fulfillment (V3) | Reverted **`Error(Contract, #5)`** | `PaidGrantedPass` (v1) |
| Payout rule cap breach (#3 of 2/day, V4) | Reverted **`Error(Contract, #11)`** | `GrantisPayoutPolicy` |
| Duplicate payout execution (V4) | Reverted **`Error(Contract, #12)`** | `GrantisPayoutPolicy` |
| Wrong payout amount (V4) | Reverted **`Error(Contract, #10)`** | `GrantisPayoutPolicy` |
| Execution after rule revocation (V4) | Reverted **`Error(Contract, #6)`** | `GrantisPayoutPolicy` |
| Premature cancel / unauthorized refund (V5) | Reverted **`BeforeCutoff` (`#9`) / `NotCanceled` (`#12`)** | `GrantisWorkshopEscrow` |
| Duplicate sponsored-seat nullifier (V6) | Reverted **`Error(Contract, #9)`** | `GrantisSponsoredSeat` |
| Handle squatting `"studio"` by `@pilot` | Reverted **`Error(Contract, #2)`** | `GrantisHandleRegistry` |
| RPC failure during `GET /v1/access/:wallet` | Returns HTTP **`503 access_unavailable`** (never `false`) | `@grantis/api` |

## Live Testnet Deployments

All deployments are **testnet-only**. Original v1 contracts are **frozen and archived** with their proof transactions intact.

| Component | Network | Contract ID / Address | Status |
| --- | --- | --- | --- |
| `PaidGrantedPass` (v1) | Avalanche Fuji | [`0xeA4673e5Add91ebcA740635C4dEAF6aa8013f389`](https://testnet.snowtrace.io/address/0xeA4673e5Add91ebcA740635C4dEAF6aa8013f389) | Frozen archive (original `@studio`, `@pilot`, V3 grant proofs) |
| `PaidGrantedRouter` (v1) | Stellar Testnet | [`CC24A5VBX2EGRLH5SREUES6NIULCZL56G2YDHPTY26V7IIUQVUJDTCRD`](https://stellar.expert/explorer/testnet/contract/CC24A5VBX2EGRLH5SREUES6NIULCZL56G2YDHPTY26V7IIUQVUJDTCRD) | Frozen archive |
| `PaidGrantedPass` (v2 hardened) | Avalanche Fuji | [`0x580347826406e936213645e79E71434EF7C0593e`](https://testnet.snowtrace.io/address/0x580347826406e936213645e79E71434EF7C0593e) | Active hardened · [Sourcify `exact_match`](https://repo.sourcify.dev/43113/0x580347826406e936213645e79E71434EF7C0593e) |
| `PaidGrantedRouter` (v2 hardened) | Stellar Testnet | [`CBBAYNYDAJAYON2YV5DYBV7MEEUPU5WTPZWMY2GKWUZZN4YCUSBS4TZD`](https://stellar.expert/explorer/testnet/contract/CBBAYNYDAJAYON2YV5DYBV7MEEUPU5WTPZWMY2GKWUZZN4YCUSBS4TZD) | Active hardened |
| `GrantisPayoutPolicy` (V4) | Stellar Testnet | [`CAVA4KKDZ4BKYCX55NH7IG32OQHFOPU5UMNGDPY4RP6HZMGMDL25HUUQ`](https://stellar.expert/explorer/testnet/contract/CAVA4KKDZ4BKYCX55NH7IG32OQHFOPU5UMNGDPY4RP6HZMGMDL25HUUQ) | Live (per-order & daily cap) |
| `GrantisWorkshopEscrow` (V5) | Stellar Testnet | [`CCUCYINDTIPGBZGIBVFYL7ZK24DDXMYERENOPYPQHI3CGFHVPGERUVBG`](https://stellar.expert/explorer/testnet/contract/CCUCYINDTIPGBZGIBVFYL7ZK24DDXMYERENOPYPQHI3CGFHVPGERUVBG) | Live (run-or-refund escrow) |
| `GrantisSponsoredSeat` (V6) | Stellar Testnet | [`CDUGUE2KBMY55656WJOT4RFEH3ZCSWQI3YNNDI4J7NUMQZBNILM3P4QO`](https://stellar.expert/explorer/testnet/contract/CDUGUE2KBMY55656WJOT4RFEH3ZCSWQI3YNNDI4J7NUMQZBNILM3P4QO) | Live (`2+2=4` USDC funded cycle proved) |
| `GrantisSponsoredCohort` (V7) | Stellar Testnet | [`CCJOVJ2NRUHDYDNKLCQGCRXKSJW4UIM2XYEXZ2P7GU4JTVHU7XC6BYTY`](https://stellar.expert/explorer/testnet/contract/CCJOVJ2NRUHDYDNKLCQGCRXKSJW4UIM2XYEXZ2P7GU4JTVHU7XC6BYTY) | Live (`2+2=4` USDC cohort refund proved) |
| `GrantisHandleRegistry` | Stellar Testnet | [`CAGACXQ3SF5DGSMDNTC7P4UI4RCSYGS724XRYAD7OHOQYTIHYSDP67MZ`](https://stellar.expert/explorer/testnet/contract/CAGACXQ3SF5DGSMDNTC7P4UI4RCSYGS724XRYAD7OHOQYTIHYSDP67MZ) | Live (permissionless handle claims) |

## Evidence Table (Proven On-Chain Flows)

| Flow | Key On-Chain Transaction(s) | Verified Result |
| --- | --- | --- |
| **Inbound Fuji → Stellar (`d1→d27`)** | [`5a1db138...3257`](https://stellar.expert/explorer/testnet/tx/5a1db138607df20fd899a7f97b42a37421bac5a7dd6178a3f9696dde41113257) | Exact `10.0000000` native USDC on Stellar (ledger `6425048`) |
| **V3 `@pilot` split + Axelar GMP** | [`44f90a5d...bf05`](https://stellar.expert/explorer/testnet/tx/44f90a5d1081e2548ae4bd5e161909e0fa6e7dffcb845820e6e3a4f6e13dbf05) · [`01eb01ed...0ac1`](https://stellar.expert/explorer/testnet/tx/01eb01ed081b0086e1586378eb5e1c5701db35d8774c214346f3f722adee0ac1) | `3` instructor + `7` retained; Fuji pass extended `+30d`; dup reverted `#5` |
| **V4 payout cap & revocation** | `9f30b052...8e34` · `e3e60d7f...2d6e` · `38bd6446...3fc` | 2 allowed (`6/6` cap), #3 reverted `#11`, dup `#12`, wrong amt `#10`, post-revoke `#6` |
| **V6 sponsored seat (`2+2=4`)** | [`f2d85f9c...bde2`](https://stellar.expert/explorer/testnet/tx/f2d85f9cd84ef7d3f4d1234c73142096f644892de67fb6117f71cc1cd0c0bde2) · [`d50e303b...d3fe`](https://stellar.expert/explorer/testnet/tx/d50e303bacee4c6ae88b30c40856e5f07b981f64679448b67203274b2dfcd3fe) · [`6711ecaf...d91a`](https://stellar.expert/explorer/testnet/tx/6711ecafd705184af1313ddbb321d0cc058047bae08de554e0d87c7070c9d91a) | Reserve → dup `#9` → cancel → withdraw (`@pilot 7.0`, `student 3.0`, `contract 0`) |
| **V7 sponsored cohort (`2+2=4`)** | [`329f2b0b...35d9`](https://stellar.expert/explorer/testnet/tx/329f2b0bc44561817c25d4d8b724768720c90b1dadd25c1ba729f9b1231c35d9) · [`0491d04b...92b`](https://stellar.expert/explorer/testnet/tx/0491d04b85565dfbc4a75b5a328f235c80f7b04caa1e73a5013751de3998792b) · [`4e5afd12...bff5`](https://stellar.expert/explorer/testnet/tx/4e5afd124d50d710e7b6f5054709ce4abfda5c461184612e73b0a18ca349bff5) | Below `min_seats=2` → `Canceled` → `Refunded` (`contract 0`) |
| **Handle registry (permissionless)** | [`a4e7523c...acdc`](https://stellar.expert/explorer/testnet/tx/a4e7523cdc8c2bd7bbd0ce92f027ff77a749aa2837400a7a3c27a7cff2a6acdc) · [`92e66576...6b67`](https://stellar.expert/explorer/testnet/tx/92e665763f736bfd70aa9a749480559fc12173a3204d8e802111b444bd0b6b67) | `@studio` & `@pilot` claimed; squatting `@studio` reverted `#2` |
| **Ethereum Sepolia → Stellar (`d0→d27`)** | Burn [`0x039682...564c`](https://sepolia.etherscan.io/tx/0x039682f14871a840883e0d04e85eb69a11504b248818bd90fda1e98f41b4564c) · Mint [`85c5b537...b37e`](https://stellar.expert/explorer/testnet/tx/85c5b537aab1f2b4a01601e370d321f69925daed1cb9286b6ff7c7301902b37e) · GMP [`207cac90...7b00`](https://stellar.expert/explorer/testnet/tx/207cac90505c69e2ae6788f86294504d1d8f34caa616dfa3ce53846988b27b00) | Exact **`10.0000000`** USDC settled; Fuji v2 pass **`active=true`** (`expiresAt=1803439847`, `+60d` combined) |
| **Base Sepolia → Stellar (`d6→d27`)** | Burn [`0x1ddb48...2129`](https://sepolia.basescan.org/tx/0x1ddb481ef2290bd32564847d401e733cc326bc2e74562000773c255d3dfc2129) · Mint [`7333aebb...04b2`](https://stellar.expert/explorer/testnet/tx/7333aebb78aed6d7b7412e0f0997bf3734833dfece8d9bff72e4244729ea04b2) · GMP [`5ce327f4...2335`](https://stellar.expert/explorer/testnet/tx/5ce327f40d39b24782c83de27d0cb98051e323ddf5cd37941313361097cb2335) | Exact **`10.0000000`** USDC settled; Fuji v2 pass **`active=true`** (`expiresAt=1803439847`, `+60d` combined) |

## Multi-Chain CCTP V2 Route Matrix (`@grantis-stellar/protocol`)

| Route | Chain ID | CCTP Domain | Status |
| --- | --- | --- | --- |
| Avalanche Fuji → Stellar | `43113` | `1 → 27` | `live_testnet` |
| Stellar → Avalanche Fuji | — | `27 → 1` | `live_testnet` |
| Ethereum Sepolia → Stellar | `11155111` | `0 → 27` | `live_testnet` (settled on Stellar + Fuji v2 pass `+30d` proved) |
| Base Sepolia → Stellar | `84532` | `6 → 27` | `live_testnet` (settled on Stellar + Fuji v2 pass `+30d` proved) |

## Proof Documentation

- [`docs/live-testnet-proof.md`](docs/live-testnet-proof.md) — v1 inbound `Fuji 1 → Stellar 27`, Axelar GMP pass grant, outbound `Stellar 27 → Fuji 1` round-trip
- [`docs/v2-contract-deployments.md`](docs/v2-contract-deployments.md) — Hardened v2 Fuji & Stellar deployments
- [`docs/v3-split-payout-receipt.md`](docs/v3-split-payout-receipt.md) — `@pilot` split payout (`3` instructor + `7` retained) + `+30d` Fuji pass extension
- [`docs/v4-delegation-cap-proof.md`](docs/v4-delegation-cap-proof.md) — On-chain `GrantisPayoutPolicy` + Neon Postgres atomic daily cap proofs
- [`docs/v6-live-testnet-proof.md`](docs/v6-live-testnet-proof.md) — Live funded `2+2=4` test USDC reserve, nullifier guard, cancel, withdraw cycle
- [`docs/v7-v10-proofs.md`](docs/v7-v10-proofs.md) — Live Soroban cohort contract + Neon Postgres V8–V10 ledger proofs
- [`docs/handle-registry-proof.md`](docs/handle-registry-proof.md) — Permissionless `GrantisHandleRegistry` claim & squatting-rejection proofs
- [`docs/multichain-cctp-progress.md`](docs/multichain-cctp-progress.md) — Live Ethereum Sepolia settlement & Base Sepolia burn tracking
- [`docs/STATE.md`](docs/STATE.md) — Current implementation state summary

## Workspace Layout

- `@grantis-stellar/protocol` (`packages/protocol`) — Exact 6 ↔ 7 decimal math, muxed `M`-address derivation, CCTP V2 hook codec, grant payload codec, and gated `SUPPORT_MATRIX`.
- `@grantis/api` (`services/api`) — HTTP API (`node:sqlite` default or Neon Postgres via `DATABASE_URL`, migrations `001`–`008`), two-track receipts, V4 payout-rule validation & merchant isolation, V8–V10 HTTP routes, and fail-closed Fuji access reader.
- `@grantis/workers` (`services/workers`) — Circle Iris V2 raw-message poller, Stellar `CctpForwarder` matcher, reconciliation loop, and E2E tests.
- `@grantis/web` (`apps/web`) — React + Vite app with `Checkout` as the default landing tab (`@studio` one-link flow) plus separate Stellar-only `SplitTicket` receipt bound to live V6 Testnet tx hashes and `stellarSeatAdapter.ts`.
- `contracts/avalanche-pass` — Foundry Solidity `PaidGrantedPass` receiver (`forge test`).
- `contracts/stellar-router` — Soroban Rust `PaidGrantedRouter` (Axelar GMP).
- `contracts/stellar-payout-policy` — Soroban V4 payout policy (`GrantisPayoutPolicy`).
- `contracts/stellar-workshop-escrow` — Soroban V5 run-or-refund escrow (`GrantisWorkshopEscrow`).
- `contracts/stellar-sponsored-seat` — Soroban V6 sponsored seat (`GrantisSponsoredSeat`).
- `contracts/stellar-sponsored-cohort` — Soroban V7 sponsored cohort (`GrantisSponsoredCohort`).
- `contracts/stellar-handle-registry` — Soroban permissionless handle registry (`GrantisHandleRegistry`).
- `scripts/verify-live.mjs` — Zero-key, zero-install read-only verifier for live Fuji, Stellar, and Iris V2 state.

## Environment Variables (No Secrets)

Copy `.env.example` to `.env.testnet.local` if you want to connect to Neon Postgres or run live testnet scripts. The default local demo needs **no secrets**:

| Variable | Required? | Description |
| --- | --- | --- |
| `DATABASE_URL` | Optional | Neon Postgres connection string; falls back to local SQLite when unset |
| `PORT` | Optional | API port (default `4000`) |
| `CORS_ORIGIN` | Optional | Allowed web origin (default `http://localhost:5173`) |
| `FUJI_RPC_URL` | Optional | Avalanche Fuji RPC endpoint |
| `FUJI_PASS_CONTRACT_ADDRESS` | Optional | `PaidGrantedPass` address |
| `STELLAR_RPC_URL` | Optional | Soroban Testnet RPC endpoint |
| `STELLAR_ROUTER_CONTRACT_ID` | Optional | `PaidGrantedRouter` contract ID |
| `STELLAR_PAYOUT_ACCOUNT_G` | Optional | Primary `@studio` payout `G`-account |
| `FUJI_DEPLOYER_PRIVATE_KEY` | Scripts only | Throwaway EVM testnet key for live scripts (never commit) |

## Quickstart

Judges and AI agents can verify every suite locally or in a VM with zero secrets:

```bash
# Re-check live testnet state from public RPCs (zero keys, zero installs)
node scripts/verify-live.mjs

# Run TypeScript protocol, API, worker, E2E tests and Vite production build
pnpm install
pnpm test:all

# Run Solidity contract tests (Foundry)
cd contracts/avalanche-pass && forge test -vv

# Run Soroban contract tests
for dir in stellar-router stellar-payout-policy stellar-workshop-escrow \
           stellar-sponsored-seat stellar-sponsored-cohort stellar-handle-registry; do
  (cd "contracts/$dir" && cargo test)
done
```

## One-Command Demo

```bash
pnpm install && pnpm dev:demo
```

This starts the API on `http://localhost:4000` (local SQLite, zero secrets required) and the React + Vite UI on `http://localhost:5173`.

## Known Gaps Before Final Submission

Tracked honestly so judges and contributors know what is still external or in flight:

- **Repository visibility:** Switch `etvjay/Grantis` from Private to Public before the **Dec 29, 2026 at 20:00 UTC** deadline.
- **Walkthrough video & token hygiene:** Optionally record a ~90-second end-to-end walkthrough video and revoke the temporary npm token used for initial publish.
- **Human QA:** Complete independent `@pilot` operator wallet signing on a paid-but-pending order and final desktop/mobile visual pass. (Hosted web + API, npm packages `@grantis-stellar/protocol@0.1.0` / `@grantis-stellar/sdk@0.1.0`, all 4 CCTP V2 routes, Protocol 30 PQC, Circom 2.2.2 BN254 Groth16 ZK, and Sourcify `exact_match` are all live.)
