# Grantis

**Paid is not granted.**

Grantis is a checkout for places that need a yes: workshops, cohorts and paid communities. The buyer's USDC waits in an escrow contract on Stellar until the studio decides.

- **Yes:** one transaction pays the studio and starts the buyer's 30-day pass.
- **No:** the full amount goes back to the buyer.
- **No answer in 24 hours:** anyone can send the money back to the buyer.

Buyers can pay from Stellar, or from Base, Avalanche or Ethereum. Refunds go back to the same wallet, on the same chain.

> Built for **Stellar Hacks: Full Orbit**. Everything runs on test networks with test money. Nothing here has had a security audit.

**[Live app](https://usegrantis.vercel.app)** · **[Docs](https://usegrantis.vercel.app/docs)** · **[npm package](https://www.npmjs.com/package/@grantis-stellar/sdk)**

## Try it in a minute, on a phone or a computer

Nothing to install, no wallet and no sign-up:

1. Open [usegrantis.vercel.app/app](https://usegrantis.vercel.app/app) and choose **Make me a test wallet**. You're now a studio.
2. Choose **Pay it as a test buyer**, then **Pay 10 USDC**. The page makes a second wallet and fills it with test money.
3. Choose **Answer it as the studio**, then **Approve** or **Decline**.

These are real transactions on Stellar testnet. The receipt links to each one.

Just looking? [Sample orders](https://usegrantis.vercel.app/app/sample) let you press every button without sending anything.

## Who it's for

| | The problem today | With Grantis |
|---|---|---|
| **Studios and hosts** | Anyone who pays is in, so the last seat sells twice and refunds are done by hand | One link to share, and the final say on who joins |
| **Buyers** | One green tick that doesn't say whether the money landed or the door is open | One receipt that answers both, and a refund after 24 hours that needs nobody's permission |
| **Sponsors** | Money handed over on trust | Pay for someone else's place, and get it back if the studio says no |
| **Developers** | Building escrow, refunds and access checks from scratch | An SDK that does it in a few lines |

## How to run

You need **Node.js 22 or newer** and **[pnpm](https://pnpm.io/installation)**. Nothing else: no keys, no database, no `.env` file.

```bash
git clone https://github.com/etvjay/Grantis.git
cd Grantis
pnpm install && pnpm dev:demo
```

Open **http://localhost:5173**. It talks to the real contracts on Stellar testnet, so the steps above work there too. The API runs on port 4000 with a local database file.

**A whole order from the terminal.** It makes two wallets, pays, approves and prints the pass:

```bash
pnpm example
```

**Check our on-chain claims yourself**, with no keys:

```bash
node scripts/verify-live.mjs
```

**Run the tests:**

```bash
pnpm test:all                                                # TypeScript, plus a production build
(cd contracts/stellar-escrow-router && cargo test)           # payments from Stellar
(cd contracts/stellar-crosschain-escrow && cargo test)       # payments from other chains
```

GitHub runs these on every pull request. The contract tests need [Rust](https://rustup.rs).

### Environment variables

All optional. Without them you get the public testnet setup. Web variables go in `apps/web/.env.local`. The others are read from the shell that starts the API. [`.env.example`](./.env.example) lists every one.

| Variable | What it changes | Without it |
|---|---|---|
| `VITE_STUDIO_STELLAR_ADDRESS` | The wallet that `/@studio` pays | The public test studio |
| `VITE_PRIVY_APP_ID` | Turns on email sign-in, with an app ID from [Privy](https://www.privy.io) | No email option |
| `VITE_API_BASE_URL` | Which API the website uses | The one on your machine |
| `DATABASE_URL` | Stores API data in Postgres | A local SQLite file |
| `OPERATOR_API_TOKEN` | The password for operator-only API routes | Those routes refuse everyone. `pnpm dev:demo` opens them locally |
| `ATTESTATION_SEED_HEX` | Keeps the key your API signs receipts with the same after a restart | A new key each time. The website always checks receipts from our public API |

Never put a secret in a variable that starts with `VITE_`. Those end up in the browser.

## Verify it on Stellar testnet

**Contracts the app uses**

| Contract | What it does | ID |
|---|---|---|
| `GrantisEscrowRouter` | Holds payments from Stellar wallets | [`CBYOGABKOR7V7WRWGMGW2K5LETW2YAIXLVMDR75JZYTIH3LT355MFYI6`](https://stellar.expert/explorer/testnet/contract/CBYOGABKOR7V7WRWGMGW2K5LETW2YAIXLVMDR75JZYTIH3LT355MFYI6) |
| `GrantisCrossChainEscrow` | Holds payments from other chains, and refunds them there | [`CBQ6PR75SH4SOY3U3GCS5PCAKEWZMSAPLLUAS3W2GOINJQWEKLNIOWDV`](https://stellar.expert/explorer/testnet/contract/CBQ6PR75SH4SOY3U3GCS5PCAKEWZMSAPLLUAS3W2GOINJQWEKLNIOWDV) |
| `GrantisHandleRegistry` | Turns a name such as `@maya` into a wallet | [`CAGACXQ3SF5DGSMDNTC7P4UI4RCSYGS724XRYAD7OHOQYTIHYSDP67MZ`](https://stellar.expert/explorer/testnet/contract/CAGACXQ3SF5DGSMDNTC7P4UI4RCSYGS724XRYAD7OHOQYTIHYSDP67MZ) |

**Real orders.** We controlled both sides of these, with test wallets.

| Order | Transactions | Receipt |
|---|---|---|
| Paid from Stellar, approved | [Paid](https://stellar.expert/explorer/testnet/tx/fa7a9fbe9b676d1bf9d349056997df344df2b7888981d01b4a53bffd7821b073) · [Approved](https://stellar.expert/explorer/testnet/tx/8f37015e9ad8c8f2c6f0fe43a772b6900e3c6b22a9078e67e6f79aa53c97ff4a) | [Open](https://usegrantis.vercel.app/r/esc_0f23d842ada7312fc1c0d7fe1826eae11ba3685526658c068a97851ae292ff3e) |
| Paid from Stellar, declined | [Paid](https://stellar.expert/explorer/testnet/tx/9edb5a554589ebd2ebb47d4b14d0f180ea393a3e7354152a0b777a617e74881c) · [Refunded](https://stellar.expert/explorer/testnet/tx/2a6dcbee7b5314a14f3f2ef27ecfb68f16becdc4619176a77a49b1d140ed28cc) | [Open](https://usegrantis.vercel.app/r/esc_de556577c355182427eb2cbd71456e4f8af8d4abbd345405e6f769fc578387f6) |
| Paid from Base, approved | [Held on Stellar](https://stellar.expert/explorer/testnet/tx/7e4c95517f2f21e5ece984e9b416e7a5c1d83a02b0d0299a7b46271b05c839dd) · [Approved](https://stellar.expert/explorer/testnet/tx/2f03b8f42c2e8c52092b5069a6cdc4313911454b8ec48c91f7ce5566de9941e2) | [Open](https://usegrantis.vercel.app/r/xesc_85b4f5618e9ffe89c2609f46c65ff48b303b5c4931bd9b9328be70750b55bb65) |
| Paid from Base, declined | [Held on Stellar](https://stellar.expert/explorer/testnet/tx/9e1da2e5a47d1a4a459c14ae8fede144567fae0a28fa1d0a861f623d6357ce88) · [Refund sent](https://stellar.expert/explorer/testnet/tx/de5dc6b949526f834bcbf8ae2f8b46b96c4a7cac0c573d89dbfab817b490d342) · [Back on Base](https://sepolia.basescan.org/tx/0x045c45db1fe81dc5cb85c0a2b56199baaae3f1f6ebb692170144c659bb8cff90) | [Open](https://usegrantis.vercel.app/r/xesc_af91776853bb2d1c820a85729f9aec4b23866942c2d116f4820942d2dede612a) |

Experiments and earlier versions have [their own list of addresses](https://usegrantis.vercel.app/docs/addresses#everything-else).

## What we built during the hackathon

Submissions opened on December 14, 2026. This repository starts on December 25, and our first contract went onto testnet the evening before. The commit history and the contracts' creation dates on the explorer show the same.

| When | What |
|---|---|
| Dec 24–26 | First version: pay USDC from Avalanche, Base or Ethereum, settle on Stellar through Circle CCTP, and issue the pass on Avalanche through Axelar. The API, the worker and the name registry |
| Dec 25–27 | Experiments on testnet: split seats, spending limits, a zero-knowledge eligibility proof, and a quantum-resistant signature checked by a Stellar contract |
| Dec 28–30 | `GrantisEscrowRouter`, which holds the money until the studio answers, with its checkout, receipts and approval queue. First npm packages |
| Dec 31 – Jan 1 | `GrantisCrossChainEscrow`, so payments from other chains are held and refunded too. Signed receipts, names, paying for someone else, browser test wallets, the escrow SDK, and new docs, app and landing page |

**What we didn't build:** Circle's CCTP contracts and USDC, Axelar, the Stellar and Soroban SDKs, Privy's email sign-in, the cryptography libraries (`@noble`, Circom and snarkjs), and the open-source packages listed in each `package.json`.

## What's unfinished, test-only or mocked

**Made up**
- The orders on `/app/sample` are invented and live only in your browser. The page says so.

**Simplified because it's a test network**
- Test wallets keep their key in the browser. That's only acceptable for test money.
- When a cross-chain payment lands, or a refund is overdue, the web page sends the last Stellar transaction itself, from a throwaway test wallet. On a real network a server would do this.

**Unfinished**
- No security audit, and no main network.
- Full orders from other chains have only run from Base. Avalanche and Ethereum use the same code, but we haven't run a full order from them.
- A cross-chain refund isn't automatic. The buyer presses **Collect** and pays a small network fee on their own chain.
- The 24-hour refund is covered by contract tests. We haven't waited out a real 24 hours on testnet.
- Every order on the website is 10 USDC for 30 days. The SDK takes any amount.
- On `GrantisEscrowRouter`, one operator wallet of ours can also approve or decline. It can't take the money. `GrantisCrossChainEscrow` has no operator.
- On `GrantisEscrowRouter`, a pass belongs to a wallet, not to one studio, so an app must also check whose order it was. [The docs show how](https://usegrantis.vercel.app/docs/check-a-pass#3-check-it-was-your-order).
- Email sign-in is new, and has had the least testing.
- Payments and passes are public, like everything on these networks.

**Experiments that checkout doesn't use**
- Splitting a seat's price with a sponsor, proving you're on a list with a zero-knowledge proof, and checking a quantum-resistant signature on Stellar. Each has [a real transaction](https://usegrantis.vercel.app/docs/experiments).
- Private memberships, in `services/api/src/privateCredential.ts`, are tested but not connected to anything.

## How it works

```mermaid
flowchart LR
  S[Buyer on Stellar] -->|10 USDC| E[GrantisEscrowRouter]
  O[Buyer on Base, Avalanche or Ethereum] -->|USDC through Circle CCTP| X[GrantisCrossChainEscrow]
  E & X -->|Approve| P[Studio is paid and the pass starts, in one transaction]
  E -->|Decline, or 24 hours pass| R[Full refund on Stellar]
  X -->|Decline, or 24 hours pass| C[Full refund to the buyer's own chain]
```

Payment and access are kept as two separate facts. If the network can't be reached, the app says it can't check. It never guesses "yes" or "no".

[How an order works](https://usegrantis.vercel.app/docs/how-it-works) and [how cross-chain payments work](https://usegrantis.vercel.app/docs/cross-chain) go deeper.

## Use it in your own app

```bash
npm install @grantis-stellar/sdk
```

```js
import { createEscrowClient, createTestWallet } from "@grantis-stellar/sdk/escrow";

const buyer = await createTestWallet("20"); // a new test wallet with 20 test USDC
const studio = await createTestWallet("0");

const { orderKey } = await createEscrowClient({ signer: buyer }).pay({ studio: studio.address, amount: "10" });
await createEscrowClient({ signer: studio }).approve(orderKey);

console.log(await createEscrowClient().getPass(buyer.address)); // { active: true, expiresAt: … }
```

## What's in this repository

| Folder | What it holds |
|---|---|
| `contracts/stellar-escrow-router`, `contracts/stellar-crosschain-escrow` | The two escrow contracts, in Rust |
| `contracts/stellar-handle-registry` | Names |
| `contracts/*` | Experiments, and the Solidity pass from the first version |
| `packages/sdk` | The TypeScript SDK. Escrow is in `src/escrow` |
| `packages/protocol` | Shared formats, and the receipt signatures |
| `apps/web` | The website, app and docs |
| `services/api`, `services/workers` | The API that signs receipts, and the worker behind the first version |
| `examples` | A whole order in one short script |
| `docs` | Notes and transaction records from along the way |

## License

[MIT](./LICENSE)
