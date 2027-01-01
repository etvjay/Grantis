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

- Check that the whole link was copied. A studio order's code has eight letters and digits. On plain escrow, the part after `esc_` or `xesc_` has 64.
- A payment from another chain gets its receipt when it lands on Stellar. Until then, use the link you were sent to after paying. It starts with `/pay/`.

## It says my wallet needs USDC

Choose **Get test USDC**. It swaps a little free test XLM, with one signature. For Avalanche, Base and Ethereum, use [Circle's faucet](https://faucet.circle.com).

## My wallet is on the wrong network

In the Varial extension, open the network list and choose **Test Net**. Then reload the page and connect again.

## I approved, but it failed

The most common reason is that the studio's wallet has never added USDC, so it can't be paid. [Your studio](/app/studio) offers to set it up. The order is unchanged, so approve it again afterwards.

## My order isn't in the list

- The list shows orders for the wallet you've connected. Check it's the one that owns the studio.
- Orders nobody has touched for 45 days are archived and left out. Their receipt links still work once someone uses them.
- An order from another chain appears once its payment has landed on Stellar.

## My entry code is refused

- **An old code**, or "screenshot". Open the pass again and let the code refresh. If it keeps happening, your phone's clock may be wrong: turn on automatic time.
- **Not from their phone.** Your codes moved to another device. Open the pass and choose **Use this device instead**.
- **Can't tell whose this is.** You paid with a wallet that isn't on [an ID](/docs/your-id) yet. Create one and link it.

## The camera won't open

Allow the camera for this site in your browser's settings, then reload. Some in-app browsers never allow it, so open the page in Safari or Chrome. You can also paste a code under **No camera?**.

## My refund hasn't arrived on my chain

It normally takes under a minute, and we deliver it for you. If we can't, the receipt shows a **Collect** button so you can do it yourself. It costs a little gas.

## The Collect button doesn't work

It needs a wallet on the chain you paid from, with a little of that chain's test coin for the fee. Any wallet will do. The money still goes to the one that paid.

If it says the message was already used, someone has collected it for you. Reload the receipt.

## The quickstart says "is not exported"

You have an older version of the package. Run `npm install @grantis-stellar/sdk@latest`, or use the copy [in our repository](/docs/quickstart#1-set-up).

## Something else

[Open an issue](https://github.com/etvjay/Grantis/issues) with the receipt link and what you saw. Never share a secret key or recovery phrase. Nobody helping you needs it.
