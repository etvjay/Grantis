import { useState } from "react";
import {
  GRANTIS_CORE_STORY,
  ORDER_LIFECYCLE_STAGES,
  getCapabilitiesForStage,
} from "@grantis-stellar/protocol/core";
import {
  PQC_ALGORITHM_SUITE,
  generateHybridSigningKeyPair,
  signHybridReceiptAttestation,
  verifyHybridReceiptAttestation,
  type HybridReceiptAttestation,
  type HybridAttestationVerifyResult,
} from "@grantis-stellar/protocol/pqc";
import {
  buildCohortMerkleTree,
  createSponsoredEligibilityProof,
  createZkVerifierAdapter,
  deriveEligibilityCommitment,
  type ZkVerificationResult,
} from "@grantis-stellar/protocol/zk-verifier";
import { CheckCircleIcon, ShieldCheckIcon, LockKeyIcon, WarningCircleIcon } from "@phosphor-icons/react";

const STATUS_LABEL: Record<string, string> = {
  live_testnet: "Live testnet",
  live_enforced: "Enforced",
  env_gated: "Env-gated",
  archived: "Archived",
};

interface UnifiedCorePanelProps {
  orderId?: string;
  merchantHandle?: string;
  sourceChain?: string;
  paymentStatus?: string;
  grantStatus?: string;
}

export function UnifiedCorePanel({
  orderId = "gr_pending_01",
  merchantHandle = "@studio",
  sourceChain = "base-sepolia",
  paymentStatus = "paid",
  grantStatus = "awaiting_approval",
}: UnifiedCorePanelProps) {
  const [pqcResult, setPqcResult] = useState<{
    attestation: HybridReceiptAttestation;
    validCheck: HybridAttestationVerifyResult;
    tamperCheck: HybridAttestationVerifyResult;
  } | null>(null);
  const [pqcBusy, setPqcBusy] = useState(false);

  const [zkResult, setZkResult] = useState<{
    firstCheck: ZkVerificationResult;
    replayCheck: ZkVerificationResult;
  } | null>(null);
  const [zkBusy, setZkBusy] = useState(false);

  function runPqcCheck() {
    setPqcBusy(true);
    setTimeout(() => {
      try {
        const keys = generateHybridSigningKeyPair();
        const att = signHybridReceiptAttestation(
          {
            orderId,
            merchantHandle,
            sourceChain,
            settlementChain: "stellar-testnet",
            amountUsdcUnits: "10000000",
            paymentStatus,
            grantStatus,
            issuedAt: new Date().toISOString(),
          },
          keys,
        );
        const validCheck = verifyHybridReceiptAttestation(att, {
          ed25519PublicKeyHex: keys.ed25519PublicKeyHex,
          mlDsa65PublicKeyHex: keys.mlDsa65PublicKeyHex,
        });
        const tamperCheck = verifyHybridReceiptAttestation(
          {
            ...att,
            payload: { ...att.payload, amountUsdcUnits: "99000000" },
          },
          {
            ed25519PublicKeyHex: keys.ed25519PublicKeyHex,
            mlDsa65PublicKeyHex: keys.mlDsa65PublicKeyHex,
          },
        );
        setPqcResult({ attestation: att, validCheck, tamperCheck });
      } finally {
        setPqcBusy(false);
      }
    }, 10);
  }

  async function runZkCheck() {
    setZkBusy(true);
    try {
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
      const firstCheck = await adapter.verify({
        proof,
        expectedCohortId: cohortId,
        expectedMerkleRootHex: tree.rootHex,
        usedNullifiers: used,
      });
      used.add(firstCheck.nullifierHex);
      const replayCheck = await adapter.verify({
        proof,
        expectedCohortId: cohortId,
        expectedMerkleRootHex: tree.rootHex,
        usedNullifiers: used,
      });
      setZkResult({ firstCheck, replayCheck });
    } finally {
      setZkBusy(false);
    }
  }

  return (
    <section
      className="gr-plate"
      data-level="2"
      style={{ padding: 22, marginTop: 18 }}
      aria-label="Unified Grantis core lifecycle and cryptographic enforcement"
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
        <div>
          <span className="gr-eyebrow">One Order Lifecycle</span>
          <h2 className="gr-display" style={{ fontSize: 24, margin: "4px 0 4px" }}>
            {GRANTIS_CORE_STORY.tagline}
          </h2>
          <p style={{ margin: 0, fontSize: 13.5, color: "var(--ink-secondary)", maxWidth: 640 }}>
            Every live contract, SDK module, and verifier attaches to this five-stage order lifecycle.
          </p>
        </div>
        <span className="gr-badge" data-status="waiting">
          {GRANTIS_CORE_STORY.environmentLabel}
        </span>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))",
          gap: 10,
          marginBottom: 18,
        }}
      >
        {ORDER_LIFECYCLE_STAGES.map((stage) => {
          const caps = getCapabilitiesForStage(stage.id);
          return (
            <div
              key={stage.id}
              style={{
                padding: 12,
                borderRadius: 10,
                background: "var(--surface-2)",
                border: "1px solid var(--rule)",
              }}
            >
              <div className="gr-mono" style={{ fontSize: 11, color: "var(--ink-muted)", marginBottom: 4 }}>
                0{stage.order} · {stage.label}
              </div>
              <div style={{ fontSize: 12.5, fontWeight: 500, color: "var(--ink-primary)", marginBottom: 8 }}>
                {stage.question}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {caps.map((cap) => (
                  <div key={cap.id} style={{ fontSize: 11.5, color: "var(--ink-secondary)", display: "flex", justifyContent: "space-between", gap: 6 }}>
                    <span>{cap.title}</span>
                    <span className="gr-mono" style={{ fontSize: 10, color: "var(--ink-muted)", whiteSpace: "nowrap" }}>
                      {STATUS_LABEL[cap.status]}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 12 }}>
        <div style={{ padding: 14, borderRadius: 10, background: "var(--surface-2)", border: "1px solid var(--rule)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
            <ShieldCheckIcon size={17} aria-hidden="true" />
            <strong style={{ fontSize: 13.5 }}>Hybrid PQC Receipt Attestation</strong>
          </div>
          <p style={{ margin: "0 0 10px", fontSize: 12.5, color: "var(--ink-secondary)" }}>
            Enforced with <strong>{PQC_ALGORITHM_SUITE.signatureSuite}</strong> in pure JS/TS. Stellar Protocol 30
            activated native ML-DSA-65 on Testnet (Nov 3, 2026); Grantis signs &amp; verifies off-chain today.
          </p>
          <button type="button" className="gr-btn-ghost" onClick={runPqcCheck} disabled={pqcBusy}>
            {pqcBusy ? "Signing…" : "Sign & verify hybrid receipt"}
          </button>
          {pqcResult && (
            <div style={{ marginTop: 10, fontSize: 12, display: "grid", gap: 4 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, color: pqcResult.validCheck.valid ? "var(--status-active-fg)" : "var(--status-closed-fg)" }}>
                <CheckCircleIcon size={14} aria-hidden="true" />
                <span>
                  Original: Ed25519 {pqcResult.validCheck.ed25519Valid ? "OK" : "FAIL"} · ML-DSA-65{" "}
                  {pqcResult.validCheck.mlDsa65Valid ? "OK" : "FAIL"}
                </span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--status-waiting-fg)" }}>
                <WarningCircleIcon size={14} aria-hidden="true" />
                <span>Tampered amount rejected: {pqcResult.tamperCheck.reason}</span>
              </div>
              <div className="gr-mono" style={{ fontSize: 11, color: "var(--ink-muted)", wordBreak: "break-all" }}>
                SHA-256: {pqcResult.attestation.commitmentHashHex.slice(0, 24)}…
              </div>
            </div>
          )}
        </div>

        <div style={{ padding: 14, borderRadius: 10, background: "var(--surface-2)", border: "1px solid var(--rule)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
            <LockKeyIcon size={17} aria-hidden="true" />
            <strong style={{ fontSize: 13.5 }}>ZK Sponsored-Seat Verifier</strong>
          </div>
          <p style={{ margin: "0 0 10px", fontSize: 12.5, color: "var(--ink-secondary)" }}>
            Checks cohort eligibility via Merkle inclusion + single-use nullifier without exposing PII or aid documents.
            Prevents double-claiming sponsored seats.
          </p>
          <button type="button" className="gr-btn-ghost" onClick={runZkCheck} disabled={zkBusy}>
            {zkBusy ? "Verifying…" : "Verify eligibility & replay guard"}
          </button>
          {zkResult && (
            <div style={{ marginTop: 10, fontSize: 12, display: "grid", gap: 4 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, color: zkResult.firstCheck.verified ? "var(--status-active-fg)" : "var(--status-closed-fg)" }}>
                <CheckCircleIcon size={14} aria-hidden="true" />
                <span>First claim verified (nullifier issued)</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--status-waiting-fg)" }}>
                <WarningCircleIcon size={14} aria-hidden="true" />
                <span>Replay rejected: {zkResult.replayCheck.reason}</span>
              </div>
              <div className="gr-mono" style={{ fontSize: 11, color: "var(--ink-muted)", wordBreak: "break-all" }}>
                Nullifier: {zkResult.firstCheck.nullifierHex.slice(0, 24)}…
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
