---
title: Add Grantis to your app
summary: Take a payment into escrow, let the studio answer, and check the pass, all from your own code.
time: ~20 min
---
> [!NOTE]
> This is about **plain escrow**: hold a payment, then approve or refund it. The app runs on [the studio contract](/docs/studio-contract), which adds passes, teams, IDs and the door. Use that one unless you want the smaller thing.

You'll need a TypeScript or JavaScript project. The [quickstart](/docs/quickstart) runs the same steps in a terminal, and it's worth doing first.

```bash
npm install @grantis-stellar/sdk
```

## 1. Connect a wallet

The SDK doesn't care which wallet you use. It needs an address and a way to sign, and nothing else. This is the Varial extension, through its published package.

```ts
import { requestAccess, signTransaction } from "@stellar/freighter-api";
import { createEscrowClient, type StellarSigner } from "@grantis-stellar/sdk/escrow";

async function connect(): Promise<StellarSigner> {
  const { address, error } = await requestAccess();
  if (error) throw new Error(error.message);
  return {
    address,
    async signTransaction(xdr, networkPassphrase) {
      const signed = await signTransaction(xdr, { address, networkPassphrase });
      if (signed.error) throw new Error(signed.error.message);
      return signed.signedTxXdr;
    },
  };
}
```

On a server you'd use `keypairSigner(secret)` instead. Never send a secret key to a browser.

## 2. Take the payment

```ts
const studio = "GDJ2MSOL24APNRV2GL5DEGSTREWD5BODDLK7E35D6HGTKOSBKFTS7GAJ"; // whoever gets paid

async function buy() {
  const shop = createEscrowClient({ signer: await connect() });
  const { orderKey, receiptId } = await shop.pay({
    studio,
    amount: "10",
    onSubmitted: (txHash) => console.log("Sent. Don't pay again.", txHash),
  });
  await saveOrder(orderKey);
  return `https://usegrantis.vercel.app/r/${receiptId}`;
}
```

`pay` checks the payment before the wallet opens. If something would go wrong, such as too little USDC, the buyer finds out without signing anything.

Save `orderKey` with the customer. Everything else can be looked up from it.

```ts
declare function saveOrder(orderKey: string): Promise<void>; // your database
```

## 3. Show what's waiting

```ts
const reader = createEscrowClient(); // reading needs no signer

async function waitingOrders() {
  const keys = await reader.listOrders(studio);
  const orders = await Promise.all(keys.map((key) => reader.getOrder(key)));
  return orders.filter((order) => order?.status === "held");
}
```

> [!NOTE]
> `listOrders` searches about the last day, because the network only keeps recent history to search. Orders themselves stay readable by key, which is why you save it.

## 4. Answer an order

The studio signs this one.

```ts
async function answer(orderKey: string, yes: boolean) {
  const desk = createEscrowClient({ signer: await connect() });
  if (yes) return desk.approve(orderKey); // pays the studio and starts the pass
  return desk.decline(orderKey); // sends the full amount back
}
```

## 5. Open the door

```ts
const { active } = await reader.getPass("GCH7KUFSFA7FA4UR5NW7LYMEIL4BCZ46CJFLSLODVBZZGHAK3GBDSXJC");
```

Do this on your server, after you've checked the visitor controls the wallet. [Check who's allowed in](/docs/check-a-pass) covers that properly.

## 6. Handle what can go wrong

```ts
import { EscrowContractError, TransactionPendingError, UsdcError } from "@grantis-stellar/sdk/escrow";

try {
  await buy();
} catch (error) {
  if (error instanceof TransactionPendingError) {
    // Sent, result unknown. Look up error.txHash. Never pay again to find out.
  } else if (error instanceof UsdcError || error instanceof EscrowContractError) {
    console.log(error.message); // written for people, safe to show
  } else throw error;
}
```

The full list is in [Errors](/docs/errors).

## Before real people use it

Go through this list, then read [What's live and what isn't](/docs/status).

- You save each order key as soon as the buyer pays.
- Passes are checked on your server, not only in the browser.
- "Can't check right now" is handled as its own case.
- Someone looks at the queue at least once a day. Orders expire after 24 hours.
