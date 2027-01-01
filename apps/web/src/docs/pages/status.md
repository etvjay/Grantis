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
| The same from Avalanche Fuji | [Approved](/r/3F68EXDQ) and [returned](/r/6M7182AH) |
| Classes that need enough people | Tested in the contract's code, and holding real orders at [Northstar](/@northstar) |
| Refunds after 24 hours of silence | Tested in the contract's code. We haven't waited out a real day |
| Pay from another chain with one signature and no gas | [Base Sepolia](/r/85RAV97Z), [Avalanche Fuji](/r/MAEABKXV), [Ethereum Sepolia](/r/VCGS1RK7) |
| No gas for buyers | [A buyer with no XLM to spare](https://stellar.expert/explorer/testnet/tx/e8dc50ce79731569410cb63dc8b9b25da929437643d5549a16ad15f2007507a8) paid, and [a refund](https://sepolia.basescan.org/tx/0x23d114f0f9c1f6a53dc192dab119cb1c5f70bf4e343167505b69d81aa61c8f0d) was delivered for them |
| Signed receipts | Check one [in your browser](/docs/signed-receipts#check-one-in-your-browser), or [have Stellar check it](/docs/signed-receipts#have-stellar-check-it) |

## New, so use it with care

- **The studio contract** went live on January 1, 2027, and everything above runs on it.
- **Gasless** is a server we run, with a wallet that has a daily limit. It pays buyers' network fees and delivers refunds to other chains. When it can't, buyers can do all of it themselves.
- **The contract was replaced** so buyers could pay with one signature. Older orders keep working, but studios opened before then have to be opened again.
- **Email sign-in** has had the least testing.

## Not done

- **No security audit.** Nobody outside the project has reviewed the contracts.
- **No main network.** There's nothing here for real money.
- **No way for a buyer to cancel** while the studio is deciding.
- **No messages.** Nobody gets an email when an order arrives or is answered.
- **No application form.** An order shows a name and a history, not answers to questions.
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
- Our server brings in payments from other chains and delivers refunds to them. If it's down, or a refund on Stellar is overdue, the website does it from a throwaway test wallet in the visitor's browser.

## Found a problem?

[Open an issue on GitHub](https://github.com/etvjay/Grantis/issues). If it could put someone's money at risk, say only that you've found a security problem and ask for a private way to share it.
