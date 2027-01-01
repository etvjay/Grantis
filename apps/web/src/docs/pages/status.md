---
title: What's live and what isn't
summary: An honest list of what works, what's new, what's missing, and what you'd be trusting.
---
Last updated January 1, 2027.

## Working on test networks

| What | How we know |
|---|---|
| Open a studio, sell a pass, approve, decline | [Real orders you can open](/docs/evidence) |
| Pay a team their cut with the approval | [A real order](/r/NCYWFGDS) that paid an instructor 3 of 10 USDC |
| Helpers with a daily limit | [A real order](/r/T0BB4CD9) approved by one |
| Sponsored places | [A real order](/r/W84VA4K9), declined, where each side got its part back |
| Entry codes and the door | [A recorded entry](https://stellar.expert/explorer/testnet/tx/5d8f706c8bad157ba61cb29a01e933c16acd5b17dc57e9b6498d533e269a8026) |
| Pay from Base, approve, or get it back there | [Approved](/r/8MFCFMG4) and [returned](/r/P0ZB3BME) |
| The same from Ethereum Sepolia | [Approved](/r/DQJFVJ1Z) and [returned](/r/8Q0RGMPC) |
| Classes that need enough people | Tested in the contract's code, and holding real orders at [Northstar](/@northstar) |
| Refunds after 24 hours of silence | Tested in the contract's code. We haven't waited out a real day |
| Signed receipts | [Check one yourself](/docs/signed-receipts#check-one-in-your-browser) |

## New, so use it with care

- **The studio contract** went live on January 1, 2027, and everything above runs on it.
- **Payments from Avalanche Fuji** use the same code as Base and Ethereum, but we haven't run a full order from there on this contract.
- **Collecting a refund on another chain** takes one transaction there. It isn't automatic.
- **Email sign-in** has had the least testing.

## Not done

- **No security audit.** Nobody outside the project has reviewed the contracts.
- **No main network.** There's nothing here for real money.
- **No way for a buyer to cancel** while the studio is deciding.
- **No messages.** Nobody gets an email when an order arrives or is answered.
- **No directory of studios.** Anyone can open one, so a public list would need someone to look after it.
- **The zero-knowledge proof** of who qualifies for a sponsored place is still [an experiment](/docs/experiments).

## What you'd be trusting

| Who | With what |
|---|---|
| The contract's code | Holding the money and keeping to the rules. It can't be changed, and it has no owner |
| The studio | Judging who gets in, and turning up |
| Circle | USDC itself, and signing transfers between chains |
| Our website | Showing you the truth. You can check it against an explorer at any time |

## Known limits

- Stellar resets its test network [two to four times a year](https://developers.stellar.org/docs/networks). A reset erases every wallet, contract and order on it. After one, we'd have to deploy again, and the addresses here would change.
- Records that nobody has used for 45 days are archived, and lists in the app leave them out. [More on storage](/docs/studio-contract#storage).
- Everything is public. Anyone can see which wallet paid which studio. [What's public](/docs/privacy) has the details.
- The website delivers payments from other chains, and overdue refunds, using a throwaway test wallet in the visitor's browser. On a main network, a server would do that job.

## Found a problem?

[Open an issue on GitHub](https://github.com/etvjay/Grantis/issues). If it could put someone's money at risk, say only that you've found a security problem and ask for a private way to share it.
