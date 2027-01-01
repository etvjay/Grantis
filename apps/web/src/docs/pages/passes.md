---
title: Passes and receipts
summary: What a pass is, what a receipt is, and why the two are kept apart.
---
## In short

A **pass** is a record in the contract: this person is allowed in, here, until then. A **receipt** is a web page that reads an order from the contract and explains it. The door and your website should trust the pass. The receipt is for people.

## Passes

A pass isn't a token or an NFT. It can't be sold, sent or copied, because it's a line in the contract's own records.

```ts run=studioOrder
import { createStudioClient, orderNumber } from "@grantis-stellar/sdk/studio";

await createStudioClient().getOrder(orderNumber("NCYW-FGDS")!);
```

| | |
|---|---|
| Belongs to | A Stellar or EVM wallet, for one pass at one studio |
| Lasts | 1 to 90 days, from the studio's yes or from the class's date |
| Opens the door | As often as you like, or a set number of visits |
| Bought again early | Adds to the time left, if it has no date or visit limit |
| Ended early | Only by the studio, which has to pay everything back |

## Receipts

Each order has a code of eight letters and digits, such as `NCYW-FGDS`. Its receipt is at `/r/` followed by the code, with or without the dash. The code never uses I, L, O or U, because they're easy to misread.

Anyone with the link can read a receipt. It can't approve anything, move money or open a door.

| Link | What it shows |
|---|---|
| `/r/NCYWFGDS` | An order at a studio |
| `/r/esc_…` and `/r/xesc_…` | An order on [plain escrow](/docs/quickstart), paid from Stellar or from another chain |
| `/r/ord_…` | An older test order, kept by [our API](/docs/api) |

To keep proof of an order, use its [signed receipt](/docs/signed-receipts).

If a receipt can't reach the network, it says so. It never shows an old answer as if it were current.

## Entry codes

The code for the door is a third thing. It's made fresh on the holder's phone every 20 seconds, and it only works once. [How the door checks it](/docs/door#why-a-screenshot-doesnt-work).
