# Grantis: where things stand

**Last saved:** 2027-01-01
**Repo:** [`etvjay/Grantis`](https://github.com/etvjay/Grantis)
**Hackathon:** Stellar Hacks: Full Orbit
**The rule behind everything:** paid is not granted. Payment and access are separate facts about one order.

## Now

The app runs on one contract, `GrantisStudio` (`CD2DWMOJE7TRJZ6UUEIUX4O425H7EHUBL7QMBEVDJTMOAOXB65WT3FFO` on Stellar testnet, code in `contracts/stellar-studio`). Anyone can open a studio on it. It has no owner and can't be changed.

It brings together what earlier versions did in contracts that only one Grantis key could use:

| Version | What it tried | Where it lives now |
| --- | --- | --- |
| V1, V2 | Pay, then a separate yes, for more than one studio | Studio IDs, passes and orders |
| V3 | Splitting a payment with an instructor | A cut for up to five people on each pass, paid with the approval |
| V4 | Spending rules with a daily cap | Helpers who approve up to a daily limit |
| V5 | Workshops that run or refund | Classes that need enough people by a date |
| V6, V7 | A seat paid for by two people | Sponsored places |
| Later | ML-DSA-65 receipts | On every order, signed by the API and checked in the browser |
| Later | Zero-knowledge eligibility | Still an experiment. The studio judges |

Around it: `packages/sdk/src/studio` (client, entry codes), `apps/web/src/app` (`studio/` and `me/` for the two sides, `front/` for public pages, `desk/` for data and the sample), and `services/api` (signs receipts).

Everything below this line is the record of earlier versions, kept as it was.

---

## 1. Unified Story (Concept, Problem, Purpose)

- **Concept:** Grantis sells **fulfilled outcomes**, not a bridge transfer. A studio shares one checkout link. A buyer pays USDC from a supported wallet, the studio receives exact USDC on Stellar, and the order is complete only when the studio fulfills what it promised (in v1/v2: an active 30-day access pass on Avalanche Fuji).
- **Use of the ID (`@studio`, `@pilot`):** Identifies the **merchant**, never controls the buyer's wallet. Lets a studio share one stable name instead of a payout `G`-account, network name, and pass contract. Each invoice freezes those terms and derives a unique numeric tag on the Stellar `M`-address so identical `10 USDC` sales stay distinct. Neither the handle nor the receipt link grants access; only the verified active pass (and SIWE session ownership) does.
- **Problem it solves:** *"I paid, but I still can't get in."* Payment and fulfillment are distinct events. Grantis binds both to one order so the buyer knows whether to wait and the studio knows whether to approve/retry without screenshots, guesswork, or charging twice.
- **Why it isn't Avalanche-only:** Circle CCTP V2 supports native USDC on Base, Ethereum, Arbitrum, Avalanche, and Stellar. All three EVM testnets — **Avalanche Fuji (`d1`)**, **Ethereum Sepolia (`d0`)**, and **Base Sepolia (`d6`)** — are now live-proven into **Stellar Testnet (`d27`)** via `CctpForwarder`, with canonical pass fulfillment on Avalanche Fuji via Axelar GMP. Unsupported combinations are rejected *before* funds move.
- **Hackathon framing:** *"Pay on one chain, unlock a membership on another"* alone is weak (Unlock already offers that). Grantis's decisive demo is **what happens after something goes wrong**: the buyer paid, the pass is still inactive, and the studio finishes the original order without a second charge or a duplicate 30-day grant.

---

## 2. Live Testnet Deployments (v2 + V4 Active; v1 Frozen & Archived)

| Component | Network | Address / Proof |
| --- | --- | --- |
| `GrantisEscrowRouter` **(checkout, paid from Stellar)** | Stellar Testnet | `CBYOGABKOR7V7WRWGMGW2K5LETW2YAIXLVMDR75JZYTIH3LT355MFYI6` |
| `GrantisCrossChainEscrow` **(checkout, paid from other chains)** | Stellar Testnet | `CBQ6PR75SH4SOY3U3GCS5PCAKEWZMSAPLLUAS3W2GOINJQWEKLNIOWDV` (deploy tx `da5b7aaf...9a42`) |
| `PaidGrantedPass` **(v2 hardened)** | Avalanche Fuji (`43113`) | `0x580347826406e936213645e79E71434EF7C0593e` |
| `PaidGrantedRouter` **(v2 hardened)** | Stellar Testnet | `CBBAYNYDAJAYON2YV5DYBV7MEEUPU5WTPZWMY2GKWUZZN4YCUSBS4TZD` |
| Shared v2 `routeHash` | Both | `0xdd8fb8d6fb7a8ec035bea649d36c35387eee85072834c014d7961b01c756ca3a` |
| `GrantisPayoutPolicy` **(V4 on-chain)** | Stellar Testnet | `CAVA4KKDZ4BKYCX55NH7IG32OQHFOPU5UMNGDPY4RP6HZMGMDL25HUUQ` |
| `GrantisWorkshopEscrow` **(V5 on-chain)** | Stellar Testnet | `CCUCYINDTIPGBZGIBVFYL7ZK24DDXMYERENOPYPQHI3CGFHVPGERUVBG` |
| `GrantisSponsoredSeat` **(V6 on-chain)** | Stellar Testnet | `CDUGUE2KBMY55656WJOT4RFEH3ZCSWQI3YNNDI4J7NUMQZBNILM3P4QO` |
| `GrantisSponsoredCohort` **(V7 on-chain)** | Stellar Testnet | `CCJOVJ2NRUHDYDNKLCQGCRXKSJW4UIM2XYEXZ2P7GU4JTVHU7XC6BYTY` |
| `GrantisHandleRegistry` **(on-chain)** | Stellar Testnet | `CAGACXQ3SF5DGSMDNTC7P4UI4RCSYGS724XRYAD7OHOQYTIHYSDP67MZ` |
| `GrantisPqAttestor` **(Protocol 30 ML-DSA-65)** | Stellar Testnet | `CAEPHGAX3BFX37TU4YHUEXAXBDF5MKVPU72SYWEDJJNHDPHXRFQNV5XB` (live tx `9ea2ffe9...ec1eb`) |
| `GrantisSponsoredSeatZk` **(BN254 Groth16)** | Stellar Testnet | `CCTS7WHONUCALO4LAWPFJJPXTK5QUQYZD3FH2PPA3DBMNHMMIGKQ53LG` (real Circom 2.2.2 proof tx `f76bb22a...91f4`) |
| `PaidGrantedPass` **(v1 frozen/archived)** | Avalanche Fuji (`43113`) | `0xeA4673e5Add91ebcA740635C4dEAF6aa8013f389` |
| `PaidGrantedRouter` **(v1 frozen/archived)** | Stellar Testnet | `CC24A5VBX2EGRLH5SREUES6NIULCZL56G2YDHPTY26V7IIUQVUJDTCRD` |
| `@studio` payout `G`-account | Stellar Testnet | `GARWEYGOAWKEUAWSNCPO4ZQXFBDUZO2232HNHLSIRGSBM6LPCQDFYSBR` |
| `@pilot` payout `G`-account | Stellar Testnet | `GDDIRLAED22NWKI5GUCWTXF6NR4OUTCGI7Q2JVG2WW56HVXFFDHMF3V5` |
| Neon Postgres | `aws-us-east-2` | Project `wispy-haze-04230548` (migrations `001`–`008`, 16 live tables) |
| Neon Function API (`@grantis/api`) | `aws-us-east-2` (Node 24) | `https://br-raspy-firefly-bo6ef3rf-api.compute.c-11.us-east-2.aws.neon.tech/` |

Full deployment & live on-chain V4 proof details: [`docs/v2-contract-deployments.md`](v2-contract-deployments.md).

### Proven Live On-Chain Flows
1. **Inbound `@studio` (`Fuji 1 → Stellar 27`):** `0x99d7a5ea...0f40` → Iris complete → Stellar `mint_and_forward` `5a1db138...3257` (`10.0000000` USDC, tag `1`).
2. **Fulfillment (`Stellar → Fuji` via Axelar GMP):** `533d4753...4ed2` → Fuji `getPass` `active: true`, `expiresAt: 1800740966` (`2027-01-23T21:49:26.000Z`, exact `2592000s`).
3. **Outbound round-trip (`Stellar 27 → Fuji 1`):** Approve `9be1f746...ef1be` → Burn `247f5449...7dd2` → Iris complete → Fuji `receiveMessage` `0x61008433...ec70` (`20.000000` USDC restored).
4. **Inbound `@pilot` isolation (`Fuji 1 → Stellar 27`):** Burn `0x7fcbebc8...48d84` → Stellar `mint_and_forward` `e3c3fb5d...9793` (`@pilot` `10.0000000`, `@studio` remained `0.0000000`).
5. **Members-only resource gate (`GET /v1/members/pilot/resource`):** Requires SIWE wallet-ownership session (`HttpOnly; SameSite=Strict` cookie or Bearer) + merchant-scoped unexpired grant + live Fuji `getPass(sessionWallet)`. `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, `POST /v1/auth/logout`.
6. **Durable worker & recovery:** `services/workers/src/daemon.ts` runs full async Postgres reconciliation and resumes durable cursors from Neon; `pnpm recover:order <id>` recovers stalled orders without another burn.

---

## 3. Repository Code Checkpoint (`main` at `97ee075`+)

- `packages/protocol`: **21/21** tests passed (unit math, `M`-address, CCTP V2 codec, ABI grant payload, outbound helper, `SUPPORT_MATRIX` with Fuji, Sepolia, and Base Sepolia all `live_testnet`).
- `packages/sdk`: **14/14** tests passed, including the escrow clients.
- `services/api`: **13/13** tests passed (signed escrow receipts, orders, unpaid guard, live Fuji access `503` guard, SIWE auth, `OPERATOR_API_TOKEN` guard, members-only SIWE gate, delegation policy evaluator, SEP-2 federation, Ed25519 private membership credentials).
- `services/workers`: **6/6** tests passed (two-track E2E, strict SAC/deadline verifier, real ledger `6425048` XDR map decoder, Iris poller).
- `apps/web`: **28/28** tests passed, and the production build passed. Every TypeScript example in the docs is type-checked against the SDK.
- `contracts/stellar-crosschain-escrow`: **14/14** tests passed.
- `contracts/avalanche-pass`: **11/11** Forge tests passed (`PaidGrantedPass` v2 verified `exact_match` on Sourcify — source match, not a security audit).
- `contracts` (Soroban Cargo suites): **13/13** tests passed across router, payout policy, workshop escrow, sponsored seat, sponsored cohort, and handle registry.
- `apps/web`: TypeScript + Vite build passed (liquid-glass landing page with a genie dock, a liquid-drop loader and synthesised sound, Phosphor icons, Dual-Rail backdrop, and an app in the same style: `/connect`, `/app`, `/app/passes`, `/app/sample`, `/@studio`, `/r/:orderId`).
- `scripts/verify-live.mjs`: **29/29** zero-key live on-chain checks passed (0 awaiting finality, 0 failed).

### Key Documentation
- [`README.md`](../README.md) — Audience, env vars (no secrets), one-command `pnpm dev:demo`
- [`docs/live-testnet-proof.md`](live-testnet-proof.md) — Complete ordered `@studio` + outbound proofs with Snowtrace / Stellar Expert / Axelarscan links
- [`docs/pilot-e2e-receipt.md`](pilot-e2e-receipt.md) — Redacted `@pilot` settlement & isolation proof
- [`docs/privacy-and-data-map.md`](privacy-and-data-map.md) — Public vs. off-chain data map, decision gate, retention, GDPR checklist

---

## 4. One-Slide Receipt Diagram (V1–V10 Live/Proven on Testnet & Neon)

Amounts are in test USDC.

```
@studio  /  WORKSHOP RECEIPT  /  ONE ORDER
Promised: one 30-day pass for the student  ·  Seat price: 10
│
├─ Who funded the seat?
│  Standard: student 10   |   Sponsored (V6–V7, Stellar-only): student 2 + sponsor 2 = 4
│  For a sponsored seat, show "aid approved," not income documents.
│
├─ May the class run?                                      V5 (live Soroban escrow)
│  Hold funds until cutoff. Count only fully funded seats.
│  ├─ Fewer than min → refund each payer's share; no payout or pass.
│  └─ min or more    → release funds and fulfill each booking below.
│
├─ What does this student get?                          V1–V2 (live on testnet)
│  Paid → studio approves → Fuji confirms → pass active until expiry.
│  If pending: resume this order; no second charge or extra 30 days.
│
└─ Who gets paid for this seat?                         V3–V4 (live / Neon-proven)
   Instructor 3 · studio 7. The instructor gets money, not a pass.
   With a 30/day instructor cap, payout #11 waits for approval;
   the student's payment is still confirmed.
```

- **Receipt:** *"10 USDC received · 30-day pass pending studio approval · no need to pay again."* After Fuji confirms, replace *"pending"* with *"active until [expiry]."* The receipt explains what happened. **It is not the pass:** forwarding it must not give anyone access.
- **How passes are issued:** Worker verifies the **specific order** via `getOrderGrant(orderKey)` (so a repeat buyer's older pass never marks a new order `granted`); buyer access checks SIWE wallet ownership + merchant grant + `getPass(wallet)`.

### Roadmap Status
- **V1–V2 — Live on testnet:** `@studio` & `@pilot` inbound `Fuji 1 → Stellar 27`, Axelar GMP fulfillment `Stellar → Fuji`, outbound round-trip `Stellar 27 → Fuji 1`, duplicate reverted `Error(Contract, #5)`.
- **V3 — Live on testnet (`ord_c15d545bb494`):** `10` in to `@pilot` → `3` to guest instructor (`44f90a5d...bf05`, no pass issued) + `7` retained by `@pilot` + buyer pass extended `+30d` (`01eb01ed...0ac1`, `1800740966 → 1803332966`). See [`docs/v3-split-payout-receipt.md`](v3-split-payout-receipt.md).
- **V4 — Proven live on Neon Postgres (`migrations/007_v4_payout_rules.sql`, 13 tables):** Atomic `SELECT ... FOR UPDATE` enforcement of `3 USDC/order`, `30 USDC/day` cap, expiry, and revocation. Sales #1–#10 allowed; **sale #11 blocked (`daily_cap_exceeded` → `manual_approval`)**; retry #10 idempotent. See [`docs/v4-delegation-cap-proof.md`](v4-delegation-cap-proof.md).
- **V5 — Run or Refund (live Soroban escrow):** Deployed at `CCUCYINDTIPGBZGIBVFYL7ZK24DDXMYERENOPYPQHI3CGFHVPGERUVBG` (`contracts/stellar-workshop-escrow`, **2/2** Cargo tests for both Run & Refund paths + live Testnet `BeforeCutoff`/`NotCanceled` proofs). See [`docs/v2-contract-deployments.md`](v2-contract-deployments.md).
- **V6 — Sponsored Seats (live Soroban escrow):** Deployed at `CDUGUE2KBMY55656WJOT4RFEH3ZCSWQI3YNNDI4J7NUMQZBNILM3P4QO` (`contracts/stellar-sponsored-seat`, **2/2** Cargo tests for `5+5=10` completion, nullifier uniqueness, cancel `5` student / `5` sponsor restoration, and zero-balance conservation; ZK verifier adapter is a future step). See [`docs/v2-contract-deployments.md`](v2-contract-deployments.md).
- **Before Jan 1, 2027 at 17:00 UTC:**
  1. Have an independent `@pilot` operator resolve a paid-but-pending order unaided and record their answer (*"Would you use this instead of what you do today?"*).
  2. Switch [`etvjay/Grantis`](https://github.com/etvjay/Grantis) to **Public** and submit repo URL, `README.md`, contract IDs, and tx hashes.
  3. Optional: record short walkthrough video (Checkout → paid-but-pending Receipt → Studio Queue → active Fuji pass).
