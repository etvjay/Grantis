---
title: Start here
summary: Grantis is a checkout for places that need a yes. The buyer's money waits in escrow until the seller says who gets in.
---
A workshop has ten seats. A cohort takes people who are ready for it. A paid community picks its members. In each one, paying shouldn't be the same as being let in.

With Grantis, the buyer's USDC goes into a contract on Stellar and stays there. The studio (that's what we call the seller) looks at the order and answers.

- **Yes:** the studio is paid and the buyer's 30-day pass starts, in the same transaction.
- **No:** the buyer gets the full amount back.
- **No answer in 24 hours:** anyone can send the money back to the buyer.

> [!NOTE]
> Everything here runs on test networks with test money. Nothing you do in these docs can cost you anything.

## What do you want to do?

```cards
See a whole order run | One short script makes two wallets, pays, approves and shows you the pass. | /docs/quickstart | First result in about 2 minutes
Try both sides in your browser | Be the buyer and the studio, with test wallets the page makes for you. No code. | /docs/try-it | About a minute, works on a phone
Sell places with a link | Share a checkout link, then approve or decline from a queue. | /docs/sell-a-place | About 5 minutes
Add it to your own app | Take the payment, answer it and check passes from your own code. | /docs/add-to-your-app | About 20 minutes
Take payment from another chain | Buyers pay from Avalanche, Base or Ethereum, and refunds go back there. | /docs/other-chains | About 20 minutes
Check who's allowed in | Ask one question before you open the door. | /docs/check-a-pass | About 5 minutes
```

## New to this?

You don't need to know much about blockchains to follow along. Three words cover most of it.

- **USDC** is a digital dollar, issued by a company called Circle. On test networks it's play money.
- **Escrow** means someone neutral holds the money until a condition is met. Here that someone is a contract: public code that nobody can talk into breaking its rules.
- **A pass** is a record that says "this wallet is allowed in until this date". Your site reads it before opening the door.

[How an order works](/docs/how-it-works) has the full picture, and the [glossary](/docs/glossary) covers the rest.

## Already know your way around?

- [Contract addresses and networks](/docs/addresses)
- [TypeScript SDK](/docs/sdk)
- [Escrow contract](/docs/escrow-contract) and [cross-chain escrow contract](/docs/cross-chain-contract)
- [What's live and what isn't](/docs/status)

## Using an AI coding agent?

Paste this into it:

```text
Read https://usegrantis.vercel.app/llms.txt, then help me add Grantis escrow to my app.
```

Every page here also has a plain Markdown version. Use "Copy page" at the top, or add `.md` to the address.
