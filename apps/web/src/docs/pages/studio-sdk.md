---
title: Studio SDK
summary: Run a studio from your own code, with the same contract the app uses.
time: ~10 min
---
```bash
npm install @grantis-stellar/sdk
```

This part of the package needs version **0.2.0** or newer, and Node.js 22 or a browser.

## A whole studio in one script

```ts
import {
  createEntryKey,
  createStudioClient,
  createTestWallet,
  makeEntryCode,
  orderCode,
} from "@grantis-stellar/sdk/studio";

const [owner, ada, maya] = await Promise.all([createTestWallet("0"), createTestWallet("0"), createTestWallet("20")]);
const studio = createStudioClient({ signer: owner });
const buyer = createStudioClient({ signer: maya });

// A name, someone on the team and something to sell.
await studio.saveStudio({ handle: `demo-${Date.now()}`, title: "Demo Studio", about: "Evening classes." });
await studio.saveMember({ wallet: ada.address, name: "Ada", role: "Instructor", checksIn: true });
const { passId } = await studio.savePass({
  title: "Monthly pass",
  about: "Every evening class for a month.",
  includes: ["Every evening class", "Materials"],
  price: "10",
  days: 30,
  visits: 0, // as often as they like
  places: 20,
  minPeople: 0,
  joinBy: 0,
  startsAt: 0,
  shares: [{ to: ada.address, percent: 30 }],
});

// Maya asks for a place. Her money is held until the studio answers.
const pass = await buyer.getPass(passId);
const { orderId } = await buyer.buy({ passId, version: pass!.version });
await studio.approve(orderId); // 7 USDC to the studio, 3 to Ada, and Maya's pass starts

// Maya's phone makes a code, and Ada scans it at the door.
const phone = createEntryKey();
await buyer.savePerson({ entryKey: phone.publicKey });
const code = makeEntryCode(phone.secret, buyer.contractId, orderId);
await createStudioClient({ signer: ada }).checkIn(code);

console.log(`https://usegrantis.vercel.app/r/${orderCode(orderId)}`);
```

The same script is in the repository. Run it with `pnpm example:studio`.

## Read without a wallet

```ts run=findStudio
await createStudioClient().findStudio("northstar");
```

| Function | What you get |
|---|---|
| `findStudio(handle)` | Who owns a name, and their studio if they've opened one |
| `getPasses(studio)`, `getPass(passId)` | What's for sale, how many places are taken, and any sponsorship |
| `getOrder(orderId)` | One order, with the terms it was bought under |
| `getAccess(passId, wallet)` | Whether this wallet has this pass right now |
| `getPerson(wallet)` | The ID a wallet belongs to |
| `loadStudio(address)` | Everything a dashboard shows, in a few requests |
| `loadBuyer(address, wallets)` | Every pass, payment, job and sponsorship across someone's wallets |
| `getTransactions(order)` | The transactions behind an order, for about a week |

All of these throw if the network can't be reached. None of them guesses.

## Let someone into your website

```ts run=access
await createStudioClient().getAccess(
  237620547, // the pass
  "GACYLPIRQ7VVOUV6KUEGIQVTOPYHASNFHOUXL267ZQJLIE6UFYSAZH5B",
);
```

Check first that the visitor controls that wallet, by having them sign in with it. [`examples/gate-a-course.mjs`](https://github.com/etvjay/Grantis/tree/main/examples/gate-a-course.mjs) is a small site that does both, and you can run it with `pnpm example:course`.

Access starts when the studio says yes, even if the class has a later date, and ends with the pass. Visits are only counted at the door.

[The same advice as for plain escrow](/docs/check-a-pass) applies, except that here a pass already belongs to one studio.

## Write

Each of these simulates the transaction first. If the contract would refuse, you get an error before a wallet opens or a fee is spent.

| Who signs | Functions |
|---|---|
| The studio | `saveStudio`, `savePass`, `setOnSale`, `saveMember`, `removeMember`, `give`, `cancel` |
| The studio, or a helper with approvals left | `approve`, `decline` |
| The studio, or anyone it lets run the door | `checkIn` |
| The buyer | `buy`, `savePerson`, `linkEvm`, `inviteWallet`, `unlink` |
| The sponsor | `sponsor`, `takeBackSponsorship` |
| Anyone | `refund`, once time has run out, and `open` |

`savePass(terms, passId)` changes a pass instead of creating one.

## Take payment from another chain

```ts
const offer = await createStudioClient().getPass(passId);
const payment = createStudioClient().preparePayment({
  chain: "base-sepolia",
  pass: offer!,
  holder: maya.address, // optional: a Stellar account to hold the pass
});

declare function sendAndConfirm(call: { chainId: number; to: string; data: string }): Promise<string>;
await sendAndConfirm(payment.approve);
const payTx = await sendAndConfirm(payment.pay);

// Ask every few seconds until Circle has signed it. Then bring it in.
const transfer = await studio.getTransfer("base-sepolia", payTx);
if (transfer.state === "ready") {
  const order = await studio.open("base-sepolia", transfer); // safe to call twice
  console.log(order.orderId);
}
```

If the pass sold out or changed while the money was on its way, `open` still succeeds and the contract sends the payment straight back. Check the order's `status`. For a refund, follow it with `getRefund`, [as with plain escrow](/docs/refunds#2-wait-for-circle).

## Pay no gas

On testnet, Grantis can pay a buyer's network fee. They need USDC and an account that can hold it, and nothing else.

```ts
import { deliverRefund, grantisPaysFees } from "@grantis-stellar/sdk/studio";

const covered = createStudioClient({ signer: maya, feeSponsor: grantisPaysFees() });
```

`buy` and everything else a buyer does then goes through our server, which wraps the signed transaction and pays the fee. The buyer still signs their own payment, so they stay the payer on record, and any refund goes to them. If our server can't help, their wallet pays as usual.

For a refund to another chain, ask us to deliver it:

```ts
const drop = await deliverRefund(orderId); // "waiting", "sent", "delivered" or "unavailable"
```

Ask again every few seconds while it says `waiting`. If it says `unavailable`, use `getRefund` and send the transaction from any wallet.

**Where the money goes isn't up to us.** The contract writes the buyer's address into the transfer, and Circle signs it. Our server checks it matches the wallet that paid before spending any gas, and it never holds a buyer's USDC.

To run your own, `feeSponsor` takes any function that receives the signed transaction. Ours is in [`services/api/src/gasless.ts`](https://github.com/etvjay/Grantis/tree/main/services/api/src/gasless.ts). It covers 30 calls a day for each wallet.

### Pay from another chain with one signature

A buyer on Base, Avalanche or Ethereum needs USDC and nothing else. Their wallet signs, and we send it.

```ts
import { openPaid, paymentToSign, paySigned, prepareSignedPayment } from "@grantis-stellar/sdk/studio";

declare const ethereum: { request(call: { method: string; params: unknown[] }): Promise<unknown> };
const [account] = (await ethereum.request({ method: "eth_requestAccounts", params: [] })) as string[];

const toPay = prepareSignedPayment({ chain: "base-sepolia", buyer: account, pass: offer! });
const signature = (await ethereum.request({
  method: "eth_signTypedData_v4",
  params: [account, JSON.stringify(paymentToSign(toPay))],
})) as `0x${string}`;

const sent = await paySigned(toPay, signature);
if (sent.state === "sent") {
  const arrived = await openPaid("base-sepolia", sent.txHash); // "waiting", then "opened" with an order
}
```

The wallet has to be on that chain when it signs. If `paySigned` throws, the answer got lost and the payment may have gone. Send the very same one again: it can only be taken once. If it says `refused`, nothing was sent.

You don't need our server for this. `sendSignedPayment(toPay, signature)` gives you the transaction, and any wallet can send it. [How the signature protects the buyer](/docs/studio-contract#paying-with-one-signature).

## Errors

A refusal from the contract is an `EscrowContractError` with a `code`, a `reason` such as `"SoldOut"`, and a message you can show someone. [The full list](/docs/studio-contract#when-it-says-no) is on the contract's page. The rest work [as they do for plain escrow](/docs/errors).
