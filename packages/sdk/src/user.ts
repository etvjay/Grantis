import {
  buildCohortMerkleTree,
  createSponsoredEligibilityProof,
  deriveEligibilityCommitment,
  type SponsoredEligibilityProof,
  type ZkVerificationResult,
} from "@grantis-stellar/protocol";
import { createHttpClient, type GrantisClientOptions, type HttpClient } from "./http.js";

export interface CreateOrderRequest {
  buyerFujiWallet: `0x${string}`;
  merchantHandle?: string;
  sourceChain?: string;
}

export interface UserClient {
  getHealth(): Promise<{ ok: boolean; service: string }>;
  getConfig(): Promise<Record<string, unknown>>;
  createOrder(input: CreateOrderRequest): Promise<{ order: unknown; receiptToken: string }>;
  getReceipt(orderId: string, receiptToken?: string): Promise<{ order: unknown }>;
  getSiweChallenge(wallet: string): Promise<{ nonce: string; message: string; expiresAt: string }>;
  verifySiwe(message: string, signature: string): Promise<{ sessionToken: string; wallet: string }>;
  logout(): Promise<{ ok: boolean }>;
  getMemberResource(handle: string): Promise<Record<string, unknown>>;
  buildEligibilityProof(params: {
    cohortId: string;
    secretHex: string;
    leafCommitments: string[];
    leafIndex: number;
  }): { rootHex: string; proof: SponsoredEligibilityProof };
  verifyEligibilityProof(cohortId: string, proof: SponsoredEligibilityProof): Promise<ZkVerificationResult>;
}

export function createUserClient(input: GrantisClientOptions | HttpClient): UserClient {
  const http = "request" in input ? input : createHttpClient(input);

  return {
    getHealth: () => http.request("GET", "/health"),
    getConfig: () => http.request("GET", "/v1/config"),
    createOrder: (body) => http.request("POST", "/v1/orders", { body }),
    getReceipt: (orderId, receiptToken) =>
      http.request("GET", `/v1/orders/${encodeURIComponent(orderId)}`, {
        headers: receiptToken ? { "x-receipt-token": receiptToken } : undefined,
      }),
    getSiweChallenge: (wallet) =>
      http.request("POST", "/v1/auth/siwe/challenge", { body: { wallet } }),
    verifySiwe: (message, signature) =>
      http.request("POST", "/v1/auth/siwe/verify", { body: { message, signature } }),
    logout: () => http.request("POST", "/v1/auth/logout", { auth: "session" }),
    getMemberResource: (handle) => {
      const clean = handle.startsWith("@") ? handle.slice(1) : handle;
      return http.request("GET", `/v1/members/${encodeURIComponent(clean)}/resource`, {
        auth: "session",
      });
    },
    buildEligibilityProof: ({ cohortId, secretHex, leafCommitments, leafIndex }) => {
      const normalized = leafCommitments.length > 0
        ? leafCommitments
        : [deriveEligibilityCommitment({ secretHex, cohortId })];
      const tree = buildCohortMerkleTree(cohortId, normalized);
      return {
        rootHex: tree.rootHex,
        proof: createSponsoredEligibilityProof({ secretHex, tree, leafIndex }),
      };
    },
    verifyEligibilityProof: (cohortId, proof) =>
      http.request("POST", "/v1/zk/verify", { body: { cohortId, proof } }),
  };
}
