import { createHash, generateKeyPairSync, randomBytes, sign, verify } from "node:crypto";

/**
 * Off-chain holder-bound private membership credentials (Ed25519).
 *
 * Design:
 * - Zero payment wallet, email, or invoice tag is embedded in the credential.
 * - Holder generates an ephemeral Ed25519 keypair and submits only its public key.
 * - Merchant signs { merchantHandle, credentialId, holderPublicKeyPem, expiresAt }.
 * - To access a protected resource, the holder signs a fresh single-use server nonce.
 * - Server verifies: merchant signature, exact merchantHandle, expiry, revocation list,
 *   and single-use nonce signature (replay rejected).
 */
export interface PrivateMembershipCredential {
  version: 1;
  credentialId: string;
  merchantHandle: string;
  holderPublicKeyPem: string;
  issuedAt: string;
  expiresAt: string;
  merchantSignatureB64: string;
}

export class PrivateMembershipIssuer {
  private readonly merchantPrivateKey: ReturnType<typeof generateKeyPairSync>["privateKey"];
  private readonly merchantPublicKey: ReturnType<typeof generateKeyPairSync>["publicKey"];
  private readonly revokedIds = new Set<string>();
  private readonly nonces = new Map<string, { merchantHandle: string; expiresAtMs: number; used: boolean }>();

  constructor(private readonly merchantHandle: string) {
    const { publicKey, privateKey } = generateKeyPairSync("ed25519");
    this.merchantPublicKey = publicKey;
    this.merchantPrivateKey = privateKey;
  }

  private canonicalPayload(c: Omit<PrivateMembershipCredential, "merchantSignatureB64">): Buffer {
    const data = JSON.stringify({
      version: c.version,
      credentialId: c.credentialId,
      merchantHandle: c.merchantHandle,
      holderPublicKeyPem: c.holderPublicKeyPem,
      issuedAt: c.issuedAt,
      expiresAt: c.expiresAt,
    });
    return Buffer.from(data, "utf8");
  }

  issue(params: { holderPublicKeyPem: string; durationSeconds?: number }): PrivateMembershipCredential {
    const now = new Date();
    const duration = params.durationSeconds ?? 2_592_000;
    const unsigned: Omit<PrivateMembershipCredential, "merchantSignatureB64"> = {
      version: 1,
      credentialId: `cred_${randomBytes(16).toString("hex")}`,
      merchantHandle: this.merchantHandle.toLowerCase(),
      holderPublicKeyPem: params.holderPublicKeyPem,
      issuedAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + duration * 1000).toISOString(),
    };
    const sig = sign(null, this.canonicalPayload(unsigned), this.merchantPrivateKey);
    return { ...unsigned, merchantSignatureB64: sig.toString("base64") };
  }

  revoke(credentialId: string): void {
    this.revokedIds.add(credentialId);
  }

  issueNonce(ttlSeconds = 120): { nonce: string; challenge: string; expiresAt: string } {
    const nonce = randomBytes(16).toString("hex");
    const expiresAtMs = Date.now() + ttlSeconds * 1000;
    const handle = this.merchantHandle.toLowerCase();
    this.nonces.set(nonce, { merchantHandle: handle, expiresAtMs, used: false });
    const challenge = createHash("sha256").update(`${handle}:${nonce}`).digest("hex");
    return { nonce, challenge, expiresAt: new Date(expiresAtMs).toISOString() };
  }

  verifyPresentation(params: {
    credential: PrivateMembershipCredential;
    nonce: string;
    holderSignatureB64: string;
    expectedMerchantHandle: string;
    nowMs?: number;
  }): { ok: true; credentialId: string } | { ok: false; error: string } {
    const nowMs = params.nowMs ?? Date.now();
    const expectedHandle = params.expectedMerchantHandle.toLowerCase();
    const c = params.credential;

    if (c.version !== 1) return { ok: false, error: "unsupported_credential_version" };
    if (c.merchantHandle !== expectedHandle) return { ok: false, error: "wrong_merchant" };
    if (this.revokedIds.has(c.credentialId)) return { ok: false, error: "credential_revoked" };
    if (nowMs > Date.parse(c.expiresAt)) return { ok: false, error: "credential_expired" };

    // 1. Verify merchant issued this credential (tamper check)
    const { merchantSignatureB64, ...unsigned } = c;
    const merchantOk = verify(
      null,
      this.canonicalPayload(unsigned),
      this.merchantPublicKey,
      Buffer.from(merchantSignatureB64, "base64")
    );
    if (!merchantOk) return { ok: false, error: "invalid_merchant_signature" };

    // 2. Verify fresh single-use nonce (anti-replay)
    const nonceRec = this.nonces.get(params.nonce);
    if (!nonceRec) return { ok: false, error: "unknown_nonce" };
    if (nonceRec.used) return { ok: false, error: "nonce_replayed" };
    if (nowMs > nonceRec.expiresAtMs) return { ok: false, error: "nonce_expired" };
    if (nonceRec.merchantHandle !== expectedHandle) return { ok: false, error: "nonce_merchant_mismatch" };

    // 3. Verify holder owns the ephemeral credential keypair (without revealing any payment wallet)
    const challenge = createHash("sha256").update(`${expectedHandle}:${params.nonce}`).digest();
    const holderOk = verify(
      null,
      challenge,
      c.holderPublicKeyPem,
      Buffer.from(params.holderSignatureB64, "base64")
    );
    if (!holderOk) return { ok: false, error: "invalid_holder_proof" };

    nonceRec.used = true;
    return { ok: true, credentialId: c.credentialId };
  }
}

export function generateHolderKeyPair(): { publicKeyPem: string; signChallengeHex: (hex: string) => string } {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  return {
    publicKeyPem: publicKey.export({ type: "spki", format: "pem" }).toString(),
    signChallengeHex: (hex: string) => sign(null, Buffer.from(hex, "hex"), privateKey).toString("base64"),
  };
}
