import assert from "node:assert/strict";
import test from "node:test";
import { PrivateMembershipIssuer, generateHolderKeyPair } from "./privateCredential.js";

test("holder-bound private membership credential verifies without revealing a payment wallet", () => {
  const pilotIssuer = new PrivateMembershipIssuer("@pilot");
  const holder = generateHolderKeyPair();
  const attacker = generateHolderKeyPair();

  const cred = pilotIssuer.issue({ holderPublicKeyPem: holder.publicKeyPem, durationSeconds: 60 });
  // Zero wallet / PII fields in credential
  assert.equal("wallet" in cred, false);
  assert.equal("email" in cred, false);
  assert.equal("invoiceTag" in cred, false);

  // 1. Valid fresh proof succeeds
  const n1 = pilotIssuer.issueNonce();
  const okRes = pilotIssuer.verifyPresentation({
    credential: cred,
    nonce: n1.nonce,
    holderSignatureB64: holder.signChallengeHex(n1.challenge),
    expectedMerchantHandle: "@pilot",
  });
  assert.equal(okRes.ok, true);

  // 2. Replaying the same nonce fails
  const replayRes = pilotIssuer.verifyPresentation({
    credential: cred,
    nonce: n1.nonce,
    holderSignatureB64: holder.signChallengeHex(n1.challenge),
    expectedMerchantHandle: "@pilot",
  });
  assert.deepEqual(replayRes, { ok: false, error: "nonce_replayed" });

  // 3. Wrong holder key fails
  const n2 = pilotIssuer.issueNonce();
  const wrongHolder = pilotIssuer.verifyPresentation({
    credential: cred,
    nonce: n2.nonce,
    holderSignatureB64: attacker.signChallengeHex(n2.challenge),
    expectedMerchantHandle: "@pilot",
  });
  assert.deepEqual(wrongHolder, { ok: false, error: "invalid_holder_proof" });

  // 4. Cross-merchant presentation (@pilot credential at @studio) fails
  const wrongMerchant = pilotIssuer.verifyPresentation({
    credential: cred,
    nonce: n2.nonce,
    holderSignatureB64: holder.signChallengeHex(n2.challenge),
    expectedMerchantHandle: "@studio",
  });
  assert.deepEqual(wrongMerchant, { ok: false, error: "wrong_merchant" });

  // 5. Expired credential fails
  const expiredRes = pilotIssuer.verifyPresentation({
    credential: cred,
    nonce: n2.nonce,
    holderSignatureB64: holder.signChallengeHex(n2.challenge),
    expectedMerchantHandle: "@pilot",
    nowMs: Date.parse(cred.expiresAt) + 1000,
  });
  assert.deepEqual(expiredRes, { ok: false, error: "credential_expired" });

  // 6. Revoked credential fails
  pilotIssuer.revoke(cred.credentialId);
  const revokedRes = pilotIssuer.verifyPresentation({
    credential: cred,
    nonce: n2.nonce,
    holderSignatureB64: holder.signChallengeHex(n2.challenge),
    expectedMerchantHandle: "@pilot",
  });
  assert.deepEqual(revokedRes, { ok: false, error: "credential_revoked" });
});
