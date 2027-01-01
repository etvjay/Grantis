---
title: Experiments
summary: Things we built to see if they'd work. They're real and on test networks, but checkout doesn't use them.
---
You can skip this page and miss nothing about how Grantis sells a place.

## Receipts that quantum computers can't forge

This one grew up: every escrow order can now have a [signed receipt](/docs/signed-receipts), which carries a signature designed to resist quantum computers.

What's still an experiment is checking that signature on Stellar itself, in the `GrantisPqAttestor` contract. It confirms a signature is good, but not that the key belongs to Grantis, so a record there proves nothing on its own. [See the test transaction](https://stellar.expert/explorer/testnet/tx/9ea2ffe93c15844f28e635ea2a5ad95015b724b84d0e15571607e3caf3aec1eb).

## Proving you qualify without saying who you are

A sponsor might pay for places for people on a list, such as scholarship students. With a zero-knowledge proof, someone can show they're on the list without revealing which entry is theirs. Each proof works once.

The `GrantisSponsoredSeatZk` contract checks these on Stellar. [See an accepted proof](https://stellar.expert/explorer/testnet/tx/f76bb22a5bd70d8bfaf3ad73baaac6f9ddf275dc8ff88470e6031e5581bd91f4). Using the same proof twice is refused, and so is one made for a different list.

## Places paid for by two people

You can already [pay for someone else](/docs/buy-a-place#pay-for-someone-else). This goes further and splits the price. A student pays part, and a sponsor pays the rest. If too few people sign up, each gets their own share back. [See a cancelled test place](https://stellar.expert/explorer/testnet/tx/6711ecafd705184af1313ddbb321d0cc058047bae08de554e0d87c7070c9d91a), where both were refunded and the contract ended at zero.

## Passes on other chains

An earlier design approved on Stellar and issued the pass on Avalanche, by sending a message through Axelar. [See one being sent](https://stellar.expert/explorer/testnet/tx/207cac90505c69e2ae6788f86294504d1d8f34caa616dfa3ce53846988b27b00).

It worked, but the payment and the pass were in different places, so they could briefly disagree. In that version, money from other chains also went straight to the studio, so there was nothing to refund. The [cross-chain escrow](/docs/cross-chain) replaces it.

## Where to find them

The contracts are in [the repository](https://github.com/etvjay/Grantis/tree/main/contracts), and their addresses are [listed here](/docs/addresses#everything-else).
