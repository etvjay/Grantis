# Grantis

**Grantis** (*paid is not granted*) — Stellar Hacks: Full Orbit prototype for merchant-controlled cross-chain access passes.

One **`@studio`** link, one order, one receipt. No Stellar wallet is required for students to browse or pay.

1. A student pays **10 native test USDC on Avalanche Fuji** (`10000000`, 6 decimals).
2. `@studio` receives **exact 10 native test USDC on Stellar Testnet** (`100000000`, 7 decimals) via **Circle CCTP V2 Standard Transfer** (domain `1 -> 27`, finality `2000`) through `CctpForwarder` with a unique invoice `M`-address in `hookData`.
3. Until the studio approves, the receipt reads *"Paid · awaiting approval."*
4. After approval, the Soroban router sends **Axelar GMP** (`pay_gas` + `call_contract` in one transaction) to `PaidGrantedPass` on Avalanche Fuji, activating a **30-day pass** (`2592000` seconds).
5. `GET /v1/access/:fuji_wallet` reads `PaidGrantedPass.getPass(wallet)` directly and returns HTTP `503 access_unavailable` on any read failure (never `false`).

Separately on **Stellar Testnet only**, `GrantisSponsoredSeat` and `GrantisSponsoredCohort` prove order-level refund and sponsor budget conservation when a funded seat or cohort cancels (not bridged back to Fuji).

## Live Testnet Deployments

All deployments are **testnet-only**. Original v1 contracts are **frozen and archived** with their proof transactions intact.

| Component | Network | Contract ID / Address | Status |
| --- | --- | --- | --- |
| `PaidGrantedPass` (v1) | Avalanche Fuji | `0xeA4673e5Add91ebcA740635C4dEAF6aa8013f389` | Frozen archive (original `@studio`, `@pilot`, V3 grant proofs) |
| `PaidGrantedRouter` (v1) | Stellar Testnet | `CC24A5VBX2EGRLH5SREUES6NIULCZL56G2YDHPTY26V7IIUQVUJDTCRD` | Frozen archive |
| `PaidGrantedPass` (v2 hardened) | Avalanche Fuji | `0x580347826406e936213645e79E71434EF7C0593e` | Active hardened |
| `PaidGrantedRouter` (v2 hardened) | Stellar Testnet | `CBBAYNYDAJAYON2YV5DYBV7MEEUPU5WTPZWMY2GKWUZZN4YCUSBS4TZD` | Active hardened |
| `GrantisPayoutPolicy` (V4) | Stellar Testnet | `CAVA4KKDZ4BKYCX55NH7IG32OQHFOPU5UMNGDPY4RP6HZMGMDL25HUUQ` | Live (per-order & daily cap) |
| `GrantisWorkshopEscrow` (V5) | Stellar Testnet | `CCUCYINDTIPGBZGIBVFYL7ZK24DDXMYERENOPYPQHI3CGFHVPGERUVBG` | Live (run-or-refund escrow) |
| `GrantisSponsoredSeat` (V6) | Stellar Testnet | `CDUGUE2KBMY55656WJOT4RFEH3ZCSWQI3YNNDI4J7NUMQZBNILM3P4QO` | Live (`2+2=4` USDC funded cycle proved) |
| `GrantisSponsoredCohort` (V7) | Stellar Testnet | `CCJOVJ2NRUHDYDNKLCQGCRXKSJW4UIM2XYEXZ2P7GU4JTVHU7XC6BYTY` | Live (`2+2=4` USDC cohort refund proved) |
| `GrantisHandleRegistry` | Stellar Testnet | `CAGACXQ3SF5DGSMDNTC7P4UI4RCSYGS724XRYAD7OHOQYTIHYSDP67MZ` | Live (permissionless handle claims) |

### Multi-Chain CCTP V2 Route Matrix (`@grantis/protocol`)

| Route | Chain ID | CCTP Domain | Status |
| --- | --- | --- | --- |
| Avalanche Fuji → Stellar | `43113` | `1 → 27` | `live_testnet` |
| Stellar → Avalanche Fuji | — | `27 → 1` | `live_testnet` |
| Ethereum Sepolia → Stellar | `11155111` | `0 → 27` | `awaiting_live_test` (live burn sent, awaiting Iris finality) |
| Base Sepolia → Stellar | `84532` | `6 → 27` | `awaiting_live_test` (live burn sent, awaiting Iris finality) |

## Proof Documentation

- [`docs/live-testnet-proof.md`](docs/live-testnet-proof.md) — v1 inbound `Fuji 1 → Stellar 27`, Axelar GMP pass grant, outbound `Stellar 27 → Fuji 1` round-trip
- [`docs/v2-contract-deployments.md`](docs/v2-contract-deployments.md) — Hardened v2 Fuji & Stellar deployments
- [`docs/v3-split-payout-receipt.md`](docs/v3-split-payout-receipt.md) — `@pilot` split payout (`3` instructor + `7` retained) + `+30d` Fuji pass extension
- [`docs/v4-delegation-cap-proof.md`](docs/v4-delegation-cap-proof.md) — On-chain `GrantisPayoutPolicy` + Neon Postgres atomic daily cap proofs
- [`docs/v6-live-testnet-proof.md`](docs/v6-live-testnet-proof.md) — Live funded `2+2=4` test USDC reserve, nullifier guard, cancel, withdraw cycle
- [`docs/v7-v10-proofs.md`](docs/v7-v10-proofs.md) — Live Soroban cohort contract + Neon Postgres V8–V10 ledger proofs
- [`docs/handle-registry-proof.md`](docs/handle-registry-proof.md) — Permissionless `GrantisHandleRegistry` claim & squatting-rejection proofs
- [`docs/multichain-cctp-progress.md`](docs/multichain-cctp-progress.md) — Live Ethereum Sepolia and Base Sepolia CCTP V2 burns & Iris tracking
- [`docs/STATE.md`](docs/STATE.md) — Current implementation state summary

## Workspace Layout

- `@grantis/protocol` (`packages/protocol`) — Exact 6 ↔ 7 decimal math, muxed `M`-address derivation, CCTP V2 hook codec, grant payload codec, and gated `SUPPORT_MATRIX`.
- `@grantis/api` (`services/api`) — HTTP API (`node:sqlite` default or Neon Postgres via `DATABASE_URL`, migrations `001`–`008`), two-track receipts, V4 payout-rule validation & merchant isolation, V8–V10 HTTP routes, and live Fuji access reader.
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

Copy `.env.example` to `.env.testnet.local` for Neon Postgres or live testnet scripts. The default local demo needs **no secrets**:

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

## One-Command Demo

```bash
pnpm install && pnpm dev:demo
```

Starts the API on `http://localhost:4000` (local SQLite, zero secrets required) and the React + Vite UI on `http://localhost:5173`.
