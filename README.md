# Grantis

**Grantis** (*paid is not granted*) — Stellar Hacks: Full Orbit prototype demonstrating explicit merchant-approved cross-chain access passes:

- **Who it serves:** Independent studios and digital-pass merchants who want to accept native USDC from buyers on **Avalanche Fuji**, receive **exact native USDC settlement on Stellar Testnet**, and stay in explicit control before granting a **30-day access pass on Avalanche Fuji**.

1. A buyer pays **10 native test USDC on Avalanche Fuji** (`10000000`, 6 decimals).
2. `@studio` receives **exactly 10 native test USDC on Stellar Testnet** (`100000000`, 7 decimals) via **Circle CCTP V2 Standard Transfer** (domain `1 -> 27`, finality `2000`) through `CctpForwarder` with a unique invoice `M`-address in `hookData`.
3. The studio operator reviews the matched Stellar settlement and authorizes fulfillment via the Soroban router (`pay_gas` + `call_contract` in one transaction over **Axelar GMP**).
4. `PaidGrantedPass` on Avalanche Fuji allowlists the exact Stellar source chain (`stellar-2026-q1-2`) and router C-address, consumes each order key once, and grants a **30-day pass** (`2592000` seconds).
5. `GET /v1/access/:fuji_wallet` reads `PaidGrantedPass.getPass(wallet)` directly and returns HTTP `503 access_unavailable` on any read failure (never `false`).

## Live Testnet Proof

See [`docs/live-testnet-proof.md`](docs/live-testnet-proof.md) for the complete ordered on-chain trail covering:
- Inbound payment (`Fuji 1 → Stellar 27`, `10.0000000` USDC)
- Fulfillment (`Stellar → Fuji` via Axelar GMP, active 30-day pass)
- Live outbound round-trip (`Stellar 27 → Fuji 1`, `10.000000` USDC restored to `20.000000` USDC)
- Live second merchant alias (`@pilot`) funded on Stellar Testnet and registered in Neon Postgres

## Environment Variables (No Secrets)

Copy `.env.example` to `.env.testnet.local` if you want to connect to Neon Postgres or run live testnet scripts. The default local demo needs **no secrets**:

| Variable | Required? | Description |
| --- | --- | --- |
| `DATABASE_URL` | Optional | Neon Postgres connection string; falls back to local SQLite when unset |
| `PORT` | Optional | API port (default `4000`) |
| `CORS_ORIGIN` | Optional | Allowed web origin (default `http://localhost:5173`) |
| `FUJI_RPC_URL` | Optional | Avalanche Fuji RPC endpoint |
| `FUJI_PASS_CONTRACT_ADDRESS` | Optional | Live `PaidGrantedPass` address (`0xeA4673e5Add91ebcA740635C4dEAF6aa8013f389`) |
| `STELLAR_RPC_URL` | Optional | Soroban Testnet RPC endpoint |
| `STELLAR_ROUTER_CONTRACT_ID` | Optional | Live `PaidGrantedRouter` ID (`CC24A5VBX2EGRLH5SREUES6NIULCZL56G2YDHPTY26V7IIUQVUJDTCRD`) |
| `STELLAR_PAYOUT_ACCOUNT_G` | Optional | Primary `@studio` payout `G`-account |
| `FUJI_DEPLOYER_PRIVATE_KEY` | Scripts only | Throwaway Fuji key for live deploy/burn/relay scripts (never commit) |

## Workspace Layout

- `packages/protocol` — Integer-only 6 <-> 7 decimal math, muxed `M`-address derivation, CCTP V2 raw message & hook codec (rejecting `W`-addresses), shared Solidity ABI grant payload encoder/decoder, and golden vector generator (`tests/fixtures/golden-vectors.json`).
- `contracts/avalanche-pass` — Foundry Solidity `PaidGrantedPass` receiver, Forge tests, and `script/Deploy.s.sol`.
- `contracts/stellar-router` — Soroban Rust router (`stellar-axelar-*` `2.0.1`, `soroban-sdk` `25`), unit tests, and `paid_granted_router.wasm`.
- `services/api` — HTTP API with `node:sqlite` store (matching `migrations/001_init.sql`), two-track receipts, unpaid-approval guard, and live Fuji access reader.
- `services/workers` — Circle Iris V2 raw-message poller, Stellar `CctpForwarder` settlement matcher, `runWorkerTick` reconciliation loop, and full two-track E2E test.
- `apps/web` — React + Vite checkout, reopenable two-track receipt, and studio approval queue.
- `config/networks/testnet.json` — Verified Avalanche Fuji & Stellar Testnet public addresses.
- `runbooks/deploy-testnet.md` — Copy-paste testnet deployment and peer-binding runbook.

## Quickstart

```bash
# Run TypeScript protocol, API, worker, E2E tests and Vite production build
pnpm install
pnpm test:all

# Run Solidity contract tests (Foundry)
cd contracts/avalanche-pass && forge test -vv

# Run Soroban contract tests and build WASM
cd contracts/stellar-router && cargo test && stellar contract build
```

## One-Command Demo

```bash
pnpm install && pnpm dev:demo
```

This starts the API on `http://localhost:4000` (local SQLite, zero secrets required) and the React + Vite UI on `http://localhost:5173`.
