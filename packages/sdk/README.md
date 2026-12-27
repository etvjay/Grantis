# `@grantis-stellar/sdk`

TypeScript SDK for building on top of **Grantis** (*"One link. One order. One proof."*).

## Four Entry Points

| Import | Audience | Capabilities |
| --- | --- | --- |
| `@grantis-stellar/sdk` | Full app / platform | Unified `createGrantisClient()` exposing `merchant`, `settlement`, `user`, `core`, `pqc`, and `zk` |
| `@grantis-stellar/sdk/merchant` | Business / studio backend | `@studio` handle resolution, order queue, approval challenge/tx, payout rules & daily caps, standby/reschedule/statements, ZK cohort registration |
| `@grantis-stellar/sdk/settlement` | Payments / verification | CCTP V2 route matrix, exact `6 ↔ 7` dp integer USDC math, `M`-address burn helper, fail-closed `verifyAccess()` (`503` never `false`), hybrid PQC (`Ed25519 + ML-DSA-65`) receipt attestations, `ML-KEM-768` invoice encryption |
| `@grantis-stellar/sdk/user` | Student / buyer app | Checkout order creation, reopenable receipts (`payment` vs `grant`), SIWE wallet auth, protected member resources, ZK sponsored-seat eligibility proofs |

## Quickstart

```ts
import { createGrantisClient } from "@grantis-stellar/sdk";

const grantis = createGrantisClient({
  baseUrl: "http://localhost:8787",
  operatorToken: process.env.OPERATOR_API_TOKEN,
});

// 1. User creates an order & receives a unique M-address invoice + receipt token
const { order, receiptToken } = await grantis.user.createOrder({
  buyerFujiWallet: "0x1234567890abcdef1234567890abcdef12345678",
});

// 2. Settlement verifies exact 6 -> 7 dp math & fail-closed pass access
const stellarUnits = grantis.settlement.toStellarUnits(10_000_000n); // 100_000_000n
const access = await grantis.settlement.verifyAccess("0x1234567890abcdef1234567890abcdef12345678");

// 3. Verify hybrid PQC receipt attestation (Ed25519 + ML-DSA-65)
const { attestation } = await grantis.settlement.getOrderAttestation(order.id);
const check = await grantis.settlement.verifyAttestationRemote(attestation);

// 4. Merchant registers a sponsored cohort root & user submits a single-use ZK proof
await grantis.merchant.registerZkCohort("cohort_winter_2026", merkleRootHex);
const zkResult = await grantis.user.verifyEligibilityProof("cohort_winter_2026", proof);
```
