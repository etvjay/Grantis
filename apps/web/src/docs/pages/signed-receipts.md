---
title: Signed receipts
summary: Keep proof of an order that anyone can check later, without asking us.
time: ~3 min
---
## In short

Every order can have a **signed receipt**: a small file with what Stellar says about the order, signed by Grantis. Change one character and the signature stops matching.

It's signed twice. **Ed25519** is the kind most of the internet uses today. **ML-DSA-65** is a newer standard designed to hold up against quantum computers. Both have to be right.

## Check one in your browser

1. Open any receipt, such as [this approved order](/r/NCYWFGDS).
2. Choose **Check signature**. Your browser checks both signatures, then compares the receipt with the order on Stellar.
3. Choose **Download it** to keep a copy.

## Have Stellar check it

On the same receipt, choose **Check on Stellar**. This time our code doesn't decide. A contract on Stellar, `GrantisPqAttestor`, checks both signatures with the functions built into the network. The ML-DSA one arrived with Protocol 30 in November 2026.

Then choose **Try a changed copy**. It sends the same receipt with a different amount, and Stellar refuses it.

Both are free dry runs. They need no wallet and record nothing. The contract says the signatures are good, and this page checks the keys are [ours](#the-keys-to-trust).

Your code [can do the same](#ask-stellar-from-code).

## Check one in code

```ts run=signedReceipt
import {
  createEscrowClient,
  getSignedReceipt,
  receiptMatchesOrder,
  verifyEscrowReceipt,
} from "@grantis-stellar/sdk/escrow";

const orderKey = "0f23d842ada7312fc1c0d7fe1826eae11ba3685526658c068a97851ae292ff3e";
const receipt = await getSignedReceipt(`esc_${orderKey}`);
const order = await createEscrowClient().getOrder(orderKey);

if (receipt && order) {
  console.log(verifyEscrowReceipt(receipt)); // { valid: true, ed25519: true, mlDsa65: true }
  console.log(receiptMatchesOrder(receipt, order)); // true
}
```

For an order at a studio, ask for `order_` and its code, such as `getSignedReceipt("order_NCYWFGDS")`, and compare it with `getOrder` from [the studio SDK](/docs/studio-sdk).

`verifyEscrowReceipt` works offline. Give it a file someone sent you and it never contacts us:

```ts
import { readFile } from "node:fs/promises";

const saved = JSON.parse(await readFile("grantis-receipt.json", "utf8"));
console.log(verifyEscrowReceipt(saved).valid);
```

### Ask Stellar from code

From version 0.2.1 of the SDK:

```ts run=receiptOnStellar
import { verifyReceiptOnStellar } from "@grantis-stellar/sdk/escrow";

const signed = await getSignedReceipt("order_9NQFZNRD");
if (signed) await verifyReceiptOnStellar(signed); // true
```

It answers `false` for a bad signature or a key that isn't ours, and throws if Stellar can't be reached.

## What's in it

| Field | What it says |
|---|---|
| `receiptId` | The order, as it appears in its receipt link |
| `contract`, `network` | Where the money was held |
| `buyer`, `studio`, `paidFrom` | Who the pass is for, who was paid, and from which chain |
| `token`, `amount` | What was paid, in seven decimals |
| `status` | `held`, `approved` or `refunded` |
| `openedAt`, `deadline`, `resolvedAt` | When, in Unix seconds |
| `readAt` | When we read all this from Stellar |

## What it proves, and what it doesn't

- **It proves** Grantis saw these facts on Stellar at `readAt`.
- **It doesn't prove** they're still true. A held order can be answered a minute later, so compare it with Stellar if that matters.
- **It isn't a pass.** To decide who gets in, [check the pass](/docs/check-a-pass).
- **It doesn't make Grantis quantum-proof.** The payment and the pass are ordinary Stellar transactions, with Stellar's ordinary signatures. Only this receipt has the second one.

We only sign orders paid in test USDC. If we can't reach Stellar, we don't sign anything.

## The keys to trust

A signature only means something if you know whose key made it. These are ours, and the SDK has them built in:

| Key | Value |
|---|---|
| Ed25519 public key | `d3f9a09d603a00aa4ce92ab143291bca10f11a9436a9f8e1c934b9886e38d33a` |
| ML-DSA-65 public key, SHA-256 | `010907efc27f1290c06a730b46b3f85abae1d9690868aed6d62b4d55c22341d7` |
