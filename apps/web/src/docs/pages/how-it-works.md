---
title: How an order works
summary: One payment, three possible endings, and who is allowed to cause each one.
---
## In short

A buyer's payment goes into a contract, not to the studio. The contract lets go of it in only two ways: to the studio and its team, together with a pass for the buyer, or back to whoever paid.

```diagram order
The buyer pays and the money is held, with no pass yet. If the studio says yes, the studio and its team are paid and the pass starts. If the studio says no, or 24 hours go by, the buyer gets the full amount back and there's no pass.
```

## Key facts

- **Paying isn't being let in.** An order has a payment and an access decision, and they're recorded separately.
- **A yes does everything at once.** The studio is paid, each team member gets their cut and the pass starts, in one transaction. If any part can't happen, none of it does.
- **The deal can't change.** An order remembers the exact version of the pass it was bought under. If a studio changes the price while you're looking, your payment is refused instead of charged differently.
- **Places are counted by the contract.** Two people can't buy the last one.
- **The deadline is on the network's clock.** The contract compares it with Stellar's own time, not anyone's computer.
- **Saying nothing is an answer too.** After the deadline the studio can no longer approve, and anyone can send the money back.

## Who can do what

| Action | Who |
|---|---|
| Approve | The studio, or a team member it chose, up to their daily limit |
| Decline | The studio, or the same team members |
| Send money back after the deadline | Anyone |
| End a pass early | Only the studio, which pays everything back |
| Let someone in | The studio or its team, and only with a code from the holder's own device |
| Choose where a refund goes | Nobody. It's the wallet that paid |
| Change or pause the contract | Nobody. It has no owner |

## What can't happen

- The studio can't take the money without the pass starting.
- A pass the studio sells can't start without everyone being paid.
- An order can't be approved after its deadline.
- A studio can't cancel a pass and keep the money.
- One buyer's refund can't use another buyer's money, or a sponsor's.
- We can't touch anything.

Each of these has a test in [the contract's code](https://github.com/etvjay/Grantis/tree/main/contracts/stellar-studio/src/test.rs). [The studio contract](/docs/studio-contract) lists its functions.

## Why not plain escrow?

Ordinary escrow answers one question: where does the money go? Selling a place has two: where does the money go, and who gets in?

If those are answered in different systems, they can disagree. Someone is charged but locked out, or let in after a refund. Here one signature answers both, so there's never a moment when they don't match.

If you only need the first question answered, we have [plain escrow](/docs/quickstart) as well.

## A worked example

Northstar sells a 30-day cohort for 10 USDC and gives its instructor, Ada, 30%.

| Time | What happens | Payment | Access |
|---|---|---|---|
| Mon 10:00 | Maya pays 10 USDC | Held | None |
| Mon 14:30 | Northstar says yes | 7 to Northstar, 3 to Ada | Until 30 days later |
| Tue 18:00 | Ada scans Maya's code at the door | | First visit recorded |
| Day 30, 14:30 | The pass runs out | | Ended |

If Northstar had been silent, then from Tuesday 10:00 anyone could have sent Maya her 10 USDC.
