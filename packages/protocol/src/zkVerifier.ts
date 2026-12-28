/**
 * ZK-Ready Sponsored-Seat Eligibility Verifier Adapter (V6 / V7).
 *
 * What the ZK verifier does:
 * Proves a student belongs to an approved sponsored-seat cohort and derives a
 * deterministic single-use 32-byte nullifier compatible with `GrantisSponsoredSeat`
 * on Stellar Testnet — without putting name, email, or aid documents on-chain.
 *
 * Enforced behavior:
 * - Rejects invalid Merkle inclusion paths, wrong cohort IDs, wrong roots, and replayed nullifiers.
 * - Clean pluggable backend interface so a deployed Soroban Groth16 contract can drop in later.
 * - Honest label: default backend (`local-merkle-commitment`) verifies off-chain SHA-256 Merkle
 *   inclusion + nullifier uniqueness; it is not an on-chain Soroban SNARK proof yet.
 */

import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";

const LEAF_DOMAIN = "grantis:zk-seat:leaf:v1:";
const NODE_DOMAIN = "grantis:zk-seat:node:v1:";
const NULLIFIER_DOMAIN = "grantis:zk-seat:nullifier:v1:";

export type ZkBackendId = "local-merkle-commitment" | "soroban-groth16-pending";

export interface MerkleSibling {
  hashHex: string;
  position: "left" | "right";
}

export interface SponsoredEligibilityProof {
  version: 1;
  backend: ZkBackendId;
  cohortId: string;
  merkleRootHex: string;
  leafCommitmentHex: string;
  nullifierHex: string;
  path: MerkleSibling[];
  issuedAt: string;
}

export interface ZkVerificationResult {
  verified: boolean;
  backend: ZkBackendId;
  onChainVerified: boolean;
  cohortId: string;
  nullifierHex: string;
  merkleRootHex: string;
  reason?: string;
  honestNote: string;
}

export interface ZkVerifierAdapter {
  readonly backendId: ZkBackendId;
  verify(params: {
    proof: SponsoredEligibilityProof;
    expectedCohortId: string;
    expectedMerkleRootHex: string;
    usedNullifiers: ReadonlySet<string>;
  }): Promise<ZkVerificationResult>;
}

function hashDomain(domain: string, value: string): string {
  return bytesToHex(sha256(utf8ToBytes(`${domain}${value}`)));
}

export function deriveEligibilityCommitment(params: {
  secretHex: string;
  cohortId: string;
}): string {
  return hashDomain(LEAF_DOMAIN, `${params.cohortId}:${params.secretHex.toLowerCase()}`);
}

export function deriveSeatNullifierFromLeaf(params: {
  cohortId: string;
  leafCommitmentHex: string;
}): string {
  return hashDomain(
    NULLIFIER_DOMAIN,
    `${params.cohortId}:leaf:${params.leafCommitmentHex.toLowerCase()}`,
  );
}

export function deriveSeatNullifier(params: {
  secretHex: string;
  cohortId: string;
}): string {
  const leafCommitmentHex = deriveEligibilityCommitment(params);
  return deriveSeatNullifierFromLeaf({ cohortId: params.cohortId, leafCommitmentHex });
}

function hashPair(leftHex: string, rightHex: string): string {
  return hashDomain(NODE_DOMAIN, `${leftHex}:${rightHex}`);
}

export interface CohortMerkleTree {
  cohortId: string;
  rootHex: string;
  leaves: string[];
  getProofPath(leafIndex: number): MerkleSibling[];
}

export function buildCohortMerkleTree(cohortId: string, leafCommitments: string[]): CohortMerkleTree {
  if (leafCommitments.length === 0) {
    throw new Error("Cohort Merkle tree requires at least one eligible leaf commitment");
  }
  const levels: string[][] = [leafCommitments.map((h) => h.toLowerCase())];
  while (levels[levels.length - 1].length > 1) {
    const current = levels[levels.length - 1];
    const next: string[] = [];
    for (let i = 0; i < current.length; i += 2) {
      const left = current[i];
      const right = current[i + 1] ?? left;
      next.push(hashPair(left, right));
    }
    levels.push(next);
  }
  const rootHex = levels[levels.length - 1][0];

  return {
    cohortId,
    rootHex,
    leaves: levels[0],
    getProofPath(leafIndex: number): MerkleSibling[] {
      if (leafIndex < 0 || leafIndex >= levels[0].length) {
        throw new Error(`Leaf index ${leafIndex} out of bounds`);
      }
      const path: MerkleSibling[] = [];
      let idx = leafIndex;
      for (let lvl = 0; lvl < levels.length - 1; lvl++) {
        const layer = levels[lvl];
        const isRight = idx % 2 === 1;
        const siblingIdx = isRight ? idx - 1 : idx + 1;
        const siblingHash = layer[siblingIdx] ?? layer[idx];
        path.push({
          hashHex: siblingHash,
          position: isRight ? "left" : "right",
        });
        idx = Math.floor(idx / 2);
      }
      return path;
    },
  };
}

export function verifyMerklePath(
  leafHex: string,
  path: MerkleSibling[],
  expectedRootHex: string,
): boolean {
  let current = leafHex.toLowerCase();
  for (const step of path) {
    current =
      step.position === "left"
        ? hashPair(step.hashHex.toLowerCase(), current)
        : hashPair(current, step.hashHex.toLowerCase());
  }
  return current === expectedRootHex.toLowerCase();
}

export function createSponsoredEligibilityProof(params: {
  secretHex: string;
  tree: CohortMerkleTree;
  leafIndex: number;
}): SponsoredEligibilityProof {
  const leafCommitmentHex = deriveEligibilityCommitment({
    secretHex: params.secretHex,
    cohortId: params.tree.cohortId,
  });
  if (params.tree.leaves[params.leafIndex] !== leafCommitmentHex) {
    throw new Error("Secret does not match the cohort Merkle leaf at the provided index");
  }
  const nullifierHex = deriveSeatNullifier({
    secretHex: params.secretHex,
    cohortId: params.tree.cohortId,
  });

  return {
    version: 1,
    backend: "local-merkle-commitment",
    cohortId: params.tree.cohortId,
    merkleRootHex: params.tree.rootHex,
    leafCommitmentHex,
    nullifierHex,
    path: params.tree.getProofPath(params.leafIndex),
    issuedAt: new Date().toISOString(),
  };
}

export const localMerkleCommitmentAdapter: ZkVerifierAdapter = {
  backendId: "local-merkle-commitment",
  async verify({ proof, expectedCohortId, expectedMerkleRootHex, usedNullifiers }) {
    const honestNote =
      "Verified via domain-separated SHA-256 Merkle inclusion + single-use nullifier (off-chain adapter; ready to swap in an on-chain Soroban Groth16 verifier).";

    if (proof.version !== 1) {
      return {
        verified: false,
        backend: "local-merkle-commitment",
        onChainVerified: false,
        cohortId: proof.cohortId,
        nullifierHex: proof.nullifierHex,
        merkleRootHex: proof.merkleRootHex,
        reason: "unsupported_proof_version",
        honestNote,
      };
    }

    if (proof.cohortId !== expectedCohortId) {
      return {
        verified: false,
        backend: "local-merkle-commitment",
        onChainVerified: false,
        cohortId: proof.cohortId,
        nullifierHex: proof.nullifierHex,
        merkleRootHex: proof.merkleRootHex,
        reason: "wrong_cohort_id",
        honestNote,
      };
    }

    if (proof.merkleRootHex.toLowerCase() !== expectedMerkleRootHex.toLowerCase()) {
      return {
        verified: false,
        backend: "local-merkle-commitment",
        onChainVerified: false,
        cohortId: proof.cohortId,
        nullifierHex: proof.nullifierHex,
        merkleRootHex: proof.merkleRootHex,
        reason: "merkle_root_mismatch",
        honestNote,
      };
    }

    const expectedNullifierHex = deriveSeatNullifierFromLeaf({
      cohortId: proof.cohortId,
      leafCommitmentHex: proof.leafCommitmentHex,
    });
    if (proof.nullifierHex.toLowerCase() !== expectedNullifierHex.toLowerCase()) {
      return {
        verified: false,
        backend: "local-merkle-commitment",
        onChainVerified: false,
        cohortId: proof.cohortId,
        nullifierHex: proof.nullifierHex,
        merkleRootHex: proof.merkleRootHex,
        reason: "nullifier_leaf_mismatch",
        honestNote,
      };
    }

    if (usedNullifiers.has(proof.nullifierHex.toLowerCase())) {
      return {
        verified: false,
        backend: "local-merkle-commitment",
        onChainVerified: false,
        cohortId: proof.cohortId,
        nullifierHex: proof.nullifierHex,
        merkleRootHex: proof.merkleRootHex,
        reason: "nullifier_already_used",
        honestNote,
      };
    }

    const ok = verifyMerklePath(proof.leafCommitmentHex, proof.path, expectedMerkleRootHex);
    if (!ok) {
      return {
        verified: false,
        backend: "local-merkle-commitment",
        onChainVerified: false,
        cohortId: proof.cohortId,
        nullifierHex: proof.nullifierHex,
        merkleRootHex: proof.merkleRootHex,
        reason: "invalid_merkle_inclusion_proof",
        honestNote,
      };
    }

    return {
      verified: true,
      backend: "local-merkle-commitment",
      onChainVerified: false,
      cohortId: proof.cohortId,
      nullifierHex: proof.nullifierHex,
      merkleRootHex: proof.merkleRootHex,
      honestNote,
    };
  },
};

export function createZkVerifierAdapter(
  backend: ZkBackendId = "local-merkle-commitment",
): ZkVerifierAdapter {
  if (backend === "local-merkle-commitment") {
    return localMerkleCommitmentAdapter;
  }
  return {
    backendId: "soroban-groth16-pending",
    async verify({ proof }) {
      return {
        verified: false,
        backend: "soroban-groth16-pending",
        onChainVerified: false,
        cohortId: proof.cohortId,
        nullifierHex: proof.nullifierHex,
        merkleRootHex: proof.merkleRootHex,
        reason: "soroban_groth16_verifier_not_deployed",
        honestNote:
          "On-chain Soroban Groth16 verification requires a deployed BN254 verifier contract; use local-merkle-commitment today.",
      };
    },
  };
}
