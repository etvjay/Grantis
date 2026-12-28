import { useState } from "react";
import { MotionConfig, motion } from "motion/react";
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  CheckCircleIcon,
  FingerprintIcon,
  HourglassIcon,
  IdentificationBadgeIcon,
  LockKeyIcon,
  ReceiptIcon,
  ShieldCheckIcon,
} from "@phosphor-icons/react";
import { BrandMark, MarketingHeader } from "./components/AppHeader";
import { BlurWords, PillBloom, ScrollBeam } from "./components/MotionPrimitives";
import { Link } from "./routing/router";

interface OverviewLandingProps {
  onNavigate: (to: string) => void;
}

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

const BASE_SETTLEMENT_URL =
  "https://stellar.expert/explorer/testnet/tx/7333aebb78aed6d7b7412e0f0997bf3734833dfece8d9bff72e4244729ea04b2";
const AXELAR_GRANT_URL =
  "https://stellar.expert/explorer/testnet/tx/207cac90505c69e2ae6788f86294504d1d8f34caa616dfa3ce53846988b27b00";
const PQC_TX_URL =
  "https://stellar.expert/explorer/testnet/tx/9ea2ffe93c15844f28e635ea2a5ad95015b724b84d0e15571607e3caf3aec1eb";
const ZK_TX_URL =
  "https://stellar.expert/explorer/testnet/tx/f76bb22a5bd70d8bfaf3ad73baaac6f9ddf275dc8ff88470e6031e5581bd91f4";
const SEAT_CANCEL_URL =
  "https://stellar.expert/explorer/testnet/tx/6711ecafd705184af1313ddbb321d0cc058047bae08de554e0d87c7070c9d91a";
const STELLAR_ROUTER_URL =
  "https://stellar.expert/explorer/testnet/contract/CCRFM5ENUV5EB4G6JYHRUTZHCGF4T5T5QOJIPCA3KM3L3HBFNROYKNIO";
const STELLAR_ESCROW_ROUTER_URL =
  "https://stellar.expert/explorer/testnet/contract/CBYOGABKOR7V7WRWGMGW2K5LETW2YAIXLVMDR75JZYTIH3LT355MFYI6";
const STELLAR_LOCAL_GRANT_URL =
  "https://stellar.expert/explorer/testnet/tx/5e6ad393801fb5e70fc5b49a14497b41e6b8f75a31b7fd6984f3748f6c2b17f9";
const FUJI_RECEIVER_URL =
  "https://testnet.snowtrace.io/address/0x9Cae918A2325121C141df0dA2C698f49Ce4C16B5";
const BASE_RECEIVER_URL =
  "https://sepolia.basescan.org/address/0xaeeE2dDB5C01538230D6ef359EC9cF56Bd473BCc";
const SEPOLIA_RECEIVER_URL =
  "https://sepolia.etherscan.io/address/0x8A8bB605e14128E7c5Ad3DBb4877874444f602a4";
const SOURCIFY_FUJI_V2_URL =
  "https://repo.sourcify.dev/43113/0x580347826406e936213645e79E71434EF7C0593e";
const GITHUB_REPO_URL = "https://github.com/etvjay/Grantis";

const EVIDENCE_ROWS = [
  {
    claim: "10 USDC paid is 10 USDC received on Stellar Testnet (no rounding drift)",
    env: "Fuji / Sepolia / Base Sepolia → Stellar",
    checked: "27 Dec 2026",
    linkLabel: "Settlement tx",
    url: BASE_SETTLEMENT_URL,
  },
  {
    claim: "Approval grants a 30-day native pass on Stellar Testnet; duplicate key reverts",
    env: "Stellar Testnet",
    checked: "27 Dec 2026",
    linkLabel: "Grant tx",
    url: STELLAR_LOCAL_GRANT_URL,
  },
  {
    claim: "Approval dispatches permission to Avalanche Fuji without a second payment",
    env: "Stellar → Avalanche Fuji",
    checked: "27 Dec 2026",
    linkLabel: "Axelar GMP tx",
    url: AXELAR_GRANT_URL,
  },
  {
    claim: "Multi-chain pass receivers registered for Fuji, Base Sepolia, and Ethereum Sepolia",
    env: "Stellar Testnet router",
    checked: "27 Dec 2026",
    linkLabel: "Router contract",
    url: STELLAR_ROUTER_URL,
  },
  {
    claim: "Hybrid Ed25519 + ML-DSA-65 attestation verified for a receipt",
    env: "Soroban Protocol 30",
    checked: "27 Dec 2026",
    linkLabel: "Attestation tx",
    url: PQC_TX_URL,
  },
  {
    claim:
      "Mutual-protection escrow v2: atomic 3/7 split + pass blocks chargebacks; decline or timeout refunds 100%",
    env: "Stellar Testnet (v2 escrow)",
    checked: "28 Dec 2026",
    linkLabel: "Escrow router",
    url: STELLAR_ESCROW_ROUTER_URL,
  },
  {
    claim: "Sponsored-seat cancellation restores 2 student + 2 sponsor USDC (contract balance 0)",
    env: "Stellar Testnet (separate flow)",
    checked: "27 Dec 2026",
    linkLabel: "Cancel tx",
    url: SEAT_CANCEL_URL,
  },
  {
    claim: "RPC outage fails closed with HTTP 503 access_unavailable (never false)",
    env: "Neon Function API",
    checked: "27 Dec 2026",
    linkLabel: "API docs",
    url: "/docs/api",
  },
  {
    claim: "ZK replay (#4) and tampered Merkle root (#3) revert on-chain",
    env: "Stellar Testnet",
    checked: "27 Dec 2026",
    linkLabel: "Verifier tx",
    url: ZK_TX_URL,
  },
] as const;

const FAQ_ITEMS = [
  {
    q: "Does payment guarantee entry?",
    a: "No. Receiving test USDC and granting access are separate decisions. A receipt reads “Paid · awaiting approval” until the studio explicitly approves and delivery of the 30-day pass is confirmed.",
  },
  {
    q: "Where do funds settle and where is the pass issued?",
    a: "Buyers pay test USDC from a Stellar wallet or an EVM wallet on Base Sepolia, Avalanche Fuji, or Ethereum Sepolia. Funds settle on Stellar Testnet. After approval, the 30-day pass is granted locally on Stellar Testnet or dispatched via Axelar GMP to Avalanche Fuji, Base Sepolia, or Ethereum Sepolia.",
  },
  {
    q: "What happens if delivery cannot be checked?",
    a: "Grantis fails closed. When an access RPC is unavailable, GET /v1/access/:wallet returns HTTP 503 access_unavailable — meaning “we can’t check right now,” never “you don’t have a pass” and never “access active.”",
  },
  {
    q: "How are buyers and studios both protected?",
    a: "GrantisEscrowRouter v2 holds settled USDC in time-locked escrow on Stellar Testnet. Buyers are protected by instant 100% refunds on studio decline and permissionless refund_expired after deadline (late approvals revert). Studios are protected because early refunds revert before deadline, passes only issue against funded escrow, and approved orders atomically pay the 3/7 split and permanently block chargebacks. (Sponsored-seat cancellation also restores 2 student + 2 sponsor USDC to 0 balance; reverse CCTP V2 bridge-back to EVM wallets is not yet wired.)",
  },
] as const;

const PROTOCOL30_CARDS = [
  {
    kicker: "Privacy",
    title: "ML-KEM-768 + SIWE",
    summary:
      "Share the receipt to prove you paid without exposing private invoice metadata or handing anyone your seat. Gated content enforces a wallet-signed SIWE session.",
    badge: "401 siwe_session_required",
    linkLabel: "Inspect API contract",
    url: "/docs/api",
    Icon: LockKeyIcon,
  },
  {
    kicker: "Post-Quantum",
    title: "ML-DSA-65 + Ed25519",
    summary:
      "Receipts are signed with both classic Ed25519 and FIPS 204 post-quantum ML-DSA-65, verified cross-language on Soroban Protocol 30 via GrantisPqAttestor.",
    badge: "CAEPHGAX…RFQNV5XB",
    linkLabel: "View attestation tx",
    url: PQC_TX_URL,
    Icon: ShieldCheckIcon,
  },
  {
    kicker: "Zero-Knowledge",
    title: "Circom Groth16 BN254",
    summary:
      "In the separate Stellar-only sponsored-seat flow, applicants prove Merkle eligibility once with a single-use nullifier (replay reverts #4, bad root reverts #3).",
    badge: "CCTS7WHO…IGKQ53LG",
    linkLabel: "View verifier tx",
    url: ZK_TX_URL,
    Icon: FingerprintIcon,
  },
] as const;

const NORTHSTAR_STEPS = [
  {
    step: 1,
    tab: "01 · Maya pays 10 USDC",
    kicker: "Track 1 settles · Track 2 waits",
    headline: "10.0000000 USDC lands on Stellar Testnet.",
    body: "Maya pays 10 test USDC from Base Sepolia. Circle CCTP V2 settles the exact amount into Northstar Design Studio’s unique invoice address on Stellar Testnet. Because payment never opens the door automatically, Maya’s receipt holds in waiting amber.",
    rail1Label: "Payment",
    rail1Value: "10.0000000 USDC received",
    rail1Tone: "verdigris" as const,
    rail2Label: "Access gate",
    rail2Value: "Paid · awaiting approval",
    rail2Tone: "copper" as const,
    split: "Pending studio sign-off",
    ctaLabel: "Open pending example",
    ctaTo: "/r/gr_pending_01",
  },
  {
    step: 2,
    tab: "02 · Studio approves (3 / 7)",
    kicker: "Explicit human decision",
    headline: "Northstar clicks Approve with a 3 / 7 split.",
    body: "Inside the studio queue, Northstar checks cohort capacity and signs one approval: 3 USDC allocated to the instructor, 7 USDC to @studio. No second payment moves; the router dispatches permission only.",
    rail1Label: "Settlement split",
    rail1Value: "3 instructor · 7 @studio",
    rail1Tone: "verdigris" as const,
    rail2Label: "Approval gate",
    rail2Value: "Signed · dispatching pass",
    rail2Tone: "copper" as const,
    split: "Approved via GrantisMultiChainRouter",
    ctaLabel: "Preview approval queue",
    ctaTo: "/app/studio",
  },
  {
    step: 3,
    tab: "03 · QR Pass flips active",
    kicker: "Verified active pass",
    headline: "The same receipt becomes a 30-day QR pass.",
    body: "Once the destination chain confirms the 30-day pass, Maya’s receipt and scannable QR code flip to active sage. Anyone can scan to re-check GET /v1/access in real time.",
    rail1Label: "Payment",
    rail1Value: "10.0000000 USDC settled",
    rail1Tone: "verdigris" as const,
    rail2Label: "Access pass",
    rail2Value: "Access active · 30 days",
    rail2Tone: "sage" as const,
    split: "Expires 2,592,000s after grant",
    ctaLabel: "View live granted receipt",
    ctaTo: "/r/ord_c15d545bb494",
  },
] as const;

export function OverviewLanding({ onNavigate }: OverviewLandingProps) {
  const [dockMode, setDockMode] = useState<"pending" | "approved">("pending");
  const [walkStep, setWalkStep] = useState<number>(0);
  const activeStep = NORTHSTAR_STEPS[walkStep];

  function jumpTo(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="gr-root">
        <MarketingHeader onNavigate={onNavigate} onJump={jumpTo} />

        {/* 01 · SCENE HERO */}
        <section className="gr-hero">
          <div className="gr-scene-bg" aria-hidden="true">
            <img
              src="/scene-hero.webp"
              alt=""
              width={1408}
              height={768}
              fetchPriority="high"
              className="gr-scene-bg-img"
            />
            <div className="gr-scene-veil gr-scene-veil-hero" />
          </div>

          <div className="gr-hero-center">
            <motion.span
              className="gr-eyebrow"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: EASE_OUT }}
            >
              Studio pass checkout · Testnet only
            </motion.span>

            <BlurWords
              as="h1"
              className="gr-display gr-display-xl"
              lines={["Paid is not", "granted."]}
              align="left"
              immediate
              delay={0.06}
            />

            <motion.p
              className="gr-subhead gr-hero-sub"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.52, delay: 0.28, ease: EASE_OUT }}
            >
              Buyers pay in test USDC from any supported wallet. The money settles on Stellar
              Testnet, but only the studio can activate a 30-day pass. One shareable receipt keeps
              both states distinct.
            </motion.p>

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "flex-start" }}>
              <PillBloom immediate delay={0.36}>
                <button
                  type="button"
                  className="gr-btn-light gr-btn-light-lg"
                  onClick={() => onNavigate("/@studio")}
                >
                  Try test checkout
                </button>
              </PillBloom>
              <motion.button
                type="button"
                className="gr-btn-ghost"
                style={{ padding: "11px 20px", fontSize: 14 }}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.46, delay: 0.44, ease: EASE_OUT }}
                onClick={() => onNavigate("/r/ord_c15d545bb494")}
              >
                View live receipt
              </motion.button>
            </div>
          </div>

          <div className="gr-hero-dock-wrap">
            <motion.div
              className="gr-hero-receipt-dock"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.58, delay: 0.4, ease: EASE_OUT }}
            >
              <div className="gr-hero-receipt-top">
                <span className="gr-card-kicker">
                  Example receipt · @studio · 10 test USDC
                </span>
                <div className="gr-dock-controls">
                  <Link
                    to={dockMode === "pending" ? "/r/gr_pending_01" : "/r/ord_c15d545bb494"}
                    onNavigate={onNavigate}
                    className="gr-mono gr-dock-link"
                  >
                    {dockMode === "pending" ? "/r/gr_pending_01" : "/r/ord_c15d545bb494"}
                  </Link>
                  <button
                    type="button"
                    className="gr-dock-toggle"
                    onClick={() =>
                      setDockMode((m) => (m === "pending" ? "approved" : "pending"))
                    }
                  >
                    {dockMode === "pending"
                      ? "Preview approved example"
                      : "View pending example"}
                  </button>
                </div>
              </div>

              <div className="gr-hero-receipt-grid">
                <div className="gr-hero-receipt-cell">
                  <div className="gr-card-kicker" style={{ marginBottom: 8 }}>
                    Payment
                  </div>
                  <span className="gr-state" data-state="settled">
                    <ReceiptIcon size={15} weight="regular" aria-hidden="true" />
                    10 USDC received on Stellar Testnet
                  </span>
                  <div className="gr-hero-receipt-meta">
                    Converted with integer math (0 rounding drift)
                  </div>
                </div>

                <div className="gr-hero-receipt-cell">
                  <div className="gr-card-kicker" style={{ marginBottom: 8 }}>
                    Access
                  </div>
                  {dockMode === "pending" ? (
                    <>
                      <span className="gr-state" data-state="waiting">
                        <HourglassIcon size={15} weight="regular" aria-hidden="true" />
                        Paid · awaiting approval
                      </span>
                      <div className="gr-hero-receipt-meta">
                        Do not pay again. Reopen this link after studio review.
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="gr-state" data-state="active">
                        <IdentificationBadgeIcon size={15} weight="regular" aria-hidden="true" />
                        Access active · 30 days
                      </span>
                      <div className="gr-hero-receipt-meta">
                        Confirmed on-chain after explicit studio approval.
                      </div>
                    </>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* 02 · DATED EVIDENCE STRIP */}
        <div className="gr-evidence-strip">
          <div className="gr-container gr-evidence-strip-inner">
            <span>Testnet only</span>
            <span className="gr-evidence-strip-sep">·</span>
            <span className="gr-tabular">Last verifier run: 29/29 passed, 27 Dec 2026</span>
            <span className="gr-evidence-strip-sep">·</span>
            <a
              href={SOURCIFY_FUJI_V2_URL}
              target="_blank"
              rel="noreferrer"
              className="gr-inline-link"
              style={{ fontSize: 12.5 }}
            >
              Source match, not a security audit
            </a>
            <span className="gr-evidence-strip-sep">·</span>
            <button
              type="button"
              className="gr-inline-link"
              style={{ fontSize: 12.5 }}
              onClick={() => jumpTo("proof")}
            >
              View evidence <ArrowRightIcon size={12} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* 03 · ONE ORDER WALKTHROUGH (3 sequential portals) */}
        <section id="solution" className="gr-band">
          <div className="gr-scene-bg" aria-hidden="true">
            <img
              src="/scene-walkthrough.webp"
              alt=""
              loading="lazy"
              className="gr-scene-bg-img"
            />
            <div className="gr-scene-veil" />
          </div>

          <div className="gr-container">
            <div className="gr-section-split-head">
              <div>
                <span className="gr-eyebrow" style={{ marginBottom: 12 }}>
                  How it works
                </span>
                <BlurWords
                  className="gr-display gr-display-lg"
                  lines={["One link. One order.", "One proof."]}
                  align="left"
                />
              </div>
              <button
                type="button"
                className="gr-btn-light"
                onClick={() => onNavigate("/@studio")}
              >
                Try test checkout
              </button>
            </div>

            <div className="gr-beam-wrap">
              <ScrollBeam />
              <div className="gr-timeline-grid">
                <div className="gr-timeline-step">
                  <span className="gr-eyebrow">01 · Pay</span>
                  <h3>Buyer pays 10 test USDC</h3>
                  <p>
                    The buyer pays on Base Sepolia, Avalanche Fuji, Ethereum Sepolia, or directly
                    from a Stellar wallet. Exact USDC settles into a unique invoice address on
                    Stellar Testnet.
                  </p>
                  <div className="gr-step-meta-box">
                    Receipt immediately shows <strong>Paid · awaiting approval</strong>.
                  </div>
                </div>

                <div className="gr-timeline-step">
                  <span className="gr-eyebrow gr-eyebrow-copper">02 · Studio decides</span>
                  <h3>Only the studio can say yes</h3>
                  <p>
                    Settled funds never open the door automatically. The studio reviews capacity
                    or instructor splits in the approval queue and explicitly signs approval.
                  </p>
                  <button
                    type="button"
                    className="gr-btn-ghost"
                    style={{ alignSelf: "flex-start" }}
                    onClick={() => onNavigate("/app/studio")}
                  >
                    Preview approval queue
                  </button>
                </div>

                <div className="gr-timeline-step">
                  <span className="gr-eyebrow">03 · Pass activates</span>
                  <h3>Delivery is confirmed on-chain</h3>
                  <p>
                    Approval sends permission, not a second payment. Once the destination confirms
                    the 30-day pass, the same receipt updates to <strong>Access active</strong>.
                  </p>
                  <div className="gr-step-meta-box">
                    If the check fails, access reads return <strong>HTTP 503</strong> — never{" "}
                    <code>false</code>.
                  </div>
                </div>
              </div>
            </div>

            <div className="gr-scope-line">
              <strong>Example route:</strong> Pay on Base Sepolia · Settle on Stellar Testnet ·
              Receive pass on Avalanche Fuji.{" "}
              <strong>Registered pass destinations:</strong> Stellar Testnet (native local pass),
              Avalanche Fuji, Base Sepolia, and Ethereum Sepolia.{" "}
              <Link to="/contracts" onNavigate={onNavigate} className="gr-inline-link">
                Inspect contracts <ArrowRightIcon size={12} aria-hidden="true" />
              </Link>
            </div>

            {/* Interactive Northstar Design Studio Walkthrough */}
            <div className="gr-northstar-card" aria-label="Northstar Design Studio walkthrough">
              <div className="gr-northstar-head">
                <div>
                  <span className="gr-card-kicker">
                    Interactive walkthrough · Northstar Design Studio (@studio)
                  </span>
                  <h3 className="gr-display gr-northstar-heading">
                    Watch one order cross the approval gate.
                  </h3>
                </div>
                <div className="gr-northstar-tabs" role="tablist" aria-label="Walkthrough steps">
                  {NORTHSTAR_STEPS.map((item, idx) => (
                    <button
                      key={item.tab}
                      type="button"
                      role="tab"
                      aria-selected={walkStep === idx}
                      className="gr-northstar-tab"
                      data-active={walkStep === idx ? "true" : "false"}
                      onClick={() => setWalkStep(idx)}
                    >
                      {item.tab}
                    </button>
                  ))}
                </div>
              </div>

              <div className="gr-northstar-grid">
                <div className="gr-northstar-copy">
                  <span className="gr-eyebrow" style={{ marginBottom: 10 }}>
                    {activeStep.kicker}
                  </span>
                  <h4>{activeStep.headline}</h4>
                  <p>{activeStep.body}</p>
                  <div
                    style={{
                      display: "flex",
                      gap: 12,
                      alignItems: "center",
                      flexWrap: "wrap",
                      marginTop: 18,
                    }}
                  >
                    <Link
                      to={activeStep.ctaTo}
                      onNavigate={onNavigate}
                      className="gr-btn-light"
                    >
                      {activeStep.ctaLabel}
                      <ArrowRightIcon size={13} aria-hidden="true" />
                    </Link>
                    <span className="gr-mono gr-northstar-split">{activeStep.split}</span>
                  </div>
                </div>

                <div className="gr-northstar-visual" data-tone={activeStep.rail2Tone}>
                  <div className="gr-northstar-seal">
                    <div className="gr-northstar-rail" data-tone={activeStep.rail1Tone}>
                      <span>{activeStep.rail1Label}</span>
                      <strong className="gr-mono">{activeStep.rail1Value}</strong>
                    </div>
                    <div className="gr-northstar-gap" aria-hidden="true">
                      <span>{walkStep === 2 ? "GRANTED" : walkStep === 1 ? "SIGNING" : "GATE"}</span>
                    </div>
                    <div className="gr-northstar-rail" data-tone={activeStep.rail2Tone}>
                      <span>{activeStep.rail2Label}</span>
                      <strong className="gr-mono">
                        {walkStep === 2 ? (
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                            <CheckCircleIcon size={15} weight="regular" aria-hidden="true" />
                            {activeStep.rail2Value}
                          </span>
                        ) : (
                          activeStep.rail2Value
                        )}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 03B · BUILT ON STELLAR PROTOCOL 30 (coffered ceiling + vertical light slits) */}
        <section id="stellar-p30" className="gr-band gr-band-compact">
          <div className="gr-scene-bg" aria-hidden="true">
            <img
              src="/scene-protocol.webp"
              alt=""
              loading="lazy"
              className="gr-scene-bg-img"
            />
            <div className="gr-scene-veil" />
          </div>

          <div className="gr-container">
            <div className="gr-section-split-head">
              <div>
                <span className="gr-eyebrow" style={{ marginBottom: 12 }}>
                  Why Stellar Protocol 30
                </span>
                <BlurWords
                  className="gr-display gr-display-md"
                  lines={["Privacy, post-quantum receipts,", "and zero-knowledge seats."]}
                  align="left"
                />
              </div>
              <Link to="/proofs" onNavigate={onNavigate} className="gr-btn-ghost">
                Full proof details <ArrowRightIcon size={13} aria-hidden="true" />
              </Link>
            </div>

            <div className="gr-p30-grid">
              {PROTOCOL30_CARDS.map(({ kicker, title, summary, badge, linkLabel, url, Icon }) => (
                <article key={kicker} className="gr-p30-card">
                  <div className="gr-p30-head">
                    <span className="gr-card-kicker">{kicker}</span>
                    <Icon size={18} weight="regular" className="gr-p30-icon" aria-hidden="true" />
                  </div>
                  <h3>{title}</h3>
                  <p>{summary}</p>
                  <div className="gr-p30-foot">
                    <span className="gr-mono gr-p30-badge">{badge}</span>
                    {url.startsWith("/") ? (
                      <Link to={url} onNavigate={onNavigate} className="gr-inline-link">
                        {linkLabel} <ArrowRightIcon size={12} aria-hidden="true" />
                      </Link>
                    ) : (
                      <a
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="gr-inline-link"
                      >
                        {linkLabel} <ArrowUpRightIcon size={12} aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 04 · RULED EVIDENCE TABLE (monolithic archive niches) */}
        <section id="proof" className="gr-band">
          <div className="gr-scene-bg" aria-hidden="true">
            <img
              src="/scene-evidence.webp"
              alt=""
              loading="lazy"
              className="gr-scene-bg-img"
            />
            <div className="gr-scene-veil gr-scene-veil-deep" />
          </div>

          <div className="gr-container">
            <div className="gr-section-split-head">
              <div>
                <span className="gr-eyebrow" style={{ marginBottom: 12 }}>
                  Evidence &amp; Scope
                </span>
                <BlurWords
                  className="gr-display gr-display-lg"
                  lines={["Verify each event", "independently."]}
                  align="left"
                />
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <Link to="/proofs" onNavigate={onNavigate} className="gr-btn-light">
                  Proof details
                </Link>
                <Link to="/contracts" onNavigate={onNavigate} className="gr-btn-ghost">
                  Contracts
                </Link>
              </div>
            </div>

            <div className="gr-evidence-table-wrap">
              <table className="gr-evidence-table">
                <thead>
                  <tr>
                    <th>Claim</th>
                    <th>Environment</th>
                    <th>Last checked</th>
                    <th>Evidence</th>
                  </tr>
                </thead>
                <tbody>
                  {EVIDENCE_ROWS.map((row) => (
                    <tr key={row.claim}>
                      <td>{row.claim}</td>
                      <td>{row.env}</td>
                      <td className="gr-mono gr-tabular" style={{ whiteSpace: "nowrap" }}>
                        {row.checked}
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        {row.url.startsWith("/") ? (
                          <Link
                            to={row.url}
                            onNavigate={onNavigate}
                            className="gr-inline-link"
                          >
                            {row.linkLabel} <ArrowRightIcon size={12} aria-hidden="true" />
                          </Link>
                        ) : (
                          <a
                            href={row.url}
                            target="_blank"
                            rel="noreferrer"
                            className="gr-inline-link"
                          >
                            {row.linkLabel} <ArrowUpRightIcon size={12} aria-hidden="true" />
                          </a>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* 05 · ROLE ENTRY POINTS (4 arched passageways) */}
        <section id="audience" className="gr-band gr-band-compact">
          <div className="gr-scene-bg" aria-hidden="true">
            <img
              src="/scene-roles.webp"
              alt=""
              loading="lazy"
              className="gr-scene-bg-img"
            />
            <div className="gr-scene-veil" />
          </div>

          <div className="gr-container">
            <div className="gr-section-head">
              <span className="gr-eyebrow">Start by task</span>
              <BlurWords
                className="gr-display gr-display-md"
                lines={["Built for every role", "on the same receipt."]}
              />
            </div>

            <div className="gr-audience-grid">
              <div className="gr-audience-card">
                <span className="gr-card-kicker">Buyer</span>
                <h4>&ldquo;I paid. Can I get in?&rdquo;</h4>
                <p>Check payment and pass status separately with no wallet required.</p>
                <button
                  type="button"
                  className="gr-inline-link"
                  onClick={() => onNavigate("/app/tickets")}
                >
                  Open my receipt <ArrowRightIcon size={13} aria-hidden="true" />
                </button>
              </div>
              <div className="gr-audience-card">
                <span className="gr-card-kicker">Studio</span>
                <h4>&ldquo;Can I control the last seat?&rdquo;</h4>
                <p>Review settled orders and explicitly approve before access starts.</p>
                <button
                  type="button"
                  className="gr-inline-link"
                  onClick={() => onNavigate("/app/studio")}
                >
                  Preview approval queue <ArrowRightIcon size={13} aria-hidden="true" />
                </button>
              </div>
              <div className="gr-audience-card">
                <span className="gr-card-kicker">Sponsor</span>
                <h4>&ldquo;What happens on cancel?&rdquo;</h4>
                <p>Separate Stellar-only flow: 2 student + 2 sponsor USDC restored cleanly.</p>
                <button
                  type="button"
                  className="gr-inline-link"
                  onClick={() => onNavigate("/app/studio/ticket")}
                >
                  See sponsored cancellation <ArrowRightIcon size={13} aria-hidden="true" />
                </button>
              </div>
              <div className="gr-audience-card">
                <span className="gr-card-kicker">Judge</span>
                <h4>&ldquo;What can I verify now?&rdquo;</h4>
                <p>Inspect a live settled and granted testnet order without signing in.</p>
                <button
                  type="button"
                  className="gr-inline-link"
                  onClick={() => onNavigate("/r/ord_c15d545bb494")}
                >
                  Verify a testnet order <ArrowRightIcon size={13} aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 06 · SHORT FAQ (stepped basalt gallery stair) */}
        <section id="faq" className="gr-band gr-band-compact">
          <div className="gr-scene-bg" aria-hidden="true">
            <img
              src="/scene-faq.webp"
              alt=""
              loading="lazy"
              className="gr-scene-bg-img"
            />
            <div className="gr-scene-veil" />
          </div>

          <div className="gr-container" style={{ maxWidth: 820 }}>
            <div className="gr-section-head">
              <span className="gr-eyebrow gr-eyebrow-copper">FAQ</span>
              <BlurWords
                className="gr-display gr-display-md"
                lines={["Straight answers."]}
              />
            </div>

            <div className="gr-faq-list">
              {FAQ_ITEMS.map((item, idx) => (
                <details key={item.q} className="gr-faq-details" open={idx === 0}>
                  <summary>{item.q}</summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* 07 · CLOSING PAVILION + ARCHITECTURAL FOOTER */}
        <footer className="gr-closing">
          <div className="gr-scene-bg" aria-hidden="true">
            <img
              src="/scene-footer.webp"
              alt=""
              loading="lazy"
              className="gr-scene-bg-img"
            />
            <div className="gr-scene-veil gr-scene-veil-footer" />
          </div>

          <div className="gr-container">
            <div className="gr-closing-cta">
              <span className="gr-eyebrow">Stellar Hacks · Full Orbit</span>
              <BlurWords
                className="gr-display gr-display-lg"
                lines={["See where the 10 USDC landed.", "Then check who opened the door."]}
              />
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
                <PillBloom delay={0.14}>
                  <Link
                    to="/@studio"
                    onNavigate={onNavigate}
                    className="gr-btn-light gr-btn-light-lg"
                  >
                    Try test checkout
                  </Link>
                </PillBloom>
                <Link
                  to="/docs"
                  onNavigate={onNavigate}
                  className="gr-btn-ghost"
                  style={{ padding: "11px 20px", fontSize: 14 }}
                >
                  Read developer docs
                </Link>
              </div>
            </div>

            <div className="gr-footer-grid">
              <div>
                <div className="gr-brand" style={{ marginBottom: 14 }}>
                  <span className="gr-brand-mark" aria-hidden="true">
                    <BrandMark />
                  </span>
                  Grantis
                </div>
                <p className="gr-footer-note">
                  Testnet-only prototype for Stellar Hacks: Full Orbit. Use test tokens only. No
                  mainnet service or security audit is claimed; Sourcify verification is source
                  match only.
                </p>
              </div>
              <div className="gr-footer-col">
                <h5>Product</h5>
                <Link to="/@studio" onNavigate={onNavigate}>Test checkout</Link>
                <Link to="/r" onNavigate={onNavigate}>Receipt lookup</Link>
                <Link to="/app/studio" onNavigate={onNavigate}>Sample approval queue</Link>
                <Link to="/connect" onNavigate={onNavigate}>Sign in to manage</Link>
              </div>
              <div className="gr-footer-col">
                <h5>Documentation</h5>
                <Link to="/docs" onNavigate={onNavigate}>Docs overview</Link>
                <Link to="/docs/sdk" onNavigate={onNavigate}>@grantis-stellar/sdk</Link>
                <Link to="/proofs" onNavigate={onNavigate}>PQC &amp; ZK proofs</Link>
                <Link to="/contracts" onNavigate={onNavigate}>Contracts registry</Link>
              </div>
              <div className="gr-footer-col">
                <h5>Source &amp; Explorers</h5>
                <a href={GITHUB_REPO_URL} target="_blank" rel="noreferrer">GitHub repo</a>
                <a href={STELLAR_ROUTER_URL} target="_blank" rel="noreferrer">Multi-chain router</a>
                <a href={FUJI_RECEIVER_URL} target="_blank" rel="noreferrer">Fuji receiver</a>
                <a href={BASE_RECEIVER_URL} target="_blank" rel="noreferrer">Base Sepolia receiver</a>
                <a href={SEPOLIA_RECEIVER_URL} target="_blank" rel="noreferrer">Sepolia receiver</a>
              </div>
            </div>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
