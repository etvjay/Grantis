import {
  evmUsdcToStellarUnits,
  stellarUnitsToEvmUsdcExact,
  isSupportedOrderRoute,
  SUPPORT_MATRIX,
  prepareDepositForBurnWithHookParams,
  signHybridReceiptAttestation,
  verifyHybridReceiptAttestation,
  encryptInvoiceMetadata,
  decryptInvoiceMetadata,
  type SupportedRoute,
  type HybridReceiptAttestation,
  type HybridAttestationVerifyResult,
  type HybridSigningKeyPair,
  type ReceiptAttestationPayload,
  type EncryptedInvoiceEnvelope,
} from "@grantis-stellar/protocol";
import { createHttpClient, type GrantisClientOptions, type HttpClient } from "./http.js";

export interface LiveAccessResponse {
  wallet: string;
  active: boolean;
  expiresAt: string;
  passContractAddress: string;
  source: string;
}

export interface SettlementClient {
  getSupportedRoutes(): Promise<{ routes: SupportedRoute[] }>;
  getLocalSupportMatrix(): readonly SupportedRoute[];
  checkRoute(params: {
    sourceChain: string;
    destinationChain: string;
    asset: string;
    action: string;
  }): SupportedRoute | null;
  toStellarUnits(evmUnits6dp: bigint): bigint;
  toEvmUnits(stellarUnits7dp: bigint): bigint;
  prepareCctpBurn(params: Parameters<typeof prepareDepositForBurnWithHookParams>[0]): ReturnType<typeof prepareDepositForBurnWithHookParams>;
  recordPaymentTx(orderId: string, txHash: string): Promise<{ order: unknown }>;
  /**
   * Fail-closed live access read on Avalanche Fuji.
   * Throws GrantisAccessUnavailableError on HTTP 503 — never returns false on RPC error.
   */
  verifyAccess(wallet: string): Promise<LiveAccessResponse>;
  getOrderAttestation(orderId: string): Promise<{
    attestation: HybridReceiptAttestation;
    issuerPublicKeys: { ed25519PublicKeyHex: string; mlDsa65PublicKeyHex: string };
  }>;
  verifyAttestationRemote(attestation: HybridReceiptAttestation): Promise<HybridAttestationVerifyResult>;
  signAttestationLocal(payload: ReceiptAttestationPayload, keys: HybridSigningKeyPair): HybridReceiptAttestation;
  verifyAttestationLocal(
    attestation: HybridReceiptAttestation,
    expectedKeys?: { ed25519PublicKeyHex: string; mlDsa65PublicKeyHex: string },
  ): HybridAttestationVerifyResult;
  encryptInvoice(metadata: Record<string, unknown>, recipientPublicKeyHex: string): EncryptedInvoiceEnvelope;
  decryptInvoice<T = Record<string, unknown>>(envelope: EncryptedInvoiceEnvelope, secretKeyHex: string): T;
}

export function createSettlementClient(input: GrantisClientOptions | HttpClient): SettlementClient {
  const http = "request" in input ? input : createHttpClient(input);

  return {
    getSupportedRoutes: () => http.request("GET", "/v1/routes"),
    getLocalSupportMatrix: () => SUPPORT_MATRIX,
    checkRoute: (params) => isSupportedOrderRoute(params),
    toStellarUnits: (evmUnits6dp) => evmUsdcToStellarUnits(evmUnits6dp),
    toEvmUnits: (stellarUnits7dp) => stellarUnitsToEvmUsdcExact(stellarUnits7dp),
    prepareCctpBurn: (params) => prepareDepositForBurnWithHookParams(params),
    recordPaymentTx: (orderId, txHash) =>
      http.request("POST", `/v1/orders/${encodeURIComponent(orderId)}/payment-tx`, {
        body: { txHash },
      }),
    verifyAccess: (wallet) => http.request("GET", `/v1/access/${encodeURIComponent(wallet)}`),
    getOrderAttestation: (orderId) =>
      http.request("GET", `/v1/orders/${encodeURIComponent(orderId)}/attestation`),
    verifyAttestationRemote: (attestation) =>
      http.request("POST", "/v1/attestations/verify", { body: { attestation } }),
    signAttestationLocal: (payload, keys) => signHybridReceiptAttestation(payload, keys),
    verifyAttestationLocal: (attestation, expectedKeys) =>
      verifyHybridReceiptAttestation(attestation, expectedKeys),
    encryptInvoice: (metadata, recipientPublicKeyHex) =>
      encryptInvoiceMetadata(metadata, recipientPublicKeyHex),
    decryptInvoice: (envelope, secretKeyHex) =>
      decryptInvoiceMetadata(envelope, secretKeyHex),
  };
}
