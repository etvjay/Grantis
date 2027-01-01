---
title: Refund a buyer
summary: The three ways money goes back, who can start each one, and what a cross-chain refund needs.
time: ~10 min
---
> [!NOTE]
> This is about **plain escrow**: hold a payment, then approve or refund it. The app runs on [the studio contract](/docs/studio-contract), which adds passes, teams, IDs and the door. Use that one unless you want the smaller thing.

| Why | Who starts it | When |
|---|---|---|
| The studio says no | The studio | Any time while the order is held |
| The studio never answers | Anyone | After the 24-hour deadline |
| A cross-chain payment doesn't name a studio | The contract, by itself | As soon as it arrives |

Every refund is for everything in the order, and goes to the address fixed when the buyer paid. Nobody can choose another one.

## Payments from Stellar

The money is back in the same transaction.

```ts
import { createCrossChainEscrowClient, createEscrowClient, type StellarSigner } from "@grantis-stellar/sdk/escrow";

declare const studioSigner: StellarSigner;
declare const anySigner: StellarSigner;
declare const orderKey: string;

await createEscrowClient({ signer: studioSigner }).decline(orderKey);

// Or, once the deadline has passed:
await createEscrowClient({ signer: anySigner }).refundExpired(orderKey);
```

## Payments from other chains

The refund starts on Stellar and finishes on the chain the buyer paid from.

### 1. Send it from Stellar

```ts
const desk = createCrossChainEscrowClient({ signer: studioSigner });
const { txHash } = await desk.decline(orderKey);
```

The escrow lets go of the money here. The order now reads `refunded`.

### 2. Wait for Circle

```ts
const refund = await desk.getRefund("base-sepolia", txHash);
```

| `refund.state` | What it means |
|---|---|
| `waiting` | Circle is still confirming. Ask again in a few seconds |
| `ready` | Send `refund.collect` from any wallet on that chain |
| `delivered` | The buyer has the money |

### 3. Collect it

`collect` is an ordinary transaction. It can come from the buyer, from you, or from anyone who'll pay the network fee. The money lands in the wallet that paid, whoever sends it.

```ts
if (refund.state === "ready") {
  const { chainId, to, data } = refund.collect;
  await sendFromAnyWallet({ chainId, to, data });
}

declare function sendFromAnyWallet(call: { chainId: number; to: string; data: string }): Promise<string>;
```

On our own site, the receipt page does this with a **Collect** button. If you run a server with a wallet on each chain, you can do it for your buyers and they won't need to press anything.

## See a real one

This order was paid from Base, declined on Stellar, and collected on Base.

```ts run=crossChainRefund
await createCrossChainEscrowClient().getRefund(
  "base-sepolia",
  "de5dc6b949526f834bcbf8ae2f8b46b96c4a7cac0c573d89dbfab817b490d342",
);
```

[Open its receipt](/r/xesc_af91776853bb2d1c820a85729f9aec4b23866942c2d116f4820942d2dede612a) to follow every transaction.

## How much comes back

Everything that reached escrow. A cross-chain buyer who used the fast lane doesn't get back the fraction of a cent that Circle kept for speed. Sending the refund is free, apart from network fees.
