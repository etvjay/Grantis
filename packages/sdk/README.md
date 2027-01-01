# `@grantis-stellar/sdk`

Sell passes for USDC, and hold each payment on Stellar until the seller says yes. Approval pays the seller and their team, and starts the buyer's pass, in one transaction. A decline, or 24 hours of silence, sends the money back.

Buyers can pay from Stellar, or from Avalanche, Base or Ethereum. Testnet only, and not audited.

```bash
npm install @grantis-stellar/sdk
```

## Run a studio

From version 0.2.0. Any Stellar wallet can open one, and nothing needs our permission.

```js
import { createStudioClient, createTestWallet } from "@grantis-stellar/sdk/studio";

const studio = createStudioClient({ signer: await createTestWallet("0") });
await studio.saveStudio({ handle: `demo-${Date.now()}`, title: "Demo Studio" });
const { passId } = await studio.savePass({
  title: "Monthly pass", about: "Every evening class.", includes: ["Every evening class"],
  price: "10", days: 30, visits: 0, places: 20, minPeople: 0, joinBy: 0, startsAt: 0, shares: [],
});

const buyer = createStudioClient({ signer: await createTestWallet("20") });
const { orderId } = await buyer.buy({ passId, version: 1 }); // held, no pass yet
await studio.approve(orderId); // paid, and the pass starts
```

It also covers teams with a cut of each sale, helpers with a daily limit, classes that need enough people, sponsored places, buyer IDs across several wallets, and entry codes for the door. [The full guide](https://usegrantis.vercel.app/docs/studio-sdk).

## Plain escrow, with no wallet and no setup

If you only need to hold, approve and refund:

```js
import { createEscrowClient, createTestWallet } from "@grantis-stellar/sdk/escrow";

const buyer = await createTestWallet("20"); // a new test wallet with 20 test USDC
const studio = await createTestWallet("0");

const { orderKey } = await createEscrowClient({ signer: buyer }).pay({ studio: studio.address, amount: "10" });
await createEscrowClient({ signer: studio }).approve(orderKey);

console.log(await createEscrowClient().getPass(buyer.address)); // { active: true, expiresAt: … }
```

Save it as `first-order.mjs` and run it with Node.js 22 or newer.

## What's inside

| Import | For |
| --- | --- |
| `@grantis-stellar/sdk/studio` | Studios, passes, orders, teams, buyer IDs and entry codes. Needs no server of ours |
| `@grantis-stellar/sdk/escrow` | Paying, approving, declining, refunding and checking passes, on both escrow contracts. Needs no server of ours |
| `@grantis-stellar/sdk/merchant` | The Grantis HTTP API: studios, older orders, payout rules |
| `@grantis-stellar/sdk/settlement` | The Grantis HTTP API: older cross-chain orders, signed receipts |
| `@grantis-stellar/sdk/user` | The Grantis HTTP API: older orders, sign-in, eligibility proofs |

Start with `studio` or `escrow` for a new project.

## Read more

- [Studio SDK](https://usegrantis.vercel.app/docs/studio-sdk)
- [Run an escrow order](https://usegrantis.vercel.app/docs/quickstart)
- [Add Grantis to your app](https://usegrantis.vercel.app/docs/add-to-your-app)
- [Take payment from another chain](https://usegrantis.vercel.app/docs/other-chains)
- [Every function](https://usegrantis.vercel.app/docs/sdk)
- [What's live and what isn't](https://usegrantis.vercel.app/docs/status)
