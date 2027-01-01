---
title: Run an escrow order
summary: One short script creates two test wallets, puts 10 USDC in escrow, approves it and shows you the pass.
time: ~2 min
---
> [!NOTE]
> This is about **plain escrow**: hold a payment, then approve or refund it. The app runs on [the studio contract](/docs/studio-contract), which adds passes, teams, IDs and the door. Use that one unless you want the smaller thing.

You need [Node.js](https://nodejs.org) 22 or newer. You don't need a wallet app, an account, an API key or any money.

## 1. Set up

```bash tab=New-folder
mkdir first-order && cd first-order
npm init -y
npm install @grantis-stellar/sdk
```

```bash tab=From-our-repository
git clone https://github.com/etvjay/Grantis.git && cd Grantis
corepack enable && pnpm install
pnpm example   # runs the script below, so you can skip to step 3
```

Escrow arrived in version 0.1.3 of the package. If `npm ls @grantis-stellar/sdk` shows something older, use the second tab.

## 2. Write the script

Save this as `first-order.mjs`.

```js
import { createEscrowClient, createTestWallet } from "@grantis-stellar/sdk/escrow";

// Two brand-new test wallets. The buyer starts with 20 test USDC, the studio with none.
const buyer = await createTestWallet("20");
const studio = await createTestWallet("0");

// The buyer pays 10 USDC into escrow. Nobody has it yet, and nobody is let in yet.
const shop = createEscrowClient({ signer: buyer });
const { orderKey, receiptId } = await shop.pay({ studio: studio.address, amount: "10" });
console.log("After paying: ", (await shop.getOrder(orderKey)).status, await shop.getPass(buyer.address));

// The studio says yes. One transaction pays it and starts the buyer's 30-day pass.
const desk = createEscrowClient({ signer: studio });
await desk.approve(orderKey);
console.log("After approval:", (await shop.getOrder(orderKey)).status, await shop.getPass(buyer.address));

console.log(`Receipt: https://usegrantis.vercel.app/r/${receiptId}`);
```

## 3. Run it

```bash
node first-order.mjs
```

It takes about 25 seconds, because every step is a real transaction on Stellar's test network.

```text
After paying:  held { active: false, expiresAt: 0 }
After approval: approved { active: true, expiresAt: 1801337507 }
Receipt: https://usegrantis.vercel.app/r/esc_bcd732e23c4c…
```

It worked if the first line says `held` with no active pass, and the second says `approved` with one. Open the receipt link to see the same order the way a buyer would.

## What just happened

1. `createTestWallet` asked Stellar's free test faucet for a wallet, then swapped a little test XLM for test USDC.
2. `pay` moved 10 USDC from the buyer into the escrow contract. The studio can't touch it yet.
3. `approve` was signed by the studio. The contract paid the studio and started the pass together. Neither can happen without the other.
4. `getPass` asked the contract whether this wallet is allowed in. That's the check [your own site would make](/docs/check-a-pass).

## Try the other ending

Swap `approve` for `decline` and run it again. The status becomes `refunded`, the pass never starts, and the buyer has all 20 USDC again.

```js
await desk.decline(orderKey);
```

## Next

```cards
Do it with real wallets | The same order, clicked through in your browser. | /docs/try-it | About a minute, works on a phone
Put it in your app | Use your visitor's own wallet instead of a test one. | /docs/add-to-your-app | About 20 minutes
```
