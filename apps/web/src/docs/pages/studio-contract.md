---
title: Studio contract
summary: What GrantisStudio stores, every function it has, and who can call each one.
---
One contract runs every studio. It has no owner, takes no fee and can't be changed, so the rules below are the rules for everyone, including us.

- **Address:** [`CD2DWMOJE7TRJZ6UUEIUX4O425H7EHUBL7QMBEVDJTMOAOXB65WT3FFO`](https://stellar.expert/explorer/testnet/contract/CD2DWMOJE7TRJZ6UUEIUX4O425H7EHUBL7QMBEVDJTMOAOXB65WT3FFO) on Stellar testnet
- **Code:** [`contracts/stellar-studio`](https://github.com/etvjay/Grantis/tree/main/contracts/stellar-studio), in Rust
- **Tests:** 38, covering every rule on this page

## Running a studio

| Function | Who signs | What it does |
|---|---|---|
| `save_studio` | The owner | Opens a studio or changes its page. Takes the name if it's free |
| `save_pass` | The studio | Creates a pass, or saves a new version of one |
| `set_on_sale` | The studio | Stops or restarts selling a pass |
| `save_member` | The studio | Adds someone to the team, or changes what they can do |
| `remove_member` | The studio, or the member | Takes someone off the team |
| `give` | The studio | Gives a pass without a payment |
| `cancel` | The studio | Ends an approved pass and pays everything back from the studio's wallet |

## Orders

| Function | Who signs | What it does |
|---|---|---|
| `buy` | The payer | Pays from a Stellar wallet and holds the money |
| `open` | Anyone | Receives a payment from another chain that Circle has signed |
| `approve` | The studio, or a helper | Pays everyone and starts the pass |
| `decline` | The studio, or a helper | Sends the money back |
| `refund` | Anyone | Sends the money back once time has run out, or too few people joined |
| `check_in` | The studio, or the door | Records an entry, if the code is fresh and from the holder's device |

`buy` takes the version of the pass the buyer saw. If the studio has changed it since, the payment is refused.

`open` never leaves money stuck. A payment that can't become an order, because the pass sold out, changed, closed or wasn't paid in full, goes straight back to the chain it came from.

## Sponsors and people

| Function | Who signs | What it does |
|---|---|---|
| `sponsor` | The sponsor | Sets money aside to cover part of a pass |
| `take_back_sponsorship` | The sponsor | Returns whatever isn't set aside for an order |
| `save_person` | The person | Creates an ID, or changes its name and device |
| `set_entry_key` | The person, or a linked Stellar wallet | Moves entry codes to another device |
| `link_evm` | The person | Links an Ethereum-style wallet that signed a message |
| `invite_wallet`, `accept_invite` | Each side once | Links another Stellar wallet |
| `unlink` | The person, or that wallet | Takes a wallet off an ID |

## Limits

| | |
|---|---|
| Time to answer | 24 hours. For a class that needs enough people, 24 hours after the last day to join |
| Length of a pass | 1 to 90 days |
| How far ahead a date can be | 60 days |
| People with a cut of one pass | 5 |
| People on a team | 50 |
| Wallets on an ID | 20 |
| An entry code | Good for 2 minutes, and once |
| Coming early | Up to 12 hours before a class starts |

## Payments from other chains

They arrive through Circle's CCTP, [the same way as for plain escrow](/docs/cross-chain). The burn carries 42 bytes that say what it's for:

| Bytes | What |
|---|---|
| 1 | Format version, `2` |
| 4 | Pass number |
| 4 | Version of the pass the buyer saw |
| 1 | Who gets the pass: `0` the paying wallet, `1` a Stellar account |
| 32 | That Stellar account, or zeros |

## Storage

Stellar charges rent for stored data, paid by whoever writes it. Records are kept for 45 days after they were last used, and an approved order for a week longer than its pass. After that Stellar archives them. They're not lost, and using one brings it back, but lists in the app won't show it until then.

Keeping the contract's own code alive is a separate function, `keep_contract`, so that bill never lands inside someone's purchase.

## When it says no

| Code | Name | Why |
|---|---|---|
| 1, 2 | `BadName`, `NameTaken` | The name can't be used, or someone has it |
| 3, 6, 7 | `BadText`, `BadTerms`, `BadShares` | Something about the pass can't work |
| 4, 5, 12, 19, 24 | `NoStudio`, `NoPass`, `NoOrder`, `NoMember`, `NoId` | It doesn't exist |
| 8, 9, 11 | `NotOnSale`, `SoldOut`, `JoiningClosed` | It can't be bought right now |
| 10 | `TermsChanged` | The studio changed the pass since the buyer looked |
| 13 | `OrderClosed` | Already approved or refunded |
| 14, 15 | `PastDeadline`, `BeforeDeadline` | Too late to approve, or too early to send back |
| 16 | `TooFewPeople` | The class doesn't have enough people yet |
| 17, 18, 35 | `NotAllowed`, `DailyLimit`, `TeamFull` | This wallet can't do that, or not any more today |
| 20 to 23 | `BadSponsorship`, `AlreadySponsored`, `NoSponsorMoney`, `AlreadyHelped` | Something about the sponsorship |
| 25 to 27 | `BadSignature`, `NotInvited`, `TooManyWallets` | The wallet can't be linked |
| 28 to 32 | `NotApproved`, `PassExpired`, `NotStarted`, `NoVisitsLeft`, `OldCode` | They can't come in |
| 33, 34 | `NotAPayment`, `NothingReceived` | The message isn't a payment to this contract |
