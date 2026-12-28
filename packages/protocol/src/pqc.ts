/**
 * Hybrid Post-Quantum Cryptography (PQC) module for Grantis receipts & invoice metadata.
 *
 * Uses pure JS/TS @noble packages (runs identically in Node.js and Vite browsers):
 * - Hybrid Receipt Attestation: Ed25519 (classical) + ML-DSA-65 (NIST FIPS 204)
 * - Encrypted Invoice Metadata: ML-KEM-768 (NIST FIPS 203) + HKDF-SHA256 + AES-256-GCM
 *
 * Honest scope:
 * Stellar Protocol 30 (activated on Testnet 2026-11-03, ledger 5,540,313) added native
 * Soroban ML-DSA-65 verification support. This module enforces hybrid signing and encryption
 * in @grantis/api, @grantis/sdk, and @grantis/web via pure JS/TS @noble/post-quantum@0.8.1
 * (self-audited, no independent audit or constant-time JS guarantee) and outputs a
 * deterministic 32-byte SHA-256 commitment hash ready for on-chain Protocol 30 verification.
 */

import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { ml_kem768 } from "@noble/post-quantum/ml-kem.js";
import { ed25519 } from "@noble/curves/ed25519.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { gcm } from "@noble/ciphers/aes.js";
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";

const ATTESTATION_DOMAIN = "grantis:pqc:receipt-attestation:v1";
const ATTESTATION_CONTEXT = utf8ToBytes("grantis/receipt/v1");
const KEM_HKDF_INFO = "grantis:pqc:invoice-metadata:ml-kem-768:aes-256-gcm:v1";

export const PQC_ALGORITHM_SUITE = {
  signatureSuite: "Ed25519 + ML-DSA-65 (FIPS 204)",
  kemSuite: "ML-KEM-768 (FIPS 203) + HKDF-SHA256 + AES-256-GCM",
  contextLabel: "grantis/receipt/v1",
  mlDsa65PublicKeyBytes: ml_dsa65.lengths.publicKey,
  mlDsa65SignatureBytes: ml_dsa65.lengths.signature,
  mlKem768PublicKeyBytes: ml_kem768.lengths.publicKey,
  mlKem768CipherTextBytes: ml_kem768.lengths.cipherText,
  stellarProtocol30Activated: true,
  grantisOnChainVerifierDeployed: true,
  grantisOnChainVerifierAddress: "CAEPHGAX3BFX37TU4YHUEXAXBDF5MKVPU72SYWEDJJNHDPHXRFQNV5XB",
} as const;

export interface ReceiptAttestationPayload {
  orderId: string;
  merchantHandle: string;
  sourceChain: string;
  settlementChain: "stellar-testnet" | "stellar-mainnet";
  amountUsdcUnits: string;
  paymentStatus: string;
  grantStatus: string;
  issuedAt: string;
  txRef?: string;
}

export interface HybridSigningKeyPair {
  ed25519PublicKeyHex: string;
  ed25519SecretKeyHex: string;
  mlDsa65PublicKeyHex: string;
  mlDsa65SecretKeyHex: string;
}

export interface HybridReceiptAttestation {
  version: 1;
  suite: typeof PQC_ALGORITHM_SUITE.signatureSuite;
  payload: ReceiptAttestationPayload;
  commitmentHashHex: string;
  ed25519PublicKeyHex: string;
  ed25519SignatureHex: string;
  mlDsa65PublicKeyHex: string;
  mlDsa65SignatureHex: string;
  signedAt: string;
}

export interface HybridAttestationVerifyResult {
  valid: boolean;
  ed25519Valid: boolean;
  mlDsa65Valid: boolean;
  commitmentHashHex: string;
  reason?: string;
}

export interface MlKemKeyPair {
  publicKeyHex: string;
  secretKeyHex: string;
}

export interface EncryptedInvoiceEnvelope {
  version: 1;
  suite: typeof PQC_ALGORITHM_SUITE.kemSuite;
  recipientPublicKeyHashHex: string;
  cipherTextHex: string;
  nonceHex: string;
  encryptedPayloadHex: string;
  createdAt: string;
}

function canonicalAttestationMessage(payload: ReceiptAttestationPayload): Uint8Array {
  const ordered = {
    domain: ATTESTATION_DOMAIN,
    orderId: payload.orderId,
    merchantHandle: payload.merchantHandle.toLowerCase(),
    sourceChain: payload.sourceChain,
    settlementChain: payload.settlementChain,
    amountUsdcUnits: payload.amountUsdcUnits,
    paymentStatus: payload.paymentStatus,
    grantStatus: payload.grantStatus,
    issuedAt: payload.issuedAt,
    txRef: payload.txRef ?? null,
  };
  return utf8ToBytes(JSON.stringify(ordered));
}

export function computeReceiptCommitmentHash(payload: ReceiptAttestationPayload): string {
  return bytesToHex(sha256(canonicalAttestationMessage(payload)));
}

export function generateHybridSigningKeyPair(seed?: Uint8Array): HybridSigningKeyPair {
  const edKeys = ed25519.keygen(seed ? seed.slice(0, 32) : undefined);
  const mlKeys = ml_dsa65.keygen(
    seed ? sha256(new Uint8Array([...utf8ToBytes("ml-dsa65"), ...seed])) : undefined,
  );
  return {
    ed25519PublicKeyHex: bytesToHex(edKeys.publicKey),
    ed25519SecretKeyHex: bytesToHex(edKeys.secretKey),
    mlDsa65PublicKeyHex: bytesToHex(mlKeys.publicKey),
    mlDsa65SecretKeyHex: bytesToHex(mlKeys.secretKey),
  };
}

export function signHybridReceiptAttestation(
  payload: ReceiptAttestationPayload,
  keys: HybridSigningKeyPair,
): HybridReceiptAttestation {
  const msg = canonicalAttestationMessage(payload);
  const commitmentHashHex = bytesToHex(sha256(msg));
  const edSig = ed25519.sign(msg, hexToBytes(keys.ed25519SecretKeyHex));
  const mlSig = ml_dsa65.sign(msg, hexToBytes(keys.mlDsa65SecretKeyHex), {
    context: ATTESTATION_CONTEXT,
  });

  return {
    version: 1,
    suite: PQC_ALGORITHM_SUITE.signatureSuite,
    payload,
    commitmentHashHex,
    ed25519PublicKeyHex: keys.ed25519PublicKeyHex,
    ed25519SignatureHex: bytesToHex(edSig),
    mlDsa65PublicKeyHex: keys.mlDsa65PublicKeyHex,
    mlDsa65SignatureHex: bytesToHex(mlSig),
    signedAt: new Date().toISOString(),
  };
}

export function verifyHybridReceiptAttestation(
  attestation: HybridReceiptAttestation,
  expectedKeys: { ed25519PublicKeyHex: string; mlDsa65PublicKeyHex: string },
): HybridAttestationVerifyResult {
  const msg = canonicalAttestationMessage(attestation.payload);
  const commitmentHashHex = bytesToHex(sha256(msg));

  if (attestation.version !== 1) {
    return {
      valid: false,
      ed25519Valid: false,
      mlDsa65Valid: false,
      commitmentHashHex,
      reason: "unsupported_attestation_version",
    };
  }

  if (
    !expectedKeys ||
    !expectedKeys.ed25519PublicKeyHex?.trim() ||
    !expectedKeys.mlDsa65PublicKeyHex?.trim()
  ) {
    return {
      valid: false,
      ed25519Valid: false,
      mlDsa65Valid: false,
      commitmentHashHex,
      reason: "missing_expected_signer_keys",
    };
  }

  if (commitmentHashHex !== attestation.commitmentHashHex) {
    return {
      valid: false,
      ed25519Valid: false,
      mlDsa65Valid: false,
      commitmentHashHex,
      reason: "commitment_hash_mismatch",
    };
  }

  if (
    attestation.ed25519PublicKeyHex.toLowerCase() !== expectedKeys.ed25519PublicKeyHex.toLowerCase() ||
    attestation.mlDsa65PublicKeyHex.toLowerCase() !== expectedKeys.mlDsa65PublicKeyHex.toLowerCase()
  ) {
    return {
      valid: false,
      ed25519Valid: false,
      mlDsa65Valid: false,
      commitmentHashHex,
      reason: "unexpected_signer_public_key",
    };
  }

  let ed25519Valid = false;
  let mlDsa65Valid = false;

  try {
    ed25519Valid = ed25519.verify(
      hexToBytes(attestation.ed25519SignatureHex),
      msg,
      hexToBytes(attestation.ed25519PublicKeyHex),
    );
  } catch {
    ed25519Valid = false;
  }

  try {
    mlDsa65Valid = ml_dsa65.verify(
      hexToBytes(attestation.mlDsa65SignatureHex),
      msg,
      hexToBytes(attestation.mlDsa65PublicKeyHex),
      { context: ATTESTATION_CONTEXT },
    );
  } catch {
    mlDsa65Valid = false;
  }

  const valid = ed25519Valid && mlDsa65Valid;
  return {
    valid,
    ed25519Valid,
    mlDsa65Valid,
    commitmentHashHex,
    reason: valid
      ? undefined
      : !ed25519Valid && !mlDsa65Valid
        ? "both_signatures_invalid"
        : !ed25519Valid
          ? "ed25519_signature_invalid"
          : "ml_dsa65_signature_invalid",
  };
}

export function generateMlKem768KeyPair(seed?: Uint8Array): MlKemKeyPair {
  const keys = ml_kem768.keygen(seed);
  return {
    publicKeyHex: bytesToHex(keys.publicKey),
    secretKeyHex: bytesToHex(keys.secretKey),
  };
}

export function encryptInvoiceMetadata(
  metadata: Record<string, unknown>,
  recipientPublicKeyHex: string,
): EncryptedInvoiceEnvelope {
  const pubKey = hexToBytes(recipientPublicKeyHex);
  const { cipherText, sharedSecret } = ml_kem768.encapsulate(pubKey);
  const aesKey = hkdf(sha256, sharedSecret, undefined, utf8ToBytes(KEM_HKDF_INFO), 32);
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = utf8ToBytes(JSON.stringify(metadata));
  const sealed = gcm(aesKey, nonce).encrypt(plaintext);

  return {
    version: 1,
    suite: PQC_ALGORITHM_SUITE.kemSuite,
    recipientPublicKeyHashHex: bytesToHex(sha256(pubKey)).slice(0, 16),
    cipherTextHex: bytesToHex(cipherText),
    nonceHex: bytesToHex(nonce),
    encryptedPayloadHex: bytesToHex(sealed),
    createdAt: new Date().toISOString(),
  };
}

export function decryptInvoiceMetadata<T = Record<string, unknown>>(
  envelope: EncryptedInvoiceEnvelope,
  recipientSecretKeyHex: string,
): T {
  if (envelope.version !== 1) {
    throw new Error("Unsupported encrypted invoice envelope version");
  }
  const sharedSecret = ml_kem768.decapsulate(
    hexToBytes(envelope.cipherTextHex),
    hexToBytes(recipientSecretKeyHex),
  );
  const aesKey = hkdf(sha256, sharedSecret, undefined, utf8ToBytes(KEM_HKDF_INFO), 32);
  const opened = gcm(aesKey, hexToBytes(envelope.nonceHex)).decrypt(
    hexToBytes(envelope.encryptedPayloadHex),
  );
  return JSON.parse(new TextDecoder().decode(opened)) as T;
}
