---
title: Check who's allowed in
summary: Ask the contract one question before you open the door, and handle the answer safely.
time: ~5 min
---
> [!NOTE]
> This is about **plain escrow**: hold a payment, then approve or refund it. The app runs on [the studio contract](/docs/studio-contract), which adds passes, teams, IDs and the door. Use that one unless you want the smaller thing.

A pass belongs to a wallet. So letting someone in takes two steps: make sure they control the wallet, then ask whether that wallet has a pass.

## 1. Know whose wallet it is

A wallet address is public, so typing one in proves nothing. Ask the visitor to sign a short message with it, the way "Sign in with Ethereum" does, and check the signature on your server. Most wallet libraries have this built in.

## 2. Ask about the pass

If your buyers pay from **Stellar** wallets:

```ts run=pass
import { createCrossChainEscrowClient, createEscrowClient } from "@grantis-stellar/sdk/escrow";

const wallet = "GCH7KUFSFA7FA4UR5NW7LYMEIL4BCZ46CJFLSLODVBZZGHAK3GBDSXJC";
const pass = await createEscrowClient().getPass(wallet);
```

If they pay from **Avalanche, Base or Ethereum**, passes are kept per studio, so say which one is yours:

```ts
const studio = "GDJ2MSOL24APNRV2GL5DEGSTREWD5BODDLK7E35D6HGTKOSBKFTS7GAJ";
const buyer = "0xFE5C16a88C818ee84Ee9Ec02f247949cC024fE49";
const evmPass = await createCrossChainEscrowClient().getPass(studio, buyer);
```

Reading is free. It needs no key, no wallet and no account.

> [!WARNING]
> A pass bought with a Stellar wallet is recorded for the wallet, not for one studio. If other studios use the same contract, also check that the order was yours, as shown next.

## 3. Check it was your order

```ts
async function boughtFrom(orderKey: string, studioAddress: string) {
  const order = await createEscrowClient().getOrder(orderKey);
  return order?.studio === studioAddress && order.status === "approved" ? order.beneficiary : null;
}
```

Save the order key when the buyer pays. It's the part of their receipt link after `esc_`.

## If the check fails

`getPass` throws when it can't reach the network. It never answers "no" to mean "I don't know". Keep that difference in your own code: tell the visitor you can't check right now, and don't let them in or turn them away for good.

```ts
export async function canEnter(address: string): Promise<"yes" | "no" | "unknown"> {
  try {
    const { active } = await createEscrowClient().getPass(address);
    return active ? "yes" : "no";
  } catch {
    return "unknown";
  }
}
```

## Do this on your server

A check that runs only in the visitor's browser can be skipped by anyone who opens the developer tools. Check on the server that hands out the content.
