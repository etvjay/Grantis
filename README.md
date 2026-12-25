# Grantis

> **Paid is not granted.**
> **Stellar Hacks: Full Orbit prototype** — cross-chain checkout settled on **Stellar Testnet** in native USDC via **Circle CCTP V2**, with explicit merchant-controlled access activation on **Avalanche Fuji** via **Axelar GMP**.

One **`@studio`** link. One order. One two-track receipt. No Stellar wallet is required for students to browse or pay.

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
| **8. Multi-Chain Entry Routes** | ETH / Base → Stellar | Gated in `@grantis/protocol`'s `SUPPORT_MATRIX` so unsupported routes are rejected before funds move until full live proof completes. |

## Live Testnet Deployments

All deployments are **testnet-only**. Original v1 contracts are **frozen and archived** with their proof transactions intact.

| Component | Network | Contract ID / Address | Status |
| --- | --- | --- | --- |
| `PaidGrantedPass` (v1) | Avalanche Fuji | [`0xeA4673e5Add91ebcA740635C4dEAF6aa8013f389`](https://testnet.snowtrace.io/address/0xeA4673e5Add91ebcA740635C4dEAF6aa8013f389) | Frozen archive (original `@studio`, `@pilot`, V3 grant proofs) |
| `PaidGrantedRouter` (v1) | Stellar Testnet | [`CC24A5VBX2EGRLH5SREUES6NIULCZL56G2YDHPTY26V7IIUQVUJDTCRD`](https://stellar.expert/explorer/testnet/contract/CC24A5VBX2EGRLH5SREUES6NIULCZL56G2YDHPTY26V7IIUQVUJDTCRD) | Frozen archive |
| `PaidGrantedPass` (v2 hardened) | Avalanche Fuji | [`0x580347826406e936213645e79E71434EF7C0593e`](https://testnet.snowtrace.io/address/0x580347826406e936213645e79E71434EF7C0593e) | Active hardened |
| `PaidGrantedRouter` (v2 hardened) | Stellar Testnet | [`CBBAYNYDAJAYON2YV5DYBV7MEEUPU5WTPZWMY2GKWUZZN4YCUSBS4TZD`](https://stellar.expert/explorer/testnet/contract/CBBAYNYDAJAYON2YV5DYBV7MEEUPU5WTPZWMY2GKWUZZN4YCUSBS4TZD) | Active hardened |
| `GrantisPayoutPolicy` (V4) | Stellar Testnet | [`CAVA4KKDZ4BKYCX55NH7IG32OQHFOPU5UMNGDPY4RP6HZMGMDL25HUUQ`](https://stellar.expert/explorer/testnet/contract/CAVA4KKDZ4BKYCX55NH7IG32OQHFOPU5UMNGDPY4RP6HZMGMDL25HUUQ) | Live (per-order & daily cap) |
| `GrantisWorkshopEscrow` (V5) | Stellar Testnet | [`CCUCYINDTIPGBZGIBVFYL7ZK24DDXMYERENOPYPQHI3CGFHVPGERUVBG`](https://stellar.expert/explorer/testnet/contract/CCUCYINDTIPGBZGIBVFYL7ZK24DDXMYERENOPYPQHI3CGFHVPGERUVBG) | Live (run-or-refund escrow) |
| `GrantisSponsoredSeat` (V6) | Stellar Testnet | [`CDUGUE2KBMY55656WJOT4RFEH3ZCSWQI3YNNDI4J7NUMQZBNILM3P4QO`](https://stellar.expert/explorer/testnet/contract/CDUGUE2KBMY55656WJOT4RFEH3ZCSWQI3YNNDI4J7NUMQZBNILM3P4QO) | Live (`2+2=4` USDC funded cycle proved) |
| `GrantisSponsoredCohort` (V7) | Stellar Testnet | [`CCJOVJ2NRUHDYDNKLCQGCRXKSJW4UIM2XYEXZ2P7GU4JTVHU7XC6BYTY`](https://stellar.expert/explorer/testnet/contract/CCJOVJ2NRUHDYDNKLCQGCRXKSJW4UIM2XYEXZ2P7GU4JTVHU7XC6BYTY) | Live (`2+2=4` USDC cohort refund proved) |
| `GrantisHandleRegistry` | Stellar Testnet | [`CAGACXQ3SF5DGSMDNTC7P4UI4RCSYGS724XRYAD7OHOQYTIHYSDP67MZ`](https://stellar.expert/explorer/testnet/contract/CAGACXQ3SF5DGSMDNTC7P4UI4RCSYGS724XRYAD7OHOQYTIHYSDP67MZ) | Live (permissionless handle claims) |

## Evidence Table (Proven On-Chain Flows)

| Flow | Key On-Chain Transaction(s) | Verified Result |
| --- | --- | --- |
| **Inbound Fuji → Stellar (`d1→d27`)** | [`5a1db138...3257`](https://stellar.expert/explorer/testnet/tx/5a1db138607df20fd899a7f97b42a37421bac5a7dd6178a3f9696dde41113257) | Exact `10.0000000` native USDC on Stellar |
| **V3 `@pilot` split + Axelar GMP** | [`44f90a5d...bf05`](https://stellar.expert/explorer/testnet/tx/44f90a5d0217b8489c3b1ee5ad1b6511534d218c98055e1427ff5e78c8b1bf05) · [`01eb01ed...0ac1`](https://stellar.expert/explorer/testnet/tx/01eb01ed081b0086e1586378eb5e1c5701db35d8774c214346f3f722adee0ac1) | `3` instructor + `7` retained; Fuji pass extended `+30d`; dup reverted `#5` |
| **V4 payout cap & revocation** | `9f30b052...8e34` · `e3e60d7f...2d6e` · `38bd6446...3fc` | 2 allowed (`6/6` cap), #3 reverted `#11`, dup `#12`, wrong amt `#10`, post-revoke `#6` |
| **V6 sponsored seat (`2+2=4`)** | `f2d85f9c...bde2` · `d50e303b...d3fe` · `6711ecaf...d91a` | Reserve → dup `#9` → cancel → withdraw (`@pilot 7.0`, `student 3.0`, `contract 0`) |
| **V7 sponsored cohort (`2+2=4`)** | `329f2b0b...35d9` · `0491d04b...92b` · `4e5afd12...bff5` | Below `min_seats=2` → `Canceled` → `Refunded` (`contract 0`) |
| **Handle registry (permissionless)** | `a4e7523c...acdc` · `92e66576...6b67` | `@studio` & `@pilot` claimed; squatting `@studio` reverted `#2` |
| **Ethereum Sepolia → Stellar (`d0→d27`)** | Burn [`0x039682...564c`](https://sepolia.etherscan.io/tx/0x039682f14871a840883e0d04e85eb69a11504b248818bd90fda1e98f41b4564c) · Mint [`85c5b537...b37e`](https://stellar.expert/explorer/testnet/tx/85c5b537aab1f2b4a01601e370d321f69925daed1cb9286b6ff7c7301902b37e) | Exact **`10.0000000`** native USDC settled on Stellar (`@studio` `0 → 10.0`); Fuji pass unlock pending |
| **Base Sepolia → Stellar (`d6→d27`)** | Burn [`0x1ddb48...2129`](https://sepolia.basescan.org/tx/0x1ddb481ef2290bd32564847d401e733cc326bc2e74562000773c255d3dfc2129) | Live burn sent; Iris V2 `pending_confirmations` |

## Multi-Chain CCTP V2 Route Matrix (`@grantis/protocol`)

| Route | Chain ID | CCTP Domain | Status |
| --- | --- | --- | --- |
| Avalanche Fuji → Stellar | `43113` | `1 → 27` | `live_testnet` |
| Stellar → Avalanche Fuji | — | `27 → 1` | `live_testnet` |
| Ethereum Sepolia → Stellar | `11155111` | `0 → 27` | `awaiting_live_test` (settled live on Stellar `85c5b537...b37e`; canonical Fuji pass unlock pending) |
| Base Sepolia → Stellar | `84532` | `6 → 27` | `awaiting_live_test` (live burn sent, awaiting Iris finality) |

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

- `@grantis/protocol` (`packages/protocol`) — Exact 6 ↔ 7 decimal math, muxed `M`-address derivation, CCTP V2 hook codec, grant payload codec, and gated `SUPPORT_MATRIX`.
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

### Independent Live On-Chain Verification (Read-Only)

```bash
# Check Circle Iris V2 attestations for Ethereum Sepolia (d0) and Base Sepolia (d6)
curl -s "https://iris-api-sandbox.circle.com/v2/messages/0?transactionHash=0x039682f14871a840883e0d04e85eb69a11504b248818bd90fda1e98f41b4564c"
curl -s "https://iris-api-sandbox.circle.com/v2/messages/6?transactionHash=0x1ddb481ef2290bd32564847d401e733cc326bc2e74562000773c255d3dfc2129"

# Read the v1 PaidGrantedPass state on Avalanche Fuji (requires Foundry `cast`)
cast call 0xeA4673e5Add91ebcA740635C4dEAF6aa8013f389 "getPass(address)(uint64)" \
  0xf9da805f3d04A0E65B8FAbA6809C69311eE6017a --rpc-url https://api.avax-test.network/ext/bc/C/rpc
```

## One-Command Demo

```bash
pnpm install && pnpm dev:demo
```

This starts the API on `http://localhost:4000` (local SQLite, zero secrets required) and the React + Vite UI on `http://localhost:5173`.
