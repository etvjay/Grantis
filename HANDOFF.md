# Grantis — Handoff Document

**Event:** Stellar Hacks: Full Orbit  
**Submission Deadline:** December 29, 2026 at 20:00 UTC  
**Repository:** https://github.com/etvjay/Grantis (**currently Private — switch to Public before submission**)  
**Live Frontend:** https://usegrantis.vercel.app  
**Live Backend API:** https://br-raspy-firefly-bo6ef3rf-api.compute.c-11.us-east-2.aws.neon.tech  
**Workspace:** `/home/factory-user/repos/paid-to-granted`

---

## Core Story
**"Paid is not granted."**  
Wallet payments settle immediately and cannot place a card hold. Grantis separates payment from access: a buyer pays 10 test USDC (from Base Sepolia, Avalanche Fuji, Ethereum Sepolia, or Stellar Testnet), the studio sees the payment on Stellar Testnet, and the buyer's 30-day pass stays locked until the studio approves. One public receipt link (`/r/:orderId`) shows both states in plain language, with an expandable drawer for verifying order IDs, wallet addresses, and on-chain transaction hashes.

---

## Current Live State

### Web App (Vercel Production)
- **Project:** `grantis` (`jaydearcadians-projects`)
- **Build command:**
  ```bash
  cd apps/web && VITE_API_BASE_URL=https://br-raspy-firefly-bo6ef3rf-api.compute.c-11.us-east-2.aws.neon.tech VITE_PRIVY_APP_ID=cmy5tvx5d01e00gkt11uvi5ju npm run build
  ```
- **Deploy command:**
  ```bash
  rm -rf /tmp/grantis-web-deploy && mkdir -p /tmp/grantis-web-deploy
  cp -r apps/web/dist/* /tmp/grantis-web-deploy/
  cp apps/web/vercel.json /tmp/grantis-web-deploy/
  npx --yes vercel@69.10.0 deploy --prod --yes --name grantis /tmp/grantis-web-deploy
  ```
- **Key Routes:**
  - `/` — Plain-English landing page (4 bands: hero, 3 simple steps, 4 actions, 4-row proof table, FAQ).
  - `/@studio` — Real testnet wallet checkout (`10 USDC`). **Zero simulation buttons.** Enforces strict `0x` / `G` wallet validation, includes Base Sepolia, Avalanche Fuji, Ethereum Sepolia, and Stellar Testnet, and executes `POST /v1/orders` → ERC-20 `approve` → CCTP V2 `depositForBurnWithHook` → `POST /v1/orders/:id/payment-tx`.
  - `/r/:orderId` — Plain-English receipt with QR code, status, and expiry date at the top. Live example: `/r/ord_c15d545bb494` (paid & active; expiry `Feb 22, 2027 (stacked)`). Pending sample: `/r/gr_pending_01`. Technical hashes and explorer links live inside the collapsed **"Verify code, hashes, and technical details"** drawer.
  - `/app/studio` — Studio approval queue (mobile `Menu` drawer + stacked order cards below `720px`).
  - `/app/studio/ticket` — Separate Stellar-only Split Ticket proof (`Live Testnet` mode separated from state tabs; accurate `2 USDC` sponsor refund).
  - `/docs` — Developer documentation unified to obsidian + champagne gold, collapsible mobile sidebar, uses `ord_c15d545bb494`, lists `GrantisEscrowRouter (v2)`, and passes `issuerPublicKeys` in SDK examples.

### Live Orders in Database
- `ord_c15d545bb494` — `@pilot`, paid + active (`passExpiresAt: 2027-02-22T21:49:26.000Z`, two stacked 30-day passes).
- `ord_1f1363869171` — `awaiting_payment`, expired invoice (no longer referenced in docs).
- `ord_b417ef2f9890` — `awaiting_payment`.

### Published npm Packages
- **`@grantis-stellar/protocol@0.1.1`** — Security fixes applied and tested (`14/14` passing):
  - `verifyHybridReceiptAttestation` now requires `expectedKeys` (TypeScript + runtime `missing_expected_signer_keys`).
  - `localMerkleCommitmentAdapter` binds `nullifierHex` deterministically to `(cohortId, leafCommitmentHex)` (`nullifier_leaf_mismatch`).
- **`@grantis-stellar/sdk@0.1.1`** — Security fixes applied and tested (`1/1` passing); `verifyAttestationLocal` requires `expectedKeys`.
- **Status on npmjs.org:** Both `0.1.1` tarballs were uploaded and **staged** under account `jaydeculein`. Uncached registry still shows `latest: 0.1.0` until promoted on npmjs.org.

### Deployed Testnet Contracts (Key)
- `GrantisEscrowRouter` v2 (Stellar Testnet): `CBYOGABKOR7V7WRWGMGW2K5LETW2YAIXLVMDR75JZYTIH3LT355MFYI6` (deployed, **`cargo test` 5/5 passed**; **not yet wired into checkout UI**).
- `GrantisMultiChainRouter` (Stellar Testnet): `CCRFM5ENUV5EB4G6JYHRUTZHCGF4T5T5QOJIPCA3KM3L3HBFNROYKNIO`
  - Avalanche Fuji receiver: `0x9Cae918A2325121C141df0dA2C698f49Ce4C16B5`
  - Base Sepolia receiver: `0xaeeE2dDB5C01538230D6ef359EC9cF56Bd473BCc`
  - Ethereum Sepolia receiver: `0x8A8bB605e14128E7c5Ad3DBb4877874444f602a4`
- `GrantisPqAttestor`: `CAEPHGAX3BFX37TU4YHUEXAXBDF5MKVPU72SYWEDJJNHDPHXRFQNV5XB`
- `GrantisSponsoredSeatZk`: `CCTS7WHONUCALO4LAWPFJJPXTK5QUQYZD3FH2PPA3DBMNHMMIGKQ53LG`
- `GrantisSponsoredSeat`: `CDUGUE2KBMY55656WJOT4RFEH3ZCSWQI3YNNDI4J7NUMQZBNILM3P4QO`
- `GrantisSponsoredCohort`: `CCJOVJ2NRUHDYDNKLCQGCRXKSJW4UIM2XYEXZ2P7GU4JTVHU7XC6BYTY`
- `GrantisHandleRegistry`: `CAGACXQ3SF5DGSMDNTC7P4UI4RCSYGS724XRYAD7OHOQYTIHYSDP67MZ`
- `GrantisPayoutPolicy`: `CAVA4KKDZ4BKYCX55NH7IG32OQHFOPU5UMNGDPY4RP6HZMGMDL25HUUQ`
- `GrantisWorkshopEscrow`: `CCUCYINDTIPGBZGIBVFYL7ZK24DDXMYERENOPYPQHI3CGFHVPGERUVBG`

---

## Remaining Manual / Follow-Up Items Before Deadline
1. **Promote staged npm `0.1.1` releases** on [npmjs.com/package/@grantis-stellar/protocol](https://www.npmjs.com/package/@grantis-stellar/protocol) and [npmjs.com/package/@grantis-stellar/sdk](https://www.npmjs.com/package/@grantis-stellar/sdk).
2. **Revoke the npm access token** pasted in chat earlier (do this after promoting `0.1.1`).
3. **Invite `Olalolo22`** manually in [GitHub access settings](https://github.com/etvjay/Grantis/settings/access).
4. **Switch `etvjay/Grantis` from Private to Public** before submission.
5. **Known honesty boundaries (already accurately stated in the UI):**
   - `GrantisEscrowRouter` v2 is deployed on Stellar Testnet, not yet live in `/@studio` checkout.
   - Reverse CCTP V2 bridge-back from Stellar to EVM wallets is not yet wired.
   - Direct Stellar Testnet Soroban transfer submission from `/@studio` UI is not yet wired to the backend API (EVM CCTP V2 checkout is wired).
   - Untracked local folder `contracts/stellar-escrow-router/test_snapshots/` was intentionally left untracked.
