/**
 * Browser WebAuthn (secp256r1 / ES256) passkey helper for @studio approval consent.
 * Note: Stellar Smart Account Kit's on-chain verifier integration is explicitly labeled
 * unaudited by Stellar; this binds a user-verified WebAuthn assertion to the server's
 * frozen order approval challenge (orderKey, settlementRef, beneficiary, routeHash, nonce).
 */

export interface PasskeyEnrollment {
  credentialId: string;
  rpId: string;
  enrolledAt: string;
}

export interface PasskeyAssertion {
  credentialId: string;
  authenticatorData: string;
  clientDataJSON: string;
  signature: string;
  challengeDigestHex: string;
}

function toBase64Url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array {
  const pad = "=".repeat((4 - (str.length % 4)) % 4);
  const bin = atob(str.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function isWebAuthnSupported(): boolean {
  return typeof window !== "undefined" && Boolean(window.PublicKeyCredential && navigator.credentials);
}

export async function enrollStudioPasskey(operatorLabel = "@studio operator"): Promise<PasskeyEnrollment> {
  if (!isWebAuthnSupported()) {
    throw new Error("WebAuthn passkeys are not supported in this browser.");
  }
  const rpId = window.location.hostname;
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const userId = crypto.getRandomValues(new Uint8Array(16));

  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { name: "Paid -> Granted Studio", id: rpId },
      user: { id: userId, name: operatorLabel, displayName: operatorLabel },
      pubKeyCredParams: [{ alg: -7, type: "public-key" }], // ES256 (secp256r1)
      authenticatorSelection: {
        userVerification: "preferred",
        residentKey: "preferred",
      },
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;

  if (!cred) {
    throw new Error("Passkey enrollment was cancelled.");
  }
  return {
    credentialId: toBase64Url(cred.rawId),
    rpId,
    enrolledAt: new Date().toISOString(),
  };
}

export async function signApprovalChallengeWithPasskey(params: {
  credentialId?: string;
  challengePayload: Record<string, unknown>;
}): Promise<PasskeyAssertion> {
  if (!isWebAuthnSupported()) {
    throw new Error("WebAuthn passkeys are not supported in this browser.");
  }
  const canonical = new TextEncoder().encode(JSON.stringify(params.challengePayload));
  const digest = await crypto.subtle.digest("SHA-256", canonical);
  const allowCredentials: PublicKeyCredentialDescriptor[] | undefined = params.credentialId
    ? [{ type: "public-key", id: fromBase64Url(params.credentialId) as BufferSource }]
    : undefined;

  const assertion = (await navigator.credentials.get({
    publicKey: {
      challenge: new Uint8Array(digest),
      rpId: window.location.hostname,
      allowCredentials,
      userVerification: "preferred",
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;

  if (!assertion) {
    throw new Error("Passkey approval was cancelled.");
  }
  const resp = assertion.response as AuthenticatorAssertionResponse;
  return {
    credentialId: toBase64Url(assertion.rawId),
    authenticatorData: toBase64Url(resp.authenticatorData),
    clientDataJSON: toBase64Url(resp.clientDataJSON),
    signature: toBase64Url(resp.signature),
    challengeDigestHex: `0x${toHex(digest)}`,
  };
}
