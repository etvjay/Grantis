---
title: Start here
summary: Grantis sells places that need a yes. The buyer's money waits on Stellar until the studio says who gets in.
---
A workshop has ten seats. A cohort takes people who are ready for it. A paid community picks its members. In each one, paying shouldn't be the same as being let in.

With Grantis, the buyer's USDC goes into a contract on Stellar and stays there. The studio (that's what we call the seller) looks at the order and answers.

- **Yes:** the studio is paid, its instructors get their cut, and the buyer's pass starts, all in the same transaction.
- **No:** the buyer gets the full amount back.
- **No answer in 24 hours:** anyone can send the money back to the buyer.

Card payments have always been able to work this way: approve first, charge after. Crypto payments can't, because they can't be undone. Luma, for example, [turns approvals off for crypto tickets](https://help.luma.com/p/crypto-payments). Grantis brings them back by letting a contract hold the money in between.

> [!NOTE]
> Everything here runs on test networks with test money. Nothing you do in these docs can cost you anything.

## What do you want to do?

```cards
Try both sides in your browser | Open a studio, buy from yourself, say yes, and scan yourself in at the door. No code. | /docs/try-it | About two minutes, works on a phone
Run a studio | Create passes, share one link and answer the people who ask. | /docs/sell-a-place | About 5 minutes
Pay your team | Give an instructor a cut, or let someone approve for you. | /docs/team | About 3 minutes
Run the door | Scan a phone and get a straight answer. | /docs/door | About 2 minutes
Buy a place | What happens to your money, and how to get it back. | /docs/buy-a-place | About 3 minutes
Build on it | The same studio, from your own code. | /docs/studio-sdk | About 10 minutes
```

## New to this?

You don't need to know much about blockchains to follow along. Three words cover most of it.

- **USDC** is a digital dollar, issued by a company called Circle. On test networks it's play money.
- **A contract** is public code that holds the money and follows its own rules. Nobody can talk it into breaking them, including us.
- **A pass** is a record that says "this person is allowed in until this date". The door reads it, and so can your website.

[How an order works](/docs/how-it-works) has the full picture, and the [glossary](/docs/glossary) covers the rest.

## Already know your way around?

- [Contract addresses and networks](/docs/addresses)
- [The studio contract](/docs/studio-contract) and [its SDK](/docs/studio-sdk)
- [Plain escrow](/docs/quickstart), if all you need is hold, approve and refund
- [What's live and what isn't](/docs/status)

## Using an AI coding agent?

Paste this into it:

```text
Read https://usegrantis.vercel.app/llms.txt, then help me add Grantis to my app.
```

Every page here also has a plain Markdown version. Use "Copy page" at the top, or add `.md` to the address.
