---
title: Troubleshooting
summary: Fixes for the things that most often go wrong, starting from what you see.
---
## My receipt says it's still confirming

Your payment was sent and the network is catching up. Don't pay again. The page keeps checking by itself, and the link works on any device.

If you paid from Base or Ethereum and it's been more than a few minutes, open **Payment on Base Sepolia** (or your chain) on the receipt. If that transaction failed, no money moved.

## The receipt says "Can't check right now"

The page couldn't reach the network, so it won't guess. It keeps trying every few seconds. If it goes on, check [Stellar's status page](https://status.stellar.org).

## "Receipt not found"

- Check that the whole link was copied. The part after `esc_` or `xesc_` has 64 characters.
- For a new cross-chain payment, open the full link from the checkout, including everything after the `?`. The short link only works once the payment has landed.

## The checkout says my wallet needs USDC

Choose **Get test USDC**. It swaps a little free test XLM, with one signature. For Avalanche, Base and Ethereum, use [Circle's faucet](https://faucet.circle.com).

## My wallet is on the wrong network

In the Varial extension, open the network list and choose **Test Net**. Then reload the page and connect again.

## I approved, but it failed

The most common reason is that the studio's wallet has never added USDC, so it can't be paid. The [studio queue](/app/studio) offers to set it up. The order is unchanged, so approve it again afterwards.

## My order isn't in the studio queue

- The queue shows orders for the wallet you've connected. Check it's the one the buyer paid.
- It searches about the last day. For older orders, open the receipt link.
- A cross-chain order appears once its payment has landed on Stellar.

## The Collect button doesn't work

It needs a wallet on the chain you paid from, with a little of that chain's test coin for the fee. Any wallet will do. The money still goes to the one that paid.

If it says the message was already used, someone has collected it for you. Reload the receipt.

## The quickstart says "is not exported"

You have an older version of the package. Run `npm install @grantis-stellar/sdk@latest`, or use the copy [in our repository](/docs/quickstart#1-set-up).

## Something else

[Open an issue](https://github.com/etvjay/Grantis/issues) with the receipt link and what you saw. Never share a secret key or recovery phrase. Nobody helping you needs it.
