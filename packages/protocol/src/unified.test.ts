import assert from "node:assert/strict";
import test from "node:test";
import {
  GRANTIS_CAPABILITIES,
  GRANTIS_CORE_STORY,
  GRANTIS_DEPLOYMENTS,
  ORDER_LIFECYCLE_STAGES,
  PQC_ALGORITHM_SUITE,
  buildCohortMerkleTree,
  createSponsoredEligibilityProof,
  createZkVerifierAdapter,
  decryptInvoiceMetadata,
  deriveEligibilityCommitment,
  encryptInvoiceMetadata,
  generateHybridSigningKeyPair,
  generateMlKem768KeyPair,
  getActiveDeployments,
  getArchivedDeployments,
  getCapabilitiesForStage,
  signHybridReceiptAttestation,
  verifyHybridReceiptAttestation,
} from "./index.js";

test("unified core manifest maps every contract and capability to the 5-stage order lifecycle", () => {
  assert.equal(GRANTIS_CORE_STORY.invariant, "Paid is not granted.");
  assert.equal(ORDER_LIFECYCLE_STAGES.length, 5);
  assert.equal(getActiveDeployments().length, 9);
  assert.equal(getArchivedDeployments().length, 2);
  assert.equal(GRANTIS_DEPLOYMENTS.length, 11);

  const stageIds = new Set(ORDER_LIFECYCLE_STAGES.map((s) => s.id));
  for (const dep of GRANTIS_DEPLOYMENTS) {
    assert.ok(stageIds.has(dep.stage), `Deployment ${dep.id} uses valid stage ${dep.stage}`);
  }
  for (const cap of GRANTIS_CAPABILITIES) {
    assert.ok(stageIds.has(cap.stage), `Capability ${cap.id} uses valid stage ${cap.stage}`);
  }
  assert.ok(getCapabilitiesForStage("fund").length >= 2);
  assert.ok(getCapabilitiesForStage("grant").length >= 2);
});

test("hybrid Ed25519 + ML-DSA-65 receipt attestation signs, verifies, and rejects tampering", () => {
  assert.equal(PQC_ALGORITHM_SUITE.mlDsa65PublicKeyBytes, 1952);
  assert.equal(PQC_ALGORITHM_SUITE.mlDsa65SignatureBytes, 3309);
  assert.equal(PQC_ALGORITHM_SUITE.stellarProtocol30Activated, true);

  const keys = generateHybridSigningKeyPair();
  const payload = {
    orderId: "gr_pending_01",
    merchantHandle: "@studio",
    sourceChain: "base-sepolia",
    settlementChain: "stellar-testnet" as const,
    amountUsdcUnits: "10000000",
    paymentStatus: "paid",
    grantStatus: "awaiting_approval",
    issuedAt: "2026-12-27T12:00:00.000Z",
    txRef: "85c5b537aab1f2b4a01601e370d321f69925daed1cb9286b6ff7c7301902b37e",
  };

  const attestation = signHybridReceiptAttestation(payload, keys);
  const verified = verifyHybridReceiptAttestation(attestation, {
    ed25519PublicKeyHex: keys.ed25519PublicKeyHex,
    mlDsa65PublicKeyHex: keys.mlDsa65PublicKeyHex,
  });
  assert.equal(verified.valid, true);
  assert.equal(verified.ed25519Valid, true);
  assert.equal(verified.mlDsa65Valid, true);

  const tampered = verifyHybridReceiptAttestation(
    {
      ...attestation,
      payload: { ...attestation.payload, amountUsdcUnits: "99000000" },
    },
    {
      ed25519PublicKeyHex: keys.ed25519PublicKeyHex,
      mlDsa65PublicKeyHex: keys.mlDsa65PublicKeyHex,
    },
  );
  assert.equal(tampered.valid, false);
  assert.equal(tampered.reason, "commitment_hash_mismatch");

  const otherKeys = generateHybridSigningKeyPair();
  const wrongIssuer = verifyHybridReceiptAttestation(
    signHybridReceiptAttestation(payload, otherKeys),
    {
      ed25519PublicKeyHex: keys.ed25519PublicKeyHex,
      mlDsa65PublicKeyHex: keys.mlDsa65PublicKeyHex,
    },
  );
  assert.equal(wrongIssuer.valid, false);
  assert.equal(wrongIssuer.reason, "unexpected_signer_public_key");

  const missingKeys = verifyHybridReceiptAttestation(
    attestation,
    undefined as unknown as { ed25519PublicKeyHex: string; mlDsa65PublicKeyHex: string },
  );
  assert.equal(missingKeys.valid, false);
  assert.equal(missingKeys.reason, "missing_expected_signer_keys");

  const flipped = attestation.mlDsa65SignatureHex[0] === "0" ? "1" : "0";
  const badPq = verifyHybridReceiptAttestation(
    {
      ...attestation,
      mlDsa65SignatureHex: flipped + attestation.mlDsa65SignatureHex.slice(1),
    },
    {
      ed25519PublicKeyHex: keys.ed25519PublicKeyHex,
      mlDsa65PublicKeyHex: keys.mlDsa65PublicKeyHex,
    },
  );
  assert.equal(badPq.valid, false);
  assert.equal(badPq.ed25519Valid, true);
  assert.equal(badPq.mlDsa65Valid, false);
});

test("ML-KEM-768 + AES-256-GCM encrypts and decrypts private invoice metadata", () => {
  const studioKem = generateMlKem768KeyPair();
  const otherKem = generateMlKem768KeyPair();
  const metadata = { orderId: "gr_pending_01", buyerEmail: "student@example.edu", memo: "Winter cohort" };

  const envelope = encryptInvoiceMetadata(metadata, studioKem.publicKeyHex);
  assert.equal(envelope.encryptedPayloadHex.includes("student@example.edu"), false);
  assert.deepEqual(decryptInvoiceMetadata(envelope, studioKem.secretKeyHex), metadata);
  assert.throws(() => decryptInvoiceMetadata(envelope, otherKem.secretKeyHex));
});

test("ZK-ready sponsored-seat verifier adapter verifies Merkle inclusion and blocks nullifier replay", async () => {
  const cohortId = "cohort_winter_2026";
  const secret0 = "0102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f20";
  const secret1 = "a1a2a3a4a5a6a7a8a9aaabacadaeafb0b1b2b3b4b5b6b7b8b9babbbcbdbebfc0";
  const tree = buildCohortMerkleTree(cohortId, [
    deriveEligibilityCommitment({ secretHex: secret0, cohortId }),
    deriveEligibilityCommitment({ secretHex: secret1, cohortId }),
  ]);
  const proof = createSponsoredEligibilityProof({ secretHex: secret0, tree, leafIndex: 0 });
  const adapter = createZkVerifierAdapter("local-merkle-commitment");
  const used = new Set<string>();

  const ok = await adapter.verify({
    proof,
    expectedCohortId: cohortId,
    expectedMerkleRootHex: tree.rootHex,
    usedNullifiers: used,
  });
  assert.equal(ok.verified, true);
  used.add(ok.nullifierHex);

  const replay = await adapter.verify({
    proof,
    expectedCohortId: cohortId,
    expectedMerkleRootHex: tree.rootHex,
    usedNullifiers: used,
  });
  assert.equal(replay.verified, false);
  assert.equal(replay.reason, "nullifier_already_used");

  const swappedNullifier = await adapter.verify({
    proof: {
      ...proof,
      nullifierHex: "00000000000000000000000000000000000000000000000000000000000000ff",
    },
    expectedCohortId: cohortId,
    expectedMerkleRootHex: tree.rootHex,
    usedNullifiers: used,
  });
  assert.equal(swappedNullifier.verified, false);
  assert.equal(swappedNullifier.reason, "nullifier_leaf_mismatch");
});
