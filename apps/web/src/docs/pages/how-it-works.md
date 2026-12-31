---
title: How an order works
summary: One payment, three possible endings, and who is allowed to cause each one.
---
## In short

A buyer's payment goes into a contract, not to the studio. The contract lets go of it in only two ways: to the studio, together with a pass for the buyer, or back to the buyer.

```diagram order
The buyer pays 10 USDC and it's held in escrow, with no pass yet. If the studio says yes, the studio is paid and the pass starts. If the studio says no, or 24 hours go by, the buyer gets the full amount back and there's no pass.
```

## Key facts

- **Paying isn't being let in.** An order has a payment and an access decision, and they're recorded separately.
- **Approval does two things at once.** The studio is paid and the pass starts in one transaction. If either part fails, neither happens.
- **An order ends once.** After it's approved or refunded, nothing can change it.
- **The deadline is on the network's clock.** The contract compares it with Stellar's own time, not anyone's computer.
- **Saying nothing is an answer too.** After the deadline the studio can no longer approve, and anyone can send the money back.

## Who can do what

There are two escrow contracts: one for buyers who pay from Stellar, and one for buyers who pay from other chains.

| Action | Paid from Stellar | Paid from another chain |
|---|---|---|
| Approve | The studio, or the Grantis operator | Only the studio |
| Decline | The studio, or the Grantis operator | Only the studio |
| Refund after the deadline | Anyone | Anyone |
| Choose where a refund goes | Nobody. It's fixed when the buyer pays | Nobody. It's the wallet that paid |
| Change or pause the contract | Nobody | Nobody |

> [!WARNING]
> The operator is a single wallet named when the Stellar contract was deployed. It can approve or decline a held order, so you're trusting it not to misuse that. It can't send money anywhere except the studio or the buyer. The cross-chain contract, which is newer, has no operator at all.

## What can't happen

- The studio can't take the money without the pass starting.
- A pass can't start without the studio being paid.
- An order can't be approved after its deadline, or refunded after approval.
- One buyer's refund can't use another buyer's money.

Each of these has a test in the contract's code. [The escrow contract](/docs/escrow-contract) links to them.

## Why not plain escrow?

Ordinary escrow answers one question: where does the money go? Selling a place has two: where does the money go, and who gets in?

If those are answered in different systems, they can disagree. Someone is charged but locked out, or let in after a refund. Here one signature answers both, so there's never a moment when they don't match.

## A worked example

| Time | What happens | Payment | Access |
|---|---|---|---|
| Mon 10:00 | Maya pays 10 USDC | Held in escrow | None |
| Mon 14:30 | The studio approves | Paid to the studio | Active until 30 days later |
| Day 30, 14:30 | The pass runs out | Paid to the studio | Ended |

If the studio had been silent, then from Tuesday 10:00 anyone could have sent Maya her 10 USDC.
