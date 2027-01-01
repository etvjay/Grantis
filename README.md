# Grantis

**Paid is not granted.**

Grantis is for places that need a yes: workshops, cohorts and paid communities. The buyer's USDC waits in a contract on Stellar until the studio decides.

- **Yes:** one transaction pays the studio, pays its instructors their cut and starts the buyer's pass.
- **No:** the full amount goes back to the buyer.
- **No answer in 24 hours:** anyone can send the money back to the buyer.

At the door, the buyer's phone shows a code that changes every 20 seconds, and the contract checks it came from that phone.

Card payments have always allowed "approve first, charge after". Crypto payments can't be undone, so sellers lose that. Luma's own help page says its crypto tickets ["can't use Require Approval or waitlists because blockchain payments can't be authorized and captured later"](https://help.luma.com/p/crypto-payments). Grantis brings approval back by letting a contract hold the money in between.

> Built for **Stellar Hacks: Full Orbit**. Everything runs on test networks with test money. Nothing here has had a security audit.

**[Live app](https://usegrantis.vercel.app)** · **[Docs](https://usegrantis.vercel.app/docs)** · **[npm package](https://www.npmjs.com/package/@grantis-stellar/sdk)**

![A studio's home screen](apps/web/public/app-studio.webp)

## Try it in two minutes, on a phone or a computer

Nothing to install, no wallet and no sign-up:

1. Open [usegrantis.vercel.app/app](https://usegrantis.vercel.app/app), choose **I run a studio**, then **Make me a test wallet**.
2. Name your studio and choose **Add example passes**.
3. Choose **Buy from myself**. The page switches you to a second test wallet, filled with test money. Pick a pass and pay.
4. Choose **Answer it as the studio**, then **Approve**. You see who got paid.

These are real transactions on Stellar testnet. The receipt links to each one.

Just looking? Walk around [a sample studio](https://usegrantis.vercel.app/app/sample/studio) with made-up people, or visit [Northstar](https://usegrantis.vercel.app/@northstar), our example studio on testnet.

## Who it's for

| | The problem today | With Grantis |
|---|---|---|
| **Studios and hosts** | With crypto, anyone who pays is in, and refunds are done by hand | One link to share, the final say, and money, people and the door in one place |
| **Buyers** | One green tick that doesn't say whether the money landed or the door is open | What they're paying for, where the money is, why they're in, and a refund that doesn't need anyone's permission after 24 hours |
| **Instructors** | Invoice the studio and wait | Their cut lands in their wallet in the same transaction as the yes |
| **Sponsors** | Money handed over on trust | Cover part of someone's price, and get it back if the studio says no |
| **Developers** | Building escrow, splits, refunds and access checks from scratch | An SDK that does it in a few lines |

## What it does

| For a studio | For a buyer |
|---|---|
| An ID and a page, such as `/@northstar` | An ID that brings all their wallets together, from Stellar, Base, Avalanche and Ethereum |
| Passes with a price, a length, visits, places and a date | Every pass they hold, what it gives and why they have it |
| A queue to approve or decline, showing who gets paid what | An entry code that only their own phone can make |
| Instructors with a cut of each pass | Payments and receipts anyone can check |
| Helpers who can approve, up to a daily limit the contract enforces | Sponsored places that cost less, and no network fees |
| Classes that only go ahead if enough people join | Paying for someone else |
| Everyone who's in, and when they last came | Work and pay, for people on a studio's team |
| A door scanner for any phone | Sponsoring places for others |

Every order also has a receipt signed twice, once with ML-DSA-65, which is designed to resist quantum computers.

## How to run

You need **Node.js 22 or newer** and **[pnpm](https://pnpm.io/installation)**. Nothing else: no keys, no database, no `.env` file.

```bash
git clone https://github.com/etvjay/Grantis.git
cd Grantis
pnpm install && pnpm dev:demo
```

Open **http://localhost:5173**. It talks to the real contract on Stellar testnet, so the steps above work there too. The API runs on port 4000 with a local database file.

**A whole studio from the terminal.** It opens one, sells a pass, pays an instructor and lets the buyer in:

```bash
pnpm example:studio
```

**Check our on-chain claims yourself**, with no keys:

```bash
node scripts/verify-live.mjs
```

**Run the tests:**

```bash
pnpm test:all                                                # TypeScript, plus a production build
(cd contracts/stellar-studio && cargo test)                  # the contract behind the app
(cd contracts/evm-till && forge test)                        # one-signature payments, with Foundry
```

GitHub runs these on every pull request. The contract tests need [Rust](https://rustup.rs).

### Environment variables

All optional. Without them you get the public testnet setup. Web variables go in `apps/web/.env.local`. The others are read from the shell that starts the API. [`.env.example`](./.env.example) lists every one.

| Variable | What it changes | Without it |
|---|---|---|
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
| `GrantisStudio` | Everything: studios, passes, orders, teams, IDs and the door. No owner, and it can't be changed | [`CD4NF6ZQKFMKNKZLTM5Z3GVOWRTPSTDIWIV3N2ZOWUJK55SJVIOP4DNQ`](https://stellar.expert/explorer/testnet/contract/CD4NF6ZQKFMKNKZLTM5Z3GVOWRTPSTDIWIV3N2ZOWUJK55SJVIOP4DNQ) |
| `GrantisTill` | Lets a buyer on another chain pay with one signature and no gas. No owner either | [Base Sepolia](https://sepolia.basescan.org/address/0xBdadE92cDbE194E638Dfb9271603AaaA75C1aE0E), [Avalanche Fuji](https://testnet.snowtrace.io/address/0x98a14b0841AE24546b36E42F95242Ee2b92622d2), [Ethereum Sepolia](https://sepolia.etherscan.io/address/0x71E0B792C3b64C63cF10856aC14AFeFaDf2A831A) |
| `GrantisHandleRegistry` | Turns a name such as `@northstar` into a wallet | [`CAGACXQ3SF5DGSMDNTC7P4UI4RCSYGS724XRYAD7OHOQYTIHYSDP67MZ`](https://stellar.expert/explorer/testnet/contract/CAGACXQ3SF5DGSMDNTC7P4UI4RCSYGS724XRYAD7OHOQYTIHYSDP67MZ) |

**Real orders at our example studio.** We control every wallet in these.

| Order | Transactions | Receipt |
|---|---|---|
| Sold, approved and used at the door | [Paid](https://stellar.expert/explorer/testnet/tx/df83520039ae89ba192043cdec40eec23fc5224d21551526dee83e711caa38e2) · [Approved, 7 to the studio and 3 to its instructor](https://stellar.expert/explorer/testnet/tx/0cee746b1a54cd67f79d796951ae9f64900ff2bbcc821011dd75e35c28a88cda) · [Let in](https://stellar.expert/explorer/testnet/tx/5d8f706c8bad157ba61cb29a01e933c16acd5b17dc57e9b6498d533e269a8026) | [Open](https://usegrantis.vercel.app/r/NCYWFGDS) |
| Approved by a helper with a daily limit | [Paid](https://stellar.expert/explorer/testnet/tx/0d5d80c19d6ae305fc69a068d83c051ee98395a15950fc1b51db4cc673a0cadf) · [Approved](https://stellar.expert/explorer/testnet/tx/83f88011bd7199c037cf8c467921108affef17f66c3daf148d139204921204b1) | [Open](https://usegrantis.vercel.app/r/T0BB4CD9) |
| Declined | [Paid](https://stellar.expert/explorer/testnet/tx/75318b7087c4c4451ba6bf2ad847843f8738e931e5aefd1a191a56d09727df59) · [Refunded](https://stellar.expert/explorer/testnet/tx/ac8006bdec5aae3e74f2b0d9d39e6286cc5e245edcf385dbaf448701b00e64b8) | [Open](https://usegrantis.vercel.app/r/P3HQAF74) |
| Declined, with a sponsor covering half | [Paid](https://stellar.expert/explorer/testnet/tx/0d2702ea0f21f2515230a854f474f61d0ec8b4cd559b4cfbf5e68f49195794ea) · [Each side refunded](https://stellar.expert/explorer/testnet/tx/d688099ec8ea27d9599e666b13cc6786b2c6e48c520cc8e59c68d8c18684bf19) | [Open](https://usegrantis.vercel.app/r/W84VA4K9) |
| Paid from Base, approved | [Paid on Base](https://sepolia.basescan.org/tx/0xeacaf6457a93879223357eea0723f2f3acb9c7923303b2fc7bd02ee20c5292c3) · [Held on Stellar](https://stellar.expert/explorer/testnet/tx/ee43fc35a87ab6674b4d9c64127a6fe72eb022f17c18e8d27f5278d1c6c7e480) · [Approved](https://stellar.expert/explorer/testnet/tx/f55e4a3e60b2adff2d003746855e87b4477f40515765dcb1a9ad72e65a989b3d) | [Open](https://usegrantis.vercel.app/r/8MFCFMG4) |
| Paid from Base, declined | [Paid on Base](https://sepolia.basescan.org/tx/0xf52e80a5189e782fd49e837439fa802bb20244b15b5ba7bb10da51164cba99d8) · [Sent back from Stellar](https://stellar.expert/explorer/testnet/tx/0fece4cc9a9329a0dd536fc4d1a198059976db4062c981565366304eb3a46f2a) · [Back on Base](https://sepolia.basescan.org/tx/0xc79bde457491d24b641e2d877dabfcaa7b4b003a5d19c9bcfa1509e3495d6db5) | [Open](https://usegrantis.vercel.app/r/P0ZB3BME) |
| Paid from Ethereum, approved | [Paid on Ethereum](https://sepolia.etherscan.io/tx/0x4630df17fa0bf76adf6e1e5822046b69dab678fd5b0bbb8e80aa0a030ab6cbe5) · [Held on Stellar](https://stellar.expert/explorer/testnet/tx/1a20570de7215d3bbbaaeb14be40cca5ae29199fbd0cc0b368993254058c00fc) · [Approved](https://stellar.expert/explorer/testnet/tx/d999fd102b5836dc18335bbe8ce939896853595a4c9a1a47da79fe8904dac7bc) | [Open](https://usegrantis.vercel.app/r/DQJFVJ1Z) |
| Paid from Ethereum, declined | [Paid on Ethereum](https://sepolia.etherscan.io/tx/0xdc25329ce909f15c7d1512a71ff54151d2631d2c32188a797fc10be0c3d7c30e) · [Sent back from Stellar](https://stellar.expert/explorer/testnet/tx/8d24dd6a497542077e411697d106ab38c8ee54eabb7c3feec8e781521dd5f7a8) · [Back on Ethereum](https://sepolia.etherscan.io/tx/0x9e0f51a2f2001e229f4149b01d610b481160e7becdaa4814c4ac5ec00a0fed09) | [Open](https://usegrantis.vercel.app/r/8Q0RGMPC) |
| Paid from Avalanche, approved | [Paid on Avalanche](https://testnet.snowtrace.io/tx/0x87113871f014ad7b4952f088e5c13cb57a0bc48e9d451fa9fca4d169218b8127) · [Held on Stellar](https://stellar.expert/explorer/testnet/tx/5aeaaa5c94d2c6716e252063794616b79793ce3c18f729c787704eacbb7297dd) · [Approved](https://stellar.expert/explorer/testnet/tx/60c3d1602bf87e38571b251b1bc98eea2e5b9e9216e6a679fe807ebba1efbb0a) | [Open](https://usegrantis.vercel.app/r/3F68EXDQ) |
| Paid from Avalanche, declined | [Paid on Avalanche](https://testnet.snowtrace.io/tx/0xd492b3f96579afe1038dee0a223d8069193a01a8bdb06f3310d16a66c7646120) · [Sent back from Stellar](https://stellar.expert/explorer/testnet/tx/2f02200ba95e926d9d18a13b0ec4e30acac5b98207f11149db074d90a23fc856) · [Back on Avalanche](https://testnet.snowtrace.io/tx/0xb7477fae68dcc022da16ceaec199716c740a238d2b6b621de474c55a8a3b18b6) | [Open](https://usegrantis.vercel.app/r/6M7182AH) |
| Paid from Base Sepolia with one signature and no gas | [Paid](https://sepolia.basescan.org/tx/0x5b0fd9d3b1ac8c01a54256b4f8a8546671bb6020b8e6e6f1243be9e939173c2b) · [Approved](https://stellar.expert/explorer/testnet/tx/c543c13f3272cedc8e54ec3cda2ee00902237931d4e06909eeb2a4b1201ec019) | [Open](https://usegrantis.vercel.app/r/85RAV97Z) |
| Paid from Avalanche Fuji with one signature and no gas | [Paid](https://testnet.snowtrace.io/tx/0xd4476dbc7766096b9f8b7c22fb57a35e05a7c8522501c35439cc8a0ceee7b053) · [Approved](https://stellar.expert/explorer/testnet/tx/acf569d4e23f58e4d0daafe92727ad1ff4368fed62cce30efa4f91a2c6d0dff1) | [Open](https://usegrantis.vercel.app/r/MAEABKXV) |
| Paid from Ethereum Sepolia with one signature and no gas | [Paid](https://sepolia.etherscan.io/tx/0x4827ff4d2191bb846112fbcb5de535c4160fb105e739833db0a7cc296956b177) · [Approved](https://stellar.expert/explorer/testnet/tx/da0bfddd1d200390aaae65b819bebebdf30f581fb4282fc69f482155bdd471ff) | [Open](https://usegrantis.vercel.app/r/VCGS1RK7) |

The first orders above are on [the contract before this one](https://stellar.expert/explorer/testnet/contract/CD2DWMOJE7TRJZ6UUEIUX4O425H7EHUBL7QMBEVDJTMOAOXB65WT3FFO), and their receipts still work.

The plain escrow contracts came first and still work on their own: [`GrantisEscrowRouter`](https://stellar.expert/explorer/testnet/contract/CBYOGABKOR7V7WRWGMGW2K5LETW2YAIXLVMDR75JZYTIH3LT355MFYI6) and [`GrantisCrossChainEscrow`](https://stellar.expert/explorer/testnet/contract/CBQ6PR75SH4SOY3U3GCS5PCAKEWZMSAPLLUAS3W2GOINJQWEKLNIOWDV). Experiments and earlier versions have [their own list](https://usegrantis.vercel.app/docs/addresses#everything-else).

## What we built during the hackathon

Submissions opened on December 14, 2026. This repository starts on December 25, and our first contract went onto testnet the evening before. The commit history and the contracts' creation dates on the explorer show the same.

| When | What |
|---|---|
| Dec 24–26 | First version: pay USDC from Avalanche, Base or Ethereum, settle on Stellar through Circle CCTP, and issue the pass on Avalanche through Axelar. The API, the worker and the name registry |
| Dec 25–27 | Experiments on testnet: split seats, spending limits, a zero-knowledge eligibility proof, and a quantum-resistant signature checked by a Stellar contract |
| Dec 28–30 | `GrantisEscrowRouter`, which holds the money until the studio answers, with its checkout, receipts and approval queue. First npm packages |
| Dec 31 | `GrantisCrossChainEscrow`, so payments from other chains are held and refunded too. Signed receipts, browser test wallets, the escrow SDK, new docs and a new landing page |
| Jan 1 | `GrantisStudio`, one contract that any studio can use. It brings the earlier experiments together: split payments, limits for helpers, classes that need enough people and sponsored places. Studio and buyer dashboards, buyer IDs, entry codes, the door scanner and the studio SDK |

**What we didn't build:** Circle's CCTP contracts and USDC, Axelar, the Stellar and Soroban SDKs, Privy's email sign-in, the cryptography libraries (`@noble`, Circom and snarkjs), and the open-source packages listed in each `package.json`.

## What's unfinished, test-only or mocked

**Made up**
- Everyone and everything in [the sample studio](https://usegrantis.vercel.app/app/sample/studio) is invented and lives only in your browser. The page says so.

**Simplified because it's a test network**
- Test wallets keep their key in the browser. That's only acceptable for test money.
- When a payment from another chain lands, or a refund is overdue, the web page sends the last Stellar transaction itself, from a throwaway test wallet. On a real network a server would do this.

**Unfinished**
- No security audit, and no main network.
- Grantis pays buyers' network fees on every chain, and the gas to deliver refunds, from a wallet with a daily limit. When it runs out, buyers can pay their own.
- The studio contract was replaced on January 1 so buyers could pay with one signature. Older orders keep working, but studios opened before then have to be opened again.
- The 24-hour refund is covered by contract tests. We haven't waited out a real 24 hours on testnet.
- A buyer can't cancel while the studio is deciding.
- Nobody gets an email or a notification when an order arrives or is answered.
- Records that nobody has used for 45 days are archived by Stellar. Nothing is lost, but lists in the app leave them out until someone uses them.
- Email sign-in is new, and has had the least testing.
- Payments, passes, names and linked wallets are public, like everything on these networks.

**Experiments the app doesn't use**
- Proving you're on a list with a zero-knowledge proof, and checking a quantum-resistant signature on Stellar itself. Each has [a real transaction](https://usegrantis.vercel.app/docs/experiments).
- Private memberships, in `services/api/src/privateCredential.ts`, are tested but not connected to anything.

## How it works

```mermaid
flowchart LR
  S[Buyer on Stellar] -->|USDC| G[GrantisStudio holds the payment]
  O[Buyer on Base, Avalanche or Ethereum] -->|USDC through Circle CCTP| G
  P[Sponsor] -.->|part of the price| G
  G -->|Yes, in one transaction| Y[Studio and instructors are paid, and the pass starts]
  G -->|No, 24 hours pass, or too few people join| N[Full refund to whoever paid, on their own chain]
  Y --> D[The door checks a fresh code from the buyer's phone]
```

Payment and access are kept as two separate facts. An order remembers the exact version of the pass it was bought under, so a studio can't change the deal afterwards. If the network can't be reached, the app says it can't check. It never guesses "yes" or "no".

[How an order works](https://usegrantis.vercel.app/docs/how-it-works) and [the studio contract](https://usegrantis.vercel.app/docs/studio-contract) go deeper.

## Use it in your own app

```js
import { createStudioClient } from "@grantis-stellar/sdk/studio"; // from version 0.2.0

const studio = createStudioClient({ signer }); // any Stellar wallet or key
await studio.saveStudio({ handle: "maya", title: "Maya's Studio" });
const { passId } = await studio.savePass({
  title: "Monthly pass", about: "Every evening class.", includes: ["Every evening class"],
  price: "10", days: 30, visits: 0, places: 20, minPeople: 0, joinBy: 0, startsAt: 0, shares: [],
});
await studio.approve(orderId); // everyone is paid and the pass starts
```

[`examples/first-studio.mjs`](./examples/first-studio.mjs) runs the whole thing with test wallets it makes itself. If you only need to hold, approve and refund, there's [plain escrow](https://usegrantis.vercel.app/docs/quickstart) too.

## What's in this repository

| Folder | What it holds |
|---|---|
| `contracts/stellar-studio` | The contract behind the app, in Rust |
| `contracts/evm-till` | Takes a signed payment on Base, Avalanche or Ethereum, in Solidity |
| `contracts/stellar-escrow-router`, `contracts/stellar-crosschain-escrow` | Plain escrow |
| `contracts/stellar-handle-registry` | Names |
| `contracts/*` | Experiments, and the Solidity pass from the first version |
| `packages/sdk` | The TypeScript SDK. Studios are in `src/studio`, plain escrow in `src/escrow` |
| `packages/protocol` | Shared formats, and the receipt signatures |
| `apps/web` | The website, app and docs |
| `services/api`, `services/workers` | The API that signs receipts, and the worker behind the first version |
| `examples` | A whole studio, and a plain escrow order, in one short script each |
| `docs` | Notes and transaction records from along the way |

## License

[MIT](./LICENSE)
