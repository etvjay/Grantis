---
title: Test evidence
summary: Real transactions behind the claims in these docs, for anyone who'd rather check than believe us.
---
Everything here happened on public test networks. Open any link to see it on an explorer that has nothing to do with us.

## Approved, paid from Stellar

| Step | Transaction |
|---|---|
| 10 USDC goes into escrow | [`fa7a9fbe…b073`](https://stellar.expert/explorer/testnet/tx/fa7a9fbe9b676d1bf9d349056997df344df2b7888981d01b4a53bffd7821b073) |
| The studio is paid and a pass starts | [`8f37015e…ff4a`](https://stellar.expert/explorer/testnet/tx/8f37015e9ad8c8f2c6f0fe43a772b6900e3c6b22a9078e67e6f79aa53c97ff4a) |

[Open the receipt](/r/esc_0f23d842ada7312fc1c0d7fe1826eae11ba3685526658c068a97851ae292ff3e)

## Declined, paid from Stellar

| Step | Transaction |
|---|---|
| 10 USDC goes into escrow | [`9edb5a55…881c`](https://stellar.expert/explorer/testnet/tx/9edb5a554589ebd2ebb47d4b14d0f180ea393a3e7354152a0b777a617e74881c) |
| The full 10 USDC goes back | [`2a6dcbee…28cc`](https://stellar.expert/explorer/testnet/tx/2a6dcbee7b5314a14f3f2ef27ecfb68f16becdc4619176a77a49b1d140ed28cc) |

[Open the receipt](/r/esc_de556577c355182427eb2cbd71456e4f8af8d4abbd345405e6f769fc578387f6)

## Approved, paid from Base

The orders from Base used test wallets that we control for both sides.

| Step | Transaction |
|---|---|
| USDC leaves a wallet on Base Sepolia | [`0xfb44fbb5…d4ce`](https://sepolia.basescan.org/tx/0xfb44fbb57aa3059e8a778372163dc050d970fe48b2998678c451175ded75d4ce) |
| It arrives in escrow on Stellar | [`7e4c9551…39dd`](https://stellar.expert/explorer/testnet/tx/7e4c95517f2f21e5ece984e9b416e7a5c1d83a02b0d0299a7b46271b05c839dd) |
| The studio is paid and a pass starts | [`2f03b8f4…41e2`](https://stellar.expert/explorer/testnet/tx/2f03b8f42c2e8c52092b5069a6cdc4313911454b8ec48c91f7ce5566de9941e2) |

[Open the receipt](/r/xesc_85b4f5618e9ffe89c2609f46c65ff48b303b5c4931bd9b9328be70750b55bb65)

## Declined, paid from Base

| Step | Transaction |
|---|---|
| USDC leaves a wallet on Base Sepolia | [`0x734877ba…50d3`](https://sepolia.basescan.org/tx/0x734877baf068fe69423f53502018025707610d7f4f2aecba7bb1475ce2df50d3) |
| It arrives in escrow on Stellar | [`9e1da2e5…ce88`](https://stellar.expert/explorer/testnet/tx/9e1da2e5a47d1a4a459c14ae8fede144567fae0a28fa1d0a861f623d6357ce88) |
| The studio declines, and it leaves Stellar | [`de5dc6b9…d342`](https://stellar.expert/explorer/testnet/tx/de5dc6b949526f834bcbf8ae2f8b46b96c4a7cac0c573d89dbfab817b490d342) |
| It's back in the same wallet on Base | [`0x045c45db…ff90`](https://sepolia.basescan.org/tx/0x045c45db1fe81dc5cb85c0a2b56199baaae3f1f6ebb692170144c659bb8cff90) |

[Open the receipt](/r/xesc_af91776853bb2d1c820a85729f9aec4b23866942c2d116f4820942d2dede612a)

## Check it yourself

You can read any of these orders without trusting this website.

```ts run=order
import { createEscrowClient } from "@grantis-stellar/sdk/escrow";

await createEscrowClient().getOrder("0f23d842ada7312fc1c0d7fe1826eae11ba3685526658c068a97851ae292ff3e");
```

The code has tests too. From a copy of [the repository](https://github.com/etvjay/Grantis):

```bash
pnpm install
pnpm test:all

cd contracts/stellar-crosschain-escrow && cargo test
```

## Earlier records

Older test runs, including the experiments, are written up in the repository's [`docs` folder](https://github.com/etvjay/Grantis/tree/main/docs). They're records of what happened on a day, not instructions.
