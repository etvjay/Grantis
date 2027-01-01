---
title: Escrow SDK
summary: Every function in the escrow part of the package, what it takes, what it gives back and how it can fail.
---
> [!NOTE]
> This is about **plain escrow**: hold a payment, then approve or refund it. The app runs on [the studio contract](/docs/studio-contract), which adds passes, teams, IDs and the door. Use that one unless you want the smaller thing.

```bash
npm install @grantis-stellar/sdk
```

Works in Node.js 22 or newer and in browsers. Escrow needs version 0.1.3 or newer.

## Create a client

There are two clients with nearly the same functions, one for each escrow contract.

```ts
import {
  createCrossChainEscrowClient,
  createEscrowClient,
  createTestWallet,
  fundTestWallet,
  getTestBalances,
  keypairSigner,
} from "@grantis-stellar/sdk/escrow";

const reader = createEscrowClient(); // can read, can't send
const signer = await createTestWallet();
const escrow = createEscrowClient({ signer });
const crossChain = createCrossChainEscrowClient({ signer });
```

| Option | Type | Default |
|---|---|---|
| `signer` | `StellarSigner` | None. Only needed for functions that send a transaction |
| `rpcUrl` | `string` | Stellar's public testnet server |
| `networkPassphrase` | `string` | Stellar testnet |
| `contractId` | `string` | [Our testnet contract](/docs/addresses) |

A `StellarSigner` is an `address` and a function that signs. See [connecting a wallet](/docs/add-to-your-app#1-connect-a-wallet), or use `keypairSigner(secret)` on a server.

Amounts you pass in are strings of USDC, such as `"10"` or `"2.5"`. Amounts you get back are exact whole numbers in Stellar's seven decimals, so 10 USDC is `100000000n`. Times are Unix seconds.

## Sending transactions

Each of these simulates the transaction first. If the contract would refuse, you get an error before a wallet opens or a fee is spent.

### `pay`

Locks a payment in escrow. The signer is the buyer, gets the pass if it's approved, and gets the money back if it isn't.

```ts
const { orderKey, receiptId, txHash } = await escrow.pay({
  studio: "GDJ2MSOL24APNRV2GL5DEGSTREWD5BODDLK7E35D6HGTKOSBKFTS7GAJ",
  amount: "10",
});
```

| Input | Type | Notes |
|---|---|---|
| `studio` | `string` | Required. The Stellar address that will answer and be paid |
| `amount` | `string` | Required. In USDC |
| `orderKey` | `string` | 64 hex characters. Random unless you choose it |
| `deadlineSeconds` | `number` | How long the studio has. 86400, a day, unless you change it |
| `passFor` | `string` | Stellar address that gets the pass, if it isn't the signer. Refunds still go to the signer |
| `onSubmitted` | `(txHash) => void` | Called once it's sent, before it's confirmed |

Returns the `orderKey`, a `receiptId` for the receipt link, and the `txHash`. Only on the Stellar client.

### `approve`

Pays the studio and starts the pass, in one transaction. The signer is the studio.

```ts
const approved = await escrow.approve(orderKey);
console.log(approved.expiresAt);
```

The Stellar client also takes a pass length in seconds, up to 30 days: `approve(orderKey, 604800)`.

### `decline`

Sends the full amount back. The signer is the studio.

```ts
await escrow.decline(orderKey);
```

On the cross-chain client the refund still has to be delivered. Pass the returned `txHash` to [`getRefund`](#getrefund).

### `refundExpired`

Sends the full amount back after the deadline. Anyone can sign it.

```ts
await escrow.refundExpired(orderKey);
```

## Reading

These are free and need no signer. They throw if the network can't be reached. They never return a guess.

### `getOrder`

```ts run=order
await reader.getOrder("0f23d842ada7312fc1c0d7fe1826eae11ba3685526658c068a97851ae292ff3e");
```

Returns `null` if there's no such order.

| Field | On both clients | Notes |
|---|---|---|
| `status` | Yes | `"held"`, `"approved"` or `"refunded"` |
| `studio`, `amount` | Yes | |
| `openedAt`, `deadline`, `resolvedAt` | Yes | `resolvedAt` is `0` until it ends |
| `payer`, `beneficiary`, `refundTo`, `token` | Stellar only | The beneficiary gets the pass |
| `buyer`, `chain` | Cross-chain only | The wallet that paid, and where from |

### `getPass`

```ts run=pass
await reader.getPass("GCH7KUFSFA7FA4UR5NW7LYMEIL4BCZ46CJFLSLODVBZZGHAK3GBDSXJC");
```

Returns `{ active, expiresAt }`. `expiresAt` is `0` for a wallet that never had a pass. On the cross-chain client, name the studio first: `getPass(studio, buyer)`.

### `listOrders`

Keys of a studio's recent orders, newest first.

```ts
const keys = await reader.listOrders("GDJ2MSOL24APNRV2GL5DEGSTREWD5BODDLK7E35D6HGTKOSBKFTS7GAJ");
```

It covers about the last 25 hours, a little longer than an order can stay open.

### `listPurchases`

The same, for one wallet at every studio. It includes places bought for it and places it bought for others.

```ts
const bought = await reader.listPurchases("GCH7KUFSFA7FA4UR5NW7LYMEIL4BCZ46CJFLSLODVBZZGHAK3GBDSXJC");
```

On the cross-chain client, pass the wallet that paid, such as `0xFE5C…fE49`.

### `getTransactions`

The transaction hashes behind a recent order, for linking to an explorer.

```ts
const { pay, approve, refund } = await reader.getTransactions(orderKey);
```

It covers the same period as `listOrders`. Any of the three can be missing.

## Names

`createNamesClient({ signer })` turns a name such as `maya` into the wallet it pays. [Claim a name](/docs/names) has an example.

| Function | What it does | Signer |
|---|---|---|
| `resolve(name)` | Returns `{ name, owner, payTo, updatedAt }`, or `null` if nobody has it | None |
| `claim(name, payTo?)` | Takes a free name. Pays the signer unless you say otherwise | Anyone |
| `update(name, payTo)` | Points the name at another wallet | Its owner |
| `listRecent(owner)` | Names a wallet claimed in about the last day | None |

## Signed receipts

[Signed receipts](/docs/signed-receipts) explains what these are for.

```ts
import { getSignedReceipt, receiptMatchesOrder, verifyEscrowReceipt } from "@grantis-stellar/sdk/escrow";

const signed = await getSignedReceipt(receiptId); // null if there's no such order
```

| Function | What it does | Contacts |
|---|---|---|
| `getSignedReceipt(receiptId)` | Asks Grantis to read an order and sign what it saw | Our API |
| `verifyEscrowReceipt(receipt)` | Returns `{ valid, ed25519, mlDsa65 }`. `valid` needs both | Nobody |
| `receiptMatchesOrder(receipt, order)` | Whether it says what `getOrder` says now | Nobody |

## Payments from other chains

Only on the cross-chain client. [Take payment from another chain](/docs/other-chains) shows them working together.

### `preparePayment`

Builds the two transactions a buyer signs on their own chain. Nothing is sent, and it doesn't touch the network.

```ts
const payment = crossChain.preparePayment({
  chain: "base-sepolia",
  buyer: "0xFE5C16a88C818ee84Ee9Ec02f247949cC024fE49",
  studio: "GDJ2MSOL24APNRV2GL5DEGSTREWD5BODDLK7E35D6HGTKOSBKFTS7GAJ",
  amount: "10",
});
```

| Input | Type | Notes |
|---|---|---|
| `chain` | `"avalanche-fuji" \| "base-sepolia" \| "ethereum-sepolia"` | Required |
| `buyer` | `string` | Required. The wallet that will send both transactions |
| `studio`, `amount` | `string` | Required |
| `speed` | `"fast" \| "standard"` | `"fast"` unless you change it |
| `salt` | `string` | 64 hex characters that make the order key unique. Random unless you choose it |

Returns `orderKey`, `receiptId`, `total` (the most that will leave the wallet, in six decimals), and `approve` and `pay`, each with `chainId`, `to` and `data`.

### `getTransfer`

Asks Circle whether a payment is ready to deliver.

```ts
const transfer = await crossChain.getTransfer("base-sepolia", "0x734877baf068fe69423f53502018025707610d7f4f2aecba7bb1475ce2df50d3");
```

Returns `{ state: "waiting" }`, or `{ state: "ready", message, attestation }`.

### `open`

Delivers a ready payment into escrow. Anyone can sign it.

```ts
if (transfer.state === "ready") await crossChain.open(transfer);
```

Each payment can be delivered once. A second try fails, and that's harmless.

### `getRefund`

Follows a refund to the buyer's chain.

```ts run=crossChainRefund
await crossChain.getRefund("base-sepolia", "de5dc6b949526f834bcbf8ae2f8b46b96c4a7cac0c573d89dbfab817b490d342");
```

Returns `waiting`, `ready` with a `collect` transaction, or `delivered`.

## Test wallets

Testnet only. They use Stellar's free faucet and swap test XLM for test USDC.

```ts
const wallet = await createTestWallet("20"); // new, with 20 test USDC
await fundTestWallet(signer, "20"); // tops up one you have, with at most one signature
await getTestBalances(wallet.address); // { exists, acceptsUsdc, usdc }
```

Use `"0"` for a wallet that only needs to receive, such as a studio's.

## Errors

| Class | Means | Has |
|---|---|---|
| `EscrowContractError` | The contract refused | `code`, `reason`, and a `message` you can show |
| `UsdcError` | The USDC contract refused, for example for too little money | `code`, `reason`, `message` |
| `TransactionPendingError` | Sent, but the result isn't known yet | `txHash` |

[Errors](/docs/errors) lists every code.

## The rest of the package

`@grantis-stellar/sdk` also has clients for [our HTTP API](/docs/api), under `/merchant`, `/settlement` and `/user`. They cover older orders and [the experiments](/docs/experiments). You don't need them for escrow.
