---
title: Passes and receipts
summary: What a pass is, what a receipt is, and why the two are kept apart.
---
## In short

A **pass** is a date stored in the contract: this wallet is allowed in until then. A **receipt** is a web page that reads an order from the contract and explains it. The pass is what your site should trust. The receipt is for people.

## Passes

A pass isn't a token or an NFT. It can't be sold, sent or lost, because it's a line in the contract's own records.

```ts run=pass
import { createEscrowClient } from "@grantis-stellar/sdk/escrow";

await createEscrowClient().getPass("GCH7KUFSFA7FA4UR5NW7LYMEIL4BCZ46CJFLSLODVBZZGHAK3GBDSXJC");
```

| | Paid from Stellar | Paid from another chain |
|---|---|---|
| Belongs to | A Stellar wallet | An EVM wallet, at one studio |
| Lasts | 30 days. The studio can make it shorter when approving with the SDK | 30 days |
| Buying again early | Adds to the time left | Adds to the time left |
| Can be taken back | No | No |

> [!NOTE]
> The first kind isn't tied to a studio. If you're not the only studio using the contract, [check the order too](/docs/check-a-pass#3-check-it-was-your-order).

## Receipts

A receipt's address contains the order's key, and that's all the page needs to look it up.

| Link starts with | The order was paid from |
|---|---|
| `/r/esc_` | Stellar |
| `/r/xesc_` | Another chain |
| `/r/ord_` | An older test order, kept by [our API](/docs/api) |

Anyone with the link can read it. It can't approve anything, move money or open a door.

A new cross-chain receipt's link also carries the payment's transaction, in `?from=` and `&tx=`. That's how the page can follow the money before it reaches Stellar. Once the payment lands, the short link works too.

To keep proof of an order, use its [signed receipt](/docs/signed-receipts).

If a receipt can't reach the network, it says so. It never shows an old answer as if it were current.
