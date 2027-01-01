# `@grantis-stellar/sdk`

Hold a USDC payment on Stellar until the seller says yes. Approval pays the seller and starts the buyer's pass in one transaction. A decline, or 24 hours of silence, sends the money back.

Buyers can pay from Stellar, or from Avalanche, Base or Ethereum. Testnet only, and not audited.

```bash
npm install @grantis-stellar/sdk
```

## A whole order, with no wallet and no setup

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
| `@grantis-stellar/sdk/escrow` | Paying, approving, declining, refunding and checking passes, on both escrow contracts. Needs no server of ours |
| `@grantis-stellar/sdk/merchant` | The Grantis HTTP API: studios, older orders, payout rules |
| `@grantis-stellar/sdk/settlement` | The Grantis HTTP API: older cross-chain orders, signed receipts |
| `@grantis-stellar/sdk/user` | The Grantis HTTP API: older orders, sign-in, eligibility proofs |

Escrow is what you want for a new project.

## Read more

- [Run your first order](https://usegrantis.vercel.app/docs/quickstart)
- [Add Grantis to your app](https://usegrantis.vercel.app/docs/add-to-your-app)
- [Take payment from another chain](https://usegrantis.vercel.app/docs/other-chains)
- [Every function](https://usegrantis.vercel.app/docs/sdk)
- [What's live and what isn't](https://usegrantis.vercel.app/docs/status)
