---
title: Errors
summary: What each error means, whether any money moved, and what to do next.
---
The SDK checks a transaction before it asks for a signature. So most of these appear before anything has happened, and your money is where it was.

## The one to be careful with

### `TransactionPendingError`

The transaction was sent, but the network hasn't said whether it worked. The money may have moved.

**Don't send it again.** Look up `error.txHash` on [the explorer](https://stellar.expert/explorer/testnet), or read the order by its key. A second payment would be a second order.

## Paying

| You see | What happened | What to do |
|---|---|---|
| `InsufficientBalance` | The wallet has too little USDC | Get more test USDC, then try again |
| `TrustlineMissing` | The wallet has never added USDC | Add it. **Get test USDC** in the checkout does both |
| `AccountMissing` | The wallet doesn't exist on testnet yet | Fund it with test XLM first |
| `OrderAlreadyExists` | This order key was used before | Use a new key |
| `InvalidAmount` | The amount is zero | Fix the amount |
| `InvalidDeadline` | The deadline is in the past | Check the clock on the device |

## Answering

| You see | What happened | What to do |
|---|---|---|
| `Unauthorized` | This wallet isn't the order's studio | Switch wallets |
| `OrderNotEscrowed`, `OrderClosed` | The order already ended | Reload it to see how |
| `PastDeadline` | More than 24 hours have passed | It can only be refunded now |
| `BeforeDeadline` | The studio still has time | Wait until the deadline on the receipt |
| `TrustlineMissing` | The studio's wallet can't receive USDC | Add USDC to it, then approve again |
| `OrderNotFound` | No order has this key | Leave out `esc_` or `xesc_`. Check which contract it's on |

In every one of these cases the order hasn't changed, and the money is still in escrow.

## Paying from another chain

| You see | What happened | What to do |
|---|---|---|
| `getTransfer` stays `waiting` | Circle hasn't confirmed the payment | Wait. From Base and Ethereum, `standard` payments take about 25 minutes |
| `NotAPayment` | The message isn't for this contract | Check you passed the right transaction |
| `NothingReceived` | No USDC arrived | Check the amount wasn't zero |
| An error from `open` for a payment that's already in | Someone delivered it first | Nothing. Read the order |
| The second transaction fails on the buyer's chain | The first hadn't confirmed yet | Wait for it, then send the second again |

## Codes

Contract errors have a number. Each contract counts from 1, so the same number means different things: see [the escrow contract](/docs/escrow-contract#errors) and [the cross-chain contract](/docs/cross-chain-contract#errors). In the SDK, `error.reason` gives you the name, which is safer to compare.
