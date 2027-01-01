import {
  GRANTIS_CAPABILITIES,
  GRANTIS_CORE_STORY,
  GRANTIS_DEPLOYMENTS,
  GRANTIS_SHARED_CONFIG,
  ORDER_LIFECYCLE_STAGES,
  PQC_ALGORITHM_SUITE,
  generateHybridSigningKeyPair,
  generateMlKem768KeyPair,
  deriveEligibilityCommitment,
  buildCohortMerkleTree,
  createZkVerifierAdapter,
} from "@grantis-stellar/protocol";
import { createHttpClient, type GrantisClientOptions } from "./http.js";
import { createMerchantClient, type MerchantClient } from "./merchant.js";
import { createSettlementClient, type SettlementClient } from "./settlement.js";
import { createUserClient, type UserClient } from "./user.js";

export * from "./escrow/index.js";
export * from "./http.js";
export * from "./merchant.js";
export * from "./settlement.js";
export * from "./user.js";

export interface GrantisClient {
  readonly merchant: MerchantClient;
  readonly settlement: SettlementClient;
  readonly user: UserClient;
  readonly core: {
    readonly story: typeof GRANTIS_CORE_STORY;
    readonly lifecycle: typeof ORDER_LIFECYCLE_STAGES;
    readonly deployments: typeof GRANTIS_DEPLOYMENTS;
    readonly capabilities: typeof GRANTIS_CAPABILITIES;
    readonly sharedConfig: typeof GRANTIS_SHARED_CONFIG;
  };
  readonly pqc: {
    readonly suite: typeof PQC_ALGORITHM_SUITE;
    readonly generateSigningKeys: typeof generateHybridSigningKeyPair;
    readonly generateKemKeys: typeof generateMlKem768KeyPair;
  };
  readonly zk: {
    readonly deriveCommitment: typeof deriveEligibilityCommitment;
    readonly buildCohortTree: typeof buildCohortMerkleTree;
    readonly createAdapter: typeof createZkVerifierAdapter;
  };
}

/**
 * Full unified Grantis SDK client.
 *
 * Surfaces:
 * - `client.merchant`   — Business / Studio handles, order queue, approvals, splits/caps, cohorts
 * - `client.settlement` — CCTP V2 routes, 6<->7dp math, fail-closed access checks, hybrid PQC receipts
 * - `client.user`       — Checkout orders, reopenable receipts, SIWE sessions, ZK eligibility proofs
 */
export function createGrantisClient(options: GrantisClientOptions): GrantisClient {
  const http = createHttpClient(options);

  return {
    merchant: createMerchantClient(http),
    settlement: createSettlementClient(http),
    user: createUserClient(http),
    core: {
      story: GRANTIS_CORE_STORY,
      lifecycle: ORDER_LIFECYCLE_STAGES,
      deployments: GRANTIS_DEPLOYMENTS,
      capabilities: GRANTIS_CAPABILITIES,
      sharedConfig: GRANTIS_SHARED_CONFIG,
    },
    pqc: {
      suite: PQC_ALGORITHM_SUITE,
      generateSigningKeys: generateHybridSigningKeyPair,
      generateKemKeys: generateMlKem768KeyPair,
    },
    zk: {
      deriveCommitment: deriveEligibilityCommitment,
      buildCohortTree: buildCohortMerkleTree,
      createAdapter: createZkVerifierAdapter,
    },
  };
}
