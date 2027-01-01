---
title: Experiments
summary: Things we built to see if they'd work, which of them grew up, and which the app still doesn't use.
---
You can skip this page and miss nothing about how Grantis works.

## Ones that grew up

Earlier versions did these in separate contracts, where only a single Grantis key could set anything up. [The studio contract](/docs/studio-contract) does them for everyone.

| Experiment | What it became |
|---|---|
| Splitting a payment with an instructor | [Cuts on each pass](/docs/team#give-someone-a-cut) |
| Spending rules with a daily cap | [Helpers with a daily limit](/docs/team#limits-on-people-who-approve-for-you) |
| Workshops that run or refund | [Classes that need enough people](/docs/classes#classes-that-need-enough-people) |
| A seat paid for by two people | [Sponsored places](/docs/classes#sponsored-places) |
| Receipts quantum computers can't forge | [Signed receipts](/docs/signed-receipts), on every order |

## Checking a quantum-resistant signature on Stellar

Every [signed receipt](/docs/signed-receipts) carries a signature designed to resist quantum computers, and your browser checks it. Checking it on Stellar itself is still an experiment, in the `GrantisPqAttestor` contract. It confirms a signature is good, but not that the key belongs to Grantis, so a record there proves nothing on its own. [See the test transaction](https://stellar.expert/explorer/testnet/tx/9ea2ffe93c15844f28e635ea2a5ad95015b724b84d0e15571607e3caf3aec1eb).

## Proving you qualify without saying who you are

A sponsor might pay for places for people on a list, such as scholarship students. With a zero-knowledge proof, someone can show they're on the list without revealing which entry is theirs. Each proof works once.

The `GrantisSponsoredSeatZk` contract checks these on Stellar. [See an accepted proof](https://stellar.expert/explorer/testnet/tx/f76bb22a5bd70d8bfaf3ad73baaac6f9ddf275dc8ff88470e6031e5581bd91f4). Using the same proof twice is refused, and so is one made for a different list. In the app, the studio still judges who should have a sponsored place.

## Passes on other chains

An earlier design approved on Stellar and issued the pass on Avalanche, by sending a message through Axelar. [See one being sent](https://stellar.expert/explorer/testnet/tx/207cac90505c69e2ae6788f86294504d1d8f34caa616dfa3ce53846988b27b00).

It worked, but the payment and the pass were in different places, so they could briefly disagree. In that version, money from other chains also went straight to the studio, so there was nothing to refund.

## Where to find them

The contracts are in [the repository](https://github.com/etvjay/Grantis/tree/main/contracts), and their addresses are [listed here](/docs/addresses#everything-else).
