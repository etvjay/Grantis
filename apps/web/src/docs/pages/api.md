---
title: HTTP API
summary: The Grantis web service, what it's for, and when you don't need it.
---
> [!NOTE]
> Escrow doesn't need this API. Paying, approving, refunding and checking passes all talk to the contracts directly, through the [SDK](/docs/sdk). If this service went down, escrow would carry on.

The API holds the list of studios, the older test orders that settled without escrow, and the keys that sign [receipts](/docs/signed-receipts).

**Base URL**

```text
https://br-raspy-firefly-bo6ef3rf-api.compute.c-11.us-east-2.aws.neon.tech
```

## Open to everyone

| Method and path | What it does |
|---|---|
| `GET /health` | Says whether the service is running |
| `GET /v1/merchants` | Lists studios and their payout details |
| `GET /v1/routes` | Lists the chains the older flow supports |
| `GET /v1/orders/:id` | Reads one order, such as `ord_c15d545bb494` |
| `GET /v1/escrow-receipts/:id` | Reads an escrow order from Stellar and signs what it saw |
| `POST /v1/gasless/stellar` | Pays the network fee for a buyer's signed transaction |
| `POST /v1/gasless/refund` | Delivers a refund on the chain it was paid from |
| `POST /v1/gasless/pay` | Sends a payment its buyer signed on another chain, and pays the gas |
| `POST /v1/gasless/open` | Brings a payment from another chain into its order |
| `GET /v1/gasless` | Shows the wallets that pay for these, and the chains they can cover |
| `GET /v1/orders/:id/attestation` | Reads the signed receipt of an older order |
| `GET /v1/access/:wallet` | Reads an older pass on Avalanche Fuji |
| `POST /v1/attestations/verify` | Checks the signed receipt of an older order |

### Read an order

```bash
API=https://br-raspy-firefly-bo6ef3rf-api.compute.c-11.us-east-2.aws.neon.tech
curl "$API/v1/orders/ord_c15d545bb494"
```

You get `200` with an `order`. Its `payment` and `grant` sections are separate, because being paid and being let in are separate facts.

### Get a signed receipt

```bash
curl "$API/v1/escrow-receipts/esc_0f23d842ada7312fc1c0d7fe1826eae11ba3685526658c068a97851ae292ff3e"
```

The ID is the last part of any receipt link that starts with `esc_` or `xesc_`. You get a `receipt` with its `facts` and two signatures. [Signed receipts](/docs/signed-receipts) explains how to check it.

### Have a refund delivered

```bash
curl -X POST "$API/v1/gasless/refund" -H 'content-type: application/json' -d '{"order":"P0ZB3BME"}'
```

You get a `state`: `waiting` until Circle has signed the transfer, `sent` with a `txHash`, then `delivered`. Before paying for gas, the server checks that the money goes to the wallet that paid, on the same chain, in full. It couldn't change that anyway. [How gasless works](/docs/studio-sdk#pay-no-gas).

### Read an older pass

```bash
curl "$API/v1/access/0x000000000000000000000000000000000000dead"
```

```json
{
  "wallet": "0x000000000000000000000000000000000000dead",
  "active": false,
  "expiresAt": null,
  "checkedBlock": 63656388,
  "source": "avalanche-fuji-direct"
}
```

If Avalanche can't be reached, you get `503` with `access_unavailable`. It never answers `false` to mean "I don't know".

## For the operator

These need an operator token in an `Authorization: Bearer` header. Without it, they answer `401`.

| Method and path | What it does |
|---|---|
| `GET /v1/orders` | Lists orders |
| `POST /v1/merchants` | Adds or updates a studio |
| `POST /v1/orders/:id/approval-challenge` | Prepares an approval for an older order |
| `POST /v1/orders/:id/approval-tx` | Records that it was approved |

## Errors

Errors are JSON, with an `error` code.

| Status | Code | What to do |
|---|---|---|
| 400 | `invalid_wallet_address`, `invalid_buyer_wallet` | Check the address |
| 400 | `unsupported_route` | Use a chain from `/v1/routes` |
| 400 | `invalid_receipt_id` | Send the whole ID, starting with `esc_` or `xesc_` |
| 401 | `unauthorized_operator` | Send a valid operator token |
| 404 | `order_not_found`, `merchant_not_found` | Check the ID or the name |
| 409 | `order_not_paid` | Wait for the payment before approving |
| 422 | `not_a_usdc_order` | This order was paid in another token, so we don't sign it |
| 503 | `access_unavailable`, `stellar_unavailable` | Try again. Don't treat it as "no" |
