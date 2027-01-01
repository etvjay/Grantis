---
title: How cross-chain payments work
summary: How USDC gets from the buyer's chain into escrow on Stellar, and how it gets back.
---
## In short

USDC exists on many chains, and Circle can move it between them by destroying it on one and creating it on another. Grantis uses that both ways: once to bring a payment into escrow, and again if it has to go back.

```diagram crosschain
The buyer's USDC is burned on their chain, naming the escrow contract and the studio. Circle signs a statement that it happened. The contract on Stellar receives the same amount and holds it. If the studio approves, it's paid and the pass starts. If not, the contract burns the money, Circle signs again, and it's created back in the buyer's wallet on the original chain.
```

This is Circle's Cross-Chain Transfer Protocol, version 2, usually called CCTP. There's no bridge holding a pool of money, and no wrapped tokens.

> [!NOTE]
> This describes plain escrow. The [studio contract](/docs/studio-contract#payments-from-other-chains) moves money in exactly the same way. It carries different details: which pass it's for, and who should hold it.

## The way in

1. **The buyer burns USDC on their chain.** The transaction names our escrow contract as the only one allowed to receive it. It also carries 66 bytes that say which studio it's for.
2. **Circle signs.** Its service watches both chains and signs a statement, called an attestation, once the burn is safe to rely on.
3. **Someone delivers it.** Anyone can hand the signed statement to our contract. Our website does it for the buyer, using a throwaway wallet that only pays the fee.
4. **The contract holds the money.** Circle's contract checks the signature and creates the USDC. Our contract measures what arrived, opens the order and starts the 24-hour clock.

The clock starts when the money reaches Stellar, so a slow transfer never eats into the studio's time.

## The way back

1. The studio declines, or the deadline passes and anyone asks for the refund.
2. Our contract burns the money, addressed to the wallet and chain the payment came from. Both were recorded when it arrived, and nobody can change them.
3. Circle signs, usually within seconds.
4. Anyone delivers it on the buyer's chain, and the USDC appears in the buyer's wallet.

Step 4 needs a transaction on the buyer's chain, so somebody pays a small network fee there. For orders at a studio, Grantis does it. On plain escrow, or if our server can't, the receipt shows a **Collect** button and anyone can press it. Whoever does, the money can only land in the wallet that paid.

## What you're trusting

- **Circle.** It issues USDC and signs every transfer. If Circle paused its service, payments and refunds would wait until it came back. The money would stay in our contract meanwhile.
- **Our contract.** It has no owner, no operator and no way to be upgraded. The studio is the only one who can approve or decline. It hasn't been audited.
- **Not our website.** If it disappeared, the same steps could be done with the SDK or directly against the contract.

## What happens to a mistake

A payment that arrives without a readable studio can never be approved. So the contract sends it straight back, instead of leaving it stuck.

If a buyer reuses the same salt for two payments, both are kept, as two separate orders.

## Limits

| Limit | Value | Where it's set |
|---|---|---|
| Time to answer | 24 hours from arrival | `APPROVAL_WINDOW_SECONDS` in the contract |
| Length of a pass | 30 days | `PASS_SECONDS` in the contract |
| Smallest amount | 0.000001 USDC | USDC has six decimals on these chains |
| Chains | Avalanche Fuji, Base Sepolia, Ethereum Sepolia | `SOURCE_CHAINS` in the SDK |

Those are the three chains the SDK and website support. We've run full orders from Base Sepolia only.

> [!WARNING]
> A refund goes to whatever address called Circle's contract. For an ordinary wallet, that's the buyer. Don't pay through another contract that calls Circle for you, or from a chain that isn't listed here, such as Solana. The refund could land somewhere the buyer can't reach.
