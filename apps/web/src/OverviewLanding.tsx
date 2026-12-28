import { useState } from "react";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
import { BrandMark, MarketingHeader } from "./components/AppHeader";
import { Link } from "./routing/router";

interface OverviewLandingProps {
  onNavigate: (to: string) => void;
}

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

const WALKTHROUGH_STEPS = [
  {
    index: "01",
    tab: "Maya pays 10 test USDC",
    kicker: "Current step · Settlement received, access waiting",
    headline: "10 USDC lands on Stellar Testnet.",
    body: "Maya pays 10 test USDC from Base Sepolia. Circle CCTP V2 settles the exact amount into Northstar Design Studio’s unique invoice address on Stellar Testnet. Because payment never opens the door automatically, her receipt holds in awaiting approval.",
    paymentState: "10 USDC received",
    paymentTone: "settled" as const,
    accessState: "Paid · awaiting approval",
    accessTone: "waiting" as const,
    note: "No need to pay again. Check back here once the studio decides.",
    settlement: "Exact amount received",
    ctaLabel: "Open pending example",
    ctaTo: "/r/gr_pending_01",
  },
  {
    index: "02",
    tab: "Studio approves (3 / 7 split)",
    kicker: "Current step · Explicit human decision",
    headline: "Northstar signs Approve with a 3 / 7 split.",
    body: "Inside the studio queue, Northstar verifies cohort capacity and signs one approval: 3 USDC allocated to the instructor, 7 USDC to @studio. No second payment moves; the router dispatches permission only.",
    paymentState: "3 instructor · 7 @studio allocated",
    paymentTone: "settled" as const,
    accessState: "Signed · dispatching 30-day pass",
    accessTone: "waiting" as const,
    note: "Dispatched via GrantisMultiChainRouter.",
    settlement: "Single approval key · replay reverts #5",
    ctaLabel: "Preview approval queue",
    ctaTo: "/app/studio",
  },
  {
    index: "03",
    tab: "Access activates for 30 days",
    kicker: "Current step · Destination confirmed",
    headline: "The same receipt becomes an active 30-day pass.",
    body: "Once the destination chain confirms the 30-day pass, Maya’s receipt and scannable QR code update to active. Anyone can scan the receipt link to re-check GET /v1/access/:wallet in real time.",
    paymentState: "10 USDC settled",
    paymentTone: "settled" as const,
    accessState: "Access active · 30 days",
    accessTone: "active" as const,
    note: "Expires 2,592,000 seconds after grant confirmation.",
    settlement: "Confirmed on-chain · fail-closed HTTP 503",
    ctaLabel: "View live granted receipt",
    ctaTo: "/r/ord_c15d545bb494",
  },
] as const;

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

const ROLE_ENTRIES = [
  {
    role: "Buyer",
    note: "",
    desc: "Check payment and pass status separately with no wallet required.",
    verb: "Open my receipt",
    to: "/app/tickets",
  },
  {
    role: "Studio",
    note: "",
    desc: "Review settled orders and explicitly approve before access starts.",
    verb: "Preview approval queue",
    to: "/app/studio",
  },
  {
    role: "Sponsor",
    note: "Separate Stellar-only flow",
    desc: "On cancellation, 2 student + 2 sponsor test USDC restore cleanly to balance 0.",
    verb: "See sponsored cancellation",
    to: "/app/studio/ticket",
  },
  {
    role: "Judge",
    note: "Read-only verification",
    desc: "Inspect a live settled and granted testnet order without signing in.",
    verb: "Verify a testnet order",
    to: "/r/ord_c15d545bb494",
  },
] as const;

const FAQ_ITEMS = [
  {
    q: "Does paying grant access?",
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
    a: "The studio approves each order before a pass starts, so nobody gets in by mistake. We are building an escrow that will hold your payment and refund it if the studio declines. It is not live in checkout yet.",
  },
] as const;

export function OverviewLanding({ onNavigate }: OverviewLandingProps) {
  const [heroMode, setHeroMode] = useState<"pending" | "approved">("pending");
  const [walkIndex, setWalkIndex] = useState<number>(0);
  const prefersReducedMotion = useReducedMotion();
  const activeStep = WALKTHROUGH_STEPS[walkIndex];

  function jumpTo(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="gr-root">
        <MarketingHeader onNavigate={onNavigate} onJump={jumpTo} />

        {/* 01 · HERO — 6:6 split on #0A0A09; unoccluded photograph on right */}
        <section className="gr-hero-split" aria-labelledby="hero-heading">
          <div className="gr-hero-copy-col">
            <span className="gr-eyebrow">Studio pass checkout · Testnet only</span>

            <h1 id="hero-heading" className="gr-display gr-display-xl">
              Paid is not
              <br />
              granted.
            </h1>

            <p className="gr-lead">
              Take payment now. Decide who gets in after. Buyers pay in USDC, the studio approves,
              and one receipt shows both. Wallet payments settle immediately and cannot place a
              card hold, so Grantis holds access approval until the studio confirms.
            </p>

            <div className="gr-hero-actions">
              <Link
                to="/r/ord_c15d545bb494"
                onNavigate={onNavigate}
                className="gr-btn-light gr-btn-light-lg"
              >
                See a live receipt
              </Link>
              <Link
                to="/@studio"
                onNavigate={onNavigate}
                className="gr-text-link"
              >
                Try the checkout
              </Link>
            </div>

            {/* Flat two-line receipt on #151411 — zero backdrop blur, single horizontal rule */}
            <div className="gr-receipt-sample" aria-label="Example receipt preview">
              <div className="gr-receipt-sample-head">
                <span className="gr-mono">
                  Sample · @studio ·{" "}
                  <Link
                    to={heroMode === "pending" ? "/r/gr_pending_01" : "/r/ord_c15d545bb494"}
                    onNavigate={onNavigate}
                    className="gr-text-link"
                    style={{ fontSize: 12 }}
                  >
                    {heroMode === "pending" ? "/r/gr_pending_01" : "/r/ord_c15d545bb494"}
                  </Link>
                </span>
                <button
                  type="button"
                  className="gr-text-link"
                  style={{ fontSize: 12 }}
                  onClick={() =>
                    setHeroMode((m) => (m === "pending" ? "approved" : "pending"))
                  }
                >
                  {heroMode === "pending"
                    ? "See it approved"
                    : "Preview pending state"}
                </button>
              </div>

              <div className="gr-receipt-sample-row">
                <span className="gr-receipt-sample-key">Payment</span>
                <div className="gr-receipt-sample-val">
                  <span className="gr-state-label gr-mono" data-state="settled">
                    10 USDC received
                  </span>
                  <span className="gr-receipt-sample-note">
                    Exact amount received
                  </span>
                </div>
              </div>

              <div className="gr-receipt-sample-row">
                <span className="gr-receipt-sample-key">Access</span>
                <div className="gr-receipt-sample-val">
                  {heroMode === "pending" ? (
                    <>
                      <span className="gr-state-label" data-state="waiting">
                        Paid · awaiting approval
                      </span>
                      <span className="gr-receipt-sample-note">
                        No need to pay again. Check back here once the studio decides.
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="gr-state-label" data-state="active">
                        Access active · 30 days
                      </span>
                      <span className="gr-receipt-sample-note">
                        Confirmed on-chain after explicit studio approval.
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          <figure className="gr-hero-media-col" style={{ margin: 0 }}>
            <img
              src="/scene-hero.webp"
              alt=""
              width={1672}
              height={941}
              fetchPriority="high"
            />
          </figure>
        </section>

        {/* Quiet status strip */}
        <div className="gr-evidence-bar">
          <div className="gr-shell gr-evidence-bar-inner">
            <span className="gr-tabular">
              Testnet only · Last verifier run: 29/29 passed, 27 Dec 2026
            </span>
            <div style={{ display: "flex", gap: 20, flexWrap: "wrap", alignItems: "center" }}>
              <a
                href={SOURCIFY_FUJI_V2_URL}
                target="_blank"
                rel="noreferrer"
                className="gr-text-link"
                style={{ fontSize: 13 }}
              >
                Source match, not a security audit
              </a>
              <button
                type="button"
                className="gr-text-link"
                style={{ fontSize: 13 }}
                onClick={() => jumpTo("proof")}
              >
                See the proof
              </button>
            </div>
          </div>
        </div>

        {/* Real product screenshot — live receipt ord_c15d545bb494 */}
        <section className="gr-band gr-band-b" style={{ paddingBlock: "48px" }}>
          <div className="gr-shell">
            <figure style={{ margin: 0 }}>
              <img
                src="/product-receipt.png"
                alt="Live Grantis receipt ord_c15d545bb494 showing QR pass, Active 30-day pass status, and expiry date"
                width={1440}
                height={900}
                loading="lazy"
                style={{
                  display: "block",
                  width: "100%",
                  height: "auto",
                  border: "1px solid #39362e",
                  borderRadius: "2px",
                  background: "#0a0a09",
                }}
              />
              <figcaption
                style={{
                  marginTop: 10,
                  fontSize: 12.5,
                  color: "#ada79c",
                  display: "flex",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <span>Live receipt · ord_c15d545bb494 (QR code, status, and expiry at the top)</span>
                <Link to="/r/ord_c15d545bb494" onNavigate={onNavigate} className="gr-text-link">
                  Open live receipt
                </Link>
              </figcaption>
            </figure>
          </div>
        </section>

        {/* 02 · HOW IT WORKS / WALKTHROUGH — 4:8 split on #0E0E0C */}
        <section id="solution" className="gr-band gr-band-a">
          <div className="gr-shell">
            <div className="gr-walk-grid">
              <div>
                <span className="gr-eyebrow">How it works</span>
                <h2 className="gr-display gr-display-lg" style={{ marginTop: 12 }}>
                  One link. One order. One proof.
                </h2>
                <p className="gr-body" style={{ marginTop: 14 }}>
                  Follow Northstar Design Studio (<span className="gr-mono">@studio</span>) as a
                  single order crosses the approval gate without moving a second payment.
                </p>

                <div
                  className="gr-walk-steps"
                  role="tablist"
                  aria-label="Order lifecycle steps"
                >
                  {WALKTHROUGH_STEPS.map((step, idx) => (
                    <button
                      key={step.index}
                      type="button"
                      role="tab"
                      aria-selected={walkIndex === idx}
                      className="gr-walk-step-btn"
                      onClick={() => setWalkIndex(idx)}
                    >
                      <small>{step.index}</small>
                      <strong>{step.tab}</strong>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="gr-walk-panel" aria-live="polite">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={activeStep.index}
                      initial={prefersReducedMotion ? false : { opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={prefersReducedMotion ? undefined : { opacity: 0 }}
                      transition={{ duration: prefersReducedMotion ? 0 : 0.14 }}
                    >
                      <span className="gr-eyebrow">{activeStep.kicker}</span>
                      <h3>{activeStep.headline}</h3>
                      <p className="gr-body">{activeStep.body}</p>

                      <dl className="gr-walk-dl">
                        <div className="gr-walk-dl-row">
                          <dt>Payment</dt>
                          <dd>
                            <span
                              className="gr-state-label gr-mono"
                              data-state={activeStep.paymentTone}
                            >
                              {activeStep.paymentState}
                            </span>
                          </dd>
                        </div>
                        <div className="gr-walk-dl-row">
                          <dt>Access gate</dt>
                          <dd>
                            <span
                              className="gr-state-label"
                              data-state={activeStep.accessTone}
                            >
                              {activeStep.accessState}
                            </span>
                            <div className="gr-receipt-sample-note" style={{ marginTop: 4 }}>
                              {activeStep.note}
                            </div>
                          </dd>
                        </div>
                        <div className="gr-walk-dl-row">
                          <dt>Verification</dt>
                          <dd className="gr-mono" style={{ fontSize: 13 }}>
                            {activeStep.settlement}
                          </dd>
                        </div>
                      </dl>

                      <div className="gr-walk-foot">
                        <Link
                          to={activeStep.ctaTo}
                          onNavigate={onNavigate}
                          className="gr-btn-light"
                        >
                          {activeStep.ctaLabel}
                        </Link>
                        <span className="gr-mono" style={{ fontSize: 12, color: "var(--gr-ink-dim)" }}>
                          Step {activeStep.index} of 03
                        </span>
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </div>

                <p className="gr-scope-note">
                  <strong>Example route:</strong> Pay on Base Sepolia · Settle on Stellar Testnet ·
                  Receive pass on Avalanche Fuji. <strong>Registered destinations:</strong> Stellar
                  Testnet (native pass), Avalanche Fuji, Base Sepolia, and Ethereum Sepolia.{" "}
                  <Link to="/contracts" onNavigate={onNavigate} className="gr-text-link">
                    Inspect contracts
                  </Link>
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 03 · PROTOCOL 30 — 40:60 editorial split; photo left, ruled <dl> right */}
        <section id="stellar-p30" className="gr-p30-split" aria-labelledby="p30-heading">
          <figure className="gr-p30-media" style={{ margin: 0 }}>
            <img
              src="/scene-protocol.webp"
              alt=""
              width={1672}
              height={941}
              loading="lazy"
            />
          </figure>

          <div className="gr-p30-copy">
            <span className="gr-eyebrow">Verification environment</span>
            <h2 id="p30-heading" className="gr-display gr-display-lg">
              How every receipt is checked
            </h2>
            <p className="gr-body">
              Soroban Protocol 30 is the verification environment; the 30-day pass is the access
              duration after studio approval. No mainnet service or security audit is claimed.
            </p>

            <dl className="gr-spec-dl">
              <div className="gr-spec-dl-row">
                <dt>
                  Privacy &amp; access gate
                  <span>ML-KEM-768 + SIWE</span>
                </dt>
                <dd>
                  Share a receipt to prove payment without exposing private invoice metadata.
                  Gated content enforces a wallet-signed SIWE session (returns{" "}
                  <code className="gr-mono">401 siwe_session_required</code>).
                  <Link to="/docs/api" onNavigate={onNavigate} className="gr-text-link">
                    Inspect API contract
                  </Link>
                </dd>
              </div>

              <div className="gr-spec-dl-row">
                <dt>
                  Post-quantum receipts
                  <span>CAEPHGAX…RFQNV5XB</span>
                </dt>
                <dd>
                  Receipts carry hybrid classic Ed25519 and FIPS 204 ML-DSA-65 signatures, verified
                  cross-language via GrantisPqAttestor.
                  <a
                    href={PQC_TX_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="gr-text-link"
                  >
                    Attestation tx
                  </a>
                </dd>
              </div>

              <div className="gr-spec-dl-row">
                <dt>
                  Sponsored-seat ZK
                  <span>Separate Stellar-only flow</span>
                </dt>
                <dd>
                  Circom Groth16 (BN254) Merkle eligibility check with single-use nullifier
                  (<code className="gr-mono">CCTS7WHO…IGKQ53LG</code>). Replay reverts{" "}
                  <code className="gr-mono">#4</code>; tampered root reverts{" "}
                  <code className="gr-mono">#3</code>.
                  <a
                    href={ZK_TX_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="gr-text-link"
                  >
                    Verifier tx
                  </a>
                </dd>
              </div>

              <div className="gr-spec-dl-row">
                <dt>
                  Escrow router v2
                  <span>CBYOGABK…55MFYI6</span>
                </dt>
                <dd>
                  Settled USDC sits in time-locked escrow on Stellar Testnet. Atomic 3/7 split +
                  pass blocks chargebacks; decline or timeout refunds 100%. Reverse CCTP V2
                  bridge-back to EVM wallets is not yet wired.
                  <a
                    href={STELLAR_ESCROW_ROUTER_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="gr-text-link"
                  >
                    Escrow router contract
                  </a>
                </dd>
              </div>
            </dl>

            <div>
              <Link to="/proofs" onNavigate={onNavigate} className="gr-btn-ghost">
                View full proof details
              </Link>
            </div>
          </div>
        </section>

        {/* Unoccluded architectural interlude 2 — archive niches */}
        <figure className="gr-plate-wide">
          <img
            src="/scene-evidence.webp"
            alt=""
            width={1672}
            height={941}
            loading="lazy"
          />
        </figure>

        {/* 04 · EVIDENCE LEDGER — full solid #151411 band, zero outer box */}
        <section id="proof" className="gr-band gr-band-b">
          <div className="gr-shell">
            <div className="gr-ledger-head">
              <div>
                <span className="gr-eyebrow">Evidence ledger</span>
                <h2 className="gr-display gr-display-lg" style={{ marginTop: 12 }}>
                  Verify each event independently.
                </h2>
              </div>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                <Link to="/proofs" onNavigate={onNavigate} className="gr-btn-light">
                  Proof details
                </Link>
                <Link to="/contracts" onNavigate={onNavigate} className="gr-btn-ghost">
                  Contracts registry
                </Link>
              </div>
            </div>

            <div
              className="gr-ledger-scroll"
              role="region"
              aria-label="Verification ledger"
              tabIndex={0}
            >
              <table className="gr-ledger-table">
                <caption>
                  Public testnet records verified directly on Stellar Testnet, Avalanche Fuji,
                  Base Sepolia, and Ethereum Sepolia.
                </caption>
                <colgroup>
                  <col className="col-claim" />
                  <col className="col-env" />
                  <col className="col-date" />
                  <col className="col-link" />
                </colgroup>
                <thead>
                  <tr>
                    <th scope="col">Claim</th>
                    <th scope="col">Environment</th>
                    <th scope="col">Last checked</th>
                    <th scope="col" className="gr-col-link">
                      Evidence
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {EVIDENCE_ROWS.map((row) => (
                    <tr key={row.claim}>
                      <th scope="row">{row.claim}</th>
                      <td className="gr-col-env">{row.env}</td>
                      <td className="gr-col-date gr-tabular">{row.checked}</td>
                      <td className="gr-col-link">
                        {row.url.startsWith("/") ? (
                          <Link
                            to={row.url}
                            onNavigate={onNavigate}
                            className="gr-text-link"
                          >
                            {row.linkLabel}
                          </Link>
                        ) : (
                          <a
                            href={row.url}
                            target="_blank"
                            rel="noreferrer"
                            className="gr-text-link"
                          >
                            {row.linkLabel}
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

        {/* 05 · ROLE DIRECTORY — 5:7 split on #0E0E0C; 4 arches left, ruled rows right */}
        <section id="audience" className="gr-band gr-band-a">
          <div className="gr-shell">
            <div className="gr-roles-grid">
              <figure className="gr-roles-media" style={{ margin: 0 }}>
                <img
                  src="/product-queue.png"
                  alt="Grantis studio approval queue on mobile showing stacked order cards and Menu drawer"
                  width={390}
                  height={844}
                  loading="lazy"
                  style={{
                    display: "block",
                    width: "100%",
                    maxWidth: "340px",
                    height: "auto",
                    margin: "0 auto",
                    border: "1px solid #39362e",
                    borderRadius: "2px",
                    background: "#0a0a09",
                  }}
                />
                <figcaption style={{ marginTop: 10, fontSize: 12.5, color: "#ada79c", textAlign: "center" }}>
                  Studio approval queue on mobile
                </figcaption>
              </figure>

              <div>
                <span className="gr-eyebrow">Start by task</span>
                <h2 className="gr-display gr-display-md" style={{ marginTop: 12 }}>
                  What do you want to do?
                </h2>

                <div className="gr-role-list">
                  {ROLE_ENTRIES.map((entry) => (
                    <Link
                      key={entry.role}
                      to={entry.to}
                      onNavigate={onNavigate}
                      className="gr-role-row"
                    >
                      <div className="gr-role-row-meta">
                        <div className="gr-role-row-title">
                          <strong>{entry.role}</strong>
                          {entry.note ? <span>{entry.note}</span> : null}
                        </div>
                        <span className="gr-role-row-desc">{entry.desc}</span>
                      </div>
                      <span className="gr-role-row-verb">{entry.verb}</span>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 06 · FAQ — 4:8 split on #0A0A09; small 16:9 stair photo under heading */}
        <section id="faq" className="gr-band gr-band-obsidian">
          <div className="gr-shell">
            <div className="gr-faq-grid">
              <div className="gr-faq-rail">
                <span className="gr-eyebrow">FAQ</span>
                <h2 className="gr-display gr-display-md">Straight answers.</h2>
                <figure className="gr-faq-figure">
                  <img
                    src="/scene-faq.webp"
                    alt=""
                    width={1672}
                    height={941}
                    loading="lazy"
                  />
                </figure>
              </div>

              <div>
                <div className="gr-faq-list">
                  {FAQ_ITEMS.map((item, idx) => (
                    <details key={item.q} className="gr-faq-details" open={idx === 0}>
                      <summary>{item.q}</summary>
                      <p>{item.a}</p>
                    </details>
                  ))}
                </div>
                <figure className="gr-faq-figure gr-faq-figure-mobile">
                  <img
                    src="/scene-faq.webp"
                    alt=""
                    width={1672}
                    height={941}
                    loading="lazy"
                  />
                </figure>
              </div>
            </div>
          </div>
        </section>

        {/* Unoccluded closing horizon plate */}
        <figure className="gr-plate-wide">
          <img
            src="/scene-footer.webp"
            alt=""
            width={1672}
            height={941}
            loading="lazy"
          />
        </figure>

        {/* 07 · COLOPHON FOOTER — solid #0A0A09, Aesop-style rules */}
        <footer className="gr-colophon">
          <div className="gr-shell">
            <div className="gr-colophon-cta">
              <span className="gr-eyebrow">Stellar Hacks · Full Orbit</span>
              <h2 className="gr-display gr-display-lg" style={{ maxWidth: "24ch" }}>
                See where the 10 USDC landed. Then check who opened the door.
              </h2>
              <div className="gr-colophon-links-row">
                <Link
                  to="/r/ord_c15d545bb494"
                  onNavigate={onNavigate}
                  className="gr-btn-light gr-btn-light-lg"
                >
                  See a live receipt
                </Link>
                <Link to="/@studio" onNavigate={onNavigate} className="gr-text-link">
                  Try the checkout
                </Link>
                <Link to="/docs" onNavigate={onNavigate} className="gr-text-link">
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
                  Testnet-only prototype · test tokens only · no mainnet service or security audit
                  claimed. Sourcify verification is source match only.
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
                <h5>Explorers</h5>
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
