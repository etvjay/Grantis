---
title: Sell a place
summary: Share a link, see who has paid, and decide who gets in. No code.
time: ~5 min
---
This page is for the studio: whoever is running the workshop, cohort or community.

## What you need

A Stellar wallet, such as the [Varial extension](https://varialwallet.com), set to the test network. To try it first, the app can make you a test wallet. The wallet is your identity here. Orders are addressed to it, and payments land in it.

It must have USDC added before it can be paid. Your orders page offers to do that for you.

## Share your checkout

Open [your orders](/app), connect your wallet and choose **Copy checkout link**. To start with, it ends in your wallet address. [Claim a name](/docs/names) and it becomes something like this:

```text
https://usegrantis.vercel.app/@maya
```

Every order costs 10 test USDC for a 30-day pass. Setting your own price isn't in the website yet, but [the SDK](/docs/sdk) takes any amount.

## Answer an order

New orders appear under **Waiting for you**, usually within 20 seconds. The buyer's money is already in escrow at this point, so you never have to chase it.

| You choose | What the buyer gets | What you get |
|---|---|---|
| **Approve** | A 30-day pass, starting now | The full 10 USDC, in the same transaction |
| **Decline** | The full amount back | Nothing |
| Nothing, for 24 hours | The full amount back, once anyone sends it | Nothing |

Approving and declining both need a signature in your wallet, and neither can be undone.

> [!WARNING]
> After 24 hours an order can only be refunded, even if you'd like to approve it. The buyer would have to pay again.

## Let people in

A pass is a record on the network. It doesn't unlock your site by itself. Your site, or whoever is on the door, has to [check it](/docs/check-a-pass).

For something small, open the buyer's receipt link and look at the **Access** row. The receipt reads the network live, so a screenshot isn't proof but the page is.

## Questions studios ask

**Can I give the money back after approving?** Not through Grantis. Approval ends the order. You'd send it from your own wallet.

**Can someone else approve for me?** Orders paid from Stellar can also be answered by the Grantis operator, a wallet set when that contract was deployed. Orders paid from another chain can't: only your wallet can answer those. [Who can do what](/docs/how-it-works#who-can-do-what) has the details.

**What does it cost me?** A network fee of a fraction of a cent, in test XLM.
