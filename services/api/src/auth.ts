import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { verifyMessage } from "viem";

export function generateReceiptToken(): string {
  return `ptg_${randomBytes(24).toString("base64url")}`;
}

export function hashReceiptToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function verifyReceiptToken(token: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashReceiptToken(token), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

export interface SiweChallengeRecord {
  nonce: string;
  wallet: `0x${string}`;
  message: string;
  expiresAtMs: number;
  used: boolean;
}

export function buildSiweMessage(params: {
  domain: string;
  address: `0x${string}`;
  uri: string;
  chainId: number;
  nonce: string;
  issuedAt: string;
  expirationTime: string;
}): string {
  return [
    `${params.domain} wants you to sign in with your Ethereum account:`,
    params.address,
    "",
    "Sign in to verify wallet ownership for Paid -> Granted pass access.",
    "",
    `URI: ${params.uri}`,
    "Version: 1",
    `Chain ID: ${params.chainId}`,
    `Nonce: ${params.nonce}`,
    `Issued At: ${params.issuedAt}`,
    `Expiration Time: ${params.expirationTime}`,
  ].join("\n");
}

/**
 * In-memory SIWE challenge store (mirrored by `siwe_nonces` table in migrations/002_cursors_and_auth.sql).
 */
export class SiweAuthService {
  private readonly challenges = new Map<string, SiweChallengeRecord>();

  issueChallenge(params: {
    domain: string;
    uri: string;
    wallet: `0x${string}`;
    chainId: number;
    ttlSeconds?: number;
  }): { nonce: string; message: string; expiresAt: string } {
    const nonce = randomBytes(16).toString("hex");
    const now = new Date();
    const expires = new Date(now.getTime() + (params.ttlSeconds ?? 300) * 1000);
    const message = buildSiweMessage({
      domain: params.domain,
      address: params.wallet,
      uri: params.uri,
      chainId: params.chainId,
      nonce,
      issuedAt: now.toISOString(),
      expirationTime: expires.toISOString(),
    });
    this.challenges.set(nonce, {
      nonce,
      wallet: params.wallet.toLowerCase() as `0x${string}`,
      message,
      expiresAtMs: expires.getTime(),
      used: false,
    });
    return { nonce, message, expiresAt: expires.toISOString() };
  }

  async verifyChallenge(params: {
    nonce: string;
    signature: `0x${string}`;
  }): Promise<{ ok: true; wallet: `0x${string}` } | { ok: false; error: string }> {
    const rec = this.challenges.get(params.nonce);
    if (!rec) return { ok: false, error: "unknown_nonce" };
    if (rec.used) return { ok: false, error: "nonce_already_used" };
    if (Date.now() > rec.expiresAtMs) return { ok: false, error: "nonce_expired" };

    try {
      const valid = await verifyMessage({
        address: rec.wallet,
        message: rec.message,
        signature: params.signature,
      });
      if (!valid) return { ok: false, error: "invalid_signature" };
      rec.used = true;
      return { ok: true, wallet: rec.wallet };
    } catch {
      return { ok: false, error: "signature_verification_failed" };
    }
  }
}
