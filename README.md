# Grantis

**Paid is not granted.**

Grantis is checkout and receipt infrastructure for **passes, cohorts, and gated memberships** paid in USDC across chains. A studio shares one link. A buyer pays in test USDC from a Stellar wallet or an EVM wallet. The money settles on **Stellar Testnet**, and the studio decides *when* to activate the 30-day pass. One reopenable receipt shows both facts separately so nobody pays twice, nobody overbooks a seat, and nobody can fake access on an outage.

> **Status:** Testnet-only prototype built for **Stellar Hacks: Full Orbit**. No mainnet service or security audit is claimed; Sourcify verification is source match only.

**[Live App](https://usegrantis.vercel.app)** · **[Live Receipt (`@pilot`)](https://usegrantis.vercel.app/r/ord_c15d545bb494)** · **[Try `@studio` Checkout](https://usegrantis.vercel.app/@studio)** · **[Docs](https://usegrantis.vercel.app/docs)** · **[Contracts](https://usegrantis.vercel.app/contracts)** · **[npm SDK](https://www.npmjs.com/package/@grantis-stellar/sdk)**

---

## The 30-Second Pitch

In most crypto checkouts, **a payment automatically unlocks the door**. That breaks real businesses:

- A workshop can oversell its last seat if it has no approval step.
- A buyer who sees one vague "Success" badge still asks: *"Did my money land, and can I get in yet?"*
- If a class has a guest instructor split or a scholarship sponsor, a pooled wallet can't prove who gets what back when a seat cancels.
- If a blockchain RPC goes down, naive apps return `active: false` and lock paying members out.

**Grantis separates two facts that should never be merged:**
1. **Did the money arrive?** (Settled on Stellar Testnet via Circle CCTP V2 or direct Stellar payment.)
2. **Did the studio open the door?** (A 30-day pass issued only after explicit studio approval, on the chain the buyer paid from.)

---

## Who It's For

| Role | What they do with Grantis | What they get |
| --- | --- | --- |
| **Studios & cohort hosts** | Share one `/@studio` checkout link and review paid orders in an approval queue | Control over capacity, eligibility, and instructor splits before granting access |
| **Buyers & students** | Pay 10 test USDC from Base Sepolia, Avalanche Fuji, Ethereum Sepolia, or Stellar Testnet | One shareable `/r/:orderId` receipt that separates payment from access (no need to pay twice) |
| **Scholarship sponsors** | Co-fund seats in the separate Stellar-only sponsored-seat flow | Exact per-order refund tracking (`2` student + `2` sponsor = `4` → `2` refunded, `2` restored, contract `0`) |
| **Developers & judges** | Install `@grantis-stellar/sdk`, query the live API, or run `node scripts/verify-live.mjs` | Zero-key verification of every settlement, pass grant, attestation, and fail-closed guard |

---

## Concrete Walkthrough: Northstar Design Studio (`@studio`)

Imagine **Northstar Design Studio** runs a 30-day *Design Systems Cohort* priced at **10 test USDC** per seat. A guest instructor earns **3 USDC** per enrolled student, and the studio keeps **7 USDC**. (In this testnet prototype, `@studio` represents the studio and **`@pilot`** is a second isolated merchant with a real live order you can inspect right now.)

1. **Share one link.** Northstar posts `https://usegrantis.vercel.app/@studio`. Buyers don't need to know Northstar's raw Stellar address, invoice memo, or contract ID.
2. **Buyer pays 10 test USDC.** Maya pays **10 USDC** from her wallet on **Base Sepolia** (or Avalanche Fuji, Ethereum Sepolia, or Stellar Testnet). Circle CCTP V2 delivers **exact 10.0000000 test USDC** to Northstar on Stellar Testnet using a unique per-order invoice `M`-address—no rounding drift between 6-decimal EVM USDC and 7-decimal Stellar USDC.
3. **Receipt holds at "Paid · awaiting approval."** Maya immediately gets a reopenable receipt URL (`/r/:orderId`). It tells her two honest facts:
   - **Payment:** *10 USDC received on Stellar Testnet*
   - **Access:** *Paid · awaiting approval. Do not pay again.*
4. **Studio reviews and approves.** In `/app/studio`, Northstar confirms a seat is open (and can split `3` to the instructor + `7` retained). Nothing unlocks until the studio explicitly signs approval.
5. **30-day pass activates on Maya's chain.** Approval sends **permission, not a second payment**. `GrantisMultiChainRouter` grants the pass locally on **Stellar Testnet** or dispatches it via **Axelar GMP** to **Avalanche Fuji**, **Base Sepolia**, or **Ethereum Sepolia**. Once confirmed, Maya's receipt updates to **Access active · 30 days**.
6. **Gated content checks live—and fails closed.** If an RPC fails while checking Maya's pass, `GET /v1/access/:wallet` returns **`HTTP 503 access_unavailable`** (*"can't check right now"*), never `false` and never `true`.

**See a real live order right now (no wallet needed):**
- Open the settled & granted **`@pilot`** receipt: [`https://usegrantis.vercel.app/r/ord_c15d545bb494`](https://usegrantis.vercel.app/r/ord_c15d545bb494)
- Try the checkout flow: [`https://usegrantis.vercel.app/@studio`](https://usegrantis.vercel.app/@studio)
- Preview the studio approval queue: [`https://usegrantis.vercel.app/app/studio`](https://usegrantis.vercel.app/app/studio)

---

## Separate Stellar-Only Feature: Sponsored Seats & Cohorts

For scholarships and grant-funded cohorts, Grantis also includes a **separate Stellar Testnet flow** (not bridged back to EVM):

- A student puts in **2 test USDC** and a sponsor adds **2 test USDC** (**4 test USDC** total) into a per-order escrow contract (`GrantisSponsoredSeat` / `GrantisSponsoredCohort`).
- If the seat or cohort cancels below minimum seats, **2 returns to the student**, **2 restores to the sponsor budget**, and the contract balance returns to **0**.
- Eligibility proofs use a real **Circom 2.2.2 BN254 Groth16** circuit (`GrantisSponsoredSeatZk`) with single-use nullifiers so the same eligibility proof cannot be replayed.

---

## What It Can Be Used For

- **Cohort & workshop passes** where capacity must be checked before access starts.
- **Paid communities & gated docs** needing cross-chain USDC settlement with single-chain payout on Stellar.
- **Marketplace or studio bookings** with instructor/collaborator revenue splits and daily spending caps.
- **Scholarship & sponsored programs** requiring auditable, per-order cancellation refunds.

---

## Architecture

![Grantis Cross-Chain Architecture](docs/assets/architecture.svg)

```mermaid
flowchart LR
  Buyer[Buyer Wallet<br/>Stellar / Fuji / ETH / Base] -->|Test USDC + M-addr hookData| Forwarder[Stellar CctpForwarder<br/>exact 10.0000000 USDC]
  Forwarder -->|Matched invoice| Receipt[Public Receipt<br/>Paid · awaiting approval]
  Receipt -->|Studio approves| Router[GrantisMultiChainRouter<br/>Soroban Testnet]
  Router -->|Local pass| StellarPass[Stellar Testnet Pass<br/>+30 days]
  Router -->|Axelar GMP| EvmPass[PaidGrantedPass<br/>Fuji / Base / Sepolia +30d]
  API[GET /v1/access/:wallet] -.->|Fail-closed 503| EvmPass
```

---

## Check It Yourself in 90 Seconds

1. **Re-verify live testnet state (zero keys, zero installs):**
   ```bash
   node scripts/verify-live.mjs
   ```
   Queries public Avalanche Fuji RPC, Stellar Horizon Testnet, and Circle Iris V2 directly. Latest verified run (2026-12-27): **`29 passed, 0 awaiting finality, 0 failed`**.

2. **Use the published npm SDK:**
   ```bash
   npm install @grantis-stellar/sdk
   ```
   Quickstart examples for `merchant`, `settlement`, and `user` clients are in [the SDK docs](https://usegrantis.vercel.app/docs/sdk).

3. **Run the full app locally (zero secrets, auto-SQLite):**
   ```bash
   pnpm install && pnpm dev:demo
   ```
   Starts the web app at `http://localhost:5173` and the API at `http://localhost:4000`.

4. **Run automated test suites:**
   ```bash
   pnpm test:all   # protocol (14) + sdk (1) + api (8) + workers (6) + web build
   cd contracts/avalanche-pass && forge test -vv
   for dir in stellar-multichain-router stellar-router stellar-payout-policy \
              stellar-workshop-escrow stellar-sponsored-seat \
              stellar-sponsored-cohort stellar-handle-registry; do
     (cd "contracts/$dir" && cargo test)
   done
   ```

---

## Live Proof & Security Summary

| Claim | Environment | Verified Result |
| --- | --- | --- |
| Zero-key live verifier (`node scripts/verify-live.mjs`) | Public RPCs + Horizon | **29 passed, 0 awaiting finality, 0 failed** (2026-12-27) |
| Exact EVM → Stellar settlement (`d1`, `d0`, `d6` → `d27`) | Fuji, ETH Sepolia, Base Sepolia → Stellar | Exact `10.0000000` test USDC settled via `CctpForwarder` |
| Native 30-day pass grant on Stellar Testnet | `GrantisMultiChainRouter` | Granted to `@pilot` ([tx `5e6ad393…17f9`](https://stellar.expert/explorer/testnet/tx/5e6ad393801fb5e70fc5b49a14497b41e6b8f75a31b7fd6984f3748f6c2b17f9)); duplicate `order_key` reverted `Error(Contract, #5)` |
| Axelar GMP pass activation (Avalanche Fuji) | Stellar → Fuji | Fuji pass `active=true`, `+30d` ([tx `207cac90…7b00`](https://stellar.expert/explorer/testnet/tx/207cac90505c69e2ae6788f86294504d1d8f34caa616dfa3ce53846988b27b00)) |
| Hybrid Ed25519 + ML-DSA-65 attestation | Soroban Protocol 30 | Verified cross-language ([tx `9ea2ffe9…ec1eb`](https://stellar.expert/explorer/testnet/tx/9ea2ffe93c15844f28e635ea2a5ad95015b724b84d0e15571607e3caf3aec1eb)) and locally in `@grantis-stellar/sdk` |
| Real Circom 2.2.2 BN254 Groth16 ZK proof | Soroban Testnet | Verified ([tx `f76bb22a…91f4`](https://stellar.expert/explorer/testnet/tx/f76bb22a5bd70d8bfaf3ad73baaac6f9ddf275dc8ff88470e6031e5581bd91f4)); replay `#4` & bad root `#3` revert |
| Sponsored-seat & cohort cancellation (`2 + 2 = 4`) | Stellar Testnet only | `2` student + `2` sponsor restored, contract balance `0` ([tx `6711ecaf…d91a`](https://stellar.expert/explorer/testnet/tx/6711ecafd705184af1313ddbb321d0cc058047bae08de554e0d87c7070c9d91a)) |
| Fail-closed access reads & SIWE member gate | Neon Function API | `HTTP 503 access_unavailable` on RPC failure; `401 siwe_session_required` without wallet-signed session |
| Automated tests (`pnpm test:all`) | Local CI | **TS 29/29** (`protocol` 14, `sdk` 1, `api` 8, `workers` 6) · **Forge 11/11** · **Cargo 15/15** · **Web build passed** |

---

## Deployed Testnet Contracts

### Multi-Chain Pass Router & Receivers (Active)

| Contract | Network | Address / Contract ID |
| --- | --- | --- |
| `GrantisMultiChainRouter` | Stellar Testnet | [`CCRFM5ENUV5EB4G6JYHRUTZHCGF4T5T5QOJIPCA3KM3L3HBFNROYKNIO`](https://stellar.expert/explorer/testnet/contract/CCRFM5ENUV5EB4G6JYHRUTZHCGF4T5T5QOJIPCA3KM3L3HBFNROYKNIO) |
| `PaidGrantedPass` | Avalanche Fuji | [`0x9Cae918A2325121C141df0dA2C698f49Ce4C16B5`](https://testnet.snowtrace.io/address/0x9Cae918A2325121C141df0dA2C698f49Ce4C16B5) |
| `PaidGrantedPass` | Base Sepolia | [`0xaeeE2dDB5C01538230D6ef359EC9cF56Bd473BCc`](https://sepolia.basescan.org/address/0xaeeE2dDB5C01538230D6ef359EC9cF56Bd473BCc) |
| `PaidGrantedPass` | Ethereum Sepolia | [`0x8A8bB605e14128E7c5Ad3DBb4877874444f602a4`](https://sepolia.etherscan.io/address/0x8A8bB605e14128E7c5Ad3DBb4877874444f602a4) |

Full deployment, init, bind, and `set_destination` tx hashes are listed at [`/contracts`](https://usegrantis.vercel.app/contracts).

### Supporting Active Contracts

| Contract | Network | Address / Contract ID |
| --- | --- | --- |
| `PaidGrantedPass` (single-chain Fuji) | Avalanche Fuji | [`0x580347826406e936213645e79E71434EF7C0593e`](https://testnet.snowtrace.io/address/0x580347826406e936213645e79E71434EF7C0593e) ([Sourcify `exact_match`](https://repo.sourcify.dev/43113/0x580347826406e936213645e79E71434EF7C0593e)) |
| `PaidGrantedRouter` (single-chain Fuji) | Stellar Testnet | [`CBBAYNYDAJAYON2YV5DYBV7MEEUPU5WTPZWMY2GKWUZZN4YCUSBS4TZD`](https://stellar.expert/explorer/testnet/contract/CBBAYNYDAJAYON2YV5DYBV7MEEUPU5WTPZWMY2GKWUZZN4YCUSBS4TZD) |
| `GrantisPqAttestor` (ML-DSA-65) | Stellar Testnet | `CAEPHGAX3BFX37TU4YHUEXAXBDF5MKVPU72SYWEDJJNHDPHXRFQNV5XB` |
| `GrantisSponsoredSeatZk` (Groth16) | Stellar Testnet | `CCTS7WHONUCALO4LAWPFJJPXTK5QUQYZD3FH2PPA3DBMNHMMIGKQ53LG` |
| `GrantisPayoutPolicy` | Stellar Testnet | `CAVA4KKDZ4BKYCX55NH7IG32OQHFOPU5UMNGDPY4RP6HZMGMDL25HUUQ` |
| `GrantisWorkshopEscrow` | Stellar Testnet | `CCUCYINDTIPGBZGIBVFYL7ZK24DDXMYERENOPYPQHI3CGFHVPGERUVBG` |
| `GrantisSponsoredSeat` | Stellar Testnet | `CDUGUE2KBMY55656WJOT4RFEH3ZCSWQI3YNNDI4J7NUMQZBNILM3P4QO` |
| `GrantisSponsoredCohort` | Stellar Testnet | `CCJOVJ2NRUHDYDNKLCQGCRXKSJW4UIM2XYEXZ2P7GU4JTVHU7XC6BYTY` |
| `GrantisHandleRegistry` | Stellar Testnet | `CAGACXQ3SF5DGSMDNTC7P4UI4RCSYGS724XRYAD7OHOQYTIHYSDP67MZ` |

Original initial prototype contracts remain frozen on-chain for audit history only: Fuji `0xeA4673e5Add91ebcA740635C4dEAF6aa8013f389` and Stellar `CC24A5VBX2EGRLH5SREUES6NIULCZL56G2YDHPTY26V7IIUQVUJDTCRD`.

---

## Hosted Services & Packages

- **Web app:** `https://usegrantis.vercel.app` (short routes: `/`, `/@studio`, `/r`, `/r/ord_c15d545bb494`, `/app/studio`, `/docs`, `/contracts`, `/proofs`)
- **Backend API (Neon Functions, Node 24):** `https://br-raspy-firefly-bo6ef3rf-api.compute.c-11.us-east-2.aws.neon.tech`
- **npm packages:** [`@grantis-stellar/protocol@0.1.0`](https://www.npmjs.com/package/@grantis-stellar/protocol) · [`@grantis-stellar/sdk@0.1.0`](https://www.npmjs.com/package/@grantis-stellar/sdk)

## Repository Layout

- `packages/protocol` — Exact 6 ↔ 7 decimal math, muxed `M`-address derivation, CCTP V2 codec, grant payload codec, hybrid PQC attestation, and ZK adapter.
- `packages/sdk` — Published TypeScript SDK (`merchant`, `settlement`, and `user` clients).
- `services/api` — HTTP API (local SQLite default or Neon Postgres via `DATABASE_URL`).
- `services/workers` — Circle Iris V2 poller, Stellar `CctpForwarder` matcher, and reconciliation loop.
- `apps/web` — React + Vite frontend (`/@studio`, `/r/:orderId`, `/app/studio`, `/docs`).
- `contracts/` — Soroban Rust contracts (including `stellar-multichain-router`) and Foundry Solidity `avalanche-pass`.
- `scripts/verify-live.mjs` — Zero-key read-only verifier against public testnets.
- `docs/` — Ordered proof records (`live-testnet-proof.md`, `pilot-e2e-receipt.md`, `v2-contract-deployments.md`, `v3-split-payout-receipt.md`, `v4-delegation-cap-proof.md`, `v6-live-testnet-proof.md`, `v7-v10-proofs.md`, `handle-registry-proof.md`, `multichain-cctp-progress.md`).

## Known Gaps Before Final Submission

- **Repository visibility:** Switch `etvjay/Grantis` from Private to Public before **Dec 29, 2026 at 20:00 UTC**.
- **Public list endpoint review:** `GET /v1/orders` is currently readable without auth; confirm whether it should require `OPERATOR_API_TOKEN` or redact buyer wallet fields before going public.
- **Human QA & hygiene:** Complete independent `@pilot` operator feedback, optionally record a ~90s walkthrough video, and revoke the temporary npm token used for initial publish.
