---
title: Take payment from another chain
summary: Let buyers pay with USDC on Avalanche, Base or Ethereum, while the money is held and answered on Stellar.
time: ~20 min
---
> [!NOTE]
> This is about **plain escrow**: hold a payment, then approve or refund it. The app runs on [the studio contract](/docs/studio-contract), which adds passes, teams, IDs and the door. Use that one unless you want the smaller thing.

The buyer signs in the wallet they already have. The studio still answers on Stellar and is still paid on Stellar. If the answer is no, the money goes back to the buyer's own chain.

[How cross-chain payments work](/docs/cross-chain) explains the journey. This page is the code.

## 1. Prepare the payment

This makes two ordinary transactions for the buyer's wallet. Nothing is sent yet, and you know the receipt link before anyone pays.

```ts
import { createCrossChainEscrowClient, keypairSigner } from "@grantis-stellar/sdk/escrow";

const escrow = createCrossChainEscrowClient();
const buyer = "0xFE5C16a88C818ee84Ee9Ec02f247949cC024fE49";
const studio = "GDJ2MSOL24APNRV2GL5DEGSTREWD5BODDLK7E35D6HGTKOSBKFTS7GAJ";

const payment = escrow.preparePayment({ chain: "base-sepolia", buyer, studio, amount: "10" });
console.log(payment.receiptId, payment.total); // the most that will leave the wallet
```

## 2. Send it from the buyer's wallet

Any EVM library works. This uses [viem](https://viem.sh). Wait for the first transaction to confirm before you send the second.

```ts
import { createPublicClient, createWalletClient, custom, http, type EIP1193Provider } from "viem";
import { baseSepolia } from "viem/chains";

declare const provider: EIP1193Provider; // window.ethereum, or your wallet library's

const wallet = createWalletClient({ account: buyer, chain: baseSepolia, transport: custom(provider) });
const base = createPublicClient({ chain: baseSepolia, transport: http() });

const allowed = await wallet.sendTransaction({ to: payment.approve.to, data: payment.approve.data });
await base.waitForTransactionReceipt({ hash: allowed });
const payTx = await wallet.sendTransaction({ to: payment.pay.to, data: payment.pay.data });
```

Save `payTx` with the order. Together with the chain's name, it's enough to finish the job from anywhere.

## 3. Bring it into escrow

Circle confirms the payment, then anyone can deliver it. Do this from your server, with a Stellar wallet that holds a little test XLM for the fee. It can't change the order: the buyer already fixed the studio and the amount.

```ts
declare const COURIER_SECRET: string;
const courier = createCrossChainEscrowClient({ signer: keypairSigner(COURIER_SECRET) });

let transfer = await courier.getTransfer("base-sepolia", payTx);
while (transfer.state === "waiting") {
  await new Promise((resolve) => setTimeout(resolve, 5_000));
  transfer = await courier.getTransfer("base-sepolia", payTx);
}
const { orderKey } = await courier.open(transfer);
```

The money is now held. From here an order works like any other.

> [!NOTE]
> Use the `orderKey` that `open` gives you. It matches the one from step 1 unless a buyer reused the same salt, in which case the second payment gets its own key and nothing is lost.

## 4. Answer it

```ts
declare const STUDIO_SECRET: string;
const desk = createCrossChainEscrowClient({ signer: keypairSigner(STUDIO_SECRET) });
await desk.approve(orderKey); // or desk.decline(orderKey)
```

## 5. Check the pass

Passes for these buyers belong to one studio, so you name both.

```ts
const pass = await escrow.getPass(studio, buyer);
```

## Fast or free

`preparePayment` uses Circle's fast lane unless you ask otherwise. It adds a small fee on top of the price, so the full amount still reaches escrow. For 10 USDC we allow half a cent, and in our tests Circle took about a tenth of a cent. Whatever Circle doesn't take goes into the order.

```ts
escrow.preparePayment({ chain: "base-sepolia", buyer, studio, amount: "10", speed: "standard" });
```

| | `fast` | `standard` |
|---|---|---|
| Base Sepolia, Ethereum Sepolia | Under a minute | About 25 minutes |
| Avalanche Fuji | A few seconds | A few seconds |
| Extra cost for 10 USDC | Up to 0.005 USDC | Nothing |

## Next

If the studio says no, there's one more step on the buyer's side: [Refund a buyer](/docs/refunds#payments-from-other-chains).
