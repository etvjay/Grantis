---
title: Cross-chain escrow contract
summary: Reference for GrantisCrossChainEscrow, the contract that holds payments made from other chains.
---
> [!NOTE]
> This is about **plain escrow**: hold a payment, then approve or refund it. The app runs on [the studio contract](/docs/studio-contract), which adds passes, teams, IDs and the door. Use that one unless you want the smaller thing.

**Contract:** [`CBQ6PR75SH4SOY3U3GCS5PCAKEWZMSAPLLUAS3W2GOINJQWEKLNIOWDV`](https://stellar.expert/explorer/testnet/contract/CBQ6PR75SH4SOY3U3GCS5PCAKEWZMSAPLLUAS3W2GOINJQWEKLNIOWDV) on Stellar testnet

**Source:** [`contracts/stellar-crosschain-escrow`](https://github.com/etvjay/Grantis/tree/main/contracts/stellar-crosschain-escrow), with 14 tests in `src/test.rs`

**Build:** SHA-256 `e56dcd53b84a82b9a3eac7290270a92d692754a8dd656e35d1618dd10cc4fff1`, [deployed on December 31, 2026](https://stellar.expert/explorer/testnet/tx/da5b7aaf7d33eb7c994d9d8640a7c773e9f03ef11c7bcff9e4c6f4ff32479a42)

It has no owner, no operator, no pause and no upgrade.

## Functions that change something

| Function | Who must sign | What it does | Returns |
|---|---|---|---|
| `open(message, attestation)` | Nobody in particular | Receives a payment Circle has signed, and holds it | The order's key |
| `approve(order_key)` | The studio | Pays the studio and starts the 30-day pass | When the pass ends |
| `decline(order_key)` | The studio | Burns the money back to the buyer's chain | The amount |
| `refund_expired(order_key)` | Nobody in particular | The same, once 24 hours have passed | The amount |

`open` ignores who calls it. The signed message decides the studio, the amount and the buyer.

If the message doesn't name a readable studio, `open` records the order and sends the money back in the same transaction.

## Functions that only read

| Function | Returns |
|---|---|
| `get_order(order_key)` | The order, or nothing |
| `get_pass(studio, buyer)` | `active` and `expires_at` |
| `get_total_held()` | Everything held for undecided orders |
| `get_order_key(source_domain, buyer, salt)` | The key an order will have |
| `get_config()` | The USDC and Circle contracts it uses |

`buyer` is the EVM address, padded with zeros on the left to 32 bytes.

## What a payment must say

The buyer calls `depositForBurnWithHook` on Circle's contract. Our contract needs these values.

| Field | Value |
|---|---|
| `destinationDomain` | `27`, Circle's number for Stellar |
| `mintRecipient` | The escrow contract's ID, as 32 bytes |
| `destinationCaller` | The same, so nobody else can receive it |
| `hookData` | 66 bytes, laid out below |

| Bytes | What |
|---|---|
| 0 | Version, `1` |
| 1 | `0` if the studio's address starts with G, `1` if it starts with C |
| 2 to 33 | The studio's address, decoded |
| 34 to 65 | A salt, to make the order's key unique |

> [!WARNING]
> If you build this yourself, get `mintRecipient` and `destinationCaller` exactly right. A mistake there can lock the money for good, and our contract can't help. The SDK's `preparePayment` fills them in for you.

## The order's key

The SHA-256 of three things in a row: Circle's number for the source chain (4 bytes), the buyer (32 bytes) and the salt (32 bytes). The buyer's address comes from Circle's signed message, so nobody can take someone else's key.

## Events

| Event | Topics | Data |
|---|---|---|
| `payment_held` | `order_key`, `studio` | `source_domain`, `buyer`, `amount`, `approval_deadline` |
| `payment_approved` | `order_key`, `studio` | `buyer`, `amount`, `pass_expires_at` |
| `refund_sent` | `order_key`, `studio` | `destination_domain`, `buyer`, `amount`, `reason`: 1 declined, 2 expired, 3 unreadable |

## Errors

| Code | Name | What it means |
|---|---|---|
| 1 | `NotAPayment` | The message isn't a USDC payment to this contract |
| 2 | `NothingReceived` | Circle accepted it, but no USDC arrived |
| 3 | `OrderNotFound` | No order has this key |
| 4 | `OrderClosed` | The order has already ended |
| 5 | `PastDeadline` | Too late to approve. It can only be refunded |
| 6 | `BeforeDeadline` | The studio still has time |

## Build it yourself

```bash
cd contracts/stellar-crosschain-escrow
cargo test
cargo build --target wasm32v1-none --release
sha256sum target/wasm32v1-none/release/grantis_crosschain_escrow.wasm
```

A different version of the Rust compiler can give a different hash. Ours was built with 1.100.1.
