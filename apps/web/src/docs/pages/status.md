---
title: What's live and what isn't
summary: An honest list of what works, what's new, what's missing, and what you'd be trusting.
---
Last updated December 31, 2026.

## Working on test networks

| What | How we know |
|---|---|
| Pay from Stellar, approve, decline | [Real orders you can open](/docs/evidence) |
| Refund after 24 hours of silence | Tested in the contract's code |
| Sign receipts for escrow orders | [Check one yourself](/docs/signed-receipts#check-one-in-your-browser) |
| Pay from Base Sepolia, then approve | [A real order you can open](/r/xesc_85b4f5618e9ffe89c2609f46c65ff48b303b5c4931bd9b9328be70750b55bb65) |
| Pay from Base Sepolia, get refunded there | [A real order you can open](/r/xesc_af91776853bb2d1c820a85729f9aec4b23866942c2d116f4820942d2dede612a) |
| Be a test studio with any wallet, or one the page makes for you | [Try it](/docs/try-it) |
| Claim a name such as /@maya | [How](/docs/names) |
| Pay for someone else | [How](/docs/buy-a-place#pay-for-someone-else) |
| The SDK | Every example in these docs is type-checked against it |

## New, so use it with care

- **Payments from other chains** went live on December 31, 2026. Full orders have run from Base Sepolia. Avalanche Fuji and Ethereum Sepolia use the same code, but we haven't run a full order from them.
- **Collecting a cross-chain refund** takes one transaction on the buyer's chain. It isn't automatic.

## Not done

- **No security audit.** Nobody outside the project has reviewed the contracts.
- **No main network.** There's nothing here for real money.
- **No price settings on the website.** Every order there is 10 USDC for 30 days.
- **No way for a buyer to cancel** while the studio is deciding.

## What you'd be trusting

| Who | With what |
|---|---|
| The contracts' code | Holding the money and keeping to the rules. Neither contract can be changed after it was deployed |
| The Grantis operator | For orders paid from Stellar only: a single wallet that can also approve or decline. It can't take the money |
| Circle | USDC itself, and signing cross-chain transfers |
| Our website | Showing you the truth. You can check it against an explorer at any time |

## Known limits

- Stellar resets its test network [two to four times a year](https://developers.stellar.org/docs/networks). A reset erases every wallet, contract and order on it. After one, we'd have to deploy again, and the addresses here would change.
- Passes bought from Stellar belong to a wallet, not to one studio. [Check the order too](/docs/check-a-pass#3-check-it-was-your-order).
- Everything is public. Anyone can see which wallet paid which studio. [What's public](/docs/privacy) has the details.
- The website delivers cross-chain payments using a throwaway test wallet in the visitor's browser. On a main network, a server would do that job.

## Found a problem?

[Open an issue on GitHub](https://github.com/etvjay/Grantis/issues). If it could put someone's money at risk, say only that you've found a security problem and ask for a private way to share it.
