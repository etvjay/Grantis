# Grantis

**Paid is not granted.**

Grantis is checkout and receipt infrastructure for **passes, cohorts, and gated memberships** paid in test USDC on **Stellar Testnet**. A studio shares one link. A buyer pays 10 USDC into the Stellar escrow contract, where the money is held while the pass stays locked. The studio then approves (releasing the payment and starting a 30-day pass) or declines (refunding the full 10 USDC immediately, with a 24-hour timeout refund if unanswered). Paying from other chains (Base Sepolia, Avalanche Fuji, and Ethereum Sepolia) is available in beta. One reopenable receipt shows payment and access separately so nobody pays twice, nobody overbooks a seat, and nobody can fake access on an outage.

> **Status:** Testnet-only prototype built for **Stellar Hacks: Full Orbit**. No mainnet service or security audit is claimed; Sourcify verification is source match only.

**[Live App](https://usegrantis.vercel.app)** · **[Approved Receipt](https://usegrantis.vercel.app/r/esc_0f23d842ada7312fc1c0d7fe1826eae11ba3685526658c068a97851ae292ff3e)** · **[Declined Receipt (Refunded)](https://usegrantis.vercel.app/r/esc_de556577c355182427eb2cbd71456e4f8af8d4abbd345405e6f769fc578387f6)** · **[Try `@studio` Checkout](https://usegrantis.vercel.app/@studio)** · **[Docs](https://usegrantis.vercel.app/docs)** · **[Contracts](https://usegrantis.vercel.app/contracts)** · **[npm SDK](https://www.npmjs.com/package/@grantis-stellar/sdk)**

---

## The 30-Second Pitch

In most crypto checkouts, **a payment automatically unlocks the door**. That breaks real businesses:

- A workshop can oversell its last seat if it has no approval step.
- A buyer who sees one vague "Success" badge still asks: *"Did my money land, and can I get in yet?"*
- If a class has a guest instructor split or a scholarship sponsor, a pooled wallet can't prove who gets what back when a seat cancels.
- If a blockchain RPC goes down, naive apps return `active: false` and lock paying members out.

**Grantis separates two facts that should never be merged:**
1. **Did the money arrive?** (Held in escrow on Stellar Testnet for Stellar payments, or settled via Circle CCTP V2 in beta for other chains.)
2. **Did the studio open the door?** (A 30-day pass issued only after explicit studio approval. Stellar payments get a pass on Stellar. Payments from other chains get a pass on Avalanche Fuji.)

---

## Who It's For

| Role | What they do with Grantis | What they get |
| --- | --- | --- |
| **Studios & cohort hosts** | Share one `/@studio` checkout link and review escrowed orders in an approval queue | Control over capacity, eligibility, and approval/refund decisions before granting access |
| **Buyers & students** | Pay 10 test USDC from a Stellar Testnet wallet (or Base Sepolia, Avalanche Fuji, Ethereum Sepolia in beta) | One shareable `/r/:orderId` receipt that separates payment from access (no need to pay twice) |
| **Scholarship sponsors** | Co-fund seats in the separate Stellar-only sponsored-seat flow | Exact per-order refund tracking (`2` student + `2` sponsor = `4` → `2` refunded, `2` restored, contract `0`) |
| **Developers & judges** | Install `@grantis-stellar/sdk`, read the live escrow contract or API, or run `node scripts/verify-live.mjs` | Keyless verification of settlements, escrow orders, pass grants, and fail-closed guards |

---

## Concrete Walkthrough: Northstar Design Studio (`@studio`)

Imagine **Northstar Design Studio** runs a 30-day *Design Systems Cohort* priced at **10 test USDC** per seat.

1. **Share one link.** Northstar posts `https://usegrantis.vercel.app/@studio`. Buyers don't need to know raw contract IDs or memos.
2. **Buyer pays 10 test USDC.** Maya pays **10 USDC** from her **Stellar Testnet** wallet into `GrantisEscrowRouter`. (Paying from Base Sepolia, Avalanche Fuji, or Ethereum Sepolia via Circle CCTP V2 is available in beta and currently completed by hand.)
3. **Receipt holds at "Paid, waiting for approval."** Maya immediately gets a reopenable receipt URL (`/r/esc_<orderKey>`). It shows two separate facts:
   - **Payment:** *10 USDC held in escrow*
   - **Access:** *Locked until the studio approves*
4. **Studio approves or declines.** In `/app/studio`, Northstar approves (releasing **10 USDC** to the studio and starting Maya's 30-day pass on Stellar) or declines (returning the full **10 USDC** to Maya immediately). If the studio doesn't answer within 24 hours, anyone can claim the refund back to the buyer.
5. **Pass location:** Stellar payments get a pass on **Stellar Testnet**. Payments from other chains get a pass on **Avalanche Fuji**.
6. **Gated content checks live—and fails closed.** If an RPC fails while checking access, the UI shows *"Can't check right now"* and the API returns **`HTTP 503 access_unavailable`** — never `false` and never `true`.

**See real live orders right now (no wallet needed):**
- Approved Stellar escrow receipt: [`/r/esc_0f23d842ada7312fc1c0d7fe1826eae11ba3685526658c068a97851ae292ff3e`](https://usegrantis.vercel.app/r/esc_0f23d842ada7312fc1c0d7fe1826eae11ba3685526658c068a97851ae292ff3e)
- Declined & refunded Stellar escrow receipt: [`/r/esc_de556577c355182427eb2cbd71456e4f8af8d4abbd345405e6f769fc578387f6`](https://usegrantis.vercel.app/r/esc_de556577c355182427eb2cbd71456e4f8af8d4abbd345405e6f769fc578387f6)
- Try the checkout flow: [`https://usegrantis.vercel.app/@studio`](https://usegrantis.vercel.app/@studio)
- Open the studio approval queue: [`https://usegrantis.vercel.app/app/studio`](https://usegrantis.vercel.app/app/studio)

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

```mermaid
flowchart LR
  BuyerS[Buyer Wallet<br/>Stellar Testnet] -->|10 USDC| Escrow[GrantisEscrowRouter<br/>holds 10 USDC]
  Escrow -->|Approve| StellarPass[Studio paid 10 USDC<br/>+ 30d Stellar pass]
  Escrow -->|Decline or 24h timeout| Refund[Full 10 USDC refunded<br/>no pass granted]
  BuyerE[Other chains beta<br/>Fuji / ETH / Base] -->|CCTP V2 + M-addr| Forwarder[Stellar CctpForwarder]
  Forwarder -->|Manual approval| FujiPass[Avalanche Fuji Pass<br/>+30 days]
```

---

## How to run

Requires **Node.js 22+** and **pnpm 12.30.1** (pinned in `package.json`).

1. **Run the full app locally (fresh clone works with no setup):**
   ```bash
   pnpm install && pnpm dev:demo
   ```
   Starts the web app at `http://localhost:5173` and the API at `http://localhost:4000` (with local SQLite). When `VITE_STUDIO_STELLAR_ADDRESS` is empty, the checkout defaults to the public testnet studio address `GDSDPL5YMTERBMFQIPU5RO77N3A4TYAKUSW75WX4GVUXHQ4TZEKHRHMW`.

   **To approve or decline escrow orders yourself**, set `VITE_STUDIO_STELLAR_ADDRESS` in `apps/web/.env.local` to your own Stellar Testnet `G...` studio account:
   ```env
   VITE_STUDIO_STELLAR_ADDRESS=G_YOUR_STUDIO_TESTNET_ADDRESS
   ```
   Then prepare two Stellar Testnet accounts (buyer and studio) using Varial / Freighter on Testnet:
   1. Fund both accounts with test XLM via Friendbot.
   2. Add a USDC trustline on both accounts (`CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`).
   3. Get at least **10 test USDC** in the buyer account.
   4. Pay 10 USDC at `/@studio`, open the `/r/esc_<orderKey>` receipt, then switch to the studio account in `/app/studio` to click **Approve** or **Decline**.

2. **Re-verify live testnet state (no keys required):**
   ```bash
   node scripts/verify-live.mjs
   ```
   Queries public Avalanche Fuji RPC, Stellar Horizon Testnet, and Circle Iris V2 directly.

3. **Use the published npm SDK:**
   ```bash
   npm install @grantis-stellar/sdk
   ```
   Quickstart examples for `merchant`, `settlement`, and `user` clients are in [the SDK docs](https://usegrantis.vercel.app/docs/sdk).

4. **Run automated test suites:**
   ```bash
   pnpm test:all   # protocol (15) + sdk (2) + api (11) + workers (6) + web (12) + web build
   cd contracts/avalanche-pass && forge test -vv
   for dir in stellar-escrow-router stellar-multichain-router stellar-router \
              stellar-payout-policy stellar-workshop-escrow stellar-sponsored-seat \
              stellar-sponsored-cohort stellar-handle-registry; do
     (cd "contracts/$dir" && cargo test)
   done
   ```

---

## Live Proof & Security Summary

| Claim | Environment | Verified Result |
| --- | --- | --- |
| Live Stellar escrow — approved order | `GrantisEscrowRouter` | Paid [tx `fa7a9fbe…b073`](https://stellar.expert/explorer/testnet/tx/fa7a9fbe9b676d1bf9d349056997df344df2b7888981d01b4a53bffd7821b073) → Approved [tx `8f37015e…ff4a`](https://stellar.expert/explorer/testnet/tx/8f37015e9ad8c8f2c6f0fe43a772b6900e3c6b22a9078e67e6f79aa53c97ff4a) · [Receipt](https://usegrantis.vercel.app/r/esc_0f23d842ada7312fc1c0d7fe1826eae11ba3685526658c068a97851ae292ff3e) |
| Live Stellar escrow — declined & refunded | `GrantisEscrowRouter` | Paid [tx `9edb5a55…881c`](https://stellar.expert/explorer/testnet/tx/9edb5a554589ebd2ebb47d4b14d0f180ea393a3e7354152a0b777a617e74881c) → Refunded [tx `2a6dcbee…28cc`](https://stellar.expert/explorer/testnet/tx/2a6dcbee7b5314a14f3f2ef27ecfb68f16becdc4619176a77a49b1d140ed28cc) · [Receipt](https://usegrantis.vercel.app/r/esc_de556577c355182427eb2cbd71456e4f8af8d4abbd345405e6f769fc578387f6) |
| Exact EVM → Stellar settlement (beta: `d1`, `d0`, `d6` → `d27`) | Fuji, ETH Sepolia, Base Sepolia → Stellar | Exact `10.0000000` test USDC settled via `CctpForwarder` |
| Native 30-day pass grant on Stellar Testnet | `GrantisMultiChainRouter` | Granted to `@pilot` ([tx `5e6ad393…17f9`](https://stellar.expert/explorer/testnet/tx/5e6ad393801fb5e70fc5b49a14497b41e6b8f75a31b7fd6984f3748f6c2b17f9)); duplicate `order_key` reverted `Error(Contract, #5)` |
| Axelar GMP pass activation (Avalanche Fuji) | Stellar → Fuji | Fuji pass `active=true`, `+30d` ([tx `207cac90…7b00`](https://stellar.expert/explorer/testnet/tx/207cac90505c69e2ae6788f86294504d1d8f34caa616dfa3ce53846988b27b00)) |
| Hybrid Ed25519 + ML-DSA-65 attestation | Soroban Protocol 30 | Test attestation showing the contract can verify this signature type ([tx `9ea2ffe9…ec1eb`](https://stellar.expert/explorer/testnet/tx/9ea2ffe93c15844f28e635ea2a5ad95015b724b84d0e15571607e3caf3aec1eb)) |
| Real Circom 2.2.2 BN254 Groth16 ZK proof | Soroban Testnet | Verified ([tx `f76bb22a…91f4`](https://stellar.expert/explorer/testnet/tx/f76bb22a5bd70d8bfaf3ad73baaac6f9ddf275dc8ff88470e6031e5581bd91f4)); replay `#4` & bad root `#3` revert |
| Sponsored-seat & cohort cancellation (`2 + 2 = 4`) | Stellar Testnet only | `2` student + `2` sponsor restored, contract balance `0` ([tx `6711ecaf…d91a`](https://stellar.expert/explorer/testnet/tx/6711ecafd705184af1313ddbb321d0cc058047bae08de554e0d87c7070c9d91a)) |
| Fail-closed access reads & operator auth | API | `HTTP 503 access_unavailable` on RPC failure; operator routes reject by default without `OPERATOR_API_TOKEN` |
| Automated tests (`pnpm test:all`) | Local CI | **protocol 15/15 · sdk 2/2 · api 11/11 · workers 6/6 · web 12/12 · web build passed** |

---

## Deployed Testnet Contracts

### Escrow & Multi-Chain Pass Contracts (Active)

| Contract | Network | Address / Contract ID |
| --- | --- | --- |
| `GrantisEscrowRouter` | Stellar Testnet | [`CBYOGABKOR7V7WRWGMGW2K5LETW2YAIXLVMDR75JZYTIH3LT355MFYI6`](https://stellar.expert/explorer/testnet/contract/CBYOGABKOR7V7WRWGMGW2K5LETW2YAIXLVMDR75JZYTIH3LT355MFYI6) |
| `GrantisMultiChainRouter` | Stellar Testnet | [`CCRFM5ENUV5EB4G6JYHRUTZHCGF4T5T5QOJIPCA3KM3L3HBFNROYKNIO`](https://stellar.expert/explorer/testnet/contract/CCRFM5ENUV5EB4G6JYHRUTZHCGF4T5T5QOJIPCA3KM3L3HBFNROYKNIO) |
| `PaidGrantedPass` | Avalanche Fuji | [`0x9Cae918A2325121C141df0dA2C698f49Ce4C16B5`](https://testnet.snowtrace.io/address/0x9Cae918A2325121C141df0dA2C698f49Ce4C16B5) |
| `PaidGrantedPass` | Base Sepolia | [`0xaeeE2dDB5C01538230D6ef359EC9cF56Bd473BCc`](https://sepolia.basescan.org/address/0xaeeE2dDB5C01538230D6ef359EC9cF56Bd473BCc) |
| `PaidGrantedPass` | Ethereum Sepolia | [`0x8A8bB605e14128E7c5Ad3DBb4877874444f602a4`](https://sepolia.etherscan.io/address/0x8A8bB605e14128E7c5Ad3DBb4877874444f602a4) |

Default public studio address (override with `VITE_STUDIO_STELLAR_ADDRESS`): `GDSDPL5YMTERBMFQIPU5RO77N3A4TYAKUSW75WX4GVUXHQ4TZEKHRHMW`.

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

- **Web app:** `https://usegrantis.vercel.app` (short routes: `/`, `/@studio`, `/r`, `/r/esc_0f23d842ada7312fc1c0d7fe1826eae11ba3685526658c068a97851ae292ff3e`, `/r/esc_de556577c355182427eb2cbd71456e4f8af8d4abbd345405e6f769fc578387f6`, `/app/studio`, `/docs`, `/contracts`, `/proofs`)
- **Backend API (Neon Functions, Node 24):** `https://br-raspy-firefly-bo6ef3rf-api.compute.c-11.us-east-2.aws.neon.tech`
- **npm packages:** [`@grantis-stellar/protocol@0.1.1`](https://www.npmjs.com/package/@grantis-stellar/protocol) · [`@grantis-stellar/sdk@0.1.1`](https://www.npmjs.com/package/@grantis-stellar/sdk)

## Repository Layout

- `packages/protocol` — Exact 6 ↔ 7 decimal math, muxed `M`-address derivation, CCTP V2 codec, grant payload codec, hybrid PQC attestation, and ZK adapter.
- `packages/sdk` — Published TypeScript SDK (`merchant`, `settlement`, and `user` clients).
- `services/api` — HTTP API (local SQLite default or Neon Postgres via `DATABASE_URL`).
- `services/workers` — Circle Iris V2 poller, Stellar `CctpForwarder` matcher, and reconciliation loop.
- `apps/web` — React + Vite frontend (`/@studio`, `/r/:orderId`, `/app/studio`, `/docs`).
- `contracts/` — Soroban Rust contracts (including `stellar-escrow-router` and `stellar-multichain-router`) and Foundry Solidity `avalanche-pass`.
- `scripts/verify-live.mjs` — Keyless read-only verifier against public testnets.
- `docs/` — Ordered proof records (`live-testnet-proof.md`, `pilot-e2e-receipt.md`, `v2-contract-deployments.md`, `v3-split-payout-receipt.md`, `v4-delegation-cap-proof.md`, `v6-live-testnet-proof.md`, `v7-v10-proofs.md`, `handle-registry-proof.md`, `multichain-cctp-progress.md`).

## What is not finished

- **EVM settlement is manual (beta):** Payments from Base Sepolia, Avalanche Fuji, and Ethereum Sepolia are currently completed by hand.
- **No automatic EVM refunds:** Automatic refunds and 24-hour timeout refunds apply to Stellar escrow payments only.
- **Testnet only:** No mainnet deployment is live.
- **No security audit:** Contracts and code have not been formally audited.
- **Per-wallet pass scope:** The escrow contract records passes per wallet, not per studio. Apps must also check that the order's studio is the right one, as our receipt page does.

## License

Released under the [MIT License](./LICENSE).
