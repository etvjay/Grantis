import { createHttpClient, type GrantisClientOptions, type HttpClient } from "./http.js";

export interface MerchantHandleInfo {
  stellar_address: string;
  account_id: string;
  memo_type?: string;
  memo?: string;
}

export interface MerchantClient {
  listMerchants(): Promise<{ merchants: unknown[] }>;
  registerMerchant(input: Record<string, unknown>): Promise<unknown>;
  disableMerchant(handle: string): Promise<unknown>;
  resolveHandle(handle: string): Promise<MerchantHandleInfo>;
  listOrders(params?: { paymentStatus?: string; grantStatus?: string; merchantHandle?: string }): Promise<{ orders: unknown[] }>;
  getApprovalChallenge(orderId: string): Promise<{
    challengeId: string;
    nonce: string;
    expiresAt: string;
    orderId: string;
    orderKey: string;
    routeHash: string;
    settlementRef: string | null;
    beneficiary: string;
    durationSeconds: number;
    stellarRouterContractId: string | null;
  }>;
  submitApprovalTx(orderId: string, txHash: string): Promise<{ order: unknown }>;
  listPolicies(): Promise<{ policies: unknown[] }>;
  createPolicy(input: Record<string, unknown>): Promise<unknown>;
  revokePolicy(policyId: string): Promise<unknown>;
  createPayoutRule(input: Record<string, unknown>): Promise<unknown>;
  executePayoutRule(ruleId: string, input: Record<string, unknown>): Promise<unknown>;
  revokePayoutRule(ruleId: string): Promise<unknown>;
  createStandbyOffer(input: Record<string, unknown>): Promise<unknown>;
  acceptStandbyOffer(offerId: string, input?: Record<string, unknown>): Promise<unknown>;
  createRescheduleProposal(input: Record<string, unknown>): Promise<unknown>;
  resolveRescheduleProposal(proposalId: string, input: Record<string, unknown>): Promise<unknown>;
  getRoundStatement(roundId: string): Promise<unknown>;
  registerZkCohort(cohortId: string, merkleRootHex: string): Promise<{ cohortId: string; merkleRootHex: string }>;
}

export function createMerchantClient(input: GrantisClientOptions | HttpClient): MerchantClient {
  const http = "request" in input ? input : createHttpClient(input);

  return {
    listMerchants: () => http.request("GET", "/v1/merchants"),
    registerMerchant: (body) => http.request("POST", "/v1/merchants", { body, auth: "operator" }),
    disableMerchant: (handle) =>
      http.request("POST", `/v1/merchants/${encodeURIComponent(handle)}/disable`, { auth: "operator" }),
    resolveHandle: (handle) => {
      const clean = handle.startsWith("@") ? handle.slice(1) : handle;
      const q = encodeURIComponent(`${clean}*grantis.local`);
      return http.request("GET", `/federation?q=${q}&type=name`);
    },
    listOrders: (params) => {
      const qs = new URLSearchParams();
      if (params?.paymentStatus) qs.set("paymentStatus", params.paymentStatus);
      if (params?.grantStatus) qs.set("grantStatus", params.grantStatus);
      if (params?.merchantHandle) qs.set("merchantHandle", params.merchantHandle);
      const suffix = qs.toString() ? `?${qs.toString()}` : "";
      return http.request("GET", `/v1/orders${suffix}`, { auth: "operator" });
    },
    getApprovalChallenge: (orderId) =>
      http.request("POST", `/v1/orders/${encodeURIComponent(orderId)}/approval-challenge`, { auth: "operator" }),
    submitApprovalTx: (orderId, txHash) =>
      http.request("POST", `/v1/orders/${encodeURIComponent(orderId)}/approval-tx`, {
        body: { txHash },
        auth: "operator",
      }),
    listPolicies: () => http.request("GET", "/v1/policies"),
    createPolicy: (body) => http.request("POST", "/v1/policies", { body, auth: "operator" }),
    revokePolicy: (policyId) =>
      http.request("POST", `/v1/policies/${encodeURIComponent(policyId)}/revoke`, { auth: "operator" }),
    createPayoutRule: (body) => http.request("POST", "/v1/payout-rules", { body, auth: "operator" }),
    executePayoutRule: (ruleId, body) =>
      http.request("POST", `/v1/payout-rules/${encodeURIComponent(ruleId)}/execute`, { body, auth: "operator" }),
    revokePayoutRule: (ruleId) =>
      http.request("POST", `/v1/payout-rules/${encodeURIComponent(ruleId)}/revoke`, { auth: "operator" }),
    createStandbyOffer: (body) => http.request("POST", "/v1/standby-offers", { body, auth: "operator" }),
    acceptStandbyOffer: (offerId, body) =>
      http.request("POST", `/v1/standby-offers/${encodeURIComponent(offerId)}/accept`, {
        body: body ?? {},
        auth: "operator",
      }),
    createRescheduleProposal: (body) =>
      http.request("POST", "/v1/reschedule-proposals", { body, auth: "operator" }),
    resolveRescheduleProposal: (proposalId, body) =>
      http.request("POST", `/v1/reschedule-proposals/${encodeURIComponent(proposalId)}/resolve`, {
        body,
        auth: "operator",
      }),
    getRoundStatement: (roundId) =>
      http.request("GET", `/v1/rounds/${encodeURIComponent(roundId)}/statement`),
    registerZkCohort: (cohortId, merkleRootHex) =>
      http.request("POST", "/v1/zk/cohorts", {
        body: { cohortId, merkleRootHex },
        auth: "operator",
      }),
  };
}
