# Grantis

> **Paid is not granted.**
> **Stellar Hacks: Full Orbit prototype** — cross-chain checkout settled on **Stellar Testnet** in native USDC via **Circle CCTP V2**, with explicit merchant-controlled access activation on **Avalanche Fuji** via **Axelar GMP**.

One **`@studio`** link. One order. One two-track receipt. No Stellar wallet required for students to browse or pay.

---

## 1. The Problem

In cross-chain digital commerce, **payment settlement and access fulfillment are treated as the same event**, which breaks both sides:

1. **Silent auto-grants after unverified transfers** lose control over capacity, eligibility, refunds, and split payouts.
2. **Opaque receipts** leave buyers guessing whether their funds landed or whether access is actually active.
3. **Pooled balances** destroy order-level accountability — when a sponsored seat or cohort cancels, you cannot prove who funded which dollar without a per-order ledger.
4. **Decimal mismatches** (`6` decimals on EVM USDC vs `7` decimals on Stellar USDC) silently introduce rounding errors unless enforced with exact integer math.

## 2. The Concept & Solution

**Grantis** separates **Track 1 (Settlement)** from **Track 2 (Grant)**:

- **Track 1 — Paid (Circle CCTP V2):** A buyer pays **10 native test USDC on Avalanche Fuji** (`10000000`, 6 decimals). `TokenMessengerV2.depositForBurnWithHook` routes funds through Stellar `CctpForwarder` with a unique invoice **`M`-address** in `hookData`, delivering **exact 10 native test USDC on Stellar Testnet** (`100000000`, 7 decimals).
- **Explicit Pause — *"Paid · awaiting approval"*:** Settlement does **not** auto-grant access. The reopenable receipt stays in *"Paid · awaiting approval"* until the studio authorizes fulfillment.
- **Track 2 — Granted (Axelar GMP):** The operator approves the order. `PaidGrantedRouter` on Soroban executes `pay_gas` + `call_contract` in one transaction over **Axelar GMP** to `PaidGrantedPass` on Avalanche Fuji, which allowlists the exact Stellar source chain and router `C`-address, consumes each order key once, and activates a **30-day pass** (`2592000` seconds).
- **Fail-Closed Access Read:** `GET /v1/access/:fuji_wallet` reads `PaidGrantedPass.getPass(wallet)` directly on Fuji and returns HTTP **`503 access_unavailable`** on any RPC failure (never silently returning `false`).

## 3. Architecture

![Grantis Cross-Chain Architecture](docs/assets/architecture.svg)

```mermaid
flowchart LR
  Buyer[Buyer EVM Wallet<br/>Fuji / ETH / Base] -->|CCTP V2 + M-addr hookData| Forwarder[Stellar CctpForwarder<br/>exact 10 USDC 7dp]
  Forwarder -->|Matched invoice| Receipt[Receipt:<br/>Paid · awaiting approval]
  Receipt -->|Operator approves| Router[Soroban PaidGrantedRouter<br/>pay_gas + call_contract]
  Router -->|Axelar GMP| Pass[Fuji PaidGrantedPass<br/>1-time orderKey +30d]
  API[GET /v1/access/:wallet] -.->|Fail-closed 503| Pass
```

## 4. Use Cases

| Use Case | Scope | What Grantis Proves |
| --- | --- | --- |
| **1. `@studio` One-Link Checkout** *(primary default tab)* | Fuji ↔ Stellar | Buyer pays 10 USDC on Fuji without a Stellar wallet; `@studio` receives exact 10 USDC on Stellar; Fuji pass activates only after approval. |
| **2. Split Payout (`@pilot`, V3)** | Fuji ↔ Stellar | 10 USDC order splits into 3 USDC guest instructor + 7 USDC retained on Stellar, then extends the buyer's Fuji pass `+30d` via Axelar GMP. |
| **3. Delegated Payout Policy (V4)** | Stellar + Neon | Automated payouts bounded by per-order (`3 USDC`) and atomic daily (`6 USDC`) caps; cap #3, duplicates, wrong amounts, and post-revoke calls all revert. |
| **4. Run-or-Refund Escrow (V5)** | Stellar-only | Workshop escrow rejects premature cancellation (`BeforeCutoff`) and unauthorized refunds (`NotCanceled`) with extended state TTLs. |
| **5. Sponsored Seat (`2+2=4`, V6)** | Stellar-only | Order-level split receipt: on cancellation, `2 USDC` returns to student and `2 USDC` restores to sponsor budget (exact conservation, duplicate nullifier blocked). |
| **6. Sponsored Cohort (V7)** | Stellar-only | Cohort below `min_seats` finalizes as `Canceled`, refunds student seat, and lets sponsor withdraw unused budget to exact `0` contract balance. |
| **7. Permissionless Handles** | Stellar-only | Any wallet claims an unclaimed handle on-chain (`claim_handle`); squatting reverts with `Error(Contract, #2)`. |
| **8. Multi-Chain Entry Routes** | ETH / Base → Stellar | Gated in `@grantis/protocol`'s `SUPPORT_MATRIX` so unsupported routes are rejected before funds move until live proof completes. |

> **Note:** The Stellar-only modules (V4–V7 and `HandleRegistry`) are intentionally kept separate from the primary `@studio` Fuji↔Stellar pass flow and do **not** claim to bridge refunds back to Fuji.

## 5. Live Testnet Evidence Table

All deployments are **testnet-only** with zero mocks. Original **v1** contracts are **frozen and archived** with their historical proofs intact.

### Contracts

| Component | Network | Address / Contract ID | Status & Proof |
| --- | --- | --- | --- |
| `PaidGrantedPass` (v1) | Avalanche Fuji | [`0xeA46...f389`](https://testnet.snowtrace.io/address/0xeA4673e5Add91ebcA740635C4dEAF6aa8013f389) | Frozen archive ([`docs/live-testnet-proof.md`](docs/live-testnet-proof.md)) |
| `PaidGrantedRouter` (v1) | Stellar Testnet | [`CC24A5...TCRD`](https://stellar.expert/explorer/testnet/contract/CC24A5VBX2EGRLH5SREUES6NIULCZL56G2YDHPTY26V7IIUQVUJDTCRD) | Frozen archive ([`docs/live-testnet-proof.md`](docs/live-testnet-proof.md)) |
| `PaidGrantedPass` (v2) | Avalanche Fuji | [`0x5803...593e`](https://testnet.snowtrace.io/address/0x580347826406e936213645e79E71434EF7C0593e) | Active hardened ([`docs/v2-contract-deployments.md`](docs/v2-contract-deployments.md)) |
| `PaidGrantedRouter` (v2) | Stellar Testnet | [`CBBAYN...4TZD`](https://stellar.expert/explorer/testnet/contract/CBBAYNYDAJAYON2YV5DYBV7MEEUPU5WTPZWMY2GKWUZZN4YCUSBS4TZD) | Active hardened ([`docs/v2-contract-deployments.md`](docs/v2-contract-deployments.md)) |
| `GrantisPayoutPolicy` (V4) | Stellar Testnet | [`CAVA4K...HUUQ`](https://stellar.expert/explorer/testnet/contract/CAVA4KKDZ4BKYCX55NH7IG32OQHFOPU5UMNGDPY4RP6HZMGMDL25HUUQ) | Live ([`docs/v4-delegation-cap-proof.md`](docs/v4-delegation-cap-proof.md)) |
| `GrantisWorkshopEscrow` (V5) | Stellar Testnet | [`CCUCYI...UVBG`](https://stellar.expert/explorer/testnet/contract/CCUCYINDTIPGBZGIBVFYL7ZK24DDXMYERENOPYPQHI3CGFHVPGERUVBG) | Live (commit `6031052`, TTL patch `31485b7`) |
| `GrantisSponsoredSeat` (V6) | Stellar Testnet | [`CDUGUE...P4QO`](https://stellar.expert/explorer/testnet/contract/CDUGUE2KBMY55656WJOT4RFEH3ZCSWQI3YNNDI4J7NUMQZBNILM3P4QO) | Live `2+2=4` cycle ([`docs/v6-live-testnet-proof.md`](docs/v6-live-testnet-proof.md)) |
| `GrantisSponsoredCohort` (V7) | Stellar Testnet | [`CCJOVJ...BYTY`](https://stellar.expert/explorer/testnet/contract/CCJOVJ2NRUHDYDNKLCQGCRXKSJW4UIM2XYEXZ2P7GU4JTVHU7XC6BYTY) | Live `2+2=4` cohort ([`docs/v7-v10-proofs.md`](docs/v7-v10-proofs.md)) |
| `GrantisHandleRegistry` | Stellar Testnet | [`CAGACX...67MZ`](https://stellar.expert/explorer/testnet/contract/CAGACXQ3SF5DGSMDNTC7P4UI4RCSYGS724XRYAD7OHOQYTIHYSDP67MZ) | Live permissionless ([`docs/handle-registry-proof.md`](docs/handle-registry-proof.md)) |

### Proven On-Chain Flows

| Flow | Key On-Chain Transaction(s) | Verified Result |
| --- | --- | --- |
| **Inbound Fuji → Stellar (`d1→d27`)** | [`5a1db138...3257`](https://stellar.expert/explorer/testnet/tx/5a1db138607df20fd899a7f97b42a37421bac5a7dd6178a3f9696dde41113257) | Exact `10.0000000` native USDC on Stellar |
| **V3 `@pilot` split + Axelar GMP** | [`44f90a5d...bf05`](https://stellar.expert/explorer/testnet/tx/44f90a5d0217b8489c3b1ee5ad1b6511534d218c98055e1427ff5e78c8b1bf05) · [`01eb01ed...0ac1`](https://stellar.expert/explorer/testnet/tx/01eb01ed081b0086e1586378eb5e1c5701db35d8774c214346f3f722adee0ac1) | `3` instructor + `7` retained; Fuji pass extended `+30d`; dup reverted `#5` |
| **V4 payout cap & revocation** | `9f30b052...8e34` · `e3e60d7f...2d6e` · `38bd6446...3fc` | 2 allowed (`6/6` cap), #3 reverted `#11`, dup `#12`, wrong amt `#10`, post-revoke `#6` |
| **V6 sponsored seat (`2+2=4`)** | `f2d85f9c...bde2` · `d50e303b...d3fe` · `6711ecaf...d91a` | Reserve → dup `#9` → cancel → withdraw (`@pilot 7.0`, `student 3.0`, `contract 0`) |
| **V7 sponsored cohort (`2+2=4`)** | `329f2b0b...35d9` · `0491d04b...92b` · `4e5afd12...bff5` | Below `min_seats=2` → `Canceled` → `Refunded` (`contract 0`) |
| **Handle registry (permissionless)** | `a4e7523c...acdc` · `92e66576...6b67` | `@studio` & `@pilot` claimed; squatting `@studio` reverted `#2` |
| **Ethereum Sepolia → Stellar (`d0→d27`)** | [`0x039682...564c`](https://sepolia.etherscan.io/tx/0x039682f14871a840883e0d04e85eb69a11504b248818bd90fda1e98f41b4564c) | Live burn sent; Iris V2 `pending_confirmations` (gated `awaiting_live_test`) |
| **Base Sepolia → Stellar (`d6→d27`)** | [`0x1ddb48...2129`](https://sepolia.basescan.org/tx/0x1ddb481ef2290bd32564847d401e733cc326bc2e74562000773c255d3dfc2129) | Live burn sent; Iris V2 `pending_confirmations` (gated `awaiting_live_test`) |

Full route details and tx hashes: [`docs/multichain-cctp-progress.md`](docs/multichain-cctp-progress.md) · [`docs/STATE.md`](docs/STATE.md).

## 6. Judge Quickstart (Machine, VM, or AI Agent)

### A. Run the Full Local Demo (Zero Secrets Required)

```bash
git clone https://github.com/etvjay/Grantis.git
cd Grantis
pnpm install
pnpm dev:demo
```

- **Web UI:** `http://localhost:5173` — opens on the **`Checkout`** tab (`@studio` one-link flow). Switch to the separate **`SplitTicket`** view to inspect the live V6 Stellar-only sponsored-seat proof.
- **API:** `http://localhost:4000` — uses local `node:sqlite` automatically when `DATABASE_URL` is unset (Neon Postgres migrations `001`–`008` are used when `DATABASE_URL` is set).

### B. Verify Every Test Suite & Build

```bash
# TypeScript: @grantis/protocol (10/10), @grantis/api (8/8), @grantis/workers (6/6), @grantis/web build
pnpm test:all

# Solidity (Foundry): 11/11
(cd contracts/avalanche-pass && forge test -vv)

# Soroban (Cargo): all 6 contracts (13 unit tests total)
for dir in stellar-router stellar-payout-policy stellar-workshop-escrow \
           stellar-sponsored-seat stellar-sponsored-cohort stellar-handle-registry; do
  (cd "contracts/$dir" && cargo test)
done
```

### C. Independently Verify Live On-Chain State (Read-Only)

```bash
# Check Iris V2 attestation status for the pending Ethereum Sepolia (d0) and Base Sepolia (d6) burns
curl -s "https://iris-api-sandbox.circle.com/v2/messages/0?transactionHash=0x039682f14871a840883e0d04e85eb69a11504b248818bd90fda1e98f41b4564c"
curl -s "https://iris-api-sandbox.circle.com/v2/messages/6?transactionHash=0x1ddb481ef2290bd32564847d401e733cc326bc2e74562000773c255d3dfc2129"

# Read the v1 PaidGrantedPass state on Avalanche Fuji (requires Foundry `cast`)
cast call 0xeA4673e5Add91ebcA740635C4dEAF6aa8013f389 "getPass(address)(uint64)" \
  0xf9da805f3d04A0E65B8FAbA6809C69311eE6017a --rpc-url https://api.avax-test.network/ext/bc/C/rpc
```

### D. Repository Layout

- `packages/protocol` (`@grantis/protocol`) — Exact 6 ↔ 7 decimal math, muxed `M`-address derivation, CCTP V2 hook codec, grant payload codec, gated `SUPPORT_MATRIX`.
- `services/api` (`@grantis/api`) — HTTP API (`node:sqlite` or Neon Postgres `migrations/001`–`008`), two-track receipts, V4 payout-rule validation & merchant isolation, V8–V10 routes, fail-closed Fuji access reader.
- `services/workers` (`@grantis/workers`) — Circle Iris V2 raw-message poller, Stellar `CctpForwarder` matcher, reconciliation loop, E2E test suite.
- `apps/web` (`@grantis/web`) — React + Vite UI (`Checkout` default tab, separate `SplitTicket` view bound to live V6 tx hashes, `stellarSeatAdapter.ts`).
- `contracts/*` — Foundry `avalanche-pass` + 6 Soroban Rust contracts (`stellar-router`, `stellar-payout-policy`, `stellar-workshop-escrow`, `stellar-sponsored-seat`, `stellar-sponsored-cohort`, `stellar-handle-registry`).
- `docs/*` — Full architecture SVG and ordered on-chain proof docs.

### E. Optional Environment Variables (`.env.example`)

Only needed for Neon Postgres or running live testnet scripts (never commit `.env.testnet.local`):

| Variable | Required? | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Optional | Neon Postgres connection string (defaults to local SQLite) |
| `PORT` / `CORS_ORIGIN` | Optional | API port (`4000`) and allowed web origin (`http://localhost:5173`) |
| `FUJI_RPC_URL` / `FUJI_PASS_CONTRACT_ADDRESS` | Optional | Avalanche Fuji RPC & `PaidGrantedPass` address |
| `STELLAR_RPC_URL` / `STELLAR_ROUTER_CONTRACT_ID` | Optional | Soroban Testnet RPC & `PaidGrantedRouter` ID |
| `STELLAR_PAYOUT_ACCOUNT_G` | Optional | Primary `@studio` payout `G`-account |
| `FUJI_DEPLOYER_PRIVATE_KEY` | Scripts only | Throwaway EVM testnet key for live scripts |
