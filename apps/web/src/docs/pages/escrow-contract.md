---
title: Escrow contract
summary: Reference for GrantisEscrowRouter, the contract that holds payments made from Stellar wallets.
---
> [!NOTE]
> This is about **plain escrow**: hold a payment, then approve or refund it. The app runs on [the studio contract](/docs/studio-contract), which adds passes, teams, IDs and the door. Use that one unless you want the smaller thing.

**Contract:** [`CBYOGABKOR7V7WRWGMGW2K5LETW2YAIXLVMDR75JZYTIH3LT355MFYI6`](https://stellar.expert/explorer/testnet/contract/CBYOGABKOR7V7WRWGMGW2K5LETW2YAIXLVMDR75JZYTIH3LT355MFYI6) on Stellar testnet

**Source:** [`contracts/stellar-escrow-router/src/lib.rs`](https://github.com/etvjay/Grantis/blob/main/contracts/stellar-escrow-router/src/lib.rs), with its tests in the same file

## Functions that change something

| Function | Who must sign | What it does | Returns |
|---|---|---|---|
| `open_order` | The payer | Moves the payment into the contract and records the order | Nothing |
| `approve_order` | The studio or the operator | Pays the studio and starts or extends the pass | When the pass ends |
| `decline_order` | The studio or the operator | Sends the full amount to the refund address | The amount |
| `refund_expired` | Nobody in particular | The same, once the deadline has passed | The amount |

### `open_order`

```rust
fn open_order(
    order_key: BytesN<32>,      // names the order. Must be new
    token: Address,             // the USDC contract
    payer: Address,             // signs, and pays
    refund_address: Address,    // where the money goes if it isn't approved
    beneficiary: Address,       // who gets the pass
    studio: Address,            // who answers, and is paid
    instructor: Address,        // can take a share of the payment
    amount: i128,               // seven decimals
    instructor_share: i128,     // 0 for no split
    approval_deadline: u64,     // Unix seconds, in the future
    settlement_ref: BytesN<32>, // free for your own reference
)
```

The contract accepts any token and any deadline. When you read an order someone else opened, check that `token` is USDC and that `amount` is your price. Our receipt page does.

The split with an instructor works in the contract, but the SDK doesn't use it.

### `approve_order`

```rust
fn approve_order(order_key: BytesN<32>, caller: Address, duration_seconds: u64) -> u64
```

`duration_seconds` is between 1 and 2,592,000, which is 30 days. If the wallet already has time left, the new time is added to it.

## Functions that only read

| Function | Returns |
|---|---|
| `get_order(order_key)` | The order, or nothing |
| `get_pass(wallet)` | `active` and `expires_at` |
| `get_total_escrowed(token)` | Everything held for undecided orders |
| `get_operator()` | The operator's address |

## Events

| Event | Topics | Data |
|---|---|---|
| `order_escrowed` | `order_key`, `studio` | `refund_address`, `beneficiary`, `amount`, `instructor_share`, `approval_deadline` |
| `order_approved` | `order_key`, `beneficiary` | `studio_payout`, `instructor_payout`, `expires_at` |
| `order_refunded` | `order_key`, `refund_address` | `amount`, `reason`: 1 for declined, 2 for expired |

## Errors

| Code | Name | What it means |
|---|---|---|
| 1 | `AlreadyInitialized` | The contract was already set up |
| 2 | `NotInitialized` | It hasn't been set up |
| 3 | `OrderNotFound` | No order has this key |
| 4 | `OrderAlreadyExists` | This key was used before |
| 5 | `InvalidAmount` | The amount must be more than zero |
| 6 | `InvalidSplit` | The instructor's share is more than the amount |
| 7 | `OrderNotEscrowed` | The order has already ended |
| 8 | `BeforeDeadline` | The studio still has time |
| 9 | `PastDeadline` | Too late to approve. It can only be refunded |
| 10 | `InvalidDeadline` | The deadline must be in the future |
| 11 | `InvalidDuration` | The pass length is out of range |
| 12 | `ArithmeticOverflow` | A number was too large |
| 13 | `Unauthorized` | The caller isn't the studio or the operator |

## Things to know

- There is no function to upgrade or pause the contract.
- The operator was set once, when the contract was set up, and can't be changed.
- Passes belong to a wallet, not to a wallet and a studio.
